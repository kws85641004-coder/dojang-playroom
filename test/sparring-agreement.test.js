const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const repo = path.join(__dirname, '..');

test('sparring: server-issued seats, agreement thresholds, duplicate suppression, clocks and chief controls', async t => {
  const base = 'http://127.0.0.1:3173';
  const child = spawn(process.execPath, [path.join(repo, 'server.js')], { cwd: repo, env: { ...process.env, PORT: '3173', NODE_ENV: 'test' }, stdio: 'ignore' });
  t.after(async () => { if (child.exitCode === null) { const closed = new Promise(resolve => child.once('exit', resolve)); child.kill(); await closed; } });
  let ready = false;
  for (let i = 0; i < 80; i++) { if (child.exitCode !== null) throw new Error('test server failed to start'); try { if ((await fetch(base + '/_app/health')).ok) { ready = true; break; } } catch {} await wait(50); }
  assert.ok(ready);
  const create = async () => {
    const session = await (await fetch(base + '/api/session', { method: 'POST', body: '{}' })).json();
    const post = async (action, body, token, role = 'Referee') => {
      const response = await fetch(`${base}/api/session/${session.code}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', [`X-${role}-Token`]: token || '' }, body: JSON.stringify(body) });
      return { status: response.status, ...(await response.json()) };
    };
    const coach = (body, action = 'arena-sync') => post(action, body, session.coachToken, 'Coach');
    return { session, post, coach };
  };
  for (const count of [1, 2, 3, 4, 5]) {
    await t.test(`${count} referee(s) require ${(Math.floor(count / 2) + 1)} matching votes and score once`, async () => {
      const { session, post, coach } = await create();
      assert.equal((await coach({ court: 1, refereeCount: count })).status, 200);
      const seats = [];
      for (let i = 0; i < count; i++) { const connected = await post('referee-connect', { court: 1 }, session.refereeTokens[1]); assert.equal(connected.status, 200); assert.equal(connected.seat, i + 1); seats.push(connected.refereeCredential); }
      assert.equal(new Set(seats).size, count);
      assert.equal((await post('referee-connect', { court: 1 }, session.refereeTokens[1])).status, 409);
      const reconnect = await post('referee-connect', { court: 1 }, seats[0]); assert.equal(reconnect.seat, 1); assert.equal(reconnect.refereeCredential, seats[0]);
      await coach({ court: 1, active: true });
      const score = (seat, requestId = crypto.randomUUID(), delta = 3, side = 'blue') => post('arena-score', { court: 1, delta, side, requestId, scoreEpoch: 0 }, seats[seat - 1]);
      const id = crypto.randomUUID(); const first = await score(1, id);
      assert.equal(first.arena.blueScore, count === 1 ? 3 : 0);
      assert.equal((await score(1, id)).duplicate, true);
      if (count > 1) {
        assert.equal((await score(1)).arena.blueScore, 0, 'a fresh request from the same seat is still just one vote');
        for (let i = 2; i <= count; i++) { const result = await score(i); assert.equal(result.arena.blueScore, i >= (Math.floor(count / 2) + 1) ? 3 : 0); }
        assert.equal((await score(1)).arena.blueScore, 3, 'late votes cannot score an already-accepted group twice');
        assert.equal((await post('arena-score', { court: 1, side: 'blue', delta: 2 }, session.refereeTokens[1])).status, 403, 'shared QR cannot supply multiple-referee identity');
      }
    });
  }
  const { session, post, coach } = await create();
  assert.equal(session.arenas[1].agreementMs, 1500);
  assert.equal((await coach({ court: 1, refereeCount: 6 })).status, 400);
  assert.equal((await coach({ court: 1, agreementMs: 999 })).status, 400);
  assert.equal((await coach({ court: 1, agreementMs: 3001 })).status, 400);
  await coach({ court: 1, refereeCount: 3, agreementMs: 1000, seconds: 30, blueName: '청 선수', redName: '홍 선수' });
  const credentials = [];
  for (let i = 0; i < 3; i++) credentials.push((await post('referee-connect', { court: 1 }, session.refereeTokens[1])).refereeCredential);
  const chief = (command, extras = {}) => post('arena-control', { court: 1, command, requestId: crypto.randomUUID(), scoreEpoch: 0, ...extras }, credentials[0]);
  const vote = (i, delta = 2, side = 'blue', epoch = 0) => post('arena-score', { court: 1, side, delta, requestId: crypto.randomUUID(), scoreEpoch: epoch }, credentials[i]);
  assert.equal((await vote(0)).status, 409);
  assert.equal((await chief('resume')).status, 200);
  assert.equal((await coach({ court: 1, agreementMs: 2000 })).status, 409);
  assert.equal((await vote(0)).arena.blueScore, 0);
  assert.equal((await vote(1, 3)).arena.blueScore, 0, 'different point values do not agree');
  assert.equal((await vote(1, 2, 'red')).arena.redScore, 0, 'different sides do not agree');
  await wait(1100);
  assert.equal((await vote(1)).arena.blueScore, 0, 'expired votes cannot combine');
  assert.equal((await vote(2)).arena.blueScore, 2);
  assert.equal((await post('arena-control', { court: 1, command: 'pause', requestId: crypto.randomUUID() }, credentials[1])).status, 403);
  const penaltyId = crypto.randomUUID();
  const penaltyBody = { court: 1, command: 'penalty', side: 'blue', requestId: penaltyId, scoreEpoch: 0 };
  assert.equal((await post('arena-control', penaltyBody, credentials[0])).arena.redScore, 1);
  assert.equal((await post('arena-control', penaltyBody, credentials[0])).arena.redScore, 1);
  assert.equal((await chief('undo')).arena.redScore, 0);
  const paused = await chief('pause'); assert.equal(paused.arena.active, false); assert.ok(paused.arena.remainingMs > 25000 && paused.arena.remainingMs < 30000);
  await wait(100); const pauseAgain = await chief('pause'); assert.equal(pauseAgain.arena.remainingMs, paused.arena.remainingMs, 'paused time is stable');
  assert.equal((await vote(1)).status, 409);
  assert.equal((await chief('reset')).arena.blueScore, 0);
  await chief('resume'); assert.equal((await vote(0, 2, 'blue', 0)).status, 409, 'reset rejects stale in-flight epoch');
  assert.equal((await vote(0, 2, 'blue', 1)).status, 200);
  assert.equal((await vote(1, 2, 'blue', 1)).arena.blueScore, 2);
  assert.equal((await post('arena-score', { court: 2, side: 'blue', delta: 2, scoreEpoch: 0, requestId: crypto.randomUUID() }, credentials[0])).status, 403, 'credentials are court-bound');
  assert.equal((await vote(0, 5)).status, 400);
  assert.equal((await post('arena-score', { court: 1, side: 'orange', delta: 2, requestId: crypto.randomUUID(), scoreEpoch: 1 }, credentials[0])).status, 400);
  await chief('pause');
  assert.equal((await coach({ court: 1, refereeCount: 1 })).status, 409);
  assert.equal((await post('referee-leave', { court: 1 }, credentials[2])).status, 200);
  assert.equal((await post('referee-connect', { court: 1 }, session.refereeTokens[1])).seat, 3, 'leaving frees that seat');
  const resetConnections = await coach({ court: 1, resetReferees: true, refereeCount: 1 });
  assert.equal(resetConnections.arenas[1].connectedReferees, 0);
  assert.equal(resetConnections.arenas[1].refereeGeneration, 1);
  assert.equal((await post('referee-connect', { court: 1 }, credentials[0])).status, 403);
  const newChief = (await post('referee-connect', { court: 1 }, session.refereeTokens[1])).refereeCredential;
  await coach({ court: 1, seconds: 1, remainingMs: 200, active: true });
  await wait(350);
  const expired = await post('referee-connect', { court: 1 }, newChief);
  assert.equal(expired.arenas[1].active, false); assert.equal(expired.arenas[1].remainingMs, 0);
  assert.equal((await post('arena-control', { court: 1, command: 'resume', requestId: crypto.randomUUID() }, newChief)).status, 409);
  assert.equal((await post('referee-connect', { court: 1 }, newChief)).arenas[1].active, false, 'failed resume does not activate an exhausted clock');
});

test('sparring phone gestures: tap, long press, cancelled touch, keyboard and silent markup', () => {
  const source = fs.readFileSync(path.join(repo, 'app.js'), 'utf8');
  const code = source.slice(source.indexOf('function bindRefereeScoreButton(btn){'), source.indexOf('function drawRefereePad(){'));
  const calls = [], timers = new Map(); let timerId = 0;
  const context = vm.createContext({ submitRefereeAction: (action, body) => calls.push({ action, ...body }), setTimeout: fn => { timers.set(++timerId, fn); return timerId; }, clearTimeout: id => timers.delete(id) });
  vm.runInContext(code, context);
  const listeners = {}; const btn = { dataset: { side: 'blue', pt: '3', longPt: '6' }, disabled: false, classList: { add() {}, remove() {} }, setPointerCapture() {}, addEventListener: (name, fn) => { listeners[name] = fn; } };
  context.bindRefereeScoreButton(btn);
  const event = { pointerId: 1, button: 0 };
  listeners.pointerdown(event); listeners.pointerup(event); listeners.click(); assert.deepEqual(calls.map(x => x.delta), [3]);
  listeners.pointerdown(event); for (const fn of [...timers.values()]) fn(); listeners.pointerup(event); listeners.click(); assert.deepEqual(calls.map(x => x.delta), [3, 6], 'long press does not also add tap points');
  listeners.pointerdown(event); listeners.pointercancel(event); listeners.click(); assert.equal(calls.length, 2);
  listeners.click(); assert.equal(calls.at(-1).delta, 3, 'keyboard click is supported');
  btn.disabled = true; listeners.pointerdown(event); listeners.pointerup(event); assert.equal(calls.length, 3);
  const markup = source.slice(source.indexOf('function drawRefereePad(){'), source.indexOf('function onMotion(e){'));
  for (const tag of markup.matchAll(/<button[^>]*>/g)) assert.match(tag[0], /data-no-button-sound/);
  assert.match(markup, /data-long-pt="6"/); assert.match(markup, /data-long-pt="4"/);
  assert.match(markup, /aria-live="polite"/);
});

test('sparring last ten seconds show hundredths and zero clamps to 0.00', () => {
  const source = fs.readFileSync(path.join(repo, 'app.js'), 'utf8');
  const code = source.slice(source.indexOf('function arenaTimeMs(arena){'), source.indexOf('function paintCourtClocks(){'));
  const context = vm.createContext({ Date: { now: () => 1000 }, fmt: n => `${Math.floor(n/60)}:${n%60}` }); vm.runInContext(code, context);
  assert.equal(context.fmtArenaTime(9999), '10.00'); assert.equal(context.fmtArenaTime(1234), '1.23'); assert.equal(context.fmtArenaTime(0), '0.00'); assert.equal(context.fmtArenaTime(-100), '0.00');
  assert.equal(context.arenaTimeMs({ active: true, deadline: 1200 }), 200); assert.equal(context.arenaTimeMs({ active: false, remainingMs: 450 }), 450);
});
