const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const root = path.join(__dirname, '..');
const weekday = fs.readFileSync(path.join(root, 'sb-weekday.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const core = fs.readFileSync(path.join(root, 'sb-core.js'), 'utf8');

function thuSection() {
  const i = weekday.indexOf('function buildThursday()');
  const j = weekday.indexOf('function buildFriday()', i);
  assert.ok(i !== -1 && j > i);
  return weekday.slice(i, j);
}
const thu = thuSection();

test('cache sb45, live if104 preserved, version label v106', () => {
  assert.match(index, /sb-weekday\.js\?v=20261217-sb45/);
  assert.match(index, /20261216-if104/);
  assert.match(core, /VERSION = "20261217-sb45"/);
  assert.match(core, /새 스케치북 v126/);
});

test('sketchbook Thursday wires student phones to the real session API', () => {
  // 세션 생성 + SSE + 회전 토큰 QR 주소
  assert.match(thu, /phoneApi\("\/api\/session"/);
  assert.match(thu, /new window\.EventSource\("\/api\/session\/" \+ encodeURIComponent\(phone\.code\) \+ "\/events"\)/);
  assert.match(thu, /"\/join\?code=" \+ encodeURIComponent\(phone\.code\)/);
  assert.match(thu, /"&jt=" \+ encodeURIComponent\(phone\.joinToken\)/);
  assert.match(thu, /Core\.showQrModal\(title, phoneJoinUrl\(\)/);
  // 참가자 초기화는 서버 토큰 회전을 쓰고 새 QR을 보여 준다
  assert.match(thu, /"\/participants-reset"/);
  assert.match(thu, /if \(x && x\.joinToken\) phone\.joinToken = x\.joinToken/);
  // 학생 폰은 running일 때만 측정하므로 시작/종료 동기화가 있다
  assert.match(thu, /phoneSetRunning\(true, tCount\)/);
  assert.match(thu, /phoneSetRunning\(true, 10\)/);
  assert.match(thu, /"\/kick-sync"/);
  assert.match(thu, /"\/kick-reset"/);
  // 배터리 20% 이하 표시 (심판 제외, 목요일 연결 화면 공통)
  assert.match(thu, /p\.battery <= 20 && !p\.batteryCharging/);
  assert.match(thu, /🪫 배터리 낮음/);
  // 릴레이 QR 팀배정: 홀수 청 · 짝수 홍
  assert.match(thu, /\(Number\(evt\.person\.team\) \|\| 1\) % 2 === 1 \? "blue" : "red"/);
  // 보스: 학생 폰 타격 파워가 데미지로 들어간다
  assert.match(thu, /applyPower\(evt\.person\.power, evt\.person\.team \+ "팀"\)/);
  // 타격: 서버 people 기록 반영, 연결 카드 표시
  assert.match(thu, /t\.count = Math\.max\(0, \(p\.hits \|\| 0\) - \(t\.baseHits \|\| 0\)\)/);
  assert.match(thu, /is-connected/);
  // 준비 중 안내는 심판 폰만 남고, 타격·보스·릴레이에는 없다
  assert.doesNotMatch(thu, /HW_PHONE/);
  assert.match(thu, /심판 폰 실시간 연결은 준비 중이에요/);
  assert.doesNotMatch(thu, /학생 폰 실시간 연결은 준비 중/);
});

async function startServer(t) {
  const probe = net.createServer();
  await new Promise(r => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise(r => probe.close(r));
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root, env: { ...process.env, NODE_ENV: 'test', PORT: String(port) }, stdio: 'ignore'
  });
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(base + '/_app/health')).ok) return base; } catch {}
    await sleep(50);
  }
  throw new Error('server did not become ready');
}

test('sketchbook coach flow: QR join → kick score → battery → reset blocks old QR → new QR joins', async t => {
  const base = await startServer(t);
  const post = (url, body = {}, headers = {}) => fetch(base + url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  // 스케치북 사범님 화면이 하는 그대로: 센서 기본값으로 세션 생성
  const session = await (await post('/api/session', {
    kickDefaults: { threshold: 18, cooldown: 450, powerScale: 1 }
  })).json();
  assert.equal(typeof session.joinToken, 'string');
  const prefix = `/api/session/${session.code}/`;
  const coach = (action, body = {}) => post(prefix + action, body, { 'X-Coach-Token': session.coachToken });

  // 큰화면 진입: 팀 수 동기화, 시작: running 동기화
  await coach('kick-sync', { teamCount: 10 });
  const running = await (await coach('kick-sync', { running: true, teamCount: 10 })).json();
  assert.equal(running.kickState.running, true);

  // 학생 폰 2대 QR 참가: 1팀(청) · 2팀(홍) 자동 배정
  const a = await (await post(prefix + 'join', { id: 'sb-phone-a', joinToken: session.joinToken, battery: 15 })).json();
  const b = await (await post(prefix + 'join', { id: 'sb-phone-b', joinToken: session.joinToken, battery: 90 })).json();
  assert.equal(a.person.team, 1);
  assert.equal(b.person.team, 2);
  assert.equal(a.person.battery, 15, 'low battery reaches the coach snapshot');

  // 타격 기록이 서버 people에 쌓인다
  const kick = await post(prefix + 'kick',
    { id: 'sb-phone-a', hits: 3, best: 260, power: 260, roundId: running.kickState.roundId },
    { 'X-Participant-Token': a.participantToken });
  assert.equal(kick.status, 200);
  const snap = await (await coach('kick-sync', { running: false, teamCount: 10 })).json();
  assert.equal(snap.people['sb-phone-a'].hits, 3);
  assert.equal(snap.people['sb-phone-a'].best, 260);
  assert.equal(snap.kickState.running, false);

  // 라운드 초기화는 연결을 유지한 채 기록만 비운다
  const reset = await (await coach('kick-reset')).json();
  assert.equal(reset.people['sb-phone-a'].hits, 0);
  assert.equal(Object.keys(reset.people).length, 2);

  // 참가자 초기화: 옛 QR·재접속·새 ID 차단, 새 QR만 입장
  const cleared = await (await coach('participants-reset')).json();
  assert.deepEqual(cleared.people, {});
  assert.notEqual(cleared.joinToken, session.joinToken);
  assert.equal((await post(prefix + 'join', { id: 'sb-phone-a', joinToken: session.joinToken })).status, 403);
  assert.equal((await post(prefix + 'join', { id: 'brand-new', joinToken: session.joinToken })).status, 403);
  const fresh = await post(prefix + 'join', { id: 'sb-phone-a', joinToken: cleared.joinToken });
  assert.equal(fresh.status, 200, 'new QR lets the same phone back in');
});
