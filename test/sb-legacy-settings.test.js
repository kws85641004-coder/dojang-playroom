const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const equip = fs.readFileSync(path.join(__dirname, '..', 'sb-equip.js'), 'utf8');

test('sketchbook restores legacy dice, reaction, and wifi settings', () => {
  assert.match(equip, /dojang-monday-strength-dice-v1/);
  assert.match(equip, /dojang-monday-dice-count/);
  assert.match(equip, /dojang-playroom\.signal-movements\.v1/);
  assert.match(equip, /dojang_elem_wifi_qr_v1/);
  assert.match(equip, /showPw: false/);
  assert.match(equip, /st\.showPw = false;/);
});

test('dice result uses the fullscreen result popup, big single line', () => {
  const dice = equip.slice(equip.indexOf('function buildDice()'), equip.indexOf('function buildDraw()'));
  assert.match(dice, /big\.showResult\(\{\s*render: function \(resMain\)/); assert.match(dice, /sbe-dice-mission/);
  assert.doesNotMatch(dice, /resultBar/);
});

test('draw never substitutes sample names for an empty roster', () => {
  assert.doesNotMatch(equip, /if \(!pool\.length\) pool = SAMPLE_12/);
  assert.match(equip, /명단이 없어요/);
  assert.match(equip, /설정에서 명단을 넣어 주세요/);
});
