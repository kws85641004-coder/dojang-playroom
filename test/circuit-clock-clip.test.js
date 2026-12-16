'use strict';
// v75: 서킷·인터벌 큰화면 숫자 하단 잘림 회귀 방지.
// v71(.96)·v72(.95)·v74 고정 무대(.96) 규칙이 겹쳐 line-height가
// 글자 높이보다 낮아지면 .mi-stage overflow:hidden에서 아래가 잘린다.
// 마지막 보정 블록이 line-height 1.12를 유지하는지 확인한다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'ifirst-upgrade.css'), 'utf8');

test('서킷·인터벌 큰화면 숫자 line-height 1.12 보정이 마지막에 있다', () => {
  const marker = css.lastIndexOf('v75 (20261216-if98)');
  assert.ok(marker > 0, 'v75 보정 블록 존재');
  const block = css.slice(marker);
  // 기기 맞춤 모드(휴대폰 포함)와 고정 무대 모두 보정
  assert.match(block, /\[data-sf-wave1="interval"\][^}]*#miClock[^}]*line-height: 1\.12 !important/);
  assert.match(block, /body\.ifirst-fixed-1610[^}]*#miClock[^}]*font-size: 192px !important;\s*line-height: 1\.12 !important/);
  assert.match(block, /#miExercise[^}]*line-height: 1\.12 !important/);
  // 보정 뒤에 숫자를 다시 낮추는 규칙이 없어야 한다
  assert.doesNotMatch(block, /#miClock[^}]*line-height: 0\.9/);
});
