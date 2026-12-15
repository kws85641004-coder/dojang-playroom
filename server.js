const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { handleContest } = require('./poomsae-contest-api');
const { handleAnnualFitness } = require('./annual-fitness');
const { handleAnnualTimeline } = require('./annual-timeline-api');
const { createVehicleTracker } = require('./vehicle-tracker-api');
const { createFaceStore, profileId, metadata: faceMetadata, faceError, MAX_BODY_BYTES: FACE_BODY_BYTES } = require('./face-profiles');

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
  '.png': 'image/png', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp3': 'audio/mpeg', '.json': 'application/json; charset=utf-8'
};

const publicFiles = new Set([
  '/index.html', '/mark.svg', '/stage-icons.svg', '/sw.js', '/offline.html',
  '/assets/install/icon-192.png', '/assets/install/icon-512.png', '/assets/install/icon-maskable-512.png',
  '/assets/audio/ready.wav', '/assets/audio/go.wav', '/assets/audio/end.wav'
]);
publicFiles.add('/face-kiosk.html');
publicFiles.add('/face-kiosk.js');
publicFiles.add('/face-kiosk.css');
publicFiles.add('/face-capture.js');
publicFiles.add('/vehicle-gps.html');
publicFiles.add('/vehicle-gps.js');
publicFiles.add('/vehicle-gps.css');
publicFiles.add('/models/mobilefacenet.onnx');
for (const extra of [
  '/boss-golem.jpg', '/boss-tiger.jpg', '/boss-dragon.jpg', '/boss-demon.jpg',
  '/boss-golem-char.png', '/boss-tiger-char.png', '/boss-dragon-char.png', '/boss-demon-char.png',
  '/bgm-stairs-1.mp3', '/bgm-stairs-2.mp3'
]) publicFiles.add(extra);
for (const match of fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/(?:href|src)="(\/[^"#?]+)(?:[?#][^"]*)?"/g)) {
  publicFiles.add(match[1]);
}

// Register only regular WebP images in this controlled asset tree. Never follow
// symlinks or expose the source sheets, metadata, or other project files.
const poomsaeAssetRoot = path.join(root, 'assets', 'poomsae');
const poomsaePublicFiles = new Set();
function isWebp(buffer) {
  return buffer.length >= 16 && buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.readUInt32LE(4) >= 12 && buffer.toString('ascii', 8, 12) === 'WEBP'
    && ['VP8 ', 'VP8L', 'VP8X'].includes(buffer.toString('ascii', 12, 16));
}
function registerPoomsaeImages(directory) {
  if (!fs.existsSync(directory)) return;
  const stat = fs.lstatSync(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(directory) !== directory) return;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) { registerPoomsaeImages(filename); continue; }
    if (!entry.isFile() || path.extname(entry.name) !== '.webp') continue;
    const fd = fs.openSync(filename, 'r');
    const header = Buffer.alloc(16);
    let length;
    try { length = fs.readSync(fd, header, 0, header.length, 0); } finally { fs.closeSync(fd); }
    if (length !== header.length || !isWebp(header)) continue;
    const publicPath = '/' + path.relative(root, filename).split(path.sep).join('/');
    publicFiles.add(publicPath);
    poomsaePublicFiles.add(publicPath);
  }
}
registerPoomsaeImages(poomsaeAssetRoot);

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
      bluePenalties: 0,
      redPenalties: 0,
      active: false,
      seconds: 90,
      remainingMs: 90000,
      deadline: 0,
      round: 1,
      refereeCount: 1,
      agreementMs: 1000,
      connectedReferees: 0,
      refereeGeneration: 0,
      scoreEpoch: 0,
      revision: 0,
      updatedAt: Date.now()
    };
  }
  return arenas;
}

const KICK_MAX_TEAMS = 20;

function createInitialKickState() {
  return { running: false, threshold: 18, cooldown: 450, powerScale: 1.0, teamCount: 1, roundId: 0, settingsVersion: 0 };
}

const SENSOR_BOUNDS = { threshold: [1, 150], cooldown: [100, 2000], powerScale: [0.01, 3] };
function sensorSettings(value) {
  return Object.fromEntries(Object.keys(SENSOR_BOUNDS).filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]]));
}
function validSensorSettings(value, partial = false) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(SENSOR_BOUNDS).every(([key, [min, max]]) => {
    if (partial && !Object.hasOwn(value, key)) return true;
    return typeof value[key] === 'number' && Number.isFinite(value[key]) && value[key] >= min && value[key] <= max;
  });
}
function refreshPersonSettings(session, person) {
  person.sensorSettings = sensorSettings(person.sensorOverride || session.kickState);
}
function applyGlobalSensorSettings(session, settings) {
  Object.assign(session.kickState, sensorSettings(settings));
  session.kickState.settingsVersion += 1;
  for (const person of Object.values(session.people)) {
    person.sensorOverride = null;
    refreshPersonSettings(session, person);
  }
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
  for (const client of session.clients) {
    if (client.destroyed || client.writableEnded) { session.clients.delete(client); continue; }
    try { client.write(line); } catch { session.clients.delete(client); }
  }
}

function sessionSnapshot(session, type = 'snapshot') {
  return { type, people: session.people, arenas: session.arenas, kickState: session.kickState };
}

function removeParticipant(session, id) {
  delete session.people[id];
  session.participantTokens.delete(id);
  session.participantSeen.delete(id);
}

// A lost browser cannot keep occupying a slot forever. SSE alone is not proof
// that the phone is alive: proxies can keep a dead socket open.
const participantLeaseMs = process.env.NODE_ENV === 'test'
  ? Math.max(500, Number(process.env.PARTICIPANT_LEASE_MS) || 60000) : 60000;
const leaseSweep = setInterval(() => {
  for (const session of sessions.values()) {
    let changed = false;
    for (const [id, seen] of session.participantSeen) {
      if (Date.now() - seen > participantLeaseMs) { removeParticipant(session, id); changed = true; }
    }
    if (changed) emit(session, sessionSnapshot(session));
  }
}, Math.min(5000, participantLeaseMs));
leaseSweep.unref();

function readBody(req, maxBytes = 16384) {
  return new Promise((resolve, reject) => {
    let data = '';
    let settled = false;
    req.on('data', chunk => {
      if (settled) return;
      data += chunk;
      if (Buffer.byteLength(data) > maxBytes) {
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
function courtRuntime(session, court) {
  if (!session.refereeRooms.has(court)) session.refereeRooms.set(court, { seats: new Map(), votes: new Map(), requests: new Map(), history: [] });
  return session.refereeRooms.get(court);
}
function refereeSeat(req, room) {
  const token = String(req.headers['x-referee-token'] || '');
  return [...room.seats.entries()].find(([, secret]) => safeEqual(token, secret))?.[0] || 0;
}
function arenaNotice(session, court) {
  const arena = session.arenas[court];
  arena.updatedAt = Date.now(); arena.revision += 1;
  emit(session, { type: 'arena', arenas: session.arenas, court });
}
function settleArenaClock(session, court) {
  const arena = session.arenas[court];
  if (arena.active && arena.deadline && arena.deadline <= Date.now()) {
    arena.active = false; arena.remainingMs = 0; arena.deadline = 0;
    arena.scoreEpoch += 1;
    courtRuntime(session, court).votes.clear(); arenaNotice(session, court);
  }
}
function changeArenaScore(session, court, side, delta, penaltySide = null) {
  const arena = session.arenas[court], room = courtRuntime(session, court);
  room.history.push({
    blueScore: arena.blueScore,
    redScore: arena.redScore,
    bluePenalties: arena.bluePenalties || 0,
    redPenalties: arena.redPenalties || 0
  });
  if (room.history.length > 100) room.history.shift();
  arena[`${side}Score`] = Math.max(0, arena[`${side}Score`] + delta);
  if (penaltySide === 'blue' || penaltySide === 'red') {
    arena[`${penaltySide}Penalties`] = Math.max(0, (arena[`${penaltySide}Penalties`] || 0) + 1);
  }
  arenaNotice(session, court);
}
const arenaClockSweep = setInterval(() => {
  for (const session of sessions.values()) for (let court = 1; court <= 10; court++) settleArenaClock(session, court);
}, 100);
arenaClockSweep.unref();
const LEGACY_SHEET_YEAR = 2026;
const koreanClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});
function koreanDate() { return koreanTimestamp().slice(0, 10); }
function sheetYear(dateStr) { return Number(dateStr.slice(0, 4)); }
function configuredSheets() {
  const result = new Map();
  const legacy = String(process.env.SPEC_SPREADSHEET_ID || '').trim();
  if (legacy) result.set(LEGACY_SHEET_YEAR, legacy);
  for (const [key, value] of Object.entries(process.env)) {
    const match = /^SPEC_SPREADSHEET_ID_(20\d{2})$/.exec(key);
    const id = String(value || '').trim();
    if (match && id) result.set(Number(match[1]), id);
  }
  return result;
}
function listConfiguredSheets(maxYear) {
  return [...configuredSheets()].filter(([year]) => year <= maxYear)
    .sort(([a], [b]) => b - a).map(([year, id]) => ({ year, id }));
}
function sheetYearError(year, duplicate = false) {
  const error = new Error(duplicate ? `${year}년 출석부가 다른 연도와 같은 파일에 연결되어 있어요. 연도별 파일을 따로 연결해 주세요.` : `${year}년 출석부 파일이 아직 연결되지 않았어요. 관리자에게 새 출석부 연결을 요청해 주세요.`);
  error.code = 'SHEET_YEAR_NOT_READY';
  return error;
}
function resolveSpreadsheetId(dateStr) {
  const year = sheetYear(dateStr);
  const files = configuredSheets();
  const id = files.get(year);
  if (!id) throw sheetYearError(year);
  if ([...files].some(([other, candidate]) => other < year && candidate === id)) throw sheetYearError(year, true);
  return id;
}
function currentYearOnly(dateStr, today = koreanDate()) {
  if (sheetYear(dateStr) !== sheetYear(today)) {
    const error = new Error(`현재 ${sheetYear(today)}년 출석부에만 저장할 수 있어요. 날짜를 확인해 주세요.`);
    error.code = 'SHEET_YEAR_READ_ONLY';
    throw error;
  }
}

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

function spreadsheetEndpoint(id) {
  if (!id) throw new Error('Spreadsheet ID is required');
  return encodeURIComponent(id);
}

async function getSheetMetadata(id) {
  return sheetsRequest(`${spreadsheetEndpoint(id)}?fields=properties(title),sheets(properties(sheetId,title))`);
}

async function readValues(range, id) {
  const encodedRange = encodeURIComponent(range);
  const data = await sheetsRequest(`${spreadsheetEndpoint(id)}/values/${encodedRange}?majorDimension=ROWS`);
  return data.values || [];
}

async function writeValues(range, values, id) {
  const encodedRange = encodeURIComponent(range);
  return sheetsRequest(`${spreadsheetEndpoint(id)}/values/${encodedRange}?valueInputOption=RAW`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ majorDimension: 'ROWS', values })
  });
}

function appendValues(range, values, id) {
  return sheetsRequest(`${spreadsheetEndpoint(id)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ majorDimension: 'ROWS', values })
  });
}

async function ensureDataTab(metadata, tab, headers, id) {
  const sheets = metadata.sheets || [];
  let target = sheets.find(sheet => sheet.properties?.title === tab);
  if (!target) {
    const result = await sheetsRequest(`${spreadsheetEndpoint(id)}:batchUpdate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tab } } }] })
    });
    target = result.replies?.[0]?.addSheet;
  }
  const headerRange = `${tab}!A1:${columnIndexToLetter(headers.length - 1)}1`;
  const existing = await readValues(headerRange, id);
  if (!existing.length || !existing[0]?.some(Boolean)) await writeValues(headerRange, [headers], id);
  else if (id !== configuredSheets().get(LEGACY_SHEET_YEAR) && headers.some((header, index) => String(existing[0][index] || '').trim() !== header)) {
    const error = new Error(`${tab} 탭의 첫 줄 형식이 달라 기록을 저장하지 않았어요.`);
    error.code = 'SHEET_TAB_LAYOUT';
    throw error;
  }
  return target?.properties?.sheetId;
}

const faceSheetCache = new Map();

async function getFaceSheetInfo(id, create = false) {
  const cached = faceSheetCache.get(id);
  if (cached && (cached.pending || cached.until > Date.now()) && (cached.create || !create)) return cached.pending || cached.value;
  if (create && cached?.pending) await cached.pending;
  const latest = faceSheetCache.get(id);
  if (latest?.create && (latest.pending || latest.until > Date.now())) return latest.pending || latest.value;
  const entry = { create };
  entry.pending = (async () => {
    const metadata = await getSheetMetadata(id);
    let sheetId = metadata.sheets?.find(sheet => sheet.properties?.title === FACE_QUEUE_TAB)?.properties?.sheetId;
    if (create) sheetId = await ensureDataTab(metadata, FACE_QUEUE_TAB, FACE_QUEUE_HEADERS, id);
    entry.value = { metadata, sheetId };
    entry.until = Date.now() + 30000;
    return entry.value;
  })().catch(error => {
    if (faceSheetCache.get(id) === entry) faceSheetCache.delete(id);
    throw error;
  }).finally(() => { entry.pending = null; });
  faceSheetCache.set(id, entry);
  return entry.pending;
}

async function listFaceQueue(dateStr, id, sheetInfo = null) {
  const { sheetId } = sheetInfo || await getFaceSheetInfo(id);
  if (!Number.isInteger(sheetId)) return [];
  let values;
  try { values = await readValues(`${FACE_QUEUE_TAB}!A2:G`, id); }
  catch (error) {
    if (error.status === 400 || error.status === 404) faceSheetCache.delete(id);
    throw error;
  }
  return values.map((row, index) => ({
    id: String(row[0] || ''), date: String(row[1] || ''), studentName: String(row[2] || ''),
    arrivedAt: String(row[3] || ''), status: String(row[4] || 'waiting'), mark: String(row[5] || ''), rowIndex: index + 2
  })).filter(entry => entry.id && entry.date === dateStr);
}

function koreanTimestamp() {
  const fixed = process.env.NODE_ENV === 'test' && process.env.DOJANG_TEST_NOW;
  return koreanClock.format(fixed ? new Date(fixed) : new Date()).replace(' ', 'T') + '+09:00';
}

const faceArrivalTails = new Map();
const faceUncertainWrites = new Map();

function duplicateFaceArrival(entry) {
  return { ok: true, id: entry.id, duplicate: true, status: entry.status, mark: entry.mark, studentName: entry.studentName, arrivedAt: entry.arrivedAt };
}

function uncertainFaceArrival() {
  const error = new Error('접수 저장 여부를 아직 확인하지 못했어요. 잠시 후 다시 시도해 주세요.');
  error.code = 'FACE_ARRIVAL_UNCERTAIN';
  return error;
}

function addFaceArrival(studentName, requestedDate) {
  const arrivedAt = koreanTimestamp();
  const date = arrivedAt.slice(0, 10);
  const name = String(studentName || '').trim().slice(0, 60);
  if (!name) throw new Error('학생 이름을 확인해 주세요.');
  if (requestedDate !== undefined && date !== requestedDate) throw new Error('날짜가 바뀌었어요. 오늘 날짜로 다시 얼굴을 확인해 주세요.');
  const spreadsheetId = resolveSpreadsheetId(date);
  // Current Sheets and enrolled templates use the roster name, not a shared student ID.
  const key = JSON.stringify([spreadsheetId, date, name]);
  for (const [oldKey, oldDate] of faceUncertainWrites) if (oldDate < date) faceUncertainWrites.delete(oldKey);
  const previousWork = faceArrivalTails.get(key) || Promise.resolve();
  const work = previousWork.then(async () => {
    const sheetInfo = await getFaceSheetInfo(spreadsheetId, true);
    const queue = await listFaceQueue(date, spreadsheetId, sheetInfo);
    const previous = queue.find(entry => entry.studentName === name);
    if (previous) {
      faceUncertainWrites.delete(key);
      return duplicateFaceArrival(previous);
    }
    // An append can reach Sheets even if its response is lost. Do not append again
    // in this process while the outcome is unknown; a retry checks the sheet again.
    if (faceUncertainWrites.has(key)) throw uncertainFaceArrival();
    const monthTab = pickMonthTab(sheetInfo.metadata, date);
    const [header = [], ...rows] = await readValues(`'${monthTab}'!A3:AZ`, spreadsheetId);
    const students = rows.filter(row => String(row?.[1] || '').trim() === name && isRosterName(name));
    if (students.length !== 1) throw new Error(students.length ? '학생 이름이 중복돼요. 사범님이 출석부에서 확인해 주세요.' : '학생을 명단에서 찾을 수 없어요.');
    const col = header.findIndex((cell, index) => index >= 2 && String(cell || '').trim() === String(Number(date.slice(8, 10))));
    if (col < 0) throw new Error(`${monthTab} 탭에서 ${Number(date.slice(8, 10))}일 열을 찾을 수 없어요.`);
    const existingMark = String(students[0][col] || '').trim();
    const alreadyAssigned = ['2', '3', '4', '5'].includes(existingMark);
    const status = alreadyAssigned ? 'assigned' : 'waiting';
    const mark = alreadyAssigned ? existingMark : '';
    const id = crypto.randomUUID();
    const range = encodeURIComponent(`${FACE_QUEUE_TAB}!A:G`);
    try {
      const written = await sheetsRequest(`${spreadsheetEndpoint(spreadsheetId)}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ majorDimension: 'ROWS', values: [[id, date, name, arrivedAt, status, mark, arrivedAt]] })
      });
      if (written.updates?.updatedRows !== 1) throw uncertainFaceArrival();
    } catch (error) {
      if ([400, 401, 403, 404, 429].includes(error.status)) throw error; // Definitive Sheets rejection.
      faceUncertainWrites.set(key, date);
      const reconciled = (await listFaceQueue(date, spreadsheetId, sheetInfo).catch(() => [])).find(entry => entry.studentName === name);
      if (!reconciled) throw uncertainFaceArrival();
      faceUncertainWrites.delete(key);
      return reconciled.id === id
        ? { ...duplicateFaceArrival(reconciled), duplicate: alreadyAssigned }
        : duplicateFaceArrival(reconciled);
    }
    return { ok: true, id, duplicate: alreadyAssigned, status, mark, studentName: name, arrivedAt };
  });
  const tail = work.catch(() => {});
  faceArrivalTails.set(key, tail);
  void tail.then(() => { if (faceArrivalTails.get(key) === tail) faceArrivalTails.delete(key); });
  return work;
}

async function assignFaceQueue(dateStr, ids, mark) {
  if (!['2', '3', '4', '5'].includes(String(mark))) throw new Error('타임을 선택해 주세요.');
  const uniqueIds = [...new Set((Array.isArray(ids) ? ids : []).map(id => String(id)).filter(id => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 100);
  if (!uniqueIds.length) throw new Error('배정할 학생을 선택해 주세요.');
  currentYearOnly(dateStr);
  const id = resolveSpreadsheetId(dateStr);
  const { metadata, sheetId: queueSheetId } = await getFaceSheetInfo(id);
  const queue = await listFaceQueue(dateStr, id, { metadata, sheetId: queueSheetId });
  const selected = queue.filter(entry => uniqueIds.includes(entry.id) && entry.status === 'waiting');
  if (selected.length !== uniqueIds.length) throw new Error('선택한 대기 항목이 변경됐어요. 새로고침 후 다시 선택해 주세요.');
  const monthTab = pickMonthTab(metadata, dateStr);
  const monthSheet = (metadata.sheets || []).find(sheet => sheet.properties?.title === monthTab);
  if (!Number.isInteger(queueSheetId) || !Number.isInteger(monthSheet?.properties?.sheetId)) throw new Error('출석부 시트 정보를 확인해 주세요.');
  const dayNum = String(Number(dateStr.slice(8, 10)));
  const grid = await readValues(`'${monthTab}'!A3:AZ`, id);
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
  await sheetsRequest(`${spreadsheetEndpoint(id)}:batchUpdate`, {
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

async function listRecords(id, metadata = null) {
  metadata ||= await getSheetMetadata(id);
  if (!metadata.sheets?.some(sheet => sheet.properties?.title === SPEC_TAB)) return [];
  const values = await readValues(`${SPEC_TAB}!A2:H`, id);
  return values.map((row, index) => rowToRecord(row, index + 2)).filter(Boolean);
}

// Serialize mutations so retries and row deletions cannot race with appends or edits.
let specBatchTail = Promise.resolve();
function serializeSpecWrite(run) {
  const work = specBatchTail.then(run);
  specBatchTail = work.catch(() => {});
  return work;
}
function saveRecordBatch(records, batchId, id, year) {
  return serializeSpecWrite(async () => {
    const metadata = await getSheetMetadata(id);
    const existing = await listRecords(id, metadata);
    const byId = new Map(existing.map(record => [record.id, record]));
    const updatedAt = new Date().toISOString();
    const requested = new Map();
    for (const value of records) {
      // The year salt preserves existing 2026 IDs and avoids collisions with new files.
      const prefix = year === LEGACY_SHEET_YEAR ? 'spec' : `spec:${year}`;
      const digest = crypto.createHash('sha256').update(`${prefix}:${batchId}:${JSON.stringify(value)}`).digest('hex');
      const recordId = `${digest.slice(0,8)}-${digest.slice(8,12)}-4${digest.slice(13,16)}-8${digest.slice(17,20)}-${digest.slice(20,32)}`;
      requested.set(recordId, { id: recordId, ...value, updatedAt });
    }
    const missing = [...requested.values()].filter(record => !byId.has(record.id));
    if (missing.length) {
      const values = missing.map(v => [v.id, v.date, v.studentName, v.kind, v.title, v.result, v.memo, v.updatedAt]);
      await ensureDataTab(metadata, SPEC_TAB, SPEC_HEADERS, id);
      await appendValues(`${SPEC_TAB}!A:H`, values, id);
    }
    return { records:[...requested.values()].map(v => byId.get(v.id) || v), created:missing.length, existing:requested.size-missing.length };
  });
}

function pickMonthTab(metadata, dateStr, allowLegacyFallback = false) {
  const titles = (metadata.sheets || []).map(sheet => String(sheet.properties?.title || ''));
  const wanted = `${Number(dateStr.slice(5, 7))}월`;
  if (titles.includes(wanted)) return wanted;
  // Only the existing roster reader keeps its historical fallback. Writes never do.
  if (allowLegacyFallback && sheetYear(dateStr) === LEGACY_SHEET_YEAR) {
    const months = titles.filter(title => /^(?:[1-9]|1[0-2])월$/.test(title));
    if (months.length) return months.sort((a, b) => Number(b.slice(0, -1)) - Number(a.slice(0, -1)))[0];
  }
  throw new Error(`${sheetYear(dateStr)}년 출석부에서 ${wanted} 탭을 찾을 수 없어요.`);
}

async function loadRoster(dateStr = koreanDate(), id = resolveSpreadsheetId(dateStr)) {
  const metadata = await getSheetMetadata(id);
  const monthTab = pickMonthTab(metadata, dateStr, true);
  const rows = await readValues(`'${monthTab}'!A4:B`, id);
  const seen = new Set();
  const names = [];
  const students = [];
  let group = '미분류';
  for (const row of rows) {
    const name = String(row?.[1] || '').trim();
    const groupLabel = [row?.[0], row?.[1]].map(value => String(value || '').trim()).find(value => /^\d{1,2}\s*시부$/.test(value));
    if (groupLabel) group = groupLabel.replace(/\s+/g, '');
    if (!isRosterName(name)) continue;
    if (!seen.has(name)) { seen.add(name); names.push(name); students.push({ name, raw: name, group }); }
  }
  return { monthTab, names, students };
}

async function verifyRosterNames(dateStr, id, names) {
  const roster = new Set((await loadRoster(dateStr, id)).names);
  if (names.some(name => !roster.has(name))) throw new Error('학생을 올해 출석부 명단에서 찾을 수 없어요. 명단을 다시 불러와 주세요.');
}

function isRosterName(name) {
  return Boolean(name && name !== '성명' && !/^\d+(?:\s*시부)?$/.test(name));
}

async function getAttendanceForDate(dateStr) {
  const id = resolveSpreadsheetId(dateStr);
  const metadata = await getSheetMetadata(id);
  const monthTab = pickMonthTab(metadata, dateStr);
  const dayNum = String(Number(String(dateStr || '').slice(8, 10)) || new Date().getDate());
  const grid = await readValues(`'${monthTab}'!A3:AZ`, id);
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
  currentYearOnly(dateStr);
  const id = resolveSpreadsheetId(dateStr);
  const metadata = await getSheetMetadata(id);
  const monthTab = pickMonthTab(metadata, dateStr);
  const dayNum = String(Number(String(dateStr || '').slice(8, 10)) || new Date().getDate());
  const grid = await readValues(`'${monthTab}'!A3:AZ`, id);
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
  await writeValues(`'${monthTab}'!${colLetter}${rowIdx}`, [[String(mark || '')]], id);
}

function hasGoogleCredentials() {
  try { serviceAccount(); return true; } catch { return false; }
}

function isSpecConfigured() {
  return Boolean(String(process.env.SPEC_ADMIN_PIN || '').trim() && configuredSheets().size && hasGoogleCredentials());
}

function authorizeSpec(req, requiredScope = 'coach') {
  const token = String(req.headers['x-spec-session'] || '');
  const entry = specAuthSessions.get(token);
  if (!entry || entry.expiresAt < Date.now()) {
    if (token) specAuthSessions.delete(token);
    return false;
  }
  if (entry.scope !== requiredScope) return false;
  if (!entry.enrollOnly) entry.expiresAt = Date.now() + 6 * 60 * 60 * 1000;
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
  if (error?.code === 'FACE_ARRIVAL_UNCERTAIN') return json(res, 503, { error: error.message });
  if (error?.code === 'SHEET_YEAR_NOT_READY') return json(res, 503, { error: error.message, code: error.code });
  if (error?.code === 'SHEET_YEAR_READ_ONLY' || error?.code === 'SHEET_TAB_LAYOUT') return json(res, 409, { error: error.message, code: error.code });
  console.error('[spec-records]', error?.message || error);
  if (/^(날짜|아이 |학생|타임|배정|이미 |선택한 대기 항목|내용을 입력)/.test(error?.message || '') || error?.message?.includes('찾을 수 없')) {
    return json(res, 400, { error: error.message });
  }
  return json(res, 502, { error: 'Google Sheets 연결을 확인해 주세요. Render의 시트 설정과 권한을 확인해야 합니다.' });
}

const faceStoreDirectory = path.resolve(process.env.FACE_STORE_DIR || path.join(root, '.face-private'));
const faceStoreKey = String(process.env.FACE_STORE_KEY || '');
const hostedRuntime = process.env.NODE_ENV === 'production' || !!process.env.RENDER_SERVICE_ID || !!process.env.RENDER_EXTERNAL_HOSTNAME;
function faceStoreConfigured() {
  if (Buffer.byteLength(faceStoreKey) < 32) return false;
  if (!hostedRuntime) return true;
  if (!process.env.FACE_STORE_DIR) return false;
  try {
    return fs.statSync(faceStoreDirectory).isDirectory() && fs.statSync(faceStoreDirectory).dev !== fs.statSync('/').dev;
  } catch { return false; }
}
const faceStore = createFaceStore({
  directory: faceStoreDirectory,
  // Never derive a biometric encryption key from the human-memorable admin PIN.
  // Hosted deployments must mount a persistent filesystem before the store is enabled.
  secret: faceStoreConfigured() ? faceStoreKey : ''
});
function faceJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(value));
}
async function faceBody(req) {
  try { return await readBody(req, FACE_BODY_BYTES); }
  catch (error) { throw faceError(error.message === 'body too large' ? 413 : 400, '얼굴 등록 요청 크기와 형식을 확인해 주세요.'); }
}
async function currentFaceNames() {
  const roster = await loadRoster(koreanDate());
  return new Set(roster.names || []);
}
function faceStudent(body, names) {
  const name = typeof body?.studentName === 'string' ? body.studentName.trim() : '';
  if (!name || name.length > 80 || !names.has(name)) throw faceError(400, '현재 출석부의 학생을 선택해 주세요.');
  return name;
}
async function handleFaceProfiles(req, res, url, coach = false) {
  const prefix = coach ? '/api/spec/face-profiles' : '/api/face/profiles';
  const auth = specAuthSessions.get(String(req.headers['x-spec-session'] || ''));
  if (url.pathname === prefix && req.method === 'GET') {
    if (auth?.enrollOnly) return faceJson(res, 403, { error: '촬영 전용 세션이에요.' });
    const names = await currentFaceNames();
    const profiles = faceStore.list();
    if (!coach) return faceJson(res, 200, {
      profiles: profiles.filter(item => !item.deletedAt && names.has(item.studentName)).map(item => ({ studentName: item.studentName, vector: item.vector, revision: item.revision })),
      excludedNames: profiles.filter(item => item.deletedAt || !names.has(item.studentName)).map(item => item.studentName)
    });
    const byName = new Map(profiles.map(item => [item.studentName, faceMetadata(item)]));
    for (const name of names) if (!byName.has(name)) byName.set(name, { id: profileId(name), studentName: name, registered: false, hasPhoto: false, deletedAt: '', revision: 0 });
    return faceJson(res, 200, { profiles: [...byName.values()].sort((a, b) => a.studentName.localeCompare(b.studentName, 'ko')) });
  }
  if (!coach && url.pathname === prefix && req.method === 'POST') {
    if (!auth?.enrollUntil || auth.enrollUntil < Date.now()) return faceJson(res, 403, { error: '촬영 인증이 만료됐어요. PIN을 다시 확인해 주세요.' });
    const body = await faceBody(req);
    const name = faceStudent(body, await currentFaceNames());
    if (auth.studentName && auth.studentName !== name) return faceJson(res, 403, { error: '선택한 학생만 촬영할 수 있어요.' });
    return faceJson(res, 200, { profile: faceStore.enroll({ ...body, studentName: name }) });
  }
  const kioskDelete = !coach && url.pathname.match(/^\/api\/face\/profiles\/([a-f0-9]{64})$/);
  if (kioskDelete && req.method === 'DELETE') {
    if (auth?.enrollOnly || !auth?.enrollUntil || auth.enrollUntil < Date.now()) return faceJson(res, 403, { error: 'PIN 확인을 다시 해 주세요.' });
    const body = await faceBody(req);
    const name = faceStudent(body, await currentFaceNames());
    if (profileId(name) !== kioskDelete[1]) throw faceError(400, '학생 선택을 다시 확인해 주세요.');
    return faceJson(res, 200, { profile: faceStore.change(kioskDelete[1], body?.revision, false) });
  }
  if (coach && url.pathname === `${prefix}/capture-session` && req.method === 'POST') {
    const body = await faceBody(req);
    const name = faceStudent(body, await currentFaceNames());
    const profile = faceStore.get(profileId(name));
    if (profile?.deletedAt) throw faceError(409, '삭제된 얼굴은 먼저 복원해 주세요.');
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + 120000;
    specAuthSessions.set(token, { scope: 'face-kiosk', enrollOnly: true, studentName: name, enrollUntil: expiresAt, expiresAt });
    return faceJson(res, 200, { token, studentName: name, revision: profile?.revision || 0, expiresAt });
  }
  const match = coach && url.pathname.match(/^\/api\/spec\/face-profiles\/([a-f0-9]{64})(?:\/(photo|restore))?$/);
  if (match) {
    const [, id, action] = match;
    const profile = faceStore.get(id);
    if (!profile) return faceJson(res, 404, { error: '등록된 얼굴을 찾을 수 없어요.' });
    if (action === 'photo' && req.method === 'GET') {
      if (!profile.snapshot) return faceJson(res, 404, { error: '이전 등록값에는 사진이 없어요.' });
      const bytes = Buffer.from(profile.snapshot.slice(23), 'base64');
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': bytes.length, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' });
      return res.end(bytes);
    }
    if ((!action && req.method === 'DELETE') || (action === 'restore' && req.method === 'POST')) {
      const body = await faceBody(req);
      if (action === 'restore') faceStudent({ studentName: profile.studentName }, await currentFaceNames());
      return faceJson(res, 200, { profile: faceStore.change(id, body?.revision, action === 'restore') });
    }
  }
  return faceJson(res, 404, { error: 'not_found' });
}

const vehicleTracker = createVehicleTracker({
  json,
  readBody,
  isSheetsAvailable: () => Boolean(configuredSheets().size && hasGoogleCredentials()),
  resolveActiveSpreadsheetId: () => {
    try { return resolveSpreadsheetId(koreanDate()); }
    catch { return [...configuredSheets().values()][0] || ''; }
  },
  getSheetMetadata,
  ensureDataTab,
  readValues,
  writeValues,
  sheetsRequest,
  spreadsheetEndpoint
});

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,X-Spec-Session,X-Coach-Token,X-Participant-Token,X-Referee-Token,X-Vehicle-Token' });
    return res.end();
  }

  try {
    if (req.method === 'GET' && url.pathname === '/_app/health') return json(res, 200, { ok: true });
    if (url.pathname.startsWith('/api/poomsae-contest') && await handleContest(req, res, url)) return;
    if (url.pathname.startsWith('/api/vehicles') && await vehicleTracker.handleRequest(req, res, url)) return;

    if (req.method === 'GET' && url.pathname === '/api/spec/status') {
      const today = koreanDate();
      const year = sheetYear(today);
      let yearConnected = false;
      try { yearConnected = Boolean(resolveSpreadsheetId(today)); } catch (_) {}
      return json(res, 200, { configured: isSpecConfigured(), year, yearConnected, annualFitness: year > LEGACY_SHEET_YEAR });
    }

    if (req.method === 'POST' && url.pathname === '/api/spec/auth') {
      if (!isSpecConfigured()) return json(res, 503, { error: 'setup_required' });
      const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map(value => value.trim()).filter(Boolean);
      const ip = forwarded.at(-1) || req.socket.remoteAddress || 'unknown';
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
      specAuthSessions.set(token, { scope, expiresAt: Date.now() + 6 * 60 * 60 * 1000, ...(scope === 'face-kiosk' ? { enrollUntil: Date.now() + 120000 } : {}) });
      return json(res, 200, { token, scope });
    }

    if (url.pathname.startsWith('/api/face/')) {
      if (!authorizeSpec(req, 'face-kiosk')) return json(res, 401, { error: 'unauthorized' });
      if (url.pathname === '/api/face/profiles' || url.pathname.startsWith('/api/face/profiles/')) return await handleFaceProfiles(req, res, url);
      if (specAuthSessions.get(String(req.headers['x-spec-session'] || ''))?.enrollOnly) return faceJson(res, 403, { error: '촬영 전용 세션이에요.' });
      if (req.method === 'GET' && url.pathname === '/api/face/roster') {
        const dateStr = String(url.searchParams.get('date') || '').trim();
        if (dateStr && !isValidDateString(dateStr)) return json(res, 400, { error: '날짜 형식을 확인해 주세요.' });
        return json(res, 200, await loadRoster(dateStr || koreanDate()));
      }
      if (req.method === 'POST' && url.pathname === '/api/face/arrival') {
        const body = await readBody(req);
        const studentName = typeof body?.studentName === 'string' ? body.studentName.trim() : '';
        if (studentName && faceStoreConfigured() && faceStore.get(profileId(studentName))?.deletedAt) return faceJson(res, 409, { error: '삭제된 얼굴은 인식 출석을 할 수 없어요. 사범님께 알려 주세요.' });
        const result = await addFaceArrival(body.studentName, body.date);
        return json(res, result.duplicate ? 200 : 201, result);
      }
      return json(res, 404, { error: 'not_found' });
    }

    if (url.pathname.startsWith('/api/spec/') && url.pathname !== '/api/spec/status' && url.pathname !== '/api/spec/auth') {
      if (!authorizeSpec(req)) return json(res, 401, { error: 'unauthorized' });
      if (url.pathname === '/api/spec/face-profiles' || url.pathname.startsWith('/api/spec/face-profiles/')) return await handleFaceProfiles(req, res, url, true);
      const today = koreanDate();
      const activeYear = sheetYear(today);
      if (url.pathname === '/api/spec/fitness' && await handleAnnualFitness(req, res, url, {
        json, readBody, readValues, writeValues, getSheetMetadata, ensureDataTab, appendValues,
        sheetsRequest, spreadsheetEndpoint, loadRoster, resolveSpreadsheetId, listConfiguredSheets,
        koreanDate: () => today, isValidDateString
      })) return;
      if (url.pathname === '/api/spec/timeline' && await handleAnnualTimeline(req, res, url, {
        json, readBody, readValues, writeValues, getSheetMetadata, ensureDataTab, appendValues,
        resolveSpreadsheetId, listConfiguredSheets
      })) return;

      if (req.method === 'GET' && url.pathname === '/api/spec/roster') {
        const dateStr = String(url.searchParams.get('date') || today).trim();
        if (!isValidDateString(dateStr)) return json(res, 400, { error: '날짜 형식을 확인해 주세요.' });
        const roster = await loadRoster(dateStr);
        return json(res, 200, { ...roster, year: sheetYear(dateStr) });
      }

      if (req.method === 'GET' && url.pathname === '/api/spec/records') {
        const files = listConfiguredSheets(activeYear).reverse();
        const seen = new Set();
        const uniqueFiles = files.filter(({id}) => !seen.has(id) && seen.add(id)).reverse();
        const results = await Promise.allSettled(uniqueFiles.map(async ({year, id}) =>
          (await listRecords(id)).map(record => year === activeYear ? record : { ...record, sourceYear: year })));
        const unavailableYears = uniqueFiles.filter((_, index) => results[index].status === 'rejected').map(file => file.year);
        if (results.length && unavailableYears.length === results.length) throw results[0].reason;
        const recordsById = new Map();
        for (const result of results) if (result.status === 'fulfilled') {
          for (const record of result.value) if (!recordsById.has(record.id)) recordsById.set(record.id, record);
        }
        return json(res, 200, { records: [...recordsById.values()], year: activeYear, unavailableYears });
      }

      if (req.method === 'POST' && url.pathname === '/api/spec/records/batch') {
        const body = await readBody(req, 512 * 1024);
        if (!Array.isArray(body.records) || !body.records.length || body.records.length > 500 || !/^[a-zA-Z0-9_-]{8,120}$/.test(String(body.batchId || ''))) {
          return json(res, 400, {error:'일괄 등록 정보와 등록 번호를 확인해 주세요.'});
        }
        let records;
        try { records = body.records.map(normalizeRecord); }
        catch (error) { return json(res, 400, {error:error.message}); }
        const id = resolveSpreadsheetId(today);
        if (body.year != null && body.year !== activeYear) return json(res, 409, { error: '연도가 바뀌었어요. 출석부를 다시 열고 명단을 확인해 주세요.' });
        if (records.some(record => sheetYear(record.date) > activeYear)) return json(res, 400, { error: '다음 해 참여 기록은 아직 저장할 수 없어요.' });
        if (activeYear > LEGACY_SHEET_YEAR) await verifyRosterNames(today, id, records.map(record => record.studentName));
        return json(res, 200, await saveRecordBatch(records, body.batchId, id, activeYear));
      }

      if (req.method === 'POST' && url.pathname === '/api/spec/records') {
        const body = await readBody(req);
        const value = normalizeRecord(body);
        const spreadsheetId = resolveSpreadsheetId(today);
        if (body.year != null && body.year !== activeYear) return json(res, 409, { error: '연도가 바뀌었어요. 출석부를 다시 열어 주세요.' });
        if (sheetYear(value.date) > activeYear) return json(res, 400, { error: '다음 해 참여 기록은 아직 저장할 수 없어요.' });
        if (activeYear > LEGACY_SHEET_YEAR) await verifyRosterNames(today, spreadsheetId, [value.studentName]);
        const id = crypto.randomUUID();
        const updatedAt = new Date().toISOString();
        const row = [id, value.date, value.studentName, value.kind, value.title, value.result, value.memo, updatedAt];
        await serializeSpecWrite(async () => {
          await ensureDataTab(await getSheetMetadata(spreadsheetId), SPEC_TAB, SPEC_HEADERS, spreadsheetId);
          await appendValues(`${SPEC_TAB}!A:H`, [row], spreadsheetId);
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
        return json(res, 200, { date: dateStr, entries: await listFaceQueue(dateStr, resolveSpreadsheetId(dateStr)) });
      }

      if (req.method === 'POST' && url.pathname === '/api/spec/face-queue/assign') {
        const body = await readBody(req);
        const dateStr = String(body.date || '').trim();
        if (!isValidDateString(dateStr)) return json(res, 400, { error: '날짜 형식을 확인해 주세요.' });
        return json(res, 200, await assignFaceQueue(dateStr, body.ids, body.mark));
      }

      const match = url.pathname.match(/^\/api\/spec\/records\/([0-9a-f-]{36})$/i);
      if (match && (req.method === 'PUT' || req.method === 'DELETE')) {
        const id = resolveSpreadsheetId(today);
        const value = req.method === 'PUT' ? normalizeRecord(await readBody(req)) : null;
        if (value && sheetYear(value.date) > activeYear) return json(res, 400, { error: '다음 해 참여 기록은 아직 저장할 수 없어요.' });
        const changed = await serializeSpecWrite(async () => {
          const metadata = await getSheetMetadata(id);
          const target = (await listRecords(id, metadata)).find(record => record.id === match[1]);
          if (!target) return false;
          const sheetId = await ensureDataTab(metadata, SPEC_TAB, SPEC_HEADERS, id);
          if (value) {
            const updatedAt = new Date().toISOString();
            await writeValues(`${SPEC_TAB}!A${target.rowIndex}:H${target.rowIndex}`, [[target.id, value.date, value.studentName, value.kind, value.title, value.result, value.memo, updatedAt]], id);
          } else {
            if (!Number.isInteger(sheetId)) throw new Error('Spec sheet ID is unavailable');
            await sheetsRequest(`${spreadsheetEndpoint(id)}:batchUpdate`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ requests: [{ deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: target.rowIndex - 1, endIndex: target.rowIndex } } }] })
            });
          }
          return true;
        });
        if (!changed) return json(res, 404, { error: '올해 파일에 없는 기록이에요. 지난 기록은 조회만 할 수 있어요.' });
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'not_found' });
    }

    const match = url.pathname.match(/^\/api\/session\/([A-Z0-9]+)\/(events|join|leave|heartbeat|participants-reset|kick|kick-sync|kick-settings|kick-reset|kick-remove|arena-sync|arena-score|arena-control|referee-connect|referee-leave|referee-action|referees-reset-all|reconnect-phones)$/i);
    if (match) {
      const code = match[1].toUpperCase();
      const action = match[2].toLowerCase();
      const session = getSession(code);
      if (!session) return json(res, 404, { error: 'session_not_found' });
      for (let court = 1; court <= 10; court++) settleArenaClock(session, court);
      if (req.method === 'GET' && action === 'events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.flushHeaders();
        res.write(`retry: 2000\ndata: ${JSON.stringify(sessionSnapshot(session))}\n\n`);
        session.clients.add(res);
        const ping = setInterval(() => {
          if (!res.destroyed) res.write(`event: heartbeat\ndata: ${Date.now()}\n\n`);
        }, 10000);
        res.on('close', () => { clearInterval(ping); session.clients.delete(res); });
        return;
      }
      if (req.method === 'POST' && action === 'join') {
        const data = await readBody(req);
        const id = String(data.id || crypto.randomUUID()).slice(0, 50);
        if (!/^[A-Za-z0-9_-]{1,50}$/.test(id)) return json(res, 400, { error: 'invalid_participant_id' });
        // The QR carries the current join token. Participants-reset rotates it,
        // so an old QR (or a reconnect from a reset phone) can never rejoin;
        // only the new QR the coach shows afterwards lets phones in. A phone
        // that merely dropped (unstable network / accidental exit) still holds
        // the current token, so its reconnect button keeps working.
        if (!safeEqual(data.joinToken || '', session.joinToken || '')) return json(res, 403, { error: 'join_closed' });
        if (session.bannedParticipantIds.has(id)) return json(res, 403, { error: 'join_closed' });
        const existing = session.people[id];
        const existingToken = session.participantTokens.get(id);
        if ((existing || req.headers['x-participant-token']) && !hasCapability(req, 'x-participant-token', existingToken)) {
          return json(res, 403, { error: 'participant_reconnect_forbidden' });
        }
        const requestedTeam = data.team == null ? null : Number(data.team);
        if (requestedTeam !== null && (!Number.isInteger(requestedTeam) || requestedTeam < 1 || requestedTeam > session.kickState.teamCount)) {
          return json(res, 400, { error: 'invalid_team' });
        }
        const occupied = new Set(Object.values(session.people).map(person => person.team));
        const team = existing?.team || requestedTeam || Array.from({ length: session.kickState.teamCount }, (_, i) => i + 1).find(slot => !occupied.has(slot));
        if (!existing && (!team || occupied.has(team))) return json(res, 409, { error: team ? 'team_occupied' : 'teams_full' });
        const participantToken = existingToken || crypto.randomBytes(24).toString('base64url');
        const person = existing || { id, team, name: `${team}팀`, hits: 0, best: 0, power: 0, sensorOverride: null };
        refreshPersonSettings(session, person);
        const seenNow = Date.now();
        person.lastSeen = seenNow;
        if (Number.isFinite(Number(data.battery)) && data.battery !== null && data.battery !== '') {
          person.battery = Math.max(0, Math.min(100, Math.round(Number(data.battery))));
          person.batteryCharging = Boolean(data.batteryCharging);
        }
        session.participantTokens.set(id, participantToken);
        session.participantSeen.set(id, seenNow);
        session.people[id] = person;
        emit(session, sessionSnapshot(session));
        return json(res, 200, { person, participantToken, kickState: session.kickState });
      }
      if (req.method === 'POST' && (action === 'leave' || action === 'heartbeat')) {
        const data = await readBody(req);
        const id = String(data.id || '');
        const expected = session.participantTokens.get(id);
        // Beacon cannot set headers. Its body capability is accepted only for
        // revoking that same participant, never for scoring or coach actions.
        const authorized = hasCapability(req, 'x-participant-token', expected)
          || (action === 'leave' && expected && safeEqual(data.participantToken || '', expected));
        if (!authorized) return json(res, 403, { error: 'participant_token_required' });
        if (action === 'leave') {
          removeParticipant(session, id);
          emit(session, sessionSnapshot(session));
          return json(res, 200, { ok: true });
        }
        const hbNow = Date.now();
        session.participantSeen.set(id, hbNow);
        if (session.people[id]) {
          const person = session.people[id];
          person.lastSeen = hbNow;
          if (Number.isFinite(Number(data.battery)) && data.battery !== null && data.battery !== '') {
            const level = Math.max(0, Math.min(100, Math.round(Number(data.battery))));
            const charging = Boolean(data.batteryCharging);
            const wasLow = typeof person.battery === 'number' && person.battery <= 20 && !person.batteryCharging;
            const isLow = level <= 20 && !charging;
            person.battery = level;
            person.batteryCharging = charging;
            if (wasLow !== isLow) emit(session, sessionSnapshot(session));
          }
        }
        return json(res, 200, { person: session.people[id], kickState: session.kickState });
      }
      if (req.method === 'POST' && action === 'participants-reset') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        session.people = {};
        session.participantTokens.clear();
        session.participantSeen.clear();
        session.bannedParticipantIds.clear();
        // Rotate the QR join token: every QR/reconnect from before this reset
        // is dead. The new token goes only to the coach response, never into
        // the broadcast snapshot phones can read.
        session.joinToken = crypto.randomBytes(18).toString('base64url');
        session.kickState.running = false;
        session.kickState.roundId += 1;
        emit(session, sessionSnapshot(session, 'participants-reset'));
        return json(res, 200, { ...sessionSnapshot(session, 'participants-reset'), joinToken: session.joinToken });
      }
      if (req.method === 'POST' && action === 'kick') {
        const data = await readBody(req);
        const id = String(data.id || '');
        const person = session.people[id];
        if (!person) return json(res, 404, { error: 'participant_not_found' });
        if (!hasCapability(req, 'x-participant-token', session.participantTokens.get(id))) return json(res, 403, { error: 'participant_token_required' });
        session.participantSeen.set(id, Date.now());
        if ((data.roundId !== undefined || session.kickState.roundId > 0) && data.roundId !== session.kickState.roundId) {
          return json(res, 409, { error: 'round_changed', person, kickState: session.kickState });
        }
        const hits = Math.max(0, Math.min(9999, Math.floor(Number(data.hits) || 0)));
        const power = Math.max(0, Math.min(500, Math.round(Number(data.power ?? data.best) || 0)));
        // Cumulative hit count is the sequence: equal retries and older requests
        // must not replace the latest power or publish duplicate score events.
        if (hits > person.hits) {
          person.power = power;
          person.hits = hits;
          person.best = Math.max(person.best, Math.max(0, Math.min(500, Math.round(Number(data.best) || 0))), power);
          emit(session, { type: 'kick', person, roundId: session.kickState.roundId });
        }
        return json(res, 200, { ok: true, person, kickState: session.kickState });
      }
      if (req.method === 'POST' && action === 'kick-settings') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        const data = await readBody(req);
        if (!['global', 'participant', 'restore'].includes(data.scope)) return json(res, 400, { error: 'invalid_settings_scope' });
        if (data.scope !== 'restore' && !validSensorSettings(data)) return json(res, 400, { error: 'invalid_sensor_settings' });
        let targets = [];
        if (data.scope !== 'global') {
          const batch = Object.hasOwn(data, 'participantIds');
          const ids = batch ? data.participantIds : [typeof data.participantId === 'string' ? data.participantId : ''];
          if (batch && (Object.hasOwn(data, 'participantId') || !Array.isArray(ids) || !ids.length || ids.length > KICK_MAX_TEAMS
            || ids.some(id => typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,50}$/.test(id)) || new Set(ids).size !== ids.length)) {
            return json(res, 400, { error: 'invalid_participant_selection' });
          }
          // Resolve every connected identity before mutation: a departed team
          // must never turn a batch into a partial save or target its replacement.
          targets = ids.map(id => Object.hasOwn(session.people, id) && session.participantTokens.has(id) ? session.people[id] : null);
          if (targets.some(person => !person)) return json(res, 404, { error: 'participant_not_found' });
        }
        if (Object.hasOwn(data, 'expectedSettingsVersion')) {
          if (!Number.isInteger(data.expectedSettingsVersion) || data.expectedSettingsVersion < 0) return json(res, 400, { error: 'invalid_settings_version' });
          if (data.expectedSettingsVersion !== session.kickState.settingsVersion) {
            return json(res, 409, { error: 'settings_changed', ...sessionSnapshot(session, 'kick-settings') });
          }
        }
        if (data.scope === 'global') {
          applyGlobalSensorSettings(session, data);
        } else {
          for (const person of targets) {
            person.sensorOverride = data.scope === 'restore' ? null : sensorSettings(data);
            refreshPersonSettings(session, person);
          }
          session.kickState.settingsVersion += 1;
        }
        const snapshot = sessionSnapshot(session, 'kick-settings');
        emit(session, snapshot);
        return json(res, 200, snapshot);
      }
      if (req.method === 'POST' && action === 'kick-sync') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        const data = await readBody(req);
        // Older coach clients may explicitly save settings here. Validate the
        // complete request before changing running/team state, and clear all
        // overrides just like an explicit global save.
        if (!validSensorSettings(data, true)) return json(res, 400, { error: 'invalid_sensor_settings' });
        if (Object.keys(SENSOR_BOUNDS).some(key => Object.hasOwn(data, key))) {
          applyGlobalSensorSettings(session, { ...session.kickState, ...sensorSettings(data) });
        }
        if (typeof data.running === 'boolean') session.kickState.running = data.running;
        if (Number.isFinite(data.teamCount)) {
          const highestOccupied = Math.max(1, ...Object.values(session.people).map(person => person.team));
          session.kickState.teamCount = Math.max(highestOccupied, Math.max(1, Math.min(KICK_MAX_TEAMS, Math.floor(data.teamCount))));
        }
        const snapshot = sessionSnapshot(session, 'kick-sync');
        emit(session, snapshot);
        return json(res, 200, snapshot);
      }
      if (req.method === 'POST' && action === 'reconnect-phones') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        const data = await readBody(req).catch(() => ({}));
        const mode = ['kick', 'referee'].includes(data.mode) ? data.mode : 'all';
        const team = Number.isInteger(Number(data.team)) && Number(data.team) >= 1 ? Number(data.team) : null;
        const personId = typeof data.personId === 'string' && data.personId.trim() ? data.personId.trim() : null;
        const court = Number.isInteger(Number(data.court)) && Number(data.court) >= 1 && Number(data.court) <= 10 ? Number(data.court) : null;
        const requestedAt = Date.now();
        emit(session, { type: 'reconnect-request', mode, team, personId, court, requestedAt, people: session.people, kickState: session.kickState, arenas: session.arenas });
        return json(res, 200, { ok: true, mode, team, personId, court, requestedAt, people: session.people, kickState: session.kickState, arenas: session.arenas });
      }
      if (req.method === 'POST' && action === 'kick-reset') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        session.kickState.running = false;
        session.kickState.roundId += 1;
        for (const person of Object.values(session.people)) {
          person.hits = 0;
          person.best = 0;
          person.power = 0;
        }
        emit(session, { type: 'kick-reset', people: session.people, kickState: session.kickState });
        return json(res, 200, { ok: true, people: session.people, kickState: session.kickState });
      }
      if (req.method === 'POST' && action === 'kick-remove') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        const data = await readBody(req);
        let targetId = typeof data.id === 'string' && Object.hasOwn(session.people, data.id) ? data.id : '';
        if (!targetId && Number.isInteger(Number(data.team))) {
          const found = Object.values(session.people).find(p => p.team === Number(data.team));
          if (found) targetId = found.id;
        }
        if (!targetId || !session.people[targetId]) return json(res, 404, { error: 'participant_not_found' });
        // A coach-removed phone stays out until the next participants-reset
        // opens a new QR; accidental drops never land on this list.
        session.bannedParticipantIds.add(targetId);
        removeParticipant(session, targetId);
        const snapshot = sessionSnapshot(session, 'kick-remove');
        emit(session, snapshot);
        return json(res, 200, { ok: true, ...snapshot });
      }
      if (req.method === 'POST' && action === 'referees-reset-all') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        for (let court = 1; court <= 10; court++) {
          const arena = session.arenas[court], room = courtRuntime(session, court);
          if (arena.active && arena.deadline) arena.remainingMs = Math.max(0, arena.deadline - Date.now());
          arena.active = false;
          arena.deadline = 0;
          room.seats.clear();
          room.votes.clear();
          arena.connectedReferees = 0;
          arena.refereeGeneration += 1;
          arena.scoreEpoch += 1;
          arena.updatedAt = Date.now();
          arena.revision += 1;
        }
        emit(session, { type: 'arena', arenas: session.arenas });
        return json(res, 200, { ok: true, arenas: session.arenas });
      }
      if (req.method === 'POST' && action === 'referee-action') {
        const data = await readBody(req), court = Number(data.court);
        if (!Number.isInteger(court) || court < 1 || court > 10) return json(res, 400, { error: 'invalid_court' });
        const arena = session.arenas[court], room = courtRuntime(session, court), seat = refereeSeat(req, room);
        if (!seat) return json(res, 403, { error: 'referee_token_required' });
        if (!['undo', 'pause', 'resume', 'reset'].includes(data.command)) return json(res, 400, { error: 'invalid_arena_command' });
        if (Object.hasOwn(data, 'requestId') && !/^[A-Za-z0-9_-]{8,100}$/.test(String(data.requestId))) return json(res, 400, { error: 'invalid_request_id' });
        const reqKey = `ref:${seat}:action:${data.requestId}`;
        if (data.requestId && room.requests.has(reqKey)) return json(res, 200, { arena, duplicate: true });
        if (data.command === 'undo') {
          const before = room.history.pop();
          if (before) Object.assign(arena, before);
          arena.scoreEpoch += 1;
          room.votes.clear();
          arenaNotice(session, court);
        } else if (data.command === 'reset') {
          if (arena.active && arena.deadline) arena.remainingMs = Math.max(0, arena.deadline - Date.now());
          arena.blueScore = 0;
          arena.redScore = 0;
          arena.bluePenalties = 0;
          arena.redPenalties = 0;
          room.history = [];
          room.votes.clear();
          arena.scoreEpoch += 1;
          arenaNotice(session, court);
        } else {
          if (arena.active && arena.deadline) arena.remainingMs = Math.max(0, arena.deadline - Date.now());
          const nextActive = data.command === 'resume';
          if (nextActive && arena.remainingMs <= 0) arena.remainingMs = arena.seconds * 1000;
          arena.active = nextActive;
          arena.deadline = arena.active ? Date.now() + arena.remainingMs : 0;
          arena.scoreEpoch += 1;
          room.votes.clear();
          arenaNotice(session, court);
        }
        if (data.requestId) { room.requests.set(reqKey, Date.now()); if (room.requests.size > 1000) room.requests.delete(room.requests.keys().next().value); }
        return json(res, 200, { arena });
      }
      if (req.method === 'POST' && action === 'referee-connect') {
        const data = await readBody(req);
        const court = Number(data.court);
        if (!Number.isInteger(court) || court < 1 || court > 10) return json(res, 400, { error: 'invalid_court' });
        const room = courtRuntime(session, court), arena = session.arenas[court];
        let seat = refereeSeat(req, room);
        if (!seat && !hasCapability(req, 'x-referee-token', session.refereeTokens[court])) {
          return json(res, 403, { error: 'referee_token_required' });
        }
        if (!seat) {
          seat = Array.from({ length: arena.refereeCount }, (_, i) => i + 1).find(i => !room.seats.has(i));
          if (!seat) return json(res, 409, { error: 'referees_full' });
          room.seats.set(seat, crypto.randomBytes(24).toString('base64url'));
          arena.connectedReferees = room.seats.size; arenaNotice(session, court);
        }
        return json(res, 200, { arenas: session.arenas, refereeCredential: room.seats.get(seat), seat });
      }
      if (req.method === 'POST' && action === 'referee-leave') {
        const data = await readBody(req), court = Number(data.court);
        if (!Number.isInteger(court) || court < 1 || court > 10) return json(res, 400, { error: 'invalid_court' });
        const room = courtRuntime(session, court), seat = refereeSeat(req, room);
        if (!seat) return json(res, 403, { error: 'referee_token_required' });
        room.seats.delete(seat); room.votes.clear();
        session.arenas[court].scoreEpoch += 1;
        session.arenas[court].connectedReferees = room.seats.size; arenaNotice(session, court);
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && action === 'arena-sync') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        const data = await readBody(req);
        const court = Number(data.court);
        if (!Number.isInteger(court) || court < 1 || court > 10) return json(res, 400, { error: 'invalid_court' });
        const arena = session.arenas[court], room = courtRuntime(session, court);
        for (const [key, min, max] of [['seconds', 1, 999], ['remainingMs', 0, 999000], ['refereeCount', 1, 5], ['round', 1, 99], ['blueScore', 0, 99999], ['redScore', 0, 99999]]) {
          if (Object.hasOwn(data, key) && (!Number.isFinite(data[key]) || data[key] < min || data[key] > max || (['refereeCount', 'round', 'blueScore', 'redScore'].includes(key) && !Number.isInteger(data[key])))) return json(res, 400, { error: 'invalid_arena_settings' });
        }
        // Older clients may still send agreementMs; the window is never configurable.
        const settingsChanged = data.resetReferees === true || (Object.hasOwn(data, 'refereeCount') && data.refereeCount !== arena.refereeCount);
        if (settingsChanged && arena.active) return json(res, 409, { error: 'pause_before_settings' });
        if (!data.resetReferees && Object.hasOwn(data, 'refereeCount') && data.refereeCount < Math.max(0, ...room.seats.keys())) return json(res, 409, { error: 'referee_seats_occupied' });
        if (data.resetReferees === true) { room.seats.clear(); arena.connectedReferees = 0; arena.refereeGeneration += 1; }
        const wasActive = arena.active;
        if (wasActive && arena.deadline) arena.remainingMs = Math.max(0, arena.deadline - Date.now());
        for (const key of ['seconds', 'remainingMs', 'refereeCount', 'round', 'blueScore', 'redScore']) if (Object.hasOwn(data, key)) arena[key] = data[key];
        for (const key of ['blueName', 'redName']) if (Object.hasOwn(data, key)) arena[key] = String(data[key]).slice(0, 24);
        if (typeof data.active === 'boolean') arena.active = data.active;
        if (Object.hasOwn(data, 'seconds') && !Object.hasOwn(data, 'remainingMs') && !arena.active) arena.remainingMs = arena.seconds * 1000;
        if (arena.active && arena.remainingMs <= 0) arena.remainingMs = arena.seconds * 1000;
        arena.deadline = arena.active ? Date.now() + arena.remainingMs : 0;
        if (settingsChanged || (wasActive && !arena.active) || Object.hasOwn(data, 'blueScore') || Object.hasOwn(data, 'redScore')) { room.votes.clear(); arena.scoreEpoch += 1; }
        if (Object.hasOwn(data, 'blueScore') || Object.hasOwn(data, 'redScore')) {
          if (data.blueScore === 0) arena.bluePenalties = 0;
          if (data.redScore === 0) arena.redPenalties = 0;
          room.history = [];
        }
        arenaNotice(session, court);
        return json(res, 200, { arenas: session.arenas });
      }
      if (req.method === 'POST' && action === 'arena-control') {
        if (!hasCapability(req, 'x-coach-token', session.coachToken)) return json(res, 403, { error: 'coach_token_required' });
        const data = await readBody(req), court = Number(data.court);
        if (!Number.isInteger(court) || court < 1 || court > 10) return json(res, 400, { error: 'invalid_court' });
        const arena = session.arenas[court], room = courtRuntime(session, court);
        if (!['pause', 'resume', 'undo', 'reset'].includes(data.command)) return json(res, 400, { error: 'invalid_arena_command' });
        if (Object.hasOwn(data, 'requestId') && !/^[A-Za-z0-9_-]{8,100}$/.test(String(data.requestId))) return json(res, 400, { error: 'invalid_request_id' });
        const key = `coach:control:${data.requestId}`;
        if (data.requestId && room.requests.has(key)) return json(res, 200, { arena, duplicate: true });
        if (data.command === 'undo') {
          const before = room.history.pop();
          if (before) Object.assign(arena, before);
          arena.scoreEpoch += 1; room.votes.clear(); arenaNotice(session, court);
        } else {
          if (data.command === 'reset' && arena.active) return json(res, 409, { error: 'pause_before_reset' });
          if (data.command === 'resume' && arena.remainingMs <= 0) return json(res, 409, { error: 'reset_clock_first' });
          if (arena.active && arena.deadline) arena.remainingMs = Math.max(0, arena.deadline - Date.now());
          const wasActive = arena.active;
          arena.active = data.command === 'resume';
          if (data.command === 'reset') { arena.blueScore = arena.redScore = 0; arena.bluePenalties = arena.redPenalties = 0; arena.remainingMs = arena.seconds * 1000; room.history = []; arena.scoreEpoch += 1; }
          if (wasActive && !arena.active && data.command !== 'reset') arena.scoreEpoch += 1;
          arena.deadline = arena.active ? Date.now() + arena.remainingMs : 0;
          if (data.command !== 'resume') room.votes.clear();
          arenaNotice(session, court);
        }
        if (data.requestId) { room.requests.set(key, Date.now()); if (room.requests.size > 1000) room.requests.delete(room.requests.keys().next().value); }
        return json(res, 200, { arena });
      }
      if (req.method === 'POST' && action === 'arena-score') {
        const data = await readBody(req);
        const court = Number(data.court);
        if (!Number.isInteger(court) || court < 1 || court > 10) return json(res, 400, { error: 'invalid_court' });
        settleArenaClock(session, court);
        const arena = session.arenas[court], room = courtRuntime(session, court);
        const coach = hasCapability(req, 'x-coach-token', session.coachToken), seat = refereeSeat(req, room);
        const legacy = arena.refereeCount === 1 && hasCapability(req, 'x-referee-token', session.refereeTokens[court]);
        const kind = data.kind === undefined ? 'score' : data.kind;
        const penalty = kind === 'penalty';
        // Penalties always require an issued seat, never a coach or shared-QR bypass.
        if ((penalty && !seat) || (!coach && !seat && !legacy)) {
          return json(res, 403, { error: 'referee_token_required' });
        }
        const side = data.side, delta = data.delta;
        if (!['score', 'penalty'].includes(kind) || !['red', 'blue'].includes(side) || !Number.isInteger(delta) || !(penalty ? [1, 2] : [1, 2, 3, 4, 6, -1, -2, -3]).includes(delta)) return json(res, 400, { error: 'invalid_score' });
        if ((penalty || (!coach && !legacy)) && !/^[A-Za-z0-9_-]{8,100}$/.test(String(data.requestId || ''))) return json(res, 400, { error: 'request_id_required' });
        if (Object.hasOwn(data, 'requestId') && !/^[A-Za-z0-9_-]{8,100}$/.test(String(data.requestId))) return json(res, 400, { error: 'invalid_request_id' });
        const requestKey = `${coach && !penalty ? 'coach' : seat || 1}:score:${data.requestId}`;
        // Check lifecycle before idempotency so stale retries cannot appear accepted.
        // Epoch-less shared QR requests remain compatible only before invalidation.
        if ((penalty || !coach) && data.scoreEpoch !== arena.scoreEpoch && !(legacy && !penalty && data.scoreEpoch === undefined && arena.scoreEpoch === 0)) return json(res, 409, { error: 'score_epoch_changed' });
        if (!arena.active) return json(res, 409, { error: 'match_not_active', message: '사범님이 경기를 시작한 뒤 점수를 입력할 수 있어요.' });
        if (data.requestId && room.requests.has(requestKey)) return json(res, 200, { arena, duplicate: true });
        if (delta < 0 && !coach) return json(res, 403, { error: 'use_coach_undo' });
        let applied = false, votes = 1, required = (Math.floor(arena.refereeCount / 2) + 1);
        const scoringSide = penalty ? (side === 'blue' ? 'red' : 'blue') : side;
        if (coach && !penalty) { changeArenaScore(session, court, side, delta); applied = true; }
        else {
          const now = Date.now(), voteKey = `${kind}:${side}:${delta}`;
          for (const [key, value] of room.votes) if (value.expiresAt <= now) room.votes.delete(key);
          let group = room.votes.get(voteKey);
          if (!group) { group = { seats: new Set(), expiresAt: now + 1000, applied: false }; room.votes.set(voteKey, group); }
          group.seats.add(seat || 1); votes = group.seats.size;
          // Keep the accepted group until its ORIGINAL deadline: late votes cannot
          // create a second award, and repeated votes cannot extend the window.
          if (!group.applied && votes >= required) { group.applied = true; changeArenaScore(session, court, scoringSide, delta, penalty ? side : null); applied = true; }
        }
        if (data.requestId) { room.requests.set(requestKey, Date.now()); if (room.requests.size > 1000) room.requests.delete(room.requests.keys().next().value); }
        return json(res, 200, { arena, applied, votes, required });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/session') {
      const data = await readBody(req);
      if (Object.hasOwn(data, 'kickDefaults') && !validSensorSettings(data.kickDefaults)) return json(res, 400, { error: 'invalid_sensor_settings' });
      const code = crypto.randomBytes(6).toString('hex').toUpperCase();
      const coachToken = crypto.randomBytes(32).toString('base64url');
      const refereeTokens = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [index + 1, crypto.randomBytes(24).toString('base64url')]));
      const session = { code, coachToken, joinToken: crypto.randomBytes(18).toString('base64url'), bannedParticipantIds: new Set(), refereeTokens, refereeRooms: new Map(), participantTokens: new Map(), participantSeen: new Map(), people: {}, arenas: createInitialArenas(), kickState: createInitialKickState(), clients: new Set(), created: Date.now() };
      // Defaults are initialized before the session/link is published, so a
      // late reconnect or incoming participant can never be overwritten.
      if (data.kickDefaults) Object.assign(session.kickState, sensorSettings(data.kickDefaults));
      sessions.set(code, session);
      setTimeout(() => {
        const value = sessions.get(code);
        if (value && Date.now() - value.created > 8 * 60 * 60 * 1000) {
          for (const client of value.clients) client.end();
          sessions.delete(code);
        }
      }, 8 * 60 * 60 * 1000);
      return json(res, 200, { code, coachToken, joinToken: session.joinToken, refereeTokens, arenas: session.arenas, kickState: session.kickState });
    }

    if (req.method === 'GET') {
      let file = decodeURIComponent(url.pathname === '/join' ? '/index.html' : url.pathname === '/face-kiosk' ? '/face-kiosk.html' : url.pathname === '/vehicle-gps' ? '/vehicle-gps.html' : url.pathname);
      if (file === '/') file = '/index.html';
      if (!publicFiles.has(file)) return json(res, 404, { error: 'not_found' });
      const resolved = path.resolve(root, `.${file}`);
      if (!resolved.startsWith(root + path.sep)) return json(res, 404, { error: 'not_found' });
      if (poomsaePublicFiles.has(file)) {
        try {
          const stat = fs.lstatSync(resolved);
          const real = fs.realpathSync(resolved);
          if (!stat.isFile() || stat.isSymbolicLink() || !real.startsWith(poomsaeAssetRoot + path.sep)) return json(res, 404, { error: 'not_found' });
        } catch { return json(res, 404, { error: 'not_found' }); }
      }
      fs.readFile(resolved, (error, buffer) => {
        if (error) return json(res, 404, { error: 'not_found' });
        if (poomsaePublicFiles.has(file) && !isWebp(buffer)) return json(res, 404, { error: 'not_found' });
        res.writeHead(200, { 'Content-Type': types[path.extname(resolved)] || 'application/octet-stream', 'Cache-Control': 'no-cache' , 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' });
        res.end(buffer);
      });
      return;
    }
    return json(res, 404, { error: 'not_found' });
  } catch (error) {
    if (error.faceStatus) return faceJson(res, error.faceStatus, { error: error.message });
    if (url.pathname.startsWith('/api/face/')) {
      if (error.code === 'SHEET_YEAR_NOT_READY' || error.code === 'SHEET_YEAR_READ_ONLY' || error.code === 'SHEET_TAB_LAYOUT') {
        return json(res, error.code === 'SHEET_YEAR_NOT_READY' ? 503 : 409, { error: error.message, code: error.code });
      }
      if (/^(날짜|아이 |학생|타임|배정|이미 |선택한 대기 항목|내용을 입력)/.test(error?.message || '') || error?.message?.includes('찾을 수 없')) {
        return json(res, 400, { error: error.message });
      }
      return faceJson(res, 503, { error: '얼굴 출석을 처리하지 못했어요. 출석부 연결을 확인해 주세요.' });
    }
    if (url.pathname.startsWith('/api/spec/')) return apiError(res, error);
    if (!res.headersSent) return json(res, 400, { error: 'bad_request' });
    return res.end();
  }
});

server.listen(port, '0.0.0.0', () => console.log(`Dojang studio listening on ${port}`));
