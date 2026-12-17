const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v115 sb45, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-core\.js\?v=20261217-sb45/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v126/);
});

test('펑 소리는 내장 수류탄 파일, 음악 정지 후 재생', () => {
  const core = read('sb-core.js');
  assert.match(core, /수류탄 폭발 파일/);
  assert.match(core, /decodeAudioData/);
  assert.match(core, /stopGame\(\)/);
});
