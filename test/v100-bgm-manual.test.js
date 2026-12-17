const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('cache sb29, live if104 preserved, version label v106', () => {
  const index = read('index.html');
  const core = read('sb-core.js');
  assert.match(index, /sb-core\.js\?v=20261217-sb29/);
  assert.match(index, /if104/);
  assert.match(core, /VERSION = "20261217-sb29"/);
  assert.match(core, /새 스케치북 v110/);
});

test('BGM 자동 재생 금지: 큰화면 전환만으로 재생·정지하지 않는다', () => {
  const core = read('sb-core.js');
  const open = core.slice(core.indexOf('function openBigScreen'), core.indexOf('function openBigScreen') + 600);
  assert.doesNotMatch(open, /DojangBGM\.play/);
  const close = core.slice(core.indexOf('function closeBigScreen'), core.indexOf('function openBigScreen'));
  assert.doesNotMatch(close, /DojangBGM\.stop/);
  // 재생은 설정 미리 듣기 버튼(사용자 직접 조작)에서만
  const plays = core.match(/DojangBGM\.play/g) || [];
  assert.equal(plays.length, 1);
  assert.match(core, /BGM 미리 듣기/);
  assert.doesNotMatch(core, /자동 재생돼요/);
});

test('제5 원칙 소리 보호: BGM 자동 재생 금지 명시', () => {
  const rules = read('RULES.md');
  assert.match(rules, /BGM 자동 재생 금지/);
  assert.match(rules, /외부 배경음악을 끊지 않는다/);
});

test('주사위 결과 팝업: 전체화면 일반 결과 팝업, 크게 1줄', () => {
  const equip = read('sb-equip.js');
  const core = read('sb-core.js');
  const css = read('sb-core.css');
  const rules = read('RULES.md');
  assert.match(equip, /big\.showResult\(\{\s*render: function \(resMain\)/); assert.match(equip, /sbe-dice-mission/);
  assert.doesNotMatch(equip, /is-popup/);
  // 결과 팝업 전체화면 (inset 0, 불투명)
  const overlay = css.slice(css.indexOf('.sb-result-overlay'), css.indexOf('.sb-result-main'));
  assert.match(overlay, /position: absolute;\s*inset: 0;/);
  assert.match(overlay, /background: #0b0f1a/);
  // 핵심 문구 크게 1줄 자동 축소 (render 결과 포함 통일)
  assert.match(core, /max: 340, singleLine:/);
  assert.match(rules, /모든 결과 팝업은 \*\*전체화면\*\*/);
  assert.match(rules, /주사위를 가려도 된다/);
  assert.doesNotMatch(rules, /주사위.*덮지 않/);
});

test('BGM 기본 꺼짐, 폭탄 펑 효과음 우선', () => {
  const core = read('sb-core.js');
  assert.match(core, /bgmEnabled: false/);
  assert.match(core, /saved\.bgmManual !== true\) merged\.bgmEnabled = false/);
  assert.doesNotMatch(core, /out\.bgmEnabled = bgm\.enabled/);
  const boom = core.slice(core.indexOf('explosion: function'), core.indexOf('speak: function'));
  assert.match(boom, /DojangBGM\.stop/);
  assert.match(boom, /1\.5 \* pct \/ 100/);
});
