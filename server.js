const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = __dirname;
const port = Number(process.env.PORT || 3000);
const sessions = new Map();
const specAuthSessions = new Map();
const specLoginFailures = new Map();
const SPEC_TAB = '스펙쌓기';
const SPEC_HEADERS = ['ID', '날짜', '이름', '구분', '행사·심사명', '결과/급수', '메모', '수정일'];
const FACE_QUEUE_TAB = '얼굴출석대기';
const FACE_QUEUE_HEADERS = ['ID', '날짜', '이름', '도착시각', '상태', '타임', '수정일'];
const SHEETS_API = process.env.NODE_ENV === 'test' && process.env.SHEETS_API_URL
  ? String(process.env.SHEETS_API_URL).replace(/\/$/, '')
  : 'https://sheets.googleapis.com/v4/spreadsheets';
let cachedAccessToken = '';
let cachedAccessTokenUntil = 0;

const types = {
  '.wav': 'audio/wav', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8'
};

const publicFiles = new Set(['/index.html', '/mark.svg', '/stage-icons.svg']);
publicFiles.add('/face-kiosk.html');
publicFiles.add('/face-kiosk.js');
publicFiles.add('/face-kiosk.css');
publicFiles.add('/models/mobilefacenet.onnx');
for (const match of fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/(?:href|src)="(\/[^"#?]+)(?:[?#][^"]*)?"/g)) {
  publicFiles.add(match[1]);
}

function isValidDateString(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function createInitialArenas() {
  const arenas = {};
  for (let i = 1; i <= 10; i++) {
    arenas[i] = {
      court: i,
      blueName: `${i}경기장 청색`,
      redName: `${i}경기장 홍색`,
      blueScore: 0,
      redScore: 0,
      active: false,
      seconds: 90,
      updatedAt: Date.now()
    };
  }
  return arenas;
}

function createInitialKickState() {
  return { running: false, threshold: 18, cooldown: 650, powerScale: 1.0 };
}

function json(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify(data));
}

function emit(session, data) {
  const line = `data: ${JSON.stringify(data)}\n\n`;
  for (const client of session.clients) client.write(line);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    let settled = false;
    req.on('data', chunk => {
      if (settled) return;
      data += chunk;
      if (Buffer.byteLength(data) > 16384) {
        settled = true;
        reject(new Error('body too large'));
      }
    });
    req.on('end', () => {
      if (settled) return;
      try { resolve(JSON.parse(data || '{}')); }
      catch { reject(new Error('invalid json')); }
    });
    req.on('error', error => { if (!settled) reject(error); });
  });
}

function getSession(code) { return sessions.get(code); }
function getSpreadsheetId() { return String(process.env.SPEC_SPREADSHEET_ID || '').trim(); }

function serviceAccount() {
  const filename = String(process.env.GOOGLE_SERVICE_ACCOUNT_FILE || '').trim();
  if (filename) return JSON.parse(fs.readFileSync(filename, 'utf8'));
  const raw = String(process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
  if (raw) return JSON.parse(raw);
  throw new Error('Google service account credential is not configured');
}

function b64url(value) { return Buffer.from(value).toString('base64url'); }

async function getSheetsToken() {
  if (cachedAccessToken && Date.now() < cachedAccessTokenUntil) return cachedAccessToken;
  const account = serviceAccount();
  if (!account.client_email || !account.private_key) throw new Error('Invalid Google service account credential');
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: account.token_uri || 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const assertion = `${signingInput}.${signer.sign(account.private_key, 'base64url')}`;
  const tokenResponse = await fetch(account.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
  });
  const tokenData = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenData.access_token) throw new Error(`Google token request failed (${tokenResponse.status})`);
  cachedAccessToken = tokenData.access_token;
  cachedAccessTokenUntil = Date.now() + Math.max(60, Number(tokenData.expires_in || 3600) - 90) * 1000;
  return cachedAccessToken;
}

async function sheetsRequest(endpoint, options = {}) {
  const token = await getSheetsToken();
  const response = await fetch(`${SHEETS_API}/${endpoint}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reason = data?.error?.message || `Google Sheets API error (${response.status})`;
    const error = new Error(reason);
    error.status = response.status;
    throw error;
  }
  return data;
}

function spreadsheetEndpoint() {
  const id = getSpreadsheetId();
  if (!id) throw new Error('Spreadsheet ID is not configured');
  return encodeURIComponent(id);
}

async function getSheetMetadata() {
  const id = spreadsheetEndpoint();
  return sheetsRequest(`${id}?fields=properties(title),sheets(properties(sheetId,title))`);
}

async function readValues(range) {
  const id = spreadsheetEndpoint();
  const encodedRange = encodeURIComponent(range);
  const data = await sheetsRequest(`${id}/values/${encodedRange}?majorDimension=ROWS`);
  return data.values || [];
}

async function writeValues(range, values) {
  const id = spreadsheetEndpoint();
  const encodedRange = encodeURIComponent(range);
  return sheetsRequest(`${id}/values/${encodedRange}?valueInputOption=RAW`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ majorDimension: 'ROWS', values })
  });
}

async function ensureSpecTab(metadata) {
  const sheets = metadata.sheets || [];
  let target = sheets.find(sheet => sheet.properties?.title === SPEC_TAB);
  if (!target) {
    const result = await sheetsRequest(`${spreadsheetEndpoint()}:batchUpdate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: SPEC_TAB } } }] })
    });
    target = result.replies?.[0]?.addSheet;
  }
  const existing = await readValues(`${SPEC_TAB}!A1:H1`);
  if (!existing.length || !existing[0]?.some(Boolean)) await writeValues(`${SPEC_TAB}!A1:H1`, [SPEC_HEADERS]);
  return target?.properties?.sheetId ?? sheets.find(sheet => sheet.properties?.title === SPEC_TAB)?.properties?.sheetId;
}

async function ensureFaceQueueTab(metadata) {
  const sheets = metadata.sheets || [];
  let target = sheets.find(sheet => sheet.properties?.title === FACE_QUEUE_TAB);
  if (!target) {
    const result = await sheetsRequest(`${spreadsheetEndpoint()}:batchUpdate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: FACE_QUEUE_TAB } } }] })
    });
    target = result.replies?.[0]?.addSheet;
  }
  const existing = await readValues(`${FACE_QUEUE_TAB}!A1:G1`);
  if (!existing.length || !existing[0]?.some(Boolean)) await writeValues(`${FACE_QUEUE_TAB}!A1:G1`, [FACE_QUEUE_HEADERS]);
  return target?.properties?.sheetId ?? sheets.find(sheet => sheet.properties?.title === FACE_QUEUE_TAB)?.properties?.sheetId;
}

async function listFaceQueue(dateStr) {
  const metadata = await getSheetMetadata();
  await ensureFaceQueueTab(metadata);
  const values = await readValues(`${FACE_QUEUE_TAB}!A2:G`);
  return values.map((row, index) => ({
    id: String(row[0] || ''), date: String(row[1] || ''), studentName: String(row[2] || ''),
    arrivedAt: String(row[3] || ''), status: String(row[4] || 'waiting'), mark: String(row[5] || ''), rowIndex: index + 2
  })).filter(entry => entry.id && entry.date === dateStr);
}

function koreanTimestamp() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).format(new Date()).replace(' ', 'T') + '+09:00';
}

async function addFaceArrival(studentName) {
  const date = koreanTimestamp().slice(0, 10);
  const name = String(studentName || '').trim().slice(0, 60);
  if (!name) throw new Error('학생 이름을 확인해 주세요.');
  const roster = await loadRoster(date);
  if (!roster.names.includes(name)) throw new Error('명단에서 학생 이름을 찾을 수 없어요.');
  const queue = await listFaceQueue(date);
  const previous = queue.find(entry => entry.studentName === name);
  if (previous) return { ok: true, id: previous.id, duplicate: true, status: previous.status, studentName: name, arrivedAt: previous.arrivedAt };
  const existingMark = String((await getAttendanceForDate(date))[name] || '').trim();
  const alreadyAssigned = ['2', '3', '4', '5'].includes(existingMark);

  const metadata = await getSheetMetadata();
  await ensureFaceQueueTab(metadata);
  const id = crypto.randomUUID();
  const arrivedAt = koreanTimestamp();
  const range = encodeURIComponent(`${FACE_QUEUE_TAB}!A:G`);
  await sheetsRequest(`${spreadsheetEndpoint()}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ majorDimension: 'ROWS', values: [[id, date, name, arrivedAt, alreadyAssigned ? 'assigned' : 'waiting', alreadyAssigned ? existingMark : '', arrivedAt]] })
  });
  return { ok: true, id, duplicate: alreadyAssigned, status: alreadyAssigned ? 'assigned' : 'waiting', mark: alreadyAssigned ? existingMark : '', studentName: name, arrivedAt };
}

async function assignFaceQueue(dateStr, ids, mark) {
  if (!['2', '3', '4', '5'].includes(String(mark))) throw new Error('타임을 선택해 주세요.');
  const uniqueIds = [...new Set((Array.isArray(ids) ? ids : []).map(id => String(id)).filter(id => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 100);
  if (!uniqueIds.length) throw new Error('배정할 학생을 선택해 주세요.');
  const queue = await listFaceQueue(dateStr);
  const selected = queue.filter(entry => uniqueIds.includes(entry.id) && entry.status === 'waiting');
  if (selected.length !== uniqueIds.length) throw new Error('선택한 대기 항목이 변경됐어요. 새로고침 후 다시 선택해 주세요.');
  const metadata = await getSheetMetadata();
  const monthTab = pickMonthTab(metadata, dateStr);
  const monthSheet = (metadata.sheets || []).find(sheet => sheet.properties?.title === monthTab);
  const queueSheetId = await ensureFaceQueueTab(metadata);
  if (!Number.isInteger(queueSheetId) || !Number.isInteger(monthSheet?.properties?.sheetId)) throw new Error('출석부 시트 정보를 확인해 주세요.');
  const dayNum = String(Number(dateStr.slice(8, 10)));
  const grid = await readValues(`'${monthTab}'!A3:AZ`);
  const headerRow = grid[0] || [];
  let attendanceCol = -1;
  for (let c = 2; c < headerRow.length; c++) {
    if (String(headerRow[c] || '').trim() === dayNum) { attendanceCol = c; break; }
  }
  if (attendanceCol < 0) throw new Error(`${monthTab} 탭에서 ${dayNum}일 열을 찾을 수 없어요.`);
  const attendanceRows = new Map();
  const currentAttendance = {};
  for (let r = 1; r < grid.length; r++) {
    const name = String(grid[r]?.[1] || '').trim();
    if (!name) continue;
    attendanceRows.set(name, r + 2);
    currentAttendance[name] = String(grid[r]?.[attendanceCol] || '').trim();
  }
  const conflicts = selected.filter(entry => currentAttendance[entry.studentName] && currentAttendance[entry.studentName] !== mark);
  if (conflicts.length) throw new Error(`이미 다른 타임으로 기록된 학생이 있어요: ${conflicts.map(entry => entry.studentName).join(', ')}`);
  const requests = [];
  for (const entry of selected) {
    const rowIndex = attendanceRows.get(entry.studentName);
    if (!Number.isInteger(rowIndex)) throw new Error(`${monthTab} 탭에서 ${entry.studentName} 이름을 찾을 수 없어요.`);
    const timestamp = koreanTimestamp();
    requests.push({ updateCells: {
      range: { sheetId: monthSheet.properties.sheetId, startRowIndex: rowIndex, endRowIndex: rowIndex + 1, startColumnIndex: attendanceCol, endColumnIndex: attendanceCol + 1 },
      rows: [{ values: [{ userEnteredValue: { stringValue: String(mark) } }] }],
      fields: 'userEnteredValue'
    } });
    requests.push({ updateCells: {
      range: { sheetId: queueSheetId, startRowIndex: entry.rowIndex - 1, endRowIndex: entry.rowIndex, startColumnIndex: 4, endColumnIndex: 7 },
      rows: [{ values: [{ userEnteredValue: { stringValue: 'assigned' } }, { userEnteredValue: { stringValue: String(mark) } }, { userEnteredValue: { stringValue: timestamp } }] }],
      fields: 'userEnteredValue'
    } });
  }
  await sheetsRequest(`${spreadsheetEndpoint()}:batchUpdate`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requests })
  });
  return { ok: true, assigned: selected.map(entry => ({ id: entry.id, studentName: entry.studentName, mark })) };
}

function columnIndexToLetter(idx) {
  let num = idx + 1;
  let str = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    str = String.fromCharCode(65 + rem) + str;
    num = Math.floor((num - 1) / 26);
  }
  return str;
}

function normalizeRecord(input) {
  const value = input && typeof input === 'object' ? input : {};
  const date = String(value.date || '').trim().slice(0, 30);
  const studentName = String(value.studentName || '').trim().slice(0, 60);
  const kindRaw = String(value.kind || '스펙').trim();
  const kind = ['행사', '심사', '기타', '스펙'].includes(kindRaw) ? kindRaw : '스펙';
  const title = String(value.title || '').trim().slice(0, 120);
  const result = String(value.result || '').trim().slice(0, 120);
  const memo = String(value.memo || '').trim().slice(0, 500);
  if (!date) throw new Error('날짜를 입력해 주세요.');
  if (!isValidDateString(date)) throw new Error('날짜 형식을 확인해 주세요.');
  if (!studentName) throw new Error('아이 이름을 선택해 주세요.');
  if (!title) throw new Error('내용을 입력해 주세요.');
  return { date, studentName, kind, title, result, memo };
}

function rowToRecord(row, rowIndex) {
  if (!row || !row[0]) return null;
  return {
    id: String(row[0]), date: String(row[1] || ''), studentName: String(row[2] || ''),
    kind: String(row[3] || ''), title: String(row[4] || ''), result: String(row[5] || ''),
    memo: String(row[6] || ''), updatedAt: String(row[7] || ''), rowIndex
  };
}

async function listRecords() {
  const metadata = await getSheetMetadata();
  await ensureSpecTab(metadata);
  const values = await readValues(`${SPEC_TAB}!A2:H`);
  return values.map((row, index) => rowToRecord(row, index + 2)).filter(Boolean);
}

function pickMonthTab(metadata, dateStr) {
  const titles = (metadata.sheets || []).map(sheet => String(sheet.properties?.title || ''));
  const monthTabs = titles.filter(title => /^(?:[1-9]|1[0-2])월$/.test(title));
  if (!monthTabs.length) throw new Error('월별 출석부 탭을 찾을 수 없습니다.');
  const monthNum = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? Number(dateStr.slice(5, 7))
    : (new Date().getMonth() + 1);
  const wanted = `${monthNum}월`;
  return monthTabs.includes(wanted)
    ? wanted
    : monthTabs.slice().sort((a, b) => Number(b.slice(0, -1)) - Number(a.slice(0, -1)))[0];
}

async function loadRoster(dateStr = '') {
  const metadata = await getSheetMetadata();
  const monthTab = pickMonthTab(metadata, dateStr);
  const rows = await readValues(`'${monthTab}'!A4:B`);
  const seen = new Set();
  const names = [];
  for (const row of rows) {
    const name = String(row?.[1] || '').trim();
    if (!name || name === '성명' || /^\d+시부$/.test(name) || /^\d+$/.test(name)) continue;
    if (!seen.has(name)) { seen.add(name); names.push(name); }
  }
  return { monthTab, names };
}

async function getAttendanceForDate(dateStr) {
  const metadata = await getSheetMetadata();
  const monthTab = pickMonthTab(metadata, dateStr);
  const dayNum = String(Number(String(dateStr || '').slice(8, 10)) || new Date().getDate());
  const grid = await readValues(`'${monthTab}'!A3:AZ`);
  const headerRow = grid[0] || [];
  let colIdx = -1;
  for (let c = 2; c < headerRow.length; c++) {
    if (String(headerRow[c] || '').trim() === dayNum) { colIdx = c; break; }
  }
  const map = {};
  if (colIdx < 0) return map;
  for (let r = 1; r < grid.length; r++) {
    const rawName = String(grid[r]?.[1] || '').trim();
    if (!rawName || rawName === '성명' || /^\d+시부$/.test(rawName) || /^\d+$/.test(rawName)) continue;
    const cellVal = String(grid[r]?.[colIdx] || '').trim();
    map[rawName] = cellVal;
  }
  return map;
}

async function upsertAttendance(dateStr, studentName, mark) {
  const metadata = await getSheetMetadata();
  const monthTab = pickMonthTab(metadata, dateStr);
  const dayNum = String(Number(String(dateStr || '').slice(8, 10)) || new Date().getDate());
  const grid = await readValues(`'${monthTab}'!A3:AZ`);
  const headerRow = grid[0] || [];
  let colIdx = -1;
  for (let c = 2; c < headerRow.length; c++) {
    if (String(headerRow[c] || '').trim() === dayNum) { colIdx = c; break; }
  }
  if (colIdx < 0) throw new Error(`${monthTab} 탭에서 ${dayNum}일 열을 찾을 수 없어요.`);

  let rowIdx = -1;
  for (let r = 1; r < grid.length; r++) {
    const bVal = String(grid[r]?.[1] || '').trim();
    if (bVal === studentName) {
      rowIdx = r + 3;
      break;
    }
  }
  if (rowIdx < 0) throw new Error(`${monthTab} 탭에서 ${studentName} 이름을 찾을 수 없어요.`);

  const colLetter = columnIndexToLetter(colIdx);
  await writeValues(`'${monthTab}'!${colLetter}${rowIdx}`, [[String(mark || '')]]);
}

function hasGoogleCredentials() {
  try { serviceAccount(); return true; } catch { return false; }
}

function isSpecConfigured() {
  return Boolean(String(process.env.SPEC_ADMIN_PIN || '').trim() && getSpreadsheetId() && hasGoogleCredentials());
}

function authorizeSpec(req, requiredScope = 'coach') {
  const token = String(req.headers['x-spec-session'] || '');
  const entry = specAuthSessions.get(token);
  if (!entry || entry.expiresAt < Date.now()) {
    if (token) specAuthSessions.delete(token);
    return false;
  }
  if (entry.scope !== requiredScope) return false;
  entry.expiresAt = Date.now() + 6 * 60 * 60 * 1000;
  return true;
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
}

function hasCapability(req, header, expected) {
  return Boolean(expected && safeEqual(req.headers[header] || '', expected));
}

function apiError(res, error) {
  console.error('[spec-records]', error?.message || error);
  if (error?.message?.startsWith('날짜') || error?.message?.startsWith('아이 ') || error?.message?.startsWith('학생') || error?.message?.startsWith('타임') || error?.message?.startsWith('배정') || error?.message?.includes('찾을 수 없') || error?.message?.startsWith('이미 ')) {
    return json(res, 400, { error: error.message });
  }
  return json(res, 502, { error: 'Google Sheets 연결을 확인해 주세요. Render의 시트 설정과 권한을 확인해야 합니다.' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,X-Spec-Session,X-Coach-Token,X-Participant-Token,X-Referee-Token' });
    return res.end();
  }

  try {
    if (req.method === 'GET' && url.pathname === '/_app/health') return json(res, 200, { ok: true });

    if (req.method === 'GET' && url.pathname === '/api/spec/status') {
      return json(res, 200, { configured: isSpecConfigured() });
    }

    if (req.method === 'POST' && url.pathname === '/api/spec/auth') {
      if (!isSpecConfigured()) return json(res, 503, { error: 'setup_required' });
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
      const failure = specLoginFailures.get(ip) || { count: 0, until: 0 };
      if (failure.until > Date.now() && failure.count >= 5) return json(res, 429, { error: 'too_many_attempts' });
      const body = await readBody(req);
      if (!safeEqual(body.pin, process.env.SPEC_ADMIN_PIN)) {
        const next = failure.until > Date.now() ? failure : { count: 0, until: Date.now() + 15 * 60 * 1000 };
        next.count += 1;
        specLoginFailures.set(ip, next);
        return json(res, 401, { error: 'invalid_pin' });
      }
      specLoginFailures.delete(ip);
      const token = crypto.randomBytes(32).toString('base64url');
      const scope = body.scope === 'face-kiosk' ? 'face-kiosk' : 'coach';
      specAuthSessions.set(token, { scope, expiresAt: Date.now() + 6 * 60 * 60 * 1000 });
      return json(res, 200, { token, scope });
    }

    if (url.pathname.startsWith('/api/face/')) {
      if (!authorizeSpec(req, 'face-kiosk')) return json(res, 401, { error: 'unauthorized' });
      if (req.method === 'GET' && url.pathname === '/api/face/roster') {
        const dateStr = String(url.searchParams.get('date') || '').trim();
        if (dateStr && !isValidDateString(dateStr)) return json(res, 400, { error: '날짜 형식을 확인해 주세요.' });
        return json(res, 200, await loadRoster(dateStr));
      }
      if (req.method === 'POST' && url.pathname === '/api/face/arrival') {
        const body = await readBody(req);
        const result = await addFaceArrival(body.studentName);
        return json(res, result.duplicate ? 200 : 201, result);
      }
      return json(res, 404, { error: 'not_found' });
    }

    if (url.pathname.startsWith('/api/spec/') && url.pathname !== '/api/spec/status' && url.pathname !== '/api/spec/auth') {
      if (!authorizeSpec(req)) return json(res, 401, { error: 'unauthorized' });

      if (req.method === 'GET' && url.pathname === '/api/spec/roster') {
        const dateStr = String(url.searchParams.get('date') || '').trim();
        if (dateStr && !isValidDateString(dateStr)) return json(res, 400, { error: '날짜 형식을 확인해 주세요.' });
        const roster = await loadRoster(dateStr);
        return json(res, 200, roster);
      }

      if (req.method === 'GET' && url.pathname === '/api/spec/records') {
        const records = await listRecords();
        return json(res, 200, { records });
      }

      if (req.method === 'POST' && url.pathname === '/api/spec/records') {
        const body = await readBody(req);
        const value = normalizeRecord(body);
        const metadata = await getSheetMetadata();
        await ensureSpecTab(metadata);
        const id = crypto.randomUUID();
        const updatedAt = new Date().toISOString();
        const row = [id, value.date, value.studentName, value.kind, value.title, value.result, value.memo, updatedAt];
        const range = encodeURIComponent(`${SPEC_TAB}!A:H`);
        await sheetsRequest(`${spreadsheetEndpoint()}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ majorDimension: 'ROWS', values: [row] })
        });
        return json(res, 201, { id });
      }

      if (req.method === 'GET' && url.pathname === '/api/spec/attendance') {
        const dateStr = String(url.searchParams.get('date') || '').trim();
        if (!isValidDateString(dateStr)) return json(res, 400, { error: '날짜 형식을 확인해 주세요.' });
        const attendance = await getAttendanceForDate(dateStr);
        return json(res, 200, { date: dateStr, attendance });
      }

      if (req.method === 'POST' && url.pathname === '/api/spec/attendance') {
        const body = await readBody(req);
        const dateStr = String(body.date || '').trim();
        const studentName = String(body.studentName || '').trim().slice(0, 60);
        const mark = body.mark !== undefined ? String(body.mark).trim().slice(0, 10) : (body.present ? 'O' : '');
        if (!isValidDateString(dateStr) || !studentName) return json(res, 400, { error: '출석 정보를 확인해 주세요.' });
        await upsertAttendance(dateStr, studentName, mark);
        return json(res, 200, { ok: true, mark });
      }

      if (req.method === 'GET' && url.pathname === '/api/spec/face-queue') {
        const dateStr = String(url.searchParams.get('date') || '').trim();
        if (!isValidDateString(dateStr)) return json(res, 400, { error: '날짜 형식을 확인해 주세요.' });
        return json(res, 200, { date: dateStr, entries: await listFaceQueue(dateStr) });
      }

      if (req.method === 'POST' && url.pathname === '/api/spec/face-queue/assign') {
        const body = await readBody(req);
        const dateStr = String(body.date || '').trim();
        if (!isValidDateString(dateStr)) return json(res, 400, { error: '날짜 형식을 확인해 주세요.' });
        return json(res, 200, await assignFaceQueue(dateStr, body.ids, body.mark));
      }

      const match = url.pathname.match(/^\/api\/spec\/records\/([0-9a-f-]{36})$/i);
      if (match && (req.method === 'PUT' || req.method === 'DELETE')) {
        const records = await listRecords();
        const target = records.find(record => record.id === match[1]);
        if (!target) return json(res, 404, { error: 'record_not_found' });
        const metadata = await getSheetMetadata();
        const sheetId = await ensureSpecTab(metadata);
        if (req.method === 'PUT') {
          const body = await readBody(req);
          const value = normalizeRecord(body);
          const updatedAt = new Date().toISOString();
          await writeValues(`${SPEC_TAB}!A${target.rowIndex}:H${target.rowIndex}`, [[target.id, value.date, value.studentName, value.kind, value.title, value.result, value.memo, updatedAt]]);
          return json(res, 200, { ok: true });
        }
        if (!Number.isInteger(sheetId)) throw new Error('Spec sheet ID is unavailable');
        await sheetsRequest(`${spreadsheetEndpoint()}:batchUpdate`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requests: [{ deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: target.rowIndex - 1, endIndex: target.rowIndex } } }] })
        });
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'not_found' });
    }

    const match = url.pathname.match(/^\/api\/session\/([A-Z0-9]+)\/(events|join|kick|kick-sync|kick-reset|arena-sync|arena-score)$/i);
    if (match) {
      const code = match[1].toUpperCase();
      const action = match[2].toLowerCase();
      const session = getSession(code);
      if (!session) return json(res, 404, { error: 'session_not_found' });
      if (req.method === 'GET' && action === 'events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'Connection': 'keep-alive' });
        res.write(`data: ${JSON.stringify({ type: 'snapshot', people: session.people, arenas: session.arenas, kickState: session.kickState })}\n\n`);
        session.clients.add(res);
        const ping = setInterval(() => res.write(': ping\n\n'), 20000);
        req.on('close', () => { clearInterval(ping); session.clients.delete(res); });
        return;
      }
      if (req.method === 'POST' && action === 'join') {
        const data = await readBody(req);
        const id = String(data.id || crypto.randomUUID()).slice(0, 50);
        const name = String(data.name || '도전자').replace(/[<>]/g, '').trim().slice(0, 12) || '도전자';
        const existing = session.people[id];
        const existingToken = session.participantTokens.get(id);
        if (existing && !hasCapability(req, 'x-participant-token', existingToken)) {
          return json(res, 403, { error: 'participant_reconnect_forbidden' });
        }
        const participantToken = existingToken || crypto.randomBytes(24).toString('base64url');
        const person = existing ? { ...existing, name } : { id, name, hits: 0, best: 0 };
        session.participantTokens.set(id, participantToken);
        session.people[id] = person;
        emit(session, { type: 'snapshot', people: session.people, arenas: session.arenas, kickState: session.kickState });
        return json(res, 200, { person, participantToken, kickState: session.kickState });
      }
      if (req.method === 'POST' && action === 'kick') {
        const data = await readBody(req);
        const id = String(data.id || '');
        const person = session.people[id];
        if (!person) return json(res, 404, { error: 'participant_not_found' });
        if (!hasCapability(req, 'x-participant-token', session.participantTokens.get(id))) return json(res, 403, { error: 'participant_token_required' });
        person.hits = Math.max(0, Math.min(9999, Number(data.hits) || 0));
        person.best = Math.max(person.best, Math.min(99, Number(data.best) || 0));
        emit(session, { type: 'kick', person });
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && action === 'kick-sync') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        const data = await readBody(req);
        if (typeof data.running === 'boolean') session.kickState.running = data.running;
        if (typeof data.threshold === 'number') session.kickState.threshold = Math.max(5, Math.min(80, data.threshold));
        if (typeof data.cooldown === 'number') session.kickState.cooldown = Math.max(150, Math.min(2000, data.cooldown));
        if (typeof data.powerScale === 'number') session.kickState.powerScale = Math.max(0.2, Math.min(3.0, data.powerScale));
        emit(session, { type: 'kick-sync', kickState: session.kickState });
        return json(res, 200, { kickState: session.kickState });
      }
      if (req.method === 'POST' && action === 'kick-reset') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        session.kickState.running = false;
        for (const person of Object.values(session.people)) {
          person.hits = 0;
          person.best = 0;
        }
        emit(session, { type: 'kick-reset', people: session.people, kickState: session.kickState });
        return json(res, 200, { ok: true, people: session.people, kickState: session.kickState });
      }
      if (req.method === 'POST' && action === 'arena-sync') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        const data = await readBody(req);
        const court = Math.max(1, Math.min(10, Number(data.court) || 1));
        const current = session.arenas[court] || createInitialArenas()[court];
        session.arenas[court] = {
          ...current,
          court,
          blueName: String(data.blueName ?? current.blueName).slice(0, 24),
          redName: String(data.redName ?? current.redName).slice(0, 24),
          blueScore: typeof data.blueScore === 'number' ? Math.max(0, data.blueScore) : current.blueScore,
          redScore: typeof data.redScore === 'number' ? Math.max(0, data.redScore) : current.redScore,
          active: typeof data.active === 'boolean' ? data.active : current.active,
          seconds: typeof data.seconds === 'number' ? Math.max(0, data.seconds) : current.seconds,
          updatedAt: Date.now()
        };
        emit(session, { type: 'arena', arenas: session.arenas, court });
        return json(res, 200, { arenas: session.arenas });
      }
      if (req.method === 'POST' && action === 'arena-score') {
        const data = await readBody(req);
        const court = Math.max(1, Math.min(10, Number(data.court) || 1));
        const refereeToken = session.refereeTokens[court];
        if (!hasCapability(req, 'x-coach-token', session.coachToken) && !hasCapability(req, 'x-referee-token', refereeToken)) {
          return json(res, 403, { error: 'referee_token_required' });
        }
        const side = data.side === 'red' ? 'red' : 'blue';
        const delta = Number(data.delta || 0);
        const arena = session.arenas[court];
        if (!arena) return json(res, 404, { error: 'arena_not_found' });
        if (!arena.active) return json(res, 409, { error: 'match_not_active', message: '사범님이 경기를 시작한 뒤 점수를 입력할 수 있어요.' });
        if (side === 'blue') arena.blueScore = Math.max(0, arena.blueScore + delta);
        else arena.redScore = Math.max(0, arena.redScore + delta);
        arena.updatedAt = Date.now();
        emit(session, { type: 'arena', arenas: session.arenas, court });
        return json(res, 200, { arena });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/session') {
      const code = crypto.randomBytes(6).toString('hex').toUpperCase();
      const coachToken = crypto.randomBytes(32).toString('base64url');
      const refereeTokens = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [index + 1, crypto.randomBytes(24).toString('base64url')]));
      const session = { code, coachToken, refereeTokens, participantTokens: new Map(), people: {}, arenas: createInitialArenas(), kickState: createInitialKickState(), clients: new Set(), created: Date.now() };
      sessions.set(code, session);
      setTimeout(() => {
        const value = sessions.get(code);
        if (value && Date.now() - value.created > 8 * 60 * 60 * 1000) {
          for (const client of value.clients) client.end();
          sessions.delete(code);
        }
      }, 8 * 60 * 60 * 1000);
      return json(res, 200, { code, coachToken, refereeTokens, arenas: session.arenas, kickState: session.kickState });
    }

    if (req.method === 'GET') {
      let file = decodeURIComponent(url.pathname === '/join' ? '/index.html' : url.pathname === '/face-kiosk' ? '/face-kiosk.html' : url.pathname);
      if (file === '/') file = '/index.html';
      if (!publicFiles.has(file)) return json(res, 404, { error: 'not_found' });
      const resolved = path.resolve(root, `.${file}`);
      if (!resolved.startsWith(root + path.sep)) return json(res, 404, { error: 'not_found' });
      fs.readFile(resolved, (error, buffer) => {
        if (error) return json(res, 404, { error: 'not_found' });
        res.writeHead(200, { 'Content-Type': types[path.extname(resolved)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(buffer);
      });
      return;
    }
    return json(res, 404, { error: 'not_found' });
  } catch (error) {
    if (url.pathname.startsWith('/api/spec/') || url.pathname.startsWith('/api/face/')) return apiError(res, error);
    if (!res.headersSent) return json(res, 400, { error: 'bad_request' });
    return res.end();
  }
});

server.listen(port, '0.0.0.0', () => console.log(`Dojang studio listening on ${port}`));
