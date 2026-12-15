'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');
const chromium = process.env.CHROMIUM_BIN || '/usr/bin/chromium';

function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

async function startServer(extraEnv = {}) {
  const port = 3400 + Math.floor(Math.random() * 500);
  const dataFile = path.join(os.tmpdir(), `ifirst-vehicles-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
  const proc = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: 'test',
      VEHICLE_DATA_FILE: dataFile,
      ...extraEnv
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  proc.stdout.on('data', d => { logs += d.toString(); });
  proc.stderr.on('data', d => { logs += d.toString(); });
  const baseUrl = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${baseUrl}/_app/health`);
      if (r.ok) return { proc, baseUrl, dataFile, logs: () => logs };
    } catch (_) {}
    await delay(100);
  }
  proc.kill();
  throw new Error('Server failed to start: ' + logs);
}

test('Vehicle Tracker API: CRUD, Dojang home, GPS ping, trail, SSE broadcast, persistence & /vehicle-gps', { timeout: 30000 }, async () => {
  const srv = await startServer();
  try {
    // 1. Default vehicles list
    const listRes = await fetch(`${srv.baseUrl}/api/vehicles`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.ok(Array.isArray(listData.vehicles) && listData.vehicles.length >= 2);

    // 2. Add new vehicle
    const createRes = await fetch(`${srv.baseUrl}/api/vehicles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '3호차 테스트', memo: '점프스타 전용', color: '#34d399' })
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()).vehicle;
    assert.equal(created.name, '3호차 테스트');
    assert.ok(created.token && created.token.length >= 16);

    // 3. Rename vehicle
    const renameRes = await fetch(`${srv.baseUrl}/api/vehicles/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '아이퍼스트 3호차', memo: '초등관 신차', color: '#fb923c' })
    });
    assert.equal(renameRes.status, 200);
    const renamed = (await renameRes.json()).vehicle;
    assert.equal(renamed.name, '아이퍼스트 3호차');
    assert.equal(renamed.color, '#fb923c');

    // 4. Update Dojang home pin
    const homeRes = await fetch(`${srv.baseUrl}/api/vehicles/home`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: 37.5012, lng: 127.0396, name: '아이퍼스트 태권도 본관' })
    });
    assert.equal(homeRes.status, 200);
    const homeData = (await homeRes.json()).home;
    assert.equal(homeData.configured, true);
    assert.equal(homeData.name, '아이퍼스트 태권도 본관');

    // 5. Verify transmitter endpoint rejects invalid token & accepts valid token
    const badTx = await fetch(`${srv.baseUrl}/api/vehicles/${created.id}/transmitter?token=wrong`);
    assert.equal(badTx.status, 403);
    const okTx = await fetch(`${srv.baseUrl}/api/vehicles/${created.id}/transmitter?token=${encodeURIComponent(created.token)}`);
    assert.equal(okTx.status, 200);
    assert.equal((await okTx.json()).vehicle.name, '아이퍼스트 3호차');

    // 6. Connect SSE stream & confirm live GPS ping broadcasts in real time
    const ac = new AbortController();
    const sseRes = await fetch(`${srv.baseUrl}/api/vehicles/stream`, { signal: ac.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let sseBuffer = '';

    async function readUntil(predicate) {
      const start = Date.now();
      while (Date.now() - start < 5000) {
        if (predicate(sseBuffer)) return sseBuffer;
        const { value, done } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
      }
      throw new Error('SSE timeout; buffer=' + sseBuffer.slice(0, 300));
    }

    await readUntil(buf => buf.includes('"type":"snapshot"'));

    const pingRes = await fetch(`${srv.baseUrl}/api/vehicles/${created.id}/ping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Vehicle-Token': created.token },
      body: JSON.stringify({ lat: 37.5055, lng: 127.0442, speed: 8.5, heading: 90, accuracy: 12, battery: 88, charging: true, statusText: '등원 픽업' })
    });
    assert.equal(pingRes.status, 200);
    const pingData = await pingRes.json();
    assert.equal(pingData.vehicle.live.speedKmh, 31);
    assert.equal(pingData.vehicle.live.battery, 88);
    assert.equal(pingData.vehicle.live.statusText, '등원 픽업');
    assert.equal(pingData.vehicle.trail.length, 1);

    await readUntil(buf => buf.includes('"type":"vehicle-ping"') && buf.includes('등원 픽업'));
    ac.abort();

    // 7. Standalone /vehicle-gps page & PWA manifest branding
    const gpsHtml = await (await fetch(`${srv.baseUrl}/vehicle-gps`)).text();
    assert.ok(gpsHtml.includes('아이퍼스트 차량 송신기'));
    const manifest = await (await fetch(`${srv.baseUrl}/app.webmanifest`)).json();
    assert.equal(manifest.name, '아이퍼스트 플레이룸');
    assert.equal(manifest.short_name, '아이퍼스트 플레이룸');
    assert.ok(manifest.icons.some(i => i.src.includes('icon-192.png') && i.sizes === '192x192'));
    assert.ok(manifest.icons.some(i => i.src.includes('icon-512.png') && i.sizes === '512x512'));

    // 8. Delete vehicle & verify local file persistence
    const delRes = await fetch(`${srv.baseUrl}/api/vehicles/${created.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    assert.ok(fs.existsSync(srv.dataFile));
    const persisted = JSON.parse(fs.readFileSync(srv.dataFile, 'utf8'));
    assert.equal(persisted.home.name, '아이퍼스트 태권도 본관');
    assert.ok(!persisted.vehicles.some(v => v.id === created.id));
  } finally {
    srv.proc.kill();
    await fs.promises.rm(srv.dataFile, { force: true }).catch(() => {});
  }
});

test('Live Chromium E2E: iFirst theme, bug-fix regressions, Vehicle Tracker map, Friday banner & Charades', { timeout: 90000, skip: !fs.existsSync(chromium) }, async () => {
  const srv = await startServer();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ifirst-e2e-'));
  const browser = spawn(chromium, [
    '--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
  ], { stdio: 'ignore' });
  let socket;
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; !fs.existsSync(portFile) && i < 100; i++) await delay(50);
    assert.ok(fs.existsSync(portFile), 'Chromium CDP started');
    const cdpPort = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const pages = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    socket = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });

    let msgId = 0;
    const pending = new Map();
    const consoleErrors = [];
    socket.addEventListener('message', ev => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Runtime.exceptionThrown') {
        consoleErrors.push(m.params?.exceptionDetails?.text || 'Runtime exception');
      }
      if (!pending.has(m.id)) return;
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(m.error.message));
      else resolve(m.result);
    });
    const cdp = (method, params = {}) => new Promise((resolve, reject) => {
      const key = ++msgId;
      pending.set(key, { resolve, reject });
      socket.send(JSON.stringify({ id: key, method, params }));
    });
    const evalJS = async expr => {
      const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      assert.ok(!r.exceptionDetails, 'JS error: ' + JSON.stringify(r.exceptionDetails));
      return r.result.value;
    };
    const saveShot = async name => {
      if (!process.env.QA_SCREENSHOT_DIR) return;
      fs.mkdirSync(process.env.QA_SCREENSHOT_DIR, { recursive: true });
      const shot = await cdp('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(process.env.QA_SCREENSHOT_DIR, name), Buffer.from(shot.data, 'base64'));
    };

    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp('Page.navigate', { url: `${srv.baseUrl}/` });
    for (let i = 0; i < 100; i++) {
      if (await evalJS('document.readyState === "complete" && !!window.DojangVehicleTracker && !!window.DojangCharades && !!document.getElementById("soundToggle")')) break;
      await delay(50);
    }
    await delay(250);

    // A. Branding, Theme & Bug-Fix Regressions
    const homeReport = await evalJS(`(() => {
      const soundBtn = document.getElementById('soundToggle');
      const visibleSpans = [...soundBtn.querySelectorAll('span')].filter(s => getComputedStyle(s).display !== 'none').map(s => s.textContent.trim());
      const logo = document.querySelector('#app .arcade-brand img');
      const bodyOverflow = getComputedStyle(document.body).overflowY;
      const wakeSettingBtns = document.querySelectorAll('#settingsOverlay [data-ifirst-wake]').length;
      return {
        title: document.title,
        visibleSoundLabels: visibleSpans,
        logoLoaded: Boolean(logo && logo.complete && logo.naturalWidth > 0),
        fixed1610: document.body.classList.contains('ifirst-fixed-1610'),
        bodyOverflow,
        wakeSettingBtns,
        hasOldBranding: document.body.innerText.includes('도장 플레이룸')
      };
    })()`);
    assert.ok(homeReport.title.includes('아이퍼스트 플레이룸'));
    assert.deepEqual(homeReport.visibleSoundLabels, ['소리 켜짐'], 'Sound button must not show double label');
    assert.equal(homeReport.logoLoaded, true, 'iFirst logo image loaded');
    assert.equal(homeReport.fixed1610, true, '16:10 fixed ratio active by default');
    assert.equal(homeReport.bodyOverflow, 'hidden', 'No outer scrollbar in 16:10 fixed mode');
    assert.equal(homeReport.wakeSettingBtns, 2, 'Wake Lock controls present in Settings');
    assert.equal(homeReport.hasOldBranding, false, 'Zero leftover old branding text');
    await saveShot('01-home-ifirst-theme.png');

    // B. Thursday Kick-Count Regression Check (header preserved + manual +1 works)
    await evalJS(`window.openClassroomDay('목요일')`);
    await delay(250);
    await evalJS(`document.querySelector('[data-weekday-choice="referee"]').click()`);
    await delay(400);
    const thuReport = await evalJS(`(async () => {
      const kcBtn = document.querySelector('[data-ifirst-kc-btn]') || [...document.querySelectorAll('button')].find(b => b.textContent.includes('발차기 카운트'));
      if (!kcBtn) return { found: false };
      kcBtn.click();
      await new Promise(r => setTimeout(r, 150));
      const bannerVisible = (() => {
        const b = document.querySelector('header.reference-day-banner');
        return Boolean(b && getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().height > 20);
      })();
      const plusBtn = document.querySelector('[data-kc-plus]');
      if (plusBtn) plusBtn.click();
      const counter = document.querySelector('.ifirst-kc-counter strong')?.textContent;
      return { found: true, bannerVisible, counter };
    })()`);
    assert.equal(thuReport.found, true, 'Thursday kick-count button found');
    assert.equal(thuReport.bannerVisible, true, 'Thursday day banner stays visible in kick-count tab');
    assert.equal(thuReport.counter, '1', 'Manual +1 increments counter cleanly');

    // C. Equipment Room -> Vehicle Tracker Selection + Large Live Map
    await evalJS(`document.querySelector('[data-go="home"]').click();`);
    await delay(150);
    await evalJS(`document.querySelector('[data-room="equipment"]').click();`);
    await delay(200);
    const eqCards = await evalJS(`[...document.querySelectorAll('#roomOverlay .room-choice strong')].map(e => e.textContent)`);
    assert.ok(eqCards.includes('차량 위치 추적'), 'Equipment room contains Vehicle Tracker card');
    assert.equal(await evalJS(`document.querySelector('#roomOverlay .room-eyebrow').textContent`), '아이퍼스트 플레이룸');
    await saveShot('02-equipment-room.png');

    await evalJS(`document.querySelector('[data-room-action="tool:vehicle"]').click();`);
    await delay(400);
    const vtButtons = await evalJS(`[...document.querySelectorAll('.vt-card-name')].map(e => e.textContent.trim())`);
    assert.ok(vtButtons.length >= 2 && vtButtons.includes('1호차'), 'Registered vehicle selection buttons displayed');
    await saveShot('03-vehicle-selection.png');

    // Send live GPS ping to 1호차 so the live map shows active marker, trail, speed & battery
    const vList = await (await fetch(`${srv.baseUrl}/api/vehicles`)).json();
    const bus1 = vList.vehicles.find(v => v.name === '1호차');
    await fetch(`${srv.baseUrl}/api/vehicles/${bus1.id}/ping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Vehicle-Token': bus1.token },
      body: JSON.stringify({ lat: 37.5688, lng: 126.9815, speed: 7.2, heading: 45, accuracy: 10, battery: 92, charging: true, statusText: '등원 픽업' })
    });
    await delay(300);

    // Click 1호차 to open the big live map screen
    await evalJS(`document.querySelector('[data-vt-select="${bus1.id}"]')?.click() || document.querySelector('.vt-card')?.click()`);
    await delay(450);
    const mapReport = await evalJS(`(() => {
      const overlay = document.querySelector('.vt-fullscreen-overlay');
      const stage = document.querySelector('.vt-map-stage');
      const marker = document.querySelector('.vt-vehicle-marker');
      return {
        overlayOpen: Boolean(overlay),
        stageWidth: stage ? Math.round(stage.getBoundingClientRect().width) : 0,
        stageHeight: stage ? Math.round(stage.getBoundingClientRect().height) : 0,
        hasMarker: Boolean(marker),
        text: overlay ? overlay.innerText : ''
      };
    })()`);
    assert.equal(mapReport.overlayOpen, true, 'Big live map opens on vehicle click');
    assert.ok(mapReport.stageWidth >= 700 && mapReport.stageHeight >= 390, 'Live map fills large screen');
    assert.equal(mapReport.hasMarker, true, 'Live vehicle marker rendered on map');
    assert.ok(mapReport.text.includes('1호차') && mapReport.text.includes('등원 픽업'));
    await saveShot('04-vehicle-live-map.png');
    await evalJS(`document.querySelector('[data-vt-close-map]')?.click()`);
    await delay(150);

    // D. Friday Activity Selector Banner -> 능력 피구 / 몸으로 말해요
    await evalJS(`window.openClassroomDay('금요일')`);
    await delay(250);
    const fridayHub = await evalJS(`(() => ({
      hasHub: Boolean(document.querySelector('.friday-hub')),
      hasDodgeDirect: Boolean(document.querySelector('.roy-friday-dodge')),
      choices: [...document.querySelectorAll('[data-friday-choice] h3')].map(h => h.textContent)
    }))()`);
    assert.equal(fridayHub.hasHub, true, 'Friday opens with activity selector banner');
    assert.equal(fridayHub.hasDodgeDirect, false, 'Friday does NOT open 능력 피구 directly');
    assert.deepEqual(fridayHub.choices, ['능력 피구', '몸으로 말해요']);
    await saveShot('05-friday-banner-hub.png');

    // Open 몸으로 말해요
    await evalJS(`document.querySelector('[data-friday-choice="charades"]').click()`);
    await delay(200);
    assert.equal(await evalJS(`Boolean(document.querySelector('.ch-setup-wrap'))`), true, 'Charades setup screen opens');
    assert.equal(await evalJS(`Boolean(document.querySelector('[data-ch-action="open-stage"]'))`), true, 'Charades setup shows 화면 전환 button');
    assert.equal(await evalJS(`Boolean(document.querySelector('[data-ch-action="start"]'))`), false, 'Charades start button is hidden on setup screen');
    await saveShot('06-charades-setup.png');

    // 화면 전환 -> 큰화면 준비 -> 시작 -> 3초 카운트다운
    await evalJS(`document.querySelector('[data-ch-action="open-stage"]').click()`);
    await delay(150);
    assert.equal(await evalJS(`Boolean(document.querySelector('.ch-ready-stage'))`), true, 'Charades ready stage opens after 화면 전환');
    await evalJS(`document.querySelector('[data-ch-action="start"]').click()`);
    await delay(150);
    const cdStart = await evalJS(`document.querySelector('[data-ch-countdown]')?.dataset.chCountdown`);
    assert.equal(cdStart, '3', '3-second countdown starts at 3');
    await saveShot('07-charades-countdown.png');

    // Wait for 3 -> 2 -> 1 -> 출발! -> live word (~3.6s)
    for (let i = 0; i < 50; i++) {
      if (await evalJS(`Boolean(document.querySelector('#chBigWord'))`)) break;
      await delay(100);
    }
    const word1 = await evalJS(`document.querySelector('#chBigWord')?.textContent`);
    assert.ok(word1 && word1.length > 0, 'First word appears after 3-second countdown');
    await saveShot('08-charades-playing.png');

    // Click 정답 and 못 맞춤 (패스)
    await evalJS(`document.querySelector('[data-ch-correct]').click()`);
    await delay(120);
    const afterCorrect = await evalJS(`({
      score: document.querySelector('#chScoreBig')?.textContent,
      hasStamp: Boolean(document.querySelector('.ch-fx-stamp.is-correct')),
      hasFlash: document.querySelector('.ch-stage-overlay')?.classList.contains('fx-correct')
    })`);
    assert.equal(afterCorrect.score, '1', 'Correct button increments score');
    assert.equal(afterCorrect.hasStamp, true, 'Correct button triggers visual stamp');
    assert.equal(afterCorrect.hasFlash, true, 'Correct button triggers screen flash effect');

    await evalJS(`document.querySelector('[data-ch-pass]').click()`);
    await delay(120);
    const afterPass = await evalJS(`({
      hud: document.querySelector('#chHudCounts')?.textContent,
      hasStamp: Boolean(document.querySelector('.ch-fx-stamp.is-pass')),
      hasFlash: document.querySelector('.ch-stage-overlay')?.classList.contains('fx-pass')
    })`);
    assert.ok(afterPass.hud.includes('패스 1'), 'Pass button increments pass count');
    assert.equal(afterPass.hasStamp, true, 'Pass button triggers visual stamp');
    assert.equal(afterPass.hasFlash, true, 'Pass button triggers screen shake/flash effect');

    // Finish round & check result screen
    await evalJS(`document.querySelector('[data-ch-quit]').click()`);
    await delay(200);
    const resultText = await evalJS(`document.querySelector('.ch-result-inner')?.innerText || ''`);
    assert.ok(resultText.includes('1개 맞췄어요!'), 'Result screen shows correct count');
    assert.ok(resultText.includes('한 번 더') && resultText.includes('설정으로'));
    await saveShot('09-charades-result.png');

    // Also verify 1920x1080 TV viewport renders cleanly with zero console exceptions
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await evalJS(`document.querySelector('[data-ch-back]').click()`);
    await delay(200);
    const tvScale = await evalJS(`getComputedStyle(document.documentElement).getPropertyValue('--ifirst-scale').trim()`);
    assert.ok(Number(tvScale) > 1.2, '1920x1080 TV scales 16:10 stage up cleanly: ' + tvScale);
    assert.deepEqual(consoleErrors, [], 'Zero uncaught browser runtime exceptions');
  } finally {
    socket?.close();
    browser.kill();
    srv.proc.kill();
    await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
    await fs.promises.rm(srv.dataFile, { force: true }).catch(() => {});
  }
});
