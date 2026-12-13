# dojang-playroom 작업 규칙

이 저장소에서 작업하는 모든 AI 에이전트(Antigravity/Gemini, Cursor, VS Code 등)와 사람은 아래 규칙을 따른다.

## 작업 방식

- `main`에 직접 push하지 않는다. 작업은 새 브랜치에서 하고 브랜치 push 또는 Pull Request로 올린다.
  - 브랜치명 예시: `gemini/v29-설명`, `fix/스톱워치-표시`
- 작업을 시작하기 전에 `main`을 최신 상태로 pull하고, 그 최신 `main`에서 새 브랜치를 만든다. 오래된 코드 위에 작업하면 이미 고친 내용이 되돌아갈 수 있다.
- 휴대폰 작업 등 브랜치를 쓸 수 없을 때는 기존 zip 방식도 허용한다. 그 경우에도 아래 보호 규칙은 똑같이 지킨다.
- Render 배포는 Muse가 검수한 뒤 수행한다. Render 자동 배포는 꺼져 있으므로, 브랜치나 `main`에 push했다고 실서비스에 바로 반영되지 않는다.
- 작업이 끝나면 사용자가 Muse에게 "ㄱ"을 보내 검수를 시작한다. 그 신호 전에는 작업 중인 브랜치가 배포되지 않는다.

## 건드리면 안 되는 것

- `annual-timeline.js`는 Muse 검수 없이 수정하지 않는다. 이 파일에는 연간 타임라인의 서버 동기화와 인증 헤더 코드가 들어 있어, 옛 버전으로 덮으면 기기 간 동기화가 깨진다. 수정이 꼭 필요하면 PR 설명에 이유를 적고 Muse 검수를 받는다. CI가 이 파일 변경을 감지하면 실패로 표시하는데, 이는 거절이 아니라 "Muse 검수 필요" 신호다.
- `dodge-pack.css`의 `prefers-reduced-motion` 고우선순위 규칙(예: `#app .roy-friday-dodge .dp-card.is-selected`의 `animation: none !important`)을 지우거나 약하게 만들지 않는다. 낮은 우선순위 규칙만으로는 애니메이션이 꺼지지 않는다.
- 폭탄 게임(`monday-games.js`)의 `window.clearTimeout` 정리와 준비 중 정지 시 `cancelBombPrep` 호출을 유지한다.
- 비밀키, 토큰, 비밀번호, `.env` 파일을 커밋하지 않는다.

## 변경할 때 지킬 것

- 캐시 버전(예: `index.html`의 `?v=...-if47`)을 바꾸면 `test/poomsae-photo-cache.test.js`의 기대값도 같은 버전으로 함께 갱신한다.
- 기존 파일을 전체 교체하지 말고, 필요한 부분만 수정한다. zip으로 전달할 때는 zip에 없는 기존 파일이 유지되는 것을 전제로, 바꾼 파일만 담는다.
- 테스트 기대값을 새 동작에 맞출 때는 단언을 약화시키지 않는다.

## 마치기 전에

- `node --test`(또는 `npm test`)를 실행하고 전부 통과하는지 확인한다.
- PR 설명 또는 `CHANGES.md`에 무엇을 왜 바꿨는지와 테스트 결과를 적는다.
- 브랜치를 push한 뒤 사용자에게 브랜치명과 변경 요약을 알린다. 배포는 Muse 검수 후 진행된다.
