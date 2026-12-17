/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 공통 코어 엔진 (sb-core.js)
 * 기준: RULES.md (v113 / 20261217-sb32)
 * ========================================================================== */
(function () {
  "use strict";

  var VERSION = "20261217-sb32";
  var STAGE_W = 1280;
  var STAGE_H = 800;
  var PREF_KEY = "ifirst_sb_prefs_v2";
  var ACTIVE_KEY = "ifirst_sb_mode";

  function isBlockedPath() {
    var p = window.location.pathname || "/";
    var q = new URLSearchParams(window.location.search || "");
    if (p.indexOf("/join") === 0) return true;
    if (p.indexOf("/face-kiosk") === 0) return true;
    if (p.indexOf("/vehicle-gps") === 0) return true;
    if (q.has("poomsaeJudge")) return true;
    return false;
  }

  function detectActive() {
    if (isBlockedPath()) return false;
    var q = new URLSearchParams(window.location.search || "");
    if (q.get("new") === "1") {
      try { window.localStorage.setItem(ACTIVE_KEY, "1"); } catch (_e) {}
      return true;
    }
    if (q.get("new") === "0") {
      try { window.localStorage.removeItem(ACTIVE_KEY); } catch (_e) {}
      return false;
    }
    return false;
  }

  var installPromptEvent = null;
  window.addEventListener("beforeinstallprompt", function (ev) {
    ev.preventDefault();
    installPromptEvent = ev;
  });
  window.addEventListener("appinstalled", function () { installPromptEvent = null; });

  var isActive = detectActive();
  if (!isActive) {
    window.SB_Core = { isActive: false, version: VERSION };
    return;
  }

  /* ── 설정 저장소 ──────────────────────────────────────────────────────── */
  var DEFAULT_PREFS = {
    soundEnabled: true,
    effectVolume: 100,
    speechEnabled: true,
    speechVolume: 100,
    speechRate: 1,
    voiceURI: "",
    bgmEnabled: false, /* 기본 꺼짐: 사용자가 직접 켜지 않으면 절대 재생 금지 */
    bgmManual: false,
    bgmVolume: 45,
    bgmPreset: "auto",
    textScale: 100,
    tvMargin: false,
    wakeLockEnabled: true
  };

  /* 옛 라이브 설정 키와 동기화: dojang-audio-settings-v1(효과음·음성 볼륨/목소리/속도),
     dojang_arcade_bgm_v1(BGM 켜짐/볼륨/스타일), dojang-text-scale(글씨 크기), dojang-sound */
  function clampNum(v, min, max, fallback) {
    if (v == null || v === "") return fallback;
    var n = Number(v);
    return isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  }
  function loadLegacyPrefs() {
    var out = {};
    try {
      var audio = JSON.parse(window.localStorage.getItem("dojang-audio-settings-v1") || "null");
      if (audio && typeof audio === "object") {
        if (audio.effectVolume != null) out.effectVolume = clampNum(audio.effectVolume, 0, 500, 100);
        if (audio.speechVolume != null) out.speechVolume = clampNum(audio.speechVolume, 0, 100, 100);
        if (audio.speechRate != null) out.speechRate = clampNum(audio.speechRate, 0.6, 1.4, 1);
        if (typeof audio.voiceURI === "string") out.voiceURI = audio.voiceURI;
      }
      var bgm = JSON.parse(window.localStorage.getItem("dojang_arcade_bgm_v1") || "null");
      if (bgm && typeof bgm === "object") {
        /* 옛 설정의 켜짐은 가져오지 않는다. BGM 기본 꺼짐, 직접 켤 때만. */
        if (bgm.volume != null) out.bgmVolume = clampNum(bgm.volume, 0, 400, 45);
        if (typeof bgm.preset === "string") out.bgmPreset = bgm.preset;
      }
      var ts = window.localStorage.getItem("dojang-text-scale");
      if (ts != null) out.textScale = clampNum(ts, 85, 125, 100);
      var snd = window.localStorage.getItem("dojang-sound");
      if (snd != null) out.soundEnabled = snd !== "off";
    } catch (_e) {}
    return out;
  }

  function loadPrefs() {
    var legacy = loadLegacyPrefs();
    try {
      var raw = window.localStorage.getItem(PREF_KEY);
      if (!raw) return Object.assign({}, DEFAULT_PREFS, legacy);
      var saved = JSON.parse(raw) || {};
      /* 스케치북에 아직 없던 항목은 옛 설정에서 복원하고, 있던 항목은 스케치북 값을 유지 */
      var merged = Object.assign({}, DEFAULT_PREFS, legacy, saved);
      if (saved.bgmManual !== true) merged.bgmEnabled = false;
      ["speechVolume", "speechRate", "voiceURI", "bgmEnabled", "bgmVolume", "bgmPreset", "textScale"].forEach(function (k) {
        if (!(k in saved) && k in legacy) merged[k] = legacy[k];
      });
      return merged;
    } catch (_e) {
      return Object.assign({}, DEFAULT_PREFS, legacy);
    }
  }

  var prefs = loadPrefs();
  /* BGM 기본 꺼짐 강제: 직접 켜지 않았으면 옛 엔진 자동 재생 경로도 막는다 */
  if (!prefs.bgmEnabled) {
    try {
      var _bgmOld = JSON.parse(window.localStorage.getItem("dojang_arcade_bgm_v1") || "{}") || {};
      _bgmOld.enabled = false;
      window.localStorage.setItem("dojang_arcade_bgm_v1", JSON.stringify(_bgmOld));
    } catch (_e) {}
    if (window.DojangBGM && window.DojangBGM.stop) window.DojangBGM.stop();
  }
  function savePrefs() {
    try { window.localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (_e) {}
    try {
      var audio = {};
      try { audio = JSON.parse(window.localStorage.getItem("dojang-audio-settings-v1") || "{}") || {}; } catch (_e2) {}
      audio.effectVolume = clampNum(prefs.effectVolume, 0, 500, 100);
      audio.speechVolume = clampNum(prefs.speechVolume, 0, 100, 100);
      audio.speechRate = clampNum(prefs.speechRate, 0.6, 1.4, 1);
      audio.voiceURI = String(prefs.voiceURI || "");
      if (audio.timerCountVoice == null) audio.timerCountVoice = true;
      audio.version = 4;
      window.localStorage.setItem("dojang-audio-settings-v1", JSON.stringify(audio));
      window.localStorage.setItem("dojang_arcade_bgm_v1", JSON.stringify({
        enabled: !!prefs.bgmEnabled,
        volume: clampNum(prefs.bgmVolume, 0, 400, 45),
        preset: String(prefs.bgmPreset || "auto"),
        version: 2
      }));
      window.localStorage.setItem("dojang-text-scale", String(clampNum(prefs.textScale, 85, 125, 100)));
      window.localStorage.setItem("dojang-sound", prefs.soundEnabled ? "on" : "off");
    } catch (_e) {}
  }

  /* ── Web Audio API 믹싱 사운드 엔진 (제5 원칙, 외부 음악 보호) ─────────── */
  var audioCtx = null;
  var masterGain = null;
  var compressor = null;

  function ensureAudio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx || audioCtx.state === "closed") {
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-6, audioCtx.currentTime);
      compressor.knee.setValueAtTime(6, audioCtx.currentTime);
      compressor.ratio.setValueAtTime(10, audioCtx.currentTime);
      compressor.attack.setValueAtTime(0.002, audioCtx.currentTime);
      compressor.release.setValueAtTime(0.12, audioCtx.currentTime);
      masterGain.connect(compressor);
      compressor.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended" || audioCtx.state === "interrupted") {
      audioCtx.resume().catch(function () {});
    }
    var vol = prefs.soundEnabled ? clampNum(prefs.effectVolume, 0, 500, 100) / 100 : 0;
    masterGain.gain.setTargetAtTime(vol * 0.9, audioCtx.currentTime, 0.015);
    return audioCtx;
  }

  function tone(freq, dur, wave, delay, peak) {
    if (!prefs.soundEnabled) return;
    try {
      var c = ensureAudio();
      if (!c) return;
      var now = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = wave || "triangle";
      osc.frequency.setValueAtTime(freq, now);
      var p = peak == null ? 0.35 : peak;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, p), now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.03, dur || 0.12));
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + Math.max(0.04, (dur || 0.12) + 0.02));
    } catch (_e) {}
  }

  var SB_Audio = {
    unlock: function () {
      var c = ensureAudio();
      try {
        if (c) {
          var buf = c.createBuffer(1, 1, c.sampleRate);
          var src = c.createBufferSource();
          src.buffer = buf;
          src.connect(c.destination);
          src.start(0);
        }
        if (window.speechSynthesis && window.speechSynthesis.paused) window.speechSynthesis.resume();
      } catch (_e) {}
    },
    tone: tone,
    click: function () { tone(740, 0.055, "triangle", 0, 0.22); },
    tick: function () { tone(880, 0.07, "sine", 0, 0.28); },
    warnTick: function () { tone(1120, 0.11, "square", 0, 0.35); },
    start: function () {
      tone(660, 0.09, "triangle", 0, 0.35);
      tone(990, 0.18, "triangle", 0.09, 0.45);
    },
    /* 신호음은 휘슬 대신 사용자가 고른 삐 소리로 통일한다 (v112 사용자 결정).
       줄넘기 스피드 음원의 삐를 재현한 소리: 기본음 464Hz + 홀수 배음 사각파 질감.
       음량은 2배로 키우되 리미터(컴프레서)로 찢어지지 않게 최대 음량까지 올린다. */
    beep: function (dur) {
      if (!prefs.soundEnabled) return;
      try {
        var c = ensureAudio();
        if (!c) return;
        var d = dur || 1;
        var now = c.currentTime;
        var g = c.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(1.9, now + 0.008);
        g.gain.setValueAtTime(1.9, now + Math.max(0.03, d - 0.03));
        g.gain.exponentialRampToValueAtTime(0.0001, now + d);
        var limiter = c.createDynamicsCompressor();
        limiter.threshold.setValueAtTime(-3, now);
        limiter.knee.setValueAtTime(0, now);
        limiter.ratio.setValueAtTime(20, now);
        limiter.attack.setValueAtTime(0.001, now);
        limiter.release.setValueAtTime(0.08, now);
        g.connect(limiter);
        limiter.connect(masterGain);
        [[1, 1.0], [3, 0.31], [5, 0.20], [7, 0.13], [9, 0.11], [11, 0.09], [13, 0.07],
         [15, 0.06], [17, 0.05], [19, 0.045], [21, 0.04], [23, 0.035], [25, 0.03]].forEach(function (part) {
          var osc = c.createOscillator();
          var og = c.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(464 * part[0], now);
          og.gain.setValueAtTime(part[1] / 1.9, now);
          osc.connect(og);
          og.connect(g);
          osc.start(now);
          osc.stop(now + d + 0.02);
        });
      } catch (_e) {}
    },
    whistle: function () { SB_Audio.beep(0.25); },
    whistleLong: function () { SB_Audio.beep(1); },
    endChime: function (boost) {
      var m = boost ? 1.8 : 1.0;
      tone(880, 0.22, "triangle", 0, 0.45 * m);
      tone(1174, 0.22, "triangle", 0.14, 0.48 * m);
      tone(1568, 0.48, "triangle", 0.28, 0.55 * m);
    },
    fanfare: function () {
      var notes = [523, 659, 784, 1046];
      notes.forEach(function (n, idx) {
        tone(n, idx === 3 ? 0.55 : 0.14, "triangle", idx * 0.11, 0.42);
      });
    },
    diceBounce: function (strength) {
      var s = strength == null ? 0.35 : strength;
      tone(260 + Math.random() * 140, 0.06, "triangle", 0, s);
      tone(520 + Math.random() * 160, 0.04, "sine", 0.01, s * 0.6);
    },
    cardFlip: function () {
      tone(540, 0.06, "sine", 0, 0.26);
      tone(810, 0.09, "triangle", 0.05, 0.32);
    },
    hit: function () {
      tone(180, 0.09, "sawtooth", 0, 0.48);
      tone(95, 0.12, "square", 0.02, 0.42);
    },
    explosion: function (volumePct) {
      if (!prefs.soundEnabled) return;
      var pct = Number(volumePct);
      if (!isFinite(pct)) {
        try { pct = Number(window.localStorage.getItem("dojang_bomb_volume_v2_pct")); } catch (_e) { pct = NaN; }
      }
      if (!isFinite(pct) || pct < 0 || pct > 200) pct = 100;
      if (pct <= 0) return;
      /* 효과음 우선: 펑 소리가 BGM에 묻히지 않게 BGM부터 멈춘다 */
      if (window.DojangBGM && window.DojangBGM.stop) window.DojangBGM.stop();
      try {
        var c = ensureAudio();
        if (!c) return;
        var len = Math.floor(c.sampleRate * 0.85);
        var buf = c.createBuffer(1, len, c.sampleRate);
        var ch = buf.getChannelData(0);
        for (var i = 0; i < len; i++) {
          ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
        }
        var src = c.createBufferSource();
        src.buffer = buf;
        var filter = c.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(900, c.currentTime);
        filter.frequency.exponentialRampToValueAtTime(70, c.currentTime + 0.8);
        var g = c.createGain();
        g.gain.setValueAtTime(1.5 * pct / 100, c.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.85);
        src.connect(filter);
        filter.connect(g);
        g.connect(masterGain);
        src.start();
        tone(90, 0.45, "sawtooth", 0, 0.6 * pct / 100);
      } catch (_e) {}
    },
    speak: function (text, onEnd) {
      if (!prefs.soundEnabled || !prefs.speechEnabled || clampNum(prefs.speechVolume, 0, 100, 100) <= 0 || !window.speechSynthesis || !text) {
        if (typeof onEnd === "function") window.setTimeout(onEnd, 10);
        return;
      }
      try {
        window.speechSynthesis.cancel();
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
        var u = new SpeechSynthesisUtterance(String(text));
        u.lang = "ko-KR";
        u.rate = clampNum(prefs.speechRate, 0.6, 1.4, 1);
        u.volume = clampNum(prefs.speechVolume, 0, 100, 100) / 100;
        u.pitch = 1.0;
        if (prefs.voiceURI && window.speechSynthesis.getVoices) {
          var chosen = window.speechSynthesis.getVoices().filter(function (v) { return v.voiceURI === prefs.voiceURI; })[0];
          if (chosen) { u.voice = chosen; u.lang = chosen.lang || "ko-KR"; }
        }
        var done = false;
        var finish = function () {
          if (done) return;
          done = true;
          if (typeof onEnd === "function") onEnd();
        };
        u.onend = finish;
        u.onerror = finish;
        window.speechSynthesis.speak(u);
        window.setTimeout(finish, 4200);
      } catch (_e) {
        if (typeof onEnd === "function") window.setTimeout(onEnd, 10);
      }
    },
    stopSpeech: function () {
      try {
        if (window.speechSynthesis) window.speechSynthesis.cancel();
      } catch (_e) {}
    }
  };

  /* ── WakeLock (제7 원칙) ───────────────────────────────────────────────── */
  var wakeSentinel = null;
  var wakeRequesting = false;
  function acquireWakeLock() {
    if (!prefs.wakeLockEnabled || !navigator.wakeLock || wakeSentinel || wakeRequesting) return;
    wakeRequesting = true;
    navigator.wakeLock.request("screen").then(function (s) {
      wakeRequesting = false;
      wakeSentinel = s;
      s.addEventListener("release", function () { wakeSentinel = null; });
    }).catch(function () { wakeRequesting = false; });
  }

  function releaseWakeLock() {
    if (wakeSentinel) {
      wakeSentinel.release().catch(function () {});
      wakeSentinel = null;
    }
  }

  /* ── fitTextInBox: 제6 원칙(오프스크린 순수 텍스트 측정 · 8자 이내 1줄 우선 · 메모이제이션) ── */
  var fitMemo = new Map();
  var measurerEl = null;

  function getMeasurer() {
    if (measurerEl && measurerEl.isConnected) return measurerEl;
    measurerEl = document.createElement("div");
    measurerEl.setAttribute("aria-hidden", "true");
    measurerEl.style.cssText =
      "position:fixed;left:-99999px;top:0;visibility:hidden;pointer-events:none;" +
      "margin:0;padding:0;border:0;box-sizing:border-box;width:auto;height:auto;" +
      "display:inline-block;";
    (stageEl || document.body).appendChild(measurerEl);
    return measurerEl;
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { fitMemo.clear(); }).catch(function () {});
  }

  function fitTextInBox(el, box, opts) {
    if (!el || !box) return;
    var o = opts || {};
    var text = String(el.textContent || "").trim();
    if (!text) return;

    var csBox = window.getComputedStyle(box);
    var padL = parseFloat(csBox.paddingLeft) || 0;
    var padR = parseFloat(csBox.paddingRight) || 0;
    var padT = parseFloat(csBox.paddingTop) || 0;
    var padB = parseFloat(csBox.paddingBottom) || 0;

    var innerW = Math.floor((box.clientWidth || STAGE_W) - padL - padR);
    var innerH = Math.floor((box.clientHeight || 560) - padT - padB);
    if (innerW < 40 || innerH < 40) return;

    var padX = o.padX != null ? o.padX : 0.92;
    var padY = o.padY != null ? o.padY : 0.88;
    var maxW = Math.floor(innerW * padX);
    var maxH = Math.floor(innerH * padY);

    // 8자 이하 짧은 핵심 문구는 억지 2줄 쪼개짐을 막기 위해 1줄 우선
    var singleLine = o.singleLine;
    if (singleLine === undefined || singleLine === "auto") {
      singleLine = text.length <= 8;
    }

    var minPx = o.min != null ? o.min : 24;
    var maxPx = o.max != null ? o.max : 420;
    var lh = o.lineHeight != null ? String(o.lineHeight) : "1.08";
    var ls = o.letterSpacing != null ? String(o.letterSpacing) : "-0.025em";
    var key = innerW + "x" + innerH + "|" + maxW + "x" + maxH + "|" + (singleLine ? "1" : "M") + "|" + minPx + "-" + maxPx + "|" + lh + "|" + text;

    el.style.whiteSpace = singleLine ? "nowrap" : "normal";
    el.style.wordBreak = "keep-all";
    el.style.overflowWrap = "anywhere";
    el.style.lineHeight = lh;
    el.style.letterSpacing = ls;

    if (fitMemo.has(key)) {
      el.style.fontSize = fitMemo.get(key) + "px";
      return;
    }

    var csEl = window.getComputedStyle(el);
    var m = getMeasurer();
    m.style.fontFamily = csEl.fontFamily || "inherit";
    m.style.fontWeight = csEl.fontWeight || "800";
    m.style.fontVariantNumeric = csEl.fontVariantNumeric || "tabular-nums";
    m.style.lineHeight = lh;
    m.style.letterSpacing = ls;
    m.style.whiteSpace = singleLine ? "nowrap" : "normal";
    m.style.wordBreak = "keep-all";
    m.style.overflowWrap = "anywhere";
    m.style.maxWidth = singleLine ? "none" : (maxW + "px");
    m.textContent = text;

    var lo = minPx;
    var hi = maxPx;
    var best = minPx;
    while (lo <= hi) {
      var mid = Math.floor((lo + hi) / 2);
      m.style.fontSize = mid + "px";
      var mw = Math.ceil(m.scrollWidth);
      var mh = Math.ceil(m.offsetHeight);
      if (mw <= maxW && mh <= maxH) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    el.style.fontSize = best + "px";
    if (fitMemo.size > 400) fitMemo.clear();
    fitMemo.set(key, best);
  }

  /* ── 1280×800 스케일링 (제1 원칙) ─────────────────────────────────────── */
  var stageEl = null;

  /* 제1 원칙: 항상 가로 고정 — 세로 기기에서는 무대를 90도 회전해 가로로 고정 표시 */
  function isPortraitViewport() {
    var vv = window.visualViewport;
    var vw = vv ? vv.width : window.innerWidth;
    var vh = vv ? vv.height : window.innerHeight;
    return vh > vw;
  }

  function updateStageScale() {
    if (!stageEl) return;
    var vv = window.visualViewport;
    var vw = vv ? vv.width : window.innerWidth;
    var vh = vv ? vv.height : window.innerHeight;
    var portrait = vh > vw;
    // 회전 시 무대 점유 크기: 가로=STAGE_H*ratio, 세로=STAGE_W*ratio
    var ratio = portrait
      ? Math.min(vw / STAGE_H, vh / STAGE_W)
      : Math.min(vw / STAGE_W, vh / STAGE_H);
    var fitRatio = ratio;
    ratio *= clampNum(prefs.textScale, 85, 125, 100) / 100;
    if (ratio > fitRatio) ratio = fitRatio;
    if (prefs.tvMargin) ratio *= 0.93;
    stageEl.style.transform = (portrait ? "rotate(90deg) " : "") + "scale(" + ratio.toFixed(5) + ")";
    document.documentElement.classList.toggle("sb-portrait-rotated", portrait);
  }

  /* 제1 원칙: 무조건 전체화면 — 진입/첫 터치 강제, 풀리면 복귀 안내 (학생 QR은 sb 미활성이라 예외) */
  var fsPromptEl = null;
  var fsWanted = true;

  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function fullscreenSupported() {
    var rootEl = document.documentElement;
    return !!(rootEl.requestFullscreen || rootEl.webkitRequestFullscreen);
  }

  function lockLandscape() {
    try {
      if (window.screen && screen.orientation && screen.orientation.lock) {
        var p = screen.orientation.lock("landscape");
        if (p && p.catch) p.catch(function () {});
      }
    } catch (_e) {}
  }

  function ensureFullscreen() {
    if (!fsWanted || isFullscreen() || !fullscreenSupported()) { syncFsPrompt(); return; }
    try {
      var rootEl = document.documentElement;
      var req = rootEl.requestFullscreen || rootEl.webkitRequestFullscreen;
      var result = req.call(rootEl);
      if (result && result.then) {
        result.then(function () { lockLandscape(); syncFsPrompt(); }).catch(function () { syncFsPrompt(); });
      } else {
        lockLandscape();
      }
    } catch (_e) {}
    syncFsPrompt();
  }

  function syncFsPrompt() {
    if (!fsPromptEl) return;
    var show = fsWanted && !isFullscreen() && fullscreenSupported();
    fsPromptEl.classList.toggle("is-show", show);
  }

  /* ── QR 이미지 생성 유틸리티 ───────────────────────────────────────────── */
  function makeQrDataUrl(text) {
    if (typeof window.qrcode === "function") {
      try {
        var q = window.qrcode(0, "M");
        q.addData(String(text || ""));
        q.make();
        return q.createDataURL(8, 12);
      } catch (_e) {}
    }
    return "";
  }

  function showQrModal(title, urlOrPayload, subtitle) {
    if (!stageEl) return;
    var existing = stageEl.querySelector(".sb-qr-modal-inst");
    if (existing) existing.remove();

    var backdrop = document.createElement("div");
    backdrop.className = "sb-modal-backdrop sb-qr-modal-inst";

    var card = document.createElement("div");
    card.className = "sb-modal-card";

    var head = document.createElement("div");
    head.className = "sb-modal-head";
    var h = document.createElement("h3");
    h.className = "sb-modal-title";
    h.textContent = title || "QR 연결";
    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sb-btn sb-btn-ghost";
    closeBtn.textContent = "닫기 ✕";
    closeBtn.addEventListener("click", function () {
      backdrop.remove();
    });
    head.append(h, closeBtn);

    var body = document.createElement("div");
    body.className = "sb-modal-body";
    var box = document.createElement("div");
    box.className = "sb-qr-box";

    var frame = document.createElement("div");
    frame.className = "sb-qr-frame";
    var dataUrl = makeQrDataUrl(urlOrPayload);
    if (dataUrl) {
      var img = document.createElement("img");
      img.alt = title || "QR 코드";
      img.src = dataUrl;
      frame.appendChild(img);
    } else {
      var fallback = document.createElement("div");
      fallback.style.color = "#0b0f1a";
      fallback.style.fontWeight = "800";
      fallback.style.padding = "24px";
      fallback.textContent = "QR 라이브러리 로딩 중";
      frame.appendChild(fallback);
    }
    box.appendChild(frame);

    if (subtitle) {
      var sub = document.createElement("div");
      sub.style.fontSize = "19px";
      sub.style.fontWeight = "800";
      sub.style.color = "#facc15";
      sub.textContent = subtitle;
      box.appendChild(sub);
    }

    var hint = document.createElement("div");
    hint.style.fontSize = "14px";
    hint.style.fontWeight = "800";
    hint.style.color = "#94a3b8";
    hint.style.wordBreak = "break-all";
    hint.textContent = String(urlOrPayload || "");
    box.appendChild(hint);

    body.appendChild(box);
    card.append(head, body);
    backdrop.appendChild(card);
    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop) {
        backdrop.remove();
      }
    });
    stageEl.appendChild(backdrop);
  }

  /* ── 토스트 알림 ───────────────────────────────────────────────────────── */
  var toastEl = null;
  var toastTimer = null;

  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = String(msg || "");
    toastEl.classList.add("is-show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      if (toastEl) toastEl.classList.remove("is-show");
    }, 2200);
  }

  /* ── 동적 모듈 로더 & 레지스트리 ───────────────────────────────────────── */
  var modules = Object.create(null);
  var moduleWaiters = Object.create(null);
  var loadedAssets = Object.create(null);

  function registerModule(name, api) {
    modules[name] = api;
    var waiters = moduleWaiters[name];
    if (waiters && waiters.length) {
      delete moduleWaiters[name];
      waiters.forEach(function (fn) { fn(api); });
    }
  }

  function getModule(name) {
    return modules[name] || null;
  }

  function loadCss(href) {
    if (loadedAssets[href]) return;
    loadedAssets[href] = true;
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href + "?v=" + VERSION;
    document.head.appendChild(link);
  }

  function loadScript(src) {
    if (loadedAssets[src]) return;
    loadedAssets[src] = true;
    var s = document.createElement("script");
    s.src = src + "?v=" + VERSION;
    s.defer = true;
    s.onerror = function () {
      loadedAssets[src] = false;
      toast("화면을 불러오지 못했어요. 새로고침해 주세요.");
    };
    document.head.appendChild(s);
  }

  function ensureModule(name, cb) {
    if (modules[name]) {
      cb(modules[name]);
      return;
    }
    if (!moduleWaiters[name]) moduleWaiters[name] = [];
    moduleWaiters[name].push(cb);
    if (name === "equipment") {
      loadCss("/sb-equip.css");
      loadScript("/sb-equip.js");
    } else if (name === "weekday") {
      loadCss("/sb-weekday.css");
      loadScript("/sb-weekday.js");
    } else if (name === "records") {
      loadCss("/sb-records.css");
      loadScript("/sb-records.js");
    }
  }

  /* ── 큰화면 & 결과 팝업 공통 헬퍼 ──────────────────────────────────────── */
  var activeBig = null;

  function closeBigScreen() {
    if (!activeBig) return;
    var inst = activeBig;
    activeBig = null;
    if (typeof inst.onCleanup === "function") {
      try { inst.onCleanup(); } catch (_e) {}
    }
    SB_Audio.stopSpeech();
    /* BGM은 사용자가 직접 켠 경우에만 재생·정지한다. 큰화면 나가기로 끄지 않는다. */
    if (inst.el && inst.el.parentNode) inst.el.remove();
  }

  function openBigScreen(opts) {
    closeBigScreen();
    /* 화면 전환만으로 BGM을 자동 재생하지 않는다 (제5 원칙 소리 보호).
       BGM은 설정의 미리 듣기 버튼으로 사용자가 직접 켤 때만 재생한다. */
    var o = opts || {};
    var overlay = document.createElement("div");
    overlay.className = "sb-big-overlay";

    var exitBtn = document.createElement("button");
    exitBtn.type = "button";
    exitBtn.className = "sb-big-exit";
    exitBtn.textContent = "나가기";

    var confirmTimer = null;
    var exitConfirm = false;

    exitBtn.addEventListener("click", function () {
      /* 나가기는 전 화면 2회 터치로 통일한다 (진행 중·일시정지·대기 모두). */
      if (!exitConfirm) {
        exitConfirm = true;
        exitBtn.classList.add("is-confirm");
        exitBtn.textContent = "한 번 더 누르면 나가기";
        window.clearTimeout(confirmTimer);
        confirmTimer = window.setTimeout(function () {
          exitConfirm = false;
          exitBtn.classList.remove("is-confirm");
          exitBtn.textContent = "나가기";
        }, 2200);
        return;
      }
      window.clearTimeout(confirmTimer);
      closeBigScreen();
      if (typeof o.onExit === "function") o.onExit();
    });

    var hud = document.createElement("div");
    hud.className = "sb-big-hud";

    var stage = document.createElement("div");
    stage.className = "sb-big-stage" + (o.hasHud ? " has-hud" : "") + (o.tight ? " is-tight" : "") + (o.bottomStrip ? " has-bottom-strip" : "");

    var foot = document.createElement("div");
    foot.className = "sb-big-foot";

    overlay.append(exitBtn, hud, stage, foot);
    stageEl.appendChild(overlay);

    function showResult(resOpts) {
      var r = resOpts || {};
      var oldRes = overlay.querySelector(".sb-result-overlay");
      if (oldRes) oldRes.remove();

      var resWrap = document.createElement("div");
      resWrap.className = "sb-result-overlay";

      var resMain = document.createElement("div");
      resMain.className = "sb-result-main";

      if (typeof r.render === "function") {
        r.render(resMain);
        /* 전체화면 결과 팝업 통일: 뒤 아이들도 보이게 핵심 문구는 크게, 1줄 자동 축소 */
        window.requestAnimationFrame(function () {
          resMain.querySelectorAll(".sb-result-sub").forEach(function (el) {
            fitTextInBox(el, resMain, { min: 18, max: 44, singleLine: true, padX: 0.94, padY: 0.16 });
          });
          resMain.querySelectorAll(".sb-result-title").forEach(function (el) {
            fitTextInBox(el, resMain, { min: 48, max: 340, singleLine: "auto", padX: 0.88, padY: 0.78 });
          });
        });
      } else {
        if (r.sub) {
          var subEl = document.createElement("div");
          subEl.className = "sb-result-sub";
          subEl.textContent = r.sub;
          resMain.appendChild(subEl);
        }
        var titleEl = document.createElement("div");
        titleEl.className = "sb-result-title";
        if (r.color) titleEl.style.color = r.color;
        titleEl.textContent = r.title || "완료!";
        resMain.appendChild(titleEl);
        window.requestAnimationFrame(function () {
          var subEl2 = resMain.querySelector(".sb-result-sub");
          if (subEl2) fitTextInBox(subEl2, resMain, { min: 18, max: 40, singleLine: true, padX: 0.94, padY: 0.16 });
          fitTextInBox(titleEl, resMain, {
            min: 48,
            max: 340,
            singleLine: r.singleLine !== undefined ? r.singleLine : "auto",
            padX: 0.88,
            padY: 0.78
          });
        });
      }

      var resFoot = document.createElement("div");
      resFoot.className = "sb-result-foot";

      var retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "sb-btn sb-btn-primary";
      retryBtn.textContent = "다시";
      retryBtn.addEventListener("click", function () {
        resWrap.remove();
        if (typeof r.onRetry === "function") r.onRetry();
      });

      var outBtn = document.createElement("button");
      outBtn.type = "button";
      outBtn.className = "sb-btn";
      outBtn.textContent = "나가기";
      outBtn.addEventListener("click", function () {
        resWrap.remove();
        closeBigScreen();
        if (typeof o.onExit === "function") o.onExit();
      });

      resFoot.append(retryBtn, outBtn);
      resWrap.append(resMain, resFoot);
      overlay.appendChild(resWrap);
    }

    var inst = {
      el: overlay,
      hud: hud,
      stage: stage,
      foot: foot,
      showResult: showResult,
      close: closeBigScreen,
      onCleanup: o.onCleanup || null
    };
    activeBig = inst;
    return inst;
  }

  /* ── 공통 준비 단계 (제3 원칙 4번): 준비 음성·텍스트 → 큰 휘슬 1초 → 바로 활동 진행.
        음성이 꺼져 있어도 준비 텍스트 단계는 유지한다. */
  function prepareReadyStart(opts) {
    var o = opts || {};
    var gapMs = o.gapMs != null ? o.gapMs : 900;
    var useVoice = o.useVoice !== false && prefs.soundEnabled && prefs.speechEnabled &&
      clampNum(prefs.speechVolume, 0, 100, 100) > 0 && !!window.speechSynthesis;
    var cancelled = false;
    var timerA = null;
    var timerB = null;
    function cancel() {
      cancelled = true;
      window.clearTimeout(timerA);
      window.clearTimeout(timerB);
      SB_Audio.stopSpeech();
    }
    if (typeof o.onPhase === "function") o.onPhase("ready");
    if (!useVoice) {
      timerB = window.setTimeout(function () {
        if (cancelled) return;
        SB_Audio.whistleLong();
        if (typeof o.onPhase === "function") o.onPhase("start");
        if (typeof o.onStart === "function") o.onStart();
      }, gapMs);
      return cancel;
    }
    var startedGap = false;
    function enterGap() {
      if (cancelled || startedGap) return;
      startedGap = true;
      window.clearTimeout(timerA);
      if (typeof o.onPhase === "function") o.onPhase("gap");
      timerB = window.setTimeout(function () {
        if (cancelled) return;
        SB_Audio.whistleLong();
        if (typeof o.onPhase === "function") o.onPhase("start");
        if (typeof o.onStart === "function") o.onStart();
      }, gapMs);
    }
    SB_Audio.speak("준비", enterGap);
    timerA = window.setTimeout(enterGap, 1400);
    return cancel;
  }

  /* ── 설정 모달 ─────────────────────────────────────────────────────────── */
  function openSettingsModal(onSyncButtons) {
    if (!stageEl) return;
    var old = stageEl.querySelector(".sb-settings-modal-inst");
    if (old) old.remove();

    var backdrop = document.createElement("div");
    backdrop.className = "sb-modal-backdrop sb-settings-modal-inst";

    var card = document.createElement("div");
    card.className = "sb-modal-card";

    var head = document.createElement("div");
    head.className = "sb-modal-head";
    var h = document.createElement("h3");
    h.className = "sb-modal-title";
    h.textContent = "⚙ 새 스케치북 설정";
    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sb-btn sb-btn-ghost";
    closeBtn.textContent = "닫기 ✕";
    closeBtn.addEventListener("click", function () {
      backdrop.remove();
    });
    head.append(h, closeBtn);

    var body = document.createElement("div");
    body.className = "sb-modal-body";

    function addRow(title, desc, controlEl) {
      var row = document.createElement("div");
      row.className = "sb-modal-row";
      var left = document.createElement("div");
      var st = document.createElement("strong");
      st.textContent = title;
      var sm = document.createElement("small");
      sm.textContent = desc;
      left.append(st, sm);
      row.append(left, controlEl);
      body.appendChild(row);
    }

    // 1. 효과음 볼륨 (0~500%)
    var volWrap = document.createElement("div");
    volWrap.style.display = "flex";
    volWrap.style.alignItems = "center";
    volWrap.style.gap = "10px";
    var volVal = document.createElement("span");
    volVal.style.fontWeight = "800";
    volVal.style.minWidth = "54px";
    volVal.style.textAlign = "right";
    volVal.textContent = prefs.effectVolume + "%";
    var volInput = document.createElement("input");
    volInput.type = "range";
    volInput.min = "0";
    volInput.max = "500";
    volInput.step = "10";
    volInput.value = String(prefs.effectVolume);
    volInput.style.width = "160px";
    volInput.addEventListener("input", function () {
      prefs.effectVolume = Number(volInput.value);
      volVal.textContent = prefs.effectVolume + "%";
      savePrefs();
    });
    var testBtn = document.createElement("button");
    testBtn.type = "button";
    testBtn.className = "sb-btn sb-btn-primary";
    testBtn.style.height = "38px";
    testBtn.style.padding = "0 12px";
    testBtn.textContent = "테스트";
    testBtn.addEventListener("click", function () { SB_Audio.endChime(); });
    volWrap.append(volInput, volVal, testBtn);
    addRow("효과음 음량 (최대 500%)", "Web Audio 리미터로 외부 음악을 끊지 않고 믹싱합니다.", volWrap);

    // 2. 음성 안내
    var spBtn = document.createElement("button");
    spBtn.type = "button";
    spBtn.className = "sb-btn" + (prefs.speechEnabled ? " is-active" : "");
    spBtn.textContent = prefs.speechEnabled ? "켜짐" : "꺼짐";
    spBtn.addEventListener("click", function () {
      prefs.speechEnabled = !prefs.speechEnabled;
      savePrefs();
      spBtn.textContent = prefs.speechEnabled ? "켜짐" : "꺼짐";
      spBtn.classList.toggle("is-active", prefs.speechEnabled);
      });
    addRow("음성 안내 (TTS)", "구령·품새·카운트다운 음성을 읽어줍니다.", spBtn);

    // 공통 슬라이더 행 (옛 설정 복원: BGM·음성 볼륨/속도·글씨 크기)
    function sliderRow(title, desc, key, min, max, step, fmt, onChange) {
      var wrap = document.createElement("div");
      wrap.style.display = "flex";
      wrap.style.alignItems = "center";
      wrap.style.gap = "10px";
      var val = document.createElement("span");
      val.style.fontWeight = "800";
      val.style.minWidth = "54px";
      val.style.textAlign = "right";
      val.textContent = fmt(prefs[key]);
      var input = document.createElement("input");
      input.type = "range";
      input.min = String(min); input.max = String(max); input.step = String(step);
      input.value = String(prefs[key]);
      input.style.width = "160px";
      input.setAttribute("aria-label", title);
      input.addEventListener("input", function () {
        prefs[key] = Number(input.value);
        val.textContent = fmt(prefs[key]);
        savePrefs();
        if (typeof onChange === "function") onChange();
      });
      wrap.append(input, val);
      addRow(title, desc, wrap);
      return wrap;
    }
    function pctFmt(v) { return Math.round(Number(v) || 0) + "%"; }

    // 2-1. BGM 켜짐/꺼짐 + 스타일 + 볼륨 (옛 dojang_arcade_bgm_v1 동기화)
    var bgmBtn = document.createElement("button");
    bgmBtn.type = "button";
    bgmBtn.className = "sb-btn" + (prefs.bgmEnabled ? " is-active" : "");
    bgmBtn.textContent = prefs.bgmEnabled ? "켜짐" : "꺼짐";
    bgmBtn.addEventListener("click", function () {
      prefs.bgmEnabled = !prefs.bgmEnabled;
      prefs.bgmManual = prefs.bgmEnabled;
      savePrefs();
      bgmBtn.textContent = prefs.bgmEnabled ? "켜짐" : "꺼짐";
      bgmBtn.classList.toggle("is-active", prefs.bgmEnabled);
      if (!prefs.bgmEnabled && window.DojangBGM && window.DojangBGM.stop) window.DojangBGM.stop();
      });
    addRow("게임 배경음악 (BGM)", "옛 화면과 같은 설정을 씁니다. 직접 켤 때만 재생돼요. 화면 전환만으로는 나오지 않아요.", bgmBtn);

    var bgmSel = document.createElement("select");
    bgmSel.className = "sbe-input";
    bgmSel.style.width = "220px";
    bgmSel.setAttribute("aria-label", "배경음악 스타일");
    [["auto", "게임별 자동 (추천)"], ["synth-race", "내장 신스 · 레이스"], ["synth-boss", "내장 신스 · 보스 배틀"],
     ["synth-dodge", "내장 신스 · 아케이드 스포츠"], ["mp3-1", "업로드 음원 · 무한계단 1"], ["mp3-2", "업로드 음원 · 무한계단 2"]
    ].forEach(function (opt) {
      var o = document.createElement("option");
      o.value = opt[0]; o.textContent = opt[1];
      bgmSel.appendChild(o);
    });
    bgmSel.value = prefs.bgmPreset || "auto";
    bgmSel.addEventListener("change", function () {
      prefs.bgmPreset = bgmSel.value;
      savePrefs();
      });
    addRow("배경음악 스타일", "옛 화면의 BGM 스타일과 동기화됩니다.", bgmSel);

    sliderRow("배경음악 볼륨", "기본 45%, 최대 400%까지 조절할 수 있어요.", "bgmVolume", 0, 400, 5, pctFmt);

    // BGM 미리 듣기 / 정지 (옛 설정 계승)
    var bgmPreviewBtn = document.createElement("button");
    bgmPreviewBtn.type = "button";
    bgmPreviewBtn.className = "sb-btn";
    bgmPreviewBtn.textContent = "🎵 BGM 미리 듣기";
    bgmPreviewBtn.addEventListener("click", function () {
      if (!window.DojangBGM) { toast("BGM을 불러오지 못했어요."); return; }
      if (window.DojangBGM.isPlaying && window.DojangBGM.isPlaying()) {
        window.DojangBGM.stop();
        bgmPreviewBtn.textContent = "🎵 BGM 미리 듣기";
      } else {
        try { window.DojangBGM.play(); } catch (_e) {}
        bgmPreviewBtn.textContent = "⏹ BGM 정지";
      }
    });
    addRow("BGM 미리 듣기", "게임 전에 배경음악을 들어보고 멈출 수 있어요.", bgmPreviewBtn);

    // 타이머 숫자 세기 음성 전역 토글 (옛 timerCountVoice 동기화)
    var timerVoiceOn = true;
    try {
      var legacyAudioCfg = JSON.parse(window.localStorage.getItem("dojang-audio-settings-v1") || "null");
      if (legacyAudioCfg && legacyAudioCfg.timerCountVoice === false) timerVoiceOn = false;
    } catch (_e) {}
    var timerVoiceBtn = document.createElement("button");
    timerVoiceBtn.type = "button";
    timerVoiceBtn.className = "sb-btn" + (timerVoiceOn ? " is-active" : "");
    timerVoiceBtn.textContent = timerVoiceOn ? "켜짐" : "꺼짐";
    timerVoiceBtn.addEventListener("click", function () {
      timerVoiceOn = !timerVoiceOn;
      timerVoiceBtn.textContent = timerVoiceOn ? "켜짐" : "꺼짐";
      timerVoiceBtn.classList.toggle("is-active", timerVoiceOn);
      try {
        var cfg = JSON.parse(window.localStorage.getItem("dojang-audio-settings-v1") || "{}");
        cfg.timerCountVoice = timerVoiceOn;
        window.localStorage.setItem("dojang-audio-settings-v1", JSON.stringify(cfg));
      } catch (_e) {}
      });
    addRow("타이머 숫자 세기 음성", "피구·게임 중 숫자 음성을 켜고 끕니다. 종료음은 유지돼요.", timerVoiceBtn);

    // 2-2. 음성 볼륨 · 목소리 · 속도 (옛 dojang-audio-settings-v1 동기화)
    sliderRow("음성 안내 볼륨", "구령·품새 음성 크기예요. 0%면 음성이 나오지 않아요.", "speechVolume", 0, 100, 5, pctFmt);

    var voiceSel = document.createElement("select");
    voiceSel.className = "sbe-input";
    voiceSel.style.width = "220px";
    voiceSel.setAttribute("aria-label", "안내 목소리");
    function fillVoices() {
      var cur = prefs.voiceURI || "";
      voiceSel.innerHTML = "";
      var def = document.createElement("option");
      def.value = ""; def.textContent = "기기 기본 한국어 음성";
      voiceSel.appendChild(def);
      var voices = [];
      try {
        voices = (window.speechSynthesis && window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [])
          .filter(function (v) { return /^ko/i.test(v.lang || ""); });
      } catch (_e) {}
      voices.forEach(function (v) {
        var o = document.createElement("option");
        o.value = v.voiceURI;
        o.textContent = v.name + " · " + v.lang;
        voiceSel.appendChild(o);
      });
      voiceSel.value = voices.some(function (v) { return v.voiceURI === cur; }) ? cur : "";
    }
    fillVoices();
    if (window.speechSynthesis && window.speechSynthesis.addEventListener) {
      window.speechSynthesis.addEventListener("voiceschanged", fillVoices);
    }
    voiceSel.addEventListener("change", function () {
      prefs.voiceURI = voiceSel.value;
      savePrefs();
      SB_Audio.speak("안녕하세요. 음성 안내 테스트입니다.");
    });
    addRow("안내 목소리", "기기·브라우저에 따라 목록이 달라요. 고르면 바로 들려줘요.", voiceSel);

    sliderRow("말하기 속도", "음성 안내 속도를 60~140%로 조절해요.", "speechRate", 0.6, 1.4, 0.05,
      function (v) { return Math.round((Number(v) || 1) * 100) + "%"; });

    // 2-3. 글씨·화면 크기 (옛 dojang-text-scale 동기화)
    sliderRow("글씨·화면 크기", "글자와 버튼이 함께 커지거나 작아져요 (85~125%).", "textScale", 85, 125, 5, pctFmt,
      function () { updateStageScale(); });

    // 3. 화면 꺼짐 방지
    var wkBtn = document.createElement("button");
    wkBtn.type = "button";
    wkBtn.className = "sb-btn" + (prefs.wakeLockEnabled ? " is-active" : "");
    wkBtn.textContent = prefs.wakeLockEnabled ? "켜짐" : "꺼짐";
    wkBtn.addEventListener("click", function () {
      prefs.wakeLockEnabled = !prefs.wakeLockEnabled;
      savePrefs();
      wkBtn.textContent = prefs.wakeLockEnabled ? "켜짐" : "꺼짐";
      wkBtn.classList.toggle("is-active", prefs.wakeLockEnabled);
      if (prefs.wakeLockEnabled) acquireWakeLock(); else releaseWakeLock();
      });
    addRow("화면 꺼짐 방지 (WakeLock)", "수업 중 태블릿·TV가 절전되지 않게 유지합니다.", wkBtn);

    // 3-1. 새 웹앱 설치 (스케치북 전용 manifest로 설치돼 ?new=1로 바로 열린다)
    var installBtn = document.createElement("button");
    installBtn.type = "button";
    installBtn.className = "sb-btn";
    // 설치 판정은 standalone만: 스케치북은 브라우저에서도 무조건 전체화면이라
    // display-mode: fullscreen으로 판정하면 설치 안 된 브라우저도 "설치됨"으로 오판한다.
    var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
    installBtn.textContent = standalone ? "설치됨" : "새 웹앱 설치";
    installBtn.disabled = !!standalone;
    installBtn.addEventListener("click", function () {
      if (installPromptEvent) {
        var pending = installPromptEvent;
        installPromptEvent = null;
        try {
          pending.prompt();
          if (pending.userChoice && pending.userChoice.then) {
            pending.userChoice.then(function (c) {
              if (c && c.outcome === "accepted") { installBtn.textContent = "설치됨"; installBtn.disabled = true; }
            }).catch(function () {});
          }
        } catch (_e) { toast("브라우저 메뉴에서 홈 화면에 추가해 주세요."); }
      } else {
        toast("브라우저 메뉴에서 홈 화면에 추가해 주세요.");
      }
    });
    addRow("새 웹앱 설치", "홈 화면에 추가하면 새 스케치북으로 바로 열립니다.", installBtn);

    // 4. 기존 라이브 화면 복귀
    var legacyBtn = document.createElement("button");
    legacyBtn.type = "button";
    legacyBtn.className = "sb-btn sb-btn-danger";
    legacyBtn.textContent = "기존 화면 열기";
    legacyBtn.addEventListener("click", function () {
      try { window.localStorage.removeItem(ACTIVE_KEY); } catch (_e) {}
      window.location.href = "/?new=0";
    });
    addRow("기존 라이브 화면 복귀", "언제든지 기존 아이퍼스트 플레이룸 화면(/)으로 돌아갑니다.", legacyBtn);

    // 버전 표시
    var verNote = document.createElement("div");
    verNote.style.textAlign = "center";
    verNote.style.fontSize = "13px";
    verNote.style.fontWeight = "800";
    verNote.style.color = "#64748b";
    verNote.style.marginTop = "4px";
    verNote.textContent = "새 스케치북 v113 (" + VERSION + ") · 1280×800 고정 무대";
    body.appendChild(verNote);

    card.append(head, body);
    backdrop.appendChild(card);
    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop) {
        backdrop.remove();
        if (typeof onSyncButtons === "function") onSyncButtons();
      }
    });
    stageEl.appendChild(backdrop);
  }

  /* ── 셸 마운트 ─────────────────────────────────────────────────────────── */
  var topbarRefs = {};

  function mountShell(onGoHome) {
    document.documentElement.classList.add("sb-active");
    document.body.classList.add("sb-active");

    var old = document.getElementById("sb-viewport");
    if (old) old.remove();

    var viewport = document.createElement("div");
    viewport.id = "sb-viewport";

    var stage = document.createElement("div");
    stage.id = "sb-stage";
    // 버튼음 없음 (v112 사용자 결정): 옛 전역 핸들러(gamefx)도 무대 안에서 울리지 않게 막는다.
    stage.setAttribute("data-no-button-sound", "");
    stageEl = stage;

    // 상단바
    var topbar = document.createElement("header");
    topbar.className = "sb-topbar";

    var brand = document.createElement("button");
    brand.type = "button";
    brand.className = "sb-brand";
    var logoImg = document.createElement("img");
    logoImg.className = "sb-brand-logo";
    logoImg.src = "/assets/install/icon-192.png";
    logoImg.alt = "아이퍼스트";
    logoImg.addEventListener("error", function () {
      var fb = document.createElement("span");
      fb.className = "sb-brand-fallback";
      fb.textContent = "IF";
      logoImg.replaceWith(fb);
    }, { once: true });
    var brandTitle = document.createElement("span");
    brandTitle.className = "sb-brand-title";
    brandTitle.textContent = "아이퍼스트 플레이룸";
    brand.append(logoImg, brandTitle);
    brand.addEventListener("click", function () {
      closeBigScreen();
      if (typeof onGoHome === "function") onGoHome();
    });

    var actions = document.createElement("div");
    actions.className = "sb-topbar-actions";

    // 1. 소리
    var soundBtn = document.createElement("button");
    soundBtn.type = "button";
    soundBtn.className = "sb-ctrl-btn";
    function syncSound() {
      soundBtn.classList.toggle("is-on", !!prefs.soundEnabled);
      soundBtn.setAttribute("aria-pressed", prefs.soundEnabled ? "true" : "false");
      soundBtn.textContent = prefs.soundEnabled ? "🔊 소리 켜짐" : "🔇 소리 꺼짐";
    }
    syncSound();
    soundBtn.addEventListener("click", function () {
      prefs.soundEnabled = !prefs.soundEnabled;
      savePrefs();
      syncSound();
      if (!prefs.soundEnabled) SB_Audio.stopSpeech();
    });

    // 2. TV 여백
    var tvBtn = document.createElement("button");
    tvBtn.type = "button";
    tvBtn.className = "sb-ctrl-btn";
    function syncTv() {
      tvBtn.classList.toggle("is-on", !!prefs.tvMargin);
      tvBtn.setAttribute("aria-pressed", prefs.tvMargin ? "true" : "false");
      tvBtn.textContent = prefs.tvMargin ? "📺 TV 여백 켬" : "📺 TV 여백 끔";
      updateStageScale();
    }
    syncTv();
    tvBtn.addEventListener("click", function () {
      prefs.tvMargin = !prefs.tvMargin;
      savePrefs();
      syncTv();
    });

    // 3. 전체화면 (신규 필수 버튼)
    var fsBtn = document.createElement("button");
    fsBtn.type = "button";
    fsBtn.className = "sb-ctrl-btn";
    function syncFs() {
      var isFs = isFullscreen();
      fsBtn.classList.toggle("is-on", isFs);
      fsBtn.setAttribute("aria-pressed", isFs ? "true" : "false");
      fsBtn.textContent = isFs ? "⛶ 전체화면" : "⛶ 전체화면으로";
      if (isFs) lockLandscape();
      syncFsPrompt();
      updateStageScale();
    }
    syncFs();
    fsBtn.addEventListener("click", function () {
      if (!fullscreenSupported()) { toast("전체화면 전환을 지원하지 않는 브라우저입니다."); return; }
      ensureFullscreen();
    });
    document.addEventListener("fullscreenchange", syncFs);
    document.addEventListener("webkitfullscreenchange", syncFs);

    // 4. 새로고침 (신규 필수 버튼)
    var reloadBtn = document.createElement("button");
    reloadBtn.type = "button";
    reloadBtn.className = "sb-ctrl-btn";
    reloadBtn.textContent = "🔄 새로고침";
    reloadBtn.addEventListener("click", function () {
      var u = new URL(window.location.href);
      u.searchParams.set("new", "1");
      u.searchParams.set("_r", String(Date.now()));
      var go = function () { window.location.replace(u.href); };
      var jobs = [];
      try {
        if (window.caches && caches.keys) {
          jobs.push(caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) { return caches.delete(k); }));
          }));
        }
        if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
          jobs.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
            return Promise.all(regs.map(function (r) { return r.unregister(); }));
          }));
        }
      } catch (_e) {}
      if (jobs.length) Promise.all(jobs).then(go).catch(go);
      window.setTimeout(go, 1200);
    });

    // 5. 설정
    var cfgBtn = document.createElement("button");
    cfgBtn.type = "button";
    cfgBtn.className = "sb-ctrl-btn";
    cfgBtn.textContent = "⚙ 설정";
    cfgBtn.addEventListener("click", function () {
      openSettingsModal(function () {
        syncSound();
        syncTv();
      });
    });

    actions.append(soundBtn, tvBtn, fsBtn, reloadBtn, cfgBtn);
    topbar.append(brand, actions);

    var main = document.createElement("main");
    main.className = "sb-main";

    toastEl = document.createElement("div");
    toastEl.className = "sb-toast";
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");

    stage.append(topbar, main, toastEl);
    viewport.appendChild(stage);

    fsPromptEl = document.createElement("button");
    fsPromptEl.type = "button";
    fsPromptEl.className = "sb-fs-prompt";
    fsPromptEl.textContent = "⛶ 전체화면으로 돌아가기";
    fsPromptEl.addEventListener("click", function () { ensureFullscreen(); });
    viewport.appendChild(fsPromptEl);
    syncFsPrompt();

    document.body.appendChild(viewport);

    topbarRefs = { stage: stage, main: main, topbar: topbar };
    updateStageScale();
    window.addEventListener("resize", updateStageScale);
    window.addEventListener("orientationchange", function () {
      window.setTimeout(updateStageScale, 60);
      window.setTimeout(updateStageScale, 300);
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", updateStageScale);
    }
    // 진입 즉시 전체화면 시도(제스처 없으면 브라우저가 막음 → 첫 터치에서 강제)
    ensureFullscreen();
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") {
        SB_Audio.unlock();
        if (prefs.wakeLockEnabled) acquireWakeLock();
        updateStageScale();
      }
    });
    document.addEventListener("pointerdown", function (ev) {
      SB_Audio.unlock();
      if (prefs.wakeLockEnabled) acquireWakeLock();
      if (!ev.target.closest || !ev.target.closest("input, textarea, select")) ensureFullscreen();
    }, { passive: true });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        var modal = stageEl && stageEl.querySelector(".sb-modal-backdrop");
        if (modal) { modal.remove(); return; }
        if (stageEl && stageEl.querySelector(".sb-big-overlay")) { closeBigScreen(); return; }
      }
      if (!ev.target.closest || !ev.target.closest("input, textarea, select")) ensureFullscreen();
    });
    window.addEventListener("storage", function (ev) {
      if (ev.key === PREF_KEY) {
        try { prefs = loadPrefs(); } catch (_e) {}
        syncSound(); syncTv(); updateStageScale();
      }
    });
    // 수업 중 오터치 기본 동작 차단: 길게 누르기 메뉴·핀치 줌 (입력칸 제외)
    viewport.addEventListener("contextmenu", function (ev) {
      if (!ev.target.closest || !ev.target.closest("input, textarea, select")) ev.preventDefault();
    });
    document.addEventListener("gesturestart", function (ev) { ev.preventDefault(); });
    // 뒤로가기: 앱을 나가지 않고 큰화면 닫기 → 홈 복귀
    try { window.history.pushState({ sbGuard: true }, "", window.location.href); } catch (_e) {}
    window.addEventListener("popstate", function () {
      try { window.history.pushState({ sbGuard: true }, "", window.location.href); } catch (_e) {}
      var overlay = stageEl && stageEl.querySelector(".sb-big-overlay");
      if (overlay) closeBigScreen();
      else if (typeof onGoHome === "function") onGoHome();
    });
    // 네트워크 끊김/복귀 안내
    window.addEventListener("offline", function () { toast("인터넷이 끊겼어요. 화면은 계속 쓸 수 있어요."); });
    window.addEventListener("online", function () { toast("인터넷이 다시 연결됐어요."); });

    // 모듈 자동 프리로드 (장비실 + 요일별 수업 + 줄넘기 기록실)
    loadCss("/sb-equip.css");
    loadScript("/sb-equip.js");
    loadCss("/sb-weekday.css");
    loadScript("/sb-weekday.js");
    loadCss("/sb-records.css");
    loadScript("/sb-records.js");

    return topbarRefs;
  }

  var openToolHandler = null;

  var SB_Core = {
    isActive: true,
    version: VERSION,
    prefs: prefs,
    savePrefs: savePrefs,
    audio: SB_Audio,
    fitTextInBox: fitTextInBox,
    toast: toast,
    makeQrDataUrl: makeQrDataUrl,
    showQrModal: showQrModal,
    openBigScreen: openBigScreen,
    prepareReadyStart: prepareReadyStart,
    closeBigScreen: closeBigScreen,
    registerModule: registerModule,
    getModule: getModule,
    ensureModule: ensureModule,
    mountShell: mountShell,
    setOpenToolHandler: function (fn) { openToolHandler = fn; },
    openTool: function (categoryId, toolId, subId) {
      if (typeof openToolHandler === "function") {
        openToolHandler(categoryId, toolId, subId);
      }
    },
    getStage: function () { return stageEl; },
    ensureFullscreen: ensureFullscreen,
    isPortraitViewport: isPortraitViewport,
    updateStageScale: updateStageScale
  };

  window.SB_Core = SB_Core;
})();
