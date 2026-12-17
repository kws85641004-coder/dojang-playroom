const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('v121 sb45, live if104 preserved', () => {
  assert.match(read('index.html'), /sb-weekday\.js\?v=20261217-sb45/);
  assert.match(read('index.html'), /if104/);
  assert.match(read('sb-core.js'), /새 스케치북 v126/);
});

test('품새 퀴즈 시작 화면 제목만 크게', () => {
  const wd = read('sb-weekday.js');
  assert.doesNotMatch(wd, /출제 범위에서/);
  assert.match(wd, /sbw-quiz-start-title/);
  assert.match(wd, /max: 340, singleLine: true/);
});

test('품새 숫자 한자어 번호 읽기', () => {
  const wd = read('sb-weekday.js');
  assert.match(wd, /function sinoNum\(n\)/);
  assert.match(wd, /"일", "이", "삼", "사", "오", "육", "칠", "팔", "구"/);
  assert.match(wd, /speakPoomsae\(cur\.form/);
  assert.match(wd, /speakPoomsae\(e\.num \+ "동작\./);
  assert.match(read('RULES.md'), /태극 2장 → 태극 이장/);
});

test('퀴즈 문제 화면 숫자와 음성 읽기 분리', () => {
  const wd = read('sb-weekday.js');
  assert.match(wd, /cur\.entry\.num \+ "번 동작은\?"/);
  assert.match(wd, /cur\.entry\.num \+ "번 동작은 무엇일까요\?"/);
});

test('퀴즈 정답 슬라이드 원칙, 듣고 맞추기 확대·출발음 없음', () => {
  const wd = read('sb-weekday.js');
  assert.match(wd, /sbw-quiz-answer/);
  assert.match(wd, /cur\.entry\.num \+ "번 동작 정답"/);
  assert.match(wd, /createPrep\(\{ noStartSound: true \}\)/);
  assert.match(wd, /fitTextInBox\(b, b, \{ min: 44, max: 150, singleLine: true/);
  assert.match(read('sb-weekday.css'), /\.sb-result-main\.sbw-quiz-answer/);
  assert.match(read('RULES.md'), /예외 — 듣고 맞추기/);
});

test('보고 맞추기 제목만·슬라이드 원칙', () => {
  const wd = read('sb-weekday.js');
  assert.match(wd, /titleOnlyScreen\(stageWrap, "보고 맞추기"\)/);
  assert.doesNotMatch(wd, /시작을 누르면 사진이 나와요/);
  assert.match(wd, /보고 맞추기 · " \+ \(histIdx \+ 1\) \+ "번째 문제"/);
});
