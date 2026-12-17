const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const core = fs.readFileSync(path.join(root, 'sb-core.js'), 'utf8');
const equip = fs.readFileSync(path.join(root, 'sb-equip.js'), 'utf8');
const weekday = fs.readFileSync(path.join(root, 'sb-weekday.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('cache sb45, live if104 preserved, version label v100', () => {
  assert.match(index, /sb-core\.js\?v=20261217-sb45/);
  assert.match(index, /if104/);
  assert.match(core, /VERSION = "20261217-sb45"/);
  assert.match(core, /새 스케치북 v126/);
  assert.doesNotMatch(core, /새 스케치북 v88/);
});

test('exit needs 2 touches on every big screen', () => {
  assert.match(core, /나가기는 전 화면 2회 터치로 통일/);
  assert.doesNotMatch(core, /if \(running && !exitConfirm\)/);
});

test('result popup retry label unified to 다시, subtitle auto-fits', () => {
  assert.match(core, /retryBtn\.textContent = "다시";/);
  assert.doesNotMatch(equip + weekday, /retryLabel/);
  assert.match(core, /sb-result-sub"\)[\s\S]{0,200}fitTextInBox\(subEl2/);
  // 목요일·금요일 다시 = 준비 상태 복귀, 즉시 재시작 금지 (v113)
  assert.equal((weekday.match(/resetAll\(\); startBtn\.click\(\)/g) || []).length, 0);
  assert.match(weekday, /onRetry: function \(\) \{ qCount = 0; lastKey = ""; nextQ\(\); \}/); // 품새 퀴즈 처음부터
});

test('prepare phase unified (listen/dodge/referee/strike/boss/relay) + timer +-30', () => {
  assert.match(core, /prepareReadyStart: prepareReadyStart/);
  assert.match(weekday, /function createPrep\(opts\)/);
  assert.ok((weekday.match(/createPrep\(/g) || []).length >= 7); // 정의 + 듣고/심판/타격/보스/릴레이/피구
  assert.match(equip, /var isFresh = !started;/); // 타이머 ±30초와 무관하게 처음만 준비
  assert.match(weekday, /음성이 꺼져 있어도 안내가 연속으로 쏟아지지 않게/);
});

test('effect volume 0% stays silent (no || 100 fallback)', () => {
  assert.match(core, /clampNum\(prefs\.effectVolume, 0, 200, 100\) \/ 1000/);
  assert.doesNotMatch(core, /Number\(prefs\.effectVolume\) \|\| 100/);
});

test('wifi password masked in settings and never persisted as shown', () => {
  assert.match(equip, /pwIn\.type = "password"/);
  assert.match(equip, /var showPwNow = false;/);
  assert.doesNotMatch(equip, /st\.showPw = !st\.showPw/);
});

test('legacy settings restored and synced (BGM, speech, text scale)', () => {
  for (const key of ['dojang-audio-settings-v1', 'dojang_arcade_bgm_v1', 'dojang-text-scale', 'dojang-sound']) {
    assert.ok(core.includes(key), key);
  }
  for (const label of ['게임 배경음악 (BGM)', '배경음악 스타일', '배경음악 볼륨', '음성 안내 볼륨', '안내 목소리', '말하기 속도', '글씨·화면 크기']) {
    assert.ok(core.includes(label), label);
  }
  assert.match(core, /u\.volume = clampNum\(prefs\.speechVolume/);
  assert.match(core, /u\.rate = clampNum\(prefs\.speechRate/);
  assert.match(core, /prefs\.voiceURI/);
});
