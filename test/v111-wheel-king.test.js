'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('cache sb37, live if104 preserved, version label v112', () => {
  const index = read('index.html'), core = read('sb-core.js');
  assert.match(index, /sb-weekday\.js\?v=20261217-sb37/);
  assert.match(index, /app\.js\?v=20261216-if104/);
  assert.match(core, /VERSION = "20261217-sb37"/);
  assert.match(core, /새 스케치북 v118/);
});

test('룰렛 옆 큰 목록 + 현재 칸 색 표시', () => {
  const js = read('sb-weekday.js'), css = read('sb-weekday.css');
  assert.match(js, /sbw-wheel-layout/);
  assert.match(js, /paintWheelList\(items, -1\)/);
  assert.match(js, /highlightWheelList\(sliceNow\)/);
  assert.match(js, /highlightWheelList\(winIdx\)/);
  assert.match(css, /\.sbw-wheel-list-row\.is-active/);
});

test('왕중왕전·인터벌·셔틀런 시작 전 내용 숨김', () => {
  const js = read('sb-weekday.js');
  assert.match(js, /display\.textContent = \(preparing \|\| !started\) \? "준비" : \(pickingWinner/);
  assert.match(js, /nameEl\.textContent = \(preparing \|\| !started\) \? "준비"/);
  assert.match(js, /phase === "prep" \|\| phase === "idle"\) \? "준비"/);
  assert.match(js, /winBtn\.style\.display = \(started && !finished\)/);
  assert.match(js, /max: 250, singleLine: true, padX: 0\.9, padY: 0\.9, letterSpacing: "0"/);
});
