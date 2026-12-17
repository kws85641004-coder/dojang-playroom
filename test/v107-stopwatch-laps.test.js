'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('cache sb36, live if104 preserved, version label v112', () => {
  const index = read('index.html'), core = read('sb-core.js');
  assert.match(index, /sb-equip\.js\?v=20261217-sb36/);
  assert.match(index, /app\.js\?v=20261216-if104/);
  assert.match(core, /VERSION = "20261217-sb36"/);
  assert.match(core, /새 스케치북 v117/);
});

test('스톱워치 기록 줄: 1·2·3등 고정 + 4등 이후는 최신 기록만', () => {
  const equip = read('sb-equip.js');
  const m = equip.match(/function paintLaps\(\) \{([\s\S]*?)\n        \}/);
  assert.ok(m, 'paintLaps가 있다');
  assert.match(m[1], /Math\.min\(3, sessionLaps\.length\)/, '1~3등 고정');
  assert.match(m[1], /sessionLaps\.length >= 4\) indices\.push\(sessionLaps\.length - 1\)/, '최신 기록만 추가');
  assert.doesNotMatch(m[1], /sessionLaps\.forEach/, '전체 기록을 다 그리지 않는다');
});

test('기록 칩은 줄 안에서 줄어들고 글자가 자동 축소돼 잘리지 않는다', () => {
  const css = read('sb-equip.css'), equip = read('sb-equip.js');
  const pill = css.match(/\.sbe-big-lap-pill \{([^}]+)\}/);
  assert.ok(pill);
  assert.match(pill[1], /flex: 1 1 0/);
  assert.match(pill[1], /min-width: 0/);
  assert.match(pill[1], /white-space: nowrap/);
  assert.match(equip, /pill\.scrollWidth > pill\.clientWidth/, '넘치면 글자 자동 축소');
});
