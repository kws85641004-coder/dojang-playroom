# 변경 사항 및 실행 가이드 (CHANGES · v7)

이 압축 파일은 최신 GitHub `main` 위에 덮어쓰는 **v7 오버레이 패키지**입니다.  
압축 파일에 포함되지 않은 기존 파일(`assets/`, `models/` 등)은 삭제하지 말고 그대로 유지해 주세요.  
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

## v7 주요 변경 내용 (v6 레이아웃 교정 포함)

1. **실제 스톱워치 화면 기준(상하 1단 콘솔)으로 장비실 전체 통일 (`wifi-qr.css`, `ifirst-upgrade.css`)**
   - `index.html`에 적용된 실제 스톱워치 구성(**위쪽 중앙 대형 단독 디스플레이 + 가로 구분선 + 아래쪽 가로 정렬 버튼·설정 패널**)에 맞춰 장비실의 모든 도구(`타이머`, `스톱워치`, `주사위`, `추첨·조 편성`, `반응 도전`, `폭탄 게임`, `차량 추적`, `초등관 와이파이 QR`)를 **상하 1단 다크 콘솔(`#171a22`)**로 통일했습니다.
   - v6에서 잘못 들어갔던 좌우 62/38 2단 강제 규칙을 `grid-template-columns: minmax(0, 1fr)`로 바로잡았습니다.
2. **장비실 상단 탭 `초등관 와이파이 QR` 칸 너비 보정 유지 (`ifirst-upgrade.css`)**
   - 글자 길이에 맞게 탭 버튼 너비가 자연스럽게 늘어나도록(`min-width: max-content`) 유지했습니다.
3. **v5 검수 피드백 3건 유지 (`monday-games.js`, `dodge-pack.css`)**
   - 폭탄 게임 `window.clearTimeout(bombFallback)`, 준비 중 정지·이탈 시 `cancelBombPrep()`, `prefers-reduced-motion` 보강 유지
4. **정적 리소스 캐시 버전 갱신 (`index.html`)**
   - `?v=20261213-if26`로 갱신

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
