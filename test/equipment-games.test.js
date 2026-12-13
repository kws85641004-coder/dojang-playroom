'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'monday-games.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'monday-games.css'), 'utf8');
const storageKey = 'dojang-playroom.signal-movements.v1';

// Only the DOM APIs used by this standalone module. No browser package required.
function harness({ saved, blockedStorage = false, observer = true, nativeAudio = false } = {}) {
  let document, now = 0, nextId = 0;
  const jobs = new Map(), observers = [], effects = [], random = [], allJobs = [];
  const preparations = [], audioCalls = [];
  const storage = new Map(saved === undefined ? [] : [[storageKey, saved]]);
  const dataKey = attribute => attribute.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  class Element {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.children = []; this.parentNode = null;
      this.dataset = {}; this.attributes = {}; this.className = ''; this._text = '';
      this.value = ''; this.disabled = false; this.open = false; this.listeners = new Map();
      this.style = {};
      this.classList = { add: (...names) => { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), ...names])].join(' '); } };
    }
    set textContent(value) { this._text = String(value); this.children.forEach(child => { child.parentNode = null; }); this.children = []; }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
    append(...nodes) { nodes.forEach(node => { if (node.parentNode) node.remove(); node.parentNode = this; this.children.push(node); }); }
    prepend(...nodes) { nodes.forEach(node => { if (node.parentNode) node.remove(); node.parentNode = this; }); this.children.unshift(...nodes); }
    replaceChildren(...nodes) { this.children.forEach(node => { node.parentNode = null; }); this.children = []; this._text = ''; this.append(...nodes); }
    remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter(node => node !== this); this.parentNode = null; } }
    contains(node) { return node === this || this.children.some(child => child.contains(node)); }
    get isConnected() { return document.documentElement.contains(this); }
    setAttribute(key, value) { if (key.startsWith('data-')) this.dataset[dataKey(key)] = String(value); else this.attributes[key] = String(value); }
    getAttribute(key) { return key.startsWith('data-') ? this.dataset[dataKey(key)] : this.attributes[key]; }
    matches(selector) {
      if (selector.includes(':not(:disabled)')) { if (this.disabled) return false; selector = selector.replace(':not(:disabled)', ''); }
      if (selector.includes(':first-child')) { if (this.parentNode?.children[0] !== this) return false; selector = selector.replace(':first-child', ''); }
      if (selector.includes(':last-child')) { if (this.parentNode?.children.at(-1) !== this) return false; selector = selector.replace(':last-child', ''); }
      const attrs = [...selector.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)];
      if (attrs.some(([, key, value]) => this.getAttribute(key) === undefined || (value !== undefined && this.getAttribute(key) !== value))) return false;
      selector = selector.replace(/\[[^\]]+\]/g, '');
      const classes = [...selector.matchAll(/\.([\w-]+)/g)].map(match => match[1]);
      if (classes.some(name => !this.className.split(/\s+/).includes(name))) return false;
      const tag = selector.replace(/\.[\w-]+/g, '').trim();
      return !tag || tag === '*' || this.tagName === tag.toUpperCase();
    }
    querySelectorAll(selector) {
      const choices = selector.split(',').map(item => item.trim().split(/\s+/));
      const match = (node, parts) => {
        if (!node.matches(parts.at(-1))) return false;
        let ancestor = node.parentNode;
        for (let i = parts.length - 2; i >= 0; i--) {
          while (ancestor && !ancestor.matches(parts[i])) ancestor = ancestor.parentNode;
          if (!ancestor) return false;
          ancestor = ancestor.parentNode;
        }
        return true;
      };
      const result = [];
      const visit = node => node.children.forEach(child => { if (choices.some(parts => match(child, parts))) result.push(child); visit(child); });
      visit(this); return result;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    closest(selector) { let node = this; while (node) { if (selector.split(',').some(part => node.matches(part.trim()))) return node; node = node.parentNode; } return null; }
    addEventListener(kind, listener) { if (!this.listeners.has(kind)) this.listeners.set(kind, new Set()); this.listeners.get(kind).add(listener); }
    removeEventListener(kind, listener) { this.listeners.get(kind)?.delete(listener); }
    emit(kind, event) { this.listeners.get(kind)?.forEach(listener => listener(event)); }
    focus() { document.activeElement = this; }
  }
  document = new Element('document');
  document.documentElement = new Element('html'); document.append(document.documentElement);
  document.activeElement = null; document.createElement = tag => new Element(tag);
  const body = new Element('body'); document.documentElement.append(body);
  const host = new Element('main'); body.append(host);
  const window = new Element('window');
  window.playGameSound = kind => effects.push(kind);
  window.clockAudio = { stop() { audioCalls.push(['stop']); } };
  if (nativeAudio) {
    window.clockAudio.prepare = (seconds, callbacks) => {
      const preparation = { seconds, callbacks, cancelled: false }; preparations.push(preparation);
      callbacks.onPhase('ready');
      return () => { preparation.cancelled = true; };
    };
    window.clockAudio.tick = seconds => audioCalls.push(['tick', seconds]);
    window.clockAudio.end = message => audioCalls.push(['end', message]);
  }
  window.localStorage = {
    getItem(key) { if (blockedStorage) throw Error('Storage blocked'); return storage.get(key) ?? null; },
    setItem(key, value) { if (blockedStorage) throw Error('Storage blocked'); storage.set(key, value); }
  };
  const schedule = (fn, delay, interval = false) => {
    const id = ++nextId; const job = { id, fn, at: now + delay, delay, interval };
    jobs.set(id, job); allJobs.push(job); return id;
  };
  window.setTimeout = (fn, delay) => schedule(fn, delay);
  window.setInterval = (fn, delay) => schedule(fn, delay, true);
  window.clearTimeout = window.clearInterval = id => jobs.delete(id);
  const math = Object.create(Math); math.random = () => random.length ? random.shift() : 0.5;
  class Observer {
    constructor(callback) { this.callback = callback; this.active = true; observers.push(this); }
    observe() {} disconnect() { this.active = false; }
  }
  vm.runInNewContext(source, { window, document, performance: { now: () => now }, Math: math, MutationObserver: observer ? Observer : undefined });
  return {
    window, document, host, jobs, allJobs, effects, storage, random, preparations, audioCalls,
    ready() { preparations.at(-1).callbacks.onStart(); },
    get root() { return host.querySelector('.mg-root'); },
    mount(tab = 'signal') { return window.MondayGames.mount(host, { mode: 'equipment', tab }); },
    q(selector) { return host.querySelector(selector); },
    click(action, index) {
      const selector = `[data-action="${action}"]${index === undefined ? '' : `[data-movement="${index}"]`}`;
      const button = host.querySelector(selector); assert.ok(button, `Button exists: ${selector}`);
      if (!button.disabled) { button.focus(); this.root.emit('click', { target: button }); }
    },
    field(key, value) { const input = host.querySelector(`[data-field="${key}"]`); assert.ok(input, key); input.value = value; },
    option(key, value) { const input = host.querySelector(`[data-option="${key}"]`); assert.ok(input, key); input.value = String(value); },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        const job = [...jobs.values()].filter(value => value.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!job) break;
        now = job.at;
        if (job.interval) job.at += job.delay; else jobs.delete(job.id);
        job.fn();
      }
      now = end;
    },
    detach() { host.replaceChildren(); observers.filter(item => item.active).forEach(item => item.callback()); },
    pagehide() { window.emit('pagehide', {}); }
  };
}

function movements(h) { return h.q('.mg-movement-list').querySelectorAll('.mg-movement-text').map(node => node.textContent); }

test('equipment has no lower navigation or legacy fate, reaction scoring or bomb passing', () => {
  assert.doesNotMatch(source + css, /fate|운명의 판|mg-nav|mg-tab|반응 신호|반응 버튼|signalMs|reactSignal|bombNames|bomb-pass|passBomb|updateFuse|mg-bomb-fill|mg-bomb-meter/);
  const h = harness(); h.mount();
  assert.equal(h.root.dataset.game, 'signal'); assert.equal(h.root.children.length, 1);
  assert.equal(h.q('.mg-control-title').textContent, '반응 도전');
  assert.equal(h.q('nav'), null); assert.equal(h.q('[data-action="react"]'), null);
  h.mount('unsupported'); assert.equal(h.root.dataset.game, 'signal');
  h.mount('bomb'); assert.equal(h.root.dataset.game, 'bomb');
});

test('reaction runs continuously at each requested random speed, displays movements and a small timer', () => {
  for (const [choice, minimum, maximum] of [['normal', 1000, 3000], ['quick', 300, 1000], ['slow', 3000, 5000]]) {
    for (const sample of [0, 0.999999]) {
      const h = harness({ nativeAudio: true }); h.mount(); h.option('signal-delay', choice); h.random.push(0, sample);
      assert.equal(h.q('[data-option="signal-duration"]').value, '60');
      h.click('signal-start'); assert.equal(h.q('.mg-display').dataset.state, 'preparing');
      assert.equal(h.preparations[0].seconds, 60); assert.equal(h.preparations[0].callbacks.gapMs, 1000);
      h.ready(); assert.equal(h.q('.mg-display').dataset.state, 'show');
      assert.equal(h.q('.mg-signal-movement').textContent, '앞차기');
      assert.equal(h.q('[role="timer"]').textContent, '남은 시간 1:00');
      assert.equal(h.q('[role="timer"]').parentNode.children.at(-2), h.q('.mg-signal-movement'));
      assert.equal(h.q('[role="timer"]').getAttribute('aria-live'), 'off');
      assert.ok(h.q('[data-option="signal-duration"]').disabled);
      h.tick(sample === 0 ? minimum - 25 : maximum - 25);
      assert.equal(h.effects.length, 1);
      h.tick(25); assert.equal(h.effects.length, 2);
      assert.notEqual(h.q('.mg-signal-movement').textContent, '앞차기');
      assert.doesNotMatch(h.host.textContent, /\bms\b|밀리초|기록|반응 버튼|초록/);
      assert.equal(h.jobs.size, 1);
      assert.equal(h.q('.mg-panel').children.length, 2);
      assert.equal(h.host.querySelectorAll('.mg-control-title').length, 1);
    }
  }
});

test('continuous reaction and fresh rounds avoid immediate repeats; a single movement remains playable', () => {
  const h = harness({ saved: JSON.stringify(['앞차기', '만세']), nativeAudio: true }); h.mount();
  h.random.push(0, 0, 0, 0, 0, 0); h.click('signal-start'); h.ready();
  assert.equal(h.q('.mg-signal-movement').textContent, '앞차기');
  h.tick(1000); assert.equal(h.q('.mg-signal-movement').textContent, '만세');
  h.tick(1000); assert.equal(h.q('.mg-signal-movement').textContent, '앞차기');
  h.click('signal-stop'); h.random.push(0, 0); h.click('signal-start'); h.ready();
  assert.equal(h.q('.mg-signal-movement').textContent, '만세');
  h.click('signal-reset'); h.mount(); h.click('signal-delete', 1);
  h.random.push(0, 0); h.click('signal-start'); h.ready();
  h.tick(5000); assert.equal(h.q('.mg-signal-movement').textContent, '앞차기');
});

test('duration validates before preparing; exact timer expiry ends once without another action', () => {
  for (const value of ['', 0, -10, 5, 15, 61, 610, 'NaN', 'Infinity']) {
    const h = harness({ nativeAudio: true }); h.mount(); h.option('signal-duration', value); h.click('signal-start');
    assert.equal(h.preparations.length, 0); assert.equal(h.jobs.size, 0);
    assert.equal(h.q('.mg-display').dataset.state, 'idle'); assert.ok(h.q('.mg-warning'));
  }
  const h = harness({ nativeAudio: true }); h.mount(); h.option('signal-duration', 10);
  h.click('signal-start'); h.tick(30000); assert.equal(h.q('[role="timer"]').textContent, '남은 시간 0:10');
  h.ready(); h.tick(9975); assert.equal(h.q('.mg-display').dataset.state, 'show');
  const draws = h.effects.length;
  h.tick(25); assert.equal(h.q('.mg-display').dataset.state, 'finished');
  assert.equal(h.q('[role="timer"]').textContent, '남은 시간 0:00');
  assert.equal(h.effects.length, draws); assert.equal(h.jobs.size, 0);
  assert.equal(h.audioCalls.filter(([kind]) => kind === 'end').length, 1);
  h.tick(60000); assert.equal(h.audioCalls.filter(([kind]) => kind === 'end').length, 1);
  h.click('signal-start'); assert.equal(h.preparations.at(-1).seconds, 10);
});

test('pause/resume freezes both remaining duration and next random movement; stop does not buzz', () => {
  const h = harness({ nativeAudio: true }); h.mount(); h.option('signal-duration', 10);
  h.random.push(0, 0); h.click('signal-start'); h.ready(); h.tick(400); h.click('signal-pause');
  const title = h.q('.mg-signal-movement').textContent, time = h.q('[role="timer"]').textContent;
  assert.equal(h.q('.mg-display').dataset.state, 'paused'); assert.equal(h.jobs.size, 0);
  h.tick(10000); assert.equal(h.q('[role="timer"]').textContent, time);
  h.click('signal-pause'); assert.equal(h.q('.mg-display').dataset.state, 'preparing');
  h.tick(10000); h.ready(); assert.equal(h.q('.mg-signal-movement').textContent, title);
  h.tick(575); assert.equal(h.q('.mg-signal-movement').textContent, title);
  h.tick(25); assert.notEqual(h.q('.mg-signal-movement').textContent, title);
  h.click('signal-stop'); assert.equal(h.q('.mg-display').dataset.state, 'finished');
  assert.equal(h.audioCalls.filter(([kind]) => kind === 'end').length, 0);
  assert.equal(h.jobs.size, 0); assert.equal(h.q('[data-action="signal-add"]').disabled, false);
  h.click('signal-reset'); assert.equal(h.q('.mg-display').dataset.state, 'idle');
  assert.equal(h.q('[data-option="signal-duration"]').value, '10');
});

test('explicit add, edit, save, cancel and delete persist across mounts and escape text', () => {
  const h = harness({ saved: JSON.stringify(['앞차기', '만세']) }); h.mount();
  h.field('signal-new', '  몸통 지르기  '); h.click('signal-add');
  assert.deepEqual(movements(h), ['앞차기', '만세', '몸통 지르기']);
  assert.equal(h.q('[data-field="signal-new"]').value, '');
  h.click('signal-edit', 1); h.field('signal-edit', '아래 막기'); h.click('signal-save');
  assert.deepEqual(movements(h), ['앞차기', '아래 막기', '몸통 지르기']);
  h.click('signal-edit', 0); h.field('signal-edit', '저장하지 않음'); h.click('signal-edit-cancel');
  assert.deepEqual(movements(h), ['앞차기', '아래 막기', '몸통 지르기']);
  h.click('signal-delete', 2);
  h.field('signal-new', '<img src=x onerror=alert(1)>'); h.click('signal-add');
  assert.equal(h.q('img'), null);
  assert.deepEqual(JSON.parse(h.storage.get(storageKey)), ['앞차기', '아래 막기', '<img src=x onerror=alert(1)>']);
  h.mount('bomb'); h.mount('signal');
  assert.deepEqual(movements(h), ['앞차기', '아래 막기', '<img src=x onerror=alert(1)>']);
  assert.equal(h.q('.mg-saved-notice'), null);
});

test('movement editor rejects empty, duplicate and oversized entries; empty list cannot start', () => {
  const h = harness({ saved: JSON.stringify(['앞차기']) }); h.mount();
  for (const value of ['', '앞차기', '가'.repeat(41)]) {
    h.field('signal-new', value); h.click('signal-add');
    assert.ok(h.q('.mg-warning')); assert.deepEqual(movements(h), ['앞차기']);
  }
  h.click('signal-delete', 0); h.click('signal-start');
  assert.equal(h.jobs.size, 0); assert.equal(h.q('.mg-display').dataset.state, 'idle');
  assert.match(h.q('.mg-warning').textContent, /한 개 이상/);
  h.mount(); assert.deepEqual(movements(h), []);
});

test('corrupt or unavailable storage falls back safely and reports failed saving', () => {
  for (const saved of ['bad-json', '{}', '[null]', '[" "]']) {
    const h = harness({ saved }); h.mount(); assert.equal(movements(h).length, 6);
  }
  const h = harness({ blockedStorage: true }); h.mount();
  h.field('signal-new', '돌아서기'); h.click('signal-add');
  assert.equal(movements(h).at(-1), '돌아서기');
  assert.match(h.q('.mg-warning').textContent, /저장하지 못했어요/);
});

test('reaction preparation cancel and every departure invalidate native callbacks and running timers', () => {
  for (const running of [false, true]) {
    for (const departure of ['pause', 'stop', 'reset', 'remount', 'detach', 'pagehide']) {
      const h = harness({ nativeAudio: true }); h.mount(); h.click('signal-start');
      const preparation = h.preparations[0];
      if (running) h.ready();
      const stale = h.allJobs.at(-1);
      assert.ok(h.q('[data-action="signal-add"]').disabled);
      if (departure === 'pause') h.click('signal-pause');
      else if (departure === 'stop') h.click('signal-stop');
      else if (departure === 'reset') h.click('signal-reset');
      else if (departure === 'remount') h.mount('bomb');
      else if (departure === 'detach') h.detach();
      else h.pagehide();
      if (!running) assert.equal(preparation.cancelled, true);
      const draws = h.effects.length;
      preparation.callbacks.onPhase('start'); preparation.callbacks.onStart(); stale?.fn(); h.tick(60000);
      assert.equal(h.jobs.size, 0); assert.equal(h.effects.length, draws);
      assert.equal(h.audioCalls.filter(([kind]) => kind === 'end').length, 0);
      if (departure === 'pause') {
        assert.equal(h.q('.mg-display').dataset.state, 'paused');
        h.click('signal-pause'); preparation.callbacks.onStart();
        assert.equal(h.q('.mg-display').dataset.state, 'preparing'); h.ready();
        assert.equal(h.q('.mg-display').dataset.state, 'show');
      }
    }
  }
});

test('reaction fallback preparation is cancellable and uses end buzzer without native audio', () => {
  const h = harness(); h.mount(); h.option('signal-duration', 10); h.click('signal-start');
  const stale = h.allJobs.at(-1); h.click('signal-pause'); stale.fn(); h.tick(10000);
  assert.equal(h.jobs.size, 0); assert.equal(h.q('.mg-display').dataset.state, 'paused');
  h.click('signal-pause'); h.tick(2399); assert.equal(h.q('.mg-display').dataset.state, 'preparing');
  h.tick(1); assert.equal(h.q('.mg-display').dataset.state, 'show');
  h.tick(10000); assert.equal(h.q('.mg-display').dataset.state, 'finished');
  assert.equal(h.effects.filter(kind => kind === 'buzzer').length, 1);
  h.tick(10000); assert.equal(h.effects.filter(kind => kind === 'buzzer').length, 1);
});

test('default one-minute run expires once and repeated preparation callbacks cannot restart it', () => {
  const h = harness({ nativeAudio: true }); h.mount(); h.click('signal-start');
  const preparation = h.preparations[0]; h.ready();
  const timerId = [...h.jobs.keys()][0]; preparation.callbacks.onStart();
  assert.equal(h.jobs.size, 1); assert.equal([...h.jobs.keys()][0], timerId);
  h.tick(59975); assert.equal(h.q('.mg-display').dataset.state, 'show');
  h.tick(25); assert.equal(h.q('.mg-display').dataset.state, 'finished');
  preparation.callbacks.onStart(); h.tick(10000);
  assert.equal(h.jobs.size, 0); assert.equal(h.audioCalls.filter(([kind]) => kind === 'end').length, 1);
});

test('native preparation is safe without a detach observer, with exceptions and synchronous starts', () => {
  const h = harness({ nativeAudio: true, observer: false }); h.mount(); h.click('signal-start');
  h.host.replaceChildren(); h.preparations[0].callbacks.onPhase('gap');
  assert.equal(h.preparations[0].cancelled, true); assert.ok(h.audioCalls.some(([kind]) => kind === 'stop'));
  h.preparations[0].callbacks.onStart(); assert.equal(h.jobs.size, 0); assert.deepEqual(h.effects, []);
  const throwing = harness(); throwing.window.clockAudio.prepare = () => { throw Error('Audio unavailable'); };
  throwing.mount(); throwing.click('signal-start'); throwing.tick(2400);
  assert.equal(throwing.q('.mg-display').dataset.state, 'show');
  const synchronous = harness();
  synchronous.window.clockAudio.prepare = (_, callbacks) => { callbacks.onStart(); return () => {}; };
  synchronous.mount(); synchronous.click('signal-start');
  assert.equal(synchronous.q('.mg-display').dataset.state, 'show'); assert.equal(synchronous.jobs.size, 1);
});

test('bomb starts without names, samples editable range, hides time and progress, then buzzes once', () => {
  const h = harness(); h.mount('bomb');
  assert.equal(h.q('[data-option="bomb-min"]').value, '8'); assert.equal(h.q('[data-option="bomb-max"]').value, '35');
  h.random.push(0.5); h.click('bomb-start');
  // Unified ready -> 1s gap -> start preparation runs before the fuse is sampled.
  assert.equal(h.q('.mg-display').dataset.state, 'preparing');
  assert.equal(h.q('[data-action="bomb-start"]').disabled, true);
  h.tick(2399); assert.equal(h.q('.mg-display').dataset.state, 'preparing');
  h.tick(1);
  const job = h.allJobs.at(-1); assert.equal(job.delay, 21500); assert.equal(job.interval, false);
  assert.equal(h.q('.mg-display').dataset.state, 'running');
  assert.equal(h.q('[data-action="bomb-start"]').disabled, true);
  assert.equal(h.q('[data-option]'), null); assert.equal(h.q('[data-field]'), null);
  assert.equal(h.q('[role="timer"]'), null); assert.equal(h.q('[role="progressbar"]'), null);
  assert.doesNotMatch(h.host.textContent, /\d|참가자|이름|남은|초|패배/);
  const text = h.host.textContent; h.tick(10000); assert.equal(h.host.textContent, text);
  h.click('bomb-start'); assert.equal(h.jobs.size, 1);
  h.tick(11499); assert.equal(h.q('.mg-display').dataset.state, 'running');
  h.tick(1); assert.equal(h.q('.mg-display').dataset.state, 'exploded');
  assert.equal(h.q('.mg-giant').textContent, '펑!!'); assert.deepEqual(h.effects, ['tap', 'bombBoom']);
  h.tick(60000); assert.equal(h.effects.filter(kind => kind === 'bombBoom').length, 1);
  h.option('bomb-min', 2); h.option('bomb-max', 5); h.random.push(0.25); h.click('bomb-start');
  h.tick(2400); assert.equal(h.q('.mg-display').dataset.state, 'running');
  assert.equal(h.allJobs.at(-1).delay, 2750);
});

test('bomb validates its range before scheduling', () => {
  for (const [minimum, maximum] of [['', 35], [0, 35], [-1, 35], [8, 8], [35, 8], [1.5, 35], [8, 35.5], [8, 601], ['NaN', 35], [1, 'Infinity']]) {
    const h = harness(); h.mount('bomb'); h.option('bomb-min', minimum); h.option('bomb-max', maximum); h.click('bomb-start');
    assert.equal(h.jobs.size, 0); assert.equal(h.q('.mg-display').dataset.state, 'idle'); assert.ok(h.q('.mg-warning'));
  }
  for (const sample of [0, 0.999999]) {
    const h = harness(); h.mount('bomb'); h.option('bomb-min', 1); h.option('bomb-max', 600); h.random.push(sample); h.click('bomb-start'); h.tick(2400);
    assert.ok(h.allJobs.at(-1).delay >= 1000 && h.allJobs.at(-1).delay <= 600000);
  }
});

test('bomb stop/reset/restart and every departure prevent old explosions', () => {
  for (const departure of ['stop', 'reset', 'remount', 'detach', 'pagehide']) {
    const h = harness(); h.mount('bomb'); h.random.push(0); h.click('bomb-start'); h.tick(2400);
    assert.equal(h.q('.mg-display').dataset.state, 'running'); const old = h.allJobs.at(-1);
    if (departure === 'stop') h.click('bomb-stop');
    else if (departure === 'reset') h.click('bomb-reset');
    else if (departure === 'remount') h.mount('signal');
    else if (departure === 'detach') h.detach();
    else h.pagehide();
    assert.equal(h.jobs.size, 0); old.fn(); h.tick(60000); assert.deepEqual(h.effects, ['tap']);
    if (departure === 'stop' || departure === 'reset') {
      h.random.push(0); h.click('bomb-start'); h.tick(2400); old.fn();
      assert.equal(h.q('.mg-display').dataset.state, 'running'); h.tick(8000);
      assert.deepEqual(h.effects, ['tap', 'tap', 'bombBoom']);
    }
  }
});

test('bomb departure during preparation prevents the delayed start', () => {
  for (const departure of ['stop', 'reset', 'detach', 'pagehide']) {
    const h = harness(); h.mount('bomb'); h.random.push(0); h.click('bomb-start');
    assert.equal(h.q('.mg-display').dataset.state, 'preparing', departure);
    if (departure === 'stop') h.click('bomb-stop');
    else if (departure === 'reset') h.click('bomb-reset');
    else if (departure === 'detach') h.detach();
    else h.pagehide();
    h.tick(60000);
    assert.equal(h.jobs.size, 0, departure);
    assert.deepEqual(h.effects, [], departure + ': never started or exploded');
  }
});

test('a disconnected root is safe even before a MutationObserver callback', () => {
  for (const tab of ['signal', 'bomb']) {
    const h = harness({ observer: false }); h.mount(tab); h.click(`${tab}-start`);
    h.host.replaceChildren(); h.tick(60000); assert.equal(h.jobs.size, 0);
    assert.equal(h.effects.includes('buzzer'), false); assert.equal(h.effects.includes('draw'), false);
  }
});

test('rope survival still mounts, prepares, starts, pauses and resets', () => {
  const h = harness(); h.window.MondayGames.mount(h.host, { mode: 'rope' });
  assert.equal(h.root.dataset.game, 'rope'); assert.equal(h.q('.mg-rope-move').textContent, '왕중왕전');
  h.click('rope-toggle'); assert.equal(h.q('.mg-display').dataset.state, 'preparing');
  h.tick(2400); assert.equal(h.q('.mg-display').dataset.state, 'running');
  h.tick(400); h.click('rope-toggle'); assert.equal(h.q('.mg-display').dataset.state, 'paused');
  h.click('rope-reset'); assert.equal(h.q('.mg-display').dataset.state, 'idle'); assert.equal(h.jobs.size, 0);
});
