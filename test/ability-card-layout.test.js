const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const face = fs.readFileSync(path.join(root, 'dodge-card-face.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'ifirst-upgrade.css'), 'utf8');

test('능력 카드 뒷면에 번호 칸이 없고 상단·하단 문구가 한 줄이다', () => {
  assert.doesNotMatch(face, /dp-card-back-top"><span>아이퍼스트 능력 카드<\/span><b>/);
  const block = css.slice(css.lastIndexOf('v76 능력피구 카드'));
  assert.match(block, /\.dp-card-back-top \{[^}]*justify-content: center !important;[^}]*white-space: nowrap !important;/s);
  assert.match(block, /\.dp-card-back-emblem \{[^}]*align-self: center !important;[^}]*margin: auto !important;/s);
  assert.match(block, /\.dp-card-back-title \{[^}]*white-space: nowrap !important;/s);
});

test('긴 능력 이름·설명은 단계별로 축소돼 잘림·겹침을 막는다', () => {
  assert.match(face, /dp-title-m/);
  assert.match(face, /dp-desc-xl/);
  const block = css.slice(css.lastIndexOf('v76 능력피구 카드'));
  assert.match(block, /\.dp-card-description \{[^}]*min-height: 0 !important;[^}]*overflow: hidden !important;/s);
  assert.match(block, /\.dp-card-tags \{[^}]*flex: none !important;/s);
  // 고정 무대(1280x720)에서 긴 이름·설명이 더 작아진다
  assert.match(block, /dp-card-title\.dp-title-m \{ font-size: 44px !important; \}/);
  assert.match(block, /dp-card-description\.dp-desc-m \{ font-size: 26px !important; \}/);
});
