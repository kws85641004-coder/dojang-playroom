'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('cache sb29, live if104 preserved, version label v106', () => {
  const index = read('index.html'), core = read('sb-core.js');
  assert.match(index, /sb-core\.js\?v=20261217-sb29/);
  assert.match(index, /app\.js\?v=20261216-if104/);
  assert.match(core, /VERSION = "20261217-sb29"/);
  assert.match(core, /새 스케치북 v110/);
});

test('버튼음 1회: 개별 click 호출 없이 위임 핸들러 하나만', () => {
  for (const f of ['sb-home.js', 'sb-weekday.js', 'sb-equip.js', 'sb-records.js']) {
    assert.doesNotMatch(read(f), /(?:Core\.audio|SB_Audio)\.click\(\)/, f + '에 개별 버튼음 호출 잔존');
  }
  const core = read('sb-core.js');
  const calls = core.match(/SB_Audio\.click\(\)/g) || [];
  assert.equal(calls.length, 1, 'sb-core 버튼음 호출은 위임 핸들러 1곳만');
  // 옛 전역 핸들러(gamefx)는 무대 안에서 울리지 않는다
  assert.match(core, /stage\.setAttribute\("data-no-button-sound", ""\)/);
  assert.match(read('gamefx.js'), /closest\('\[data-no-button-sound\]'\)/);
  // 위임 핸들러: 실제 사용자 클릭만, 비활성 버튼 제외
  assert.match(core, /stage\.addEventListener\("click", function \(ev\) \{\s*if \(ev\.isTrusted !== true\) return;/);
  // 소리 끄짐 존중: tone이 soundEnabled를 확인한다
  assert.match(core, /function tone\(freq, dur, wave, delay, peak\) \{\s*if \(!prefs\.soundEnabled\) return;/);
});

test('효과음은 그대로: 휘슬·결과음 등 버튼음 아닌 소리 유지', () => {
  const core = read('sb-core.js');
  assert.match(core, /whistleLong: function/);
  assert.match(core, /endChime: function/);
  assert.match(read('sb-weekday.js'), /audio\.(whistle|endChime|fanfare)/);
});
