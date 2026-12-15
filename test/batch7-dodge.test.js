'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const app = read('app.js');
const friday = app.slice(app.indexOf('/* ===== 금요일 능력 피구 ===== */'), app.indexOf('/* ===== 타격(발차기) 챌린지 ===== */'));

// No browser, server, production storage or enrollment: run real Friday + audio code
// with an in-memory DOM, controllable device-voice completion and a virtual clock.
function harness({ muted = false } = {}) {
  let now = 0, nextId = 0;
  const jobs = new Map(), history = [], utterances = [], effects = [], bells = [];
  const storage = new Map(muted ? [['dojang-sound', 'off']] : []);
  const schedule = (fn, ms = 0, interval = false) => {
    const job = { id: ++nextId, fn, at: now + ms, ms, interval };
    jobs.set(job.id, job); history.push(job); return job.id;
  };
  const advance = ms => {
    const target = now + ms;
    for (;;) {
      const job = [...jobs.values()].filter(j => j.at <= target).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!job) break;
      now = job.at;
      if (job.interval) job.at += job.ms; else jobs.delete(job.id);
      job.fn();
    }
    now = target;
  };
  const node = (text = '') => ({
    textContent: text, dataset: {}, attributes: {}, listeners: {},
    style: { values: {}, setProperty(key, value) { this.values[key] = value; } },
    setAttribute(key, value) { this.attributes[key] = value; },
    addEventListener(key, fn) { this.listeners[key] = fn; }
  });
  const root = node();
  Object.defineProperty(root, 'innerHTML', {
    get() { return this.html; },
    set(html) {
      this.html = html; this.buttons = []; this.nodes = new Map();
      for (const match of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
        const button = node(match[2]);
        for (const [, key, value] of match[1].matchAll(/([\w-]+)="([^"]*)"/g)) {
          button.attributes[key] = value;
          if (key === 'id') this.nodes.set('#' + value, button);
          if (key.startsWith('data-')) button.dataset[key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
        }
        this.buttons.push(button);
      }
      if (html.includes('id="dodgeSecInput"')) this.nodes.set('#dodgeSecInput', { value: String(state.dodgeTimerSec) });
      if (html.includes('id="powerEditorMount"')) this.nodes.set('#powerEditorMount', node());
      if (/\bclass="[^"]*\bdodge-match\b/.test(html)) {
        const stage = node();
        for (const className of ['dodge-match-clock', 'dodge-match-status', 'dodge-match-progress']) this.nodes.set('.' + className, node());
        stage.querySelector = selector => this.nodes.get(selector) || null;
        this.nodes.set('.dodge-match', stage);
      }
    }
  });
  root.querySelectorAll = selector => {
    const attribute = selector.match(/^\[([^\]]+)\]$/)?.[1];
    return attribute ? root.buttons.filter(button => attribute in button.attributes) : [];
  };
  root.querySelector = selector => root.nodes.get(selector) || root.querySelectorAll(selector)[0] || null;
  const document = { querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const window = {
    addEventListener() {},
    speechSynthesis: { getVoices: () => [{ lang: 'ko-KR', voiceURI: 'test-ko', localService: true }], speak: item => utterances.push({ item, at: now }), cancel() {} },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    playGameSound: effect => effects.push(effect)
  };
  const powers = [
    { id: 'p1', name: '짧은 능력', desc: '함께 피해요.', tier: 'fun', enabled: true },
    { id: 'p2', name: '전략 카드', desc: '관리자가 입력한 긴 설명\n원문도 보존해요.', tier: 'strategy', enabled: true },
    { id: 'p3', name: '판 뒤집기', desc: '마지막까지 집중해요.', tier: 'flip', enabled: true }
  ];
  let state;
  const context = vm.createContext({
    window, document, location: { pathname: '/', search: '' }, URLSearchParams,
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    setTimeout: (fn, ms) => schedule(fn, ms), setInterval: (fn, ms) => schedule(fn, ms, true),
    clearTimeout: id => jobs.delete(id), clearInterval: id => jobs.delete(id),
    Date: class extends Date { static now() { return now; } },
    Math, console, loadDodgePowers: () => powers,
    DEFAULT_DODGE_POWERS: powers, TIER_META: { fun: { border: '#aaf' }, strategy: { border: '#faf' }, flip: { border: '#ffa' } },
    $: selector => selector === '#activityRoot' ? root : root.querySelector(selector),
    fmt: n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`,
    esc: value => String(value), chosenDay: '금요일', toast() {},
    bell: message => { bells.push(message); window.clockAudio.end(message); }
  });
  const fields = app.slice(app.indexOf('  dodgePowers: loadDodgePowers(),'), app.indexOf('  session:', app.indexOf('  dodgePowers: loadDodgePowers(),')));
  vm.runInContext(`const state={view:'dodge',${fields}};`, context);
  state = vm.runInContext('state', context);
  for (const file of ['dodge-deck.js', 'dodge-card-face.js', 'gamefx.js']) vm.runInContext(read(file), context, { filename: file });
  window.playGameSound = effect => effects.push(effect);
  window.playDodgeEndBuzzer = () => bells.push('dodge-end-buzzer');
  vm.runInContext(friday, context, { filename: 'app.js:Friday' });
  const run = code => vm.runInContext(code, context);
  run('renderRoyFridayDodge()');
  return { window, state, root, jobs, history, utterances, effects, bells, advance, run,
    finish(text) { const cue = utterances.at(-1); assert.equal(cue.item.text, text); cue.item.onend(); },
    click(selector) {
      // 새 흐름(설정 → 피구 시작 → 큰화면 카드 고르기 → 시작)을 거쳐 경기 시작까지 간다.
      if (selector === '#dodgeStartBtn' && !state.dodgePlaying && state.dodgeStage !== 'cards') {
        const begin = root.querySelector('#dodgeBeginBtn'); assert.ok(begin, '#dodgeBeginBtn'); begin.onclick();
      }
      if (selector === '#dodgeStartBtn' && !state.dodgePlaying && state.dodgeStage === 'cards' && !state.currentPowerId) {
        const card = root.querySelectorAll('[data-pick-draft]')[0]; assert.ok(card, 'dodge card');
        card.onclick();
        root.querySelectorAll('[data-pick-draft]')[0].onclick();
      }
      const button = root.querySelector(selector); assert.ok(button, selector); button.onclick();
    },
    get now() { return now; }
  };
}

function finishPreparation(h) {
  h.finish('준비'); h.advance(2000); h.finish('시작');
}

test('Dodge enters pause immediately, waits for ready + exactly 2s silence + start completion', () => {
  const h = harness();
  h.click('#dodgeStartBtn');
  assert.equal(h.root.querySelector('#dodgeStartBtn').textContent, '일시정지');
  assert.equal(h.state.dodgeTimerPreparing, true);
  assert.equal(h.state.dodgeTimerRunning, false);
  assert.equal(h.state.dodgeTimerLeft, 90);
  h.advance(350); h.finish('준비');
  h.advance(1999);
  assert.equal(h.utterances.length, 1, 'start voice cannot begin before two seconds after ready ends');
  assert.equal(h.state.dodgeTimerLeft, 90);
  h.advance(1);
  assert.equal(h.utterances.at(-1).item.text, '시작');
  assert.equal(h.utterances.at(-1).at, 2350);
  h.advance(400);
  assert.equal(h.state.dodgeTimerRunning, false, 'clock waits for start voice to end');
  h.finish('시작');
  assert.equal(h.state.dodgeTimerDeadline, h.now + 90000, 'no six-second padding');
  assert.equal(h.state.dodgeTimerRunning, true);
  h.advance(1000); assert.equal(h.state.dodgeTimerLeft, 89);
  h.advance(89000); assert.equal(h.state.dodgeTimerLeft, 0);
  assert.equal(h.bells.length, 1);
  assert.equal(h.root.querySelector('.dodge-match').dataset.state, 'ended');
});

test('double starts and detached start buttons never restart preparation', () => {
  const h = harness(), oldStart = h.root.querySelector('#dodgeBeginBtn');
  oldStart.onclick(); oldStart.onclick();
  const card = h.root.querySelectorAll('[data-pick-draft]')[0]; card.onclick();
  h.root.querySelectorAll('[data-pick-draft]')[0].onclick();
  h.run('startDodgeMatch()');
  assert.equal(h.utterances.length, 1);
  finishPreparation(h);
  h.run('startDodgeMatch()');
  assert.equal([...h.jobs.values()].filter(j => j.interval).length, 1);
});

for (const phase of ['ready', 'gap', 'start']) {
  test(`pause during ${phase} cancels speech and ignores stale completion after resume`, () => {
    const h = harness(); h.click('#dodgeStartBtn');
    if (phase !== 'ready') h.finish('준비');
    if (phase === 'start') h.advance(2000);
    const staleSpeech = h.utterances.at(-1).item;
    h.click('#dodgeStartBtn');
    assert.equal(h.root.querySelector('#dodgeStartBtn').textContent, '계속하기');
    assert.equal(h.state.dodgeTimerPreparing, false);
    h.click('#dodgeStartBtn');
    staleSpeech.onend();
    h.advance(100);
    assert.equal(h.state.dodgeTimerRunning, false);
    assert.equal(h.state.dodgeTimerPhase, 'ready');
    finishPreparation(h);
    assert.equal(h.state.dodgeTimerRunning, true);
    assert.equal([...h.jobs.values()].filter(j => j.interval).length, 1);
  });
}

test('reset and return to cards cancel queued preparation without an old countdown', () => {
  for (const selector of ['#dodgeResetMatchBtn', '#dodgeStopMatchBtn']) {
    const h = harness(); h.click('#dodgeStartBtn'); h.finish('준비');
    h.click(selector); h.advance(10000);
    assert.equal(h.state.dodgeTimerRunning, false);
    assert.equal(h.state.dodgeTimerPreparing, false);
    assert.equal(h.state.dodgeTimerLeft, 90);
    assert.equal(h.utterances.length, 1);
    assert.equal(h.bells.length, 0);
    assert.equal(h.jobs.size, 0);
  }
});

test('navigation cancellation and leaked audio callbacks are generation guarded', () => {
  const h = harness(); let old;
  h.window.clockAudio.prepare = (_, callbacks) => { old = callbacks; return () => {}; };
  h.click('#dodgeStartBtn');
  h.run('stopDodgeTimer(); state.dodgePlaying=false; state.view="home";');
  old.onPhase('start'); old.onGapTick(1); old.onStart();
  h.advance(20000);
  assert.equal(h.state.dodgeTimerRunning, false);
  assert.equal(h.state.dodgeTimerHandle, null);
  assert.equal(h.bells.length, 0);
  assert.equal(h.jobs.size, 0);
});

test('Friday game switch cancels preparation before mounting charades', () => {
  const h = harness();
  h.window.DojangCharades = { mount: () => () => {} };
  h.run('state.view="week"; state.fridayActivity="dodge"; renderRoyFridayDodge()');
  h.click('#dodgeStartBtn'); h.finish('준비');
  const charades = h.root.querySelectorAll('[data-friday-switch]').find(button => button.dataset.fridaySwitch === 'charades');
  assert.ok(charades);
  charades.listeners.click();
  h.advance(10000);
  assert.equal(h.state.fridayActivity, 'charades');
  assert.equal(h.state.dodgePlaying, false);
  assert.equal(h.state.dodgeTimerPreparing, false);
  assert.equal(h.state.dodgeTimerRunning, false);
  assert.equal(h.jobs.size, 0);
  assert.equal(h.bells.length, 0);
});

test('live pause preserves milliseconds and a leaked old interval cannot affect a new match', () => {
  const h = harness(); h.click('#dodgeStartBtn'); finishPreparation(h);
  const oldInterval = h.history.find(j => j.interval);
  h.advance(1250); h.click('#dodgeStartBtn');
  assert.equal(h.state.dodgeTimerRemainingMs, 88750);
  h.advance(5000); assert.equal(h.state.dodgeTimerLeft, 89);
  h.click('#dodgeStartBtn'); finishPreparation(h);
  assert.equal(h.state.dodgeTimerDeadline, h.now + 88750);
  const deadline = h.state.dodgeTimerDeadline;
  oldInterval.fn(); assert.equal(h.state.dodgeTimerDeadline, deadline);
  h.advance(88800); assert.equal(h.bells.length, 1);
});

test('muted / unavailable audio keeps physical staging and fallback cancels every phase', () => {
  const muted = harness({ muted: true }); muted.click('#dodgeStartBtn');
  muted.advance(4029); assert.equal(muted.state.dodgeTimerRunning, false);
  muted.advance(1); assert.equal(muted.state.dodgeTimerRunning, true);
  assert.equal(muted.state.dodgeTimerLeft, 90);
  assert.equal(muted.utterances.length, 0);
  for (const ms of [0, 1500, 3500]) {
    const h = harness(); delete h.window.clockAudio.prepare;
    h.click('#dodgeStartBtn'); h.advance(ms); h.click('#dodgeStartBtn'); h.advance(10000);
    assert.equal(h.state.dodgeTimerRunning, false);
    assert.equal(h.jobs.size, 0);
    assert.equal(h.state.dodgeTimerLeft, 90);
  }
  const noAudio = harness(); noAudio.window.clockAudio.prepare = () => { throw new Error('unavailable'); };
  noAudio.click('#dodgeStartBtn'); noAudio.advance(4030);
  assert.equal(noAudio.state.dodgeTimerRunning, true);
});

test('synchronous preparation completion does not leave a stale cancel schedule', () => {
  const h = harness();
  h.window.clockAudio.prepare = (_, callbacks) => { callbacks.onStart(); return () => {}; };
  h.click('#dodgeStartBtn');
  assert.equal(h.state.dodgeTimerCancel, null);
  assert.equal(h.state.dodgeTimerPreparing, false);
  assert.equal(h.state.dodgeTimerRunning, true);
  assert.equal([...h.jobs.values()].filter(j => j.interval).length, 1);
});

test('printed cards retain flip/shuffle SFX, selection, hidden contents and admin edit hooks', () => {
  const h = harness();
  // 첫 화면은 설정(시간+능력 편집)이고, 피구 시작을 눌러야 카드 3장이 나온다
  assert.ok(h.root.innerHTML.includes('id="dodgeSecInput"'), 'setup shows time setting');
  assert.ok(h.root.innerHTML.includes('id="openPowerEditorBtn"'), 'setup shows ability editor');
  assert.equal((h.root.innerHTML.match(/is-facedown/g) || []).length, 0, 'no cards on setup screen');
  h.root.querySelector('#dodgeBeginBtn').onclick();
  assert.equal(h.state.dodgeStage, 'cards');
  assert.equal((h.root.innerHTML.match(/is-facedown/g) || []).length, 3);
  const card = h.root.querySelectorAll('[data-pick-draft]')[0]; card.onclick();
  assert.deepEqual(h.effects, ['cardFlip']);
  assert.equal((h.root.innerHTML.match(/is-selected/g) || []).length, 0, 'flipping a card reveals it without selecting it');
  assert.equal(h.state.currentPowerId, null, 'flipping alone does not lock currentPowerId');
  assert.equal(h.root.innerHTML.includes('선택 확정'), false, 'no selected badge shown before explicit selection');
  assert.equal((h.root.innerHTML.match(/is-facedown/g) || []).length, 2);
  assert.equal(h.root.innerHTML.includes('is-just-flipped'), true);
  const revealedCard = h.root.querySelectorAll('[data-pick-draft]')[0]; revealedCard.onclick();
  assert.deepEqual(h.effects, ['cardFlip', 'cardJoy']);
  assert.equal((h.root.innerHTML.match(/is-selected/g) || []).length, 1, 'second click confirms selection');
  assert.equal(h.root.innerHTML.includes('is-just-selected'), true, 'explicit selection triggers confirm animation class');
  assert.equal(h.state.currentPowerId, revealedCard.dataset.pickDraft);
  h.click('#rerollThreeBtn'); assert.equal(h.effects.at(-1), 'cardShuffle');
  assert.equal((h.root.innerHTML.match(/is-shuffling"/g) || []).length, 3);
  assert.equal(h.state.currentPowerId, null);
  // 시작은 카드를 골라야만 눌린다(자동 선택 없음)
  h.root.querySelector('#dodgeStartBtn').onclick();
  assert.equal(h.state.dodgePlaying, false, 'start blocked before choosing a card');
  let editor;
  const setupHarness = harness();
  setupHarness.window.DodgePowerStore = { list: () => setupHarness.state.dodgePowers, save: cards => { setupHarness.state.dodgePowers = cards; }, reset() {} };
  setupHarness.window.DodgeEditor = { mount: (_, options) => { editor = options; } };
  setupHarness.click('#openPowerEditorBtn');
  assert.equal(editor.cards.length, 3);
  editor.onSave(editor.cards);
  assert.equal(setupHarness.state.dodgeEditorOpen, false);
  assert.equal(setupHarness.state.dodgeStage, 'setup', 'editor returns to setup screen');
  const hidden = h.window.DodgeCardFace.powerCard({ name: '<secret>', desc: 'hidden' }, 0, { faceDown: true });
  assert.equal(hidden.includes('secret'), false);
  const shown = h.window.DodgeCardFace.powerCard({ name: '<name>', desc: 'line1\nline2' }, 0);
  assert.ok(shown.includes('&lt;name&gt;'));
  assert.ok(shown.includes('line1\nline2'));
});

test('card CSS keeps a 320px minimum footprint with joy animation and reduced-motion rules', () => {
  const css = read('dodge-pack.css'), upgrade = read('ifirst-upgrade.css'), js = read('ifirst-upgrade.js');
  const geometry = css.match(/#app \.roy-friday-dodge \.dp-card \{([^}]+)\}/)[1];
  for (const property of ['width: 100%', 'height: auto !important', 'min-height: 320px !important', 'max-height: none !important', 'padding: 16px !important', 'box-sizing: border-box', 'overflow: hidden', 'transition: transform']) assert.ok(geometry.includes(property), property);
  assert.match(css, /\.dp-card:hover \{ transform: translateY\(-4px\); \}/);
  assert.match(css, /\.dp-card\.is-selected \{[\s\S]*?animation: dodgeCardJoyPop [\s\S]*?dodgeCardJoyFloat/);
  assert.match(css, /@keyframes dodgeCardJoyPop/);
  assert.match(css, /\.dp-card\.is-selected::after \{[\s\S]*?animation: dodgeSparkleSpin/);
  assert.match(css, /\.dp-card-description \{[^}]*align-items: center;[^}]*min-height: 0;[^}]*overflow: visible;/);
  assert.match(css, /\.dp-card-action \{[^}]*margin-top: 0;/);
  const back = upgrade.match(/#app \.dp-card\.is-facedown \{([^}]+)\}/)[1];
  assert.doesNotMatch(back, /min-height|padding:/, 'back must not redefine card size');
  assert.doesNotMatch(upgrade, /\.dp-card\.is-selected\s*\{[^}]*transform:/);
  assert.match(upgrade, /100% \{ transform: none; opacity: 1; \}/);
  assert.match(upgrade, /prefers-reduced-motion: reduce\) \{\s*#app \.dp-card\.is-just-flipped,[\s\S]*?animation: none !important;/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{[\s\S]*?\.dodge-match-status \{ animation: none !important;/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{[\s\S]*?\.dp-card\.is-selected,[\s\S]*?\.dp-card\.is-selected::after \{ animation: none !important; \}/, 'joy animation respects reduced motion');
  assert.match(js, /btn\.id === 'dodgeStartBtn' \|\| btn\.closest\('\.roy-friday-dodge, \.dodge-match'\)\) return;/, 'modern start bypasses delayed yellow confirmation');
  assert.match(js, /cards\.some\(card => card\.classList\.contains\('dp-card'\)\)/, 'printed cards bypass legacy size / dimming modifiers');
  assert.ok(upgrade.includes('width: 1280px !important;') && upgrade.includes('height: 720px !important;'), '16:9 TV baseline preserved');
});
