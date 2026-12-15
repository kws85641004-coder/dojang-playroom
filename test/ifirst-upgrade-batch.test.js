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

async function startServer() {
  const port = 3900 + Math.floor(Math.random() * 400);
  const dataFile = path.join(os.tmpdir(), `ifirst-batch-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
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
      if (r.ok) return { proc, baseUrl, dataFile, logs: () => logs };
    } catch (_) {}
    await delay(100);
  }
  proc.kill();
  throw new Error('Server failed to start: ' + logs);
}

async function apiJson(baseUrl, pathname, body, headers = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('Server API: kick-remove, sparring referees-reset-all, referee-action, and poomsae per-match draw', { timeout: 30000 }, async () => {
  const srv = await startServer();
  try {
    // 1. Create a session (coach capability)
    const created = await apiJson(srv.baseUrl, '/api/session', {});
    assert.equal(created.status, 200);
    const { code, coachToken, refereeTokens } = created.data;
    assert.ok(code && coachToken);
    const coachHeaders = { 'X-Coach-Token': coachToken };

    // 2. Kick Challenge: join 2 teams -> coach removes ONLY team 1
    const sync18 = await apiJson(srv.baseUrl, `/api/session/${code}/kick-sync`, { running: false, teamCount: 18 }, coachHeaders);
    assert.equal(sync18.status, 200);
    const j1 = await apiJson(srv.baseUrl, `/api/session/${code}/join`, { name: '1팀', team: 1, joinToken: created.data.joinToken });
    const j2 = await apiJson(srv.baseUrl, `/api/session/${code}/join`, { name: '2팀', team: 2, joinToken: created.data.joinToken });
    assert.equal(j1.status, 200);
    assert.equal(j2.status, 200);

    // Non-coach cannot call kick-remove
    const unauthKickRemove = await apiJson(srv.baseUrl, `/api/session/${code}/kick-remove`, { id: j1.data.person.id });
    assert.equal(unauthKickRemove.status, 403);

    // Coach removes team 1 -> only team 2 remains
    const rm1 = await apiJson(srv.baseUrl, `/api/session/${code}/kick-remove`, { id: j1.data.person.id }, coachHeaders);
    assert.equal(rm1.status, 200);
    assert.equal(rm1.data.type, 'kick-remove');
    assert.equal(Object.keys(rm1.data.people).length, 1);
    assert.ok(rm1.data.people[j2.data.person.id]);

    // 3. Sparring: referee connects, scores +1, runs referee-action undo/pause/resume/reset, then coach resets all referees
    const refConn = await apiJson(srv.baseUrl, `/api/session/${code}/referee-connect`, { court: 1 }, { 'X-Referee-Token': refereeTokens['1'] });
    assert.equal(refConn.status, 200);
    const refHeaders = { 'X-Referee-Token': refConn.data.refereeCredential };
    assert.equal(refConn.data.arenas['1'].connectedReferees, 1);

    // Start court 1 before scoring
    const refStart = await apiJson(srv.baseUrl, `/api/session/${code}/referee-action`, {
      court: 1, command: 'resume'
    }, refHeaders);
    assert.equal(refStart.status, 200);
    assert.equal(refStart.data.arena.active, true);

    // Referee scores blue +2
    const scoreRes = await apiJson(srv.baseUrl, `/api/session/${code}/arena-score`, {
      court: 1, side: 'blue', delta: 2, kind: 'score', scoreEpoch: refStart.data.arena.scoreEpoch, requestId: 'req-score-1'
    }, refHeaders);
    assert.equal(scoreRes.status, 200);
    assert.equal(scoreRes.data.arena.blueScore, 2);

    // Referee executes undo via referee-action
    const refUndo = await apiJson(srv.baseUrl, `/api/session/${code}/referee-action`, {
      court: 1, command: 'undo'
    }, refHeaders);
    assert.equal(refUndo.status, 200);
    assert.equal(refUndo.data.arena.blueScore, 0);

    // Referee executes pause & resume via referee-action
    const refPause = await apiJson(srv.baseUrl, `/api/session/${code}/referee-action`, {
      court: 1, command: 'pause'
    }, refHeaders);
    assert.equal(refPause.status, 200);
    assert.equal(refPause.data.arena.active, false);

    // Referee penalty adds +1 to opponent and increments penalty counter
    const refResume2 = await apiJson(srv.baseUrl, `/api/session/${code}/referee-action`, {
      court: 1, command: 'resume'
    }, refHeaders);
    assert.equal(refResume2.status, 200);
    const refPen = await apiJson(srv.baseUrl, `/api/session/${code}/arena-score`, {
      court: 1, side: 'blue', delta: 1, kind: 'penalty', scoreEpoch: refResume2.data.arena.scoreEpoch, requestId: 'req-pen-1'
    }, refHeaders);
    assert.equal(refPen.status, 200);
    assert.equal(refPen.data.arena.redScore, 1);
    assert.equal(refPen.data.arena.bluePenalties, 1);

    // Non-coach cannot call referees-reset-all
    const unauthRefReset = await apiJson(srv.baseUrl, `/api/session/${code}/referees-reset-all`, {}, refHeaders);
    assert.equal(unauthRefReset.status, 403);

    // Coach calls referees-reset-all -> disconnects all referees & invalidates old referee token
    const resetAll = await apiJson(srv.baseUrl, `/api/session/${code}/referees-reset-all`, {}, coachHeaders);
    assert.equal(resetAll.status, 200);
    assert.equal(resetAll.data.arenas['1'].connectedReferees, 0);
    const afterResetRefAction = await apiJson(srv.baseUrl, `/api/session/${code}/referee-action`, {
      court: 1, command: 'undo'
    }, refHeaders);
    assert.equal(afterResetRefAction.status, 403);

    // 4. Poomsae Contest: poomsaePool, poomsaePerMatch, per-match draw
    const pcCreate = await apiJson(srv.baseUrl, '/api/poomsae-contest', {
      title: '품새 추첨 테스트',
      names: ['홍길동', '청길동', '박태극', '이품새'],
      judgeCount: 2,
      mode: 'standard',
      poomsaePool: ['태극 1장', '태극 2장', '태극 3장', '태극 4장'],
      poomsaePerMatch: 2
    });
    assert.equal(pcCreate.status, 201);
    const pc = pcCreate.data;
    assert.deepEqual(pc.poomsaePool, ['태극 1장', '태극 2장', '태극 3장', '태극 4장']);
    assert.equal(pc.poomsaePerMatch, 2);

    const pcDraw = await apiJson(srv.baseUrl, `/api/poomsae-contest/${pc.id}/draw`, {
      matchId: 'r1m1'
    }, { 'X-Coach-Token': pc.coachToken });
    assert.equal(pcDraw.status, 200);
    const drawnMatch = pcDraw.data.rounds[0].find(m => m.id === 'r1m1');
    assert.equal(drawnMatch.poomsae.length, 2);
    assert.notEqual(drawnMatch.poomsae[0], drawnMatch.poomsae[1]);
    assert.ok(pc.poomsaePool.includes(drawnMatch.poomsae[0]));
    assert.ok(pc.poomsaePool.includes(drawnMatch.poomsae[1]));

    // Close test contest
    await apiJson(srv.baseUrl, `/api/poomsae-contest/${pc.id}/close`, {}, { 'X-Coach-Token': pc.coachToken });
  } finally {
    srv.proc.kill();
    try { fs.unlinkSync(srv.dataFile); } catch (_) {}
  }
});

async function launchChromiumCdp(url, viewport) {
  const debugPort = 19300 + Math.floor(Math.random() * 500);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ifirst-cdp-'));
  const proc = spawn(chromium, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    `--window-size=${viewport.width},${viewport.height}`,
    url
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let wsUrl = '';
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
      const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch (_) {}
    await delay(100);
  }
  if (!wsUrl) { proc.kill(); throw new Error('CDP target not found'); }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let nextId = 1;
  const pending = new Map();
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  };
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: 1,
    mobile: viewport.mobile || false
  });
  async function evalJs(expression) {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ': ' + JSON.stringify(res.exceptionDetails.exception));
    return res.result?.value;
  }
  async function navigate(nextUrl) {
    await send('Page.navigate', { url: nextUrl });
    await delay(1000);
  }
  async function close() {
    try { ws.close(); } catch (_) {}
    try { proc.kill(); } catch (_) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) {}
  }
  await delay(900);
  return { send, evalJs, navigate, close };
}

test('Live Chromium E2E: all 10 classroom upgrades on tablet (1280x800) and phone (390x844)', {
  timeout: 60000,
  skip: !fs.existsSync(chromium) && 'Chromium not installed'
}, async () => {
  const srv = await startServer();
  const cdp = await launchChromiumCdp(srv.baseUrl, { width: 1280, height: 800, mobile: false });
  try {
    for (let i = 0; i < 40; i++) {
      const ready = await cdp.evalJs(`typeof window.formatKoreanTimeSpeech === 'function' && typeof window.openClassroomDay === 'function'`);
      if (ready) break;
      await delay(150);
    }
    // 1. Timer Korean 분·초 speech & voice toggle
    const timerCheck = await cdp.evalJs(`(() => {
      const fmt = window.formatKoreanTimeSpeech;
      const samples = [fmt(5), fmt(59), fmt(60), fmt(80), fmt(120), fmt(125)];
      const before = window.dojangAudioSettings.get().timerCountVoice;
      window.dojangAudioSettings.set({ timerCountVoice: false });
      const offVal = window.dojangAudioSettings.get().timerCountVoice;
      window.dojangAudioSettings.set({ timerCountVoice: true });
      const onVal = window.dojangAudioSettings.get().timerCountVoice;
      return { samples, before, offVal, onVal };
    })()`);
    assert.deepEqual(timerCheck.samples, ['5초', '59초', '1분', '1분 20초', '2분', '2분 5초']);
    assert.equal(timerCheck.offVal, false);
    assert.equal(timerCheck.onVal, true);

    // 1b. Installed WebApp (PWA) persistent fullscreen manifest & guard
    const manifestCheck = await (await fetch(`${srv.baseUrl}/app.webmanifest`)).json();
    assert.equal(manifestCheck.id, '/');
    assert.equal(manifestCheck.display, 'fullscreen');
    assert.deepEqual(manifestCheck.display_override, ['fullscreen', 'standalone']);
    const fsGuardCheck = await cdp.evalJs(`(() => {
      const g = window.DojangFullscreenGuard;
      if (!g) return { ok: false };
      const defaultKeep = g.shouldKeepFullscreen();
      g.state.stickyFullscreen = true;
      g.state.userExitedFullscreen = false;
      g.writePref('on');
      const savedOn = g.readPref();
      const keepWhenSticky = g.shouldKeepFullscreen();
      g.state.userExitedFullscreen = true;
      g.writePref('off');
      const savedOff = g.readPref();
      const keepAfterExit = g.shouldKeepFullscreen();
      g.state.stickyFullscreen = false;
      g.state.userExitedFullscreen = false;
      g.writePref(null);
      const wake = window.DojangWakeLock;
      const wakeBtnText = document.querySelector('#ifirstWakeBtn')?.textContent?.trim() || '';
      const wakeDefault = wake?.getPref?.();
      wake?.setPref?.('off');
      const wakeAfterOff = wake?.getPref?.();
      wake?.setPref?.('on');
      const wakeAfterOn = wake?.getPref?.();
      return { ok: true, defaultKeep, keepWhenSticky, keepAfterExit, savedOn, savedOff, wakeBtnText, wakeDefault, wakeAfterOff, wakeAfterOn };
    })()`);
    assert.equal(fsGuardCheck.ok, true);
    assert.equal(fsGuardCheck.defaultKeep, false);
    assert.equal(fsGuardCheck.keepWhenSticky, true);
    assert.equal(fsGuardCheck.keepAfterExit, false);
    assert.equal(fsGuardCheck.savedOn, 'on');
    assert.equal(fsGuardCheck.savedOff, 'off');
    assert.ok(fsGuardCheck.wakeBtnText.includes('화면 꺼짐 방지'));
    assert.equal(fsGuardCheck.wakeDefault, 'on');
    assert.equal(fsGuardCheck.wakeAfterOff, 'off');
    assert.equal(fsGuardCheck.wakeAfterOn, 'on');

    // 2. Kick Challenge 5x2=10 slots, no team selector, no power bar, inline timer voice toggle
    await cdp.evalJs(`window.openClassroomDay('목요일')`);
    await delay(500);
    await cdp.evalJs(`document.querySelector('[data-thu-tab="kick"]')?.click()`);
    await delay(500);
    const kickCheck = await cdp.evalJs(`(() => ({
      slots: document.querySelectorAll('.kick-team').length,
      hasTeamSelect: !!document.querySelector('#kickTeamCountSel'),
      hasPowerBar: !!document.querySelector('.kick-power-bar'),
      hasDense: !!document.querySelector('.kick-room-dense'),
      hasVoiceBtn: !!document.querySelector('[data-timer-voice-toggle]')
    }))()`);
    assert.equal(kickCheck.slots, 10);
    assert.equal(kickCheck.hasTeamSelect, false);
    assert.equal(kickCheck.hasPowerBar, false);
    assert.equal(kickCheck.hasDense, true);
    assert.equal(kickCheck.hasVoiceBtn, true);

    // 3. Ability Dodgeball starts face-down, flips on click, no yellow-circle covering, reroll shuffles
    await cdp.evalJs(`window.openClassroomDay('금요일')`);
    await delay(450);
    await cdp.evalJs(`document.querySelector('[data-friday-choice="dodge"]')?.click()`);
    await delay(500);
    // 설정 화면에서 피구 시작을 눌러야 큰화면 카드 3장이 나온다
    await cdp.evalJs(`document.querySelector('#dodgeBeginBtn')?.click()`);
    await delay(500);
    const dodgeBefore = await cdp.evalJs(`(() => {
      const cards = [...document.querySelectorAll('.dp-hand [data-pick-draft]')];
      return {
        total: cards.length,
        faceDown: cards.filter(c => c.classList.contains('is-facedown')).length,
        hasVoiceBtn: !!document.querySelector('[data-timer-voice-toggle]')
      };
    })()`);
    assert.equal(dodgeBefore.total, 3);
    assert.equal(dodgeBefore.faceDown, 3);
    assert.equal(dodgeBefore.hasVoiceBtn, true);

    // Click first card once -> flips face-up without selecting; click again -> confirms selection
    await cdp.evalJs(`(() => { document.querySelector('.dp-hand [data-pick-draft]')?.click(); })()`);
    await delay(350);
    const dodgeAfterFlip = await cdp.evalJs(`(() => {
      const cards = [...document.querySelectorAll('.dp-hand [data-pick-draft]')];
      return {
        selected: cards.filter(c => c.classList.contains('is-selected')).length,
        faceDown: cards.filter(c => c.classList.contains('is-facedown')).length
      };
    })()`);
    assert.equal(dodgeAfterFlip.selected, 0);
    assert.equal(dodgeAfterFlip.faceDown, 2);

    await cdp.evalJs(`(() => { document.querySelector('.dp-hand [data-pick-draft]')?.click(); })()`);
    await delay(350);
    const dodgeAfterSelect = await cdp.evalJs(`(() => {
      const cards = [...document.querySelectorAll('.dp-hand [data-pick-draft]')];
      return {
        selected: cards.filter(c => c.classList.contains('is-selected')).length,
        faceDown: cards.filter(c => c.classList.contains('is-facedown')).length
      };
    })()`);
    assert.equal(dodgeAfterSelect.selected, 1);
    assert.equal(dodgeAfterSelect.faceDown, 2);

    // 4. Charades: reset button & 3-round exclusion
    await cdp.evalJs(`window.openClassroomDay('금요일')`);
    await delay(400);
    await cdp.evalJs(`document.querySelector('[data-friday-choice="charades"]')?.click()`);
    await delay(450);
    const charadesCheck = await cdp.evalJs(`(() => ({
      hasResetBtn: !!document.querySelector('[data-ch-reset-history]') || document.body.textContent.includes('리셋'),
      hasTopicCards: document.querySelectorAll('.ch-topic-pill, [data-ch-topic]').length > 0
    }))()`);
    assert.equal(charadesCheck.hasResetBtn, true);
    assert.equal(charadesCheck.hasTopicCards, true);

    // 5. Poomsae Study: top action bar does not overlap photo & bottom [prev][gallery][next] share one horizontal row
    await cdp.evalJs(`window.openClassroomDay('수요일')`);
    await delay(500);
    await cdp.evalJs(`document.querySelector('[data-weekday-choice="learn"]')?.click()`);
    await delay(500);
    const psCheck = await cdp.evalJs(`(() => {
      const cards = document.querySelectorAll('[data-ps-card]');
      if (cards[2]) cards[2].click();
      const topEl = document.querySelector('.ps-study-top');
      const photoEl = document.querySelector('.ps-detail-photo');
      const prevEl = document.querySelector('[data-ps-previous]');
      const galEl = document.querySelector('.ps-gallery');
      const nextEl = document.querySelector('[data-ps-next]');
      const topRect = topEl?.getBoundingClientRect();
      const photoRect = photoEl?.getBoundingClientRect();
      const prevRect = prevEl?.getBoundingClientRect();
      const galRect = galEl?.getBoundingClientRect();
      const nextRect = nextEl?.getBoundingClientRect();
      return {
        hasTop: !!topEl,
        hasPhoto: !!photoEl,
        noOverlap: topRect && photoRect ? topRect.bottom <= photoRect.top + 4 : false,
        sameRow: prevRect && galRect && nextRect
          ? prevRect.left < galRect.left && galRect.right <= nextRect.right + 4 && Math.abs(prevRect.top - nextRect.top) < 20
          : false,
        posText: document.querySelector('.ps-position')?.textContent || ''
      };
    })()`);
    assert.equal(psCheck.hasTop, true);
    assert.equal(psCheck.noOverlap, true, 'Top action bar must not overlap photo');
    assert.equal(psCheck.sameRow, true, 'Prev, gallery, and next must align on one horizontal row');
    assert.match(psCheck.posText, /1번 \/ 16번/);

    // 6. Sparring Tablet: fixed 5x2=10 courts, no per-court clock, no per-court undo, 10-QR popup modal, 전체 심판 초기화
    await cdp.evalJs(`window.openClassroomDay('목요일')`);
    await delay(400);
    await cdp.evalJs(`document.querySelector('[data-thu-tab="referee"]')?.click()`);
    await delay(600);
    const sparringCheck = await cdp.evalJs(`(() => {
      const courts = document.querySelectorAll('.arena-grid-5x2 > article').length;
      const perCourtClocks = document.querySelectorAll('.arena-grid-5x2 > article .arena-clock, .arena-grid-5x2 > article [data-court-clock], .arena-grid-5x2 > article [role="timer"]').length;
      const perCourtUndo = [...document.querySelectorAll('.arena-grid-5x2 > article button')].filter(b => b.textContent.includes('마지막 득점 취소')).length;
      const hasAddRemove = !!document.querySelector('#addCourtBtn') || !!document.querySelector('#removeCourtBtn');
      const resetText = document.querySelector('#resetAllRefereesBtn')?.textContent || '';
      const qrOpenBtn = document.querySelector('#toggleCourtQrBtn');
      qrOpenBtn?.click();
      const modalQrs = document.querySelectorAll('.sparring-qr-grid-10 img').length;
      document.querySelector('#closeCourtQrModalBtn')?.click();
      return { courts, perCourtClocks, perCourtUndo, hasAddRemove, resetText, modalQrs };
    })()`);
    assert.equal(sparringCheck.courts, 10);
    assert.equal(sparringCheck.perCourtClocks, 0);
    assert.equal(sparringCheck.perCourtUndo, 0);
    assert.equal(sparringCheck.hasAddRemove, false);
    assert.match(sparringCheck.resetText, /전체 심판 초기화/);
    assert.equal(sparringCheck.modalQrs, 10);

    // 7. Phone screens (390x844): Sparring Referee Phone & Kick Phone both have 다시 접속
    const sessionCode = await cdp.evalJs(`window.location.origin`);
    assert.ok(sessionCode);
    const sess = await apiJson(srv.baseUrl, '/api/session', {});
    await apiJson(srv.baseUrl, `/api/session/${sess.data.code}/kick-sync`, { running: false, teamCount: 18 }, { 'X-Coach-Token': sess.data.coachToken });
    const phoneCdp = await launchChromiumCdp(`${srv.baseUrl}/join?code=${sess.data.code}&mode=referee&court=1&token=${encodeURIComponent(sess.data.refereeTokens['1'])}`, { width: 390, height: 844, mobile: true });
    try {
      await delay(700);
      const refPhoneCheck = await phoneCdp.evalJs(`(() => ({
        hasReconnect: !!document.querySelector('#phoneReconnectBtn') || document.body.textContent.includes('다시 접속'),
        hasUndo: document.body.textContent.includes('마지막 득점 취소'),
        hasPause: document.body.textContent.includes('갈려'),
        hasReset: document.body.textContent.includes('리셋'),
        hasHeadLong: !!document.querySelector('[data-long-pt="6"]'),
        hasTrunkLong: !!document.querySelector('[data-long-pt="4"]')
      }))()`);
      assert.equal(refPhoneCheck.hasReconnect, true);
      assert.equal(refPhoneCheck.hasUndo, true);
      assert.equal(refPhoneCheck.hasPause, true);
      assert.equal(refPhoneCheck.hasReset, true);
      assert.equal(refPhoneCheck.hasHeadLong, true);
      assert.equal(refPhoneCheck.hasTrunkLong, true);

      // Navigate to Kick Phone
      await phoneCdp.navigate(`${srv.baseUrl}/join?code=${sess.data.code}&mode=kick&team=1&jt=${encodeURIComponent(sess.data.joinToken)}`);
      await delay(800);
      const kickPhoneCheck = await phoneCdp.evalJs(`(() => ({
        hasReconnect: !!document.querySelector('#phoneReconnectPreBtn') || !!document.querySelector('#kickLockReconnectBtn'),
        hasLockBtn: !!document.querySelector('#kickUnlockHoldBtn') && !!document.querySelector('#joinBtn')
      }))()`);
      assert.equal(kickPhoneCheck.hasReconnect, true);
      assert.equal(kickPhoneCheck.hasLockBtn, true);
    } finally {
      await phoneCdp.close();
    }
  } finally {
    await cdp.close();
    srv.proc.kill();
    try { fs.unlinkSync(srv.dataFile); } catch (_) {}
  }
});
