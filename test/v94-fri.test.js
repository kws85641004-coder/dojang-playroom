const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const weekday = fs.readFileSync(path.join(root, 'sb-weekday.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'sb-weekday.css'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function fridaySection() {
  const i = weekday.indexOf('function buildFriday()');
  const j = weekday.indexOf('var days = {', i);
  assert.ok(i !== -1 && j > i, 'buildFriday section');
  return weekday.slice(i, j);
}
const fri = fridaySection();

test('cache version unchanged and live preserved', () => {
  assert.match(index, /sb-weekday\.js\?v=20261217-sb45/);
  assert.match(index, /if104/);
});

test('dodge: facedown flip then select then start flow', () => {
  assert.match(fri, /is-facedown/);
  assert.match(fri, /무슨 능력일까\?/);
  assert.match(fri, /터치해서 능력 뒤집기/);
  assert.match(fri, /이 능력 선택하기/);
  assert.match(fri, /선택 확정/);
  assert.match(fri, /startBtn\.disabled = true/);
  assert.match(fri, /이 능력으로 시작/);
  assert.match(css, /\.sbw-dodge-card\.is-selected/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('dodge: old storage key inherited, editor reused for add/edit/delete', () => {
  assert.match(fri, /dojang_arcade_dodge_powers_v3/);
  assert.match(fri, /window\.DodgeEditor\.mount/);
  assert.match(fri, /onSave:/);
  assert.match(fri, /onReset:/);
  assert.match(fri, /onCancel:/);
  assert.match(fri, /s\.description/); // 옛 description 필드 계승
  assert.match(fri, /enabledCount < 3/);
});

test('dodge: direct time input, -1 correction, win/lose/draw verdict', () => {
  assert.match(fri, /직접 입력 적용/);
  assert.match(fri, /timeDirectRow\(dodgeSt\.seconds, 10, 1800/);
  assert.match(fri, /"−1"/);
  assert.match(fri, /if \(get\(\) <= 0\) return;/);
  assert.match(fri, /청팀 승리!/);
  assert.match(fri, /홍팀 승리!/);
  assert.match(fri, /무승부!/);
  assert.match(fri, /종료 · 승패 판정/);
  assert.match(fri, /singleLine: true/);
});

test('charades: old topics restored from charades-game.js data (11 topics)', () => {
  const src = fs.readFileSync(path.join(root, 'charades-game.js'), 'utf8');
  const sandbox = { window: {}, console };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(src, sandbox);
  const topics = sandbox.window.DojangCharades.DEFAULT_TOPICS;
  assert.equal(topics.length, 11);
  for (const t of topics) assert.ok(t.words.length >= 50, t.id + ' words');
  assert.match(fri, /window\.DojangCharades\.DEFAULT_TOPICS/);
});

test('charades: old storage keys inherited and topic editing', () => {
  assert.match(fri, /ifirst_charades_topics_v2/);
  assert.match(fri, /ifirst_charades_prefs_v1/);
  assert.match(fri, /ifirst_charades_recent_v1/);
  assert.match(fri, /새 주제/);
  assert.match(fri, /주제 삭제/);
  assert.match(fri, /기본 주제 복원/);
  assert.match(fri, /단어를 최소 3개 이상/);
  assert.match(fri, /여러 개 선택 가능/);
});

test('charades: pause, pass/correct lists, grade result in big screen', () => {
  assert.match(fri, /일시정지/);
  assert.match(fri, /correctWords\.push/);
  assert.match(fri, /passedWords\.push/);
  assert.match(fri, /전설의 표현왕/);
  assert.match(fri, /환상의 팀워크/);
  assert.match(fri, /몸짓 에이스/);
  assert.match(fri, /✅ 정답/);
  assert.match(fri, /⏭ 패스/);
  assert.match(fri, /render: function \(main\)/);
});

test('charades: phone-head sensor mode with button fallback and cleanup', () => {
  assert.match(fri, /폰 머리 모드/);
  assert.match(fri, /deviceorientation/);
  assert.match(fri, /requestPermission/);
  assert.match(fri, /removeEventListener\("deviceorientation", onTilt\)/);
  assert.match(fri, /버튼 터치도 가능/);
});
