'use strict';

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
const delay = ms => new Promise(r => setTimeout(r, ms));

test('v46 Wave1 Chromium E2E: 12개 활동 5단계 흐름 · 16:10/TV 16:9 안전 여백 · 긴 문구 축소 · 잘못된 설정 차단', { timeout: 120000, skip: !browserBin }, async () => {
  const port = 4400 + Math.floor(Math.random() * 400);
  const dataFile = path.join(os.tmpdir(), `ifirst-v46-wave1-${Date.now()}.json`);
  const srv = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root,
    env: { ...process.env, PORT: String(port), NODE_ENV: 'test', VEHICLE_DATA_FILE: dataFile },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ifirst-v46-wave1-e2e-'));
  let browser, socket;

  try {
    for (let i = 0; i < 60; i++) {
      try { const r = await fetch(`${baseUrl}/_app/health`); if (r.ok) break; } catch (_) {}
      await delay(100);
    }
    browser = spawn(browserBin, [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
    ], { stdio: 'ignore' });
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; !fs.existsSync(portFile) && i < 100; i++) await delay(50);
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
      if (r.exceptionDetails) {
        throw new Error(r.exceptionDetails.text + ': ' + JSON.stringify(r.exceptionDetails.exception));
      }
      return r.result.value;
    };
    const click = async (sel, waitMs = 220) => {
      const ok = await evalJS(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`);
      assert.equal(ok, true, `clickable selector: ${sel}`);
      if (waitMs) await delay(waitMs);
    };

    const assertStage5Result = async label => {
      const res = await evalJS(`(() => {
        const pop = document.querySelector('.ifirst-result-popup');
        if (!pop) return null;
        const again = pop.querySelector('[data-sf-result-again]');
        const back = pop.querySelector('[data-sf-result-back]');
        const btns = [...pop.querySelectorAll('button')].map(b => b.textContent.trim());
        const r = pop.getBoundingClientRect();
        const ar = again?.getBoundingClientRect();
        const br = back?.getBoundingClientRect();
        const t = pop.querySelector('.ifirst-popup-title');
        const tr = t?.getBoundingClientRect();
        return {
          btns,
          hasHint: !!pop.querySelector('.ifirst-popup-hint'),
          inView: r.top >= -2 && r.left >= -2 && r.right <= innerWidth + 2 && r.bottom <= innerHeight + 2,
          btnsInView: Boolean(ar && br && ar.bottom <= innerHeight + 2 && br.bottom <= innerHeight + 2 && ar.height >= 44 && br.height >= 44),
          titleFits: Boolean(tr && t.scrollWidth <= pop.clientWidth + 4 && tr.right <= innerWidth + 2)
        };
      })()`);
      assert.ok(res, `${label}: 5단계 결과 화면 표시됨`);
      assert.deepEqual(res.btns, ['한 번 더', '설정으로'], `${label}: 결과 화면에 '한 번 더'와 '설정으로' 2버튼만 존재`);
      assert.equal(res.hasHint, false, `${label}: 예전 배경 클릭 복귀 문구 없음`);
      assert.equal(res.inView, true, `${label}: 결과 화면 뷰포트 내 수납`);
      assert.equal(res.btnsInView, true, `${label}: 결과 화면 2버튼 뷰포트 내 수납`);
      assert.equal(res.titleFits, true, `${label}: 결과 제목 가로 넘침 없음`);
    };

    const assertStage3Tier = async (stageSel, startSel, label) => {
      const info = await evalJS(`(() => {
        const host = document.querySelector('[data-dojang-focus-host="true"]');
        const hud = host?.querySelector(':scope > .sf-hud');
        const stage = document.querySelector(${JSON.stringify(stageSel)});
        const start = document.querySelector(${JSON.stringify(startSel)});
        const R = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height), w: Math.round(r.width) }; };
        const hr = R(hud), sr = R(stage), br = R(start), hostR = R(host);
        return {
          focusActive: document.body.classList.contains('dojang-focus-mode'),
          hostClass: host?.className || null,
          hostR, hr, sr, br,
          startText: start?.textContent.replace(/\\s+/g, ' ').trim() || '',
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          innerH: window.innerHeight
        };
      })()`);
      assert.equal(info.focusActive, true, `${label}: 큰화면 진입`);
      assert.ok(info.hr && info.sr && info.br && info.hostR, `${label}: HUD·중앙·하단 3층 요소 모두 존재 (${JSON.stringify(info)})`);
      assert.ok(info.hr.bottom <= info.sr.top + 4, `${label}: 상단 HUD와 중앙 핵심 영역 비겹침 (hudB=${info.hr.bottom}, stageT=${info.sr.top})`);
      assert.ok(info.sr.bottom <= info.br.top + 4, `${label}: 중앙 핵심 영역과 하단 시작 버튼 비겹침 (stageB=${info.sr.bottom}, btnT=${info.br.top})`);
      assert.ok(info.hr.top >= 10 && info.br.bottom <= info.innerH - 8, `${label}: 상하 TV/태블릿 안전 여백 내부 수납 (hudT=${info.hr.top}, btnB=${info.br.bottom}/${info.innerH})`);
      assert.ok(info.sr.h >= info.hostR.h * 0.34, `${label}: 중앙 핵심 표시가 남는 높이를 크게 차지 (stageH=${info.sr.h}/${info.hostR.h})`);
      assert.ok(info.scrollW <= info.innerW + 2, `${label}: 가로 스크롤 넘침 없음`);
    };

    const assertSetupClean = async (mainSel, switchSel, selectedSel, label) => {
      let info = null;
      for (let i = 0; i < 12; i++) {
        info = await evalJS(`(() => {
          const sw = document.querySelector(${JSON.stringify(switchSel)});
          const main = document.querySelector(${JSON.stringify(mainSel)});
          const sel = ${JSON.stringify(selectedSel)} ? document.querySelector(${JSON.stringify(selectedSel)}) : null;
          const r = sw?.getBoundingClientRect();
          const swStyle = sw ? getComputedStyle(sw) : null;
          return {
            focusActive: document.body.classList.contains('dojang-focus-mode'),
            mainDisplay: main ? getComputedStyle(main).display : null,
            swText: sw?.textContent.trim() || null,
            swVisible: Boolean(r && r.width >= 300 && r.height >= 48),
            swBg: swStyle ? swStyle.backgroundImage : '',
            selDeco: sel ? getComputedStyle(sel).textDecorationLine : 'none',
            hasPopup: Boolean(document.querySelector('.ifirst-result-popup')),
            scrollW: document.documentElement.scrollWidth,
            innerW: window.innerWidth
          };
        })()`);
        if (info.mainDisplay === 'none' && info.swVisible) break;
        await delay(50);
      }
      assert.equal(info.focusActive, false, `${label}: 설정 화면은 비전체화면`);
      assert.equal(info.mainDisplay, 'none', `${label}: 설정 화면에서 메인 스테이지 숨김`);
      assert.equal(info.swText, '화면 전환', `${label}: 하단 '화면 전환' 버튼 표시`);
      assert.equal(info.swVisible, true, `${label}: '화면 전환' 버튼 크기 정상`);
      assert.ok(info.swBg.includes('gradient'), `${label}: '화면 전환' 버튼 강조 배경 유지`);
      assert.equal(info.selDeco, 'none', `${label}: 선택 버튼 밑줄 없음(색으로만 표시)`);
      assert.equal(info.hasPopup, false, `${label}: 이전 결과 팝업 남지 않음`);
      assert.ok(info.scrollW <= info.innerW + 2, `${label}: 설정 화면 가로 넘침 없음`);
    };

    await send('Page.enable');
    await send('Page.navigate', { url: baseUrl });
    for (let i = 0; i < 100; i++) {
      if (await evalJS(`typeof window.openClassroomDay === 'function'`)) break;
      await delay(100);
    }

    // 1. 1280×800 (태블릿 16:10) & 1280×720 (TV 16:9) 공통 검증: 월요일 4개 + 화요일/장비실 7개 + 몸으로 말해요
    for (const vp of [{ name: '16:10 태블릿', w: 1280, h: 800 }, { name: '16:9 TV', w: 1280, h: 720 }]) {
      await send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: false });
      await delay(250);

      // (A) 월요일 인터벌 + 서킷 (잘못된 설정 차단 + 5단계 + Escape 취소 복귀)
      await evalJS(`window.openClassroomDay('월요일')`);
      await delay(300);
      await click('[data-weekday-choice="interval"]');
      await assertSetupClean('.mi-stage', '[data-sf-open="#app .mi-clock"]', '[data-mi-mode][aria-pressed="true"]', `${vp.name} 인터벌`);

      // 빈 운동명으로 미적용 변경 -> 화면 전환 차단 확인
      await evalJS(`(() => { const inp = document.querySelector('[data-mi-name]'); inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await delay(100);
      await click('[data-sf-open="#app .mi-clock"]', 150);
      assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), false, `${vp.name} 인터벌: 빈 운동명 시 화면 전환 차단`);
      // 복원 후 적용
      await evalJS(`(() => { const inp = document.querySelector('[data-mi-name]'); inp.value = '제자리 뛰기'; inp.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await click('[data-sf-open="#app .mi-clock"]');
      await assertStage3Tier('.mi-stage', '#miToggle', `${vp.name} 인터벌`);
      await click('#miToggle', 150);
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
      await delay(200);
      await assertSetupClean('.mi-stage', '[data-sf-open="#app .mi-clock"]', null, `${vp.name} 인터벌 Escape 복귀`);

      // 서킷 전환 후 화면 전환
      await click('[data-mi-mode="circuit"]');
      await assertSetupClean('.mi-stage', '[data-sf-open="#app .mi-clock"]', '[data-mi-mode="circuit"][aria-pressed="true"]', `${vp.name} 서킷`);
      await click('[data-sf-open="#app .mi-clock"]');
      await assertStage3Tier('.mi-stage', '#miToggle', `${vp.name} 서킷`);
      await click('#dojangFocusExitBtn');
      await assertSetupClean('.mi-stage', '[data-sf-open="#app .mi-clock"]', null, `${vp.name} 서킷 복귀`);

      // (B) 셔틀런 (배속 오류 차단 + 3층 확인)
      await click('[data-weekday-switch="shuttle"]');
      await assertSetupClean('.ms-main', '[data-sf-open="#app .ms-shuttle"]', null, `${vp.name} 셔틀런`);
      await evalJS(`document.querySelector('#msMultiplier').value = '9.9'`);
      await click('[data-sf-open="#app .ms-shuttle"]', 150);
      assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), false, `${vp.name} 셔틀런: 배속 범위 초과 시 차단`);
      await evalJS(`document.querySelector('#msMultiplier').value = '1.00'`);
      await click('[data-sf-open="#app .ms-shuttle"]');
      await assertStage3Tier('.ms-stage', '#msToggle', `${vp.name} 셔틀런`);
      await click('#dojangFocusExitBtn');

      // (C) 운동 룰렛
      await click('[data-weekday-switch="exercise"]');
      await assertSetupClean('.mw-play', '[data-sf-open="#app .mw-root"]', null, `${vp.name} 룰렛`);
      await click('[data-sf-open="#app .mw-root"]');
      // 룰렛은 아래 시작 버튼 없이 중앙 돌리기 버튼만 있고, 룰렛이 크게 보인다
      const wheelInfo = await evalJS(`(() => {
        const wheel = document.querySelector('.mw-wheel')?.getBoundingClientRect();
        const hub = document.querySelector('.mw-hub-spin')?.getBoundingClientRect();
        return { focus: document.body.classList.contains('dojang-focus-mode'),
          hasBelowStart: Boolean(document.querySelector('.sf-wheel-start-btn')),
          wheelW: wheel ? Math.round(wheel.width) : 0,
          hubVisible: Boolean(hub && hub.width >= 100 && hub.bottom <= innerHeight),
          scrollW: document.documentElement.scrollWidth, innerW: innerWidth };
      })()`);
      assert.equal(wheelInfo.focus, true, `${vp.name} 룰렛 큰화면 진입`);
      assert.equal(wheelInfo.hasBelowStart, false, `${vp.name} 룰렛 아래 시작 버튼 없음`);
      assert.ok(wheelInfo.wheelW >= 460, `${vp.name} 룰렛 확대 (${wheelInfo.wheelW}px)`);
      assert.equal(wheelInfo.hubVisible, true, `${vp.name} 룰렛 중앙 돌리기 버튼 표시`);
      assert.ok(wheelInfo.scrollW <= wheelInfo.innerW + 2, `${vp.name} 룰렛 가로 넘침 없음`);
      await click('.mw-hub-spin', 150);
      await click('#dojangFocusExitBtn');

      // (D) 왕중왕전 (시작 -> 우승 확정 결과 화면 -> 한 번 더 -> 설정으로)
      await click('[data-weekday-switch="games"]');
      await assertSetupClean('.mg-display', '[data-sf-open="#app .mg-root"]', null, `${vp.name} 왕중왕전`);
      await click('[data-sf-open="#app .mg-root"]');
      await assertStage3Tier('.mg-stage', '[data-action="rope-toggle"]', `${vp.name} 왕중왕전`);
      await evalJS(`window.clockAudio && (window.clockAudio.prepare = (_s, opts) => { opts.onStart?.(); return () => {}; })`);
      await click('[data-action="rope-toggle"]', 150);
      await click('[data-action="rope-finish"]', 150);
      await assertStage5Result(`${vp.name} 왕중왕전`);
      await click('[data-sf-result-again]', 150);
      assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode')`), true, `${vp.name} 왕중왕전: 한 번 더 시 큰화면 준비 유지`);
      await click('#dojangFocusExitBtn');
    }

    // 2. 16:9 TV(1280×720) 기준: 화요일/장비실 6종(타이머·스톱워치·주사위·추첨/조편성·반응도전·폭탄게임) + 몸으로 말해요 + 긴 결과 문구 넘침 전수 검증
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await delay(250);

    // (E) 수업 타이머: 1단계 미리보기 -> 화면 전환 -> 1초 설정 만료 결과 화면 -> 한 번 더 -> 설정으로
    await evalJS(`window.openToolboxUtility('timer', { context: 'equipment' })`);
    await delay(300);
    await assertSetupClean('.rt-display', '[data-sf-open="#app .reference-timer"]', '.mode-toggle .selected', '수업 타이머');
    await evalJS(`(() => {
      document.querySelector('#timerMinutes').value = '0';
      document.querySelector('#timerSeconds').value = '1';
      document.querySelector('#timerApply').click();
      window.clockAudio && (window.clockAudio.prepare = (_s, opts) => { opts.onStart?.(); return () => {}; });
    })()`);
    await delay(150);
    await click('[data-sf-open="#app .reference-timer"]');
    await assertStage3Tier('.rt-display', '.reference-timer [data-action="toggle"]', '수업 타이머');
    await click('.reference-timer [data-action="toggle"]', 1350);
    await assertStage5Result('수업 타이머');
    await click('[data-sf-result-again]', 150);
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode') && document.querySelector('#timerValue')?.textContent.trim() === '00:01'`), true, '타이머 한 번 더 복구');
    await click('#dojangFocusExitBtn');
    await assertSetupClean('.rt-display', '[data-sf-open="#app .reference-timer"]', null, '수업 타이머 복귀');

    // (F) 스톱워치: 1단계 -> 화면 전환 -> 시작 -> 기록 -> 종료 결과 화면(랩 순위) -> 한 번 더 -> 설정으로
    await evalJS(`window.openToolboxUtility('stopwatch', { context: 'equipment' })`);
    await delay(300);
    await assertSetupClean('.ts-display', '[data-sf-open="#app .ts-root"]', null, '스톱워치');
    await click('[data-sf-open="#app .ts-root"]');
    await assertStage3Tier('.ts-display', '[data-ts="toggle"]', '스톱워치');
    await evalJS(`window.clockAudio && (window.clockAudio.prepare = (_s, opts) => { opts.onStart?.(); return () => {}; })`);
    await click('[data-ts="toggle"]', 200);
    await click('[data-ts="lap"]', 100);
    await click('[data-ts="finish"]', 150);
    await assertStage5Result('스톱워치');
    assert.equal(await evalJS(`document.querySelectorAll('.ifirst-popup-rank-list li').length`), 1, '스톱워치: 결과 화면에 기록 순위 표시');
    await click('[data-sf-result-again]', 150);
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode') && document.querySelector('.ts-digits')?.textContent.trim() === '00:00'`), true, '스톱워치 한 번 더 시 00:00 준비 상태');
    await click('#dojangFocusExitBtn');
    await assertSetupClean('.ts-display', '[data-sf-open="#app .ts-root"]', null, '스톱워치 복귀');

    // (G) 운동 주사위: 설정 -> 화면 전환 -> 시작('시작' 라벨) -> 결과 -> 한 번 더 -> 설정으로
    await evalJS(`window.openToolboxUtility('dice', { context: 'equipment' })`);
    await delay(300);
    await assertSetupClean('.mdice-play', '[data-sf-open="#app .mdice-layout"]', '.mdice-count[aria-pressed="true"]', '운동 주사위');
    await click('[data-sf-open="#app .mdice-layout"]');
    await assertStage3Tier('.mdice-stage', '#rollBtn', '운동 주사위');
    assert.equal(await evalJS(`document.querySelector('#rollBtn > span')?.textContent.trim()`), '시작', '주사위 큰화면 버튼 라벨 시작');
    await click('#rollBtn', 2350);
    await assertStage5Result('운동 주사위');
    await click('[data-sf-result-again]', 150);
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode') && !document.querySelector('.ifirst-result-popup')`), true, '주사위 한 번 더 시 큰화면 준비 상태');
    await click('#dojangFocusExitBtn');
    await assertSetupClean('.mdice-play', '[data-sf-open="#app .mdice-layout"]', null, '운동 주사위 복귀');

    // (H) 추첨·조 편성: 한 명 뽑기 결과 + 팀 나누기 결과 + 설정 복귀 정리
    await evalJS(`window.openToolboxUtility('random', { context: 'equipment' })`);
    await delay(300);
    await assertSetupClean('.random-display', '[data-sf-open="#app .reference-random"]', '[data-random-mode][aria-pressed="true"]', '추첨·조 편성');
    await evalJS(`document.querySelector('#teamNames').value = '김태권\\n이도장\\n박품새\\n최겨루'`);
    await click('[data-sf-open="#app .reference-random"]');
    await assertStage3Tier('#randomNameResult', '.sf-random-start-btn', '추첨·조 편성(한명)');
    await click('.sf-random-start-btn', 200);
    await assertStage5Result('추첨(한명)');
    await click('[data-sf-result-back]', 200);
    await assertSetupClean('.random-display', '[data-sf-open="#app .reference-random"]', null, '추첨 복귀');
    await click('[data-random-mode="teams"]', 150);
    await click('[data-sf-open="#app .reference-random"]');
    await click('.sf-random-start-btn', 200);
    await assertStage5Result('조 편성(팀 나누기)');
    assert.ok(await evalJS(`document.querySelectorAll('.sf-team-popup-grid .team-result-card').length >= 2`), '팀 나누기 결과 카드 표시');
    await click('[data-sf-result-back]', 200);
    await assertSetupClean('.random-display', '[data-sf-open="#app .reference-random"]', null, '조 편성 복귀');

    // (I) 반응 도전: 화면 전환 -> 시작 -> 정지 결과 화면 -> 한 번 더 -> 설정으로
    await evalJS(`window.openToolboxUtility('signal', { context: 'equipment' })`);
    await delay(300);
    await assertSetupClean('.mg-display', '[data-sf-open="#app .mg-root"]', null, '반응 도전');
    await evalJS(`window.clockAudio && (window.clockAudio.prepare = (_s, opts) => { opts.onStart?.(); return () => {}; })`);
    await click('[data-sf-open="#app .mg-root"]');
    await assertStage3Tier('.mg-stage', '[data-action="signal-start"]', '반응 도전');
    await click('[data-action="signal-start"]', 250);
    await click('[data-action="signal-stop"]', 150);
    await assertStage5Result('반응 도전');
    await click('[data-sf-result-back]', 200);
    await assertSetupClean('.mg-display', '[data-sf-open="#app .mg-root"]', null, '반응 도전 복귀');

    // (J) 폭탄 게임: 최소 >= 최대 차단 확인 + 정상 범위 진행 + 정지 결과 -> 설정으로
    await evalJS(`window.openToolboxUtility('bomb', { context: 'equipment' })`);
    await delay(300);
    await assertSetupClean('.mg-display', '[data-sf-open="#app .mg-root"]', null, '폭탄 게임');
    await evalJS(`(() => {
      document.querySelector('[data-option="bomb-min"]').value = '40';
      document.querySelector('[data-option="bomb-max"]').value = '20';
    })()`);
    await click('[data-sf-open="#app .mg-root"]', 150);
    assert.equal(await evalJS(`document.body.classList.contains('dojang-focus-mode') && Boolean(document.querySelector('.mg-warning'))`), false, '폭탄 게임: 잘못된 범위 시 화면 전환 차단');
    assert.equal(await evalJS(`Boolean(document.querySelector('.mg-warning'))`), true, '폭탄 게임: 경고 문구 표시');
    await evalJS(`(() => {
      document.querySelector('[data-option="bomb-min"]').value = '8';
      document.querySelector('[data-option="bomb-max"]').value = '35';
      window.clockAudio && (window.clockAudio.prepare = (_s, opts) => { opts.onStart?.(); return () => {}; });
    })()`);
    await click('[data-sf-open="#app .mg-root"]');
    await assertStage3Tier('.mg-stage', '[data-action="bomb-start"]', '폭탄 게임');
    await click('[data-action="bomb-start"]', 200);
    await click('[data-action="bomb-stop"]', 150);
    await assertStage5Result('폭탄 게임');
    await click('[data-sf-result-again]', 150);
    await click('#dojangFocusExitBtn');
    await assertSetupClean('.mg-display', '[data-sf-open="#app .mg-root"]', null, '폭탄 게임 복귀');

    // (K) 금요일 몸으로 말해요: 1단계 -> 화면 전환 -> 준비(시작) -> 카운트다운 -> 긴 단어 자동 축소 -> 결과(한 번 더 / 설정으로)
    await evalJS(`window.openClassroomDay('금요일')`);
    await delay(300);
    await click('[data-friday-choice="charades"]');
    const assertCharadesSetup = async label => {
      const st = await evalJS(`({
        hasSetup: Boolean(document.querySelector('.ch-setup-wrap')),
        hasOverlay: Boolean(document.querySelector('.ch-stage-overlay')),
        hasStart: Boolean(document.querySelector('[data-ch-action="start"]')),
        swText: document.querySelector('[data-ch-action="open-stage"]')?.textContent.trim(),
        selDeco: getComputedStyle(document.querySelector('.ch-mode-btn[aria-pressed="true"]')).textDecorationLine
      })`);
      assert.equal(st.hasSetup, true, `${label}: 설정 화면 표시`);
      assert.equal(st.hasOverlay, false, `${label}: 큰화면 오버레이 없음`);
      assert.equal(st.hasStart, false, `${label}: 설정 화면에 시작 버튼 없음`);
      assert.equal(st.swText, '화면 전환', `${label}: 화면 전환 버튼 표시`);
      assert.equal(st.selDeco, 'none', `${label}: 선택 표시 밑줄 없음`);
    };
    await assertCharadesSetup('몸으로 말해요');
    await click('[data-ch-action="open-stage"]', 200);
    const chReady = await evalJS(`({
      ready: Boolean(document.querySelector('.ch-ready-stage')),
      startText: document.querySelector('[data-ch-action="start"]')?.textContent.trim(),
      hudBack: document.querySelector('[data-ch-back-setup]')?.textContent.trim()
    })`);
    assert.equal(chReady.ready, true, '몸으로 말해요: 준비 스테이지');
    assert.equal(chReady.startText, '시작', '몸으로 말해요: 준비 스테이지 시작 버튼');
    assert.equal(chReady.hudBack, '설정으로', '몸으로 말해요: 준비 스테이지 복귀 버튼');
    await click('[data-ch-action="start"]', 150);
    for (let i = 0; i < 45; i++) {
      if (await evalJS(`Boolean(document.querySelector('#chBigWord'))`)) break;
      await delay(100);
    }
    const chLongWord = await evalJS(`(() => {
      const el = document.querySelector('#chBigWord');
      el.className = 'ch-big-word is-xxlong';
      el.textContent = '아주길고어려운태권도품새연속발차기동작시범';
      const r = el.getBoundingClientRect();
      const act = document.querySelector('.ch-controls')?.getBoundingClientRect();
      return {
        fitsX: el.scrollWidth <= window.innerWidth + 2 && r.right <= window.innerWidth + 2,
        aboveActions: Boolean(act && r.bottom <= act.top + 4)
      };
    })()`);
    assert.equal(chLongWord.fitsX, true, '몸으로 말해요: 20자+ 긴 단어 가로 넘침 없음');
    assert.equal(chLongWord.aboveActions, true, '몸으로 말해요: 긴 단어가 하단 정답/패스 버튼과 겹치지 않음');
    await click('[data-ch-quit]', 200);
    const chResBtns = await evalJS(`[...document.querySelectorAll('.ch-result-actions button')].map(b => b.textContent.trim())`);
    assert.deepEqual(chResBtns, ['한 번 더', '설정으로'], '몸으로 말해요: 결과 화면 2버튼');
    await click('[data-ch-again]', 150);
    assert.equal(await evalJS(`Boolean(document.querySelector('.ch-ready-stage'))`), true, '몸으로 말해요: 한 번 더 → 준비 스테이지 복귀');
    await click('[data-ch-back-setup]', 150);
    await assertCharadesSetup('몸으로 말해요 설정 복귀');

    // (L) 25자 이상 초장문 결과 제목 넘침 검증 (16:10 & 16:9 TV 양쪽)
    for (const vp of [{ name: '16:10', w: 1280, h: 800 }, { name: '16:9 TV', w: 1280, h: 720 }]) {
      await send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: false });
      await evalJS(`window.openToolboxUtility('timer', { context: 'equipment' })`);
      await delay(250);
      await click('[data-sf-open="#app .reference-timer"]');
      await evalJS(`window.showIfirstResultPopup(document.querySelector('.reference-timer .rt-display'), '태극팔장연속발차기와뒤후려차기최고기록달성완료축하합니다', '매우 긴 안내 부제목도 함께 화면 안에 깔끔히 수납되는지 확인합니다', '#f59e0b')`);
      await delay(100);
      const longPop = await evalJS(`(() => {
        const pop = document.querySelector('.ifirst-result-popup');
        const t = pop?.querySelector('.ifirst-popup-title');
        const tr = t?.getBoundingClientRect();
        const act = pop?.querySelector('.ifirst-popup-actions')?.getBoundingClientRect();
        return {
          hasXxlong: t?.classList.contains('is-xxlong'),
          titleFits: Boolean(tr && t.scrollWidth <= pop.clientWidth + 4 && tr.right <= innerWidth + 2),
          actionsInView: Boolean(act && act.bottom <= innerHeight + 2 && act.top >= tr.bottom - 2)
        };
      })()`);
      assert.equal(longPop.hasXxlong, true, `${vp.name}: 25자+ 결과 제목 is-xxlong 적용`);
      assert.equal(longPop.titleFits, true, `${vp.name}: 25자+ 결과 제목 가로 넘침 없음`);
      assert.equal(longPop.actionsInView, true, `${vp.name}: 25자+ 결과 버튼 뷰포트 수납 & 제목 비겹침`);
      await click('[data-sf-result-back]', 150);
    }
  } finally {
    try { socket?.close(); } catch (_) {}
    try { browser?.kill(); } catch (_) {}
    try { srv.kill(); } catch (_) {}
    await fs.promises.rm(profile, { recursive: true, force: true }).catch(() => {});
    await fs.promises.rm(dataFile, { force: true }).catch(() => {});
  }
});
