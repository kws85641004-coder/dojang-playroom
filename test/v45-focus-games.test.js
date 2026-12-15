'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('v45 focus triggers match the real buttons of the 8 activities', () => {
  const upgrade = read('ifirst-upgrade.js');
  const games = read('monday-games.js');
  const dice = read('monday-dice.js');
  const wheel = read('monday-wheel.js');
  const interval = read('monday-interval.js');
  const shuttle = read('monday-shuttle.js');

  // monday-games buttons carry data-action (dataset.action), never data-act.
  assert.match(games, /button\.dataset\.action = action/);
  assert.doesNotMatch(upgrade, /\[data-act=/, 'v44 data-act selectors matched nothing');
  for (const action of ['rope-toggle', 'signal-start', 'bomb-start']) {
    assert.ok(upgrade.includes(`[data-action="${action}"]`), `validation hook for ${action}`);
  }
  for (const action of ['rope-reset', 'signal-reset', 'bomb-reset']) {
    assert.ok(upgrade.includes(`[data-action="${action}"]`), `cleanup reset for ${action}`);
  }

  // Dice / wheel source labels retained; wave1 uses explicit 화면 전환 -> fullscreen 시작.
  assert.match(dice, /id="rollBtn"[^>]*>[\s\S]*?주사위 굴리기/);
  assert.match(wheel, /spin\.id = 'spinBtn'/);
  assert.match(wheel, /'돌리기'/);
  assert.ok(upgrade.includes("data-sf-open"), 'explicit 화면 전환 trigger attribute');
  assert.ok(upgrade.includes("'화면 전환'"), 'explicit 화면 전환 label');
  assert.ok(upgrade.includes('validateWave1BeforeEnter'), 'pre-fullscreen settings validation');
  assert.ok(upgrade.includes('cleanupWave1Host'), 'return-to-setup cleanup');

  // Hosts are the 8 wave1 activity roots; start buttons inside [data-sf-wave1] no longer auto-switch fullscreen.
  assert.match(interval, /class="mi-clock"/);
  assert.match(shuttle, /class="ms-shuttle"/);
  for (const host of ['#app .mi-clock', '#app .ms-shuttle', '#app .mw-root', '#app .mg-root', '#app .mdice-layout', '#app .reference-timer', '#app .ts-root', '#app .reference-random']) {
    assert.ok(upgrade.includes(`'${host}'`), `wave1 host ${host}`);
  }
  assert.match(upgrade, /closest\('\.ch-root, \.ch-stage-overlay, \[data-sf-wave1\]'\)/, 'wave1 start buttons do not auto-trigger fullscreen');
  assert.doesNotMatch(upgrade, /return '#app \.mi-stage'|return '#app \.ms-stage'|return '#app \.ts-stage'/);

  // Navigation / tab switching exits focus mode.
  for (const sel of ['[data-mi-mode]', '[data-wheel-kind]', '[data-ml-tab]', '[data-reference-tool]', '[data-back]']) {
    assert.ok(upgrade.includes(sel), `exit selector ${sel}`);
  }

  // Validation checks prevent invalid interval/shuttle/games entry into fullscreen.
  assert.match(upgrade, /\.mi-settings\.mi-dirty/);
});

test('v45 focus CSS fills the stage, hides settings, keeps safe padding and auto-shrinks big text', () => {
  const css = read('ifirst-upgrade.css');
  const focus = css.slice(css.indexOf('v44: 몸으로 말해요 방식 전체화면 몰입 모드'));
  assert.ok(focus.length > 1000, 'focus CSS section exists');

  // Specificity: host rule must beat #app .mi-stage-style ID rules, and
  // container-type ancestors must not trap the fixed/absolute host.
  assert.match(focus, /body\.dojang-focus-mode #app\[data-context\] \[data-dojang-focus-host="true"\] \{/);
  assert.match(focus, /:has\(\[data-dojang-focus-host="true"\]\) \{[^}]*container-type: none !important/);

  // 16:10 tablet / 16:9 TV crop: top/bottom safe padding on the host.
  assert.match(focus, /padding: calc\(56px \+ var\(--tv-safe-y, 0px\)\) 24px calc\(20px \+ var\(--tv-safe-y, 0px\)\) !important/);
  assert.match(focus, /body\.ifirst-fixed-1610\.dojang-focus-mode #app\[data-context\] \[data-dojang-focus-host="true"\] \{[^}]*padding: 58px 24px 20px !important/);

  // Settings panels hidden for every activity root.
  for (const sel of [
    '.mi-clock[data-dojang-focus-host="true"] :is(.mi-settings',
    '.ms-shuttle[data-dojang-focus-host="true"] :is(.ms-heading, .ms-sidebar',
    '.mg-root[data-dojang-focus-host="true"] :is(.mg-kicker, .mg-control-title, .mg-chips, .mg-settings',
    '.mdice-layout[data-dojang-focus-host="true"] :is(.mdice-kind, .mdice-countpanel',
    '.mw-root[data-dojang-focus-host="true"] :is(.mw-controls, .ml-wheel-picker'
  ]) {
    assert.ok(focus.includes(sel), `settings hidden: ${sel}`);
  }
  assert.doesNotMatch(focus, /\.mg-setup/, 'mg settings class is .mg-settings, not .mg-setup');

  // Main element flex-fills and big text auto-shrinks instead of overflowing.
  for (const sel of ['.mi-stage', '.ms-stage', '.mg-stage', '.mdice-stage', '.mw-stage']) {
    assert.ok(focus.includes(sel), `focus main ${sel}`);
  }
  assert.match(focus, /#miClock \{\s*font-size: clamp\(72px, min\(24cqw, 34dvh\), 230px\)/);
  assert.match(focus, /\.mg-giant,[\s\S]*?font-size: clamp\(56px, min\(17cqw, 30dvh\), 190px\)/);
  assert.match(focus, /\.ms-round strong \{\s*font-size: clamp\(90px, min\(22cqw, 32dvh\), 240px\)/);
  assert.match(focus, /overflow-wrap: anywhere !important/);

  // Primary buttons stay large and tappable inside focus mode.
  assert.match(focus, /\.mi-actions > button \{\s*height: 64px/);
  assert.match(focus, /\.ms-actions > button \{\s*height: 64px/);
  assert.match(focus, /\.mg-control-row > button \{\s*height: 64px/);
  assert.match(focus, /\.mdice-roll \{[^}]*height: 68px/);
  assert.match(focus, /\.mw-hub-spin \{\s*width: 104px/);
});

test('v45 dice roll is not finished early by the focus-mode stage resize', () => {
  const dice = read('monday-dice.js');
  const measure = dice.slice(dice.indexOf('function measure()'), dice.indexOf('function refreshCount()'));
  assert.doesNotMatch(measure, /finish\(active\)/, 'measure() must not settle a running roll');
  assert.match(measure, /if \(active\) return;/);
  assert.match(dice, /setBusy\(false\);\s*measure\(\);/);
});

function findBrowser() {
  return [process.env.CHROMIUM_BIN, '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable']
    .filter(Boolean).find(bin => fs.existsSync(bin)) || null;
}
const browserBin = findBrowser();
const delay = ms => new Promise(r => setTimeout(r, ms));

test('v45 Chromium E2E: dice/wheel/rope/signal/bomb/interval/circuit/shuttle follow 5-stage flow', { timeout: 120000, skip: !browserBin }, async () => {
  const port = 4300 + Math.floor(Math.random() * 400);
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
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
      return r.result.value;
    };
    const click = async sel => { await evalJS(`document.querySelector(${JSON.stringify(sel)}).click()`); await delay(350); };
    const setupInfo = (mainSel, settingsSel) => evalJS(`(() => {
      const sw = document.querySelector('[data-sf-open]');
      const main = document.querySelector(${JSON.stringify(mainSel)});
      const settings = ${JSON.stringify(settingsSel)} ? document.querySelector(${JSON.stringify(settingsSel)}) : null;
      return {
        focusActive: document.body.classList.contains('dojang-focus-mode'),
        switchText: sw ? sw.textContent.trim() : null,
        mainDisplay: main ? getComputedStyle(main).display : null,
        settingsDisplay: settings ? getComputedStyle(settings).display : null
      };
    })()`);
    const assertSetup = async (mainSel, settingsSel, label) => {
      const info = await setupInfo(mainSel, settingsSel);
      assert.equal(info.focusActive, false, `${label}: setup starts out of fullscreen`);
      assert.equal(info.switchText, '화면 전환', `${label}: 화면 전환 button present in setup`);
      assert.equal(info.mainDisplay, 'none', `${label}: main stage hidden in setup`);
      if (info.settingsDisplay !== null) assert.notEqual(info.settingsDisplay, 'none', `${label}: settings visible in setup`);
    };
    const focusInfo = (mainSel, btnSel, settingsSel) => evalJS(`(() => {
      const host = document.querySelector('[data-dojang-focus-host="true"]');
      const app = document.getElementById('app');
      const R = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
      const settings = ${JSON.stringify(settingsSel)} ? document.querySelector(${JSON.stringify(settingsSel)}) : null;
      return {
        active: document.body.classList.contains('dojang-focus-mode'),
        hostClass: host ? host.className : null,
        host: R(host), app: R(app),
        main: R(document.querySelector(${JSON.stringify(mainSel)})),
        btn: R(document.querySelector(${JSON.stringify(btnSel)})),
        settingsDisplay: settings ? getComputedStyle(settings).display : null,
        hasExit: !!document.getElementById('dojangFocusExitBtn')
      };
    })()`);
    const assertFocus = (info, hostClass, label) => {
      assert.equal(info.active, true, `${label}: focus mode on (${JSON.stringify(info)})`);
      assert.ok(info.hostClass && info.hostClass.includes(hostClass), `${label}: host is ${hostClass} (${info.hostClass})`);
      assert.equal(info.hasExit, true, `${label}: exit button shown`);
      assert.ok(info.host.w >= info.app.w - 2 && info.host.h >= info.app.h - 2, `${label}: host fills stage (${JSON.stringify(info)})`);
      assert.ok(info.main && info.main.w > info.host.w * 0.35 && info.main.h > info.host.h * 0.35, `${label}: main element large (${JSON.stringify(info.main)})`);
      const mainCx = info.main.x + info.main.w / 2, hostCx = info.host.x + info.host.w / 2;
      assert.ok(Math.abs(mainCx - hostCx) <= info.host.w * 0.12, `${label}: main centered (${mainCx} vs ${hostCx})`);
      assert.ok(info.btn && info.btn.x >= info.host.x - 2 && info.btn.y >= info.host.y - 2 &&
        info.btn.x + info.btn.w <= info.host.x + info.host.w + 2 &&
        info.btn.y + info.btn.h <= info.host.y + info.host.h + 2,
        `${label}: primary button inside fullscreen (${JSON.stringify(info.btn)})`);
      if (info.settingsDisplay !== null) assert.equal(info.settingsDisplay, 'none', `${label}: settings panel hidden`);
    };
    const assertExited = async label => {
      await delay(200);
      assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), false, `${label}: focus mode off`);
      assert.equal(await evalJS(`!!document.getElementById('dojangFocusExitBtn')`), false, `${label}: exit button removed`);
    };

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: baseUrl });
    for (let i = 0; i < 100; i++) {
      if (await evalJS(`typeof window.openClassroomDay === 'function'`)) break;
      await delay(100);
    }
    await delay(300);

    // 인터벌: 설정 → 화면 전환 → 큰화면 시작 → 나가기 → 서킷 전환 → 화면 전환 → 리셋(큰화면 유지) → 나가기
    await evalJS(`window.openClassroomDay('월요일')`);
    await delay(500);
    await click('[data-weekday-choice="interval"]');
    await assertSetup('.mi-stage', '.mi-settings', '인터벌');
    await click('[data-sf-open="#app .mi-clock"]');
    assertFocus(await focusInfo('.mi-stage', '#miToggle', '.mi-settings'), 'mi-clock', '인터벌');
    await click('#miToggle');
    await click('#dojangFocusExitBtn');
    await assertExited('인터벌 설정으로 복귀');
    await click('[data-mi-mode="circuit"]');
    await assertSetup('.mi-stage', '.mi-settings', '서킷');
    await click('[data-sf-open="#app .mi-clock"]');
    assertFocus(await focusInfo('.mi-stage', '#miToggle', '.mi-settings'), 'mi-clock', '서킷');
    await click('#miToggle');
    await click('#miReset');
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), true, '서킷 리셋은 큰화면 준비 유지');
    await click('#dojangFocusExitBtn');
    await assertExited('서킷 나가기');

    // 셔틀런: 설정 → 화면 전환 → 시작 → 나가기 종료
    await click('[data-ml-tab="shuttle"]');
    await assertSetup('.ms-main', '.ms-settings', '셔틀런');
    await click('[data-sf-open="#app .ms-shuttle"]');
    assertFocus(await focusInfo('.ms-stage', '#msToggle', '.ms-sidebar'), 'ms-shuttle', '셔틀런');
    await click('#msToggle');
    await click('#dojangFocusExitBtn');
    await assertExited('셔틀런 나가기');

    // 룰렛: 설정 → 화면 전환 → 중앙 돌리기 버튼(아래 시작 버튼 없음) → 나가기 종료
    await click('[data-ml-tab="exercise"]');
    await assertSetup('.mw-play', '.mw-controls', '룰렛');
    await click('[data-sf-open="#app .mw-root"]');
    assertFocus(await focusInfo('.mw-stage', '.mw-hub-spin', '.mw-controls'), 'mw-root', '룰렛');
    assert.equal(await evalJS(`Boolean(document.querySelector('.sf-wheel-start-btn'))`), false, '룰렛 아래 시작 버튼 없음');
    await click('.mw-hub-spin');
    await click('#dojangFocusExitBtn');
    await assertExited('룰렛 나가기');

    // 왕중왕전: 설정 → 화면 전환 → 시작 → 나가기 종료
    await click('[data-ml-tab="games"]');
    await assertSetup('.mg-display', '.mg-settings', '왕중왕전');
    await click('[data-sf-open="#app .mg-root"]');
    assertFocus(await focusInfo('.mg-stage', '[data-action="rope-toggle"]', '.mg-settings'), 'mg-root', '왕중왕전');
    await click('[data-action="rope-toggle"]');
    await click('#dojangFocusExitBtn');
    await assertExited('왕중왕전 나가기');

    // 반응도전: 설정 → 화면 전환 → 시작 → 나가기 종료
    await evalJS(`window.openToolboxUtility('signal', { context: 'equipment' })`);
    await delay(500);
    await assertSetup('.mg-display', '.mg-settings', '반응도전');
    await click('[data-sf-open="#app .mg-root"]');
    assertFocus(await focusInfo('.mg-stage', '[data-action="signal-start"], [data-action="signal-pause"]', '.mg-settings'), 'mg-root', '반응도전');
    await click('[data-action="signal-start"]');
    await click('#dojangFocusExitBtn');
    await assertExited('반응도전 나가기');

    // 폭탄게임: 설정 → 화면 전환 → 시작 → 정지 결과 화면('한 번 더'/'설정으로') → 설정으로 복귀
    await evalJS(`window.openToolboxUtility('bomb', { context: 'equipment' })`);
    await delay(500);
    await assertSetup('.mg-display', '.mg-settings', '폭탄게임');
    await evalJS(`window.clockAudio && (window.clockAudio.prepare = (_s, opts) => { opts.onStart?.(); return () => {}; })`);
    await click('[data-sf-open="#app .mg-root"]');
    assertFocus(await focusInfo('.mg-stage', '[data-action="bomb-start"]', '.mg-settings'), 'mg-root', '폭탄게임');
    await click('[data-action="bomb-start"]');
    await delay(200);
    await click('[data-action="bomb-stop"]');
    assert.equal(await evalJS(`Boolean(document.querySelector('.ifirst-result-popup [data-sf-result-again]') && document.querySelector('.ifirst-result-popup [data-sf-result-back]'))`), true, '폭탄게임: 정지 시 결과 전용 2버튼 표시');
    await click('[data-sf-result-back]');
    await assertExited('폭탄게임 결과 설정으로');

    // 주사위: 설정 → 화면 전환 → 큰화면 시작 → 애니메이션 리사이즈 조기 종료 없음 & 결과 화면 → 설정으로
    await evalJS(`window.openToolboxUtility('dice', { context: 'equipment' })`);
    await delay(500);
    await assertSetup('.mdice-play', '.mdice-countpanel', '주사위');
    await click('[data-sf-open="#app .mdice-layout"]');
    assertFocus(await focusInfo('.mdice-stage', '#rollBtn', '.mdice-reference'), 'mdice-layout', '주사위');
    await click('#rollBtn');
    assert.equal(await evalJS(`!!document.querySelector('.mdice-result.is-popup-open')`), false,
      '주사위: 전체화면 리사이즈로 굴리기가 즉시 끝나지 않음');
    await delay(2400);
    assert.equal(await evalJS(`!!document.querySelector('.mdice-result.is-popup-open')`), true, '주사위: 결과 상태 도달');
    assert.equal(await evalJS(`!!document.querySelector('.ifirst-result-popup [data-sf-result-again]') && !!document.querySelector('.ifirst-result-popup [data-sf-result-back]')`), true, '주사위: 결과 화면 2버튼 표시');
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), true, '주사위: 결과까지 전체화면 유지');
    await click('[data-sf-result-back]');
    await assertExited('주사위 결과 설정으로');

    // 탭 전환 시 종료
    await evalJS(`window.openClassroomDay('월요일')`);
    await delay(500);
    await click('[data-weekday-choice="interval"]');
    await click('[data-sf-open="#app .mi-clock"]');
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), true, '탭 전환 전 전체화면');
    await click('[data-ml-tab="shuttle"]');
    await assertExited('월요일 탭 전환');
  } finally {
    try { socket?.close(); } catch (_) {}
    try { browser?.kill(); } catch (_) {}
    try { srv.kill(); } catch (_) {}
    await fs.promises.rm(profile, { recursive: true, force: true }).catch(() => {});
    await fs.promises.rm(dataFile, { force: true }).catch(() => {});
  }
});
