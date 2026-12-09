'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');
const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'spec-records.js'), 'utf8');
const KEY = 'dojo-spec-ranking-limit-v1';
function harness(saved, storageThrows = false) {
  const storage = new Map(saved === undefined ? [] : [[KEY, saved]]);
  const nodes = new Map();
  const node = selector => {
    if (!nodes.has(selector)) nodes.set(selector, { innerHTML: '', textContent: '', value: '', disabled: false, handlers: {}, attributes: {}, addEventListener(type, callback) { this.handlers[type] = callback; }, setAttribute(key, value) { this.attributes[key] = value; }, removeAttribute(key) { delete this.attributes[key]; }, querySelectorAll() { return []; } });
    return nodes.get(selector);
  };
  const panel = { querySelector: node, handlers: {}, addEventListener(type, callback) { this.handlers[type] = callback; } };
  const ctx = { window: {}, document: { activeElement: null }, localStorage: { getItem: key => { if (storageThrows) throw Error('blocked'); return storage.get(key) ?? null; }, setItem: (key, value) => { if (storageThrows) throw Error('blocked'); storage.set(key, value); } }, sessionStorage: { removeItem() {} }, fetch: () => { throw Error('Unexpected API call: this is a read-only view'); } };
  const instrumented = source.replace('window.SpecRecords = Object.freeze({ mount, close });', 'window.SpecRecords = Object.freeze({ mount, close }); window.__test = { state, participationData, participationMarkup, updateParticipation, bindParticipation, readRankLimit, clearSession };');
  vm.runInNewContext(instrumented, ctx);
  const api = ctx.window.__test;
  api.state.root = { querySelector: selector => selector === '[data-spec-participation]' ? panel : null };
  return { ...api, storage, nodes, node, panel };
}
const record = (studentName, kind, id, extra = {}) => ({ id, studentName, kind, date: '2026-12-01', title: '합성 참여', result: '', ...extra });
test('one existing row is one sticker; all categories default, same ranks, historical and zero-count names retained', () => {
  const h = harness();
  h.state.names = ['가람', '나래', '다온', '영회'];
  h.state.records = [record('가람', '스펙', 'a'), record('가람', '심사', 'b'), record('나래', '행사', 'c'), record('나래', '기타', 'd'), record('다온', '스펙', 'e'), record('과거이름', '기타', 'f', { memo: '[원본시기:2025-03]' })];
  const before = JSON.stringify(h.state.records);
  const data = h.participationData();
  assert.equal(h.state.participationKind, '');
  assert.equal(data.byName.get('가람').length, 2);
  assert.equal(data.byName.get('과거이름').length, 1);
  assert.equal(data.byName.get('영회').length, 0);
  assert.deepEqual(Array.from(data.ranking, r => [r.count, r.rank]), [[2,1],[2,1],[1,3],[1,3]]);
  h.state.participationKind = '심사';
  assert.equal(h.participationData().ranking.length, 1);
  assert.equal(h.participationData().byName.get('가람').length, 1);
  h.state.filterName = 'unrelated detailed-list filter';
  assert.equal(h.participationData().ranking.length, 1);
  assert.equal(JSON.stringify(h.state.records), before);
});
test('rank settings accept arbitrary 1–100 integers, fall back safely, store only the display limit', () => {
  for (const [saved, expected] of [[undefined,10],['3',3],['7',7],['100',100],['0',10],['101',10],['2.5',10],['broken',10]]) assert.equal(harness(saved).state.rankLimit, expected);
  assert.equal(harness('7', true).state.rankLimit, 10);
  const h = harness(); h.bindParticipation();
  const input = h.node('#specRankLimit');
  input.value = '7'; input.handlers.change({ target: input });
  assert.equal(h.state.rankLimit, 7); assert.equal(h.storage.get(KEY), '7'); assert.equal(h.storage.size, 1);
  input.value = '101'; input.handlers.change({ target: input });
  assert.equal(h.state.rankLimit, 7); assert.equal(input.attributes['aria-invalid'], 'true');
  assert.match(h.node('#specRankSettingStatus').textContent, /정수/);
  const blocked = harness(undefined, true); blocked.bindParticipation();
  const blockedInput = blocked.node('#specRankLimit'); blockedInput.value = '3'; blockedInput.handlers.change({ target: blockedInput });
  assert.equal(blocked.state.rankLimit, 3); assert.match(blocked.node('#specRankSettingStatus').textContent, /이번 화면/);
});
test('large data has exact counts but bounded ranking, name buttons and stickers; pagination and imported periods', () => {
  const h = harness('3');
  h.state.names = Array.from({length: 140}, (_, i) => `합성${String(i).padStart(3, '0')}`);
  h.state.records = h.state.names.map((name, i) => record(name, '스펙', `n${i}`));
  h.state.records.push(...Array.from({length: 998}, (_, i) => record('합성000', '행사', `r${i}`, { memo: '[원본시기:2025-03]' })));
  h.updateParticipation();
  assert.equal((h.node('[data-spec-ranking-list]').innerHTML.match(/<button/g) || []).length, 3);
  assert.equal((h.node('[data-spec-board-names]').innerHTML.match(/<button/g) || []).length, 12);
  assert.equal((h.node('[data-spec-board-detail]').innerHTML.match(/class="spec-sticker"/g) || []).length, 20);
  assert.match(h.node('[data-spec-board-detail]').innerHTML, /999<small>회/);
  assert.match(h.node('[data-spec-board-detail]').innerHTML, /2025년 3월 \(일자 미기재\)/);
  h.state.stickerPage = 49; h.state.namePage = 99; h.updateParticipation();
  assert.match(h.node('[data-spec-sticker-page-label]').textContent, /981–999 \/ 999장/);
  assert.equal(h.node('[data-spec-sticker-page="1"]').disabled, true);
  assert.equal(h.state.namePage, 11);
  h.state.boardQuery = '없는이름'; h.updateParticipation();
  assert.equal(h.state.boardName, ''); assert.match(h.node('[data-spec-board-names]').innerHTML, /검색한 이름이 없어요/);
});
test('markup is read-only, labelled and escapes names and record text; logout removes in-memory student selection', () => {
  const h = harness('7');
  const name = '<img src=x onerror=alert(1)>';
  h.state.names = [name]; h.state.records = [record(name, '기타', 'x', { title: '<script>bad</script>' })];
  h.updateParticipation();
  assert.ok(!h.node('[data-spec-board-detail]').innerHTML.includes('<script>'));
  assert.ok(!h.node('[data-spec-ranking-list]').innerHTML.includes('<img'));
  assert.match(h.participationMarkup(), /aria-labelledby="specParticipationHeading"/);
  assert.match(h.participationMarkup(), /type="number".*min="1" max="100"/);
  assert.ok(!h.participationMarkup().includes('type="submit"'));
  h.state.boardQuery = name; h.clearSession();
  assert.equal(h.state.boardQuery, ''); assert.equal(h.state.boardName, ''); assert.equal(h.storage.get(KEY), '7');
});

// Optional executable acceptance, using already installed Playwright only:
// SPEC_BROWSER_TESTS=1 SPEC_PLAYWRIGHT_MODULE=/path/to/playwright-core node --test test/spec-participation.test.js
// An isolated local static host and intercepted GET fixtures mean no real Sheets requests.
test('browser: 1280x800 and 390x844, exact counts, no overflow, draft protection and read-only interactions', { skip: process.env.SPEC_BROWSER_TESTS !== '1', timeout: 120000 }, async t => {
  const { chromium } = require(process.env.SPEC_PLAYWRIGHT_MODULE || 'playwright');
  const fixtures = { names: ['가람', '나래', '다온', ...Array.from({length: 32}, (_, i) => `합성${String(i).padStart(2, '0')}`)] };
  const records = Array.from({length: 47}, (_, i) => record('가람', ['스펙','행사','심사','기타'][i%4], `a${i}`, i === 0 ? {memo:'[원본시기:2025-03]'} : {}));
  records.push(...Array.from({length: 47}, (_, i) => record('나래', '행사', `b${i}`)), record('다온', '스펙', 'c'));
  records.push(...fixtures.names.slice(3).map((name, i) => record(name, '스펙', `s${i}`)), record('과거이름', '기타', 'h'));
  const html = '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/spec-records.css"><style>body{margin:0;padding:20px;background:#151521}#specTestRoot{max-width:1200px;margin:auto}@media(max-width:480px){body{padding:12px}}</style><div id="specTestRoot"></div><script src="/spec-records.js"></script><script>sessionStorage.setItem("dojo-spec-session","synthetic-token");SpecRecords.mount(document.getElementById("specTestRoot"));</script></html>';
  const server = http.createServer((req, res) => {
    if (req.url === '/') { res.setHeader('Content-Type', 'text/html'); return res.end(html); }
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (!['/styles.css','/spec-records.css','/spec-records.js'].includes(pathname)) { res.writeHead(404); return res.end(); }
    res.setHeader('Content-Type', pathname.endsWith('.js') ? 'application/javascript' : 'text/css'); res.end(fs.readFileSync(path.join(ROOT, pathname)));
  });
  await new Promise(resolve => server.listen(3183, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const browser = await chromium.launch({headless: true, args:['--no-sandbox']});
  t.after(() => browser.close());
  const evidence = process.env.SPEC_EVIDENCE_DIR || '/home/ubuntu/spec-participation-evidence'; fs.mkdirSync(evidence, {recursive:true});
  for (const viewport of [{width:1280,height:800},{width:390,height:844}]) {
    const context = await browser.newContext({viewport});
    const page = await context.newPage(); const errors = [], calls = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/**', async route => {
      const req = route.request(); calls.push([req.method(), new URL(req.url()).pathname]);
      assert.equal(req.method(), 'GET', 'Participation interactions must never write data');
      const p = new URL(req.url()).pathname;
      const payload = p === '/api/spec/status' ? {configured:true} : p === '/api/spec/roster' ? fixtures : p === '/api/spec/records' ? {records} : {};
      await route.fulfill({json:payload});
    });
    await page.goto('http://127.0.0.1:3183');
    await page.locator('[data-spec-board-detail] .spec-board-total').waitFor();
    assert.match(await page.locator('.spec-board-total').innerText(), /47\s*회/);
    assert.equal(await page.locator('.spec-sticker').count(), 20);
    const geometry = await page.evaluate(() => ({ width:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth, rank:document.querySelector('.spec-ranking').getBoundingClientRect().top, form:document.querySelector('[data-spec-form]').getBoundingClientRect().top }));
    assert.ok(geometry.scroll <= geometry.width, JSON.stringify(geometry)); assert.ok(geometry.rank < geometry.form);
    await page.screenshot({path:path.join(evidence, `spec-${viewport.width}-default.png`),fullPage:true});
    await page.locator('#specTitle').fill('저장하지 않는 합성 초안');
    await page.locator('#specDate').fill('2026-11-15');
    await page.locator('[data-spec-roster-list] input').first().check();
    await page.locator('#specRankLimit').fill('7'); await page.locator('#specRankLimit').dispatchEvent('change');
    assert.equal(await page.locator('[data-spec-ranking-list] button').count(), 7);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), '7');
    await page.locator('#specBoardSearch').fill('과거이름');
    assert.match(await page.locator('.spec-board-total').innerText(), /과거이름.*\s1\s*회/s);
    await page.locator('#specParticipationKind').selectOption('심사');
    assert.match(await page.locator('.spec-board-total').innerText(), /0\s*회/);
    await page.locator('[data-spec-ranking-list] button').first().click();
    assert.equal(await page.locator('#specBoardSearch').inputValue(), '');
    await page.locator('#specParticipationKind').selectOption('');
    await page.locator('[data-spec-sticker-page="1"]').click();
    assert.match(await page.locator('[data-spec-sticker-page-label]').innerText(), /21–40 \/ 47장/);
    assert.equal(await page.locator('#specTitle').inputValue(), '저장하지 않는 합성 초안');
    assert.equal(await page.locator('#specDate').inputValue(), '2026-11-15');
    assert.equal(await page.locator('[data-spec-roster-list] input:checked').count(), 1);
    await page.locator('#specFilterName').fill('가람');
    assert.equal(await page.locator('#specTitle').inputValue(), '저장하지 않는 합성 초안');
    assert.equal(await page.locator('[data-spec-export]').isEnabled(), true);
    assert.equal(await page.locator('[data-edit]').count(), 47);
    assert.equal(await page.locator('[data-delete]').count(), 47);
    assert.deepEqual(errors, []);
    assert.equal(calls.length, 3, 'Only the three initial GET calls are allowed');
    await page.screenshot({path:path.join(evidence, `spec-${viewport.width}-filtered.png`),fullPage:true});
    await page.reload(); await page.locator('#specRankLimit').waitFor();
    assert.equal(await page.locator('#specRankLimit').inputValue(), '7');
    await context.close();
  }
});
