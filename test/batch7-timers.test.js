'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const app = read('app.js');
function section(source, start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a, `Production section exists: ${start}`);
  return source.slice(a, b);
}

// No browser, real sleep, network, sensor, or production-storage access.
function environment() {
  let now = 0, wall = 1000000, nextId = 0;
  const jobs = new Map(), audio = [], effects = [];
  class Element {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase(); this.children = []; this.parentNode = null;
      this.dataset = {}; this.attributes = {}; this.className = ''; this._text = '';
      this.value = ''; this.disabled = false; this.checked = false; this.listeners = {};
      this.style = { setProperty(key, value) { this[key] = value; } };
      this.classList = {
        add: (...names) => { this.className = [...new Set([...this.className.split(/\s+/), ...names])].filter(Boolean).join(' '); },
        remove: (...names) => { this.className = this.className.split(/\s+/).filter(x => !names.includes(x)).join(' '); },
        contains: name => this.className.split(/\s+/).includes(name),
        toggle: (name, on) => { const value = on === undefined ? !this.classList.contains(name) : on; this.classList[value ? 'add' : 'remove'](name); return value; }
      };
    }
    get parentElement() { return this.parentNode; }
    get ownerDocument() { return document; }
    get isConnected() { return document.documentElement.contains(this); }
    set textContent(value) { this._text = String(value); this.replaceChildren(); }
    get textContent() { return this._text + this.children.map(x => x.textContent).join(''); }
    set innerHTML(html) {
      this.replaceChildren(); this._text = ''; const stack = [this];
      for (const token of String(html).match(/<[^>]+>|[^<]+/g) || []) {
        if (token.startsWith('</')) { if (stack.at(-1)?.tagName === 'TEXTAREA') stack.at(-1).value = stack.at(-1).textContent; if (stack.length > 1) stack.pop(); }
        else if (token.startsWith('<')) {
          if (token.startsWith('<!')) continue;
          const match = token.match(/^<([\w-]+)/); if (!match) continue;
          const node = new Element(match[1]);
          const attrText = token.slice(match[0].length, -1);
          for (const [, key, quoted, single, bare] of attrText.matchAll(/([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) node.setAttribute(key, quoted ?? single ?? bare ?? '');
          stack.at(-1).append(node);
          if (!/^(INPUT|IMG|BR|HR|META|LINK)$/.test(node.tagName) && !token.endsWith('/>')) stack.push(node);
        } else stack.at(-1)._text += token;
      }
    }
    get innerHTML() { return this.textContent; }
    setAttribute(key, value) {
      this.attributes[key] = String(value);
      if (key === 'class') this.className = String(value);
      if (key === 'value') this.value = String(value);
      if (key === 'checked') this.checked = true;
      if (key === 'disabled') this.disabled = true;
      if (key.startsWith('data-')) this.dataset[key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(value);
    }
    getAttribute(key) { return this.attributes[key]; }
    append(...nodes) { for (const node of nodes) { node.remove(); node.parentNode = this; this.children.push(node); } }
    prepend(...nodes) { for (const node of [...nodes].reverse()) { node.remove(); node.parentNode = this; this.children.unshift(node); } }
    insertBefore(node, before) { node.remove(); node.parentNode = this; const i = this.children.indexOf(before); this.children.splice(i < 0 ? this.children.length : i, 0, node); }
    replaceChildren(...nodes) { this.children.forEach(x => { x.parentNode = null; }); this.children = []; this.append(...nodes); }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(x => x !== this); this.parentNode = null; }
    contains(node) { return node === this || this.children.some(x => x.contains(node)); }
    matches(selector) {
      const attrs = [...selector.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)];
      if (attrs.some(([, key, value]) => this.attributes[key] === undefined || (value !== undefined && this.attributes[key] !== value))) return false;
      selector = selector.replace(/\[[^\]]+\]/g, '');
      const id = selector.match(/#([\w-]+)/)?.[1]; if (id && this.attributes.id !== id) return false;
      if ([...selector.matchAll(/\.([\w-]+)/g)].some(([, name]) => !this.classList.contains(name))) return false;
      const tag = selector.replace(/[#.][\w-]+/g, '').trim();
      return !tag || tag === '*' || tag.toUpperCase() === this.tagName;
    }
    querySelectorAll(selector) {
      const choices = selector.split(',').map(x => x.trim().split(/\s+/));
      const matches = (node, parts) => {
        if (!node.matches(parts.at(-1))) return false;
        let parent = node.parentNode;
        for (let i = parts.length - 2; i >= 0; i--) {
          while (parent && !parent.matches(parts[i])) parent = parent.parentNode;
          if (!parent) return false; parent = parent.parentNode;
        }
        return true;
      };
      const found = []; const visit = node => { for (const child of node.children) { if (choices.some(x => matches(child, x))) found.push(child); visit(child); } };
      visit(this); return found;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    closest(selector) { for (let node = this; node; node = node.parentNode) if (selector.split(',').some(x => node.matches(x.trim()))) return node; return null; }
    addEventListener(kind, fn) { (this.listeners[kind] ||= new Set()).add(fn); }
    removeEventListener(kind, fn) { this.listeners[kind]?.delete(fn); }
    emit(kind, event = {}) { for (const fn of this.listeners[kind] || []) fn(event); }
  }
  const document = new Element('document'); document.documentElement = new Element('html'); document.append(document.documentElement);
  document.hidden = false; document.visibilityState = 'visible'; document.createElement = tag => new Element(tag);
  const host = new Element('main'); document.documentElement.append(host);
  const schedule = (fn, delay = 0, interval = false) => { const id = ++nextId; jobs.set(id, { fn, at: now + Math.max(0, delay), delay, interval }); return id; };
  const window = new Element('window');
  const performance = { now: () => now };
  const clockAudio = Object.fromEntries(['start', 'resume', 'stop', 'tick', 'end', 'countUp', 'elapsed', 'cycle'].map(kind => [kind, (...args) => audio.push([kind, ...args])]));
  const preparations = [];
  clockAudio.prepare = (seconds, callbacks = {}) => {
    const preparation = {seconds, callbacks, gapMs:callbacks.gapMs, startText:callbacks.startText, cancelled:false, fired:false};
    preparations.push(preparation); callbacks.onPhase?.('ready');
    return () => { preparation.cancelled = true; };
  };
  window.prepareClassClock = (seconds, callbacks) => clockAudio.prepare(seconds, callbacks);
  const storage = new Map();
  Object.assign(window, { document, clockAudio, performance, Date: { now: () => wall }, localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }, playGameSound: kind => effects.push(kind), sayGame: text => audio.push(['say', text]), setTimeout: (fn, delay) => schedule(fn, delay), setInterval: (fn, delay) => schedule(fn, delay, true), clearTimeout: id => jobs.delete(id), clearInterval: id => jobs.delete(id) });
  const context = vm.createContext({ window, document, performance, Date: window.Date, localStorage: window.localStorage, setTimeout: window.setTimeout, setInterval: window.setInterval, clearTimeout: window.clearTimeout, clearInterval: window.clearInterval, console });
  return {
    context, window, document, host, jobs, audio, effects, storage, preparations,
    q: selector => host.querySelector(selector),
    click(selector) { const node = host.querySelector(selector); assert.ok(node, selector); if (!node.disabled) { node.onclick?.({ target: node }); host.emit('click', { target: node }); node.parentNode?.emit('click', { target: node }); } },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const entry = [...jobs.entries()].filter(([, job]) => job.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!entry) break;
        const [id, job] = entry; wall += job.at - now; now = job.at;
        if (job.interval) job.at += job.delay; else jobs.delete(id); job.fn();
      }
      wall += end - now; now = end;
    },
    stall(ms) { now += ms; wall += ms; for (const [id, job] of [...jobs]) if (job.at <= now) { if (job.interval) job.at = now + job.delay; else jobs.delete(id); job.fn(); } },
    finishPreparation() {
      const prep = preparations.at(-1); assert.ok(prep, 'a preparation sequence was requested');
      assert.equal(prep.cancelled, false, 'preparation is still active');
      if (prep.fired) return;
      prep.fired = true; prep.callbacks.onPhase?.('gap'); prep.callbacks.onPhase?.('start'); prep.callbacks.onStart?.();
    },
    jumpWall(ms) { wall += ms; },
    run(code) { return vm.runInContext(code, context); }
  };
}
function appHarness(kind = 'timer', seconds = 10) {
  const h = environment(), state = {
    view: kind === 'round' ? 'week' : kind, session: '', visibleCourtsCount: 10, thursdayTab: 'referee', people: {}, arenas: {},
    timer: { total: seconds, left: seconds, running: false, handle: null, mode: '운동' },
    kickBoard: { duration: seconds, left: seconds, running: false, handle: null, baseHits: {} },
    roundTimer: { seconds, left: seconds, running: false, handle: null }
  };
  for (let c = 1; c <= 10; c++) state.arenas[c] = { active: false, seconds, remainingMs: seconds * 1000, deadline: 0 };
  Object.assign(h.context, { state, chosenDay: '목요일', toast() {}, isKickVisible: () => state.view === 'kick', syncKickStateToServer() {}, makeEmptyArenas: () => ({}), api: () => Promise.resolve({}) });
  h.run(`const $=s=>document.querySelector(s);` + section(app, 'window.prepareClassClock=function', 'function clockPreparationLabel(') + section(app, 'function clockPreparationLabel(', 'const $=s=>') + section(app, 'function drawTimer(){', 'function pauseClocksForNavigation(') + section(app, 'function stopKickBoardTimer(){', '// Score SSE events') + section(app, 'function stopRoundTimer(){', 'function renderSparringPenaltyGuide(') + section(app, 'function arenaTimeMs(arena){', 'function paintRefereePad(){'));
  h.context.drawKick = () => { h.host.innerHTML = `<div class="kick-clock">${h.context.fmt(state.kickBoard.left)}</div><button id="kickStartBtn">${state.kickBoard.running || state.kickBoard.preparing ? '일시정지' : '시작'}</button>`; };
  h.context.renderThursdayStudio = () => { h.host.innerHTML = `<div class="round-clock">${h.context.fmtArenaTime(h.context.classClockRemaining(state.roundTimer))}</div><button id="toggleRoundTimerBtn">${state.roundTimer.running || state.roundTimer.preparing ? '일시정지' : '시작'}</button>`; };
  h.host.setAttribute('id', 'activityRoot');
  if (kind === 'timer') h.context.drawTimer(); else if (kind === 'kick') h.context.drawKick(); else h.context.renderThursdayStudio();
  return Object.assign(h, { state, clock: state[kind === 'round' ? 'roundTimer' : kind === 'kick' ? 'kickBoard' : 'timer'], start: () => h.context[kind === 'round' ? 'toggleRoundTimer' : kind === 'kick' ? 'startKickBoardTimer' : 'toggleTimer']() });
}

test('batch7: every timer waits for its start cue and then expires once from the requested duration', () => {
  for (const kind of ['timer', 'kick', 'round']) for (const seconds of [1, 10, 30, 90, 120, 999]) {
    const h = appHarness(kind, seconds); h.start();
    assert.equal(h.clock.running, false, `${kind}/${seconds} waits for the voice cue`);
    assert.equal(h.clock.preparing, true);
    assert.equal(h.preparations.at(-1).gapMs, 1000);
    assert.equal(h.preparations.at(-1).startText, '시작');
    assert.equal(h.q(kind === 'round' ? '#toggleRoundTimerBtn' : kind === 'kick' ? '#kickStartBtn' : '[data-action="toggle"]').textContent, '일시정지');
    h.finishPreparation();
    assert.equal(h.clock.running, true, `${kind}/${seconds} starts on click`);
    assert.equal(h.clock.preparing, false);
    assert.equal(h.clock.monotonicDeadline, seconds * 1000);
    const button = h.q(kind === 'round' ? '#toggleRoundTimerBtn' : kind === 'kick' ? '#kickStartBtn' : '[data-action="toggle"]');
    assert.equal(button.textContent, '일시정지');
    if (kind === 'round' && seconds === 10) assert.equal(h.q('.round-clock').textContent, '10.00');
    h.stall(seconds * 1000 - 1); assert.equal(h.clock.running, true);
    h.stall(200); assert.equal(h.clock.running, false); assert.equal(h.clock.left, 0);
    assert.equal(h.audio.filter(([name]) => name === 'end').length, 1);
    h.advance(10000); assert.equal(h.audio.filter(([name]) => name === 'end').length, 1);
  }
});

test('batch7: pause/resume preserves subsecond remainder, wall-clock jumps cannot extend timers, reset restores full duration', () => {
  for (const kind of ['timer', 'kick', 'round']) {
    const h = appHarness(kind); h.start(); h.finishPreparation(); h.advance(1234); h.start();
    assert.equal(h.clock.remainingMs, 8766, kind);
    h.advance(9000); h.jumpWall(600000); h.start();
    assert.equal(h.context.classClockRemaining(h.clock), 8766, kind);
    assert.equal(h.audio.filter(([name]) => name === 'resume').length, 1);
    h.advance(3000); h.jumpWall(-900000); h.start(); assert.equal(h.clock.remainingMs, 5766);
    if (kind === 'timer') h.click('[data-action="reset"]');
    else { h.clock.hasStarted = false; h.clock.left = 10; h.clock.remainingMs = 10000; }
    h.start(); if (h.clock.preparing) h.finishPreparation(); assert.equal(h.context.classClockRemaining(h.clock), 10000, kind);
    h.advance(10000 + (kind === 'kick' ? 120 : 100)); assert.equal(h.clock.running, false, kind);
    h.start(); if (h.clock.preparing) h.finishPreparation(); assert.equal(h.context.classClockRemaining(h.clock), 10000, `${kind} restart after end`);
  }
});

test('batch7: running timer adjustments and redraw do not discard fractional time or the current node', () => {
  const h = appHarness('timer', 60); h.start(); h.finishPreparation(); h.advance(1234);
  h.click('[data-action="plus"]'); assert.equal(h.context.classClockRemaining(h.clock), 88766);
  h.advance(1000); assert.equal(h.clock.running, true); assert.equal(h.q('#timerValue').textContent, '01:28');
  h.click('[data-mode="휴식"]'); assert.equal(h.clock.running, true);
  h.click('[data-action="minus"]'); assert.equal(h.context.classClockRemaining(h.clock), 57766);
  h.start(); h.click('[data-preset="10"]'); h.start(); h.finishPreparation(); assert.equal(h.context.classClockRemaining(h.clock), 10000);
});

test('batch7: live sparring redraws never alternate whole seconds/hundredths or reset a monotonic deadline', async () => {
  const h = appHarness('round'); h.state.session = 'TEST'; h.start(); h.finishPreparation();
  assert.equal(h.clock.syncPending, 10);
  h.state.arenas[1] = { active: false, seconds: 90, remainingMs: 90000 };
  h.context.applyRoundArenaSnapshot(1); assert.equal(h.clock.running, true, 'in-flight stale snapshots ignored');
  await new Promise(resolve => setImmediate(resolve)); assert.equal(h.clock.syncPending, 0);
  h.advance(1234); h.context.paintCourtClocks(); assert.equal(h.q('.round-clock').textContent, '8.77');
  h.state.arenas[1] = { active: true, deadline: 99999999, remainingMs: 999000 };
  for (let i = 0; i < 8; i++) { h.context.applyRoundArenaSnapshot(1); h.context.renderThursdayStudio(); assert.equal(h.q('.round-clock').textContent, '8.77'); }
  assert.equal(h.clock.monotonicDeadline, 10000);
  h.state.arenas[1] = { active: false, remainingMs: 30000 };
  h.context.applyRoundArenaSnapshot(2); assert.equal(h.clock.running, true, 'unrelated court cannot pause the common clock');
  h.context.applyRoundArenaSnapshot(1); assert.equal(h.clock.running, false, 'referee pause adopted');
  h.state.arenas[1] = { active: true, deadline: h.window.Date.now() + 8766, remainingMs: 8766 };
  h.context.applyRoundArenaSnapshot(1); assert.equal(h.context.classClockRemaining(h.clock), 8766);
  assert.match(app, /class="round-clock" role="timer">\$\{fmtArenaTime\(classClockRemaining\(rt\)\)\}/);
});

function mountTool(file, globalName, options) {
  const h = environment(); h.run(read(file)); h.tool = h.window[globalName].mount(h.host, options); return h;
}
test('batch7: interval removes adjustable prep time and starts only after ready voice, 1-second gap and start cue', () => {
  const h = mountTool('monday-interval.js', 'MondayInterval');
  h.tool.configure({ prep: 0, work: 10, rest: 0, rounds: 1 }); assert.equal(h.q('#miClock').textContent, '준비됐나요?');
  assert.doesNotMatch(h.host.innerHTML, /miPrep|data-mi-field="prep"/); h.click('#miToggle');
  assert.equal(h.q('#miToggle').textContent, '일시정지'); assert.equal(h.preparations.at(-1).gapMs, 1000); assert.equal(h.preparations.at(-1).startText, '시작');
  h.finishPreparation();
  assert.equal(h.q('#miToggle').textContent, '일시정지'); assert.equal(h.q('#miClock').textContent, '00:10');
  h.advance(1234); h.click('#miToggle'); h.advance(6000); h.click('#miToggle'); h.advance(8866);
  assert.equal(h.q('#miPhase').textContent, '모두 완료!'); assert.equal(h.audio.filter(([name]) => name === 'end').length, 1);
  h.click('#miReset'); h.click('#miToggle'); assert.equal(h.q('#miClock').textContent, '00:10');
  // v40: 인터벌은 휴식 없이 바로 다음 운동으로 넘어간다(휴식은 서킷 전용).
  h.tool.configure({ prep: 5, work: 10, rest: 3, rounds: 2 }); h.click('#miToggle');
  assert.equal(h.q('#miToggle').textContent, '일시정지'); assert.equal(h.q('#miPhase').textContent, '운동 준비');
  assert.equal(h.q('#miTotalRemaining').textContent, '00:20');
  h.finishPreparation(); h.advance(1234); h.click('#miToggle'); assert.equal(h.q('#miToggle').textContent, '계속하기'); h.advance(5000); h.click('#miToggle'); h.advance(8866);
  assert.equal(h.q('#miPhase').textContent, '운동'); assert.equal(h.q('#miClock').textContent, '00:10');
  h.stall(26000); assert.equal(h.q('#miPhase').textContent, '모두 완료!');
  h.tool.close(); assert.equal(h.jobs.size, 0);
});

test('batch7: circuit catches up across work/rest without drift and pauses on hidden screen', () => {
  const h = mountTool('monday-interval.js', 'MondayInterval');
  h.tool.configure({ mode: 'circuit', rest: 5, repeats: 1, exercises: [
    { name: '스쿼트', seconds: 10 }, { name: '점프', seconds: 10 }, { name: '균형', seconds: 10 }
  ] }); h.click('#miToggle');
  h.finishPreparation();
  // 운동 10초 + 휴식 5초 + 다음 운동 2.345초 경과 지점
  h.stall(17345); assert.equal(h.q('#miPhase').textContent, '운동'); assert.equal(h.q('#miClock').textContent, '00:08'); assert.equal(h.q('#miExercise').textContent, '점프');
  h.document.hidden = true; h.document.emit('visibilitychange'); assert.equal(h.q('#miToggle').textContent, '계속하기');
  h.advance(5000); assert.equal(h.q('#miClock').textContent, '00:08');
  h.document.hidden = false; h.click('#miToggle'); h.jumpWall(900000); h.stall(34000); assert.equal(h.q('#miPhase').textContent, '모두 완료!');
});

test('batch7: stopwatch waits for preparation audio, then preserves precise pause/laps/reset and audio absence', () => {
  for (const sound of [true, false]) {
    const h = environment(); if (!sound) delete h.window.clockAudio;
    h.run(read('tool-stopwatch.js')); h.window.ToolStopwatch.mount(h.host);
    const click = name => { const node = h.q(`[data-ts="${name}"]`); h.q('.ts-root').emit('click', { target: node }); };
    click('toggle'); assert.equal(h.q('[data-ts="toggle"]').textContent, '일시정지');
    if (sound) { assert.equal(h.preparations.at(-1).gapMs, 1000); h.finishPreparation(); } else h.advance(3000);
    h.advance(1234); click('lap'); click('toggle'); assert.equal(h.q('.ts-digits').textContent, '00:01');
    h.advance(10000); click('toggle'); if (sound) h.finishPreparation(); else h.advance(3000); h.advance(8766); click('toggle'); assert.equal(h.q('.ts-digits').textContent, '00:10');
    assert.equal(h.q('.ts-laps').children.length, 1);
    click('reset'); assert.equal(h.q('.ts-digits').textContent, '00:00'); assert.equal(h.q('.ts-laps').children.length, 0);
    click('toggle'); if (sound) h.finishPreparation(); else h.advance(3000); h.advance(1000); click('toggle'); assert.equal(h.q('.ts-digits').textContent, '00:01'); h.window.ToolStopwatch.close(); assert.equal(h.jobs.size, 0);
  }
});

test('batch7: shuttle waits for preparation audio and 1-second gap, then signals exact legs and preserves pause safety', () => {
  const h = mountTool('monday-shuttle.js', 'MondayShuttle'); h.click('#msToggle');
  assert.equal(h.q('#msToggle').textContent, '일시정지'); assert.equal(h.preparations.at(-1).gapMs, 1000); h.finishPreparation(); assert.equal(h.effects.filter(x => x === 'shuttle').length, 1);
  h.advance(1234); h.click('#msToggle'); assert.equal(h.tool.getState().remaining, 7766);
  h.advance(7000); h.click('#msToggle'); h.jumpWall(700000); h.advance(7766);
  assert.equal(h.tool.getState().completed, 1); assert.equal(h.effects.filter(x => x === 'shuttle').length, 2);
  h.stall(10001); assert.equal(h.tool.getState().status, 'paused'); assert.equal(h.tool.getState().completed, 1);
  h.click('#msToggle'); assert.equal(h.q('#msToggle').textContent, '일시정지');
  h.click('#msReset'); assert.equal(h.tool.getState().completed, 0); h.click('#msToggle'); h.finishPreparation(); h.advance(9000); assert.equal(h.tool.getState().completed, 1);
  h.tool.close(); assert.equal(h.jobs.size, 0);
});

function kickCountHarness() {
  const h = environment();
  const code = section(read('ifirst-upgrade.js'), '  const kc = {', '  function renderKickCountPanel(');
  h.host.innerHTML = '<div class="ifirst-kc-stage"></div>' + ['order', 'next', 'name', 'count', 'target', 'bar', 'phase', 'toggle', 'skip'].map(name => `<button data-kc-${name}></button>`).join('');
  Object.assign(h.context, { loadKickCountConfig: () => ({ intervalSec: 2, restSec: 3, items: [{ name: '앞차기', target: 3 }, { name: '돌려차기', target: 3 }] }), playKickBuzzer: () => h.effects.push('kick'), playStepCompleteChime: () => h.effects.push('complete') });
  h.run(code + '\nglobalThis.kickClock = kc;'); h.context.kickClock.open = true; h.context.kickClock.host = h.host;
  return Object.assign(h, { clock: h.context.kickClock });
}
test('batch7: kick exercise count waits 2 seconds after ready audio, then counts with the buzzer and resumes deadlines', () => {
  const h = kickCountHarness(); h.context.startKickCount(); assert.equal(h.q('[data-kc-toggle]').textContent, '일시정지'); assert.equal(h.clock.count, 0); assert.equal(h.preparations.at(-1).gapMs, 2000); assert.equal(h.preparations.at(-1).startText, ''); h.finishPreparation(); assert.equal(h.clock.count, 1);
  h.advance(1234); h.context.pauseKickCount(); assert.equal(h.clock.remainingMs, 766);
  h.advance(6000); h.context.startKickCount(); assert.equal(h.clock.count, 1, 'resume must not invent another kick');
  h.advance(766); assert.equal(h.clock.count, 2); h.advance(2000); assert.equal(h.clock.status, 'resting');
  h.advance(1234); h.context.pauseKickCount(); assert.equal(h.clock.remainingMs, 1766);
  h.advance(5000); h.context.startKickCount(); assert.equal(h.clock.status, 'resting'); h.advance(1766);
  assert.equal(h.clock.index, 1); assert.equal(h.clock.count, 1); assert.equal(h.q('[data-kc-toggle]').textContent, '일시정지');
  h.context.closeKickCountPanel(); assert.equal(h.jobs.size, 0);
});

test('batch7: requested timer routes use dedicated preparation while unrelated game countdowns remain intact', () => {
  assert.match(section(app, 'function beginClockMeasurement(', 'const $=s=>'), /prepareClassClock/);
  for (const file of ['tool-stopwatch.js', 'monday-interval.js', 'monday-shuttle.js']) assert.match(read(file), /gapMs:\s*1000/);
  assert.match(read('monday-games.js'), /window\.clockAudio\.prepare\(null, \{ gapMs: 1000, startOnSpeechBegin: true, onPhase, onStart \}\)/, 'rope game retains dedicated game countdown and starts the clock when the start voice begins');
  assert.match(read('charades-game.js'), /st\.phase = 'countdown'/, 'charades game countdown retained');
  assert.match(read('dayprogram.js'), /Timing is owned by the shared equipment-room tools/);
});
