const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('아이들 QR 접속은 홈 화면이 그려지기 전에 가려진다', () => {
  const bootScript = html.indexOf("classList.add('phone-join-boot')");
  const appShell = html.indexOf('class="app-shell"');
  assert.ok(bootScript > -1, 'phone-join-boot 판별 스크립트가 있다');
  assert.ok(bootScript < appShell, '판별 스크립트가 홈 마크업보다 먼저 실행된다');
  assert.match(html, /location\.pathname === '\/join'/, '/join 접속을 판별한다');
  assert.match(html, /qs\.has\('poomsaeJudge'\)/, '품새 심판 접속도 판별한다');
  assert.match(html, /html\.phone-join-boot \.app-shell[^{]*\{display:none!important\}/, '홈 화면을 숨긴다');
  assert.match(html, /html\.phone-join-boot #joinScreen:empty::before/, '참가 로딩 문구를 표시한다');
});

test('타격 챌린지 팀 칸에는 QR 이미지가 겹쳐 뜨지 않는다', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(!app.includes('kick-slot-qr'), '팀 칸 QR 이미지가 제거됐다');
  assert.match(app, /class="kick-qr"/, '참가 QR은 별도 패널로 표시된다');
});
