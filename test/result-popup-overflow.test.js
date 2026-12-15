'use strict';

// 셔틀런 "목표 N회 달성!" 같은 긴 결과 팝업 제목이 화면 밖으로 넘치지 않는지 검증한다.
// CSS 규칙 검증은 항상 실행하고, 브라우저가 있으면 실제 레이아웃(scrollWidth/rect)도 측정한다.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');

test('result popup CSS caps long titles inside the popup', () => {
  const css = fs.readFileSync(path.join(root, 'ifirst-upgrade.css'), 'utf8');
  const v39 = css.slice(css.indexOf('v39: 결과 팝업'));
  assert.ok(v39.length > 0, 'v39 popup overflow section exists');
  assert.match(v39, /#app \.ifirst-result-popup,[\s\S]*?overflow:\s*hidden\s*!important;/, 'popup clips overflow');
  assert.match(v39, /\.ifirst-popup-title,[\s\S]*?max-width:\s*100%\s*!important;/, 'title capped to popup width');
  assert.match(v39, /\.ifirst-popup-title\.is-long\s*\{[\s\S]*?font-size:\s*clamp\(30px, min\(8\.2vw, 15dvh\), 92px\)/, 'long title shrinks');
  assert.match(v39, /\.ifirst-popup-title\.is-xlong\s*\{[\s\S]*?font-size:\s*clamp\(26px, min\(6\.6vw, 13dvh\), 72px\)/, 'extra-long title shrinks more');
  assert.match(v39, /body\.ifirst-fixed-1610 #app \.ifirst-result-popup \.ifirst-popup-title\.is-long\s*\{\s*font-size:\s*84px/, 'TV fixed layout long title capped');

  const interval = fs.readFileSync(path.join(root, 'monday-interval.js'), 'utf8');
  assert.match(interval, /draft\.exercises = \[\.\.\.rows\]\.map/, 'interval reads exercise rows from a real NodeList (no .map on NodeList)');
  assert.doesNotMatch(interval, /querySelectorAll\('\[data-mi-name\]'\)\.at\(/, 'no .at() on NodeList');
  const shuttle = fs.readFileSync(path.join(root, 'monday-shuttle.js'), 'utf8');
  assert.match(shuttle, /function reset\(\) \{[\s\S]*?hideIfirstResultPopup/, 'shuttle reset clears goal popup');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /titleLen > 12 \? ' is-xlong' : titleLen > 8 \? ' is-long'/, 'popup tags long titles by length');
});

function findBrowser() {
  return [process.env.CHROMIUM_BIN, '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable']
    .filter(Boolean).find(bin => fs.existsSync(bin)) || null;
}
const browserBin = findBrowser();
const delay = ms => new Promise(r => setTimeout(r, ms));

test('result popup long title fits tablet landscape/portrait and TV widths (layout measurement)', { timeout: 90000, skip: !browserBin }, async () => {
  const port = 3900 + Math.floor(Math.random() * 400);
  const dataFile = path.join(os.tmpdir(), `ifirst-popup-${Date.now()}.json`);
  const srv = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root, env: { ...process.env, PORT: String(port), NODE_ENV: 'test', VEHICLE_DATA_FILE: dataFile },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ifirst-popup-e2e-'));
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
    for (const [w, h, label] of [[1280, 720, 'TV 16:9'], [1180, 820, 'tablet landscape'], [820, 1180, 'tablet portrait']]) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: baseUrl });
      for (let i = 0; i < 100; i++) {
        if (await evalJS(`typeof window.openClassroomDay === 'function'`)) break;
        await delay(100);
      }
      await evalJS(`window.openClassroomDay('월요일')`);
      await delay(300);
      await evalJS(`document.querySelector('[data-ml-tab="shuttle"]').click()`);
      await delay(300);
      const m = await evalJS(`(() => {
        const stage = document.querySelector('[data-ms-stage]');
        window.showIfirstResultPopup(stage, '목표 200회 달성!', '왕복 200회 완주 성공! 최고예요!', '#34d399', () => {});
        const popup = stage.querySelector('.ifirst-result-popup');
        const title = popup.querySelector('.ifirst-popup-title');
        const sub = popup.querySelector('.ifirst-popup-sub');
        const pr = popup.getBoundingClientRect(), tr = title.getBoundingClientRect(), sr = sub.getBoundingClientRect();
        return {
          cls: title.className,
          popup: { left: pr.left, right: pr.right, width: pr.width },
          title: { left: tr.left, right: tr.right, width: tr.width, scrollW: title.scrollWidth, clientW: title.clientWidth },
          sub: { left: sr.left, right: sr.right },
          popupScrollW: popup.scrollWidth, popupClientW: popup.clientWidth,
          vw: innerWidth
        };
      })()`);
      assert.match(m.cls, /is-long/, `${label}: long title tagged (${m.cls})`);
      assert.ok(m.title.left >= m.popup.left - 1 && m.title.right <= m.popup.right + 1,
        `${label}: title inside popup (${JSON.stringify(m)})`);
      assert.ok(m.title.left >= -1 && m.title.right <= m.vw + 1, `${label}: title inside viewport`);
      assert.ok(m.sub.left >= m.popup.left - 1 && m.sub.right <= m.popup.right + 1, `${label}: subtitle inside popup`);
      assert.ok(m.popupScrollW <= m.popupClientW + 2, `${label}: no horizontal overflow in popup`);
      // 처음부터를 눌러도 달성 텍스트가 남지 않아야 한다.
      const afterReset = await evalJS(`(() => {
        document.querySelector('#msReset').click();
        return {
          popup: !!document.querySelector('[data-ms-stage] .ifirst-result-popup'),
          celebrationHidden: document.querySelector('#msGoalCelebration').hidden
        };
      })()`);
      assert.equal(afterReset.popup, false, `${label}: shuttle reset removes goal popup`);
      assert.equal(afterReset.celebrationHidden, true, `${label}: shuttle reset hides celebration`);
    }

    // 인터벌 시작 버튼: 준비 단계를 거쳐 운동으로 진행돼야 한다.
    await send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 820, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: baseUrl });
    for (let i = 0; i < 100; i++) {
      if (await evalJS(`typeof window.openClassroomDay === 'function'`)) break;
      await delay(100);
    }
    await evalJS(`window.openClassroomDay('월요일')`);
    await delay(300);
    await evalJS(`document.querySelector('[data-ml-tab="interval"]').click()`);
    await delay(300);
    await evalJS(`document.querySelector('#miToggle').click()`);
    let started = null;
    for (let i = 0; i < 40; i++) {
      await delay(250);
      started = await evalJS(`(() => ({
        toggle: document.querySelector('#miToggle').textContent,
        clock: document.querySelector('#miClock').textContent,
        phase: document.querySelector('#miPhase').textContent
      }))()`);
      if (started.toggle === '일시정지' && started.clock !== '준비됐나요?') break;
    }
    assert.equal(started.toggle, '일시정지', `interval start begins running (${JSON.stringify(started)})`);
    assert.notEqual(started.clock, '준비됐나요?', 'interval clock leaves ready state after start');
  } finally {
    try { socket?.close(); } catch (_) {}
    try { browser?.kill(); } catch (_) {}
    try { srv.kill(); } catch (_) {}
    await fs.promises.rm(profile, { recursive: true, force: true }).catch(() => {});
    await fs.promises.rm(dataFile, { force: true }).catch(() => {});
  }
});
