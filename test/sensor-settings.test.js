const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const vm = require('node:vm');
const repo = path.join(__dirname, '..');
const defaults = { threshold: 18, cooldown: 450, powerScale: 1 };
const plain = value => JSON.parse(JSON.stringify(value));
const settingsOf = value => ({ threshold: value.threshold, cooldown: value.cooldown, powerScale: value.powerScale });

async function startServer(t, directory = repo) {
  const reserve = net.createServer();
  await new Promise(resolve => reserve.listen(0, '127.0.0.1', resolve));
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  const child = spawn(process.execPath, [path.join(directory, 'server.js')], {
    cwd: directory, env: { ...process.env, PORT: String(port), NODE_ENV: 'test' }, stdio: 'ignore'
  });
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw new Error(`server exited: ${child.exitCode}`);
    try { if ((await fetch(base + '/_app/health')).ok) return base; } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('server did not become ready');
}

async function createSession(base, kickDefaults) {
  const response = await fetch(base + '/api/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(kickDefaults ? { kickDefaults } : {})
  });
  assert.equal(response.status, 200);
  const session = await response.json();
  const prefix = `${base}/api/session/${session.code}`;
  const post = (action, body, token, role = 'Participant') => fetch(`${prefix}/${action}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { [`X-${role}-Token`]: token } : {}) },
    body: JSON.stringify(action === 'join' && !(body && 'joinToken' in body) ? { joinToken: session.joinToken, ...(body || {}) } : (body || {}))
  });
  return { ...session, prefix, post, coach: (action, body) => post(action, body, session.coachToken, 'Coach') };
}

async function openEvents(t, prefix) {
  const controller = new AbortController();
  t.after(() => controller.abort());
  const response = await fetch(prefix + '/events', { signal: controller.signal });
  const reader = response.body.getReader();
  let buffer = '';
  return async () => {
    for (;;) {
      const end = buffer.indexOf('\n\n');
      if (end >= 0) {
        const block = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        const data = block.match(/^data: (.*)$/m);
        if (data && !block.startsWith('event: heartbeat')) return JSON.parse(data[1]);
      } else {
        const chunk = await reader.read();
        if (chunk.done) throw new Error('SSE closed unexpectedly');
        buffer += Buffer.from(chunk.value).toString();
      }
    }
  };
}

test('coach settings save applies everyone, clears overrides, preserves records and initializes future joins', async t => {
  const base = await startServer(t);
  const savedDefaults = { threshold: 7, cooldown: 250, powerScale: 0.4 };
  const session = await createSession(base, savedDefaults);
  assert.deepEqual(settingsOf(session.kickState), savedDefaults);
  await session.coach('kick-sync', { teamCount: 3, running: true });
  const a = await (await session.post('join', { id: 'sensor-a' })).json();
  const b = await (await session.post('join', { id: 'sensor-b' })).json();
  assert.deepEqual(a.person.sensorSettings, savedDefaults);
  await session.post('kick', { id: 'sensor-a', hits: 5, best: 180, power: 140, roundId: 0 }, a.participantToken);
  await session.coach('arena-sync', { court: 1, active: true, blueScore: 8, redScore: 3 });
  const individual = { threshold: 90, cooldown: 1500, powerScale: 2.3 };
  const changed = await (await session.coach('kick-settings', { scope: 'participant', participantId: 'sensor-a', ...individual })).json();
  assert.deepEqual(changed.people['sensor-a'].sensorOverride, individual);
  assert.deepEqual(changed.people['sensor-a'].sensorSettings, individual);
  assert.deepEqual(changed.people['sensor-b'].sensorSettings, savedDefaults);
  const records = person => ({ id: person.id, team: person.team, name: person.name, hits: person.hits, best: person.best, power: person.power });
  const before = records(changed.people['sensor-a']);
  const global = { threshold: 1, cooldown: 100, powerScale: 0.01 };
  const response = await session.coach('kick-settings', { scope: 'global', ...global });
  assert.equal(response.status, 200);
  const applied = await response.json();
  assert.equal(applied.type, 'kick-settings');
  assert.equal(applied.kickState.running, true);
  assert.equal(applied.kickState.teamCount, 3);
  assert.equal(applied.kickState.roundId, 0);
  assert.deepEqual(records(applied.people['sensor-a']), before, 'settings never reset score statistics or team identity');
  assert.equal(applied.arenas[1].blueScore, 8);
  assert.equal(applied.arenas[1].redScore, 3);
  for (const person of Object.values(applied.people)) {
    assert.equal(person.sensorOverride, null);
    assert.deepEqual(person.sensorSettings, global);
  }
  const future = await (await session.post('join', { id: 'sensor-c' })).json();
  assert.deepEqual(future.person.sensorSettings, global);
  assert.equal(future.person.team, 3);
  const recovered = await (await session.post('join', { id: 'sensor-a' }, a.participantToken)).json();
  assert.deepEqual(records(recovered.person), before);
  assert.equal(recovered.participantToken, a.participantToken);
  assert.equal((await session.post('heartbeat', { id: 'sensor-b' }, b.participantToken)).status, 200);
});

test('individual override survives heartbeat, SSE reconnect, running/team sync and round reset; restore and participant reset clear it', async t => {
  const base = await startServer(t);
  const session = await createSession(base);
  await session.coach('kick-sync', { teamCount: 2 });
  const a = await (await session.post('join', { id: 'override-a' })).json();
  const b = await (await session.post('join', { id: 'override-b' })).json();
  const next = await openEvents(t, session.prefix);
  await next();
  const individual = { threshold: 150, cooldown: 2000, powerScale: 3 };
  await session.coach('kick-settings', { scope: 'participant', participantId: 'override-a', ...individual });
  const notice = await next();
  assert.equal(notice.type, 'kick-settings');
  assert.deepEqual(notice.people['override-a'].sensorSettings, individual);
  assert.deepEqual(notice.people['override-b'].sensorSettings, defaults);
  assert.ok(!JSON.stringify(notice).includes(a.participantToken));
  assert.ok(!JSON.stringify(notice).includes(session.coachToken));
  const heartbeat = await (await session.post('heartbeat', { id: 'override-a' }, a.participantToken)).json();
  assert.deepEqual(heartbeat.person.sensorSettings, individual);
  const reconnect = await (await session.post('join', { id: 'override-a' }, a.participantToken)).json();
  assert.deepEqual(reconnect.person.sensorOverride, individual);
  const nextReconnect = await openEvents(t, session.prefix);
  const snapshot = await nextReconnect();
  assert.deepEqual(snapshot.people['override-a'].sensorSettings, individual);
  await session.coach('kick-sync', { running: true, teamCount: 2 });
  await session.post('kick', { id: 'override-a', hits: 4, best: 500, power: 500, roundId: 0 }, a.participantToken);
  const reset = await (await session.coach('kick-reset')).json();
  assert.deepEqual(reset.people['override-a'].sensorOverride, individual);
  assert.deepEqual(reset.people['override-a'].sensorSettings, individual);
  assert.equal(reset.people['override-a'].hits, 0);
  assert.equal(reset.people['override-a'].team, 1);
  assert.equal(reset.people['override-a'].best, 0);
  assert.equal(reset.kickState.roundId, 1);
  const restored = await (await session.coach('kick-settings', { scope: 'restore', participantId: 'override-a' })).json();
  assert.equal(restored.people['override-a'].sensorOverride, null);
  assert.deepEqual(restored.people['override-a'].sensorSettings, defaults);
  assert.equal(restored.people['override-a'].hits, 0);
  assert.equal(restored.people['override-b'].team, b.person.team);
  await session.coach('kick-settings', { scope: 'participant', participantId: 'override-a', ...individual });
  const cleared = await (await session.coach('participants-reset')).json();
  assert.deepEqual(cleared.people, {});
  assert.equal((await session.post('heartbeat', { id: 'override-a' }, a.participantToken)).status, 403);
  assert.equal((await session.post('join', { id: 'override-fresh' })).status, 403, 'old QR token is dead after participants-reset');
  const fresh = await (await session.post('join', { id: 'override-fresh', joinToken: cleared.joinToken })).json();
  assert.equal(fresh.person.sensorOverride, null);
  assert.deepEqual(fresh.person.sensorSettings, defaults);
});

test('settings endpoints require coach capability and reject malformed or out-of-bounds values atomically', async t => {
  const base = await startServer(t);
  const session = await createSession(base);
  const a = await (await session.post('join', { id: 'validation-a' })).json();
  for (const scope of ['global', 'participant', 'restore']) {
    const payload = { scope, participantId: 'validation-a', ...defaults };
    assert.equal((await session.post('kick-settings', payload)).status, 403);
    assert.equal((await session.post('kick-settings', payload, a.participantToken)).status, 403);
    assert.equal((await session.post('kick-settings', payload, session.refereeTokens[1], 'Referee')).status, 403);
  }
  for (const invalid of [
    { threshold: 0 }, { threshold: 151 }, { threshold: '18' }, { threshold: null },
    { cooldown: 99 }, { cooldown: 2001 }, { cooldown: '450' },
    { powerScale: 0 }, { powerScale: 3.01 }, { powerScale: null }
  ]) {
    assert.equal((await session.coach('kick-settings', { scope: 'global', ...defaults, ...invalid })).status, 400);
    assert.equal((await session.coach('kick-settings', { scope: 'participant', participantId: 'validation-a', ...defaults, ...invalid })).status, 400);
    assert.equal((await session.coach('kick-sync', { running: true, teamCount: 8, ...invalid })).status, 400);
  }
  assert.equal((await session.coach('kick-settings', { scope: 'global', threshold: 18 })).status, 400);
  assert.equal((await session.coach('kick-settings', { scope: 'unknown', ...defaults })).status, 400);
  for (const participantId of ['missing', '__proto__', 'constructor']) {
    assert.equal((await session.coach('kick-settings', { scope: 'restore', participantId })).status, 404);
  }
  const unchanged = await (await session.post('heartbeat', { id: 'validation-a' }, a.participantToken)).json();
  assert.deepEqual(settingsOf(unchanged.kickState), defaults);
  assert.equal(unchanged.kickState.running, false);
  assert.equal(unchanged.kickState.teamCount, 1);
  assert.equal(unchanged.kickState.settingsVersion, 0);
  assert.equal(unchanged.person.sensorOverride, null);
  // Legacy explicit saves retain omitted values, and still apply globally.
  await session.coach('kick-settings', { scope: 'participant', participantId: 'validation-a', threshold: 50, cooldown: 900, powerScale: 2 });
  const legacy = await (await session.coach('kick-sync', { threshold: 10 })).json();
  assert.deepEqual(settingsOf(legacy.kickState), { ...defaults, threshold: 10 });
  assert.deepEqual(legacy.people['validation-a'].sensorSettings, { ...defaults, threshold: 10 });
  assert.equal(legacy.people['validation-a'].sensorOverride, null);
  const badCreation = await fetch(base + '/api/session', { method: 'POST', body: JSON.stringify({ kickDefaults: { ...defaults, cooldown: 99 } }) });
  assert.equal(badCreation.status, 400);
});

function coachHarness() {
  const source = fs.readFileSync(path.join(repo, 'app.js'), 'utf8');
  const storage = new Map(); const writes = []; const calls = []; const messages = [];
  const state = {
    session: 'TEST', coachToken: 'coach', kickCfg: { ...defaults, locked: false },
    kickGlobalDraft: { ...defaults }, kickGlobalDirty: false, kickPersonDrafts: {}, kickSettingsVersion: 0,
    kickTargetId: 'draft-a', kickGlobalOpen: true, kickIndividualOpen: true, kickSettingsSaving: false,
    kickBoard: { teamCount: 2, running: false }, people: {
      'draft-a': { id: 'draft-a', name: '1팀', team: 1, hits: 3, best: 160, power: 120, sensorOverride: null, sensorSettings: { ...defaults } }
    }
  };
  const nodes = Object.fromEntries(['kickGlobalSettings', 'kickIndividualSettings', 'kickParticipantSel', 'kickGlobalSaveBtn', 'kickIndividualSaveBtn', 'kickIndividualRestoreBtn', 'kickGlobalDraftStatus', 'kickIndividualDraftStatus'].map(id => [id, { textContent: '', dataset: {} }]));
  const globalInput = { value: '70', dataset: { kickSensor: 'threshold', scope: 'global' } };
  const individualInput = { value: '1.7', dataset: { kickSensor: 'powerScale', scope: 'participant' } };
  const host = { querySelector: selector => nodes[selector.slice(1)], querySelectorAll: () => [globalInput, individualInput] };
  const context = vm.createContext({
    state, console, document: { querySelectorAll: () => [] },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => { writes.push([key, value]); storage.set(key, value); } },
    $: selector => nodes[selector.slice(1)], esc: value => String(value).replace(/</g, '&lt;'),
    isKickVisible: () => false, drawKick() {}, toast: message => messages.push(message),
    api: async (endpoint, body) => { calls.push({ endpoint, body }); throw new Error('offline'); }
  });
  vm.runInContext(source.slice(source.indexOf('const KICK_GLOBAL_STORAGE_KEY'), source.indexOf('function normalizeDodgePower')), context);
  vm.runInContext(source.slice(source.indexOf('function effectivePersonKickSettings'), source.indexOf('function stopKickBoardTimer')), context);
  vm.runInContext(source.slice(source.indexOf('function syncKickStateToServer'), source.indexOf('function applyScrollLayout')), context);
  return { context, state, nodes, host, globalInput, individualInput, storage, writes, calls, messages };
}

test('range input edits drafts only, survives SSE rerenders with stable selection, and ordinary sync never carries sensor settings', () => {
  const h = coachHarness();
  h.context.bindKickSettings(h.host);
  h.globalInput.oninput({ target: h.globalInput });
  h.individualInput.onchange({ target: h.individualInput });
  assert.equal(h.calls.length, 0, 'neither input nor change saves');
  assert.deepEqual(settingsOf(h.state.kickCfg), defaults);
  assert.equal(h.state.kickGlobalDraft.threshold, 70);
  assert.equal(h.state.kickPersonDrafts['draft-a'].values.powerScale, 1.7);
  assert.match(h.nodes.kickGlobalDraftStatus.textContent, /저장되지 않은/);
  assert.match(h.nodes.kickIndividualDraftStatus.textContent, /저장되지 않은/);
  const incoming = { ...defaults, threshold: 25 };
  h.context.applyCoachKickSnapshot({ type: 'kick-settings', kickState: { ...incoming, teamCount: 2, settingsVersion: 1 }, people: {
    'draft-a': { ...h.state.people['draft-a'], hits: 4, sensorSettings: incoming }
  } });
  assert.equal(h.state.kickCfg.threshold, 25, 'SSE updates applied values, never replaces an edited draft');
  assert.equal(h.state.kickGlobalDraft.threshold, 70);
  assert.equal(h.state.kickPersonDrafts['draft-a'].values.powerScale, 1.7);
  assert.equal(h.state.kickTargetId, 'draft-a');
  const markup = h.context.kickSettingsMarkup();
  assert.match(markup, /전체 저장은 현재 모든 참가자에게 적용하고 개별 설정을 해제/);
  assert.match(markup, /id="coachRngThreshold"[^>]*value="70"/);
  assert.match(markup, /id="personRngPower"[^>]*value="1.7"/);
  assert.match(markup, /value="draft-a" selected/);
  h.context.syncKickStateToServer();
  assert.deepEqual(plain(h.calls[0].body), { running: false, teamCount: 2 });
  assert.equal(h.writes.length, 0);
  h.context.applyCoachKickSnapshot({ type: 'participants-reset', people: {}, kickState: { ...incoming, teamCount: 2, settingsVersion: 1 } });
  assert.equal(h.state.kickTargetId, '');
  assert.deepEqual(plain(h.state.kickPersonDrafts), {});
  assert.equal(h.state.kickGlobalDraft.threshold, 70, 'participant reset does not discard a global draft');
});

test('queued toggle events from removed panels cannot close the current draft panel', () => {
  const h = coachHarness();
  h.state.kickGlobalOpen = true;
  h.state.kickIndividualOpen = true;
  h.context.bindKickSettings(h.host);
  h.nodes.kickGlobalSettings.ontoggle({ target: { open: false, isConnected: false } });
  h.nodes.kickIndividualSettings.ontoggle({ target: { open: false, isConnected: false } });
  assert.equal(h.state.kickGlobalOpen, true);
  assert.equal(h.state.kickIndividualOpen, true);
  h.nodes.kickIndividualSettings.ontoggle({ target: { open: false, isConnected: true } });
  assert.equal(h.state.kickIndividualOpen, false);
});

test('failed saves keep draft and storage; only successful global save persists tablet defaults', async () => {
  const h = coachHarness();
  h.state.kickGlobalDraft.threshold = 60; h.state.kickGlobalDirty = true;
  assert.equal(await h.context.saveCoachKickSettings('global'), false);
  assert.equal(h.state.kickGlobalDraft.threshold, 60);
  assert.equal(h.state.kickCfg.threshold, 18);
  assert.equal(h.writes.length, 0);
  assert.match(h.messages[0], /초안은 유지/);
  h.context.api = async (endpoint, body) => {
    h.calls.push({ endpoint, body });
    return { type: 'kick-settings', kickState: { ...settingsOf(body), teamCount: 2, settingsVersion: 1 }, people: {
      'draft-a': { ...h.state.people['draft-a'], sensorOverride: null, sensorSettings: settingsOf(body) }
    } };
  };
  assert.equal(await h.context.saveCoachKickSettings('global'), true);
  assert.equal(h.state.kickCfg.threshold, 60);
  assert.equal(h.state.kickGlobalDirty, false);
  assert.equal(h.writes.length, 1);
  assert.deepEqual(JSON.parse(h.writes[0][1]), { ...defaults, threshold: 60 });
  assert.deepEqual(plain(h.context.loadKickGlobalDefaults()), { ...defaults, threshold: 60 });
  const individual = h.context.getKickPersonDraft('draft-a');
  individual.values.powerScale = 2.1; individual.dirty = true;
  h.context.api = async () => ({ type: 'kick-settings', kickState: { ...defaults, threshold: 60, teamCount: 2, settingsVersion: 2 }, people: {
    'draft-a': { ...h.state.people['draft-a'], sensorOverride: { ...defaults, threshold: 60, powerScale: 2.1 }, sensorSettings: { ...defaults, threshold: 60, powerScale: 2.1 } }
  } });
  assert.equal(await h.context.saveCoachKickSettings('participant'), true);
  assert.equal(h.writes.length, 1, 'individual settings never become global defaults');
  assert.equal(h.state.kickPersonDrafts['draft-a'].dirty, false);
  assert.equal(h.state.people['draft-a'].hits, 3);
  assert.equal(h.state.people['draft-a'].team, 1);
});

test('phone applies effective override, keeps it during partial events, and does not regress to older settings', () => {
  const source = fs.readFileSync(path.join(repo, 'app.js'), 'utf8');
  const state = {
    roundId: 0, hits: 3, best: 180, lastPower: 100, pendingScore: null, kickCfg: { ...defaults },
    kickBoard: { running: false }, phoneSensorOverride: null, phoneSettingsVersion: -1
  };
  const context = vm.createContext({ state, KICK_SENSOR_KEYS: ['threshold', 'cooldown', 'powerScale'],
    copyKickSettings: settingsOf, resetMotionPeak() {}, finishMotionPeak() {}, paintPhoneSensorSettings() {}, paintPhoneScores() {}, updateJoinKickUiStatus() {} });
  vm.runInContext(source.slice(source.indexOf('function applyPhoneKickState'), source.indexOf('function updateJoinKickUiStatus')), context);
  const override = { threshold: 50, cooldown: 900, powerScale: 2 };
  const person = { hits: 3, best: 180, power: 100, sensorOverride: override, sensorSettings: override };
  context.applyPhoneKickState({ ...defaults, settingsVersion: 1, roundId: 0, running: true }, person);
  assert.deepEqual(settingsOf(state.kickCfg), override);
  context.applyPhoneKickState({ ...defaults, settingsVersion: 1, roundId: 0, running: false });
  assert.deepEqual(settingsOf(state.kickCfg), override, 'a state-only event cannot erase a known override');
  context.applyPhoneKickState({ ...defaults, settingsVersion: 1, roundId: 1, running: false }, { ...person, hits: 0, best: 0, power: 0 });
  assert.deepEqual(settingsOf(state.kickCfg), override);
  assert.equal(state.hits, 0);
  const global = { threshold: 8, cooldown: 200, powerScale: 0.5 };
  context.applyPhoneKickState({ ...global, settingsVersion: 2, roundId: 1, running: false }, { ...person, hits: 0, best: 0, power: 0, sensorOverride: null, sensorSettings: global });
  assert.deepEqual(settingsOf(state.kickCfg), global);
  context.applyPhoneKickState({ ...defaults, settingsVersion: 1, roundId: 1, running: false }, person);
  assert.deepEqual(settingsOf(state.kickCfg), global, 'a delayed heartbeat cannot restore a superseded override');
  assert.equal(state.phoneSensorOverride, null);
});

test('static registration serves only regular WebP images under assets/poomsae, never metadata, sources or symlinks', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dojang-sensor-static-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const file of ['server.js', 'poomsae-contest-api.js', 'annual-fitness.js', 'annual-timeline-api.js', 'vehicle-tracker-api.js', 'face-profiles.js']) {
    fs.copyFileSync(path.join(repo, file), path.join(directory, file));
  }
  fs.writeFileSync(path.join(directory, 'index.html'), '<!doctype html><title>test</title>');
  const tree = path.join(directory, 'assets', 'poomsae', 'test-set', 'nested');
  fs.mkdirSync(tree, { recursive: true });
  const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
  const filename = path.join(tree, 'step-001.webp');
  fs.writeFileSync(filename, webp);
  fs.writeFileSync(path.join(tree, 'private.json'), '{"secret":"private"}');
  fs.writeFileSync(path.join(tree, 'source.png'), 'source');
  fs.writeFileSync(path.join(tree, 'fake.webp'), '{"secret":"disguised JSON"}');
  fs.writeFileSync(path.join(tree, 'header-only.webp'), Buffer.from('RIFF\u0014\u0000\u0000\u0000WEBP{"secret":true}'));
  fs.writeFileSync(path.join(directory, 'secret.webp'), webp);
  fs.symlinkSync(path.join(directory, 'secret.webp'), path.join(tree, 'linked.webp'));
  fs.symlinkSync(directory, path.join(tree, 'linked-directory'));
  const base = await startServer(t, directory);
  const asset = '/assets/poomsae/test-set/nested/step-001.webp';
  const response = await fetch(base + asset);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/webp');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), webp);
  for (const forbidden of ['private.json', 'source.png', 'fake.webp', 'header-only.webp', 'linked.webp', 'linked-directory/secret.webp']) {
    assert.equal((await fetch(base + '/assets/poomsae/test-set/nested/' + forbidden)).status, 404, forbidden);
  }
  for (const forbidden of ['/secret.webp', '/server.js', '/annual-fitness.js', '/annual-timeline-api.js', '/assets/poomsae/test-set/nested/%2e%2e/%2e%2e/%2e%2e/%2e%2e/server.js']) {
    assert.equal((await fetch(base + forbidden)).status, 404, forbidden);
  }
  // Replacing an allowlisted image after startup must not expose an external file.
  fs.unlinkSync(filename); fs.symlinkSync(path.join(directory, 'secret.webp'), filename);
  assert.equal((await fetch(base + asset)).status, 404);
});
