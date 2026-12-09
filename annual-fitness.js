'use strict';
// Mount ONLY after mandatory coach authorization. No public record endpoint.
// Every dependency that touches Sheets MUST honor its explicit final file ID.
const { randomUUID } = require('node:crypto');
const TAB = '체력측정';
const HEADERS = ['ID', '날짜', '부별', '이름', '분류', '종목', '시간', '횟수', '단위', '짝', '메모', '수정일'];
const EVENTS = ['이중뛰기', '모아뛰기', '구보뛰기', '번갈아뛰기', '8자마라톤'];
const DURATIONS = ['30초', '60초', '120초'];
const locks = new Map();
const fail = (status, message) => { throw Object.assign(new Error(message), { fitnessStatus: status }); };
const range = suffix => `'${TAB}'!${suffix}`;
async function serial(id, fn) {
  const previous = locks.get(id) || Promise.resolve();
  const next = previous.catch(() => {}).then(fn);
  locks.set(id, next);
  try { return await next; } finally { if (locks.get(id) === next) locks.delete(id); }
}
function decode(row, year) {
  if (!row[0] || !row[3]) return null;
  return { id: String(row[0]), date: String(row[1]), group: String(row[2] || ''), name: String(row[3]), category: String(row[4] || '줄넘기'), event: String(row[5] || ''), duration: String(row[6] || ''), value: Number(row[7]), unit: String(row[8] || '회'), partner: String(row[9] || ''), memo: String(row[10] || ''), year, source: 'annual' };
}
function encode(rec) {
  return [rec.id, rec.date, rec.group, rec.name, rec.category, rec.event, rec.duration, rec.value, rec.unit, rec.partner || '', rec.memo || '', new Date().toISOString()];
}
async function rowsFor(d, id, create = false) {
  const metadata = await d.getSheetMetadata(id);
  const exists = (metadata.sheets || []).some(s => s.properties?.title === TAB);
  if (!exists && !create) return [];
  if (!exists) await d.ensureDataTab(metadata, TAB, HEADERS, id);
  const rows = await d.readValues(range('A1:L'), id);
  if (!Array.isArray(rows) || !HEADERS.every((h, i) => rows[0]?.[i] === h)) fail(409, '측정 탭 형식을 확인해 주세요. 기존 자료는 변경하지 않았어요.');
  return rows.slice(1);
}
async function rosterFor(d, date, id) {
  const roster = await d.loadRoster(date, id);
  const input = Array.isArray(roster.students) ? roster.students : roster.names || [];
  const students = input.map(s => typeof s === 'string' ? { name: s, group: '미분류' } : { name: String(s.name || '').trim(), group: String(s.group || '미분류').trim() }).filter(s => s.name);
  return { students, monthTab: roster.monthTab || '' };
}
function validateRecord(body, today, d) {
  const date = typeof body.date === 'string' ? body.date : '';
  if (!d.isValidDateString(date) || date.slice(0, 4) !== today.slice(0, 4) || date > today) fail(400, '올해의 오늘 이전 측정일만 저장할 수 있어요. 이전 연도 기록은 읽기 전용이에요.');
  if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 100) fail(400, '출석부 이름을 확인해 주세요.');
  if (!EVENTS.includes(body.event) || !DURATIONS.includes(body.duration) || typeof body.value !== 'number' || !Number.isSafeInteger(body.value) || body.value < 0 || body.value > 1000000) fail(400, '종목, 측정 시간과 횟수를 확인해 주세요.');
  if (body.category !== undefined && body.category !== '줄넘기') fail(400, '지원하지 않는 측정 분류예요.');
  if (body.unit !== undefined && body.unit !== '회') fail(400, '측정 단위를 확인해 주세요.');
  return { date, name: body.name.trim(), group: typeof body.group === 'string' ? body.group.trim() : '', category: '줄넘기', event: body.event, duration: body.duration, value: body.value, unit: '회' };
}
async function handleAnnualFitness(req, res, url, d) {
  if (url.pathname !== '/api/spec/fitness') return false;
  // The parent route supplies authentication; this module never issues sessions.
  res.setHeader?.('Cache-Control', 'no-store');
  try {
    const today = d.koreanDate();
    const year = Number(today.slice(0, 4));
    if (!d.isValidDateString(today) || year < 2027) fail(409, '연도별 측정 기록은 2027년부터 사용해요.');
    if (req.method === 'GET') {
      const date = url.searchParams.get('date') || today;
      if (!d.isValidDateString(date) || date.slice(0, 4) !== today.slice(0, 4) || date > today) fail(400, '올해 측정일을 확인해 주세요.');
      const id = d.resolveSpreadsheetId(date);
      const roster = await rosterFor(d, date, id);
      const older = d.listConfiguredSheets(year - 1).filter(file => file.year >= 2027);
      const fromFile = async (fileYear, fileId) => (await rowsFor(d, fileId)).map(row => decode(row, fileYear))
        .filter(rec => rec && d.isValidDateString(rec.date) && Number(rec.date.slice(0, 4)) === fileYear && Number.isSafeInteger(rec.value) && rec.value >= 0)
        .map(rec => ({ ...rec, editable: fileYear === year }));
      const records = await fromFile(year, id);
      const previous = await Promise.allSettled(older.map(async ({year: fileYear}) => fromFile(fileYear, d.resolveSpreadsheetId(`${fileYear}-01-01`))));
      const unavailableYears = [];
      previous.forEach((result, index) => {
        if (result.status === 'fulfilled') records.push(...result.value);
        else unavailableYears.push(older[index].year);
      });
      d.json(res, 200, { ok: true, year, date: today, annualFitness: true, ...roster, records, unavailableYears });
      return true;
    }
    if (req.method !== 'POST') { d.json(res, 405, { error: 'GET 또는 POST 요청이 필요해요.' }); return true; }
    let body;
    try { body = await d.readBody(req); } catch { fail(400, '요청 내용을 확인해 주세요.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body) || !['add', 'update', 'delete'].includes(body.action)) fail(400, '측정 기록 작업을 확인해 주세요.');
    const action = body.action;
    const rec = action === 'delete' ? null : validateRecord(body, today, d);
    const date = rec?.date || body.date;
    if (typeof date !== 'string' || !d.isValidDateString(date) || date.slice(0, 4) !== today.slice(0, 4) || date > today) fail(400, '이전 연도 기록은 읽기 전용이에요.');
    if (action !== 'add' && (typeof body.id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.id))) fail(400, '기록 ID를 확인해 주세요.');
    const id = d.resolveSpreadsheetId(date);
    const result = await serial(id, async () => {
      if (rec) {
        const { students } = await rosterFor(d, date, id);
        const matches = students.filter(s => s.name === rec.name && (!rec.group || s.group === rec.group));
        if (matches.length !== 1) fail(400, '해당 날짜 출석부에서 이름과 부별을 다시 선택해 주세요.');
        rec.group = matches[0].group;
      }
      const rows = await rowsFor(d, id, action === 'add');
      if (action === 'add') {
        rec.id = randomUUID();
        await d.appendValues(range('A:L'), [encode(rec)], id);
        return { record: { ...rec, year, source: 'annual', editable: true } };
      }
      const matches = rows.map((row, i) => ({ row, i })).filter(item => item.row[0] === body.id);
      if (matches.length !== 1) fail(matches.length ? 409 : 404, '기록을 찾지 못했어요. 새로고침 후 다시 시도해 주세요.');
      const { row, i } = matches[0];
      if (row[1] !== date || Number(String(row[1]).slice(0, 4)) !== year) fail(409, '기록 날짜가 달라요. 새로고침 후 다시 시도해 주세요.');
      if (action === 'delete') {
        // Clear in place, never shift rows or use a client-supplied row number.
        await d.writeValues(range(`A${i + 2}:L${i + 2}`), [Array(12).fill('')], id);
        return { deletedId: body.id };
      }
      if (rec.name !== row[3] || rec.group !== String(row[2] || '')) fail(400, '수정 시 이름과 부별은 변경할 수 없어요.');
      rec.id = body.id; rec.partner = String(row[9] || ''); rec.memo = String(row[10] || '');
      await d.writeValues(range(`A${i + 2}:L${i + 2}`), [encode(rec)], id);
      return { record: { ...rec, year, source: 'annual', editable: true } };
    });
    d.json(res, 200, { ok: true, year, ...result });
  } catch (error) {
    // Do not expose upstream errors, credentials, spreadsheet IDs or ranges.
    const safe = error.fitnessStatus || error.code === 'SHEET_YEAR_NOT_READY' || error.code === 'SHEET_TAB_LAYOUT';
    d.json(res, error.fitnessStatus || (error.code === 'SHEET_TAB_LAYOUT' ? 409 : 503), {
      error: safe ? error.message : '해당 연도 출석부 연결과 권한을 확인해 주세요. 저장 완료로 처리하지 않았어요.',
      ...(error.code === 'SHEET_YEAR_NOT_READY' ? { code: error.code } : {})
    });
  }
  return true;
}
module.exports = { handleAnnualFitness };
