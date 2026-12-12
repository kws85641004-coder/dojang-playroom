const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'class-tools.js'), 'utf8');
const styles = fs.readFileSync(path.join(__dirname, '..', 'class-tools.css'), 'utf8');

test('gallery entry is queue-only and queue date controls wrap responsively', () => {
  const attendanceStart = source.indexOf("case 'attendance': {");
  const queueStart = source.indexOf("case 'facequeue': {");
  const specStart = source.indexOf("case 'spec': {");
  const attendanceView = source.slice(attendanceStart, queueStart);
  const queueView = source.slice(queueStart, specStart);
  assert.ok(queueView.includes('id="faceQueueGalleryBtn" class="face-gallery-entry">등록사진 보러가기</button>'));
  assert.ok(queueView.includes("$('#faceQueueGalleryBtn').onclick = () => openFaceGallery()"));
  assert.ok(queueView.includes('class="face-queue-view-btn" data-face-view='), 'waiting list offers per-student 얼굴 보기');
  assert.ok(queueView.includes('>얼굴 보기</button>'));
  assert.ok(!attendanceView.includes('등록사진 보러가기'));
  assert.ok(!attendanceView.includes('attFaceGalleryBtn'));
  assert.match(styles, /\.face-queue-date-tools\{[^}]*gap:10px;[^}]*flex-wrap:wrap/);
  assert.match(styles, /@media\(max-width:700px\)\{\.face-queue-date-tools/);
  assert.match(styles, /@media\(max-width:420px\)\{\.face-queue-date-tools/);
});

// Minimal DOM fixture: no browser, server, sheet, camera, or real student data.
function fixture() {
  const timers = new Map();
  const requests = [];
  const listeners = {};
  const observers = [];
  const toasts = [];
  let nextTimer = 0;
  const document = {
    hidden: false,
    activeElement: null,
    documentElement: {},
    addEventListener(name, fn) { listeners[name] = fn; },
    createElement() { return new Element(); }
  };
  class Element {
    constructor(id = '') {
      this.id = id;
      this.dataset = {};
      this.style = {};
      this.hidden = false;
      this.isConnected = true;
      this.children = new Map();
      this.inputs = [];
      this.value = '';
    }
    set innerHTML(html) {
      this.html = html;
      this.children = new Map();
      this.inputs = [];
      for (const match of html.matchAll(/<(input|button|select|div)[^>]*\bid="([^"]+)"[^>]*>/g)) {
        const child = new Element(match[2]);
        const value = match[0].match(/\bvalue="([^"]*)"/);
        child.value = value ? value[1] : '';
        child.disabled = /\bdisabled\b/.test(match[0]);
        if (match[1] === 'select') {
          const options = html.slice(match.index, html.indexOf('</select>', match.index));
          child.value = options.match(/<option value="([^"]+)" selected/)?.[1] || options.match(/<option value="([^"]+)"/)?.[1] || '';
        }
        this.children.set(child.id, child);
      }
      const rows = this.children.get('faceQueueRows');
      if (rows) rows.innerHTML = html.slice(html.indexOf('<div id="faceQueueRows">') + '<div id="faceQueueRows">'.length, html.lastIndexOf('</div>'));
      else {
        for (const match of html.matchAll(/<input[^>]*data-face-queue-id="([^"]+)"[^>]*>/g)) {
          const input = new Element();
          input.dataset.faceQueueId = match[1];
          input.checked = /\bchecked\b/.test(match[0]);
          this.inputs.push(input);
        }
      }
    }
    get innerHTML() { return this.html || ''; }
    querySelector(selector) { return this.children.get(selector.slice(1)) || null; }
    querySelectorAll(selector) {
      if (selector === '[data-face-queue-id]') return this.children.get('faceQueueRows')?.inputs || this.inputs;
      return [];
    }
    contains(element) { return this.inputs.includes(element); }
    focus() { document.activeElement = this; }
    getClientRects() { return this.hidden ? [] : [{}]; }
  }
  const panel = new Element('toolContent');
  panel.dataset.tool = 'facequeue';
  const context = vm.createContext({
    document,
    window: { addEventListener() {} },
    state: { navigationContext: 'operations' },
    sessionStorage: { getItem: () => 'synthetic-session', setItem() {}, removeItem() {} },
    AbortController,
    Intl,
    Date,
    console,
    $: selector => selector === '#toolContent' ? panel : panel.querySelector(selector),
    toast: message => toasts.push(message),
    playGameSound() {},
    setTimeout(fn, delay) { const id = ++nextTimer; timers.set(id, { fn, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    MutationObserver: class {
      constructor(fn) { this.fn = fn; this.connected = false; observers.push(this); }
      observe() { this.connected = true; }
      disconnect() { this.connected = false; }
    },
    fetch(url, options) {
      return new Promise((resolve, reject) => requests.push({
        url, options, reject,
        respond(data, status = 200) { resolve({ ok: status < 400, status, json: async () => data }); }
      }));
    }
  });
  vm.runInContext(source + '\nthis.tools = classTools;', context);
  context.tools.tab = 'facequeue';
  const q = context.tools.faceQueue;
  q.panel = panel;
  function fireTimer() {
    const [id, timer] = [...timers.entries()][0] || [];
    assert.ok(timer, 'a refresh timer should exist');
    assert.equal(timer.delay, 5000);
    timers.delete(id);
    timer.fn();
  }
  function mutate() { for (const observer of observers) if (observer.connected) observer.fn(); }
  return { context, q, panel, document, requests, timers, listeners, toasts, fireTimer, mutate };
}
const waiting = id => ({ id, studentName: `Synthetic ${id}`, status: 'waiting', arrivedAt: '2026-12-09T12:00:00Z' });
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
async function mount(f, entries = [waiting('a')]) {
  f.context.drawClassToolContent();
  f.requests.at(-1).respond({ entries });
  await settle();
}

test('poll requires authentication and a visible face queue, and never overlaps', async () => {
  const f = fixture();
  f.context.tools.auth.token = '';
  assert.equal(await f.context.ensureFaceQueueData(true), false);
  f.context.tools.auth.token = 'synthetic-session';
  f.document.hidden = true;
  assert.equal(await f.context.ensureFaceQueueData(true), false);
  f.document.hidden = false;
  f.context.tools.tab = 'attendance';
  assert.equal(await f.context.ensureFaceQueueData(true), false);
  f.context.tools.tab = 'facequeue';
  const first = f.context.ensureFaceQueueData(true);
  assert.equal(await f.context.ensureFaceQueueData(true), false);
  assert.equal(f.requests.length, 1);
  f.requests[0].respond({ entries: [waiting('a')] });
  assert.equal(await first, true);
});

test('refresh reconciles live waiting selection without replacing its Set or selected mark', async () => {
  const f = fixture();
  const selected = f.q.selectedIds;
  selected.add('a'); selected.add('assigned'); selected.add('gone');
  f.q.selectedMark = '5';
  const pending = f.context.ensureFaceQueueData(true);
  selected.add('b'); // Coach changes selection while the request is pending.
  f.requests[0].respond({ entries: [waiting('a'), waiting('b'), { ...waiting('assigned'), status: 'assigned' }] });
  await pending;
  assert.equal(f.q.selectedIds, selected);
  assert.deepEqual([...selected], ['a', 'b']);
  assert.equal(f.q.selectedMark, '5');
});

test('date changes discard late results, and aborted responses cannot overwrite a newer request', async () => {
  const f = fixture();
  const old = f.context.ensureFaceQueueData(true);
  f.context.tools.attendance.date = '2026-12-08';
  f.context.pauseFaceQueueRefresh();
  assert.equal(f.requests[0].options.signal.aborted, true);
  const fresh = f.context.ensureFaceQueueData(true);
  f.requests[1].respond({ entries: [waiting('new-date')] });
  await fresh;
  f.requests[0].respond({ entries: [waiting('old-date')] });
  assert.equal(await old, false);
  assert.equal(f.q.entries[0].id, 'new-date');
  assert.equal(f.q.loadedDate, '2026-12-08');
});

test('tab hiding aborts active GET and removes timers; foreground resumes, panel exit stops permanently', async () => {
  const f = fixture();
  await mount(f);
  f.fireTimer();
  assert.equal(f.requests.length, 2);
  f.document.hidden = true;
  f.listeners.visibilitychange();
  assert.equal(f.requests[1].options.signal.aborted, true);
  assert.equal(f.timers.size, 0);
  f.requests[1].respond({ entries: [waiting('stale')] });
  await settle();
  assert.equal(f.q.entries[0].id, 'a');
  f.document.hidden = false;
  f.listeners.visibilitychange();
  assert.equal(f.requests.length, 3);
  f.context.stopClassToolSessions();
  assert.equal(f.requests[2].options.signal.aborted, true);
  f.requests[2].respond({ entries: [] });
  await settle();
  f.listeners.visibilitychange();
  assert.equal(f.requests.length, 3);
  assert.equal(f.timers.size, 0);
});

test('DOM panel removal and hidden-panel mutations cancel polling', async () => {
  const f = fixture();
  await mount(f);
  f.panel.hidden = true;
  f.mutate();
  assert.equal(f.timers.size, 0);
  f.panel.hidden = false;
  f.mutate();
  assert.equal(f.requests.length, 2);
  f.panel.isConnected = false;
  f.mutate();
  assert.equal(f.requests[1].options.signal.aborted, true);
  assert.equal(f.q.panel, null);
});

test('background update retains controls, selected time, focused checkbox, and manual refresh', async () => {
  const f = fixture();
  await mount(f);
  const mark = f.panel.querySelector('#faceQueueMark');
  const date = f.panel.querySelector('#faceQueueDate');
  const refresh = f.panel.querySelector('#faceQueueRefresh');
  mark.value = '4'; mark.onchange({ target: mark });
  const input = f.panel.querySelectorAll('[data-face-queue-id]')[0];
  input.checked = true; input.focus(); input.onchange();
  f.fireTimer();
  f.requests[1].respond({ entries: [waiting('a'), waiting('b')] });
  await settle();
  assert.equal(f.panel.querySelector('#faceQueueMark'), mark);
  assert.equal(f.panel.querySelector('#faceQueueDate'), date);
  assert.equal(f.panel.querySelector('#faceQueueRefresh'), refresh);
  assert.equal(mark.value, '4');
  assert.equal(f.document.activeElement.dataset.faceQueueId, 'a');
  assert.equal(f.q.selectedIds.has('a'), true);
  assert.equal(f.toasts.length, 0);
  refresh.onclick();
  assert.equal(f.requests.length, 3);
  f.requests[2].respond({ entries: [waiting('a'), waiting('b')] });
  await settle();
  assert.equal(f.timers.size, 1);
});

test('unchanged background results retain the focused queue checkbox itself', async () => {
  const f = fixture();
  await mount(f);
  const input = f.panel.querySelectorAll('[data-face-queue-id]')[0];
  input.focus();
  f.fireTimer();
  f.requests[1].respond({ entries: [waiting('a')] });
  await settle();
  assert.equal(f.panel.querySelectorAll('[data-face-queue-id]')[0], input);
  assert.equal(f.document.activeElement, input);
});

test('silent poll failures retain data and selection without errors or toast, then retry', async () => {
  const f = fixture();
  await mount(f);
  f.q.selectedIds.add('a');
  f.fireTimer();
  f.requests[1].reject(new Error('Synthetic offline'));
  await settle();
  assert.equal(f.q.entries[0].id, 'a');
  assert.equal(f.q.selectedIds.has('a'), true);
  assert.equal(f.q.error, '');
  assert.equal(f.toasts.length, 0);
  assert.equal(f.timers.size, 1);
});

test('session expiry gates the queue and stale aborted 401 cannot log out a newer session', async () => {
  const f = fixture();
  await mount(f);
  f.fireTimer();
  f.requests[1].respond({}, 401);
  await settle();
  assert.equal(f.context.tools.auth.token, '');
  assert.ok(f.panel.querySelector('#coachPinInput'));
  assert.equal(f.timers.size, 1); // PIN focus only; no queue timer.
  assert.equal(f.q.timer, null);
  const stale = fixture();
  const old = stale.context.ensureFaceQueueData(true);
  stale.context.stopClassToolSessions();
  stale.context.setSpecToken('new-synthetic-session');
  stale.requests[0].respond({}, 401);
  await old;
  assert.equal(stale.context.tools.auth.token, 'new-synthetic-session');
});

test('assignment is coach-only, cancels pending poll, snapshots chosen IDs/time, then refreshes GET only', async () => {
  const f = fixture();
  await mount(f, [waiting('a'), waiting('b')]);
  assert.equal(f.requests.every(request => !request.options.method), true);
  f.q.selectedIds.add('a');
  const mark = f.panel.querySelector('#faceQueueMark');
  mark.value = '3'; mark.onchange({ target: mark });
  f.fireTimer();
  const assigned = f.panel.querySelector('#faceAssignBtn').onclick();
  assert.equal(f.requests[1].options.signal.aborted, true);
  assert.equal(f.requests[2].url, '/api/spec/face-queue/assign');
  assert.deepEqual(JSON.parse(f.requests[2].options.body), { date: f.context.tools.attendance.date, ids: ['a'], mark: '3' });
  assert.equal(await f.context.ensureFaceQueueData(true), false);
  f.requests[1].respond({ entries: [waiting('stale')] });
  await settle();
  assert.equal(f.q.entries[0].id, 'a');
  f.q.selectedIds.add('b');
  f.requests[2].respond({ assigned: ['a'] });
  await assigned;
  assert.equal(f.q.selectedIds.has('a'), false);
  assert.equal(f.q.selectedIds.has('b'), true);
  assert.equal(f.requests.length, 4);
  assert.ok(f.requests[3].url.startsWith('/api/spec/face-queue?'));
  assert.equal(f.toasts.length, 1);
  f.requests[3].respond({ entries: [{ ...waiting('a'), status: 'assigned', mark: '3' }, waiting('b')] });
  await settle();
  assert.equal(f.q.selectedMark, '3');
  assert.equal(f.timers.size, 1);
});

test('late assignment completion after exit or date change cannot repaint or toast the old panel', async () => {
  for (const action of ['exit', 'date']) {
    const f = fixture();
    await mount(f);
    f.q.selectedIds.add('a');
    const assigned = f.panel.querySelector('#faceAssignBtn').onclick();
    if (action === 'exit') {
      f.context.stopClassToolSessions();
      f.panel.innerHTML = 'Synthetic other panel';
    } else {
      const date = f.panel.querySelector('#faceQueueDate');
      date.value = '2026-12-08'; date.onchange({ target: date });
      assert.equal(f.requests.length, 2); // No queue read until the write finishes.
    }
    f.requests[1].respond({ assigned: ['a'] });
    await assigned;
    assert.equal(f.toasts.length, 0);
    assert.equal(f.q.assigning, false);
    if (action === 'exit') {
      assert.equal(f.panel.innerHTML, 'Synthetic other panel');
      assert.equal(f.requests.length, 2);
      assert.equal(f.timers.size, 0);
    } else {
      assert.equal(f.requests.length, 3);
      assert.ok(f.requests[2].url.includes('2026-12-08'));
    }
  }
});

test('assignment session expiry returns the PIN gate without restarting queue network', async () => {
  const f = fixture();
  await mount(f);
  f.q.selectedIds.add('a');
  const assigned = f.panel.querySelector('#faceAssignBtn').onclick();
  f.requests[1].respond({}, 401);
  await assigned;
  assert.equal(f.context.tools.auth.token, '');
  assert.ok(f.panel.querySelector('#coachPinInput'));
  assert.equal(f.q.assigning, false);
  assert.equal(f.q.timer, null);
  assert.equal(f.requests.length, 2);
});

test('date input cancels a pending poll, clears only date-bound IDs, and invalidates attendance cache', async () => {
  const f = fixture();
  await mount(f);
  f.context.tools.attendance.loaded = true;
  f.q.selectedIds.add('a');
  f.q.selectedMark = '5';
  f.fireTimer();
  const date = f.panel.querySelector('#faceQueueDate');
  date.value = '2026-12-08'; date.onchange({ target: date });
  assert.equal(f.requests[1].options.signal.aborted, true);
  assert.equal(f.requests.length, 3);
  assert.equal(f.q.selectedIds.size, 0);
  assert.equal(f.context.tools.attendance.loaded, false);
  f.requests[2].respond({ entries: [waiting('new-date')] });
  await settle();
  f.requests[1].respond({ entries: [waiting('old-date')] });
  await settle();
  assert.equal(f.q.entries[0].id, 'new-date');
  assert.equal(f.panel.querySelector('#faceQueueMark').value, '5');
});

test('permanent 401 cannot restart polling on subsequent visibility or scheduling attempts', async () => {
  const f = fixture();
  await mount(f);
  f.fireTimer();
  f.requests[1].respond({}, 401);
  await settle();
  for (let i = 0; i < 3; i++) {
    f.listeners.visibilitychange();
    f.context.scheduleFaceQueueRefresh();
    await settle();
  }
  assert.equal(f.requests.length, 2);
  assert.equal(f.q.timer, null);
  assert.equal(f.q.refresh, null);
});

test('stale assignment success does not invalidate caches already belonging to another date', async () => {
  const f = fixture();
  await mount(f);
  f.q.selectedIds.add('a');
  const assigned = f.panel.querySelector('#faceAssignBtn').onclick();
  f.context.stopClassToolSessions();
  f.context.tools.attendance.date = '2026-12-08';
  f.context.tools.attendance.loaded = true;
  f.q.loadedDate = '2026-12-08';
  f.q.loaded = true;
  f.requests[1].respond({ assigned: ['a'] });
  await assigned;
  assert.equal(f.context.tools.attendance.loaded, true);
  assert.equal(f.q.loaded, true);
  assert.equal(f.q.loadedDate, '2026-12-08');
  assert.equal(f.requests.length, 2);
  assert.equal(f.toasts.length, 0);
});
