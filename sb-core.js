/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 공통 코어 엔진 (sb-core.js)
 * 기준: RULES.md (v122 / 20261217-sb44)
 * ========================================================================== */
(function () {
  "use strict";

  var VERSION = "20261217-sb44";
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
        if (audio.effectVolume != null) out.effectVolume = clampNum(clampNum(audio.effectVolume, 0, 500, 10) * 10, 0, 200, 100); /* 옛 기준 10% = 새 기준 100% */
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
      if (!raw) return Object.assign({}, DEFAULT_PREFS, legacy, { effectVolumeV2: true });
      var saved = JSON.parse(raw) || {};
      /* 스케치북에 아직 없던 항목은 옛 설정에서 복원하고, 있던 항목은 스케치북 값을 유지 */
      var merged = Object.assign({}, DEFAULT_PREFS, legacy, saved);
      /* 효과음 음량 기준 변경: 옛 10% 크기가 새 100%. 기존 저장값을 환산해 갑자기 커지지 않게 한다 */
      if (saved.effectVolumeV2 !== true && saved.effectVolume != null) {
        merged.effectVolume = clampNum(clampNum(merged.effectVolume, 0, 500, 10) * 10, 0, 200, 100);
      }
      merged.effectVolume = clampNum(merged.effectVolume, 0, 200, 100);
      merged.effectVolumeV2 = true;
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
      audio.effectVolume = clampNum(prefs.effectVolume, 0, 200, 100) / 10; /* 옛 화면 기준값으로 되돌려 저장 */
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
    var vol = prefs.soundEnabled ? clampNum(prefs.effectVolume, 0, 200, 100) / 1000 : 0; /* 새 100% = 옛 10% 크기 */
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
      if (SB_Audio.preloadPrepSounds) SB_Audio.preloadPrepSounds();
    },
    tone: tone,
    click: function () { tone(740, 0.055, "triangle", 0, 0.22); },
    tick: function () { tone(880, 0.07, "sine", 0, 0.28); },
    /* 반응 도전 텍스트가 바뀌는 소리: 기존 tick을 5배로 키우고 리미터로 찢어짐 방지.
       반응 도전에서는 출발음 대신 이 소리가 시작 신호다 (사용자 직접 지시 예외). */
    reactionTick: function () {
      if (!prefs.soundEnabled) return;
      try {
        var c = ensureAudio(); if (!c) return;
        var now = c.currentTime;
        var osc = c.createOscillator(); osc.type = "sine";
        osc.frequency.setValueAtTime(880, now);
        var g = c.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.28 * 5, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
        var limiter = c.createDynamicsCompressor();
        limiter.threshold.setValueAtTime(-3, now); limiter.knee.setValueAtTime(0, now);
        limiter.ratio.setValueAtTime(20, now); limiter.attack.setValueAtTime(0.001, now);
        limiter.release.setValueAtTime(0.08, now);
        osc.connect(g); g.connect(limiter); limiter.connect(masterGain);
        osc.start(now); osc.stop(now + 0.09);
      } catch (_e) {}
    },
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
    playStartSound: function (preloadOnly) {
      if (!prefs.soundEnabled && !preloadOnly) return;
      try {
        var c = ensureAudio(); if (!c) { if (!preloadOnly) SB_Audio.beep(0.5); return; }
        var playBuf = function (buf) {
          var src = c.createBufferSource(); src.buffer = buf;
          var limiter = c.createDynamicsCompressor();
          limiter.threshold.setValueAtTime(-3, c.currentTime); limiter.knee.setValueAtTime(0, c.currentTime);
          limiter.ratio.setValueAtTime(20, c.currentTime); limiter.attack.setValueAtTime(0.001, c.currentTime);
          limiter.release.setValueAtTime(0.08, c.currentTime);
          src.connect(limiter); limiter.connect(masterGain); src.start();
        };
        if (SB_Audio._startBuf) { if (!preloadOnly) playBuf(SB_Audio._startBuf); return; }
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
        c.decodeAudioData(bytes.buffer.slice(0), function (buf) { SB_Audio._startBuf = buf; if (!preloadOnly) playBuf(buf); },
          function () { if (!preloadOnly) SB_Audio.beep(0.5); });
      } catch (_e) { if (!preloadOnly) SB_Audio.beep(0.5); }
    },
    whistleLong: function () { SB_Audio.playStartSound(); },
    /* 종료음: 사용자가 고른 0.5초 파일(음량 10배+리미터, 출발음과 비슷한 크기)을 내장해
       모든 종료 지점에서 재생한다 (v120). 기존 차임(880·1174·1568Hz)은 쓰지 않는다. */
    endChime: function (boost) {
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
        if (SB_Audio._endBuf) { playBuf(SB_Audio._endBuf); return; }
        var b64 = "UklGRoqsAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAATElTVBoAAABJTkZPSVNGVA4AAABMYXZmNjIuMTIuMTAyAGRhdGFErAAAAAAAAAAAAAAAAAAA" +
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcAncFHgf0CC0Mkw66D0YSrhWZFwkZ7BuVHqYfVSF4JJom" +
        "3SfXKosuNjCIMZ40JTezNz45QjwePV48HT7ZQPtAYEEmRctH1kZESJlMNEz3SN5M4VIcT11MaVkiXE4rcNfwoISfrqvPpnqfmaMrpqef85u8ngKenpn+mZ6c" +
        "OZroltWXbJdnkrWPMpEekKyMKI02j0KNyItpj+iReo8lj1GSFZG/jBWOMpHLjYeL8ZGWlLqMAYw/ljuRAIAhmxn70V7/f3dwsWlIdFt1kG2rbxV3/XWJcuV1" +
        "YnifdE5zJ3fed7l1gnhefeJ8KHvifZh/q3zNe1V+o3ygd3J3nXn/dpd0RXhIeiZ2k3Udent3DXA9c1B6PnOSbE18/39JPy3OboPDgG6SPo6uha+LgpDWif6F" +
        "W4rgip+Gx4fsi0uKOocJiaOJ64R5gt+ErISZgaGCqoVphEaDo4cYizSJLokGjYSMbYj6idKNAYu/iHSPApOSi4KKJZVukQCAO5gw9q5b/38scUlpkHNAdV5t" +
        "325edqB1/nEYddd3RnS4coV2i3drdQV4Fn30fDl78H3/f159fXxAfwx+LHn3eD97g3iedeh4+nq3dp11/Xmkd+1vbnKoeR1ztWuDev9/9kJf05KGwYHCk6yQ" +
        "9IeHjdqSt4yqiOOM1I24iaCK0o6OjXWKHIzxjH2I34UhiCWIFoXYhdeIvIdjhmeK6o0ajMGLZo8Uj+SK+4vCjxeNZYqUkGGUFI0ni3GVl5KlgMqVUfFbWP9/" +
        "zXGhaFRyZHRJbPVsKnSNc49vFHK7dCdxH296cnJzHHEec9F3rHeodd13xXkdd9N1LHgLdy9ygXHAc6pxB288cr90IXEOcIN0/XLGa+1tcnUFcIJoaHbQfXpF" +
        "/djzisCDoZV3k3uKY4/9lDePzYq+ju2P1otejISQeY8/jKeNn45Nim+HhYmsiZSGC4cDiguJe4c6i9mOIo2GjAyQ9o+1i2+MP5DTjcyKnJDMlLeNIIs2lVmT" +
        "JYFWk3LsA1X/f9tyqWgVctR0vWzdbCd08nPObxNy9XSNcURvhXK5c15xG3Pjd/t34XXtdwB6d3f7dUl4aneLcpxx6HMHcjZvOXL7dIFxHXCNdHVzJmzAbX51" +
        "snCdaLN1tn6OSZndmozbggGVxJNritCO1ZRnj5uKXY7ej86LB4xAkHePJIxdjYqOXIpBhzyJnImChr2Gx4n+iEeH04qljhiNRIzCj/WPsYsbjAiQ442YihqQ" +
        "upTzjb+KqZTRk4KB45CY54hR2X/hc7RoxHEydShtu2wSdEV0/28Achp14nFZb3py53OLcQhz3Xc0eAJ243cgerh3CnZOeK930XKecfVzSXJObxpyFnXGcRlw" +
        "dXTLc3Jsf21ndT5xqGjcdFx/cU1T4oeOJoJvlC2Uh4pgjsaUtY+Qih6O7Y/ti9aLGJCXjyyMN42Vjo+KPYcbia2Jm4adhq+JGIlAh5eKl443jTCMno8WkNWL" +
        "9Yv2jx6OlYrDj8uUXY6Rij+UZ5QfgsSOzeLMTV1/vnSgaEJxWHVtbXBsx3NldAhwwHEKdQdyRG9AcuhzjnHHcqR3O3j3dap3D3rNd/B1JHjFd/ByenHVc2Ry" +
        "Q2/ScQV153HubzV09nOhbB1tI3WlcaFo43O3fx1RIee/kKaB85OxlM2KE47PlCWQq4r8jRmQK4zIiwuQ1I9WjC+NuY7jilyHGInaidGGmYaziU+JVod3iqCO" +
        "b406jI+PT5AXjOeL9I9tjrCKhI/olNuOhYrlkweV4oLgjBre5UmwfoZ1iWipcGh1pG0abGdzdHQHcHJx53QfciNv+HHUc4ZxfXJadzF45HVld+t503fMdel3" +
        "zHcDc0pxp3NtcjFvgXHkdPxxv2/lcxJ0x2y1bMx0+nGZaORy6n+eVPjrJJNAgXSTOJUmi9CN2pSckNaK4o1KkHaMxIsFkBSQjowxjeGOPIuFhxeJDYoQh6GG" +
        "t4mKiXiHXIqqjq2NSYyFj4mQYYzhi/aPvo7TikaPApVej4OKiZOblbKDJIt02d5F4H1OdnxoD3BrdeBtyGsEc310CXAjcb90NnIGb61xvnN+cTJyD3cpeNJ1" +
        "IXfEedl3qXWvd813GHMfcXVzd3Ihby1xv3QRcpFvk3ModPFsU2xudEtyn2jncf9//VfY8K6V7YDqkrWVhYuNjdyUE5EDi8iNdZDAjMCL+Y9SkMOMMI0Ej5aL" +
        "rocXiTmKT4emhrqJwYmYh0KKr47njVqMdo+9kKmM3Yvxjw2P+YoLjxOV34+FiiaTIZaOhI6J4dTCQe98F3d/aHRvbHUibn9rnnKGdBBw23CXdFJy8W5ncatz" +
        "fXHxccZ2InjGdeF2o3nnd491eHfTdzVz/HBIc4VyGW/kcJt0LXJub0hzQXQmbfxrEnSecrdo9nD/fz1bu/VZmKSAUJInluWLRY3PlH+RLoujjZSQBY26i+OP" +
        "g5DxjCeNGo/ii9CHDIlZioWHo4auieqJr4caiqWOFI5hjFqP4ZDljMyL249LjxaLv44QlVCQg4q0kouWYIUNiF7Qkz3xe+13nWjqbnd1dm5Ma0pyn3QscKZw" +
        "gHR9cvBuNHGmc5FxwnGOdit40XW5dpN5CHiOdVZ36ndoc+9wLnOmcipvsXCKdF1yZm8Pc2p0cm3Ba8hzBHPraCNw/39sXp36EptYgJSReZY0jO+MqZTWkUmL" +
        "a42akDSNn4u4j6GQEI0JjRqPHIzih+2IZIqph4+Gj4kCiriH44mHjjOOWowtj/KQFI2xi7WPeo8ni2uO+JS0kHyKMpLdljGGpIbpy1M52nrLeNNoam6Cdddu" +
        "KGv6cbx0VXB6cG10sXL8bghxqXOtcaBxXHY8eOZ1mHaGeS14k3U6dwR4oHPpcBdzy3JAb4BwenSRcmRv2nKRdMRtjGt4c2RzLGlXb+Z/eGGE//KdIIDRkMWW" +
        "i4yYjH2UKZJnizGNnJBnjYuLiY+7kC+N74wYj1aM+IfNiG2KzId/hnCJGIrDh66JaY5OjliMAY8DkUeNmIuOj6OPQIsYjt+UFpF/irKRI5cJh2OFjMf3NJ15" +
        "pHkVaeVtg3U3bwtrp3HUdH1wUHBVdOFyCG/bcKVzyHF/cSd2RXj5dXV2c3lQeJl1GXcZeNhz5XD6culyWm9QcGV0wXJlb59ysHQYbl9rI3O8c3RpkG60f1xk" +
        "aAT1oAOACJAIl+iMSoxKlH2Sjov7jJuQmY15i1uP05BTjdeMFY+OjBKIsohzivOHcYZQiSyK0Yd8iUaObI5ZjNeOD5F8jYaLZI/Nj1yLyI28lHmRiYozkVuX" +
        "6IdGhEXDiDA+eHR6YmlkbX51mm/xak9x5nSrcCpwOXQPcxlvrXCgc+RxXnHvdU14DnZVdmB5c3ikdfl2K3gRdORw33IGc3NvJHBLdPFyaG9mcsx0bm41a8py" +
        "CnTIadVtbH8dZ00JHqQAgDaPQ5dNjQCMEZTMkriLxYyUkMuNaYspj+WQdY2/jAiPw4wqiJCIcooViGKGKIk5it+HRokbjoGOWIyljhKRqY1vizGP7I93i3ON" +
        "jpTQkZOKqJB9l8CIQYMTvwYswXZIe8hp7mx7dQpw7GoEcQF15HARcCV0SnM6b45wpHMPclFxx3VjeDR2RnZZeaR4v3Xpdkt4WnT1cNFyM3OibwlwP3Qwc4Nv" +
        "PnLzdNVuJWuBcmh0MWo1bSN/yWkvDlunAIBLjl2Xo42ki7+TBZPUi3qMdpDqjUiL347hkISNk4zmjuGMMIhciFqKIIg+huqILorVh/2I2Y1/jkGMXY78kMGN" +
        "RIvnjvOPfIsNjUSUDpKPigyQf5eFiUiC7rp4JzZ1KXxOapBsg3WOcABrzXAvdTlxEnAodJlzdW+HcL1zUnJecbJ1jHh0dlJ2aXnuePV19HZ+eLt0InHbcnNz" +
        "628KcEh0h3O5by9yL3VWbzFrTHLWdLpqs2zhfmlsEROoqgCAQY1Yl+aNNotQkyKT2YsYjDuQ740Ri36OwJB8jU+Mqo7kjB+IDYgoihWICIaUiAuKu4egiH6N" +
        "Z44bjAKOz5DIjQyLiY7kj3aLlozjkzuSgophj2eXO4pggdm23iKTcw998GpDbJN1IXEna55wYXWYcSBwMXTxc7tvi3Dbc5xydXGmdbx4vXZkdn55O3k0dgF3" +
        "tHgjdVdx6HK3czhwDnBTdN5z9G8hcmZ1229FaxRyO3VKaz5sjH7ibu4XHa4fgDaMS5cxjtWK35I/k+uLwIsDkPuN5ooljqeQgY0ZjHeO9IwhiM+H/okbiOCF" +
        "TIj2ibCHVYgzjWCOCYy5jbGQ4o3qij6O5Y+GizuMkpN5kpOKzY5XlwuLsYDxsicerXHLfYNr3mt/dZZxO2tVcHF13XEWcBl0J3Tnb25w1nPFcm5xdnXEeON2" +
        "V3ZreWJ5UHbsdsF4YnVpcc9yz3NhcO1vL3QIdAlw63FtdTZwOWuwcWx1t2uoa/R9CHG5HNOxkoBXi1yXsY6qipqSiJMwjJ2L9483jvSK+425kLmNGIxyjjKN" +
        "VYjEhwaKUIjvhTWIDIrYhzyIFI2EjiaMno26kCWO+Iodjg6QxIsOjGOT2pLUimaOX5cCjE+AQa9cGX1vUH4CbF1rOnXmcTFr5m9YdQBy7G/aczd0828zcK9z" +
        "0HJMcSZ1p3jpdix2NXlleU52tnateIV1YXGYcshzcHC2b/BzGHQMcJxxU3V2cBtrMnF7dRNsCWs0ffNybyG2tT2Bjop1l0ePmopfkt6Tj4yNi/iPh44Wi+ON" +
        "2pABjiuMeY58jZ+IzYcbipSIEoYuiDGKEog2iP6MsI5WjJSNzpB4jhmLB448kBOM8os9kz+TKosOjmaXA40ZgLqrgxQbbbd+gGzWauR0K3Ina3BvLnUacrtv" +
        "knM9dPpv9G96c9FyI3HMdIF46nb5dfZ4YHlIdn52jnihdVdxW3K5c3pwfW+ncyB0CXBKcTF1sXABa69wf3VvbHRqY3yxdBUmurkLgsaJg5fij5SKJpIwlPKM" +
        "hIv5j9WOPYvLjfeQS44+jIGOxo3piNaHLIrYiDWGJYhRikuIMYjpjN2OhYyKjd6QyI49i/GNaJBijNiLEpOjk4aLvI1hl/+NAIBXqKYPk2oMfwhtV2qGdG5y" +
        "JWv5bgN1N3KOb0hzP3QGcLZvQ3PRcgBxdXRWeOl2zHW3eFt5RXZFdmx4vXVScSFyqXOJcEhvYHMkdA5w+3AKde9w7moucHp1z2ztaYl7SnarKtS99oL+iISX" +
        "fJCTiuaRepRXjXmL8Y8fj2SLso0PkZGOU4yCjguOM4nehziKGIlahhuIboqEiC2IzYwCj7SMe43nkBWPYIvWjY2QsYzBi+GS+5Pmi2iNTJfyjgCAE6XECu1n" +
        "VX+hbeNpJnS0ci5rjG7WdFhycG8Dc0V0G3CAbxJz2XLncCZ0NHj0dqt1gXhdeU92GnZUeON1W3HwcaFzpXAibyBzM3QicLpw7XQ6ce9qvG98dUBtfmm0es93" +
        "Ly8AwvWDKIhmlwiRi4qUka+Ur41li9iPVY9+i4eND5HHjlqMc445jm2J14cxikOJbYb8h3OKp4gXiJ6MEY/PjF6N2JBLj3OLp42YkOqMmouUkjiUMowFjRmX" +
        "yY8AgOSh4AU0ZaF/WW6OadVzCnNSazFuuXSRcmZv0XJfdERwYm/1cvVy5nDrcyB4EXeedVx4b3ltdgB2S3gXdndx03Gkc89wDm/xck10R3CMcNx0jXEEa1dv" +
        "hHXAbSxp5Hk4eaYzQMYIhUqHM5eLkX2KM5HTlP+NRouwj4GPkYtVjQaR845XjFWOW46dicaHG4pjiXmG1odsisOI/YdkjBeP5ow5jcGQe4+Ei3WNm5AhjXKL" +
        "RJJtlH+MpIzalpWQFYDTnvkAW2LcfxxvQml/c2BzgGvebZx0yXJkb6BydXRzcEhv1HINc+lwsXMLeC93lnU5eIJ5j3bqdUB4THaWcbVxqXP7cABvwHJmdG9w" +
        "YnDCdOJxH2vzboR1QW7laA55fnoGOJjKQIZxhvSWDZJ8itKQ8pRSji6Lh4+qj6mLJI34kCGPWow6jn+O1Im6hwmKh4mKhrKHZ4rliOmHLowajwONGY2qkKqP" +
        "mYtDjZuQWo1Si/CRnZTUjE2MkpZbkUWA6psX/Fpf+3/jb/xoIXOuc7Frim12dP9yZW9scoV0oXAwb7FyJ3PscHZz8HdMd451EniNea521nUveH52tnGWcadz" +
        "JXHxbotyeHSYcDZwp3QwckBrkm56dcBuqWgveKB7TjwHz5+HoIWnlo+SgopvkA2VqI4ci1mP0Y/Ei/WM6ZBPj2CMHo6cjguKs4f1iaeJnoaPh16KBYnXh/WL" +
        "HI8fjfyMj5DYj7OLFI2YkJWNNouckcWULY38i0GWGpKNgCeZM/c0XP9/s3DEaLxy+XPoazptTHQ2c2pvOXKWdNJwHW+Mcj5z9HBDc9h3a3eOde53m3nSdsh1" +
        "Inizdt9xgHGnc1Zx725cco50yXAUcIx0g3JsazhubXVKb4VoVHekfIFAh9MYic6EQ5YGk4eKA5AWlfaOBIsij+2P2Yu9jMqQb49fjPiNro44iqKH0Ym5iaiG" +
        "Y4dGihaJu4ewiw6PMI3SjGOQ9o/Ai9iMgpC/jRKLN5HclHmNpYvblb+S2IB7lk/y+Fj/f5pxomhkclF0Nmz/bC90e3OGbxlytHQYcR1venJpcxNxIHPOd513" +
        "oXXgd7t5D3fQdSh4+nYdcn9xunOacQBvP3K1dA9xDHCDdOhys2v2bXF15G9/aI52nn2pRBHYoorwg8KVZ5N9in+PA5Uvj9iK0I7uj9mLcIySkHmPRoy3jaWO" +
        "TYp6h5SJsomahhyHEooQiYiHT4vjjieNlYwdkPqPuYuEjE6Q043ZiriQ0pSxjTaLVJVCkxqB25Nu7axV/3+jcqRoH3K9dKRs32wmdNtzwG8Tcuh0eHE6b4Jy" +
        "qHNOcRpz3Xfrd9J153fyeWJ38nVBeFZ3eHKWceBz9HEsbzhy73RscRpwinRdcxJsyW1+dZBwl2jXdYx+wEir3ECMCIMhlbWTbIrtjtyUXY+iim+O3o/OixeM" +
        "SpB2jySMaY2LjlaKRodIiZqJg4bJhtGJ/4hOh+WKq44WjUyMzo/xj6qLKIwPkNuNnoowkLqU4o3Mir+Us5NngVmRj+hBUup/s3O3aNxxJnUabcVsHHQ6dP1v" +
        "DHIYdddxWm+EcuVzh3ERc+R3MHgAdut3IXqxdw12U3ind8lyo3H5c0RyUG8mchd1v3EfcH90wHNobJFtcnUmcapoDnVEf69MXeEcjkOCiZQTlHuKco7FlKGP" +
        "jYomjuaP4YvaixyQjI8mjDuNjY6BijqHHYmliZGGoIawiRCJPYegipeOLY0xjKGPDJDLi/eL948PjpGK04/FlEWOmIpRlEaU+oEqj8LjkE5+f5R0p2hgcVV1" +
        "Ym2BbNlzYnQJcNBxD3UDckpvT3Lpc5Fx1nKydz14/XW4dxR6ynf3dS54xXfrcoFx3XNfcklv4nELdeJx929DdPFzmGwybTN1knGiaBh0qn9jUCnmSJC9gQuU" +
        "lZS/ih+OzJQOkKWKAY4RkB6MyIsOkMSPTIwvjbGO0opUhxaJ0YnEhpmGsYlEiVKHfYqcjmKNN4ySj0WQCYzpi/WPXI6pio+P4pTCjoaK9ZPmlLeCPY0I37BK" +
        "1n5gdY5oynBmdZptK2x7c3J0CXCBce50GnIpbwdy2HOIcYxyanc0eOl1dHfyedR303X2d8l3AXNVcbBza3I1b5Bx63T4ccdv9XMNdMBsy2zedOtxm2gWc+V/" +
        "71P/6qiSUoGNkxuVFIvajdiUg5DMiuaNP5BmjMSLBJAHkICMMI3YjiqLe4cYiQGKAoeehraJfYluh2GKqI6fjUSMhY97kFGM4ov1j66OyYpUj/2UQo+CipuT" +
        "fpWGg3iLX9qvRg1+J3Z/aC5wbnXVbdhrGXN8dAlwNXHJdDJyDW+9ccRzgXFCch93LHjWdTB3z3nad7N1u3fOdxdzKXGBc3hyJG9Accd0DnKbb6dzJXTpbGhs" +
        "hHQ9cqBoG3L/f1RX3u8plfuABJOblXCLl43alPuQ+YrMjWuQsIzBi/uPRZC2jC6N/Y6Bi6WHFokxikKHpIa6ibaJkYdGiq6O241WjHmPs5CajN6L8o//jvGK" +
        "F48QlcWPhoo5kwiWYYTbicvVlkIife12fGiTb2x1E26Ma7FyhHQMcOdwoXRLcvNudXGtc31x+3HSdiF4x3Xudql54neSdYF3z3ctcwFxT3OBchpv8HCgdCRy" +
        "c29Xczt0GG0LbCF0jXKsaCJx/3+YWsD00Je0gHKSFJbTi1iN1ZRukSiLrI2QkPmMvYvqj3yQ7IwqjRmP1YvLhw+JVYp7h6aGs4nkiayHIoqqjg2OYoxgj9yQ" +
        "3IzSi+OPQo8Ri9COFJU8kIWKzpJ5ljiFWohF0Wo+JHzAd5RoBG9ydWFuVGtYcph0JXCucIN0cHLtbjxxpXOJccpxmHYneMt1wHaUef53i3Vcd+N3XHPtcDFz" +
        "nnIkb7hwi3RRcmZvGXNidGFtymvTc+5y3mhLcP9/yl2i+YWaaIC8kWuWJIwAjbSUx5FEi3iNmZAsjaWLwo+bkAuNEY0bjxGM34f1iGOKoYeUhpeJ/4m3h++J" +
        "jo4sjl2MN4/xkAyNtou/j3CPI4t9jgGVoZB9ik6SzpYHhumGy8wuOhN7n3jGaIFuf3XCbi9rCnK1dEtwgnBxdKVy+m4RcalzpnGmcWd2OnjidZ52iXkleJF1" +
        "PncAeJVz6XAbc8RyPG+KcH50hnJkb+ZyiXS1bZdriHNQcx9pf2/vf99gif5anSmA+pC4lniMqYyFlBqSYYs8jZyQXI2Ni5KPtJApjfWMGo9LjPSH1IhrisWH" +
        "gYZ2iRSKwYe4iW+OSY5YjAqPAJE8jZ2Llo+bjzyLJ47jlAORfIrMkRWX3IahhWnI1zXgeXh5BWkBboN1I28Qa7dx0HR0cFpwWXTXcgZv43Cmc8FxhXEydkN4" +
        "9HV8dnh5SniXdSF3FHjOc+VwAXPlclRvWnBpdLhyZW+rcqx0B25nazRzqnNlabhuv3/NY20DV6AHgDCQ/ZbXjFmMVZRtkoiLBo2bkJCNfYtkj86QTY3ejBeP" +
        "g4wMiLeIc4rqh3WGV4kqis+HiIlMjmeOWYzfjg2RcY2Ii22Pxo9Xi9eNwpRmkYaKS5FPl7yHfYQfxG0xh3hLelNpfm2AdYZv9mpiceJ0onAxcD50B3MXb7Zw" +
        "oHPecWZx+nVNeAl2XHZkeWx4oXUAdyd4BnTkcORyAHNvbyxwT3TocmhvcnLIdFxuPWvccvtztWn3bXt/lGZRCHqjAIBgjziXOo0NjB6UvpKwi9CMl5DCjWyL" +
        "Mo/jkHCNxYwNj7mMJoiXiHOKDohlhjCJOYrch1SJI45/jliMr44SkaCNc4s8j+iPcouEjZmUwJGSisWQeZeWiHWD6b/uLA93HXuxaQZtenXzb+tqEnH7dNhw" +
        "FXAodD1zM2+UcKJzBXJTcc51XXgrdkh2WXmZeLl163ZCeEp08XDTcihzl28NcEB0InN8b0Ny6nS+bidrjnJTdBpqUG0xf0NpNQ20pgCAfY5cl5SNuIvSk/yS" +
        "z4uLjH6Q5Y1Ri/GO5ZCEjZyM747djDGIaIhiiiGISIb4iDOK24cOieiNgo5JjG6OAZHAjU6L+I71j36LIo1UlAWSkYoskIOXX4l6gsK7YyiFdfp7MmqhbIF1" +
        "cXD5atZwI3UlcRBwJXSHc2Zvh3C1c0JyWXGzdYF4ZXZMdmN53Hjnde52cXildBZx2HJkc9pvBnBDdHNzrG8vch91Om8ra1RyvHScasps7X7kaxcS/6kAgHmN" +
        "X5fcjU+LaJMek9mLL4xJkO+NHouVjsqQgo1gjLiO54wliCCIM4oaiBSGpogUisGHtIiSjW2OI4wVjtiQxo0Yi52O6I92i66M9pMykoSKgY9slxWKiYGmt8wj" +
        "63PjfNFqVGyVdQZxIWuqcFt1inEhcDR04nOxb4xw2XOScnJxq3W3eLR2ZnZ9eS95K3YEd7B4FHVRcetysHMucBJwVnTTc+5vKnJhdcdvR2smci91NWtbbKZ+" +
        "bW73FmKtDoBjjEeXGY7givCSNJPdi8qLBZDvjeeKLI6jkHeNHIx4juaMFojUh/+JEIjdhVOI8omqh1mIOo1ZjgSMv42vkNSN6YpGjt2Pe4tFjJ2TZJKIiuOO" +
        "VJfbisuAsLMcHxlyrX1sa/pri3WFcT1ranB1ddhxH3AjdCN05W95cN5zxnJ3cYZ1yXjhdmB2dHlheVB29XbGeF11bHHYctBzXnD5bz10B3QKcPtxcXUocEFr" +
        "y3FndadrymsZfqRwxRsNsXOAf4tWl5KOrIqjknaTHoyei/WPJ47tiv+NspCpjROMbY4fjUeIwYcBikCI54U0iASKzIc7iBWNeI4djKGNtZAVjvGKHo4CkLSL" +
        "EYxqk8SSxIp1jlqXzotdgPivUhrzbzl+6Wt6a0x12nE2a/5vYnX9cfVv6nM4dPRvQnC4c9ByVXE4dbB46nY2dkN5aXlRdsV2s3iBdWZxpHLLc3BwxG/+cxl0" +
        "DXCscVt1bHAia05xenUCbClrXX2WcoEg7LQVgbWKcJcmj5uKa5LMk3uMj4v4j3WODIvmjdOQ8Y0mjHaOa42NiMqHFoqFiAqGLogpigSINYgCjaeOSoyUjcmQ" +
        "Zo4RiwiOM5AAjPWLRJMrkxiLHo5kl8+MIYBqrH4VmW2lfmds8Wr2dB9yKmuJbzp1F3LGb6JzPnT7bwFwhXPRcixx4HSLeOp2BXYEeWN5THaJdpV4nHVacWdy" +
        "vnN6cIpvuHMddAxwW3E6dadwBmvKcIB1XWyRao98XXQqJei43YHsiYGXwY+TijCSHpTdjIWL+Y/DjjSL0I3wkDqOOYx+jraN2YjThyeKyYguhieISoo9iDGI" +
        "7YzSjnqMiY3ZkLmONIvzjV+QUYzcixuTj5Nyi8uNYpfMjQGAAqmfEBhr/X7tbHBqmXRgcidrEG8MdTNymm9Xcz10BHDCb09z03IGcYZ0YHjodtR1w3hceUd2" +
        "T3ZzeLd1U3EscqxzhXBSb21zI3QOcAxxEXXjcPBqSHB7dbtsBmq0e/t1wCkAvceCJomGl12QlIr0kWyUQ41+i/SPEo9di7uNC5GFjlGMhY7/jSWJ34c5ig6J" +
        "VYYeiGuKeogxiNaM/Y6tjIGN5pAIj1yL3o2JkKOMyovskuyT14t8jVaXxY4AgLulvQt0aEZ/fm33aTZ0oXIpa5xu3HRPcnFvDXNCdBNwiG8bc9Zy6HAzdDd4" +
        "7naudYh4WXlMdh92VXjXdVVx93Gfc51wJ28pcy10G3DFcPJ0J3Hras9venUobZFp3HqBd0guK8HCg1WIb5fwkI+Kp5GnlKCNaYvfj02PfIuTjRKRv45ajHiO" +
        "NI5jidqHNIo9iWyGBIh0iqKIH4iojBCPzIxmjd6QRI9zi7ONmZDgjKOLpZIvlCSMGo0pl6GPAICFotoGwWWRfzJum2nic/dySGtCbr50hHJnb9hyVnQ6cGdv" +
        "+HLtcuVw9nMheAl3nXVheGp5ZXYDdkx4DHZwcdZxo3PFcBJv+XJIdD1wlHDfdH1x/mpqb4R1pm07aQ1683jEMmXFz4R3hz6XcZGAikaRzJTtjUyLt495j4yL" +
        "X40IkeqOV4xbjlWOlInIhx+KXYl0ht2Hboq9iAKIbowUj+KMP43GkHGPf4t+jZuQFY15i1OSZJRvjLmM6JZtkA6AbZ/zAfBi0n/zblBpkXNPc3dr722idL5y" +
        "ZG+qcnF0a3BPb9pyCXPncL5zD3grd5Z1QHh+eYh273VCeEN2j3G6calz8XACb8hyYnRmcGpwynTQcRlrBm+EdSZu8mg4eUB6KDe3yQCGnIYBl/KRfIrlkOyU" +
        "QI4yi4+PoY+jiy+N/JAYj1qMQI54jsmJvIcNin+JhYa6h2mK3YjthzmMGo/8jB+NrpChj5SLTo2akE6NWYsCkpSUw4xfjKKWNJE6gH2cEf33X/d/vG8JaTRz" +
        "n3Ona5xtfXT0cmVvdnKBdJhwNG+4ciBz6nCFc/d3RXeQdRh4i3mndtp1M3h0dq9xnnGncxxx9G6UcnZ0j3A+cK10IHI5a6RufHWobrVoWnhpe3Q7Ic5Vh8qF" +
        "t5Z1koCKgpAIlZaOIItij8uPwIsAjeuQRo9gjCWOmI4AirWH+YmgiZuGlodiiv6I24cAjByPGI0CjZWQz4+vixyNmJCHjT6LrZG/lBqNC4xTlvSRfoCzmSv4" +
        "2Vz/f4pwzWjRcutz3WtJbVR0K3Npb0JykHTJcB9vlXI5c/NwTnPed2Z3jXX0d5h5y3bJdSN4p3bYcYVxqHNMce5uZHKKdL5wHHCRdHFyZGtIbnF1LW+KaIF3" +
        "dHysP57Syoj4hFmW8JKFihqQFJXnjgiLLY/oj9eLyIzRkGiPX4z/jayOL4qlh9iJt4mnhmyHS4oVicCHvosRjyyN3IxtkPGPv4vljIeQt40ai0yR2ZRrjbWL" +
        "8JWgksmAAZdJ86FZ/39tcadodXJAdCVsCm00dG5zgG8dcq10CXEcb35yX3MMcSdzz3eUd5x14Xe1eQF3zHUleOt2EXJ+cbZzjHH8bkRyrXQBcQ1whHTTcqVr" +
        "Am5udcNvfWi0dm991kMo11GKG4TclVWTgIqbjwqVJY/jiuOO74/ai4CMoZB4j0yMxo2ojkqKgoeiibOJnoYrhx2KEomTh2OL7o4pjaKMLZD6j7yLlYxZkM2N" +
        "5YrTkNaUp41Oi3CVKpMNgV6UZu5YVv9/bXKjaCtypnSLbOVsJ3TIc7FvEXLcdGNxNG9+cptzQXEcc9t32nfIdeZ36HlSd+p1PXhEd2dykXHZc+NxJW87cuV0" +
        "W3EZcIt0SXMDbNVtf3VvcJNo/3VhfvJHv9voizGDPpWhk2uKB4/hlE+PqYp/jt6PzIshjFWQcY8mjHSNjI5PikqHT4mZiX+G04bYifqIUofziq+OE41SjNaP" +
        "6Y+lizGMFJDQjZ+KQpC2lM6N2IrVlJSTTIHMkYTp+lL8f4ZzvWjzcR11C23WbCp0M3T7bxdyG3XOcV9vj3Lkc4hxIHPwdyx4BHb1dyV6rncTdlt4pXfEcqtx" +
        "/3M/clNvMnIZdbhxJ3CMdLZzYWylbX91E3GuaEF1K3/wS2ngsY1fgqCU+ZNwioGOwZSKj4iKLI7cj9SL3osbkICPHYw8jYaOcYo0hx6Jm4mGhp6Gr4kDiTaH" +
        "p4qTjh+NL4yhj/+Pu4v6i/WP/Y2Mit6PvJQpjpqKYZQklNOBkY+15FNPnH9udLBof3FUdVptk2zsc2F0DHDhcRd1/3FTb19y73OTcelywXdBeAN2yHcdesx3" +
        "AnY6eMR36nKOcepzX3JOb/VxE3XhcQRwVXTsc5NsSW1EdYFxp2hMdJx/rE8x5dGP0IEglHiUq4orjsaU9I+aigSOBZANjMmLDZC2j0KMLo2kjr2KS4cUicSJ" +
        "t4aVhq2JNYlJh3+KmI5UjTCMkY82kPqL54vxj0iOoYqaj9iUpY6GigWUxpSMgpmN+d95S/1+OXWUaOtwZXWRbT5skHNxdApwlHH4dBhyMW8Yct9zjHGdcnx3" +
        "OHjudYN3/nnSd911A3jLd/5yX3G8c2xyO2+jcfN09XHTbwl0CnS5bOFs8XTacZ5oS3PdfzxTCOonkmWBpZMBlf+K5o3VlGqQworqjTSQVozDiwaQ9490jC2N" +
        "0I4Yi3GHF4n1ifSGm4aziXGJZ4dliqWOkY1BjIePcJBAjOGL9Y+cjsKKXo/3lCePgYqqk1+VXIPOi07bgEc4fv91gGhQcGx1ym3payxzfHQIcERx0nQtchNv" +
        "zXHIc4NxUXIvdy542nU9d9d52He5dch3zncSczFxjHN1cidvUXHPdAtypm+4cyN04mx7bJV0LXKdaE1y/X+pVuTupJQKgSCThJVdi6eN2ZTkkO+K0Y1kkKKM" +
        "wov9jzmQrIwvjfaOcYudhxeJJ4o2h6SGuYmsiYqHTYqtjs+NU4x7j6qQjIzfi/SP7o7qiiSPDpWsj4WKTpPtlTaELYq11mpDUn3DdnposG9qdQVum2vGcoJ0" +
        "CnD0cKd0Q3L3boJxsXN7cQhy4nYheMl1+naueeB3l3WKd893KHMIcVlzf3IabwBxp3QgcnlvY3M0dA1tHWw1dHtyp2hScf9/8lnG80eXwYCRkvyVwItmjdiU" +
        "WJEgi7SNi5DtjMCL749ykOGMLY0Wj8WLxYcSiVCKcoenhriJ3YmqhyyKrI4GjmCMZ4/VkM+M1IvojzSPDYvgjhSVJZCFiuWSY5YPhaWIK9JAP1d8lneNaB5v" +
        "cXVRbl5raXKSdB1wuHCHdGly7G5GcaZzhnHScaJ2JHjKdch2l3n3d4x1YXffd1Jz8HA2c5ZyIG/CcJB0SXJnbyRzWHRRbdZr4nPactNodXD/fyhdqfj4mXWA" +
        "4pFclhWMEY26lLWRP4uCjZmQI42si8qPl5ADjRWNG48GjNyH+IhgipmHmIacifqJtIf6iZKOJY5cjD+P65ACjbmLxI9njyCLi44ElYyQfYpmkr2W24Uwh6/N" +
        "CTtOe3R4vGidbn91sm43axtys3RGcI5wd3SecvluHHGrc6RxsXF0djd44HWndo15IHiTdUd3/neMc+1wInO9cjpvl3CEdH9yZm/zcoR0pm2ka5lzQHMTaahv" +
        "9n9HYI39xJwzgB+RppZljLiMjJQHkliLR42akFCNkIubj66QII34jBiPO4zuh9mIZ4q7h4OGe4kOir2Hw4l0jkGOWIwSj/2QMo2gi52Pk48zizaO6JTtkHuK" +
        "5JEGl7CG3YVIybg2I3pPefpoHG6FdRNvF2vJcc10bXBicGB0zXIDb+1wp3O+cYtxPHZCePF1hHZ8eUR4mHUmdxF4xHPmcAdz3nJRb2Rwb3SucmRvt3KmdPdt" +
        "cmtGc5lzWWnfbst/O2NzArufDYBakO+WwoxpjF6UXZJ+ixCNnJCDjX6LbI/JkEWN4YwWj3eMBoi8iHCK44d2hlyJJIrMh5CJUo5fjliM544KkWWNjIt1j72P" +
        "UIvojcyUUZGEimWRRpeOh7SE+MRQMs54InpBaZdtgHVyb/pqc3HedJhwOnBFdPxyE2/AcKJz2XFtcQV2S3gFdmJ2Z3lmeJ51B3cjePlz5HDqcvxyaW81cFN0" +
        "3HJmb31ywHRKbkZr7nLrc6RpHm6LfwhmVwfYogCAi48tlyaNHowqlK+SqIvcjJmQt41wiz6P4JBqjcqMEI+ujCGIn4h0igmIaYY4iTaK3IdeiS6Oeo5ajLqO" +
        "FJGXjXmLSI/jj26Ll42ilK+Rj4rikHOXaoipg8DA1S1bd/F6nWkbbXt122/saiBx83TMcBhwLHQxcytvmXCgc/pxVHHUdVZ4I3ZIdll5jniwde52O3g7dOpw" +
        "03Ifc45vEXBAdBNzdW9McuB0qG4oa5pyQHQEam9tP3+5aDoMDqYAgK6OWZeFjcuL45PzksyLnIyHkOCNWYsAj+aQgY2njPiO14wwiHWIaYogiFKGBok2it6H" +
        "Hon3jYWOTox9jgiRvI1YiwuP9Y99izmNZJT6kZSKT5CFlzuJrYKVvEwp1XXMexRqtGx9dVVw9GrecBh1FHEOcCN0dnNYb4dwr3MzclVxtXV4eFZ2SXZeec14" +
        "23XrdmV4kXQNcdNyVnPJbwVwQXRhc59vMXITdR5vKWtccqZ0fmrjbPl+X2scEVSpAICwjWCXz41ni4GTGpPYi0KMVZDvjSuLqY7SkIONbYzHjuaMKYgviD6K" +
        "HogehrmIHIrHh8aIpI1yjiyMJ47hkMeNIYuvjuqPdovFjAmUKJKFiqGPcpfxibaBdri4JEN0t3yyamdskXXrcBtrtXBRdXhxH3AzdNVzpG+OcNVzhHJxcbJ1" +
        "sXindmV2fnkleSN2A3epeAJ1SXHtcqdzI3AUcFh0xnPnbzJyWnWxb0ZrN3IfdRtreGy8fvZt/hWtrACAlYxFlwaO7or/kieT04vUiwuQ6I3pijqOopBvjR+M" +
        "fY7ejBCI2If/iQqI3oVZiPCJpYdiiEONVY4BjMmNsZDJjemKTo7Zj3GLUoynk1SSfor6jlOXq4rmgHa0DyCBcpB9UmsSbJR1c3E+a35wd3XPcSVwL3QddN9v" +
        "hHDlc8FyfHGWdcx433Zndn95XXlPdv92yHhVdW1x43LPc1pwA3BHdAJ0CnALcnV1GnBHa+JxYnWUa+xrPX47cNEaTLBYgKqLT5d1jrKKrpJlkwuMoov0jxeO" +
        "5YoEjquQm40QjG2OEY03iMKH+4kyiOGFN4j8ib+HP4gYjW6OFIykjbCQBI7tiiOO+I+kixmMcpOrkrOKiI5Xl5mLbYCysEkbZ3AjftNrlmtbdc1xOmsXcGh1" +
        "93EAcPpzOHT0b1Fww3PTcl5xSnW6eO12QXZReWh5VHbQdrp4fXVocbJy0HNtcNJvDnQXdBBwv3FidWFwK2tpcXl18WtKa4d9N3KQHyG08YDZimmXB4+cinWS" +
        "uJNmjJCL9I9kjgSL643JkN+NIIxzjluNfIjGhw6KdIj+hS6IH4r3hzSIA42bjkCMlY3EkFWOCYsMjieQ74v4i0qTFZMFiy6OYZebjCiAHa11FhZukn5ObA9r" +
        "CXUVci5rom9DdRNy0G+ycz50/G8PcJJz0nI3cfN0knjrdg52EnlneU52l3adeJl1XHF0csNzeXCWb8hzHnQNcGxxQXWdcAxr5XCAdUxssGq7fAV0OyQZuLKB" +
        "E4p8l6GPk4o7kg2Ux4yFi/aPtI4qi9SN6ZArjjSMfI6njcmI0IciiruIJYYmiEOKMogwiO6MyY5vjIuN1ZCmji2L941XkECM4Ishk3uTYYvbjWKXmI0GgKyp" +
        "mhGea+5+0WyLaq10VHImayhvF3UucqJvZnNAdAJwz29ac9NyDnGZdGl46nbfddF4XnlJdlp2enizdVVxN3Kxc4VwXG98cyN0DnAbcRp12XD0amJwfXWpbCFq" +
        "4nutddcoK7yTgk6JhZc/kJSKAJJdlC+Nfov1jwGPVYu9jQWRdo5LjISO8I0Wid2HNYoAiUyGIYhlim2IMojajPWOoYyDjeWQ+I5Ti+ONgZCSjMyL9pLbk8CL" +
        "i41Zl5OOAIBfprcM/2g3f2BtEGpLdJVyJ2u0buZ0SXJ5bxtzQXQPcJNvJHPUcu9wQnRAeOt2tXWUeFl5SXYodlt40XVUcQFyoXOYcC9vOHMpdBhw03D4dBlx" +
        "7Grmb3t1EG2naQh7NndiLVTAjIN/iHaX05CPiriRnJSPjW+L5I9Cj3aLnI0SkbSOWIx7jiiOWYndhzeKNYlohgyIc4qaiCKIsowNj8eMa43hkDePcIu+jZeQ" +
        "1Yysi7eSI5QVjC+NM5d2jwCAJ6PVB01mgn8Mbq1p9XPmckJrVG7DdHpyaW/kclJ0MnBsb/9y6XLmcAF0JngEd6B1bHhmeWJ2CXZNeAJ2anHdcaJzvHAXbwNz" +
        "Q3Q4cKBw43RtcfpqgG+DdY5tTGk5eq544DGKxJSEoodIl1SRgIpYkcOU3I1Pi76PbY+Gi2iNCJHfjlWMXo5MjoeJyIciilSJcIbjh2yKtogFiHeMEo/cjESN" +
        "yJBkj3uLh42XkAiNf4tgklaUXozIjPOWQJAFgAag7wKGY8l/z25haaRzQHNvawFuqnS1cmhvtXJvdGFwVW/jcgZz6HDKcxV4JneadUh4fXmDdvV1Rng5dopx" +
        "wnGoc+pwBm/Tcl90YXBycNB0wXEWaxxvhXUQbgFpZnkBekk22Mi+hceGDZfZkXuK+ZDmlC+ONYuVj5mPnos3jf2QDo9XjEaOcI69ib2HEYp3iYKGwIdqitWI" +
        "8YdCjBmP94wmjbGQlY+Pi1aNnJBCjV6LEZKJlLKMb4ywlg2RLoAQnQ3+k2Dxf5NvF2lHc5Bzm2usbYZ06nJkb4FygHSOcDlvv3Idc+pwkHP9d0J3kXUieIp5" +
        "onbfdTZ4anapcaNxqHMUcfZun3JydIZwSHCydBJyMmu4bn91jm7AaId4MHubOj3NDof0hcaWW5J9ipeQA5WEjiKLbY/Ej7mLCI3vkDyPXYwrjpGO9Ym1h/2J" +
        "m4mXhp+HZIr3iOCHC4wcjxONCY2akMaPqosojZqQfI1Ci76RuJQJjR6MZZbOkW+AP5om+Xtd/39fcNdo5nLcc9FrW21ddCBzZ29Nco10vHAib5pyNHPwcFhz" +
        "4Xded4x1/HeUecN2zHUmeJ12zHGIcaZzQXHubm1yhHSzcCFwl3RgcllrWW5xdRBvkWirdz581T640X+IJIVvltiShooxkBWV2Y4OizuP5Y/Ti9eM2ZBjj2GM" +
        "CY6rjimKq4fhibSJp4Z4h1KKEonJh82LGI8qjeWMeJDtj76L84yPkLGNJItkkdeUX43KiwmWgpK6gIyXQ/RFWv9/O3GqaIRyKXQUbBRtNnRdc3dvInKldPhw" +
        "Gm9/clNzBHErc9B3hneVdeJ3rHnydsd1InjbdgJye3Gvc3tx9W5GcqN07nAMcIJ0vnKVaw1ubXWjb3po23Y6fQBDQNYEikyE+pVFk4WKt48PlR2P7or0jvGP" +
        "3YuSjK6Qeo9TjNONrY5IioyHsIm5iaOGPIcriheJn4d6i/qOLY2wjD2Q/I/Ci6iMZZDNjfSK75DZlJ+NZouPlRKTAYHnlGHv/1b/fzZyoGg3cpB0dGzobCd0" +
        "snOkbxFy0HRMcStvfHKMczRxGnPWd8p3vXXhd9p5QHfhdTZ4MHdTcotx0XPQcRpvO3LYdEhxE3CHdC9z7WvcbXp1THCMaCN2M34hR9Hak4tgg2CVlJNwiiWP" +
        "65RIj7SKk47ij9CLNYxjkHOPL4yGjZKOT4pVh2GJnomGhuWG5Yn/iF2HCIu9jheNYoznj+2PqYtFjCGQz42sil2QvZTGje6K9ZR+kzyBTJJ96qtT/39Pc7ho" +
        "AHIIdfNs22wsdCJ07m8achN1vnFab5Fy23N9cSJz8HchePt193cbep53DHZZeJZ3tnKqcftzL3JMbzlyFHWqcSdwkHSkc1Bssm2EdfZwqmhodQp/Jkt3306N" +
        "hYK9lOWTaoqYjsaUe4+LijuO24/Oi+mLJZB4jx2MRI2DjmiKNockiZiJgIamhrSJAIk6h7OKlo4bjTSMq4/5j7WLA4z5j/GNjIrwj7qUFY6jineUB5S2gf2P" +
        "quUTULR/QXSzaJpxSnVJbaJs/HNZdApw7nEcdfdxVm9rcu5zknH1cs53PXgEdtR3IHrGdwV2RHi+d+VylnHwc1lyT28CchR12XELcGJ04XOJbFxtU3Vtcaho" +
        "fnSKf/FOPORgj+yBOpRdlJ+KO47FlN+PlooMjv2PAIzLiw+Qq485jDGNno6uikWHFom7iauGmIatiSyJRIeIipaOSI0wjJWPKpDsi+yL8Y84jpyKpo/UlIyO" +
        "h4oYlKaUaIL6jengQ0wffxB1mWgIcWJ1hm1ObKRzbnQLcKJx/nQTcjlvJ3Lic41xrHKKdzp48nWQdwR60nfjdQ14ynf7cmlxxHNpcj5vtHH5dPJx3W8XdAR0" +
        "sGz0bAJ1ynGfaH9z0n+JUg/prpF5gb+T5JTtivWN0pRTkLqK8I0skEeMxIsHkOuPaYwujceOBYtphxWJ7YnqhpuGsolkiWGHbIqkjoSNPYyKj2SQM4zii/SP" +
        "i466imqP8pQOj4CKvpNBlTKDKIw63E9IYn7YdYNobnBqdb1t+mtBc3l0CHBTcdh0KnIZb9xxznOEcWByPXcweN51THfeedh3v3XTd853DHM7cZRzcnIrb2Bx" +
        "13QGcq5vx3MedNlskGyodBxymmiAcvh//FXq7SKUG4E8k2qVSouyjduUzJDniteNWpCTjMOLAJAskKKMLo3wjmCLlYcYiR+KKYeihrmJoImEh1KKrI7DjVCM" +
        "fo+fkH2M4Iv1j9+O4YoujwqVk4+DimKT0pUJhH6Kntc8RIN9nnZ7aNFvbHX5balr23J/dAlwBXGvdD5y/W6QcbVzfHEWcvB2I3jLdQZ3tnndd511l3fOdyJz" +
        "EHFjc3tyGm8Oca90G3KBb3RzMHQDbS5sSHRscqRognH/f0xZy/K9ls+AsJLmla2Lco3ZlEKRFou9jYSQ3ozAi/OPaZDYjC2ND4+2i76HFYlHimeHp4a4idWJ" +
        "o4cyiq2O+41ejGyPzZDDjNiL648ojwWL7o4VlQ2Qhor6kk+W44TxiBLTF0CLfGp3h2g7b251QG5na3xyjnQYcMRwjXRgcu5uUXGoc4Fx3XGsdiR4x3XQdpt5" +
        "8neNdWl32ndHc/NwO3OQch1vznCUdD5yaW8wc1B0Qm3ia/NzxnLIaKBw/3+GXK/3a5mEgAiSSpYEjCSNwpSkkTiLjY2XkBeNsIvTj5CQ/4wbjRqP+IvYh/+I" +
        "XYqSh5qGo4n1ibGHBIqYjiCOXoxIj+eQ94zAi82PW48bi5yOCJV3kH2Kf5KqlrGFdoeRzuM7hntIeLRouW5+dZ5uQWstcq10PnCXcHx0lHL4biVxrHOecbhx" +
        "fXY2eNt1rnaQeRt4knVOd/l3gXPucCdzuHI2b6Bwh3R0cmlv/nJ8dJdtrmurcy1zBmnTb/1/rF+T/DCcPYBEkZiWU4zIjJWU9pFRi1KNmJBFjZSLo4+pkBiN" +
        "/IwYjy+M6YfciGaKs4eFhoGJCYq6h8uJeI48jliMGo/4kCeNpIujj4mPLotHju6U25B6iv2R+ZaFhh6GKMqXN2F6JnntaDZuhXX/bh5r2nHGdGdwa3BldMVy" +
        "AW/4cKlzuHGScUl2QXjtdYt2gHk8eJZ1LXcNeLZz53ALc9hyTW9vcHN0pXJkb8RyoHTmbXtrV3OIc0lpB2/Xf6ZidwEhnxGAgZDhlrCMeIxplEuSd4sajZyQ" +
        "eo2Ci3aPxZA8jeWMGI9rjAGIw4hvityHeIZjiR+Kx4eaiVuOW45YjPCOB5FcjZCLf4+2j0yL943SlD+RgYp/kTuXYofuhNLFNDMWefh5MWmybYN1Xm//aoNx" +
        "3HSPcEFwSXTzcg9vyXCjc9NxcXERdkl4AXZpdmt5X3icdQt3IHjuc+Rw73L1cmRvPnBbdNNyZm+Icrx0OW5MawBz3HOVaURumH97ZV4GNqIAgLWPIpcSjS2M" +
        "NpSfkp6L54yakK+NdYtIj9yQYo3PjBOPpIwdiKSIdYoCiGyGQIk1itmHaIk2jneOW4zEjhORkI19i1KP249oi6iNrJSfkY6K/JBsl0CI3IOWwbsupnfIeodp" +
        "Mm17dcRv7Gowce90vnAdcC50JHMkb6BwnnPzcVZx3nVUeBx2TXZaeYV4q3XxdjV4K3TncNZyFHOEbxZwQ3QHc3BvVHLYdJJuK2uoci107GmObUx/MGhAC2il" +
        "AIDejlSXc43fi/WT6JLFi6mMjZDcjWCLEI/mkH+NsYz/jtOMMYh/iG6KHohXhhKJOYrfhy6JBY6DjlOMi44NkbWNX4sZj/SPfItPjXSU7ZGUim2QhJcTid6C" +
        "ar01KiV2n3v4acdsenU7cPBq6XAPdQFxDnAidGZzTW+HcKpzJXJScbp1b3hKdkZ2XHm+eM916nZbeH90A3HSckpzu28FcD90UHOVbzRyB3UFbyZraXKQdGVq" +
        "/GwFf9dqIhCsqACA5Y1gl8KNe4uXkxaT2YtXjGKQ7402i72O2ZCEjXuM047ljC2IQIhIiiCIK4bKiCSKzYfaiLeNeI41jDuO65DFjS6Lwo7vj3uL3owflCGS" +
        "iIrHj3iXzonngUq5pSWUdId8jmpxbIx1y3APa7pwRXVgcRlwLXS/c5Rvi3DMc3FyaXGwdaR4lXZcdnV5EXkSdvx2mHjpdDxx43KUcw1wEHBRdK9z1W8vckp1" +
        "km89azxyA3X6aolsyH5vbQUVAKwAgNGMTpf7jQeLG5Mlk9aL7osckOqN9opRjqyQdY0wjIuO34wWiOmHDYoMiO2FbIj4iayHdohWjVuOCozcjbuQyY31imOO" +
        "249xi2mMu5NMkn6KHI9Zl4WKDYE/tQAh3XJlfTJrI2yUdVdxNWuJcHB1vHEjcC90EHTSb4Vw4XO1cnpxmnXGeNN2ZnZ+eVN5RnYAd8J4Q3VkceVyyXNQcAZw" +
        "THT2cwJwEnJvdQRwRmvzcVR1fGsFbFd+yW/bGZGvQ4DXi0+XXo68ir+SWZP/i62L+o8PjuaKD46pkJKNFYxyjgiNL4jGh/2JK4jhhT6I+om7h0aII41ojhGM" +
        "rI2xkPiN7IosjvOPm4sjjHyTm5Kpip+OWJdri4GAcLE+HNVwBX65a65rZ3W5cTlrKnBsde5xBnAEdDF0729acMlzzXJicVl1vHjodkh2V3lmeVJ22Xa8eHV1" +
        "aHG7cs9zaXDZbxp0EnQOcM1xZXVScC1rgHF2dd9raGusfdRxnx5cs8+ABItml+yOoYqBkqqTVIyVi/WPVo7+iu+NxZDSjR6Mc45OjXGIxocMimqI+oUxiBuK" +
        "7Yc4iAuNlY44jJmNwpBFjgWLEY4fkOOLAIxVkwCT9opAjmKXaYw1gNKtbBeNbnx+NGwoaxl1BHIua7dvR3ULcthvv3M8dPdvGXCbc9JyPXECdZl46HYXdh55" +
        "ZHlNdqB2oXiSdV5xgHLFc3RwoG/Tcxx0DHB7cUh1jnAQa/5wfnU3bMtq4nyrc08jTbeKgT6Ke5eDj5aKSpIAlLaMiov5j6eOJIvbjeaQHo4zjHyOmo28iNGH" +
        "IIqwiCCGK4g/iieINYj2jMOOaIyOjdWQl44ni/yNTpAzjOiLLpNok1CL7Y1ml2mNDIBcqpASG2zafrRso2q/dEVyJGs/bx11JHKob3NzPXT9b9pvYnPQchRx" +
        "qHRveOh25XXbeF55RnZldn54rHVUcUFysnOAcGhviXMgdAtwKXEhdctw92p7cH11k2w5agp8WHXtJ1q7aIJ3iYaXIJCUig6SUZQcjYGL+I/1jk+LxI0EkWmO" +
        "SYyEjuaNCYnbhzOK84hIhiOIYYpliDSI4ozujpmMiI3kkOmOTYvojXuQhozSiwGTypOvi52NX5dmjgCACKexDYVpKH9BbSVqW3SHciRryW7udEFyfm8oc0B0" +
        "CnCdby5z0HLycFB0RXjqdrp1nXhYeUd2L3ZeeMh1UnEIcqFzkXA2b0NzJ3QTcN5w/HQKcepq/W95dfpsvWkye+h2eSx/v1yDrIh7l7aQk4rIkZSUfY10i+yP" +
        "N49yi6SNEZGqjlmMgI4hjk2J3oc4ii6JZYYSiHKKlYgoiL2MDI/CjHSN45Auj2qLx42WkMqMtIvGkhiUB4xEjTyXTY8AgMyjzQjZZnN/5m2/aQR01HI7a2Vu" +
        "ynRrcmlv7XJOdClwcm8Fc+Jy5XAMdCp4/XajdXJ4ZHlbdgx2Tnj3dWVx43Gic7NwGW8Ncz10MXCocOZ0WnH1apNvgHVzbVtpYnpjePowscNdhM+HVZc9kYSK" +
        "bJG+lM6NV4vIj2aPhYtyjQyR2I5WjGeOR45/ic6HJopPiW+G64dvirGIDYiHjBGP1oxMjc2QXY94i5GNmJD+jIeLdJJMlE+M3YwBlxqQAoCkoOkDGGS+f6du" +
        "cGm1cy5zZWsSbrB0qHJob79yaXRYcFhv6XL/cuhw1HMZeB13m3VQeHh5e3b5dUh4LnaDcchxqHPhcApv3XJZdFhwe3DUdLBxD2swb4V19G0OaZB5wXlpNfrH" +
        "gYXwhhqXvpF7igyR4JQdjj2Lno+Qj5mLP43/kASPV4xKjmqOs4m/hxWKcYl9hsaHaorRiPWHTowXj/KMLI24kIyPiotfjZuQN41kiyKSgJSgjIGMvpbkkCSA" +
        "pZ0H/y1h639rbyZpXHOBc5NrvG2OdN9yZG+Lcnx0hXA+b8dyGXPpcJxzAng8d5R1KXiGeZx25HU5eGJ2pHGqcalzDXH6bqpyb3R+cE9wunQAci1rzW6CdXVu" +
        "zGi1ePd6wDlazMiGHIbUlkCSfIqpkP2Uc44li3SPuo+ziw+N8pAyj1yMLo6JjumJtocAipOJkYakh2KK74jghxWMGo8LjQuNnpC8j6GLL42akG+NR4vPka6U" +
        "9owrjHKWp5FfgMyaIPocXv9/N3DnaPtyznPIa2xtZnQWc2hvWXKNdLVwKG+icjFz73Bic+l3WXeNdQR4k3m9ds91KXiTdsdxjXGmczlx8W55coJ0q3AocJt0" +
        "UXJRa2xudXX4bppo2HcLfAA+0dAxiEyFgpbAkoSKRJARlcaOE4tGj96PzYvgjN6QW49fjBCOpY4diqyH5omxiaOGf4dVigyJzIfaixmPJ43ujICQ5Y+7i/2M" +
        "kJCojSqLdJHSlEyN2osdll+Sq4ATmDz17Vr/fw5xtGiYchp0BWwfbT90T3NzbypyoHTrcBlvhXJMc/5wM3PTd3x3knXld6Z56HbIdSJ4zXb1cX5xrXNvcfFu" +
        "TnKcdOFwD3CHdKlyhmsabm11hG98aAJ3Cn0sQlXVtol3hBOWMZOGitKPEpURj/aKBY/yj9yLoIy4kHePV4zfja6OQ4qUh7uJu4mlhkmHNIoXiaqHi4sAjy+N" +
        "vYxKkPqPwYu4jHKQyY39igeR25SSjXqLqZX4kvSAbZVa8KlX/38Bcp9oRXJ7dF5s72wqdKBzmm8RcsV0OnElb3pyf3MncRtz03e6d7N14HfQeS132nUweB13" +
        "QHKGcclzvHEQbz1yy3QzcQ9whXQXc9lr4212dSdwhmhEdgB+TUbn2USLkYOClYaTdYpFj/OUQo/CiqqO6o/Si0uMdpB4jzmMlo2ajlCKYodyiaeJj4b5hvaJ" +
        "BYlthyOLzI4ejXSM+4/0j7CLW4wykNKNvop9kMaUwY0HixaVbJMygdCSeutWVP9/FHOvaApy73TYbNtsKHQHdN5vFHIEdaRxTm+JcshzbHEfc+h3DHjtdfB3" +
        "DXqKdwJ2UHh+d6ByonHxcxpyQG84cgV1lHEicI50i3M6bLptgXXTcKNojXXfflpKid70jLGC4JTWk2uKto7PlHKPlIpMjt2P0Iv4izOQeo8gjFGNiY5jijuH" +
        "MombiYOGtIa9iQCJQ4fEip+OG408jLiP+I+0ixGMAJDrjZOKBpC8lAaOsoqRlOyTmoFwkJ/mzFDGfxF0smiscT91N22ubAV0TnQEcPVxGnXscVdvc3Lqc4xx" +
        "/HLTdzd4A3bZdx96vXcGdkh4tnfYcphx8XNQck9vDXIUddBxD3BqdNZzfmxsbVx1VHGpaK10cn8wTkbj9Y4KglaUR5SSik+OxpTKj5OKFo73j/mL04sUkKGP" +
        "M4w0jZqOoYpDhxiJtYmjhpqGr4kjiUKHkIqYjkKNMoyZjyGQ4ovwi/OPLY6ZirWPz5R1jo2KLZSJlEOCYI7c4QZNQH/ndJxoJXFddXltX2y1c2l0C3CxcQR1" +
        "DHI9bzRy5HONcblylXc6ePR1nXcJes536nUYeMZ39HJwcc1zZXJAb8FxAHXrceRvJ3T8c6lsCG0RdbZxnmixc8V/0lEX6DaRj4HZk82U3ooFjtKUPJCzivaN" +
        "I5A6jMaLCZDgj2CMMI3BjvWKZIcXieSJ3YabhrSJW4lch3KKoY57jTyMjI9bkCaM5ov2j36OtYp4j+2U9Y6EitKTJJUJg4OMKN0ZSYh+r3WGaItwaXWwbQls" +
        "VXN1dAhwYnHfdCRyHW/pcdBzhHFtckt3MHjhdVd343nWd8R13nfMdwhzQ3Gdc3FyLm9wcdx0/3G1b9dzF3TPbKJsunQLcptosXLxf05V8uyjky2BWZNSlTeL" +
        "wY3blLaQ3ordjVKQhIzEiwGQIJCYjDCN6I5Qi42HF4kVih2HoYa4iZaJfodXiquOt41MjIGPk5BvjOGL9o/PjtmKOo8HlXmPhIp2k7iV3oPRiovYD0WxfXV2" +
        "e2jub2t17W23a+5yf3QIcBRxt3Q7cgBvn3G6c31xJHL/did4znUTd7553XejdaF3zXcdcxdxa3N6ch1vH3G3dBRyiW+Fcyt0+2xAbFt0XHKjaLVx/3+lWNHx" +
        "N5bdgMuSz5WYi3+N25QrkQ2Lwo19kNCMwYv3j16QzYwvjQuPpou1hxeJQYpch6eGuonMiZ2HOYqvjvGNXIxyj8aQtozbi++PHI//ivyOFJX2j4WKEpM4lriE" +
        "P4n60+1Av3xAd4NoWG9tdTBucmuNcol0FHDPcJF0V3LubltxqHN/ceVxunYheMd12Haeeet3jnVwd9Z3PXP4cEFzi3Ibb9dwl3Q1cmxvO3NIdDRt72sAdLNy" +
        "vWjKcP9/4luz9uKYlIArkjiW9os1jcqUkpE0i5mNl5APjbWL3I+MkPmMII0bj+6L1IcGiVyKjIefhqqJ8YmyhxCKoY4bjl+MUo/mkPCMxYvVj1SPGIuwjg6V" +
        "ZZCBipuSnZaLhcGHeM+7PLx7GXimaM9ueXWIbkZrOnKmdDVwnnB8dIZy824rcalzlnG8cYZ2MXjWdbJ2kXkPeI91UHfwd3Rz7XArc69yL2+mcIl0aXJnbwdz" +
        "c3SEbbdruHMZc/lo+W//fwxfmPuim0qAb5GLlkOM3IyglOeRT4tgjZqQPo2ai6+PpJAWjQSNGY8mjOaH5ohmiq+HjIaKiQaKuofXiYCON45ZjCSP95AejaqL" +
        "r4+CjyuLWI70lMiQfIoakuuWW4ZihgnLdTieevh43mhPboJ16m4ia+hxwHRdcHNwaHS5cv5u/3Cpc7NxmHFTdj546HWRdoJ5NXiTdTN3CHirc+hwEXPRckZv" +
        "d3B1dJpyZG/Pcpl0122Ea2hzdXM7aS9v4H8OYnwAiJ4agKmQ1JacjImMdJQ8km+LJo2ckG+Nh4uAj8CQNo3pjBiPYIz8h8eIbYrTh3qGaYkaisWHpYlhjlSO" +
        "WIz4jgWRUI2Ui4ePrI9EiweO2JQqkX6KlpEtlzWHJ4Wtxhc0W3nPeSNpzm2EdUxvB2uVcdl0hnBKcE907HIOb9JwpnPNcXlxHXZIeP51cXZxeVd4nHUTdx54" +
        "5HPmcPdy8HJfb0hwYXTMcmZvlXK3dCpuV2sRc8xzh2lsbqh/7mRjBZShAIDdjxWX/Iw4jD+UjpKWi/GMmpCjjXaLT4/WkFqN0owRj5iMFoiqiHKK+IdthkeJ" +
        "L4rVh3KJPo5vjlqMzI4QkYONgItaj9SPYYu2jbSUipGJihaRY5cTiA+EbcKiL/N3oHp1aUxtfXWwb/BqQXHqdLVwJXA0dBtzH2+mcJ9z7HFbceZ1UXgWdlJ2" +
        "XXl7eKd19HYweB505nDZcg9zfW8dcEZ0+3Jsb11y0nSBbjFru3IbdNlpsG1cf6dnRQrDpACACo9Jl2KN7osElNqSv4u4jJKQ041lixyP55B7jbiMBI/LjC2I" +
        "iIhxihmIXYYfiTqK3oc6iQ+Og45VjJmOD5GujWmLJY/wj3qLYo2BlN6RlIqMkIGX6YgRgz6+HytydnJ732nabHt1IXDtavVwB3XzcA9wI3RXc0NvinCmcxly" +
        "UXG+dWh4P3ZGdlp5sXjHdel2UnhqdPxw0HI9c65vB3BAdEBzi284cv107W4ka3Nye3RLahZtE39SaigPA6gAgBiOYJe0jZGLrJMOk9aLa4xtkO2NP4vQjt2Q" +
        "ho2IjN2O5YwviE2IU4ojiDeG2ogpitKH7IjIjX2OPIxNjvSQxI06i9aO8I98i/SMMJQZko2K6Y98l6mJFoIduo8m5nRZfG9qgWyIda1wCGvFcDl1TXEWcCt0" +
        "rHODb4dwxHNgcmNxsXWWeIR2WHZuef94Anb4dot403Qvcd9ygnP8bwtwTHSbc8ZvL3I8dXVvN2tCcux02WqdbNV+7mwLFFSrAIAIjVSX8Y0eizaTJJPXiwOM" +
        "KpDrjQKLZo62kHmNPoycjuOMGYj8hxmKEoj5hYCIAYq0h4yIao1hjhKM743FkMiN/4p1juGPcouAjM6TRJJ/ij+PYZdhijWBC7buITlzOX0QazFsk3U8cS5r" +
        "k3BodapxI3AxdAB0yG+IcN1zqHJ3caB1wnjJdmV2f3lHeT12AHe7eDN1XXHncsBzQnAKcE9063P8bxpybHXwb0VrA3JIdWNrIWxyflVv5BjUrjKACIxMl0eO" +
        "yIrPkkyT9Yu2i/+PBY7mihqOqZCIjReMdI79jCiIyof/iSKI4IVGiPmJtodOiCyNZY4MjLSNsJDujeuKNY7uj5GLL4yIk4uSn4q2jlmXO4ubgDCyNB1Cced9" +
        "nmvFa3R1qHE5a0BwbnXlcQxwDXQtdOtvY3DQc8lyaXFodb9453ZPdmF5Y3lRduJ2wHhtdWdxxXLQc2Rw428kdA10DXDccWl1RHAza5hxcXXKa4lrz31vcaod" +
        "lrKwgC+LYpfOjqaKjZKbk0KMmYv1j0iO+Yr1jcCQx40bjHOOQI1jiMWHCYpciPSFMogTiuKHOYgOjYuOMIydjb2QNY7+iheOGJDSiwaMW5PukuaKVI5hlzeM" +
        "QoCIrmMYBm9kfhlsQWspdfVxMGvPb1B1BnLib81zN3T0bydwpHPQckRxFXWgeOp2IHYqeWZ5THasdqd4jHVfcYxyxXNzcKlv4XMadAtwi3FNdYJwFWsZcX11" +
        "Jmzpagx9TnNgIoG2Y4FliniXZY+ZilaS8JOjjIuL+o+WjhyL3o3gkBCOL4x7joyNrojQhx2KoYgYhiyIN4odiDWI/Iy5jl6Mko3SkImOIYsDjkeQI4zuizaT" +
        "VpM/i/2NaJc2jROACauLE5tsyH6YbLtq0HQ5ciVrVW8ldR9ysm+Cczx0/G/mb2xz0HIacbl0d3jndu916HhfeUh2b3aEeKd1VXFOcrZzfXBxb5dzH3QJcDhx" +
        "KXW/cPtqlHB8dYFsV2o2fAV1ACeLujmCoImFlwOQlYoakkCUCY2Ei/iP5Y5Hi8qN/pBbjkaMhI7WjfmI2YcyiueIQIYniFuKV4gziOWM546RjImN45DbjkeL" +
        "7o1zkHWM14sMk7eTnIutjWCXM44AgLCnqw4Oahp/JG0+anF0eHIla99u93Q7coVvOHM/dAhwqG84c9Fy93BidE146XbBdal4WXlGdjp2ZXjCdVBxFHKmc4xw" +
        "P29QcyV0D3DtcAN1/HDrahRwe3XlbNNpXnuadpIrqb4qg9SIgJebkJSK15GHlGqNd4vvjyuPaourjRCRn45WjIKOFY5Aid+HOYoiiWCGGIhyiouILIjGjAeP" +
        "u4x4jeWQII9li8+NkpC/jLuL05IIlPWLVo1FlyCPAIBupMkJZGdkf8Rt0GkVdMRyM2t5btB0YnJtb/dyS3QhcHtvC3PecuZwF3QtePl2pnV5eGB5VXYTdlF4" +
        "7XVecehxoHOrcB5vF3M3dChwsXDrdElx8Wqnb351W21taYt6GngVMNfCKIT7h16XIpGIioCRtZS+jV6Lz49dj4GLfo0Okc+OV4xsjj+OdYnShyyKSIluhvWH" +
        "cIqriBKIkowSj9OMU43TkFWPdoudjZmQ9IyQi4SSQpRAjPKMDZfwjwGAQqHlBKhksH+Bbn9pxXMcc1xrI262dJ1yZ2/HcmV0TnBfb/By+nLncN9zHXgXd511" +
        "V3hzeXV2/XVKeCN2fHHMcadz2HAMb+dyUnROcINw2HSgcQtrRG+FddptHmm7eX95hzQcx0WFHYcol6ORfYogkdmUDo5Bi6aPiI+Vi0qNA5H7jlaMUI5ijqiJ" +
        "w4cXimqJe4bOh2yKyoj5h1mMFo/rjDKNvJCDj4iLao2bkCyNaosxkneUkIySjMyWvJAbgDyeAADEYeV/RG8zaW5zcHOJa89tlnTUcmVvlnJ4dH1wRG/OchRz" +
        "6XCncwd4NneUdTF4hXmWdul1PHhYdp5xr3GpcwRx/G62cmt0eHBacL908nEna+Bug3Vcbtho43i7euQ4ecuChkaG45YmknuKvJD2lGCOKIt9j7OProsajfWQ" +
        "KI9ZjDWOhI7eibeHBIqMiY6GqodkiuqI5IcijBmPBo0RjaKQs4+cizmNmZBkjUqL3pGklOWMPIyCloCRUYBYmxz7vV7/fw9w82gNc8Bzvmt8bW90C3Nmb2Jy" +
        "iXSrcC1vrHItc+1wbXPtd1R3j3ULeJF5t3bUdS14inbAcZNxqXMwcfFugnJ+dKJwMXCidEFySmt/bnd13W6iaAR413soPevP5od2hZSWpZKDilqQD5W4jhaL" +
        "T4/Yj8mL6YzjkFaPYIwYjqKOFIqvh+6Jq4mghoeHW4oHidOH6YsajyKN9oyFkN+PtosJjZSQno0wi4eRzZQ8jeuLMJY8kpyAnJg39pJb/3/gcLtoqnILdPhr" +
        "LW1FdEFzbm8xcpt04HAbb4hyRXP5cDpz1Hd1d4516Heged52x3UheMB263F+capzYXHwblVylnTVcBFwiXSWcnlrKW5sdWVvgGgsd9Z8V0Fu1GaJooQtlhuT" +
        "hYrsjxWVBI/9ihOP8Y/bi7CMwZB0j1qM7I2wjj6Km4fGibqJp4ZXhz+KF4mzh56LCY8vjciMWJD4j8GLyIx7kMWNCYshkduUiI2Pi8KV3JLmgPKVVfFQWP9/" +
        "zXGhaFRyZHRJbPVsKnSNc49vFHK7dCdxH296cnJzHHEec9F3rHeodd13xXkdd9N1LHgLdy9ygXHAc6pxB288cr90IXEOcIN0/XLGa+1tcnUFcIJoaHbQfXpF" +
        "/djzisCDoZV3k3uKY4/9lDePzYq+ju2P1otejISQeY8/jKeNn45Nim+HhYmsiZSGC4cDiguJe4c6i9mOIo2GjAyQ9o+1i2+MP5DTjcyKnJDMlLeNIIs2lVmT" +
        "JYFWk3LsA1X/f9tyqWgVctR0vWzdbCd08nPObxNy9XSNcURvhXK5c15xG3Pjd/t34XXtdwB6d3f7dUl4aneLcpxx6HMHcjZvOXL7dIFxHXCNdHVzJmzAbX51" +
        "snCdaLN1tn6OSZndmozbggGVxJNritCO1ZRnj5uKXY7ej86LB4xAkHePJIxdjYqOXIpBhzyJnImChr2Gx4n+iEeH04qljhiNRIzCj/WPsYsbjAiQ442YihqQ" +
        "upTzjb+KqZTRk4KB45CY54hR2X/hc7RoxHEydShtu2wSdEV0/28Achp14nFZb3py53OLcQhz3Xc0eAJ243cgerh3CnZOeK930XKecfVzSXJObxpyFnXGcRlw" +
        "dXTLc3Jsf21ndT5xqGjcdFx/cU1T4oeOJoJvlC2Uh4pgjsaUtY+Qih6O7Y/ti9aLGJCXjyyMN42Vjo+KPYcbia2Jm4adhq+JGIlAh5eKl443jTCMno8WkNWL" +
        "9Yv2jx6OlYrDj8uUXY6Rij+UZ5QfgsSOzeLMTV1/vnSgaEJxWHVtbXBsx3NldAhwwHEKdQdyRG9AcuhzjnHHcqR3O3j3dap3D3rNd/B1JHjFd/ByenHVc2Ry" +
        "Q2/ScQV153HubzV09nOhbB1tI3WlcaFo43O3fx1RIee/kKaB85OxlM2KE47PlCWQq4r8jRmQK4zIiwuQ1I9WjC+NuY7jilyHGInaidGGmYaziU+JVod3iqCO" +
        "b406jI+PT5AXjOeL9I9tjrCKhI/olNuOhYrlkweV4oLgjBre5UmwfoZ1iWipcGh1pG0abGdzdHQHcHJx53QfciNv+HHUc4ZxfXJadzF45HVld+t503fMdel3" +
        "zHcDc0pxp3NtcjFvgXHkdPxxv2/lcxJ0x2y1bMx0+nGZaORy6n+eVPjrJJNAgXSTOJUmi9CN2pSckNaK4o1KkHaMxIsFkBSQjowxjeGOPIuFhxeJDYoQh6GG" +
        "t4mKiXiHXIqqjq2NSYyFj4mQYYzhi/aPvo7TikaPApVej4OKiZOblbKDJIt02d5F4H1OdnxoD3BrdeBtyGsEc310CXAjcb90NnIGb61xvnN+cTJyD3cpeNJ1" +
        "IXfEedl3qXWvd813GHMfcXVzd3Ihby1xv3QRcpFvk3ModPFsU2xudEtyn2jncf9//VfY8K6V7YDqkrWVhYuNjdyUE5EDi8iNdZDAjMCL+Y9SkMOMMI0Ej5aL" +
        "rocXiTmKT4emhrqJwYmYh0KKr47njVqMdo+9kKmM3Yvxjw2P+YoLjxOV34+FiiaTIZaOhI6J4dTCQe98F3d/aHRvbHUibn9rnnKGdBBw23CXdFJy8W5ncatz" +
        "fXHxccZ2InjGdeF2o3nnd491eHfTdzVz/HBIc4VyGW/kcJt0LXJub0hzQXQmbfxrEnSecrdo9nD/fz1bu/VZmKSAUJInluWLRY3PlH+RLoujjZSQBY26i+OP" +
        "g5DxjCeNGo/ii9CHDIlZioWHo4auieqJr4caiqWOFI5hjFqP4ZDljMyL249LjxaLv44QlVCQg4q0kouWYIUNiF7Qkz3xe+13nWjqbnd1dm5Ma0pyn3QscKZw" +
        "gHR9cvBuNHGmc5FxwnGOdit40XW5dpN5CHiOdVZ36ndoc+9wLnOmcipvsXCKdF1yZm8Pc2p0cm3Ba8hzBHPraCNw/39sXp36EptYgJSReZY0jO+MqZTWkUmL" +
        "a42akDSNn4u4j6GQEI0JjRqPHIzih+2IZIqph4+Gj4kCiriH44mHjjOOWowtj/KQFI2xi7WPeo8ni2uO+JS0kHyKMpLdljGGpIbpy1M52nrLeNNoam6Cdddu" +
        "KGv6cbx0VXB6cG10sXL8bghxqXOtcaBxXHY8eOZ1mHaGeS14k3U6dwR4oHPpcBdzy3JAb4BwenSRcmRv2nKRdMRtjGt4c2RzLGlXb+Z/eGGE//KdIIDRkMWW" +
        "i4yYjH2UKZJnizGNnJBnjYuLiY+7kC+N74wYj1aM+IfNiG2KzId/hnCJGIrDh66JaY5OjliMAY8DkUeNmIuOj6OPQIsYjt+UFpF/irKRI5cJh2OFjMf3NJ15" +
        "pHkVaeVtg3U3bwtrp3HUdH1wUHBVdOFyCG/bcKVzyHF/cSd2RXj5dXV2c3lQeJl1GXcZeNhz5XD6culyWm9QcGV0wXJlb59ysHQYbl9rI3O8c3RpkG60f1xk" +
        "aAT1oAOACJAIl+iMSoxKlH2Sjov7jJuQmY15i1uP05BTjdeMFY+OjBKIsohzivOHcYZQiSyK0Yd8iUaObI5ZjNeOD5F8jYaLZI/Nj1yLyI28lHmRiYozkVuX" +
        "6IdGhEXDiDA+eHR6YmlkbX51mm/xak9x5nSrcCpwOXQPcxlvrXCgc+RxXnHvdU14DnZVdmB5c3ikdfl2K3gRdORw33IGc3NvJHBLdPFyaG9mcsx0bm41a8py" +
        "CnTIadVtbH8dZ00JHqQAgDaPQ5dNjQCMEZTMkriLxYyUkMuNaYspj+WQdY2/jAiPw4wqiJCIcooViGKGKIk5it+HRokbjoGOWIyljhKRqY1vizGP7I93i3ON" +
        "jpTQkZOKqJB9l8CIQYMTvwYswXZIe8hp7mx7dQpw7GoEcQF15HARcCV0SnM6b45wpHMPclFxx3VjeDR2RnZZeaR4v3Xpdkt4WnT1cNFyM3OibwlwP3Qwc4Nv" +
        "PnLzdNVuJWuBcmh0MWo1bSN/yWkvDlunAIBLjl2Xo42ki7+TBZPUi3qMdpDqjUiL347hkISNk4zmjuGMMIhciFqKIIg+huqILorVh/2I2Y1/jkGMXY78kMGN" +
        "RIvnjvOPfIsNjUSUDpKPigyQf5eFiUiC7rp4JzZ1KXxOapBsg3WOcABrzXAvdTlxEnAodJlzdW+HcL1zUnJecbJ1jHh0dlJ2aXnuePV19HZ+eLt0InHbcnNz" +
        "628KcEh0h3O5by9yL3VWbzFrTHLWdLpqs2zhfmlsEROoqgCAQY1Yl+aNNotQkyKT2YsYjDuQ740Ri36OwJB8jU+Mqo7kjB+IDYgoihWICIaUiAuKu4egiH6N" +
        "Z44bjAKOz5DIjQyLiY7kj3aLlozjkzuSgophj2eXO4pggdm23iKTcw998GpDbJN1IXEna55wYXWYcSBwMXTxc7tvi3Dbc5xydXGmdbx4vXZkdn55O3k0dgF3" +
        "tHgjdVdx6HK3czhwDnBTdN5z9G8hcmZ1229FaxRyO3VKaz5sjH7ibu4XHa4fgDaMS5cxjtWK35I/k+uLwIsDkPuN5ooljqeQgY0ZjHeO9IwhiM+H/okbiOCF" +
        "TIj2ibCHVYgzjWCOCYy5jbGQ4o3qij6O5Y+GizuMkpN5kpOKzY5XlwuLsYDxsicerXHLfYNr3mt/dZZxO2tVcHF13XEWcBl0J3Tnb25w1nPFcm5xdnXEeON2" +
        "V3ZreWJ5UHbsdsF4YnVpcc9yz3NhcO1vL3QIdAlw63FtdTZwOWuwcWx1t2uoa/R9CHG5HNOxkoBXi1yXsY6qipqSiJMwjJ2L9483jvSK+425kLmNGIxyjjKN" +
        "VYjEhwaKUIjvhTWIDIrYhzyIFI2EjiaMno26kCWO+Iodjg6QxIsOjGOT2pLUimaOX5cCjE+AQa9cGX1vUH4CbF1rOnXmcTFr5m9YdQBy7G/aczd0828zcK9z" +
        "0HJMcSZ1p3jpdix2NXlleU52tnateIV1YXGYcshzcHC2b/BzGHQMcJxxU3V2cBtrMnF7dRNsCWs0ffNybyG2tT2Bjop1l0ePmopfkt6Tj4yNi/iPh44Wi+ON" +
        "2pABjiuMeY58jZ+IzYcbipSIEoYuiDGKEog2iP6MsI5WjJSNzpB4jhmLB448kBOM8os9kz+TKosOjmaXA40ZgLqrgxQbbbd+gGzWauR0K3Ina3BvLnUacrtv" +
        "knM9dPpv9G96c9FyI3HMdIF46nb5dfZ4YHlIdn52jnihdVdxW3K5c3pwfW+ncyB0CXBKcTF1sXABa69wf3VvbHRqY3yxdBUmurkLgsaJg5fij5SKJpIwlPKM" +
        "hIv5j9WOPYvLjfeQS44+jIGOxo3piNaHLIrYiDWGJYhRikuIMYjpjN2OhYyKjd6QyI49i/GNaJBijNiLEpOjk4aLvI1hl/+NAIBXqKYPk2oMfwhtV2qGdG5y" +
        "JWv5bgN1N3KOb0hzP3QGcLZvQ3PRcgBxdXRWeOl2zHW3eFt5RXZFdmx4vXVScSFyqXOJcEhvYHMkdA5w+3AKde9w7moucHp1z2ztaYl7SnarKtS99oL+iISX" +
        "fJCTiuaRepRXjXmL8Y8fj2SLso0PkZGOU4yCjguOM4nehziKGIlahhuIboqEiC2IzYwCj7SMe43nkBWPYIvWjY2QsYzBi+GS+5Pmi2iNTJfyjgCAE6XECu1n" +
        "VX+hbeNpJnS0ci5rjG7WdFhycG8Dc0V0G3CAbxJz2XLncCZ0NHj0dqt1gXhdeU92GnZUeON1W3HwcaFzpXAibyBzM3QicLpw7XQ6ce9qvG98dUBtfmm0es93" +
        "Ly8AwvWDKIhmlwiRi4qUka+Ur41li9iPVY9+i4eND5HHjlqMc445jm2J14cxikOJbYb8h3OKp4gXiJ6MEY/PjF6N2JBLj3OLp42YkOqMmouUkjiUMowFjRmX" +
        "yY8AgOSh4AU0ZaF/WW6OadVzCnNSazFuuXSRcmZv0XJfdERwYm/1cvVy5nDrcyB4EXeedVx4b3ltdgB2S3gXdndx03Gkc89wDm/xck10R3CMcNx0jXEEa1dv" +
        "hHXAbSxp5Hk4eaYzQMYIhUqHM5eLkX2KM5HTlP+NRouwj4GPkYtVjQaR845XjFWOW46dicaHG4pjiXmG1odsisOI/YdkjBeP5ow5jcGQe4+Ei3WNm5AhjXKL" +
        "RJJtlH+MpIzalpWQFYDTnvkAW2LcfxxvQml/c2BzgGvebZx0yXJkb6BydXRzcEhv1HINc+lwsXMLeC93lnU5eIJ5j3bqdUB4THaWcbVxqXP7cABvwHJmdG9w" +
        "YnDCdOJxH2vzboR1QW7laA55fnoGOJjKQIZxhvSWDZJ8itKQ8pRSji6Lh4+qj6mLJI34kCGPWow6jn+O1Im6hwmKh4mKhrKHZ4rliOmHLowajwONGY2qkKqP" +
        "mYtDjZuQWo1Si/CRnZTUjE2MkpZbkUWA6psX/Fpf+3/jb/xoIXOuc7Frim12dP9yZW9scoV0oXAwb7FyJ3PscHZz8HdMd451EniNea521nUveH52tnGWcadz" +
        "JXHxbotyeHSYcDZwp3QwckBrkm56dcBuqWgveKB7TjwHz5+HoIWnlo+SgopvkA2VqI4ci1mP0Y/Ei/WM6ZBPj2CMHo6cjguKs4f1iaeJnoaPh16KBYnXh/WL" +
        "HI8fjfyMj5DYj7OLFI2YkJWNNouckcWULY38i0GWGpKNgCeZM/c0XP9/s3DEaLxy+XPoazptTHQ2c2pvOXKWdNJwHW+Mcj5z9HBDc9h3a3eOde53m3nSdsh1" +
        "Inizdt9xgHGnc1Zx725cco50yXAUcIx0g3JsazhubXVKb4VoVHekfIFAh9MYic6EQ5YGk4eKA5AWlfaOBIsij+2P2Yu9jMqQb49fjPiNro44iqKH0Ym5iaiG" +
        "Y4dGihaJu4ewiw6PMI3SjGOQ9o/Ai9iMgpC/jRKLN5HclHmNpYvblb+S2IB7lk/y+Fj/f5pxomhkclF0Nmz/bC90e3OGbxlytHQYcR1venJpcxNxIHPOd513" +
        "oXXgd7t5D3fQdSh4+nYdcn9xunOacQBvP3K1dA9xDHCDdOhys2v2bXF15G9/aI52nn2pRBHYoorwg8KVZ5N9in+PA5Uvj9iK0I7uj9mLcIySkHmPRoy3jaWO" +
        "TYp6h5SJsomahhyHEooQiYiHT4vjjieNlYwdkPqPuYuEjE6Q043ZiriQ0pSxjTaLVJVCkxqB25Nu7axV/3+jcqRoH3K9dKRs32wmdNtzwG8Tcuh0eHE6b4Jy" +
        "qHNOcRpz3Xfrd9J153fyeWJ38nVBeFZ3eHKWceBz9HEsbzhy73RscRpwinRdcxJsyW1+dZBwl2jXdYx+wEir3ECMCIMhlbWTbIrtjtyUXY+iim+O3o/OixeM" +
        "SpB2jySMaY2LjlaKRodIiZqJg4bJhtGJ/4hOh+WKq44WjUyMzo/xj6qLKIwPkNuNnoowkLqU4o3Mir+Us5NngVmRj+hBUup/s3O3aNxxJnUabcVsHHQ6dP1v" +
        "DHIYdddxWm+EcuVzh3ERc+R3MHgAdut3IXqxdw12U3ind8lyo3H5c0RyUG8mchd1v3EfcH90wHNobJFtcnUmcapoDnVEf69MXeEcjkOCiZQTlHuKco7FlKGP" +
        "jYomjuaP4YvaixyQjI8mjDuNjY6BijqHHYmliZGGoIawiRCJPYegipeOLY0xjKGPDJDLi/eL948PjpGK04/FlEWOmIpRlEaU+oEqj8LjkE5+f5R0p2hgcVV1" +
        "Ym2BbNlzYnQJcNBxD3UDckpvT3Lpc5Fx1nKydz14/XW4dxR6ynf3dS54xXfrcoFx3XNfcklv4nELdeJx929DdPFzmGwybTN1knGiaBh0qn9jUCnmSJC9gQuU" +
        "lZS/ih+OzJQOkKWKAY4RkB6MyIsOkMSPTIwvjbGO0opUhxaJ0YnEhpmGsYlEiVKHfYqcjmKNN4ySj0WQCYzpi/WPXI6pio+P4pTCjoaK9ZPmlLeCPY0I37BK" +
        "1n5gdY5oynBmdZptK2x7c3J0CXCBce50GnIpbwdy2HOIcYxyanc0eOl1dHfyedR303X2d8l3AXNVcbBza3I1b5Bx63T4ccdv9XMNdMBsy2zedOtxm2gWc+V/" +
        "71P/6qiSUoGNkxuVFIvajdiUg5DMiuaNP5BmjMSLBJAHkICMMI3YjiqLe4cYiQGKAoeehraJfYluh2GKqI6fjUSMhY97kFGM4ov1j66OyYpUj/2UQo+CipuT" +
        "fpWGg3iLX9qvRg1+J3Z/aC5wbnXVbdhrGXN8dAlwNXHJdDJyDW+9ccRzgXFCch93LHjWdTB3z3nad7N1u3fOdxdzKXGBc3hyJG9Accd0DnKbb6dzJXTpbGhs" +
        "hHQ9cqBoG3L/f1RX3u8plfuABJOblXCLl43alPuQ+YrMjWuQsIzBi/uPRZC2jC6N/Y6Bi6WHFokxikKHpIa6ibaJkYdGiq6O241WjHmPs5CajN6L8o//jvGK" +
        "F48QlcWPhoo5kwiWYYTbicvVlkIife12fGiTb2x1E26Ma7FyhHQMcOdwoXRLcvNudXGtc31x+3HSdiF4x3Xudql54neSdYF3z3ctcwFxT3OBchpv8HCgdCRy" +
        "c29Xczt0GG0LbCF0jXKsaCJx/3+YWsD00Je0gHKSFJbTi1iN1ZRukSiLrI2QkPmMvYvqj3yQ7IwqjRmP1YvLhw+JVYp7h6aGs4nkiayHIoqqjg2OYoxgj9yQ" +
        "3IzSi+OPQo8Ri9COFJU8kIWKzpJ5ljiFWohF0Wo+JHzAd5RoBG9ydWFuVGtYcph0JXCucIN0cHLtbjxxpXOJccpxmHYneMt1wHaUef53i3Vcd+N3XHPtcDFz" +
        "nnIkb7hwi3RRcmZvGXNidGFtymvTc+5y3mhLcP9/yl2i+YWaaIC8kWuWJIwAjbSUx5FEi3iNmZAsjaWLwo+bkAuNEY0bjxGM34f1iGOKoYeUhpeJ/4m3h++J" +
        "jo4sjl2MN4/xkAyNtou/j3CPI4t9jgGVoZB9ik6SzpYHhumGy8wuOhN7n3jGaIFuf3XCbi9rCnK1dEtwgnBxdKVy+m4RcalzpnGmcWd2OnjidZ52iXkleJF1" +
        "PncAeJVz6XAbc8RyPG+KcH50hnJkb+ZyiXS1bZdriHNQcx9pf2/vf99gif5anSmA+pC4lniMqYyFlBqSYYs8jZyQXI2Ni5KPtJApjfWMGo9LjPSH1IhrisWH" +
        "gYZ2iRSKwYe4iW+OSY5YjAqPAJE8jZ2Llo+bjzyLJ47jlAORfIrMkRWX3IahhWnI1zXgeXh5BWkBboN1I28Qa7dx0HR0cFpwWXTXcgZv43Cmc8FxhXEydkN4" +
        "9HV8dnh5SniXdSF3FHjOc+VwAXPlclRvWnBpdLhyZW+rcqx0B25nazRzqnNlabhuv3/NY20DV6AHgDCQ/ZbXjFmMVZRtkoiLBo2bkJCNfYtkj86QTY3ejBeP" +
        "g4wMiLeIc4rqh3WGV4kqis+HiIlMjmeOWYzfjg2RcY2Ii22Pxo9Xi9eNwpRmkYaKS5FPl7yHfYQfxG0xh3hLelNpfm2AdYZv9mpiceJ0onAxcD50B3MXb7Zw" +
        "oHPecWZx+nVNeAl2XHZkeWx4oXUAdyd4BnTkcORyAHNvbyxwT3TocmhvcnLIdFxuPWvccvtztWn3bXt/lGZRCHqjAIBgjziXOo0NjB6UvpKwi9CMl5DCjWyL" +
        "Mo/jkHCNxYwNj7mMJoiXiHOKDohlhjCJOYrch1SJI45/jliMr44SkaCNc4s8j+iPcouEjZmUwJGSisWQeZeWiHWD6b/uLA93HXuxaQZtenXzb+tqEnH7dNhw" +
        "FXAodD1zM2+UcKJzBXJTcc51XXgrdkh2WXmZeLl163ZCeEp08XDTcihzl28NcEB0InN8b0Ny6nS+bidrjnJTdBpqUG0xf0NpNQ20pgCAfY5cl5SNuIvSk/yS" +
        "z4uLjH6Q5Y1Ri/GO5ZCEjZyM747djDGIaIhiiiGISIb4iDOK24cOieiNgo5JjG6OAZHAjU6L+I71j36LIo1UlAWSkYoskIOXX4l6gsK7YyiFdfp7MmqhbIF1" +
        "cXD5atZwI3UlcRBwJXSHc2Zvh3C1c0JyWXGzdYF4ZXZMdmN53Hjnde52cXildBZx2HJkc9pvBnBDdHNzrG8vch91Om8ra1RyvHScasps7X7kaxcS/6kAgHmN" +
        "X5fcjU+LaJMek9mLL4xJkO+NHouVjsqQgo1gjLiO54wliCCIM4oaiBSGpogUisGHtIiSjW2OI4wVjtiQxo0Yi52O6I92i66M9pMykoSKgY9slxWKiYGmt8wj" +
        "63PjfNFqVGyVdQZxIWuqcFt1inEhcDR04nOxb4xw2XOScnJxq3W3eLR2ZnZ9eS95K3YEd7B4FHVRcetysHMucBJwVnTTc+5vKnJhdcdvR2smci91NWtbbKZ+" +
        "bW73FmKtDoBjjEeXGY7givCSNJPdi8qLBZDvjeeKLI6jkHeNHIx4juaMFojUh/+JEIjdhVOI8omqh1mIOo1ZjgSMv42vkNSN6YpGjt2Pe4tFjJ2TZJKIiuOO" +
        "VJfbisuAsLMcHxlyrX1sa/pri3WFcT1ranB1ddhxH3AjdCN05W95cN5zxnJ3cYZ1yXjhdmB2dHlheVB29XbGeF11bHHYctBzXnD5bz10B3QKcPtxcXUocEFr" +
        "y3FndadrymsZfqRwxRsNsXOAf4tWl5KOrIqjknaTHoyei/WPJ47tiv+NspCpjROMbY4fjUeIwYcBikCI54U0iASKzIc7iBWNeI4djKGNtZAVjvGKHo4CkLSL" +
        "EYxqk8SSxIp1jlqXzotdgPivUhrzbzl+6Wt6a0x12nE2a/5vYnX9cfVv6nM4dPRvQnC4c9ByVXE4dbB46nY2dkN5aXlRdsV2s3iBdWZxpHLLc3BwxG/+cxl0" +
        "DXCscVt1bHAia05xenUCbClrXX2WcoEg7LQVgbWKcJcmj5uKa5LMk3uMj4v4j3WODIvmjdOQ8Y0mjHaOa42NiMqHFoqFiAqGLogpigSINYgCjaeOSoyUjcmQ" +
        "Zo4RiwiOM5AAjPWLRJMrkxiLHo5kl8+MIYBqrH4VmW2lfmds8Wr2dB9yKmuJbzp1F3LGb6JzPnT7bwFwhXPRcixx4HSLeOp2BXYEeWN5THaJdpV4nHVacWdy" +
        "vnN6cIpvuHMddAxwW3E6dadwBmvKcIB1XWyRao98XXQqJei43YHsiYGXwY+TijCSHpTdjIWL+Y/DjjSL0I3wkDqOOYx+jraN2YjThyeKyYguhieISoo9iDGI" +
        "7YzSjnqMiY3ZkLmONIvzjV+QUYzcixuTj5Nyi8uNYpfMjQGAAqmfEBhr/X7tbHBqmXRgcidrEG8MdTNymm9Xcz10BHDCb09z03IGcYZ0YHjodtR1w3hceUd2" +
        "T3ZzeLd1U3EscqxzhXBSb21zI3QOcAxxEXXjcPBqSHB7dbtsBmq0e/t1wCkAvceCJomGl12QlIr0kWyUQ41+i/SPEo9di7uNC5GFjlGMhY7/jSWJ34c5ig6J" +
        "VYYeiGuKeogxiNaM/Y6tjIGN5pAIj1yL3o2JkKOMyovskuyT14t8jVaXxY4AgLulvQt0aEZ/fm33aTZ0oXIpa5xu3HRPcnFvDXNCdBNwiG8bc9Zy6HAzdDd4" +
        "7naudYh4WXlMdh92VXjXdVVx93Gfc51wJ28pcy10G3DFcPJ0J3Hras9venUobZFp3HqBd0guK8HCg1WIb5fwkI+Kp5GnlKCNaYvfj02PfIuTjRKRv45ajHiO" +
        "NI5jidqHNIo9iWyGBIh0iqKIH4iojBCPzIxmjd6QRI9zi7ONmZDgjKOLpZIvlCSMGo0pl6GPAICFotoGwWWRfzJum2nic/dySGtCbr50hHJnb9hyVnQ6cGdv" +
        "+HLtcuVw9nMheAl3nXVheGp5ZXYDdkx4DHZwcdZxo3PFcBJv+XJIdD1wlHDfdH1x/mpqb4R1pm07aQ1683jEMmXFz4R3hz6XcZGAikaRzJTtjUyLt495j4yL" +
        "X40IkeqOV4xbjlWOlInIhx+KXYl0ht2Hboq9iAKIbowUj+KMP43GkHGPf4t+jZuQFY15i1OSZJRvjLmM6JZtkA6AbZ/zAfBi0n/zblBpkXNPc3dr722idL5y" +
        "ZG+qcnF0a3BPb9pyCXPncL5zD3grd5Z1QHh+eYh273VCeEN2j3G6calz8XACb8hyYnRmcGpwynTQcRlrBm+EdSZu8mg4eUB6KDe3yQCGnIYBl/KRfIrlkOyU" +
        "QI4yi4+PoY+jiy+N/JAYj1qMQI54jsmJvIcNin+JhYa6h2mK3YjthzmMGo/8jB+NrpChj5SLTo2akE6NWYsCkpSUw4xfjKKWNJE6gH2cEf33X/d/vG8JaTRz" +
        "n3Ona5xtfXT0cmVvdnKBdJhwNG+4ciBz6nCFc/d3RXeQdRh4i3mndtp1M3h0dq9xnnGncxxx9G6UcnZ0j3A+cK10IHI5a6RufHWobrVoWnhpe3Q7Ic5Vh8qF" +
        "t5Z1koCKgpAIlZaOIItij8uPwIsAjeuQRo9gjCWOmI4AirWH+YmgiZuGlodiiv6I24cAjByPGI0CjZWQz4+vixyNmJCHjT6LrZG/lBqNC4xTlvSRfoCzmSv4" +
        "2Vz/f4pwzWjRcutz3WtJbVR0K3Npb0JykHTJcB9vlXI5c/NwTnPed2Z3jXX0d5h5y3bJdSN4p3bYcYVxqHNMce5uZHKKdL5wHHCRdHFyZGtIbnF1LW+KaIF3" +
        "dHysP57Syoj4hFmW8JKFihqQFJXnjgiLLY/oj9eLyIzRkGiPX4z/jayOL4qlh9iJt4mnhmyHS4oVicCHvosRjyyN3IxtkPGPv4vljIeQt40ai0yR2ZRrjbWL" +
        "8JWgksmAAZdJ86FZ/39tcadodXJAdCVsCm00dG5zgG8dcq10CXEcb35yX3MMcSdzz3eUd5x14Xe1eQF3zHUleOt2EXJ+cbZzjHH8bkRyrXQBcQ1whHTTcqVr" +
        "Am5udcNvfWi0dm991kMo11GKG4TclVWTgIqbjwqVJY/jiuOO74/ai4CMoZB4j0yMxo2ojkqKgoeiibOJnoYrhx2KEomTh2OL7o4pjaKMLZD6j7yLlYxZkM2N" +
        "5YrTkNaUp41Oi3CVKpMNgV6UZu5YVv9/bXKjaCtypnSLbOVsJ3TIc7FvEXLcdGNxNG9+cptzQXEcc9t32nfIdeZ36HlSd+p1PXhEd2dykXHZc+NxJW87cuV0" +
        "W3EZcIt0SXMDbNVtf3VvcJNo/3VhfvJHv9voizGDPpWhk2uKB4/hlE+PqYp/jt6PzIshjFWQcY8mjHSNjI5PikqHT4mZiX+G04bYifqIUofziq+OE41SjNaP" +
        "6Y+lizGMFJDQjZ+KQpC2lM6N2IrVlJSTTIHMkYTp+lL8f4ZzvWjzcR11C23WbCp0M3T7bxdyG3XOcV9vj3Lkc4hxIHPwdyx4BHb1dyV6rncTdlt4pXfEcqtx" +
        "/3M/clNvMnIZdbhxJ3CMdLZzYWylbX91E3GuaEF1K3/wS2ngsY1fgqCU+ZNwioGOwZSKj4iKLI7cj9SL3osbkICPHYw8jYaOcYo0hx6Jm4mGhp6Gr4kDiTaH" +
        "p4qTjh+NL4yhj/+Pu4v6i/WP/Y2Mit6PvJQpjpqKYZQklNOBkY+15FNPnH9udLBof3FUdVptk2zsc2F0DHDhcRd1/3FTb19y73OTcelywXdBeAN2yHcdesx3" +
        "AnY6eMR36nKOcepzX3JOb/VxE3XhcQRwVXTsc5NsSW1EdYFxp2hMdJx/rE8x5dGP0IEglHiUq4orjsaU9I+aigSOBZANjMmLDZC2j0KMLo2kjr2KS4cUicSJ" +
        "t4aVhq2JNYlJh3+KmI5UjTCMkY82kPqL54vxj0iOoYqaj9iUpY6GigWUxpSMgpmN+d95S/1+OXWUaOtwZXWRbT5skHNxdApwlHH4dBhyMW8Yct9zjHGdcnx3" +
        "OHjudYN3/nnSd911A3jLd/5yX3G8c2xyO2+jcfN09XHTbwl0CnS5bOFs8XTacZ5oS3PdfzxTCOonkmWBpZMBlf+K5o3VlGqQworqjTSQVozDiwaQ9490jC2N" +
        "0I4Yi3GHF4n1ifSGm4aziXGJZ4dliqWOkY1BjIePcJBAjOGL9Y+cjsKKXo/3lCePgYqqk1+VXIPOi07bgEc4fv91gGhQcGx1ym3payxzfHQIcERx0nQtchNv" +
        "zXHIc4NxUXIvdy542nU9d9d52He5dch3zncSczFxjHN1cidvUXHPdAtypm+4cyN04mx7bJV0LXKdaE1y/X+pVuTupJQKgSCThJVdi6eN2ZTkkO+K0Y1kkKKM" +
        "wov9jzmQrIwvjfaOcYudhxeJJ4o2h6SGuYmsiYqHTYqtjs+NU4x7j6qQjIzfi/SP7o7qiiSPDpWsj4WKTpPtlTaELYq11mpDUn3DdnposG9qdQVum2vGcoJ0" +
        "CnD0cKd0Q3L3boJxsXN7cQhy4nYheMl1+naueeB3l3WKd893KHMIcVlzf3IabwBxp3QgcnlvY3M0dA1tHWw1dHtyp2hScf9/8lnG80eXwYCRkvyVwItmjdiU" +
        "WJEgi7SNi5DtjMCL749ykOGMLY0Wj8WLxYcSiVCKcoenhriJ3YmqhyyKrI4GjmCMZ4/VkM+M1IvojzSPDYvgjhSVJZCFiuWSY5YPhaWIK9JAP1d8lneNaB5v" +
        "cXVRbl5raXKSdB1wuHCHdGly7G5GcaZzhnHScaJ2JHjKdch2l3n3d4x1YXffd1Jz8HA2c5ZyIG/CcJB0SXJnbyRzWHRRbdZr4nPactNodXD/fyhdqfj4mXWA" +
        "4pFclhWMEY26lLWRP4uCjZmQI42si8qPl5ADjRWNG48GjNyH+IhgipmHmIacifqJtIf6iZKOJY5cjD+P65ACjbmLxI9njyCLi44ElYyQfYpmkr2W24Uwh6/N" +
        "CTtOe3R4vGidbn91sm43axtys3RGcI5wd3SecvluHHGrc6RxsXF0djd44HWndo15IHiTdUd3/neMc+1wInO9cjpvl3CEdH9yZm/zcoR0pm2ka5lzQHMTaahv" +
        "9n9HYI39xJwzgB+RppZljLiMjJQHkliLR42akFCNkIubj66QII34jBiPO4zuh9mIZ4q7h4OGe4kOir2Hw4l0jkGOWIwSj/2QMo2gi52Pk48zizaO6JTtkHuK" +
        "5JEGl7CG3YVIybg2I3pPefpoHG6FdRNvF2vJcc10bXBicGB0zXIDb+1wp3O+cYtxPHZCePF1hHZ8eUR4mHUmdxF4xHPmcAdz3nJRb2Rwb3SucmRvt3KmdPdt" +
        "cmtGc5lzWWnfbst/O2NzArufDYBakO+WwoxpjF6UXZJ+ixCNnJCDjX6LbI/JkEWN4YwWj3eMBoi8iHCK44d2hlyJJIrMh5CJUo5fjliM544KkWWNjIt1j72P" +
        "UIvojcyUUZGEimWRRpeOh7SE+MRQMs54InpBaZdtgHVyb/pqc3HedJhwOnBFdPxyE2/AcKJz2XFtcQV2S3gFdmJ2Z3lmeJ51B3cjePlz5HDqcvxyaW81cFN0" +
        "3HJmb31ywHRKbkZr7nLrc6RpHm6LfwhmVwfYogCAi48tlyaNHowqlK+SqIvcjJmQt41wiz6P4JBqjcqMEI+ujCGIn4h0igmIaYY4iTaK3IdeiS6Oeo5ajLqO" +
        "FJGXjXmLSI/jj26Ll42ilK+Rj4rikHOXaoipg8DA1S1bd/F6nWkbbXt122/saiBx83TMcBhwLHQxcytvmXCgc/pxVHHUdVZ4I3ZIdll5jniwde52O3g7dOpw" +
        "03Ifc45vEXBAdBNzdW9McuB0qG4oa5pyQHQEam9tP3+5aDoMDqYAgK6OWZeFjcuL45PzksyLnIyHkOCNWYsAj+aQgY2njPiO14wwiHWIaYogiFKGBok2it6H" +
        "Hon3jYWOTox9jgiRvI1YiwuP9Y99izmNZJT6kZSKT5CFlzuJrYKVvEwp1XXMexRqtGx9dVVw9GrecBh1FHEOcCN0dnNYb4dwr3MzclVxtXV4eFZ2SXZeec14" +
        "23XrdmV4kXQNcdNyVnPJbwVwQXRhc59vMXITdR5vKWtccqZ0fmrjbPl+X2scEVSpAICwjWCXz41ni4GTGpPYi0KMVZDvjSuLqY7SkIONbYzHjuaMKYgviD6K" +
        "HogehrmIHIrHh8aIpI1yjiyMJ47hkMeNIYuvjuqPdovFjAmUKJKFiqGPcpfxibaBdri4JEN0t3yyamdskXXrcBtrtXBRdXhxH3AzdNVzpG+OcNVzhHJxcbJ1" +
        "sXindmV2fnkleSN2A3epeAJ1SXHtcqdzI3AUcFh0xnPnbzJyWnWxb0ZrN3IfdRtreGy8fvZt/hWtrACAlYxFlwaO7or/kieT04vUiwuQ6I3pijqOopBvjR+M" +
        "fY7ejBCI2If/iQqI3oVZiPCJpYdiiEONVY4BjMmNsZDJjemKTo7Zj3GLUoynk1SSfor6jlOXq4rmgHa0DyCBcpB9UmsSbJR1c3E+a35wd3XPcSVwL3QddN9v" +
        "hHDlc8FyfHGWdcx433Zndn95XXlPdv92yHhVdW1x43LPc1pwA3BHdAJ0CnALcnV1GnBHa+JxYnWUa+xrPX47cNEaTLBYgKqLT5d1jrKKrpJlkwuMoov0jxeO" +
        "5YoEjquQm40QjG2OEY03iMKH+4kyiOGFN4j8ib+HP4gYjW6OFIykjbCQBI7tiiOO+I+kixmMcpOrkrOKiI5Xl5mLbYCysEkbZ3AjftNrlmtbdc1xOmsXcGh1" +
        "93EAcPpzOHT0b1Fww3PTcl5xSnW6eO12QXZReWh5VHbQdrp4fXVocbJy0HNtcNJvDnQXdBBwv3FidWFwK2tpcXl18WtKa4d9N3KQHyG08YDZimmXB4+cinWS" +
        "uJNmjJCL9I9kjgSL643JkN+NIIxzjluNfIjGhw6KdIj+hS6IH4r3hzSIA42bjkCMlY3EkFWOCYsMjieQ74v4i0qTFZMFiy6OYZebjCiAHa11FhZukn5ObA9r" +
        "CXUVci5rom9DdRNy0G+ycz50/G8PcJJz0nI3cfN0knjrdg52EnlneU52l3adeJl1XHF0csNzeXCWb8hzHnQNcGxxQXWdcAxr5XCAdUxssGq7fAV0OyQZuLKB" +
        "E4p8l6GPk4o7kg2Ux4yFi/aPtI4qi9SN6ZArjjSMfI6njcmI0IciiruIJYYmiEOKMogwiO6MyY5vjIuN1ZCmji2L941XkECM4Ishk3uTYYvbjWKXmI0GgKyp" +
        "mhGea+5+0WyLaq10VHImayhvF3UucqJvZnNAdAJwz29ac9NyDnGZdGl46nbfddF4XnlJdlp2enizdVVxN3Kxc4VwXG98cyN0DnAbcRp12XD0amJwfXWpbCFq" +
        "4nutddcoK7yTgk6JhZc/kJSKAJJdlC+Nfov1jwGPVYu9jQWRdo5LjISO8I0Wid2HNYoAiUyGIYhlim2IMojajPWOoYyDjeWQ+I5Ti+ONgZCSjMyL9pLbk8CL" +
        "i41Zl5OOAIBfprcM/2g3f2BtEGpLdJVyJ2u0buZ0SXJ5bxtzQXQPcJNvJHPUcu9wQnRAeOt2tXWUeFl5SXYodlt40XVUcQFyoXOYcC9vOHMpdBhw03D4dBlx" +
        "7Grmb3t1EG2naQh7NndiLVTAjIN/iHaX05CPiriRnJSPjW+L5I9Cj3aLnI0SkbSOWIx7jiiOWYndhzeKNYlohgyIc4qaiCKIsowNj8eMa43hkDePcIu+jZeQ" +
        "1Yysi7eSI5QVjC+NM5d2jwCAJ6PVB01mgn8Mbq1p9XPmckJrVG7DdHpyaW/kclJ0MnBsb/9y6XLmcAF0JngEd6B1bHhmeWJ2CXZNeAJ2anHdcaJzvHAXbwNz" +
        "Q3Q4cKBw43RtcfpqgG+DdY5tTGk5eq544DGKxJSEoodIl1SRgIpYkcOU3I1Pi76PbY+Gi2iNCJHfjlWMXo5MjoeJyIciilSJcIbjh2yKtogFiHeMEo/cjESN" +
        "yJBkj3uLh42XkAiNf4tgklaUXozIjPOWQJAFgAag7wKGY8l/z25haaRzQHNvawFuqnS1cmhvtXJvdGFwVW/jcgZz6HDKcxV4JneadUh4fXmDdvV1Rng5dopx" +
        "wnGoc+pwBm/Tcl90YXBycNB0wXEWaxxvhXUQbgFpZnkBekk22Mi+hceGDZfZkXuK+ZDmlC+ONYuVj5mPnos3jf2QDo9XjEaOcI69ib2HEYp3iYKGwIdqitWI" +
        "8YdCjBmP94wmjbGQlY+Pi1aNnJBCjV6LEZKJlLKMb4ywlg2RLoAQnQ3+k2Dxf5NvF2lHc5Bzm2usbYZ06nJkb4FygHSOcDlvv3Idc+pwkHP9d0J3kXUieIp5" +
        "onbfdTZ4anapcaNxqHMUcfZun3JydIZwSHCydBJyMmu4bn91jm7AaId4MHubOj3NDof0hcaWW5J9ipeQA5WEjiKLbY/Ej7mLCI3vkDyPXYwrjpGO9Ym1h/2J" +
        "m4mXhp+HZIr3iOCHC4wcjxONCY2akMaPqosojZqQfI1Ci76RuJQJjR6MZZbOkW+AP5om+Xtd/39fcNdo5nLcc9FrW21ddCBzZ29Nco10vHAib5pyNHPwcFhz" +
        "4Xded4x1/HeUecN2zHUmeJ12zHGIcaZzQXHubm1yhHSzcCFwl3RgcllrWW5xdRBvkWirdz581T640X+IJIVvltiShooxkBWV2Y4OizuP5Y/Ti9eM2ZBjj2GM" +
        "CY6rjimKq4fhibSJp4Z4h1KKEonJh82LGI8qjeWMeJDtj76L84yPkLGNJItkkdeUX43KiwmWgpK6gIyXQ/RFWv9/O3GqaIRyKXQUbBRtNnRdc3dvInKldPhw" +
        "Gm9/clNzBHErc9B3hneVdeJ3rHnydsd1InjbdgJye3Gvc3tx9W5GcqN07nAMcIJ0vnKVaw1ubXWjb3po23Y6fQBDQNYEikyE+pVFk4WKt48PlR2P7or0jvGP" +
        "3YuSjK6Qeo9TjNONrY5IioyHsIm5iaOGPIcriheJn4d6i/qOLY2wjD2Q/I/Ci6iMZZDNjfSK75DZlJ+NZouPlRKTAYHnlGHv/1b/fzZyoGg3cpB0dGzobCd0" +
        "snOkbxFy0HRMcStvfHKMczRxGnPWd8p3vXXhd9p5QHfhdTZ4MHdTcotx0XPQcRpvO3LYdEhxE3CHdC9z7WvcbXp1THCMaCN2M34hR9Hak4tgg2CVlJNwiiWP" +
        "65RIj7SKk47ij9CLNYxjkHOPL4yGjZKOT4pVh2GJnomGhuWG5Yn/iF2HCIu9jheNYoznj+2PqYtFjCGQz42sil2QvZTGje6K9ZR+kzyBTJJ96qtT/39Pc7ho" +
        "AHIIdfNs22wsdCJ07m8achN1vnFab5Fy23N9cSJz8HchePt193cbep53DHZZeJZ3tnKqcftzL3JMbzlyFHWqcSdwkHSkc1Bssm2EdfZwqmhodQp/Jkt3306N" +
        "hYK9lOWTaoqYjsaUe4+LijuO24/Oi+mLJZB4jx2MRI2DjmiKNockiZiJgIamhrSJAIk6h7OKlo4bjTSMq4/5j7WLA4z5j/GNjIrwj7qUFY6jineUB5S2gf2P" +
        "quUTULR/QXSzaJpxSnVJbaJs/HNZdApw7nEcdfdxVm9rcu5zknH1cs93P3gGdtZ3I3rJdwh2SHjCd+lym3H0c15yVW8Ichp14HEScGl06XOQbGRtW3V1cbBo" +
        "iHSUf/dOOeRWj+CBMJRTlJOKL465lNKPiYr/je+P8ou9iwGQnI8qjCKNjo6dijOHBImpiZmGhYaaiRmJMYd0ioOONY0cjIGPFpDXi9eL3I8ijoWKkI++lHWO" +
        "b4oBlI+UTYLijePgVEw7fyt1sWgicX51oW1obMBzinQncL9xHHUxclZvRXIBdKxxy3Krd1t4E3aydyd69XcGdjF47ncec4xx6XONcmJv2XEfdRdyAnA+dCx0" +
        "1WwZbSp18XHEaKlz/3+sUgTpcZErgXWTlZSPipKNbZTsj0+KiI3Hj+CLXYumj4qPB4zNjGiOpIoHh7WIj4mJhj2GV4kJiQaHFYpQjjGN6os7jxeQ5IuUi6mP" +
        "QI5uiiKPr5TIjjiKfZMClemC5osm3HZIpn4Wdrlop3CkdfJtLWx4c650OXCEcQl1WXJGbwhy+nOucYlyZ3dYeAR2cXcDevt34HXzd+13KXNXca5zi3JCb3Zx" +
        "7HQacsBv2HMudOdsnGy1dCdyomiHcv9/AVbp7RyUE4E1k2OVQouqjdSUxJDfitCNUpCLjLqL948kkJmMJI3njliLjIcPiRWKH4eZhrCJlol5h0mKo465jUeM" +
        "dY+VkHSM1ovsj9eO2IoljwKVi496ilqTyZUAhHaKnNdBRIx9p3aCaNhvdHUAbrFr43KHdBFwDHG3dEVyA2+XcbxzgnEdcvd2KnjRdQx3vHnid6N1m3fTdydz" +
        "FHFnc35yHm8ScbF0HXKDb3ZzMnQFbS5sSnRtcqVog3H/f0xZzPK9ls6Ar5LklauLcI3YlECRFIu6jYCQ2oy8i/CPZZDUjCiNC4+yi7qHEYlCimKHooazic+J" +
        "noctiqeO9o1YjGaPyJC9jNKL5o8ij/6K6I4PlQaQgIr0kkmW3YTqiBDTGkCRfHB3jWhBb3V1Rm5sa4Jyk3QdcMpwk3RmcvNuVnGuc4Zx4nGxdil4zHXVdqB5" +
        "93eSdW133ndLc/dwP3OUciBv0XCWdEFybG8yc1J0RG3ka/RzyHLJaKBw/3+GXK/3apmDgAaSSJYCjCGNwJShkTWLio2UkBSNrIvPj4yQ+owXjRaP9IvSh/mI" +
        "V4qMh5OGnInviaqH/omSjhqOV4xCj+GQ8Yy5i8aPVY8Vi5SOApVwkHaKeJKklqqFb4ePzuY7jntQeLtov26EdaVuR2s0crN0RHCecIJ0mnL+bitxsnOkcb5x" +
        "g3Y8eOF1tHaWeSF4mHVTd/93hnPycCxzvXI7b6VwjHR5cm1vAnOAdJtts2uvczBzCWnXb/9/rl+U/C2cN4BAkZOWTYzCjI+U75FKi0qNkJA8jYuLmo+gkA6N" +
        "8YwNjyWM3ofQiFuKp4d4hnSJ/Imsh72Ja44vjkqMDI/qkBiNlouVj3qPHos4juCUzJBriu6R6pZ0hg2GIMqfN3N6N3n8aEZul3UPby5r7HHXdHhwfHB3dNZy" +
        "Em8JcbtzyXGkcVt2U3gAdp52k3lPeKh1P3cfeMhz+HAdc+lyXW+AcIR0tXJ1b9VysXT2bYprZ3OZc1dpFm/pf7JidwEUnwCAcpDTlqGMaIxalDySZ4sLjY2Q" +
        "ao1yi2ePtZAtjdWMCI9bjO+HsohfisuHZ4ZSiQ6KtoeKiUuOS45IjOCO+JBMjYCLb4+njzuL543DlDCRcopxkS6XUofehMvFOzMleQd6P2m/bZF1bG8La5Bx" +
        "6XSbcExwVnT/chpv1HCuc95xfHEcdlR4C3ZzdnV5aHildRR3KHj3c+tw9nL8cmtvRHBhdNhybG+NcsB0PW5PawNz3nOXaUZumX97ZV0GNqIAgLaPI5cRjS2M" +
        "NZSekp2L5oyYkK2NcotGj9mQXo3LjA+PoIwZiKCIcIr9h2eGOokuitOHYokxjnCOVIy+jgyRio12i0uP1Y9gi6CNpZSXkYeK9pBllzmI1IOSwb0urnfPeo5p" +
        "OW2Ddctv82o3cfd0xnAkcDZ0K3Mqb6dwpHP7cV1x5XVaeCJ2U3ZheYt4sXX3djt4MXTscNtyGXOJbxpwR3QLc3RvV3LcdJVuLmurcjB07WmQbU5/MWhAC2el" +
        "AIDejlOXc43ei/OT5ZLDi6eMipDYjVyLDI/ikHuNrYz5js6MK4h4iGeKGIhQhgyJMorYhyaJ/o18jkyMhI4Gka2NWIsQj+yPdItGjW2U5pGLimWQfJcKidWC" +
        "Zb04Ki12qHv/ac5sg3VDcPhq8XAYdQlxFXArdG5zVG+PcLJzLXJZccF1dnhRdk12YnnFeNV18HZheIR0CHHYck9zwG8KcEN0VHOZbzdyCnUHbyhra3KSdGdq" +
        "/WwHf9hqIhCsqACA5Y1fl8KNeYuWkxOT14tUjF+Q7I0yi7mO1ZB/jXaMzY7fjCiIOohDihqIJYbDiB2KxofSiLCNcY4sjDOO5JC9jSaLuY7mj3KL1IwWlBiS" +
        "f4q+j2+XxIncgUW5qCWedJF8lmp6bJZ11XAYa8NwT3VpcSJwN3THc5xvk3DVc3lycXG5dax4nnZkdn15GHkZdgN3n3jvdEJx6XKZcxJwFHBXdLNz2m80ck51" +
        "lm9Baz9yBnX7aotsyX5wbQQVAKwAgNCMTJf6jQWLGZMjk9OL64sZkOaN8opMjqeQcI0pjISO14wMiN6HAooAiN+FXojpiZyHZYhFjUmO94vIjaeQs43fikyO" +
        "xI9Zi0+MopMykmOKAI8+l2eK64ArtQkh/nKJfVJrQ2y4dXtxV2utcJZ14nFJcFd0OHT5b65wC3TecqRxx3X0eAF3lHateYN5dXYxd/R4dHWTcRZz+nOAcDVw" +
        "f3QodDNwRXKidTZwdmsncop1rGs4bJF+/W/mGWyvB4Chix2XJ46EiouSJZPHi3SLw4/XjayK141ykFmN3Is5js6M8oeIh8CJ7Yehhf+HvIl6hwWI5IwrjtKL" +
        "bo10kLmNq4rsjbSPWYvhiz6TXZJmil6OHJcoizeAQrFOHBdxT373a+1rrHX8cXlrbHCxdTJySHBJdHZ0MnCccA90EnOmcaB1BHkwd452oHmveZl2IHcFebt1" +
        "rHH/chN0rHAbcF90V3RPcA9yqnWUcGxrwnG5dRxspmv0fRVyrx4ws4iAw4osl62OX4pEkm+TFYxVi7mPGY7AirONi5CWjeOLOI4UjTSIiYfQiS6IvYX2h+GJ" +
        "s4f/h9SMX44BjGSNj5ASjs+K3o3sj6+LzYsnk9KSxYoQjjaXOowAgLGtdRe6brB+YGxUa0l1M3Jaa+ZveHU6cgZw7nNsdCRwR3DJcwBza3Exdcl4GHdFdk55" +
        "lXl8ds920Hi/dYpxrHLxc55wym//c0h0NnClcXN1tnA2aydxp3VcbPFqDX3Tc1ojNbdggReKWpdfj3GKKJLfk5KMZovYj4eOAou7jcaQ/o0UjF6OfY2eiLKH" +
        "A4qUiASGEIgmig2IG4jejKyOUox5jcKQhI4Ui+qNPZAijNeLH5Nbk0GL341bl1yNAIBTqpISJ2zofsBsrmrMdFJyMmtNbyx1M3K3b4FzTXQNcOtvcnPgciVx" +
        "uXSBePp29nXteHB5WHZ3dpJ4vnVmcVJyxHOScHlvm3MydBxwO3Ezdd1wCGuMcI91pGxJah58aXXyJ1C7VIJmiXeXEZCDiv+RQZQMjXKL6Y/mjkCLto33kFyO" +
        "PIx2jtmN/YjOhyeK6Ig9hhiIV4pciCqI2oznjpGMgY3ekOOORovijXaQgYzOi/6Sx5Osi5uNXZdmjgCACKexDYdpK39CbSdqX3SMcilrzm7zdEZyhW8uc0d0" +
        "EXCkbzdz2HL8cFl0UHj0dsV1qHhjeVJ2OnZreNR1X3EUcq1znnBBb1BzNHQgcOtwCnUXcfZqCXCHdQdtyWlBe/Z2fyx4v02DnYhul6mQhoq8kYiUcY1mi+CP" +
        "K49li5iNBZGejk6MdY4VjkGJ04cuiiOJWoYIiGmKjIgfiLWMBI+7jG2N3ZAoj2OLwY2SkMWMsIvDkhWUBYxCjTqXTI8AgMujzQjbZnZ/6W3DaQh02XJAa2pu" +
        "0HRycnFv9XJVdDFwe28Pc+1y73AXdDV4CHevdX94cHlndhl2XHgEdnJx8HGwc8FwJm8ac0x0PnC3cPZ0aXEEa6Jvj3WAbWhpc3pzeP8wqcNMhL6HRpcukXSK" +
        "XpGxlMCNSIu7j1mPd4tljQCRzI5JjFqOOo5yicKHGopDiWOG4IdkiqaIA4h9jAiPzoxEjcaQVY9xi4uNkpD5jIGLcJJJlEuM2Yz/lhmQAICjoOgDG2TDf61u" +
        "d2m8czZzbmsbbrx0tHJ0b8xyd3RncGdv+XIQc/hw5nMreDF3rnVleI55kXYPdl54RHaacd5xwHP4cCJv9nJxdHFwlHDudMlxJ2tJb6B1D24naa1533l2Ne3H" +
        "Y4XThgCXoZFdivCQxZQBjiCLgI90j3uLIo3kkOiOOowtjk2Olomhh/eJVIlfhqmHToq1iNiHM4z8jtiME42fkHSPcYtHjYSQH41NiwuSapSJjGuMqpbQkA2A" +
        "lJ0I/z1h/399bzdpcHOVc6hr0G2jdPVye2+icpN0nHBXb+ByMnMCcbZzHHhXd691RXijebd2/3VVeH52wHHGccVzKXEWb8dyjHSacGxw1nQcckZr6G6gdZBu" +
        "5mjSeBR7zTlOzKyG/4W7liaSYoqPkOSUWY4Li1uPoY+bi/iM3JAbj0aMF450jtSJoIfsiX+JfIaQh06K3IjPhwSMCY/8jPyMkZCvj5WLJI2OkGaNPIvGkaaU" +
        "7YwkjG6WopFagMmaIfoeXv9/N3DpaP9y03PMa3FtbHQec29vYnKWdL5wMW+scj1z+3Buc/Z3Z3ebdRJ4pHnNduB1OnikdtZxnnG3c0txAm+McpZ0vHA8cK50" +
        "Y3Jka4BuinUKb6xo7XcgfAs+ytAbiDWFcJatkm+KMJD+lLKO/oozj8qPuYvNjMuQSI9MjP+NlY4MipqH04mfiZOGb4dFiv2IvYfNiwyPGo3gjHSQ2Y+ui/GM" +
        "hpCejSGLbZHMlEWN1IsXllySp4AQmD317Vr/fxBxt2ibch90CmwjbUZ0V3N6bzRyqnT0cCRvkHJZcwxxQHPjd4x3oXX3d7d5+nbZdTV433YIcpFxwnODcQZv" +
        "YXKwdPdwJHCcdL9ym2svboV1m2+RaBt3In05Qk/VnYlfhP6VGpNviruP/JT7jt+K8I7ej8WLi4yikGOPQ4zKjZqOLoqAh6iJqImRhjaHIYoFiZqHeovxjiGN" +
        "row+kO6PtIusjGaQv430igCR1JSLjXOLpJXzku+AapVb8KpX/38DcqFoSXKAdGJs9GwwdKdzo28actB0RXEwb4Zyi3M1cStz5HfMd8Z183fleUB37nVHeDN3" +
        "V3Kacd5z0nEmb1Ry43RKcSdwnXQwc/Br/G2QdUFwnWhgdh1+XUbg2SmLdYNplW+TW4orj9uUKo+pipKO0I+4izKMXZBgjyCMf42DjjmKSodbiZCJeYblhuKJ" +
        "8Yhahw+LvI4NjWSM7I/mj6GLTYwnkMeNs4p1kL+UuY3/ihGVZ5Mtgc6SeutWVP9/FXOyaA5y9HTdbOJsMHQRdOlvHnIRdbFxXG+XctlzfnE0c/13I3gFdgl4" +
        "KXqndx92b3ied8BywnESdD5yZW9fci11u3FIcLd0t3NibORtsHX/cM1ovHUTf3lKe97CjHmCsJSkkzSKgI6dlD6PXIoWjqWPl4vAi/yPQY/nixiNUI4piv+G" +
        "9oheiUaGdoaCicOIBIeKimWO4YwBjH+PwY97i9iLyI+zjVmKz4+IlM+Ne4pflLmTYIE9kJbm8FD/f0d05GjkcXp1cG3obEJ0j3RDcDZyYHUxcplvunIzdNdx" +
        "SXMleIp4VnYueHd6FnhfdqR4FHgzc/NxTnSscqxvbHJ4dTFycHDPdDx032zObcd1vHEIaRl16X96TizjiY6Pge6T4JMfit+NXJRcjx+KpI2Ij4WLXYuijy+P" +
        "vovAjCeOKYrIhp6IPIknhh+GNYmriMaGF4okjs2MvYsoj7CPbIt7i4KPvI0kikaPZJQFjhiKwpMglMeB842/4VBNt39Vdf1ojnHKdd1twWwedNF0bnATcmp1" +
        "bXKab5JyRXTocRRz9XeZeE92+Hdkeid4QXZweBx4RHO+cRp0sXKHbwlyR3UxciZwa3Q9dONsQ21Ode9x0Gjnc/9/+FEM6AGRUYGik5eUoorJjZeUAZBxiriN" +
        "5Y/3i4GLyY+fjxyM6ox7jq6KHIfMiJuJk4ZPhmuJEYkQhyeKWI4yjfKLRI8TkNuLm4uwjzaOaooxj6uUro46io2T4ZS7gjyMFd1FSdZ+9HXEaMxwq3XubUds" +
        "lHO2dEZwoHEcdWFyV28jcgl0u3GlcoJ3aHgVdox3GHoHePV1DHj7dzNzanHFc5ZyUW+Ucf90H3LRb/RzMXTmbLds0HQdcqlownL/f1hV8uyTkxiBRpM9lR+L" +
        "p43BlJmQvoq9jTKQY4yfi96P/o9zjAmNwI4ni2OH64joie2Gc4aLiWWJTIcoinuOho0ajFKPYpA9jK+LxI+cjqWKCI/ZlEiPUIpFk4iVqIOdinrYK0Xpfad2" +
        "pmgecJ11G27jax1zrXQ1cEFx5XRncidvyHHkc6VxS3Ild0549HU3d+N5/XfCdb9363c4czFxhHOScjJvNHHKdCNymW+Uczh0BW1IbGF0YXKnaLVx/3+nWNLx" +
        "MZbVgMOSxZWNi2+NzJQZkfaKrY1mkLWMpYvaj0CQrYwPjeqOgYuPh/GIGooxh3yGjomeiW2HC4qCjsSNLIxBj5iQg4ypi76P647MisiO45TDj0+K4JIGloCE" +
        "CYno0whB+Hx1d7Noim+hdWBuoWvBcrx0RHD/cMJ0hXIab4hx13OpcRBy5XZLeO51AHfIeRB4snWVd/p3XnMVcVxzp3I0b+5wrnRIcn5vSnNXdD9t+GsKdLhy" +
        "wGjMcP9/3lu39u2YooA6kkuWDIxPjeaUtJFai8GNw5BBjeyLE5DIkDiNZY1kjzyMKYheibiK8IcFhxKKXYoniImKGY+XjuGM1o9tkX+NXIxrkO+Pv4tVj7GV" +
        "E5E+i06TT5dfhpWI0c9IPMx6K3fTZ+htf3SYbVZqOHGZcytvjW9ac2Nx1W0CcHFyXXB/cDJ103Z5dEt1GniVdhd0zHVidvBxa2+bcRhxn20Lb9lyuXC8bUZx" +
        "pXLNa/5p1nEzcTlnEW7JfWRdr/tynZ6Ce5OFmHaOGI+5lheUp422j+iSpo8SjhqSEZOhj5ePqZHNjrCKsoszjZeKg4l1jPqMw4rdjHCRM5FsjyyS+ZNGkOWO" +
        "15KykoSOpJEYmBSUAY5tlSSaHYovirbMpzapdgd1aWWkao5xJmt0Z/Rtq3BnbG9sOHCNbuxqzWxSb2htQ23FcZFzSHHccad0XHPLcE5yDHPSbiVsKW7ibXJq" +
        "imtSb35tYmqabUVvyGiFZgBu/204ZNdpq3lDXXUAX6OBhkuWMJyKkoKSEpoDmJ6RSJOblqeT5ZG1le+WpJNmk4WV/5LqjrePT5HtjrONgpA6kReP5JBklWaV" +
        "l5MalhCYppQWk9OWBZf1kpWVAJyfmHOSHplhnpCPso2yymowvHAZcZJh1mXvbBxnHWMeaRhsCmjBZ2trFGp0ZgZokmrRaHZoq2yXbmxsymx4b2pu1GsfbQFu" +
        "FmpJZxxpB2mzZXpmKGqoaH5lVWg4ajFkkmGHaCJpwF8hZK9zZlvdBJmqSYyzmkWhOJiXl+SebZ05l4GY3JtDmV6X55pVnEWZ3pjvms2Y1ZRqlROX8JSlkz+W" +
        "HpcZlZuW8Zotm2eZopu5naWa8JhnnOScCpksm2ehrJ6XmGyeB6Slli+T/cm/KRdpW2tAXIpfo2Z8YUldt2LWZRViiGH7ZPZjbmCsYSxko2IQYull7WfvZQ5m" +
        "mmjBZz9lR2ZCZ65j2WBvYohiZl/eX1hjKGIOX3lhfWMJXiVbe2GPYshZ91zaa7FXrQjvsviTwKDFp4SfYJ5CpVikeJ5cn62idKCBnrOhSaODoPef86EvoHKc" +
        "0ZyAnqOcS5upnayezpwGnhmijKLZoMui6aQ5onGglqNTpMKgaKJRqD+mZKBWpROrUZ+pmrfK6SLLX8Fjd1XHV6ZePlr7Vbxa5l2KWr9Z61wvXNVYxlkkXNRa" +
        "HFqHXY5fvF2oXQBgYV/5XMldy16bW9NYKVppWoZXslfoWgZaCFcKWRZbRVZAU9JYTlpSUmRUMmIOUqwLPbyInXmosK9fqNemI63BrFqn5KcLqzupTacfqsar" +
        "WKmzqI6qLKm4pe2ljKcFpqykxabbpzWmIqfhqoKr66mSq6WtX6uZqWCsS60cqk6rurBLr96p5K2Ms4mpHqQVzQ0c91RGWitNjU77VFxRL007UVNUYlFqUDpT" +
        "xFKtT0tQgFJiUZNQhVN4VeJTpVOzVUdVElOhU59U5lE7T0lQnlANTv5N11A/UHdNBE8GUepM4EmdTlZQTElrSsFWZkqpDVjG8qjxsQm5yrL/sJW2pbbYsROy" +
        "+bSYs8GxKLTQtcKzEbPEtLyzsbC7sD6yC7HHr5GxrrJKsfaxRrUDtqS0+bXrtxq2brTIttO3F7XmtbK61bn9tCO4cL1KtZavMNFtFbNI3U5PQ+dDq0nSRuxC" +
        "LEYPSZ1GiUXqR6xH8URHRTZHWEZ6RehHsUlaSPtHukl3SX5H0Ee4SHZGCETTRDZF/kK/QiZFy0RVQnRDR0XqQQ4/4UKpRL0+Dz+ZSa1AaQ4L0TO2K73Gw7i+" +
        "3bySwfrB7L3uvX7Ag7/fvdG/ZMHFvxm/i8Dev1C9PL2evri9nrwRviS/C76Fvk7BHsL5wALCwcNpwu7A1sLlw63BKMI3xtPFv8EQxMLIgMIMvTLXRw8dO5FB" +
        "5TfbN7k8njouN545JjwyOhk5ADvrOp84uDhPOqM5zzisOjM8HjusOhA86js9Olw6JDtaOUM3xTckOFg28DXdN6k3nDVTNt03SDW+Mpw1SjeYMlgyvzrONMQN" +
        "KNw5xTbK988vzG7KL87Ozp7LdMuTzfnMp8shzYTOW83AzO7Nj82Vy3bLn8wJzCzLScxDzXjMy8wBz8zP7860zyzRQ9ARz4XQgNHizx7QSdND0x7QsdGF1SDR" +
        "eMw/38UJVCxQMt0qZCokLrks7ymWK5ItICwnK4Asfyy4Kp8qzitUK5cq2CsCLTMsviuyLJ8sTytIK9QriSrjKCUpZykPKKAn9ijjKEcn";
        var bin = window.atob(b64); var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        c.decodeAudioData(bytes.buffer.slice(0), function (buf) { SB_Audio._endBuf = buf; playBuf(buf); },
          function () { SB_Audio.beep(0.5); });
      } catch (_e) { SB_Audio.beep(0.5); }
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
    playReadyVoice: function (onEnd, preloadOnly) {
      var done=false;
      var finish=function(){ if(done) return; done=true; if(typeof onEnd==="function") onEnd(); };
      if (!preloadOnly && (!prefs.soundEnabled || !prefs.speechEnabled || clampNum(prefs.speechVolume,0,100,100)<=0)) { window.setTimeout(finish,10); return; }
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
        if (SB_Audio._readyBuf) { if (!preloadOnly) playBuf(SB_Audio._readyBuf); else finish(); return; }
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
        c.decodeAudioData(bytes.buffer.slice(0),function(buf){ SB_Audio._readyBuf=buf; if (!preloadOnly) playBuf(buf); else finish(); },
          function(){ if (!preloadOnly) SB_Audio.speak("준비",finish); else finish(); });
      } catch(_e) { if (!preloadOnly) SB_Audio.speak("준비",finish); else finish(); }
    },
    /* 준비음·출발음 파일을 미리 디코딩해 둔다. 시작 버튼 직후 준비 음성이
       바로 나오고, 출발음과 타이머 시작 시점이 어긋나지 않게 하기 위함. */
    preloadPrepSounds: function () {
      try { SB_Audio.playReadyVoice(null, true); } catch (_e) {}
      try { SB_Audio.playStartSound(true); } catch (_e) {}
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
    /* 출발음 파일을 미리 디코딩해 둬서 출발음과 타이머 시작이 같은 순간에 맞는다.
       준비 단계 동안 onStart(타이머 시작)는 절대 먼저 부르지 않는다. */
    SB_Audio.preloadPrepSounds();
    function fireStart() {
      if (cancelled) return;
      if (!o.noStartSound) SB_Audio.whistleLong();
      if (typeof o.onPhase === "function") o.onPhase("start");
      if (typeof o.onStart === "function") o.onStart();
    }
    function scheduleGap() {
      var target = performance.now() + gapMs;
      timerB = window.setTimeout(fireStart, Math.max(0, target - performance.now()));
    }
    if (typeof o.onPhase === "function") o.onPhase("ready");
    if (!useVoice) {
      scheduleGap();
      return cancel;
    }
    var startedGap = false;
    function enterGap() {
      if (cancelled || startedGap) return;
      startedGap = true;
      window.clearTimeout(timerA);
      if (typeof o.onPhase === "function") o.onPhase("gap");
      scheduleGap();
    }
    /* 시작 버튼 직후 바로 준비 음성 재생 (미리 디코딩된 버퍼 사용) */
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

    // 1. 효과음 볼륨 (0~200%, 100% = 옛 10% 크기)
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
    volInput.max = "200";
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
    addRow("효과음 음량 (최대 200%)", "Web Audio 리미터로 외부 음악을 끊지 않고 믹싱합니다.", volWrap);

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
    verNote.textContent = "새 스케치북 v125 (" + VERSION + ") · 1280×800 고정 무대";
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

  /* 첫 터치에서 오디오를 열고 준비음·출발음을 미리 디코딩해 둔다 */
  document.addEventListener("pointerdown", function () { SB_Audio.unlock(); }, { once: true, capture: true });
})();
