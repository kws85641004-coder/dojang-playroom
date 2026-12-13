'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { handleAnnualTimeline, HEADERS } = require('../annual-timeline-api');

function fixture() {
  const files = new Map(); // spreadsheetId -> rows (null = no timeline tab yet)
  const calls = [];
  const d = {
    json: (res, status, body) => Object.assign(res, { status, body }),
    readBody: async req => req.body,
    resolveSpreadsheetId: date => {
      const year = date.slice(0, 4);
      if (!['2026', '2027'].includes(year)) {
        throw Object.assign(new Error(`${year}년 출석부 파일이 아직 연결되지 않았어요.`), { code: 'SHEET_YEAR_NOT_READY' });
      }
      return `file${year}`;
    },
    listConfiguredSheets: maxYear => [2027, 2026].filter(year => year <= maxYear)
      .map(year => ({ year, id: `file${year}` })),
    getSheetMetadata: async id => {
      calls.push(['metadata', id]);
      return { sheets: files.get(id) ? [{ properties: { title: '연간타임라인', sheetId: 9 } }] : [] };
    },
    readValues: async (range, id) => { calls.push(['read', id]); return files.get(id).map(row => row.slice()); },
    writeValues: async (range, values, id) => {
      calls.push(['write', id]);
      files.get(id)[Number(range.match(/!A(\d+)/)[1]) - 1] = values[0];
    },
    appendValues: async (range, values, id) => { calls.push(['append', id]); files.get(id).push(...values); },
    ensureDataTab: async (metadata, tab, headers, id) => {
      calls.push(['createTab', id]);
      if (!files.get(id)) files.set(id, [headers.slice()]);
      return 9;
    }
  };
  const request = async (method, body) => {
    const res = { setHeader() {} };
    await handleAnnualTimeline({ method, body }, res, new URL('/api/spec/timeline', 'http://localhost'), d);
    return res;
  };
  return { d, files, calls, request };
}

const item = (overrides = {}) => ({
  id: 'tl_abc123', year: 2026, month: 5, day: '둘째 주 토요일', title: '어린이날 도장 운동회',
  category: '특별 행사', status: 'planned', targetCount: 40, actualCount: 0,
  participants: [], memo: '', ...overrides
});

test('upsert creates the tab once, updates in place by id, and GET round-trips participants', async () => {
  const f = fixture();
  const created = await f.request('POST', { action: 'upsert', item: item({ participants: ['민준', '서연', '민준'] }) });
  assert.equal(created.status, 200);
  assert.equal(created.body.item.actualCount, 2);
  assert.ok(created.body.item.updatedAt);
  const updated = await f.request('POST', { action: 'upsert', item: item({ status: 'done', actualCount: 35 }) });
  assert.equal(updated.status, 200);
  assert.equal(f.files.get('file2026').length, 2, 'same id updates the row instead of appending');
  assert.equal(f.calls.filter(call => call[0] === 'createTab').length, 1);
  const got = await f.request('GET');
  assert.equal(got.status, 200);
  assert.equal(got.body.items.length, 1);
  assert.equal(got.body.items[0].status, 'done');
  assert.equal(got.body.items[0].actualCount, 35);
  assert.ok(!JSON.stringify(got.body).includes('file2026'), 'spreadsheet IDs never leak');
});

test('items are stored in their own year file and GET merges configured years', async () => {
  const f = fixture();
  await f.request('POST', { action: 'upsert', item: item() });
  await f.request('POST', { action: 'upsert', item: item({ id: 'tl_next', year: 2027, month: 1, title: '신년 심사' }) });
  assert.equal(f.files.get('file2026').length, 2);
  assert.equal(f.files.get('file2027').length, 2);
  const got = await f.request('GET');
  assert.deepEqual(got.body.items.map(entry => entry.year).sort(), [2026, 2027]);
});

test('delete blanks the row and a repeated delete stays a no-op success', async () => {
  const f = fixture();
  await f.request('POST', { action: 'upsert', item: item() });
  assert.equal((await f.request('POST', { action: 'delete', id: 'tl_abc123', year: 2026 })).status, 200);
  assert.deepEqual(f.files.get('file2026')[1], Array(HEADERS.length).fill(''));
  assert.equal((await f.request('POST', { action: 'delete', id: 'tl_abc123', year: 2026 })).status, 200);
  assert.equal((await f.request('GET')).body.items.length, 0);
});

test('GET never creates tabs and an unconfigured year fails safely without writes', async () => {
  const f = fixture();
  const got = await f.request('GET');
  assert.equal(got.status, 200);
  assert.deepEqual(got.body.items, []);
  assert.equal(f.calls.filter(call => call[0] === 'createTab').length, 0);
  const future = await f.request('POST', { action: 'upsert', item: item({ year: 2028 }) });
  assert.equal(future.status, 503);
  assert.match(future.body.error, /2028년 출석부 파일이 아직 연결되지 않았어요/);
  assert.equal(f.calls.filter(call => ['write', 'append', 'createTab'].includes(call[0])).length, 0);
});

test('validation rejects malformed items before any sheet write', async () => {
  const f = fixture();
  const bad = [
    item({ id: 'bad id!' }), item({ year: 1999 }), item({ month: 13 }), item({ title: '  ' }),
    item({ category: '기타' }), item({ status: 'maybe' }), item({ targetCount: -1 }),
    item({ actualCount: 1.5 }), item({ participants: '민준' }), item({ participants: [''] }),
    item({ memo: 'x'.repeat(501) })
  ];
  for (const entry of bad) {
    assert.equal((await f.request('POST', { action: 'upsert', item: entry })).status, 400, JSON.stringify(entry));
  }
  assert.equal((await f.request('POST', { action: 'evil' })).status, 400);
  assert.equal((await f.request('PUT', { action: 'upsert', item: item() })).status, 405);
  assert.equal(f.calls.length, 0);
});

test('incompatible existing tab is never overwritten and upstream errors do not leak', async () => {
  const f = fixture();
  f.files.set('file2026', [['unrelated existing data']]);
  const conflict = await f.request('POST', { action: 'upsert', item: item() });
  assert.equal(conflict.status, 409);
  assert.equal(f.calls.filter(call => ['write', 'append'].includes(call[0])).length, 0);
  assert.deepEqual(f.files.get('file2026'), [['unrelated existing data']]);

  const g = fixture();
  g.d.appendValues = async () => { throw new Error('secret-file-id token secret'); };
  const failed = await g.request('POST', { action: 'upsert', item: item() });
  assert.equal(failed.status, 503);
  assert.ok(!JSON.stringify(failed.body).includes('secret'));
});
