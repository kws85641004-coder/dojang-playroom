const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const vm = require('node:vm');
const { spawn } = require('node:child_process');

const repo = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(repo, 'app.js'), 'utf8');
const defaults = { threshold: 18, cooldown: 450, powerScale: 1 };
const chosen = { threshold: 75, cooldown: 800, powerScale: 1.8 };
const plain = value => JSON.parse(JSON.stringify(value));
const person = (id, team) => ({ id, team, name: `${team}팀`, hits: team + 2, best: 150, power: 100, sensorOverride: null, sensorSettings: { ...defaults } });

function harness() {
  const state = {
    session: 'TEST', coachToken: 'coach', roundId: 0, kickSettingsVersion: 0,
    kickCfg: { ...defaults }, kickGlobalDraft: { ...defaults }, kickGlobalDirty: false,
    kickPersonDrafts: {}, kickTargetId: 'a', kickSelectedIds: ['a', 'b'],
    kickGlobalOpen: false, kickIndividualOpen: true, kickSettingsSaving: false,
    kickBoard: { teamCount: 18 }, people: { a: person('a', 1), b: person('b', 2), c: person('c', 3) }
  };
  const calls = [], messages = [], writes = [], nodes = {};
  const context = vm.createContext({
    state, console, document: { querySelectorAll: () => [] },
    localStorage: { getItem: () => null, setItem: (...args) => writes.push(args) },
    $: selector => nodes[selector.slice(1)], esc: value => String(value).replace(/[&"<>]/g, character => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[character]),
    isKickVisible: () => false, drawKick() {}, toast: message => messages.push(message),
    api: async (endpoint, body) => {
      calls.push({ endpoint, body: plain(body) });
      const people = plain(state.people);
      const ids = body.participantIds || [body.participantId];
      if (body.scope === 'global') {
        for (const p of Object.values(people)) { p.sensorOverride = null; p.sensorSettings = { threshold: body.threshold, cooldown: body.cooldown, powerScale: body.powerScale }; }
      } else {
        for (const id of ids) {
          people[id].sensorOverride = body.scope === 'restore' ? null : { threshold: body.threshold, cooldown: body.cooldown, powerScale: body.powerScale };
          people[id].sensorSettings = people[id].sensorOverride || { ...defaults };
        }
      }
      return { type: 'kick-settings', people, kickState: { ...state.kickCfg, ...(body.scope === 'global' ? { threshold: body.threshold, cooldown: body.cooldown, powerScale: body.powerScale } : {}), settingsVersion: state.kickSettingsVersion + 1, roundId: 0 } };
    }
  });
  vm.runInContext(source.slice(source.indexOf('const KICK_GLOBAL_STORAGE_KEY'), source.indexOf('function normalizeDodgePower')), context);
  vm.runInContext(source.slice(source.indexOf('function effectivePersonKickSettings'), source.indexOf('function stopKickBoardTimer')), context);
  return { context, state, calls, messages, writes, nodes };
}

function editIndividual(h, settings = chosen) {
  const draft = h.context.getKickPersonDraft(h.state.kickTargetId);
  draft.values = { ...settings }; draft.dirty = true;
}

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test('sensor controls are compact launchers with number-only modals, visible bounds and connected-team checkboxes', () => {
  const h = harness();
  const markup = h.context.kickSettingsMarkup();
  assert.match(markup, /<summary class="kick-settings-launch"[^>]*>전체 센서 설정<\/summary>/);
  assert.match(markup, /<summary class="kick-settings-launch"[^>]*>팀별 센서 설정<\/summary>/);
  assert.equal((markup.match(/role="dialog" aria-modal="true"/g) || []).length, 2);
  assert.equal((markup.match(/type="number"/g) || []).length, 6);
  assert.doesNotMatch(markup, /type="range"|class="kick-calibration"/);
  for (const prefix of ['coach', 'person']) {
    assert.match(markup, new RegExp(`id="${prefix}RngThreshold"[^>]*min="1" max="150"`));
    assert.match(markup, new RegExp(`id="${prefix}RngCooldown"[^>]*min="100" max="2000"`));
    assert.match(markup, new RegExp(`id="${prefix}RngPower"[^>]*min="0.01" max="3"`));
  }
  assert.match(markup, /1~150/); assert.match(markup, /100~2000/); assert.match(markup, /0.01~3/);
  assert.equal((markup.match(/type="checkbox" data-kick-select=/g) || []).length, 3, '18 board slots do not create 18 selectable targets');
  assert.match(markup, /data-kick-select="a"[^>]*checked/);
  assert.match(markup, /data-kick-select="b"[^>]*checked/);
  assert.doesNotMatch(markup, /data-kick-select="c"[^>]*checked/);
  assert.match(markup, /전체 저장은 현재 모든 참가자에게 적용하고 개별 설정을 해제/);
  const css = fs.readFileSync(path.join(repo, 'ifirst-upgrade.css'), 'utf8');
  assert.match(css, /body\.ifirst-fixed-1610 #app \.kick-settings-overlay \{ position: absolute !important; inset: 0 !important; \}/);
  assert.match(css, /width: 1280px !important/); assert.match(css, /height: 720px !important/);
  assert.match(css, /\.kick-settings-dialog \.kick-calibration-fields label \{[^}]*font-size: 22px/);
});

test('one atomic request applies a shared draft to multiple selected teams without changing others, scores or global storage', async () => {
  const h = harness(); editIndividual(h);
  h.state.kickSelectedIds.push('a');
  const before = plain(h.state.people);
  assert.equal(await h.context.saveCoachKickSettings('participant'), true);
  assert.deepEqual(h.calls, [{ endpoint: '/api/session/TEST/kick-settings', body: { scope: 'participant', participantIds: ['a', 'b'], ...chosen, expectedSettingsVersion: 0 } }]);
  for (const id of ['a', 'b']) {
    assert.deepEqual(plain(h.state.people[id].sensorSettings), chosen);
    assert.deepEqual(plain(h.state.people[id].sensorOverride), chosen);
    assert.equal(h.state.kickPersonDrafts[id].dirty, false);
    for (const key of ['id', 'team', 'hits', 'best', 'power']) assert.equal(h.state.people[id][key], before[id][key]);
  }
  assert.deepEqual(plain(h.state.people.c), before.c);
  assert.deepEqual(plain(h.state.kickCfg), defaults);
  assert.equal(h.writes.length, 0);
  assert.match(h.state.kickIndividualFeedback, /2팀.*저장/);
  assert.equal(h.state.kickSettingsSaving, false);
});

test('client rejects empty selection, disconnected selections and every malformed numeric draft without sending a write', async () => {
  for (const ids of [[], ['a', 'gone'], ['gone']]) {
    const h = harness(); editIndividual(h); h.state.kickSelectedIds = ids;
    assert.equal(await h.context.saveCoachKickSettings('participant'), false);
    assert.equal(h.calls.length, 0); assert.equal(h.writes.length, 0);
    assert.match(h.messages[0], /선택|연결/);
    assert.deepEqual(plain(h.state.kickPersonDrafts.a.values), chosen);
  }
  for (const invalid of [{ threshold: 0 }, { threshold: 151 }, { threshold: NaN }, { threshold: '18' }, { cooldown: 99 }, { cooldown: 2001 }, { cooldown: Infinity }, { powerScale: 0 }, { powerScale: 3.01 }, { powerScale: null }]) {
    for (const scope of ['participant', 'global']) {
      const h = harness(); editIndividual(h, { ...chosen, ...invalid });
      h.state.kickGlobalDraft = { ...defaults, ...invalid }; h.state.kickGlobalDirty = true;
      assert.equal(await h.context.saveCoachKickSettings(scope), false, `${scope} ${JSON.stringify(invalid)}`);
      assert.equal(h.calls.length, 0);
      assert.match(h.messages[0], /1~150.*100~2000.*0.01~3/);
    }
  }
  const h = harness(); h.state.coachToken = '';
  assert.equal(await h.context.saveCoachKickSettings('global'), false);
  assert.equal(h.calls.length, 0); assert.match(h.messages[0], /코치.*권한/);
});

test('selection changes retain a shared draft, choose only existing teams, and participant reset clears selection without losing global edits', () => {
  const h = harness(); editIndividual(h);
  h.context.setKickParticipantSelection(['b', 'c', 'b']);
  assert.deepEqual(plain(h.state.kickSelectedIds), ['b', 'c']);
  assert.equal(h.state.kickTargetId, 'b');
  assert.deepEqual(plain(h.state.kickPersonDrafts.b.values), chosen);
  assert.equal(h.state.kickPersonDrafts.b.dirty, true);
  h.context.setKickParticipantSelection(Object.keys(h.state.people));
  assert.deepEqual(plain(h.state.kickSelectedIds), ['a', 'b', 'c']);
  h.state.kickGlobalDraft.threshold = 64; h.state.kickGlobalDirty = true;
  h.context.applyCoachKickSnapshot({ type: 'participants-reset', people: {}, kickState: { ...defaults, roundId: 1, settingsVersion: 0 } });
  assert.deepEqual(plain(h.state.kickSelectedIds), []); assert.equal(h.state.kickTargetId, '');
  assert.deepEqual(plain(h.state.kickPersonDrafts), {}); assert.equal(h.state.kickGlobalDraft.threshold, 64);
});

test('single selection keeps the existing participant API and batch restore does not require numeric values', async () => {
  const h = harness(); editIndividual(h); h.state.kickSelectedIds = ['a'];
  assert.equal(await h.context.saveCoachKickSettings('participant'), true);
  assert.equal(h.calls[0].body.participantId, 'a'); assert.equal(h.calls[0].body.participantIds, undefined);
  h.state.kickSelectedIds = ['a', 'b']; h.state.kickPersonDrafts.a.values.threshold = NaN;
  assert.equal(await h.context.saveCoachKickSettings('restore'), true);
  assert.deepEqual(h.calls[1].body, { scope: 'restore', participantIds: ['a', 'b'], expectedSettingsVersion: 1 });
  assert.equal(h.state.people.a.sensorOverride, null); assert.equal(h.state.people.b.sensorOverride, null);
  assert.deepEqual(plain(h.state.people.a.sensorSettings), defaults);
  assert.match(h.state.kickIndividualFeedback, /2팀.*복원/);
});

test('in-flight saves lock selection and competing writes; delayed older snapshots do not clear or persist drafts', async () => {
  const h = harness(), waiting = deferred();
  h.state.kickGlobalDraft = { ...chosen }; h.state.kickGlobalDirty = true;
  h.context.api = async (endpoint, body) => { h.calls.push({ endpoint, body: plain(body) }); return waiting.promise; };
  const save = h.context.saveCoachKickSettings('global');
  assert.equal(h.state.kickSettingsSaving, 'global');
  assert.equal(await h.context.saveCoachKickSettings('participant'), false);
  assert.equal(await h.context.saveCoachKickSettings('global'), false);
  h.context.setKickParticipantSelection([]); assert.deepEqual(plain(h.state.kickSelectedIds), ['a', 'b']);
  h.context.applyCoachKickSnapshot({ type: 'kick-settings', people: plain(h.state.people), kickState: { ...defaults, threshold: 10, settingsVersion: 2, roundId: 0 } });
  waiting.resolve({ type: 'kick-settings', people: {}, kickState: { ...chosen, settingsVersion: 1, roundId: 0 } });
  assert.equal(await save, false); assert.equal(h.calls.length, 1);
  assert.deepEqual(plain(h.state.kickGlobalDraft), chosen); assert.equal(h.state.kickGlobalDirty, true);
  assert.equal(h.state.kickCfg.threshold, 10); assert.equal(h.state.kickSettingsVersion, 2);
  assert.ok(h.state.people.a); assert.equal(h.writes.length, 0);
  assert.match(h.messages[0], /최신 설정.*초안/);
});

test('a session or coach-token change makes an old save inert; another request lock is never cleared by its finally', async () => {
  for (const key of ['session', 'coachToken']) {
    const h = harness(), waiting = deferred(); editIndividual(h);
    h.context.api = () => waiting.promise;
    const save = h.context.saveCoachKickSettings('participant');
    h.state[key] = 'NEW';
    waiting.resolve({ people: {}, kickState: { ...chosen, settingsVersion: 1, roundId: 0 } });
    assert.equal(await save, false); assert.ok(h.state.people.a); assert.equal(h.state.kickSettingsVersion, 0);
    assert.equal(h.state.kickPersonDrafts.a.dirty, true); assert.equal(h.writes.length, 0); assert.equal(h.messages.length, 0);
  }
  const h = harness(), waiting = deferred(); editIndividual(h); h.context.api = () => waiting.promise;
  const save = h.context.saveCoachKickSettings('participant');
  const newer = {}; h.state.kickSettingsRequest = newer; h.state.kickSettingsSaving = 'global';
  waiting.resolve({ kickState: { ...chosen, settingsVersion: 1 }, people: {} });
  assert.equal(await save, false); assert.equal(h.state.kickSettingsRequest, newer); assert.equal(h.state.kickSettingsSaving, 'global');
});

test('conflict and network errors keep the shared draft and produce actionable persistent feedback', async () => {
  const h = harness(); editIndividual(h);
  h.context.api = async () => { throw Object.assign(new Error('settings_changed'), { detail: { people: plain(h.state.people), kickState: { ...defaults, threshold: 40, settingsVersion: 2, roundId: 0 } } }); };
  assert.equal(await h.context.saveCoachKickSettings('participant'), false);
  assert.equal(h.state.kickSettingsVersion, 2); assert.equal(h.state.kickPersonDrafts.a.dirty, true);
  assert.deepEqual(plain(h.state.kickPersonDrafts.a.values), chosen);
  assert.match(h.state.kickIndividualFeedback, /먼저 저장.*초안은 유지/);
  h.context.api = async () => { throw new Error('offline'); };
  assert.equal(await h.context.saveCoachKickSettings('participant'), false);
  assert.match(h.state.kickIndividualFeedback, /초안은 유지.*다시 저장/);
  assert.equal(h.writes.length, 0);
});

test('numeric editing rejects a blank value and restores focused input text across coach redraws', () => {
  const h = harness(), ids = ['kickGlobalSettings', 'kickIndividualSettings', 'kickParticipantSel', 'kickGlobalSaveBtn', 'kickIndividualSaveBtn', 'kickIndividualRestoreBtn'];
  for (const id of ids) h.nodes[id] = {};
  const input = { id: 'personRngThreshold', value: '', dataset: { kickSensor: 'threshold', scope: 'participant' }, closest: () => true, focus() { this.focused = true; } };
  const host = { querySelector: selector => selector === '#personRngThreshold' ? input : h.nodes[selector.slice(1)], querySelectorAll: () => [input] };
  h.context.bindKickSettings(host);
  input.oninput({ target: input }); assert.ok(Number.isNaN(h.state.kickPersonDrafts.a.values.threshold));
  assert.equal(h.state.kickPersonDrafts.a.dirty, true); assert.equal(h.calls.length, 0);
  h.context.document.activeElement = input;
  const focus = h.context.captureKickSettingsFocus(); input.value = '999';
  h.context.restoreKickSettingsFocus(host, focus);
  assert.equal(input.value, ''); assert.equal(input.focused, true);
  h.state.kickSettingsSaving = 'global'; input.value = '30'; input.oninput({ target: input });
  assert.ok(Number.isNaN(h.state.kickPersonDrafts.a.values.threshold), 'saving locks input handlers too');
  const dialog = { focus() { this.focused = true; } }; input.disabled = true;
  h.context.restoreKickSettingsFocus({ querySelector: selector => selector === '#dialog' ? dialog : input }, { id: input.id, dialogId: 'dialog' });
  assert.equal(dialog.focused, true, 'disabled saved input returns focus to the modal, not the board');
});

test('launchers open only one modal; close, backdrop, Escape and Tab preserve modal focus without writing', () => {
  const h = harness();
  const node = (id, dataset = {}) => ({ id, dataset, open: false, focus() { h.context.document.activeElement = this; }, addEventListener(type, handler) { this[type] = handler; } });
  const globalSummary = node('globalSummary'), individualSummary = node('individualSummary');
  const globalClose = node('', { kickSettingsClose: 'Global' }), individualClose = node('', { kickSettingsClose: 'Individual' });
  const globalOverlay = node('', { kickBackdrop: 'Global' });
  const first = node('first'), last = node('last');
  const globalDialog = node('kickGlobalDialog'), individualDialog = node('kickIndividualDialog');
  globalDialog.querySelectorAll = () => [first, last]; individualDialog.querySelectorAll = () => [individualClose];
  const globalPanel = node('kickGlobalSettings'), individualPanel = node('kickIndividualSettings');
  globalPanel.querySelector = selector => selector === 'summary' ? globalSummary : globalDialog;
  individualPanel.querySelector = selector => selector === 'summary' ? individualSummary : individualDialog;
  Object.assign(h.nodes, { kickGlobalSettings: globalPanel, kickIndividualSettings: individualPanel, kickParticipantSel: node('kickParticipantSel'),
    kickGlobalSaveBtn: node('kickGlobalSaveBtn'), kickIndividualSaveBtn: node('kickIndividualSaveBtn'), kickIndividualRestoreBtn: node('kickIndividualRestoreBtn') });
  const host = { querySelector: selector => h.nodes[selector.slice(1)], querySelectorAll: selector => ({
    '[data-kick-settings-close]': [globalClose, individualClose], '[data-kick-backdrop]': [globalOverlay], '.kick-settings-dialog': [globalDialog, individualDialog]
  })[selector] || [] };
  h.context.bindKickSettings(host);
  let prevented = 0; const event = { preventDefault() { prevented++; }, stopPropagation() {} };
  globalSummary.click(event);
  assert.equal(globalPanel.open, true); assert.equal(h.state.kickGlobalOpen, true);
  assert.equal(individualPanel.open, false); assert.equal(h.state.kickIndividualOpen, false);
  assert.equal(h.context.document.activeElement, globalDialog);
  h.context.document.activeElement = last; globalDialog.onkeydown({ ...event, key: 'Tab', shiftKey: false });
  assert.equal(h.context.document.activeElement, first);
  globalDialog.onkeydown({ ...event, key: 'Tab', shiftKey: true }); assert.equal(h.context.document.activeElement, last);
  globalOverlay.onclick({ target: globalDialog }); assert.equal(globalPanel.open, true, 'dialog contents do not close the popup');
  globalDialog.onkeydown({ ...event, key: 'Escape' });
  assert.equal(globalPanel.open, false); assert.equal(h.state.kickGlobalOpen, false); assert.equal(h.context.document.activeElement, globalSummary);
  globalSummary.click(event); individualSummary.click(event);
  assert.equal(globalPanel.open, false); assert.equal(individualPanel.open, true);
  individualClose.onclick(); assert.equal(individualPanel.open, false); assert.equal(h.context.document.activeElement, individualSummary);
  globalSummary.click(event); globalOverlay.onclick({ target: globalOverlay }); assert.equal(globalPanel.open, false);
  globalSummary.click(event); globalClose.onclick(); assert.equal(globalPanel.open, false);
  assert.ok(prevented >= 6); assert.equal(h.calls.length, 0);
});

async function server(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'batch7-sensors-'));
  for (const file of ['server.js', 'poomsae-contest-api.js', 'annual-fitness.js', 'annual-timeline-api.js', 'vehicle-tracker-api.js', 'face-profiles.js']) fs.copyFileSync(path.join(repo, file), path.join(directory, file));
  fs.writeFileSync(path.join(directory, 'index.html'), '<!doctype html><title>isolated sensor tests</title>');
  const reserve = net.createServer(); await new Promise(resolve => reserve.listen(0, '127.0.0.1', resolve));
  const port = reserve.address().port; await new Promise(resolve => reserve.close(resolve));
  const child = spawn(process.execPath, ['server.js'], { cwd: directory, env: { PATH: process.env.PATH, PORT: String(port), NODE_ENV: 'test' }, stdio: 'ignore' });
  t.after(async () => {
    if (child.exitCode === null) { const closed = new Promise(resolve => child.once('exit', resolve)); child.kill('SIGTERM'); await closed; }
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (child.exitCode !== null) throw new Error(`isolated server exited: ${child.exitCode}`);
    try { if ((await fetch(`${base}/_app/health`)).ok) return base; } catch {}
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw new Error('isolated sensor server did not start');
}

async function session(base) {
  const created = await (await fetch(`${base}/api/session`, { method: 'POST', body: '{}' })).json();
  const post = (action, body = {}, token = created.coachToken, role = 'Coach') => fetch(`${base}/api/session/${created.code}/${action}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { [`X-${role}-Token`]: token } : {}) },
    body: JSON.stringify(action === 'join' && !('joinToken' in body) ? { joinToken: created.joinToken, ...body } : body)
  });
  await post('kick-sync', { teamCount: 4, running: true });
  const a = await (await post('join', { id: 'a' }, '')).json();
  const b = await (await post('join', { id: 'b' }, '')).json();
  const c = await (await post('join', { id: 'c' }, '')).json();
  return { ...created, post, a, b, c };
}

test('batch server saves and restores only selected connected teams once, preserves scores and capabilities, and global reset still wins', async t => {
  const s = await session(await server(t));
  await s.post('kick', { id: 'a', hits: 7, power: 350, best: 350, roundId: 0 }, s.a.participantToken, 'Participant');
  const response = await s.post('kick-settings', { scope: 'participant', participantIds: ['a', 'b'], ...chosen, expectedSettingsVersion: 0 });
  assert.equal(response.status, 200); const applied = await response.json();
  assert.equal(applied.kickState.settingsVersion, 1); assert.equal(applied.kickState.running, true);
  assert.equal(applied.kickState.teamCount, 4); assert.equal(applied.kickState.roundId, 0);
  for (const id of ['a', 'b']) { assert.deepEqual(applied.people[id].sensorSettings, chosen); assert.deepEqual(applied.people[id].sensorOverride, chosen); }
  assert.deepEqual(applied.people.c.sensorSettings, defaults); assert.equal(applied.people.c.sensorOverride, null);
  assert.equal(applied.people.a.hits, 7); assert.equal(applied.people.a.best, 350); assert.equal(applied.people.a.power, 350); assert.equal(applied.people.a.team, 1);
  assert.ok(!JSON.stringify(applied).includes(s.coachToken)); assert.ok(!JSON.stringify(applied).includes(s.a.participantToken));
  const heartbeat = await (await s.post('heartbeat', { id: 'a' }, s.a.participantToken, 'Participant')).json();
  assert.deepEqual(heartbeat.person.sensorSettings, chosen);
  const restored = await (await s.post('kick-settings', { scope: 'restore', participantIds: ['a', 'b'], expectedSettingsVersion: 1 })).json();
  assert.equal(restored.kickState.settingsVersion, 2); assert.equal(restored.people.a.sensorOverride, null); assert.equal(restored.people.b.sensorOverride, null);
  await s.post('kick-settings', { scope: 'participant', participantIds: ['a', 'b'], ...chosen });
  const global = { threshold: 1, cooldown: 100, powerScale: 0.01 };
  const reset = await (await s.post('kick-settings', { scope: 'global', ...global })).json();
  for (const p of Object.values(reset.people)) { assert.equal(p.sensorOverride, null); assert.deepEqual(p.sensorSettings, global); }
  const future = await (await s.post('join', { id: 'd' }, '')).json(); assert.deepEqual(future.person.sensorSettings, global);
  assert.equal(reset.people.a.hits, 7);
});

test('batch server rejects unauthorized, malformed, duplicate or disconnected selections atomically', async t => {
  const s = await session(await server(t));
  const body = { scope: 'participant', participantIds: ['a', 'b'], ...chosen };
  for (const scope of ['participant', 'restore']) {
    for (const [token, role] of [['', 'Coach'], [s.a.participantToken, 'Participant'], [s.refereeTokens[1], 'Referee'], ['wrong', 'Coach']]) {
      assert.equal((await s.post('kick-settings', { ...body, scope }, token, role)).status, 403);
    }
  }
  for (const ids of [[], ['a', 'a'], 'a', null, ['a', 2], ['a', {}], Array.from({ length: 21 }, (_, i) => `id${i}`)]) {
    assert.equal((await s.post('kick-settings', { ...body, participantIds: ids })).status, 400, JSON.stringify(ids));
  }
  assert.equal((await s.post('kick-settings', { ...body, participantId: 'a' })).status, 400, 'ambiguous batch/single payload rejected');
  for (const invalid of [{ threshold: 0 }, { threshold: 151 }, { threshold: '18' }, { cooldown: 99 }, { cooldown: 2001 }, { powerScale: null }, { powerScale: 3.01 }]) {
    assert.equal((await s.post('kick-settings', { ...body, ...invalid })).status, 400);
  }
  assert.equal((await s.post('kick-settings', { ...body, participantIds: ['a', 'unconnected-slot'] })).status, 404);
  await s.post('leave', { id: 'b' }, s.b.participantToken, 'Participant');
  const replacement = await (await s.post('join', { id: 'replacement' }, '')).json(); assert.equal(replacement.person.team, 2);
  assert.equal((await s.post('kick-settings', body)).status, 404, 'departed identity cannot apply to its slot replacement');
  const unchanged = await (await s.post('heartbeat', { id: 'a' }, s.a.participantToken, 'Participant')).json();
  assert.equal(unchanged.kickState.settingsVersion, 0); assert.equal(unchanged.person.sensorOverride, null); assert.deepEqual(unchanged.person.sensorSettings, defaults);
});

test('batch version conflicts serialize competing coach writes with one winner and no partial mutation', async t => {
  const s = await session(await server(t));
  const responses = await Promise.all([
    s.post('kick-settings', { scope: 'participant', participantIds: ['a', 'b'], ...chosen, expectedSettingsVersion: 0 }),
    s.post('kick-settings', { scope: 'global', ...defaults, threshold: 33, expectedSettingsVersion: 0 })
  ]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  const winner = await responses.find(r => r.status === 200).json();
  const conflict = await responses.find(r => r.status === 409).json();
  assert.equal(winner.kickState.settingsVersion, 1); assert.equal(conflict.error, 'settings_changed');
  assert.deepEqual(conflict.people, winner.people); assert.deepEqual(conflict.kickState, winner.kickState);
  assert.ok(!JSON.stringify(conflict).includes(s.coachToken));
  for (const expectedSettingsVersion of [-1, 0.5, '1', null]) {
    assert.equal((await s.post('kick-settings', { scope: 'restore', participantIds: ['a', 'b'], expectedSettingsVersion })).status, 400);
  }
  const heartbeat = await (await s.post('heartbeat', { id: 'a' }, s.a.participantToken, 'Participant')).json();
  assert.equal(heartbeat.kickState.settingsVersion, 1);
});
