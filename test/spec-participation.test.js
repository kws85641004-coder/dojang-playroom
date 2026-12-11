'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ROOT = path.resolve(__dirname, '..');
const KEY = 'dojo-spec-ranking-min-stickers-v2';
const OLD_KEY = 'dojo-spec-ranking-limit-v1';
const TOKEN = 'synthetic-participation-test-token';

// Public mount API only: no dependence on private state/function names. All HTTP
// requests are intercepted, including writes. This host serves just three local
// assets and never loads the real application, credentials, Sheets, or roster.
// Run explicitly with SPEC_BROWSER_TESTS=1; SPEC_PLAYWRIGHT_MODULE and
// SPEC_CHROMIUM_EXECUTABLE can point to an existing installation (no downloads).
const browserOptions = { skip: process.env.SPEC_BROWSER_TESTS !== '1', timeout: 120000 };
const record = (studentName, kind, id, extra = {}) => ({
  id, studentName, kind, date: '2026-12-01', title: '합성 참여', result: '', memo: '', ...extra
});
const longTitle = '길고 공백 없는 합성 행사 내용 '.repeat(35) + '제목끝검증';
const longResult = '결과내용'.repeat(90) + '결과끝검증';
function fixture() {
  const names = ['가람', '나래', '다온', '라온', '마루', '바다', '사랑', '아람',
    ...Array.from({ length: 35 }, (_, i) => `합성${String(i).padStart(2, '0')}`)];
  const records = names.slice(0, 6).flatMap((name, n) => Array.from({ length: 6 }, (_, i) => record(name,
    ['스펙', '행사', '심사', '기타'][i % 4], `rank-${n}-${i}`,
    i === 0 ? { title: '2품 승급 제목', result: '3품' } : {})));
  records.push(...Array.from({ length: 5 }, (_, i) => record('사랑', '스펙', `seventh-${i}`)));
  records.push(record('과거이름', '기타', 'historical', {
    date: '2026-12-01', title: '이관 합성 행사', memo: '[원본시기:2025-03] 원본 메모'
  }));
  return { names, records };
}
const pageHtml = '<!doctype html><html lang="ko"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/spec-records.css">' +
  '<style>body{margin:0;padding:20px;background:#151521}#specTestRoot{max-width:1200px;margin:auto}' +
  '@media(max-width:480px){body{padding:12px}}</style></head>' +
  '<body><div id="specTestRoot"></div><script src="/spec-records.js"></script>' +
  '<script>SpecRecords.mount(document.getElementById("specTestRoot"));</script></body></html>';

async function openFixture(t, options = {}) {
  let playwright;
  for (const candidate of [process.env.SPEC_PLAYWRIGHT_MODULE, 'playwright',
    '/home/ubuntu/room7-qa-deps/node_modules/playwright-core'].filter(Boolean)) {
    try { playwright = require(candidate); break; } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error;
    }
  }
  assert.ok(playwright, 'Install Playwright or set SPEC_PLAYWRIGHT_MODULE to an existing module');
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(pageHtml); }
    if (!['/styles.css', '/spec-records.css', '/spec-records.js'].includes(pathname)) {
      res.writeHead(404); return res.end();
    }
    res.setHeader('Content-Type', pathname.endsWith('.js') ? 'application/javascript' : 'text/css');
    res.end(fs.readFileSync(path.join(ROOT, pathname.slice(1))));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const executablePath = process.env.SPEC_CHROMIUM_EXECUTABLE ||
    (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser = await playwright.chromium.launch({ headless: true, executablePath, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: options.viewport || { width: 1280, height: 800 } });
  t.after(() => context.close());
  await context.addInitScript(({ saved, old, token, blocked }) => {
    if (!sessionStorage.getItem('synthetic-fixture-initialized')) {
      sessionStorage.setItem('synthetic-fixture-initialized', '1');
      if (saved !== undefined) localStorage.setItem('dojo-spec-ranking-min-stickers-v2', saved);
      if (old !== undefined) localStorage.setItem('dojo-spec-ranking-limit-v1', old);
      if (token) sessionStorage.setItem('dojo-spec-session', token);
    }
    if (blocked) {
      Storage.prototype.getItem = function () { throw new Error('synthetic blocked storage'); };
      // Keep sessionStorage available for the fixture's authenticated mount.
      sessionStorage.getItem = key => key === 'dojo-spec-session' ? token : null;
      Storage.prototype.setItem = function () { throw new Error('synthetic blocked storage'); };
    }
  }, { saved: options.saved, old: options.old, token: options.noToken ? '' : TOKEN, blocked: options.blocked });
  const data = options.data || fixture();
  const originalData = JSON.stringify(data);
  const calls = [], unexpected = [], errors = [];
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const origin = `http://127.0.0.1:${server.address().port}`;
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === origin && ['/', '/styles.css', '/spec-records.css', '/spec-records.js'].includes(url.pathname)) {
      return route.continue();
    }
    if (url.origin !== origin || !url.pathname.startsWith('/api/spec/')) {
      unexpected.push(request.url()); return route.abort();
    }
    const call = { method: request.method(), path: url.pathname, headers: request.headers(), body: request.postDataJSON() };
    calls.push(call);
    if (options.respond) {
      const response = options.respond(call, data);
      if (response) return route.fulfill(response);
    }
    if (request.method() !== 'GET') {
      unexpected.push(`${request.method()} ${url.pathname}`);
      return route.fulfill({ status: 403, json: { error: 'synthetic_write_not_allowed' } });
    }
    if (url.pathname !== '/api/spec/status' && options.unauthorized) {
      return route.fulfill({ status: 401, json: { error: 'invalid_session' } });
    }
    const payload = url.pathname === '/api/spec/status' ? { configured: true } :
      url.pathname === '/api/spec/roster' ? { names: data.names } :
      url.pathname === '/api/spec/records' ? { records: data.records } : null;
    if (!payload) unexpected.push(url.pathname);
    return route.fulfill({ json: payload || {} });
  });
  await page.goto(origin);
  await page.locator(options.noToken || options.unauthorized ? '[data-spec-login]' : '.spec-student-row').first().waitFor();
  t.after(() => {
    assert.deepEqual(errors, [], 'No uncaught browser errors');
    assert.deepEqual(unexpected, [], 'No external calls or unexpected API writes');
    assert.equal(JSON.stringify(data), originalData, 'Synthetic source data must not be mutated');
  });
  return { page, calls, data };
}
const student = (page, name) => page.locator('.spec-student-row').filter({ hasText: name });
async function threshold(page, value) {
  await page.locator('#specRankLimit').fill(String(value));
  await page.locator('#specRankLimit').dispatchEvent('change');
}
async function rankItems(page) {
  return page.locator('.spec-ranking li').filter({ has: page.locator('.spec-rank-number') }).allTextContents();
}
async function assertNoOverflow(page) {
  const geometry = await page.evaluate(() => ({
    width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth,
    overflowing: [...document.querySelectorAll('.spec-layout,.spec-ranking,.spec-records,.spec-form,.spec-student-row,.spec-stickers,.spec-sticker')]
      .filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); })
      .map(el => el.className)
  }));
  assert.ok(geometry.scroll <= geometry.width, JSON.stringify(geometry));
  assert.deepEqual(geometry.overflowing, [], 'Modules and stickers stay inside the viewport');
}

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`browser ${viewport.width}x${viewport.height}: three ordered modules, dense ranking, threshold not headcount, category and draft`, browserOptions, async t => {
    const { page, calls } = await openFixture(t, { viewport, old: '3' });
    assert.deepEqual(await page.locator('.spec-layout').evaluate(el => [...el.children].map(n =>
      ['spec-ranking', 'spec-records', 'spec-form'].find(c => n.classList.contains(c)) || n.className)),
    ['spec-ranking', 'spec-records', 'spec-form']);
    for (const [selector, text] of [['.spec-ranking', '순위표'], ['.spec-records', '상세기록표'], ['.spec-form', '새 참여 기록']]) {
      assert.equal(await page.locator(selector).locator('h3,h4').first().innerText(), text);
    }
    assert.equal(await page.locator('.spec-records').count(), 1);
    assert.equal(await page.locator('.spec-summary,.spec-results,.spec-record-card,[data-spec-export],#specBoardSearch').count(), 0);
    assert.equal(await page.locator('#specRankLimit').inputValue(), '1', 'Old headcount must not migrate');
    assert.equal(await page.locator('#specFilterKind').inputValue(), '');
    await page.locator('#specTitle').fill('저장하지 않는 합성 초안');
    await page.locator('#specDate').fill('2026-11');
    await page.locator('#specKind').selectOption('행사');
    await page.locator('#specResult').fill('초안 결과');
    await page.locator('[data-spec-roster-list] input').first().check();
    await threshold(page, 5);
    const ranks = await rankItems(page);
    assert.equal(ranks.length, 7, 'Minimum five stickers includes all seven, not five people');
    assert.deepEqual(await page.locator('.spec-rank-number').allTextContents(), ['1등', '1등', '1등', '1등', '1등', '1등', '2등']);
    assert.equal(await page.locator('.spec-rank-gold').count(), 6, 'All members of tied highest count receive gold');
    assert.equal(await page.locator('.spec-rank-silver').count(), 1, 'Next distinct count receives silver');
    assert.equal(await page.locator('.spec-rank-bronze').count(), 0);
    assert.equal(await page.locator('.spec-student-name small').count(), 0, 'No numeric count is shown under names');
    assert.equal(await page.locator('#specDate').getAttribute('type'), 'month');
    assert.deepEqual(await page.locator('#specKind option').allTextContents(), ['심사', '대회', '행사', '합숙']);
    assert.equal(await student(page, '가람').locator('.spec-sticker-title').getByText('3품', { exact: true }).count(), 1);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), '5');
    assert.equal(await page.evaluate(key => localStorage.getItem(key), OLD_KEY), '3');
    await page.locator('#specFilterName').fill('가람');
    await page.locator('#specFilterKind').selectOption('심사');
    assert.equal(await student(page, '가람').locator('.spec-sticker').count(), 1);
    await threshold(page, 1);
    assert.equal((await rankItems(page)).length, 8, 'Name and category filters apply only to detailed records');
    await page.locator('#specFilterName').fill('');
    await page.locator('#specFilterKind').selectOption('');
    assert.equal(await page.locator('#specTitle').inputValue(), '저장하지 않는 합성 초안');
    assert.equal(await page.locator('#specDate').inputValue(), '2026-11');
    assert.equal(await page.locator('#specKind').inputValue(), '행사');
    assert.equal(await page.locator('#specResult').inputValue(), '초안 결과');
    assert.equal(await page.locator('[data-spec-roster-list] input:checked').count(), 1);
    await assertNoOverflow(page);
    if (process.env.SPEC_EVIDENCE_DIR) {
      fs.mkdirSync(process.env.SPEC_EVIDENCE_DIR, { recursive: true });
      await page.screenshot({ path: path.join(process.env.SPEC_EVIDENCE_DIR, `spec-${viewport.width}-modules.png`), fullPage: true });
    }
    await threshold(page, 5);
    await page.reload(); await page.locator('.spec-student-row').first().waitFor();
    assert.equal(await page.locator('#specRankLimit').inputValue(), '5');
    assert.equal(calls.length, 6, 'Only three initial/reload GET calls; UI interactions do not write');
    assert.ok(calls.every(call => call.method === 'GET'));
    assert.ok(calls.filter(call => call.path !== '/api/spec/status').every(call => call.headers['x-spec-session'] === TOKEN));
  });
}

test('browser: alphabetical roster including zero records and historical names; first 120 names and 16 stickers, escaped content and original dates', browserOptions, async t => {
  const data = fixture();
  data.names.push(...Array.from({ length: 85 }, (_, i) => `추가명단${String(i).padStart(2, '0')}`));
  data.records.push(...Array.from({ length: 31 }, (_, i) => record('가람', '행사', `many-${i}`, {
    title: i === 0 ? longTitle : `추가 합성 ${i}`, result: i === 0 ? longResult : '',
    date: '2026-12-02', memo: i === 0 ? '[원본시기:2024-09]' : ''
  })));
  data.records.push(record('가람', '기타', 'escaped', { title: '<img src=x onerror=alert(1)>', result: '<script>bad()</script>', date: '2026-12-03' }));
  const { page, calls } = await openFixture(t, { data, viewport: { width: 390, height: 844 } });
  assert.equal(await page.locator('.spec-student-row').count(), 120);
  assert.equal(await student(page, '가람').locator('.spec-sticker').count(), 16);
  await student(page, '가람').locator('[data-spec-more-stickers]').click();
  assert.equal(await student(page, '가람').locator('.spec-sticker').count(), 32);
  await student(page, '가람').locator('[data-spec-more-stickers]').click();
  assert.equal(await student(page, '가람').locator('.spec-sticker').count(), 38);
  await page.locator('[data-spec-more-names]').click();
  assert.equal(await page.locator('.spec-student-row').count(), data.names.length + 1);
  assert.equal(await page.locator('[data-spec-more-names]').isVisible(), false);
  const expected = [...data.names, '과거이름'].sort((a, b) => a.localeCompare(b, 'ko'));
  assert.deepEqual(await page.locator('.spec-student-name h4').allTextContents(), expected);
  assert.equal(await student(page, '아람').locator('.spec-sticker').count(), 0);
  assert.equal(await student(page, '과거이름').locator('.spec-sticker-date').innerText(), '25.3');
  const longSticker = student(page, '가람').locator('.spec-sticker').filter({ hasText: '제목끝검증' });
  assert.equal(await longSticker.locator('.spec-sticker-title').innerText(), longTitle.trim());
  assert.equal(await longSticker.locator('.spec-sticker-date').innerText(), '24.9');
  await longSticker.locator('details.spec-sticker-card summary').click();
  assert.ok((await longSticker.innerText()).includes(longResult), 'Result is not truncated');
  assert.equal(await page.locator('.spec-stickers img,.spec-stickers script').count(), 0);
  const cards = student(page, '가람').locator('.spec-sticker');
  assert.equal(await cards.locator('details.spec-sticker-card').count(), 38);
  assert.equal(await cards.locator('details [data-edit]').count(), 38);
  assert.equal(await cards.locator('details [data-delete]').count(), 38);
  assert.ok(await cards.locator('.spec-sticker-title').first().isVisible());
  assert.ok(await cards.locator('.spec-sticker-date').first().isVisible());
  await assertNoOverflow(page);
  assert.equal(calls.length, 3);
});

test('browser: name search keeps student records, title/result/date search filters individual stickers, and both kinds intersect', browserOptions, async t => {
  const data = { names: ['가람', '나래', '영회'], records: [
    record('가람', '행사', 'search-1', { title: '유일제목찾기', result: '합성금메달', date: '2026-11-02' }),
    record('가람', '심사', 'search-2', { title: '다른 심사', result: '3품', date: '2026-12-01', memo: '[원본시기:2025-03]' }),
    record('나래', '행사', 'search-3', { title: '유일제목찾기', result: '참여', date: '2026-10-01' })
  ] };
  const { page, calls } = await openFixture(t, { data });
  const search = async (query, names, count) => {
    await page.locator('#specFilterName').fill(query);
    assert.equal(await page.locator('.spec-student-row').count(), names.length, query);
    for (const name of names) assert.equal(await student(page, name).count(), 1, query);
    assert.equal(await page.locator('.spec-records .spec-sticker').count(), count, query);
  };
  await search('가람', ['가람'], 2);
  await search('유일제목찾기', ['가람', '나래'], 2);
  await page.locator('#specFilterKind').selectOption('심사');
  assert.equal(await page.locator('.spec-records .spec-sticker').count(), 0);
  await page.locator('#specFilterKind').selectOption('');
  await search('합성금메달', ['가람'], 1);
  await search('2026-11-02', ['가람'], 1);
  await search('26.11', ['가람'], 1);
  await search('2025-03', ['가람'], 1);
  await search('25.3', ['가람'], 1);
  await search('영회', ['영회'], 0);
  await search('없는 합성 검색어', [], 0);
  await search('', ['가람', '나래', '영회'], 3);
  assert.equal(calls.length, 3);
});

test('browser: settings reject nonpositive/fractional input, ignore old storage, and blocked storage does not break the view', browserOptions, async t => {
  for (const saved of ['0', '-1', '2.5', 'broken']) {
    await t.test(`invalid saved setting ${saved}`, async child => {
      const { page } = await openFixture(child, { saved, old: '7' });
      assert.equal(await page.locator('#specRankLimit').inputValue(), '1');
      await threshold(page, 5);
      for (const value of ['0', '-1', '2.5', '']) {
        await threshold(page, value);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), '5');
        assert.equal((await rankItems(page)).length, 7);
        assert.equal(await page.locator('#specRankLimit').getAttribute('aria-invalid'), 'true');
      }
    });
  }
  await t.test('storage unavailable', async child => {
    const { page } = await openFixture(child, { blocked: true });
    assert.equal(await page.locator('#specRankLimit').inputValue(), '1');
    await threshold(page, 5);
    assert.equal((await rankItems(page)).length, 7);
    assert.match(await page.locator('#specRankSettingStatus').innerText(), /이번 화면|저장.*못/);
  });
});

test('browser: native detail edit retained, cancelled deletion performs no write, mock-only bulk and edit save retain API behavior', browserOptions, async t => {
  const writes = [];
  const { page } = await openFixture(t, { respond: call => {
    if (call.method === 'POST' && call.path === '/api/spec/records/batch') {
      writes.push(call);
      return { json: { records: call.body.records.map((r, i) => ({ ...r, id: `mock-bulk-${i}` })) } };
    }
    if (call.method === 'PUT' && call.path === '/api/spec/records/rank-0-0') {
      writes.push(call); return { json: { record: { ...call.body, id: 'rank-0-0' } } };
    }
  } });
  await page.locator('#specTitle').fill('합성 일괄 등록');
  await page.locator('#specDate').fill('2026-11');
  await page.locator('#specRosterSearch').fill('가람');
  await page.locator('[data-spec-select-all]').click();
  await page.locator('#specRosterSearch').fill('나래');
  await page.locator('[data-spec-select-all]').click();
  await page.locator('#specFilterName').fill('가람');
  assert.equal(await page.locator('#specTitle').inputValue(), '합성 일괄 등록');
  page.once('dialog', dialog => dialog.accept());
  await page.locator('[data-spec-form] button[type="submit"]').click();
  await page.waitForFunction(() => document.querySelector('[data-spec-status]')?.textContent.includes('2명 등록 완료'));
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].body.records.map(r => r.studentName), ['가람', '나래']);
  assert.ok(writes[0].body.batchId);
  const card = student(page, '가람').locator('details.spec-sticker-card').filter({ has: page.locator('[data-edit="rank-0-0"]') });
  await card.locator('summary').click();
  page.once('dialog', dialog => dialog.dismiss());
  await card.locator('[data-delete="rank-0-0"]').click();
  assert.equal(writes.length, 1);
  const scrollBeforeEdit = await page.evaluate(() => window.scrollY);
  await card.locator('[data-edit="rank-0-0"]').click();
  const inline = card.locator('[data-inline-edit="rank-0-0"]');
  assert.equal(await inline.locator('[name="title"]').inputValue(), '2품 승급 제목');
  assert.equal(await inline.locator('[name="kind"]').inputValue(), '스펙', 'Legacy categories are preserved while editing unrelated fields');
  await inline.locator('[name="title"]').fill('합성 단일 수정');
  await inline.locator('[name="month"]').fill('2026-11');
  await inline.locator('button[type="submit"]').click();
  await inline.waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => window.scrollY), scrollBeforeEdit, 'Editing and saving stay at the current page position');
  assert.equal(await card.locator('.spec-sticker-title').innerText(), '합성 단일 수정');
  assert.equal(writes.length, 2);
  assert.equal(writes[1].method, 'PUT');
  assert.equal(writes[1].body.title, '합성 단일 수정');
  assert.equal(writes[1].body.kind, '스펙');
  assert.equal(writes[1].body.date, '2026-11-01');
  assert.ok(writes.every(call => call.headers['x-spec-session'] === TOKEN));
});

test('browser: PIN permission boundary and expired session never expose roster or records', browserOptions, async t => {
  for (const options of [{ noToken: true }, { unauthorized: true }]) {
    await t.test(options.noToken ? 'locked without session' : 'expired synthetic session', async child => {
      const { page, calls } = await openFixture(child, options);
      assert.equal(await page.locator('.spec-layout,.spec-student-row,[data-spec-form]').count(), 0);
      assert.equal(await page.locator('#specPin').getAttribute('type'), 'password');
      assert.equal(await page.evaluate(() => sessionStorage.getItem('dojo-spec-session')), null);
      assert.equal(calls.length, options.noToken ? 1 : 3);
      assert.ok(calls.every(call => call.method === 'GET'));
    });
  }
});
