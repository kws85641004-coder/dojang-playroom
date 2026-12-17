'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('cache sb42, live if104 preserved, version label v112', () => {
  const index = read('index.html'), core = read('sb-core.js');
  assert.match(index, /sb-weekday\.js\?v=20261217-sb42/);
  assert.match(index, /app\.js\?v=20261216-if104/);
  assert.match(core, /VERSION = "20261217-sb42"/);
  assert.match(core, /새 스케치북 v123/);
});

test('인터벌·서킷: 이름·타이머 확대, 빈 목표 줄 접힘', () => {
  const js = read('sb-weekday.js'), css = read('sb-weekday.css');
  assert.match(js, /fitTextInBox\(nameEl, nameEl, \{ min: 44, max: 180/);
  assert.match(js, /fitTextInBox\(clockEl, clockEl, \{ min: 96, max: 560/);
  assert.match(js, /goalEl\.style\.display = goalEl\.textContent \? "flex" : "none"/);
  assert.match(css, /\.sbw-interval-name \{\s*flex: 0 0 190px/);
});

test('셔틀런 숫자 확대 + 상단 단계 정보 가독성', () => {
  const js = read('sb-weekday.js'), css = read('sb-core.css');
  assert.match(js, /fitTextInBox\(display, big\.stage, \{ min: 90, max: 580, singleLine: true, padX: 0\.94, padY: 0\.94 \}\)/);
  const pill = css.match(/\.sb-big-hud-pill \{([^}]+)\}/);
  assert.ok(pill);
  assert.match(pill[1], /font-size: 22px/);
  assert.match(pill[1], /height: 48px/);
});
