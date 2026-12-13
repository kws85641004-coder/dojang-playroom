# 변경 내역 (20261213_dojang-playroom_제미나이_v8)

최신 GitHub `main`(커밋 `2ae8412`, `if26` 기준) 위에 덮어쓰는 **경량 오버레이 ZIP**입니다.  
이 ZIP에 포함되지 않은 기존 파일(이미지, 음원, `dodge-pack.css`, `monday-games.js` 등)은 삭제하지 말고 그대로 유지해 주세요.  
(이전 검수에서 뮤즈가 복원한 `dodge-pack.css`의 고우선순위 `prefers-reduced-motion` 규칙을 건드리지 않기 위해 `dodge-pack.css`는 이번 오버레이에서 제외했습니다.)

## 주요 변경 사항

1. **장비실 선택자 버그 수정 (`ifirst-upgrade.css`)**
   - `app.js`에서 `data-context="equipment"` 속성이 `#app` 요소 자체에 부여되는데, v7에서는 `#app [data-context="equipment"]`(공백 포함)로 작성되어 스타일이 적용되지 않던 문제를 `#app[data-context="equipment"]`로 바로잡았습니다.
2. **장비실 8개 화면 모두 스톱워치형(전체 폭 · 양 옆 여백 제거 · 가로 구분선 · 한 화면 맞춤) 통일 (`ifirst-upgrade.css`, `wifi-qr.css`)**
   - 대상: `스톱워치`, `타이머`, `주사위`, `추첨·조 편성`, `반응 도전`, `폭탄 게임`, `차량 추적`, `초등관 와이파이 QR`
   - **양 옆 여백 제거**: 주사위(`.mdice-layout`)·추첨(`.reference-random`) 등에 걸려 있던 `max-width: 940px` 제약을 장비실 컨텍스트에서 해제(`width: 100%; max-width: none; margin: 0;`)하여 스톱워치와 동일한 전체 폭 다크 콘솔(`#171a22`, 테두리 `#272b35`, `border-radius: 18px`)로 통일했습니다.
   - **가로 구분선 & 1화면(태블릿 `1400 × 876` 기준) 맞춤**: 각 도구의 상단 메인 표시 영역 높이와 하단 버튼·설정 여백을 스톱워치 비율에 맞춰 컴팩트하게 조정해, 스크롤 없이 **상단 메인 화면 + 가로 구분선(`1px solid #272b35`) + 하단 조작 버튼**이 한 화면에 들어오도록 맞췄습니다.
3. **캐시 버전 갱신 (`index.html`)**
   - 정적 파일 쿼리 문자열을 `?v=20261213-if26` → `?v=20261213-if27`로 갱신했습니다.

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
