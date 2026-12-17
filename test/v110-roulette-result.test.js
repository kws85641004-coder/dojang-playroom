'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('cache sb34, live if104 preserved, version label v112', () => {
  const index = read('index.html'), core = read('sb-core.js');
  assert.match(index, /sb-weekday\.js\?v=20261217-sb34/);
  assert.match(index, /app\.js\?v=20261216-if104/);
  assert.match(core, /VERSION = "20261217-sb34"/);
  assert.match(core, /새 스케치북 v115/);
});

test('룰렛 결과: 운동 이름 1줄, 횟수 아래 줄 조금 작게', () => {
  const js = read('sb-weekday.js');
  assert.match(js, /winText\.match\(\/\^\(\.\*\?\)\\s\*\(\\d\+\\s\*\(\?:회\|초\|분\|개\)\)\$\/\)/);
  assert.match(js, /"sbe-dice-mission", winName/);
  assert.match(js, /"sbe-dice-count", winCount/);
  assert.match(js, /fitTextInBox\(nameEl, resMain, \{ min: 48, max: 300, singleLine: true/);
});
