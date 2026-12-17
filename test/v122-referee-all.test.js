const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v122 sb43, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-weekday\.js\?v=20261217-sb43/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v124/);
});

test('심판 전광판 옛 전체 보기 기본, 상세 유지', () => {
  const wd = read('sb-weekday.js');
  assert.match(wd, /var viewAll = true/);
  assert.match(wd, /sbw-ref-all/);
  assert.match(wd, /10경기장 전체 보기/);
  assert.match(wd, /한 경기장 크게/);
  assert.match(read('sb-weekday.css'), /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(read('RULES.md'), /좋은 옛 기능 계승/);
});
