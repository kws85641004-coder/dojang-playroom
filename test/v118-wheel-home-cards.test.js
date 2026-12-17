const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v118 sb37, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-core\.js\?v=20261217-sb37/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v118/);
});

test('룰렛 원판 안 텍스트 없음, 옆 큰 목록 유지', () => {
  const wd = read('sb-weekday.js');
  const wheel = wd.slice(wd.indexOf('function mountWheelBig'), wd.indexOf('function spin()'));
  assert.doesNotMatch(wheel, /방사형/);
  assert.match(wheel, /paintWheelList/);
  assert.match(wheel, /sbw-wheel-list/);
});

test('화요일 카드 포함 5요일, 제목 한 줄·설명 단어 중간 줄바꿈 금지', () => {
  assert.match(read('sb-weekday.js'), /name: "화요일 \(도구\)"/);
  assert.match(read('sb-weekday.css'), /repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(read('sb-weekday.css'), /\.sbw-tue-day-name \{[\s\S]*?white-space: nowrap/);
  assert.match(read('sb-home.css'), /\.sb-cat-item-name \{[\s\S]*?white-space: nowrap/);
  assert.match(read('sb-home.css'), /\.sb-cat-item-desc \{[\s\S]*?font-size: 20px;[\s\S]*?word-break: keep-all/);
});
