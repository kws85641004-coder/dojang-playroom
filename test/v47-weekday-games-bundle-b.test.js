'use strict';
// v47 묶음 B(요일 프로그램·게임): 구조/라벨/핵심 CSS 단언.
// 반응도전·폭탄게임은 이 묶음 범위 밖이라 여기서 다루지 않는다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const app = read('app.js');
const css = read('ifirst-upgrade.css');
const bundleB = css.slice(css.indexOf('v47 묶음 B'));

test('월·금 첫 화면: 수요일 배너 세팅(작은 글자, 태그/CTA 없음, 짧은 설명)', () => {
  assert.ok(bundleB.length > 0, '묶음 B CSS 구간 존재');
  assert.match(bundleB, /\[data-weekday-hub="월요일"\] \.weekday-banner-card,\s*#app \.friday-hub:not\(\.weekday-hub\) \.friday-banner-card \{\s*min-height: 240px/);
  assert.match(bundleB, /friday-banner-body h3 \{\s*font-size: clamp\(18px, 1\.7vw, 22px\)/);
  assert.match(bundleB, /friday-banner-body p \{\s*font-size: 12\.5px/);
  assert.match(bundleB, /\.friday-banner-tags,\s*#app \.weekday-hub\[data-weekday-hub="월요일"\] \.friday-banner-cta,[\s\S]*?display: none/);
  assert.match(app, /desc:'운동과 휴식을 번갈아, 서킷까지 한 번에 설정해요\.'/);
  assert.match(app, /카드 3장 중 오늘의 능력을 골라 겨뤄요/);
  assert.doesNotMatch(app, /박진감 넘치는 도장 피구/);
});

test('인터벌·서킷 큰화면: 상단 운동/휴식 배지 잘림 방지', () => {
  assert.match(bundleB, /\[data-sf-wave1="interval"\]\[data-dojang-focus-host="true"\] \.mi-stage \{\s*padding: 14px 16px 10px/);
  assert.match(bundleB, /\.mi-stage\.mi-is-active \.mi-phase-badge \{[\s\S]*?flex: 0 0 auto/);
  assert.match(bundleB, /\.mi-stage\.mi-is-active #miClock \{\s*flex: 0 1 auto !important;\s*font-size: clamp\(64px, min\(18cqw, 23dvh\), 168px\)/);
});

test('셔틀런 세팅창: 왼쪽 정렬 2열, 버튼·입력 전체 너비', () => {
  assert.match(bundleB, /\[data-sf-wave1="shuttle"\] \.ms-settings \{\s*display: grid !important;\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(bundleB, /\[data-sf-wave1="shuttle"\] \.ms-settings :is\(h3, \.ms-apply-note, #msApply, \.ms-notice, \.sf-switch-btn\) \{\s*grid-column: 1 \/ -1/);
  assert.match(bundleB, /\[data-sf-wave1="shuttle"\] \.ms-settings label \{[\s\S]*?margin-top: 0/);
});

test('룰렛: 아래 시작 버튼 삭제, 중앙 돌리기 + 확대', () => {
  const upgrade = read('ifirst-upgrade.js');
  assert.doesNotMatch(upgrade, /sf-wheel-start-btn/, '아래 시작 버튼 생성 코드 없음');
  assert.match(bundleB, /\[data-sf-wave1="wheel"\]\[data-dojang-focus-host="true"\] \.sf-wheel-bar \{\s*display: none/);
  assert.match(bundleB, /\.mw-stage \.mw-hub-spin \{\s*display: flex !important;\s*width: 116px/);
  assert.match(bundleB, /\.mw-wheel \{\s*width: min\(680px, 94vw, 68dvh\)/);
});

test('왕중왕전 큰화면: 동작 텍스트 확대 + 굵기 완화', () => {
  assert.match(bundleB, /\.mg-root\[data-mode="rope"\]\[data-dojang-focus-host="true"\] \.mg-rope-move,[\s\S]*?font-size: clamp\(60px, min\(16cqw, 30dvh\), 196px\) !important;\s*font-weight: 800/);
});

test('화요일: 배너 삭제, 미정 빈 상태만', () => {
  assert.doesNotMatch(app, /'화요일': \{\s*kicker:/, '화요일 허브 카탈로그 없음');
  assert.match(app, /tuesday-empty-stage weekday-empty/);
  assert.match(app, /화요일 수업은 아직 미정이에요/);
  assert.match(bundleB, /\.weekday-empty \{[\s\S]*?place-items: center/);
});

test('수요일 기본동작·품새·유급자: 이전/다음 텍스트, 사진 확대, 이름 굵기 완화', () => {
  const study = read('poomsae-study.js');
  const studyCss = read('poomsae-study.css');
  assert.match(study, /button\('◀ 이전', 'ps-nav-side ps-nav-prev'/);
  assert.match(study, /button\('다음 ▶', 'ps-primary ps-nav-side ps-nav-next'/);
  assert.doesNotMatch(study, /button\('◀ 이전 동작'|button\('다음 동작 ▶'/);
  assert.match(studyCss, /\.ps-basic-active \.ps-top-caption \.ps-action-label \{\s*font-weight: 650/);
  assert.match(studyCss, /\.ps-study-workspace\[data-dojang-focus-host="true"\] \{[\s\S]*?padding: calc\(52px \+ var\(--tv-safe-y, 0px\)\) 16px calc\(12px/);
  assert.match(studyCss, /\.ps-study-workspace\[data-dojang-focus-host="true"\] \.ps-gallery \.ps-thumb \{\s*height: 52px/);
});

test('띠·도복: 이전/다음 단계 버튼 삭제, 아래 사진 양옆 이전/다음, 큰화면 사진·설명 확대', () => {
  const study = read('poomsae-study.js');
  const studyCss = read('poomsae-study.css');
  assert.doesNotMatch(study, /이전 단계|다음 단계/);
  assert.match(study, /ps-care-bottom-bar/);
  assert.match(study, /bottomBar\.append\(prevBtn, gallery, nextBtn\)/);
  assert.match(studyCss, /\.ps-care-bottom-bar \{[\s\S]*?grid-template-columns: 94px minmax\(0, 1fr\) 94px/);
  assert.match(studyCss, /\.ps-care-workspace\[data-dojang-focus-host="true"\] \.ps-care-gallery \{\s*display: none/);
  assert.match(studyCss, /\.ps-care-workspace\[data-dojang-focus-host="true"\] \.ps-care-bottom-bar \{\s*grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\)/);
  assert.match(studyCss, /\.ps-care-workspace\[data-dojang-focus-host="true"\] \.ps-care-caption p \{\s*font-size: clamp\(19px, min\(2\.4vw, 4\.2dvh\), 29px\)/);
});

test('능력피구: 설정 → 피구 시작 → 큰화면 카드 3장 → 고르기 → 시작', () => {
  assert.match(app, /dodgeStage: 'setup'/);
  assert.match(app, /dodge-setup-card/);
  assert.match(app, /id="dodgeBeginBtn" class="dodge-begin-btn">피구 시작/);
  assert.match(app, /state\.dodgeStage='cards';\s*renderRoyFridayDodge\(\);\s*window\.DojangFocusStage\?\.enter\?\.\('#app \.roy-friday-dodge'\)/);
  assert.match(app, /id="dodgeStartBtn" \$\{chosenPower\?'':'disabled'\}>시작</);
  assert.match(app, /if\(!state\.currentPowerId\)return;\s*startDodgeMatch\(\);/);
  assert.doesNotMatch(app, /autoId/, '자동 선택 없음');
  assert.match(bundleB, /\.dodge-card-stage\[data-dojang-focus-host="true"\] \.dp-hand \{[\s\S]*?flex: 1 1 auto/);
});
