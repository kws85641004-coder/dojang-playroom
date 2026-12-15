const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('v55: 조편성·추첨 결과 이름 괄호 삭제, 출석 버튼 잘림 방지', () => {
  const ct = read('class-tools.js');
  assert.match(ct, /displayName = name =>/);
  assert.match(ct, /team-member-chip.*safeText\(displayName\(name\)\)/);
  assert.match(ct, /showIfirstResultPopup\?\.\([^,]+, displayName\(selected\)/);
  assert.match(read('ifirst-upgrade.css'), /v55-A/);
});

test('v55: 요일 배너 영어 요일 텍스트 삭제', () => {
  const app = read('app.js');
  assert.doesNotMatch(app, /MONDAY TRAINING|WEDNESDAY POOMSAE|THURSDAY SPARRING|FRIDAY PLAYROOM|FRIDAY GAME|friday-banner-badge">/);
  assert.doesNotMatch(app, /weekday-empty-kicker">TUESDAY/);
});

test('v55: 능력 피구 안내 칸 삭제, 나가기 시 처음 설정으로', () => {
  const app = read('app.js');
  assert.doesNotMatch(app, /마음에 드는 능력 카드를 한 번 더 눌러 선택해 주세요/);
  assert.match(app, /__dodgeExitToSetupBound/);
  assert.match(app, /state\.dodgeStage = 'setup'/);
});

test('v55: 품새대회 심판 흰 칸 삭제', () => {
  const pc = read('poomsae-contest.js');
  assert.doesNotMatch(pc, /pc-judge-status-strip|pc-sb-judge-pills|pc-sb-jpill/);
});

test('v55: 보스 방어막 괄호 한 줄 아래, 큰화면 배경 원칙', () => {
  assert.match(read('boss-raid.js'), /boss-shield-note/);
  assert.match(read('boss-raid.css'), /v55/);
  assert.match(read('relay-race.css'), /v55/);
  assert.match(read('ifirst-upgrade.js'), /ifirst-kc-v55-style/);
});

test('v55: 파워 대결 타격 챌린지 구조, 청홍 홀짝 색, 진행 중 순위 없음', () => {
  const pb = read('power-battle.js');
  assert.match(pb, /pb-clock-bar/);
  assert.match(pb, /card\.team % 2 === 1 \? 'blue' : 'red'/);
  assert.doesNotMatch(pb, /is-leader|pb-clash-panel|pb-teams-head/);
  assert.match(read('power-battle.css'), /v55/);
});

test('v55: 수요일 큰화면·룰렛·타격 설정 CSS override 존재', () => {
  assert.match(read('poomsae-study.css'), /v55/);
  assert.match(read('monday-wheel.css'), /v55/);
  assert.match(read('dodge-pack.css'), /prefers-reduced-motion/);
});

// v57 CI 재실행
