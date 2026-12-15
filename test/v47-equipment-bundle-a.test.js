'use strict';
// v47 묶음 A(장비실): 타이머·스톱워치·주사위·추첨·조편성 구조/라벨 단언.
// 반응도전·폭탄게임은 이 묶음 범위 밖이라 여기서 다루지 않는다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('타이머: -30/+30 버튼이 휴식 시간 옆(mode-toggle 안)에 있다', () => {
  const app = read('app.js');
  const toggle = app.slice(app.indexOf('<div class="mode-toggle">'), app.indexOf('</div><p class="rt-audio-note">'));
  assert.match(toggle, /휴식 시간<\/button><span class="rt-adjust"><button data-action="minus">− 30초<\/button><button data-action="plus">\+ 30초<\/button><\/span>/);
});

test('스톱워치: 기록 재기 삭제, 소수점은 10초마다 음성 옆, 기록표는 패널(화면 전환) 아래', () => {
  const sw = read('tool-stopwatch.js');
  assert.doesNotMatch(sw, /기록 재기/);
  const options = sw.slice(sw.indexOf('<div class="ts-options">'), sw.indexOf('<div class="ts-actions">'));
  assert.match(options, /10초마다 음성/);
  assert.match(options, /data-ts="decimals"/);
  assert.ok(sw.indexOf('<section class="ts-records"') > sw.indexOf('</div>\n        <section class="ts-records"') - 1);
  assert.ok(sw.indexOf('class="ts-records"') > sw.indexOf('class="ts-panel"'));
  const css = read('ifirst-upgrade.css');
  // 큰화면 안 화면 전환 버튼 숨김 + 기록 누르면 상단 명단(:has)
  assert.match(css, /\[data-sf-wave1="random"\]\)\[data-dojang-focus-host="true"\] \.sf-switch-btn \{\s*display: none/);
  assert.match(css, /\.ts-records:has\(\.ts-laps > li\)/);
});

test('주사위: 접기 없이 대응표·편집이 하나의 편집 목록 + 저장 버튼', () => {
  const dice = read('monday-dice.js');
  assert.doesNotMatch(dice, /<details/);
  assert.match(dice, /<section class="mdice-reference"/);
  assert.match(dice, /class="mdice-save">저장<\/button>/);
  assert.doesNotMatch(dice, /결과 저장|결과 12개 편집/);
  assert.match(dice, /data-exercise-key', index \+ 1/);
  assert.match(dice, /mdice-row-unused/);
});

test('추첨·조편성: 이름 통일, 명단 칸 확대, 팀 수 위 여백 제거, 결과 칸 확대', () => {
  const tools = read('class-tools.js');
  assert.doesNotMatch(tools, /한 명 뽑기|팀 나누기/);
  assert.match(tools, /data-random-mode="name"[^>]*>추첨<\/button>/);
  assert.match(tools, /data-random-mode="teams"[^>]*>조편성<\/button>/);
  const upgrade = read('ifirst-upgrade.js');
  assert.match(upgrade, /isTeams \? '조편성' : '추첨'/);
  const css = read('ifirst-upgrade.css');
  assert.match(css, /\[data-sf-wave1="random"\] \.random-settings textarea \{[^}]*min-height: 240px/);
  assert.match(css, /\[data-sf-wave1="random"\] \.random-team-count \{[^}]*margin: 0/);
  assert.match(css, /\.ifirst-result-popup:has\(\.sf-team-popup-grid\) \.ifirst-popup-title \{[^}]*clamp\(28px/);
  assert.match(css, /\.sf-team-popup-grid \{[^}]*minmax\(200px, 1fr\)/);
});
