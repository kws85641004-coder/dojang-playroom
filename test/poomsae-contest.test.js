'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { handleContest } = require('../poomsae-contest-api');
const API = '/api/poomsae-contest';
let server, BASE;
const fixtures = [];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
test.before(async () => {
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, BASE);
    if (await handleContest(req, res, url)) return;
    // Production serves these through index.html-derived publicFiles; this
    // isolated fixture deliberately exposes only the two client assets.
    if (req.method === 'GET' && ['/poomsae-contest.js', '/poomsae-contest.css'].includes(url.pathname)) {
      res.writeHead(200, { 'Content-Type': url.pathname.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8' });
      res.end(fs.readFileSync(path.join(__dirname, '..', url.pathname.slice(1))));
      return;
    }
    res.writeHead(404); res.end('fallback');
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  BASE = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  for (const c of fixtures) await call(c, 'close', {}, 'coach').catch(() => {});
  server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
});
async function raw(route, data, headers = {}) {
  const response = await fetch(BASE + route, { method: data === undefined ? 'GET' : 'POST', headers: { ...(data === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers }, body: data === undefined ? undefined : JSON.stringify(data) });
  const value = await response.json(); return { status: response.status, value };
}
async function create(n = 2, judges = 1, extra = {}) {
  const r = await raw(API, { names: Array.from({ length: n }, (_, i) => `예시 ${i + 1}`), judgeCount: judges, ...extra });
  assert.equal(r.status, 201); fixtures.push(r.value); return r.value;
}
async function call(c, action, data, role = 'coach', slot = 1) {
  const r = await raw(`${API}/${c.id}${action ? '/' + action : ''}`, data, role === 'coach' ? { 'X-Coach-Token': c.coachToken } : { 'X-Judge-Token': c.judgeTokens[slot - 1] });
  return r;
}
async function state(c, role = 'coach', slot = 1) { const r = await call(c, '', undefined, role, slot); assert.equal(r.status, 200); return r.value; }
async function start(c, matchId) {
  const current = await state(c); const m = matchId ? current.rounds.flat().find(m => m.id === matchId) : current.rounds.flat().find(m => m.status === 'ready');
  const r = await call(c, 'start', { matchId: m.id }); assert.equal(r.status, 200); return r.value.rounds.flat().find(x => x.id === m.id && x.status === 'active');
}
async function judgeAction(c, action, extra = {}, slot = 1) {
  const s = await state(c, 'judge', slot), m = s.active;
  return call(c, action, { matchId: m?.id, epoch: m?.epoch, revision: m?.score.revision, ...extra }, 'judge', slot);
}
async function scoreAndSubmit(c, slot, red = 5, blue = 4) {
  for (const [side, value] of [['red', red], ['blue', blue]]) assert.equal((await judgeAction(c, 'score', { side, operation: 'presentation', value }, slot)).status, 200);
  assert.equal((await judgeAction(c, 'submit', {}, slot)).status, 200);
}
async function finalize(c) {
  const s = await state(c), m = s.rounds.flat().find(x => x.id === s.activeId);
  return call(c, 'finalize', { matchId: m.id, epoch: m.epoch });
}

test('mount contract returns false for unrelated routes; exact client assets are public, API source is not', async () => {
  for (const route of ['/elsewhere', '/poomsae-contest-api.js', '/test/poomsae-contest.test.js']) assert.equal((await fetch(BASE + route)).status, 404);
  for (const ext of ['js', 'css']) {
    const r = await fetch(`${BASE}/poomsae-contest.${ext}`); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), ext === 'js' ? /javascript/ : /css/);
  }
});

test('validate 2..32 entrants, 1..5 judges and bounded request bodies', async () => {
  for (const data of [{ names: ['한명'], judgeCount: 1 }, { names: Array(33).fill('예시'), judgeCount: 1 }, { names: ['a', 'b'], judgeCount: 0 }, { names: ['a', 'b'], judgeCount: 6 }, { names: ['a', 'b'], judgeCount: 1.5 }, { names: ['a', ' '], judgeCount: 1 }, { names: ['a', 'b\n'], judgeCount: 1 }, { names: ['a', 'b'], judgeCount: 1, title: 42 }]) assert.equal((await raw(API, data)).status, 400);
  assert.equal((await raw(API, { huge: 'x'.repeat(17000) })).status, 413);
  assert.equal((await fetch(BASE + API, { method: 'POST', body: '{}' })).status, 415);
  assert.equal((await fetch(BASE + API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' })).status, 400);
  assert.equal((await raw(API, { names: ['a', 'b'], judgeCount: 1 }, { Origin: 'https://unrelated.invalid' })).status, 403);
});

test('every field size 2..32 yields balanced automatic byes with exactly n-1 played matches', async () => {
  for (let n = 2; n <= 32; n++) {
    const c = await create(n), all = c.rounds.flat(), first = c.rounds[0];
    const size = 2 ** Math.ceil(Math.log2(n));
    assert.equal(all.length, size - 1);
    assert.equal(first.filter(m => m.status === 'bye').length, size - n);
    assert.equal(all.length - first.filter(m => m.status === 'bye').length, n - 1);
    const entrants = first.flatMap(m => [m.red, m.blue]).filter(Boolean);
    assert.equal(entrants.length, n); assert.equal(new Set(entrants).size, n);
    assert.ok(first.every(m => m.red || m.blue), 'balanced byes never pair two empty slots');
    assert.ok(first.every(m => ['ready', 'bye'].includes(m.status)));
    assert.equal(c.rounds[0][0].red, 'p1');
    assert.equal((await call(c, 'close', {})).status, 200);
  }
});

test('opaque coach and distinct per-slot tokens; no unauthenticated reads, no token leakage in snapshots', async () => {
  const c = await create(4, 5);
  assert.equal(new Set([c.coachToken, ...c.judgeTokens]).size, 6);
  assert.ok(c.coachToken.length >= 40);
  assert.equal((await raw(`${API}/${c.id}`)).status, 403);
  assert.equal((await raw(`${API}/${c.id}`, undefined, { 'X-Coach-Token': c.judgeTokens[0] })).status, 403);
  const coach = await state(c), judge = await state(c, 'judge', 2);
  for (const v of [coach, judge]) for (const t of [c.coachToken, ...c.judgeTokens]) assert.ok(!JSON.stringify(v).includes(t));
  assert.equal(judge.slot, 2); assert.equal(judge.participants, undefined); assert.equal(judge.rounds, undefined);
  assert.equal((await call(c, 'start', { matchId: 'r1m1' }, 'judge')).status, 403);
  assert.equal((await call(c, 'close', {}, 'judge')).status, 403);
  assert.equal((await call(c, 'rotate', { slot: 2 }, 'judge')).status, 403);
  assert.ok((await state(c)).judges[1].connected);
});

test('accuracy deductions are independent, undo works; presentation input required, score revisions and submission lock', async () => {
  const c = await create(); await start(c);
  assert.equal((await judgeAction(c, 'submit')).status, 400);
  let r = await judgeAction(c, 'score', { side: 'red', operation: 'deduct', amount: 1 }); assert.equal(r.status, 200); assert.equal(r.value.active.score.red.accuracy, 3.9); assert.equal(r.value.active.score.blue.accuracy, 4);
  r = await judgeAction(c, 'score', { side: 'red', operation: 'deduct', amount: 3 }); assert.equal(r.value.active.score.red.accuracy, 3.6);
  r = await judgeAction(c, 'score', { side: 'red', operation: 'undo' }); assert.equal(r.value.active.score.red.accuracy, 3.9);
  const old = r.value.active;
  r = await judgeAction(c, 'score', { side: 'blue', operation: 'deduct', amount: 3 }); assert.equal(r.value.active.score.blue.accuracy, 3.7);
  assert.equal((await call(c, 'score', { matchId: old.id, epoch: old.epoch, revision: old.score.revision, side: 'red', operation: 'deduct', amount: 1 }, 'judge')).status, 409);
  assert.equal((await judgeAction(c, 'score', { side: 'red', operation: 'deduct', amount: 2 })).status, 400);
  assert.equal((await judgeAction(c, 'score', { side: 'red', operation: 'presentation', value: 6.1 })).status, 400);
  assert.equal((await judgeAction(c, 'score', { side: 'red', operation: 'presentation', value: 3.25 })).status, 400);
  await sleep(1050); // Credential mutation budget is deliberately bounded.
  await scoreAndSubmit(c, 1, 5.2, 4.2);
  r = await judgeAction(c, 'score', { side: 'red', operation: 'undo' }); assert.equal(r.status, 409);
  assert.equal((await judgeAction(c, 'submit')).status, 409);
  r = await finalize(c); assert.equal(r.status, 200);
  assert.equal(r.value.rounds[0][0].result.red, 9.1); assert.equal(r.value.rounds[0][0].result.blue, 7.9);
  assert.equal(r.value.podium.first, c.rounds[0][0].red); assert.deepEqual(r.value.podium.third, []);
});

test('five-judge house averaging trims each side independently and waits for all configured judges', async () => {
  const c = await create(2, 5); await start(c);
  for (let i = 1; i <= 4; i++) await scoreAndSubmit(c, i, [0, 2, 4, 5, 6][i - 1], [6, 5, 4, 2, 0][i - 1]);
  assert.equal((await finalize(c)).status, 409);
  await scoreAndSubmit(c, 5, 6, 0);
  const r = await finalize(c); assert.equal(r.status, 200);
  const m = r.value.rounds[0][0];
  assert.equal(m.result.trimmed, true); assert.equal(m.result.red, 7.667); assert.equal(m.result.blue, 7.667); assert.equal(m.status, 'tie');
  assert.equal(r.value.podium, null);
  assert.equal((await call(c, 'resolve', { matchId: m.id, epoch: m.epoch, winner: 'red' }, 'judge')).status, 403);
  assert.equal((await call(c, 'resolve', { matchId: m.id, epoch: m.epoch, winner: 'blue' })).status, 200);
  const s = await state(c); assert.equal(s.podium.first, m.blue); assert.equal(s.rounds[0][0].result.manual, true);
});

test('two and four judges average ALL submitted totals without trimming', async () => {
  for (const count of [2, 4]) {
    const c = await create(2, count); await start(c);
    for (let i = 1; i <= count; i++) await scoreAndSubmit(c, i, i, 0);
    const r = await finalize(c), m = r.value.rounds[0][0];
    assert.equal(r.status, 200); assert.equal(m.result.trimmed, false);
    assert.equal(m.result.red, 4 + (count + 1) / 2); assert.equal(m.result.blue, 4);
  }
});

test('reset invalidates old match epoch and clears all submitted scores; rotating QR revokes old slot only', async () => {
  const c = await create(4, 2), m = await start(c);
  await scoreAndSubmit(c, 1); const old = await state(c, 'judge');
  let r = await call(c, 'reset', { matchId: m.id, epoch: m.epoch }); assert.equal(r.status, 200);
  const fresh = await state(c, 'judge'); assert.equal(fresh.active.epoch, old.active.epoch + 1); assert.equal(fresh.active.score.red.accuracy, 4); assert.equal(fresh.active.score.red.presentation, null); assert.equal(fresh.active.score.submitted, false);
  assert.equal((await call(c, 'score', { matchId: old.active.id, epoch: old.active.epoch, revision: old.active.score.revision, side: 'red', operation: 'undo' }, 'judge')).status, 409);
  r = await call(c, 'rotate', { slot: 1 }); assert.equal(r.status, 200);
  assert.notEqual(r.value.judgeTokens[0], c.judgeTokens[0]); assert.equal(r.value.judgeTokens[1], c.judgeTokens[1]);
  assert.equal((await call(c, '', undefined, 'judge', 1)).status, 403);
  assert.equal((await call(c, '', undefined, 'judge', 2)).status, 200);
  c.judgeTokens = r.value.judgeTokens;
  assert.equal((await call(c, '', undefined, 'judge', 1)).status, 200);
  assert.equal((await call(c, 'start', { matchId: 'r1m2' })).status, 409);
});

test('winner advancement and podium for 3, 4 and 8 entrants, including two third-place semifinal losers', async () => {
  for (const n of [3, 4, 8]) {
    const c = await create(n), semifinalLosers = [];
    for (let played = 0; played < n - 1; played++) {
      if (played) await sleep(1050);
      const m = await start(c); await scoreAndSubmit(c, 1, 5, 3);
      const r = await finalize(c); assert.equal(r.status, 200);
      const finished = r.value.rounds.flat().find(x => x.id === m.id); assert.equal(finished.status, 'final'); assert.equal(finished.winner, m.red);
      if (m.round === c.rounds.length - 1) semifinalLosers.push(m.blue);
      if (played < n - 2) assert.equal(r.value.podium, null);
    }
    const s = await state(c); assert.ok(s.podium); assert.equal(s.rounds.flat().filter(m => m.status === 'final').length, n - 1);
    assert.deepEqual(s.podium.third.sort(), semifinalLosers.sort()); assert.equal(s.podium.third.length, n === 3 ? 1 : 2);
    assert.equal(new Set([s.podium.first, s.podium.second, ...s.podium.third]).size, n === 3 ? 3 : 4);
    assert.equal((await state(c, 'judge')).complete, true);
    const finished = s.rounds.at(-1)[0]; assert.equal((await call(c, 'reset', { matchId: finished.id, epoch: finished.epoch })).status, 409);
  }
});

test('mutation rate limit bounds repeated taps, close revokes all credentials', async () => {
  const c = await create(); await start(c);
  let limited = false;
  for (let i = 0; i < 16; i++) { const r = await judgeAction(c, 'score', { side: 'red', operation: 'undo' }); if (r.status === 429) limited = true; else assert.equal(r.status, 200); }
  assert.ok(limited); assert.equal((await call(c, 'close', {})).status, 200); assert.equal((await call(c, '', undefined, 'judge')).status, 404); assert.equal((await call(c, '', undefined)).status, 404);
});

function clientHarness() {
  const handlers = {}, docHandlers = {}, storage = new Map();
  const host = { innerHTML: '', isConnected: true, classList: { add() {}, remove() {} }, querySelector: () => null, querySelectorAll: () => [], contains: () => false, addEventListener: (k, cb) => handlers[k] = cb, removeEventListener: k => delete handlers[k] };
  const document = { activeElement: null, visibilityState: 'visible', body: {}, addEventListener: (k, cb) => docHandlers[k] = cb, removeEventListener: k => delete docHandlers[k] };
  const lock = { released: 0, release: async () => { lock.released++; }, addEventListener() {} };
  const ctx = { window: { confirm: () => true }, document, navigator: { wakeLock: { request: async () => lock } }, sessionStorage: { getItem: k => storage.get(k) || null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) }, location: { origin: BASE, search: '', hash: '' }, URL, URLSearchParams, AbortController, FormData, MutationObserver: class { observe() {} disconnect() {} }, fetch: (route, options) => fetch(BASE + route, options), setTimeout, clearTimeout, console };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'qrcode.js'), 'utf8'), ctx); ctx.window.qrcode = ctx.qrcode;
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'poomsae-contest.js'), 'utf8'), ctx);
  return { ctx, host, handlers, docHandlers, storage, lock };
}

test('classic client exports both mounts, reuses real QR API, escapes participant text, cleans up timers and wake lock', async () => {
  const c = await create(2, 1, { names: ['<script>예시</script>', '예시 청'] }); await start(c);
  const h = clientHarness();
  assert.equal(typeof h.ctx.window.PoomsaeContest.mount, 'function'); assert.equal(typeof h.ctx.window.PoomsaeContest.mountJudge, 'function');
  h.storage.set('dojang-poomsae-contest-v1', JSON.stringify({ id: c.id, token: c.coachToken, judgeTokens: c.judgeTokens }));
  const coach = h.ctx.window.PoomsaeContest.mount(h.host); await coach.ready;
  assert.match(h.host.innerHTML, /data:image\/gif;base64/); assert.match(h.host.innerHTML, /&lt;script&gt;예시&lt;\/script&gt;/); assert.ok(!h.host.innerHTML.includes('<script>예시</script>'));
  assert.match(h.host.innerHTML, /poomsaeJudge=/); assert.match(h.host.innerHTML, /#judge=/);
  coach.destroy(); await sleep(10); assert.equal(Object.keys(h.handlers).length, 0); assert.equal(Object.keys(h.docHandlers).length, 0); assert.equal(h.lock.released, 1);
  const j = clientHarness(); j.ctx.location.search = `?poomsaeJudge=${c.id}&slot=1`; j.ctx.location.hash = '#judge=' + c.judgeTokens[0];
  const judge = j.ctx.window.PoomsaeContest.mountJudge(j.host); await judge.ready;
  assert.match(j.host.innerHTML, /정확성/); assert.match(j.host.innerHTML, /연출성/); assert.match(j.host.innerHTML, /마지막 감점 취소/); assert.match(j.host.innerHTML, /홍·청 점수 제출/); assert.equal(j.storage.size, 0);
  judge.destroy();
  const missing = clientHarness(), invalid = missing.ctx.window.PoomsaeContest.mountJudge(missing.host); await invalid.ready; assert.match(missing.host.innerHTML, /전용 QR을 다시 스캔/); invalid.destroy();
});


test('accuracy floors at zero and undo restores the prior bounded score', async () => {
  const c = await create(); await start(c);
  for (let i = 0; i < 14; i++) {
    if (i === 11) await sleep(1050);
    assert.equal((await judgeAction(c, 'score', { side: 'red', operation: 'deduct', amount: 3 })).status, 200);
  }
  let s = await state(c, 'judge'); assert.equal(s.active.score.red.accuracy, 0); assert.equal(s.active.score.blue.accuracy, 4);
  const r = await judgeAction(c, 'score', { side: 'red', operation: 'undo' }); assert.equal(r.status, 200); assert.equal(r.value.active.score.red.accuracy, 0.1);
});

test('hard eight-hour expiry invalidates both capabilities even when judges poll', async t => {
  const c = await create(); await state(c, 'judge');
  t.mock.method(Date, 'now', () => c.expiresAt + 1);
  try {
    assert.equal((await call(c, '', undefined)).status, 404);
    assert.equal((await call(c, '', undefined, 'judge')).status, 404);
    assert.equal((await call(c, 'start', { matchId: 'r1m1' })).status, 404);
  } finally { t.mock.restoreAll(); }
});

test('contest count is bounded and closed rooms release their capacity', async () => {
  const added = []; let reached = false;
  for (let i = 0; i <= 100; i++) {
    const r = await raw(API, { names: ['예시 홍', '예시 청'], judgeCount: 1 });
    if (r.status === 503) { reached = true; break; }
    assert.equal(r.status, 201); added.push(r.value); fixtures.push(r.value);
  }
  assert.ok(reached); assert.ok(added.length <= 100);
  const removed = added.pop(); assert.equal((await call(removed, 'close', {})).status, 200);
  const replacement = await create(); assert.equal((await call(replacement, 'close', {})).status, 200);
  for (const c of added) assert.equal((await call(c, 'close', {})).status, 200);
});

test('judge client button flow sends independent authenticated score edits, undo and submit without signup', async () => {
  const c = await create(); await start(c);
  const h = clientHarness();
  const mounted = h.ctx.window.PoomsaeContest.mountJudge(h.host, { id: c.id, slot: 1, token: c.judgeTokens[0] }); await mounted.ready;
  async function settle(predicate) {
    for (let i = 0; i < 100; i++) { const s = await state(c, 'judge'); if (predicate(s)) { await sleep(10); return s; } await sleep(10); }
    throw new Error('client operation timed out');
  }
  function click(action, attrs = {}) {
    const b = { disabled: false, dataset: { action, ...attrs } };
    const original = h.host.contains; h.host.contains = () => true;
    h.handlers.click({ target: { closest: () => b } }); h.host.contains = original;
  }
  click('deduct', { side: 'red', amount: '3' }); await settle(s => s.active.score.red.accuracy === 3.7);
  click('undo', { side: 'red' }); await settle(s => s.active.score.red.accuracy === 4);
  for (const [side, value] of [['red', '5.2'], ['blue', '4.2']]) {
    h.handlers.change({ target: { disabled: false, matches: () => true, value, dataset: { side, field: side + '-presentation' }, checkValidity: () => true } });
    await settle(s => s.active.score[side].presentation === Number(value));
  }
  click('submit'); await settle(s => s.active.score.submitted);
  assert.match(h.host.innerHTML, /제출 완료 · 잠금/); assert.equal(h.storage.size, 0); mounted.destroy();
  const coachUI = clientHarness();
  coachUI.storage.set('dojang-poomsae-contest-v1', JSON.stringify({ id: c.id, token: c.coachToken, judgeTokens: c.judgeTokens }));
  const coach = coachUI.ctx.window.PoomsaeContest.mount(coachUI.host); await coach.ready;
  assert.match(coachUI.host.innerHTML, /1 \/ 1명 제출/);
  coachUI.host.contains = () => true;
  coachUI.handlers.click({ target: { closest: () => ({ disabled: false, dataset: { action: 'finalize' } }) } });
  await settle(s => s.complete); await sleep(10);
  assert.match(coachUI.host.innerHTML, /pc-podium/); assert.match(coachUI.host.innerHTML, /대회 결과/); assert.match(coachUI.host.innerHTML, /1위/); assert.match(coachUI.host.innerHTML, /2위/);
  coach.destroy();
});


test('all judge slots are forbidden to pause, resume, reset and close the current match', async () => {
  const c = await create(2, 2), m = await start(c);
  const identity = { matchId: m.id, epoch: m.epoch };
  for (const slot of [1, 2]) {
    for (const action of ['pause', 'resume', 'reset', 'close', 'finalize', 'rotate']) {
      assert.equal((await call(c, action, { ...identity, slot }, 'judge', slot)).status, 403);
    }
  }
  assert.deepEqual((await state(c)).rounds[0][0], m);
  const paused = await call(c, 'pause', identity); assert.equal(paused.status, 200);
  for (const slot of [1, 2]) {
    for (const action of ['resume', 'reset', 'close']) assert.equal((await call(c, action, { matchId: m.id, epoch: m.epoch + 1 }, 'judge', slot)).status, 403);
  }
  assert.equal((await state(c)).rounds[0][0].status, 'paused');
});

test('pause/resume retain partial and submitted scores, revisions, QR credentials and connections; reject stale inputs', async () => {
  const c = await create(4, 2), initial = await start(c);
  await scoreAndSubmit(c, 1, 5.2, 4.2);
  assert.equal((await judgeAction(c, 'score', { side: 'red', operation: 'deduct', amount: 3 }, 2)).status, 200);
  assert.equal((await judgeAction(c, 'score', { side: 'blue', operation: 'presentation', value: 3.2 }, 2)).status, 200);
  const before = (await state(c)).rounds.flat().find(m => m.id === initial.id);
  const oldJudge = (await state(c, 'judge', 2)).active;
  const stale = { matchId: oldJudge.id, epoch: oldJudge.epoch, revision: oldJudge.score.revision, side: 'red', operation: 'undo' };
  const paused = await call(c, 'pause', { matchId: before.id, epoch: before.epoch }); assert.equal(paused.status, 200);
  const m = paused.value.rounds.flat().find(m => m.id === before.id);
  assert.equal(m.status, 'paused'); assert.equal(m.epoch, before.epoch + 1);
  assert.deepEqual(m.scores, before.scores); assert.equal(paused.value.activeId, before.id);
  assert.ok(paused.value.judges.every(j => j.connected));
  assert.equal(paused.value.judgeTokens, undefined);
  assert.equal((await call(c, 'score', stale, 'judge', 2)).status, 409);
  for (const action of ['score', 'submit']) {
    const r = await judgeAction(c, action, { side: 'red', operation: 'undo' }, 2);
    assert.equal(r.status, 409); assert.match(r.value.error, /일시정지/);
  }
  const blocked = await finalize(c); assert.equal(blocked.status, 409); assert.match(blocked.value.error, /재개/);
  assert.equal((await call(c, 'resolve', { matchId: m.id, epoch: m.epoch, winner: 'red' })).status, 409);
  assert.equal((await call(c, 'start', { matchId: 'r1m2' })).status, 409);
  const pausedJudge = (await state(c, 'judge', 2)).active;
  const resumed = await call(c, 'resume', { matchId: m.id, epoch: m.epoch }); assert.equal(resumed.status, 200);
  const fresh = resumed.value.rounds.flat().find(m => m.id === before.id);
  assert.equal(fresh.status, 'active'); assert.equal(fresh.epoch, before.epoch + 2);
  assert.deepEqual(fresh.scores, before.scores); assert.ok(resumed.value.judges.every(j => j.connected));
  assert.equal(resumed.value.judgeTokens, undefined);
  assert.deepEqual((await state(c, 'judge', 1)).active.score, before.scores[0]);
  assert.deepEqual((await state(c, 'judge', 2)).active.score, before.scores[1]);
  assert.equal((await call(c, 'score', stale, 'judge', 2)).status, 409);
  assert.equal((await call(c, 'score', { ...stale, epoch: pausedJudge.epoch }, 'judge', 2)).status, 409);
  assert.equal((await call(c, 'submit', { ...stale, epoch: pausedJudge.epoch }, 'judge', 2)).status, 409);
  assert.equal((await judgeAction(c, 'score', { side: 'red', operation: 'undo' }, 1)).status, 409, 'submitted judge remains locked');
  assert.equal((await judgeAction(c, 'score', { side: 'red', operation: 'undo' }, 2)).status, 200);
});

test('paused all-submitted match cannot finalize until resumed; tie and final scoring remain unchanged', async () => {
  const c = await create(), m = await start(c); await scoreAndSubmit(c, 1, 5, 5);
  assert.equal((await call(c, 'resume', { matchId: m.id, epoch: m.epoch })).status, 409);
  const r = await call(c, 'pause', { matchId: m.id, epoch: m.epoch }); assert.equal(r.status, 200);
  assert.equal((await finalize(c)).status, 409);
  assert.equal((await call(c, 'pause', { matchId: m.id, epoch: m.epoch + 1 })).status, 409);
  assert.equal((await call(c, 'resume', { matchId: m.id, epoch: m.epoch })).status, 409);
  assert.equal((await call(c, 'resume', { matchId: m.id, epoch: m.epoch + 1 })).status, 200);
  const finalized = await finalize(c); assert.equal(finalized.status, 200);
  const tie = finalized.value.rounds[0][0]; assert.equal(tie.status, 'tie'); assert.equal(tie.result.red, 9); assert.equal(tie.result.blue, 9);
  assert.equal((await call(c, 'pause', { matchId: tie.id, epoch: tie.epoch })).status, 409);
  assert.equal((await call(c, 'resolve', { matchId: tie.id, epoch: tie.epoch, winner: 'blue' })).status, 200);
  assert.equal((await state(c)).podium.first, tie.blue);
});

test('coach current-match reset from paused clears all scores and submissions, resumes, retains credentials and rejects old epoch', async () => {
  const c = await create(2, 2), m = await start(c); await scoreAndSubmit(c, 1);
  await judgeAction(c, 'score', { side: 'red', operation: 'deduct', amount: 1 }, 2);
  assert.equal((await call(c, 'pause', { matchId: m.id, epoch: m.epoch })).status, 200);
  const old = (await state(c, 'judge', 2)).active;
  const reset = await call(c, 'reset', { matchId: old.id, epoch: old.epoch }); assert.equal(reset.status, 200);
  const fresh = reset.value.rounds[0][0]; assert.equal(fresh.status, 'active'); assert.equal(fresh.epoch, old.epoch + 1);
  for (const s of fresh.scores) {
    assert.equal(s.submitted, false); assert.equal(s.revision, 0);
    for (const side of ['red', 'blue']) { assert.deepEqual(s[side].deductions, []); assert.equal(s[side].accuracy, 4); assert.equal(s[side].presentation, null); }
  }
  for (const slot of [1, 2]) assert.equal((await state(c, 'judge', slot)).active.epoch, fresh.epoch);
  assert.equal((await call(c, 'score', { matchId: old.id, epoch: old.epoch, revision: old.score.revision, side: 'red', operation: 'undo' }, 'judge', 2)).status, 409);
});

test('judge request already parsing before pause and reopen is rejected when its body completes', async () => {
  const c = await create(), m = await start(c);
  const payload = JSON.stringify({ matchId: m.id, epoch: m.epoch, revision: 0, side: 'red', operation: 'deduct', amount: 3 });
  const arrived = new Promise(resolve => server.once('request', resolve));
  let req;
  const result = new Promise((resolve, reject) => {
    req = http.request(BASE + API + '/' + c.id + '/score', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload), 'X-Judge-Token': c.judgeTokens[0] } }, res => {
      let data = ''; res.on('data', chunk => data += chunk); res.on('end', () => resolve({ status: res.statusCode, value: JSON.parse(data) }));
    });
    req.on('error', reject); req.write(payload.slice(0, -1));
  });
  await arrived;
  try {
    assert.equal((await call(c, 'pause', { matchId: m.id, epoch: m.epoch })).status, 200);
    assert.equal((await call(c, 'resume', { matchId: m.id, epoch: m.epoch + 1 })).status, 200);
    req.end(payload.slice(-1)); assert.equal((await result).status, 409);
    assert.equal((await state(c, 'judge')).active.score.red.accuracy, 4);
  } finally { req.destroy(); }
});

test('coach tablet pause/resume flow retains scores while judge phone exposes only disabled scoring during pause', async () => {
  const c = await create(); await start(c);
  await judgeAction(c, 'score', { side: 'red', operation: 'deduct', amount: 3 });
  const h = clientHarness(), j = clientHarness();
  h.storage.set('dojang-poomsae-contest-v1', JSON.stringify({ id: c.id, token: c.coachToken, judgeTokens: c.judgeTokens }));
  const coach = h.ctx.window.PoomsaeContest.mount(h.host);
  const judge = j.ctx.window.PoomsaeContest.mountJudge(j.host, { id: c.id, slot: 1, token: c.judgeTokens[0] });
  try {
    await coach.ready; await judge.ready;
    const savedCredentials = h.storage.get('dojang-poomsae-contest-v1');
    assert.match(h.host.innerHTML, /data-action="pause"[^>]*>채점 일시정지/);
    const click = action => { h.host.contains = () => true; h.handlers.click({ target: { closest: () => ({ disabled: false, dataset: { action } }) } }); };
    async function settle(status) {
      for (let i = 0; i < 100; i++) { if ((await state(c, 'judge')).active.status === status) { await sleep(10); return; } await sleep(10); }
      throw new Error('coach operation timed out');
    }
    click('pause'); await settle('paused'); await judge.refresh();
    assert.match(h.host.innerHTML, /data-action="resume"[^>]*>채점 재개/);
    assert.match(h.host.innerHTML, /data-action="finalize"[^>]*disabled/);
    assert.match(h.host.innerHTML, /data-action="reset"[^>]*>현재 경기 재채점/);
    assert.match(j.host.innerHTML, /채점 일시정지 중/); assert.match(j.host.innerHTML, /3\.7/);
    for (const action of ['deduct', 'undo', 'submit']) {
      const buttons = [...j.host.innerHTML.matchAll(new RegExp('<button[^>]*data-action="' + action + '"[^>]*>', 'g'))];
      assert.ok(buttons.length); assert.ok(buttons.every(b => b[0].includes('disabled')));
    }
    assert.ok([...j.host.innerHTML.matchAll(/<input[^>]*data-field=[^>]*>/g)].every(input => input[0].includes('disabled')));
    for (const action of ['pause', 'resume', 'reset', 'close', 'start', 'rotate', 'finalize', 'resolve']) assert.ok(!j.host.innerHTML.includes('data-action="' + action + '"'));
    click('resume'); await settle('active'); await judge.refresh();
    assert.match(h.host.innerHTML, /data-action="pause"/); assert.match(j.host.innerHTML, /data-action="deduct"[^>]*data-amount="1" >/);
    assert.match(j.host.innerHTML, /3\.7/); assert.equal(h.storage.get('dojang-poomsae-contest-v1'), savedCredentials);
    assert.equal(j.storage.size, 0);
  } finally { coach.destroy(); judge.destroy(); }
});

async function stageAction(c, action, extra = {}) {
  const s = await state(c);
  return call(c, action, { stageEpoch: s.stage.epoch, ...extra });
}
test('parallel opt-in creates exactly ten isolated court credentials and honest seeded schedules', async () => {
  const c = await create(32, 1, { mode: 'parallel' });
  assert.equal(c.courtCount, 10); assert.equal(c.judges.length, 10); assert.equal(c.judgeTokens.length, 10);
  assert.equal(new Set(c.judgeTokens).size, 10); assert.equal(c.courts.filter(c => c.matchId).length, 10);
  for (let slot = 1; slot <= 10; slot++) {
    const s = await state(c, 'judge', slot); assert.equal(s.court, slot); assert.equal(s.active, null);
    for (const action of ['startstage', 'endstage', 'nextstage', 'pausestage', 'resumestage', 'reset', 'resolve', 'close']) assert.equal((await call(c, action, { stageEpoch: c.stage.epoch }, 'judge', slot)).status, 403);
  }
  const h = clientHarness(); h.storage.set('dojang-poomsae-contest-v1', JSON.stringify({ id: c.id, token: c.coachToken, judgeTokens: c.judgeTokens }));
  const ui = h.ctx.window.PoomsaeContest.mount(h.host); await ui.ready;
  assert.equal([...h.host.innerHTML.matchAll(/<img[^>]*전용 참가 QR/g)].length, 10);
  assert.match(h.host.innerHTML, /준결승은 2코트, 결승은 1코트/); ui.destroy();
  assert.equal((await call(c, 'startstage', { stageEpoch: -1 })).status, 409);
  assert.equal((await stageAction(c, 'startstage')).status, 200);
  const a = (await state(c, 'judge', 1)).active, b = (await state(c, 'judge', 2)).active;
  assert.notEqual(a.id, b.id);
  assert.equal((await call(c, 'score', { matchId: b.id, epoch: b.epoch, revision: 0, side: 'red', operation: 'deduct', amount: 3 }, 'judge', 1)).status, 409);
  assert.equal((await judgeAction(c, 'score', { side: 'red', operation: 'deduct', amount: 3 }, 10)).status, 200);
  assert.equal((await state(c, 'judge', 10)).active.score.red.accuracy, 3.7);
  assert.equal((await state(c, 'judge', 1)).active.score.red.accuracy, 4);
  const before = await state(c);
  const incomplete = await stageAction(c, 'endstage'); assert.equal(incomplete.status, 409); assert.match(incomplete.value.error, /미제출 코트/);
  assert.deepEqual((await state(c)).rounds, before.rounds, 'failed stage close is atomic');
  assert.equal((await stageAction(c, 'nextstage')).status, 409);
  await sleep(1050);
  const rotated = await call(c, 'rotate', { slot: 10 }); assert.equal(rotated.status, 200); assert.notEqual(rotated.value.judgeTokens[9], c.judgeTokens[9]);
  assert.equal((await state(c, 'judge', 1)).court, 1);
  assert.equal((await call(c, '', undefined, 'judge', 10)).status, 403); c.judgeTokens = rotated.value.judgeTokens;
  assert.equal((await state(c, 'judge', 10)).active.score.red.accuracy, 3.7);
});

test('parallel full 32-person tournament runs 10+6, 8, 4, semifinal 2 and final 1; retains all results and QR', async () => {
  const c = await create(32, 1, { mode: 'parallel' }), originalTokens = [...c.judgeTokens], loaded = [];
  for (let wave = 0; wave < 6; wave++) {
    if (wave) await sleep(1050);
    const ready = await state(c), count = ready.courts.filter(x => x.matchId).length; loaded.push(count);
    assert.equal((await stageAction(c, 'startstage')).status, 200);
    for (let slot = 1; slot <= count; slot++) await scoreAndSubmit(c, slot, 5, 4);
    if (count < 10) for (let slot = count + 1; slot <= 10; slot++) assert.equal((await state(c, 'judge', slot)).active, null);
    const closed = await stageAction(c, 'endstage'); assert.equal(closed.status, 200); assert.equal(closed.value.stage.status, 'closed');
    assert.ok(closed.value.courts.filter(x => x.matchId).every(x => closed.value.rounds.flat().find(m => m.id === x.matchId).status === 'final'));
    const first = closed.value.rounds.flat().find(m => m.id === closed.value.courts[0].matchId);
    assert.equal((await call(c, 'reset', { matchId: first.id, epoch: first.epoch })).status, 409);
    if (wave < 5) assert.equal((await stageAction(c, 'nextstage')).status, 200);
  }
  assert.deepEqual(loaded, [10, 6, 8, 4, 2, 1]);
  const final = await state(c); assert.equal(final.rounds.flat().filter(m => m.status === 'final').length, 31); assert.equal(final.podium.third.length, 2);
  assert.deepEqual(c.judgeTokens, originalTokens); for (let slot = 1; slot <= 10; slot++) assert.equal((await state(c, 'judge', slot)).complete, true);
  const h = clientHarness(); h.storage.set('dojang-poomsae-contest-v1', JSON.stringify({ id: c.id, token: c.coachToken, judgeTokens: c.judgeTokens }));
  const ui = h.ctx.window.PoomsaeContest.mount(h.host); await ui.ready; assert.match(h.host.innerHTML, /성적표 · 최종/); assert.match(h.host.innerHTML, /공동 3위/); ui.destroy();
});

test('parallel semifinals freeze ties, require coach resolution, preserve paused/reset court state and stale epochs', async () => {
  const c = await create(4, 1, { mode: 'parallel' }); assert.equal(c.courts.filter(x => x.matchId).length, 2);
  assert.equal((await stageAction(c, 'startstage')).status, 200);
  await scoreAndSubmit(c, 1, 5, 5); await judgeAction(c, 'score', { side: 'red', operation: 'deduct', amount: 3 }, 2);
  const old = (await state(c, 'judge', 2)).active;
  assert.equal((await stageAction(c, 'pausestage')).status, 200);
  assert.equal((await judgeAction(c, 'score', { side: 'red', operation: 'undo' }, 2)).status, 409);
  assert.equal((await stageAction(c, 'endstage')).status, 409);
  assert.equal((await state(c, 'judge', 1)).active.score.submitted, true);
  assert.equal((await stageAction(c, 'resumestage')).status, 200);
  assert.equal((await call(c, 'score', { matchId: old.id, epoch: old.epoch, revision: old.score.revision, operation: 'undo', side: 'red' }, 'judge', 2)).status, 409);
  const fresh = (await state(c, 'judge', 2)).active;
  assert.equal((await call(c, 'reset', { matchId: fresh.id, epoch: fresh.epoch })).status, 200);
  assert.equal((await state(c, 'judge', 2)).active.score.red.accuracy, 4); assert.equal((await state(c, 'judge', 1)).active.score.submitted, true);
  await sleep(1050); await scoreAndSubmit(c, 2);
  const ended = await stageAction(c, 'endstage'); assert.equal(ended.status, 200);
  const tied = ended.value.rounds[0].find(m => m.status === 'tie'); assert.ok(tied); assert.equal((await stageAction(c, 'nextstage')).status, 409);
  assert.equal((await call(c, 'reset', { matchId: tied.id, epoch: tied.epoch })).status, 409);
  assert.equal((await call(c, 'resolve', { matchId: tied.id, epoch: tied.epoch, winner: 'red' })).status, 200);
  const next = await stageAction(c, 'nextstage'); assert.equal(next.status, 200); assert.equal(next.value.stage.round, 2); assert.equal(next.value.courts.filter(x => x.matchId).length, 1);
  assert.equal(next.value.rounds[0][0].result.manual, true);
});

test('parallel preserves seeded byes, rejects mode/judge mismatch and does not manufacture ten semifinals', async () => {
  for (const extra of [{ mode: 'unknown' }, { mode: 'parallel', judgeCount: 2 }, { mode: 'solo' }]) assert.equal((await raw(API, { names: ['a', 'b'], judgeCount: 1, ...extra })).status, 400);
  const c = await create(20, 1, { mode: 'parallel' }); assert.equal(c.rounds[0].filter(m => m.status === 'bye').length, 12); assert.equal(c.courts.filter(x => x.matchId).length, 4);
});

test('solo practice uses same scorer, tablet coach only, no QR, no ranking and explicit score freeze/retry', async () => {
  const c = await create(1, 1, { mode: 'solo' }); assert.deepEqual(c.judgeTokens, []); assert.deepEqual(c.judges, []);
  const m = await start(c); const base = { matchId: m.id, epoch: m.epoch };
  assert.equal((await call(c, 'finalize', base)).status, 409);
  assert.equal((await call(c, 'score', { ...base, revision: 0, side: 'blue', operation: 'presentation', value: 5 })).status, 400);
  assert.equal((await call(c, 'score', { ...base, revision: 0, side: 'red', operation: 'deduct', amount: 3 })).status, 200);
  assert.equal((await call(c, 'score', { ...base, revision: 1, side: 'red', operation: 'presentation', value: 5.2 })).status, 200);
  assert.equal((await call(c, 'submit', { ...base, revision: 2 })).status, 200);
  assert.equal((await call(c, 'score', { ...base, revision: 3, side: 'red', operation: 'undo' })).status, 409);
  const final = await call(c, 'finalize', base); assert.equal(final.status, 200); assert.equal(final.value.rounds[0][0].result.red, 8.9);
  const h = clientHarness(); h.storage.set('dojang-poomsae-contest-v1', JSON.stringify({ id: c.id, token: c.coachToken, judgeTokens: [] }));
  const ui = h.ctx.window.PoomsaeContest.mount(h.host); await ui.ready;
  assert.match(h.host.innerHTML, /성적표 · 1인 연습/); assert.ok(!h.host.innerHTML.includes('poomsaeJudge=')); assert.ok(!h.host.innerHTML.includes('1위')); ui.destroy();
  const again = await call(c, 'practiceagain', {}); assert.equal(again.status, 200); assert.equal(again.value.rounds[0][0].status, 'ready'); assert.equal(again.value.rounds[0][0].result, null);
});

test('coach explicit start waits for shared ready/start completion and cancels safely on navigation', async () => {
  const c = await create(4, 1, { mode: 'parallel' });
  const h = clientHarness(); let cue, canceled = 0;
  h.ctx.window.clockAudio = { prepare: (n, callbacks) => { assert.equal(n, null); cue = callbacks; return () => canceled++; } };
  h.storage.set('dojang-poomsae-contest-v1', JSON.stringify({ id: c.id, token: c.coachToken, judgeTokens: c.judgeTokens }));
  const ui = h.ctx.window.PoomsaeContest.mount(h.host); await ui.ready;
  h.host.contains = () => true;
  h.handlers.click({ target: { closest: () => ({ disabled: false, dataset: { action: 'startstage' } }) } });
  await sleep(20); assert.equal((await state(c)).stage.status, 'ready'); assert.equal(typeof cue.onStart, 'function');
  cue.onStart();
  for (let i = 0; i < 100 && (await state(c)).stage.status !== 'active'; i++) await sleep(10);
  assert.equal((await state(c)).stage.status, 'active'); ui.destroy(); assert.equal(canceled, 0);
  const other = await create(4, 1, { mode: 'parallel' }), h2 = clientHarness(); let cancel2 = 0;
  h2.ctx.window.clockAudio = { prepare: () => () => cancel2++ };
  h2.storage.set('dojang-poomsae-contest-v1', JSON.stringify({ id: other.id, token: other.coachToken, judgeTokens: other.judgeTokens }));
  const ui2 = h2.ctx.window.PoomsaeContest.mount(h2.host); await ui2.ready; h2.host.contains = () => true;
  h2.handlers.click({ target: { closest: () => ({ disabled: false, dataset: { action: 'startstage' } }) } });
  await sleep(20); ui2.destroy(); await sleep(20); assert.equal(cancel2, 1); assert.equal((await state(other)).stage.status, 'ready');
});

test('idle court phone refreshes final completion even when its active match remains null', async () => {
  const c = await create(2, 1, { mode: 'parallel' }), h = clientHarness();
  const ui = h.ctx.window.PoomsaeContest.mountJudge(h.host, { id: c.id, slot: 10, token: c.judgeTokens[9] }); await ui.ready;
  assert.match(h.host.innerHTML, /사범님이 경기를 시작하면/);
  await stageAction(c, 'startstage'); await scoreAndSubmit(c, 1); await stageAction(c, 'endstage'); await ui.refresh();
  assert.match(h.host.innerHTML, /대회가 끝났어요/); ui.destroy();
});

test('judge reset epoch does not restore a focused stale presentation field into cleared scores', async () => {
  const c = await create(), m = await start(c), h = clientHarness();
  const ui = h.ctx.window.PoomsaeContest.mountJudge(h.host, { id: c.id, slot: 1, token: c.judgeTokens[0] }); await ui.ready;
  h.host.contains = () => true; h.ctx.document.activeElement = { dataset: { field: 'red-presentation' }, value: '5.9' };
  const replacement = { disabled: false, value: '', focus() {} }; h.host.querySelector = () => replacement;
  await call(c, 'reset', { matchId: m.id, epoch: m.epoch }); await ui.refresh();
  assert.equal(replacement.value, ''); assert.match(h.host.innerHTML, /data-field="red-presentation" value=""/); ui.destroy();
});
