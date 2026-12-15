const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const root = path.join(__dirname, '..');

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

test('참가자 초기화 후에는 옛 QR·재접속으로 못 들어오고 새 QR로만 들어온다', async t => {
  const base = await startServer(t);
  const post = (url, body = {}, headers = {}) => fetch(base + url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  const session = await (await post('/api/session')).json();
  assert.equal(typeof session.joinToken, 'string');
  const prefix = `/api/session/${session.code}/`;
  const coach = (action, body = {}) => post(prefix + action, body, { 'X-Coach-Token': session.coachToken });
  await coach('kick-sync', { teamCount: 4 });

  // QR 없이(토큰 없이) 접속 불가
  assert.equal((await post(prefix + 'join', { id: 'no-qr' })).status, 403);

  const a = await (await post(prefix + 'join', { id: 'phone-a', joinToken: session.joinToken })).json();
  assert.equal(a.person.team, 1);

  // 일반 끊김(나가기/터치 실수) 뒤 재접속: 같은 QR 토큰이면 다시 들어온다
  await post(prefix + 'leave', { id: 'phone-a' }, { 'X-Participant-Token': a.participantToken });
  const rejoined = await post(prefix + 'join', { id: 'phone-a', joinToken: session.joinToken });
  assert.equal(rejoined.status, 200, 'accidental exit reconnects with the current QR token');
  const a2 = await rejoined.json();

  // 선생님 참가자 초기화
  const cleared = await (await coach('participants-reset')).json();
  assert.deepEqual(cleared.people, {});
  assert.equal(typeof cleared.joinToken, 'string');
  assert.notEqual(cleared.joinToken, session.joinToken);

  // 옛 QR 재스캔·재접속 버튼·새 아이디 전부 차단
  assert.equal((await post(prefix + 'join', { id: 'phone-a', joinToken: session.joinToken })).status, 403);
  assert.equal((await post(prefix + 'join', { id: 'brand-new', joinToken: session.joinToken })).status, 403);
  assert.equal((await post(prefix + 'join', { id: 'brand-new' })).status, 403);
  assert.equal((await post(prefix + 'heartbeat', { id: 'phone-a' }, { 'X-Participant-Token': a2.participantToken })).status, 403);

  // 새 QR(새 토큰)로는 다시 참가 가능
  const fresh = await post(prefix + 'join', { id: 'phone-a', joinToken: cleared.joinToken });
  assert.equal(fresh.status, 200, 'new QR lets phones back in');
  assert.equal((await fresh.json()).person.team, 1);
});

test('선생님이 개별 종료한 폰은 같은 QR로도 다시 못 들어온다', async t => {
  const base = await startServer(t);
  const post = (url, body = {}, headers = {}) => fetch(base + url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  const session = await (await post('/api/session')).json();
  const prefix = `/api/session/${session.code}/`;
  const coach = (action, body = {}) => post(prefix + action, body, { 'X-Coach-Token': session.coachToken });
  await coach('kick-sync', { teamCount: 4 });
  const a = await (await post(prefix + 'join', { id: 'phone-a', joinToken: session.joinToken })).json();
  const b = await (await post(prefix + 'join', { id: 'phone-b', joinToken: session.joinToken })).json();
  assert.equal((await coach('kick-remove', { id: 'phone-a' })).status, 200);
  assert.equal((await post(prefix + 'join', { id: 'phone-a', joinToken: session.joinToken })).status, 403);
  // 다른 폰의 일반 재접속은 그대로 된다
  await post(prefix + 'leave', { id: 'phone-b' }, { 'X-Participant-Token': b.participantToken });
  assert.equal((await post(prefix + 'join', { id: 'phone-b', joinToken: session.joinToken })).status, 200);
  // 참가자 초기화로 새 QR이 열리면 개별 종료됐던 폰도 새 QR로 들어올 수 있다
  const cleared = await (await coach('participants-reset')).json();
  assert.equal((await post(prefix + 'join', { id: 'phone-a', joinToken: cleared.joinToken })).status, 200);
});

test('QR 주소에는 토큰이 실리고, 차단된 폰에는 재접속 버튼이 없다', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /function kickJoinUrl\(\)\{[^}]*'&jt='\+encodeURIComponent\(state\.coachJoinToken\)/s);
  assert.match(app, /state\.joinToken=params\.get\('jt'\)\|\|''/);
  assert.match(app, /joinToken:state\.joinToken/);
  assert.match(app, /join_closed:'사범님이 참가를 종료했어요\. 새 QR을 스캔해 주세요\.'/);
  assert.match(app, /noReconnect:\['join_closed','participant_reconnect_forbidden','session_not_found'\]\.includes\(error\.message\)/);
  assert.match(app, /const canReconnect = !state\.phoneNoReconnect && !!state\.joinCode/);
  assert.match(app, /if\(state\.phoneLeft \|\| state\.phoneNoReconnect \|\| state\.joinBusy\)return/);
  assert.match(app, /if\(x\.joinToken\)state\.coachJoinToken=x\.joinToken/);
  for (const file of ['power-battle.js', 'boss-raid.js', 'relay-race.js']) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(src, /ctx\.getKickJoinUrl\?\.\(\)/, file);
  }
  // 새 토큰은 방송 스냅샷에 실리지 않는다(폰이 읽을 수 있으면 차단이 뚫린다)
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.doesNotMatch(server, /function sessionSnapshot\(session, type = 'snapshot'\) \{\s*return \{[^}]*joinToken/s);
});
