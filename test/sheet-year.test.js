const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const BEFORE = '2026-12-31T14:59:59Z'; // 2026-12-31 23:59:59 in Korea.
const AFTER = '2026-12-31T15:00:00Z'; // 2027-01-01 00:00:00 in Korea.
const SPEC_HEADERS = ['ID', '날짜', '이름', '구분', '행사·심사명', '결과/급수', '메모', '수정일'];
const QUEUE_HEADERS = ['ID', '날짜', '이름', '도착시각', '상태', '타임', '수정일'];
const OLD_ID = '11111111-1111-4111-8111-111111111111';
const CURRENT_ID = '22222222-2222-4222-8222-222222222222';
const recordInput = date => ({ date, studentName: '홍길동', kind: '스펙', title: '연도 연결 테스트', result: '완료', memo: '보존할 메모' });
const recordRow = (id, date) => [id, date, '홍길동', '스펙', '원본 기록', '완료', '원본 메모', `${date}T01:00:00Z`];
const listen = server => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => resolve(server.address().port));
});

function fileState({ records = [], specTab = true, queueTab = true } = {}) {
  const tabs = Array.from({ length: 12 }, (_, i) => ({ properties: { sheetId: i + 1, title: `${i + 1}월` } }));
  if (specTab) tabs.push({ properties: { sheetId: 20, title: '스펙쌓기' } });
  if (queueTab) tabs.push({ properties: { sheetId: 21, title: '얼굴출석대기' } });
  return { records: records.map(row => [...row]), queue: [], fitness: [], tabs, marks: new Map(), headers: new Map([
    ...(specTab ? [['스펙쌓기', SPEC_HEADERS]] : []), ...(queueTab ? [['얼굴출석대기', QUEUE_HEADERS]] : [])
  ]) };
}

async function fixture(t, { now = AFTER, env = {}, files = {} } = {}) {
  const calls = [];
  const states = new Map(Object.entries(files).map(([id, options]) => [id, fileState(options)]));
  const keys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const mock = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw.startsWith('{') ? JSON.parse(raw) : {};
    const url = new URL(req.url, 'http://localhost');
    const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };
    if (url.pathname === '/token') return send(200, { access_token: 'mock-only-token', expires_in: 3600 });
    const match = url.pathname.match(/^\/v4\/spreadsheets\/([^/:]+)(.*)$/);
    const id = match && decodeURIComponent(match[1]);
    const suffix = match && decodeURIComponent(match[2]);
    calls.push({ id, method: req.method, suffix, body });
    const state = states.get(id);
    if (!state) return send(404, { error: { message: `Unexpected mock file: ${id}` } });
    if (!suffix && req.method === 'GET') return send(200, { sheets: state.tabs });
    if (suffix === ':batchUpdate' && req.method === 'POST') {
      const replies = (body.requests || []).map(request => {
        if (request.addSheet) {
          const properties = { sheetId: 30 + state.tabs.length, title: request.addSheet.properties.title };
          state.tabs.push({ properties });
          return { addSheet: { properties } };
        }
        if (request.updateCells) {
          const update = request.updateCells;
          const tab = state.tabs.find(tab => tab.properties.sheetId === update.range.sheetId)?.properties.title;
          const values = update.rows[0].values.map(cell => cell.userEnteredValue?.stringValue || '');
          if (tab === '얼굴출석대기') state.queue[update.range.startRowIndex - 1].splice(4, values.length, ...values);
          else state.marks.set(`${tab}:${update.range.startColumnIndex - 1}`, values[0]);
        }
        return {};
      });
      return send(200, { replies });
    }
    if (suffix?.startsWith('/values/')) {
      const range = suffix.slice('/values/'.length).replace(/:append$/, '');
      const tab = range.split('!')[0].replace(/^'|'$/g, '');
      if (req.method === 'GET') {
        if (tab === '체력측정' && range.endsWith('A1:L')) return send(200, { values: [state.headers.get(tab), ...state.fitness] });
        if (range.endsWith('A2:H')) return send(200, { values: state.records });
        if (range.endsWith('A2:G')) return send(200, { values: state.queue });
        if (/A1:[A-Z]+1$/.test(range)) return send(200, { values: state.headers.has(tab) ? [state.headers.get(tab)] : [] });
        if (range.endsWith('A4:B')) return send(200, { values: [['1', '홍길동']] });
        if (range.endsWith('A3:AZ')) {
          const header = ['', '성명', ...Array.from({ length: 31 }, (_, i) => String(i + 1))];
          const row = ['', '홍길동', ...Array.from({ length: 31 }, (_, i) => state.marks.get(`${tab}:${i + 1}`) || '')];
          return send(200, { values: [header, row] });
        }
      }
      if (req.method === 'POST' && suffix.endsWith(':append')) {
        const rows = tab === '얼굴출석대기' ? state.queue : tab === '체력측정' ? state.fitness : state.records;
        rows.push(...body.values.map(row => [...row]));
        return send(200, { updates: { updatedRows: body.values.length } });
      }
      if (req.method === 'PUT') {
        if (/A1:[A-Z]+1$/.test(range)) state.headers.set(tab, body.values[0]);
        else {
          const cell = range.split('!')[1].match(/^([A-Z]+)4$/);
          if (cell) {
            let column = 0;
            for (const char of cell[1]) column = column * 26 + char.charCodeAt(0) - 64;
            state.marks.set(`${tab}:${column - 2}`, body.values[0][0]);
          }
        }
        return send(200, { updatedCells: 1 });
      }
    }
    return send(404, { error: { message: `Unhandled mock request: ${req.method} ${suffix}` } });
  });
  const mockPort = await listen(mock);
  t.after(() => { mock.closeAllConnections(); mock.close(); });
  const reservation = http.createServer();
  const port = await listen(reservation);
  await new Promise(resolve => reservation.close(resolve));
  const childEnv = { ...process.env };
  // Never inherit credentials, annual connections, or clock settings from the runner.
  for (const key of Object.keys(childEnv)) {
    if (/^SPEC_SPREADSHEET_ID(?:_\d+)?$/.test(key) || /^GOOGLE_SERVICE_ACCOUNT_/.test(key) || key === 'DOJANG_TEST_NOW') delete childEnv[key];
  }
  Object.assign(childEnv, {
    NODE_ENV: 'test', PORT: String(port), SPEC_ADMIN_PIN: 'sheet-year-pin', DOJANG_TEST_NOW: now,
    SHEETS_API_URL: `http://127.0.0.1:${mockPort}/v4/spreadsheets`,
    GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'mock@example.test', private_key: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: `http://127.0.0.1:${mockPort}/token` }),
    ...env
  });
  // Reject all non-loopback fetches even if a server regression ignores the mock API URL.
  const bootstrap = `const originalFetch = globalThis.fetch; globalThis.fetch = (input, options) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (url.hostname !== '127.0.0.1') throw new Error('Live network access forbidden by sheet-year tests');
    return originalFetch(input, options);
  }; require(${JSON.stringify(path.join(ROOT, 'server.js'))});`;
  const child = spawn(process.execPath, ['-e', bootstrap], { cwd: ROOT, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill('SIGTERM');
      await exited;
    }
  });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`Server exited: ${output}`);
    try { if ((await fetch(`${base}/_app/health`)).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.ok(ready, `Server should start: ${output}`);
  async function request(route, { method = 'GET', body, token } = {}) {
    const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(token ? { 'x-spec-session': token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json() };
  }
  async function login(scope = 'coach') {
    const response = await request('/api/spec/auth', { method: 'POST', body: { pin: 'sheet-year-pin', scope } });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.ok(response.body.token);
    return response.body.token;
  }
  return { calls, states, request, login };
}

function assertStatus(response, year, connected) {
  assert.equal(response.status, 200);
  assert.equal(response.body.configured, true, 'coach authentication remains configured independently of this year');
  assert.equal(response.body.year, year);
  assert.equal(response.body.yearConnected, connected);
  assert.equal(response.body.annualFitness, year > 2026);
}
function assertOnlyFile(calls, id) {
  assert.ok(calls.length, 'the request must reach the mock Sheets server');
  assert.ok(calls.every(call => call.id === id), JSON.stringify(calls));
}
function assertBlocked(response, status = 503) {
  assert.equal(response.status, status, JSON.stringify(response.body));
  assert.equal(response.body.code, status === 503 ? 'SHEET_YEAR_NOT_READY' : 'SHEET_YEAR_READ_ONLY');
}

for (const [name, now, year, id, date, month] of [
  ['one second before Korea Jan 1', BEFORE, 2026, 'legacy-2026', '2026-12-31', '12월'],
  ['at Korea Jan 1 while UTC remains Dec 31', AFTER, 2027, 'explicit-2027', '2027-01-01', '1월']
]) {
  test(`annual routing ${name}: status, default roster, single and batch spec writes`, async t => {
    const f = await fixture(t, { now, env: { SPEC_SPREADSHEET_ID: 'legacy-2026', SPEC_SPREADSHEET_ID_2027: 'explicit-2027' }, files: { 'legacy-2026': {}, 'explicit-2027': {} } });
    assertStatus(await f.request('/api/spec/status'), year, true);
    const token = await f.login();
    assert.equal(f.calls.length, 0, 'status and auth should not access Sheets');
    const roster = await f.request('/api/spec/roster', { token });
    assert.equal(roster.status, 200, JSON.stringify(roster.body));
    assert.equal(roster.body.monthTab, month);
    assert.deepEqual(roster.body.names, ['홍길동']);
    assertOnlyFile(f.calls, id);
    f.calls.length = 0;
    const single = await f.request('/api/spec/records', { method: 'POST', token, body: recordInput(date) });
    assert.equal(single.status, 201, JSON.stringify(single.body));
    assertOnlyFile(f.calls, id);
    f.calls.length = 0;
    const batch = await f.request('/api/spec/records/batch', { method: 'POST', token, body: { batchId: `year_batch_${year}`, records: [recordInput(date)] } });
    assert.equal(batch.status, 200, JSON.stringify(batch.body));
    assert.equal(batch.body.created, 1);
    assertOnlyFile(f.calls, id);
    assert.equal(f.states.get(id).records.length, 2);
    assert.equal(f.states.get(year === 2026 ? 'explicit-2027' : 'legacy-2026').records.length, 0);
  });
}

test('an explicit 2027 connection works without the legacy environment variable', async t => {
  const f = await fixture(t, { env: { SPEC_SPREADSHEET_ID_2027: 'only-2027' }, files: { 'only-2027': {} } });
  assertStatus(await f.request('/api/spec/status'), 2027, true);
  const token = await f.login();
  const response = await f.request('/api/spec/records', { method: 'POST', token, body: recordInput('2027-01-01') });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  assertOnlyFile(f.calls, 'only-2027');
});

test('legacy is permanently 2026: a missing current connection fails closed but archive reads and auth work', async t => {
  const f = await fixture(t, { env: { SPEC_SPREADSHEET_ID: 'legacy-2026' }, files: { 'legacy-2026': { records: [recordRow(OLD_ID, '2026-12-31')] } } });
  assertStatus(await f.request('/api/spec/status'), 2027, false);
  const token = await f.login();
  const kiosk = await f.login('face-kiosk');
  for (const [route, options] of [
    ['/api/spec/roster', { token }],
    ['/api/spec/attendance?date=2027-01-01', { token }],
    ['/api/spec/records', { token, method: 'POST', body: recordInput('2026-12-31') }],
    ['/api/spec/records/batch', { token, method: 'POST', body: { batchId: 'missing_year_batch', records: [recordInput('2027-01-01')] } }],
    ['/api/spec/attendance', { token, method: 'POST', body: { date: '2027-01-01', studentName: '홍길동', mark: '3' } }],
    ['/api/spec/fitness', { token, method: 'POST', body: { action: 'add', date: '2027-01-01', name: '홍길동', event: '모아뛰기', duration: '30초', value: 25 } }],
    ['/api/face/arrival', { token: kiosk, method: 'POST', body: { studentName: '홍길동' } }]
  ]) {
    f.calls.length = 0;
    assertBlocked(await f.request(route, options));
    assert.equal(f.calls.length, 0, `${route} must not fall back to the 2026 file`);
  }
  const archive = await f.request('/api/spec/records', { token });
  assert.equal(archive.status, 200, JSON.stringify(archive.body));
  assert.ok(archive.body.records.some(record => record.id === OLD_ID));
  assertOnlyFile(f.calls, 'legacy-2026');
  assert.ok(f.calls.every(call => call.method === 'GET'), 'archive reads must not initialize or modify tabs');
});

test('historical entry dates save to the active file; records aggregate archives without writing to them', async t => {
  const f = await fixture(t, { env: { SPEC_SPREADSHEET_ID: 'legacy-2026', SPEC_SPREADSHEET_ID_2027: 'active-2027' }, files: {
    'legacy-2026': { records: [recordRow(OLD_ID, '2026-12-31')] },
    'active-2027': { records: [recordRow(CURRENT_ID, '2027-01-01')] }
  } });
  const token = await f.login();
  const archive = await f.request('/api/spec/records', { token });
  assert.equal(archive.status, 200, JSON.stringify(archive.body));
  assert.deepEqual(new Set(archive.body.records.map(record => record.id)), new Set([OLD_ID, CURRENT_ID]));
  assert.equal(archive.body.records.find(record => record.id === OLD_ID).sourceYear, 2026);
  assert.equal(Object.hasOwn(archive.body.records.find(record => record.id === CURRENT_ID), 'sourceYear'), false);
  assert.deepEqual(new Set(f.calls.map(call => call.id)), new Set(['legacy-2026', 'active-2027']));
  assert.ok(f.calls.every(call => call.method === 'GET'));
  for (const [route, body, status] of [
    ['/api/spec/records', recordInput('2026-10-01'), 201],
    ['/api/spec/records/batch', { batchId: 'historical_entry_batch', records: [recordInput('2026-10-02')] }, 200]
  ]) {
    f.calls.length = 0;
    const response = await f.request(route, { method: 'POST', token, body });
    assert.equal(response.status, status, JSON.stringify(response.body));
    assertOnlyFile(f.calls, 'active-2027');
  }
  assert.equal(f.states.get('legacy-2026').records.length, 1);
  assert.deepEqual(f.states.get('active-2027').records.slice(1).map(row => row[1]), ['2026-10-01', '2026-10-02']);
});

test('archive reads with no spec tab do not auto-initialize the old file', async t => {
  const f = await fixture(t, { env: { SPEC_SPREADSHEET_ID: 'legacy-2026', SPEC_SPREADSHEET_ID_2027: 'active-2027' }, files: { 'legacy-2026': { specTab: false }, 'active-2027': { records: [recordRow(CURRENT_ID, '2027-01-01')] } } });
  const response = await f.request('/api/spec/records', { token: await f.login() });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.ok(response.body.records.some(record => record.id === CURRENT_ID));
  assert.ok(f.calls.filter(call => call.id === 'legacy-2026').every(call => call.method === 'GET'));
  assert.equal(f.states.get('legacy-2026').tabs.some(tab => tab.properties.title === '스펙쌓기'), false);
});

test('roster and attendance read explicit archive dates, but attendance and queue writes are current-year only', async t => {
  const f = await fixture(t, { env: { SPEC_SPREADSHEET_ID: 'legacy-2026', SPEC_SPREADSHEET_ID_2027: 'active-2027', SPEC_SPREADSHEET_ID_2028: 'future-2028' }, files: { 'legacy-2026': {}, 'active-2027': {}, 'future-2028': {} } });
  const token = await f.login();
  for (const route of ['/api/spec/roster?date=2026-12-31', '/api/spec/attendance?date=2026-12-31']) {
    f.calls.length = 0;
    const response = await f.request(route, { token });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assertOnlyFile(f.calls, 'legacy-2026');
    assert.ok(f.calls.every(call => call.method === 'GET'));
  }
  for (const date of ['2026-12-31', '2028-01-01']) {
    for (const [route, body] of [
      ['/api/spec/attendance', { date, studentName: '홍길동', mark: '3' }],
      ['/api/spec/face-queue/assign', { date, ids: [OLD_ID], mark: '3' }]
    ]) {
      f.calls.length = 0;
      assertBlocked(await f.request(route, { method: 'POST', token, body }), 409);
      assert.equal(f.calls.length, 0, 'cross-year writes must be rejected before any Sheets request');
    }
  }
  const written = await f.request('/api/spec/attendance', { method: 'POST', token, body: { date: '2027-01-01', studentName: '홍길동', mark: '3' } });
  assert.equal(written.status, 200, JSON.stringify(written.body));
  assertOnlyFile(f.calls, 'active-2027');
  const read = await f.request('/api/spec/attendance?date=2027-01-01', { token });
  assert.equal(read.body.attendance['홍길동'], '3');
});

test('face arrival uses Korea today and queue assignment writes only the active annual file', async t => {
  const f = await fixture(t, { env: { SPEC_SPREADSHEET_ID: 'legacy-2026', SPEC_SPREADSHEET_ID_2027: 'active-2027' }, files: { 'legacy-2026': {}, 'active-2027': { queueTab: false } } });
  const token = await f.login();
  const kiosk = await f.login('face-kiosk');
  const badDate = await f.request('/api/face/arrival', { method: 'POST', token: kiosk, body: { studentName: '홍길동', date: '2026-12-31' } });
  assert.equal(badDate.status, 400);
  assert.equal(f.calls.length, 0);
  const arrival = await f.request('/api/face/arrival', { method: 'POST', token: kiosk, body: { studentName: '홍길동' } });
  assert.equal(arrival.status, 201, JSON.stringify(arrival.body));
  assert.equal(arrival.body.arrivedAt, '2027-01-01T00:00:00+09:00');
  assertOnlyFile(f.calls, 'active-2027');
  assert.equal(f.states.get('active-2027').queue[0][1], '2027-01-01');
  assert.ok(f.calls.some(call => call.body.requests?.some(request => request.addSheet)), 'a missing active queue tab can initialize in the mock');
  f.calls.length = 0;
  const assigned = await f.request('/api/spec/face-queue/assign', { method: 'POST', token, body: { date: '2027-01-01', ids: [arrival.body.id], mark: '3' } });
  assert.equal(assigned.status, 200, JSON.stringify(assigned.body));
  assertOnlyFile(f.calls, 'active-2027');
  assert.equal(f.states.get('active-2027').queue[0][4], 'assigned');
  const attendance = await f.request('/api/spec/attendance?date=2027-01-01', { token });
  assert.equal(attendance.body.attendance['홍길동'], '3');
  const duplicate = await f.request('/api/face/arrival', { method: 'POST', token: kiosk, body: { studentName: '홍길동' } });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.body.id, arrival.body.id);
  assert.equal(f.states.get('active-2027').queue.length, 1);
  assert.equal(f.states.get('legacy-2026').queue.length, 0);
});

test('a later rollover cannot reuse either legacy 2026 or explicit 2027 when 2028 is missing', async t => {
  const f = await fixture(t, { now: '2027-12-31T15:00:00Z', env: { SPEC_SPREADSHEET_ID: 'legacy-2026', SPEC_SPREADSHEET_ID_2027: 'archive-2027' }, files: { 'legacy-2026': {}, 'archive-2027': {} } });
  assertStatus(await f.request('/api/spec/status'), 2028, false);
  const token = await f.login();
  for (const [route, options] of [
    ['/api/spec/roster', {}],
    ['/api/spec/attendance?date=2028-01-01', {}],
    ['/api/spec/records', { method: 'POST', body: recordInput('2027-12-31') }],
    ['/api/spec/records/batch', { method: 'POST', body: { batchId: 'missing_2028_batch', records: [recordInput('2028-01-01')] } }]
  ]) {
    assertBlocked(await f.request(route, { token, ...options }));
    assert.equal(f.calls.length, 0, 'missing 2028 must not touch any earlier file');
  }
});

test('future-year spec dates reject before touching even an explicitly configured future file', async t => {
  const f = await fixture(t, { env: { SPEC_SPREADSHEET_ID: 'legacy-2026', SPEC_SPREADSHEET_ID_2027: 'active-2027', SPEC_SPREADSHEET_ID_2028: 'future-2028' }, files: { 'legacy-2026': {}, 'active-2027': {}, 'future-2028': {} } });
  const token = await f.login();
  for (const [route, body] of [
    ['/api/spec/records', recordInput('2028-01-01')],
    ['/api/spec/records/batch', { batchId: 'future_date_batch', records: [recordInput('2027-01-01'), recordInput('2028-01-01')] }]
  ]) {
    const response = await f.request(route, { method: 'POST', token, body });
    assert.equal(response.status, 400, JSON.stringify(response.body));
    assert.equal(f.calls.length, 0, 'all batch dates must validate before any Sheets request');
  }
});

test('annual fitness uses coach auth, initializes the active tab on first write, and never writes to the legacy file', async t => {
  const legacy = 'legacy-2026';
  const active = 'active-2027';
  const f = await fixture(t, { env: { SPEC_SPREADSHEET_ID: legacy, SPEC_SPREADSHEET_ID_2027: active }, files: { [legacy]: {}, [active]: {} } });
  const record = { action: 'add', date: '2027-01-01', name: '홍길동', group: '미분류', event: '모아뛰기', duration: '30초', value: 25 };
  const endpoint = '/api/spec/fitness';
  assert.equal((await f.request(endpoint, { method: 'POST', body: record })).status, 401);
  assert.equal((await f.request(endpoint, { token: await f.login('face-kiosk') })).status, 401);
  assert.equal(f.calls.length, 0);
  const token = await f.login();
  const before = await f.request(endpoint, { token });
  assert.equal(before.status, 200, JSON.stringify(before.body));
  assert.deepEqual(before.body.records, []);
  assert.ok(f.calls.every(call => call.method === 'GET'));
  const created = await f.request(endpoint, { method: 'POST', token, body: record });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  assert.equal(created.body.record.value, 25);
  assert.equal(f.states.get(active).fitness.length, 1);
  assert.equal(f.states.get(legacy).fitness.length, 0);
  const after = await f.request(endpoint, { token });
  assert.equal(after.body.records[0].id, created.body.record.id);
  assertOnlyFile(f.calls, active);
});

test('a duplicate next-year file ID cannot write to the previous file', async t => {
  const legacy = 'legacy-2026';
  const f = await fixture(t, { env: { SPEC_SPREADSHEET_ID: legacy, SPEC_SPREADSHEET_ID_2027: legacy }, files: { [legacy]: {} } });
  assertStatus(await f.request('/api/spec/status'), 2027, false);
  const token = await f.login();
  for (const [route, body] of [
    ['/api/spec/records', recordInput('2027-01-01')],
    ['/api/spec/attendance', { date: '2027-01-01', studentName: '홍길동', mark: '3' }],
    ['/api/spec/fitness', { action: 'add', date: '2027-01-01', name: '홍길동', event: '모아뛰기', duration: '30초', value: 25 }]
  ]) assertBlocked(await f.request(route, { method: 'POST', token, body }));
  assertBlocked(await f.request('/api/face/arrival', { method: 'POST', token: await f.login('face-kiosk'), body: { studentName: '홍길동' } }));
  assert.equal(f.calls.length, 0);
});
