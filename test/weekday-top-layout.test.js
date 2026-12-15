'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');

function findBrowser() {
  const candidates = [
    process.env.CHROMIUM_BIN,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable'
  ].filter(Boolean);
  return candidates.find(bin => fs.existsSync(bin)) || null;
}

const browserBin = findBrowser();

function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

async function startServer() {
  const port = 3900 + Math.floor(Math.random() * 400);
  const dataFile = path.join(os.tmpdir(), `ifirst-weekday-layout-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
  const proc = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root,
    env: { ...process.env, PORT: String(port), NODE_ENV: 'test', VEHICLE_DATA_FILE: dataFile },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  proc.stdout.on('data', d => { logs += d.toString(); });
  proc.stderr.on('data', d => { logs += d.toString(); });
  const baseUrl = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${baseUrl}/_app/health`);
      if (r.ok) return { proc, baseUrl, dataFile };
    } catch (_) {}
    await delay(100);
  }
  proc.kill();
  throw new Error('Server failed to start: ' + logs);
}

test('CSS defines compact single-row weekday banner and enlarged classroom stage', () => {
  const css = fs.readFileSync(path.join(root, 'ifirst-upgrade.css'), 'utf8');
  assert.match(css, /--ifirst-classroom-stage-h:\s*454px;/, '16:9 fixed classroom stage height defined');
  assert.match(css, /#app header\.reference-day-banner,[\s\S]*?flex-direction:\s*row\s*!important;/, 'weekday banner uses horizontal row layout');
  assert.match(css, /#app \.reference-day-tabs\s*\{[\s\S]*?flex:\s*0 0 auto\s*!important;/, 'weekday day tabs stay compact on the right');
  // v41: 요일 배너는 장비실 배너와 동일하게 이름만 있는 버튼 한 줄, 부수 제목 없음
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.doesNotMatch(app, /오늘의 수련 활동|체력 수업/, 'no incidental day banner titles');
  assert.match(app, /class="reference-tool-nav reference-day-tabs"/, 'day tabs reuse equipment banner nav');
  assert.match(app, /\['wifi','와이파이 QR'\]/, 'equipment wifi label shortened so it cannot wrap');
  assert.match(app, /\['random','추첨·조편성'\]/, 'equipment random label has no stray space');
  const v41 = css.slice(css.indexOf('v41: 요일 프로그램'));
  assert.ok(v41.length > 0, 'v41 banner section exists');
  assert.match(v41, /\.reference-day-heading h1,[\s\S]*?display:\s*none\s*!important;/, 'day heading title hidden');
  assert.match(v41, /\.reference-tool-nav button,[\s\S]*?white-space:\s*nowrap\s*!important;/, 'banner buttons stay on one line');
});

test('16:9 TV layout: Monday–Friday use single-row compact header, no overlap/clipping, and equipment-level main stage', { timeout: 90000, skip: !browserBin }, async () => {
  const srv = await startServer();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ifirst-weekday-e2e-'));
  const browser = spawn(browserBin, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--window-size=1280,720',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
  ], { stdio: 'ignore' });
  let socket;
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; !fs.existsSync(portFile) && i < 100; i++) await delay(50);
    assert.ok(fs.existsSync(portFile), 'Browser CDP started');
    const cdpPort = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const pages = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    socket = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });

    let seq = 0;
    const pending = new Map();
    socket.addEventListener('message', ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
    const evalJS = async expr => {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ': ' + JSON.stringify(r.exceptionDetails.exception));
      return r.result.value;
    };

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: srv.baseUrl });
    for (let i = 0; i < 100; i++) {
      if (await evalJS(`typeof window.openClassroomDay === 'function'`)) break;
      await delay(100);
    }

    const inspectBannerAndStage = `(() => {
      const ws = document.querySelector('#app > .workspace');
      if (ws) ws.scrollTop = 0;
      const rect = el => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return {
          x: Math.round(b.left), y: Math.round(b.top),
          w: Math.round(b.width), h: Math.round(b.height),
          right: Math.round(b.right), bottom: Math.round(b.bottom),
          visibleH: Math.round(Math.max(0, Math.min(720, b.bottom) - Math.max(0, b.top)))
        };
      };
      const banner = document.querySelector('#app header.reference-day-banner');
      const heading = document.querySelector('#app .reference-day-heading');
      const tabs = document.querySelector('#app .reference-day-tabs');
      const issues = [];
      let sameRow = false;
      if (banner && heading && tabs) {
        const br = banner.getBoundingClientRect();
        const hr = heading.getBoundingClientRect();
        const tr = tabs.getBoundingClientRect();
        sameRow = Math.abs(hr.top - tr.top) <= 8 && tr.left >= hr.right - 2;
        if (tabs.scrollWidth > tabs.clientWidth + 2) issues.push('day-tabs-overflow');
        const items = [...banner.querySelectorAll('button, h1, p')].filter(el => {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        });
        for (let i = 0; i < items.length; i++) {
          const a = items[i].getBoundingClientRect();
          if (a.left < -1 || a.right > 1281 || a.right > br.right + 2) {
            issues.push('clip:' + items[i].textContent.trim());
          }
          for (let j = i + 1; j < items.length; j++) {
            const b = items[j].getBoundingClientRect();
            const overlap = !(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1);
            if (overlap) issues.push('overlap:' + items[i].textContent.trim() + '|' + items[j].textContent.trim());
          }
        }
      }
      const progNav = document.querySelector('#app .ml-tools, #app .ps-nav, #app .sparring-tabs, #app .friday-subbar, #app .weekday-subbar');
      const mainCard = document.querySelector('#app .weekday-hub, #app .reference-timer, #app .mi-clock, #app .ms-shuttle, #app .mw-root, #app .mg-root, #app .mg-panel, #app .tuesday-empty-stage, #app .ps-studio, #app .pc, #app .referee-room, #app .combo-room, #app .friday-hub, #app .roy-friday-dodge, #app .ch-root');
      const mainStage = document.querySelector('#app .rt-display, #app .mi-stage, #app .ms-stage, #app .mw-play, #app .mg-display, #app .ps-detail, #app .arena-stage, #app .friday-banner-grid');
      const bottomCtrl = document.querySelector('#app .rt-settings .timer-controls, #app .mi-actions, #app .ms-actions, #app .mw-root .ml-wheel-picker, #app .mg-control-row');
      return {
        banner: rect(banner),
        sameRow,
        issues,
        progNav: rect(progNav),
        mainCard: rect(mainCard),
        mainStage: rect(mainStage),
        bottomCtrl: rect(bottomCtrl),
        appScrollWidth: document.querySelector('#app')?.scrollWidth || 0
      };
    })()`;

    // Baseline: Equipment timer (1단계 설정 확인 + 화면 전환 후 큰화면 확대 확인)
    await evalJS(`document.querySelector('[data-room="equipment"]').click()`);
    await delay(150);
    await evalJS(`document.querySelector('[data-room-action="tool:timer"]').click()`);
    await delay(300);
    const eqSetup = await evalJS(`(() => {
      const btn = document.querySelector('[data-sf-open="#app .reference-timer"]');
      const r = btn?.getBoundingClientRect();
      return { visible: Boolean(r && r.width > 0 && r.height > 0), bottom: r ? Math.round(r.bottom) : 9999 };
    })()`);
    assert.ok(eqSetup.visible && eqSetup.bottom <= 720, `Equipment timer setup switch visible in 16:9 (${JSON.stringify(eqSetup)})`);
    await evalJS(`document.querySelector('[data-sf-open="#app .reference-timer"]').click()`);
    await delay(250);
    const eq = await evalJS(inspectBannerAndStage);
    assert.ok(eq.mainStage.visibleH >= 460, 'Equipment baseline stage is ~465px');
    await evalJS(`document.getElementById('dojangFocusExitBtn')?.click()`);
    await delay(200);

    // Monday: all 4 programs
    await evalJS(`window.openClassroomDay('월요일')`);
    await delay(350);
    for (const tab of ['interval', 'shuttle', 'exercise', 'games']) {
      await evalJS(`document.querySelector('[data-ml-tab="${tab}"]').click()`);
      await delay(250);
      const setup = await evalJS(inspectBannerAndStage);
      assert.equal(setup.sameRow, true, `Monday ${tab}: day tabs sit on the same row as title`);
      assert.ok(setup.banner.h >= 52 && setup.banner.h <= 66, `Monday ${tab}: equipment-matched banner height (${setup.banner.h})`);
      assert.deepEqual(setup.issues, [], `Monday ${tab}: no overlap or clipping in banner`);
      assert.ok(setup.progNav && setup.progNav.h >= 42 && setup.progNav.h <= 52, `Monday ${tab}: single equipment-matched program nav row (${setup.progNav?.h})`);
      assert.ok(setup.appScrollWidth <= 1280, `Monday ${tab}: no horizontal overflow in setup`);

      // 화면 전환 클릭 -> 큰화면 3층 레이아웃 검증
      await evalJS(`document.querySelector('[data-sf-open]').click()`);
      await delay(250);
      const m = await evalJS(inspectBannerAndStage);
      assert.ok(m.mainCard.visibleH >= eq.mainCard.visibleH - 60, `Monday ${tab}: main card enlarged (${m.mainCard.visibleH} vs ${eq.mainCard.visibleH})`);
      assert.ok(m.mainStage.visibleH >= 425, `Monday ${tab}: main stage visibly enlarged (${m.mainStage.visibleH})`);
      const bottomAction = await evalJS(`(() => {
        const el = document.querySelector('#miToggle, #msToggle, .mw-hub-spin, [data-action="rope-toggle"]');
        const r = el?.getBoundingClientRect();
        return r ? { bottom: Math.round(r.bottom), visibleH: Math.round(r.height) } : null;
      })()`);
      assert.ok(bottomAction && bottomAction.bottom <= 720 && bottomAction.visibleH >= 48, `Monday ${tab}: bottom controls fully visible in 16:9 viewport`);
      if (tab === 'interval') {
        const iv = await evalJS(`(() => {
          const stage = document.querySelector('#app .mi-stage');
          stage.classList.remove('mi-ready'); stage.classList.add('mi-work', 'mi-is-active');
          const clk = document.querySelector('#miClock');
          clk.classList.remove('mi-clock-ready');
          clk.textContent = '00:27';
          const ex = document.querySelector('#miExercise');
          const next = document.querySelector('#miNext');
          const hud = document.querySelector('#app [data-sf-hud]');
          const rStage = stage.getBoundingClientRect();
          const rEx = ex.getBoundingClientRect();
          const rClk = clk.getBoundingClientRect();
          const rNext = next.getBoundingClientRect();
          const rHud = hud.getBoundingClientRect();
          const overlap = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
          return {
            stageTop: Math.round(rStage.top), stageBottom: Math.round(rStage.bottom),
            exTop: Math.round(rEx.top), exBottom: Math.round(rEx.bottom), exFont: Math.round(parseFloat(getComputedStyle(ex).fontSize)),
            clkTop: Math.round(rClk.top), clkBottom: Math.round(rClk.bottom),
            nextBottom: Math.round(rNext.bottom),
            hudBottom: Math.round(rHud.bottom),
            overlapHudEx: overlap(rHud, rEx),
            overlapExClk: overlap(rEx, rClk)
          };
        })()`);
        assert.equal(iv.overlapHudEx, false, `Monday interval: HUD must not overlap exercise title (${JSON.stringify(iv)})`);
        assert.equal(iv.overlapExClk, false, `Monday interval: exercise title must not overlap clock (${JSON.stringify(iv)})`);
        assert.ok(iv.exTop >= iv.stageTop + 4, `Monday interval: exercise title not clipped at top (${JSON.stringify(iv)})`);
        assert.ok(iv.stageTop >= iv.hudBottom + 4, `Monday interval: stage sits cleanly below HUD (${JSON.stringify(iv)})`);
        assert.ok(iv.nextBottom <= iv.stageBottom + 2, `Monday interval: next-exercise line not clipped at bottom (${JSON.stringify(iv)})`);
      }
      await evalJS(`document.getElementById('dojangFocusExitBtn')?.click()`);
      await delay(200);
    }

    // Switch via day buttons (Tue -> Wed -> Thu -> Fri) to verify button functionality too
    await evalJS(`document.querySelector('[data-switch-day="화요일"]').click()`);
    await delay(250);
    const tue = await evalJS(inspectBannerAndStage);
    assert.equal(tue.sameRow, true, 'Tuesday: single-row banner');
    assert.ok(tue.banner.h >= 52 && tue.banner.h <= 66, 'Tuesday: equipment-matched banner height');
    assert.deepEqual(tue.issues, [], 'Tuesday: no banner overlap/clipping');
    assert.ok(tue.mainCard.y <= 155 && tue.mainCard.visibleH >= 520, 'Tuesday: hub main area enlarged');
    assert.ok(tue.mainCard.bottom <= 720, `Tuesday: hub fits in 16:9 viewport (bottom=${tue.mainCard.bottom})`);

    await evalJS(`document.querySelector('[data-switch-day="수요일"]').click()`);
    await delay(350);
    const wed = await evalJS(inspectBannerAndStage);
    assert.equal(wed.sameRow, true, 'Wednesday: single-row banner');
    assert.ok(wed.banner.h >= 52 && wed.banner.h <= 66, 'Wednesday: equipment-matched banner height');
    assert.deepEqual(wed.issues, [], 'Wednesday: no banner overlap/clipping');
    assert.ok(wed.mainCard.visibleH >= 500 && wed.mainCard.bottom <= 720, `Wednesday: hub fits one 16:9 screen (${JSON.stringify(wed.mainCard)})`);
    await evalJS(`document.querySelector('[data-weekday-choice="learn"]').click()`);
    await delay(400);
    const wedLearn = await evalJS(inspectBannerAndStage);
    assert.ok(wedLearn.progNav && wedLearn.progNav.h >= 42 && wedLearn.progNav.h <= 52, `Wednesday: single subbar row (${wedLearn.progNav?.h})`);
    const wedFocus = await evalJS(`(() => { const b = document.querySelector('[data-ps-focus-btn]'); const r = b?.getBoundingClientRect(); return r ? { bottom: Math.round(r.bottom), visible: r.width > 0 && r.height > 0 } : null; })()`);
    assert.ok(wedFocus?.visible && wedFocus.bottom <= 720, `Wednesday: 큰화면 button visible in viewport (${JSON.stringify(wedFocus)})`);

    // Wednesday contest toggle state (longer button text)
    await evalJS(`document.querySelector('[data-weekday-switch="contest"]').click()`);
    await delay(300);
    const wedContest = await evalJS(inspectBannerAndStage);
    assert.equal(wedContest.sameRow, true, 'Wednesday contest mode: single-row banner preserved');
    assert.deepEqual(wedContest.issues, [], 'Wednesday contest mode: no overlap/clipping even with longer back label');

    await evalJS(`document.querySelector('[data-switch-day="목요일"]').click()`);
    await delay(350);
    const thuHub = await evalJS(inspectBannerAndStage);
    assert.ok(thuHub.mainCard.bottom <= 720, `Thursday: hub fits in 16:9 viewport (bottom=${thuHub.mainCard.bottom})`);
    await evalJS(`document.querySelector('[data-weekday-choice="referee"]').click()`);
    await delay(450);
    const thu = await evalJS(inspectBannerAndStage);
    assert.equal(thu.sameRow, true, 'Thursday: single-row banner');
    assert.ok(thu.banner.h >= 52 && thu.banner.h <= 66, 'Thursday: equipment-matched banner height');
    assert.deepEqual(thu.issues, [], 'Thursday: no banner overlap/clipping');
    assert.ok(thu.progNav && thu.progNav.h >= 42 && thu.progNav.h <= 52, `Thursday: single subbar row (${thu.progNav?.h})`);

    // Thursday referee board: round timer sits inline with controls and is visible together with all 10 courts
    const refCheck = await evalJS(`(() => {
      const ws = document.querySelector('#app > .workspace');
      const room = document.querySelector('#app .referee-room');
      ws.scrollTop = Math.max(0, ws.scrollTop + (room.getBoundingClientRect().top - ws.getBoundingClientRect().top) - 6);
      const clock = document.querySelector('#app .round-clock').getBoundingClientRect();
      const startBtn = document.querySelector('#toggleRoundTimerBtn').getBoundingClientRect();
      const cards = [...document.querySelectorAll('#app .arena-card')];
      const lastCard = cards[cards.length - 1].getBoundingClientRect();
      const wsTop = ws.getBoundingClientRect().top;
      return {
        clockTop: Math.round(clock.top), clockBottom: Math.round(clock.bottom),
        btnTop: Math.round(startBtn.top), btnBottom: Math.round(startBtn.bottom),
        sameRow: Math.abs((clock.top + clock.bottom) / 2 - (startBtn.top + startBtn.bottom) / 2) <= 14,
        wsTop: Math.round(wsTop),
        courtCount: cards.length,
        lastCardBottom: Math.round(lastCard.bottom)
      };
    })()`);
    assert.equal(refCheck.courtCount, 10, 'Thursday referee board shows all 10 courts');
    assert.equal(refCheck.sameRow, true, `Thursday round clock sits inline on same row as controls (${JSON.stringify(refCheck)})`);
    assert.ok(refCheck.clockTop >= refCheck.wsTop - 2, `Thursday round clock visible at top (${JSON.stringify(refCheck)})`);
    assert.ok(refCheck.lastCardBottom <= 718, `Thursday round clock + all 10 courts fit together in 16:9 viewport (${JSON.stringify(refCheck)})`);

    // Thursday relay & boss: scrolled main stage + primary buttons fit in one screen and START is never covered
    await evalJS(`document.querySelector('[data-weekday-switch="relay"]').click()`);
    await delay(300);
    await delay(900);
    await evalJS(`document.querySelector('.relay-room [data-sf-open]').click()`);
    await delay(300);
    const relayCheck = await evalJS(`(() => {
      const ws = document.querySelector('#app > .workspace');
      const st = document.querySelector('.relay-stadium');
      ws.scrollTop = Math.max(0, ws.scrollTop + (st.getBoundingClientRect().top - ws.getBoundingClientRect().top) - 8);
      const marks = document.querySelector('.relay-track-marks').getBoundingClientRect();
      const runner = document.querySelector('.relay-runner').getBoundingClientRect();
      const act = document.querySelector('.relay-actions').getBoundingClientRect();
      return { marksLeft: Math.round(marks.left), runnerRight: Math.round(runner.right), actionsBottom: Math.round(act.bottom) };
    })()`);
    assert.ok(relayCheck.marksLeft > relayCheck.runnerRight, 'Relay START mark is not covered by runner icon');
    assert.ok(relayCheck.actionsBottom <= 710, `Relay primary buttons fit in one screen (bottom=${relayCheck.actionsBottom})`);
    await evalJS(`document.getElementById('dojangFocusExitBtn')?.click()`);
    await delay(200);

    await evalJS(`document.querySelector('[data-switch-day="금요일"]').click()`);
    await delay(300);
    const friHub = await evalJS(inspectBannerAndStage);
    assert.equal(friHub.sameRow, true, 'Friday hub: single-row banner');
    assert.ok(friHub.banner.h >= 52 && friHub.banner.h <= 66, 'Friday hub: equipment-matched banner height');
    assert.deepEqual(friHub.issues, [], 'Friday hub: no banner overlap/clipping');
    assert.ok(friHub.mainCard.bottom <= 720, `Friday hub fits cleanly in 16:9 viewport (bottom=${friHub.mainCard.bottom})`);

    await evalJS(`document.querySelector('[data-friday-choice="dodge"]').click()`);
    await delay(300);
    // 능력피구 첫 화면은 시간 설정 + 능력 편집 세팅창, 피구 시작을 눌러야 카드가 나온다
    const dodgeSetup = await evalJS(`(() => ({
      hasTime: Boolean(document.querySelector('#dodgeSecInput')),
      hasEditor: Boolean(document.querySelector('#openPowerEditorBtn')),
      hasBegin: Boolean(document.querySelector('#dodgeBeginBtn')),
      cardCount: document.querySelectorAll('.dp-card').length
    }))()`);
    assert.deepEqual(dodgeSetup, { hasTime: true, hasEditor: true, hasBegin: true, cardCount: 0 }, 'Friday dodgeball setup first');
    await evalJS(`document.querySelector('#dodgeBeginBtn').click()`);
    // 셔플 애니메이션(0.48s+카드별 지연)이 끝난 뒤 정지 상태 높이를 잰다
    await delay(950);
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), true, 'Friday dodgeball cards open in big screen');
    const friDodge = await evalJS(inspectBannerAndStage);
    assert.equal(friDodge.sameRow, true, 'Friday dodgeball: single-row banner');
    assert.deepEqual(friDodge.issues, [], 'Friday dodgeball: no banner overlap/clipping');

    // Friday dodgeball: uniform card height before/after flip, reveal != select, second click selects
    const dodgeCheck = await evalJS(`(async () => {
      const beforeH = [...document.querySelectorAll('.dp-card')].map(c => Math.round(c.getBoundingClientRect().height));
      document.querySelectorAll('[data-pick-draft]')[0].click();
      await new Promise(r => setTimeout(r, 550));
      const afterFlipH = [...document.querySelectorAll('.dp-card')].map(c => Math.round(c.getBoundingClientRect().height));
      const selAfterFlip = document.querySelectorAll('.dp-card.is-selected').length;
      document.querySelectorAll('[data-pick-draft]')[0].click();
      await new Promise(r => setTimeout(r, 150));
      const selAfterConfirm = document.querySelectorAll('.dp-card.is-selected').length;
      return { beforeH, afterFlipH, selAfterFlip, selAfterConfirm };
    })()`);
    assert.deepEqual(dodgeCheck.beforeH, dodgeCheck.afterFlipH, 'Dodgeball cards keep exact same height after flipping');
    assert.equal(dodgeCheck.selAfterFlip, 0, 'Flipping a card does not mark it selected');
    assert.equal(dodgeCheck.selAfterConfirm, 1, 'Clicking a revealed card confirms selection');

    // Friday dodgeball active match fits ability + controls cleanly in 16:9 viewport
    const dodgeMatch = await evalJS(`(async () => {
      document.querySelector('#dodgeStartBtn')?.click();
      await new Promise(r => setTimeout(r, 250));
      const acts = document.querySelector('#app .dodge-match-actions');
      return { actsBottom: acts ? Math.round(acts.getBoundingClientRect().bottom) : 9999 };
    })()`);
    assert.ok(dodgeMatch.actsBottom <= 718, `Friday dodgeball match controls fit in 16:9 viewport (bottom=${dodgeMatch.actsBottom})`);

    await evalJS(`document.querySelector('[data-friday-switch="charades"]').click()`);
    await delay(300);
    const friCharades = await evalJS(inspectBannerAndStage);
    assert.equal(friCharades.sameRow, true, 'Friday charades: single-row banner');
    assert.deepEqual(friCharades.issues, [], 'Friday charades: no banner overlap/clipping');
    const chSetupCheck = await evalJS(`(() => {
      const wrap = document.querySelector('#app .ch-setup-wrap')?.getBoundingClientRect();
      const sw = document.querySelector('[data-ch-action="open-stage"]')?.getBoundingClientRect();
      return { width: wrap ? Math.round(wrap.width) : 0, swBottom: sw ? Math.round(sw.bottom) : 9999 };
    })()`);
    assert.ok(chSetupCheck.width >= 1160, `Friday charades setup uses full classroom width (${chSetupCheck.width}px)`);
    assert.ok(chSetupCheck.swBottom <= 720, `Friday charades setup fits in 16:9 viewport (swBottom=${chSetupCheck.swBottom})`);
    await evalJS(`document.querySelector('[data-ch-action="open-stage"]').click()`);
    await delay(200);
    const chOverlayH = await evalJS(`Math.round(document.querySelector('.ch-stage-overlay')?.getBoundingClientRect().height || 0)`);
    assert.ok(chOverlayH >= 510, `Friday charades fullscreen stage enlarged (${chOverlayH})`);
    await evalJS(`document.querySelector('[data-ch-back-setup]')?.click()`);
  } finally {
    try { socket?.close(); } catch (_) {}
    try { browser.kill(); } catch (_) {}
    try { srv.proc.kill(); } catch (_) {}
    await fs.promises.rm(profile, { recursive: true, force: true }).catch(() => {});
    await fs.promises.rm(srv.dataFile, { force: true }).catch(() => {});
  }
});
