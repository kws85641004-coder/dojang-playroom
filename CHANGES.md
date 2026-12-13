# 변경 내역 (20261213_dojang-playroom_제미나이_v9)

최신 GitHub `main` 위에 덮어쓰는 **경량 오버레이 ZIP**입니다. (v8 변경 사항을 모두 포함하고 있어 v8 미반영 상태에서도 바로 덮어쓸 수 있습니다.)  
이 ZIP에 포함되지 않은 기존 파일(이미지, 음원, `dodge-pack.css`, `monday-games.js` 등)은 삭제하지 말고 그대로 유지해 주세요.

## 주요 변경 사항

1. **스톱워치 중앙 숫자 크기 300px로 확대 (`index.html`, `ifirst-upgrade.css`)**
   - `.ts-digits` 글씨 크기를 `clamp(56px, 16cqw, 210px)` → `clamp(64px, 23cqw, 300px)`(`line-height: 1`)로 확대하여 태블릿 화면(`1400 × 876`)에서 **300px**로 표시되도록 수정했습니다.
   - 숫자가 커져도 태블릿 한 화면에 가로 구분선·버튼·도착 기록이 모두 들어가도록 `.ts-clock`, `.ts-panel`, `.ts-records` 상하 여백을 정돈했습니다.
2. **장비실 8개 화면 스톱워치형 통일(v8 내용 포함) (`ifirst-upgrade.css`, `wifi-qr.css`)**
   - `#app[data-context="equipment"]` 선택자 교정, 양 옆 여백(`max-width: 940px`) 제거, 8개 화면 모두 전체 폭 다크 콘솔 + 가로 구분선 + 태블릿 1화면 맞춤 반영.
3. **캐시 버전 갱신 (`index.html`)**
   - 정적 파일 쿼리 문자열을 `?v=20261213-if28`로 갱신했습니다.

## 포함된 파일 (4개)

- `CHANGES.md`
- `ifirst-upgrade.css`
- `index.html`
- `wifi-qr.css`

## 실행 방법

```bash
npm start
# 또는 포트 지정
PORT=3000 npm start
```
