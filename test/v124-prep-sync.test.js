const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v124 sb44, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-core\.js\?v=20261217-sb44/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v125/);
});

test('준비음·출발음 미리 디코딩, 첫 터치에서 프리로드', () => {
  const core = read('sb-core.js');
  assert.match(core, /preloadPrepSounds: function/);
  assert.match(core, /playReadyVoice\(null, true\)/);
  assert.match(core, /playStartSound\(true\)/);
  assert.match(core, /pointerdown.*SB_Audio\.unlock\(\)/s);
});

test('타이머는 출발음과 같은 순간에 시작, 준비 중 먼저 돌지 않음', () => {
  const core = read('sb-core.js');
  const prep = core.slice(core.indexOf('function prepareReadyStart'));
  assert.match(prep, /SB_Audio\.preloadPrepSounds\(\)/);
  assert.match(prep, /function fireStart\(\) \{\s*if \(cancelled\) return;\s*if \(!o\.noStartSound\) SB_Audio\.whistleLong\(\);\s*if \(typeof o\.onPhase === "function"\) o\.onPhase\("start"\);\s*if \(typeof o\.onStart === "function"\) o\.onStart\(\);/);
  /* onStart 호출은 fireStart 안에서만 일어난다 */
  const calls = prep.match(/o\.onStart\(\)/g) || [];
  assert.equal(calls.length, 1);
});

test('효과음 음량 새 기준: 옛 10% = 새 100%, 0~200% 조절, 저장값 환산', () => {
  const core = read('sb-core.js');
  assert.match(core, /clampNum\(prefs\.effectVolume, 0, 200, 100\) \/ 1000/);
  assert.match(core, /volInput\.max = "200"/);
  assert.match(core, /효과음 음량 \(최대 200%\)/);
  assert.match(core, /saved\.effectVolumeV2 !== true/);
  assert.match(core, /\* 10, 0, 200, 100/);
});
