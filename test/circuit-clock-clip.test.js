'use strict';
// v78: 서킷·인터벌 큰화면 숫자 하단 잘림 회귀 방지 (재수정).
// 삼성 기본 글꼴은 콜론 아래 점이 기준선 아래로 내려가 line-height 1.12
// 상자 밖으로 나가 잘렸다. 마지막 보정 블록이 line-height 1.28 +
// padding-bottom .14em을 유지하고, 크기가 dvh 높이 예산 안에 있는지 확인한다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'ifirst-upgrade.css'), 'utf8');

test('서킷·인터벌 큰화면 숫자 콜론 점까지 들어가는 보정이 마지막에 있다', () => {
  const marker = css.lastIndexOf('v78 (20261216-if101)');
  assert.ok(marker > 0, 'v78 보정 블록 존재');
  const block = css.slice(marker);
  // 기기 맞춤 모드: dvh 높이 예산(숫자 25dvh·운동명 13.5dvh) + 점 여백
  assert.match(block, /\[data-sf-wave1="interval"\][^}]*#miClock[^}]*font-size: clamp\(80px, min\(20vw, 25dvh\), 228px\) !important;\s*line-height: 1\.28 !important;\s*padding-bottom: 0\.14em !important/);
  assert.match(block, /#miExercise[^}]*font-size: clamp\(52px, min\(10vw, 13\.5dvh\), 124px\) !important;\s*line-height: 1\.22 !important/);
  // 고정 무대(1280x720)도 같은 여백
  assert.match(block, /body\.ifirst-fixed-1610[^}]*#miClock[^}]*font-size: 184px !important;\s*line-height: 1\.28 !important;\s*padding-bottom: 0\.14em !important/);
  // 스테이지 아래 여백 확보, flex 축소로 상자가 눌리지 않음
  assert.match(block, /\.mi-stage[^{]*\{[^}]*padding: 8px 20px 20px !important/);
  assert.match(block, /#miClock[^}]*flex: 0 0 auto !important/);
  // 보정 뒤에 숫자를 다시 낮추거나 키우는 규칙이 없어야 한다
  assert.doesNotMatch(block, /#miClock[^}]*line-height: 0\.9/);
  assert.doesNotMatch(block, /#miClock[^}]*line-height: 1\.12/);
});
