const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v120 sb44, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-core\.js\?v=20261217-sb44/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v125/);
});

test('종료음 파일 내장, 옛 차임 없음', () => {
  const core = read('sb-core.js');
  const end = core.slice(core.indexOf('endChime: function'), core.indexOf('fanfare: function'));
  assert.match(end, /_endBuf/);
  assert.match(end, /decodeAudioData/);
  assert.doesNotMatch(end, /tone\(880/);
  assert.doesNotMatch(end, /1174|1568/);
  assert.match(read('RULES.md'), /종료음은 사용자가 고른 0\.5초 파일/);
});

test('반응 도전: 출발음 없음, 텍스트 소리 5배 리미터', () => {
  const core = read('sb-core.js');
  assert.match(core, /reactionTick: function/);
  assert.match(core, /0\.28 \* 5/);
  assert.match(core, /if \(!o\.noStartSound\) SB_Audio\.whistleLong\(\)/);
  const eq = read('sb-equip.js');
  assert.match(eq, /noStartSound: true/);
  assert.match(eq, /Core\.audio\.reactionTick\(\)/);
  assert.match(read('RULES.md'), /예외 — 반응 도전/);
});

test('인터벌·서킷 타이머 최대한 확대, 이름 한 줄', () => {
  const css = read('sb-weekday.css');
  assert.match(css, /\.sbw-interval-name \{[\s\S]*?flex: 0 0 190px/);
  assert.match(css, /\.sb-big-stage\.sbw-interval-big \{[\s\S]*?padding: 64px 24px 10px/);
  const wd = read('sb-weekday.js');
  assert.match(wd, /fitTextInBox\(nameEl, nameEl, \{ min: 44, max: 180, singleLine: true/);
  assert.match(wd, /fitTextInBox\(clockEl, clockEl, \{ min: 96, max: 560, singleLine: true, padX: 0\.98, padY: 0\.98/);
});
