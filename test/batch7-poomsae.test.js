'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'poomsae-study.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'poomsae-study.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

// Only the module's DOM surface; no browser, server, storage writes or dependencies.
function harness(tab = 'learn') {
  let document, now = 0, nextId = 0;
  const jobs = new Map(), spoken = [];
  const dataKey = key => key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  class Element {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.nodeType = 1; this.ownerDocument = document;
      this.children = []; this.parentNode = null; this.className = ''; this._text = '';
      this.attributes = {}; this.dataset = {}; this.listeners = new Map();
      this.disabled = false; this.hidden = false;
      this.style = { setProperty() {} };
      this.classList = {
        contains: name => this.className.split(/\s+/).includes(name),
        add: (...names) => { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), ...names])].join(' '); },
        toggle: (name, force) => {
          const add = force === undefined ? !this.classList.contains(name) : force;
          if (add) this.classList.add(name);
          else this.className = this.className.split(/\s+/).filter(n => n !== name).join(' ');
          return add;
        }
      };
    }
    set textContent(value) { this.replaceChildren(); this._text = String(value); }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
    append(...nodes) { nodes.forEach(n => { n.remove(); n.parentNode = this; this.children.push(n); }); }
    replaceChildren(...nodes) { this.children.forEach(n => { n.parentNode = null; }); this.children = []; this._text = ''; this.append(...nodes); }
    remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter(n => n !== this); this.parentNode = null; } }
    contains(node) { return this === node || this.children.some(c => c.contains(node)); }
    get isConnected() { return document.documentElement.contains(this); }
    setAttribute(key, value) { if (key.startsWith('data-')) this.dataset[dataKey(key)] = String(value); else this.attributes[key] = String(value); }
    getAttribute(key) { return key.startsWith('data-') ? this.dataset[dataKey(key)] : this.attributes[key]; }
    matches(selector) {
      const attrs = [...selector.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)];
      if (attrs.some(([, key, value]) => this.getAttribute(key) === undefined || (value !== undefined && this.getAttribute(key) !== value))) return false;
      selector = selector.replace(/\[[^\]]+\]/g, '');
      if ([...selector.matchAll(/\.([\w-]+)/g)].some(([, name]) => !this.classList.contains(name))) return false;
      const tag = selector.replace(/\.[\w-]+/g, '').trim();
      return !tag || tag === '*' || this.tagName === tag.toUpperCase();
    }
    querySelectorAll(selector) {
      const choices = selector.split(',').map(s => s.trim().split(/\s+/));
      const matches = (node, parts) => {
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
      const visit = node => node.children.forEach(child => { if (choices.some(parts => matches(child, parts))) result.push(child); visit(child); });
      visit(this); return result;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, new Set()); this.listeners.get(kind).add(fn); }
    removeEventListener(kind, fn) { this.listeners.get(kind)?.delete(fn); }
    emit(kind, event = {}) { this.listeners.get(kind)?.forEach(fn => fn({ target: this, ...event })); }
    click() { if (!this.disabled) this.emit('click'); }
    scrollIntoView() {}
    getBoundingClientRect() { return { top: 0 }; }
  }
  document = new Element('document'); document.baseURI = 'https://dojang.example/';
  document.documentElement = new Element('html'); document.append(document.documentElement);
  document.createElement = tag => new Element(tag);
  const host = new Element('main'); document.documentElement.append(host);
  const window = new Element('window'); window.innerHeight = 800;
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  window.speechSynthesis = { cancel() {}, getVoices: () => [], speak: u => spoken.push(u) };
  const schedule = (fn, delay) => { const id = ++nextId; jobs.set(id, { fn, at: now + delay }); return id; };
  let seed = 7;
  const math = Object.create(Math);
  math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const context = vm.createContext({ window, document, URL, Math: math, setTimeout: schedule, clearTimeout: id => jobs.delete(id) });
  vm.runInContext(fs.readFileSync(path.join(root, 'poomsae-data.js'), 'utf8'), context);
  const data = window.PoomsaePhotoData, original = JSON.stringify(data);
  const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } };
  freeze(data);
  vm.runInContext(source, context); window.PoomsaeStudy.mount(host, { tab });
  return {
    host, window, data, original, spoken, jobs,
    q: selector => host.querySelector(selector), all: selector => host.querySelectorAll(selector),
    click(selector) { const el = host.querySelector(selector); assert.ok(el, selector); el.click(); },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        const job = [...jobs].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!job) break;
        now = job[1].at; jobs.delete(job[0]); job[1].fn();
      }
      now = end;
    },
    close() { window.PoomsaeStudy.close(); assert.equal(jobs.size, 0, 'timers disposed'); assert.equal(JSON.stringify(data), original, 'real datasets unchanged'); }
  };
}
const combined = (cards, key) => cards.map(c => c[key].trim()).filter((s, i, a) => s && s !== a[i - 1]).join(' → ');
function actionGroups(set) {
  const groups = [];
  for (const card of set.cards.slice(2, -2)) {
    const number = String(card.step).match(/^\d+/)[0];
    if (groups.at(-1)?.number !== number) groups.push({ number, cards: [] });
    groups.at(-1).cards.push(card);
  }
  return groups.map(g => g.cards);
}

test('batch7: all Taegeuk 1–8 keep grouped photos/bookends, show only ordinal thumbnails and one three-part header', () => {
  const h = harness();
  try {
    const counts = [16, 18, 18, 17, 20, 21, 22, 21];
    for (let n = 1; n <= 8; n++) {
      const set = h.data.sets.find(s => s.id === 'taegeuk-' + n), groups = actionGroups(set);
      assert.equal(groups.length, counts[n - 1]);
      assert.equal(h.all('.ps-set-tab').length, 0, 'top 1-8 filter bar is removed');
      h.click('.ps-set-picker-toggle');
      h.click('[data-ps-set="' + set.id + '"]');
      const buttons = h.all('[data-ps-card]');
      assert.equal(buttons.length, counts[n - 1] + 4);
      assert.deepEqual(buttons.map(b => b.querySelector('.ps-gallery-number')?.textContent || ''), ['', '', ...groups.map((_, i) => (i + 1) + '번'), '', '']);
      assert.equal(h.q('.ps-gallery-label'), null, 'no duplicate names under learning photos');
      assert.equal(h.q('.ps-gallery-stance'), null, 'no duplicate stances');
      assert.equal(h.q('.ps-gallery-linked-badge'), null, 'only compact ordinal remains');
      assert.ok(h.q('[data-ps-previous]').disabled);
      assert.equal(h.q('.ps-top-position'), null, 'bookend 차렷 does not render yellow position button');
      for (let i = 0; i < groups.length; i++) {
        buttons[i + 2].click();
        const cards = groups[i], top = h.q('.ps-study-top');
        assert.deepEqual(top.children.map(c => c.className), ['ps-study-top-left', 'ps-caption ps-top-caption', 'ps-study-top-right']);
        assert.equal(h.q('.ps-top-position').textContent, (i + 1) + '번 / ' + counts[n - 1] + '번');
        assert.equal(h.q('.ps-ordinal').textContent, (i + 1) + '번');
        assert.equal(h.q('.ps-action-label').textContent, combined(cards, 'label'));
        assert.equal(h.q('.ps-stance')?.textContent || '', combined(cards, 'stance'));
        assert.ok(buttons[i + 2].getAttribute('aria-label').includes(combined(cards, 'label')), 'name remains accessible');
        const images = h.all('.ps-detail-photo img');
        assert.deepEqual(images.map(img => new URL(img.src).pathname), Array.from(cards, c => c.image));
        assert.equal(h.q('.ps-linked-pill')?.textContent || '', cards.length > 1 ? '연결 ' + cards.length + '동작' : '');
        if (cards.length > 1) {
          assert.equal(h.q('.ps-linked-pill').parentNode, top.children[2], 'link count is at the right');
          assert.equal(h.q('.ps-photo-group').dataset.count, String(cards.length));
          assert.equal(h.all('.ps-linked-tag').length, 0, 'no action-name caption under linked photos; name stays in the header');
        }
      }
      for (const [i, label] of [[0, '차렷'], [1, '준비'], [buttons.length - 2, '바로'], [buttons.length - 1, '쉬어']]) {
        buttons[i].click(); assert.equal(h.q('.ps-action-label').textContent, label);
        assert.equal(h.q('.ps-linked-pill'), null, 'bookends do not count as linked actions');
        assert.equal(h.q('.ps-top-position'), null, 'bookends have no top-left position badge');
      }
      assert.ok(h.q('[data-ps-next]').disabled);
      h.click('[data-ps-previous]'); assert.equal(h.q('.ps-action-label').textContent, '바로');
    }
  } finally { h.close(); }
});

test('batch7: basic and required hide numbers/category badges, keep photos/labels, and basic uses right-side category picker', () => {
  const h = harness('basic');
  try {
    for (const tab of ['basic', 'required']) {
      h.click('[data-ps-tab="' + tab + '"]');
      const cards = Array.from(h.data.sets.filter(s => tab === 'basic' ? s.id.startsWith('basic-') : s.id === 'required')).flatMap(s => Array.from(s.cards));
      const buttons = h.all('[data-ps-card]');
      assert.equal(buttons.length, cards.length);
      assert.equal(h.all('.ps-gallery-number').length, 0, tab + ' hides gallery numbers');
      assert.equal(h.all('.ps-gallery-category').length, 0, tab + ' hides gallery category tags');
      assert.equal(h.all('.ps-category').length, 0, tab + ' hides top category bar');
      for (let i = 0; i < cards.length; i++) {
        buttons[i].click();
        assert.equal(h.q('.ps-top-position'), null, tab + ' hides main screen number box');
        assert.equal(h.q('.ps-action-label').textContent, cards[i].label);
        assert.equal(buttons[i].querySelector('.ps-gallery-label').textContent, cards[i].label);
        assert.equal(new URL(h.q('.ps-detail-photo img').src).pathname, cards[i].image);
        assert.equal(h.q('.ps-study-top').children.length, 3);
        if (tab === 'basic') {
          assert.equal(h.q('.ps-stance'), null, 'basic hides category label next to action name');
          assert.ok(h.q('[data-ps-basic-picker]'), 'basic exposes category picker on right side');
        } else {
          assert.equal(h.q('.ps-study-top-right').children.length, 0, 'required keeps top-right clean');
        }
      }
    }
    // Verify basic category dropdown filters accurately
    h.click('[data-ps-tab="basic"]');
    h.click('[data-ps-basic-picker]');
    h.click('[data-ps-category="basic-block"]');
    assert.equal(h.all('[data-ps-card]').length, h.data.sets.find(s => s.id === 'basic-block').cards.length);
    assert.equal(h.q('[data-ps-basic-picker]').textContent, '막기 1');
  } finally { h.close(); }
});

test('batch7: quiz ordinals change to 번 while form ranges, reveal, linked answers and names stay intact', () => {
  const h = harness('quiz');
  try {
    for (let n = 2; n <= 8; n++) h.all('.ps-range-btn')[n].click();
    let sawLinked = false;
    for (let i = 0; i < 60; i++) {
      const question = h.q('.ps-quiz-big-question').textContent;
      assert.match(question, /^태극 1장 \d+번$/);
      const index = Number(question.match(/(\d+)번$/)[1]) - 1;
      const cards = actionGroups(h.data.sets.find(s => s.id === 'taegeuk-1'))[index];
      assert.equal(h.all('.ps-quiz-controls button').length, 1);
      assert.equal(h.all('.ps-quiz-controls button')[0].textContent, '정답 보기');
      h.all('.ps-quiz-controls button')[0].click();
      assert.equal(h.q('.ps-quiz-small-question').textContent, question);
      assert.equal(h.q('.ps-quiz-answer-name').textContent, combined(cards, 'label'));
      assert.equal(h.q('.ps-quiz-answer-stance')?.textContent || '', combined(cards, 'stance'));
      assert.deepEqual(h.all('.ps-quiz-answer-photo img').map(img => new URL(img.src).pathname), Array.from(cards, c => c.image));
      sawLinked ||= cards.length > 1;
      assert.equal(h.all('.ps-quiz-controls button')[0].textContent, '다음 문제');
      h.all('.ps-quiz-controls button')[0].click();
      assert.notEqual(h.q('.ps-quiz-big-question').textContent, question, 'no immediately repeated question');
    }
    assert.ok(sawLinked, 'linked answers exercised');
  } finally { h.close(); }
});

test('batch7: listening hides phase/number hint texts while preserving voice cues, 3-second post-speech interval and pause/resume', () => {
  const h = harness('listen');
  try {
    assert.equal(h.q('.ps-listen-status-box'), null, 'no idle prompt box before starting');
    const target = h.q('.ps-listen-select'); target.value = 'taegeuk-2'; target.emit('change');
    h.click('.ps-listen-start');
    assert.equal(h.all('.ps-listen-choice').length, 4);
    assert.equal(h.q('.ps-listen-status-box'), null, 'no number/phase hint box while listening');
    assert.match(h.spoken[0].text, /^1동작\. /, 'existing voice wording remains intact');
    h.spoken[0].onend();
    assert.equal(h.q('.ps-listen-status-box'), null, 'no step-completed hint text between cues');
    h.tick(2999); assert.equal(h.spoken.length, 1);
    h.tick(1); assert.equal(h.spoken.length, 2);
    assert.match(h.spoken[1].text, /^2동작\. /);
    h.all('.ps-listen-btn')[0].click(); assert.equal(h.all('.ps-listen-btn')[0].textContent, '재시작');
    h.all('.ps-listen-btn')[0].click(); assert.equal(h.all('.ps-listen-btn')[0].textContent, '일시정지');
    assert.equal(h.spoken.length, 3);
    assert.match(h.spoken[2].text, /^2동작\. /);
    h.click('[data-ps-tab="learn"]');
    assert.equal(h.jobs.size, 0, 'switching tab cancels audio timers');
  } finally { h.close(); }
});

function declarations(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(escaped + '\\s*\\{([^}]+)\\}'));
  assert.ok(match, 'CSS rule exists: ' + selector); return match[1];
}
test('batch7: CSS guarantees non-shrinking complete linked captions and removes defeating inline overrides', () => {
  const tag = declarations('.ps-studio .ps-linked-tag');
  assert.match(tag, /flex:0 0 auto/);
  assert.match(tag, /min-height:calc\(1\.4em \+ 12px\)/);
  assert.match(tag, /line-height:1\.4/);
  assert.match(tag, /height:auto/);
  assert.match(tag, /white-space:normal/);
  assert.match(tag, /overflow:visible/);
  assert.doesNotMatch(tag, /text-overflow:ellipsis/);
  assert.match(declarations('.ps-studio .ps-linked-frame'), /flex:1 1 0;min-height:0/);
  const inline = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  // A :not(.ps-photo-group) reference on quiz single images is not a group override.
  assert.doesNotMatch(inline, /(?:^|[},])\s*(?:#app\s+)?\.ps-(?:study-top|top-caption|top-position|bottom-bar|linked-tag|linked-pill|linked-frame|linked-item|photo-group|detail-photo|quiz-big-question)(?:\s|,|\{|\[|\.)/m);
});
test('batch7: header shares pill typography with equal fixed slots; gallery/buttons are compact and image/quiz larger', () => {
  const header = declarations('.ps-studio .ps-study-top');
  assert.match(header, /grid-template-columns:minmax\(0,var\(--ps-pill-width\)\) minmax\(0,1fr\) minmax\(0,var\(--ps-pill-width\)\)/);
  assert.doesNotMatch(header, /flex-wrap:wrap/);
  assert.match(css, /\.ps-studio \.ps-top-position,\.ps-studio \.ps-linked-pill\{[^}]*font-size:16px;[^}]*line-height:1\.35/);
  const topCaption = declarations('.ps-studio .ps-study-top > .ps-caption.ps-top-caption');
  assert.match(topCaption, /justify-content:center/);
  assert.match(topCaption, /grid-column:2 !important/, 'action name stays in the centre header slot');
  assert.match(declarations('.ps-studio .ps-top-caption .ps-action-label'), /font-size:clamp\(26px,2\.7vw,42px\)/);
  assert.match(declarations('.ps-studio .ps-bottom-bar'), /grid-template-columns:104px minmax\(0,1fr\) 104px/);
  assert.match(declarations('.ps-studio .ps-bottom-bar .ps-nav-side'), /height:48px;min-height:48px/);
  assert.match(declarations('.ps-studio .ps-learning-workspace .ps-thumb'), /height:76px/);
  assert.match(declarations('.ps-studio .ps-detail-photo'), /height:clamp\(280px,44dvh,420px\)/);
  assert.match(declarations('.ps-studio .ps-quiz-prompt-center'), /container-type:inline-size/);
  assert.match(declarations('.ps-studio .ps-quiz-big-question'), /font-size:clamp\(64px,12cqw,164px\)/);
});
