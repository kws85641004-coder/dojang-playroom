const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v117 sb39, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-core\.js\?v=20261217-sb39/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v120/);
});

test('준비음과 출발음 따로 재생: 준비 후 1초 뒤 출발음 0.5초', () => {
  const core = read('sb-core.js');
  assert.match(core, /playStartSound: function/);
  assert.match(core, /whistleLong: function \(\) \{ SB_Audio\.playStartSound\(\); \}/);
  assert.match(core, /var gapMs = o\.gapMs != null \? o\.gapMs : 1000;/);
  assert.match(core, /playReadyVoice\(enterGap\)/);
  const rules = read('RULES.md');
  assert.match(rules, /준비음과 출발음은 따로 재생/);
  assert.match(rules, /삐 1초를 2배속한 0\.5초/);
});
