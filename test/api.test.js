const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');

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
  const localAssets = [...html.matchAll(/(?:href|src)="(\/[^"#?]+)(?:[?#][^"]*)?"/g)].map(match => match[1]);
  for (const asset of new Set(localAssets)) assert.equal((await fetch(`${baseUrl}${asset}`)).status, 200, `local asset should be served: ${asset}`);
  assert.equal((await fetch(`${baseUrl}/playroom.css?v=20261209-room3`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/app.js?v=20261209-room3`)).status, 200);
  assert.match(html, /data-room="classroom"/);
  assert.match(html, /추첨·조 편성/);
  for (const removed of ['monday-activities.js', 'monday-studio.js', 'dodgeplus.js', 'dodge-pack.js', 'reference-theme.css', 'classroom-reference.css']) {
    assert.equal((await fetch(`${baseUrl}/${removed}`)).status, 404, `removed duplicate must not be served: ${removed}`);
    assert.ok(!localAssets.includes(`/${removed}`), `removed duplicate must not be linked: ${removed}`);
  }
  assert.equal((await fetch(`${baseUrl}/server.js`)).status, 404);
  assert.equal((await fetch(`${baseUrl}/qrcode.js`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/face-kiosk`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/face-kiosk.js`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/face-kiosk.css`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/models/mobilefacenet.onnx`)).status, 200);

  const invalidDate = await fetch(`${baseUrl}/api/spec/attendance?date=2026-02-30`);
  assert.equal(invalidDate.status, 401);
  const login = await fetch(`${baseUrl}/api/spec/auth`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: 'test-pin' })
  });
  assert.equal(login.status, 200);
  const { token: specToken } = await login.json();
  const coachCannotUseFaceArrival = await fetch(`${baseUrl}/api/face/arrival`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-spec-session': specToken }, body: JSON.stringify({ studentName: '홍길동' })
  });
  assert.equal(coachCannotUseFaceArrival.status, 401, 'coach sessions cannot call kiosk arrival API');
  const kioskLogin = await fetch(`${baseUrl}/api/spec/auth`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: 'test-pin', scope: 'face-kiosk' })
  });
  assert.equal(kioskLogin.status, 200);
  const { token: kioskToken, scope: kioskScope } = await kioskLogin.json();
  assert.equal(kioskScope, 'face-kiosk');
  const kioskCannotReadCoachAttendance = await fetch(`${baseUrl}/api/spec/face-queue?date=2026-02-28`, { headers: { 'x-spec-session': kioskToken } });
  assert.equal(kioskCannotReadCoachAttendance.status, 401, 'kiosk sessions cannot read coach queue APIs');
  const emptyFaceArrival = await fetch(`${baseUrl}/api/face/arrival`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-spec-session': kioskToken }, body: JSON.stringify({ studentName: '' })
  });
  assert.equal(emptyFaceArrival.status, 400, 'empty names are rejected before touching Sheets');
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
  const clearedArena = await fetch(`${baseUrl}${pathPrefix}/arena-sync`, {
    method:'POST',headers:coachHeaders,body:JSON.stringify({court:1,blueScore:0,redScore:0})
  });
  assert.equal(clearedArena.status,200);
  const cleared=(await clearedArena.json()).arenas[1];
  assert.equal(cleared.blueScore,0,'reset must persist a literal zero, not ignore it');
  assert.equal(cleared.redScore,0);
});

test('face kiosk arrivals are deduplicated and coach batch assignment updates attendance and queue', async t => {
  const mockPort = await freePort();
  const keyPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const privateKey = keyPair.privateKey.export({ type: 'pkcs8', format: 'pem' });
  const queueRows = [];
  const attendance = { '홍길동': '', '김하나': '' };
  const dayHeader = Array(30).fill('');
  dayHeader[1] = '성명';
  for (let day = 1; day <= 28; day++) dayHeader[day + 1] = String(day);
  const mockSheets = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    let body = {};
    try { if (chunks.length) body = JSON.parse(Buffer.concat(chunks).toString()); } catch {}
    const url = new URL(req.url, `http://127.0.0.1:${mockPort}`);
    const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };
    if (url.pathname === '/token') return send(200, { access_token: 'mock-access', expires_in: 3600 });
    if (url.pathname === '/v4/spreadsheets/mock' && req.method === 'GET') return send(200, { sheets: [
      { properties: { sheetId: 0, title: '2월' } }, { properties: { sheetId: 1, title: '얼굴출석대기' } }
    ] });
    if (url.pathname.includes('/values/') && req.method === 'GET') {
      const range = decodeURIComponent(url.pathname.split('/values/')[1] || '');
      if (range.includes('A1:G1')) return send(200, { values: [['ID','날짜','이름','도착시각','상태','타임','수정일']] });
      if (range.includes('A2:G')) return send(200, { values: queueRows });
      if (range.includes('A4:B')) return send(200, { values: [['1','홍길동'], ['2','김하나']] });
      if (range.includes('A3:AZ')) return send(200, { values: [dayHeader,
        ['', '홍길동', ...Array(27).fill(''), attendance['홍길동']], ['', '김하나', ...Array(27).fill(''), attendance['김하나']]
      ] });
      return send(200, { values: [] });
    }
    if (url.pathname.includes('/values/') && url.pathname.includes(':append') && req.method === 'POST') {
      queueRows.push(...(body.values || []));
      return send(200, { updates: { updatedRows: body.values?.length || 0 } });
    }
    if (url.pathname.endsWith(':batchUpdate') && req.method === 'POST') {
      for (const request of body.requests || []) {
        const update = request.updateCells;
        if (!update) continue;
        if (update.range.sheetId === 0) {
          const studentName = update.range.startRowIndex === 3 ? '홍길동' : '김하나';
          attendance[studentName] = update.rows[0].values[0].userEnteredValue.stringValue;
        } else if (update.range.sheetId === 1) {
          const row = queueRows[update.range.startRowIndex - 1];
          const values = update.rows[0].values;
          row[4] = values[0].userEnteredValue.stringValue;
          row[5] = values[1].userEnteredValue.stringValue;
          row[6] = values[2].userEnteredValue.stringValue;
        }
      }
      return send(200, { replies: (body.requests || []).map(() => ({})) });
    }
    return send(404, { error: `Unhandled mock route ${req.method} ${url.pathname}` });
  });
  await new Promise(resolve => mockSheets.listen(mockPort, '127.0.0.1', resolve));
  t.after(() => mockSheets.close());

  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    cwd: path.join(__dirname, '..'), env: {
      ...process.env, NODE_ENV: 'test', SHEETS_API_URL: `http://127.0.0.1:${mockPort}/v4/spreadsheets`, PORT: String(port), SPEC_ADMIN_PIN: 'test-pin', SPEC_SPREADSHEET_ID: 'mock',
      GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'mock@example.test', private_key: privateKey, token_uri: `http://127.0.0.1:${mockPort}/token` })
    }, stdio: ['ignore', 'ignore', 'inherit']
  });
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  await waitForHealth(baseUrl, child);
  const login = await fetch(`${baseUrl}/api/spec/auth`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: 'test-pin', scope: 'face-kiosk' }) });
  const kioskToken = (await login.json()).token;
  const kioskHeaders = { 'Content-Type': 'application/json', 'x-spec-session': kioskToken };
  const firstArrival = await fetch(`${baseUrl}/api/face/arrival`, { method: 'POST', headers: kioskHeaders, body: JSON.stringify({ studentName: '홍길동' }) });
  const arrival = await firstArrival.json();
  assert.equal(firstArrival.status, 201, JSON.stringify(arrival));
  assert.equal(arrival.status, 'waiting');
  const duplicateArrival = await fetch(`${baseUrl}/api/face/arrival`, { method: 'POST', headers: kioskHeaders, body: JSON.stringify({ studentName: '홍길동' }) });
  assert.equal((await duplicateArrival.json()).duplicate, true);
  assert.equal(queueRows.length, 1);
  const secondArrivalResponse = await fetch(`${baseUrl}/api/face/arrival`, { method: 'POST', headers: kioskHeaders, body: JSON.stringify({ studentName: '김하나' }) });
  const secondArrival = await secondArrivalResponse.json();
  assert.equal(secondArrivalResponse.status, 201);
  assert.equal(queueRows.length, 2);

  const coachLogin = await fetch(`${baseUrl}/api/spec/auth`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: 'test-pin' }) });
  const coachToken = (await coachLogin.json()).token;
  const coachHeaders = { 'Content-Type': 'application/json', 'x-spec-session': coachToken };
  const assign = await fetch(`${baseUrl}/api/spec/face-queue/assign`, {
    method: 'POST', headers: coachHeaders,
    body: JSON.stringify({ date: new Date().toISOString().slice(0, 10), ids: [arrival.id, secondArrival.id], mark: '3' })
  });
  assert.equal(assign.status, 200, await assign.text());
  assert.equal(attendance['홍길동'], '3');
  assert.equal(attendance['김하나'], '3');
  assert.equal(queueRows[0][4], 'assigned');
  assert.equal(queueRows[0][5], '3');
  const queueResponse = await fetch(`${baseUrl}/api/spec/face-queue?date=${new Date().toISOString().slice(0, 10)}`, { headers: coachHeaders });
  const listed = await queueResponse.json();
  assert.equal(listed.entries[0].status, 'assigned');
  assert.equal(listed.entries[0].mark, '3');
  assert.equal(listed.entries[1].status, 'assigned');
  assert.equal(listed.entries[1].mark, '3');
});
