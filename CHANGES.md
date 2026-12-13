# 변경 내역 (v22 — 2026-12-13)

## 요약
장비실 6개 화면(타이머 · 스톱워치 · 주사위 · 추첨·조 편성 · 반응 도전 · 폭탄 게임)의 하얀 구분선과 하단 1열 버튼 위치를 **주사위 화면 높이(카드 상단 482px / 1920×1080 TV 기준 723px)**로 1px 오차 없이 완전 통일했습니다.

## 수정 파일 (프론트엔드 전용 13개 오버레이, `server.js` · `dodge-pack.css` 제외)
- `ifirst-upgrade.css`:
  - 주사위 이중 상·하단 패딩 제거(`.mdice-play { padding: 0 }`)
  - 주사위 제목 클래스명 불일치 수정(`.mdice-displayhead`를 `position: absolute`로 띄워 0px 차지)
  - 주사위 외곽 카드 내부 간격 제거(`.mdice-layout { display: flex; flex-direction: column; gap: 0 }`)
  - `body.ifirst-fixed-1610` 우선순위 충돌을 포함해 6개 외곽 카드 상단 패딩 `16px`, 메인 고정 스테이지 `465px`, 하얀 구분선 `482px`, 하단 1열 버튼 `497~549px`(높이 `52px`)으로 완전 통일
- `index.html`: 캐시 버스터 `?v=20261213-if41` 갱신
- (v14~v21 누적 프론트엔드 파일 포함: `annual-timeline.css`, `annual-timeline.js`, `app.js`, `class-tools.js`, `monday-dice.js`, `monday-games.js`, `monday-interval.js`, `monday-shuttle.js`, `monday-wheel.js`, `tool-stopwatch.js`)
