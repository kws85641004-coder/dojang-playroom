const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v112 sb31, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-core\.js\?v=20261217-sb42/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v123/);
});

test('신호음은 928Hz 홀수 배음 삐 소리, 음량 10배 + 리미터', () => {
  const core = read('sb-core.js');
  const beep = core.slice(core.indexOf('beep: function'), core.indexOf('whistle: function'));
  assert.match(beep, /928 \* part\[0\]/);
  assert.match(beep, /\[1, 1\.0\], \[3, 0\.31\], \[5, 0\.20\], \[7, 0\.13\]/);
  assert.match(beep, /createDynamicsCompressor/);
  assert.match(beep, /exponentialRampToValueAtTime\(10/);
  assert.match(beep, /prefs\.soundEnabled/);
  assert.match(core, /whistleLong: function \(\) \{ SB_Audio\.playStartSound\(\); \}/);
});
