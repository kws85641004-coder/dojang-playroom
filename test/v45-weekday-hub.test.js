'use strict';

/* v45 C파트: 월~목 요일 허브 개편.
   월·화·수·목 첫 화면은 금요일처럼 큰 활동 배너가 먼저 나오고,
   배너를 누르면 설정 화면 + 상단 subbar(← 활동 선택 + 전환 pills)가 열리며,
   subbar로 허브 복귀와 활동 전환이 되고, 요일 전환 시 허브로 초기화된다. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');

function findBrowser() {
  return [process.env.CHROMIUM_BIN, '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable']
    .filter(Boolean).find(bin => fs.existsSync(bin)) || null;
}
const browserBin = findBrowser();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

test('요일 허브 카탈로그와 화면 약속 스타일이 정의돼 있다', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const dayprogram = fs.readFileSync(path.join(root, 'dayprogram.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'week.css'), 'utf8');
  const lab = fs.readFileSync(path.join(root, 'monday-lab.js'), 'utf8');

  // 요일별 활동 수: 월 4 · 화 6 · 수 9 · 목 6
  for (const [day, ids] of Object.entries({
    '월요일': ['interval', 'shuttle', 'exercise', 'games'],
    '화요일': ['timer', 'stopwatch', 'dice', 'random', 'signal', 'bomb'],
    '수요일': ['basic', 'learn', 'quiz', 'listen', 'look', 'required', 'belt', 'dobok', 'contest'],
    '목요일': ['referee', 'combo', 'kick', 'boss', 'relay', 'power']
  })) {
    const start = app.indexOf(`'${day}': {`);
    assert.ok(start >= 0, `${day} 허브 카탈로그 존재`);
    const section = app.slice(start, app.indexOf('\n  }', start));
    for (const id of ids) assert.match(section, new RegExp(`id:'${id}'`), `${day} 활동 ${id}`);
  }
  // 화요일 도구 목록은 dayprogram lessonUtilities와 일치하고 인터벌은 월요일 몫이다
  assert.doesNotMatch(dayprogram, /\['interval'/, '화요일 도구 목록에 인터벌 없음');
  for (const id of ['timer', 'stopwatch', 'dice', 'random', 'signal', 'bomb']) {
    assert.match(dayprogram, new RegExp(`\\['${id}'`), `lessonUtilities ${id}`);
  }
  // 기존 탭 속성 유지(기존 진입점·테스트 선택자 호환)
  assert.match(app, /legacyAttr: 'data-ml-tab'/);
  assert.match(app, /legacyAttr: 'data-lesson-utility'/);
  assert.match(app, /legacyAttr: 'data-ps-tab'/);
  assert.match(app, /legacyAttr: 'data-thu-tab'/);
  assert.match(app, /data-poomsae-contest-toggle/);
  // 월요일 내부 탭 줄은 subbar가 대신한다
  assert.match(lab, /options\.hideNav/);
  assert.match(app, /hideNav: true/);
  // 화면 약속: 개수별 그리드 높이로 한 화면 수납 + 큰 제목 자동 축소 + 수요일 내부 탭 숨김
  assert.match(css, /\[data-hub-count="4"\][\s\S]*?repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css, /\[data-hub-count="6"\][\s\S]*?repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css, /\[data-hub-count="9"\][\s\S]*?repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css, /\.weekday-hub-head h2\{font-size:clamp\(/);
  assert.match(css, /\.weekday-activity--wednesday \.ps-studio \.ps-nav \.ps-tab\{display:none!important\}/);
  assert.match(css, /body\.ifirst-fixed-1610 #app \.weekday-hub\[data-hub-count="9"\] \.weekday-banner-card\{min-height:132px!important\}/);
});

test('월~목 허브: 배너 표시, 클릭 시 활동 화면+subbar, 허브 복귀, 요일 전환 초기화', { timeout: 120000, skip: !browserBin }, async () => {
  const port = 4300 + Math.floor(Math.random() * 400);
  const dataFile = path.join(os.tmpdir(), `ifirst-v45-hub-${Date.now()}.json`);
  const srv = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root,
    env: { ...process.env, PORT: String(port), NODE_ENV: 'test', VEHICLE_DATA_FILE: dataFile },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ifirst-v45-hub-e2e-'));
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
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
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
    const click = async selector => {
      const ok = await evalJS(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
      assert.equal(ok, true, `clickable: ${selector}`);
      await delay(350);
    };
    const hubState = () => evalJS(`(() => {
      const hub = document.querySelector('[data-weekday-hub]');
      const cards = [...document.querySelectorAll('[data-weekday-hub] [data-weekday-choice]')];
      const banner = document.querySelector('header.reference-day-banner');
      const hubRect = hub?.getBoundingClientRect();
      return {
        day: hub?.dataset.weekdayHub || null,
        count: cards.length,
        titles: cards.map(c => c.querySelector('h3')?.textContent.trim()),
        hasDayBanner: Boolean(banner),
        hubBottom: hubRect ? Math.round(hubRect.bottom) : null,
        hubLeft: hubRect ? Math.round(hubRect.left) : null,
        hubRight: hubRect ? Math.round(hubRect.right) : null,
        innerW: window.innerWidth,
        innerH: window.innerHeight,
        hasSubbar: Boolean(document.querySelector('[data-weekday-subbar]'))
      };
    })()`);
    const activityState = () => evalJS(`(() => {
      const subbar = document.querySelector('[data-weekday-subbar]');
      const pressed = subbar?.querySelector('[data-weekday-switch][aria-pressed="true"]');
      return {
        subbarDay: subbar?.dataset.weekdaySubbar || null,
        active: pressed?.dataset.weekdaySwitch || null,
        backLabel: subbar?.querySelector('[data-weekday-back]')?.textContent.trim() || null,
        pillCount: subbar ? subbar.querySelectorAll('[data-weekday-switch]').length : 0
      };
    })()`);

    await send('Page.enable');
    // 16:9 TV 기준
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: baseUrl });
    await delay(1000);

    const expected = {
      '월요일': ['인터벌', '셔틀런', '운동 룰렛', '왕중왕전'],
      '화요일': ['타이머', '스톱워치', '주사위', '추첨·조 편성', '반응 도전', '폭탄 게임'],
      '수요일': ['기본동작', '품새 배우기', '품새 퀴즈', '듣고 맞추기', '보고 맞추기', '유급자 필수 동작', '띠 묶는 법', '도복 정리 방법', '품새 대회 · QR 채점'],
      '목요일': ['심판 전광판', '발차기 콤보', '타격 챌린지', '보스 격파', '릴레이 대결', '파워 대결']
    };
    const directActivity = {
      '월요일': '.mi-clock, .ms-shuttle, .mw-root, .mg-panel',
      '화요일': '.reference-timer, .ts-root, .mdice-layout',
      '수요일': '.ps-studio',
      '목요일': '.referee-room, .combo-room, .boss-raid-room'
    };
    for (const day of Object.keys(expected)) {
      await evalJS(`window.openClassroomDay('${day}')`);
      await delay(400);
      const hub = await hubState();
      assert.equal(hub.day, day, `${day}: 허브가 첫 화면`);
      assert.deepEqual(hub.titles, expected[day], `${day}: 배너 활동 목록`);
      assert.equal(hub.hasDayBanner, true, `${day}: 상단 요일 배너 유지`);
      assert.equal(hub.hasSubbar, false, `${day}: 허브에서는 subbar 없음`);
      assert.ok(hub.hubBottom <= hub.innerH, `${day}: 허브가 16:9 한 화면 안에 수납 (bottom=${hub.hubBottom}/${hub.innerH})`);
      assert.ok(hub.hubLeft >= 0 && hub.hubRight <= hub.innerW + 1, `${day}: 허브 좌우 잘림 없음`);
      const direct = await evalJS(`Boolean(document.querySelector(${JSON.stringify(directActivity[day])}))`);
      assert.equal(direct, false, `${day}: 활동 화면이 바로 열리지 않음`);
    }

    // 월요일: 배너 → 인터벌 설정 화면 + subbar, pill 전환, 허브 복귀
    await evalJS(`window.openClassroomDay('월요일')`);
    await delay(350);
    await click('[data-weekday-choice="interval"]');
    assert.deepEqual(await activityState(), { subbarDay: '월요일', active: 'interval', backLabel: '← 월요일 활동 선택', pillCount: 4 });
    assert.equal(await evalJS(`Boolean(document.querySelector('.mi-clock'))`), true, '인터벌 설정 화면');
    assert.equal(await evalJS(`Boolean(document.querySelector('.ml-tools'))`), false, '월요일 내부 탭 줄은 subbar로 대체');
    await click('[data-weekday-switch="shuttle"]');
    assert.equal((await activityState()).active, 'shuttle');
    assert.equal(await evalJS(`Boolean(document.querySelector('.ms-shuttle'))`), true, '셔틀런으로 전환');
    await click('[data-weekday-back]');
    assert.equal((await hubState()).day, '월요일', '월요일 허브 복귀');

    // 화요일: 도구 배너 → 공통 도구 화면 + subbar, 도구 전환, 허브 복귀
    await evalJS(`window.openClassroomDay('화요일')`);
    await delay(350);
    await click('[data-weekday-choice="timer"]');
    assert.deepEqual(await activityState(), { subbarDay: '화요일', active: 'timer', backLabel: '← 화요일 활동 선택', pillCount: 6 });
    assert.equal(await evalJS(`Boolean(document.querySelector('.reference-timer'))`), true, '타이머 화면');
    await click('[data-weekday-switch="stopwatch"]');
    assert.equal(await evalJS(`Boolean(document.querySelector('.ts-root'))`), true, '스톱워치로 전환');
    await click('[data-weekday-switch="bomb"]');
    assert.equal((await activityState()).active, 'bomb');
    assert.equal(await evalJS(`Boolean(document.querySelector('.mg-root'))`), true, '폭탄 게임으로 전환');
    await click('[data-weekday-back]');
    assert.equal((await hubState()).day, '화요일', '화요일 허브 복귀');

    // 수요일: 배너 → 품새 스튜디오 + subbar(내부 탭 숨김), pill 전환, 대회, 허브 복귀
    await evalJS(`window.openClassroomDay('수요일')`);
    await delay(350);
    await click('[data-weekday-choice="learn"]');
    assert.deepEqual(await activityState(), { subbarDay: '수요일', active: 'learn', backLabel: '← 수요일 활동 선택', pillCount: 9 });
    assert.equal(await evalJS(`Boolean(document.querySelector('.ps-studio'))`), true, '품새 스튜디오');
    assert.equal(await evalJS(`[...document.querySelectorAll('.ps-nav .ps-tab')].every(t => getComputedStyle(t).display === 'none')`), true, '스튜디오 내부 탭 버튼 숨김');
    assert.equal(await evalJS(`(() => { const b = document.querySelector('[data-ps-focus-btn]'); const r = b?.getBoundingClientRect(); return Boolean(r && r.width > 0 && r.height > 0); })()`), true, '큰화면 버튼은 표시 유지');
    await click('[data-weekday-switch="look"]');
    assert.equal((await activityState()).active, 'look');
    assert.equal(await evalJS(`Boolean(document.querySelector('.ps-look-start-btn'))`), true, '보고 맞추기 설정 화면');
    await click('[data-weekday-switch="contest"]');
    assert.equal((await activityState()).active, 'contest');
    assert.equal(await evalJS(`Boolean(document.querySelector('#poomsaeContestHost'))`), true, '품새 대회 화면');
    await click('[data-weekday-switch="basic"]');
    assert.equal((await activityState()).active, 'basic');
    assert.equal(await evalJS(`Boolean(document.querySelector('.ps-studio'))`), true, '대회에서 기본동작으로 전환');
    await click('[data-weekday-back]');
    assert.equal((await hubState()).day, '수요일', '수요일 허브 복귀');
    assert.equal(await evalJS(`Boolean(document.querySelector('.ps-studio'))`), false, '허브 복귀 시 스튜디오 닫힘');

    // 목요일: 배너 → 심판 전광판 + subbar, pill 전환, 허브 복귀
    await evalJS(`window.openClassroomDay('목요일')`);
    await delay(350);
    await click('[data-weekday-choice="referee"]');
    assert.deepEqual(await activityState(), { subbarDay: '목요일', active: 'referee', backLabel: '← 목요일 활동 선택', pillCount: 6 });
    assert.equal(await evalJS(`document.querySelectorAll('.arena-grid-5x2 > article').length`), 10, '심판 전광판 10경기장');
    assert.equal(await evalJS(`Boolean(document.querySelector('.sparring-tabs'))`), false, '목요일 탭 줄은 subbar로 대체');
    await click('[data-weekday-switch="combo"]');
    assert.equal(await evalJS(`Boolean(document.querySelector('.combo-room'))`), true, '발차기 콤보로 전환');
    await click('[data-weekday-back]');
    assert.equal((await hubState()).day, '목요일', '목요일 허브 복귀');
    await click('[data-weekday-choice="boss"]');
    assert.equal((await activityState()).active, 'boss');
    assert.equal(await evalJS(`Boolean(document.querySelector('.boss-raid-room'))`), true, '보스 격파 설정 화면');

    // 요일 전환 시 허브로 초기화
    await click('[data-switch-day="월요일"]');
    assert.equal((await hubState()).day, '월요일', '요일 전환 시 월요일 허브');
    await click('[data-switch-day="목요일"]');
    assert.equal((await hubState()).day, '목요일', '요일 전환 시 목요일 허브로 초기화');

    // 장비실 도구에는 요일 subbar가 붙지 않는다
    await evalJS(`document.querySelector('[data-room="equipment"]')?.click() || window.openToolboxUtility('timer', {context:'equipment'})`);
    await delay(300);
    await evalJS(`document.querySelector('[data-room-action="tool:timer"]')?.click()`);
    await delay(350);
    assert.equal(await evalJS(`Boolean(document.querySelector('.reference-timer'))`), true, '장비실 타이머');
    assert.equal(await evalJS(`Boolean(document.querySelector('[data-weekday-subbar]'))`), false, '장비실에는 요일 subbar 없음');

    // 16:10 태블릿 기준에서도 허브가 잘리지 않는다
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await delay(300);
    for (const day of Object.keys(expected)) {
      await evalJS(`window.openClassroomDay('${day}')`);
      await delay(350);
      const hub = await hubState();
      assert.equal(hub.day, day, `${day}: 16:10 허브`);
      assert.ok(hub.hubBottom <= hub.innerH, `${day}: 16:10 한 화면 수납 (bottom=${hub.hubBottom}/${hub.innerH})`);
      assert.ok(hub.hubLeft >= 0 && hub.hubRight <= hub.innerW + 1, `${day}: 16:10 좌우 잘림 없음`);
    }
  } finally {
    try { socket?.close(); } catch (_) {}
    try { browser?.kill(); } catch (_) {}
    try { srv.kill(); } catch (_) {}
    await fs.promises.rm(profile, { recursive: true, force: true }).catch(() => {});
    await fs.promises.rm(dataFile, { force: true }).catch(() => {});
  }
});
