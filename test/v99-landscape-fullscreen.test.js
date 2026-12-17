const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('cache sb35, live if104 preserved, version label v100', () => {
  const index = read('index.html');
  const core = read('sb-core.js');
  assert.match(index, /sb-core\.js\?v=20261217-sb35/);
  assert.match(index, /if104/);
  assert.match(core, /VERSION = "20261217-sb35"/);
  assert.match(core, /새 스케치북 v116/);
});

test('제1 원칙: 항상 가로 고정 — 세로 기기에서 무대 90도 회전', () => {
  const core = read('sb-core.js');
  assert.match(core, /rotate\(90deg\)/);
  assert.match(core, /Math\.min\(vw \/ STAGE_H, vh \/ STAGE_W\)/);
  assert.match(core, /orientationchange/);
  assert.doesNotMatch(core, /sb-portrait-hint/);
});

test('제1 원칙: 무조건 전체화면 — 진입/터치 강제, 풀리면 복귀 안내, 학생 QR 예외', () => {
  const core = read('sb-core.js');
  const css = read('sb-core.css');
  assert.match(core, /function ensureFullscreen/);
  assert.match(core, /screen\.orientation\.lock\("landscape"\)/);
  assert.match(core, /sb-fs-prompt/);
  assert.match(core, /전체화면으로 돌아가기/);
  assert.match(css, /\.sb-fs-prompt\.is-show/);
  // 학생 QR 등 차단 경로는 sb 자체가 비활성
  assert.match(core, /p\.indexOf\("\/join"\) === 0/);
  // 전체화면 버튼은 해제가 아니라 진입만
  assert.doesNotMatch(core, /exitFullscreen/);
});

test('옛 기본 동작 계승: 뒤로가기 가드, 길게누르기·핀치 차단, 네트워크 안내, 앱 설치', () => {
  const core = read('sb-core.js');
  assert.match(core, /popstate/);
  assert.match(core, /contextmenu/);
  assert.match(core, /gesturestart/);
  assert.match(core, /"offline"/);
  assert.match(core, /beforeinstallprompt/);
  assert.match(core, /앱 설치/);
});

test('옛 기능 계승: 와이파이 WEP, 폭탄 폭발음 크기 옛 저장값', () => {
  const equip = read('sb-equip.js');
  const core = read('sb-core.js');
  assert.match(equip, /\["WEP", "WEP"\]/);
  assert.match(equip, /dojang_bomb_volume_v2_pct/);
  assert.match(core, /dojang_bomb_volume_v2_pct/);
});
