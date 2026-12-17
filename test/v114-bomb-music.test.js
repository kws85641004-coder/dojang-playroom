const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v114 sb33, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-core\.js\?v=20261217-sb40/);
  assert.match(read('index.html'), /arcade-bgm\.js\?v=20261217-sb40/);
  assert.match(read('sb-core.js'), /새 스케치북 v121/);
});

test('폭탄게임: 째깍 대신 레이스 테마, 펑 순간 정지', () => {
  const eq = read('sb-equip.js');
  const bomb = eq.slice(eq.indexOf('function buildBomb'), eq.indexOf('function buildVehicle'));
  assert.match(bomb, /playGame\("race"\)/);
  assert.match(bomb, /stopGame\(\)[\s\S]{0,120}Core\.audio\.explosion\(\)/);
  assert.doesNotMatch(bomb, /scheduleTick/);
  assert.match(read('arcade-bgm.js'), /function playGame/);
  assert.match(read('arcade-bgm.js'), /function stopGame/);
});
