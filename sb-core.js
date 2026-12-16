/* =========================================================
   아이퍼스트 플레이룸 — 새 스케치북 공통 엔진 (sb-core.js)
   - 제1 원칙: 1280×800 전 기기 동일 고정 무대 + TV 안전 여백(93%)
   - 제3 원칙: 진입 흐름(홈 → 팝업 → 세팅 → 큰화면 → 결과 팝업)
   - 제5 원칙: Web Audio API 믹싱 사운드 (유튜브 뮤직 등 외부 소리 보호)
   - 제6·8 원칙: 텍스트/요소 자동 맞춤
   - 제7 원칙: WakeLock 화면 꺼짐 방지
   ========================================================= */
(() => {
  'use strict';

  const STAGE_W = 1280;
  const STAGE_H = 800;
  const SAFE_FACTOR = 0.93;
  const TV_SAFE_KEY = 'sb_tv_safe_v1';
  const SOUND_KEY = 'sb_sound_v1';

  // ?new=1 이면 새 스케치북 진입, ?new=0 이면 기존 라이브 유지
  function isSketchbookRequested() {
    const qs = new URLSearchParams(location.search);
    const param = qs.get('new');
    if (param === '1') {
      try { localStorage.setItem('sb_mode_v1', '1'); } catch (_) {}
      return true;
    }
    if (param === '0') {
      try { localStorage.removeItem('sb_mode_v1'); } catch (_) {}
      return false;
    }
    try { return localStorage.getItem('sb_mode_v1') === '1'; } catch (_) { return false; }
  }

  // 제9 원칙: 학생 QR 참여 경로(/join)에서는 사범님 웹앱(새 스케치북) 본체 진입 차단
  function isStudentJoinRoute() {
    const qs = new URLSearchParams(location.search);
    return location.pathname === '/join' || qs.has('poomsaeJudge') || qs.has('code');
  }

  if (!isSketchbookRequested() || isStudentJoinRoute()) {
    // 기존 라이브 모드일 때도 설정 등에서 새 스케치북으로 건너갈 수 있는 전역 헬퍼만 노출
    window.SB_OpenNewSketchbook = () => {
      try { localStorage.setItem('sb_mode_v1', '1'); } catch (_) {}
      const url = new URL(location.href);
      url.searchParams.set('new', '1');
      location.href = url.toString();
    };
    return;
  }

  // 제1 원칙: viewport 통일 (브라우저 이중 확대/자동 글자 확대 차단)
  const vp = document.querySelector('meta[name="viewport"]');
  if (vp) vp.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');

  document.documentElement.classList.add('sb-active');
  document.body.classList.add('sb-active');

  // 제5 원칙: 외부 오디오(유튜브 뮤직 등)를 끊지 않는 Web Audio 효과음 엔진
  const SB_Audio = (() => {
    let ctx = null;
    function getCtx() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    function isEnabled() {
      try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch (_) { return true; }
    }
    function setEnabled(on) {
      try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch (_) {}
    }
    function tone(freq = 880, dur = 0.14, type = 'sine', gainVal = 0.18) {
      if (!isEnabled()) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
    function endChime() {
      tone(660, 0.16, 'triangle', 0.22);
      setTimeout(() => tone(880, 0.16, 'triangle', 0.22), 160);
      setTimeout(() => tone(1174, 0.34, 'triangle', 0.26), 320);
    }
    return { isEnabled, setEnabled, tone, endChime };
  })();

  // 제7 원칙: 큰화면 진행 중 화면 꺼짐 방지 (WakeLock)
  let wakeLock = null;
  async function requestWake() {
    try {
      if ('wakeLock' in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      }
    } catch (_) {}
  }
  async function releaseWake() {
    try {
      if (wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch (_) {}
  }

  function getTvSafe() {
    try { return localStorage.getItem(TV_SAFE_KEY) === 'on'; } catch (_) { return false; }
  }
  function setTvSafe(on) {
    try { localStorage.setItem(TV_SAFE_KEY, on ? 'on' : 'off'); } catch (_) {}
    applyStageScale();
  }

  // 제1 원칙: 전 기기 1280×800 동일 비율 스케일링
  function applyStageScale() {
    const vv = window.visualViewport;
    const vw = Math.min(window.innerWidth || STAGE_W, (vv && vv.width > 0) ? vv.width : Infinity);
    const vh = Math.min(window.innerHeight || STAGE_H, (vv && vv.height > 0) ? vv.height : Infinity);
    const factor = getTvSafe() ? SAFE_FACTOR : 1;
    const scale = Math.max(0.2, Math.min(vw / STAGE_W, vh / STAGE_H) * factor);
    document.documentElement.style.setProperty('--sb-scale', scale.toFixed(4));
  }

  // 제6 원칙: 지정 영역을 넘치지 않도록 요소 폰트 크기 자동 맞춤
  function fitElementInBox(el, container, minPx = 28, maxPx = 260) {
    if (!el || !container) return;
    const availW = container.clientWidth - 24;
    const availH = container.clientHeight - 16;
    if (availW <= 0 || availH <= 0) return;
    el.style.fontSize = `${maxPx}px`;
    let lo = minPx, hi = maxPx, best = minPx;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      el.style.fontSize = `${mid}px`;
      if (el.scrollWidth <= availW && el.scrollHeight <= availH) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    el.style.fontSize = `${best}px`;
  }

  // DOM 뼈대 생성 (제2 원칙 + 제3 원칙)
  const root = document.createElement('div');
  root.id = 'sbStage';
  root.innerHTML = `
    <div class="sb-shell">
      <header class="sb-topbar">
        <div class="sb-brand">
          <img class="sb-brand-icon" src="/assets/install/icon-192.png" alt="아이퍼스트 플레이룸">
          <span class="sb-brand-name">아이퍼스트 플레이룸</span>
        </div>
        <div class="sb-topbar-actions">
          <button type="button" class="sb-btn" id="sbSoundBtn">🔊 소리 켜짐</button>
          <button type="button" class="sb-btn" id="sbTvSafeBtn">📺 TV 안전여백: 꺼짐</button>
          <button type="button" class="sb-btn" id="sbSettingsBtn">⚙️ 설정</button>
        </div>
      </header>
      <main class="sb-center" id="sbCenter"></main>
    </div>

    <div class="sb-modal-backdrop" id="sbPopupBackdrop" hidden>
      <div class="sb-modal" role="dialog" aria-modal="true">
        <div class="sb-modal-head">
          <h2 class="sb-modal-title" id="sbPopupTitle"></h2>
          <button type="button" class="sb-btn" id="sbPopupCloseBtn">닫기</button>
        </div>
        <div class="sb-modal-body" id="sbPopupBody"></div>
      </div>
    </div>

    <section class="sb-big-overlay" id="sbBigOverlay" hidden>
      <header class="sb-big-top">
        <div class="sb-big-top-left" id="sbBigTopLeft"></div>
        <div class="sb-big-top-center" id="sbBigTopCenter"></div>
        <div class="sb-big-top-right">
          <button type="button" class="sb-btn" id="sbBigExitBtn">나가기</button>
        </div>
      </header>
      <div class="sb-big-main" id="sbBigMain"></div>
      <footer class="sb-big-bottom" id="sbBigBottom"></footer>
    </section>

    <section class="sb-result-overlay" id="sbResultOverlay" hidden>
      <div class="sb-result-main" id="sbResultMain"></div>
      <footer class="sb-result-bottom">
        <button type="button" class="sb-btn sb-btn-primary" id="sbResultRetryBtn">다시</button>
        <button type="button" class="sb-btn" id="sbResultExitBtn">나가기</button>
      </footer>
    </section>
  `;
  document.body.appendChild(root);

  const els = {
    center: document.getElementById('sbCenter'),
    soundBtn: document.getElementById('sbSoundBtn'),
    tvSafeBtn: document.getElementById('sbTvSafeBtn'),
    settingsBtn: document.getElementById('sbSettingsBtn'),
    popupBackdrop: document.getElementById('sbPopupBackdrop'),
    popupTitle: document.getElementById('sbPopupTitle'),
    popupBody: document.getElementById('sbPopupBody'),
    popupCloseBtn: document.getElementById('sbPopupCloseBtn'),
    bigOverlay: document.getElementById('sbBigOverlay'),
    bigTopLeft: document.getElementById('sbBigTopLeft'),
    bigTopCenter: document.getElementById('sbBigTopCenter'),
    bigExitBtn: document.getElementById('sbBigExitBtn'),
    bigMain: document.getElementById('sbBigMain'),
    bigBottom: document.getElementById('sbBigBottom'),
    resultOverlay: document.getElementById('sbResultOverlay'),
    resultMain: document.getElementById('sbResultMain'),
    resultRetryBtn: document.getElementById('sbResultRetryBtn'),
    resultExitBtn: document.getElementById('sbResultExitBtn')
  };

  function syncTopbarButtons() {
    const soundOn = SB_Audio.isEnabled();
    els.soundBtn.textContent = soundOn ? '🔊 소리 켜짐' : '🔇 소리 꺼짐';
    els.soundBtn.setAttribute('aria-pressed', String(soundOn));
    const safeOn = getTvSafe();
    els.tvSafeBtn.textContent = safeOn ? '📺 TV 안전여백: 켜짐' : '📺 TV 안전여백: 꺼짐';
    els.tvSafeBtn.setAttribute('aria-pressed', String(safeOn));
  }

  let activeBigCleanup = null;
  let activeRetryHandler = null;

  function openPopup(title, renderFn) {
    els.popupTitle.textContent = title;
    els.popupBody.innerHTML = '';
    renderFn(els.popupBody);
    els.popupBackdrop.hidden = false;
  }

  function closePopup() {
    els.popupBackdrop.hidden = true;
    els.popupBody.innerHTML = '';
  }

  function openBigScreen({ topLeft = '', topCenter = '', renderMain, renderBottom, onExit, onRetry }) {
    els.bigTopLeft.textContent = topLeft;
    els.bigTopCenter.textContent = topCenter;
    els.bigMain.innerHTML = '';
    els.bigBottom.innerHTML = '';
    activeBigCleanup = onExit || null;
    activeRetryHandler = onRetry || null;
    renderMain(els.bigMain);
    renderBottom(els.bigBottom);
    els.bigOverlay.hidden = false;
    requestWake();
  }

  function closeBigScreen() {
    if (typeof activeBigCleanup === 'function') {
      try { activeBigCleanup(); } catch (_) {}
    }
    activeBigCleanup = null;
    els.resultOverlay.hidden = true;
    els.bigOverlay.hidden = true;
    els.bigMain.innerHTML = '';
    els.bigBottom.innerHTML = '';
    releaseWake();
  }

  function showResultPopup(renderMainFn) {
    els.resultMain.innerHTML = '';
    renderMainFn(els.resultMain);
    els.resultOverlay.hidden = false;
  }

  els.soundBtn.addEventListener('click', () => {
    SB_Audio.setEnabled(!SB_Audio.isEnabled());
    syncTopbarButtons();
    if (SB_Audio.isEnabled()) SB_Audio.tone(880, 0.1);
  });

  els.tvSafeBtn.addEventListener('click', () => {
    setTvSafe(!getTvSafe());
    syncTopbarButtons();
  });

  els.settingsBtn.addEventListener('click', () => {
    openPopup('설정', body => {
      body.innerHTML = `
        <div class="sb-setting-row">
          <div>
            <strong>고정 무대 기준 (제1 원칙)</strong>
            <small>갤럭시 탭 S7+ 16:10 (1280 × 800) 고정 비율이 모든 기기에 동일하게 적용됩니다.</small>
          </div>
          <span class="sb-btn is-on">1280 × 800 고정</span>
        </div>
        <div class="sb-setting-row">
          <div>
            <strong>TV 미러링 안전 여백 (93%)</strong>
            <small>TV 연결 시 테두리가 잘리면 켜짐으로 두세요. 태블릿 단독 사용 시 꺼짐이 꽉 찹니다.</small>
          </div>
          <button type="button" class="sb-btn" id="sbModalSafeToggle">${getTvSafe() ? '켜짐 (93%)' : '꺼짐 (100%)'}</button>
        </div>
        <div class="sb-setting-row">
          <div>
            <strong>기존 도장 웹앱으로 돌아가기</strong>
            <small>새 스케치북 테스트 중 기존 수업 화면이 필요할 때 바로 전환합니다.</small>
          </div>
          <button type="button" class="sb-btn" id="sbBackLegacyBtn">기존 화면 열기</button>
        </div>
      `;
      body.querySelector('#sbModalSafeToggle').addEventListener('click', e => {
        const next = !getTvSafe();
        setTvSafe(next);
        syncTopbarButtons();
        e.currentTarget.textContent = next ? '켜짐 (93%)' : '꺼짐 (100%)';
      });
      body.querySelector('#sbBackLegacyBtn').addEventListener('click', () => {
        try { localStorage.removeItem('sb_mode_v1'); } catch (_) {}
        const url = new URL(location.href);
        url.searchParams.delete('new');
        location.href = url.toString();
      });
    });
  });

  els.popupCloseBtn.addEventListener('click', closePopup);
  els.popupBackdrop.addEventListener('click', e => {
    if (e.target === els.popupBackdrop) closePopup();
  });

  els.bigExitBtn.addEventListener('click', closeBigScreen);

  // 제3 원칙 4번: '다시' → 세팅창 안 가고 큰화면 초기 상태, '나가기' → 세팅창 복귀
  els.resultRetryBtn.addEventListener('click', () => {
    els.resultOverlay.hidden = true;
    if (typeof activeRetryHandler === 'function') activeRetryHandler();
  });
  els.resultExitBtn.addEventListener('click', closeBigScreen);

  window.addEventListener('resize', applyStageScale);
  window.addEventListener('orientationchange', applyStageScale);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', applyStageScale);

  applyStageScale();
  syncTopbarButtons();

  window.SB = {
    els,
    Audio: SB_Audio,
    openPopup,
    closePopup,
    openBigScreen,
    closeBigScreen,
    showResultPopup,
    fitElementInBox
  };
})();
