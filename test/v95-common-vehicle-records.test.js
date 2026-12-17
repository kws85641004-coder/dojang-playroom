const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const equip = fs.readFileSync(path.join(root, 'sb-equip.js'), 'utf8');
const equipCss = fs.readFileSync(path.join(root, 'sb-equip.css'), 'utf8');
const weekday = fs.readFileSync(path.join(root, 'sb-weekday.js'), 'utf8');
const records = fs.readFileSync(path.join(root, 'sb-records.js'), 'utf8');
const recordsCss = fs.readFileSync(path.join(root, 'sb-records.css'), 'utf8');
const core = fs.readFileSync(path.join(root, 'sb-core.js'), 'utf8');
const home = fs.readFileSync(path.join(root, 'sb-home.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('cache sb23, live if104 preserved, records assets wired', () => {
  assert.match(index, /sb-records\.js\?v=20261217-sb23/);
  assert.match(index, /sb-records\.css\?v=20261217-sb23/);
  assert.match(index, /if104/);
  assert.match(core, /VERSION = "20261217-sb23"/);
  assert.match(core, /name === "records"/);
  assert.match(home, /id: "jump"[^}]*ready: true/);
});

test('common: paused big-screen exit needs 2 touches (equipment)', () => {
  assert.match(equip, /isRunning: function \(\) \{ return running \|\| preparing \|\| started; \}/); // 타이머
  assert.match(equip, /isRunning: function \(\) \{ return running \|\| preparing \|\| elapsedMs > 0; \}/); // 스톱워치
  assert.match(equip, /isRunning: function \(\) \{ return state !== "idle"; \}/); // 반응도전
});

test('common: ready phase kept even when ready voice is off', () => {
  assert.match(core, /음성이 꺼져 있어도 준비 텍스트 단계는 유지/); // 준비 단계는 Core 공통으로 이동 (v96)
  assert.doesNotMatch(equip, /isFresh && st\.readyVoice/);
  assert.doesNotMatch(equip, /if \(st\.readyVoice\) \{\s*\n\s*state = "preparing"/);
  assert.match(equip, /useVoice: !!st\.readyVoice/);
});

test('common: result popup retry restarts instead of only resetting', () => {
  assert.match(equip, /onRetry: function \(\) \{ resetAll\(\); toggleRun\(\); \}/); // 타이머
  assert.match(equip, /onRetry: function \(\) \{ resetAll\(true\); toggleRun\(\); \}/); // 스톱워치
  assert.match(equip, /onRetry: function \(\) \{ resetIdle\(\); doSingleDraw\(\); \}/);
  assert.match(equip, /onRetry: function \(\) \{ resetIdle\(\); doTeamDraw\(\); \}/);
  assert.match(equip, /onRetry: function \(\) \{ resetGame\(\); startRun\(\); \}/); // 반응도전
  assert.match(equip, /onRetry: function \(\) \{ resetBomb\(\); startBomb\(\); \}/); // 폭탄
  assert.match(weekday, /onRetry: function \(\) \{ resetAll\(\); startRun\(\); \}/); // 인터벌/서킷
  assert.match(weekday, /onRetry: function \(\) \{ resetAll\(\); startSession\(\); \}/); // 셔틀런
  assert.match(weekday, /onRetry: function \(\) \{ resetAll\(\); startKing\(\); \}/); // 왕중왕전
});

test('draw: sample roster is not persisted as a real roster', () => {
  assert.match(equip, /rosterIsSample/);
  assert.match(equip, /샘플 명단은 실제 명단으로 영구 저장하지 않는다/);
  assert.match(equip, /명단을 비우면 뽑힌 사람 기록도 함께 정리한다/);
});

test('vehicle: Traccar QR default, web QR, photo save, address copy restored', () => {
  assert.match(equip, /function traccarUrl\(v\)/);
  assert.match(equip, /\/webhook/);
  assert.match(equip, /var qrMode = "traccar"/);
  assert.match(equip, /Traccar 앱용 QR \(화면 꺼도 유지\)/);
  assert.match(equip, /공기계 웹 바로접속 QR/);
  assert.match(equip, /QR 사진 저장 \(카톡 전송용\)/);
  assert.match(equip, /a\.download = safeName/);
  assert.match(equip, /주소 복사/);
  assert.match(equip, /navigator\.clipboard\.writeText/);
  assert.match(equip, /sbe-veh-url-box/);
  assert.match(equipCss, /\.sbe-veh-url-box/);
});

test('vehicle: Korean map / satellite tiles and centered HUD restored', () => {
  assert.match(equip, /label: "한글 지도"/);
  assert.match(equip, /lyrs=m&hl=ko/);
  assert.match(equip, /label: "한글 위성"/);
  assert.match(equip, /lyrs=y&hl=ko/);
  assert.match(equip, /label: "OSM 한글"/);
  assert.match(equip, /var layerKey = "korean"/);
  assert.doesNotMatch(equip, /voyager|cartocdn/);
  assert.match(equipCss, /\.sbe-map-topbar-hud \{[^}]*left: 200px;[^}]*right: 200px;[^}]*justify-content: center;/s);
});

test('jump records: sheet/API reuse, PIN gate, entry + ranking + big screen', () => {
  assert.match(records, /registerModule\("records"/);
  assert.match(records, /\/api\/spec\/status/);
  assert.match(records, /\/api\/spec\/fitness/);
  assert.match(records, /\/api\/spec\/auth/);
  assert.match(records, /X-Spec-Session/);
  assert.match(records, /script\.google\.com\/macros/);
  assert.match(records, /dojang_arcade_jump_records_v1/);
  for (const ev of ['이중뛰기', '모아뛰기', '구보뛰기', '번갈아뛰기', '8자마라톤']) {
    assert.ok(records.includes(ev), ev);
  }
  for (const d of ['30초', '60초', '120초']) assert.ok(records.includes(d), d);
  assert.match(records, /기록 저장하기/);
  assert.match(records, /우리의 최고 기록/);
  assert.match(records, /CSV 내보내기/);
  assert.match(records, /줄넘기 최고 기록/);
  assert.match(records, /openBigScreen/);
  assert.doesNotMatch(records, /onclick=/);
  assert.match(recordsCss, /\.sbr-layout/);
  assert.match(recordsCss, /\.sbr-big-row/);
});

test('records module only reuses existing APIs (no core-file hooks)', () => {
  assert.doesNotMatch(records, /require\(|import\s/);
  assert.match(records, /핵심 파일.*건드리지 않고 기존 API만 재사용/);
});
