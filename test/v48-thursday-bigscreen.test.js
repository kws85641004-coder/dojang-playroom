'use strict';
// v48: 목요일 6개 화면 전환 버튼, 심판/퀴즈 여백, 띠·도복 버튼, 추첨 중앙, 주사위 저장.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const upgrade = read('ifirst-upgrade.js');
const css = read('ifirst-upgrade.css');
const v48 = css.slice(css.indexOf('v48: 목요일'));
const ps = read('poomsae-study.js');
const psCss = read('poomsae-study.css');
const psV48 = psCss.slice(psCss.indexOf('v48: 띠'));

test('목요일 6개 활동에 화면 전환 버튼이 붙는다', () => {
  for (const kind of ['kickcount', 'power', 'relay', 'boss', 'challenge', 'combo']) {
    assert.match(upgrade, new RegExp(`\\['${kind}', '#app \\.`), kind);
  }
  assert.match(upgrade, /enhanceThursdayStageFlow\(\);/);
  assert.match(upgrade, /data-sf-thu/);
  assert.match(v48, /\[data-sf-thu\]\[data-dojang-focus-host="true"\]/);
});

test('목요일 시작 버튼은 큰화면 전환을 겸하지 않는다', () => {
  assert.doesNotMatch(upgrade, /data-boss-start.*return '#app \.boss-stage'/);
  assert.doesNotMatch(upgrade, /data-relay-start.*return '#app \.relay-stadium'/);
  assert.doesNotMatch(upgrade, /data-pb-start.*return '#app \.pb-stage'/);
  assert.doesNotMatch(upgrade, /kickStartBtn.*return '#app \.kick-room'/);
  assert.doesNotMatch(upgrade, /drawComboSeqBtn.*return '#app \.combo-room'/);
});

test('심판 전광판 큰화면 여백 축소와 나가기 겹침 방지', () => {
  assert.match(v48, /\.referee-room\[data-dojang-focus-host="true"\] \.round-console \{\s*flex: 0 0 auto !important; padding-right: 128px/);
  assert.match(v48, /\.referee-room\[data-dojang-focus-host="true"\] \.arena-grid \{\s*flex: 1 1 auto !important; height: 100%/);
  assert.match(v48, /#refereeFocusBtn \{\s*display: none/);
});

test('띠·도복: 이전 좌·다음 우 아래 작게, 캡션 좌우', () => {
  assert.match(psV48, /\.ps-care-bottom-bar \.ps-nav-side\{width:104px!important;height:56px/);
  assert.match(psV48, /\.ps-care-caption\{display:grid!important;grid-template-columns:minmax\(0,1fr\) minmax\(0,1\.5fr\)/);
  assert.match(psV48, /ps-nav-prev\{grid-column:1;justify-self:start\}/);
  assert.match(psV48, /ps-nav-next\{grid-column:3;justify-self:end\}/);
});

test('품새 배우기·띠·도복 큰화면 버튼은 탭바 혼자 두지 않는다', () => {
  assert.match(ps, /if \(!\['learn', 'basic', 'belt', 'dobok'\]\.includes\(state\.tab\)\) nav\.append\(makeFocusBtn\(\)\)/);
  assert.match(ps, /topRight\.append\(makeFocusBtn\(\)\)/);
  assert.match(ps, /순서대로 따라 해요\.'\), makeFocusBtn\(\)\)/);
});

test('추첨·조편성 큰화면 중앙 정렬과 숨김 결과 처리', () => {
  assert.match(v48, /:is\(#randomNameResult, #teamResult\)\[hidden\] \{\s*display: none/);
  assert.match(v48, /:not\(\[hidden\]\) \{\s*flex: 0 1 auto !important; margin-block: auto/);
});

test('주사위: 겹치는 텍스트 삭제, 저장 버튼은 1개 왼쪽', () => {
  assert.match(v48, /\[data-sf-wave1="dice"\] :is\(\.mdice-panelhead, \.mdice-editor-help\) \{\s*display: none/);
  assert.match(upgrade, /countPanel\.insertBefore\(saveBtn, countGroup\)/);
});
