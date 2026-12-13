'use strict';
// Annual timeline storage. Mount ONLY after mandatory coach authorization
// (the /api/spec/ route in server.js); participant names are student data,
// so there is deliberately no public read or write path here.
// Items live in a dedicated tab of the same per-year spreadsheet the
// spec/attendance records use, written through the existing Google
// service-account credentials. No new credential is introduced.
const TAB = '연간타임라인';
const HEADERS = ['ID', '연도', '월', '날짜', '제목', '분류', '상태', '목표인원', '실제인원', '참여자', '메모', '수정일'];
const CATEGORIES = ['정규 프로그램', '특별 행사', '심사·승급', '대회·시범', '방학 특강'];
const STATUSES = ['done', 'active', 'planned'];
const locks = new Map();
const fail = (status, message) => { throw Object.assign(new Error(message), { timelineStatus: status }); };
const range = suffix => `'${TAB}'!${suffix}`;

async function serial(id, fn) {
  const previous = locks.get(id) || Promise.resolve();
  const next = previous.catch(() => {}).then(fn);
  locks.set(id, next);
  try { return await next; } finally { if (locks.get(id) === next) locks.delete(id); }
}

function validateItem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail(400, '타임라인 항목을 확인해 주세요.');
  const id = String(raw.id || '');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) fail(400, '타임라인 항목 번호를 확인해 주세요.');
  const year = raw.year, month = raw.month;
  if (!Number.isInteger(year) || year < 2020 || year > 2099) fail(400, '연도를 확인해 주세요.');
  if (!Number.isInteger(month) || month < 1 || month > 12) fail(400, '월을 확인해 주세요.');
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title || title.length > 80) fail(400, '프로그램·행사 이름을 확인해 주세요.');
  if (!CATEGORIES.includes(raw.category)) fail(400, '분류를 확인해 주세요.');
  if (!STATUSES.includes(raw.status)) fail(400, '진행 상태를 확인해 주세요.');
  const count = value => {
    if (value === undefined || value === null || value === '') return 0;
    if (!Number.isInteger(value) || value < 0 || value > 9999) fail(400, '인원 수를 확인해 주세요.');
    return value;
  };
  let participants = [];
  if (raw.participants !== undefined) {
    if (!Array.isArray(raw.participants) || raw.participants.length > 500) fail(400, '참여자 명단을 확인해 주세요.');
    participants = [...new Set(raw.participants.map(name => {
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 60) fail(400, '참여자 이름을 확인해 주세요.');
      return name.trim();
    }))];
  }
  const day = raw.day === undefined ? '' : String(raw.day).trim();
  if (day.length > 20) fail(400, '날짜·주차를 확인해 주세요.');
  const memo = raw.memo === undefined ? '' : String(raw.memo).trim();
  if (memo.length > 500) fail(400, '메모를 확인해 주세요.');
  const targetCount = count(raw.targetCount);
  const actualCount = participants.length ? participants.length : count(raw.actualCount);
  return { id, year, month, day, title, category: raw.category, status: raw.status, targetCount, actualCount, participants, memo };
}

function encode(item, updatedAt) {
  return [item.id, item.year, item.month, item.day, item.title, item.category, item.status,
    item.targetCount, item.actualCount, JSON.stringify(item.participants), item.memo, updatedAt];
}

function decode(row) {
  if (!row || !row[0] || !row[4]) return null;
  let participants = [];
  try { const parsed = JSON.parse(row[9] || '[]'); if (Array.isArray(parsed)) participants = parsed.filter(name => typeof name === 'string'); } catch (_) {}
  const item = {
    id: String(row[0]), year: Number(row[1]), month: Number(row[2]), day: String(row[3] || ''),
    title: String(row[4]), category: String(row[5] || CATEGORIES[0]), status: String(row[6] || 'planned'),
    targetCount: Number(row[7]) || 0, actualCount: Number(row[8]) || 0, participants,
    memo: String(row[10] || ''), updatedAt: String(row[11] || '')
  };
  try { return { ...validateItem(item), updatedAt: item.updatedAt }; } catch (_) { return null; }
}

async function rowsFor(d, id, create = false) {
  const metadata = await d.getSheetMetadata(id);
  const exists = (metadata.sheets || []).some(sheet => sheet.properties?.title === TAB);
  if (!exists && !create) return [];
  if (!exists) await d.ensureDataTab(metadata, TAB, HEADERS, id);
  const rows = await d.readValues(range('A1:L'), id);
  if (!Array.isArray(rows) || !HEADERS.every((header, index) => rows[0]?.[index] === header)) {
    fail(409, '연간타임라인 탭 형식을 확인해 주세요. 기존 자료는 변경하지 않았어요.');
  }
  return rows.slice(1);
}

function spreadsheetForYear(d, year) {
  try {
    return d.resolveSpreadsheetId(`${year}-01-01`);
  } catch (error) {
    // Coded year errors carry a safe Korean message and no spreadsheet ID.
    if (error?.code === 'SHEET_YEAR_NOT_READY') fail(503, error.message);
    throw error;
  }
}

async function handleAnnualTimeline(req, res, url, d) {
  if (url.pathname !== '/api/spec/timeline') return false;
  // The parent route supplies coach authentication; this module never issues sessions.
  res.setHeader?.('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const files = d.listConfiguredSheets(2099);
      const seen = new Set();
      const uniqueFiles = files.filter(({ id }) => !seen.has(id) && seen.add(id));
      const byId = new Map();
      const results = await Promise.allSettled(uniqueFiles.map(async ({ id }) =>
        (await rowsFor(d, id)).map(decode).filter(Boolean)));
      const unavailableYears = uniqueFiles.filter((_, index) => results[index].status === 'rejected')
        .map(file => file.year);
      if (results.length && unavailableYears.length === results.length) throw results[0].reason;
      for (const result of results) {
        if (result.status !== 'fulfilled') continue;
        for (const item of result.value) {
          const previous = byId.get(item.id);
          if (!previous || String(item.updatedAt) >= String(previous.updatedAt)) byId.set(item.id, item);
        }
      }
      d.json(res, 200, { ok: true, items: [...byId.values()], unavailableYears });
      return true;
    }
    if (req.method !== 'POST') { d.json(res, 405, { error: 'GET 또는 POST 요청이 필요해요.' }); return true; }
    let body;
    try { body = await d.readBody(req, 256 * 1024); } catch { fail(400, '요청 내용을 확인해 주세요.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body) || !['upsert', 'delete'].includes(body.action)) {
      fail(400, '타임라인 작업을 확인해 주세요.');
    }
    if (body.action === 'upsert') {
      const item = validateItem(body.item);
      const id = spreadsheetForYear(d, item.year);
      const updatedAt = new Date().toISOString();
      await serial(id, async () => {
        const rows = await rowsFor(d, id, true);
        const index = rows.findIndex(row => String(row[0]) === item.id);
        if (index >= 0) await d.writeValues(range(`A${index + 2}:L${index + 2}`), [encode(item, updatedAt)], id);
        else await d.appendValues(range('A:L'), [encode(item, updatedAt)], id);
      });
      d.json(res, 200, { ok: true, item: { ...item, updatedAt } });
      return true;
    }
    // delete: blank the row in the item-year file, mirroring annual-fitness.
    const itemId = String(body.id || '');
    const year = body.year;
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(itemId) || !Number.isInteger(year) || year < 2020 || year > 2099) {
      fail(400, '삭제할 항목을 확인해 주세요.');
    }
    const id = spreadsheetForYear(d, year);
    await serial(id, async () => {
      const rows = await rowsFor(d, id);
      const index = rows.findIndex(row => String(row[0]) === itemId);
      if (index >= 0) await d.writeValues(range(`A${index + 2}:L${index + 2}`), [Array(HEADERS.length).fill('')], id);
    });
    d.json(res, 200, { ok: true });
    return true;
  } catch (error) {
    if (error?.timelineStatus) { d.json(res, error.timelineStatus, { error: error.message }); return true; }
    // Never echo upstream errors: they can carry spreadsheet IDs or tokens.
    console.error('[annual-timeline]', error?.message || error);
    d.json(res, 503, { error: '연간 타임라인 서버 저장에 연결하지 못했어요. 기기 저장은 유지됩니다.' });
    return true;
  }
}

module.exports = { handleAnnualTimeline, validateItem, TAB, HEADERS };
