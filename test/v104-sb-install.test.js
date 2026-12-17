'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('cache sb35, live if104 preserved, version label v106', () => {
  const index = read('index.html'), core = read('sb-core.js');
  assert.match(index, /sb-core\.js\?v=20261217-sb35/);
  assert.match(index, /app\.js\?v=20261216-if104/);
  assert.match(core, /VERSION = "20261217-sb35"/);
  assert.match(core, /새 스케치북 v116/);
});

test('스케치북 전용 manifest는 새 웹앱(?new=1)으로 열린다', () => {
  const sb = JSON.parse(read('sb.webmanifest'));
  const tv = JSON.parse(read('app.webmanifest'));
  assert.equal(sb.start_url, '/?new=1');
  assert.equal(sb.id, '/?new=1');
  assert.match(sb.name, /새 웹앱/);
  assert.equal(sb.orientation, 'landscape');
  assert.ok(sb.icons.length >= 2);
  // 옛 화면 manifest는 그대로
  assert.equal(tv.start_url, '/');
  assert.equal(tv.id, '/');
  const index = read('index.html');
  assert.match(index, /<link rel="alternate" data-sb-manifest href="\/sb\.webmanifest\?v=20261217-sb35"/);
  assert.match(index, /<link rel="alternate" data-room-manifest href="\/app\.webmanifest\?v=20261216-if104">/);
});

function manifestHarness(pathname, search) {
  const rootManifest = { rel: 'alternate' }, phoneManifest = { rel: 'alternate' }, sbManifest = { rel: 'alternate' };
  const document = {
    querySelector: sel => sel === '[data-room-manifest]' ? rootManifest : sel === '[data-sb-manifest]' ? sbManifest : phoneManifest,
    querySelectorAll: () => [], addEventListener: () => {}
  };
  const window = { screen: {}, matchMedia: () => ({ matches: false }), addEventListener: () => {} };
  const ctx = vm.createContext({ window, document, navigator: {}, location: { pathname, search }, URLSearchParams });
  vm.runInContext(read('phone-orientation.js'), ctx);
  return { rootManifest, phoneManifest, sbManifest };
}

test('?new=1에서만 스케치북 manifest를 고르고 옛 화면·학생 폰은 기존 유지', () => {
  let h = manifestHarness('/', '?new=1');
  assert.equal(h.sbManifest.rel, 'manifest');
  assert.equal(h.rootManifest.rel, 'alternate');
  assert.equal(h.phoneManifest.rel, 'alternate');
  h = manifestHarness('/', '');
  assert.equal(h.rootManifest.rel, 'manifest');
  assert.equal(h.sbManifest.rel, 'alternate');
  h = manifestHarness('/', '?new=0');
  assert.equal(h.rootManifest.rel, 'manifest');
  assert.equal(h.sbManifest.rel, 'alternate');
  h = manifestHarness('/join', '?mode=kick');
  assert.equal(h.phoneManifest.rel, 'manifest');
  assert.equal(h.sbManifest.rel, 'alternate');
});

test('설정 설치 버튼은 새 웹앱 설치로 표시된다', () => {
  const core = read('sb-core.js');
  assert.match(core, /"새 웹앱 설치"/);
  assert.match(core, /홈 화면에 추가하면 새 스케치북으로 바로 열립니다/);
  assert.match(core, /beforeinstallprompt/);
});
