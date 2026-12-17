const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v125 sb45, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-weekday\.js\?v=20261217-sb45/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v126/);
});

test('심판 전광판 옛 화면 배치 그대로: 타이머 바·제목 바·세로 반반 카드', () => {
  const wd = read('sb-weekday.js');
  const css = read('sb-weekday.css');
  assert.match(wd, /라운드 타이머/);
  assert.match(wd, /숫자 음성 켜짐/);
  assert.match(wd, /실시간 심판 전광판/);
  assert.match(wd, /화면 켜짐 유지 중/);
  assert.match(wd, /심판 접속/);
  assert.match(wd, /전체 심판 초기화/);
  assert.match(wd, /대기 0\/1/);
  assert.match(wd, /선수·심판 설정/);
  assert.match(wd, /sbw-ref-half/);
  /* 가로 막대 행은 삭제됐다 */
  assert.doesNotMatch(wd, /sbw-ref-card-row/);
  assert.doesNotMatch(css, /sbw-ref-card-row/);
  assert.match(css, /\.sbw-ref-card-body \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/s);
});

test('RULES: 옛 배치·기능만 계승, 옛 규칙은 가져오지 않음', () => {
  assert.match(read('RULES.md'), /옛 화면의 배치와 기능만 계승하고, 옛날 웹앱의 옛 규칙들은 다시 가져오지 않는다/);
});
