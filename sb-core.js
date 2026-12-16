/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 공통 엔진 + 동적 모듈 로더 (sb-core.js)
 * 기준: RULES.md (v85 / 20261216-sb4)
 * ========================================================================== */
(function () {
  "use strict";

  var VERSION = "20261216-sb4";
  var STAGE_W = 1280;
  var STAGE_H = 800;
  var PREF_KEY = "ifirst_sb_prefs_v4";

  var modules = Object.create(null);
  var moduleListeners = [];

  function isStudentQrRoute() {
    var path = (window.location.pathname || "").toLowerCase();
    var params = new URLSearchParams(window.location.search || "");
    if (
      path.indexOf("/join") === 0 ||
      path.indexOf("/phone") === 0 ||
      path.indexOf("/kiosk") === 0
    ) {
      return true;
    }
    if (
      params.has("join") ||
      params.has("code") ||
      params.get("role") === "phone" ||
      params.get("phone") === "1" ||
      params.get("mode") === "phone"
    ) {
      return true;
    }
    return false;
  }

  function shouldActivate() {
    if (isStudentQrRoute()) return false;
    var params = new URLSearchParams(window.location.search || "");
    return params.get("new") === "1";
  }

  var DEFAULT_PREFS = {
    tvSafe: false,
    soundEnabled: true,
    sfxVolume: 100,
    dynamicTts: false,
    wakeLockEnabled: true
  };

  function loadPrefs() {
    try {
      var raw = window.localStorage.getItem(PREF_KEY);
      if (!raw) return Object.assign({}, DEFAULT_PREFS);
      var parsed = JSON.parse(raw);
      return Object.assign({}, DEFAULT_PREFS, parsed || {});
    } catch (_e) {
      return Object.assign({}, DEFAULT_PREFS);
    }
  }

  function savePrefs(prefs) {
    try {
      window.localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch (_e) {
      // ignore storage quota errors
    }
  }

  /* 동적 모듈 로더 */
  function ensureAsset(tagName, attrName, url) {
    var list = document.querySelectorAll(tagName + "[" + attrName + "]");
    for (var i = 0; i < list.length; i++) {
      var val = list[i].getAttribute(attrName) || "";
      if (val.indexOf(url.split("?")[0]) === 0) return;
    }
    var el = document.createElement(tagName);
    if (tagName === "link") {
      el.rel = "stylesheet";
      el.href = url;
    } else {
      el.src = url;
      el.defer = true;
    }
    document.head.appendChild(el);
  }

  function loadDynamicModules() {
    ensureAsset("link", "href", "/sb-equip.css?v=" + VERSION);
    ensureAsset("script", "src", "/sb-equip.js?v=" + VERSION);
  }

  function registerModule(name, api) {
    if (!name || !api) return;
    modules[name] = api;
    for (var i = 0; i < moduleListeners.length; i++) {
      try {
        moduleListeners[i](name, api);
      } catch (_e) {
        // ignore listener errors
      }
    }
  }

  function getModule(name) {
    return modules[name] || null;
  }

  function onModuleReady(fn) {
    if (typeof fn === "function") {
      moduleListeners.push(fn);
    }
  }

  /* 제5 원칙: Web Audio API 전용 믹싱 엔진 */
  var SB_Audio = (function () {
    var ctx = null;
    var masterGain = null;
    var limiter = null;
    var voiceBuffers = Object.create(null);

    function ensureContext() {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!ctx) {
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        limiter = ctx.createDynamicsCompressor();
        limiter.threshold.setValueAtTime(-4, ctx.currentTime);
        limiter.knee.setValueAtTime(12, ctx.currentTime);
        limiter.ratio.setValueAtTime(12, ctx.currentTime);
        limiter.attack.setValueAtTime(0.003, ctx.currentTime);
        limiter.release.setValueAtTime(0.15, ctx.currentTime);
        masterGain.connect(limiter);
        limiter.connect(ctx.destination);
      }
      if (ctx.state === "suspended") {
        ctx.resume().catch(function () {});
      }
      return ctx;
    }

    function getGainValue() {
      var p = SB_Core.prefs;
      if (!p.soundEnabled) return 0;
      var pct = Math.max(0, Math.min(500, Number(p.sfxVolume) || 0));
      return (pct / 100) * 0.45;
    }

    function tone(freq, duration, type, delay, gainScale) {
      var audio = ensureContext();
      if (!audio) return;
      var vol = getGainValue() * (gainScale == null ? 1 : gainScale);
      if (vol <= 0) return;

      var now = audio.currentTime + (delay || 0);
      var osc = audio.createOscillator();
      var g = audio.createGain();

      osc.type = type || "triangle";
      osc.frequency.setValueAtTime(freq, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(g);
      g.connect(masterGain);

      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    function playClick() {
      tone(640, 0.055, "sine", 0, 0.45);
    }

    function playTick() {
      tone(920, 0.05, "triangle", 0, 0.65);
    }

    function playCountdown(num) {
      var freq = num === 1 ? 1046.5 : num === 2 ? 932.3 : 830.6;
      tone(freq, 0.14, "triangle", 0, 1.0);
    }

    function playStart() {
      tone(784, 0.12, "triangle", 0, 0.95);
      tone(1174.66, 0.24, "triangle", 0.11, 1.15);
    }

    function playDiceRoll() {
      for (var i = 0; i < 6; i++) {
        tone(420 + (i % 3) * 140, 0.055, "triangle", i * 0.09, 0.65);
      }
    }

    function playFinish() {
      tone(880, 0.16, "sawtooth", 0, 0.85);
      tone(1108.73, 0.16, "sawtooth", 0.14, 0.9);
      tone(1318.51, 0.38, "triangle", 0.28, 1.2);
      tone(1760, 0.42, "sine", 0.32, 0.8);
    }

    function playExplosion() {
      var audio = ensureContext();
      if (!audio) return;
      var vol = getGainValue();
      if (vol <= 0) return;
      var now = audio.currentTime + 0.01;

      tone(220, 0.45, "sawtooth", 0, 1.8);
      tone(95, 0.85, "square", 0.02, 2.0);
      tone(58, 1.1, "sawtooth", 0.04, 1.9);

      var dur = 1.15;
      var len = Math.floor(audio.sampleRate * dur);
      var buf = audio.createBuffer(1, len, audio.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audio.sampleRate * 0.34));
      }
      var noise = audio.createBufferSource();
      noise.buffer = buf;
      var filter = audio.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + dur);
      var g = audio.createGain();
      g.gain.setValueAtTime(Math.min(2.2, vol * 2.4), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(filter);
      filter.connect(g);
      g.connect(masterGain);
      noise.start(now);
      noise.stop(now + dur);
    }

    function loadVoiceBuffer(key, url) {
      var audio = ensureContext();
      if (!audio || !key || !url) return Promise.resolve(false);
      return fetch(url)
        .then(function (res) {
          if (!res.ok) throw new Error("fetch_failed");
          return res.arrayBuffer();
        })
        .then(function (arr) {
          return audio.decodeAudioData(arr);
        })
        .then(function (decoded) {
          voiceBuffers[key] = decoded;
          return true;
        })
        .catch(function () {
          return false;
        });
    }

    function playVoiceCue(key) {
      var audio = ensureContext();
      if (!audio || !voiceBuffers[key]) return false;
      var vol = getGainValue();
      if (vol <= 0) return false;
      var src = audio.createBufferSource();
      var g = audio.createGain();
      src.buffer = voiceBuffers[key];
      g.gain.setValueAtTime(vol * 1.4, audio.currentTime);
      src.connect(g);
      g.connect(masterGain);
      src.start(0);
      return true;
    }

    function speakDynamic(text) {
      if (!SB_Core.prefs.soundEnabled || !SB_Core.prefs.dynamicTts) return;
      if (!text || !("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        var utter = new SpeechSynthesisUtterance(String(text));
        utter.lang = "ko-KR";
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
      } catch (_e) {
        // ignore TTS errors
      }
    }

    return {
      unlock: ensureContext,
      playClick: playClick,
      playTick: playTick,
      playCountdown: playCountdown,
      playStart: playStart,
      playDiceRoll: playDiceRoll,
      playFinish: playFinish,
      playExplosion: playExplosion,
      loadVoiceBuffer: loadVoiceBuffer,
      playVoiceCue: playVoiceCue,
      speakDynamic: speakDynamic
    };
  })();

  /* 제7 원칙 1번: WakeLock 화면 꺼짐 방지 */
  var wakeSentinel = null;
  var wakeWanted = false;

  function acquireWakeLock() {
    wakeWanted = true;
    if (!SB_Core.prefs.wakeLockEnabled) return;
    if (!navigator.wakeLock || !navigator.wakeLock.request) return;
    if (wakeSentinel && !wakeSentinel.released) return;
    navigator.wakeLock
      .request("screen")
      .then(function (sentinel) {
        wakeSentinel = sentinel;
        sentinel.addEventListener("release", function () {
          wakeSentinel = null;
        });
      })
      .catch(function () {});
  }

  function releaseWakeLock() {
    wakeWanted = false;
    if (wakeSentinel) {
      var s = wakeSentinel;
      wakeSentinel = null;
      s.release().catch(function () {});
    }
  }

  /* 제6·8 원칙: 상한 제한 없는 자동 글자 맞춤 (fitTextInBox) + 메모이제이션 */
  function fitTextInBox(el, box, opts) {
    if (!el || !box) return;
    opts = opts || {};

    var style = window.getComputedStyle(box);
    var padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    var padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    var availW = Math.floor(box.clientWidth - padX);
    var availH = Math.floor(box.clientHeight - padY);
    if (availW <= 20 || availH <= 20) return;

    var text = (el.textContent || "").trim();
    var isNumeric = opts.numericOnly != null
      ? !!opts.numericOnly
      : /^[0-9:.\-+/?!%\s]+$/.test(text);
    var singleLine = !!(opts.singleLine || isNumeric);

    var shapeKey = isNumeric ? "N:" + text.length : "T:" + text;
    var memoKey = shapeKey + "@" + availW + "x" + availH + ":" + (singleLine ? "1" : "M");
    if (!opts.force && el.dataset.sbFitKey === memoKey) {
      return;
    }

    var minSize = opts.minSize || 24;
    var maxSize = opts.maxSize || Math.min(720, Math.floor(availH * (isNumeric ? 1.06 : 0.94)));
    if (maxSize < minSize) maxSize = minSize;

    el.style.whiteSpace = singleLine ? "nowrap" : "normal";
    el.style.maxWidth = singleLine ? "none" : availW + "px";
    el.style.wordBreak = "keep-all";
    el.style.overflowWrap = "normal";

    var low = minSize;
    var high = maxSize;
    var best = minSize;

    for (var i = 0; i < 11 && low <= high; i++) {
      var mid = Math.floor((low + high) / 2);
      el.style.fontSize = mid + "px";

      var fitsW = Math.max(el.scrollWidth, el.offsetWidth) <= availW + 1;
      var fitsH = Math.max(el.scrollHeight, el.offsetHeight) <= availH + 1;
      if (fitsW && fitsH) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    el.style.fontSize = best + "px";
    el.dataset.sbFitKey = memoKey;
  }

  /* 제1 원칙: 1280 x 800 스케일 계산 */
  function updateStageScale() {
    var vp = document.getElementById("sb-viewport");
    if (!vp) return;
    var vv = window.visualViewport;
    var vw = vv ? vv.width : window.innerWidth;
    var vh = vv ? vv.height : window.innerHeight;
    var ratio = Math.min(vw / STAGE_W, vh / STAGE_H);
    if (SB_Core.prefs.tvSafe) {
      ratio *= 0.93;
    }
    var safeRatio = Math.max(0.15, Math.round(ratio * 10000) / 10000);
    vp.style.setProperty("--sb-scale", String(safeRatio));
  }

  /* 공통 UI 헬퍼: 토스트 & 설정 모달 */
  var toastTimer = null;
  function showToast(msg) {
    var stage = document.getElementById("sb-stage");
    if (!stage) return;
    var el = stage.querySelector(".sb-toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "sb-toast";
      stage.appendChild(el);
    }
    el.textContent = msg;
    el.classList.remove("sb-hidden");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      el.classList.add("sb-hidden");
    }, 2200);
  }

  function openSettingsModal(onChange) {
    var stage = document.getElementById("sb-stage");
    if (!stage) return;
    var existing = stage.querySelector(".sb-modal-backdrop");
    if (existing) existing.remove();

    var backdrop = document.createElement("div");
    backdrop.className = "sb-modal-backdrop";
    backdrop.innerHTML =
      '<div class="sb-modal-card" role="dialog" aria-modal="true" aria-label="새 스케치북 설정">' +
      '  <div class="sb-modal-head">' +
      '    <h2>⚙ 설정 (새 스케치북 ' + VERSION + ')</h2>' +
      '    <button type="button" class="sb-btn" data-sb-close>닫기</button>' +
      '  </div>' +
      '  <div class="sb-modal-body">' +
      '    <div class="sb-pref-row">' +
      '      <div class="sb-pref-info">' +
      '        <strong>TV 안전 여백 (93%)</strong>' +
      '        <span>TV 미러링 시 가장자리 잘림을 막기 위해 1280×800 무대를 93%로 안전 축소합니다.</span>' +
      '      </div>' +
      '      <button type="button" class="sb-btn" data-pref-toggle="tvSafe"></button>' +
      '    </div>' +
      '    <div class="sb-pref-row">' +
      '      <div class="sb-pref-info">' +
      '        <strong>웹앱 효과음·알림음 (외부 음악 보호)</strong>' +
      '        <span>Web Audio 믹싱으로 유튜브 뮤직 재생을 끊지 않고 함께 재생합니다.</span>' +
      '      </div>' +
      '      <button type="button" class="sb-btn" data-pref-toggle="soundEnabled"></button>' +
      '    </div>' +
      '    <div class="sb-pref-row">' +
      '      <div class="sb-pref-info">' +
      '        <strong>효과음 볼륨 (최대 500%)</strong>' +
      '        <span>리미터가 내장되어 큰 볼륨에서도 소리가 찢어지지 않습니다.</span>' +
      '      </div>' +
      '      <div class="sb-range-wrap">' +
      '        <input type="range" min="0" max="500" step="10" data-pref-range="sfxVolume">' +
      '        <span class="sb-range-val" data-pref-val="sfxVolume"></span>' +
      '        <button type="button" class="sb-btn" data-sb-test-sound>테스트</button>' +
      '      </div>' +
      '    </div>' +
      '    <div class="sb-pref-row">' +
      '      <div class="sb-pref-info">' +
      '        <strong>화면 꺼짐 방지 (WakeLock)</strong>' +
      '        <span>큰화면 수업 중 태블릿·TV 화면이 자동으로 꺼지지 않게 유지합니다.</span>' +
      '      </div>' +
      '      <button type="button" class="sb-btn" data-pref-toggle="wakeLockEnabled"></button>' +
      '    </div>' +
      '    <div class="sb-pref-row">' +
      '      <div class="sb-pref-info">' +
      '        <strong>동적 텍스트 음성 안내 (선택 TTS)</strong>' +
      '        <span>이름·동작명 등 바뀌는 문구만 읽어줍니다. 외부 음악 보호를 위해 기본 꺼짐입니다.</span>' +
      '      </div>' +
      '      <button type="button" class="sb-btn" data-pref-toggle="dynamicTts"></button>' +
      '    </div>' +
      '    <div class="sb-pref-row">' +
      '      <div class="sb-pref-info">' +
      '        <strong>기존 라이브 화면으로 돌아가기</strong>' +
      '        <span>기존 도장 플레이룸 화면(/)으로 바로 이동합니다.</span>' +
      '      </div>' +
      '      <button type="button" class="sb-btn sb-btn--danger" data-sb-legacy>기존 화면 열기</button>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    function syncControls() {
      backdrop.querySelectorAll("[data-pref-toggle]").forEach(function (btn) {
        var key = btn.getAttribute("data-pref-toggle");
        var on = !!SB_Core.prefs[key];
        btn.textContent = on ? "켜짐" : "꺼짐";
        btn.classList.toggle("sb-btn--active", on);
      });
      var range = backdrop.querySelector('[data-pref-range="sfxVolume"]');
      var valEl = backdrop.querySelector('[data-pref-val="sfxVolume"]');
      if (range && valEl) {
        range.value = String(SB_Core.prefs.sfxVolume);
        valEl.textContent = SB_Core.prefs.sfxVolume + "%";
      }
    }

    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop || ev.target.closest("[data-sb-close]")) {
        SB_Audio.playClick();
        backdrop.remove();
        return;
      }
      var toggleBtn = ev.target.closest("[data-pref-toggle]");
      if (toggleBtn) {
        var key = toggleBtn.getAttribute("data-pref-toggle");
        SB_Core.setPref(key, !SB_Core.prefs[key]);
        SB_Audio.playClick();
        syncControls();
        if (typeof onChange === "function") onChange();
        return;
      }
      if (ev.target.closest("[data-sb-test-sound]")) {
        SB_Audio.playStart();
        return;
      }
      if (ev.target.closest("[data-sb-legacy]")) {
        SB_Audio.playClick();
        window.location.href = "/?new=0";
      }
    });

    var volInput = backdrop.querySelector('[data-pref-range="sfxVolume"]');
    if (volInput) {
      volInput.addEventListener("input", function () {
        SB_Core.setPref("sfxVolume", Number(volInput.value) || 0);
        syncControls();
      });
    }

    syncControls();
    stage.appendChild(backdrop);
  }

  var SB_Core = {
    version: VERSION,
    STAGE_W: STAGE_W,
    STAGE_H: STAGE_H,
    active: false,
    prefs: loadPrefs(),
    audio: SB_Audio,
    isStudentQrRoute: isStudentQrRoute,
    shouldActivate: shouldActivate,
    updateStageScale: updateStageScale,
    fitTextInBox: fitTextInBox,
    fitElementInBox: fitTextInBox,
    acquireWakeLock: acquireWakeLock,
    releaseWakeLock: releaseWakeLock,
    showToast: showToast,
    openSettingsModal: openSettingsModal,
    registerModule: registerModule,
    getModule: getModule,
    onModuleReady: onModuleReady,

    setPref: function (key, value) {
      SB_Core.prefs[key] = value;
      savePrefs(SB_Core.prefs);
      if (key === "tvSafe") {
        updateStageScale();
      }
      if (key === "wakeLockEnabled") {
        if (value && wakeWanted) acquireWakeLock();
        if (!value) releaseWakeLock();
      }
    },

    mount: function () {
      if (!shouldActivate()) return null;
      SB_Core.active = true;

      document.documentElement.classList.add("sb-active");
      if (document.body) {
        document.body.classList.add("sb-active");
      }

      loadDynamicModules();

      var viewport = document.getElementById("sb-viewport");
      if (!viewport) {
        viewport = document.createElement("div");
        viewport.id = "sb-viewport";
        viewport.innerHTML = '<div id="sb-stage" data-sb-version="' + VERSION + '"></div>';
        document.body.appendChild(viewport);
      }

      updateStageScale();
      window.addEventListener("resize", updateStageScale);
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", updateStageScale);
      }

      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible" && wakeWanted && SB_Core.prefs.wakeLockEnabled) {
          acquireWakeLock();
        }
      });

      document.addEventListener(
        "pointerdown",
        function () {
          SB_Audio.unlock();
        },
        { once: true, passive: true }
      );

      return document.getElementById("sb-stage");
    }
  };

  window.SB_Core = SB_Core;
})();
