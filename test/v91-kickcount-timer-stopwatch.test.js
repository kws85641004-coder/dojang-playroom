const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const equip = fs.readFileSync(path.join(root, 'sb-equip.js'), 'utf8');
const weekday = fs.readFileSync(path.join(root, 'sb-weekday.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('v91 cache sb version and existing live preserved', () => {
  assert.match(index, /sb-weekday\.js\?v=20261217-sb\d+/);
  assert.match(index, /if104/);
});

test('timer 90s preset, +-30 during run, work/rest label', () => {
  assert.match(equip, /\[90, "1분 30초"\]/);
  assert.match(equip, /adjustSeconds\(-30\)/);
  assert.match(equip, /adjustSeconds\(30\)/);
  assert.match(equip, /💧 휴식/);
  assert.match(equip, /🔥 운동/);
  assert.match(equip, /big\.hud\.appendChild\(modeLabel\)/);
});

test('stopwatch finish result, records kept, decimals legacy sync', () => {
  assert.match(equip, /finishMeasure/);
  assert.match(equip, /도착 기록 " \+ lapsCopy\.length/);
  assert.doesNotMatch(equip, /isFresh\) \{\s*sessionLaps = \[\];\s*st\.laps = \[\]/);
  assert.match(equip, /dojang-playroom\.stopwatch-decimals\.v1/);
  assert.match(equip, /한 번 더 누르면 삭제/);
  assert.match(equip, /한 번 더 누르면 리셋/);
});

test('kick count ported to Thursday with legacy config and presets', () => {
  assert.match(weekday, /\["kickcount", "🦵 발차기 카운트"\]/);
  assert.match(weekday, /mountKickCountBig/);
  assert.match(weekday, /ifirst_kick_count_v1/);
  assert.match(weekday, /ifirst_kick_presets_v1/);
  assert.match(weekday, /저학년 50회 루틴/);
  assert.match(weekday, /고학년 100회 루틴/);
  assert.match(weekday, /심사 대비 4종/);
  assert.match(weekday, /신호 간격/);
  assert.match(weekday, /종목 사이 휴식/);
  assert.doesNotMatch(weekday, /onclick=/);
});
