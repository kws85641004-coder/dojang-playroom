const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const boss = fs.readFileSync(path.join(root, 'boss-raid.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'ifirst-upgrade.css'), 'utf8');

test('보스 데미지 로그는 최근 20줄까지 보관한다', () => {
  assert.equal((boss.match(/feed\.length = 20/g) || []).length, 3);
  assert.doesNotMatch(boss, /feed\.length > 5/);
});

test('보스 큰화면 오른쪽 열은 설명→로그(스크롤)→버튼 한 흐름으로 수납된다', () => {
  assert.match(css, /v53: 보스 큰화면 오른쪽 겹침 제거 \+ 데미지 로그 20줄/);
  assert.match(css, /\.boss-bottom-row \{[^}]*justify-content: flex-start !important;[^}]*min-height: 0 !important;[^}]*overflow: hidden !important;/s);
  assert.match(css, /\.boss-feed \{[^}]*flex: 1 1 auto !important;[^}]*overflow-y: auto !important;[^}]*flex-direction: column !important;/s);
});

test('나가기 후에는 홈이 보이지 않고 종료 안내 화면만 남는다', () => {
  assert.match(app, /history\.replaceState\(null,'','\/join\?left=1'\)/);
  assert.doesNotMatch(app, /location\.replace\('\/\?left=1'\)/);
  assert.match(app, /document\.documentElement\.classList\.add\('phone-join-boot','phone-left-boot'\)/);
  assert.match(app, /if\(params\.has\('left'\)\)\{[\s\S]*?state\.phoneLeft=true;state\.phoneEnded=true;/);
});

test('뒤로가기로도 홈에 못 가고 종료 화면으로 되돌아온다', () => {
  assert.match(app, /history\.pushState\(\{ phoneLeft: true \}, '', state\.phoneLeft \? '\/join\?left=1' : location\.href\)/);
});

test('태블릿 참가자 초기화 시 아이들 폰은 재접속 버튼 없이 종료된다', () => {
  assert.match(app, /d\.type==='participants-reset'&&state\.joinMode==='kick'&&!state\.phoneLeft\)\{endPhoneSession\([^)]*\{noReconnect:true\}\)/);
  assert.match(app, /state\.phoneNoReconnect\?'':'<button type="button" id="phoneReconnectBtn"/);
});

test('원칙: QR 경유 모든 경로에서 플레이룸 홈 노출 금지', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  // 진입·로딩: /join 과 left 부팅에서 홈(.app-shell)을 본문보다 먼저 숨긴다
  assert.match(html, /location\.pathname === '\/join' \|\| qs\.has\('poomsaeJudge'\) \|\| qs\.has\('left'\)/);
  assert.match(html, /html\.phone-join-boot \.app-shell[^{]*\{display:none!important\}/);
  // 나가기·끊김·초기화: 홈으로 가는 버튼·이동이 없다
  assert.doesNotMatch(app, /도장 홈으로/);
  assert.doesNotMatch(app, /location\.(replace|assign)\('\/'\)/);
  assert.doesNotMatch(app, /location\.href\s*=\s*'\/'/);
  // 뒤로가기: 나간 뒤와 종료(끊김·초기화) 뒤 모두 종료 안내로 되돌린다
  assert.match(app, /state\.phoneLeft \|\| \(state\.phoneEnded && location\.pathname === '\/join'\)/);
  // 휴대폰 설치 앱 시작 주소도 홈이 아닌 참가 화면
  const phoneManifest = fs.readFileSync(path.join(root, 'phone.webmanifest'), 'utf8');
  assert.match(phoneManifest, /"start_url": "\/join"/);
});

test('파워 대결: 중계 열·최근 기록·막대바·진행 중 순위 표시 삭제, 최종 순위만 유지', () => {
  const pb = fs.readFileSync(path.join(root, 'power-battle.js'), 'utf8');
  assert.doesNotMatch(pb, /pb-meter-hero|pb-log|pb-record-pill|pb-card-gauge|pb-beam|pb-new-record/);
  assert.doesNotMatch(pb, /의 발차기!|is-leader/);
  assert.match(pb, /pb-result-badge">👑 1위 우승/);
  assert.match(pb, /최종 순위표/);
  assert.match(css, /v53: 파워 대결 큰화면 정리/);
  assert.match(css, /\.pb-team-card \{\s*display: grid !important; grid-template-rows: auto minmax\(0, 1fr\) auto auto !important;/);
});
