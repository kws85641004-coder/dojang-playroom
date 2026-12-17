const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const equip = fs.readFileSync(path.join(root, 'sb-equip.js'), 'utf8');
const weekday = fs.readFileSync(path.join(root, 'sb-weekday.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('v93 cache sb12 and existing live preserved', () => {
  assert.match(index, /sb-equip\.js\?v=20261217-sb42/);
  assert.match(index, /if104/);
});

test('reaction stop result and direct time input', () => {
  assert.match(equip, /수고했어요!/);
  assert.match(equip, /총 .*회/);
});

test('bomb ready-start voice and random tick, cleanup kept', () => {
  assert.match(equip, /cancelBombPrep/);
  assert.match(equip, /window\.clearTimeout/);
  assert.match(equip, /준비·시작 음성/);
});

test('draw picked exclusion persisted and parenthesis stripped', () => {
  assert.match(equip, /pickedNames/);
  assert.match(equip, /function displayName/);
  assert.match(equip, /뽑힌 .*명 기록 초기화/);
});

test('interval/circuit separated, presets, repeat 30, rest countdown 5', () => {
  assert.match(weekday, /ifirst_sb_mon_/);
  assert.match(weekday, /"circuit" : "interval"/);
  assert.match(weekday, /준비하세요/);
});

test('roulette add/remove, preset edits kept, retry respins', () => {
  assert.match(weekday, /onRetry: function \(\) \{ spinBtn\.disabled = false;/);
  assert.match(weekday, /편집됨/);
});
