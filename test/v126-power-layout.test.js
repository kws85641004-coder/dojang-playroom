const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v126 sb45, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-weekday\.js\?v=20261217-sb45/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v126/);
});

test('최고 파워전·청홍 파워전: 횟수 챌린지 레이아웃에 텍스트만 교체', () => {
  const wd = read('sb-weekday.js');
  const css = read('sb-weekday.css');
  assert.match(wd, /var powerLayout = strikeSt\.mode !== "count"/);
  assert.match(wd, /sbw-strike-topbar/);
  assert.match(wd, /phaseText = "시작 대기"/);
  assert.match(wd, /"참가자 초기화"/);
  assert.match(wd, /powerLayout \? "순위" : "종료 · 결과"/);
  assert.match(wd, /powerLayout \? "초기화" : "리셋"/);
  assert.match(wd, /sbw-strike-unit", "점"/);
  assert.match(wd, /"파워 합계 "/);
  assert.match(wd, /"최근 파워 "/);
  assert.match(wd, /phoneResetParticipants\("📱 타격·파워 참가 QR"\)/);
  assert.match(css, /\.sbw-strike-topbar\{/);
  assert.match(css, /\.sbw-strike-card\.is-power \.sbw-strike-val\{font-size:96px/);
});
