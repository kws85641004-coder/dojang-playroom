# 변경 사항 및 실행 가이드 (CHANGES)

이 압축 파일은 기존 `dojang-playroom` 레포지토리 루트에 **덮어쓰기(overlay)** 용도로 제작되었습니다.  
압축 파일에 포함되지 않은 기존 파일(`assets/`, `models/` 등)은 삭제하지 말고 그대로 유지해 주세요.  
`.env` 파일이나 API 키·인증 정보는 포함되어 있지 않습니다.

---

## 실행 방법

- **요구 환경**: Node.js 18 이상 (외부 npm 패키지 설치 불필요)
- **실행 명령어**:
  ```bash
  npm start
  ```
- **포트 설정**: `server.js`는 `process.env.PORT` 환경 변수를 우선 사용하며, 미지정 시 기본 `3000`번 포트로 바인딩됩니다(`0.0.0.0`).
  ```bash
  PORT=8080 npm start
  ```
- **선택 환경 변수**: Google Sheets 연동 등 기존 서버 환경 변수가 필요하다면 배포 환경(Render, Railway, 로컬 `.env` 등)에 별도로 설정해 주세요.

---

## 주요 업데이트 내용

1. **목요일 QR 신규 게임 3종 추가**
   - `🐉 보스 몬스터 협동 격파` (`boss-raid.js/css`, `boss-*.jpg`, `boss-*-char.png`): 일반 연타 모드 + **⚡ 파워 모드(방어막 컷라인·강타 배율·필살기 연출)**, 전체 배경 고정 + 캐릭터만 타격 흔들림
   - `🏃 릴레이 대결` (`relay-race.js/css`): 홀수/짝수 QR 팀 자동 청·홍 배정, 결승선 목표 직접 수정(`5~999`), 제한 시간(`무제한/30/60/90초` 및 직접 입력)
   - `⚡ 파워 대결` (`power-battle.js/css`): QR 가속도 센서 실제 파워(`0~500`) 기반 단발 최고 파워전(실시간 순위표·신기록 연출) 및 청·홍 파워 합산전
2. **게임 배경음악(BGM) 엔진 및 설정 추가**
   - `arcade-bgm.js` + `bgm-stairs-1.mp3`, `bgm-stairs-2.mp3`: 게임별 자동 8비트 아케이드 신스 BGM(보스 분노 시 템포 가속) 및 업로드 음원 선택, `⚙ 설정`에서 BGM ON/OFF·스타일·볼륨·미리 듣기 지원
3. **게임 연출·효과음·레이아웃 전면 개선**
   - 셔틀런(중앙 확대 + 단계별 테마 전환), 주사위·룰렛·추첨(중앙 정렬 + 당첨 애니메이션·효과음), 폭탄 게임(폭발음·화면 흔들림 FX), 수요일 품새 화면(네이비/골드 테마·퀴즈 연속 정답 연출), 겨루기 심판 전광판(상단 중앙 타이머·득점 기준 팝업), 발차기 콤보(누적 콤보·초기화·단계별 화면), 타격 챌린지(상단 중앙 타이머·한 화면 배치), 발차기 카운트(게이지·달성 연출), 능력 피구(아케이드 VS 연출)
4. **QR 기기별 연결 상태·개별 재접속 & 장비실 와이파이 QR**
   - 타격 챌린지·겨루기 심판·품새 심판 화면에 기기별 연결 상태 배지 및 개별/전체 재접속 버튼 추가
   - 장비실 `📶 초등관 와이파이 QR` (`wifi-qr.js/css`) 추가
5. **차량 위치 추적·출석 키오스크·스펙쌓기·몸으로 말해요 개선 및 서버 정적 MIME 보강**
   - `server.js`에 `.jpg`/`.jpeg`/`.mp3` MIME 타입 및 신규 정적 리소스 등록, `package.json`에 `start` 스크립트 추가

---

## 변경된 파일 목록 (레포 루트 기준)

### 신규 추가 (21개)
- `CHANGES.md`
- `GITHUB_DEPLOY_GUIDE.md`
- `arcade-bgm.js`
- `bgm-stairs-1.mp3`
- `bgm-stairs-2.mp3`
- `boss-demon-char.png`
- `boss-demon.jpg`
- `boss-dragon-char.png`
- `boss-dragon.jpg`
- `boss-golem-char.png`
- `boss-golem.jpg`
- `boss-raid.css`
- `boss-raid.js`
- `boss-tiger-char.png`
- `boss-tiger.jpg`
- `power-battle.css`
- `power-battle.js`
- `relay-race.css`
- `relay-race.js`
- `wifi-qr.css`
- `wifi-qr.js`

### 수정됨 (39개)
- `TODO.md`
- `app.js`
- `charades-game.js`
- `class-tools.css`
- `class-tools.js`
- `dodge-pack.css`
- `face-kiosk.css`
- `face-kiosk.html`
- `face-kiosk.js`
- `gamefx.js`
- `ifirst-upgrade.css`
- `ifirst-upgrade.js`
- `index.html`
- `monday-dice.css`
- `monday-dice.js`
- `monday-games.css`
- `monday-games.js`
- `monday-interval.css`
- `monday-interval.js`
- `monday-shuttle.css`
- `monday-shuttle.js`
- `monday-wheel.css`
- `monday-wheel.js`
- `package.json`
- `phone-room.css`
- `poomsae-contest-api.js`
- `poomsae-contest.css`
- `poomsae-contest.js`
- `poomsae-study.css`
- `poomsae-study.js`
- `server.js`
- `spec-records.css`
- `spec-records.js`
- `tool-stopwatch.js`
- `vehicle-gps.html`
- `vehicle-gps.js`
- `vehicle-tracker-api.js`
- `vehicle-tracker.css`
- `vehicle-tracker.js`
