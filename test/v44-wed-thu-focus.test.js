'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');

function findBrowser() {
  return [process.env.CHROMIUM_BIN, '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable']
    .filter(Boolean).find(bin => fs.existsSync(bin)) || null;
}
const browserBin = findBrowser();
const delay = ms => new Promise(r => setTimeout(r, ms));

test('v44 Chromium E2E: Wednesday 9-tab 2-row, Thursday referee badge/popup, Kick Combo, and Focus Fullscreen mode', { timeout: 90000, skip: !browserBin }, async () => {
  const port = 4200 + Math.floor(Math.random() * 400);
  const dataFile = path.join(os.tmpdir(), `ifirst-v44-${Date.now()}.json`);
  const srv = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root, env: { ...process.env, PORT: String(port), NODE_ENV: 'test', VEHICLE_DATA_FILE: dataFile },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ifirst-v44-e2e-'));
  let browser, socket;
  try {
    for (let i = 0; i < 60; i++) {
      try { const r = await fetch(`${baseUrl}/_app/health`); if (r.ok) break; } catch (_) {}
      await delay(100);
    }
    browser = spawn(browserBin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; !fs.existsSync(portFile) && i < 100; i++) await delay(50);
    const cdpPort = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const pages = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    socket = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    let seq = 0; const pending = new Map();
    socket.addEventListener('message', ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
      }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++seq; pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
    const evalJS = async expr => {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
      return r.result.value;
    };

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: baseUrl });
    await delay(900);

    // 1. Wednesday: top day banner matches other weekdays (no contest toggle inside .reference-day-heading)
    //    and .ps-nav has 9 buttons arranged 5 on row 1, 4 on row 2
    await evalJS(`window.openClassroomDay('수요일')`);
    await delay(400);
    const wed = await evalJS(`(() => {
      const headingHasContest = !!document.querySelector('.reference-day-heading [data-poomsae-contest-toggle]');
      const tabs = [...document.querySelectorAll('.ps-nav .ps-tab')];
      const rows = tabs.map(t => Math.round(t.getBoundingClientRect().top));
      const row1Top = rows[0];
      const row1Count = rows.filter(y => Math.abs(y - row1Top) <= 6).length;
      const row2Count = tabs.length - row1Count;
      const labels = tabs.map(t => t.textContent.trim());
      const yellowCharyeot = !!document.querySelector('.ps-top-position');
      const setTabs = document.querySelectorAll('.ps-set-tab').length;
      return { headingHasContest, total: tabs.length, row1Count, row2Count, lastLabel: labels[labels.length - 1], prevLabel: labels[labels.length - 2], yellowCharyeot, setTabs };
    })()`);
    assert.equal(wed.headingHasContest, false, 'contest button removed from Wednesday day heading');
    assert.equal(wed.total, 9, 'Wednesday has 9 program tabs');
    assert.equal(wed.row1Count, 5, 'Row 1 has 5 tabs');
    assert.equal(wed.row2Count, 4, 'Row 2 has 4 tabs');
    assert.equal(wed.prevLabel, '도복 정리 방법');
    assert.equal(wed.lastLabel, '품새 대회 · QR 채점');
    assert.equal(wed.yellowCharyeot, false, 'yellow 차렷 button removed');
    assert.equal(wed.setTabs, 0, 'Taegeuk 1-8 bar removed');

    // Look mode start enters fullscreen focus stage
    await evalJS(`document.querySelector('[data-ps-tab="look"]').click()`);
    await delay(250);
    await evalJS(`document.querySelector('.ps-look-start-btn').click()`);
    await delay(250);
    const lookFocus = await evalJS(`(() => {
      const host = document.querySelector('[data-dojang-focus-host="true"]');
      const app = document.getElementById('app');
      const r = host?.getBoundingClientRect();
      const ar = app?.getBoundingClientRect();
      const fixed = document.body.classList.contains('ifirst-fixed-1610');
      return {
        active: document.body.classList.contains('dojang-focus-mode'),
        hasExit: !!document.getElementById('dojangFocusExitBtn'),
        fullW: r ? Math.round(r.width) : 0,
        fullH: r ? Math.round(r.height) : 0,
        targetW: fixed && ar ? Math.round(ar.width) : innerWidth,
        targetH: fixed && ar ? Math.round(ar.height) : innerHeight
      };
    })()`);
    assert.equal(lookFocus.active, true, 'Look start enters fullscreen focus mode');
    assert.equal(lookFocus.hasExit, true, 'Exit button shown in focus mode');
    assert.ok(lookFocus.fullW >= lookFocus.targetW - 2 && lookFocus.fullH >= lookFocus.targetH - 2, `Focus stage fills stage (${JSON.stringify(lookFocus)})`);
    await evalJS(`document.getElementById('dojangFocusExitBtn').click()`);
    await delay(150);
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), false, 'Exit button leaves focus mode');

    // 2. Thursday referee board: compact badge (대기 0/1, no 진행), no undo text, floating popup does not resize siblings
    await evalJS(`window.openClassroomDay('목요일')`);
    await delay(450);
    const thuRef = await evalJS(`(() => {
      const badges = [...document.querySelectorAll('.arena-conn-badge')].map(b => b.textContent.trim());
      const hasUndoHint = document.querySelector('.arena-grid-5x2').textContent.includes('마지막 득점 취소');
      const card1 = document.querySelector('.arena-card[data-court="1"]');
      const card2 = document.querySelector('.arena-card[data-court="2"]');
      const beforeH1 = Math.round(card1.getBoundingClientRect().height);
      const beforeH2 = Math.round(card2.getBoundingClientRect().height);
      card1.querySelector('details.arena-settings summary').click();
      const afterH1 = Math.round(card1.getBoundingClientRect().height);
      const afterH2 = Math.round(card2.getBoundingClientRect().height);
      const formPos = getComputedStyle(card1.querySelector('details.arena-settings form')).position;
      // Opening court 2 closes court 1
      card2.querySelector('details.arena-settings summary').click();
      const openCount = document.querySelectorAll('details.arena-settings[open]').length;
      return { firstBadge: badges[0], hasJinHaeng: badges.some(t => t.includes('진행') || t.includes('명')), hasUndoHint, beforeH1, afterH1, beforeH2, afterH2, formPos, openCount };
    })()`);
    assert.equal(thuRef.firstBadge, '대기 0/1');
    assert.equal(thuRef.hasJinHaeng, false, 'no 진행 or 명 in badge');
    assert.equal(thuRef.hasUndoHint, false, 'undo hint paragraph removed from court settings');
    assert.equal(thuRef.formPos, 'absolute', 'court settings renders as floating popup');
    assert.ok(Math.abs(thuRef.afterH2 - thuRef.beforeH2) <= 2, 'opening court 1 popup does not stretch court 2');
    assert.equal(thuRef.openCount, 1, 'only one court settings popup open at a time');

    // 3. Kick Combo: removed blue kicker & bottom description, enters fullscreen focus on draw
    await evalJS(`document.querySelector('[data-thu-tab="combo"]').click()`);
    await delay(300);
    const combo = await evalJS(`(() => {
      const heading = document.querySelector('.combo-room .sport-heading');
      const txt = heading.textContent;
      document.querySelector('#drawComboSeqBtn').click();
      return {
        hasKicker: txt.includes('연속 기록 도전'),
        hasSub: txt.includes('콤보 숫자가 계속 쌓여요'),
        hasTitle: txt.includes('발차기 콤보')
      };
    })()`);
    await delay(200);
    const comboFocus = await evalJS(`(() => ({
      active: document.body.classList.contains('dojang-focus-mode'),
      hostIsCombo: !!document.querySelector('.combo-room[data-dojang-focus-host="true"]'),
      cards: document.querySelectorAll('.combo-arcade-card').length
    }))()`);
    assert.equal(combo.hasKicker, false, 'blue kicker removed');
    assert.equal(combo.hasSub, false, 'bottom hint removed');
    assert.equal(combo.hasTitle, true, 'white title kept');
    assert.equal(comboFocus.active, true, 'Kick combo draw enters fullscreen focus mode');
    assert.equal(comboFocus.hostIsCombo, true, 'Combo room is the fullscreen focus host');
    assert.equal(comboFocus.cards, 3, '3 kick combo cards rendered');
    await evalJS(`document.querySelector('#resetComboSeqBtn').click()`);
    await delay(150);
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), false, 'Reset exits fullscreen focus mode');
  } finally {
    try { socket?.close(); } catch (_) {}
    try { browser?.kill(); } catch (_) {}
    try { srv.kill(); } catch (_) {}
    await fs.promises.rm(profile, { recursive: true, force: true }).catch(() => {});
    await fs.promises.rm(dataFile, { force: true }).catch(() => {});
  }
});
