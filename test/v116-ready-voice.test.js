const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v116 sb41, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-core\.js\?v=20261217-sb41/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v122/);
});

test('준비 음성은 고정 파일 재생, 실패 시 TTS 폴백', () => {
  const core = read('sb-core.js');
  assert.match(core, /playReadyVoice/);
  assert.match(core, /SB_Audio\.playReadyVoice\(enterGap\)/);
  assert.match(core, /SB_Audio\.speak\("준비",finish\)/);
  assert.doesNotMatch(core, /SB_Audio\.speak\("준비", enterGap\)/);
});

test('인터벌 준비 글자·타이머 확대, 타이머 표시 유지', () => {
  const wd = read('sb-weekday.js');
  assert.match(wd, /max: 180/);
  assert.match(wd, /max: 560/);
  assert.match(wd, /clockEl\.textContent = formatMMSS\(remSec\)/);
  assert.match(read('sb-weekday.css'), /flex: 0 0 190px/);
});
