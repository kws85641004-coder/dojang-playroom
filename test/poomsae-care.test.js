const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const os = require('node:os');
const root = path.join(__dirname, '..');
const chromium = process.env.CHROMIUM_BIN || '/usr/bin/chromium';

async function careChecks() {
  const host = document.querySelector('#host');
  const check = (ok, label) => { if (!ok) throw new Error(label); };
  const q = s => host.querySelector(s);
  const all = s => Array.from(host.querySelectorAll(s));
  const click = s => { check(q(s), 'Missing ' + s); q(s).click(); };
  const original = JSON.stringify(window.PoomsaePhotoData);
  const waitPhotos = async () => {
    await Promise.all(all('.ps-care-detail img').map(img => img.decode()));
    check(all('.ps-care-detail img').every(img => img.naturalWidth > 0), 'Local care photos decoded');
  };
  window.PoomsaeStudy.mount(host, { tab: 'belt' });
  check(all('[data-ps-tab]').length === 7, 'Five original tabs plus two care tabs');
  check(all('[data-ps-tab]').map(b => b.textContent).join('|') === '기본동작|품새 배우기|품새 퀴즈|듣고 맞추기|유급자 필수 동작|띠 묶는 법|도복 정리 방법', 'Original labels/order preserved');
  for (const [kind, count] of [['belt', 8], ['dobok', 9]]) {
    click('[data-ps-tab="' + kind + '"]');
    check(q('.ps-filters').hidden, 'No unrelated form filters');
    check(all('[data-ps-care-step]').length === count, kind + ' step count');
    check(q('[data-ps-previous]').disabled, 'First previous disabled');
    for (let n = 1; n <= count; n++) {
      click('[data-ps-care-step="' + n + '"]');
      await waitPhotos();
      check(q('.ps-care-caption h3').textContent.startsWith(n + '. '), 'Native numbered caption');
      check(q('.ps-care-caption p').textContent.length > 5, 'Readable native caption');
      const views = kind === 'belt' ? (n === 7 ? 2 : 1) : (n === 8 ? 2 : 1);
      check(all('.ps-care-detail img').length === views, 'Related photo views preserved');
      check(q('.ps-position').textContent === n + ' / ' + count, 'Detail navigation count');
      check(all('[data-ps-care-step][aria-pressed="true"]').length === 1, 'Exactly one selected thumbnail');
      const rect = q('.ps-care-detail').getBoundingClientRect();
      const controls = q('.ps-care-detail .ps-detail-controls').getBoundingClientRect();
      check(controls.bottom <= rect.bottom + 1 && controls.left >= rect.left, 'Controls contained');
      check(q('.ps-care-photos').getBoundingClientRect().height >= 90, 'Large photo remains usable');
    }
    check(q('[data-ps-next]').disabled, 'Last next disabled');
    click('[data-ps-previous]');
    check(q('.ps-position').textContent.startsWith((count - 1) + ' /'), 'Previous works');
    q('.ps-studio').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    check(q('.ps-position').textContent.startsWith((count - 2) + ' /'), 'Keyboard navigation works');
  }
  for (const tab of ['basic', 'learn', 'quiz', 'listen', 'required']) {
    click('[data-ps-tab="' + tab + '"]');
    check(!q('.ps-care-workspace'), 'Care content isolated from ' + tab);
    check(q(tab === 'quiz' || tab === 'listen' ? '.ps-question-workspace' : '.ps-study-workspace'), 'Original mode renders: ' + tab);
  }
  check(JSON.stringify(window.PoomsaePhotoData) === original, 'Original photo datasets unchanged');
  click('[data-ps-tab="dobok"]'); click('[data-ps-care-step="8"]'); await waitPhotos();
  click('.ps-care-photo-button');
  check(q('.ps-care-zoom').open, 'Photo zoom opens');
  await q('.ps-care-zoom img').decode();
  check(q('.ps-care-zoom img').naturalWidth > 0, 'Zoom photo decoded');
  const zoomRect = q('.ps-care-zoom').getBoundingClientRect();
  check(zoomRect.width <= innerWidth && zoomRect.height <= innerHeight, 'Zoom fits viewport');
  const closed = new Promise(resolve => q('.ps-care-zoom').addEventListener('close', resolve, { once: true }));
  q('.ps-care-zoom button').click();
  await closed;
  check(!q('.ps-care-zoom'), 'Zoom closes and removes');
  check(document.documentElement.scrollWidth <= innerWidth, 'No page horizontal overflow');
  return { ok: true, viewport: [innerWidth, innerHeight], tabs: 7, beltSteps: 8, dobokSteps: 9 };
}

test('Wednesday clothing care: actual local WebP, native captions, navigation and two viewports', { timeout: 60000, skip: !fs.existsSync(chromium) }, async () => {
  const assets = fs.readdirSync(path.join(root, 'assets/poomsae/care')).filter(name => name.endsWith('.webp'));
  const allowed = [
    ...Array.from({ length: 8 }, (_, i) => 'belt-' + String(i + 1).padStart(2, '0') + '-1.webp'),
    'belt-07-2.webp',
    ...Array.from({ length: 9 }, (_, i) => 'dobok-' + String(i + 1).padStart(2, '0') + '-1.webp'),
    'dobok-08-2.webp'
  ].sort();
  assert.deepEqual(assets.sort(), allowed, 'Only the 19 permitted photo paths exist; excluded photos are absent');
  for (const name of assets) {
    const bytes = fs.readFileSync(path.join(root, 'assets/poomsae/care', name));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.ok(bytes.length > 500);
  }
  const fixture = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/poomsae-study.css"><style>body{margin:0;padding:12px;background:#111a28;font-family:sans-serif}</style><body><div id="host"></div><script src="/poomsae-data.js"></script><script src="/poomsae-study.js"></script></body></html>`;
  const server = http.createServer((req, res) => {
    if (req.url === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(fixture); return; }
    const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'image/webp');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(3204, '127.0.0.1', resolve); });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'poomsae-care-'));
  const browser = spawn(chromium, ['--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  let socket;
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let n = 0; !fs.existsSync(portFile) && n < 100; n++) await delay(50);
    assert.ok(fs.existsSync(portFile), 'Chromium CDP started');
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const pages = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    let id = 0;
    const pending = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (!pending.has(message.id)) return;
      const { resolve, reject } = pending.get(message.id); pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    });
    const cdp = (method, params = {}) => new Promise((resolve, reject) => { const key = ++id; pending.set(key, { resolve, reject }); socket.send(JSON.stringify({ id: key, method, params })); });
    await cdp('Page.enable');
    for (const [width, height] of [[1280, 800], [1920, 1080]]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
      await cdp('Page.navigate', { url: 'http://127.0.0.1:3204/' });
      for (let n = 0; n < 100; n++) {
        const ready = await cdp('Runtime.evaluate', { expression: 'document.readyState === "complete" && !!window.PoomsaeStudy', returnByValue: true });
        if (ready.result.value) break;
        await delay(50);
      }
      const result = await cdp('Runtime.evaluate', { expression: '(' + careChecks.toString() + ')()', awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, JSON.stringify(result.exceptionDetails));
      const report = result.result.value;
      assert.equal(report.ok, true);
      assert.deepEqual(report.viewport, [width, height]);
      console.log('Care QA:', JSON.stringify(report));
      if (process.env.CARE_SCREENSHOT_DIR) {
        const shot = await cdp('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(process.env.CARE_SCREENSHOT_DIR, 'care-' + width + '.png'), Buffer.from(shot.data, 'base64'));
      }
    }
  } finally {
    socket?.close(); browser.kill();
    await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => { if (browser.exitCode != null) resolve(); else browser.once('exit', resolve); });
    await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
