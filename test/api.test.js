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
  assert.equal((await fetch(`${baseUrl}/playroom.css?v=20261210-room6`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/app.js?v=20261210-room6`)).status, 200);
  assert.match(html, /data-room="classroom"/);
  assert.match(html, /추첨·조편성/);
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
  for (const privatePath of ['/face-profiles.js', '/.face-private/profiles.enc', '/profiles.enc']) {
    assert.equal((await fetch(`${baseUrl}${privatePath}`)).status, 404, `biometric storage must never be a public static asset: ${privatePath}`);
  }
  assert.equal((await fetch(`${baseUrl}/api/face/profiles`)).status, 401, 'face vectors require an authenticated kiosk session');
  assert.equal((await fetch(`${baseUrl}/api/spec/face-profiles`)).status, 401, 'gallery metadata requires an authenticated coach session');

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
    body: JSON.stringify({ id: participantId, name: '테스트 참가자', joinToken: session.joinToken })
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
  let lostAppendResponse = false;
  let delayedAppend = null;
  let appendCalls = 0;
  const dayHeader = Array(33).fill('');
  dayHeader[1] = '성명';
  for (let day = 1; day <= 31; day++) dayHeader[day + 1] = String(day);
  const koreaTime = '2026-02-08T05:00:00Z';
  const koreaDay = 8;
  const attendanceRow = name => {
    const row = Array(33).fill('');
    row[1] = name;
    row[koreaDay + 1] = attendance[name];
    return row;
  };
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
        attendanceRow('홍길동'), attendanceRow('김하나'), attendanceRow('시험학생'), attendanceRow('같은이름'), attendanceRow('같은이름')
      ] });
      return send(200, { values: [] });
    }
    if (url.pathname.includes('/values/') && url.pathname.includes(':append') && req.method === 'POST') {
      appendCalls += 1;
      await new Promise(resolve => setTimeout(resolve, 30));
      if (body.values?.[0]?.[2] === '시험학생') {
        delayedAppend = body.values[0];
        return req.socket.destroy();
      }
      queueRows.push(...(body.values || []));
      if (body.values?.[0]?.[2] === '김하나' && !lostAppendResponse) {
        lostAppendResponse = true;
        return req.socket.destroy();
      }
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
      DOJANG_TEST_NOW: koreaTime,
      GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'mock@example.test', private_key: privateKey, token_uri: `http://127.0.0.1:${mockPort}/token` })
    }, stdio: ['ignore', 'ignore', 'inherit']
  });
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  await waitForHealth(baseUrl, child);
  const login = await fetch(`${baseUrl}/api/spec/auth`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: 'test-pin', scope: 'face-kiosk' }) });
  const kioskToken = (await login.json()).token;
  const kioskHeaders = { 'Content-Type': 'application/json', 'x-spec-session': kioskToken };
  const arrive = async (studentName, date) => {
    const res = await fetch(`${baseUrl}/api/face/arrival`, { method: 'POST', headers: kioskHeaders, body: JSON.stringify({ studentName, date }) });
    return { status: res.status, body: await res.json() };
  };
  const simultaneous = await Promise.all([arrive('홍길동'), arrive('홍길동')]);
  assert.deepEqual(simultaneous.map(res => res.status).sort(), [200, 201]);
  const arrival = simultaneous.find(res => res.status === 201).body;
  assert.equal(arrival.status, 'waiting');
  assert.equal(simultaneous.find(res => res.status === 200).body.id, arrival.id);
  assert.equal((await arrive('홍길동')).body.duplicate, true);
  assert.equal(queueRows.length, 1);
  assert.equal(appendCalls, 1);
  const secondArrivalResponse = await arrive('김하나');
  const secondArrival = secondArrivalResponse.body;
  assert.equal(secondArrivalResponse.status, 201);
  assert.equal(lostAppendResponse, true);
  const retried = await arrive('김하나');
  assert.equal(retried.status, 200);
  assert.equal(retried.body.id, secondArrival.id);
  assert.equal(retried.body.arrivedAt, secondArrival.arrivedAt);
  assert.equal(queueRows.length, 2);
  assert.equal(appendCalls, 2);
  assert.equal((await arrive('김하나', '2020-01-01')).status, 400);

  const coachLogin = await fetch(`${baseUrl}/api/spec/auth`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: 'test-pin' }) });
  const coachToken = (await coachLogin.json()).token;
  const coachHeaders = { 'Content-Type': 'application/json', 'x-spec-session': coachToken };
  const arrivalDate = queueRows[0][1];
  const assign = await fetch(`${baseUrl}/api/spec/face-queue/assign`, {
    method: 'POST', headers: coachHeaders,
    body: JSON.stringify({ date: arrivalDate, ids: [arrival.id, secondArrival.id], mark: '3' })
  });
  assert.equal(assign.status, 200, await assign.text());
  assert.equal(attendance['홍길동'], '3');
  assert.equal(attendance['김하나'], '3');
  assert.equal(queueRows[0][4], 'assigned');
  assert.equal(queueRows[0][5], '3');
  const queueResponse = await fetch(`${baseUrl}/api/spec/face-queue?date=${arrivalDate}`, { headers: coachHeaders });
  const listed = await queueResponse.json();
  assert.equal(listed.entries[0].status, 'assigned');
  assert.equal(listed.entries[0].mark, '3');
  assert.equal(listed.entries[1].status, 'assigned');
  assert.equal(listed.entries[1].mark, '3');
  assert.equal((await arrive('홍길동')).body.mark, '3');
  assert.equal(appendCalls, 2);
  assert.equal((await arrive('같은이름')).status, 400);
  assert.equal((await arrive('시험학생')).status, 503);
  assert.equal((await arrive('시험학생')).status, 503);
  assert.equal(appendCalls, 3, 'an uncertain append must not be repeated while the row is not yet visible');
  queueRows.push(delayedAppend);
  assert.equal((await arrive('시험학생')).body.id, delayedAppend[0]);
  assert.equal(appendCalls, 3);
});


test('kick slots, 500-point cap, authenticated recovery/leave, score reset and participant invalidation', async t => {
  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port), NODE_ENV: 'test' }, stdio: 'ignore'
  });
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  await waitForHealth(baseUrl, child);
  const created = await fetch(`${baseUrl}/api/session`, { method: 'POST', body: '{}' });
  const session = await created.json();
  const prefix = `${baseUrl}/api/session/${session.code}`;
  const post = (action, body = {}, token = '', scope = 'Participant') => fetch(`${prefix}/${action}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { [`X-${scope}-Token`]: token } : {}) },
    body: JSON.stringify(action === 'join' && !('joinToken' in body) ? { joinToken: session.joinToken, ...body } : body)
  });
  const coach = (action, body = {}) => post(action, body, session.coachToken, 'Coach');
  assert.equal((await post('participants-reset')).status, 403);
  const configured = await coach('kick-sync', { teamCount: 4, threshold: 1, cooldown: 100, powerScale: 0.01, running: true });
  const cfg = (await configured.json()).kickState;
  assert.equal(cfg.threshold, 1);
  assert.equal(cfg.powerScale, 0.01);
  assert.equal(cfg.cooldown, 100);
  assert.equal(cfg.teamCount, 4);
  assert.equal((await post('join', { id: '__proto__' })).status, 403, 'reserved object keys must not create participants');
  assert.equal((await post('join', { id: 'out-of-range', team: 11 })).status, 400);

  const a = await (await post('join', { id: 'slot-a', name: 'ignored-name' })).json();
  const b = await (await post('join', { id: 'slot-b' })).json();
  const d = await (await post('join', { id: 'slot-d', team: 4 })).json();
  const c = await (await post('join', { id: 'slot-c' })).json();
  assert.deepEqual([a.person.team, b.person.team, c.person.team, d.person.team], [1, 2, 3, 4]);
  assert.equal(a.person.name, '1팀', 'names come from the team slot, not participant input');
  assert.equal((await post('join', { id: 'full' })).status, 409);
  assert.equal((await post('join', { id: 'occupied', team: 2 })).status, 409);
  assert.equal((await post('join', { id: 'slot-a' })).status, 403);
  assert.equal((await post('kick', { id: 'slot-a', hits: 9, best: 400 }, b.participantToken)).status, 403);
  assert.equal((await post('heartbeat', { id: 'slot-a' }, b.participantToken)).status, 403);
  assert.equal((await post('leave', { id: 'slot-a' }, b.participantToken)).status, 403);
  assert.equal((await post('leave', { id: 'slot-a', participantToken: 'wrong' })).status, 403);

  const score = await post('kick', { id: 'slot-a', hits: 12, best: 900, power: 800, roundId: cfg.roundId }, a.participantToken);
  const scored = (await score.json()).person;
  assert.equal(scored.best, 500);
  assert.equal(scored.power, 500);
  await post('kick', { id: 'slot-a', hits: 5, best: 30, power: 20, roundId: cfg.roundId }, a.participantToken);
  const recovered = await (await post('join', { id: 'slot-a', team: 3 }, a.participantToken)).json();
  assert.equal(recovered.person.hits, 12, 'older retries cannot lower the hit count');
  assert.equal(recovered.person.best, 500);
  assert.equal(recovered.person.team, 1, 'reconnect cannot move to a different team');
  assert.equal(recovered.participantToken, a.participantToken);
  const heartbeat = await post('heartbeat', { id: 'slot-a' }, a.participantToken);
  assert.equal(heartbeat.status, 200);

  const streamController = new AbortController();
  t.after(() => streamController.abort());
  const stream = await fetch(`${prefix}/events`, { signal: streamController.signal });
  assert.equal(stream.headers.get('content-type'), 'text/event-stream');
  assert.equal(stream.headers.get('x-accel-buffering'), 'no');
  const reader = stream.body.getReader();
  let buffer = '';
  const nextEvent = async () => {
    for (;;) {
      const end = buffer.indexOf('\n\n');
      if (end >= 0) {
        const block = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        const data = block.match(/^data: (.*)$/m);
        if (data && !block.startsWith('event: heartbeat')) return JSON.parse(data[1]);
      } else {
        const chunk = await reader.read();
        if (chunk.done) throw new Error('SSE closed unexpectedly');
        buffer += Buffer.from(chunk.value).toString();
      }
    }
  };
  const snapshot = await nextEvent();
  assert.equal(snapshot.people['slot-a'].hits, 12, 'new SSE connections receive the current scores');
  assert.equal(Object.keys(snapshot.people).length, 4);
  assert.ok(!JSON.stringify(snapshot).includes(a.participantToken), 'SSE never exposes participant capabilities');
  assert.ok(!JSON.stringify(snapshot).includes(session.coachToken), 'SSE never exposes coach capabilities');

  const shrunk = await (await coach('kick-sync', { teamCount: 1 })).json();
  assert.equal(shrunk.kickState.teamCount, 4, 'occupied high-numbered slots cannot be hidden');
  const leave = await post('leave', { id: 'slot-b', participantToken: b.participantToken });
  assert.equal(leave.status, 200, 'beacon body capability can revoke only its own participant');
  const replacement = await (await post('join', { id: 'replacement' })).json();
  assert.equal(replacement.person.team, 2, 'new arrival fills the smallest hole');
  assert.equal((await post('join', { id: 'slot-b' }, b.participantToken)).status, 403, 'a revoked token cannot recreate its participant');
  assert.equal((await post('heartbeat', { id: 'slot-b' }, b.participantToken)).status, 403);

  const reset = await (await coach('kick-reset')).json();
  assert.equal(Object.keys(reset.people).length, 4, 'round reset preserves all participants');
  assert.equal(reset.people['slot-a'].team, 1);
  assert.equal(reset.people['slot-d'].team, 4);
  assert.equal(reset.people['slot-a'].hits, 0);
  assert.equal(reset.people['slot-a'].best, 0);
  assert.equal(reset.people['slot-a'].power, 0);
  assert.equal(reset.kickState.running, false);
  assert.equal(reset.kickState.roundId, cfg.roundId + 1);
  assert.equal((await post('kick', { id: 'slot-a', hits: 12, best: 500, roundId: cfg.roundId }, a.participantToken)).status, 409, 'old in-flight scores cannot resurrect a previous round');
  assert.equal((await post('kick', { id: 'slot-a', hits: 12, best: 500 }, a.participantToken)).status, 409, 'unversioned old clients cannot undo a reset');
  const afterReset = await (await post('join', { id: 'slot-a' }, a.participantToken)).json();
  assert.equal(afterReset.participantToken, a.participantToken);
  assert.equal(afterReset.person.hits, 0);
  await coach('kick-sync', { running: true });
  assert.equal((await post('kick', { id: 'slot-a', hits: 2, best: 310, power: 180, roundId: reset.kickState.roundId }, a.participantToken)).status, 200);
  await coach('kick-sync', { running: false });
  assert.equal((await post('kick', { id: 'slot-a', hits: 3, best: 310, power: 150, roundId: reset.kickState.roundId }, a.participantToken)).status, 200, 'same-round offline delivery is retained after the clock stops');

  const cleared = await coach('participants-reset');
  assert.equal(cleared.status, 200);
  const clearedBody = await cleared.json();
  assert.deepEqual(clearedBody.people, {});
  assert.equal(typeof clearedBody.joinToken, 'string');
  assert.notEqual(clearedBody.joinToken, session.joinToken, 'participants-reset rotates the QR join token');
  let notice;
  do { notice = await nextEvent(); } while (notice.type !== 'participants-reset');
  assert.deepEqual(notice.people, {}, 'connected phones receive an explicit participant-reset notice');
  assert.equal((await post('heartbeat', { id: 'slot-a' }, a.participantToken)).status, 403);
  assert.equal((await post('leave', { id: 'slot-a' }, a.participantToken)).status, 403);
  assert.equal((await post('kick', { id: 'slot-a', hits: 99 }, a.participantToken)).status, 404);
  assert.equal((await post('join', { id: 'slot-a' }, a.participantToken)).status, 403);
  assert.equal((await post('join', { id: 'fresh' })).status, 403, 'old QR token cannot rejoin after participants-reset');
  assert.equal((await post('join', { id: 'fresh', joinToken: '' })).status, 403, 'missing QR token cannot join');
  const fresh = await (await post('join', { id: 'fresh', joinToken: clearedBody.joinToken })).json();
  assert.equal(fresh.person.team, 1);
  assert.notEqual(fresh.participantToken, a.participantToken);
  assert.equal((await post('referee-connect', { court: 1 }, session.refereeTokens[2], 'Referee')).status, 403);
  assert.equal((await post('referee-connect', { court: 1 }, session.refereeTokens[1], 'Referee')).status, 200);
});

test('abandoned phone lease frees its slot without an unload event', async t => {
  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port), NODE_ENV: 'test', PARTICIPANT_LEASE_MS: '500' }, stdio: 'ignore'
  });
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  await waitForHealth(baseUrl, child);
  const session = await (await fetch(`${baseUrl}/api/session`, { method: 'POST', body: '{}' })).json();
  const prefix = `${baseUrl}/api/session/${session.code}`;
  const join = (id, token) => fetch(`${prefix}/join`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Participant-Token': token } : {}) }, body: JSON.stringify({ id, joinToken: session.joinToken }) });
  const old = await (await join('lost-phone')).json();
  await new Promise(resolve => setTimeout(resolve, 1300));
  assert.equal((await join('lost-phone', old.participantToken)).status, 403);
  const newcomer = await (await join('new-phone')).json();
  assert.equal(newcomer.person.team, 1);
});


test('motion peaks count once, use the actual peak, re-arm for fast kicks and remove resting gravity', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const motionCode = source.slice(source.indexOf('function onMotion(e){'), source.lastIndexOf('boot();'));
  let now = 1000;
  const timers = new Map();
  let timerId = 0;
  const state = {
    kickBoard: { running: true }, kickCfg: { threshold: 18, cooldown: 100, powerScale: 1 },
    joined: true, measured: true, roundId: 1, lastHit: 0, hits: 0, best: 0, joinMode: 'solo'
  };
  const context = vm.createContext({
    state, Date: { now: () => now }, document: { visibilityState: 'visible' },
    window: { removeEventListener() {} }, paintPhoneScores() {}, flushPendingScore() {},
    setTimeout: fn => { timers.set(++timerId, fn); return timerId; }, clearTimeout: id => timers.delete(id)
  });
  vm.runInContext(motionCode, context);
  const sample = magnitude => context.recordPeak(magnitude);
  sample(20); sample(90); sample(5);
  assert.equal(state.hits, 1);
  assert.equal(state.lastPower, 172, 'power uses the peak, not the threshold crossing');
  sample(80); sample(5);
  assert.equal(state.hits, 1, 'a second crossing inside the debounce window is ignored');
  now += 150;
  sample(70); sample(3);
  assert.equal(state.hits, 2, 'a distinct kick can count once the configured cooldown has elapsed');
  now += 150;
  sample(1000);
  for (const fn of [...timers.values()]) fn();
  assert.equal(state.hits, 3);
  assert.equal(state.best, 500);
  now += 1000;
  sample(900); sample(1000);
  assert.equal(state.hits, 3, 'sustained vibration cannot repeat without returning below the release threshold');
  sample(0); now += 150; state.kickCfg.powerScale = 0.01;
  sample(100); sample(0);
  assert.equal(state.lastPower, 2, 'small power multipliers remain usable');
  const beforeRest = state.hits;
  context.resetMotionPeak();
  for (let i = 0; i < 100; i++) {
    now += 16;
    context.onMotion({ acceleration: null, accelerationIncludingGravity: { x: 0, y: 0, z: 9.81 }, interval: 16 });
  }
  assert.equal(state.hits, beforeRest, 'a stationary phone with only gravity data must not count');
  state.kickBoard.running = false;
  sample(1000); sample(0);
  assert.equal(state.hits, beforeRest, 'paused rounds do not count');
});


test('phone wake lock re-acquires after visibility return, releases on leave, and explains unsupported browsers', async () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const wakeCode = source.slice(source.indexOf('const screenWake='), source.indexOf('function paintPhoneScores(){'));
  let requests = 0;
  let releases = 0;
  const label = { textContent: '' };
  const state = { joined: true, phoneEnded: false, joinMode: 'kick' };
  const document = { visibilityState: 'visible', querySelectorAll: () => [label] };
  const navigator = { wakeLock: { request: async kind => {
    assert.equal(kind, 'screen'); requests++;
    return { release: async () => { releases++; }, addEventListener() {} };
  } } };
  const context = vm.createContext({ state, document, navigator, window: { DojangPhoneOrientation: null }, location: { pathname: '/join' } });
  vm.runInContext(wakeCode, context);
  await context.refreshScreenWakeLock();
  assert.equal(requests, 1);
  assert.equal(label.textContent, '화면 켜짐 유지 중');
  await context.refreshScreenWakeLock();
  assert.equal(requests, 1, 'an active lock is not requested twice');
  document.visibilityState = 'hidden';
  await context.refreshScreenWakeLock();
  assert.equal(releases, 1);
  document.visibilityState = 'visible';
  await context.refreshScreenWakeLock();
  assert.equal(requests, 2, 'returning to a visible screen acquires a fresh lock');
  state.phoneEnded = true;
  await context.refreshScreenWakeLock();
  assert.equal(releases, 2);
  state.phoneEnded = false;
  navigator.wakeLock = undefined;
  await context.refreshScreenWakeLock();
  assert.match(label.textContent, /미지원.*자동 잠금/);
});
