const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v113 sb32, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-core\.js\?v=20261217-sb42/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v123/);
});

test('다시 규칙이 RULES.md 원칙에 명시', () => {
  assert.match(read('RULES.md'), /다시\/리셋은 준비 상태 복귀/);
  assert.match(read('RULES.md'), /즉시 재시작하지 않는다/);
});

test('결과 팝업 다시는 즉시 재시작하지 않음 (반응도전·폭탄 제외)', () => {
  const eq = read('sb-equip.js'), wd = read('sb-weekday.js');
  assert.doesNotMatch(eq, /onRetry: function \(\) \{ (?:resetAll\(\)|resetAll\(true\)|resetIdle\(\)); (?:toggleRun|doSingleDraw|doTeamDraw)\(\)/);
  assert.doesNotMatch(eq, /onRetry: function \(\) \{ doRoll\(\)/);
  assert.match(eq, /onRetry: function \(\) \{ resetDicePose\(\); \}/);
  assert.doesNotMatch(wd, /onRetry: (?:spin|function \(\) \{ resetAll\(\); (?:startRun|startSession|startKing|start)\(\)|function \(\) \{ resetAll\(\); startBtn\.click\(\))/);
});

test('주사위 확대', () => {
  const css = read('sb-equip.css');
  assert.match(css, /--d-size: 300px/);
  assert.match(css, /--d-size: 400px/);
});
