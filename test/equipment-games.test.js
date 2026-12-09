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
function harness({ saved, blockedStorage = false, observer = true } = {}) {
  let document, now = 0, nextId = 0;
  const jobs = new Map(), observers = [], effects = [], random = [], allJobs = [];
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
  window.clockAudio = { stop() {} };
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
    window, document, host, jobs, allJobs, effects, storage, random,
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

test('reaction waits for each existing random delay choice, displays movement text, never a score', () => {
  for (const [choice, minimum, maximum] of [['normal', 1500, 5000], ['quick', 1000, 3000], ['slow', 3000, 7000]]) {
    for (const sample of [0, 0.999999]) {
      const h = harness(); h.mount(); h.option('signal-delay', choice); h.random.push(sample, 0);
      h.click('signal-start'); const job = h.allJobs.at(-1);
      assert.ok(job.delay >= minimum && job.delay <= maximum);
      h.tick(job.delay - 1); assert.equal(h.q('.mg-display').dataset.state, 'wait');
      assert.equal(h.q('.mg-signal-movement').textContent, '기다려요');
      h.tick(1); assert.equal(h.q('.mg-display').dataset.state, 'show');
      assert.equal(h.q('.mg-signal-movement').textContent, '앞차기');
      assert.doesNotMatch(h.host.textContent, /\bms\b|밀리초|기록|반응 버튼|초록/);
      assert.deepEqual(h.effects, ['draw']); assert.equal(h.jobs.size, 0);
    }
  }
});

test('reaction retries avoid immediate repeats; a single movement remains playable', () => {
  const h = harness({ saved: JSON.stringify(['앞차기', '만세']) }); h.mount();
  for (const expected of ['앞차기', '만세', '앞차기']) {
    h.random.push(0, 0); h.click('signal-start'); h.tick(1500);
    assert.equal(h.q('.mg-signal-movement').textContent, expected);
  }
  h.click('signal-reset'); h.mount(); h.click('signal-delete', 1);
  for (let i = 0; i < 2; i++) { h.random.push(0, 0); h.click('signal-start'); h.tick(1500); assert.equal(h.q('.mg-signal-movement').textContent, '앞차기'); }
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

test('reaction start double click, cancel, remount, detach and pagehide invalidate timers', () => {
  const h = harness(); h.mount(); h.random.push(0); h.click('signal-start');
  const stale = h.allJobs.at(-1); h.click('signal-start'); assert.equal(h.jobs.size, 1);
  assert.ok(h.q('[data-action="signal-add"]').disabled);
  h.click('signal-reset'); stale.fn(); assert.equal(h.q('.mg-display').dataset.state, 'idle'); assert.deepEqual(h.effects, []);
  h.random.push(0); h.click('signal-start'); const previous = h.allJobs.at(-1); h.mount('bomb'); previous.fn();
  assert.equal(h.root.dataset.game, 'bomb'); assert.equal(h.jobs.size, 0);
  h.mount('signal'); h.click('signal-start'); const detached = h.allJobs.at(-1); h.detach(); detached.fn();
  assert.equal(h.jobs.size, 0); assert.deepEqual(h.effects, []);
  h.mount('signal'); h.click('signal-start'); h.pagehide(); h.tick(10000); assert.equal(h.root, null);
});

test('bomb starts without names, samples editable range, hides time and progress, then buzzes once', () => {
  const h = harness(); h.mount('bomb');
  assert.equal(h.q('[data-option="bomb-min"]').value, '8'); assert.equal(h.q('[data-option="bomb-max"]').value, '35');
  h.random.push(0.5); h.click('bomb-start');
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
  assert.equal(h.q('.mg-giant').textContent, '펑!'); assert.deepEqual(h.effects, ['tap', 'buzzer']);
  h.tick(60000); assert.equal(h.effects.filter(kind => kind === 'buzzer').length, 1);
  h.option('bomb-min', 2); h.option('bomb-max', 5); h.random.push(0.25); h.click('bomb-start');
  assert.equal(h.allJobs.at(-1).delay, 2750);
});

test('bomb validates its range before scheduling', () => {
  for (const [minimum, maximum] of [['', 35], [0, 35], [-1, 35], [8, 8], [35, 8], [1.5, 35], [8, 35.5], [8, 601], ['NaN', 35], [1, 'Infinity']]) {
    const h = harness(); h.mount('bomb'); h.option('bomb-min', minimum); h.option('bomb-max', maximum); h.click('bomb-start');
    assert.equal(h.jobs.size, 0); assert.equal(h.q('.mg-display').dataset.state, 'idle'); assert.ok(h.q('.mg-warning'));
  }
  for (const sample of [0, 0.999999]) {
    const h = harness(); h.mount('bomb'); h.option('bomb-min', 1); h.option('bomb-max', 600); h.random.push(sample); h.click('bomb-start');
    assert.ok(h.allJobs.at(-1).delay >= 1000 && h.allJobs.at(-1).delay <= 600000);
  }
});

test('bomb stop/reset/restart and every departure prevent old explosions', () => {
  for (const departure of ['stop', 'reset', 'remount', 'detach', 'pagehide']) {
    const h = harness(); h.mount('bomb'); h.random.push(0); h.click('bomb-start'); const old = h.allJobs.at(-1);
    if (departure === 'stop') h.click('bomb-stop');
    else if (departure === 'reset') h.click('bomb-reset');
    else if (departure === 'remount') h.mount('signal');
    else if (departure === 'detach') h.detach();
    else h.pagehide();
    assert.equal(h.jobs.size, 0); old.fn(); h.tick(60000); assert.deepEqual(h.effects, ['tap']);
    if (departure === 'stop' || departure === 'reset') {
      h.random.push(0); h.click('bomb-start'); old.fn();
      assert.equal(h.q('.mg-display').dataset.state, 'running'); h.tick(8000);
      assert.deepEqual(h.effects, ['tap', 'tap', 'buzzer']);
    }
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
