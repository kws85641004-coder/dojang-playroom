'use strict';
// v40: 인터벌(운동별 시간, 휴식 없이 다음 운동, 반복) / 서킷(휴식+5초 카운트, 목표 선택)
// 프리셋 저장·불러오기·삭제, 종료 팝업, 룰렛/셔틀런 텍스트 넘침 CSS를 검증한다.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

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

function mountInterval() {
  const h = environment();
  h.popups = [];
  h.window.showIfirstResultPopup = (el, title, sub) => h.popups.push([title, sub]);
  h.window.hideIfirstResultPopup = () => {};
  h.run(read('monday-interval.js'));
  h.tool = h.window.MondayInterval.mount(h.host);
  return h;
}

test('v40 interval: per-exercise seconds, immediate next exercise, repeats, finish popup', () => {
  const h = mountInterval();
  // 기본 화면은 인터벌이고 메인 버튼 아래에서 서킷으로 바꿀 수 있다.
  assert.equal(h.q('[data-mi-mode="interval"]').getAttribute('aria-pressed'), 'true');
  assert.ok(h.q('[data-mi-mode="circuit"]'), 'circuit switch exists below main buttons');
  h.tool.configure({ repeats: 2, exercises: [
    { name: '천천히 달리기', seconds: 10 }, { name: '빠른 달리기', seconds: 5 }
  ] });
  assert.equal(h.q('#miTotalRemaining').textContent, '00:30');
  h.click('#miToggle'); h.finishPreparation();
  assert.equal(h.q('#miExercise').textContent, '천천히 달리기');
  assert.equal(h.q('#miClock').textContent, '00:10');
  h.advance(10000);
  // 휴식 없이 바로 다음 운동
  assert.equal(h.q('#miPhase').textContent, '운동');
  assert.equal(h.q('#miExercise').textContent, '빠른 달리기');
  assert.equal(h.q('#miClock').textContent, '00:05');
  h.advance(5000);
  // 2번째 반복으로 돌아간다
  assert.equal(h.q('#miExercise').textContent, '천천히 달리기');
  assert.equal(h.q('#miRound').textContent, '2 / 2 반복');
  h.advance(15000);
  assert.equal(h.q('#miPhase').textContent, '모두 완료!');
  assert.deepEqual(h.popups, [['시간 종료!', '인터벌 운동을 모두 마쳤어요!']]);
  h.tool.close();
});

test('v40 circuit: work, rest with 5-second count, next exercise, goal shown, repeats, finish popup', () => {
  const h = mountInterval();
  h.click('[data-mi-mode="circuit"]');
  assert.equal(h.q('[data-mi-mode="circuit"]').getAttribute('aria-pressed'), 'true');
  h.tool.configure({ rest: 8, repeats: 2, exercises: [
    { name: '스쿼트', seconds: 10, goal: '20회' }, { name: '점프', seconds: 10 }
  ] });
  // 운동 4칸 40초 + 사이 휴식 3번 24초
  assert.equal(h.q('#miTotalRemaining').textContent, '01:04');
  h.click('#miToggle'); h.finishPreparation();
  assert.equal(h.q('#miExercise').textContent, '스쿼트');
  assert.match(h.q('#miNext').textContent, /목표 20회/);
  h.advance(10000);
  assert.equal(h.q('#miPhase').textContent, '휴식');
  assert.equal(h.q('#miClock').textContent, '00:08');
  assert.match(h.q('#miNext').textContent, /다음 점프/);
  h.advance(3000); // 휴식 5초 남음부터 카운트
  const counts = h.audio.filter(([name]) => name === 'say').map(([, text]) => text);
  assert.deepEqual(counts, ['5']);
  h.advance(4000);
  const counts2 = h.audio.filter(([name]) => name === 'say').map(([, text]) => text);
  assert.deepEqual(counts2, ['5', '4', '3', '2', '1']);
  h.advance(1000);
  assert.equal(h.q('#miPhase').textContent, '운동');
  assert.equal(h.q('#miExercise').textContent, '점프');
  h.stall(60000);
  assert.equal(h.q('#miPhase').textContent, '모두 완료!');
  assert.deepEqual(h.popups, [['시간 종료!', '서킷 운동을 모두 마쳤어요!']]);
  h.tool.close();
});

test('v40 presets: save, load and delete per mode in localStorage', () => {
  const h = mountInterval();
  h.tool.configure({ repeats: 3, exercises: [{ name: '걷기', seconds: 20 }, { name: '달리기', seconds: 10 }] });
  h.q('#miPresetName').value = '월요 루틴';
  h.click('#miPresetSave');
  const saved = JSON.parse(h.storage.get('dojang-monday-interval-presets-v2'));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].name, '월요 루틴');
  assert.equal(saved[0].mode, 'interval');
  assert.equal(saved[0].config.repeats, 3);
  // 다른 설정으로 바꾼 뒤 프리셋을 불러오면 되돌아온다.
  h.tool.configure({ repeats: 1, exercises: [{ name: '균형', seconds: 30 }] });
  assert.equal(h.q('#miExercise').textContent, '균형');
  const loadBtn = h.host.querySelectorAll('[data-mi-preset-load]')
    .find(b => b.textContent.includes('월요 루틴'));
  assert.ok(loadBtn, 'saved preset chip rendered');
  loadBtn.onclick();
  assert.equal(h.q('#miExercise').textContent, '걷기');
  assert.equal(h.q('#miRepeats').value, '3');
  // 삭제하면 저장소와 화면에서 사라진다.
  const delBtn = h.host.querySelectorAll('[data-mi-preset-del]')[0];
  assert.ok(delBtn, 'delete button rendered');
  delBtn.onclick();
  assert.equal(JSON.parse(h.storage.get('dojang-monday-interval-presets-v2')).length, 0);
  assert.equal(h.host.querySelectorAll('[data-mi-preset-del]').length, 0);
  // 서킷 프리셋은 서킷 화면에서만 보인다.
  h.click('[data-mi-mode="circuit"]');
  const chips = h.host.querySelectorAll('[data-mi-preset-load]').map(b => b.textContent);
  assert.ok(chips.some(t => t.includes('기본 서킷')));
  assert.ok(!chips.some(t => t.includes('달리기 인터벌')));
  h.tool.close();
});

test('v40 legacy saved config migrates reps to goal and rounds to repeats', () => {
  const h = environment();
  h.storage.set('dojang-monday-interval-v2', JSON.stringify({
    work: 30, rest: 15, rounds: 4, title: '옛 인터벌',
    exercises: [{ name: '스쿼트', reps: 20 }, { name: '점프', reps: 0 }]
  }));
  h.run(read('monday-interval.js'));
  const tool = h.window.MondayInterval.mount(h.host);
  assert.equal(h.q('#miExercise').textContent, '스쿼트');
  assert.equal(h.q('#miRepeats').value, '2'); // 4칸 / 운동 2개
  const rows = h.host.querySelectorAll('[data-mi-row]');
  assert.equal(rows[0].querySelector('[data-mi-seconds]').value, '30');
  tool.close();
});

test('v40 roulette and shuttle long text stays inside its box (CSS rules)', () => {
  const css = read('ifirst-upgrade.css');
  const v40 = css.slice(css.indexOf('v40: 운동 룰렛'));
  assert.ok(v40.length > 0, 'v40 overflow section exists');
  assert.match(v40, /\.mw-result\.mw-has-result \{[\s\S]*?overflow:\s*hidden\s*!important;/, 'roulette result clips overflow');
  assert.match(v40, /\.mw-result-xlong \.mw-result-value \{[\s\S]*?font-size:\s*clamp\(28px/, 'extra-long roulette result shrinks');
  assert.match(v40, /\.mw-result-value \{[\s\S]*?overflow-wrap:\s*anywhere\s*!important;/, 'roulette result wraps anywhere');
  assert.match(v40, /#app \.ms-elapsed \{[\s\S]*?position:\s*absolute\s*!important;[\s\S]*?right:/, 'shuttle elapsed pinned bottom-right');
  const wheel = read('monday-wheel.js');
  assert.match(wheel, /mw-result-xlong/, 'wheel tags extra-long winner text');
  const shuttle = read('monday-shuttle.js');
  assert.match(shuttle, /id="msElapsed"/, 'shuttle renders elapsed time');
  assert.match(shuttle, /q\('#msCountLabel'\)\.textContent = config\.voice === 'leg' \? '편도' : '왕복';/, 'count label is only 편도/왕복');
  assert.doesNotMatch(shuttle, /완료 \$\{config\.voice/, 'no 완료 prefix on count label');
  assert.match(shuttle, /'목표 달성!'/, 'short goal popup title');
});
