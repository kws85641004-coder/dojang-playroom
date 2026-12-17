const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v119 sb38, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-weekday\.js\?v=20261217-sb38/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v119/);
});

test('RULES 수요일 슬라이드 원칙 기록', () => {
  const rules = read('RULES.md');
  assert.match(rules, /수요일 슬라이드 큰화면/);
  assert.match(rules, /상단·중앙·하단 영역으로 나누고, 세 영역은 절대 서로 침범하지 않는다/);
  assert.match(rules, /구령 읽기`는 나가기 옆/);
  assert.match(rules, /그 사이에는 \*\*슬라이드 사진들만\*\*/);
});

test('갤러리 상단·중앙·하단 분리, 중앙은 이름·사진만', () => {
  const wd = read('sb-weekday.js');
  const gal = wd.slice(wd.indexOf('function mountGalleryBig'), wd.indexOf('function mountQuizBig'));
  assert.match(gal, /sbw-slide-top/);
  assert.match(gal, /sbw-slide-number/);
  assert.match(gal, /topBar\.append\(topLeft, numberEl, readBtn\)/);
  assert.match(gal, /big\.foot\.append\(prevBtn, thumbStrip, nextBtn\)/);
  assert.match(gal, /mainWrap\.append\(labelEl, photos\)/);
  assert.doesNotMatch(gal, /sbw-thumb-label/);
  assert.doesNotMatch(gal, /sbw-poomsae-desc/);
  assert.match(gal, /readBtn\.blur\(\)/);
});

test('중앙 사진 흰색 여백 없음, 구령 읽기 주황색 복귀', () => {
  const css = read('sb-weekday.css');
  assert.match(css, /\.sbw-slide-photos \.sbw-poomsae-img-box \{[\s\S]*?background: transparent/);
  assert.match(css, /\.sbw-slide-photos \.sbw-poomsae-img-box img \{[\s\S]*?object-fit: contain/);
  assert.match(css, /\.sb-btn\.sbw-slide-read:hover[\s\S]*?#d97706/);
});

test('카테고리 카드는 이미지·제목만, 설명 없음', () => {
  assert.doesNotMatch(read('sb-home.js'), /sb-cat-item-desc/);
  assert.doesNotMatch(read('sb-weekday.js'), /sbw-tue-day-desc/);
  assert.match(read('RULES.md'), /카테고리 카드 안에는 \*\*주요 이미지와 제목만\*\*/);
});
