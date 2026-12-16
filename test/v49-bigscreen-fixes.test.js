'use strict';
// v49: 큰화면 초기화 유지, 나가기 겹침, 콤보 자동 넘기기, 타격/파워 6x3, 발차기 카운트 신호음.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const upgrade = read('ifirst-upgrade.js');
const css = read('ifirst-upgrade.css');
const v49 = css.slice(css.indexOf('v49: 큰화면'));
const app = read('app.js');
const pb = read('power-battle.js');

test('초기화 버튼은 큰화면을 종료하지 않는다', () => {
  const fn = upgrade.slice(upgrade.indexOf('function isFocusExitButton'), upgrade.indexOf('document.addEventListener(\'click\'', upgrade.indexOf('function isFocusExitButton')));
  for (const sel of ['#resetRoundTimerBtn', '#resetComboSeqBtn', '[data-kc-reset]', '#kickResetBtn', '[data-boss-reset]', '[data-relay-reset]', '[data-pb-reset]']) {
    assert.ok(!fn.includes(sel), sel);
  }
});

test('콤보 자동 넘기기는 켜도 바로 시작하지 않고 큰화면 시작에서 돈다', () => {
  assert.match(upgrade, /comboAuto\.enabled = true; toggleBtn\.setAttribute/);
  assert.match(upgrade, /inFocus && comboAuto\.enabled\) startComboAuto/);
  assert.match(upgrade, /running: false/);
});

test('발차기 카운트 시작 휘슬 없이 카운트 신호음만 쓴다', () => {
  assert.doesNotMatch(upgrade, /startSound:'whistle'/);
  assert.match(upgrade, /startSound:''/);
});

test('나가기 겹침 방지와 심판 오른쪽 여백 제거', () => {
  assert.match(v49, /\.boss-top-strip/);
  assert.match(v49, /\.pb-top-bar/);
  assert.match(v49, /padding-right: 132px/);
  assert.match(v49, /\.referee-room\[data-dojang-focus-host="true"\] \.arena-grid \{\s*grid-template-columns: repeat\(5/);
});

test('타격 챌린지 6x3 중앙 숫자 확대와 팀별 설정 아이콘', () => {
  assert.match(v49, /grid-template-rows: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(v49, /\.kick-hits strong \{\s*font-size: clamp\(56px/);
  assert.match(app, /data-kick-gear=/);
  assert.match(app, /kickIndividualOpen=true/);
});

test('파워 대결 5x2(10팀) 및 팀 수별 균형 그리드', () => {
  assert.match(pb, /slotCount = 10/);
  assert.match(pb, /function teamGridDims\(/);
  assert.match(pb, /return \{ cols: 5, rows: 2 \}/);
  assert.match(v49, /\.pb-team-grid/);
});

test('타격 챌린지 순위는 큰화면 호스트 안에서 종료 직후 보인다', () => {
  assert.match(app, /\$\{cardsHtml\}<\/div>\$\{rankModalHtml\}<\/section>/);
  assert.match(v49, /\.kick-rank-overlay \{\s*position: absolute !important; inset: 0 !important; z-index: 2380/);
});

test('보스 큰화면: 왼쪽 정보, 가운데 보스 확대, 오른쪽 설명·버튼', () => {
  assert.match(v49, /\[data-sf-thu="boss"\].*\.boss-arena \{[^}]*grid-template-columns: minmax\(230px, 300px\) minmax\(0, 1fr\) minmax\(250px, 340px\)/s);
  assert.match(v49, /\.boss-top-strip \{[^}]*grid-column: 1/s);
  assert.match(v49, /\.boss-avatar \{[^}]*grid-column: 2[^}]*width: min\(100%, 94dvh\)/s);
  assert.match(v49, /\.boss-sprite-img \{[^}]*transform: scale\(1\.3\)/s);
  assert.match(v49, /\.boss-bottom-row \{[^}]*grid-column: 3/s);
});
