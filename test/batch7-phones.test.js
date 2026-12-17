'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const repo = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(repo, file), 'utf8');
const app = read('app.js');
const extract = name => {
  const at = app.indexOf(`function ${name}(`);
  assert.notEqual(at, -1, name);
  const start = app.slice(at - 6, at) === 'async ' ? at - 6 : at;
  const next = app.slice(at + 1).search(/\n(?:async )?function /);
  return app.slice(start, next < 0 ? undefined : at + 1 + next);
};
const tick = () => new Promise(resolve => setImmediate(resolve));

function orientationHarness({ pathname = '/join', search = '', installed = false, lock, full = false, request } = {}) {
  const handlers = {}, rootManifest = { rel: 'alternate' }, phoneManifest = { rel: 'alternate' }, sbManifest = { rel: 'alternate' };
  const status = { textContent: '' }, calls = { locks: [], unlocks: 0, exits: 0, requests: 0 };
  const orientation = {
    lock: async value => { calls.locks.push(value); if (lock) await lock(value); },
    unlock: () => calls.unlocks++
  };
  const document = {
    visibilityState: 'visible', fullscreenElement: full ? {} : null,
    documentElement: { requestFullscreen: async () => { calls.requests++; if (request) await request(); document.fullscreenElement = {}; } },
    exitFullscreen: async () => { calls.exits++; document.fullscreenElement = null; },
    querySelector: selector => selector === '[data-room-manifest]' ? rootManifest : selector === '[data-sb-manifest]' ? sbManifest : phoneManifest,
    querySelectorAll: () => [status],
    addEventListener: (type, fn) => handlers[type] = fn
  };
  const window = { screen: { orientation }, matchMedia: () => ({ matches: installed }), addEventListener: (type, fn) => handlers[type] = fn };
  const context = vm.createContext({ window, document, navigator: {}, location: { pathname, search }, URLSearchParams });
  vm.runInContext(read('phone-orientation.js'), context);
  return { api: window.DojangPhoneOrientation, handlers, calls, document, status, rootManifest, phoneManifest, sbManifest, orientation };
}

test('early head manifest selection covers every QR phone and leaves tablet/TV landscape unchanged', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="alternate" data-phone-manifest href="\/phone\.webmanifest\?v=20261216-if104"/);
  assert.ok(html.indexOf('<script src="/phone-orientation.js?v=20261217-sb24"></script>') < html.indexOf('/styles.css'));
  for (const route of [{ pathname: '/join', search: '?mode=kick' }, { pathname: '/join', search: '?mode=referee' }, { pathname: '/', search: '?poomsaeJudge=test&slot=1' }]) {
    const h = orientationHarness(route);
    assert.equal(h.rootManifest.rel, 'alternate'); assert.equal(h.phoneManifest.rel, 'manifest'); assert.ok(h.api);
  }
  for (const pathname of ['/', '/vehicle-gps', '/face-kiosk']) {
    const h = orientationHarness({ pathname });
    assert.equal(h.rootManifest.rel, 'manifest'); assert.equal(h.phoneManifest.rel, 'alternate'); assert.equal(h.api, undefined);
  }
  const phone = JSON.parse(read('phone.webmanifest')), tv = JSON.parse(read('app.webmanifest'));
  assert.equal(phone.orientation, 'portrait'); assert.notEqual(phone.id, tv.id);
  assert.equal(phone.start_url, '/join'); assert.ok(!/token|judge=|code=/.test(phone.start_url));
  assert.equal(tv.orientation, 'landscape'); assert.equal(tv.id, '/');
  assert.doesNotMatch(read('phone-orientation.js'), /rotate\(|transform|landscape/);
});

test('supported installed/fullscreen phones lock portrait and reapply on visibility/fullscreen', async () => {
  for (const mode of [{ installed: true }, { full: true }]) {
    const h = orientationHarness(mode);
    await h.api.apply(); h.handlers.fullscreenchange(); await tick();
    h.document.visibilityState = 'hidden'; h.handlers.visibilitychange(); await tick();
    assert.equal(h.calls.locks.length, 2);
    h.document.visibilityState = 'visible'; h.handlers.visibilitychange(); await tick();
    assert.deepEqual(h.calls.locks, ['portrait', 'portrait', 'portrait']); assert.equal(h.status.textContent, '');
    await h.api.stop(); const count = h.calls.locks.length;
    h.handlers.fullscreenchange(); h.handlers.visibilitychange(); h.handlers.pageshow(); await tick();
    assert.equal(h.calls.locks.length, count); assert.ok(h.calls.unlocks); assert.equal(h.api.isActive(), false);
  }
});

test('policy rejection and unsupported API give one safe stable OS notice, not unhandled rejections', async () => {
  const h = orientationHarness({ installed: true, lock: async () => { throw new Error('SecurityError'); } });
  await h.api.apply(); const message = h.status.textContent;
  assert.match(message, /기기·브라우저 제한/); assert.doesNotMatch(message, /SecurityError/);
  await h.api.apply(); assert.equal(h.status.textContent, message);
  const absent = orientationHarness(); absent.orientation.lock = undefined;
  await absent.api.apply(); assert.match(absent.status.textContent, /회전 잠금/);
});

test('leaving during an in-flight orientation/fullscreen request cannot restore immersive phone state', async () => {
  let resolveLock, resolveFull;
  const locked = orientationHarness({ installed: true, lock: () => new Promise(resolve => resolveLock = resolve) });
  const pending = locked.api.apply(); await locked.api.stop(); resolveLock(); await pending;
  assert.ok(locked.calls.unlocks >= 2); assert.equal(locked.api.isActive(), false);
  const full = orientationHarness({ request: () => new Promise(resolve => resolveFull = resolve) });
  const entering = full.api.enter(); await full.api.stop(); resolveFull(); await entering;
  assert.equal(full.document.fullscreenElement, null); assert.equal(full.calls.locks.length, 0);
});

function appHarness(extra = {}) {
  const state = { joinCode: 'COURT7', joinMode: 'kick', joined: true, personId: 'person7', participantToken: 'private-participant', refereeCredential: 'private-referee', refereeToken: 'private-invite', refereeInviteToken: 'private-invite', joinCourt: 7, kickCfg: { locked: true }, kickBoard: { running: false }, measured: true, pendingScore: {}, scoreRetry: 2, participantHeartbeat: 3, refereeClockHandle: 4 };
  const storage = new Map([['dojang-kick-token:COURT7', 'private-participant'], ['dojang-kick-id:COURT7', 'person7'], ['dojang-referee:COURT7:7', 'private-referee']]);
  const calls = { fetches: [], close: 0, stream: 0, motion: 0, orientation: 0, wake: 0, intervals: [], timeouts: [], history: [] };
  const joinScreen = { innerHTML: '', querySelector: () => null, classList: { add() {}, remove() {} } }, notice = { textContent: '' };
  const window = { close: () => calls.close++, DojangPhoneOrientation: { stop: () => calls.orientation++, paint() {}, start() {}, isActive: () => !state.phoneEnded } };
  const bodyClasses = new Set();
  const context = vm.createContext({
    state, window, joinScreen, navigator: {}, Blob, URLSearchParams, screenWake: { message: '화면 유지' },
    location: { pathname: '/join', href: 'https://dojang.example/join?mode=kick' },
    document: { documentElement: { classList: { add() {} } }, querySelector: () => ({ classList: { add() {}, remove() {} } }), body: { classList: { toggle: (name, force) => { if (force) bodyClasses.add(name); else bodyClasses.delete(name); }, contains: name => bodyClasses.has(name) } } },
    history: { replaceState: (_, __, route) => calls.history.push(route), pushState() {} },
    sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    fetch: async (url, options) => { calls.fetches.push({ url, options }); return { ok: true }; },
    clearInterval: id => calls.intervals.push(id), clearTimeout: id => calls.timeouts.push(id),
    closeSessionEvents: () => calls.stream++, stopMotion: () => { calls.motion++; state.measured = false; },
    refreshScreenWakeLock: () => calls.wake++,
    $: selector => selector === '#phoneLeaveStatus' ? notice : null,
    esc: value => String(value), reconnectPhoneSession() {}, ensureKickLockGuards() {},
    updateJoinKickUiStatus() {}, paintWakeStatus() {}, paintPhoneSensorSettings() {},
    ...extra
  });
  vm.runInContext(['syncKickPhoneLockClass', 'drawJoin', 'endPhoneSession', 'releasePhoneConnection', 'leavePhoneSession', 'exitPhoneToHome'].map(extract).join('\n'), context);
  return { context, state, storage, calls, joinScreen, notice, bodyClasses };
}

test('kick locked and ended screens pair reconnect with 나가기; unlocked confirmation exposes only those two actions', () => {
  const h = appHarness(); h.state.joined = false; h.state.kickCfg.locked = false;
  h.context.drawJoin();
  assert.match(h.joinScreen.innerHTML, /id="phoneReconnectPreBtn"/);
  assert.match(h.joinScreen.innerHTML, /id="phoneExitBtn"[^>]*>나가기/);
  h.state.kickCfg.locked = true; h.context.drawJoin();
  assert.ok(h.bodyClasses.has('kick-phone-join'), 'join class synced');
  assert.ok(h.bodyClasses.has('kick-phone-locked'), 'lock class synced while locked');
  const confirm = h.joinScreen.innerHTML.match(/<div class="kick-unlock-confirm"[^>]*>([\s\S]*?)<\/div>/)?.[1] || '';
  assert.match(confirm, /id="kickLockReconnectBtn"/);
  assert.match(confirm, /id="kickConfirmExitBtn"[^>]*>나가기/);
  assert.equal((confirm.match(/<button\b/g) || []).length, 2);
  assert.doesNotMatch(confirm, /kickKeepLockBtn|kickFullscreenRetryBtn/);
  assert.doesNotMatch(h.context.drawJoin.toString(), /7000/);
  assert.match(extract('ensureKickLockGuards'), /popstate/);
  assert.match(extract('ensureKickLockGuards'), /beforeunload/);
  h.state.phoneEnded = true; h.context.syncKickPhoneLockClass();
  assert.equal(h.bodyClasses.has('kick-phone-locked'), false, 'lock class cleared when ended');
  h.context.drawJoin();
  assert.match(h.joinScreen.innerHTML, /id="phoneReconnectBtn"/);
  assert.match(h.joinScreen.innerHTML, /id="phoneExitBtn"[^>]*>나가기/);
  const pad = extract('drawRefereePad');
  assert.match(pad, /id="refReconnectBtn"/); assert.match(pad, /id="refExitBtn">나가기/);
});

test('leave is genuine local teardown for prejoin, active, and already-ended phones, never reload/rejoin', async () => {
  for (const mode of ['kick', 'referee', 'solo']) for (const ended of [false, true]) {
    const h = appHarness(); h.state.joinMode = mode; h.state.phoneEnded = ended;
    h.context.leavePhoneSession(); await tick();
    assert.equal(h.state.phoneLeft, true); assert.equal(h.state.phoneEnded, true); assert.equal(h.state.joined, false);
    assert.equal(h.state.kickCfg.locked, false); assert.equal(h.state.measured, false); assert.equal(h.state.pendingScore, null);
    assert.equal(h.calls.stream, 1); assert.equal(h.calls.motion, 1); assert.equal(h.calls.orientation, 1);
    assert.deepEqual(h.calls.intervals, [4, 3]); assert.deepEqual(h.calls.timeouts, [2]); assert.equal(h.storage.size, 0);
    assert.deepEqual(h.calls.history, ['/join?left=1']); assert.equal(h.state.refereeCredential, ''); assert.equal(h.state.refereeInviteToken, '');
    assert.match(h.joinScreen.innerHTML, /나갔어요/); assert.doesNotMatch(h.joinScreen.innerHTML, /도장 홈으로|private-|COURT7/); assert.match(h.joinScreen.innerHTML, /다시 접속/); assert.match(h.joinScreen.innerHTML, /나가기/);
    const previous = h.calls.fetches.length; h.context.leavePhoneSession(); assert.equal(h.calls.fetches.length, previous);
    if (mode === 'referee') {
      assert.equal(h.calls.fetches[0].url, '/api/session/COURT7/referee-leave');
      assert.equal(h.calls.fetches[0].options.headers['X-Referee-Token'], 'private-referee');
      assert.deepEqual(JSON.parse(h.calls.fetches[0].options.body), { court: 7 });
    } else if (mode === 'kick') {
      assert.equal(h.calls.fetches[0].url, '/api/session/COURT7/leave');
      assert.equal(h.calls.fetches[0].options.headers['X-Participant-Token'], 'private-participant');
    }
    if (mode === 'solo') assert.equal(h.calls.fetches.length, 0);
    assert.ok(h.calls.fetches.every(call => !call.url.includes('private-') && call.options.keepalive));
  }
});

test('leaving before kick join finishes releases delayed server seat without starting sensors or heartbeat', async () => {
  let resolveJoin; const releases = [], sensors = [];
  const h = appHarness({
    api: () => new Promise(resolve => resolveJoin = resolve), crypto: { randomUUID: () => 'new-id' },
    setInterval: () => { throw new Error('late heartbeat'); },
    applyPhoneKickState: () => { throw new Error('late state'); }
  });
  h.state.joined = false; h.state.roundId = 0;
  h.context.window.DeviceMotionEvent = {}; h.context.window.addEventListener = name => sensors.push(name);
  vm.runInContext(extract('joinAndLock'), h.context);
  h.context.releasePhoneConnection = (...args) => releases.push(args);
  const joining = h.context.joinAndLock(false); h.context.leavePhoneSession();
  resolveJoin({ participantToken: 'late-token', person: { id: 'late-id' }, kickState: { roundId: 0 } }); await joining;
  assert.equal(h.state.joined, false); assert.equal(h.state.measured, false); assert.equal(sensors.length, 0);
  assert.ok(releases.some(args => args[1] === 'kick' && args[2].token === 'late-token'));
  assert.equal(h.storage.size, 0); assert.doesNotMatch(h.joinScreen.innerHTML, /도장 홈으로/); assert.match(h.joinScreen.innerHTML, /다시 접속/); assert.match(h.joinScreen.innerHTML, /나가기/);
});

test('leave during a referee reconnect releases only that court and never reapplies delayed credential', async () => {
  let resolveConnect; const releases = [];
  const h = appHarness({ api: () => new Promise(resolve => resolveConnect = resolve), drawRefereePad() {}, connectEventsForJoin() { throw new Error('late reconnect'); } });
  h.state.joinMode = 'referee';
  vm.runInContext(extract('reconnectPhoneSession'), h.context);
  h.context.releasePhoneConnection = (...args) => releases.push(args);
  const joining = h.context.reconnectPhoneSession(); h.context.leavePhoneSession();
  resolveConnect({ refereeCredential: 'late-referee', seat: 1, arenas: { 7: { refereeGeneration: 1 } } }); await joining;
  assert.equal(h.state.joined, false); assert.equal(h.state.refereeCredential, '');
  assert.ok(releases.some(args => args[1] === 'referee' && args[2].court === 7 && args[2].credential === 'late-referee'));
  await h.context.reconnectPhoneSession(); assert.equal(h.storage.size, 0);
});

test('global visibility/online and installed fullscreen cannot auto-rejoin after leave', () => {
  const h = appHarness({ fsGuardState: { userExitedFullscreen: false, stickyFullscreen: true }, isInstalledWebApp: () => true });
  vm.runInContext(extract('shouldKeepPersistentFullscreen'), h.context);
  assert.equal(h.context.shouldKeepPersistentFullscreen(), true);
  h.context.leavePhoneSession(); assert.equal(h.context.shouldKeepPersistentFullscreen(), false);
  const visibility = app.slice(app.indexOf("document.addEventListener('visibilitychange',()=>{"), app.indexOf("document.addEventListener('pointerdown',()=>"));
  const online = app.slice(app.indexOf("window.addEventListener('online',()=>{"), app.indexOf("if(typeof MutationObserver!=="));
  assert.match(visibility, /visibilityState==='visible'&&!state.phoneEnded/); assert.match(online, /if\(state.phoneEnded\)return/);
});

function judgeHarness({ payload = { title: '대회', slot: 1, mode: 'parallel', active: null, complete: false }, status = 200, delayed = false } = {}) {
  const handlers = {}, docHandlers = {}, timers = new Set(), requests = [], calls = { releases: 0, stop: 0, close: 0, history: [] };
  let resolveFetch;
  const host = { innerHTML: '', isConnected: true, classList: { add() {}, remove() {} }, contains: () => true, querySelector: () => null, querySelectorAll: () => [], addEventListener: (type, fn) => handlers[type] = fn, removeEventListener: type => delete handlers[type] };
  const document = { activeElement: null, body: {}, visibilityState: 'visible', addEventListener: (type, fn) => docHandlers[type] = fn, removeEventListener: type => delete docHandlers[type] };
  const window = { history: { replaceState: (_, __, url) => calls.history.push(url) }, close: () => calls.close++, DojangPhoneOrientation: { start() {}, enter() {}, paint() {}, stop: () => calls.stop++ } };
  const lock = { release: async () => calls.releases++, addEventListener() {} };
  const context = vm.createContext({
    window, document, navigator: { wakeLock: { request: async () => lock } },
    location: { pathname: '/', search: '?poomsaeJudge=tournament&slot=1', hash: '#judge=private-judge' }, URLSearchParams, AbortController,
    setTimeout: fn => { timers.add(fn); return fn; }, clearTimeout: fn => timers.delete(fn),
    fetch: async (route, options) => { requests.push({ route, options }); if (delayed) await new Promise(resolve => resolveFetch = resolve); return { ok: status === 200, status, json: async () => payload }; }
  });
  vm.runInContext(read('poomsae-contest.js'), context);
  return { context, host, handlers, docHandlers, calls, timers, requests, finish: () => resolveFetch() };
}

test('poomsae pending, disconnected, waiting and complete judges always pair reconnect/leave', async () => {
  for (const options of [{ delayed: true }, { status: 403, payload: { error: 'private-judge-invalid' } }, {}, { payload: { title: '대회', mode: 'parallel', slot: 10, active: null, complete: true } }]) {
    const h = judgeHarness(options), ui = h.context.window.PoomsaeContest.mountJudge(h.host);
    if (!options.delayed) await ui.ready;
    const reconnectCount = (h.host.innerHTML.match(/data-action="reconnect"/g) || []).length;
    const leaveCount = (h.host.innerHTML.match(/data-action="leave"/g) || []).length;
    assert.ok(reconnectCount); assert.equal(leaveCount, reconnectCount);
    assert.match(h.host.innerHTML, /data-action="leave"[^>]*>나가기/); assert.doesNotMatch(h.host.innerHTML, /private-judge/);
    ui.leave(); if (options.delayed) { h.finish(); await ui.ready; }
    assert.equal(h.timers.size, 0);
  }
});

test('poomsae leave aborts pending polling and wake lock, clears local judge data and blocks stale/global resume', async () => {
  const h = judgeHarness({ delayed: true }), ui = h.context.window.PoomsaeContest.mountJudge(h.host);
  const visibility = h.docHandlers.visibilitychange, click = h.handlers.click;
  click({ target: { closest: () => ({ disabled: false, dataset: { action: 'leave' } }) } });
  h.finish(); await ui.ready; await tick();
  assert.equal(h.requests[0].options.signal.aborted, true); assert.equal(h.timers.size, 0);
  assert.equal(h.calls.stop, 1); assert.equal(h.calls.releases, 1); assert.deepEqual(h.calls.history, ['/join?left=1']);
  assert.equal(Object.keys(h.docHandlers).length, 0); assert.equal(Object.keys(h.handlers).length, 0);
  visibility(); await ui.refresh(); click({ target: { closest: () => ({ disabled: false, dataset: { action: 'reconnect' } }) } });
  assert.equal(h.requests.length, 1); assert.match(h.host.innerHTML, /나갔어요/); assert.doesNotMatch(h.host.innerHTML, /private-judge|다시 접속|정확성/);
});

test('invalid judge QR does not issue credential-less reconnect requests; leave stays usable while scoring busy', async () => {
  const h = judgeHarness(); h.context.location.hash = '';
  const ui = h.context.window.PoomsaeContest.mountJudge(h.host); await ui.ready;
  h.handlers.click({ target: { closest: () => ({ disabled: false, dataset: { action: 'reconnect' } }) } });
  assert.equal(h.requests.length, 0); assert.match(h.host.innerHTML, /전용 QR을 다시 스캔/);
  assert.match(read('poomsae-contest.js'), /button:not\(\[data-action="wake"\]\):not\(\[data-action="reconnect"\]\):not\(\[data-action="leave"\]\)/);
  ui.leave(); assert.match(h.host.innerHTML, /나갔어요/);
});

function activeJudgePayload(status = 'active') {
  const side = { presentation: 4.5, total: 8.5, accuracy: 4, deductions: [] };
  return { title: '활성 대회', slot: 1, mode: 'standard', active: { id: 'm1', epoch: 4, round: 1, status, redName: '홍', blueName: '청', poomsae: ['태극 1장'], score: { revision: 1, red: { ...side }, blue: { ...side }, submitted: false } } };
}

test('active and paused poomsae judges retain scoring UI with both reconnect and leave', async () => {
  for (const status of ['active', 'paused']) {
    const h = judgeHarness({ payload: activeJudgePayload(status) }), ui = h.context.window.PoomsaeContest.mountJudge(h.host); await ui.ready;
    assert.equal((h.host.innerHTML.match(/data-action="reconnect"/g) || []).length, 1);
    assert.equal((h.host.innerHTML.match(/data-action="leave"/g) || []).length, 1);
    assert.match(h.host.innerHTML, /정확성|연출성/); assert.match(h.host.innerHTML, /태극 1장/);
    if (status === 'paused') assert.match(h.host.innerHTML, /채점 일시정지 중 · 입력한 점수는 유지/);
    ui.leave(); assert.doesNotMatch(h.host.innerHTML, /정확성|다시 접속/);
  }
});

test('poomsae leave remains available during score submission and ignores its delayed result', async () => {
  const h = judgeHarness({ payload: activeJudgePayload() }), ui = h.context.window.PoomsaeContest.mountJudge(h.host); await ui.ready;
  let finishScore, signal;
  h.context.fetch = async (route, options) => {
    signal = options.signal; assert.match(route, /\/score$/);
    await new Promise(resolve => finishScore = resolve);
    return { ok: true, json: async () => activeJudgePayload() };
  };
  h.handlers.click({ target: { closest: () => ({ disabled: false, dataset: { action: 'deduct', side: 'red', amount: '1' } }) } });
  await tick(); assert.ok(signal);
  h.handlers.click({ target: { closest: () => ({ disabled: false, dataset: { action: 'leave' } }) } });
  finishScore(); await tick();
  assert.equal(signal.aborted, true); assert.equal(h.timers.size, 0);
  assert.match(h.host.innerHTML, /나갔어요/); assert.doesNotMatch(h.host.innerHTML, /다시 접속|정확성/);
});
