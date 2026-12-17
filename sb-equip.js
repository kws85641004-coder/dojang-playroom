/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 장비실 8종 모듈 (sb-equip.js)
 * 기준: RULES.md (v90 / 20261217-sb9 · 1단계 장비실 8종 기존 핵심 기능 전면 계승)
 * ========================================================================== */
(function () {
  "use strict";

  var Core = window.SB_Core;
  if (!Core || !Core.isActive) return;

  var KEYS = {
    timer: "ifirst_sb_eq_timer_v3",
    sw: "ifirst_sb_eq_sw_v3",
    dice: "ifirst_sb_eq_dice_v2",
    draw: "ifirst_sb_eq_draw_v2",
    reaction: "ifirst_sb_eq_reaction_v3",
    bomb: "ifirst_sb_eq_bomb_v2",
    wifi: "ifirst_sb_eq_wifi_v2"
  };

  function readStore(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return Object.assign({}, fallback);
      return Object.assign({}, fallback, JSON.parse(raw) || {});
    } catch (_e) {
      return Object.assign({}, fallback);
    }
  }

  function writeStore(key, obj) {
    try { window.localStorage.setItem(key, JSON.stringify(obj)); } catch (_e) {}
    // 옛 화면과 같은 설정을 보도록 옛 저장 키에도 함께 쓴다.
    try {
      if (key === KEYS.dice && obj.missions) {
        var items = [];
        for (var n = 1; n <= 12; n++) items.push(String(obj.missions[n] || ""));
        if (items.every(function (v) { return v.trim(); })) {
          window.localStorage.setItem("dojang-monday-strength-dice-v1", JSON.stringify({ version: 1, items: items }));
        }
        window.localStorage.setItem("dojang-monday-dice-count", obj.count === 2 ? "2" : "1");
      } else if (key === KEYS.reaction && Array.isArray(obj.moves)) {
        window.localStorage.setItem("dojang-playroom.signal-movements.v1", JSON.stringify(obj.moves));
      } else if (key === KEYS.sw) {
        window.localStorage.setItem("dojang-playroom.stopwatch-decimals.v1", obj.showDecimals ? "1" : "0");
      } else if (key === KEYS.wifi) {
        window.localStorage.setItem("dojang_elem_wifi_qr_v1", JSON.stringify({ ssid: obj.ssid || "", password: obj.password || "", security: obj.security || "WPA" }));
      }
    } catch (_e2) {}
  }

  function readLegacy(key) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_e) { return null; }
  }

  function formatMMSS(sec) {
    var s = Math.max(0, Math.ceil(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  function formatElapsed(ms, showDecimals) {
    var safe = Math.max(0, Math.floor(ms));
    var totalSec = Math.floor(safe / 1000);
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    var base = String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
    if (!showDecimals) return base;
    var cs = Math.floor((safe % 1000) / 10);
    return base + "." + String(cs).padStart(2, "0");
  }

  function formatKoreanElapsed(totalSec) {
    var sec = Math.max(0, Math.floor(totalSec));
    var m = Math.floor(sec / 60);
    var r = sec % 60;
    if (m > 0 && r > 0) return m + "분 " + r + "초";
    if (m > 0) return m + "분";
    return r + "초";
  }

  function randInt(min, max) {
    var span = max - min + 1;
    if (span <= 1) return min;
    if (window.crypto && window.crypto.getRandomValues) {
      var buf = new Uint32Array(1);
      var lim = Math.floor(4294967296 / span) * span;
      do { window.crypto.getRandomValues(buf); } while (buf[0] >= lim);
      return min + (buf[0] % span);
    }
    return min + Math.floor(Math.random() * span);
  }

  function mk(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = String(text);
    return el;
  }

  function todayIsoDate() {
    try {
      var parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).formatToParts(new Date());
      var map = {};
      parts.forEach(function (p) { map[p.type] = p.value; });
      return map.year + "-" + map.month + "-" + map.day;
    } catch (_e) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function renderQrInto(container, payload, sizePx) {
    if (!container) return;
    container.innerHTML = "";
    var sz = sizePx || 260;
    var text = String(payload || "");
    if (!text) return;

    // 1) Core.makeQrDataUrl (qrcode-generator)
    if (typeof Core.makeQrDataUrl === "function") {
      var dataUrl = Core.makeQrDataUrl(text);
      if (dataUrl) {
        var img = document.createElement("img");
        img.src = dataUrl;
        img.alt = "QR 코드";
        img.style.width = sz + "px";
        img.style.height = sz + "px";
        container.appendChild(img);
        return;
      }
    }
    // 2) window.QRCode.toCanvas (node-qrcode browser bundle)
    if (window.QRCode && typeof window.QRCode.toCanvas === "function") {
      try {
        var canvas = document.createElement("canvas");
        window.QRCode.toCanvas(canvas, text, { width: sz, margin: 1 }, function () {});
        canvas.style.width = sz + "px";
        canvas.style.height = sz + "px";
        container.appendChild(canvas);
        return;
      } catch (_e) {}
    }
    // 3) new window.QRCode (qrcodejs)
    if (typeof window.QRCode === "function") {
      try {
        new window.QRCode(container, { text: text, width: sz, height: sz });
        return;
      } catch (_e) {}
    }
    // 4) Fallback text
    var fb = mk("div", "", "QR 생성 모듈을 불러오지 못했습니다.");
    fb.style.color = "#0f172a";
    fb.style.fontWeight = "800";
    fb.style.padding = "20px";
    container.appendChild(fb);
  }

  /* ── 공통 준비 단계는 Core.prepareReadyStart 사용 (전 화면 통일) ── */
  function prepareReadyStart(opts) { return Core.prepareReadyStart(opts); }

  /* ── 공통: 코치 PIN 인증 모달 (출석부 연동용, 1280×800 무대 내 표시) ─────── */
  function openCoachPinModal(title, subtitle, onUnlocked) {
    var stageEl = Core.getStage && Core.getStage();
    if (!stageEl) return;
    var old = stageEl.querySelector(".sbe-pin-modal-inst");
    if (old) old.remove();

    var backdrop = mk("div", "sb-modal-backdrop sbe-pin-modal-inst");
    var card = mk("div", "sb-modal-card");
    card.style.maxWidth = "480px";

    var head = mk("div", "sb-modal-head");
    head.appendChild(mk("h3", "sb-modal-title", "🔒 " + (title || "코치 인증")));
    var closeBtn = mk("button", "sb-btn sb-btn-ghost", "닫기 ✕");
    closeBtn.type = "button";
    closeBtn.style.height = "38px";
    closeBtn.addEventListener("click", function () {
      Core.audio.click();
      backdrop.remove();
    });
    head.appendChild(closeBtn);

    var body = mk("div", "sb-modal-body");
    body.style.alignItems = "center";
    body.style.textAlign = "center";

    if (subtitle) {
      var p = mk("p", "sbe-hint", subtitle);
      p.style.fontSize = "16px";
      body.appendChild(p);
    }

    var row = mk("div", "sbe-btn-group");
    var pinIn = mk("input", "sbe-input");
    pinIn.type = "password";
    pinIn.inputMode = "numeric";
    pinIn.placeholder = "코치 PIN 입력";
    pinIn.style.width = "210px";
    pinIn.style.textAlign = "center";
    pinIn.style.letterSpacing = "4px";

    var submitBtn = mk("button", "sb-btn sb-btn-primary", "열기");
    submitBtn.type = "button";
    row.append(pinIn, submitBtn);

    var errEl = mk("div", "", "");
    errEl.style.minHeight = "22px";
    errEl.style.color = "#fb7185";
    errEl.style.fontSize = "15px";
    errEl.style.fontWeight = "800";

    function submit() {
      var pin = pinIn.value.trim();
      if (!pin) {
        errEl.textContent = "PIN을 입력해 주세요.";
        return;
      }
      submitBtn.disabled = true;
      errEl.textContent = "";
      fetch("/api/spec/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pin })
      })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, data: d }; });
        })
        .then(function (res) {
          if (!res.ok || !res.data.token) {
            errEl.textContent = res.data.error === "too_many_attempts"
              ? "입력을 여러 번 틀렸어요. 잠시 후 다시 시도해 주세요."
              : "비밀번호가 맞지 않아요.";
            submitBtn.disabled = false;
            return;
          }
          try { sessionStorage.setItem("dojo-spec-session", res.data.token); } catch (_e) {}
          Core.audio.click();
          backdrop.remove();
          if (typeof onUnlocked === "function") onUnlocked(res.data.token);
        })
        .catch(function () {
          errEl.textContent = "서버와 연결하지 못했어요.";
          submitBtn.disabled = false;
        });
    }

    submitBtn.addEventListener("click", submit);
    pinIn.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") submit();
    });

    body.append(row, errEl);
    card.append(head, body);
    backdrop.appendChild(card);
    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop) {
        Core.audio.click();
        backdrop.remove();
      }
    });
    stageEl.appendChild(backdrop);
    window.setTimeout(function () { pinIn.focus(); }, 0);
  }

  function isEditableTarget(target) {
    return !!(target && target.closest && target.closest("input, textarea, select, button, a, [contenteditable='true']"));
  }

  /* ==========================================================================
   * 1. 수업 타이머 (준비→시작 즉시 출발 · 즉시 입력 · Space/R 단축키 · 1줄 종료)
   * ======================================================================== */
  function buildTimer() {
    var st = readStore(KEYS.timer, { seconds: 60, mode: "work", countSound: true, readyVoice: true });

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";
        var curMin = Math.floor(st.seconds / 60);
        var curSec = st.seconds % 60;

        var c1 = mk("div", "sb-setting-card");
        c1.appendChild(mk("h3", "sb-setting-card-title", "설정된 시간"));

        var preview = mk("div", "sbe-timer-preview");
        var digits = mk("div", "sbe-timer-digits", formatMMSS(st.seconds));

        var direct = mk("div", "sbe-timer-direct");
        var minIn = mk("input", "sbe-input sbe-timer-num");
        minIn.type = "number";
        minIn.min = "0";
        minIn.max = "99";
        minIn.value = String(curMin);
        var secIn = mk("input", "sbe-input sbe-timer-num");
        secIn.type = "number";
        secIn.min = "0";
        secIn.max = "59";
        secIn.value = String(curSec);

        function applyInputs() {
          var m = Math.max(0, Math.min(99, parseInt(minIn.value, 10) || 0));
          var s = Math.max(0, Math.min(59, parseInt(secIn.value, 10) || 0));
          st.seconds = Math.max(5, m * 60 + s);
          writeStore(KEYS.timer, st);
          digits.textContent = formatMMSS(st.seconds);
        }

        minIn.addEventListener("input", applyInputs);
        secIn.addEventListener("input", applyInputs);

        var applyBtn = mk("button", "sb-btn sb-btn-primary", "적용");
        applyBtn.type = "button";
        applyBtn.style.height = "40px";
        applyBtn.addEventListener("click", function () {
          Core.audio.click();
          applyInputs();
          rerender();
        });

        direct.append(minIn, mk("span", "sbe-timer-unit", "분"), secIn, mk("span", "sbe-timer-unit", "초"), applyBtn);
        preview.append(digits, direct);

        var adjRow = mk("div", "sbe-btn-group");
        [[-60, "- 1분"], [-10, "- 10초"], [10, "+ 10초"], [60, "+ 1분"]].forEach(function (pair) {
          var b = mk("button", "sb-btn sbe-chip-btn", pair[1]);
          b.type = "button";
          b.addEventListener("click", function () {
            Core.audio.click();
            st.seconds = Math.max(5, Math.min(5999, st.seconds + pair[0]));
            writeStore(KEYS.timer, st);
            rerender();
          });
          adjRow.appendChild(b);
        });
        c1.append(preview, adjRow);

        var c2 = mk("div", "sb-setting-card");
        c2.appendChild(mk("h3", "sb-setting-card-title", "빠른 시간 선택"));
        var preRow = mk("div", "sbe-btn-group");
        [[10, "10초"], [30, "30초"], [60, "1분"], [90, "1분 30초"], [120, "2분"], [180, "3분"], [300, "5분"]].forEach(function (p) {
          var b = mk("button", "sb-btn sbe-chip-btn" + (st.seconds === p[0] ? " is-active" : ""), p[1]);
          b.type = "button";
          b.addEventListener("click", function () {
            Core.audio.click();
            st.seconds = p[0];
            writeStore(KEYS.timer, st);
            rerender();
          });
          preRow.appendChild(b);
        });
        c2.appendChild(preRow);

        var c3 = mk("div", "sb-setting-card");
        c3.appendChild(mk("h3", "sb-setting-card-title", "수업 모드 및 알림"));
        var modeRow = mk("div", "sbe-btn-group");

        var workBtn = mk("button", "sb-btn sbe-mode-btn" + (st.mode === "work" ? " is-active" : ""), "🔥 운동 타이머");
        workBtn.type = "button";
        workBtn.addEventListener("click", function () {
          Core.audio.click();
          st.mode = "work";
          writeStore(KEYS.timer, st);
          rerender();
        });

        var restBtn = mk("button", "sb-btn sbe-mode-btn" + (st.mode === "rest" ? " is-active" : ""), "💧 휴식 타이머");
        restBtn.type = "button";
        restBtn.addEventListener("click", function () {
          Core.audio.click();
          st.mode = "rest";
          writeStore(KEYS.timer, st);
          rerender();
        });

        var cntBtn = mk("button", "sb-btn sbe-mode-btn" + (st.countSound ? " is-active" : ""), st.countSound ? "🔔 3초 카운트음 켜짐" : "🔕 3초 카운트음 꺼짐");
        cntBtn.type = "button";
        cntBtn.addEventListener("click", function () {
          Core.audio.click();
          st.countSound = !st.countSound;
          writeStore(KEYS.timer, st);
          rerender();
        });

        var readyBtn = mk("button", "sb-btn sbe-mode-btn" + (st.readyVoice ? " is-active" : ""), st.readyVoice ? "🗣️ 준비·시작 음성 켜짐" : "🔇 준비·시작 음성 꺼짐");
        readyBtn.type = "button";
        readyBtn.addEventListener("click", function () {
          Core.audio.click();
          st.readyVoice = !st.readyVoice;
          writeStore(KEYS.timer, st);
          rerender();
        });

        modeRow.append(workBtn, restBtn, cntBtn, readyBtn);
        c3.appendChild(modeRow);

        host.append(c1, c2, c3);
        return null;
      },

      mountBig: function (onExit) {
        var totalMs = Math.max(5000, st.seconds * 1000);
        var remMs = totalMs;
        var running = false;
        var preparing = false;
        var started = false;
        var cancelPrep = null;
        var endAt = 0;
        var raf = null;
        var lastBeepSec = -1;

        var display = mk("div", "sb-big-display");
        var modeLabel = mk("div", "sb-big-hud-pill", st.mode === "rest" ? "💧 휴식" : "🔥 운동");
        var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
        toggleBtn.type = "button";
        var minusBtn = mk("button", "sb-btn", "-30초");
        minusBtn.type = "button";
        var plusBtn = mk("button", "sb-btn", "+30초");
        plusBtn.type = "button";
        var resetBtn = mk("button", "sb-btn", "리셋");
        resetBtn.type = "button";

        function adjustSeconds(delta) {
          Core.audio.click();
          var next = Math.max(1000, Math.min(5999000, remMs + delta * 1000));
          remMs = next;
          if (running) endAt = performance.now() + remMs;
          if (!running && !preparing) totalMs = Math.max(totalMs, remMs);
          lastBeepSec = -1;
          paintClock();
        }
        minusBtn.addEventListener("click", function () { adjustSeconds(-30); });
        plusBtn.addEventListener("click", function () { adjustSeconds(30); });

        function onKey(ev) {
          if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
          if (isEditableTarget(ev.target)) return;
          if (ev.code === "Space") { ev.preventDefault(); toggleRun(); }
          else if (ev.key && ev.key.toLowerCase() === "r") { ev.preventDefault(); Core.audio.click(); resetAll(); }
        }

        var big = Core.openBigScreen({
          // 일시정지 상태에서도 나가기는 2회 터치로 통일한다.
          isRunning: function () { return running || preparing || started; },
          onExit: onExit,
          onCleanup: function () {
            running = false;
            preparing = false;
            started = false;
            if (cancelPrep) { cancelPrep(); cancelPrep = null; }
            if (raf) cancelAnimationFrame(raf);
            document.removeEventListener("keydown", onKey);
          }
        });

        function paintClock(overrideText) {
          if (overrideText) {
            display.textContent = overrideText;
            display.className = "sb-big-display is-preparing";
            Core.fitTextInBox(display, big.stage, { min: 64, max: 360, singleLine: true, padX: 0.9, padY: 0.84 });
            return;
          }
          var secLeft = Math.ceil(remMs / 1000);
          display.textContent = formatMMSS(secLeft);
          display.className = "sb-big-display";
          if (secLeft <= 3 && secLeft > 0) display.classList.add("is-timer-urgent");
          else if (secLeft <= 10 && secLeft > 0) display.classList.add("is-timer-warn");
          else display.classList.add(st.mode === "rest" ? "is-timer-rest" : "is-timer-work");
          Core.fitTextInBox(display, big.stage, { min: 64, max: 420, singleLine: true, padX: 0.9, padY: 0.84 });
        }

        function resetAll() {
          running = false;
          preparing = false;
          started = false;
          if (cancelPrep) { cancelPrep(); cancelPrep = null; }
          if (raf) cancelAnimationFrame(raf);
          raf = null;
          remMs = totalMs;
          lastBeepSec = -1;
          toggleBtn.textContent = "시작";
          toggleBtn.className = "sb-btn sb-btn-primary";
          paintClock();
        }

        function tick() {
          if (!running) return;
          remMs = Math.max(0, endAt - performance.now());
          var secLeft = Math.ceil(remMs / 1000);
          if (st.countSound && secLeft <= 3 && secLeft >= 1 && secLeft !== lastBeepSec) {
            lastBeepSec = secLeft;
            Core.audio.warnTick();
          }
          paintClock();
          if (remMs <= 0) {
            running = false;
            raf = null;
            Core.audio.endChime(true);
            big.showResult({
              title: "시간 종료!",
              singleLine: true,
              // 결과 팝업 '다시' = 재시작으로 통일한다.
              onRetry: function () { resetAll(); toggleRun(); }
            });
            return;
          }
          raf = requestAnimationFrame(tick);
        }

        function beginCountdown() {
          preparing = false;
          cancelPrep = null;
          if (remMs <= 0) remMs = totalMs;
          running = true;
          started = true;
          endAt = performance.now() + remMs;
          toggleBtn.textContent = "일시정지";
          toggleBtn.className = "sb-btn sb-btn-danger";
          paintClock();
          raf = requestAnimationFrame(tick);
        }

        function toggleRun() {
          if (preparing) {
            preparing = false;
            if (cancelPrep) { cancelPrep(); cancelPrep = null; }
            toggleBtn.textContent = remMs < totalMs ? "계속" : "시작";
            toggleBtn.className = "sb-btn sb-btn-primary";
            Core.audio.click();
            paintClock();
            return;
          }
          if (running) {
            running = false;
            if (raf) cancelAnimationFrame(raf);
            raf = null;
            toggleBtn.textContent = "계속";
            toggleBtn.className = "sb-btn sb-btn-primary";
            Core.audio.click();
            return;
          }
          /* ±30초 조절과 무관하게, 처음 시작할 때만 준비 단계를 거친다 */
          var isFresh = !started;
          if (isFresh) {
            preparing = true;
            toggleBtn.textContent = "준비 취소";
            toggleBtn.className = "sb-btn sb-btn-warn";
            cancelPrep = prepareReadyStart({
              useVoice: !!st.readyVoice,
              gapMs: 900,
              onPhase: function (ph) {
                if (!preparing) return;
                if (ph === "ready") paintClock("준비");
              },
              onStart: beginCountdown
            });
          } else {
            Core.audio.start();
            beginCountdown();
          }
        }

        toggleBtn.addEventListener("click", toggleRun);
        resetBtn.addEventListener("click", function () {
          Core.audio.click();
          resetAll();
        });

        document.addEventListener("keydown", onKey);
        big.hud.appendChild(modeLabel);
        big.stage.appendChild(display);
        big.foot.append(toggleBtn, minusBtn, plusBtn, resetBtn);
        window.requestAnimationFrame(function () { paintClock(); });
      }
    };
  }

  /* ==========================================================================
   * 2. 스톱워치 (준비→시작 음성 · 10초 경과 음성 · 1등 차이 · Space/L/R · 하단 78px 여백)
   * ======================================================================== */
  function buildStopwatch() {
    var st = readStore(KEYS.sw, { showDecimals: false, tenSecVoice: true, readyVoice: true, laps: [] });
    if (!Array.isArray(st.laps)) st.laps = [];
    if (!st.decimalsMigrated) {
      try {
        var legacyDec = window.localStorage.getItem("dojang-playroom.stopwatch-decimals.v1");
        if (legacyDec === "1" || legacyDec === "0") st.showDecimals = legacyDec === "1";
      } catch (_e) {}
      st.decimalsMigrated = true;
      writeStore(KEYS.sw, st);
    }

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";

        var c1 = mk("div", "sb-setting-card");
        c1.appendChild(mk("h3", "sb-setting-card-title", "표시 형식 및 음성 안내"));
        var row1 = mk("div", "sbe-btn-group");

        var bSec = mk("button", "sb-btn sbe-mode-btn" + (!st.showDecimals ? " is-active" : ""), "분:초 (00:00)");
        bSec.type = "button";
        bSec.addEventListener("click", function () {
          Core.audio.click();
          st.showDecimals = false;
          writeStore(KEYS.sw, st);
          rerender();
        });

        var bDec = mk("button", "sb-btn sbe-mode-btn" + (st.showDecimals ? " is-active" : ""), "소수점 (00:00.00)");
        bDec.type = "button";
        bDec.addEventListener("click", function () {
          Core.audio.click();
          st.showDecimals = true;
          writeStore(KEYS.sw, st);
          rerender();
        });

        var bTen = mk("button", "sb-btn sbe-mode-btn" + (st.tenSecVoice ? " is-active" : ""), st.tenSecVoice ? "🗣️ 10초마다 음성 켜짐" : "🔇 10초마다 음성 꺼짐");
        bTen.type = "button";
        bTen.addEventListener("click", function () {
          Core.audio.click();
          st.tenSecVoice = !st.tenSecVoice;
          writeStore(KEYS.sw, st);
          rerender();
        });

        var bReady = mk("button", "sb-btn sbe-mode-btn" + (st.readyVoice ? " is-active" : ""), st.readyVoice ? "🗣️ 준비·시작 음성 켜짐" : "🔇 준비·시작 음성 꺼짐");
        bReady.type = "button";
        bReady.addEventListener("click", function () {
          Core.audio.click();
          st.readyVoice = !st.readyVoice;
          writeStore(KEYS.sw, st);
          rerender();
        });

        row1.append(bSec, bDec, bTen, bReady);
        c1.appendChild(row1);

        var c2 = mk("div", "sb-setting-card");
        var head2 = mk("div", "sb-setting-card-head");
        head2.appendChild(mk("h3", "sb-setting-card-title", "저장된 도착 기록 (" + st.laps.length + "건 · 1등과의 차이 포함)"));
        if (st.laps.length > 0) {
          var clearBtn = mk("button", "sb-btn sb-btn-danger", "기록 전체 비우기");
          clearBtn.type = "button";
          clearBtn.style.height = "38px";
          clearBtn.style.padding = "0 14px";
          clearBtn.style.fontSize = "14px";
          var clearArmed = false;
          clearBtn.addEventListener("click", function () {
            Core.audio.click();
            if (!clearArmed) {
              clearArmed = true;
              clearBtn.textContent = "한 번 더 누르면 삭제";
              window.setTimeout(function () {
                clearArmed = false;
                clearBtn.textContent = "기록 전체 비우기";
              }, 3000);
              return;
            }
            st.laps = [];
            writeStore(KEYS.sw, st);
            rerender();
          });
          head2.appendChild(clearBtn);
        }
        c2.appendChild(head2);

        if (st.laps.length === 0) {
          var empty = mk("div", "", "큰화면에서 '기록' (또는 키보드 L)을 누르면 도착 순위와 1등과의 차이가 저장됩니다.");
          empty.style.color = "#64748b";
          empty.style.fontWeight = "800";
          empty.style.padding = "22px 0";
          c2.appendChild(empty);
        } else {
          var firstMs = st.laps[0] || 0;
          var grid = mk("div", "sbe-lap-grid");
          st.laps.forEach(function (ms, idx) {
            var rank = idx + 1;
            var diff = Math.max(0, ms - firstMs);
            var rCls = "sbe-lap-row" + (rank === 1 ? " is-top1" : rank === 2 ? " is-top2" : rank === 3 ? " is-top3" : "");
            var row = mk("div", rCls);
            row.append(
              mk("span", "sbe-lap-rank", rank + "등"),
              mk("span", "", formatElapsed(ms, true)),
              mk("span", "sbe-lap-diff", rank === 1 ? "기준 기록" : ("+" + formatElapsed(diff, true)))
            );
            grid.appendChild(row);
          });
          c2.appendChild(grid);
        }

        host.append(c1, c2);
        return null;
      },

      mountBig: function (onExit) {
        var running = false;
        var preparing = false;
        var cancelPrep = null;
        var elapsedMs = 0;
        var startedAt = 0;
        var raf = null;
        var lastTenSec = 0;
        var sessionLaps = [];

        var display = mk("div", "sb-big-display", formatElapsed(0, st.showDecimals));
        var lapStrip = mk("div", "sbe-big-lap-strip");

        var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
        toggleBtn.type = "button";
        var lapBtn = mk("button", "sb-btn sb-btn-primary", "기록");
        lapBtn.type = "button";
        lapBtn.disabled = true;
        var decBtn = mk("button", "sb-btn" + (st.showDecimals ? " is-active" : ""), st.showDecimals ? "소수점 ON" : "소수점 OFF");
        decBtn.type = "button";
        var finishBtn = mk("button", "sb-btn sb-btn-warn", "종료");
        finishBtn.type = "button";
        finishBtn.disabled = true;
        var resetBtn = mk("button", "sb-btn", "리셋");
        resetBtn.type = "button";

        function onKey(ev) {
          if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
          if (isEditableTarget(ev.target)) return;
          var k = ev.key ? ev.key.toLowerCase() : "";
          if (ev.code === "Space") { ev.preventDefault(); toggleRun(); }
          else if (k === "l" && running) { ev.preventDefault(); recordLap(); }
          else if (k === "r") { ev.preventDefault(); resetAll(); }
        }

        var big = Core.openBigScreen({
          // 일시정지 상태에서도 나가기는 2회 터치로 통일한다.
          isRunning: function () { return running || preparing || elapsedMs > 0; },
          onExit: onExit,
          onCleanup: function () {
            running = false;
            preparing = false;
            if (cancelPrep) { cancelPrep(); cancelPrep = null; }
            if (raf) cancelAnimationFrame(raf);
            document.removeEventListener("keydown", onKey);
          }
        });
        big.stage.classList.add("sbe-sw-stage");

        function paintLaps() {
          lapStrip.innerHTML = "";
          if (!sessionLaps.length) return;
          var firstMs = sessionLaps[0] || 0;
          var indices = [];
          for (var i = 0; i < Math.min(3, sessionLaps.length); i++) indices.push(i);
          if (sessionLaps.length >= 4) indices.push(sessionLaps.length - 1);

          indices.forEach(function (idx) {
            var rank = idx + 1;
            var cls = "sbe-big-lap-pill" + (rank === 1 ? " is-gold" : rank === 2 ? " is-silver" : rank === 3 ? " is-bronze" : "");
            var diff = Math.max(0, sessionLaps[idx] - firstMs);
            var label = rank + "등 " + formatElapsed(sessionLaps[idx], true) + (rank > 1 ? (" (+" + formatElapsed(diff, true) + ")") : "");
            lapStrip.appendChild(mk("span", cls, label));
          });
        }

        function paintClock(overrideText) {
          if (overrideText) {
            display.textContent = overrideText;
            display.className = "sb-big-display is-preparing";
            Core.fitTextInBox(display, big.stage, { min: 64, max: 360, singleLine: true, padX: 0.9, padY: 0.78 });
            return;
          }
          display.textContent = formatElapsed(elapsedMs, st.showDecimals);
          display.className = "sb-big-display";
          Core.fitTextInBox(display, big.stage, { min: 64, max: 400, singleLine: true, padX: 0.9, padY: 0.78 });
        }

        function tick() {
          if (!running) return;
          elapsedMs = performance.now() - startedAt;
          if (st.tenSecVoice) {
            var milestone = Math.floor(elapsedMs / 10000) * 10;
            if (milestone >= 10 && milestone > lastTenSec) {
              lastTenSec = milestone;
              Core.audio.tick();
              Core.audio.speak(formatKoreanElapsed(milestone));
            }
          }
          paintClock();
          raf = requestAnimationFrame(tick);
        }

        function beginMeasure() {
          preparing = false;
          cancelPrep = null;
          running = true;
          startedAt = performance.now() - elapsedMs;
          lastTenSec = Math.floor(elapsedMs / 10000) * 10;
          toggleBtn.textContent = "일시정지";
          toggleBtn.className = "sb-btn sb-btn-danger";
          lapBtn.disabled = false;
          finishBtn.disabled = false;
          paintClock();
          raf = requestAnimationFrame(tick);
        }

        function toggleRun() {
          if (preparing) {
            preparing = false;
            if (cancelPrep) { cancelPrep(); cancelPrep = null; }
            toggleBtn.textContent = elapsedMs > 0 ? "계속" : "시작";
            toggleBtn.className = "sb-btn sb-btn-primary";
            Core.audio.click();
            paintClock();
            return;
          }
          if (running) {
            running = false;
            if (raf) cancelAnimationFrame(raf);
            raf = null;
            toggleBtn.textContent = "계속";
            toggleBtn.className = "sb-btn sb-btn-primary";
            lapBtn.disabled = true;
            Core.audio.click();
            return;
          }
          var isFresh = elapsedMs === 0;
          if (isFresh) {
            // 저장된 도착 기록은 지우지 않는다. 새 기록이 들어올 때만 교체한다.
            sessionLaps = [];
            paintLaps();
          }
          if (isFresh) {
            preparing = true;
            toggleBtn.textContent = "준비 취소";
            toggleBtn.className = "sb-btn sb-btn-warn";
            cancelPrep = prepareReadyStart({
              useVoice: !!st.readyVoice,
              gapMs: 1100,
              onPhase: function (ph) {
                if (!preparing) return;
                if (ph === "ready") paintClock("준비");
              },
              onStart: beginMeasure
            });
          } else {
            Core.audio.start();
            beginMeasure();
          }
        }

        function recordLap() {
          if (!running || elapsedMs <= 0) return;
          Core.audio.tick();
          sessionLaps.push(Math.round(elapsedMs));
          st.laps = sessionLaps.slice();
          writeStore(KEYS.sw, st);
          paintLaps();
        }

        function finishMeasure() {
          if (!running && elapsedMs <= 0) return;
          if (running) elapsedMs = performance.now() - startedAt;
          running = false;
          preparing = false;
          if (cancelPrep) { cancelPrep(); cancelPrep = null; }
          if (raf) cancelAnimationFrame(raf);
          raf = null;
          toggleBtn.textContent = "계속";
          toggleBtn.className = "sb-btn sb-btn-primary";
          lapBtn.disabled = true;
          finishBtn.disabled = true;
          paintClock();
          Core.audio.endChime(true);
          var finalMs = Math.round(elapsedMs);
          var lapsCopy = sessionLaps.slice();
          big.showResult({
            render: function (resMain) {
              var sub = mk("div", "sb-result-sub", lapsCopy.length ? "도착 기록 " + lapsCopy.length + "명" : "스톱워치 측정 완료");
              var title = mk("div", "sb-result-title", formatElapsed(finalMs, st.showDecimals));
              resMain.append(sub, title);
              if (lapsCopy.length) {
                var firstMs = lapsCopy[0] || 0;
                var list = mk("div", "sbe-lap-grid");
                lapsCopy.slice(0, 8).forEach(function (ms, idx) {
                  var row = mk("div", "sbe-lap-row");
                  row.append(
                    mk("span", "sbe-lap-rank", (idx + 1) + "등"),
                    mk("span", "", formatElapsed(ms, true)),
                    mk("span", "sbe-lap-diff", idx === 0 ? "기준 기록" : ("+" + formatElapsed(Math.max(0, ms - firstMs), true)))
                  );
                  list.appendChild(row);
                });
                resMain.appendChild(list);
              }
              window.requestAnimationFrame(function () {
                Core.fitTextInBox(title, resMain, { min: 48, max: 300, singleLine: true, padX: 0.88, padY: 0.5 });
              });
            },
            // 결과 팝업 '다시' = 재시작으로 통일한다.
            onRetry: function () { resetAll(true); toggleRun(); }
          });
        }

        var resetArmed = false;
        function resetAll(force) {
          if (!force && (sessionLaps.length || st.laps.length) && !resetArmed) {
            resetArmed = true;
            resetBtn.textContent = "한 번 더 누르면 리셋";
            Core.audio.warnTick();
            window.setTimeout(function () {
              resetArmed = false;
              resetBtn.textContent = "리셋";
            }, 3000);
            return;
          }
          resetArmed = false;
          resetBtn.textContent = "리셋";
          Core.audio.click();
          running = false;
          preparing = false;
          if (cancelPrep) { cancelPrep(); cancelPrep = null; }
          if (raf) cancelAnimationFrame(raf);
          raf = null;
          elapsedMs = 0;
          lastTenSec = 0;
          sessionLaps = [];
          // 저장된 도착 기록은 리셋으로 지우지 않는다 (설정에서 2회 확인 후 삭제).
          toggleBtn.textContent = "시작";
          toggleBtn.className = "sb-btn sb-btn-primary";
          lapBtn.disabled = true;
          finishBtn.disabled = true;
          paintLaps();
          paintClock();
        }

        toggleBtn.addEventListener("click", toggleRun);
        lapBtn.addEventListener("click", recordLap);
        decBtn.addEventListener("click", function () {
          Core.audio.click();
          st.showDecimals = !st.showDecimals;
          writeStore(KEYS.sw, st);
          decBtn.textContent = st.showDecimals ? "소수점 ON" : "소수점 OFF";
          decBtn.classList.toggle("is-active", st.showDecimals);
          paintClock();
        });
        finishBtn.addEventListener("click", finishMeasure);
        resetBtn.addEventListener("click", function () { resetAll(false); });

        document.addEventListener("keydown", onKey);
        big.stage.append(display, lapStrip);
        big.foot.append(toggleBtn, lapBtn, finishBtn, decBtn, resetBtn);
        window.requestAnimationFrame(function () { paintClock(); });
      }
    };
  }

  /* ==========================================================================
   * 3. 운동 주사위 (3D 정육면체 · 바운스 115px · 1.6초 대기 · 전체화면 팝업)
   * ======================================================================== */
  function buildDice() {
    var DEFAULT_MISSIONS = {
      1: "버피 테스트 10회",
      2: "버피 테스트 10회",
      3: "팔굽혀펴기 10회",
      4: "스쿼트 15회",
      5: "앞차기 좌우 10회",
      6: "돌려차기 좌우 10회",
      7: "팔벌려뛰기 20회",
      8: "런지 좌우 10회",
      9: "제자리 전력달리기 15초",
      10: "윗몸일으키기 15회",
      11: "플랭크 30초",
      12: "사범님과 하이파이브!"
    };
    var st = readStore(KEYS.dice, { count: 2, missions: Object.assign({}, DEFAULT_MISSIONS) });
    if (!st.missions) st.missions = Object.assign({}, DEFAULT_MISSIONS);
    if (!st.legacyMigrated) {
      var legacyDice = readLegacy("dojang-monday-strength-dice-v1");
      if (legacyDice && Array.isArray(legacyDice.items) && legacyDice.items.length === 12 &&
          legacyDice.items.every(function (v) { return typeof v === "string" && v.trim(); })) {
        st.missions = {};
        legacyDice.items.forEach(function (v, i) { st.missions[i + 1] = v; });
      }
      try {
        var legacyCount = window.localStorage.getItem("dojang-monday-dice-count");
        if (legacyCount === "1" || legacyCount === "2") st.count = Number(legacyCount);
      } catch (_e) {}
      st.legacyMigrated = true;
      writeStore(KEYS.dice, st);
    }

    var PIP_MAP = {
      1: [4],
      2: [0, 8],
      3: [0, 4, 8],
      4: [0, 2, 6, 8],
      5: [0, 2, 4, 6, 8],
      6: [0, 2, 3, 5, 6, 8]
    };

    var FACE_ROT = {
      1: { x: 0, y: 0 },
      2: { x: 0, y: 90 },
      3: { x: 90, y: 0 },
      4: { x: -90, y: 0 },
      5: { x: 0, y: -90 },
      6: { x: 0, y: 180 }
    };

    function createCubeLane(isYellow) {
      var lane = mk("div", "sbe-dice-lane" + (isYellow ? " is-yellow" : ""));
      var shadow = mk("div", "sbe-dice-shadow");
      var body = mk("div", "sbe-dice-body");
      var cube = mk("div", "sbe-dice-cube");

      for (var f = 1; f <= 6; f++) {
        var face = mk("div", "sbe-dice-face sbe-dice-face-" + f);
        var activePips = PIP_MAP[f];
        for (var cell = 0; cell < 9; cell++) {
          var slot = document.createElement("div");
          if (activePips.indexOf(cell) !== -1) slot.className = "sbe-pip";
          face.appendChild(slot);
        }
        cube.appendChild(face);
      }

      body.appendChild(cube);
      lane.append(shadow, body);
      return { lane: lane, body: body, cube: cube, shadow: shadow, curX: -18, curY: -24 };
    }

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";

        var c1 = mk("div", "sb-setting-card");
        c1.appendChild(mk("h3", "sb-setting-card-title", "주사위 개수"));
        var row1 = mk("div", "sbe-btn-group");
        var b1 = mk("button", "sb-btn sbe-mode-btn" + (st.count === 1 ? " is-active" : ""), "🎲 주사위 1개 (1~6)");
        b1.type = "button";
        b1.addEventListener("click", function () {
          Core.audio.click();
          st.count = 1;
          writeStore(KEYS.dice, st);
          rerender();
        });
        var b2 = mk("button", "sb-btn sbe-mode-btn" + (st.count === 2 ? " is-active" : ""), "🎲🎲 주사위 2개 (2~12)");
        b2.type = "button";
        b2.addEventListener("click", function () {
          Core.audio.click();
          st.count = 2;
          writeStore(KEYS.dice, st);
          rerender();
        });
        row1.append(b1, b2);
        c1.appendChild(row1);

        var c2 = mk("div", "sb-setting-card");
        var head2 = mk("div", "sb-setting-card-head");
        head2.appendChild(mk("h3", "sb-setting-card-title", "눈 합계별 운동 항목"));
        var rstBtn = mk("button", "sb-btn sb-btn-ghost", "기본 운동 목록으로 초기화");
        rstBtn.type = "button";
        rstBtn.style.height = "36px";
        rstBtn.style.fontSize = "14px";
        rstBtn.addEventListener("click", function () {
          Core.audio.click();
          st.missions = Object.assign({}, DEFAULT_MISSIONS);
          writeStore(KEYS.dice, st);
          rerender();
        });
        head2.appendChild(rstBtn);
        c2.appendChild(head2);

        var grid = mk("div", "sbe-dice-grid");
        var minN = st.count === 1 ? 1 : 2;
        var maxN = st.count === 1 ? 6 : 12;
        for (var n = minN; n <= maxN; n++) {
          (function (num) {
            var item = mk("div", "sbe-dice-item");
            item.appendChild(mk("span", "sbe-dice-num-badge", String(num)));
            var inp = mk("input", "sbe-input");
            inp.type = "text";
            inp.value = st.missions[num] || DEFAULT_MISSIONS[num] || "";
            inp.addEventListener("input", function () {
              st.missions[num] = inp.value;
              writeStore(KEYS.dice, st);
            });
            item.appendChild(inp);
            grid.appendChild(item);
          })(n);
        }
        c2.appendChild(grid);

        host.append(c1, c2);
        return null;
      },

      mountBig: function (onExit) {
        var rolling = false;
        var rafs = [];
        var popupTimer = null;

        var stage3d = mk("div", "sbe-dice-stage3d" + (st.count === 1 ? " is-single" : ""));
        var lanes = [];
        for (var i = 0; i < st.count; i++) {
          var ln = createCubeLane(i === 1);
          lanes.push(ln);
          stage3d.appendChild(ln.lane);
        }

        var resultBar = mk("div", "sbe-dice-result", "주사위를 굴려 시작해요");
        var rollBtn = mk("button", "sb-btn sb-btn-primary", "🎲 굴리기");
        rollBtn.type = "button";
        rollBtn.style.minWidth = "168px";

        var big = Core.openBigScreen({
          isRunning: function () { return rolling; },
          onExit: onExit,
          onCleanup: function () {
            rolling = false;
            window.clearTimeout(popupTimer);
            rafs.forEach(function (id) { cancelAnimationFrame(id); });
            rafs = [];
          }
        });

        function resetDicePose() {
          resultBar.textContent = "주사위를 굴려 시작해요";
          rolling = false;
          window.clearTimeout(popupTimer);
          rollBtn.disabled = false;
          lanes.forEach(function (ln) {
            ln.curX = -18;
            ln.curY = -24;
            ln.body.style.transform = "translate3d(0, 0, 0)";
            ln.cube.style.transform = "rotateX(-18deg) rotateY(-24deg)";
            ln.shadow.style.transform = "scale(1)";
          });
        }

        function animateDie(laneObj, targetVal, delayMs, durationMs, dirSign, onDone) {
          var startT = performance.now() + delayMs;
          var startX = laneObj.curX;
          var startY = laneObj.curY;
          var base = FACE_ROT[targetVal];
          var endX = base.x + (dirSign > 0 ? 720 : -720) + 12;
          var endY = base.y + (dirSign > 0 ? 1080 : -1080) - 14;
          var bounced1 = false;
          var bounced2 = false;

          function step(now) {
            if (!rolling) return;
            var elapsed = now - startT;
            if (elapsed < 0) {
              rafs.push(requestAnimationFrame(step));
              return;
            }
            var t = Math.min(1, elapsed / durationMs);
            var ease = 1 - Math.pow(1 - t, 3.2);
            var rx = startX + (endX - startX) * ease;
            var ry = startY + (endY - startY) * ease;

            // 3단 탄성 포물선 바운스 (최대 높이 115px로 상단 잘림 차단)
            var bounceY = 0;
            if (t < 0.5) {
              var p1 = t / 0.5;
              bounceY = Math.sin(p1 * Math.PI) * 115;
            } else if (t < 0.78) {
              if (!bounced1) { bounced1 = true; Core.audio.diceBounce(0.45); }
              var p2 = (t - 0.5) / 0.28;
              bounceY = Math.sin(p2 * Math.PI) * 48;
            } else if (t < 0.94) {
              if (!bounced2) { bounced2 = true; Core.audio.diceBounce(0.25); }
              var p3 = (t - 0.78) / 0.16;
              bounceY = Math.sin(p3 * Math.PI) * 16;
            } else {
              var settle = (t - 0.94) / 0.06;
              rx = endX - 12 * settle;
              ry = endY + 14 * settle;
            }

            var driftX = Math.sin(t * Math.PI * 2) * (1 - t) * 24 * dirSign;
            laneObj.body.style.transform = "translate3d(" + driftX.toFixed(1) + "px, " + (-bounceY).toFixed(1) + "px, 0)";
            laneObj.cube.style.transform = "rotateX(" + rx.toFixed(1) + "deg) rotateY(" + ry.toFixed(1) + "deg)";
            var sc = Math.max(0.5, 1 - bounceY / 240);
            laneObj.shadow.style.transform = "scale(" + sc.toFixed(2) + ")";

            if (t < 1) {
              rafs.push(requestAnimationFrame(step));
            } else {
              laneObj.curX = base.x;
              laneObj.curY = base.y;
              laneObj.body.style.transform = "translate3d(0, 0, 0)";
              laneObj.cube.style.transform = "rotateX(" + base.x + "deg) rotateY(" + base.y + "deg)";
              laneObj.shadow.style.transform = "scale(1)";
              onDone();
            }
          }
          rafs.push(requestAnimationFrame(step));
        }

        function doRoll() {
          if (rolling) return;
          rolling = true;
          rollBtn.disabled = true;
          window.clearTimeout(popupTimer);
          Core.audio.diceBounce(0.5);

          var results = [];
          var finished = 0;
          lanes.forEach(function (ln, idx) {
            var val = randInt(1, 6);
            results.push(val);
            animateDie(ln, val, idx * 90, 1650 + idx * 140, idx === 0 ? 1 : -1, function () {
              finished++;
              if (finished === lanes.length) {
                Core.audio.tick();
                var sum = results.reduce(function (a, b) { return a + b; }, 0);
                var mission = (st.missions[sum] || DEFAULT_MISSIONS[sum] || "운동 미션!").trim();
                var eqText = results.length === 2 ? (results[0] + " + " + results[1] + " = " + sum) : ("나온 눈: " + sum);
                popupTimer = window.setTimeout(function () {
                  if (!rolling) return;
                  rolling = false;
                  rollBtn.disabled = false;
                  Core.audio.fanfare();
                  resultBar.textContent = eqText + " · " + mission;
                  /* 결과 팝업은 전체화면으로 크게 (주사위를 가려도 된다).
                     뒤 아이들도 보이게 핵심 문구 1줄 자동 축소, '다시'=다시 굴리기. */
                  big.showResult({
                    sub: eqText,
                    title: mission,
                    singleLine: true,
                    onRetry: function () { doRoll(); }
                  });
                }, 1600);
              }
            });
          });
        }

        rollBtn.addEventListener("click", doRoll);
        var diceWrap = mk("div", "sbe-dice-wrap");
        diceWrap.append(stage3d, resultBar);
        big.stage.appendChild(diceWrap);
        big.foot.appendChild(rollBtn);
      }
    };
  }

  /* ==========================================================================
   * 4. 추첨·조 편성 (출석부 타임별 불러오기 + 코치 PIN 인증 + 중복 제거 + 대형 팀 카드)
   *    뽑힌 사람 제외는 localStorage에 저장돼 세션·새로고침을 넘어 유지된다.
   *    이름 괄호 표기(예: "김도아 (금2)")는 표시에서 괄호 부분을 떼고 보여 준다.
   * ======================================================================== */
  function buildDraw() {
    var SAMPLE_12 = ["김민준", "이서연", "박도윤", "최지우", "정하준", "강서윤", "조예준", "윤하은", "장시우", "임지아", "한유준", "오채원"];
    var st = readStore(KEYS.draw, {
      mode: "single",
      teamCount: 2,
      excludePicked: false,
      pickedNames: [],
      sourceFilter: "",
      rosterText: ""
    });
    if (!Array.isArray(st.pickedNames)) st.pickedNames = [];
    st.pickedNames = Array.from(new Set(st.pickedNames.filter(function (v) {
      return typeof v === "string" && v.trim();
    }).map(function (v) { return v.trim(); })));

    // 샘플 명단은 실제 명단으로 영구 저장하지 않는다.
    // (예전에 저장된 샘플 명단도 불러올 때 정리한다.)
    var wasSampleRoster = !!(st.rosterIsSample ||
        st.rosterText === SAMPLE_12.join(", ") ||
        st.rosterText === SAMPLE_12.join("\n") ||
        st.rosterText === SAMPLE_12.slice(0, 8).join("\n"));
    if (wasSampleRoster) {
      st.rosterText = "";
      st.rosterIsSample = false;
      /* 샘플로 뽑힌 이름이 영구 기록에 남아 동명 실제 아이가 제외되지 않게 정리한다. */
      st.pickedNames = st.pickedNames.filter(function (nm) { return SAMPLE_12.indexOf(nm) === -1; });
      writeStore(KEYS.draw, st);
    }
    /* 샘플 사용 중에는 실제 명단을 따로 보관하고, 저장할 때는 샘플을 빼고 쓴다.
       샘플 뽑기 결과도 pickedNames에 넣지 않아 동명 아이 제외를 막는다. */
    var realRosterText = st.rosterIsSample ? "" : String(st.rosterText || "");
    function persistDraw() {
      if (st.rosterIsSample) {
        writeStore(KEYS.draw, Object.assign({}, st, { rosterText: realRosterText, rosterIsSample: false }));
      } else {
        realRosterText = String(st.rosterText || "");
        writeStore(KEYS.draw, st);
      }
    }

    // 출석부 괄호 표기(다른 요일 타임 등)는 화면 표시에서 제거한다.
    function displayName(name) {
      var raw = String(name || "").trim();
      var cleaned = raw
        .replace(/\s*[（(][^）)]*[）)]/g, "")
        .replace(/\s*[（(][^）)]*$/, "")
        .trim();
      return cleaned || raw;
    }

    function parseRoster(txt) {
      var arr = String(txt || "")
        .split(/[\n,]+/)
        .map(function (s) { return s.trim(); })
        .filter(Boolean);
      // 괄호 표기만 다른 같은 이름은 한 번만 참여한다.
      var seen = {};
      return arr.filter(function (nm) {
        var key = displayName(nm);
        if (seen[key]) return false;
        seen[key] = true;
        return true;
      });
    }

    // 현재 명단 안에 실제로 들어 있는 뽑힌 사람 수 (명단이 바뀌어도 기록은 유지)
    function pickedInRoster(names) {
      return names.filter(function (nm) {
        return st.pickedNames.indexOf(displayName(nm)) !== -1;
      }).length;
    }

    var TEAM_COLORS = ["#38bdf8", "#fb7185", "#facc15", "#34d399", "#a78bfa", "#fb923c"];
    var ATT_FILTERS = [
      ["ALL", "전체 출석"],
      ["2", "2시부"],
      ["3", "3시부"],
      ["4", "4시부"],
      ["5", "5시부"]
    ];

    function loadAttendanceByFilter(filterKey, onDone) {
      var token = "";
      try { token = sessionStorage.getItem("dojo-spec-session") || ""; } catch (_e) {}
      if (!token) {
        openCoachPinModal(
          "출석부 명단 불러오기",
          "오늘 출석한 인원을 타임별로 불러오려면 코치 PIN을 입력해 주세요.",
          function () { loadAttendanceByFilter(filterKey, onDone); }
        );
        return;
      }
      var dateStr = todayIsoDate();
      var headers = { "x-spec-session": token };
      Core.toast("오늘 출석 명단을 불러오는 중이에요…");
      Promise.all([
        fetch("/api/spec/roster?date=" + encodeURIComponent(dateStr), { headers: headers }),
        fetch("/api/spec/attendance?date=" + encodeURIComponent(dateStr), { headers: headers })
      ])
        .then(function (responses) {
          if (responses[0].status === 401 || responses[1].status === 401) {
            try { sessionStorage.removeItem("dojo-spec-session"); } catch (_e) {}
            openCoachPinModal("출석부 명단 불러오기", "인증이 만료되어 코치 PIN을 다시 입력해 주세요.", function () {
              loadAttendanceByFilter(filterKey, onDone);
            });
            return null;
          }
          if (!responses[0].ok || !responses[1].ok) throw new Error("출석부를 불러오지 못했어요.");
          return Promise.all([responses[0].json(), responses[1].json()]);
        })
        .then(function (pair) {
          if (!pair) return;
          var rosterNames = Array.isArray(pair[0].names) ? pair[0].names : [];
          var attMap = pair[1].attendance || {};
          var matched = rosterNames.filter(function (name) {
            var mark = String(attMap[name] || "").trim();
            return Boolean(mark && mark !== "휴" && (filterKey === "ALL" || mark === filterKey));
          });
          st.sourceFilter = filterKey;
          st.rosterText = matched.join("\n");
          st.rosterIsSample = false;
          persistDraw();
          Core.toast(matched.length ? (matched.length + "명을 불러왔어요.") : "해당 타임에 출석 체크된 인원이 아직 없어요.");
          if (typeof onDone === "function") onDone();
        })
        .catch(function (err) {
          Core.toast((err && err.message) || "출석부를 불러오지 못했어요.");
        });
    }

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";
        var names = parseRoster(st.rosterText);

        var c1 = mk("div", "sb-setting-card");
        c1.appendChild(mk("h3", "sb-setting-card-title", "추첨 방식"));
        var r1 = mk("div", "sbe-btn-group");

        var bSingle = mk("button", "sb-btn sbe-mode-btn" + (st.mode === "single" ? " is-active" : ""), "🎯 한 명 뽑기");
        bSingle.type = "button";
        bSingle.addEventListener("click", function () {
          Core.audio.click();
          st.mode = "single";
          persistDraw();
          rerender();
        });

        var bTeam = mk("button", "sb-btn sbe-mode-btn" + (st.mode === "team" ? " is-active" : ""), "👥 팀 나누기");
        bTeam.type = "button";
        bTeam.addEventListener("click", function () {
          Core.audio.click();
          st.mode = "team";
          persistDraw();
          rerender();
        });

        r1.append(bSingle, bTeam);

        if (st.mode === "single") {
          var bEx = mk("button", "sb-btn sbe-mode-btn" + (st.excludePicked ? " is-active" : ""), st.excludePicked ? "뽑힌 사람 제외 켜짐" : "뽑힌 사람 제외 꺼짐");
          bEx.type = "button";
          bEx.addEventListener("click", function () {
            Core.audio.click();
            st.excludePicked = !st.excludePicked;
            persistDraw();
            rerender();
          });
          r1.appendChild(bEx);
          // 뽑힌 기록은 새로고침·재입장 뒤에도 남으므로, 여기서 직접 초기화할 수 있게 한다.
          var pickedCnt = st.rosterIsSample ? 0 : pickedInRoster(names);
          if (st.excludePicked && pickedCnt > 0) {
            var bPickedReset = mk("button", "sb-btn sb-btn-ghost sbe-mode-btn", "뽑힌 " + pickedCnt + "명 기록 초기화");
            bPickedReset.type = "button";
            bPickedReset.addEventListener("click", function () {
              Core.audio.click();
              st.pickedNames = [];
              persistDraw();
              Core.toast("뽑힌 사람 기록을 초기화했어요.");
              rerender();
            });
            r1.appendChild(bPickedReset);
          }
        } else {
          [2, 3, 4, 5, 6].forEach(function (cnt) {
            var bt = mk("button", "sb-btn sbe-chip-btn" + (st.teamCount === cnt ? " is-active" : ""), cnt + "팀");
            bt.type = "button";
            bt.style.minWidth = "72px";
            bt.addEventListener("click", function () {
              Core.audio.click();
              st.teamCount = cnt;
              persistDraw();
              rerender();
            });
            r1.appendChild(bt);
          });
        }
        c1.appendChild(r1);

        var c2 = mk("div", "sb-setting-card");
        var head2 = mk("div", "sb-setting-card-head");
        var countTitle = mk("h3", "sb-setting-card-title", "참가자 명단 (현재 " + names.length + "명 · 중복 자동 제거)");
        var utilBtns = mk("div", "");
        utilBtns.style.display = "flex";
        utilBtns.style.gap = "8px";

        var sampleBtn = mk("button", "sb-btn sb-btn-ghost sbe-att-btn", "샘플 12명");
        sampleBtn.type = "button";
        sampleBtn.addEventListener("click", function () {
          Core.audio.click();
          if (!st.rosterIsSample) realRosterText = String(st.rosterText || "");
          st.sourceFilter = "";
          st.rosterText = SAMPLE_12.join(", ");
          st.rosterIsSample = true;
          persistDraw();
          rerender();
        });

        var clearBtn = mk("button", "sb-btn sb-btn-ghost sbe-att-btn", "명단 비우기");
        clearBtn.type = "button";
        clearBtn.addEventListener("click", function () {
          Core.audio.click();
          st.sourceFilter = "";
          st.rosterText = "";
          st.rosterIsSample = false;
          realRosterText = "";
          // 명단을 비우면 뽑힌 사람 기록도 함께 정리한다.
          st.pickedNames = [];
          persistDraw();
          rerender();
        });

        utilBtns.append(sampleBtn, clearBtn);
        head2.append(countTitle, utilBtns);

        // 오늘 출석부에서 타임별 불러오기 (기존 class-tools.js 핵심 기능 복원)
        var attRow = mk("div", "sbe-att-row");
        var attLbl = mk("span", "", "📋 오늘 출석부 불러오기:");
        attLbl.style.fontSize = "14px";
        attLbl.style.fontWeight = "800";
        attLbl.style.color = "#94a3b8";
        attRow.appendChild(attLbl);

        ATT_FILTERS.forEach(function (pair) {
          var b = mk("button", "sb-btn sbe-att-btn" + (st.sourceFilter === pair[0] ? " is-active" : ""), pair[1]);
          b.type = "button";
          b.addEventListener("click", function () {
            Core.audio.click();
            loadAttendanceByFilter(pair[0], rerender);
          });
          attRow.appendChild(b);
        });

        var ta = mk("textarea", "sbe-textarea sbe-roster-area");
        ta.value = st.rosterText;
        ta.placeholder = "학생 이름을 줄바꿈 또는 쉼표(,)로 입력하세요. 같은 이름은 한 번만 참여해요.";
        ta.addEventListener("input", function () {
          st.rosterText = ta.value;
          st.sourceFilter = "";
          st.rosterIsSample = false;
          persistDraw();
          countTitle.textContent = "참가자 명단 (현재 " + parseRoster(st.rosterText).length + "명 · 중복 자동 제거)";
        });

        var chips = mk("div", "sbe-roster-chips");
        names.slice(0, 28).forEach(function (nm) {
          var label = displayName(nm);
          if (!st.rosterIsSample && st.excludePicked && st.pickedNames.indexOf(label) !== -1) label += " · 뽑힘";
          chips.appendChild(mk("span", "sbe-roster-chip", label));
        });

        c2.append(head2, attRow, ta, chips);
        host.append(c1, c2);
        return null;
      },

      mountBig: function (onExit) {
        var pool = parseRoster(st.rosterText);
        var isSample = !!st.rosterIsSample;
        // 지난 세션에서 뽑힌 사람은 제외 기록(localStorage)을 이어받아 빼고 시작한다.
        // 샘플 명단은 실제 기록과 섞지 않는다(동명 아이 제외 방지).
        var remaining = (st.excludePicked && !isSample)
          ? pool.filter(function (nm) { return st.pickedNames.indexOf(displayName(nm)) === -1; })
          : pool.slice();
        var spinning = false;
        var spinTimer = null;

        var hudPill = mk("div", "sb-big-hud-pill", "참여 " + remaining.length + "명");
        var display = mk("div", "sb-big-display", !pool.length ? "명단이 없어요" : (st.mode === "single" ? "?" : (st.teamCount + "팀 편성")));
        var actionBtn = mk("button", "sb-btn sb-btn-primary", st.mode === "single" ? "뽑기" : "조 편성");
        actionBtn.type = "button";
        actionBtn.style.minWidth = "140px";

        var big = Core.openBigScreen({
          hasHud: st.mode === "single" && st.excludePicked,
          isRunning: function () { return spinning; },
          onExit: onExit,
          onCleanup: function () {
            spinning = false;
            window.clearTimeout(spinTimer);
          }
        });

        function syncHud() {
          hudPill.textContent = st.excludePicked ? ("남은 인원 " + remaining.length + " / " + pool.length + "명") : ("참여 " + pool.length + "명");
        }

        function resetIdle() {
          spinning = false;
          window.clearTimeout(spinTimer);
          syncHud();
          display.textContent = !pool.length ? "명단이 없어요" : (st.mode === "single" ? "?" : (st.teamCount + "팀 편성"));
          Core.fitTextInBox(display, big.stage, { min: 64, max: 360, singleLine: true, padX: 0.86, padY: 0.82 });
        }

        function doSingleDraw() {
          if (spinning) return;
          if (!remaining.length) {
            remaining = pool.slice();
            if (!isSample && st.excludePicked && st.pickedNames.length) {
              st.pickedNames = [];
              persistDraw();
            }
            Core.toast("모든 친구가 뽑혀 명단을 초기화했어요.");
          }
          spinning = true;
          var steps = 14;
          var idx = 0;

          function step() {
            if (!spinning) return;
            var pick = remaining[randInt(0, remaining.length - 1)];
            display.textContent = displayName(pick);
            Core.fitTextInBox(display, big.stage, { min: 64, max: 340, singleLine: true, padX: 0.84, padY: 0.8 });
            Core.audio.tick();
            idx++;
            if (idx < steps) {
              spinTimer = window.setTimeout(step, 55 + idx * 14);
            } else {
              spinning = false;
              var winIdx = randInt(0, remaining.length - 1);
              var winner = remaining[winIdx];
              if (st.excludePicked) {
                remaining.splice(winIdx, 1);
                if (!isSample) {
                  // 괄호 표기가 바뀌어도 같은 사람으로 이어지도록 표시 이름으로 저장한다.
                  var winnerKey = displayName(winner);
                  if (st.pickedNames.indexOf(winnerKey) === -1) st.pickedNames.push(winnerKey);
                  persistDraw();
                }
              }
              syncHud();
              Core.audio.fanfare();
              big.showResult({
                title: displayName(winner),
                singleLine: true,
                // 결과 팝업 '다시' = 바로 다시 뽑기로 통일한다.
                onRetry: function () { resetIdle(); doSingleDraw(); }
              });
            }
          }
          step();
        }

        function doTeamDraw() {
          var copy = pool.slice();
          for (var i = copy.length - 1; i > 0; i--) {
            var j = randInt(0, i);
            var tmp = copy[i];
            copy[i] = copy[j];
            copy[j] = tmp;
          }
          var tCnt = Math.max(2, Math.min(6, st.teamCount || 2));
          var teams = [];
          for (var t = 0; t < tCnt; t++) teams.push([]);
          copy.forEach(function (nm, idx) {
            teams[idx % tCnt].push(nm);
          });

          Core.audio.fanfare();
          big.showResult({
            render: function (resMain) {
              var grid = mk("div", "sbe-team-result-grid");
              var cols = tCnt <= 3 ? tCnt : (tCnt === 4 ? 2 : 3);
              var rows = Math.ceil(tCnt / cols);
              grid.style.gridTemplateColumns = "repeat(" + cols + ", minmax(0, 1fr))";
              grid.style.gridTemplateRows = "repeat(" + rows + ", minmax(0, 1fr))";

              var maxPerTeam = Math.max.apply(null, teams.map(function (arr) { return arr.length; }));
              var fontPx = 46;
              if (tCnt <= 2 && maxPerTeam <= 4) fontPx = 46;
              else if (tCnt <= 2 && maxPerTeam <= 8) fontPx = 36;
              else if (tCnt <= 3 && maxPerTeam <= 4) fontPx = 38;
              else if (tCnt >= 4 && maxPerTeam <= 2) fontPx = 44;
              else if (tCnt >= 4 && maxPerTeam <= 4) fontPx = 32;
              else fontPx = 26;

              teams.forEach(function (members, tIdx) {
                var card = mk("div", "sbe-team-card");
                card.style.setProperty("--t-accent", TEAM_COLORS[tIdx % TEAM_COLORS.length]);
                card.appendChild(mk("div", "sbe-team-head", (tIdx + 1) + "팀 (" + members.length + "명)"));
                var mWrap = mk("div", "sbe-team-members");
                members.forEach(function (name) {
                  var pill = mk("span", "sbe-member-pill", displayName(name));
                  pill.style.fontSize = fontPx + "px";
                  mWrap.appendChild(pill);
                });
                card.appendChild(mWrap);
                grid.appendChild(card);
              });
              resMain.appendChild(grid);
            },
            // 결과 팝업 '다시' = 바로 다시 편성으로 통일한다.
            onRetry: function () { resetIdle(); doTeamDraw(); }
          });
        }

        if (!pool.length) {
          actionBtn.disabled = true;
          actionBtn.textContent = "설정에서 명단을 넣어 주세요";
        }
        actionBtn.addEventListener("click", function () {
          if (!pool.length) { Core.toast("명단이 없어요. 설정에서 명단을 넣어 주세요."); return; }
          if (st.mode === "single") doSingleDraw();
          else doTeamDraw();
        });

        if (st.mode === "single" && st.excludePicked) big.hud.appendChild(hudPill);
        big.stage.appendChild(display);
        big.foot.appendChild(actionBtn);
        window.requestAnimationFrame(resetIdle);
      }
    };
  }

  /* ==========================================================================
   * 5. 반응 도전 (무작위 3속도 + 고정간격 · 준비→시작 음성 · 일시정지/계속 · 인라인 수정
   *    · 제한 시간 직접 입력 · 정지/종료 시 수행 횟수·동작별 결과 팝업)
   * ======================================================================== */
  function buildReaction() {
    var DEFAULT_MOVES = ["앞차기", "돌려차기", "제자리 점프", "앉았다 일어나기", "만세", "버피", "왼손 들기", "오른손 들기"];
    var SPEED_MODES = [
      { id: "quick", label: "⚡ 빠르게 (0.3~1초)", minMs: 300, rangeMs: 700 },
      { id: "normal", label: "🎯 보통 (1~3초)", minMs: 1000, rangeMs: 2000 },
      { id: "slow", label: "🐢 느리게 (3~5초)", minMs: 3000, rangeMs: 2000 },
      { id: "fixed2", label: "고정 2초", minMs: 2000, rangeMs: 0 },
      { id: "fixed3", label: "고정 3초", minMs: 3000, rangeMs: 0 },
      { id: "fixed4", label: "고정 4초", minMs: 4000, rangeMs: 0 }
    ];

    var st = readStore(KEYS.reaction, {
      duration: 60,
      speedMode: "normal",
      readyVoice: true,
      moves: DEFAULT_MOVES.slice()
    });
    if (!Array.isArray(st.moves) || !st.moves.length) st.moves = DEFAULT_MOVES.slice();
    st.duration = Math.max(10, Math.min(600, Math.round(Number(st.duration) || 60)));
    if (!st.legacyMigrated) {
      var legacyMoves = readLegacy("dojang-playroom.signal-movements.v1");
      if (Array.isArray(legacyMoves) && legacyMoves.length &&
          legacyMoves.every(function (v) { return typeof v === "string" && v.trim() && v.trim().length <= 40; })) {
        st.moves = Array.from(new Set(legacyMoves.map(function (v) { return v.trim(); })));
      }
      st.legacyMigrated = true;
      writeStore(KEYS.reaction, st);
    }
    var editingIdx = -1;

    function getSpeedCfg() {
      return SPEED_MODES.find(function (m) { return m.id === st.speedMode; }) || SPEED_MODES[1];
    }

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";

        var c1 = mk("div", "sb-setting-card");
        c1.appendChild(mk("h3", "sb-setting-card-title", "제한 시간 (10~600초 · 직접 입력 가능)"));
        var r1 = mk("div", "sbe-btn-group");
        var bMinus = mk("button", "sb-btn sbe-chip-btn", "- 10초");
        bMinus.type = "button";
        bMinus.addEventListener("click", function () {
          Core.audio.click();
          st.duration = Math.max(10, st.duration - 10);
          writeStore(KEYS.reaction, st);
          rerender();
        });
        var dig = mk("span", "sbe-bomb-range", formatMMSS(st.duration));
        var bPlus = mk("button", "sb-btn sbe-chip-btn", "+ 10초");
        bPlus.type = "button";
        bPlus.addEventListener("click", function () {
          Core.audio.click();
          st.duration = Math.min(600, st.duration + 10);
          writeStore(KEYS.reaction, st);
          rerender();
        });
        // 폭탄 게임과 같은 직접 입력 방식 (초 단위, 변경 시 적용)
        var directBox = mk("div", "sbe-bomb-direct");
        var durIn = mk("input", "sbe-input");
        durIn.type = "number";
        durIn.min = "10";
        durIn.max = "600";
        durIn.step = "1";
        durIn.value = String(st.duration);
        durIn.setAttribute("aria-label", "제한 시간 직접 입력 (초)");
        function syncDirect() {
          var v = parseInt(durIn.value, 10);
          if (isFinite(v)) st.duration = Math.max(10, Math.min(600, v));
          writeStore(KEYS.reaction, st);
          rerender();
        }
        durIn.addEventListener("change", syncDirect);
        durIn.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter") syncDirect();
        });
        directBox.append(mk("span", "sbe-timer-unit", "직접"), durIn, mk("span", "sbe-timer-unit", "초"));
        var readyBtn = mk("button", "sb-btn sbe-mode-btn" + (st.readyVoice ? " is-active" : ""), st.readyVoice ? "🗣️ 준비·시작 음성 켜짐" : "🔇 준비·시작 음성 꺼짐");
        readyBtn.type = "button";
        readyBtn.addEventListener("click", function () {
          Core.audio.click();
          st.readyVoice = !st.readyVoice;
          writeStore(KEYS.reaction, st);
          rerender();
        });
        r1.append(bMinus, dig, bPlus, directBox, readyBtn);
        c1.appendChild(r1);

        var c2 = mk("div", "sb-setting-card");
        c2.appendChild(mk("h3", "sb-setting-card-title", "동작 변경 속도 (무작위 순발력 / 고정 간격)"));
        var r2 = mk("div", "sbe-btn-group");
        SPEED_MODES.forEach(function (sm) {
          var b = mk("button", "sb-btn sbe-chip-btn" + (st.speedMode === sm.id ? " is-active" : ""), sm.label);
          b.type = "button";
          b.addEventListener("click", function () {
            Core.audio.click();
            st.speedMode = sm.id;
            writeStore(KEYS.reaction, st);
            rerender();
          });
          r2.appendChild(b);
        });
        c2.appendChild(r2);

        var c3 = mk("div", "sb-setting-card");
        c3.appendChild(mk("h3", "sb-setting-card-title", "반응 동작 목록 (" + st.moves.length + "개 · 이름을 누르면 바로 수정)"));
        var tags = mk("div", "sbe-tag-list");
        st.moves.forEach(function (mv, idx) {
          var item = mk("span", "sbe-tag-item");
          if (editingIdx === idx) {
            var edIn = mk("input", "sbe-input sbe-tag-edit-input");
            edIn.type = "text";
            edIn.maxLength = 40;
            edIn.value = mv;
            var saveEdit = function () {
              var next = edIn.value.trim();
              if (next && !st.moves.some(function (x, i) { return x === next && i !== idx; })) {
                st.moves[idx] = next;
                writeStore(KEYS.reaction, st);
              }
              editingIdx = -1;
              rerender();
            };
            var okB = mk("button", "sb-btn sb-btn-primary", "저장");
            okB.type = "button";
            okB.style.height = "32px";
            okB.style.padding = "0 10px";
            okB.style.fontSize = "13px";
            okB.addEventListener("click", function () { Core.audio.click(); saveEdit(); });
            edIn.addEventListener("keydown", function (ev) {
              if (ev.key === "Enter") saveEdit();
              else if (ev.key === "Escape") { editingIdx = -1; rerender(); }
            });
            item.append(edIn, okB);
            window.setTimeout(function () { edIn.focus(); }, 0);
          } else {
            var nmBtn = mk("button", "sbe-tag-name", mv);
            nmBtn.type = "button";
            nmBtn.title = "클릭해 동작 이름 수정";
            nmBtn.addEventListener("click", function () {
              Core.audio.click();
              editingIdx = idx;
              rerender();
            });
            var del = mk("button", "sbe-tag-del", "✕");
            del.type = "button";
            del.addEventListener("click", function () {
              if (st.moves.length <= 2) return;
              Core.audio.click();
              st.moves.splice(idx, 1);
              writeStore(KEYS.reaction, st);
              rerender();
            });
            item.append(nmBtn, del);
          }
          tags.appendChild(item);
        });

        var addRow = mk("div", "sbe-btn-group");
        var inp = mk("input", "sbe-input");
        inp.type = "text";
        inp.maxLength = 40;
        inp.placeholder = "새 동작 입력 (예: 뒤차기)";
        inp.style.width = "260px";
        function doAdd() {
          var v = inp.value.trim();
          if (!v) return;
          if (st.moves.indexOf(v) !== -1) {
            Core.toast("이미 목록에 있는 동작이에요.");
            return;
          }
          Core.audio.click();
          st.moves.push(v);
          editingIdx = -1;
          writeStore(KEYS.reaction, st);
          rerender();
        }
        var addBtn = mk("button", "sb-btn sb-btn-primary", "추가");
        addBtn.type = "button";
        addBtn.addEventListener("click", doAdd);
        inp.addEventListener("keydown", function (ev) { if (ev.key === "Enter") doAdd(); });

        var rstBtn = mk("button", "sb-btn sb-btn-ghost", "기본값 복원");
        rstBtn.type = "button";
        rstBtn.addEventListener("click", function () {
          Core.audio.click();
          editingIdx = -1;
          st.moves = DEFAULT_MOVES.slice();
          writeStore(KEYS.reaction, st);
          rerender();
        });
        addRow.append(inp, addBtn, rstBtn);
        c3.append(tags, addRow);

        host.append(c1, c2, c3);
        return null;
      },

      mountBig: function (onExit) {
        var speedCfg = getSpeedCfg();
        var totalMs = Math.max(10000, st.duration * 1000);
        var state = "idle"; // idle | preparing | running | paused
        var elapsedMs = 0;
        var startedAt = 0;
        var nextChangeAt = 0;
        var lastBeepSec = -1;
        var lastMove = "";
        var curMove = "";
        var moveCount = 0;
        var moveCounts = {};
        var raf = null;
        var cancelPrep = null;

        var hudPill = mk("div", "sb-big-hud-pill", "남은 시간 " + formatMMSS(totalMs / 1000));
        var display = mk("div", "sb-big-display", "준비");

        var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
        toggleBtn.type = "button";
        var resetBtn = mk("button", "sb-btn", "리셋");
        resetBtn.type = "button";
        var stopBtn = mk("button", "sb-btn sb-btn-danger", "정지");
        stopBtn.type = "button";
        stopBtn.disabled = true;

        var big = Core.openBigScreen({
          hasHud: true,
          // 일시정지 상태에서도 나가기는 2회 터치로 통일한다.
          isRunning: function () { return state !== "idle"; },
          onExit: onExit,
          onCleanup: function () {
            state = "idle";
            if (cancelPrep) { cancelPrep(); cancelPrep = null; }
            if (raf) cancelAnimationFrame(raf);
          }
        });

        function paintText(txt, isYellow) {
          display.textContent = txt;
          display.style.color = isYellow ? "#facc15" : "#ffffff";
          Core.fitTextInBox(display, big.stage, {
            min: 52,
            max: 320,
            singleLine: "auto",
            padX: 0.88,
            padY: 0.78
          });
        }

        function currentElapsed() {
          return elapsedMs + (state === "running" ? (performance.now() - startedAt) : 0);
        }

        function updateHud() {
          var remSec = Math.ceil(Math.max(0, totalMs - currentElapsed()) / 1000);
          hudPill.textContent = "남은 시간 " + formatMMSS(remSec)
            + (moveCount > 0 ? " · " + moveCount + "회" : "")
            + (state === "paused" ? " · 일시정지" : "");
          return remSec;
        }

        function pickNextMove() {
          var pool = st.moves.length > 1 ? st.moves.filter(function (m) { return m !== lastMove; }) : st.moves;
          curMove = pool[randInt(0, pool.length - 1)] || "앞차기";
          lastMove = curMove;
          moveCount++;
          moveCounts[curMove] = (moveCounts[curMove] || 0) + 1;
          nextChangeAt = currentElapsed() + speedCfg.minMs + Math.random() * speedCfg.rangeMs;
          Core.audio.tick();
          paintText(curMove, true);
        }

        function resetGame() {
          state = "idle";
          if (cancelPrep) { cancelPrep(); cancelPrep = null; }
          if (raf) cancelAnimationFrame(raf);
          raf = null;
          elapsedMs = 0;
          nextChangeAt = 0;
          lastBeepSec = -1;
          curMove = "";
          lastMove = "";
          moveCount = 0;
          moveCounts = {};
          updateHud();
          toggleBtn.textContent = "시작";
          toggleBtn.className = "sb-btn sb-btn-primary";
          stopBtn.disabled = true;
          paintText("준비", false);
        }

        // 정지·시간 종료 공통 결과 팝업: 총 수행 횟수·수행 시간·동작별 횟수 (핵심 문구 1줄)
        function finishWithResult(titleText, boostChime) {
          if (state === "running") elapsedMs = Math.min(totalMs, currentElapsed());
          state = "idle";
          if (cancelPrep) { cancelPrep(); cancelPrep = null; }
          if (raf) cancelAnimationFrame(raf);
          raf = null;
          toggleBtn.textContent = "시작";
          toggleBtn.className = "sb-btn sb-btn-primary";
          stopBtn.disabled = true;
          updateHud();
          Core.audio.endChime(!!boostChime);
          var totalCount = moveCount;
          var doneSec = Math.round(elapsedMs / 1000);
          var breakdown = Object.keys(moveCounts).map(function (mv) {
            return { move: mv, count: moveCounts[mv] };
          }).sort(function (a, b) { return b.count - a.count; });
          big.showResult({
            render: function (resMain) {
              var sub = mk("div", "sb-result-sub",
                "총 " + totalCount + "회 · " + formatKoreanElapsed(doneSec) + " 수행");
              var title = mk("div", "sb-result-title", titleText);
              resMain.append(sub, title);
              if (breakdown.length) {
                var grid = mk("div", "sbe-lap-grid");
                breakdown.slice(0, 8).forEach(function (row) {
                  var cell = mk("div", "sbe-lap-row");
                  cell.append(
                    mk("span", "", row.move),
                    mk("span", "sbe-lap-rank", row.count + "회")
                  );
                  grid.appendChild(cell);
                });
                resMain.appendChild(grid);
                if (breakdown.length > 8) {
                  resMain.appendChild(mk("div", "sb-result-sub", "외 " + (breakdown.length - 8) + "개 동작"));
                }
              }
              window.requestAnimationFrame(function () {
                Core.fitTextInBox(title, resMain, {
                  min: 48,
                  max: 300,
                  singleLine: true,
                  padX: 0.88,
                  padY: breakdown.length ? 0.5 : 0.78
                });
              });
            },
            // 결과 팝업 '다시' = 재시작으로 통일한다.
            onRetry: function () { resetGame(); startRun(); }
          });
        }

        function tick() {
          if (state !== "running") return;
          var elap = currentElapsed();
          var remSec = updateHud();
          if (remSec <= 3 && remSec >= 1 && remSec !== lastBeepSec) {
            lastBeepSec = remSec;
            Core.audio.warnTick();
          }
          if (elap >= totalMs) {
            finishWithResult("시간 종료!", true);
            return;
          }
          if (elap >= nextChangeAt) {
            pickNextMove();
          }
          raf = requestAnimationFrame(tick);
        }

        function beginRun() {
          cancelPrep = null;
          state = "running";
          startedAt = performance.now();
          toggleBtn.textContent = "일시정지";
          toggleBtn.className = "sb-btn sb-btn-warn";
          stopBtn.disabled = false;
          if (!curMove) pickNextMove();
          else {
            nextChangeAt = currentElapsed() + speedCfg.minMs + Math.random() * speedCfg.rangeMs;
            paintText(curMove, true);
          }
          raf = requestAnimationFrame(tick);
        }

        function startRun() {
          // 준비 음성이 꺼져 있어도 '준비' 단계는 유지한다.
          state = "preparing";
          toggleBtn.textContent = "준비 취소";
          toggleBtn.className = "sb-btn sb-btn-warn";
          stopBtn.disabled = false;
          cancelPrep = prepareReadyStart({
            useVoice: !!st.readyVoice,
            gapMs: 900,
            onPhase: function (ph) {
              if (state !== "preparing") return;
              if (ph === "ready") paintText("준비", false);
            },
            onStart: beginRun
          });
        }

        toggleBtn.addEventListener("click", function () {
          if (state === "preparing") {
            if (cancelPrep) { cancelPrep(); cancelPrep = null; }
            state = elapsedMs > 0 ? "paused" : "idle";
            toggleBtn.textContent = elapsedMs > 0 ? "계속하기" : "시작";
            toggleBtn.className = "sb-btn sb-btn-primary";
            stopBtn.disabled = elapsedMs <= 0;
            Core.audio.click();
            updateHud();
            paintText(curMove || "준비", !!curMove);
            return;
          }
          if (state === "running") {
            elapsedMs = currentElapsed();
            state = "paused";
            if (raf) cancelAnimationFrame(raf);
            raf = null;
            toggleBtn.textContent = "계속하기";
            toggleBtn.className = "sb-btn sb-btn-primary";
            Core.audio.click();
            updateHud();
            return;
          }
          // idle or paused -> prepare & start
          startRun();
        });

        resetBtn.addEventListener("click", function () {
          Core.audio.click();
          resetGame();
        });

        stopBtn.addEventListener("click", function () {
          // 수행한 동작이 있으면 결과 팝업으로 마무리하고, 준비 단계면 그냥 리셋한다.
          if (moveCount > 0 && state !== "idle") {
            finishWithResult("수고했어요!", false);
          } else {
            Core.audio.click();
            resetGame();
          }
        });

        big.hud.appendChild(hudPill);
        big.stage.appendChild(display);
        big.foot.append(toggleBtn, resetBtn, stopBtn);
        window.requestAnimationFrame(resetGame);
      }
    };
  }

  /* ==========================================================================
   * 6. 폭탄 게임 (1~600초 직접 입력 + ±5초 양방향 · 준비→시작 음성 단계
   *    · 째깍 간격/음량/높이 무작위 + 가끔 건너뛰어 폭발 시점 역산 방지
   *    · window.clearTimeout / cancelBombPrep 완전 안전)
   * ======================================================================== */
  function buildBomb() {
    var st = readStore(KEYS.bomb, { minSec: 8, maxSec: 35, tickSound: true, readyVoice: true });

    function normalizeRange() {
      st.minSec = Math.max(1, Math.min(599, Math.round(Number(st.minSec) || 8)));
      st.maxSec = Math.max(st.minSec + 1, Math.min(600, Math.round(Number(st.maxSec) || 35)));
    }
    normalizeRange();

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";
        normalizeRange();

        var c1 = mk("div", "sb-setting-card");
        c1.appendChild(mk("h3", "sb-setting-card-title", "폭발 시간 범위 (1~600초 무작위 추첨)"));

        var preRow = mk("div", "sbe-btn-group");
        [[5, 15, "짧게 (5~15초)"], [8, 35, "기본 (8~35초)"], [15, 60, "길게 (15~60초)"]].forEach(function (p) {
          var active = st.minSec === p[0] && st.maxSec === p[1];
          var b = mk("button", "sb-btn sbe-mode-btn" + (active ? " is-active" : ""), p[2]);
          b.type = "button";
          b.addEventListener("click", function () {
            Core.audio.click();
            st.minSec = p[0];
            st.maxSec = p[1];
            writeStore(KEYS.bomb, st);
            rerender();
          });
          preRow.appendChild(b);
        });

        var adjRow = mk("div", "sbe-btn-group");
        function mkAdj(label, fn) {
          var b = mk("button", "sb-btn sbe-chip-btn", label);
          b.type = "button";
          b.addEventListener("click", function () {
            Core.audio.click();
            fn();
            normalizeRange();
            writeStore(KEYS.bomb, st);
            rerender();
          });
          return b;
        }

        var directBox = mk("div", "sbe-bomb-direct");
        var minIn = mk("input", "sbe-input");
        minIn.type = "number";
        minIn.min = "1";
        minIn.max = "599";
        minIn.value = String(st.minSec);
        var maxIn = mk("input", "sbe-input");
        maxIn.type = "number";
        maxIn.min = "2";
        maxIn.max = "600";
        maxIn.value = String(st.maxSec);

        function syncDirect() {
          var mn = parseInt(minIn.value, 10);
          var mx = parseInt(maxIn.value, 10);
          if (isFinite(mn) && mn >= 1 && mn <= 599) st.minSec = mn;
          if (isFinite(mx) && mx >= 2 && mx <= 600) st.maxSec = mx;
          normalizeRange();
          writeStore(KEYS.bomb, st);
        }
        minIn.addEventListener("change", function () { syncDirect(); rerender(); });
        maxIn.addEventListener("change", function () { syncDirect(); rerender(); });

        directBox.append(
          mk("span", "sbe-timer-unit", "최소"),
          minIn,
          mk("span", "sbe-timer-unit", "초 ~ 최대"),
          maxIn,
          mk("span", "sbe-timer-unit", "초")
        );

        adjRow.append(
          mkAdj("최소 -5초", function () { st.minSec -= 5; }),
          mkAdj("최소 +5초", function () { st.minSec = Math.min(st.maxSec - 1, st.minSec + 5); }),
          directBox,
          mkAdj("최대 -5초", function () { st.maxSec = Math.max(st.minSec + 1, st.maxSec - 5); }),
          mkAdj("최대 +5초", function () { st.maxSec += 5; })
        );
        c1.append(preRow, adjRow);

        var c2 = mk("div", "sb-setting-card");
        c2.appendChild(mk("h3", "sb-setting-card-title", "소리 설정"));
        var r2 = mk("div", "sbe-btn-group");
        var tickBtn = mk("button", "sb-btn sbe-mode-btn" + (st.tickSound ? " is-active" : ""), st.tickSound ? "🔔 째깍 소리 켜짐" : "🔕 째깍 소리 꺼짐");
        tickBtn.type = "button";
        tickBtn.addEventListener("click", function () {
          Core.audio.click();
          st.tickSound = !st.tickSound;
          writeStore(KEYS.bomb, st);
          rerender();
        });
        var testBtn = mk("button", "sb-btn sb-btn-danger sbe-mode-btn", "💥 폭발음 테스트");
        testBtn.type = "button";
        testBtn.addEventListener("click", function () { Core.audio.explosion(); });
        var readyBtn = mk("button", "sb-btn sbe-mode-btn" + (st.readyVoice ? " is-active" : ""), st.readyVoice ? "🗣️ 준비·시작 음성 켜짐" : "🔇 준비·시작 음성 꺼짐");
        readyBtn.type = "button";
        readyBtn.addEventListener("click", function () {
          Core.audio.click();
          st.readyVoice = !st.readyVoice;
          writeStore(KEYS.bomb, st);
          rerender();
        });
        r2.append(tickBtn, readyBtn, testBtn);
        c2.appendChild(r2);
        // 옛 폭탄 폭발음 크기(0~200%, dojang_bomb_volume_v2_pct) 계승·동기화
        var volRow = mk("div", "sbe-btn-group");
        var volLabel = mk("span", "sbe-timer-unit", "폭발음 크기");
        var volIn = mk("input", "sbe-input");
        volIn.type = "range"; volIn.min = "0"; volIn.max = "200"; volIn.step = "10";
        var initVol = 100;
        try { var rawVol = Number(window.localStorage.getItem("dojang_bomb_volume_v2_pct")); if (isFinite(rawVol) && rawVol >= 0 && rawVol <= 200) initVol = rawVol; } catch (_e) {}
        volIn.value = String(initVol);
        var volOut = mk("span", "sbe-timer-unit", initVol + "%");
        volIn.addEventListener("input", function () {
          volOut.textContent = volIn.value + "%";
          try { window.localStorage.setItem("dojang_bomb_volume_v2_pct", String(volIn.value)); } catch (_e) {}
        });
        volRow.append(volLabel, volIn, volOut);
        c2.appendChild(volRow);

        host.append(c1, c2);
        return null;
      },

      mountBig: function (onExit) {
        var running = false;
        var preparing = false;
        var boomTimer = null;
        var tickTimer = null;
        var cancelBombPrep = null;

        var display = mk("div", "sb-big-display", "폭탄 게임");
        var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
        toggleBtn.type = "button";
        var resetBtn = mk("button", "sb-btn", "리셋");
        resetBtn.type = "button";

        function cancelBombTimers() {
          window.clearTimeout(boomTimer);
          window.clearTimeout(tickTimer);
          boomTimer = null;
          tickTimer = null;
        }

        // 준비 음성 단계까지 포함해 모든 타이머·음성을 안전하게 정리한다.
        function stopBombAll() {
          running = false;
          preparing = false;
          if (cancelBombPrep) { cancelBombPrep(); cancelBombPrep = null; }
          cancelBombTimers();
        }

        var big = Core.openBigScreen({
          isRunning: function () { return running || preparing; },
          onExit: onExit,
          onCleanup: function () {
            stopBombAll();
          }
        });

        function paintMain(txt, color) {
          display.textContent = txt;
          display.style.color = color || "#ffffff";
          Core.fitTextInBox(display, big.stage, { min: 64, max: 340, singleLine: true, padX: 0.88, padY: 0.8 });
        }

        function resetBomb() {
          stopBombAll();
          toggleBtn.textContent = "시작";
          toggleBtn.className = "sb-btn sb-btn-primary";
          paintMain("폭탄 게임", "#ffffff");
        }

        // '시작' 음성이 나오는 순간부터 폭발 시간을 잰다 (준비 단계는 포함하지 않음).
        function beginBomb() {
          preparing = false;
          cancelBombPrep = null;
          normalizeRange();
          running = true;
          toggleBtn.textContent = "정지";
          toggleBtn.className = "sb-btn sb-btn-danger";
          paintMain("넘기세요!", "#facc15");

          var totalMs = randInt(st.minSec * 1000, st.maxSec * 1000);
          var startedAt = performance.now();

          // 째깍 소리로 남은 시간을 역산할 수 없게 한다:
          // 간격은 남은 비율이 아니라 지난 시간만으로 서서히 좁아지고,
          // 매번 무작위 흔들림·음량·높이를 섞으며 가끔 한 번 건너뛴다.
          function nextTickDelay() {
            var elapsedSec = (performance.now() - startedAt) / 1000;
            var mean = Math.max(240, 580 - elapsedSec * 14);
            return Math.round(mean * (0.55 + Math.random() * 0.9));
          }
          function scheduleTick() {
            if (!running) return;
            if (st.tickSound && Math.random() > 0.12) {
              if (typeof Core.audio.tone === "function") {
                Core.audio.tone(
                  760 + Math.random() * 240,
                  0.07,
                  "sine",
                  0,
                  0.1 + Math.random() * 0.2
                );
              } else {
                Core.audio.tick();
              }
            }
            tickTimer = window.setTimeout(scheduleTick, nextTickDelay());
          }
          tickTimer = window.setTimeout(scheduleTick, nextTickDelay());

          boomTimer = window.setTimeout(function () {
            if (!running) return;
            running = false;
            cancelBombTimers();
            Core.audio.explosion();
            big.showResult({
              title: "펑!!",
              color: "#fb7185",
              singleLine: true,
              // 결과 팝업 '다시' = 재시작으로 통일한다.
              onRetry: function () { resetBomb(); startBomb(); }
            });
          }, totalMs);
        }

        function startBomb() {
          preparing = true;
          toggleBtn.textContent = "정지";
          toggleBtn.className = "sb-btn sb-btn-danger";
          paintMain("준비", "#ffffff");
          var cancelFn = prepareReadyStart({
            useVoice: !!st.readyVoice,
            gapMs: 900,
            onPhase: function (ph) {
              if (!preparing) return;
              if (ph === "ready") paintMain("준비", "#ffffff");
            },
            onStart: beginBomb
          });
          // 준비 음성이 꺼져 있어도 준비 단계가 유지되므로 취소 핸들을 항상 남긴다.
          cancelBombPrep = cancelFn;
        }

        toggleBtn.addEventListener("click", function () {
          if (running || preparing) {
            Core.audio.click();
            resetBomb();
            return;
          }
          startBomb();
        });

        resetBtn.addEventListener("click", function () {
          Core.audio.click();
          resetBomb();
        });

        big.stage.appendChild(display);
        big.foot.append(toggleBtn, resetBtn);
        window.requestAnimationFrame(resetBomb);
      }
    };
  }

  /* ==========================================================================
   * 7. 차량 추적 (기존 vehicle-tracker.js 전체 핵심 기능 전면 이식)
   *    - 무의존 Web Mercator 타일 지도 (한글 지도/한글 위성/OSM 한글) + 드래그/줌/축척
   *    - Traccar 앱용 QR(기본) / 웹 접속 QR + QR 사진 저장 + 주소 복사
   *    - SSE 실시간 스트림 + SVG 이동 경로 + GPS 정확도 원 + 방향 마커
   *    - 도장 위치 설정(GPS / 지도 클릭) + 차량 CRUD·색상·보안 QR 재발급
   *    - 속도·거리·ETA·공기계 배터리·저배터리 경고 + 실내 가상 주행 테스트
   * ======================================================================== */
  function buildVehicle() {
    var V_COLORS = ["#38bdf8", "#fbbf24", "#34d399", "#f472b6", "#a78bfa", "#fb923c", "#f87171", "#2dd4bf"];
    var TILE_LAYERS = {
      korean: {
        label: "한글 지도",
        url: function (z, x, y) { return "https://mt1.google.com/vt/lyrs=m&hl=ko&x=" + x + "&y=" + y + "&z=" + z; },
        fallback: function (z, x, y) { return "https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png"; }
      },
      hybrid: {
        label: "한글 위성",
        url: function (z, x, y) { return "https://mt1.google.com/vt/lyrs=y&hl=ko&x=" + x + "&y=" + y + "&z=" + z; },
        fallback: function (z, x, y) { return "https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png"; }
      },
      osm: {
        label: "OSM 한글",
        url: function (z, x, y) { return "https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png"; },
        fallback: null
      }
    };

    var vehicles = [];
    var home = { lat: 35.1595, lng: 126.8526, name: "아이퍼스트 태권도", configured: false };
    var persistence = "memory";
    var sseConnected = false;
    var selectedLaunchId = null;
    var selectedLaunchMode = "all"; // 'all' | 'single'
    var selectedPickHome = false;
    var layerKey = "korean";

    function haversineMeters(lat1, lng1, lat2, lng2) {
      var R = 6371000;
      var toRad = function (d) { return (d * Math.PI) / 180; };
      var dLat = toRad(lat2 - lat1);
      var dLng = toRad(lng2 - lng1);
      var a = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.pow(Math.sin(dLng / 2), 2);
      return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    function formatDistance(meters) {
      if (!isFinite(meters)) return "—";
      if (meters < 1000) return Math.round(meters) + "m";
      return (meters / 1000).toFixed(1) + "km";
    }

    function formatEta(meters, speedKmh) {
      if (!isFinite(meters)) return "";
      if (meters < 80) return "도장 도착 임박";
      var spd = Math.max(18, Math.min(45, speedKmh > 6 ? speedKmh : 24));
      var mins = Math.max(1, Math.round((meters / 1000) / spd * 60));
      return "약 " + mins + "분";
    }

    function formatAge(updatedAt) {
      if (!updatedAt) return "수신 대기";
      var sec = Math.max(0, Math.floor((Date.now() - updatedAt) / 1000));
      if (sec < 5) return "방금 전";
      if (sec < 60) return sec + "초 전";
      var min = Math.floor(sec / 60);
      if (min < 60) return min + "분 전";
      return Math.floor(min / 60) + "시간 전";
    }

    function classifyStatus(v) {
      var live = v && v.live;
      if (!live || !live.updatedAt) return { key: "offline", label: "대기 중" };
      var age = Date.now() - live.updatedAt;
      if (age <= 45000) {
        return (live.speedKmh || 0) >= 3 ? { key: "live", label: "운행 중" } : { key: "stopped", label: "정차 중" };
      }
      if (age <= 180000) return { key: "delayed", label: "신호 지연" };
      return { key: "offline", label: "신호 끊김" };
    }

    function transmitterUrl(v) {
      var u = new URL("/vehicle-gps", window.location.origin);
      u.searchParams.set("id", v.id);
      if (v.token) u.searchParams.set("token", v.token);
      return u.href;
    }

    // Traccar Client 앱 서버 URL (화면 꺼도·잠금화면에서도 추적 유지)
    function traccarUrl(v) {
      var u = new URL("/api/vehicles/" + encodeURIComponent(v.id) + "/webhook", window.location.origin);
      if (v.token) u.searchParams.set("token", v.token);
      return u.href;
    }

    function apiFetch(path, options) {
      var opt = options || {};
      return fetch(path, {
        method: opt.method || "GET",
        cache: "no-store",
        headers: Object.assign({ "Content-Type": "application/json" }, opt.headers || {}),
        body: opt.body
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) throw new Error(d.error || ("요청 실패 (" + r.status + ")"));
          return d;
        });
      });
    }

    function getVehicle(id) {
      return vehicles.find(function (v) { return v.id === id; }) || null;
    }

    function applySnapshot(data) {
      if (!data) return;
      if (Array.isArray(data.vehicles)) vehicles = data.vehicles;
      if (data.home && isFinite(data.home.lat) && isFinite(data.home.lng)) home = data.home;
      if (data.persistence) persistence = data.persistence;
    }

    function applyPing(vSnap) {
      if (!vSnap || !vSnap.id) return;
      var idx = vehicles.findIndex(function (x) { return x.id === vSnap.id; });
      if (idx >= 0) vehicles[idx] = vSnap;
      else vehicles.push(vSnap);
    }

    /* ── Zero-Dependency Interactive Web Mercator Map Engine ─────────────── */
    function createInteractiveMap(stageEl, options) {
      var o = options || {};
      var map = {
        stage: stageEl,
        layerKey: o.layerKey || "korean",
        centerLat: isFinite(o.lat) ? o.lat : home.lat,
        centerLng: isFinite(o.lng) ? o.lng : home.lng,
        zoom: isFinite(o.zoom) ? o.zoom : 16,
        minZoom: 11,
        maxZoom: 18,
        tileCache: new Map(),
        lastHome: null,
        lastVehicles: [],
        selectedId: null
      };

      stageEl.innerHTML = "";
      var gridFb = mk("div", "sbe-map-grid-fallback");
      var tileLayer = mk("div", "sbe-map-tile-layer");
      var svgNS = "http://www.w3.org/2000/svg";
      var svgLayer = document.createElementNS(svgNS, "svg");
      svgLayer.setAttribute("class", "sbe-map-svg-layer");
      svgLayer.setAttribute("aria-hidden", "true");
      var markerLayer = mk("div", "sbe-map-marker-layer");
      stageEl.append(gridFb, tileLayer, svgLayer, markerLayer);

      function worldSize(z) { return 256 * Math.pow(2, z == null ? map.zoom : z); }

      function latLngToWorld(lat, lng, z) {
        var cLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
        var sin = Math.sin((cLat * Math.PI) / 180);
        var sz = worldSize(z);
        return {
          x: ((lng + 180) / 360) * sz,
          y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * sz
        };
      }

      function worldToLatLng(x, y, z) {
        var sz = worldSize(z);
        var lng = (x / sz) * 360 - 180;
        var n = Math.PI - (2 * Math.PI * y) / sz;
        var lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
        return { lat: Math.max(-85, Math.min(85, lat)), lng: ((lng + 540) % 360) - 180 };
      }

      function latLngToScreen(lat, lng) {
        var w = stageEl.clientWidth || 1248;
        var h = stageEl.clientHeight || 630;
        var c = latLngToWorld(map.centerLat, map.centerLng);
        var p = latLngToWorld(lat, lng);
        return { x: w / 2 + (p.x - c.x), y: h / 2 + (p.y - c.y) };
      }

      function screenToLatLng(sx, sy) {
        var w = stageEl.clientWidth || 1248;
        var h = stageEl.clientHeight || 630;
        var c = latLngToWorld(map.centerLat, map.centerLng);
        return worldToLatLng(c.x + (sx - w / 2), c.y + (sy - h / 2));
      }

      function metersPerPixel() {
        return (156543.03392 * Math.cos((map.centerLat * Math.PI) / 180)) / Math.pow(2, map.zoom);
      }

      function render() {
        var w = stageEl.clientWidth || 1248;
        var h = stageEl.clientHeight || 630;
        var z = map.zoom;
        var cw = latLngToWorld(map.centerLat, map.centerLng, z);
        var tlX = cw.x - w / 2;
        var tlY = cw.y - h / 2;

        // 1. Tiles
        var maxIdx = Math.pow(2, z);
        var minTX = Math.floor(tlX / 256) - 1;
        var maxTX = Math.floor((tlX + w) / 256) + 1;
        var minTY = Math.max(0, Math.floor(tlY / 256) - 1);
        var maxTY = Math.min(maxIdx - 1, Math.floor((tlY + h) / 256) + 1);

        var needed = new Set();
        var layer = TILE_LAYERS[map.layerKey] || TILE_LAYERS.korean;

        for (var ty = minTY; ty <= maxTY; ty++) {
          for (var tx = minTX; tx <= maxTX; tx++) {
            var wx = ((tx % maxIdx) + maxIdx) % maxIdx;
            var key = map.layerKey + ":" + z + ":" + tx + ":" + ty;
            needed.add(key);
            var img = map.tileCache.get(key);
            if (!img) {
              img = document.createElement("img");
              img.className = "sbe-map-tile";
              img.alt = "";
              img.draggable = false;
              img.decoding = "async";
              (function (im, ly, zz, wxx, tyy) {
                im.addEventListener("load", function () { im.classList.add("is-loaded"); }, { once: true });
                im.addEventListener("error", function () {
                  if (ly.fallback && !im.dataset.fb) {
                    im.dataset.fb = "1";
                    im.src = ly.fallback(zz, wxx, tyy);
                  }
                });
              })(img, layer, z, wx, ty);
              img.src = layer.url(z, wx, ty);
              map.tileCache.set(key, img);
              tileLayer.appendChild(img);
            }
            img.style.left = Math.round(tx * 256 - tlX) + "px";
            img.style.top = Math.round(ty * 256 - tlY) + "px";
          }
        }
        map.tileCache.forEach(function (im, k) {
          if (!needed.has(k)) {
            im.remove();
            map.tileCache.delete(k);
          }
        });

        // 2. SVG Route Trails & GPS Accuracy Circles
        while (svgLayer.firstChild) svgLayer.removeChild(svgLayer.firstChild);
        svgLayer.setAttribute("viewBox", "0 0 " + w + " " + h);
        var mpp = metersPerPixel();

        map.lastVehicles.forEach(function (v) {
          var isSel = !map.selectedId || map.selectedId === v.id;
          if (Array.isArray(v.trail) && v.trail.length >= 2) {
            var pts = v.trail.map(function (pt) {
              var sp = latLngToScreen(pt.lat, pt.lng);
              return sp.x.toFixed(1) + "," + sp.y.toFixed(1);
            }).join(" ");
            var outline = document.createElementNS(svgNS, "polyline");
            outline.setAttribute("points", pts);
            outline.setAttribute("fill", "none");
            outline.setAttribute("stroke", "rgba(0,0,0,0.55)");
            outline.setAttribute("stroke-width", isSel ? "8" : "5");
            outline.setAttribute("stroke-linecap", "round");
            outline.setAttribute("stroke-linejoin", "round");
            var line = document.createElementNS(svgNS, "polyline");
            line.setAttribute("points", pts);
            line.setAttribute("fill", "none");
            line.setAttribute("stroke", v.color || "#38bdf8");
            line.setAttribute("stroke-width", isSel ? "4.5" : "3");
            line.setAttribute("stroke-linecap", "round");
            line.setAttribute("stroke-linejoin", "round");
            line.setAttribute("stroke-opacity", isSel ? "0.92" : "0.55");
            svgLayer.append(outline, line);
          }
          if (v.live && isFinite(v.live.accuracy) && v.live.accuracy > 0 && isSel) {
            var sp2 = latLngToScreen(v.live.lat, v.live.lng);
            var rad = Math.max(12, Math.min(180, v.live.accuracy / mpp));
            var circ = document.createElementNS(svgNS, "circle");
            circ.setAttribute("cx", sp2.x.toFixed(1));
            circ.setAttribute("cy", sp2.y.toFixed(1));
            circ.setAttribute("r", rad.toFixed(1));
            circ.setAttribute("fill", v.color || "#38bdf8");
            circ.setAttribute("fill-opacity", "0.14");
            circ.setAttribute("stroke", v.color || "#38bdf8");
            circ.setAttribute("stroke-opacity", "0.55");
            circ.setAttribute("stroke-width", "1.5");
            circ.setAttribute("stroke-dasharray", "5 5");
            svgLayer.appendChild(circ);
          }
        });

        // 3. Markers
        markerLayer.innerHTML = "";
        if (map.lastHome && isFinite(map.lastHome.lat) && isFinite(map.lastHome.lng)) {
          var hp = latLngToScreen(map.lastHome.lat, map.lastHome.lng);
          var hEl = mk("div", "sbe-home-marker");
          hEl.style.left = hp.x.toFixed(1) + "px";
          hEl.style.top = hp.y.toFixed(1) + "px";
          hEl.append(
            mk("span", "sbe-home-pin", "🥋 " + (map.lastHome.name || "아이퍼스트 태권도")),
            mk("span", "sbe-home-stem")
          );
          markerLayer.appendChild(hEl);
        }

        map.lastVehicles.forEach(function (v) {
          if (!v.live || !isFinite(v.live.lat) || !isFinite(v.live.lng)) return;
          var vp = latLngToScreen(v.live.lat, v.live.lng);
          var stInfo = classifyStatus(v);
          var el = mk("div", "sbe-bus-marker is-" + stInfo.key);
          el.style.setProperty("--mk-color", v.color || "#38bdf8");
          el.style.left = vp.x.toFixed(1) + "px";
          el.style.top = vp.y.toFixed(1) + "px";

          el.appendChild(mk("span", "sbe-bus-pulse"));
          if (isFinite(v.live.heading)) {
            var hd = mk("span", "sbe-bus-heading");
            hd.style.transform = "translateX(-50%) rotate(" + v.live.heading + "deg)";
            el.appendChild(hd);
          }
          var core = mk("span", "sbe-bus-core", "🚌");
          core.title = v.name || "차량";
          var lbl = mk("span", "sbe-bus-label");
          lbl.appendChild(mk("span", "", v.name || "차량"));
          var sub = (stInfo.key === "live" ? (v.live.speedKmh + "km/h") : stInfo.label) + (v.live.statusText ? (" · " + v.live.statusText) : "");
          lbl.appendChild(mk("small", "", sub));
          el.append(core, lbl);

          el.addEventListener("click", function (ev) {
            ev.stopPropagation();
            if (typeof o.onSelectVehicle === "function") o.onSelectVehicle(v.id);
          });
          markerLayer.appendChild(el);
        });

        // 4. Scale bar
        if (typeof o.onScaleChange === "function") {
          var rawM = mpp * 100;
          var steps = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
          var chosen = steps.find(function (s) { return s >= rawM * 0.65; }) || 10000;
          var px = Math.max(40, Math.min(140, Math.round(chosen / mpp)));
          o.onScaleChange(chosen >= 1000 ? ((chosen / 1000) + "km") : (chosen + "m"), px);
        }
      }

      // Pointer pan & wheel zoom (1280×800 CSS scale 보정 포함)
      var dragging = false;
      var moved = false;
      var startX = 0, startY = 0;
      var startWorld = null;

      function onDown(ev) {
        if (ev.button !== 0 || (ev.target.closest && ev.target.closest("button, .sbe-veh-zoom, .sbe-bus-marker"))) return;
        dragging = true;
        moved = false;
        startX = ev.clientX;
        startY = ev.clientY;
        startWorld = latLngToWorld(map.centerLat, map.centerLng);
        stageEl.classList.add("is-dragging");
        try { stageEl.setPointerCapture(ev.pointerId); } catch (_e) {}
      }

      function onMove(ev) {
        if (!dragging || !startWorld) return;
        var dx = ev.clientX - startX;
        var dy = ev.clientY - startY;
        if (Math.hypot(dx, dy) > 4) moved = true;
        var rect = stageEl.getBoundingClientRect();
        var scaleX = rect.width ? (stageEl.clientWidth / rect.width) : 1;
        var scaleY = rect.height ? (stageEl.clientHeight / rect.height) : 1;
        var next = worldToLatLng(startWorld.x - dx * scaleX, startWorld.y - dy * scaleY);
        map.centerLat = next.lat;
        map.centerLng = next.lng;
        if (moved && typeof o.onUserPan === "function") o.onUserPan();
        render();
      }

      function onUp(ev) {
        if (!dragging) return;
        dragging = false;
        stageEl.classList.remove("is-dragging");
        if (!moved && typeof o.onMapClick === "function") {
          var rect = stageEl.getBoundingClientRect();
          var scaleX = rect.width ? (stageEl.clientWidth / rect.width) : 1;
          var scaleY = rect.height ? (stageEl.clientHeight / rect.height) : 1;
          var coords = screenToLatLng((ev.clientX - rect.left) * scaleX, (ev.clientY - rect.top) * scaleY);
          o.onMapClick(coords);
        }
      }

      function onWheel(ev) {
        ev.preventDefault();
        setView(map.centerLat, map.centerLng, map.zoom + (ev.deltaY < 0 ? 1 : -1));
      }

      stageEl.addEventListener("pointerdown", onDown);
      stageEl.addEventListener("pointermove", onMove);
      stageEl.addEventListener("pointerup", onUp);
      stageEl.addEventListener("pointercancel", onUp);
      stageEl.addEventListener("wheel", onWheel, { passive: false });

      function setView(lat, lng, z) {
        if (isFinite(lat) && isFinite(lng)) {
          map.centerLat = Math.max(-85, Math.min(85, lat));
          map.centerLng = lng;
        }
        if (isFinite(z)) {
          map.zoom = Math.max(map.minZoom, Math.min(map.maxZoom, Math.round(z)));
        }
        render();
      }

      function setLayer(lk) {
        if (!TILE_LAYERS[lk]) return;
        map.layerKey = lk;
        tileLayer.innerHTML = "";
        map.tileCache.clear();
        render();
      }

      function fitPoints(points) {
        var valid = (points || []).filter(function (p) { return p && isFinite(p.lat) && isFinite(p.lng); });
        if (!valid.length) return;
        if (valid.length === 1) { setView(valid[0].lat, valid[0].lng, 16); return; }
        var minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
        valid.forEach(function (p) {
          minLat = Math.min(minLat, p.lat);
          maxLat = Math.max(maxLat, p.lat);
          minLng = Math.min(minLng, p.lng);
          maxLng = Math.max(maxLng, p.lng);
        });
        var w = Math.max(320, (stageEl.clientWidth || 1200) - 180);
        var h = Math.max(240, (stageEl.clientHeight || 600) - 180);
        var chosen = 16;
        for (var zz = 17; zz >= map.minZoom; zz--) {
          var p1 = latLngToWorld(maxLat, minLng, zz);
          var p2 = latLngToWorld(minLat, maxLng, zz);
          chosen = zz;
          if (Math.abs(p2.x - p1.x) <= w && Math.abs(p2.y - p1.y) <= h) break;
        }
        setView((minLat + maxLat) / 2, (minLng + maxLng) / 2, chosen);
      }

      function setData(vs, hm, selId) {
        map.lastVehicles = vs || [];
        map.lastHome = hm || null;
        map.selectedId = selId || null;
        render();
      }

      function destroy() {
        stageEl.removeEventListener("pointerdown", onDown);
        stageEl.removeEventListener("pointermove", onMove);
        stageEl.removeEventListener("pointerup", onUp);
        stageEl.removeEventListener("pointercancel", onUp);
        stageEl.removeEventListener("wheel", onWheel);
        map.tileCache.clear();
      }

      return {
        getZoom: function () { return map.zoom; },
        getCenter: function () { return { lat: map.centerLat, lng: map.centerLng }; },
        setView: setView,
        setLayer: setLayer,
        fitPoints: fitPoints,
        setData: setData,
        render: render,
        destroy: destroy
      };
    }

    /* ── 모달들 (차량 추가/수정, 공기계 QR + 보안 재발급, 도장 위치) ──────── */
    function openVehicleQrModal(vehicle, onUpdated) {
      var stageEl = Core.getStage && Core.getStage();
      if (!stageEl || !vehicle) return;
      var old = stageEl.querySelector(".sbe-veh-modal-inst");
      if (old) old.remove();

      var webUrl = transmitterUrl(vehicle);
      var tracUrl = traccarUrl(vehicle);
      var qrMode = "traccar"; // 기본: Traccar 앱용 QR (화면 꺼도 유지)
      function currentUrl() { return qrMode === "traccar" ? tracUrl : webUrl; }

      var backdrop = mk("div", "sb-modal-backdrop sbe-veh-modal-inst");
      var card = mk("div", "sb-modal-card");
      card.style.maxWidth = "620px";

      var head = mk("div", "sb-modal-head");
      head.appendChild(mk("h3", "sb-modal-title", "📱 " + (vehicle.name || "차량") + " GPS 연결 QR"));
      var closeBtn = mk("button", "sb-btn sb-btn-ghost", "닫기 ✕");
      closeBtn.type = "button";
      closeBtn.style.height = "38px";
      closeBtn.addEventListener("click", function () { Core.audio.click(); backdrop.remove(); });
      head.appendChild(closeBtn);

      var body = mk("div", "sb-modal-body");
      var box = mk("div", "sb-qr-box");

      var modeRow = mk("div", "sbe-btn-group");
      modeRow.style.justifyContent = "center";
      var tracBtn = mk("button", "sb-btn", "🛰 Traccar 앱용 QR (화면 꺼도 유지)");
      tracBtn.type = "button";
      var webBtn = mk("button", "sb-btn", "📱 공기계 웹 바로접속 QR");
      webBtn.type = "button";
      modeRow.append(tracBtn, webBtn);

      var frame = mk("div", "sb-qr-frame");
      var urlBox = mk("div", "sbe-veh-url-box", "");
      var guide = mk("div", "sbe-hint", "");
      guide.style.color = "#e2e8f0";
      guide.style.lineHeight = "1.55";
      guide.style.textAlign = "left";

      var actRow = mk("div", "sbe-btn-group");
      actRow.style.justifyContent = "center";
      var dlBtn = mk("button", "sb-btn sb-btn-primary", "📥 QR 사진 저장 (카톡 전송용)");
      dlBtn.type = "button";
      dlBtn.style.height = "42px";
      var copyBtn = mk("button", "sb-btn", "📋 주소 복사");
      copyBtn.type = "button";
      copyBtn.style.height = "42px";
      var regenBtn = mk("button", "sb-btn sb-btn-danger", "🔐 보안 QR 재발급");
      regenBtn.type = "button";
      regenBtn.style.height = "42px";
      actRow.append(dlBtn, copyBtn, regenBtn);

      function renderQrView() {
        tracBtn.className = "sb-btn" + (qrMode === "traccar" ? " sb-btn-primary" : "");
        webBtn.className = "sb-btn" + (qrMode === "web" ? " sb-btn-primary" : "");
        tracBtn.setAttribute("aria-pressed", String(qrMode === "traccar"));
        webBtn.setAttribute("aria-pressed", String(qrMode === "web"));
        renderQrInto(frame, currentUrl(), 240);
        urlBox.textContent = currentUrl();
        guide.textContent = qrMode === "traccar"
          ? "1) [QR 사진 저장]으로 이미지를 저장해 기사님께 카톡으로 보내거나, 공기계 카메라로 바로 촬영해 주소를 복사하세요. 2) 공기계 Traccar Client 앱의 서버 URL 칸에 복사한 주소를 그대로 붙여넣으세요. 3) 빈도 1~3초 · 위치 항상 허용 · 배터리 제한 없음으로 두면 화면을 꺼도 계속 추적돼요."
          : "1) [QR 사진 저장]으로 이미지를 저장해 기사님께 카톡으로 보내고, 기사님 폰 화면에 띄운 QR을 공기계 카메라로 찍어도 바로 접속돼요. 2) 공기계로 QR을 스캔하면 1초 실시간 GPS가 자동 연결됩니다. 3) 웹 화면은 화면이 꺼지면 GPS가 멈추므로 충전선 연결 후 절전 화면 켜기를 유지해 주세요.";
      }
      tracBtn.addEventListener("click", function () { Core.audio.click(); qrMode = "traccar"; renderQrView(); });
      webBtn.addEventListener("click", function () { Core.audio.click(); qrMode = "web"; renderQrView(); });

      // QR 사진 저장: 제목·안내가 들어간 카드 이미지로 내려받는다 (카톡 전송용).
      dlBtn.addEventListener("click", function () {
        Core.audio.click();
        var modeTitle = qrMode === "traccar" ? "Traccar Client 앱 연동 QR" : "공기계 웹 바로 접속 QR";
        var footerNote = qrMode === "traccar"
          ? "공기계 카메라로 촬영 → 주소 복사 → Traccar 앱 서버 URL 붙여넣기"
          : "기사님 폰에 띄우고 공기계 카메라로 촬영하면 바로 연결됩니다";
        function exportCard(qrImg) {
          var out = document.createElement("canvas");
          out.width = 640;
          out.height = 780;
          var ctx = out.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, out.width, out.height);
          ctx.fillStyle = "#0f172a";
          ctx.font = "bold 34px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText((vehicle.name || "차량") + " · 차량 위치 추적", out.width / 2, 68);
          ctx.fillStyle = "#0284c7";
          ctx.font = "bold 22px sans-serif";
          ctx.fillText(modeTitle, out.width / 2, 108);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(qrImg, 80, 140, 480, 480);
          ctx.fillStyle = "#334155";
          ctx.font = "bold 19px sans-serif";
          ctx.fillText(footerNote, out.width / 2, 676);
          ctx.fillStyle = "#64748b";
          ctx.font = "16px sans-serif";
          ctx.fillText("아이퍼스트 태권도 플레이룸 · 재발급 전까지 계속 사용 가능", out.width / 2, 718);
          var a = document.createElement("a");
          var safeName = String(vehicle.name || "차량").replace(/[\\/:*?"<>|\s]+/g, "_");
          a.download = safeName + "_" + (qrMode === "traccar" ? "Traccar" : "웹접속") + "_QR.png";
          a.href = out.toDataURL("image/png");
          document.body.appendChild(a);
          a.click();
          a.remove();
          Core.toast("QR 사진을 저장했어요. 카카오톡으로 기사님께 바로 전송해 주세요!");
        }
        var dataUrl = typeof Core.makeQrDataUrl === "function" ? Core.makeQrDataUrl(currentUrl()) : "";
        if (dataUrl) {
          var img = new Image();
          img.onload = function () { exportCard(img); };
          img.onerror = function () { Core.toast("QR 사진 생성에 실패했어요."); };
          img.src = dataUrl;
          return;
        }
        var existing = frame.querySelector("canvas, img");
        if (existing) { exportCard(existing); return; }
        Core.toast("QR 이미지를 준비하는 중이에요. 잠시 후 다시 눌러 주세요.");
      });

      copyBtn.addEventListener("click", function () {
        Core.audio.click();
        var target = currentUrl();
        function done() {
          Core.toast(qrMode === "traccar"
            ? "Traccar 앱 서버 URL을 복사했어요. 앱의 서버 URL 칸에 붙여넣어 주세요."
            : "공기계 웹 바로 접속 링크를 복사했어요.");
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(target).then(done).catch(function () {
            Core.toast("위 주소 상자를 길게 눌러 복사해 주세요.");
          });
        } else {
          Core.toast("위 주소 상자를 길게 눌러 복사해 주세요.");
        }
      });

      regenBtn.addEventListener("click", function () {
        if (!window.confirm("'" + vehicle.name + "'의 기존 공기계 연결을 끊고 새 QR을 발급할까요?")) return;
        Core.audio.click();
        regenBtn.disabled = true;
        apiFetch("/api/vehicles/" + encodeURIComponent(vehicle.id), {
          method: "PUT",
          body: JSON.stringify({ regenerateToken: true })
        })
          .then(function (res) {
            Core.toast("새 보안 QR 링크를 발급했어요.");
            if (res.vehicle) {
              applyPing(res.vehicle);
              if (typeof onUpdated === "function") onUpdated();
              openVehicleQrModal(res.vehicle, onUpdated);
            }
          })
          .catch(function (err) {
            Core.toast(err.message);
            regenBtn.disabled = false;
          });
      });

      box.append(modeRow, frame, urlBox, guide, actRow);
      body.appendChild(box);
      card.append(head, body);
      backdrop.appendChild(card);
      backdrop.addEventListener("click", function (ev) {
        if (ev.target === backdrop) { Core.audio.click(); backdrop.remove(); }
      });
      stageEl.appendChild(backdrop);
      renderQrView();
    }

    function openVehicleEditModal(existing, onSaved) {
      var stageEl = Core.getStage && Core.getStage();
      if (!stageEl) return;
      var old = stageEl.querySelector(".sbe-veh-modal-inst");
      if (old) old.remove();

      var isEdit = !!existing;
      var chosenColor = (existing && existing.color) || V_COLORS[vehicles.length % V_COLORS.length];

      var backdrop = mk("div", "sb-modal-backdrop sbe-veh-modal-inst");
      var card = mk("div", "sb-modal-card");

      var head = mk("div", "sb-modal-head");
      head.appendChild(mk("h3", "sb-modal-title", isEdit ? "✏ 차량 정보 수정" : "🚌 새 차량 추가"));
      var closeBtn = mk("button", "sb-btn sb-btn-ghost", "닫기 ✕");
      closeBtn.type = "button";
      closeBtn.style.height = "38px";
      closeBtn.addEventListener("click", function () { Core.audio.click(); backdrop.remove(); });
      head.appendChild(closeBtn);

      var body = mk("div", "sb-modal-body");
      var nameIn = mk("input", "sbe-input");
      nameIn.placeholder = "차량 이름 (예: 1호차, 스타렉스)";
      nameIn.maxLength = 40;
      nameIn.value = (existing && existing.name) || "";
      nameIn.style.width = "100%";

      var memoIn = mk("input", "sbe-input");
      memoIn.placeholder = "차량 번호 · 메모 (예: 12가 3456 · 오후 하원)";
      memoIn.maxLength = 80;
      memoIn.value = (existing && existing.memo) || "";
      memoIn.style.width = "100%";

      var colorLbl = mk("div", "sbe-hint", "지도 표시 색상");
      var colorRow = mk("div", "sbe-color-row");
      var swatches = [];
      V_COLORS.forEach(function (c) {
        var sw = mk("button", "sbe-color-swatch" + (c === chosenColor ? " is-active" : ""));
        sw.type = "button";
        sw.style.background = c;
        sw.addEventListener("click", function () {
          Core.audio.click();
          chosenColor = c;
          swatches.forEach(function (x) { x.classList.toggle("is-active", x === sw); });
        });
        swatches.push(sw);
        colorRow.appendChild(sw);
      });

      var actRow = mk("div", "sbe-btn-group");
      var saveBtn = mk("button", "sb-btn sb-btn-primary", isEdit ? "변경 저장" : "차량 등록");
      saveBtn.type = "button";
      saveBtn.addEventListener("click", function () {
        var nm = nameIn.value.trim();
        if (!nm) { Core.toast("차량 이름을 입력해 주세요."); return; }
        Core.audio.click();
        saveBtn.disabled = true;
        var req = isEdit
          ? apiFetch("/api/vehicles/" + encodeURIComponent(existing.id), {
              method: "PUT",
              body: JSON.stringify({ name: nm, memo: memoIn.value.trim(), color: chosenColor })
            })
          : apiFetch("/api/vehicles", {
              method: "POST",
              body: JSON.stringify({ name: nm, memo: memoIn.value.trim(), color: chosenColor })
            });
        req.then(function (res) {
          if (res.vehicle) applyPing(res.vehicle);
          Core.toast(isEdit ? ("'" + nm + "' 정보를 수정했어요.") : ("'" + nm + "' 차량을 등록했어요."));
          backdrop.remove();
          if (typeof onSaved === "function") onSaved();
        }).catch(function (err) {
          Core.toast(err.message);
          saveBtn.disabled = false;
        });
      });
      actRow.appendChild(saveBtn);

      body.append(nameIn, memoIn, colorLbl, colorRow, actRow);
      card.append(head, body);
      backdrop.appendChild(card);
      backdrop.addEventListener("click", function (ev) {
        if (ev.target === backdrop) { Core.audio.click(); backdrop.remove(); }
      });
      stageEl.appendChild(backdrop);
      window.setTimeout(function () { nameIn.focus(); }, 0);
    }

    function openHomeModal(onSaved, onPickOnMap) {
      var stageEl = Core.getStage && Core.getStage();
      if (!stageEl) return;
      var old = stageEl.querySelector(".sbe-veh-modal-inst");
      if (old) old.remove();

      var backdrop = mk("div", "sb-modal-backdrop sbe-veh-modal-inst");
      var card = mk("div", "sb-modal-card");

      var head = mk("div", "sb-modal-head");
      head.appendChild(mk("h3", "sb-modal-title", "🥋 도장 기준 위치 설정"));
      var closeBtn = mk("button", "sb-btn sb-btn-ghost", "닫기 ✕");
      closeBtn.type = "button";
      closeBtn.style.height = "38px";
      closeBtn.addEventListener("click", function () { Core.audio.click(); backdrop.remove(); });
      head.appendChild(closeBtn);

      var body = mk("div", "sb-modal-body");
      var nameIn = mk("input", "sbe-input");
      nameIn.value = home.name || "아이퍼스트 태권도";
      nameIn.placeholder = "도장 이름";
      nameIn.style.width = "100%";

      var coordRow = mk("div", "sbe-btn-group");
      var latIn = mk("input", "sbe-input");
      latIn.type = "number";
      latIn.step = "0.000001";
      latIn.value = String(home.lat);
      latIn.style.width = "220px";
      var lngIn = mk("input", "sbe-input");
      lngIn.type = "number";
      lngIn.step = "0.000001";
      lngIn.value = String(home.lng);
      lngIn.style.width = "220px";
      coordRow.append(latIn, lngIn);

      var toolRow = mk("div", "sbe-btn-group");
      var gpsBtn = mk("button", "sb-btn sb-btn-success", "📍 현재 기기 GPS로 채우기");
      gpsBtn.type = "button";
      gpsBtn.addEventListener("click", function () {
        Core.audio.click();
        if (!navigator.geolocation) { Core.toast("이 기기는 GPS 위치 조회를 지원하지 않아요."); return; }
        Core.toast("현재 위치를 불러오는 중이에요…");
        navigator.geolocation.getCurrentPosition(
          function (pos) {
            latIn.value = pos.coords.latitude.toFixed(6);
            lngIn.value = pos.coords.longitude.toFixed(6);
            Core.toast("현재 GPS 좌표를 입력했어요. 저장 버튼을 눌러 주세요.");
          },
          function () { Core.toast("위치 권한을 확인해 주세요. 지도에서 직접 찍을 수도 있어요."); },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      });

      var pickBtn = mk("button", "sb-btn", "🗺️ 지도에서 직접 찍기");
      pickBtn.type = "button";
      pickBtn.addEventListener("click", function () {
        Core.audio.click();
        backdrop.remove();
        if (typeof onPickOnMap === "function") onPickOnMap();
      });
      toolRow.append(gpsBtn, pickBtn);

      var saveRow = mk("div", "sbe-btn-group");
      var saveBtn = mk("button", "sb-btn sb-btn-primary", "도장 위치 저장");
      saveBtn.type = "button";
      saveBtn.addEventListener("click", function () {
        Core.audio.click();
        apiFetch("/api/vehicles/home", {
          method: "POST",
          body: JSON.stringify({
            name: nameIn.value.trim() || "아이퍼스트 태권도",
            lat: Number(latIn.value),
            lng: Number(lngIn.value)
          })
        })
          .then(function (res) {
            if (res.home) home = res.home;
            Core.toast("도장 기준 위치를 저장했어요.");
            backdrop.remove();
            if (typeof onSaved === "function") onSaved();
          })
          .catch(function (err) { Core.toast(err.message); });
      });
      saveRow.appendChild(saveBtn);

      body.append(nameIn, coordRow, toolRow, saveRow);
      card.append(head, body);
      backdrop.appendChild(card);
      backdrop.addEventListener("click", function (ev) {
        if (ev.target === backdrop) { Core.audio.click(); backdrop.remove(); }
      });
      stageEl.appendChild(backdrop);
    }

    function connectVehicleSse(onUpdate) {
      if (typeof window.EventSource === "undefined") {
        apiFetch("/api/vehicles").then(function (d) {
          sseConnected = true;
          applySnapshot(d);
          onUpdate();
        }).catch(function () {
          sseConnected = false;
          onUpdate();
        });
        return function () {};
      }
      var es = new EventSource("/api/vehicles/stream");
      es.addEventListener("open", function () { sseConnected = true; onUpdate(); });
      es.addEventListener("message", function (ev) {
        sseConnected = true;
        try {
          var msg = JSON.parse(ev.data);
          if (msg.type === "vehicle-ping" && msg.vehicle) applyPing(msg.vehicle);
          else applySnapshot(msg);
          onUpdate(msg);
        } catch (_e) {}
      });
      es.addEventListener("error", function () { sseConnected = false; onUpdate(); });
      return function () {
        try { es.close(); } catch (_e) {}
      };
    }

    return {
      mountSetting: function (host, rerender, opts) {
        host.innerHTML = "";
        /* 차량추적은 [전체 차량 지도]/카드 [지도 추적]이 화면 전환이라
           하단 공통 [화면 전환] 버튼을 숨겨 중복을 없앤다. */
        if (opts && typeof opts.setFootVisible === "function") opts.setFootVisible(false);
        var alive = true;
        var closeSse = null;
        var tick5s = null;

        var c1 = mk("div", "sb-setting-card");
        var topbar = mk("div", "sbe-veh-topbar");
        var liveBadge = mk("div", "sbe-veh-live-badge");
        var dot = mk("span", "sbe-veh-dot" + (sseConnected ? "" : " is-offline"));
        var liveText = mk("span", "", "");
        liveBadge.append(dot, liveText);

        var topBtns = mk("div", "");
        topBtns.style.display = "flex";
        topBtns.style.gap = "8px";
        topBtns.style.flexWrap = "wrap";

        var openAllBtn = mk("button", "sb-btn sb-btn-success", "🗺️ 전체 차량 지도");
        openAllBtn.type = "button";
        openAllBtn.style.height = "40px";
        openAllBtn.addEventListener("click", function () {
          Core.audio.click();
          selectedLaunchId = vehicles[0] ? vehicles[0].id : null;
          selectedLaunchMode = "all";
          selectedPickHome = false;
          if (opts && typeof opts.launchNow === "function") opts.launchNow();
        });

        var homeBtn = mk("button", "sb-btn", "🥋 도장 위치 설정");
        homeBtn.type = "button";
        homeBtn.style.height = "40px";
        homeBtn.addEventListener("click", function () {
          Core.audio.click();
          openHomeModal(
            function () { if (alive) paintCards(); },
            function () {
              selectedLaunchId = vehicles[0] ? vehicles[0].id : null;
              selectedLaunchMode = "all";
              selectedPickHome = true;
              if (opts && typeof opts.launchNow === "function") opts.launchNow();
            }
          );
        });

        var addBtn = mk("button", "sb-btn sb-btn-primary", "+ 차량 추가");
        addBtn.type = "button";
        addBtn.style.height = "40px";
        addBtn.addEventListener("click", function () {
          Core.audio.click();
          openVehicleEditModal(null, function () { if (alive) paintCards(); });
        });

        topBtns.append(openAllBtn, homeBtn, addBtn);
        topbar.append(liveBadge, topBtns);

        var grid = mk("div", "sbe-veh-grid");
        var guide = mk("p", "sbe-hint", "");

        function paintCards() {
          if (!alive) return;
          var onlineCnt = vehicles.filter(function (v) {
            var k = classifyStatus(v).key;
            return k === "live" || k === "stopped";
          }).length;
          dot.className = "sbe-veh-dot" + (sseConnected ? "" : " is-offline");
          liveText.textContent = (sseConnected ? "실시간 수신 서버 연결됨" : "서버 연결 확인 중")
            + " · " + (persistence === "sheets" ? "구글 시트 저장" : "실시간 메모리")
            + " · 수신 " + onlineCnt + "/" + vehicles.length + "대";
          guide.textContent = "기준 도장: " + (home.name || "아이퍼스트 태권도") + (home.configured ? " (설정됨)" : " (기본값 · 도장 위치 설정 권장)");

          grid.innerHTML = "";
          if (!vehicles.length) {
            var em = mk("div", "sbe-hint", "등록된 차량이 없습니다. 우측 상단 [+ 차량 추가]를 눌러 차량을 등록해 주세요.");
            em.style.padding = "28px 0";
            grid.appendChild(em);
            return;
          }

          vehicles.forEach(function (v) {
            var stInfo = classifyStatus(v);
            var dist = v.live ? haversineMeters(v.live.lat, v.live.lng, home.lat, home.lng) : NaN;
            var eta = v.live ? formatEta(dist, v.live.speedKmh) : "신호 대기";
            var lowBat = v.live && v.live.battery != null && v.live.battery <= 20 && !v.live.charging;
            var batTxt = v.live && v.live.battery != null ? ((v.live.charging ? "⚡ " : "") + v.live.battery + "%" + (lowBat ? " (충전 필요)" : "")) : "—";

            var card = mk("div", "sbe-veh-card");
            card.style.setProperty("--v-accent", v.color || "#38bdf8");

            var top = mk("div", "sbe-veh-top");
            var nm = mk("div", "sbe-veh-name");
            nm.append(mk("span", "sbe-veh-color-dot"), document.createTextNode("🚌 " + (v.name || "차량")));
            top.append(nm, mk("span", "sbe-veh-status is-" + stInfo.key, stInfo.label));

            var memoTxt = (v.live && v.live.statusText)
              ? (v.live.statusText + (v.memo ? (" · " + v.memo) : ""))
              : (v.memo || "공기계 QR을 연결하면 실시간 위치가 표시됩니다.");
            var memo = mk("div", "sbe-veh-memo", memoTxt);

            var stats = mk("div", "sbe-veh-stats");
            function addStat(lbl, val, isAlert) {
              var box = mk("div", "sbe-veh-stat" + (isAlert ? " is-low-bat" : ""));
              box.append(mk("span", "", lbl), mk("strong", "", val));
              stats.appendChild(box);
            }
            addStat("현재 속도", v.live ? (v.live.speedKmh + " km/h") : "대기 중", false);
            addStat("도장까지", v.live ? (formatDistance(dist) + " · " + eta) : "—", false);
            addStat("공기계 배터리", batTxt, lowBat);
            addStat("마지막 수신", formatAge(v.live && v.live.updatedAt), false);

            var acts = mk("div", "sbe-veh-actions");
            var mapBtn = mk("button", "sb-btn sb-btn-primary", "🗺️ 지도 추적");
            mapBtn.type = "button";
            mapBtn.addEventListener("click", function () {
              Core.audio.click();
              selectedLaunchId = v.id;
              selectedLaunchMode = "single";
              selectedPickHome = false;
              if (opts && typeof opts.launchNow === "function") opts.launchNow();
            });

            var qrBtn = mk("button", "sb-btn sb-btn-success", "📱 공기계 QR");
            qrBtn.type = "button";
            qrBtn.addEventListener("click", function () {
              Core.audio.click();
              openVehicleQrModal(v, paintCards);
            });

            var editBtn = mk("button", "sb-btn", "✏ 수정");
            editBtn.type = "button";
            editBtn.addEventListener("click", function () {
              Core.audio.click();
              openVehicleEditModal(v, paintCards);
            });

            var delBtn = mk("button", "sb-btn sb-btn-danger", "삭제");
            delBtn.type = "button";
            delBtn.addEventListener("click", function () {
              if (!window.confirm("'" + v.name + "' 차량을 삭제할까요?\n연결된 공기계 QR 링크도 함께 해제돼요.")) return;
              Core.audio.click();
              apiFetch("/api/vehicles/" + encodeURIComponent(v.id), { method: "DELETE" })
                .then(function () {
                  vehicles = vehicles.filter(function (x) { return x.id !== v.id; });
                  Core.toast("'" + v.name + "' 차량을 삭제했어요.");
                  paintCards();
                })
                .catch(function (err) { Core.toast(err.message); });
            });

            acts.append(mapBtn, qrBtn, editBtn, delBtn);
            card.append(top, memo, stats, acts);
            grid.appendChild(card);
          });
        }

        c1.append(topbar, grid, guide);
        host.appendChild(c1);

        paintCards();
        apiFetch("/api/vehicles").then(function (d) {
          applySnapshot(d);
          paintCards();
        }).catch(function () {});
        closeSse = connectVehicleSse(paintCards);
        tick5s = window.setInterval(paintCards, 5000);

        return function () {
          alive = false;
          if (closeSse) closeSse();
          window.clearInterval(tick5s);
        };
      },

      mountBig: function (onExit) {
        var mapMode = selectedLaunchMode || "all";
        var activeVehicleId = selectedLaunchId || (vehicles[0] ? vehicles[0].id : null);
        var autoFollow = mapMode === "single";
        var pickingHome = !!selectedPickHome;
        selectedPickHome = false;

        var demoTimer = null;
        var demoVehicleId = null;
        var demoStep = 0;
        var closeSse = null;
        var tick5s = null;
        var mapInst = null;

        function stopDemo() {
          if (demoTimer) { window.clearInterval(demoTimer); demoTimer = null; }
          demoVehicleId = null;
        }

        var big = Core.openBigScreen({
          hasHud: false,
          isRunning: function () { return !!demoTimer; },
          onExit: onExit,
          onCleanup: function () {
            stopDemo();
            if (closeSse) closeSse();
            window.clearInterval(tick5s);
            if (mapInst) { mapInst.destroy(); mapInst = null; }
          }
        });
        big.stage.classList.add("sbe-map-big-stage");
        big.foot.classList.add("sbe-map-foot");

        // 상단 전용 HUD (차량 전환 + 텔레메트리)
        var topHud = mk("div", "sbe-map-topbar-hud");
        var switcherEl = mk("div", "sbe-map-switcher");
        var teleEl = mk("div", "sbe-map-telemetry");
        topHud.append(switcherEl, teleEl);
        big.el.appendChild(topHud);

        // 지도 컨테이너
        var mapWrap = mk("div", "sbe-veh-map-wrap");
        var mapCanvas = mk("div", "sbe-veh-map-wrap");
        mapCanvas.style.border = "0";
        mapCanvas.style.borderRadius = "0";

        var bannerEl = mk("div", "sbe-map-banner");
        bannerEl.style.display = "none";

        var zoomBox = mk("div", "sbe-veh-zoom");
        var zIn = mk("button", "", "+");
        zIn.type = "button";
        zIn.setAttribute("aria-label", "지도 확대");
        var zOut = mk("button", "", "−");
        zOut.type = "button";
        zOut.setAttribute("aria-label", "지도 축소");
        zoomBox.append(zIn, zOut);

        var scaleBar = mk("div", "sbe-map-scale");
        var scaleLine = mk("span", "sbe-map-scale-line");
        var scaleLbl = mk("span", "", "100m");
        var attrLbl = mk("span", "", "· 한글 지도 · © Google / OSM");
        attrLbl.style.opacity = "0.65";
        scaleBar.append(scaleLine, scaleLbl, attrLbl);

        mapWrap.append(mapCanvas, bannerEl, zoomBox, scaleBar);
        big.stage.appendChild(mapWrap);

        // 하단 1줄 컨트롤 버튼
        var followBtn = mk("button", "sb-btn", "🎯 자동 추적");
        followBtn.type = "button";
        var homeBtn = mk("button", "sb-btn", "🥋 도장 보기");
        homeBtn.type = "button";
        var layerBtn = mk("button", "sb-btn", "🗺️ 한글 지도");
        layerBtn.type = "button";
        var pickBtn = mk("button", "sb-btn", "📍 도장 찍기");
        pickBtn.type = "button";
        var clearBtn = mk("button", "sb-btn", "🧹 경로 지우기");
        clearBtn.type = "button";
        var demoBtn = mk("button", "sb-btn", "🚗 가상 주행");
        demoBtn.type = "button";
        var qrBtn = mk("button", "sb-btn sb-btn-primary", "📱 공기계 QR");
        qrBtn.type = "button";
        big.foot.append(followBtn, homeBtn, layerBtn, pickBtn, clearBtn, demoBtn, qrBtn);

        function fitAll() {
          if (!mapInst) return;
          var pts = [{ lat: home.lat, lng: home.lng }];
          vehicles.forEach(function (v) { if (v.live) pts.push({ lat: v.live.lat, lng: v.live.lng }); });
          mapInst.fitPoints(pts);
        }

        function startDemo(vid) {
          var target = getVehicle(vid);
          if (!target) return;
          stopDemo();
          demoVehicleId = target.id;
          demoStep = 0;
          var statuses = ["등원 운행 중", "등원 운행 중", "정차 승차 중", "하원 운행 중", "도장 복귀 중"];
          function sendTick() {
            if (demoVehicleId !== target.id) return;
            var fresh = getVehicle(target.id);
            if (!fresh) { stopDemo(); return; }
            var ang = (demoStep * 18) * (Math.PI / 180);
            var lat = home.lat + Math.sin(ang) * (0.0042 + 0.0014 * Math.sin(ang * 2));
            var lng = home.lng + Math.cos(ang) * (0.0052 + 0.0016 * Math.cos(ang * 2));
            var nAng = ((demoStep + 1) * 18) * (Math.PI / 180);
            var nLat = home.lat + Math.sin(nAng) * (0.0042 + 0.0014 * Math.sin(nAng * 2));
            var nLng = home.lng + Math.cos(nAng) * (0.0052 + 0.0016 * Math.cos(nAng * 2));
            var heading = (Math.round((Math.atan2(nLng - lng, nLat - lat) * 180) / Math.PI) + 360) % 360;
            var stopping = demoStep % 7 === 6;
            var speedMs = stopping ? 0 : (7.5 + (demoStep % 4) * 1.8);
            var statusText = statuses[Math.floor(demoStep / 4) % statuses.length];
            demoStep++;
            apiFetch("/api/vehicles/" + encodeURIComponent(fresh.id) + "/ping", {
              method: "POST",
              headers: { "X-Vehicle-Token": fresh.token },
              body: JSON.stringify({
                lat: lat, lng: lng, accuracy: 9, speed: speedMs, heading: heading,
                battery: Math.max(15, 86 - (demoStep % 20)), charging: false,
                statusText: statusText, source: "demo"
              })
            }).catch(function () {});
          }
          sendTick();
          demoTimer = window.setInterval(sendTick, 1600);
          Core.toast("'" + target.name + "' 실내 가상 주행 테스트를 시작했어요.");
          updateOverlay();
        }

        function updateControls() {
          followBtn.classList.toggle("is-active", autoFollow);
          followBtn.textContent = autoFollow ? "🎯 자동 추적 켬" : "🎯 내 차량 보기";
          layerBtn.textContent = "🗺️ " + ((TILE_LAYERS[layerKey] && TILE_LAYERS[layerKey].label) || "한글 지도");
          attrLbl.textContent = "· " + ((TILE_LAYERS[layerKey] && TILE_LAYERS[layerKey].label) || "한글 지도") + " · © Google / OSM";
          pickBtn.classList.toggle("is-active", pickingHome);
          pickBtn.textContent = pickingHome ? "📍 지도 클릭 대기…" : "📍 도장 찍기";
          mapWrap.classList.toggle("is-picking-home", pickingHome);
          var isDemoOn = Boolean(demoVehicleId && (mapMode === "all" || demoVehicleId === activeVehicleId));
          demoBtn.classList.toggle("sb-btn-success", isDemoOn);
          demoBtn.textContent = isDemoOn ? "⏹ 가상 주행 중지" : "🚗 가상 주행";
        }

        function updateOverlay() {
          if (!mapInst) return;
          if (activeVehicleId && !getVehicle(activeVehicleId)) {
            activeVehicleId = vehicles[0] ? vehicles[0].id : null;
          }

          // Switcher pills
          switcherEl.innerHTML = "";
          var allPill = mk("button", "sbe-map-pill" + (mapMode === "all" ? " is-active" : ""), "전체 (" + vehicles.length + ")");
          allPill.type = "button";
          allPill.addEventListener("click", function () {
            Core.audio.click();
            mapMode = "all";
            autoFollow = false;
            fitAll();
            updateOverlay();
          });
          switcherEl.appendChild(allPill);

          vehicles.forEach(function (v) {
            var stInfo = classifyStatus(v);
            var isAct = mapMode === "single" && activeVehicleId === v.id;
            var p = mk("button", "sbe-map-pill" + (isAct ? " is-active" : ""));
            p.type = "button";
            var d = mk("span", "sbe-veh-color-dot");
            d.style.background = isAct ? "#ffffff" : (v.color || "#38bdf8");
            d.style.width = "9px";
            d.style.height = "9px";
            d.style.boxShadow = "none";
            var txt = v.name + " · " + (stInfo.key === "live" ? (v.live.speedKmh + "km/h") : stInfo.label);
            p.append(d, document.createTextNode(txt));
            p.addEventListener("click", function () {
              Core.audio.click();
              mapMode = "single";
              activeVehicleId = v.id;
              autoFollow = true;
              if (v.live) mapInst.setView(v.live.lat, v.live.lng, Math.max(15, mapInst.getZoom()));
              else mapInst.setView(home.lat, home.lng, 16);
              updateOverlay();
            });
            switcherEl.appendChild(p);
          });

          // Telemetry chips
          teleEl.innerHTML = "";
          var active = mapMode === "single" ? getVehicle(activeVehicleId) : null;
          if (active) {
            var stA = classifyStatus(active);
            var dist = active.live ? haversineMeters(active.live.lat, active.live.lng, home.lat, home.lng) : NaN;
            var eta = active.live ? formatEta(dist, active.live.speedKmh) : "";
            var lowBat = active.live && active.live.battery != null && active.live.battery <= 20 && !active.live.charging;
            teleEl.appendChild(mk("span", "sbe-map-tele-chip", stA.label + (active.live && active.live.statusText ? (" · " + active.live.statusText) : "")));
            teleEl.appendChild(mk("span", "sbe-map-tele-chip", "속도 " + (active.live ? (active.live.speedKmh + "km/h") : "—")));
            teleEl.appendChild(mk("span", "sbe-map-tele-chip", "도장 " + (active.live ? (formatDistance(dist) + " (" + eta + ")") : "대기")));
            if (active.live && active.live.battery != null) {
              teleEl.appendChild(mk("span", "sbe-map-tele-chip" + (lowBat ? " is-alert" : ""), (active.live.charging ? "⚡ " : "🔋 ") + active.live.battery + "%"));
            }
            teleEl.appendChild(mk("span", "sbe-map-tele-chip", formatAge(active.live && active.live.updatedAt)));
          } else {
            var onCnt = vehicles.filter(function (v) {
              var k = classifyStatus(v).key;
              return k === "live" || k === "stopped";
            }).length;
            teleEl.appendChild(mk("span", "sbe-map-tele-chip", "수신 " + onCnt + " / " + vehicles.length + "대"));
          }

          // Banner
          if (pickingHome) {
            bannerEl.style.display = "block";
            bannerEl.textContent = "📍 지도에서 아이퍼스트 태권도장 위치를 클릭해 기준 핀을 지정하세요.";
          } else if (active && !active.live) {
            bannerEl.style.display = "block";
            bannerEl.textContent = "📡 '" + active.name + "' GPS 대기 중 — [공기계 QR] 연결 또는 [가상 주행]으로 테스트하세요.";
          } else if (active && active.live && active.live.source === "demo") {
            bannerEl.style.display = "block";
            bannerEl.textContent = "🚗 실내 가상 주행 테스트 중 — 실제 공기계 GPS를 켜면 실제 위치가 바로 반영됩니다.";
          } else {
            bannerEl.style.display = "none";
          }

          var visibleVs = (mapMode === "single" && active) ? [active] : vehicles;
          mapInst.setData(visibleVs, home, mapMode === "single" ? activeVehicleId : null);
          updateControls();
        }

        var initTarget = getVehicle(activeVehicleId);
        mapInst = createInteractiveMap(mapCanvas, {
          lat: (initTarget && initTarget.live && initTarget.live.lat) || home.lat,
          lng: (initTarget && initTarget.live && initTarget.live.lng) || home.lng,
          zoom: 16,
          layerKey: layerKey,
          onUserPan: function () {
            if (autoFollow) {
              autoFollow = false;
              updateControls();
            }
          },
          onMapClick: function (coords) {
            if (!pickingHome) return;
            pickingHome = false;
            apiFetch("/api/vehicles/home", {
              method: "POST",
              body: JSON.stringify({ lat: coords.lat, lng: coords.lng, name: home.name || "아이퍼스트 태권도" })
            })
              .then(function (res) {
                if (res.home) home = res.home;
                Core.toast("찍은 위치로 도장 기준 핀을 저장했어요.");
                updateOverlay();
              })
              .catch(function (err) {
                Core.toast(err.message);
                updateOverlay();
              });
          },
          onSelectVehicle: function (vid) {
            mapMode = "single";
            activeVehicleId = vid;
            autoFollow = true;
            var v = getVehicle(vid);
            if (v && v.live) mapInst.setView(v.live.lat, v.live.lng, Math.max(15, mapInst.getZoom()));
            updateOverlay();
          },
          onScaleChange: function (lbl, px) {
            scaleLine.style.width = px + "px";
            scaleLbl.textContent = lbl;
          }
        });

        zIn.addEventListener("click", function () {
          Core.audio.click();
          var c = mapInst.getCenter();
          mapInst.setView(c.lat, c.lng, mapInst.getZoom() + 1);
        });
        zOut.addEventListener("click", function () {
          Core.audio.click();
          var c = mapInst.getCenter();
          mapInst.setView(c.lat, c.lng, mapInst.getZoom() - 1);
        });
        followBtn.addEventListener("click", function () {
          Core.audio.click();
          autoFollow = !autoFollow;
          if (autoFollow) {
            if (mapMode === "all") fitAll();
            else {
              var v = getVehicle(activeVehicleId);
              if (v && v.live) mapInst.setView(v.live.lat, v.live.lng, Math.max(15, mapInst.getZoom()));
            }
          }
          updateControls();
        });
        homeBtn.addEventListener("click", function () {
          Core.audio.click();
          autoFollow = false;
          mapInst.setView(home.lat, home.lng, 16);
          updateControls();
        });
        layerBtn.addEventListener("click", function () {
          Core.audio.click();
          var keys = Object.keys(TILE_LAYERS);
          layerKey = keys[(keys.indexOf(layerKey) + 1) % keys.length];
          mapInst.setLayer(layerKey);
          updateControls();
        });
        pickBtn.addEventListener("click", function () {
          Core.audio.click();
          pickingHome = !pickingHome;
          updateOverlay();
        });
        clearBtn.addEventListener("click", function () {
          var v = getVehicle(activeVehicleId) || vehicles[0];
          if (!v) return;
          Core.audio.click();
          apiFetch("/api/vehicles/" + encodeURIComponent(v.id) + "/clear-trail", { method: "POST", body: "{}" })
            .then(function () {
              v.trail = [];
              Core.toast("'" + v.name + "' 이동 경로를 지웠어요.");
              updateOverlay();
            })
            .catch(function (err) { Core.toast(err.message); });
        });
        demoBtn.addEventListener("click", function () {
          var tid = activeVehicleId || (vehicles[0] && vehicles[0].id);
          if (!tid) { Core.toast("먼저 차량을 1대 이상 등록해 주세요."); return; }
          Core.audio.click();
          if (demoVehicleId === tid) {
            stopDemo();
            Core.toast("가상 주행 테스트를 중지했어요.");
            updateOverlay();
          } else {
            mapMode = "single";
            activeVehicleId = tid;
            autoFollow = true;
            startDemo(tid);
          }
        });
        qrBtn.addEventListener("click", function () {
          var v = getVehicle(activeVehicleId) || vehicles[0];
          if (!v) { Core.toast("먼저 차량을 등록해 주세요."); return; }
          Core.audio.click();
          openVehicleQrModal(v, updateOverlay);
        });

        closeSse = connectVehicleSse(function (msg) {
          if (msg && msg.type === "vehicle-ping" && msg.vehicle && autoFollow && mapMode === "single" && activeVehicleId === msg.vehicle.id && msg.vehicle.live) {
            mapInst.setView(msg.vehicle.live.lat, msg.vehicle.live.lng);
          }
          updateOverlay();
        });
        tick5s = window.setInterval(updateOverlay, 5000);

        window.requestAnimationFrame(function () {
          if (mapMode === "all") fitAll();
          updateOverlay();
        });
      }
    };
  }

  /* ==========================================================================
   * 8. 와이파이 QR (4종 QR 폴백 + 큰화면 비밀번호 토글)
   * ======================================================================== */
  function buildWifi() {
    var st = readStore(KEYS.wifi, { ssid: "", password: "", security: "WPA", showPw: false });
    /* 비밀번호 표시는 저장하지 않는다: 큰화면을 열 때마다 기본 숨김 */
    if (st.showPw) { st.showPw = false; writeStore(KEYS.wifi, st); }
    if (!st.legacyMigrated) {
      var legacyWifi = readLegacy("dojang_elem_wifi_qr_v1");
      if (legacyWifi && typeof legacyWifi === "object") {
        st.ssid = String(legacyWifi.ssid || "");
        st.password = String(legacyWifi.password || "");
        st.security = ["WPA", "WEP", "nopass"].indexOf(legacyWifi.security) !== -1 ? legacyWifi.security : "WPA";
      } else if (st.ssid === "iFirst_Dojang" && !st.password) {
        st.ssid = "";
      }
      st.showPw = false;
      st.legacyMigrated = true;
      writeStore(KEYS.wifi, st);
    }

    function wifiPayload() {
      var escW = function (s) { return String(s || "").replace(/([\\;,:"])/g, "\\$1"); };
      return "WIFI:T:" + (st.security || "WPA") + ";S:" + escW(st.ssid) + ";P:" + escW(st.password) + ";;";
    }

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";

        var c1 = mk("div", "sb-setting-card");
        c1.appendChild(mk("h3", "sb-setting-card-title", "초등관 와이파이 정보"));

        var r1 = mk("div", "sbe-btn-group");
        var ssidIn = mk("input", "sbe-input");
        ssidIn.value = st.ssid;
        ssidIn.placeholder = "와이파이 이름 (SSID)";
        ssidIn.style.width = "280px";
        ssidIn.addEventListener("input", function () {
          st.ssid = ssidIn.value;
          writeStore(KEYS.wifi, st);
        });

        var pwIn = mk("input", "sbe-input");
        pwIn.type = "password";
        pwIn.autocomplete = "off";
        pwIn.value = st.password;
        pwIn.placeholder = "비밀번호";
        pwIn.style.width = "260px";
        pwIn.addEventListener("input", function () {
          st.password = pwIn.value;
          writeStore(KEYS.wifi, st);
        });

        r1.append(ssidIn, pwIn);

        var r2 = mk("div", "sbe-btn-group");
        [["WPA", "WPA/WPA2"], ["WEP", "WEP"], ["nopass", "비밀번호 없음"]].forEach(function (opt) {
          var b = mk("button", "sb-btn sbe-mode-btn" + (st.security === opt[0] ? " is-active" : ""), opt[1]);
          b.type = "button";
          b.addEventListener("click", function () {
            Core.audio.click();
            st.security = opt[0];
            writeStore(KEYS.wifi, st);
            rerender();
          });
          r2.appendChild(b);
        });

        c1.append(r1, r2);
        host.appendChild(c1);
        return null;
      },

      mountBig: function (onExit) {
        var showPwNow = false; /* 열 때마다 기본 숨김, 저장하지 않음 */
        var big = Core.openBigScreen({ onExit: onExit });
        var wrap = mk("div", "sbe-wifi-big");
        var qrCard = mk("div", "sbe-wifi-qr-card");
        renderQrInto(qrCard, wifiPayload(), 340);

        var ssidEl = mk("div", "sbe-wifi-ssid", "📶 " + (st.ssid || "와이파이"));
        var pwEl = mk("div", "sbe-wifi-pw", "");

        var togglePwBtn = mk("button", "sb-btn", "");
        togglePwBtn.type = "button";

        function syncPw() {
          var canShow = st.security !== "nopass" && !!st.password;
          pwEl.textContent = (canShow && showPwNow)
            ? ("비밀번호: " + st.password)
            : "카메라로 QR을 스캔해 바로 접속하세요";
          togglePwBtn.style.display = canShow ? "inline-flex" : "none";
          togglePwBtn.textContent = showPwNow ? "🙈 비밀번호 숨기기" : "👁️ 비밀번호 보이기";
          togglePwBtn.classList.toggle("is-active", !showPwNow);
        }
        syncPw();

        togglePwBtn.addEventListener("click", function () {
          Core.audio.click();
          showPwNow = !showPwNow;
          syncPw();
        });

        wrap.append(qrCard, ssidEl, pwEl);
        big.stage.appendChild(wrap);
        big.foot.appendChild(togglePwBtn);
      }
    };
  }

  var tools = {
    timer: buildTimer(),
    stopwatch: buildStopwatch(),
    dice: buildDice(),
    draw: buildDraw(),
    reaction: buildReaction(),
    bomb: buildBomb(),
    vehicle: buildVehicle(),
    wifi: buildWifi()
  };

  Core.registerModule("equipment", {
    mountSetting: function (host, opts) {
      var tool = tools[opts.toolId] || tools.timer;
      var cleanup = null;
      function renderSelf() {
        if (typeof cleanup === "function") cleanup();
        cleanup = tool.mountSetting(host, renderSelf, opts);
      }
      renderSelf();
      return function () {
        if (typeof cleanup === "function") cleanup();
      };
    },
    mountBig: function (opts) {
      var tool = tools[opts.toolId] || tools.timer;
      tool.mountBig(opts.onExitToSetting);
    }
  });
})();
