/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 공통 코어 엔진 (sb-core.js)
 * 기준: RULES.md (v119 / 20261217-sb38)
 * ========================================================================== */
(function () {
  "use strict";

  var VERSION = "20261217-sb38";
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
    /* 출발음은 준비음과 따로 재생한다 (v117 사용자 결정).
       삐 1초를 2배속한 0.5초 파일(음량 10배+리미터)을 내장해 출발 신호로 쓰고,
       짧은 구간 신호는 같은 음색(928Hz 홀수 배음)으로 합성한다. */
    beep: function (dur) {
      if (!prefs.soundEnabled) return;
      try {
        var c = ensureAudio();
        if (!c) return;
        var d = dur || 1;
        var now = c.currentTime;
        var g = c.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(10, now + 0.008);
        g.gain.setValueAtTime(10, now + Math.max(0.03, d - 0.03));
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
          osc.frequency.setValueAtTime(928 * part[0], now);
          og.gain.setValueAtTime(part[1] / 10, now);
          osc.connect(og);
          og.connect(g);
          osc.start(now);
          osc.stop(now + d + 0.02);
        });
      } catch (_e) {}
    },
    whistle: function () { SB_Audio.beep(0.25); },
    /* 출발음 파일 재생 (0.5초, 음량 10배+리미터). 실패하면 같은 음색 합성으로 폴백. */
    playStartSound: function () {
      if (!prefs.soundEnabled) return;
      try {
        var c = ensureAudio(); if (!c) { SB_Audio.beep(0.5); return; }
        var playBuf = function (buf) {
          var src = c.createBufferSource(); src.buffer = buf;
          var limiter = c.createDynamicsCompressor();
          limiter.threshold.setValueAtTime(-3, c.currentTime); limiter.knee.setValueAtTime(0, c.currentTime);
          limiter.ratio.setValueAtTime(20, c.currentTime); limiter.attack.setValueAtTime(0.001, c.currentTime);
          limiter.release.setValueAtTime(0.08, c.currentTime);
          src.connect(limiter); limiter.connect(masterGain); src.start();
        };
        if (SB_Audio._startBuf) { playBuf(SB_Audio._startBuf); return; }
        var b64 = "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" +
        "gFGF/1ft0naCLUAqvA5QOJ+rAGB5Z7pcmG/j/xinf+WW+fjhb//3hvVeIDoIcADBzSeNUm/+yNajovgDKRAluxIu3/WpegTYBlwV" +
        "GVE2//9RQIiCSQV4av//+s4ImAagvpkse///cC1SXb//6SCJiCF4n1L///UGfhpRie///uTIKQLT///6whCGMBABrqgQKegW00Bc" +
        "MicVW1DkIIeZUIiqsBPDJK8/RX+ajvdrOaAJKgcOiIJE6bIpf/paJkMaBrYYfU+syJ5v/WpaSSJFgBCgLNiq7f/+olDUXKFNBaf/" +
        "/9kxzAGqo7DA3T///MAMWGJB///posdAoRDnof//6gmHEbIlr//9SxWA4Zxf//o9QEASSq2BQAWOQPhgADLGVPrEmcOrKmcpisqM" +
        "Cbz3hBPmLMH/+3LED4BQggFb7dJxwgJAK3WOTWpga9QSmm5UZlzoJ00CHhaABo1whOWEVL/9S0d2KwEogmpoo6d/+7skpZSBoiFx" +
        "Iq//+oyPhqAPSe///0RngCpmyzZ///zoCCm///61qSEKCBm///1Bhzk9///YvgsI+3//q6w5Nh4mAp0DQv+SNHkjdmRvgyFJGFmh" +
        "QuFUsIW5kDyx2InU//wp//94bwrxBdRlwChlCsz+tXqTUn0yYA94FEN0zAuf/STQ1lACNAWIbt//+kSQSQCiUP//61C/BtIvplpv" +
        "//zgNUK///u5kEkE0v///hwxbFHv//6h8htiP//19QZEegdAMAIoMMgAjDW4gtZ56Rz03GRmAUR6xCnRD7OH/jBcN21Oe6l1qOhC" +
        "HA750QcTqSL//dWswGuBgoYzaCCZXf/7cMQfgFBKAVnAboGR/MArfbpKOJ/+pakbmoXDhRCfZ///uPQTJD5V///uTgImpIGCa///" +
        "qOgPGo///qMqAW6DsP///wyUOAOHv//6x8BaaaP//6usLm2DnEQBH5Q8H/0T3XnPY9Oy59mEkNgYOSt2mXqj9SWUd7tSzDsndAvg" +
        "LAgBGQZFIEXUkUv/ZHUsfQAjYiy6JV/+10VqKIIUIe6kv//8zJIIYBS0v//9YzwBXmyz7///mQBAG3//6kETEL1iSpf//8U0NMON" +
        "///k0FrZ9v//X4dI9b+CIAaeQLCAADHKGWVSlr7bRmNO04IBajsQ9a0tXU/NqZjVL2tAv9aFBMhgeuBtDopRNX/+l0iZA53Gi61F" +
        "7/7M7VFMEFw56H//86Vg1IHfS///1DXCwovplpv//0QsrPf/+3LEMIBPagFd7dJwgeTAK7y9zPr//2Y6EAyfV///yiF1jjf//1D+" +
        "K8v//6vEzZXQiACSTCgXBFB4iisHhbDTToSTBZX0qMyZ75BTw3MXf3jK4c/94V/3hNrRKKMFLDRKxqk3/UtHsfBeoqzRSzv/1qWq" +
        "x8T6DDnn//+s6onwZM////uaA7pUQT///uF2n///1ruOETVv//+YBppz///mgaSe//+vxGrqCFJAA1lQsGAAIbZRE10q8jbqJ7ww" +
        "FU04EEafSMvfyNs7dyn5ZZl2S8NQA+QC00gxdSRfWk3Umgn0ygBnYOxNaCH/00kUqzIEkB9kf//6J4SMHGf///WRwXBpT7///qDL" +
        "R7//+t0g6hEv///HwJip///6ykLnS//+rxSzA6CQAaQYUCo4RfaspxIn5Wi0Yqy4FP/7cMRIgE9mAWHgbmHR98ArvA3QOnHroGjw" +
        "BG4fkF/lZgTfTQoJkwFnwMEpEiIaXkUl/9nS1qH2AsvIugzn//u7PWWAamhSiav//0SRCYUNiT///1DXBtkX0zzf//nQFgJv//+p" +
        "KoLVDQf///iWCBVP///UUw35P//6/D5Xv5EwBY9AcIAAMsYaazElcPLTP6w1pQEdToBJgsua7Gsa0ttcqMy51J0zAh4qgOKOFvPP" +
        "//o6lkcAAqIMuia//UtS7mgX+CkH2///QJEJOMwv///c8DOKiC///5wGqK///UqiK3Exf///iIDBUf///yiGwHv//q6g+JoxzMAN" +
        "vQGh/uag2SPQ3F4n1Za6xg4GiZoRZhT5SOxKK+vqQN+tVSygDUEB6hQbCRI1Sb/9LZIioGlNiSn1mRe/+pb/+3DEXgBPOgFd7dJR" +
        "QgxAKz3KSjiSKKRMgLmQUImzf//mBEQaWCuGr///qWKGA1E2lt///qOgR1H//92RMQnpMq///1heBOz///9Y1Ay6h//9fWF8XghS" +
        "MANJQKBAAB9FK30TCTXfyH2UO2AF47wLXpL1cNffxyI3Y7SKBH7OhugBECBlU4NzhmSeLqSP/UtuxuAo1FTNEFmf/2Z2qLISOkDU" +
        "v//84aieQcgPP///QGfBs8X0zzf//pA3INv//1rph+oqbf//8PIPaz///+fC65////qD8h4EAn0DApA884q5z6JpyeyjYxlGaF7M" +
        "I+8ETlEsn73dMmOgmpMwIGDcAG3bCgzi1f/TZepMdAGZYCfDdNAnP/oqWqgXwFh4LGzR2//9RSTFcCkE8///9yqDnBIGC1///ogH" +
        "//tyxHGAUCH/XeBugdIIP+s0DdA6Cyq///1ppGQFAAhyP///DJg7Z0////UNUMuI///9YYeLdEAEelEgiSIpIwlaZc5ecMHSTS/d" +
        "5c0MDiARO0+26zLJwOgF4SJ8LQJgPQemmmYazMpAJEMgxCA63/+h8Hkze7//WmmqgOwBKAJ8vv//+5Lg4AEig3//+JoB7m6z7///" +
        "UgJyb///+PyH///nC3///0Cj///8qcAAAAAkQoAAAQAAgAANkbjcjagVu/1cGJNAFAAqDf4mVUiTYIAf8DZKXAziQUxlcFBOBhMP" +
        "gYlH4uUpFbgPDIEASH3h+qQ5IoHxC4lMcZOAmA0jEgJDiT+Bg0AB04zZXJsZcMarIqMqZJ/kHFIAiESBFyDk+QEmimLlSWTP8mRC" +
        "4AIBBumpMzHPHGZHxZr/+3DEgoAO2f9x9ZaAE5c+6/s3UACy6XUnMf+eGPBuUNpCyZuaBbIyTICtGqjMf/kQSQbIuLnGQNHMDQ3T" +
        "Q1Vl0ompktqy7//w3REi4aG5gaF8QGIg5gaG6mHGNhD/sYoqRRRMS6cWjWiiYmqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tyxGYDwAABpBwAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=";
        var bin = window.atob(b64); var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        c.decodeAudioData(bytes.buffer.slice(0), function (buf) { SB_Audio._startBuf = buf; playBuf(buf); },
          function () { SB_Audio.beep(0.5); });
      } catch (_e) { SB_Audio.beep(0.5); }
    },
    whistleLong: function () { SB_Audio.playStartSound(); },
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
    /* 펑 소리: 사용자가 보낸 수류탄 폭발 파일. 뒤 무음(1.5초~)을 잘라내고
       음량 3배 + 리미터로 다듬어 내장했다 (v115). */
    explosion: function (volumePct) {
      if (!prefs.soundEnabled) return;
      var pct = Number(volumePct);
      if (!isFinite(pct)) {
        try { pct = Number(window.localStorage.getItem("dojang_bomb_volume_v2_pct")); } catch (_e) { pct = NaN; }
      }
      if (!isFinite(pct) || pct < 0 || pct > 200) pct = 100;
      if (pct <= 0) return;
      /* 효과음 우선: 펑 소리가 배경음악에 묻히지 않게 음악부터 멈춘다 */
      if (window.DojangBGM && window.DojangBGM.stopGame) window.DojangBGM.stopGame();
      if (window.DojangBGM && window.DojangBGM.stop) window.DojangBGM.stop();
      try {
        var c = ensureAudio();
        if (!c) return;
        var playBuf = function (buf) {
          var src = c.createBufferSource();
          src.buffer = buf;
          var limiter = c.createDynamicsCompressor();
          limiter.threshold.setValueAtTime(-3, c.currentTime);
          limiter.knee.setValueAtTime(0, c.currentTime);
          limiter.ratio.setValueAtTime(20, c.currentTime);
          limiter.attack.setValueAtTime(0.001, c.currentTime);
          limiter.release.setValueAtTime(0.1, c.currentTime);
          var g = c.createGain();
          g.gain.setValueAtTime(pct / 100, c.currentTime);
          src.connect(g);
          g.connect(limiter);
          limiter.connect(masterGain);
          src.start();
        };
        if (SB_Audio._boomBuf) { playBuf(SB_Audio._boomBuf); return; }
        var b64 = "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" +
        "UsTlgwpkWyxsvScJhJFjxawwch8CILCYJZ4/S9L5ASeBQqSixJ/GCpEBNzQVFST62dZI1WKC3pCSM0K9oFPCxI0K//rFDX9lTEFN" +
        "RTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV" +
        "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tSxOkDCrCLGCwwcME7iiHJ" +
        "rDAgVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV" +
        "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV" +
        "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+1LEzwPLVErcbWWBgAAANIAAAARVVVVVVVVVVVVVVVVV" +
        "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV" +
        "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV" +
        "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==";
        var bin = window.atob(b64);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        c.decodeAudioData(bytes.buffer.slice(0), function (buf) {
          SB_Audio._boomBuf = buf;
          playBuf(buf);
        }, function () {});
      } catch (_e) {}
    },
    /* 준비 음성: 사용자가 고른 고정 파일(낮은 여성 목소리, 음량 50배+리미터, v116).
       기기 TTS 대신 이 파일을 재생하고, 실패하면 TTS로 폴백한다. */
    playReadyVoice: function (onEnd) {
      var done=false;
      var finish=function(){ if(done) return; done=true; if(typeof onEnd==="function") onEnd(); };
      if (!prefs.soundEnabled || !prefs.speechEnabled || clampNum(prefs.speechVolume,0,100,100)<=0) { window.setTimeout(finish,10); return; }
      try {
        var c=ensureAudio();
        if(!c) throw new Error("no audio");
        var playBuf=function(buf){
          var src=c.createBufferSource(); src.buffer=buf;
          var limiter=c.createDynamicsCompressor();
          limiter.threshold.setValueAtTime(-3,c.currentTime); limiter.knee.setValueAtTime(0,c.currentTime);
          limiter.ratio.setValueAtTime(20,c.currentTime); limiter.attack.setValueAtTime(0.001,c.currentTime);
          limiter.release.setValueAtTime(0.1,c.currentTime);
          var g=c.createGain(); g.gain.setValueAtTime(clampNum(prefs.speechVolume,0,100,100)/100,c.currentTime);
          src.connect(g); g.connect(limiter); limiter.connect(masterGain);
          SB_Audio._readySrc=src;
          src.onended=finish;
          src.start();
          window.setTimeout(finish,2000);
        };
        if (SB_Audio._readyBuf) { playBuf(SB_Audio._readyBuf); return; }
        var b64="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" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqq//tUxFKDwAABpAAAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKgDwAABpAAAACAAADSAAAAE" +
        "qqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAA" +
        "ACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tU" +
        "xKoDwAABpAAAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqpMQU1F" +
        "My4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSA" +
        "AAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAAB" +
        "pAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq" +
        "qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";
        var bin=window.atob(b64); var bytes=new Uint8Array(bin.length);
        for(var i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
        c.decodeAudioData(bytes.buffer.slice(0),function(buf){ SB_Audio._readyBuf=buf; playBuf(buf); },
          function(){ SB_Audio.speak("준비",finish); });
      } catch(_e) { SB_Audio.speak("준비",finish); }
    },
    stopReadyVoice: function () {
      try { if (SB_Audio._readySrc) { SB_Audio._readySrc.onended=null; SB_Audio._readySrc.stop(); SB_Audio._readySrc=null; } } catch(_e) {}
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

  /* ── 공통 준비 단계 (제3 원칙 4번): 준비 음성·텍스트 → 1초 뒤 출발음 0.5초 → 바로 활동 진행.
        음성이 꺼져 있어도 준비 텍스트 단계는 유지한다. */
  function prepareReadyStart(opts) {
    var o = opts || {};
    var gapMs = o.gapMs != null ? o.gapMs : 1000;
    var useVoice = o.useVoice !== false && prefs.soundEnabled && prefs.speechEnabled &&
      clampNum(prefs.speechVolume, 0, 100, 100) > 0;
    var cancelled = false;
    var timerA = null;
    var timerB = null;
    function cancel() {
      cancelled = true;
      window.clearTimeout(timerA);
      window.clearTimeout(timerB);
      SB_Audio.stopSpeech();
      if (SB_Audio.stopReadyVoice) SB_Audio.stopReadyVoice();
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
    SB_Audio.playReadyVoice(enterGap);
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
    verNote.textContent = "새 스케치북 v119 (" + VERSION + ") · 1280×800 고정 무대";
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
