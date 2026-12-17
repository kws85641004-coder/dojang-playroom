const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const weekday = fs.readFileSync(path.join(root, 'sb-weekday.js'), 'utf8');

function section(start, end) {
  const i = weekday.indexOf(start);
  const j = weekday.indexOf(end, i);
  assert.ok(i !== -1 && j > i, `section ${start} .. ${end}`);
  return weekday.slice(i, j);
}
// 수요일 구간만 검사 (다른 요일 구간에 같은 문구가 있어도 통과하지 않게)
const wed = section('function buildWednesday()', 'function buildThursday()');

test('품새 배우기: 큰화면 안 태극 1~8장 전환 + 연결/다음 동작 표시', () => {
  assert.match(wed, /formSwitch: \{/);
  assert.match(wed, /for \(var fn = 1; fn <= 8; fn\+\+\)/);
  assert.match(wed, /"taegeuk-" \+ n/);
  assert.match(wed, /selectedForm = fid;/); // 전환 결과가 설정에도 반영
  assert.match(wed, /buildThumbs\(\);\s*\n\s*paint\(\);/); // 나가지 않고 그 자리 교체
  assert.match(wed, /"연결 " \+ e\.cards\.length \+ "동작"/); // 옛 ps-linked-pill 문구
  assert.match(wed, /showNext: true/);
  assert.match(wed, /"다음 동작: "/);
  assert.match(wed, /마지막 동작이에요/);
});

test('유급자 필수: 개별 문제 모드 (함께 보기 기본 유지)', () => {
  assert.match(wed, /var requiredMode = "gallery";/);
  assert.match(wed, /\["gallery", "함께 보기"\], \["quiz", "개별 문제"\]/);
  assert.match(wed, /function mountRequiredQuizBig\(onExit\)/);
  assert.match(wed, /sub === "required" && requiredMode === "quiz"/);
  const quiz = section('function mountRequiredQuizBig', 'function mountLookBig');
  assert.match(quiz, /findSet\("required"\)/);
  assert.match(quiz, /shuffle\(pool\.slice\(\)\)/); // 18개 소진 전 반복 없음
  assert.match(quiz, /"▶ 시작"/); // 설정→전환→큰화면 시작 흐름
  assert.match(quiz, /revealed \? "다음 문제 ▶" : "정답 보기"/);
  assert.match(quiz, /"◀ 이전"/);
  assert.match(quiz, /fitOneLine\(answerEl, stageWrap, 72\)/); // 정답 1줄 자동축소
});

test('기본동작 등 갤러리: 원본 확인 경고 (옛 warning 문구·조건)', () => {
  assert.match(wed, /function warningText\(entry\)/);
  assert.match(wed, /c\.uncertain[\s\S]*?"원본 글씨 확인 필요"/);
  assert.match(wed, /c\.incomplete[\s\S]*?"원본 일부 잘림"/);
  // 본화면 알약 + 썸네일 ⚠ 표시
  assert.match(wed, /pill\("⚠ " \+ warn/);
  assert.match(wed, /\(warn \? "⚠ " : ""\)/);
});

test('듣고 맞추기: 동작 수·간격 조절 설정이 실제 재생에 반영', () => {
  assert.match(wed, /var listenCueCount = 6;/);
  assert.match(wed, /var listenGapMs = 900;/);
  assert.match(wed, /읽어줄 동작 수/);
  assert.match(wed, /\[3, 4, 5, 6, 8, 10\]/);
  assert.match(wed, /동작 사이 간격/);
  assert.match(wed, /\[\[300, "0\.3초"\], \[900, "0\.9초"\], \[1500, "1\.5초"\], \[2500, "2\.5초"\]\]/);
  const listen = section('function mountListenBig', 'function mountRequiredQuizBig');
  assert.match(listen, /var CUE_MAX = listenCueCount;/);
  assert.match(listen, /setTimeout\(speakSeq, listenGapMs\)/);
  assert.doesNotMatch(listen, /setTimeout\(speakSeq, 900\)/);
});
