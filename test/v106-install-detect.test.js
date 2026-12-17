'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('cache sb37, live if104 preserved, version label v112', () => {
  const index = read('index.html'), core = read('sb-core.js');
  assert.match(index, /sb-core\.js\?v=20261217-sb37/);
  assert.match(index, /app\.js\?v=20261216-if104/);
  assert.match(core, /VERSION = "20261217-sb37"/);
  assert.match(core, /새 스케치북 v118/);
});

test('설치 판정은 standalone만 — 브라우저 전체화면을 설치됨으로 오판하지 않는다', () => {
  const core = read('sb-core.js');
  const m = core.match(/var standalone = ([^;]+);/);
  assert.ok(m, 'standalone 판정식이 있다');
  assert.match(m[1], /display-mode: standalone/);
  assert.match(m[1], /navigator\.standalone === true/);
  assert.doesNotMatch(m[1], /fullscreen/, 'fullscreen은 설치 판정에 쓰지 않는다');
});

test('스케치북 manifest는 standalone으로 열려 설치 판정과 맞는다', () => {
  const sb = JSON.parse(read('sb.webmanifest'));
  assert.equal(sb.display, 'standalone');
  assert.deepEqual(sb.display_override, ['standalone']);
  assert.equal(sb.start_url, '/?new=1');
});
