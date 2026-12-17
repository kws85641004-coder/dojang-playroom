'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('cache sb38, live if104 preserved, version label v112', () => {
  const index = read('index.html'), core = read('sb-core.js');
  assert.match(index, /sb-equip\.js\?v=20261217-sb38/);
  assert.match(index, /app\.js\?v=20261216-if104/);
  assert.match(core, /VERSION = "20261217-sb38"/);
  assert.match(core, /새 스케치북 v119/);
});

test('주사위 아래 인라인 결과 텍스트가 없다 — 결과는 전체화면 팝업만', () => {
  const equip = read('sb-equip.js'), css = read('sb-equip.css');
  assert.doesNotMatch(equip, /resultBar/);
  assert.doesNotMatch(css, /sbe-dice-result/);
  assert.match(equip, /big\.showResult\(/);
});

test('결과 팝업: 운동 이름 크게, 횟수 조금 작게 위아래 배치', () => {
  const equip = read('sb-equip.js');
  assert.match(equip, /mission\.match\(\/\^\(\.\*\?\)\\s\*\(\\d\+\\s\*\(\?:회\|초\|분\|개\)\)\$\/\)/, '운동/횟수 분리');
  assert.match(equip, /"sbe-dice-mission", missionName/);
  assert.match(equip, /"sbe-dice-count", missionCount/);
  const nameFit = equip.match(/fitTextInBox\(nameEl[^}]+max: (\d+)/);
  const countFit = equip.match(/fitTextInBox\(countEl[^}]+max: (\d+)/);
  assert.ok(nameFit && countFit);
  assert.ok(Number(nameFit[1]) > Number(countFit[1]), '운동 이름이 횟수보다 크게');
});

test('조편성 결과: 이름 카드가 팀 박스를 채우게 자동 확대', () => {
  const equip = read('sb-equip.js'), css = read('sb-equip.css');
  assert.match(equip, /memberCols = maxPerTeam <= 2 \? 1 : \(maxPerTeam <= 6 \? 2 : 3\)/);
  assert.match(equip, /fontPx = Math\.max\(24, Math\.min\(76/);
  const members = css.match(/\.sbe-team-members \{([^}]+)\}/);
  assert.ok(members);
  assert.match(members[1], /display: grid/);
  const pill = css.match(/\.sbe-member-pill \{([^}]+)\}/);
  assert.ok(pill);
  assert.match(pill[1], /align-items: center/);
  assert.match(pill[1], /justify-content: center/);
});
