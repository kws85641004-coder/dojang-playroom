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

/* v45 B파트: 품새 전체 탭 큰화면 버튼, 대회 만들기 전체화면, 심판 전광판 큰화면 */
test('v45 Chromium E2E: poomsae tab focus buttons, contest create fullscreen, referee focus button', { timeout: 120000, skip: !browserBin }, async () => {
  const port = 4600 + Math.floor(Math.random() * 400);
  const dataFile = path.join(os.tmpdir(), `ifirst-v45-${Date.now()}.json`);
  const srv = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root, env: { ...process.env, PORT: String(port), NODE_ENV: 'test', VEHICLE_DATA_FILE: dataFile },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ifirst-v45-e2e-'));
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
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' :: ' + expr.slice(0, 160));
      return r.result.value;
    };
    const waitFor = async (expr, label) => {
      for (let i = 0; i < 60; i++) {
        if (await evalJS(`Boolean(${expr})`)) return;
        await delay(100);
      }
      throw new Error('timeout waiting for ' + label);
    };
    // 몰입 호스트가 스테이지 전체를 채우고 핵심 컨트롤이 호스트 안에 있는지 측정
    const focusGeometry = controlSel => evalJS(`(() => {
      const host = document.querySelector('[data-dojang-focus-host="true"]');
      const app = document.getElementById('app');
      const ctrl = document.querySelector(${JSON.stringify(controlSel)});
      const exit = document.getElementById('dojangFocusExitBtn');
      const r = host?.getBoundingClientRect();
      const ar = app?.getBoundingClientRect();
      const cr = ctrl?.getBoundingClientRect();
      const er = exit?.getBoundingClientRect();
      const fixed = document.body.classList.contains('ifirst-fixed-1610');
      return {
        active: document.body.classList.contains('dojang-focus-mode'),
        hostClass: host ? host.className : '',
        hasExit: !!exit,
        exitInView: !!er && er.top >= 0 && er.bottom <= innerHeight + 2 && er.right <= innerWidth + 2,
        fullW: r ? Math.round(r.width) : 0,
        fullH: r ? Math.round(r.height) : 0,
        targetW: fixed && ar ? Math.round(ar.width) : innerWidth,
        targetH: fixed && ar ? Math.round(ar.height) : innerHeight,
        ctrlInside: !!cr && !!r && cr.top >= r.top - 2 && cr.bottom <= r.bottom + 2 && cr.left >= r.left - 2 && cr.right <= r.right + 2,
        padTop: host ? parseFloat(getComputedStyle(host).paddingTop) : 0,
        padBottom: host ? parseFloat(getComputedStyle(host).paddingBottom) : 0
      };
    })()`);
    const assertFocus = (geo, hostClass, label) => {
      assert.equal(geo.active, true, label + ': focus mode active');
      assert.ok(geo.hostClass.split(/\s+/).includes(hostClass), `${label}: host is .${hostClass} (got ${geo.hostClass})`);
      assert.equal(geo.hasExit, true, label + ': exit button shown');
      assert.equal(geo.exitInView, true, label + ': exit button inside viewport');
      assert.ok(geo.fullW >= geo.targetW - 2 && geo.fullH >= geo.targetH - 2, `${label}: focus stage fills screen (${JSON.stringify(geo)})`);
      assert.equal(geo.ctrlInside, true, label + ': key controls inside focus host (no clipping)');
      assert.ok(geo.padTop >= 56 && geo.padBottom >= 20, `${label}: top/bottom safe padding kept (${geo.padTop}/${geo.padBottom})`);
    };
    const exitFocus = async label => {
      await evalJS(`document.getElementById('dojangFocusExitBtn').click()`);
      await delay(180);
      assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), false, label + ': exit button leaves focus mode');
      assert.equal(await evalJS(`!!document.querySelector('[data-dojang-focus-host="true"]')`), false, label + ': focus host cleared');
    };

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: baseUrl });
    await waitFor(`typeof window.openClassroomDay === 'function'`, 'app boot');
    await delay(500);

    /* 1. 수요일 품새: 허브 배너로 진입하면 subbar 9 pills + 내부 탭 숨김 + 큰화면 버튼 표시 */
    await evalJS(`window.openClassroomDay('수요일')`);
    await waitFor(`document.querySelector('[data-weekday-choice="basic"]')`, 'wednesday hub banner');
    await evalJS(`document.querySelector('[data-weekday-choice="basic"]').click()`);
    await waitFor(`document.querySelector('[data-ps-focus-btn]')`, 'poomsae focus button');
    await delay(300);
    const nav = await evalJS(`(() => {
      const pills = [...document.querySelectorAll('[data-weekday-subbar="수요일"] [data-weekday-switch]')];
      const innerTabs = [...document.querySelectorAll('.ps-nav .ps-tab')];
      const focusBtn = document.querySelector('[data-ps-focus-btn]');
      const fr = focusBtn.getBoundingClientRect();
      const subbar = document.querySelector('[data-weekday-subbar="수요일"]').getBoundingClientRect();
      return {
        total: pills.length,
        activePill: pills.find(b => b.getAttribute('aria-pressed') === 'true')?.dataset.weekdaySwitch,
        innerTabsHidden: innerTabs.length > 0 && innerTabs.every(t => getComputedStyle(t).display === 'none'),
        focusText: focusBtn.textContent.trim(),
        focusBelowSubbar: fr.top >= subbar.bottom - 2,
        focusVisible: fr.width > 0 && fr.height > 0
      };
    })()`);
    assert.equal(nav.total, 9, 'Wednesday subbar keeps 9 activity pills');
    assert.equal(nav.activePill, 'basic', 'basic pill active after hub entry');
    assert.equal(nav.innerTabsHidden, true, 'studio inner tab buttons hidden behind subbar');
    assert.match(nav.focusText, /큰화면/, 'focus button label');
    assert.equal(nav.focusBelowSubbar, true, 'focus button sits below subbar (no overlap)');
    assert.equal(nav.focusVisible, true, 'focus button visible');

    /* 2. 몰입 중 탭 전환 시 몰입이 풀린다 */
    await evalJS(`document.querySelector('[data-ps-tab="learn"]').click()`);
    await delay(250);
    await evalJS(`document.querySelector('[data-ps-focus-btn]').click()`);
    await delay(250);
    assertFocus(await focusGeometry('.ps-bottom-bar'), 'ps-study-workspace', 'learn tab switch setup');
    await evalJS(`document.querySelector('[data-ps-tab="quiz"]').click()`);
    await delay(250);
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), false, 'tab switch exits focus mode');
    assert.equal(await evalJS(`document.querySelector('[data-ps-tab="quiz"]').getAttribute('aria-pressed')`), 'true', 'quiz tab active after switch');

    /* 3. 전체 8개 탭: 큰화면 버튼 존재 → 진입(해당 스테이지 호스트) → 나가기 */
    const TABS = [
      ['basic', 'ps-study-workspace', '.ps-bottom-bar'],
      ['learn', 'ps-study-workspace', '.ps-bottom-bar'],
      ['quiz', 'ps-quiz-stage', '.ps-quiz-controls'],
      ['listen', 'ps-listen-stage', '.ps-listen-bar'],
      ['look', 'ps-look-stage', '.ps-look-start-btn'],
      ['required', 'ps-study-workspace', '.ps-bottom-bar'],
      ['belt', 'ps-care-workspace', '.ps-care-detail .ps-detail-controls'],
      ['dobok', 'ps-care-workspace', '.ps-care-detail .ps-detail-controls']
    ];
    for (const [tab, hostClass, controlSel] of TABS) {
      await evalJS(`document.querySelector('[data-ps-tab="${tab}"]').click()`);
      await delay(280);
      const btn = await evalJS(`(() => {
        const b = document.querySelector('[data-ps-focus-btn]');
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { tab: b.dataset.psFocusTab, text: b.textContent.trim(), visible: r.width > 0 && r.height > 0 };
      })()`);
      assert.ok(btn, tab + ': focus button exists');
      assert.equal(btn.tab, tab, tab + ': focus button targets current tab');
      assert.match(btn.text, /큰화면/, tab + ': focus button label');
      assert.equal(btn.visible, true, tab + ': focus button visible');
      await evalJS(`document.querySelector('[data-ps-focus-btn]').click()`);
      await delay(280);
      assertFocus(await focusGeometry(controlSel), hostClass, tab + ' tab');
      await exitFocus(tab + ' tab');
    }

    /* 4. 16:9(1280x720) 잘림 기준: 품새 배우기 큰화면에서 상단 제목·하단 버튼이 호스트 안에 있음 */
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await delay(350);
    await evalJS(`document.querySelector('[data-ps-tab="learn"]').click()`);
    await delay(280);
    await evalJS(`document.querySelector('[data-ps-focus-btn]').click()`);
    await delay(280);
    assertFocus(await focusGeometry('.ps-bottom-bar'), 'ps-study-workspace', 'learn 16:9 bottom bar');
    assertFocus(await focusGeometry('.ps-study-top'), 'ps-study-workspace', 'learn 16:9 top header');
    await exitFocus('learn 16:9');

    /* 5. 품새대회 QR채점: 대회 만들기를 누르면 전체화면 몰입 모드 */
    await evalJS(`document.querySelector('[data-poomsae-contest-toggle]').click()`);
    await waitFor(`document.querySelector('.pc-create-submit')`, 'contest setup');
    await delay(250);
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), false, 'contest setup starts outside focus mode');
    await evalJS(`(() => {
      const ta = document.querySelector('textarea[name="names"]');
      ta.value = '김태권\\n이품새\\n박겨루\\n최발차';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('.pc-create-submit').click();
    })()`);
    await waitFor(`document.body.classList.contains('dojang-focus-mode')`, 'contest create focus mode');
    await waitFor(`document.querySelector('#poomsaeContestHost')?.textContent.includes('대진표')`, 'contest bracket');
    await delay(250);
    assertFocus(await focusGeometry('.pc-heading'), 'pc-coach-stage', 'contest create');
    assert.equal(
      await evalJS(`document.querySelector('[data-dojang-focus-host="true"]').id`),
      'poomsaeContestHost',
      'contest focus host is the contest host element'
    );
    await exitFocus('contest create');

    /* 6. 심판 전광판: 라운드 시작 전에도 큰화면 버튼으로 몰입 진입 */
    await evalJS(`window.openClassroomDay('목요일')`);
    await waitFor(`document.querySelector('[data-weekday-choice="referee"]')`, 'thursday hub banner');
    await evalJS(`document.querySelector('[data-weekday-choice="referee"]').click()`);
    await waitFor(`document.querySelector('#refereeFocusBtn')`, 'referee focus button');
    await delay(350);
    const ref = await evalJS(`(() => {
      const b = document.querySelector('#refereeFocusBtn');
      const r = b.getBoundingClientRect();
      return {
        text: b.textContent.trim(),
        visible: r.width > 0 && r.height > 0,
        inToolbar: !!b.closest('.arena-toolbar'),
        roundLabel: document.querySelector('#toggleRoundTimerBtn').textContent.trim(),
        focusBefore: document.body.classList.contains('dojang-focus-mode')
      };
    })()`);
    assert.match(ref.text, /큰화면/, 'referee focus button label');
    assert.equal(ref.visible, true, 'referee focus button visible');
    assert.equal(ref.inToolbar, true, 'referee focus button in arena toolbar');
    assert.equal(ref.roundLabel, '시작', 'round timer not started yet');
    assert.equal(ref.focusBefore, false, 'referee starts outside focus mode');
    await evalJS(`document.querySelector('#refereeFocusBtn').click()`);
    await delay(300);
    assertFocus(await focusGeometry('.arena-toolbar'), 'referee-room', 'referee focus');
    assertFocus(await focusGeometry('.arena-grid-5x2'), 'referee-room', 'referee focus courts');
    await exitFocus('referee focus');
  } finally {
    try { socket?.close(); } catch (_) {}
    try { browser?.kill(); } catch (_) {}
    try { srv.kill(); } catch (_) {}
    await fs.promises.rm(profile, { recursive: true, force: true }).catch(() => {});
    await fs.promises.rm(dataFile, { force: true }).catch(() => {});
  }
});
