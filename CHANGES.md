# 변경 사항 및 실행 가이드 (CHANGES · v6)

이 압축 파일은 최신 GitHub `main` (`5cab91b`, v5 반영본) 위에 덮어쓰는 **v6 오버레이 패키지**입니다.  
압축 파일에 포함되지 않은 기존 파일(`assets/`, `models/`, 기존 v5 코드·이미지·BGM 등)은 삭제하지 말고 그대로 유지해 주세요.  
`.env` 파일이나 API 키·비밀 정보는 포함되어 있지 않습니다.

---

## 실행 방법

- **요구 환경**: Node.js 18 이상 (외부 npm 패키지 설치 불필요)
- **실행 명령어**:
  ```bash
  npm start
  ```
- **포트 설정**: `server.js`는 `process.env.PORT` 환경 변수를 우선 사용하며, 미지정 시 기본 `3000`번 포트로 바인딩됩니다(`0.0.0.0`).

---

## v6 주요 변경 내용

1. **장비실 상단 탭 `초등관 와이파이 QR` 칸 너비 보정 (`ifirst-upgrade.css`)**
   - `.reference-tool-nav button`을 글자 길이에 맞춰 자연스럽게 늘어나도록(`flex: 1 0 auto; min-width: max-content;`) 조정해 `초등관 와이파이 QR` 텍스트가 좁은 칸에 찌그러지지 않게 수정했습니다.
   - `[data-reference-tool="wifi"]` 전용 포인트 컬러(`#38bdf8`)를 추가했습니다.
2. **장비실 전체 화면을 스톱워치형(62/38 다크 콘솔) 구성으로 통일 (`wifi-qr.js`, `wifi-qr.css`, `ifirst-upgrade.css`)**
   - `초등관 와이파이 QR`을 기존 밝은 단일 카드에서 스톱워치(`.ts-root`)와 동일한 다크 콘솔 프레임(`#171a22`, 좌측 62% 대형 QR 디스플레이 / 우측 38% 와이파이 설정 패널)으로 개편했습니다.
   - 장비실 컨텍스트(`[data-context="equipment"]`) 내 `타이머`, `스톱워치`, `주사위`, `추첨·조 편성`, `반응 도전`, `폭탄 게임`, `차량 추적`, `초등관 와이파이 QR` 전체의 외부 콘솔 박스(`#171a22`, 테두리 `#272b35`, `18px` 둥근 모서리)와 좌우 62/38 배치를 통일했습니다.
3. **v5 검수 피드백 3건 반영 (`monday-games.js`, `dodge-pack.css`)**
   - 폭탄 게임 준비 타이머 정리 시 `window.clearTimeout(bombFallback)` 사용
   - 폭탄 게임 준비 중 `정지` 버튼 또는 화면 이탈(`dispose`) 시 `cancelBombPrep()` 및 음성 정지 처리 추가
   - `dodge-pack.css`의 `@media (prefers-reduced-motion: reduce)`에서 카드·홀로그램·타이머 애니메이션 비활성화 보강
4. **정적 리소스 캐시 버전 갱신 (`index.html`)**
   - `?v=20261213-if25`로 갱신

---

## 변경된 파일 목록 (레포 루트 기준 · 총 8개)

- `CHANGES.md` (수정)
- `dodge-pack.css` (수정)
- `ifirst-upgrade.css` (수정)
- `index.html` (수정)
- `monday-games.js` (수정)
- `package.json` (유지 확인: `"start": "node server.js"`)
- `wifi-qr.css` (수정)
- `wifi-qr.js` (수정)
