(() => {
  'use strict';

  const STORAGE_KEY = 'dojang-sound';
  const SETTINGS_KEY = 'dojang-audio-settings-v1';
  // 직전 버전의 300% 출력을 새로운 100% 기본값으로 재설정(기존 3배 × 3 = 9배 기준), 최대 500% 지원.
  const SETTINGS_VERSION = 4;
  const DEFAULT_SETTINGS = { effectVolume: 100, speechVolume: 100, speechRate: 1, voiceURI: '', timerCountVoice: true };
  const EFFECT_REFERENCE_GAIN = 9;
  const clamp = (value, min, max, fallback) => {
    if (value == null || value === '') return fallback;
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  };
  function loadSettings() {
    try {
      const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      let effectVolume = DEFAULT_SETTINGS.effectVolume;
      if (stored.effectVolume != null && stored.effectVolume !== '') {
        if (stored.version >= SETTINGS_VERSION) {
          effectVolume = clamp(stored.effectVolume, 0, 500, DEFAULT_SETTINGS.effectVolume);
        } else {
          const prev = clamp(stored.effectVolume, 0, 300, DEFAULT_SETTINGS.effectVolume);
          effectVolume = prev <= 0 ? (stored.version === 3 ? 0 : DEFAULT_SETTINGS.effectVolume) : Math.max(DEFAULT_SETTINGS.effectVolume, Math.round(prev / 3));
        }
      }
      return {
        effectVolume,
        speechVolume: clamp(stored.speechVolume, 0, 100, DEFAULT_SETTINGS.speechVolume),
        speechRate: clamp(stored.speechRate, 0.6, 1.4, DEFAULT_SETTINGS.speechRate),
        voiceURI: typeof stored.voiceURI === 'string' ? stored.voiceURI : '',
        timerCountVoice: stored.timerCountVoice !== false
      };
    } catch (_) { return { ...DEFAULT_SETTINGS }; }
  }
  function formatKoreanTimeSpeech(totalSeconds) {
    const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    if (sec < 60) return `${sec}초`;
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return rem === 0 ? `${mins}분` : `${mins}분 ${rem}초`;
  }
  window.formatKoreanTimeSpeech = formatKoreanTimeSpeech;
  const PREPARATION_FALLBACK = { ready: 1020, start: 1010 };
  const PREPARATION_GAP = 1000;
  const NATIVE_WATCHDOG = 4000;
  const NATIVE_PREPARATION_WATCHDOG = 8000;
  let enabled = true;
  try { enabled = localStorage.getItem(STORAGE_KEY) !== 'off'; } catch (_) {}
  let settings = loadSettings();
  try {
    const previous = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    // One-time recovery (v3): a stored 0% volume left the toggle showing
    // "소리 켜짐" while every cue was silent, with no visible way back.
    // Restore audible defaults once; a deliberate 0% set afterwards (stored
    // as version 3) is respected.
    if (enabled && (!previous || previous.version < 3)) {
      if (settings.effectVolume <= 0) settings.effectVolume = DEFAULT_SETTINGS.effectVolume;
      if (settings.speechVolume <= 0) settings.speechVolume = DEFAULT_SETTINGS.speechVolume;
    }
    if (!previous || previous.version !== SETTINGS_VERSION) localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, version: SETTINGS_VERSION }));
  } catch (_) {}
  let ctx = null;
  let master = null;
  let effectsCompressor = null;
  let speechMaster = null;
  let clickContext = null;
  let activeSpeech = null;
  let pendingSpeech = null;
  let preparation = null;
  const nodes = new Set();
  const clock = { running: false, run: 0, remaining: null, duration: null, spokenElapsed: 0, seen: new Set(), ended: false };
  const numbers = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구', '십'];
  const clipNames = { '준비': 'ready', '시작': 'go', '시간 종료!': 'end' };
  const clipBytes = new Map();
  const clipBuffers = new Map();

  // Use recorded cues only as a fallback. Keep the chosen device voice when available.
  const isJudgePhone = location.pathname === '/join' || new URLSearchParams(location.search).has('poomsaeJudge');
  if (!isJudgePhone && typeof window.fetch === 'function') {
    Object.values(clipNames).forEach(name => {
      window.fetch('/assets/audio/' + name + '.wav')
        .then(response => response.ok ? response.arrayBuffer() : null)
        .then(bytes => { if (bytes) clipBytes.set(name, bytes); })
        .catch(() => {});
    });
  }

  let audioUnlocked = false;
  let gestureResumeAttemptAt = 0;
  // Samsung Internet does not treat pointerdown/touchstart as audio
  // activation. Creating the context then leaves it suspended forever on
  // some builds, so never create it before the first real activation
  // (touchend/click/keydown set hasBeenActive).
  function activationPending() {
    try {
      const ua = navigator.userActivation;
      return Boolean(ua) && ua.hasBeenActive === false;
    } catch (_) { return false; }
  }
  function unlockHardwareAudio(c) {
    if (!c || (audioUnlocked && c.state === 'running')) return;
    try {
      if (typeof c.createBuffer === 'function' && typeof c.createBufferSource === 'function') {
        const silent = c.createBuffer(1, 1, c.sampleRate || 22050);
        const src = c.createBufferSource();
        src.buffer = silent;
        src.connect(c.destination);
        src.start(0);
        if (c.state === 'running') audioUnlocked = true;
      }
    } catch (_) {}
  }

  function audio(fromGesture = false) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    if (ctx && ctx.state === 'running') gestureResumeAttemptAt = 0;
    // A context that stayed suspended through a previous trusted gesture is
    // stuck (created pre-activation): close it and build a fresh one inside
    // this gesture instead of calling resume() on it forever.
    if (fromGesture && ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')
        && gestureResumeAttemptAt && Date.now() - gestureResumeAttemptAt > 350) {
      try { ctx.close?.(); } catch (_) {}
      ctx = null;
      master = null;
      effectsCompressor = null;
      speechMaster = null;
      nodes.clear();
      gestureResumeAttemptAt = 0;
    }
    if ((!ctx || ctx.state === 'closed') && activationPending()) return null;
    if (!ctx || ctx.state === 'closed') {
      ctx = new AudioContext();
      master = ctx.createGain();
      effectsCompressor = ctx.createDynamicsCompressor();
      effectsCompressor.threshold.setValueAtTime(-3, ctx.currentTime);
      effectsCompressor.knee.setValueAtTime(2, ctx.currentTime);
      effectsCompressor.ratio.setValueAtTime(16, ctx.currentTime);
      effectsCompressor.attack.setValueAtTime(0.001, ctx.currentTime);
      effectsCompressor.release.setValueAtTime(0.08, ctx.currentTime);
      master.connect(effectsCompressor);
      effectsCompressor.connect(ctx.destination);
      speechMaster = ctx.createGain();
      speechMaster.connect(ctx.destination);
      clipBuffers.clear();
      audioUnlocked = false;
    }
    applyAudioGains();
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      if (fromGesture && !gestureResumeAttemptAt) gestureResumeAttemptAt = Date.now();
      try {
        const resumed = ctx.resume();
        if (resumed && typeof resumed.then === 'function') {
          resumed.then(() => {
            if (ctx && ctx.state === 'running') {
              applyAudioGains();
              unlockHardwareAudio(ctx);
            }
          }).catch(() => {});
        }
      } catch (_) {}
    }
    unlockHardwareAudio(ctx);
    return ctx;
  }
  window.dojangGetSharedAudioContext = audio;
  // Non-creating peek so background loops can detect a replaced context
  // without creating one outside a user gesture.
  window.dojangPeekSharedAudioContext = () => (ctx && ctx.state !== 'closed' ? ctx : null);

  // Last-resort audible cue through a media element. If the AudioContext is
  // stuck suspended (seen on Galaxy Tab Chrome/Samsung Internet even after a
  // trusted tap), oscillator cues scheduled into it are never heard, while
  // an <audio> element still plays after the same gesture.
  let fallbackBeepUrl = null;
  function fallbackBeep() {
    if (!enabled || settings.effectVolume <= 0) return;
    try {
      if (!fallbackBeepUrl) {
        const rate = 22050, dur = 0.18, n = Math.floor(rate * dur);
        const bytes = new Uint8Array(44 + n * 2);
        const view = new DataView(bytes.buffer);
        const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) bytes[off + i] = str.charCodeAt(i); };
        writeStr(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); writeStr(8, 'WAVEfmt ');
        view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
        view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
        view.setUint16(32, 2, true); view.setUint16(34, 16, true);
        writeStr(36, 'data'); view.setUint32(40, n * 2, true);
        for (let i = 0; i < n; i++) {
          const env = Math.min(1, i / 400) * Math.max(0, 1 - i / n);
          view.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * 880 * i / rate) * 0.6 * env * 32767), true);
        }
        let bin = '';
        bytes.forEach(b => { bin += String.fromCharCode(b); });
        fallbackBeepUrl = 'data:audio/wav;base64,' + btoa(bin);
      }
      const el = new Audio(fallbackBeepUrl);
      el.volume = Math.min(1, settings.effectVolume / 100);
      const played = el.play();
      if (played && typeof played.catch === 'function') played.catch(() => {});
    } catch (_) {}
  }

  function withRunningAudio(fn) {
    const c = audio();
    if (!c) { fallbackBeep(); return; }
    if (c.state === 'running' || !c.state) {
      try { fn(c); } catch (_) {}
      return;
    }
    let settled = false;
    const run = () => {
      if (settled) return;
      settled = true;
      if (!enabled) return;
      if (ctx && ctx.state === 'running') {
        applyAudioGains();
        try { fn(ctx); } catch (_) {}
      } else {
        fallbackBeep();
      }
    };
    try {
      const resumed = c.resume?.();
      if (resumed && typeof resumed.then === 'function') {
        resumed.then(run).catch(run);
        // resume() can stay pending forever on a stuck context; do not let
        // the cue vanish with it.
        setTimeout(run, 300);
        return;
      }
    } catch (_) {}
    run();
  }

  function applyAudioGains() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const fxTarget = enabled ? settings.effectVolume / 100 * EFFECT_REFERENCE_GAIN : 0;
    const spTarget = enabled ? settings.speechVolume / 100 : 0;
    if (master) {
      try {
        master.gain.cancelScheduledValues?.(now);
        master.gain.setValueAtTime?.(fxTarget, now);
        // Also set the intrinsic value: after silence() zeroed the gain while
        // suspended, some Samsung builds keep the scheduled 0 audible.
        master.gain.value = fxTarget;
      } catch (_) {
        try { master.gain.setTargetAtTime?.(fxTarget, now, 0.01); } catch (_) {}
      }
    }
    if (speechMaster) {
      try {
        speechMaster.gain.cancelScheduledValues?.(now);
        speechMaster.gain.setValueAtTime?.(spTarget, now);
        speechMaster.gain.value = spTarget;
      } catch (_) {
        try { speechMaster.gain.setTargetAtTime?.(spTarget, now, 0.01); } catch (_) {}
      }
    }
  }

  function track(node) {
    nodes.add(node);
    return node;
  }

  function tone(freq = 760, duration = 0.11, wave = 'triangle', delay = 0, peak = 0.28) {
    if (!enabled) return;
    withRunningAudio(c => {
      const oscillator = track(c.createOscillator());
      const gain = c.createGain();
      const at = c.currentTime + delay;
      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(freq, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.onended = () => {
        nodes.delete(oscillator);
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start(at);
      oscillator.stop(at + duration + 0.01);
    });
  }

  function playSound(kind = 'tap') {
    if (!enabled) return;
    if (kind === 'whistle' || kind === 'whistleLong') {
      // Loud pea-whistle for dojang cues (whistleLong = ~1s loud whistle for circuit rest).
      const isLong = kind === 'whistleLong';
      withRunningAudio(c => {
        const now = c.currentTime + 0.005;
        const dur = isLong ? 1.0 : 0.42;
        const wGain = c.createGain();
        wGain.gain.setValueAtTime(0.0001, now);
        wGain.gain.exponentialRampToValueAtTime(isLong ? 1.25 : 0.95, now + 0.018);
        wGain.gain.setValueAtTime(isLong ? 1.2 : 0.92, now + dur - 0.08);
        wGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        wGain.connect(master);

        const lfo = track(c.createOscillator());
        const lfoGain = c.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(34, now);
        lfoGain.gain.setValueAtTime(145, now);
        lfo.connect(lfoGain);

        const osc1 = track(c.createOscillator());
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(2760, now);
        lfoGain.connect(osc1.frequency);
        osc1.connect(wGain);

        const osc2 = track(c.createOscillator());
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(3040, now);
        const subGain = c.createGain();
        subGain.gain.setValueAtTime(0.42, now);
        lfoGain.connect(osc2.frequency);
        osc2.connect(subGain);
        subGain.connect(wGain);

        // Air hiss burst for authentic sports whistle attack
        const bufLen = Math.floor(c.sampleRate * dur);
        const buf = c.createBuffer(1, bufLen, c.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) ch[i] = (Math.random() * 2 - 1) * 0.5;
        const noise = track(c.createBufferSource());
        noise.buffer = buf;
        const band = c.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.setValueAtTime(3200, now);
        band.Q.setValueAtTime(2.6, now);
        const nGain = c.createGain();
        nGain.gain.setValueAtTime(0.32, now);
        noise.connect(band);
        band.connect(nGain);
        nGain.connect(wGain);

        osc1.onended = () => {
          [osc1, osc2, lfo, noise].forEach(n => { nodes.delete(n); try { n.disconnect(); } catch (_) {} });
          [wGain, lfoGain, subGain, band, nGain].forEach(n => { try { n.disconnect(); } catch (_) {} });
        };
        lfo.start(now); osc1.start(now); osc2.start(now); noise.start(now);
        lfo.stop(now + dur + 0.02); osc1.stop(now + dur + 0.02); osc2.stop(now + dur + 0.02); noise.stop(now + dur + 0.02);
      });
    } else if (kind === 'cardFlip') {
      tone(340, 0.07, 'triangle', 0, 0.36);
      tone(680, 0.11, 'sine', 0.055, 0.42);
      tone(1040, 0.15, 'triangle', 0.11, 0.34);
    } else if (kind === 'cardShuffle') {
      [0, 0.055, 0.11, 0.165, 0.22].forEach((d, idx) => tone(260 + idx * 95, 0.06, 'triangle', d, 0.34));
      tone(880, 0.16, 'sine', 0.29, 0.38);
    } else if (kind === 'packDeal') {
      [[330,0],[494,.08],[659,.16],[831,.24],[988,.33],[1319,.47]].forEach(([note,delay])=>tone(note,.12,'triangle',delay));
    } else if (kind === 'packLock') {
      [[660,0],[831,.07],[988,.15],[1320,.25]].forEach(([note,delay],i)=>tone(note,i===3?.28:.12,'sine',delay));
    } else if (kind === 'start') {
      tone(520, 0.12, 'triangle'); tone(760, 0.18, 'triangle', 0.14);
    } else if (kind === 'shuttle') {
      tone(1000, 0.12, 'sine');
    } else if (kind === 'count') {
      tone(880, 0.15);
    } else if (kind === 'cardJoy') {
      tone(523.25, 0.08, 'triangle', 0, 0.34);
      tone(659.25, 0.09, 'triangle', 0.065, 0.36);
      tone(783.99, 0.11, 'triangle', 0.13, 0.38);
      tone(1046.5, 0.24, 'sine', 0.195, 0.44);
      tone(1318.5, 0.18, 'sine', 0.25, 0.28);
    } else if (kind === 'choose') {
      tone(660, 0.1, 'triangle'); tone(990, 0.2, 'triangle', 0.1);
    } else if (kind === 'draw') {
      tone(380, 0.12); tone(540, 0.12, 'sine', 0.12); tone(820, 0.2, 'triangle', 0.24);
    } else if (kind === 'levelUp') {
      [[523.25, 0, 0.11], [659.25, 0.08, 0.11], [783.99, 0.16, 0.12], [1046.5, 0.25, 0.26], [1318.5, 0.34, 0.30]].forEach(([f, d, dur]) => {
        tone(f, dur, 'triangle', d, 0.46);
      });
    } else if (kind === 'diceRoll') {
      [0, 0.07, 0.14, 0.22, 0.31, 0.42, 0.55].forEach((d, i) => {
        tone(320 + (i % 3) * 140 + i * 25, 0.045, 'triangle', d, 0.28);
      });
    } else if (kind === 'diceWin' || kind === 'rouletteWin') {
      [[523.25, 0, 0.10], [659.25, 0.07, 0.10], [783.99, 0.14, 0.12], [1046.5, 0.22, 0.32]].forEach(([f, d, dur]) => {
        tone(f, dur, 'triangle', d, 0.48);
      });
      tone(1318.5, 0.26, 'sine', 0.24, 0.34);
      tone(1567.98, 0.30, 'sine', 0.30, 0.32);
    } else if (kind === 'fanfare') {
      [[523.25, 0, 0.11], [659.25, 0.09, 0.11], [783.99, 0.18, 0.12], [1046.5, 0.27, 0.34], [1318.5, 0.31, 0.34], [1567.98, 0.36, 0.38]].forEach(([f, d, dur], idx) => {
        tone(f, dur, idx >= 4 ? 'sine' : 'triangle', d, idx >= 3 ? 0.46 : 0.42);
      });
    } else if (kind === 'rouletteTick') {
      tone(1180, 0.028, 'triangle', 0, 0.22);
    } else if (kind === 'bombBoom') {
      withRunningAudio(c => {
        const now = c.currentTime + 0.005;
        // 1) Deep sub-bass punchy boom
        const sub = track(c.createOscillator());
        const subGain = c.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(165, now);
        sub.frequency.exponentialRampToValueAtTime(28, now + 0.72);
        subGain.gain.setValueAtTime(0.001, now);
        subGain.gain.linearRampToValueAtTime(1.0, now + 0.015);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
        sub.connect(subGain);
        subGain.connect(master);

        // 2) Loud filtered explosion noise shockwave
        const dur = 0.95;
        const bufLen = Math.floor(c.sampleRate * dur);
        const buf = c.createBuffer(1, bufLen, c.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) {
          const env = Math.pow(1 - i / bufLen, 1.35);
          ch[i] = (Math.random() * 2 - 1) * env;
        }
        const noise = track(c.createBufferSource());
        noise.buffer = buf;
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1800, now);
        lp.frequency.exponentialRampToValueAtTime(160, now + dur);
        const nGain = c.createGain();
        nGain.gain.setValueAtTime(1.0, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        noise.connect(lp);
        lp.connect(nGain);
        nGain.connect(master);

        // 3) Sharp initial crack
        const crack = track(c.createOscillator());
        const crackGain = c.createGain();
        crack.type = 'sawtooth';
        crack.frequency.setValueAtTime(420, now);
        crack.frequency.exponentialRampToValueAtTime(55, now + 0.22);
        crackGain.gain.setValueAtTime(0.65, now);
        crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        crack.connect(crackGain);
        crackGain.connect(master);

        noise.onended = () => {
          [sub, noise, crack].forEach(n => { nodes.delete(n); try { n.disconnect(); } catch (_) {} });
          [subGain, lp, nGain, crackGain].forEach(n => { try { n.disconnect(); } catch (_) {} });
        };
        sub.start(now); noise.start(now); crack.start(now);
        sub.stop(now + 0.88); noise.stop(now + dur + 0.02); crack.stop(now + 0.26);
      });
    } else if (kind === 'minionDown') {
      // 부하 쓰러지는 비명: 높게 시작해 떨어지는 합성음
      tone(920, 0.10, 'sawtooth', 0, 0.30);
      tone(640, 0.12, 'sawtooth', 0.07, 0.30);
      tone(380, 0.20, 'sawtooth', 0.15, 0.28);
    } else if (kind === 'bossWin') {
      // 보스 승리 웃음: 낮게 끊어지는 합성음
      [196, 185, 196, 147].forEach((f, i) => tone(f, 0.16, 'sawtooth', i * 0.17, 0.34));
    } else if (kind === 'wrong') {
      tone(310, 0.14, 'sawtooth', 0, 0.28);
      tone(215, 0.24, 'sawtooth', 0.13, 0.30);
    } else if (kind === 'buzzer') {
      [0, 0.42, 0.84].forEach(delay => tone(390, 0.30, 'sawtooth', delay, 0.32));
    } else {
      tone();
    }
  }


  // === Visual Game FX Engine (confetti / levelup / explosion) ===
  function ensureGameFxStyles() {
    if (document.getElementById('dojang-gamefx-style')) return;
    const style = document.createElement('style');
    style.id = 'dojang-gamefx-style';
    style.textContent = `
      .gfx-layer {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 9999;
        overflow: hidden;
      }
      .gfx-confetti {
        position: absolute;
        width: 11px;
        height: 18px;
        border-radius: 3px;
        opacity: 0;
        animation: gfxConfettiFly var(--dur, 1.15s) cubic-bezier(.16,.84,.32,1) forwards;
      }
      @keyframes gfxConfettiFly {
        0% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(0.6); }
        18% { opacity: 1; transform: translate(calc(var(--dx) * 0.45), calc(var(--dy) * 0.55)) rotate(calc(var(--rot) * 0.4)) scale(1.15); }
        100% { opacity: 0; transform: translate(var(--dx), calc(var(--dy) + 190px)) rotate(var(--rot)) scale(0.85); }
      }
      .gfx-ring {
        position: absolute;
        left: 50%;
        top: 46%;
        width: 40px;
        height: 40px;
        margin: -20px 0 0 -20px;
        border-radius: 50%;
        border: 6px solid var(--ring-color, #fbbf24);
        animation: gfxRingExpand 0.72s cubic-bezier(.16,.84,.32,1) forwards;
      }
      @keyframes gfxRingExpand {
        0% { opacity: 0.95; transform: scale(0.4); border-width: 10px; }
        100% { opacity: 0; transform: scale(15); border-width: 1px; }
      }
      .gfx-banner {
        position: absolute;
        left: 50%;
        top: 42%;
        transform: translate(-50%, -50%) scale(0.4);
        padding: 16px 32px;
        border-radius: 999px;
        font-size: clamp(26px, 4.5vw, 52px);
        font-weight: 900;
        letter-spacing: -0.02em;
        color: #ffffff;
        background: linear-gradient(135deg, #f59e0b, #ef4444);
        box-shadow: 0 18px 48px rgba(0, 0, 0, 0.38), 0 0 0 6px rgba(255, 255, 255, 0.28);
        white-space: nowrap;
        animation: gfxBannerPop 1.35s cubic-bezier(.18,.89,.32,1.25) forwards;
      }
      .gfx-banner.is-boom {
        font-size: clamp(44px, 8vw, 88px);
        background: linear-gradient(135deg, #ff5722, #dc2626 55%, #7f1d1d);
        box-shadow: 0 22px 64px rgba(220, 38, 38, 0.65), 0 0 0 8px rgba(254, 240, 138, 0.5);
        animation: gfxBoomBanner 1.45s cubic-bezier(.15,.95,.25,1.2) forwards;
      }
      @keyframes gfxBannerPop {
        0% { opacity: 0; transform: translate(-50%, -40%) scale(0.35); }
        22% { opacity: 1; transform: translate(-50%, -52%) scale(1.1); }
        72% { opacity: 1; transform: translate(-50%, -55%) scale(1); }
        100% { opacity: 0; transform: translate(-50%, -75%) scale(0.92); }
      }
      @keyframes gfxBoomBanner {
        0% { opacity: 0; transform: translate(-50%, -50%) scale(0.2) rotate(-8deg); }
        18% { opacity: 1; transform: translate(-50%, -50%) scale(1.24) rotate(4deg); }
        34% { opacity: 1; transform: translate(-50%, -50%) scale(0.96) rotate(-2deg); }
        76% { opacity: 1; transform: translate(-50%, -50%) scale(1.02) rotate(0deg); }
        100% { opacity: 0; transform: translate(-50%, -58%) scale(1.15); }
      }
      .gfx-flash {
        position: absolute;
        inset: 0;
        background: radial-gradient(circle at 50% 48%, rgba(255,255,255,0.92), rgba(251,146,60,0.68) 42%, rgba(220,38,38,0.35) 75%, transparent);
        animation: gfxFlashFade 0.65s ease-out forwards;
      }
      @keyframes gfxFlashFade {
        0% { opacity: 1; }
        100% { opacity: 0; }
      }
      .gfx-spark {
        position: absolute;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        box-shadow: 0 0 14px currentColor;
        animation: gfxSparkFly 0.85s cubic-bezier(.1,.82,.25,1) forwards;
      }
      @keyframes gfxSparkFly {
        0% { opacity: 1; transform: translate(0, 0) scale(1.3); }
        100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(0.15); }
      }
      @keyframes gfxScreenShake {
        0%, 100% { transform: translate3d(0, 0, 0); }
        12% { transform: translate3d(-12px, -8px, 0) rotate(-0.8deg); }
        25% { transform: translate3d(12px, 9px, 0) rotate(0.8deg); }
        38% { transform: translate3d(-10px, 7px, 0) rotate(-0.6deg); }
        52% { transform: translate3d(9px, -7px, 0) rotate(0.5deg); }
        68% { transform: translate3d(-6px, 4px, 0); }
        84% { transform: translate3d(4px, -3px, 0); }
      }
      .gfx-shake-active {
        animation: gfxScreenShake 0.58s cubic-bezier(.36,.07,.19,.97) both !important;
      }
    `;
    document.head.appendChild(style);
  }

  window.triggerGameFx = (type = 'confetti', anchorEl = null, opts = {}) => {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      ensureGameFxStyles();
      const layer = document.createElement('div');
      layer.className = 'gfx-layer';
      document.body.appendChild(layer);

      let cx = window.innerWidth * 0.5;
      let cy = window.innerHeight * 0.44;
      if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
        const rect = anchorEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          cx = rect.left + rect.width / 2;
          cy = Math.max(120, Math.min(window.innerHeight - 120, rect.top + rect.height * 0.46));
        }
      }

      if (type === 'explosion') {
        const flash = document.createElement('div');
        flash.className = 'gfx-flash';
        layer.appendChild(flash);

        ['#fef08a', '#fb923c', '#ef4444'].forEach((color, idx) => {
          const ring = document.createElement('div');
          ring.className = 'gfx-ring';
          ring.style.left = cx + 'px';
          ring.style.top = cy + 'px';
          ring.style.setProperty('--ring-color', color);
          ring.style.animationDelay = (idx * 0.08) + 's';
          layer.appendChild(ring);
        });

        const sparkColors = ['#fef08a', '#facc15', '#fb923c', '#f97316', '#ef4444', '#ffffff'];
        for (let i = 0; i < 34; i++) {
          const sp = document.createElement('div');
          sp.className = 'gfx-spark';
          const angle = (Math.PI * 2 * i) / 34 + (Math.random() - 0.5) * 0.25;
          const dist = 120 + Math.random() * 280;
          sp.style.left = cx + 'px';
          sp.style.top = cy + 'px';
          sp.style.background = sparkColors[i % sparkColors.length];
          sp.style.color = sparkColors[i % sparkColors.length];
          sp.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px');
          sp.style.setProperty('--dy', Math.round(Math.sin(angle) * dist) + 'px');
          layer.appendChild(sp);
        }

        const banner = document.createElement('div');
        banner.className = 'gfx-banner is-boom';
        banner.textContent = opts.label || '💥 펑!!';
        layer.appendChild(banner);

        const shakeTarget = anchorEl || document.getElementById('app') || document.body;
        if (shakeTarget) {
          shakeTarget.classList.remove('gfx-shake-active');
          void shakeTarget.offsetWidth;
          shakeTarget.classList.add('gfx-shake-active');
          setTimeout(() => shakeTarget.classList.remove('gfx-shake-active'), 650);
        }
        setTimeout(() => layer.remove(), 1600);
        return;
      }

      if (type === 'levelup') {
        const ring = document.createElement('div');
        ring.className = 'gfx-ring';
        ring.style.left = cx + 'px';
        ring.style.top = cy + 'px';
        ring.style.setProperty('--ring-color', opts.color || '#38bdf8');
        layer.appendChild(ring);

        const banner = document.createElement('div');
        banner.className = 'gfx-banner';
        banner.textContent = opts.label || '⚡ LEVEL UP!';
        layer.appendChild(banner);
      }

      const palette = ['#f43f5e', '#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#ec4899', '#facc15', '#38bdf8'];
      const count = type === 'levelup' ? 28 : 40;
      for (let i = 0; i < count; i++) {
        const piece = document.createElement('div');
        piece.className = 'gfx-confetti';
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const dist = 90 + Math.random() * 240;
        piece.style.left = cx + 'px';
        piece.style.top = cy + 'px';
        piece.style.background = palette[i % palette.length];
        piece.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px');
        piece.style.setProperty('--dy', Math.round(Math.sin(angle) * dist - 90) + 'px');
        piece.style.setProperty('--rot', Math.round((Math.random() - 0.5) * 720) + 'deg');
        piece.style.setProperty('--dur', (0.95 + Math.random() * 0.45).toFixed(2) + 's');
        layer.appendChild(piece);
      }
      setTimeout(() => layer.remove(), 1550);
    } catch (_) {}
  };

  window.playGameSound = (kind = 'tap') => {
    // Explicit effects from a real button's own handler replace its generic tap.
    if (clickContext) {
      clickContext.played = true;
      clickContext.effect = kind;
      return;
    }
    playSound(kind);
  };

  function clearSpeechTimers(item) {
    clearTimeout(item.wait);
    clearTimeout(item.watchdog);
    clearTimeout(item.fallback);
  }

  function stopSource(item) {
    const group = item.sources || (item.source ? [item.source] : []);
    item.source = null;
    item.sources = null;
    group.forEach(source => {
      source.onended = null;
      try { source.stop(); } catch (_) {}
      try { source.disconnect(); } catch (_) {}
      nodes.delete(source);
    });
  }

  function cancelSpeech() {
    const old = activeSpeech;
    activeSpeech = null;
    pendingSpeech = null;
    if (old) {
      clearSpeechTimers(old);
      stopSource(old);
    }
    try {
      const synth = window.speechSynthesis;
      if (synth && (old?.utterance || synth.speaking || synth.pending)) {
        synth.cancel();
      }
    } catch (_) {}
  }

  function silence() {
    cancelSpeech();
    if (master && ctx) {
      try {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(0, ctx.currentTime);
      } catch (_) {}
    }
    if (speechMaster && ctx) {
      try {
        speechMaster.gain.cancelScheduledValues(ctx.currentTime);
        speechMaster.gain.setValueAtTime(0, ctx.currentTime);
      } catch (_) {}
    }
    nodes.forEach(node => {
      try { node.stop(); } catch (_) {}
      try { node.disconnect(); } catch (_) {}
    });
    nodes.clear();
    // Zeroing the master gain must not become a permanent mute: restore the
    // configured gains once the stopped nodes are gone.
    setTimeout(() => { if (enabled) applyAudioGains(); }, 80);
  }

  function currentPreparation(p) {
    return preparation === p && clock.running && clock.run === p.run;
  }

  function valid(item) {
    if (!enabled) return false;
    if (item.kind === 'preparation') return currentPreparation(item.preparation);
    if (item.kind !== 'tick') return true;
    if (preparation || !clock.running || item.run !== clock.run) return false;
    if (item.seconds <= 10) return item.seconds === clock.remaining;
    // A queued milestone may follow the short intro, but never much later.
    return clock.remaining <= item.seconds && clock.remaining > item.seconds - 3;
  }

  function finish(item, failed = false) {
    if (activeSpeech !== item || item.failed) return;
    clearSpeechTimers(item);
    if (failed && item.kind === 'preparation') {
      // Explicit failure/mute consumes the remainder of the phase's fixed budget,
      // rather than skipping the physical ready / silence / start staging.
      item.failed = true;
      stopSource(item);
      try { if (item.utterance) window.speechSynthesis.cancel(); } catch (_) {}
      const remaining = Math.max(0, item.fallbackMs - (Date.now() - item.startedAt));
      item.fallback = setTimeout(() => {
        if (activeSpeech !== item || !currentPreparation(item.preparation)) return;
        item.failed = false;
        finish(item);
      }, remaining);
      return;
    }
    activeSpeech = null;
    stopSource(item);
    if (failed && item.utterance) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
    const next = pendingSpeech;
    pendingSpeech = null;
    if (item.onComplete) item.onComplete();
    if (next && valid(next)) speak(next);
  }

  function koreanVoices() {
    try {
      return window.speechSynthesis.getVoices()
        .filter(voice => /^ko(?:[-_]|$)/i.test(voice.lang || ''));
    } catch (_) { return []; }
  }

  /* 앱 내 모든 화면의 음성 안내(TTS)가 항상 동일한 단일 한국어 목소리를 쓰도록 결정적으로 선택한다. */
  function pickKoreanVoice() {
    const korean = koreanVoices();
    if (!korean.length) return null;
    if (settings.voiceURI) {
      const chosen = korean.find(v => v.voiceURI === settings.voiceURI);
      if (chosen) return chosen;
    }
    const sorted = [...korean].sort((a, b) =>
      (Number(Boolean(b.default && b.localService)) - Number(Boolean(a.default && a.localService)))
      || (Number(Boolean(b.localService)) - Number(Boolean(a.localService)))
      || (Number(Boolean(b.default)) - Number(Boolean(a.default)))
      || String(a.voiceURI || a.name || '').localeCompare(String(b.voiceURI || b.name || ''))
    );
    return sorted[0] || null;
  }

  function configureUtterance(utterance) {
    if (!utterance) return utterance;
    utterance.lang = 'ko-KR';
    utterance.rate = settings.speechRate;
    utterance.pitch = 1.0;
    utterance.volume = settings.speechVolume / 100;
    const voice = pickKoreanVoice();
    if (voice) utterance.voice = voice;
    return utterance;
  }

  function playFallbackClip(item) {
    const name = clipNames[item.text] || (item.kind === 'end' ? 'end' : null);
    const bytes = name && clipBytes.get(name);
    if (!bytes || item.clipTried) return false;
    item.clipTried = true;
    try {
      const c = audio();
      if (!c || typeof c.decodeAudioData !== 'function') return false;
      item.wait = setTimeout(() => {
        if (activeSpeech === item && !item.source && !item.failed) {
          if (item.nativeTried) finish(item, true);
          else { item.native = true; nativeSpeech(item); }
        }
      }, 300);
      const decoded = clipBuffers.has(name)
        ? Promise.resolve(clipBuffers.get(name))
        : new Promise((resolve, reject) => {
          const result = c.decodeAudioData(bytes.slice(0), resolve, reject);
          if (result && result.then) result.then(resolve, reject);
        });
      decoded.then(buffer => {
        clipBuffers.set(name, buffer);
        if (activeSpeech !== item || item.native || item.failed) return;
        clearTimeout(item.wait);
        if (!valid(item)) { finish(item, true); return; }
        withRunningAudio(runningCtx => {
          if (activeSpeech !== item || item.native || item.failed) return;
          const source = track(runningCtx.createBufferSource());
          source.buffer = buffer;
          const rate = settings.speechRate;
          if (source.playbackRate) source.playbackRate.value = rate;
          source.connect(speechMaster);
          item.source = source;
          source.onended = () => finish(item);
          const duration = Number(buffer.duration);
          const expectedMs = Number.isFinite(duration) && duration > 0 ? duration / rate * 1000 : NATIVE_WATCHDOG;
          const deadline = item.kind === 'preparation'
            ? Math.max(0, item.fallbackMs - (Date.now() - item.startedAt), expectedMs)
            : expectedMs + 100;
          item.watchdog = setTimeout(() => finish(item, true), deadline);
          source.start();
        });
      }).catch(() => {
        clearTimeout(item.wait);
        if (activeSpeech === item && !item.native && !item.failed) {
          if (item.nativeTried) finish(item, true);
          else { item.native = true; nativeSpeech(item); }
        }
      });
      return true;
    } catch (_) { return false; }
  }

  function nativeSpeech(item) {
    if (activeSpeech !== item || !valid(item)) { finish(item, true); return; }
    clearSpeechTimers(item);
    stopSource(item);
    item.nativeTried = true;
    try {
      const synth = window.speechSynthesis;
      const Utterance = window.SpeechSynthesisUtterance;
      if (!synth || !Utterance) {
        if (!playFallbackClip(item)) finish(item, true);
        return;
      }
      // A wedged engine (e.g. an earlier utterance that never ends on Samsung
      // Internet) queues every new cue behind it forever. Cancel and retry
      // after a beat; speaking immediately after cancel() is swallowed.
      if ((synth.speaking || synth.pending) && !item.cancelRetried) {
        item.cancelRetried = true;
        try { synth.cancel(); } catch (_) {}
        setTimeout(() => {
          if (activeSpeech === item && valid(item)) nativeSpeech(item);
        }, 90);
        return;
      }
      if (synth.paused && typeof synth.resume === 'function') {
        try { synth.resume(); } catch (_) {}
      }
      const utterance = configureUtterance(new Utterance(item.text));
      utterance.onend = () => finish(item);
      utterance.onerror = () => {
        if (activeSpeech === item && !item.failed && playFallbackClip(item)) return;
        finish(item, true);
      };
      item.utterance = utterance;
      // Normal native speech completes on onend, not the bundled WAV duration.
      // A generous watchdog only handles engines that never signal completion.
      const timeout = item.kind === 'preparation' ? NATIVE_PREPARATION_WATCHDOG
        : item.kind === 'tick' && item.seconds <= 10 ? 900 : Math.max(NATIVE_WATCHDOG, item.text.length * 180);
      item.watchdog = setTimeout(() => {
        if (activeSpeech !== item || item.failed) return;
        finish(item, true);
      }, timeout);
      synth.speak(utterance);
    } catch (_) {
      if (!playFallbackClip(item)) finish(item, true);
    }
  }

  function speak(item) {
    if (!valid(item)) return;
    activeSpeech = item;
    if (item.clipSequence) { speakSequence(item); return; }
    if (koreanVoices().length) { nativeSpeech(item); return; }
    if (playFallbackClip(item)) return;
    nativeSpeech(item);
  }

  // A composed number uses the same cached one-to-ten WAVs as countdowns.
  // Sources share one AudioContext timeline; late/old counts are never queued.
  function numberParts(n) {
    const parts = [];
    const hundreds = Math.floor(n / 100), tens = Math.floor(n % 100 / 10), ones = n % 10;
    if (hundreds) { if (hundreds > 1) parts.push(String(hundreds)); parts.push('100'); }
    if (tens) { if (tens > 1) parts.push(String(tens)); parts.push('10'); }
    if (ones) parts.push(String(ones));
    return parts;
  }

  function speakSequence(item) {
    try {
      const c = audio();
      if (!c || typeof c.decodeAudioData !== 'function' || item.clipSequence.some(name => !clipBytes.has(name))) {
        nativeSpeech(item); return;
      }
      item.wait = setTimeout(() => {
        if (activeSpeech === item && !item.source) { item.native = true; nativeSpeech(item); }
      }, 250);
      const decode = name => clipBuffers.has(name) ? Promise.resolve(clipBuffers.get(name))
        : new Promise((resolve, reject) => {
          const result = c.decodeAudioData(clipBytes.get(name).slice(0), resolve, reject);
          if (result && result.then) result.then(resolve, reject);
        }).then(buffer => { clipBuffers.set(name, buffer); return buffer; });
      Promise.all(item.clipSequence.map(decode)).then(buffers => {
        if (activeSpeech !== item || item.native || !valid(item)) return;
        clearTimeout(item.wait);
        withRunningAudio(runningCtx => {
          if (activeSpeech !== item || item.native || !valid(item)) return;
          const rate = settings.speechRate;
          let offset = 0.14; // Keep the short arrival beep distinct from the spoken number.
          item.sources = [];
          buffers.forEach((buffer, index) => {
            const source = track(runningCtx.createBufferSource());
            source.buffer = buffer;
            if (source.playbackRate) source.playbackRate.value = rate;
            source.connect(speechMaster);
            item.sources.push(source);
            if (!item.source) item.source = source;
            source.onended = index === buffers.length - 1 ? () => finish(item) : () => {
              nodes.delete(source); try { source.disconnect(); } catch (_) {}
            };
            source.start(runningCtx.currentTime + offset);
            offset += buffer.duration / rate + 0.015;
          });
          item.watchdog = setTimeout(() => finish(item, true), offset * 1000 + 100);
        });
      }).catch(() => {
        if (activeSpeech === item && !item.native) { item.native = true; nativeSpeech(item); }
      });
    } catch (_) { nativeSpeech(item); }
  }

  function requestSpeech(item) {
    if (!enabled || preparation) return;
    if (activeSpeech && activeSpeech.kind === 'intro') {
      // The intro is protected. There is at most ONE queued, current cue.
      pendingSpeech = item;
      return;
    }
    cancelSpeech();
    speak(item);
  }

  window.sayGame = text => {
    if (clickContext) clickContext.spoken = true;
    if (!enabled || preparation || text == null || !String(text).trim()) return;
    requestSpeech({ text: String(text), kind: 'game' });
  };

  function seconds(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.ceil(n) : null;
  }

  function tickCue(n) {
    if (n === 30 || n === 20) return n + '초 남았습니다.';
    return n >= 1 && n <= 10 ? numbers[n] : null;
  }

  function announce(n) {
    const text = tickCue(n);
    if (!text || clock.seen.has(n)) return;
    clock.seen.add(n);
    requestSpeech({ text, kind: 'tick', seconds: n, run: clock.run });
  }

  function cancelPreparation() {
    const old = preparation;
    preparation = null;
    if (old) clearTimeout(old.timer);
  }

  function reset(initialSecondsOrNull, preserveSpeech = false) {
    cancelPreparation();
    if (!preserveSpeech) silence();
    clock.run++;
    clock.running = true;
    clock.ended = false;
    clock.remaining = seconds(initialSecondsOrNull);
    clock.duration = clock.remaining;
    clock.spokenElapsed = 0;
    clock.seen = new Set();
  }

  function begin(initialSecondsOrNull, intro) {
    reset(initialSecondsOrNull);
    if (!enabled) return;
    if (intro) window.sayGame?.(intro);
  }

  function prepare(initialSecondsOrNull, callbacks = {}) {
    reset(initialSecondsOrNull);
    const p = { run: clock.run, timer: null };
    preparation = p;
    const { onPhase, onStart } = callbacks || {};
    const startText = callbacks?.startText === undefined ? '시작' : String(callbacks.startText || '').trim();
    const startOnSpeechBegin = Boolean(callbacks?.startOnSpeechBegin);
    const startSound = String(callbacks?.startSound || '').trim();
    const requestedGap = Number(callbacks?.gapMs);
    const gapMs = Number.isFinite(requestedGap) ? Math.max(1000, Math.min(30000, requestedGap)) : PREPARATION_GAP;
    function notify(phase) {
      if (!currentPreparation(p)) return false;
      if (typeof onPhase === 'function') onPhase(phase);
      // Callers may synchronously cancel/navigate inside a phase callback.
      return currentPreparation(p);
    }
    function startClock() {
      if (!currentPreparation(p)) return;
      preparation = null;
      if (clock.running && clock.run === p.run && typeof onStart === 'function') onStart();
    }
    function phase(name, text, done) {
      if (!notify(name)) return;
      const item = { text, kind: 'preparation', preparation: p, run: p.run,
        fallbackMs: PREPARATION_FALLBACK[name], startedAt: Date.now(),
        onComplete() { if (currentPreparation(p)) done(); } };
      if (enabled) speak(item);
      else {
        activeSpeech = item;
        finish(item, true);
      }
    }
    phase('ready', '준비', () => {
      if (!notify('gap')) return;
      const deadline = Date.now() + gapMs;
      function gapTick() {
        if (!currentPreparation(p)) return;
        const left = Math.max(0, deadline - Date.now());
        if (typeof callbacks.onGapTick === 'function') callbacks.onGapTick(Math.ceil(left / 1000));
        if (!currentPreparation(p)) return;
        if (left <= 0) {
          if (startSound) {
            if (!notify('start')) return;
            try { window.playGameSound?.(startSound); } catch {}
            startClock();
          } else if (startText && startOnSpeechBegin) {
            if (!notify('start')) return;
            if (enabled) {
              speak({ text: startText, kind: 'preparation', preparation: p, run: p.run, fallbackMs: PREPARATION_FALLBACK.start, startedAt: Date.now() });
            }
            startClock();
          } else if (startText) {
            phase('start', startText, startClock);
          } else if (notify('start')) {
            startClock();
          }
        }
        else p.timer = setTimeout(gapTick, Math.min(100, left));
      }
      gapTick();
    });
    return () => {
      // An old cancel function must not stop a newer run (or its finished clock).
      if (!currentPreparation(p)) return;
      cancelPreparation();
      clock.running = false;
      clock.run++;
      silence();
    };
  }

  // Timers call these methods at state changes; no polling of app globals.
  window.clockAudio = {
    prepare(initialSecondsOrNull = null, callbacks = {}) {
      return prepare(initialSecondsOrNull, callbacks);
    },
    start(initialSecondsOrNull = null) {
      begin(initialSecondsOrNull, '준비, 시작');
    },
    resume(initialSecondsOrNull = null) {
      begin(initialSecondsOrNull, '시작');
    },
    cycle(period, message = '방향을 바꿔요.') {
      const text = message == null || !String(message).trim() ? null : String(message);
      begin(period, text);
    },
    shuttle(count, { unit = 'round' } = {}) {
      const n = Number(count);
      if (!Number.isInteger(n) || n < 1 || n > 999 || !clock.running || preparation || !enabled) return;
      const parts = numberParts(n);
      const spokenNumber = parts.map(name => name === '100' ? '백' : numbers[Number(name)]).join('');
      requestSpeech({text: `${unit === 'leg' ? '구간' : '왕복'} ${spokenNumber} 회`, kind: 'game', clipSequence: parts});
    },
    countUp(initialElapsedSeconds = 0) {
      // startOnSpeechBegin cues ("시작") begin speaking inside prepare(),
      // then onStart lands here synchronously. Resetting with silence()
      // cancelled that cue before it was heard (stopwatch/rope start voice
      // missing while the countdown timer, which never calls countUp, was
      // fine). Detach the cue from the finished preparation and keep it.
      const startCue = activeSpeech?.kind === 'preparation' && !preparation ? activeSpeech : null;
      if (startCue) startCue.kind = 'game';
      reset(null, Boolean(startCue));
      clock.duration = null;
      clock.spokenElapsed = Math.floor(Math.max(0, Number(initialElapsedSeconds) || 0) / 10) * 10;
    },
    elapsed(secondsElapsed) {
      if (!clock.running || !enabled) return;
      const n = seconds(secondsElapsed);
      if (n == null) return;
      const milestone = Math.floor(n / 10) * 10;
      if (milestone >= 10 && milestone > clock.spokenElapsed) {
        clock.spokenElapsed = milestone;
        if (settings.timerCountVoice !== false) window.sayGame?.(formatKoreanTimeSpeech(milestone));
      }
    },
    tick(remainingSecs) {
      if (preparation || !clock.running || clock.remaining === null) return;
      const n = seconds(remainingSecs);
      if (n === null || n === clock.remaining) return;
      clock.remaining = n;
      if (clock.duration == null) return;
      const elapsed = Math.max(0, clock.duration - n);
      const milestone = Math.floor(elapsed / 10) * 10;
      if (milestone >= 10 && milestone > clock.spokenElapsed) {
        clock.spokenElapsed = milestone;
        if (settings.timerCountVoice !== false) window.sayGame?.(formatKoreanTimeSpeech(milestone));
      }
    },
    end(message = '시간 종료!') {
      if (clock.ended) return;
      cancelPreparation();
      silence();
      clock.run++;
      clock.running = false;
      clock.ended = true;
      const text = message == null || !String(message).trim() ? '시간 종료!' : String(message);
      if (enabled) { playSound('buzzer'); speak({ text, kind: 'end', run: clock.run }); }
    },
    stop() {
      cancelPreparation();
      clock.running = false;
      clock.run++;
      silence();
    }
  };

  function syncToggle() {
    const button = document.querySelector('#soundToggle');
    if (!button) return;
    // The app shell owns the CSS/SVG icon. Never replace its children/text.
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? '소리 끄기' : '소리 켜기');
    button.setAttribute('title', enabled ? '소리 켜짐' : '소리 꺼짐');
    button.setAttribute('data-sound', enabled ? 'on' : 'off');
  }

  function muteAudio() {
    const item = activeSpeech;
    silence();
    // Muting stops sound, not the physical preparation countdown. Keep its
    // phase deadline; do not replay a canceled cue after unmuting.
    if (item && item.kind === 'preparation' && currentPreparation(item.preparation)) {
      item.failed = false;
      activeSpeech = item;
      finish(item, true);
    }
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    try { localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off'); } catch (_) {}
    if (!enabled) muteAudio();
    else {
      // Turning sound on happens inside a tap: create/resume the context in
      // that same gesture so the next cue is not stuck suspended.
      try { audio(true); } catch (_) {}
      applyAudioGains();
    }
    syncToggle();
  }

  function setSettings(changes) {
    settings = {
      effectVolume: clamp(changes.effectVolume ?? settings.effectVolume, 0, 500, DEFAULT_SETTINGS.effectVolume),
      speechVolume: clamp(changes.speechVolume ?? settings.speechVolume, 0, 100, DEFAULT_SETTINGS.speechVolume),
      speechRate: clamp(changes.speechRate ?? settings.speechRate, 0.6, 1.4, DEFAULT_SETTINGS.speechRate),
      voiceURI: typeof changes.voiceURI === 'string' ? changes.voiceURI : settings.voiceURI,
      timerCountVoice: typeof changes.timerCountVoice === 'boolean' ? changes.timerCountVoice : settings.timerCountVoice
    };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, version: SETTINGS_VERSION })); } catch (_) {}
    applyAudioGains();
    syncTimerVoiceControls();
    return { ...settings };
  }

  function syncTimerVoiceControls() {
    const on = settings.timerCountVoice !== false;
    document.querySelectorAll('[data-timer-count-voice]').forEach(btn => {
      btn.setAttribute('aria-pressed', String((btn.dataset.timerCountVoice === 'on') === on));
    });
    const out = document.querySelector('#timerCountVoiceStatus');
    if (out) out.textContent = on ? '켜짐' : '꺼짐';
    document.querySelectorAll('[data-timer-voice-toggle]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? '🔊 숫자 음성 켜짐' : '🔇 숫자 음성 꺼짐';
    });
  }
  window.syncTimerVoiceControls = syncTimerVoiceControls;

  document.addEventListener('click', event => {
    const pill = event.target?.closest?.('[data-timer-count-voice]');
    if (pill) {
      setSettings({ timerCountVoice: pill.dataset.timerCountVoice === 'on' });
      return;
    }
    const quick = event.target?.closest?.('[data-timer-voice-toggle]');
    if (quick) {
      setSettings({ timerCountVoice: !(settings.timerCountVoice !== false) });
    }
  });

  window.dojangAudioSettings = {
    get: () => ({ ...settings }),
    set: setSettings,
    voices: () => koreanVoices().map(voice => ({
      voiceURI: voice.voiceURI,
      name: voice.name,
      lang: voice.lang,
      localService: Boolean(voice.localService)
    })),
    pickVoice: pickKoreanVoice,
    configureUtterance,
    enabled: () => enabled,
    setEnabled
  };

  function initializeSettingsPanel() {
    const overlay = document.querySelector('#settingsOverlay');
    const openButton = document.querySelector('#settingsOpenBtn');
    const closeButton = document.querySelector('#settingsCloseBtn');
    const effectInput = document.querySelector('#effectVolumeInput');
    const speechInput = document.querySelector('#speechVolumeInput');
    const speedInput = document.querySelector('#speechRateInput');
    const voiceSelect = document.querySelector('#speechVoiceSelect');
    const textInput = document.querySelector('#textScaleInput');
    if (!overlay || !openButton || !effectInput || !speechInput || !speedInput || !voiceSelect || !textInput) return;

    const effectOutput = document.querySelector('#effectVolumeValue');
    const speechOutput = document.querySelector('#speechVolumeValue');
    const speedOutput = document.querySelector('#speechRateValue');
    const textOutput = document.querySelector('#textScaleValue');
    const voiceHint = document.querySelector('#speechVoiceHint');
    const testVoiceButton = document.querySelector('#testSpeechBtn');
    let textScale = 100;
    try { textScale = clamp(localStorage.getItem('dojang-text-scale'), 85, 125, 100); } catch (_) {}

    function renderSettings() {
      const current = settings;
      effectInput.value = String(current.effectVolume);
      speechInput.value = String(current.speechVolume);
      speedInput.value = String(current.speechRate);
      textInput.value = String(textScale);
      if (effectOutput) effectOutput.value = `${current.effectVolume}%${current.effectVolume === 100 ? ' · 현재 기준' : ''}`;
      if (speechOutput) speechOutput.value = `${current.speechVolume}%`;
      if (speedOutput) speedOutput.value = `${Math.round(current.speechRate * 100)}%`;
      if (textOutput) textOutput.value = `${textScale}%`;
      document.documentElement.style.setProperty('--dojang-ui-scale', String(textScale / 100));
      syncTimerVoiceControls();
    }

    function populateVoices() {
      const choices = window.dojangAudioSettings.voices();
      const selected = settings.voiceURI;
      voiceSelect.replaceChildren(new Option('기기 기본 한국어 음성', ''));
      choices.forEach(voice => {
        const option = new Option(`${voice.name} · ${voice.lang}${voice.localService ? ' · 기기 내장' : ''}`, voice.voiceURI);
        voiceSelect.add(option);
      });
      voiceSelect.value = choices.some(voice => voice.voiceURI === selected) ? selected : '';
      if (voiceHint) voiceHint.textContent = choices.length
        ? '목소리 목록은 사용 중인 기기와 브라우저에 따라 달라요.'
        : '기기 기본 한국어 음성을 사용해요. 기기 음성 미지원 시 타이머 준비·시작·종료는 기본 안내음으로 들려요.';
      if (testVoiceButton) testVoiceButton.disabled = !window.speechSynthesis || !window.SpeechSynthesisUtterance;
    }

    function openPanel() {
      renderSettings();
      populateVoices();
      overlay.hidden = false;
      openButton.setAttribute('aria-expanded', 'true');
      closeButton?.focus();
    }
    function closePanel() {
      overlay.hidden = true;
      openButton.setAttribute('aria-expanded', 'false');
      openButton.focus();
    }

    renderSettings();
    populateVoices();
    openButton.addEventListener('click', openPanel);
    closeButton?.addEventListener('click', closePanel);
    overlay.addEventListener('click', event => {
      if (event.target === overlay || event.target.matches('[data-close-settings]')) closePanel();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !overlay.hidden) closePanel();
    });
    effectInput.addEventListener('input', () => { setSettings({ effectVolume: effectInput.value }); renderSettings(); });
    speechInput.addEventListener('input', () => { setSettings({ speechVolume: speechInput.value }); renderSettings(); });
    speedInput.addEventListener('input', () => { setSettings({ speechRate: speedInput.value }); renderSettings(); });
    voiceSelect.addEventListener('change', () => setSettings({ voiceURI: voiceSelect.value }));
    textInput.addEventListener('input', () => {
      textScale = clamp(textInput.value, 85, 125, 100);
      try { localStorage.setItem('dojang-text-scale', String(textScale)); } catch (_) {}
      renderSettings();
    });
    document.querySelector('#testEffectBtn')?.addEventListener('click', () => {
      if (!enabled) setEnabled(true);
      // A stored 0% volume must not make the test button itself silent.
      if (settings.effectVolume <= 0) { setSettings({ effectVolume: DEFAULT_SETTINGS.effectVolume }); renderSettings(); }
      try { audio(true); } catch (_) {}
      window.playGameSound('draw');
    });
    testVoiceButton?.addEventListener('click', () => {
      if (!enabled) setEnabled(true);
      if (settings.speechVolume <= 0) { setSettings({ speechVolume: DEFAULT_SETTINGS.speechVolume }); renderSettings(); }
      try { audio(true); } catch (_) {}
      window.sayGame('안녕하세요. 음성 안내 테스트입니다.');
    });
    if (window.speechSynthesis?.addEventListener) window.speechSynthesis.addEventListener('voiceschanged', populateVoices);
    window.addEventListener('storage', event => {
      if (event.key === SETTINGS_KEY) {
        settings = loadSettings();
        applyAudioGains();
        renderSettings();
        populateVoices();
      }
      if (event.key === 'dojang-text-scale') {
        try { textScale = clamp(localStorage.getItem('dojang-text-scale'), 85, 125, 100); } catch (_) {}
        renderSettings();
      }
    });
  }

  document.addEventListener('click', event => {
    // .click()/dispatchEvent() are navigation helpers, not user gestures.
    if (event.isTrusted !== true) return;
    const target = event.target && (event.target.closest ? event.target : event.target.parentElement);
    if (!target || !target.closest) return;
    const button = target.closest('button, input[type="button"], input[type="submit"], input[type="reset"], [role="button"], [role="tab"], [role="menuitem"], [data-view], [data-go], .nav-item, a[href], summary');
    if (!button || button.disabled || button.closest('[disabled], [aria-disabled="true"], [inert]')) return;
    if (button.closest('[data-no-button-sound]')) return;
    const quietGame = button.closest('[data-suppress-game-speech]');
    if (button.id === 'soundToggle') {
      event.preventDefault();
      setEnabled(!enabled);
      if (enabled) playSound('tap');
      return;
    }
    if (!enabled) return;
    const context = { played: false, spoken: false, effect: null };
    clickContext = context;
    const isDraw = button.matches('#drawThree, #spinBtn, #rollBtn, #newGame, #newPower, [data-minigame]');
    const isChoose = button.matches('[data-pack-choice]') || button.matches('.ability-choice');
    const effect = button.id === 'drawThree' ? 'packDeal' : isChoose ? 'packLock' : isDraw ? 'draw' : 'tap';
    const text = quietGame ? null : button.id === 'drawThree' ? '세 가지 능력 중 하나를 고르세요.'
      : isChoose ? '능력을 선택했어요.' : null;
    // Unlock/resume audio synchronously in the trusted gesture. Navigation handlers
    // may stop clocks (and silence the shared context) before this event finishes.
    try { audio(true); } catch (_) {}
    setTimeout(() => {
      if (clickContext === context) clickContext = null;
      // Play after bubbling handlers have completed their timer/audio cleanup.
      playSound(context.played ? context.effect : effect);
      // Do not cancel a coach's live countdown/preparation for a card caption.
      if (text && !context.spoken && !clock.running) window.sayGame(text);
    }, 0);
  }, true);

  window.addEventListener('storage', event => {
    if (event.key === SETTINGS_KEY || event.key === null) settings = loadSettings();
    if (event.key !== STORAGE_KEY && event.key !== null) {
      if (event.key === SETTINGS_KEY || event.key === null) applyAudioGains();
      return;
    }
    try { enabled = localStorage.getItem(STORAGE_KEY) !== 'off'; } catch (_) { return; }
    if (!enabled) muteAudio(); else applyAudioGains();
    syncToggle();
  });
  function unlockOnGesture(event) {
    if (event && event.isTrusted !== true) return;
    if (!enabled) return;
    // Only touchend/click/keydown are definite audio-activation gestures on
    // Samsung Internet; pointerdown/touchstart may only resume an existing
    // context (audio() refuses to create one before activation).
    const definite = !event || event.type === 'touchend' || event.type === 'click' || event.type === 'keydown';
    try { audio(definite); } catch (_) {}
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      if (typeof synth.getVoices === 'function') synth.getVoices();
      if (synth.paused && typeof synth.resume === 'function') synth.resume();
      // Never prime with an empty utterance: on Samsung Internet it can wedge
      // the TTS engine in "speaking" state and mute every later cue.
    } catch (_) {}
  }
  ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach(evt => {
    try { document.addEventListener(evt, unlockOnGesture, { capture: true, passive: true }); } catch (_) {}
  });
  try {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && enabled && ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
        try { ctx.resume?.().catch?.(() => {}); } catch (_) {}
      }
    });
  } catch (_) {}
  window.addEventListener('pagehide', () => window.clockAudio.stop());
  document.addEventListener('DOMContentLoaded', syncToggle);
  initializeSettingsPanel();
  syncToggle();
})();
