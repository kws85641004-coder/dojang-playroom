const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const vm = require('node:vm');
const crypto = require('node:crypto');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const repo = path.join(__dirname, '..');

test('sparring: fixed score and penalty agreement, coach controls and court lifecycle', async t => {
  const base = 'http://127.0.0.1:3173';
  const child = spawn(process.execPath, [path.join(repo, 'server.js')], { cwd: repo, env: { ...process.env, PORT: '3173', NODE_ENV: 'test' }, stdio: 'ignore' });
  t.after(async () => { if (child.exitCode === null) { const closed = new Promise(resolve => child.once('exit', resolve)); child.kill(); await closed; } });
  let ready = false;
  for (let i = 0; i < 80; i++) { if (child.exitCode !== null) throw new Error('test server failed to start'); try { if ((await fetch(base + '/_app/health')).ok) { ready = true; break; } } catch {} await wait(50); }
  assert.ok(ready);
  const create = async () => {
    const session = await (await fetch(base + '/api/session', { method: 'POST', body: '{}' })).json();
    const epochs = Object.fromEntries(Object.entries(session.arenas).map(([court, arena]) => [court, arena.scoreEpoch]));
    const post = async (action, body, token, role = 'Referee') => {
      const response = await fetch(`${base}/api/session/${session.code}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', [`X-${role}-Token`]: token || '' }, body: JSON.stringify(body) });
      const result = { status: response.status, ...(await response.json()) };
      if (result.arenas) for (const [court, arena] of Object.entries(result.arenas)) epochs[court] = arena.scoreEpoch;
      if (result.arena) epochs[result.arena.court] = result.arena.scoreEpoch;
      return result;
    };
    const coach = (body, action = 'arena-sync') => post(action, body, session.coachToken, 'Coach');
    const control = (command, court = 1, extras = {}) => coach({ court, command, requestId: crypto.randomUUID(), ...extras }, 'arena-control');
    const connect = async (count, court = 1) => {
      assert.equal((await coach({ court, refereeCount: count })).status, 200);
      const seats = [];
      for (let i = 0; i < count; i++) {
        const connected = await post('referee-connect', { court }, session.refereeTokens[court]);
        assert.equal(connected.status, 200); assert.equal(connected.seat, i + 1);
        seats.push(connected.refereeCredential);
      }
      return seats;
    };
    const vote = (token, options = {}) => {
      const court = options.court || 1;
      return post('arena-score', { court, side: 'blue', delta: 1, scoreEpoch: epochs[court], requestId: crypto.randomUUID(), ...options }, token);
    };
    return { session, post, coach, control, connect, vote, epochs };
  };

  for (const count of [1, 2, 3, 4, 5]) {
    await t.test(`${count} referee(s): both categories and penalty amounts need ${Math.floor(count / 2) + 1} matching seats`, async () => {
      const { session, post, coach, connect, vote } = await create();
      const seats = await connect(count);
      assert.equal(new Set(seats).size, count);
      assert.equal((await post('referee-connect', { court: 1 }, session.refereeTokens[1])).status, 409);
      const reconnect = await post('referee-connect', { court: 1 }, seats[0]);
      assert.equal(reconnect.seat, 1); assert.equal(reconnect.refereeCredential, seats[0]);
      await coach({ court: 1, active: true });
      const required = Math.floor(count / 2) + 1;
      let expectedBlue = 0, expectedRed = 0;
      for (const options of [{ delta: 3 }, { kind: 'penalty', delta: 1 }, { kind: 'penalty', delta: 2 }, { kind: 'penalty', delta: 2, side: 'red' }]) {
        const awardedSide = options.kind === 'penalty' && options.side !== 'red' ? 'red' : 'blue';
        const before = awardedSide === 'blue' ? expectedBlue : expectedRed;
        const id = crypto.randomUUID();
        const first = await vote(seats[0], { ...options, requestId: id });
        assert.equal(first.status, 200); assert.equal(first.required, required);
        assert.equal(first.applied, count === 1);
        assert.equal(first.arena[`${awardedSide}Score`], before + (count === 1 ? options.delta : 0));
        assert.equal((await vote(seats[0], { ...options, requestId: id })).duplicate, true);
        const repeated = await vote(seats[0], options);
        assert.equal(repeated.votes, 1); assert.equal(repeated.applied, false, 'new IDs cannot multiply one seat');
        for (let i = 1; i < count; i++) {
          const result = await vote(seats[i], options);
          assert.equal(result.applied, i + 1 === required, 'award occurs immediately at threshold only');
          assert.equal(result.arena[`${awardedSide}Score`], before + (i + 1 >= required ? options.delta : 0));
        }
        if (awardedSide === 'blue') expectedBlue += options.delta; else expectedRed += options.delta;
        const late = await vote(seats[0], options);
        assert.equal(late.applied, false);
        assert.equal(late.arena.blueScore, expectedBlue); assert.equal(late.arena.redScore, expectedRed);
      }
      if (count > 1) assert.equal((await vote(session.refereeTokens[1])).status, 403, 'shared QR is not a multi-referee seat');
      assert.equal((await vote(session.refereeTokens[1], { kind: 'penalty' })).status, 403, 'penalties require issued seats even for one referee');
    });
  }

  await t.test('side, amount and category choices never pool', async () => {
    const { coach, connect, vote } = await create();
    const seats = await connect(3); await coach({ court: 1, active: true });
    assert.equal((await vote(seats[0], { side: 'red' })).arena.redScore, 0);
    assert.equal((await vote(seats[1], { side: 'blue' })).arena.blueScore, 0);
    assert.equal((await vote(seats[1], { side: 'red', delta: 2 })).arena.redScore, 0);
    assert.equal((await vote(seats[1], { side: 'blue', kind: 'penalty' })).arena.redScore, 0, 'score red +1 and blue offender penalty +1 do not combine');
    assert.equal((await vote(seats[2], { side: 'blue', kind: 'penalty', delta: 2 })).arena.redScore, 0, 'penalty amounts do not combine');
    const strike = await vote(seats[2], { side: 'red' }); assert.equal(strike.arena.redScore, 1);
    const penalty = await vote(seats[0], { side: 'blue', kind: 'penalty' }); assert.equal(penalty.arena.redScore, 2);
    const double = await vote(seats[0], { side: 'blue', kind: 'penalty', delta: 2 }); assert.equal(double.arena.redScore, 4);
    assert.equal(double.arena.blueScore, 0, 'penalties never subtract from offender');
  });

  await t.test('fixed original 1000 ms deadline: no sliding window or extra late awards', async () => {
    const { session, coach, connect, vote } = await create();
    assert.equal(session.arenas[1].agreementMs, 1000);
    for (const agreementMs of [999, 1500, 3001, 100000]) {
      const settings = await coach({ court: 1, agreementMs });
      assert.equal(settings.status, 200); assert.equal(settings.arenas[1].agreementMs, 1000);
    }
    const seats = await connect(3); await coach({ court: 1, active: true });
    const first = await vote(seats[0], { kind: 'penalty', delta: 2 }); assert.equal(first.arena.redScore, 0);
    await wait(600);
    assert.equal((await vote(seats[0], { kind: 'penalty', delta: 2 })).votes, 1);
    await wait(500);
    const expired = await vote(seats[1], { kind: 'penalty', delta: 2 }); assert.equal(expired.arena.redScore, 0); assert.equal(expired.votes, 1);
    assert.equal((await vote(seats[2], { kind: 'penalty', delta: 2 })).arena.redScore, 2);
    assert.equal((await vote(seats[0], { kind: 'penalty', delta: 2 })).arena.redScore, 2);
    await wait(1100);
    assert.equal((await vote(seats[0], { kind: 'penalty', delta: 2 })).arena.redScore, 2);
    assert.equal((await vote(seats[1], { kind: 'penalty', delta: 2 })).arena.redScore, 4, 'new event allowed only after original window expires');
    await vote(seats[0], { delta: 4 }); await wait(1100);
    assert.equal((await vote(seats[1], { delta: 4 })).arena.blueScore, 0, 'regular votes also expire at 1000 ms');
    assert.equal((await vote(seats[2], { delta: 4 })).arena.blueScore, 4);
  });

  await t.test('coach-only controls, no legacy penalty route, pause/reset/undo reject stale epochs', async () => {
    const { session, post, coach, control, connect, vote, epochs } = await create();
    assert.equal((await coach({ court: 1, refereeCount: 0 })).status, 400);
    assert.equal((await coach({ court: 1, refereeCount: 6 })).status, 400);
    const seats = await connect(3);
    for (const token of [seats[0], seats[1], session.refereeTokens[1], '']) for (const command of ['pause', 'resume', 'reset', 'undo', 'penalty']) {
      assert.equal((await post('arena-control', { court: 1, command }, token)).status, 403);
    }
    assert.equal((await coach({ court: 1, command: 'penalty', side: 'blue' }, 'arena-control')).status, 400);
    assert.equal((await vote(session.coachToken, { kind: 'penalty' })).status, 403);
    assert.equal((await coach({ court: 1, side: 'blue', delta: 2, kind: 'penalty', scoreEpoch: epochs[1], requestId: crypto.randomUUID() }, 'arena-score')).status, 403);
    assert.equal((await vote(seats[0], { kind: 'penalty' })).status, 409);
    await coach({ court: 1, seconds: 30 }); assert.equal((await control('resume')).status, 200);
    const oldEpoch = epochs[1]; const oldId = crypto.randomUUID();
    await vote(seats[0], { kind: 'penalty', requestId: oldId });
    const paused = await control('pause'); assert.equal(paused.arena.active, false);
    assert.ok(paused.arena.remainingMs > 25000 && paused.arena.remainingMs <= 30000);
    assert.equal((await control('pause')).arena.remainingMs, paused.arena.remainingMs);
    assert.equal((await vote(seats[1], { kind: 'penalty' })).status, 409);
    await control('resume');
    assert.equal((await vote(seats[0], { kind: 'penalty', scoreEpoch: oldEpoch, requestId: oldId })).status, 409, 'even a cached request is stale after pause');
    assert.equal((await vote(seats[1], { kind: 'penalty' })).arena.redScore, 0, 'pending pre-pause vote cleared');
    assert.equal((await vote(seats[2], { kind: 'penalty' })).arena.redScore, 1);
    const undoEpoch = epochs[1]; assert.equal((await control('undo')).arena.redScore, 0);
    assert.equal((await vote(seats[0], { kind: 'penalty', scoreEpoch: undoEpoch })).status, 409);
    assert.equal((await control('reset')).status, 409, 'reset requires pause');
    await control('pause'); const resetEpoch = epochs[1];
    assert.equal((await control('reset')).arena.blueScore, 0); await control('resume');
    assert.equal((await vote(seats[0], { kind: 'penalty', scoreEpoch: resetEpoch })).status, 409);
    assert.equal((await vote(seats[0], { kind: 'penalty', delta: 2 })).arena.redScore, 0);
    assert.equal((await vote(seats[1], { kind: 'penalty', delta: 2 })).arena.redScore, 2);
    assert.equal((await vote(seats[0], { delta: -1 })).status, 403);
    for (const options of [{ delta: 5 }, { side: 'orange' }, { kind: 'other' }, { kind: 'penalty', delta: -1 }, { kind: 'penalty', delta: 3 }]) assert.equal((await vote(seats[0], options)).status, 400);
    assert.equal((await vote(seats[0], { requestId: undefined })).status, 400);
    assert.equal((await vote(seats[0], { scoreEpoch: undefined })).status, 409);
    const adjusted = await coach({ court: 1, blueScore: 9, redScore: 4 }); assert.equal(adjusted.arenas[1].blueScore, 9);
    assert.equal((await coach({ court: 1, side: 'blue', delta: -2 }, 'arena-score')).arena.blueScore, 7, 'coach direct score correction retained');
    await control('pause');
    assert.equal((await coach({ court: 1, refereeCount: 1 })).status, 409);
    assert.equal((await post('referee-leave', { court: 1 }, seats[2])).status, 200);
    assert.equal((await post('referee-connect', { court: 1 }, session.refereeTokens[1])).seat, 3);
    const disconnected = await coach({ court: 1, resetReferees: true, refereeCount: 1 });
    assert.equal(disconnected.arenas[1].connectedReferees, 0); assert.equal(disconnected.arenas[1].refereeGeneration, 1);
    assert.equal((await post('referee-connect', { court: 1 }, seats[0])).status, 403);
    const fresh = (await post('referee-connect', { court: 1 }, session.refereeTokens[1])).refereeCredential;
    await coach({ court: 1, seconds: 1, remainingMs: 200, active: true }); await wait(350);
    const exhausted = await post('referee-connect', { court: 1 }, fresh);
    assert.equal(exhausted.arenas[1].active, false); assert.equal(exhausted.arenas[1].remainingMs, 0);
    assert.equal((await vote(fresh, { kind: 'penalty' })).status, 409);
    assert.equal((await control('resume')).status, 409);
  });

  await t.test('court credentials, votes, request IDs and scores are isolated', async () => {
    const { coach, connect, vote } = await create();
    const a = await connect(3, 1), b = await connect(3, 2);
    await coach({ court: 1, active: true }); await coach({ court: 2, active: true });
    const id = crypto.randomUUID();
    assert.equal((await vote(a[0], { kind: 'penalty', requestId: id })).arena.redScore, 0);
    assert.equal((await vote(b[0], { court: 2, kind: 'penalty', requestId: id })).arena.redScore, 0);
    assert.equal((await vote(a[1], { kind: 'penalty' })).arena.redScore, 1);
    assert.equal((await vote(b[0], { court: 2, kind: 'penalty' })).arena.redScore, 0);
    assert.equal((await vote(a[0], { court: 2, kind: 'penalty' })).status, 403);
    assert.equal((await vote(b[1], { court: 2, kind: 'penalty' })).arena.redScore, 1);
    for (const court of [0, 11, 1.5]) assert.equal((await vote(a[0], { court })).status, 400);
  });

  await t.test('single-referee regular legacy shape uses the same deduplicated window', async () => {
    const { session, post, coach, vote, connect } = await create();
    const seats = await connect(1); await coach({ court: 1, active: true });
    const legacy = { court: 1, side: 'blue', delta: 2 };
    assert.equal((await post('arena-score', legacy, session.refereeTokens[1])).arena.blueScore, 2);
    assert.equal((await post('arena-score', legacy, session.refereeTokens[1])).arena.blueScore, 2);
    assert.equal((await vote(seats[0], { delta: 2 })).arena.blueScore, 2, 'QR and issued seat are the same single voter');
  });

  await t.test('requests begun before pause/reset cannot score when their body finishes after resume', async () => {
    const { session, coach, connect, control, epochs } = await create();
    const seats = await connect(1); await coach({ court: 1, active: true });
    for (const kind of ['score', 'penalty']) {
      const body = JSON.stringify({ court: 1, side: 'blue', delta: 1, kind, scoreEpoch: epochs[1], requestId: crypto.randomUUID() });
      let request;
      const result = new Promise((resolve, reject) => {
        request = http.request(`${base}/api/session/${session.code}/arena-score`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'X-Referee-Token': seats[0] } }, response => {
          let data = ''; response.on('data', chunk => { data += chunk; }); response.on('end', () => resolve({ status: response.statusCode, ...JSON.parse(data) }));
        });
        request.on('error', reject); request.write(body.slice(0, -1));
      });
      await wait(30); await control('pause');
      if (kind === 'penalty') await control('reset');
      await control('resume'); request.end(body.slice(-1));
      const rejected = await result;
      assert.equal(rejected.status, 409); assert.equal(rejected.error, 'score_epoch_changed');
    }
    const current = await coach({ court: 1 });
    assert.equal(current.arenas[1].blueScore, 0); assert.equal(current.arenas[1].redScore, 0);
  });
});

test('sparring phone gestures: tap, long press, cancelled touch, keyboard and silent markup', () => {
  const source = fs.readFileSync(path.join(repo, 'app.js'), 'utf8');
  const code = source.slice(source.indexOf('function bindRefereeScoreButton(btn){'), source.indexOf('function drawRefereePad(){'));
  const calls = [], timers = new Map(); let timerId = 0;
  const context = vm.createContext({ submitRefereeAction: (action, body) => calls.push({ action, ...body }), setTimeout: fn => { timers.set(++timerId, fn); return timerId; }, clearTimeout: id => timers.delete(id) });
  vm.runInContext(code, context);
  const listeners = {}; const btn = { dataset: { side: 'blue', pt: '3', longPt: '6' }, disabled: false, hasAttribute: () => false, classList: { add() {}, remove() {} }, setPointerCapture() {}, addEventListener: (name, fn) => { listeners[name] = fn; } };
  context.bindRefereeScoreButton(btn);
  const event = { pointerId: 1, button: 0 };
  listeners.pointerdown(event); listeners.pointerup(event); listeners.click({ detail: 1 }); assert.deepEqual(calls.map(x => x.delta), [3]);
  listeners.pointerdown(event); for (const fn of [...timers.values()]) fn(); listeners.pointerup(event); listeners.click({ detail: 1 }); assert.deepEqual(calls.map(x => x.delta), [3, 6], 'long press does not also add tap points');
  listeners.pointerdown(event); listeners.pointercancel(event); listeners.click({ detail: 1 }); assert.equal(calls.length, 2);
  listeners.click({ detail: 0 }); assert.equal(calls.at(-1).delta, 3, 'keyboard click is supported');
  btn.disabled = true; listeners.pointerdown(event); listeners.pointerup(event); assert.equal(calls.length, 3);
  const penaltyListeners = {};
  const penalty = { ...btn, disabled: false, dataset: { refPenalty: 'red', pt: '1', longPt: '2' }, hasAttribute: name => name === 'data-ref-penalty', addEventListener: (name, fn) => { penaltyListeners[name] = fn; } };
  context.bindRefereeScoreButton(penalty);
  penaltyListeners.pointerdown(event); penaltyListeners.pointerup(event); penaltyListeners.click({ detail: 1 });
  assert.equal(calls.at(-1).action, 'arena-score'); assert.equal(calls.at(-1).kind, 'penalty'); assert.equal(calls.at(-1).side, 'red'); assert.equal(calls.at(-1).delta, 1);
  penaltyListeners.pointerdown(event); for (const fn of [...timers.values()]) fn(); penaltyListeners.pointerup(event); penaltyListeners.click({ detail: 1 });
  assert.equal(calls.length, 5); assert.equal(calls.at(-1).delta, 2);
  penaltyListeners.pointerdown(event); penaltyListeners.pointercancel(event); penaltyListeners.click({ detail: 1 }); assert.equal(calls.length, 5);
  penaltyListeners.click({ detail: 0 }); assert.equal(calls.at(-1).delta, 1);
  penaltyListeners.keydown({ key: 'Enter', shiftKey: true, repeat: false, preventDefault() {} }); assert.equal(calls.at(-1).delta, 2);
  const markup = source.slice(source.indexOf('function drawRefereePad(){'), source.indexOf('function onMotion(e){'));
  for (const tag of markup.matchAll(/<button[^>]*>/g)) assert.match(tag[0], /data-no-button-sound/);
  assert.match(markup, /data-long-pt="6"/); assert.match(markup, /data-long-pt="4"/);
  assert.match(markup, /data-ref-penalty="\$\{side\}" data-pt="1" data-long-pt="2"/);
  assert.doesNotMatch(markup, /refPauseBtn|refResetBtn|refUndoBtn/);
  assert.match(markup, /aria-live="polite"/);
});

test('sparring last ten seconds show hundredths and zero clamps to 0.00', () => {
  const source = fs.readFileSync(path.join(repo, 'app.js'), 'utf8');
  const code = source.slice(source.indexOf('function arenaTimeMs(arena){'), source.indexOf('function paintCourtClocks(){'));
  const context = vm.createContext({ Date: { now: () => 1000 }, fmt: n => `${Math.floor(n/60)}:${n%60}` }); vm.runInContext(code, context);
  assert.equal(context.fmtArenaTime(9999), '10.00'); assert.equal(context.fmtArenaTime(1234), '1.23'); assert.equal(context.fmtArenaTime(0), '0.00'); assert.equal(context.fmtArenaTime(-100), '0.00');
  assert.equal(context.arenaTimeMs({ active: true, deadline: 1200 }), 200); assert.equal(context.arenaTimeMs({ active: false, remainingMs: 450 }), 450);
});
