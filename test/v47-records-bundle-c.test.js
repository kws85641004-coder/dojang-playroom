'use strict';
// v47 묶음 C(기록·출석·키오스크): 큰화면 전환 버튼 위치/흐름과 키오스크 카메라 수정 단언.
// 반응도전·폭탄게임은 이 묶음 범위 밖이라 여기서 다루지 않는다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('출석체크: 출석 인원 배지 왼쪽 큰화면 버튼, 큰화면에서도 체크 가능', () => {
  const tools = read('class-tools.js');
  const wrap = tools.slice(tools.indexOf('class="att-count-wrap"'), tools.indexOf('</span>', tools.indexOf('class="att-count-wrap"')));
  assert.ok(wrap.indexOf('records-focus-btn') < wrap.indexOf('attCountBadge'), '큰화면 버튼이 출석 배지 왼쪽');
  assert.match(wrap, /data-sf-open="#app #toolContent"/);
  const css = read('ifirst-upgrade.css');
  // 큰화면에서 이름 격자·타임 버튼이 커지고 스크롤로 체크 가능
  assert.match(css, /#toolContent\[data-dojang-focus-host="true"\] \{\s*overflow-y: auto/);
  assert.match(css, /#toolContent\[data-dojang-focus-host="true"\] \.att-name-grid \{\s*grid-template-columns: repeat\(auto-fill, minmax\(190px, 1fr\)\)/);
  assert.match(css, /#toolContent\[data-dojang-focus-host="true"\] \[data-att-name\] b \{\s*font-size: clamp\(/);
});

test('스펙쌓기: 잠금 왼쪽 큰화면 버튼, 배너 먼저 고르고 고른 표만 크게', () => {
  const spec = read('spec-records.js');
  const actions = spec.slice(spec.indexOf('class="spec-header-actions"'), spec.indexOf('</span>', spec.indexOf('class="spec-header-actions"')));
  assert.ok(actions.indexOf('records-focus-btn') < actions.indexOf('data-spec-logout'), '큰화면 버튼이 잠금 왼쪽');
  assert.match(spec, /data-spec-focus-view="ranking">[\s\S]*?<strong>순위표<\/strong>/);
  assert.match(spec, /data-spec-focus-view="detail">[\s\S]*?<strong>상세 기록표<\/strong>/);
  // 큰화면 진입 시 배너 선택부터, 고르면 그 표만
  assert.match(spec, /data-spec-focus-open[\s\S]*?state\.focusView = '';/);
  const css = read('ifirst-upgrade.css');
  assert.match(css, /\.spec-shell\[data-dojang-focus-host="true"\]\[data-spec-focus=""\] \.spec-layout \{\s*display: none/);
  assert.match(css, /\.spec-shell\[data-dojang-focus-host="true"\]\[data-spec-focus="ranking"\] \.spec-records,/);
  assert.match(css, /\.spec-shell\[data-dojang-focus-host="true"\]\[data-spec-focus="detail"\] \.spec-ranking \{\s*display: none/);
  assert.match(css, /\.spec-focus-chooser strong \{\s*font-size: clamp\(34px, 7dvh, 64px\)/);
  // 등록 폼은 큰화면에서 숨김(전환 전 수정 화면 유지)
  assert.match(css, /\.spec-shell\[data-dojang-focus-host="true"\] \.spec-form \{\s*display: none/);
});

test('줄넘기 기록실: CSV 내보내기 왼쪽 큰화면 버튼, 기록만 크게', () => {
  const records = read('monday-records.js');
  const actions = records.slice(records.indexOf('class="jump-record-title-actions"'), records.indexOf('</span>', records.indexOf('class="jump-record-title-actions"')));
  assert.ok(actions.indexOf('records-focus-btn') < actions.indexOf('jumpExportBtn'), '큰화면 버튼이 CSV 왼쪽');
  assert.match(actions, /data-sf-open="#app \.jump-record-room"/);
  const css = read('ifirst-upgrade.css');
  assert.match(css, /\.jump-record-room\[data-dojang-focus-host="true"\] :is\(\.jump-record-header, \.jump-record-status, \.jump-record-entry/);
  assert.match(css, /\.jump-record-room\[data-dojang-focus-host="true"\] \.jump-record-best-score \{\s*font-size: clamp\(38px, 6dvh, 60px\)/);
  assert.match(css, /\.jump-record-room\[data-dojang-focus-host="true"\] \.jump-record-rank-list \{[^}]*max-height: none/);
});

test('연간 타임라인: 월별 타임라인 왼쪽 큰화면 버튼을 핵심 파일 수정 없이 주입, 12개월 한눈에', () => {
  const upgrade = read('ifirst-upgrade.js');
  assert.match(upgrade, /querySelector\('#app \.at-header-actions \[data-view="timeline"\]'\)/);
  assert.match(upgrade, /btn\.setAttribute\('data-sf-open', '#app \.at-root'\)/);
  assert.match(upgrade, /monthlyBtn\.before\(btn\)/);
  assert.match(upgrade, /enhanceTimelineFocusButton\(\);\s*syncFocusHost\(\);/);
  const css = read('ifirst-upgrade.css');
  assert.match(css, /\.at-root\[data-dojang-focus-host="true"\] \.at-grid \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)[^}]*grid-template-rows: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.at-root\[data-dojang-focus-host="true"\] :is\(\.at-filters, \.at-month-add, \[data-add-month\]\) \{\s*display: none/);
});

test('얼굴출석 키오스크: PIN 후 카메라 자동 시작, 목록 동기화 실패로 카메라가 꺼지지 않음', () => {
  const kiosk = read('face-kiosk.js');
  // PIN 연결(enterKiosk) 끝에서 카메라 시작
  const enter = kiosk.slice(kiosk.indexOf('async function enterKiosk()'), kiosk.indexOf('async function enterEnrollment()'));
  assert.match(enter, /await startCamera\(\);/);
  // refreshTemplates 실패는 카메라 종료 catch로 가지 않는다
  assert.match(kiosk, /try \{ await refreshTemplates\(\); \}\s*catch \(_\) \{ templatesReady = false; templates = \[\]; \}/);
  // 동시 시작 호출은 하나의 시작으로 합쳐진다
  assert.match(kiosk, /if \(cameraStarting\) return cameraStarting;/);
  // 잠금 뒤 늦게 켜진 카메라는 다시 끈다
  assert.match(kiosk, /if \(generation !== kioskGeneration\) \{ stopCamera\(\); return; \}/);
});

test('기록 큰화면 공통: 안전 여백 호스트 안에서 넘침 없이, 큰 글자는 clamp 자동 축소', () => {
  const css = read('ifirst-upgrade.css');
  assert.match(css, /body\.dojang-focus-mode #app\[data-context\] :is\(#toolContent, \.spec-shell, \.jump-record-room, \.at-root\)\[data-dojang-focus-host="true"\] \{\s*justify-content: flex-start !important;\s*overflow: hidden !important;/);
  assert.match(css, /body\.dojang-focus-mode #app \[data-dojang-focus-host="true"\] \.records-focus-btn \{\s*display: none/);
});
