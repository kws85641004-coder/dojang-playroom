const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function waitForHealth(baseUrl, child) {
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw new Error(`server exited with ${child.exitCode}`);
    try {
      const response = await fetch(`${baseUrl}/_app/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('server did not become ready');
}

test('session capabilities, reconnect persistence, date validation, and static allowlist', async t => {
  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      PORT: String(port),
      SPEC_ADMIN_PIN: 'test-pin',
      SPEC_SPREADSHEET_ID: 'mock-spreadsheet',
      GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'mock@example.test', private_key: 'mock-key' })
    },
    stdio: 'ignore'
  });
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  await waitForHealth(baseUrl, child);

  const rootPage = await fetch(`${baseUrl}/`);
  assert.equal(rootPage.status, 200);
  const html = await rootPage.text();
  assert.match(html, /도장|DOJANG/i);
  const localAssets = [...html.matchAll(/(?:href|src)="(\/[^"#?]+)(?:#[^"]*)?"/g)].map(match => match[1]);
  for (const asset of new Set(localAssets)) assert.equal((await fetch(`${baseUrl}${asset}`)).status, 200, `local asset should be served: ${asset}`);
  assert.equal((await fetch(`${baseUrl}/server.js`)).status, 404);
  assert.equal((await fetch(`${baseUrl}/qrcode.js`)).status, 200);

  const invalidDate = await fetch(`${baseUrl}/api/spec/attendance?date=2026-02-30`);
  assert.equal(invalidDate.status, 401);
  const login = await fetch(`${baseUrl}/api/spec/auth`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: 'test-pin' })
  });
  assert.equal(login.status, 200);
  const { token: specToken } = await login.json();
  const invalidAuthorizedDate = await fetch(`${baseUrl}/api/spec/attendance?date=2026-02-30`, { headers: { 'x-spec-session': specToken } });
  assert.equal(invalidAuthorizedDate.status, 400);
  const validDate = await fetch(`${baseUrl}/api/spec/attendance?date=2026-02-28`, { headers: { 'x-spec-session': specToken } });
  assert.equal(validDate.status, 502, 'valid date proceeds to the mocked Sheets integration and fails there');

  const created = await fetch(`${baseUrl}/api/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(created.status, 200);
  const session = await created.json();
  assert.match(session.code, /^[A-F0-9]{12}$/);
  assert.equal(typeof session.coachToken, 'string');
  assert.equal(Object.keys(session.refereeTokens).length, 10);
  const pathPrefix = `/api/session/${session.code}`;

  const anonymousControl = await fetch(`${baseUrl}${pathPrefix}/kick-sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ running: true }) });
  assert.equal(anonymousControl.status, 403);
  const coachHeaders = { 'Content-Type': 'application/json', 'X-Coach-Token': session.coachToken };
  const coachControl = await fetch(`${baseUrl}${pathPrefix}/kick-sync`, { method: 'POST', headers: coachHeaders, body: JSON.stringify({ running: true }) });
  assert.equal(coachControl.status, 200);

  const participantId = 'participant-test-1';
  const join = async (headers = {}) => fetch(`${baseUrl}${pathPrefix}/join`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ id: participantId, name: '테스트 참가자' })
  });
  const firstJoin = await join();
  assert.equal(firstJoin.status, 200);
  const participant = await firstJoin.json();
  assert.equal(participant.person.hits, 0);
  const scoreBody = JSON.stringify({ id: participantId, hits: 3, best: 7 });
  const blockedScore = await fetch(`${baseUrl}${pathPrefix}/kick`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: scoreBody });
  assert.equal(blockedScore.status, 403);
  const participantHeaders = { 'Content-Type': 'application/json', 'X-Participant-Token': participant.participantToken };
  const postedScore = await fetch(`${baseUrl}${pathPrefix}/kick`, { method: 'POST', headers: participantHeaders, body: scoreBody });
  assert.equal(postedScore.status, 200);
  const reconnect = await join({ 'X-Participant-Token': participant.participantToken });
  assert.equal(reconnect.status, 200);
  const recovered = await reconnect.json();
  assert.equal(recovered.person.hits, 3);
  assert.equal(recovered.person.best, 7);
  assert.equal(recovered.participantToken, participant.participantToken);
  assert.equal((await join({ 'X-Participant-Token': 'wrong-token' })).status, 403);

  const activateArena = await fetch(`${baseUrl}${pathPrefix}/arena-sync`, {
    method: 'POST', headers: coachHeaders, body: JSON.stringify({ court: 1, active: true })
  });
  assert.equal(activateArena.status, 200);
  const arenaBody = JSON.stringify({ court: 1, side: 'blue', delta: 2 });
  const noRefToken = await fetch(`${baseUrl}${pathPrefix}/arena-score`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: arenaBody });
  assert.equal(noRefToken.status, 403);
  const wrongRefToken = await fetch(`${baseUrl}${pathPrefix}/arena-score`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Referee-Token': session.refereeTokens[2] }, body: arenaBody
  });
  assert.equal(wrongRefToken.status, 403);
  const validRefToken = await fetch(`${baseUrl}${pathPrefix}/arena-score`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Referee-Token': session.refereeTokens[1] }, body: arenaBody
  });
  assert.equal(validRefToken.status, 200);
  assert.equal((await validRefToken.json()).arena.blueScore, 2);
});
