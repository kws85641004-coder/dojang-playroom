/* iFirst Taekwondo All-in-One Upgrade Module:
 * 1) Persistent iFirst Branding & Logo enforcement (survives app.js re-renders)
 * 2) Global Screen Wake Lock (auto-keep screen awake during classes)
 * 3) 16:10 Fixed Ratio (1280x800) / Responsive Toggle in Settings
 * 4) 4-Branch Selector (초등관 / 유아관 / 점프스타 / 플러스)
 * 5) Friday Ability Dodgeball Card Design, SFX & Lock-in Animation
 * 6) Thursday Kick Combo Auto-Advance & Interval Control
 * 7) Thursday Kick Count Tab + Custom Presets & Monday Interval Custom Presets
 */
(() => {
  'use strict';

  const LOGO_URL = '/assets/install/ifirst-logo.png?v=20261211-if2';
  const ASPECT_KEY = 'ifirst_aspect_mode_v1';
  const TV_SAFE_KEY = 'ifirst_tv_safe_area_v1';
  const TV_SAFE_FACTOR = 0.93;
  const WAKE_KEY = 'ifirst_wakelock_v1';
  const BRANCH_KEY = 'ifirst_branch_v1';
  const KICK_COUNT_KEY = 'ifirst_kick_count_v1';
  const KICK_PRESETS_KEY = 'ifirst_kick_presets_v1';
  const INTERVAL_PRESETS_KEY = 'ifirst_interval_presets_v1';

  const BRANCHES = [
    { id: 'elementary', label: '초등관', connected: true },
    { id: 'toddler', label: '유아관', connected: false },
    { id: 'jumpstar', label: '점프스타', connected: false },
    { id: 'plus', label: '플러스', connected: false }
  ];
  const QUICK_KICKS = ['앞차기', '앞돌려차기', '돌려차기', '옆차기', '뒤차기', '내려차기', '나래차기', '후려차기'];

  const BUILTIN_KICK_PRESETS = [
    {
      id: 'builtin-low', name: '저학년 50회 루틴', builtin: true,
      cfg: { intervalSec: 2.5, restSec: 3, items: [{ name: '앞차기', target: 50 }, { name: '앞돌려차기', target: 50 }] }
    },
    {
      id: 'builtin-high', name: '고학년 100회 루틴', builtin: true,
      cfg: { intervalSec: 2, restSec: 3, items: [{ name: '앞차기', target: 100 }, { name: '앞돌려차기', target: 100 }, { name: '뒤차기', target: 100 }] }
    },
    {
      id: 'builtin-exam', name: '심사 대비 4종', builtin: true,
      cfg: { intervalSec: 2, restSec: 5, items: [{ name: '앞차기', target: 30 }, { name: '돌려차기', target: 30 }, { name: '옆차기', target: 30 }, { name: '뒤차기', target: 30 }] }
    }
  ];

  const BUILTIN_INTERVAL_PRESETS = [
    {
      id: 'mi-builtin-basic', name: '초등 체력 30/15×4', builtin: true,
      cfg: { prep: 5, work: 30, rest: 15, rounds: 4, title: '초등 체력 인터벌', exercises: '가볍게 제자리 걷기\n작은 스쿼트\n줄 없이 리듬 점프\n한 발 균형' }
    },
    {
      id: 'mi-builtin-high', name: '고학년 40/20×6', builtin: true,
      cfg: { prep: 5, work: 40, rest: 20, rounds: 6, title: '고학년 체력 서킷', exercises: '버피 테스트\n점핑잭\n마운틴 클라이머\n제자리 무릎 올리기\n스쿼트 점프\n플랭크 버티기' }
    },
    {
      id: 'mi-builtin-speed', name: '스피드 20/10×8', builtin: true,
      cfg: { prep: 5, work: 20, rest: 10, rounds: 8, title: '스피드 인터벌', exercises: '빠른 제자리 달리기\n사이드 스텝\n팔 벌려 뛰기\n스쿼트' }
    }
  ];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function showNoticeToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showNoticeToast._tm);
    showNoticeToast._tm = setTimeout(() => t.classList.remove('show'), 3600);
  }

  /* =========================================================
     0. 아이퍼스트 브랜딩 & 로고 강제 유지 (app.js 재렌더 대응)
     ========================================================= */
  let logoMissingWarned = false;

  function enforceTextReplacements(container) {
    if (!container) return;
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const v = node.nodeValue;
      if (!v) continue;
      let next = v;
      if (next.includes('도장 플레이룸')) next = next.replace(/도장 플레이룸/g, '아이퍼스트 플레이룸');
      if (next.includes('DOJANG PLAYROOM')) next = next.replace(/DOJANG PLAYROOM/g, 'IFIRST TAEKWONDO · PLAYROOM');
      if (next === '수업을 여는 공간') next = '아이퍼스트 태권도 수업 스튜디오';
      if (next === '오늘의 수업을 열어요') next = '아이퍼스트 오늘의 수업을 열어요';
      if (next !== v) node.nodeValue = next;
    }
  }

  function enforceBranding() {
    if (document.title && document.title.includes('도장 플레이룸')) {
      document.title = document.title.replace(/도장 플레이룸/g, '아이퍼스트 플레이룸');
    }
    const brand = document.querySelector('#app .arcade-brand');
    if (brand) {
      if (brand.getAttribute('aria-label') !== '아이퍼스트 플레이룸 홈') {
        brand.setAttribute('aria-label', '아이퍼스트 플레이룸 홈');
      }
      const pad = brand.querySelector('.brand-pad');
      if (pad && !pad.querySelector('img[data-ifirst-logo]') && !pad.querySelector('.ifirst-logo-fallback')) {
        pad.classList.add('brand-pad-logo');
        const img = document.createElement('img');
        img.dataset.ifirstLogo = '1';
        img.alt = '아이퍼스트 태권도';
        img.src = LOGO_URL;
        img.addEventListener('error', () => {
          img.remove();
          if (!pad.querySelector('.ifirst-logo-fallback')) {
            const fb = document.createElement('span');
            fb.className = 'ifirst-logo-fallback';
            fb.textContent = 'IF';
            pad.appendChild(fb);
          }
          if (!logoMissingWarned) {
            logoMissingWarned = true;
            showNoticeToast('로고 파일을 찾지 못했어요. 깃허브 assets/install/ifirst-logo.png 경로를 확인해 주세요.');
          }
        }, { once: true });
        pad.replaceChildren(img);
      }
      enforceTextReplacements(brand);
    }
    enforceTextReplacements(document.querySelector('#app .room-home'));
    enforceTextReplacements(document.getElementById('roomOverlay'));
    enforceTextReplacements(document.getElementById('settingsOverlay'));
    enforceTextReplacements(document.getElementById('installHelp'));
  }

  /* =========================================================
     0-B. 전역 화면 꺼짐 방지 (Wake Lock)
     ========================================================= */
  let wakeSentinel = null;
  let wakeRequesting = false;
  let wakeRetryTimer = null;
  let wakeWatchdogTimer = null;
  let wakeFallbackVideo = null;
  let wakeFallbackActive = false;
  const wakeSupported = () => Boolean(navigator.wakeLock && typeof navigator.wakeLock.request === 'function');

  function getWakePref() {
    try { return localStorage.getItem(WAKE_KEY) === 'off' ? 'off' : 'on'; }
    catch (_) { return 'on'; }
  }
  function setWakePref(val) {
    const next = val === 'off' ? 'off' : 'on';
    try { localStorage.setItem(WAKE_KEY, next); } catch (_) {}
    if (next === 'on') {
      acquireWakeLock();
    } else {
      releaseWakeLock();
      stopWakeFallback();
    }
    paintWakeUI();
  }
  function startWakeFallback() {
    if (wakeFallbackActive || getWakePref() !== 'on' || document.visibilityState !== 'visible') return;
    try {
      if (!wakeFallbackVideo) {
        const canvas = document.createElement('canvas');
        canvas.width = 2;
        canvas.height = 2;
        const ctx2d = canvas.getContext?.('2d');
        if (ctx2d) { ctx2d.fillStyle = '#000'; ctx2d.fillRect(0, 0, 2, 2); }
        if (typeof canvas.captureStream !== 'function') return;
        const stream = canvas.captureStream(1);
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.loop = true;
        v.setAttribute('playsinline', '');
        v.setAttribute('muted', '');
        v.setAttribute('aria-hidden', 'true');
        v.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0.001;pointer-events:none;left:-9999px;top:-9999px;';
        v.srcObject = stream;
        document.body?.appendChild(v);
        wakeFallbackVideo = v;
      }
      const p = wakeFallbackVideo.play();
      if (p && typeof p.then === 'function') {
        p.then(() => { wakeFallbackActive = true; paintWakeUI(); }).catch(() => {});
      } else {
        wakeFallbackActive = true;
        paintWakeUI();
      }
    } catch (_) {}
  }
  function stopWakeFallback() {
    wakeFallbackActive = false;
    if (wakeFallbackVideo) {
      try { wakeFallbackVideo.pause(); } catch (_) {}
    }
  }
  function scheduleWakeRetry() {
    if (wakeRetryTimer) clearTimeout(wakeRetryTimer);
    wakeRetryTimer = setTimeout(() => {
      wakeRetryTimer = null;
      if (getWakePref() === 'on' && document.visibilityState === 'visible' && !wakeSentinel) {
        acquireWakeLock();
      }
    }, 800);
  }
  async function acquireWakeLock() {
    if (getWakePref() !== 'on' || document.visibilityState !== 'visible') return;
    if (!wakeSupported()) {
      startWakeFallback();
      paintWakeUI();
      return;
    }
    if (wakeSentinel || wakeRequesting) return;
    wakeRequesting = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (getWakePref() !== 'on' || document.visibilityState !== 'visible') {
        await lock.release().catch(() => {});
        return;
      }
      wakeSentinel = lock;
      stopWakeFallback();
      lock.addEventListener('release', () => {
        if (wakeSentinel === lock) {
          wakeSentinel = null;
          paintWakeUI();
          if (getWakePref() === 'on' && document.visibilityState === 'visible') {
            scheduleWakeRetry();
          }
        }
      });
    } catch (_) {
      // Wake Lock이 일시 거절된 경우 무음 비디오 폴백 시도 및 다음 터치 시 자동 재시도합니다.
      startWakeFallback();
    } finally {
      wakeRequesting = false;
      paintWakeUI();
    }
  }
  function releaseWakeLock() {
    if (wakeRetryTimer) { clearTimeout(wakeRetryTimer); wakeRetryTimer = null; }
    const lock = wakeSentinel;
    wakeSentinel = null;
    if (lock) lock.release().catch(() => {});
  }
  function paintWakeUI() {
    const pref = getWakePref();
    const supported = wakeSupported();
    const active = Boolean(wakeSentinel || wakeFallbackActive);
    const effectiveSupported = supported || typeof HTMLCanvasElement !== 'undefined';

    const actions = document.querySelector('#app .bar-actions');
    if (actions && !actions.querySelector('#ifirstWakeBtn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'ifirstWakeBtn';
      btn.className = 'chrome-btn ifirst-wake-btn';
      btn.dataset.suppressGameSpeech = '';
      btn.innerHTML = '<span aria-hidden="true">☀</span><span data-ifirst-wake-label>화면 꺼짐 방지</span>';
      btn.addEventListener('click', () => {
        if (!effectiveSupported) {
          showNoticeToast('이 브라우저는 화면 꺼짐 방지를 지원하지 않아요. 기기 디스플레이 설정에서 화면 자동 꺼짐을 늘려 주세요.');
          return;
        }
        const next = getWakePref() === 'on' ? 'off' : 'on';
        setWakePref(next);
        showNoticeToast(next === 'on' ? '화면 꺼짐 방지가 켜졌어요.' : '화면 꺼짐 방지가 꺼졌어요.');
      });
      const fsBtn = actions.querySelector('#fullscreenBtn');
      if (fsBtn) actions.insertBefore(btn, fsBtn); else actions.appendChild(btn);
    }

    const topBtn = document.getElementById('ifirstWakeBtn');
    if (topBtn) {
      const on = pref === 'on' && effectiveSupported;
      topBtn.setAttribute('aria-pressed', String(on));
      topBtn.title = !effectiveSupported ? '화면 꺼짐 방지 미지원' : on ? (active ? '화면 꺼짐 방지 작동 중' : '화면 꺼짐 방지 켜짐') : '화면 꺼짐 방지 꺼짐';
      const lbl = topBtn.querySelector('[data-ifirst-wake-label]');
      if (lbl) lbl.textContent = !effectiveSupported ? '꺼짐방지 미지원' : on ? '화면 꺼짐 방지' : '꺼짐방지 꺼짐';
    }

    document.querySelectorAll('[data-ifirst-wake]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.ifirstWake === pref));
    });
    const out = document.getElementById('ifirstWakeStatus');
    if (out) {
      out.textContent = !effectiveSupported ? '브라우저 미지원' : pref === 'off' ? '꺼짐' : active ? '작동 중' : '켜짐 (대기)';
    }
  }
  function initWakeLock() {
    const ensureAwake = () => {
      if (getWakePref() === 'on' && document.visibilityState === 'visible' && !wakeSentinel) {
        acquireWakeLock();
      }
    };
    document.addEventListener('click', e => {
      const b = e.target?.closest?.('[data-ifirst-wake]');
      if (b) { setWakePref(b.dataset.ifirstWake); return; }
      ensureAwake();
    });
    document.addEventListener('pointerdown', ensureAwake, { passive: true });
    document.addEventListener('touchend', ensureAwake, { passive: true });
    window.addEventListener('focus', ensureAwake);
    window.addEventListener('pageshow', ensureAwake);
    document.addEventListener('resume', ensureAwake);
    document.addEventListener('fullscreenchange', ensureAwake);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (getWakePref() === 'on') acquireWakeLock();
      } else {
        releaseWakeLock();
        stopWakeFallback();
      }
      paintWakeUI();
    });
    if (!wakeWatchdogTimer) {
      wakeWatchdogTimer = setInterval(ensureAwake, 20000);
    }
    window.DojangWakeLock = {
      getPref: getWakePref,
      setPref: setWakePref,
      isActive: () => Boolean(wakeSentinel || wakeFallbackActive),
      acquire: acquireWakeLock,
      release: () => { releaseWakeLock(); stopWakeFallback(); paintWakeUI(); }
    };
    paintWakeUI();
    if (getWakePref() === 'on') acquireWakeLock();
  }

  /* =========================================================
     공용 오디오 유틸
     ========================================================= */
  let fxCtx = null;
  function audioAllowed() {
    // gamefx owns the sound state; only fall back to the toggle's aria state
    // when its settings API is unavailable, so a stale aria-pressed cannot
    // keep these effects muted after sound is turned back on.
    if (typeof window.dojangAudioSettings?.enabled === 'function') {
      return window.dojangAudioSettings.enabled();
    }
    const btn = document.getElementById('soundToggle');
    return !btn || btn.getAttribute('aria-pressed') !== 'false';
  }
  function fxGainScale() {
    const pct = Number(window.dojangAudioSettings?.get?.().effectVolume ?? 100);
    return Math.max(0, Math.min(2.4, (Number.isFinite(pct) ? pct : 100) / 100));
  }
  function getCtx() {
    try {
      if (typeof window.dojangGetSharedAudioContext === 'function') {
        const shared = window.dojangGetSharedAudioContext();
        if (shared && shared.state !== 'closed') {
          fxCtx = shared;
          return fxCtx;
        }
        // Shared context not created yet (no user activation): never create a
        // separate pre-gesture context that would stay suspended.
        return fxCtx && fxCtx.state !== 'closed' ? fxCtx : null;
      }
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!fxCtx || fxCtx.state === 'closed') fxCtx = new Ctx();
      if (fxCtx.state === 'suspended' || fxCtx.state === 'interrupted') fxCtx.resume().catch(() => {});
      return fxCtx;
    } catch (_) { return null; }
  }
  function withRunningCtx(fn) {
    const ctx = getCtx();
    if (!ctx) return;
    if (ctx.state && ctx.state !== 'running' && typeof ctx.resume === 'function') {
      ctx.resume().then(() => { try { fn(ctx); } catch (_) {} }).catch(() => {});
      return;
    }
    try { fn(ctx); } catch (_) {}
  }
  document.addEventListener('pointerdown', getCtx, { passive: true });
  document.addEventListener('touchstart', getCtx, { passive: true });
  // Definite activation gestures on Samsung Internet:
  document.addEventListener('touchend', getCtx, { passive: true });
  document.addEventListener('click', getCtx, { passive: true });

  function tone(ctx, type, freqStart, freqEnd, startAt, dur, vol) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startAt);
    if (freqEnd && freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(freqEnd, startAt + dur);
    g.gain.setValueAtTime(0.0001, startAt);
    g.gain.linearRampToValueAtTime(Math.min(0.95, vol), startAt + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(startAt); osc.stop(startAt + dur + 0.02);
  }
  function playBoostedBuzzer(ctx, freqs, dur, boost) {
    const t = ctx.currentTime + 0.005;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-14, t);
    comp.knee.setValueAtTime(6, t);
    comp.ratio.setValueAtTime(12, t);
    comp.attack.setValueAtTime(0.002, t);
    comp.release.setValueAtTime(0.08, t);
    const master = ctx.createGain();
    master.gain.setValueAtTime(boost, t);
    master.connect(comp);
    comp.connect(ctx.destination);
    freqs.forEach(([type, f0, f1, w]) => {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(w, t + 0.008);
      g.gain.setValueAtTime(w, t + Math.max(0.02, dur - 0.03));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(master);
      osc.start(t); osc.stop(t + dur + 0.03);
    });
  }
  function playKickBuzzer(force) {
    if (!force && !audioAllowed()) return;
    const scale = fxGainScale(); if (!force && scale <= 0) return;
    withRunningCtx(ctx => {
      const boost = Math.min(3.2, 2.7 * (force ? Math.max(0.7, scale) : scale));
      playBoostedBuzzer(ctx, [
        ['square', 1760, 1740, 0.95],
        ['sawtooth', 880, 870, 0.72],
        ['square', 2640, 2600, 0.55]
      ], 0.16, boost);
    });
  }
  window.playDodgeEndBuzzer = function playDodgeEndBuzzer() {
    if (!audioAllowed()) return;
    const scale = fxGainScale(); if (scale <= 0) return;
    withRunningCtx(ctx => {
      const boost = Math.min(3.4, 2.9 * scale);
      playBoostedBuzzer(ctx, [
        ['sawtooth', 784, 740, 0.95],
        ['square', 1568, 1520, 0.85],
        ['square', 2352, 2280, 0.55]
      ], 0.95, boost);
    });
  };
  function playStepCompleteChime() {
    if (!audioAllowed()) return;
    const scale = fxGainScale(); if (scale <= 0) return;
    withRunningCtx(ctx => {
      const v = 0.35 * scale, t = ctx.currentTime + 0.01;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ctx, 'triangle', f, f, t + i * 0.09, 0.24, v));
    });
  }
  function playDodgeDealSound() {
    if (!audioAllowed()) return;
    const scale = fxGainScale(); if (scale <= 0) return;
    withRunningCtx(ctx => {
      const v = 0.28 * scale, t = ctx.currentTime + 0.01;
      [0, 0.1, 0.2].forEach((offset, i) => tone(ctx, 'triangle', 360 + i * 110, 740 + i * 140, t + offset, 0.11, v));
    });
  }
  function playDodgePickSound(tier) {
    if (!audioAllowed()) return;
    const scale = fxGainScale(); if (scale <= 0) return;
    withRunningCtx(ctx => {
      const v = 0.34 * scale, t = ctx.currentTime + 0.005;
      if (tier === 'legend') {
        tone(ctx, 'sawtooth', 140, 70, t, 0.28, v * 0.85);
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(ctx, 'triangle', f, f * 1.01, t + i * 0.055, 0.32, v));
      } else if (tier === 'epic') {
        [440, 554.37, 659.25, 880].forEach((f, i) => tone(ctx, 'triangle', f, f, t + i * 0.05, 0.24, v));
      } else {
        [523.25, 659.25, 783.99].forEach((f, i) => tone(ctx, 'sine', f, f, t + i * 0.045, 0.18, v));
      }
    });
  }
  function playDodgeConfirmSound(tier) {
    if (!audioAllowed()) return;
    const scale = fxGainScale(); if (scale <= 0) return;
    withRunningCtx(ctx => {
      const v = 0.42 * scale, t = ctx.currentTime + 0.01;
      tone(ctx, 'square', 160, 58, t, 0.34, v * 0.8);
      const notes = tier === 'legend' ? [523.25, 659.25, 783.99, 1046.5, 1567.98] : [440, 554.37, 659.25, 880];
      notes.forEach((f, i) => tone(ctx, 'triangle', f, f, t + 0.05 + i * 0.075, 0.45, v));
    });
  }

  /* =========================================================
     1. 16:10 고정 비율 (1280x800) / 기기 맞춤 설정
     ========================================================= */
  const FIXED_W = 1280, FIXED_H = 720;
  function getAspectMode() {
    try { return localStorage.getItem(ASPECT_KEY) === 'responsive' ? 'responsive' : 'fixed'; }
    catch (_) { return 'fixed'; }
  }
  function setAspectMode(mode) {
    const next = mode === 'responsive' ? 'responsive' : 'fixed';
    try { localStorage.setItem(ASPECT_KEY, next); } catch (_) {}
    applyAspectMode();
    paintAspectSettings();
  }
  function getTvSafeArea() {
    try { return localStorage.getItem(TV_SAFE_KEY) !== 'off'; }
    catch (_) { return true; }
  }
  function setTvSafeArea(on) {
    try { localStorage.setItem(TV_SAFE_KEY, on ? 'on' : 'off'); } catch (_) {}
    applyAspectMode();
    paintAspectSettings();
  }
  function isPhoneJoinRoute() {
    const p = location.pathname, qs = new URLSearchParams(location.search);
    if (p === '/join' || qs.has('poomsaeJudge') || qs.has('code')) return true;
    const join = document.getElementById('joinScreen');
    return !!(join && !join.classList.contains('hidden'));
  }
  function updateViewportMeta(useFixed) {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    const desired = useFixed ? 'width=1280, viewport-fit=cover' : 'width=device-width, initial-scale=1, viewport-fit=cover';
    if (meta.getAttribute('content') !== desired) meta.setAttribute('content', desired);
  }
  function applyAspectMode() {
    const useFixed = getAspectMode() === 'fixed' && !isPhoneJoinRoute();
    document.documentElement.classList.toggle('ifirst-fixed-1610', useFixed);
    document.body.classList.toggle('ifirst-fixed-1610', useFixed);
    document.body.classList.toggle('tv-safe-on', getTvSafeArea() && !isPhoneJoinRoute());
    updateViewportMeta(useFixed);
    const scaleInput = document.getElementById('textScaleInput');
    if (scaleInput) {
      scaleInput.disabled = useFixed;
      const hint = scaleInput.closest('.settings-group')?.querySelector('p');
      if (hint) {
        if (!hint.dataset.origText) hint.dataset.origText = hint.textContent;
        const msg = useFixed
          ? '16:9 TV 고정 비율 모드에서는 글씨·화면 크기가 TV 비율(1280×720)에 맞춰 고정됩니다. 기기 맞춤 모드에서 조절할 수 있어요.'
          : hint.dataset.origText;
        if (hint.textContent !== msg) hint.textContent = msg;
      }
    }
    if (!useFixed) { document.documentElement.style.removeProperty('--ifirst-scale'); return; }
    const vv = window.visualViewport;
    const vw = Math.min(window.innerWidth || FIXED_W, (vv && vv.width > 0) ? vv.width : Infinity);
    const vh = Math.min(window.innerHeight || FIXED_H, (vv && vv.height > 0) ? vv.height : Infinity);
    // 16:9 화면(TV 직접 연결)은 잘림이 없어 꽉 채우고, 16:10 태블릿 미러링에서만 줄인다.
    const safeFactor = getTvSafeArea() && (vw / vh) < 1.75 ? TV_SAFE_FACTOR : 1;
    const scale = String(Number((Math.max(0.2, Math.min(vw / FIXED_W, vh / FIXED_H)) * safeFactor).toFixed(4)));
    if (document.documentElement.style.getPropertyValue('--ifirst-scale') !== scale) {
      document.documentElement.style.setProperty('--ifirst-scale', scale);
    }
  }
  function paintAspectSettings() {
    const mode = getAspectMode();
    document.querySelectorAll('[data-ifirst-aspect]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.ifirstAspect === mode));
    });
    const safeOn = getTvSafeArea();
    document.querySelectorAll('[data-tv-safe]').forEach(btn => {
      btn.setAttribute('aria-pressed', String((btn.dataset.tvSafe === 'on') === safeOn));
    });
    const safeStatus = document.getElementById('tvSafeStatus');
    if (safeStatus) safeStatus.textContent = safeOn ? '켜짐' : '꺼짐';
  }
  function initAspectSettings() {
    document.addEventListener('click', e => {
      const safeBtn = e.target?.closest?.('[data-tv-safe]');
      if (safeBtn) { setTvSafeArea(safeBtn.dataset.tvSafe === 'on'); return; }
      const btn = e.target?.closest?.('[data-ifirst-aspect]');
      if (!btn) return;
      setAspectMode(btn.dataset.ifirstAspect);
    });
    const refresh = () => {
      applyAspectMode();
      const activeHost = document.querySelector('[data-sf-wave1="interval"][data-dojang-focus-host="true"]');
      if (activeHost) fitIntervalStage(activeHost);
      setTimeout(() => {
        applyAspectMode();
        const h = document.querySelector('[data-sf-wave1="interval"][data-dojang-focus-host="true"]');
        if (h) fitIntervalStage(h);
      }, 140);
    };
    window.addEventListener('resize', refresh);
    window.addEventListener('orientationchange', refresh);
    document.addEventListener('fullscreenchange', refresh);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', refresh);
    paintAspectSettings();
    applyAspectMode();
  }

  /* =========================================================
     2. 4개 관 선택 (초등관 · 유아관 · 점프스타 · 플러스)
     ========================================================= */
  function getBranch() {
    try { const s = localStorage.getItem(BRANCH_KEY); return BRANCHES.some(b => b.id === s) ? s : 'elementary'; }
    catch (_) { return 'elementary'; }
  }
  function setBranch(id) {
    if (!BRANCHES.some(b => b.id === id)) return;
    try { localStorage.setItem(BRANCH_KEY, id); } catch (_) {}
    syncBranchUI();
  }
  function branchInfo(id) { return BRANCHES.find(b => b.id === id) || BRANCHES[0]; }
  function findOperationsHost() {
    const spec = document.querySelector('#app .spec-shell');
    if (spec) return { container: spec, label: '스펙쌓기' };
    const jump = document.querySelector('#app .jump-record-room');
    if (jump) return { container: jump, label: '줄넘기 기록실' };
    const opsNav = document.querySelector('#app .operations-nav');
    const actRoot = document.getElementById('activityRoot');
    if (opsNav && actRoot) {
      const txt = opsNav.querySelector('[aria-pressed="true"]')?.textContent || '';
      if (/출석|얼굴/.test(txt)) return { container: actRoot, label: txt.trim() || '출석 관리' };
    }
    return null;
  }
  function syncBranchUI() {
    const host = findOperationsHost();
    if (!host) return;
    const { container, label } = host;
    const current = branchInfo(getBranch());
    let bar = container.querySelector(':scope > .ifirst-branch-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'ifirst-branch-bar';
      bar.dataset.suppressGameSpeech = '';
      bar.innerHTML = `<div class="ifirst-branch-title"><span>관 선택</span><small>아이퍼스트 태권도</small></div><div class="ifirst-branch-buttons">${BRANCHES.map(b =>
        `<button type="button" class="ifirst-branch-btn" data-ifirst-branch="${b.id}" aria-pressed="false"><span>${b.label}</span><span class="ifirst-branch-badge ${b.connected ? '' : 'is-pending'}">${b.connected ? '연결됨' : '준비 중'}</span></button>`
      ).join('')}</div>`;
      container.prepend(bar);
    }
    bar.querySelectorAll('[data-ifirst-branch]').forEach(btn => {
      const want = String(btn.dataset.ifirstBranch === current.id);
      if (btn.getAttribute('aria-pressed') !== want) btn.setAttribute('aria-pressed', want);
    });
    let placeholder = container.querySelector(':scope > .ifirst-branch-placeholder');
    const siblings = Array.from(container.children).filter(el => el !== bar && el !== placeholder);
    if (current.connected) {
      siblings.forEach(el => el.classList.remove('ifirst-branch-hidden'));
      placeholder?.remove();
    } else {
      siblings.forEach(el => el.classList.add('ifirst-branch-hidden'));
      if (!placeholder) {
        placeholder = document.createElement('section');
        placeholder.className = 'ifirst-branch-placeholder';
        bar.after(placeholder);
      }
      if (placeholder.dataset.branchKey !== `${current.id}:${label}`) {
        placeholder.dataset.branchKey = `${current.id}:${label}`;
        placeholder.innerHTML = `<span class="ifirst-bp-tag">아이퍼스트 태권도 · ${current.label}</span><h3>${current.label} ${esc(label)} 연결 준비 중</h3><p>현재는 <strong>초등관</strong> 구글 스프레드시트만 연결되어 있어요.<br>${current.label} 스프레드시트를 연결하면 이 화면에서 바로 명단과 기록을 관리할 수 있어요.</p><button type="button" data-ifirst-branch="elementary">초등관으로 전환하기</button>`;
      }
    }
  }
  document.addEventListener('click', e => {
    const btn = e.target?.closest?.('[data-ifirst-branch]');
    if (btn) setBranch(btn.dataset.ifirstBranch);
  });

  /* =========================================================
     3. 금요일 능력 피구: 카드 디자인 · 효과음 · 등장/확정 애니메이션
     ========================================================= */
  let lastDodgeSig = '', bypassDodgeConfirm = false;
  function detectTier(el) {
    const raw = ((el.className || '') + ' ' + (el.dataset.tier || '') + ' ' + (el.dataset.rarity || '') + ' ' + (el.textContent || '')).toLowerCase();
    if (/전설|판\s*뒤집기|legend/.test(raw)) return 'legend';
    if (/에픽|전략|epic/.test(raw)) return 'epic';
    if (/레어|rare/.test(raw)) return 'rare';
    return 'common';
  }
  function findDodgeCards() {
    const direct = Array.from(document.querySelectorAll('#app .dodge-card, #app .dp-card, #app .ability-card, #app [data-dodge-card], #app [data-pick-index], #app [data-card-index], #app .dodge-pick-grid > button, #app .dodge-cards > button'))
      .filter(el => !el.closest('.dodge-editor, #settingsOverlay, #roomOverlay'));
    if (direct.length >= 2 && direct.length <= 4) return direct;
    const redrawBtn = Array.from(document.querySelectorAll('#app button')).find(b => /3가지|다시\s*뽑기/.test(b.textContent || '') && !b.closest('.dodge-editor'));
    if (!redrawBtn) return [];
    const scope = redrawBtn.closest('section, .view-panel, .activity-view, #activityRoot') || document.getElementById('app');
    for (const g of scope.querySelectorAll('div, ul, section')) {
      if (g.closest('.dodge-editor')) continue;
      const kids = Array.from(g.children).filter(c => (c.tagName === 'BUTTON' || c.getAttribute('role') === 'button') && (c.textContent || '').trim().length > 8);
      if (kids.length === 3) return kids;
    }
    return [];
  }
  function enhanceDodgeball() {
    const cards = findDodgeCards();
    if (!cards.length) { lastDodgeSig = ''; return; }
    // Printed cards own their geometry, flip/shuffle cues and selection state.
    if (cards.some(card => card.classList.contains('dp-card'))) { lastDodgeSig = ''; return; }
    const sig = cards.map(c => (c.textContent || '').trim().slice(0, 40)).join('|');
    const isFreshDeal = sig && sig !== lastDodgeSig;
    const anySelected = cards.some(c => !c.classList.contains('is-facedown') && (c.getAttribute('aria-pressed') === 'true' || c.classList.contains('selected') || c.classList.contains('is-selected') || c.classList.contains('active') || c.dataset.selected === 'true'));
    cards.forEach((card, idx) => {
      card.classList.add('ifirst-dc-card');
      card.dataset.ifirstTier = detectTier(card);
      card.style.setProperty('--dc-i', String(idx));
      const faceDown = card.classList.contains('is-facedown');
      const isSel = !faceDown && (card.getAttribute('aria-pressed') === 'true' || card.classList.contains('selected') || card.classList.contains('is-selected') || card.classList.contains('active') || card.dataset.selected === 'true');
      card.classList.toggle('ifirst-dc-selected', isSel);
      card.classList.toggle('ifirst-dc-dimmed', anySelected && !isSel && !faceDown);
      if (isFreshDeal) { card.classList.remove('ifirst-dc-deal'); void card.offsetWidth; card.classList.add('ifirst-dc-deal'); }
    });
    if (isFreshDeal) { if (lastDodgeSig !== '') { window.playGameSound?.('cardShuffle'); playDodgeDealSound(); } lastDodgeSig = sig; }
  }
  function showDodgeConfirmOverlay(card, onDone) {
    const app = document.getElementById('app') || document.body;
    app.querySelector('.ifirst-dc-overlay')?.remove();
    const tier = card.dataset.ifirstTier || detectTier(card);
    const lines = (card.innerText || card.textContent || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
    const title = lines.find(l => !/^(보통|레어|에픽|전설|재미|전략|판 뒤집기|선택 완료|✓)/.test(l)) || lines[0] || '능력 확정!';
    const desc = lines.filter(l => l !== title && !/^(보통|레어|에픽|전설|재미|전략|판 뒤집기|선택 완료|✓)/.test(l)).slice(0, 2).join(' · ');
    const overlay = document.createElement('div');
    overlay.className = 'ifirst-dc-overlay';
    overlay.innerHTML = `<div class="ifirst-dc-burst" data-tier="${tier}"><span class="ifirst-dc-burst-kicker">⚡ 능력 발동! ⚡</span><h2>${esc(title)}</h2>${desc ? `<p>${esc(desc)}</p>` : ''}<small>화면을 누르면 바로 시작해요</small></div>`;
    app.appendChild(overlay);
    playDodgeConfirmSound(tier);
    let finished = false;
    const finish = () => { if (finished) return; finished = true; clearTimeout(timer); overlay.remove(); onDone(); };
    overlay.addEventListener('click', finish, { once: true });
    const timer = setTimeout(finish, 1200);
  }
  document.addEventListener('click', e => {
    const card = e.target?.closest?.('.ifirst-dc-card');
    if (card) {
      if (card.classList.contains('dp-card')) return;
      if (card.classList.contains('is-facedown')) window.playGameSound?.('cardFlip');
      playDodgePickSound(card.dataset.ifirstTier || detectTier(card));
      return;
    }
    const btn = e.target?.closest?.('#app button');
    if (!btn || btn.closest('.dodge-editor, #settingsOverlay, #roomOverlay')) return;
    // No delayed confirmation overlay: the Dodge start handler enters prep now.
    if (btn.id === 'dodgeStartBtn' || btn.closest('.roy-friday-dodge, .dodge-match')) return;
    const txt = (btn.textContent || '').trim();
    if (/3가지|다시\s*뽑기/.test(txt) && findDodgeCards().length) {
      lastDodgeSig = 'force-deal-' + Date.now();
      window.playGameSound?.('cardShuffle');
      return;
    }
    if (!bypassDodgeConfirm && /피구\s*시작|능력\s*확정|이\s*능력으로/.test(txt)) {
      const selected = findDodgeCards().find(c => !c.classList.contains('is-facedown') && (c.classList.contains('ifirst-dc-selected') || c.getAttribute('aria-pressed') === 'true'));
      if (selected) {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        showDodgeConfirmOverlay(selected, () => { bypassDodgeConfirm = true; try { btn.click(); } finally { bypassDodgeConfirm = false; } });
      }
    }
  }, true);

  /* =========================================================
     4. 월요일 인터벌 프리셋 저장 · 불러오기
     ========================================================= */
  function loadIntervalPresets() {
    try {
      const arr = JSON.parse(localStorage.getItem(INTERVAL_PRESETS_KEY) || '[]');
      return Array.isArray(arr) ? arr.filter(p => p && p.id && p.name && p.cfg) : [];
    } catch (_) { return []; }
  }
  function saveIntervalPresets(list) {
    try { localStorage.setItem(INTERVAL_PRESETS_KEY, JSON.stringify(list)); } catch (_) {}
  }
  function applyIntervalPreset(settingsEl, cfg) {
    const map = { '#miPrep': cfg.prep, '#miWork': cfg.work, '#miRest': cfg.rest, '#miRounds': cfg.rounds, '#miTitle': cfg.title, '#miExercises': cfg.exercises };
    for (const [sel, val] of Object.entries(map)) {
      const el = settingsEl.querySelector(sel);
      if (el && val !== undefined) {
        el.value = String(val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    settingsEl.querySelector('#miApply')?.click();
  }
  function enhanceIntervalPresets() {
    const settings = document.querySelector('#app .mi-settings');
    if (!settings || settings.querySelector('.ifirst-mi-presets')) return;
    const panel = document.createElement('div');
    panel.className = 'ifirst-preset-panel ifirst-mi-presets';
    panel.dataset.suppressGameSpeech = '';
    const paint = () => {
      const customs = loadIntervalPresets();
      const all = [...BUILTIN_INTERVAL_PRESETS, ...customs];
      panel.innerHTML = `<div class="ifirst-preset-head"><h4>수업 인터벌 프리셋</h4><small>누르면 바로 적용·저장돼요</small></div>
        <div class="ifirst-preset-chips">${all.map(p => `<span class="ifirst-preset-chip">
          <button type="button" data-mi-load="${esc(p.id)}">${esc(p.name)}<small>${p.cfg.work}/${p.cfg.rest}×${p.cfg.rounds}</small></button>
          ${p.builtin ? '' : `<button type="button" class="ifirst-preset-del" data-mi-del="${esc(p.id)}" aria-label="${esc(p.name)} 삭제">×</button>`}
        </span>`).join('')}</div>
        <form class="ifirst-preset-save" data-mi-save-form>
          <input type="text" name="presetName" maxlength="24" placeholder="프리셋 이름 (예: 월요 5시부 루틴)" required>
          <button type="submit">현재 설정 저장</button>
        </form>`;
      panel.querySelectorAll('[data-mi-load]').forEach(b => b.onclick = () => {
        const found = all.find(p => p.id === b.dataset.miLoad);
        if (found) { applyIntervalPreset(settings, found.cfg); showNoticeToast(`‘${found.name}’ 인터벌을 불러왔어요.`); }
      });
      panel.querySelectorAll('[data-mi-del]').forEach(b => b.onclick = () => {
        saveIntervalPresets(loadIntervalPresets().filter(p => p.id !== b.dataset.miDel));
        paint();
      });
      panel.querySelector('[data-mi-save-form]').onsubmit = e => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get('presetName') || '').trim();
        if (!name) return;
        const cfg = {
          prep: Number(settings.querySelector('#miPrep')?.value) || 5,
          work: Number(settings.querySelector('#miWork')?.value) || 30,
          rest: Number(settings.querySelector('#miRest')?.value) || 15,
          rounds: Number(settings.querySelector('#miRounds')?.value) || 4,
          title: settings.querySelector('#miTitle')?.value || name,
          exercises: settings.querySelector('#miExercises')?.value || '가볍게 제자리 걷기'
        };
        const next = loadIntervalPresets().filter(p => p.name !== name);
        next.push({ id: 'mi-' + Date.now(), name, cfg });
        saveIntervalPresets(next);
        paint();
        showNoticeToast(`‘${name}’ 프리셋을 저장했어요.`);
      };
    };
    const anchor = settings.querySelector('.mi-presets');
    if (anchor) anchor.after(panel); else settings.appendChild(panel);
    paint();
  }

  /* =========================================================
     5. 목요일 발차기 콤보 자동 넘기기
     ========================================================= */
  const comboAuto = { enabled: false, running: false, seconds: 4, tickTimer: null, nextAt: 0 };
  function stopComboAuto(keepArmed) { clearInterval(comboAuto.tickTimer); comboAuto.tickTimer = null; comboAuto.running = false; if (!keepArmed) comboAuto.enabled = false; comboAuto.nextAt = 0; }
  function triggerComboDraw(room) {
    const liveRoom = room?.isConnected ? room : document.querySelector('#app .combo-room');
    if (!liveRoom) return false;
    const btn = liveRoom.querySelector('#drawComboSeqBtn, .sport-heading button') || Array.from(liveRoom.querySelectorAll('button')).find(b => /뽑기|새\s*콤보|다음/.test(b.textContent || '') && !b.closest('.ifirst-combo-autobar'));
    if (btn && !btn.disabled) {
      comboAuto._programmaticClick = true;
      try { btn.click(); } finally { comboAuto._programmaticClick = false; }
      window.playGameSound?.('whistle');
      enhanceComboRoom();
      return true;
    }
    return false;
  }
  function startComboAuto(room) {
    stopComboAuto(true);
    comboAuto.enabled = true;
    comboAuto.running = true;
    comboAuto.nextAt = Date.now() + comboAuto.seconds * 1000;
    comboAuto.tickTimer = setInterval(() => {
      const liveRoom = document.querySelector('#app .combo-room');
      if (!liveRoom) { stopComboAuto(); return; }
      if (document.hidden) return;
      if (!liveRoom.querySelector('.ifirst-combo-autobar')) enhanceComboRoom();
      const left = Math.max(0, comboAuto.nextAt - Date.now()), total = comboAuto.seconds * 1000;
      if (left <= 0) {
        comboAuto.nextAt = Date.now() + total;
        triggerComboDraw(liveRoom);
      }
    }, 100);
  }
  /* v36 콤보 배치: [콤보 횟수 칸][3동작 콤보 뽑기][초기화] 중앙 1줄,
     그 바로 아래 [자동 넘기기][간격]만(로딩바 없음), 발차기 카드·글자 확대.
     ifirst-upgrade.css를 건드리지 않기 위해 콤보 전용 스타일만 여기서 주입한다. */
  function ensureComboLayoutStyle() {
    if (document.getElementById('ifirst-combo-layout-style')) return;
    const style = document.createElement('style');
    style.id = 'ifirst-combo-layout-style';
    style.textContent = `
      #app .combo-room{padding-top:8px!important}
      #app .combo-room .sport-heading{flex-direction:column!important;align-items:center!important;text-align:center!important;gap:6px!important;margin-bottom:6px!important}
      #app .combo-room .sport-heading h2{margin:0!important;font-size:clamp(22px,2.4vw,30px)!important;color:#fff!important}
      #app .combo-room .combo-head-actions{display:flex!important;flex-wrap:wrap!important;align-items:center!important;justify-content:center!important;gap:10px!important;width:100%!important}
      #app .combo-room .combo-total-pill{min-height:48px!important;padding:6px 16px!important}
      #app .combo-room .combo-total-pill b{font-size:21px!important}
      #app .combo-room #drawComboSeqBtn{min-height:52px!important;padding:8px 26px!important;font-size:22px!important;font-weight:950!important;border-radius:14px!important}
      #app .combo-room #resetComboSeqBtn{min-height:52px!important;padding:8px 18px!important;font-size:18px!important;font-weight:900!important;border-radius:14px!important}
      #app .combo-room .ifirst-combo-autobar{display:flex!important;flex-wrap:wrap!important;align-items:center!important;justify-content:center!important;gap:10px 14px!important;margin:0 auto 8px!important;padding:6px 14px!important;width:fit-content!important;max-width:100%!important}
      #app .combo-room .ifirst-combo-autobar button{min-height:42px!important;padding:6px 16px!important;font-size:16px!important;font-weight:900!important;border-radius:11px!important}
      #app .combo-room .ifirst-combo-autobar select{min-height:42px!important;padding:6px 12px!important;font-size:16px!important;font-weight:850!important;border-radius:11px!important}
      #app .combo-room .ifirst-combo-meter,#app .combo-room .ifirst-combo-track{display:none!important}
      #app .combo-room .combo-cards{display:flex!important;flex-wrap:nowrap!important;align-items:stretch!important;justify-content:center!important;gap:12px!important;margin:6px 0 8px!important;padding:10px 6px!important;min-height:clamp(220px,36dvh,360px)!important;max-width:100%!important;overflow:hidden!important}
      #app .combo-room .combo-arcade-card{flex:1 1 0!important;min-width:0!important;max-width:380px!important;min-height:clamp(200px,32dvh,320px)!important;padding:24px 16px!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:12px!important;overflow:hidden!important}
      #app .combo-room .combo-step-badge{font-size:15px!important;padding:5px 14px!important;margin-bottom:0!important;flex:none!important}
      #app .combo-room .combo-arcade-card h3{margin:0!important;max-width:100%!important;font-size:clamp(24px,3.1vw,46px)!important;line-height:1.22!important;word-break:keep-all!important;overflow-wrap:anywhere!important;text-align:center!important}
      #app .combo-room .combo-arrow{align-self:center!important;font-size:32px!important;flex:none!important}
      #app .combo-room .combo-empty-hint{font-size:clamp(20px,2.4vw,28px)!important;font-weight:850!important;text-align:center!important;align-self:center!important;word-break:keep-all!important}
      @media(max-width:720px){#app .combo-room .combo-cards{flex-wrap:wrap!important}#app .combo-room .combo-arcade-card{flex:1 1 180px!important;min-height:160px!important;padding:18px 12px!important}#app .combo-room #drawComboSeqBtn{font-size:19px!important;padding:8px 18px!important}}
    `;
    document.head.appendChild(style);
  }
  function enhanceComboRoom() {
    const room = document.querySelector('#app .combo-room');
    if (!room) { if (comboAuto.enabled) stopComboAuto(); return; }
    ensureComboLayoutStyle();
    /* 중앙 1줄 순서 고정: 콤보 횟수 칸 · 뽑기 · 초기화(뽑기 바로 옆) */
    const header = room.querySelector('.sport-heading');
    const actions = room.querySelector('.combo-head-actions');
    const drawBtn = room.querySelector('#drawComboSeqBtn');
    const resetBtn = room.querySelector('#resetComboSeqBtn');
    if (actions && drawBtn && resetBtn) {
      let pill = actions.querySelector('.combo-total-pill');
      if (!pill) {
        pill = document.createElement('span');
        pill.className = 'combo-total-pill ifirst-combo-count-pill';
        pill.innerHTML = '<b>🔥 0 COMBO</b><small>🟢 WARM-UP COMBO</small>';
      }
      const desired = [pill, drawBtn, resetBtn];
      const current = Array.from(actions.children);
      if (current.length !== desired.length || desired.some((el, i) => current[i] !== el)) {
        desired.forEach(el => actions.appendChild(el));
      }
    }
    let bar = room.querySelector('.ifirst-combo-autobar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'ifirst-combo-autobar';
      bar.dataset.suppressGameSpeech = '';
      bar.innerHTML = `<button type="button" data-kc-auto-toggle aria-pressed="${comboAuto.enabled}">${comboAuto.enabled ? '자동 넘기기: 켜짐' : '자동 넘기기: 꺼짐'}</button><label style="display:inline-flex;align-items:center;gap:8px;font-size:16px;font-weight:850">간격<select data-kc-auto-sec>${[2, 3, 4, 5, 6, 8, 10].map(s => `<option value="${s}" ${s === comboAuto.seconds ? 'selected' : ''}>${s}초</option>`).join('')}</select></label>`;
      const toggleBtn = bar.querySelector('[data-kc-auto-toggle]'), secSel = bar.querySelector('[data-kc-auto-sec]');
      toggleBtn.addEventListener('click', () => {
        if (comboAuto.enabled) {
          stopComboAuto(); toggleBtn.setAttribute('aria-pressed', 'false'); toggleBtn.textContent = '자동 넘기기: 꺼짐';
        } else { comboAuto.enabled = true; toggleBtn.setAttribute('aria-pressed', 'true'); toggleBtn.textContent = '자동 넘기기: 켜짐'; }
      });
      secSel.addEventListener('change', () => { comboAuto.seconds = Number(secSel.value) || 4; if (comboAuto.running) startComboAuto(room); });
    }
    bar.querySelector('.ifirst-combo-meter')?.remove();
    /* 자동 넘기기·간격 칸은 뽑기 버튼 바로 아래(헤더 다음)에 둔다 */
    if (header && header.nextElementSibling !== bar) header.after(bar);
    else if (!header && !bar.parentNode) room.appendChild(bar);
  }
  document.addEventListener('click', e => {
    if (!e.isTrusted || comboAuto._programmaticClick) return;
    if (e.target?.closest?.('#resetComboSeqBtn')) { stopComboAuto(true); return; }
    const drawBtn = e.target?.closest?.('#drawComboSeqBtn');
    if (!drawBtn) return;
    window.playGameSound?.('whistle');
    const inFocus = drawBtn.closest('.combo-room')?.getAttribute('data-dojang-focus-host') === 'true';
    if (inFocus && comboAuto.enabled) startComboAuto(drawBtn.closest('.combo-room'));
  });

  /* =========================================================
     6. 목요일 「발차기 카운트」 탭 + 프리셋 저장·불러오기
     ========================================================= */
  function cloneKickCfg(cfg) {
    return {
      intervalSec: Math.max(0.5, Math.min(10, Number(cfg.intervalSec) || 2)),
      restSec: [0, 3, 5, 10].includes(Number(cfg.restSec)) ? Number(cfg.restSec) : 3,
      items: (cfg.items || []).map(it => ({ name: String(it.name || '앞차기').slice(0, 30), target: Math.max(1, Math.min(999, Math.round(Number(it.target) || 100))) }))
    };
  }
  function loadKickCountConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(KICK_COUNT_KEY) || 'null');
      if (saved && Array.isArray(saved.items) && saved.items.length) return cloneKickCfg(saved);
    } catch (_) {}
    return cloneKickCfg(BUILTIN_KICK_PRESETS[1].cfg);
  }
  function saveKickCountConfig(cfg) { try { localStorage.setItem(KICK_COUNT_KEY, JSON.stringify(cfg)); } catch (_) {} }
  function loadKickPresets() {
    try {
      const arr = JSON.parse(localStorage.getItem(KICK_PRESETS_KEY) || '[]');
      return Array.isArray(arr) ? arr.filter(p => p && p.id && p.name && p.cfg?.items?.length) : [];
    } catch (_) { return []; }
  }
  function saveKickPresets(list) { try { localStorage.setItem(KICK_PRESETS_KEY, JSON.stringify(list)); } catch (_) {} }

  const kc = { open: false, cfg: loadKickCountConfig(), index: 0, count: 0, status: 'idle', timer: null, beatTimer: null, cancelPrep: null, prepToken: 0, restLeft: 0, deadline: 0, remainingMs: null, pausedPhase: null, host: null };
  function stopKickCountTimers() { kc.prepToken++; clearTimeout(kc.timer); kc.timer = null; clearTimeout(kc.beatTimer); kc.beatTimer = null; if (typeof kc.cancelPrep === 'function') kc.cancelPrep(); kc.cancelPrep = null; }
  function pauseKickCount() {
    if (kc.status === 'running' || kc.status === 'resting') { kc.pausedPhase = kc.status; kc.remainingMs = Math.max(0, kc.deadline - performance.now()); }
    stopKickCountTimers(); kc.status = 'paused'; window.clockAudio?.stop?.(); paintKickCountStage();
  }
  function closeKickCountPanel() {
    if (kc.status === 'running' || kc.status === 'resting') pauseKickCount();
    stopKickCountTimers(); kc.open = false;
    if (kc.status === 'running' || kc.status === 'preparing' || kc.status === 'resting') kc.status = 'paused';
    kc.host?.remove(); kc.host = null;
  }
  function paintKickCountStage() {
    const root = kc.host; if (!root || !root.isConnected) return;
    const item = kc.cfg.items[kc.index] || { name: '발차기를 추가해 주세요', target: 0 };
    const nextItem = kc.cfg.items[kc.index + 1];
    root.querySelector('[data-kc-order]').textContent = kc.cfg.items.length ? `${kc.index + 1} / ${kc.cfg.items.length} 종목` : '종목 없음';
    root.querySelector('[data-kc-next]').textContent = nextItem ? `다음: ${nextItem.name} (${nextItem.target}회)` : '마지막 종목';
    root.querySelector('[data-kc-name]').textContent = item.name;
    root.querySelector('[data-kc-count]').textContent = String(kc.count);
    root.querySelector('[data-kc-target]').textContent = `/ ${item.target}회`;
    root.querySelector('[data-kc-bar]').style.width = `${item.target > 0 ? Math.min(100, (kc.count / item.target) * 100) : 0}%`;
    let phase = `삐! 신호음에 맞춰 힘차게 발차기! (${kc.cfg.intervalSec.toFixed(1)}초 간격)`;
    if (kc.status === 'preparing') phase = '준비 음성이 끝난 뒤 2초 후 신호음과 함께 시작해요.';
    else if (kc.status === 'running') phase = `신호음 진행 중 · ${kc.cfg.intervalSec.toFixed(1)}초마다 삐!`;
    else if (kc.status === 'resting') phase = `종목 완료! ${kc.restLeft}초 뒤 다음 발차기 시작`;
    else if (kc.status === 'paused') phase = '일시정지 중이에요. 계속하기를 누르면 이어서 카운트해요.';
    else if (kc.status === 'finished') phase = '🎉 모든 발차기 목표를 완료했어요!';
    const pct = item && item.target > 0 ? Math.min(100, Math.round((kc.count / item.target) * 100)) : 0;
    const stageBox = root.querySelector('.ifirst-kc-stage');
    if (stageBox) {
      stageBox.dataset.kcHeat = pct >= 100 ? '4' : pct >= 80 ? '3' : pct >= 50 ? '2' : '1';
    }
    const tierEl = root.querySelector('[data-kc-tier-badge]');
    if (tierEl) {
      tierEl.textContent = pct >= 100 ? '🏆 목표 달성!' : pct >= 80 ? `⚡ 라스트 스퍼트! (${pct}%)` : pct >= 50 ? `🔥 절반 돌파! (${pct}%)` : `🟢 게이지 충전 중 (${pct}%)`;
    }
    const cntEl = root.querySelector('[data-kc-count]');
    if (cntEl) {
      cntEl.classList.remove('is-kc-pop');
      void cntEl.offsetWidth;
      cntEl.classList.add('is-kc-pop');
    }
    root.querySelector('[data-kc-phase]').textContent = phase;
    root.querySelector('[data-kc-toggle]').textContent = kc.status === 'running' || kc.status === 'resting' || kc.status === 'preparing' ? '일시정지' : kc.status === 'paused' ? '계속하기' : kc.status === 'finished' ? '다시 시작' : '시작';
    const skipBtn = root.querySelector('[data-kc-skip]');
    if (skipBtn) skipBtn.disabled = kc.index + 1 >= kc.cfg.items.length;
    root.querySelectorAll('.ifirst-kc-item').forEach((el, i) => el.classList.toggle('is-active', i === kc.index));
  }
  function flashKickBeat() {
    const stage = kc.host?.querySelector('.ifirst-kc-stage'); if (!stage) return;
    stage.classList.add('is-beat'); clearTimeout(kc.beatTimer); kc.beatTimer = setTimeout(() => stage.classList.remove('is-beat'), 180);
  }
  function scheduleKickBeat() { kc.timer = setTimeout(doKickBeat, Math.max(0, kc.deadline - performance.now())); }
  function kickRestTick() {
    if (!kc.open || !kc.host?.isConnected || kc.status !== 'resting') { stopKickCountTimers(); return; }
    kc.restLeft = Math.ceil(Math.max(0, kc.deadline - performance.now()) / 1000);
    if (kc.restLeft <= 0) { kc.index += 1; kc.count = 0; kc.status = 'running'; kc.deadline = performance.now(); doKickBeat(); }
    else { paintKickCountStage(); kc.timer = setTimeout(kickRestTick, Math.min(100, kc.deadline - performance.now())); }
  }
  function completeKickStep(autoContinue) {
    stopKickCountTimers();
    playStepCompleteChime();
    window.playGameSound?.('rouletteWin');
    window.triggerGameFx?.('confetti', kc.host?.querySelector('.ifirst-kc-stage'));
    if (kc.index + 1 < kc.cfg.items.length) {
      if (!autoContinue) {
        kc.index += 1; kc.count = 0;
        if (kc.status === 'running' || kc.status === 'resting') kc.status = 'paused';
        kc.pausedPhase = 'running'; kc.remainingMs = kc.cfg.intervalSec * 1000;
        paintKickCountStage();
        return;
      }
      if (kc.cfg.restSec > 0) {
        kc.status = 'resting'; kc.deadline = performance.now() + kc.cfg.restSec * 1000; kickRestTick();
      } else { kc.index += 1; kc.count = 0; kc.deadline = performance.now() + kc.cfg.intervalSec * 1000; paintKickCountStage(); scheduleKickBeat(); }
    } else {
      kc.status = 'finished'; window.clockAudio?.end?.('발차기 완료!'); paintKickCountStage();
    }
  }
  function doKickBeat() {
    if (!kc.open || !kc.host?.isConnected || kc.status !== 'running') { stopKickCountTimers(); return; }
    const item = kc.cfg.items[kc.index]; if (!item) { kc.status = 'finished'; paintKickCountStage(); return; }
    kc.count += 1;
    const halfMark = Math.ceil(item.target / 2);
    if (kc.count === halfMark && item.target >= 10) {
      window.playGameSound?.('levelUp');
      window.triggerGameFx?.('levelup', kc.host?.querySelector('.ifirst-kc-stage'), { label: '🔥 절반 돌파!', color: '#f97316' });
    } else {
      playKickBuzzer(false);
    }
    flashKickBeat(); paintKickCountStage();
    if (kc.count >= item.target) { completeKickStep(true); return; }
    kc.deadline += kc.cfg.intervalSec * 1000;
    if (kc.deadline <= performance.now()) kc.deadline = performance.now() + kc.cfg.intervalSec * 1000;
    scheduleKickBeat();
  }
  function startKickCount() {
    if (!kc.cfg.items.length || !kc.open || !kc.host?.isConnected) return;
    stopKickCountTimers();
    const resuming = kc.status === 'paused' && kc.remainingMs != null;
    if (kc.status === 'finished') { kc.index = 0; kc.count = 0; }
    kc.status = resuming ? kc.pausedPhase || 'running' : 'preparing';
    kc.deadline = performance.now() + (resuming ? kc.remainingMs : 0);
    paintKickCountStage();
    if (resuming) {
      window.clockAudio?.resume?.(null);
      if (kc.status === 'resting') kickRestTick(); else scheduleKickBeat();
      return;
    }
    const token = kc.prepToken;
    const begin = () => {
      if (!kc.open || !kc.host?.isConnected || kc.status !== 'preparing' || token !== kc.prepToken) return;
      kc.cancelPrep = null; kc.status = 'running'; kc.deadline = performance.now();
      paintKickCountStage(); doKickBeat();
    };
    const onPhase = () => { if (kc.open && kc.status === 'preparing' && token === kc.prepToken) paintKickCountStage(); };
    try {
      if (typeof window.clockAudio?.prepare === 'function') {
        kc.cancelPrep = window.clockAudio.prepare(null, {gapMs:2000,startText:'',startSound:'',onPhase,onStart:begin});
      } else {
        const timer = setTimeout(begin, 3000);
        kc.cancelPrep = () => clearTimeout(timer);
      }
    } catch {
      const timer = setTimeout(begin, 3000);
      kc.cancelPrep = () => clearTimeout(timer);
    }
  }
  // v55: 발차기 카운트 큰화면 배경 삭제(초록 열기 단계 포함, 원칙: 큰화면 배경 없음)
  function ensureKickCountBigScreenStyle() {
    if (document.getElementById('ifirst-kc-v55-style')) return;
    const style = document.createElement('style');
    style.id = 'ifirst-kc-v55-style';
    style.textContent = [
      'body.dojang-focus-mode #app[data-context] .ifirst-kc-room[data-sf-thu="kickcount"][data-dojang-focus-host="true"]{background:#0d111d!important;border:0!important;box-shadow:none!important}',
      'body.dojang-focus-mode #app[data-context] [data-sf-thu="kickcount"][data-dojang-focus-host="true"] .ifirst-kc-stage{background:none!important;border:0!important;box-shadow:none!important}'
    ].join('\n');
    document.head.appendChild(style);
  }
  function renderKickCountPanel(tabsBar) {
    ensureKickCountBigScreenStyle();
    closeKickCountPanel();
    kc.open = true;
    Array.from(tabsBar.parentElement.children).forEach(el => {
      if (el !== tabsBar && !el.matches('header.reference-day-banner, .reference-day-banner, .program-header-wrap')) {
        el.classList.add('ifirst-branch-hidden');
      }
    });
    const panel = document.createElement('section');
    panel.className = 'ifirst-kc-room';
    panel.dataset.suppressGameSpeech = '';
    kc.host = panel;

    const rebuild = () => {
      const prevWinX = window.scrollX, prevWinY = window.scrollY;
      const mainEl = document.getElementById('main');
      const prevMainTop = mainEl ? mainEl.scrollTop : 0;
      const prevListTop = panel.querySelector('.ifirst-kc-list')?.scrollTop || 0;
      const allPresets = [...BUILTIN_KICK_PRESETS, ...loadKickPresets()];
      panel.innerHTML = `
        <div class="ifirst-kc-stage">
          <div class="ifirst-kc-top"><span data-kc-order></span><span class="ifirst-kc-tier-badge" data-kc-tier-badge>🟢 스타트!</span><span data-kc-next></span></div>
          <h2 class="ifirst-kc-name" data-kc-name></h2>
          <div class="ifirst-kc-counter"><strong data-kc-count>0</strong><span data-kc-target>/ 100회</span></div>
          <div class="ifirst-kc-progress"><i data-kc-bar></i></div>
          <p class="ifirst-kc-phase" data-kc-phase></p>
          <div class="ifirst-kc-actions">
            <button type="button" class="ifirst-kc-primary" data-kc-toggle>준비하고 시작</button>
            <button type="button" data-kc-plus>+1 수동</button>
            <button type="button" data-kc-skip>다음 발차기</button>
            <button type="button" data-kc-reset>처음부터</button>
          </div>
        </div>
        <div class="ifirst-preset-panel">
          <div class="ifirst-preset-head"><h4>발차기 루틴 프리셋</h4><small>자주 쓰는 발차기 구성을 저장하고 바로 불러와요</small></div>
          <div class="ifirst-preset-chips">${allPresets.map(p => `<span class="ifirst-preset-chip">
            <button type="button" data-kc-preset-load="${esc(p.id)}">${esc(p.name)}<small>${p.cfg.items.length}종 · ${p.cfg.intervalSec}초</small></button>
            ${p.builtin ? '' : `<button type="button" class="ifirst-preset-del" data-kc-preset-del="${esc(p.id)}" aria-label="${esc(p.name)} 삭제">×</button>`}
          </span>`).join('')}</div>
          <form class="ifirst-preset-save" data-kc-preset-save>
            <input type="text" name="presetName" maxlength="24" placeholder="프리셋 이름 (예: 목요 4시부 발차기)" required>
            <button type="submit">현재 설정 프리셋 저장</button>
          </form>
        </div>
        <div class="ifirst-kc-config">
          <div class="ifirst-kc-box">
            <h3>신호음(부저) 설정</h3>
            <div class="ifirst-kc-interval-row">
              <button type="button" data-kc-step="-0.5">−0.5초</button>
              <input type="number" data-kc-interval min="0.5" max="10" step="0.5" value="${kc.cfg.intervalSec.toFixed(1)}">
              <span>초 간격</span>
              <button type="button" data-kc-step="0.5">+0.5초</button>
            </div>
            <div class="ifirst-kc-presets">${[1, 1.5, 2, 3, 4, 5].map(v => `<button type="button" data-kc-preset="${v}" aria-pressed="${kc.cfg.intervalSec === v}">${v}초</button>`).join('')}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px">
              <label style="display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:750">종목 전환 휴식
                <select data-kc-rest>${[0, 3, 5, 10].map(s => `<option value="${s}" ${kc.cfg.restSec === s ? 'selected' : ''}>${s === 0 ? '바로 전환' : s + '초 휴식'}</option>`).join('')}</select>
              </label>
              <button type="button" data-kc-test-buzz>🔊 신호음 테스트</button>
            </div>
          </div>
          <div class="ifirst-kc-box">
            <h3>발차기 종목 추가 · 순서</h3>
            <form class="ifirst-kc-add-form" data-kc-add-form>
              <input type="text" name="kickName" maxlength="30" placeholder="발차기 이름 (예: 앞차기)" required>
              <input type="number" name="kickTarget" min="1" max="999" value="100" required>
              <button type="submit" class="primary">+ 발차기 추가</button>
            </form>
            <div class="ifirst-kc-quick-kicks">${QUICK_KICKS.map(k => `<button type="button" data-kc-quick="${k}">+ ${k}</button>`).join('')}</div>
            <ul class="ifirst-kc-list">${kc.cfg.items.map((it, idx) => `<li class="ifirst-kc-item" data-kc-idx="${idx}">
              <b>${idx + 1}. ${esc(it.name)}</b>
              <input type="number" min="1" max="999" value="${it.target}" data-kc-edit-target="${idx}" aria-label="${esc(it.name)} 목표 횟수">
              <span>회</span>
              <button type="button" data-kc-move="-1" data-kc-i="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" data-kc-move="1" data-kc-i="${idx}" ${idx === kc.cfg.items.length - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" data-kc-del="${idx}" ${kc.cfg.items.length <= 1 ? 'disabled' : ''}>×</button>
            </li>`).join('')}</ul>
          </div>
        </div>`;

      panel.querySelector('[data-kc-toggle]').onclick = () => {
        if (kc.status === 'running' || kc.status === 'resting') pauseKickCount();
        else if (kc.status === 'preparing') { stopKickCountTimers(); kc.status = 'idle'; paintKickCountStage(); }
        else startKickCount();
      };
      panel.querySelector('[data-kc-plus]').onclick = () => {
        const item = kc.cfg.items[kc.index]; if (!item) return;
        if (kc.status === 'finished') { kc.index = 0; kc.count = 0; kc.status = 'idle'; }
        const activeItem = kc.cfg.items[kc.index]; if (!activeItem) return;
        kc.count = Math.min(activeItem.target, kc.count + 1);
        playKickBuzzer(false); flashKickBeat(); paintKickCountStage();
        if (kc.count >= activeItem.target) completeKickStep(kc.status === 'running');
      };
      panel.querySelector('[data-kc-skip]').onclick = () => {
        if (kc.index + 1 >= kc.cfg.items.length) return;
        stopKickCountTimers(); kc.index += 1; kc.count = 0; if (kc.status !== 'idle') kc.status = 'paused'; paintKickCountStage();
      };
      panel.querySelector('[data-kc-reset]').onclick = () => { stopKickCountTimers(); kc.index = 0; kc.count = 0; kc.status = 'idle'; paintKickCountStage(); };
      panel.querySelector('[data-kc-test-buzz]').onclick = () => playKickBuzzer(true);

      panel.querySelectorAll('[data-kc-preset-load]').forEach(b => b.onclick = () => {
        const found = allPresets.find(p => p.id === b.dataset.kcPresetLoad); if (!found) return;
        stopKickCountTimers(); kc.cfg = cloneKickCfg(found.cfg); kc.index = 0; kc.count = 0; kc.status = 'idle';
        saveKickCountConfig(kc.cfg); rebuild(); showNoticeToast(`‘${found.name}’ 루틴을 불러왔어요.`);
      });
      panel.querySelectorAll('[data-kc-preset-del]').forEach(b => b.onclick = () => {
        saveKickPresets(loadKickPresets().filter(p => p.id !== b.dataset.kcPresetDel)); rebuild();
      });
      panel.querySelector('[data-kc-preset-save]').onsubmit = e => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get('presetName') || '').trim();
        if (!name || !kc.cfg.items.length) return;
        const next = loadKickPresets().filter(p => p.name !== name);
        next.push({ id: 'kc-' + Date.now(), name, cfg: cloneKickCfg(kc.cfg) });
        saveKickPresets(next); rebuild(); showNoticeToast(`‘${name}’ 프리셋을 저장했어요.`);
      };

      const applyInterval = val => { kc.cfg.intervalSec = Math.max(0.5, Math.min(10, Math.round(Number(val) * 2) / 2 || 2)); saveKickCountConfig(kc.cfg); rebuild(); };
      panel.querySelector('[data-kc-interval]').onchange = e => applyInterval(e.target.value);
      panel.querySelectorAll('[data-kc-step]').forEach(b => b.onclick = () => applyInterval(kc.cfg.intervalSec + Number(b.dataset.kcStep)));
      panel.querySelectorAll('[data-kc-preset]').forEach(b => b.onclick = () => applyInterval(b.dataset.kcPreset));
      panel.querySelector('[data-kc-rest]').onchange = e => { kc.cfg.restSec = Number(e.target.value) || 0; saveKickCountConfig(kc.cfg); };
      panel.querySelector('[data-kc-add-form]').onsubmit = e => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget), name = String(fd.get('kickName') || '').trim();
        const target = Math.max(1, Math.min(999, Math.round(Number(fd.get('kickTarget')) || 100)));
        if (!name) return;
        kc.cfg.items.push({ name, target }); saveKickCountConfig(kc.cfg); rebuild();
      };
      panel.querySelectorAll('[data-kc-quick]').forEach(b => b.onclick = () => { const inp = panel.querySelector('[name="kickName"]'); if (inp) { inp.value = b.dataset.kcQuick; try { inp.focus({ preventScroll: true }); } catch { inp.focus(); } } });
      panel.querySelectorAll('[data-kc-edit-target]').forEach(inp => inp.onchange = e => {
        kc.cfg.items[Number(inp.dataset.kcEditTarget)].target = Math.max(1, Math.min(999, Math.round(Number(e.target.value) || 100)));
        saveKickCountConfig(kc.cfg); paintKickCountStage();
      });
      panel.querySelectorAll('[data-kc-move]').forEach(b => b.onclick = () => {
        const i = Number(b.dataset.kcI), j = i + Number(b.dataset.kcMove);
        if (j < 0 || j >= kc.cfg.items.length) return;
        if (kc.status === 'running' || kc.status === 'preparing' || kc.status === 'resting') { stopKickCountTimers(); kc.status = 'paused'; }
        [kc.cfg.items[i], kc.cfg.items[j]] = [kc.cfg.items[j], kc.cfg.items[i]];
        if (kc.index === i) kc.index = j; else if (kc.index === j) kc.index = i;
        saveKickCountConfig(kc.cfg); rebuild();
      });
      panel.querySelectorAll('[data-kc-del]').forEach(b => b.onclick = () => {
        if (kc.cfg.items.length <= 1) return;
        const delIdx = Number(b.dataset.kcDel);
        if (kc.status === 'running' || kc.status === 'preparing' || kc.status === 'resting') { stopKickCountTimers(); kc.status = 'paused'; }
        kc.cfg.items.splice(delIdx, 1);
        if (delIdx < kc.index) kc.index -= 1;
        else if (delIdx === kc.index) { kc.index = Math.min(kc.index, kc.cfg.items.length - 1); kc.count = 0; }
        saveKickCountConfig(kc.cfg); rebuild();
      });
      paintKickCountStage();
      const newList = panel.querySelector('.ifirst-kc-list');
      if (newList) newList.scrollTop = prevListTop;
      if (mainEl && Math.abs(mainEl.scrollTop - prevMainTop) > 1) mainEl.scrollTop = prevMainTop;
      if (Math.abs(window.scrollY - prevWinY) > 1) window.scrollTo(prevWinX, prevWinY);
      requestAnimationFrame(() => {
        if (mainEl && Math.abs(mainEl.scrollTop - prevMainTop) > 1) mainEl.scrollTop = prevMainTop;
        if (Math.abs(window.scrollY - prevWinY) > 1) window.scrollTo(prevWinX, prevWinY);
      });
    };
    tabsBar.after(panel);
    rebuild();
  }
  function enhanceThursdayTabs() {
    // v45 허브 개편: 목요일 탭 줄(.sparring-tabs)은 subbar로 대체됐다.
    // 발차기 카운트 버튼은 subbar 전환 pills 끝에 붙이고, 패널은 subbar 아래에 연다.
    const subbar = document.querySelector('#app [data-weekday-subbar="목요일"]');
    const pills = subbar?.querySelector('.weekday-switch-pills');
    if (!subbar || !pills) { if (kc.open) closeKickCountPanel(); return; }
    if (kc.open && kc.host && !kc.host.isConnected) closeKickCountPanel();
    if (pills.querySelector('[data-ifirst-kick-count-tab]')) return;
    const existing = pills.querySelector('[data-weekday-switch="kickcount"]');
    if (existing) {
      existing.dataset.ifirstKickCountTab = '1';
      existing.addEventListener('click', () => {
        pills.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === existing)));
        renderKickCountPanel(subbar);
      });
      subbar.addEventListener('click', e => {
        const other = e.target?.closest?.('button');
        if (!other || other === existing) return;
        existing.setAttribute('aria-pressed', 'false');
        if (kc.open) { closeKickCountPanel(); Array.from(subbar.parentElement.children).forEach(el => el.classList.remove('ifirst-branch-hidden')); }
      }, true);
      return;
    }
    const btn = document.createElement('button');
    btn.type = 'button'; btn.dataset.ifirstKickCountTab = '1'; btn.setAttribute('aria-pressed', 'false');
    btn.style.setProperty('--tab', '#ff9158'); btn.textContent = '발차기 카운트';
    pills.appendChild(btn);
    btn.addEventListener('click', () => {
      pills.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      renderKickCountPanel(subbar);
    });
    subbar.addEventListener('click', e => {
      const other = e.target?.closest?.('button');
      if (!other || other === btn) return;
      btn.setAttribute('aria-pressed', 'false');
      if (kc.open) { closeKickCountPanel(); Array.from(subbar.parentElement.children).forEach(el => el.classList.remove('ifirst-branch-hidden')); }
    }, true);
  }

  /* =========================================================
     7. 몸으로 말해요 방식 — 5단계 흐름(설정 → 화면 전환 → 큰화면 시작 → 3층 진행 → 결과)
     ========================================================= */
  const focusState = { selector: '', missingTimer: null };
  let cleaningFocusHost = false;

  const WAVE1_TARGETS = [
    ['interval', '#app .mi-clock', '.mi-settings'],
    ['shuttle', '#app .ms-shuttle', '.ms-settings'],
    ['wheel', '#app .mw-root', '.mw-controls'],
    ['games', '#app .mg-root', '.mg-settings'],
    ['dice', '#app .mdice-layout', '.mdice-console'],
    ['timer', '#app .reference-timer', '.rt-settings'],
    ['stopwatch', '#app .ts-root', '.ts-panel'],
    ['random', '#app .reference-random', '.random-settings']
  ];

  function setTextSafe(el, next) {
    if (el && el.textContent !== next) el.textContent = next;
  }
  function setClassSafe(el, cls, active) {
    if (el && el.classList.contains(cls) !== Boolean(active)) el.classList.toggle(cls, Boolean(active));
  }
  function fitIntervalStage(host) {
    if (!host || host.getAttribute('data-sf-wave1') !== 'interval') return;
    if (!document.body.classList.contains('dojang-focus-mode')) return;
    const stage = host.querySelector('.mi-stage.mi-is-active');
    const clock = stage?.querySelector('#miClock');
    if (!stage || !clock) return;
    const ex = stage.querySelector('#miExercise');
    const availH = stage.clientHeight;
    const availW = stage.clientWidth;
    if (availH < 120 || availW < 160) return;
    const exLen = (ex?.textContent || '').trim().length;
    const clockLen = (clock.textContent || '').trim().length;
    const isFixed = document.body.classList.contains('ifirst-fixed-1610') ? '1' : '0';
    const key = `${availW}x${availH}|${exLen}|${clockLen}|${isFixed}`;
    if (stage.dataset.ifirstFitKey === key) return;
    stage.dataset.ifirstFitKey = key;
    clock.style.removeProperty('font-size');
    if (ex) ex.style.removeProperty('font-size');

    const measure = () => {
      const sc = getComputedStyle(stage);
      const padY = (parseFloat(sc.paddingTop) || 0) + (parseFloat(sc.paddingBottom) || 0);
      const gap = parseFloat(sc.rowGap || sc.gap) || 0;
      let visibleCount = 0;
      let fixedH = padY;
      let heroH = 0;
      for (const child of stage.children) {
        const cs = getComputedStyle(child);
        if (cs.display === 'none' || child.offsetHeight <= 0) continue;
        visibleCount += 1;
        const h = child.offsetHeight + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
        if (child === clock || child === ex) heroH += h;
        else fixedH += h;
      }
      if (visibleCount > 1) fixedH += gap * (visibleCount - 1);
      return { totalH: fixedH + heroH, fixedH, heroH, clockW: clock.scrollWidth, exW: ex ? ex.scrollWidth : 0 };
    };

    for (let pass = 0; pass < 2; pass++) {
      const m = measure();
      const maxH = availH - 8;
      const maxW = availW - 20;
      if (m.totalH <= maxH && m.clockW <= maxW && m.exW <= maxW) break;
      const remainHeroH = Math.max(80, maxH - m.fixedH);
      const ratioH = m.heroH > remainHeroH ? remainHeroH / m.heroH : 1;
      const ratioClockW = m.clockW > maxW ? maxW / m.clockW : 1;
      const ratioExW = m.exW > maxW ? maxW / m.exW : 1;
      const clockRatio = Math.max(0.35, Math.min(0.96, Math.min(ratioH, ratioClockW)));
      const exRatio = Math.max(0.35, Math.min(0.96, Math.min(ratioH, ratioExW)));
      if (clockRatio < 1) {
        const curC = parseFloat(getComputedStyle(clock).fontSize) || 150;
        clock.style.setProperty('font-size', `${Math.max(44, Math.floor(curC * clockRatio))}px`, 'important');
      }
      if (ex && exRatio < 1) {
        const curE = parseFloat(getComputedStyle(ex).fontSize) || 68;
        ex.style.setProperty('font-size', `${Math.max(24, Math.floor(curE * exRatio))}px`, 'important');
      }
    }
  }

  function syncHeroTextScale(host) {
    if (!host) return;
    host.querySelectorAll('#miExercise, [data-rope-move], [data-signal-movement], #randomNameResult, .mw-result-value').forEach(el => {
      const raw = (el.textContent || '').replace(/\s+/g, ' ').trim();
      const len = raw.length;
      setClassSafe(el, 'is-xxlong', len > 20);
      setClassSafe(el, 'is-xlong', len > 12 && len <= 20);
      setClassSafe(el, 'is-long', len > 7 && len <= 12);
      if (el.matches('[data-signal-movement]')) {
        const isTwoLine = len <= 7 && (len >= 5 || /\s/.test(raw));
        setClassSafe(el, 'is-two-line', isTwoLine);
      }
    });
    if (host.getAttribute('data-sf-wave1') === 'interval') {
      fitIntervalStage(host);
    }
  }

  function makeSwitchButton(selector) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sf-switch-btn';
    btn.setAttribute('data-sf-open', selector);
    btn.setAttribute('data-suppress-game-speech', '');
    btn.title = '큰화면 전환';
    btn.textContent = '화면 전환';
    return btn;
  }

  function showTeamSplitPopup(host) {
    const display = host?.querySelector('.random-display');
    const cards = Array.from(host?.querySelectorAll('#teamResult .team-result-card') || []);
    if (!display || !cards.length || typeof window.showIfirstResultPopup !== 'function') return;
    const html = `<div class="sf-team-popup-grid">${cards.map(card => card.outerHTML).join('')}</div>`;
    window.showIfirstResultPopup(display, `${cards.length}팀 편성 완료!`, '모든 팀이 고르게 나뉘었어요!', '#38bdf8', () => {
      host.querySelector('#resetRandomName')?.click();
    }, { extraHtml: html });
  }

  function enhanceWave1StageFlow() {
    for (const [kind, hostSel, panelSel] of WAVE1_TARGETS) {
      const host = document.querySelector(hostSel);
      if (!host) continue;
      if (host.getAttribute('data-sf-wave1') !== kind) host.setAttribute('data-sf-wave1', kind);

      if (kind === 'games') {
        const details = host.querySelector('details.mg-settings');
        if (details && !document.body.classList.contains('dojang-focus-mode') && !details.open) {
          details.open = true;
        }
        let wrap = host.querySelector('.sf-switch-wrap');
        if (!wrap) {
          wrap = document.createElement('div');
          wrap.className = 'sf-switch-wrap';
          wrap.appendChild(makeSwitchButton(hostSel));
          (details || host.querySelector('.mg-heading'))?.after?.(wrap);
          if (!wrap.isConnected) host.appendChild(wrap);
        }
      } else {
        const panel = host.querySelector(panelSel);
        if (panel && !panel.querySelector('[data-sf-open]')) {
          panel.appendChild(makeSwitchButton(hostSel));
        }
      }

      if (kind === 'timer') {
        const settings = host.querySelector('.rt-settings');
        const valText = (host.querySelector('#timerValue')?.textContent || '00:00').trim();
        const modeText = (host.querySelector('.timer-mode')?.textContent || '운동 시간').trim();
        let preview = settings?.querySelector('.sf-timer-preview');
        if (settings && !preview) {
          preview = document.createElement('div');
          preview.className = 'sf-timer-preview';
          preview.innerHTML = '<span>현재 타이머 설정</span><strong></strong><em class="sf-timer-mode-badge"></em>';
          settings.prepend(preview);
        }
        if (preview) {
          setTextSafe(preview.querySelector('strong'), valText);
          setTextSafe(preview.querySelector('.sf-timer-mode-badge'), modeText);
        }
      }

      // 룰렛은 아래 시작 버튼 없이 중앙 돌리기 버튼으로만 돌린다(v47 묶음 B).
      if (kind === 'random') {
        const display = host.querySelector('.random-display');
        let bar = display?.querySelector('.sf-random-bar');
        if (display && !bar) {
          bar = document.createElement('div');
          bar.className = 'sf-random-bar';
          const startBtn = document.createElement('button');
          startBtn.type = 'button';
          startBtn.className = 'sf-stage-start-btn sf-random-start-btn';
          startBtn.setAttribute('data-sf-stage-start', 'random');
          startBtn.textContent = '시작';
          startBtn.addEventListener('click', () => {
            const isTeams = host.querySelector('[data-random-mode="teams"]')?.getAttribute('aria-pressed') === 'true';
            if (isTeams) {
              host.querySelector('#splitTeams')?.click();
              if (host.isConnected) showTeamSplitPopup(host);
            } else {
              host.querySelector('#drawOneName')?.click();
            }
          });
          const resetBtn = document.createElement('button');
          resetBtn.type = 'button';
          resetBtn.className = 'sf-stage-reset-btn sf-random-reset-btn';
          resetBtn.setAttribute('data-sf-random-reset', '1');
          resetBtn.textContent = '초기화';
          resetBtn.addEventListener('click', () => host.querySelector('#resetRandomName')?.click());
          bar.append(startBtn, resetBtn);
          display.appendChild(bar);
        }
        const randomStart = bar?.querySelector('.sf-random-start-btn');
        if (randomStart) {
          const isTeams = host.querySelector('[data-random-mode="teams"]')?.getAttribute('aria-pressed') === 'true';
          setTextSafe(randomStart, isTeams ? '조편성' : '추첨');
        }
      }

      if (kind === 'dice') {
        const saveBtn = host.querySelector('.mdice-save');
        const countPanel = host.querySelector('.mdice-countpanel');
        const countGroup = host.querySelector('.mdice-countgroup');
        if (saveBtn && countPanel && countGroup && saveBtn.parentElement !== countPanel) {
          countPanel.insertBefore(saveBtn, countGroup);
        }
        const span = host.querySelector('#rollBtn > span');
        const isFocus = host.getAttribute('data-dojang-focus-host') === 'true';
        const isRolling = host.querySelector('.mdice-stage')?.classList.contains('mdice-is-rolling');
        if (span && isFocus && !isRolling) {
          setTextSafe(span, '시작');
        }
      }
    }
  }

  const THURSDAY_TARGETS = [
    ['kickcount', '#app .ifirst-kc-room'],
    ['power', '#app .pb-room'],
    ['relay', '#app .relay-room'],
    ['boss', '#app .boss-raid-room'],
    ['challenge', '#app .kick-room'],
    ['combo', '#app .combo-room']
  ];
  function enhanceThursdayStageFlow() {
    for (const [kind, hostSel] of THURSDAY_TARGETS) {
      const host = document.querySelector(hostSel);
      if (!host) continue;
      if (host.getAttribute('data-sf-thu') !== kind) host.setAttribute('data-sf-thu', kind);
      if (!host.querySelector(':scope > .sf-switch-wrap')) {
        const wrap = document.createElement('div');
        wrap.className = 'sf-switch-wrap sf-thu-switch-wrap';
        wrap.appendChild(makeSwitchButton(hostSel));
        host.appendChild(wrap);
      }
    }
  }

  function validateWave1BeforeEnter(host, switchSel) {
    if (!host) return false;
    const kind = host.getAttribute('data-sf-wave1');
    if (kind === 'interval') {
      if (host.querySelector('.mi-settings.mi-dirty')) {
        host.querySelector('#miApply')?.click();
      }
      const latest = (switchSel && document.querySelector(switchSel)) || host;
      if (latest.querySelector('.mi-settings.mi-dirty')) {
        latest.querySelector('#miNotice')?.scrollIntoView?.({ block: 'nearest' });
        return false;
      }
    } else if (kind === 'shuttle') {
      const multEl = host.querySelector('#msMultiplier');
      const raw = (multEl?.value || '').trim();
      const mult = Number(raw);
      if (!raw || !Number.isFinite(mult) || mult < 0.5 || mult > 1.5 || Math.abs(mult * 20 - Math.round(mult * 20)) > 1e-6) {
        host.querySelector('#msApply')?.click();
        multEl?.focus?.();
        return false;
      }
      host.querySelector('#msApply')?.click();
      const latest = (switchSel && document.querySelector(switchSel)) || host;
      const noticeText = latest.querySelector('#msNotice')?.textContent || '';
      if (/채워|사이|0\.5|1\.5|정수/.test(noticeText)) {
        latest.querySelector('#msMultiplier')?.focus?.();
        return false;
      }
    } else if (kind === 'wheel') {
      const invalid = host.querySelector('.mw-invalid-row input, .mw-invalid-row textarea');
      if (invalid) {
        invalid.focus?.();
        return false;
      }
    } else if (kind === 'games') {
      const game = host.dataset.game;
      if (game === 'rope') {
        const moves = (host.querySelector('[data-field="rope-moves"]')?.value || '').split(/\r?\n/).some(s => s.trim());
        const sec = Number(host.querySelector('[data-option="rope-interval"]')?.value);
        if (!moves || !Number.isInteger(sec) || sec < 1 || sec > 600) {
          host.querySelector('[data-action="rope-toggle"]')?.click();
          return false;
        }
      } else if (game === 'signal') {
        const hasMoves = host.querySelectorAll('[data-action="signal-delete"]').length > 0;
        const sec = Number(host.querySelector('[data-option="signal-duration"]')?.value);
        if (!hasMoves || !Number.isInteger(sec) || sec < 10 || sec > 600 || sec % 10 !== 0) {
          host.querySelector('[data-action="signal-start"]')?.click();
          return false;
        }
      } else if (game === 'bomb') {
        const min = Number(host.querySelector('[data-option="bomb-min"]')?.value);
        const max = Number(host.querySelector('[data-option="bomb-max"]')?.value);
        if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max > 600 || min >= max) {
          host.querySelector('[data-action="bomb-start"]')?.click();
          return false;
        }
      }
    } else if (kind === 'random') {
      const text = host.querySelector('#teamNames')?.value || '';
      const count = new Set(text.split(/\r?\n/).map(s => s.trim()).filter(Boolean)).size;
      const isTeams = host.querySelector('[data-random-mode="teams"]')?.getAttribute('aria-pressed') === 'true';
      if (isTeams && count < 2) {
        host.querySelector('#splitTeams')?.click();
        return false;
      }
      if (!isTeams && count < 1) {
        host.querySelector('#drawOneName')?.click();
        return false;
      }
    }
    return true;
  }

  function describeWave1Hud(host) {
    const kind = host.getAttribute('data-sf-wave1');
    let title = '큰화면 진행';
    let meta = '';
    let exitLabel = '설정으로';

    if (kind === 'interval') {
      const modeLabel = host.dataset.miCurrentMode === 'circuit' ? '서킷' : '인터벌';
      const customTitle = (host.querySelector('#miTitleDisplay')?.textContent || '').trim();
      title = customTitle && customTitle !== modeLabel ? `${modeLabel} · ${customTitle}` : modeLabel;
      const round = (host.querySelector('#miRound')?.textContent || '').trim();
      const rem = (host.querySelector('#miTotalRemaining')?.textContent || '').trim();
      meta = [round, rem ? `남은 ${rem}` : ''].filter(Boolean).join(' · ');
      const stage = host.querySelector('[data-mi-stage]');
      const phaseText = host.querySelector('#miPhase')?.textContent || '';
      if (phaseText.includes('준비')) exitLabel = '취소';
      else if (stage?.classList.contains('mi-is-active')) exitLabel = '그만';
    } else if (kind === 'shuttle') {
      title = '셔틀런';
      const lvl = (host.querySelector('#msLevel')?.textContent || '').trim();
      const elapsed = (host.querySelector('#msElapsed')?.textContent || '').trim();
      meta = [lvl, elapsed ? `진행 ${elapsed}` : ''].filter(Boolean).join(' · ');
      const stateVal = host.querySelector('[data-ms-stage]')?.dataset.state;
      if (stateVal === 'preparing') exitLabel = '취소';
      else if (stateVal === 'running' || stateVal === 'paused') exitLabel = '그만';
    } else if (kind === 'wheel') {
      title = (host.querySelector('.mw-title')?.textContent || '운동 룰렛').trim();
      meta = (host.querySelector('.mw-count')?.textContent || '').trim();
      if (host.classList.contains('mw-is-spinning')) exitLabel = '그만';
    } else if (kind === 'games') {
      const game = host.dataset.game;
      const stateVal = host.querySelector('.mg-display')?.dataset.state;
      if (game === 'rope') {
        title = '왕중왕전';
        const step = (host.querySelector('[data-rope-step]')?.textContent || '').trim();
        const time = (host.querySelector('[data-rope-elapsed]')?.textContent || '').trim();
        meta = [step, time].filter(Boolean).join(' · ');
      } else if (game === 'signal') {
        title = '반응 도전';
        const rem = (host.querySelector('[data-signal-remaining]')?.textContent || '').trim();
        meta = rem ? (/^남은/.test(rem) ? rem : `남은 ${rem}`) : '';
      } else {
        title = '폭탄 게임';
        const min = host.querySelector('[data-option="bomb-min"]')?.value || '8';
        const max = host.querySelector('[data-option="bomb-max"]')?.value || '35';
        meta = `${min}~${max}초 랜덤`;
      }
      if (stateVal === 'preparing') exitLabel = '취소';
      else if (stateVal === 'running' || stateVal === 'paused') exitLabel = '그만';
    } else if (kind === 'dice') {
      title = '운동 주사위';
      const count = host.querySelector('.mdice-count[aria-pressed="true"]')?.dataset.diceCount || '1';
      meta = `${count}개 굴리기`;
      if (host.querySelector('.mdice-stage')?.classList.contains('mdice-is-rolling')) exitLabel = '취소';
    } else if (kind === 'timer') {
      title = '수업 타이머';
      const mode = (host.querySelector('.timer-mode')?.textContent || '').trim();
      const elapsed = (host.querySelector('#timerElapsed')?.textContent || '').trim();
      meta = [mode, elapsed].filter(Boolean).join(' · ');
      const btnText = (host.querySelector('[data-action="toggle"]')?.textContent || '').trim();
      if (btnText === '일시정지') exitLabel = '그만';
    } else if (kind === 'stopwatch') {
      title = '스톱워치';
      const laps = host.querySelectorAll('.ts-laps > li').length;
      meta = laps ? `기록 ${laps}명` : '기록 대기';
      const btnText = (host.querySelector('[data-ts="toggle"]')?.textContent || '').trim();
      if (btnText === '일시정지' || btnText.includes('준비')) exitLabel = '그만';
    } else if (kind === 'random') {
      title = '추첨·조편성';
      meta = (host.querySelector('#randomParticipantCount')?.textContent || '').trim();
    }

    return { title, meta, exitLabel };
  }

  function ensureFocusExitButton() {
    let btn = document.getElementById('dojangFocusExitBtn');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'dojangFocusExitBtn';
      btn.type = 'button';
      btn.dataset.suppressGameSpeech = '';
      btn.textContent = '✕ 나가기';
      btn.setAttribute('aria-label', '전체화면 몰입 모드 나가기');
      btn.addEventListener('click', () => exitFocusMode());
      document.body.appendChild(btn);
    }
    return btn;
  }

  function syncWave1Hud(host, exitBtn) {
    if (!host?.hasAttribute('data-sf-wave1')) {
      if (exitBtn.parentElement !== document.body) document.body.appendChild(exitBtn);
      setTextSafe(exitBtn, '✕ 나가기');
      return;
    }
    let hud = host.querySelector(':scope > .sf-hud');
    if (!hud) {
      hud = document.createElement('header');
      hud.className = 'sf-hud';
      hud.setAttribute('data-sf-hud', '1');
      hud.innerHTML = '<div class="sf-hud-brand"><strong class="sf-hud-title"></strong><span class="sf-hud-meta"></span></div><div class="sf-hud-actions"></div>';
      host.prepend(hud);
    }
    const { title, meta, exitLabel } = describeWave1Hud(host);
    setTextSafe(hud.querySelector('.sf-hud-title'), title);
    setTextSafe(hud.querySelector('.sf-hud-meta'), meta);
    const actions = hud.querySelector('.sf-hud-actions');
    if (actions && exitBtn.parentElement !== actions) actions.appendChild(exitBtn);
    setTextSafe(exitBtn, exitLabel);
    if (host.getAttribute('data-sf-wave1') === 'dice') {
      const span = host.querySelector('#rollBtn > span');
      const isRolling = host.querySelector('.mdice-stage')?.classList.contains('mdice-is-rolling');
      if (span && !isRolling) setTextSafe(span, '시작');
    }
    syncHeroTextScale(host);
  }

  function cleanupWave1Host(host) {
    if (!host || cleaningFocusHost) return;
    cleaningFocusHost = true;
    try {
      host.querySelector(':scope > .sf-hud')?.remove();
      window.DojangBGM?.stop?.();
      window.clockAudio?.stop?.();
      window.hideIfirstResultPopup?.(host);
      if (!host.isConnected) return;
      const kind = host.getAttribute('data-sf-wave1');
      if (kind === 'interval') {
        host.querySelector('#miReset')?.click();
      } else if (kind === 'shuttle') {
        host.querySelector('#msReset')?.click();
      } else if (kind === 'games') {
        host.querySelector('[data-action="rope-reset"], [data-action="signal-reset"], [data-action="bomb-reset"]')?.click();
      } else if (kind === 'dice') {
        const res = host.querySelector('.mdice-result');
        res?.classList.remove('is-winner-pop', 'is-popup-open');
        const sumEl = host.querySelector('.mdice-sum');
        if (sumEl) sumEl.textContent = '—';
        const eqEl = host.querySelector('.mdice-equation');
        if (eqEl) eqEl.textContent = '어떤 운동이 나올까요?';
        const exEl = host.querySelector('.mdice-exercise');
        if (exEl) exEl.textContent = '주사위를 굴려 시작해요.';
        host.querySelectorAll('.mdice-picked').forEach(row => {
          row.classList.remove('mdice-picked');
          row.removeAttribute('aria-current');
        });
        const span = host.querySelector('#rollBtn > span');
        if (span && !host.querySelector('.mdice-stage')?.classList.contains('mdice-is-rolling')) {
          setTextSafe(span, '주사위 굴리기');
        }
      } else if (kind === 'wheel') {
        const res = host.querySelector('.mw-result');
        if (res?.classList.contains('mw-has-result')) res.click();
        host.querySelectorAll('.mw-selected-slice').forEach(el => el.classList.remove('mw-selected-slice'));
        host.querySelectorAll('.mw-selected-label').forEach(el => el.classList.remove('mw-selected-label'));
        host.querySelectorAll('.mw-winning-row').forEach(el => el.classList.remove('mw-winning-row'));
        const cap = host.querySelector('.mw-result-caption');
        const val = host.querySelector('.mw-result-value');
        if (cap) cap.textContent = '오늘은 어떤 운동을 할까요?';
        if (val) val.textContent = '돌려서 골라요';
      } else if (kind === 'timer') {
        host.querySelector('[data-action="reset"]')?.click();
      } else if (kind === 'stopwatch') {
        host.querySelector('[data-ts="reset"]')?.click();
      } else if (kind === 'random') {
        host.querySelector('#resetRandomName')?.click();
      }
    } finally {
      cleaningFocusHost = false;
    }
  }

  function clearFocusHostAttr() {
    document.querySelectorAll('[data-dojang-focus-host]').forEach(el => el.removeAttribute('data-dojang-focus-host'));
  }
  function exitFocusMode() {
    clearTimeout(focusState.missingTimer);
    focusState.missingTimer = null;
    const prevHost = document.querySelector('[data-dojang-focus-host="true"]');
    focusState.selector = '';
    stopComboAuto(true);
    clearFocusHostAttr();
    document.body?.classList.remove('dojang-focus-mode');
    document.getElementById('dojangFocusExitBtn')?.remove();
    if (prevHost) cleanupWave1Host(prevHost);
  }
  function syncFocusHost() {
    if (!focusState.selector) return;
    // 몸으로 말해요 전용 오버레이가 뜨면 중복 방지
    if (document.querySelector('.ch-stage-overlay')) { exitFocusMode(); return; }
    const target = document.querySelector(focusState.selector);
    if (!target) {
      if (!focusState.missingTimer) {
        focusState.missingTimer = setTimeout(() => {
          focusState.missingTimer = null;
          if (focusState.selector && !document.querySelector(focusState.selector)) exitFocusMode();
        }, 800);
      }
      return;
    }
    clearTimeout(focusState.missingTimer);
    focusState.missingTimer = null;
    if (target.getAttribute('data-dojang-focus-host') !== 'true') {
      clearFocusHostAttr();
      target.setAttribute('data-dojang-focus-host', 'true');
    }
    document.body?.classList.add('dojang-focus-mode');
    const exitBtn = ensureFocusExitButton();
    syncWave1Hud(target, exitBtn);
  }
  function enterFocusMode(selector) {
    if (!selector) return;
    focusState.selector = selector;
    syncFocusHost();
    const fireResize = () => window.dispatchEvent(new Event('resize'));
    fireResize();
    requestAnimationFrame(() => { syncFocusHost(); fireResize(); });
    setTimeout(() => { syncFocusHost(); fireResize(); }, 100);
  }
  window.DojangFocusStage = {
    enter: enterFocusMode,
    exit: exitFocusMode,
    isActive: () => Boolean(focusState.selector && document.body?.classList.contains('dojang-focus-mode'))
  };

  function isStartLabel(btn) {
    const txt = (btn.textContent || '').replace(/\s+/g, ' ').trim();
    return /시작|출발|계속하기|다시 도전|다시 대결/.test(txt) && !/일시정지|취소|정지|종료|초기화|리셋/.test(txt);
  }
  function resolveFocusTrigger(btn) {
    if (!btn || btn.disabled) return null;
    if (btn.closest('.ch-root, .ch-stage-overlay, [data-sf-wave1]')) return null;
    // 목요일 6개 활동은 화면 전환 버튼으로만 진입한다(시작이 전환을 겸하지 않음). 수·금 피구만 기존 자동 전환 유지
    if (btn.matches('.ps-listen-start')) return '#app .ps-listen-stage';
    if (btn.matches('.ps-look-start-btn')) return '#app .ps-look-stage';
    if (btn.id === 'toggleRoundTimerBtn' && isStartLabel(btn)) return '#app .referee-room';
    if (btn.id === 'dodgeStartBtn' && isStartLabel(btn)) return '#app .dodge-match';
    return null;
  }
  function isFocusExitButton(btn) {
    if (!btn) return false;
    return btn.matches('#dodgeStopMatchBtn, [data-mi-mode], [data-wheel-kind], [data-reference-tool], [data-back], [data-open-day], [data-lesson-utility], [data-equipment], [data-nav], [data-home], [data-switch-day], [data-thu-tab], [data-ml-tab], [data-ps-tab], [data-poomsae-contest-toggle], [data-go], [data-weekday-choice], [data-weekday-switch], [data-weekday-back]')
;
  }

  document.addEventListener('click', e => {
    const target = e.target;
    // 경기장 선수·심판 설정 팝업: 다른 경기장 클릭 또는 외부 클릭 시 기존 팝업 즉시 닫기
    const clickedDetails = target?.closest?.('details.arena-settings');
    document.querySelectorAll('details.arena-settings[open]').forEach(d => {
      if (d !== clickedDetails) d.open = false;
    });
    const btn = target?.closest?.('button');
    if (!btn) return;
    const switchSel = btn.getAttribute('data-sf-open');
    if (switchSel) {
      const host = document.querySelector(switchSel);
      if (host && validateWave1BeforeEnter(host, switchSel)) {
        enhanceWave1StageFlow();
        enhanceThursdayStageFlow();
        enterFocusMode(switchSel);
      }
      return;
    }
    if (isFocusExitButton(btn)) {
      if (focusState.selector) exitFocusMode();
      return;
    }
    const sel = resolveFocusTrigger(btn);
    if (sel) enterFocusMode(sel);
  }, true);

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && focusState.selector) exitFocusMode();
  });

  // 연간 타임라인 큰화면 버튼: annual-timeline.js(핵심 파일·서버 동기화)는
  // 건드리지 않고, '월별 타임라인' 버튼 왼쪽에 화면 전환 버튼만 끼워 넣는다.
  function enhanceTimelineFocusButton() {
    const monthlyBtn = document.querySelector('#app .at-header-actions [data-view="timeline"]');
    if (!monthlyBtn || monthlyBtn.parentElement.querySelector('.records-focus-btn')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'at-btn records-focus-btn';
    btn.setAttribute('data-sf-open', '#app .at-root');
    btn.setAttribute('data-suppress-game-speech', '');
    btn.setAttribute('aria-label', '연간 타임라인 큰화면으로 보기');
    btn.textContent = '⛶ 큰화면';
    monthlyBtn.before(btn);
  }

  /* =========================================================
     전역 감시자 및 초기화
     ========================================================= */
  let rafQueued = false;
  function runEnhancements() {
    rafQueued = false;
    enforceBranding();
    paintWakeUI();
    applyAspectMode();
    syncBranchUI();
    enhanceDodgeball();
    enhanceIntervalPresets();
    enhanceComboRoom();
    enhanceThursdayTabs();
    enhanceWave1StageFlow();
    enhanceThursdayStageFlow();
    enhanceTimelineFocusButton();
    syncFocusHost();
  }
  function scheduleRun() {
    if (rafQueued) return;
    rafQueued = true;
    requestAnimationFrame(runEnhancements);
  }
  function boot() {
    initAspectSettings();
    initWakeLock();
    runEnhancements();
    if (document.body) {
      new MutationObserver(scheduleRun).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed', 'hidden', 'data-state'] });
    }
    const titleEl = document.querySelector('title');
    if (titleEl) new MutationObserver(enforceBranding).observe(titleEl, { childList: true, characterData: true, subtree: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (comboAuto.enabled) stopComboAuto();
        if (kc.status === 'running' || kc.status === 'preparing' || kc.status === 'resting') {
          stopKickCountTimers(); kc.status = 'paused'; paintKickCountStage();
        }
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
