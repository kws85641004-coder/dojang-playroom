/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 장비실 8종 모듈 (sb-equip.js)
 * 기준: RULES.md (v85 / 20261216-sb4)
 * ========================================================================== */
(function () {
  "use strict";

  var KEYS = {
    timer: "ifirst_sb_eq_timer_v1",
    sw: "ifirst_sb_eq_sw_v1",
    dice: "ifirst_sb_eq_dice_v1",
    draw: "ifirst_sb_eq_draw_v1",
    reaction: "ifirst_sb_eq_reaction_v1",
    bomb: "ifirst_sb_eq_bomb_v1",
    wifi: "ifirst_sb_eq_wifi_v1"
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
    try {
      window.localStorage.setItem(key, JSON.stringify(obj));
    } catch (_e) {
      // ignore
    }
  }

  function esc(v) {
    return String(v == null ? "" : v).replace(/[\x26\x3C\x3E\x22\x27]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function formatMMSS(totalSec) {
    var clamped = Math.max(0, Math.ceil(totalSec));
    var m = Math.floor(clamped / 60);
    var s = clamped % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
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

  function randomInt(min, max) {
    var span = max - min + 1;
    if (window.crypto && window.crypto.getRandomValues) {
      var buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return min + (buf[0] % span);
    }
    return min + Math.floor(Math.random() * span);
  }

  function shuffleArray(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = randomInt(0, i);
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  var DEFAULT_DICE_SINGLE = {
    1: "팔벌려뛰기 15회",
    2: "스쿼트 10회",
    3: "버피 테스트 5회",
    4: "앞차기 10회",
    5: "제자리 높이뛰기 10회",
    6: "플랭크 20초"
  };

  var DEFAULT_DICE_DOUBLE = {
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

  var DEFAULT_REACTION_MOVES = [
    "앞차기",
    "돌려차기",
    "제자리 점프",
    "앉았다 일어나기",
    "만세",
    "버피",
    "왼손 들기",
    "오른손 들기"
  ];

  var cfg = {
    timer: readStore(KEYS.timer, { mode: "work", seconds: 10, countdownBeep: true }),
    sw: readStore(KEYS.sw, { decimals: false, tenSecBeep: false, laps: [] }),
    dice: readStore(KEYS.dice, {
      count: 1,
      single: Object.assign({}, DEFAULT_DICE_SINGLE),
      double: Object.assign({}, DEFAULT_DICE_DOUBLE)
    }),
    draw: readStore(KEYS.draw, {
      mode: "one",
      teamCount: 2,
      removePicked: false,
      rosterText: "김민준\n이서연\n박도윤\n최지우\n정하준\n강서윤\n조예준\n윤하은"
    }),
    reaction: readStore(KEYS.reaction, {
      durationSec: 60,
      intervalSec: 3,
      moves: DEFAULT_REACTION_MOVES.slice()
    }),
    bomb: readStore(KEYS.bomb, {
      minSec: 8,
      maxSec: 35,
      tickSound: true
    }),
    wifi: readStore(KEYS.wifi, {
      ssid: "iFirst_Taekwondo",
      password: "",
      auth: "WPA"
    })
  };

  function createExitGuard() {
    var armedUntil = 0;
    return {
      isArmed: function () {
        return Date.now() < armedUntil;
      },
      arm: function (onExpire) {
        armedUntil = Date.now() + 2500;
        window.setTimeout(function () {
          if (Date.now() >= armedUntil && typeof onExpire === "function") {
            onExpire();
          }
        }, 2600);
      },
      reset: function () {
        armedUntil = 0;
      }
    };
  }

  /* 1. 수업 타이머 */
  function buildTimer() {
    var PRESETS = [
      { label: "10초", sec: 10 },
      { label: "30초", sec: 30 },
      { label: "1분", sec: 60 },
      { label: "2분", sec: 120 },
      { label: "3분", sec: 180 },
      { label: "5분", sec: 300 }
    ];

    return {
      mountSetting: function (host, rerender) {
        var curMin = Math.floor(cfg.timer.seconds / 60);
        var curSec = cfg.timer.seconds % 60;
        var presetHtml = PRESETS.map(function (p) {
          var active = cfg.timer.seconds === p.sec ? "sb-btn--active" : "";
          return '<button type="button" class="sb-btn sbe-chip-btn ' + active + '" data-t-preset="' + p.sec + '">' + p.label + "</button>";
        }).join("");

        host.innerHTML =
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">설정된 시간</h3>' +
          '  <div class="sbe-timer-preview">' +
          '    <span class="sbe-timer-digits">' + formatMMSS(cfg.timer.seconds) + '</span>' +
          '    <div class="sbe-timer-direct">' +
          '      <input type="number" class="sbe-input sbe-timer-num" id="sbeTMin" min="0" max="60" value="' + curMin + '" aria-label="분">' +
          '      <span class="sbe-timer-unit">분</span>' +
          '      <input type="number" class="sbe-input sbe-timer-num" id="sbeTSec" min="0" max="59" value="' + curSec + '" aria-label="초">' +
          '      <span class="sbe-timer-unit">초</span>' +
          '      <button type="button" class="sb-btn sb-btn--accent" data-t-apply>적용</button>' +
          '    </div>' +
          '  </div>' +
          '  <div class="sbe-btn-group">' +
          '    <button type="button" class="sb-btn sbe-chip-btn" data-t-step="-60">− 1분</button>' +
          '    <button type="button" class="sb-btn sbe-chip-btn" data-t-step="-10">− 10초</button>' +
          '    <button type="button" class="sb-btn sbe-chip-btn" data-t-step="10">+ 10초</button>' +
          '    <button type="button" class="sb-btn sbe-chip-btn" data-t-step="60">+ 1분</button>' +
          '  </div>' +
          '</div>' +
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">빠른 시간 선택</h3>' +
          '  <div class="sbe-btn-group">' + presetHtml + '</div>' +
          '</div>' +
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">수업 모드 및 알림</h3>' +
          '  <div class="sbe-btn-group">' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (cfg.timer.mode === "work" ? "sb-btn--accent" : "") + '" data-t-mode="work">🔥 운동 타이머</button>' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (cfg.timer.mode === "rest" ? "sb-btn--accent" : "") + '" data-t-mode="rest">💧 휴식 타이머</button>' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (cfg.timer.countdownBeep ? "sb-btn--active" : "") + '" data-t-beep>' +
               (cfg.timer.countdownBeep ? "🔔 3초 카운트음 켜짐" : "🔕 3초 카운트음 꺼짐") +
          '    </button>' +
          '  </div>' +
          '</div>';

        var onClick = function (ev) {
          var preset = ev.target.closest("[data-t-preset]");
          if (preset) {
            window.SB_Core.audio.playClick();
            cfg.timer.seconds = Number(preset.getAttribute("data-t-preset")) || 10;
            writeStore(KEYS.timer, cfg.timer);
            rerender();
            return;
          }
          var step = ev.target.closest("[data-t-step]");
          if (step) {
            window.SB_Core.audio.playClick();
            var d = Number(step.getAttribute("data-t-step")) || 0;
            cfg.timer.seconds = Math.max(5, Math.min(3600, cfg.timer.seconds + d));
            writeStore(KEYS.timer, cfg.timer);
            rerender();
            return;
          }
          if (ev.target.closest("[data-t-apply]")) {
            window.SB_Core.audio.playClick();
            var m = Math.max(0, Math.min(60, parseInt(host.querySelector("#sbeTMin").value, 10) || 0));
            var s = Math.max(0, Math.min(59, parseInt(host.querySelector("#sbeTSec").value, 10) || 0));
            cfg.timer.seconds = Math.max(5, Math.min(3600, m * 60 + s));
            writeStore(KEYS.timer, cfg.timer);
            rerender();
            return;
          }
          var modeBtn = ev.target.closest("[data-t-mode]");
          if (modeBtn) {
            window.SB_Core.audio.playClick();
            cfg.timer.mode = modeBtn.getAttribute("data-t-mode") === "rest" ? "rest" : "work";
            writeStore(KEYS.timer, cfg.timer);
            rerender();
            return;
          }
          if (ev.target.closest("[data-t-beep]")) {
            window.SB_Core.audio.playClick();
            cfg.timer.countdownBeep = !cfg.timer.countdownBeep;
            writeStore(KEYS.timer, cfg.timer);
            rerender();
          }
        };
        host.addEventListener("click", onClick);
        return function () { host.removeEventListener("click", onClick); };
      },

      mountBig: function (stage, onExitToSetting) {
        var running = false;
        var remainingMs = cfg.timer.seconds * 1000;
        var endAt = 0;
        var lastWholeSec = cfg.timer.seconds;
        var rafId = 0;
        var finished = false;
        var exitGuard = createExitGuard();

        function stopLoop() {
          if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
          running = false;
        }

        function resetStandby() {
          stopLoop();
          remainingMs = cfg.timer.seconds * 1000;
          lastWholeSec = cfg.timer.seconds;
          finished = false;
          exitGuard.reset();
        }

        function colorClass() {
          var sec = Math.ceil(remainingMs / 1000);
          if (running && sec <= 3) return "is-timer-urgent";
          if (running && sec <= 10) return "is-timer-warn";
          return cfg.timer.mode === "rest" ? "is-timer-rest" : "is-timer-work";
        }

        function fit(force) {
          var box = stage.querySelector("#sbeTimerBox");
          var el = stage.querySelector("#sbeTimerVal");
          if (box && el) {
            window.SB_Core.fitTextInBox(el, box, { numericOnly: true, singleLine: true, minSize: 64, force: !!force });
          }
          if (finished) {
            var rBox = stage.querySelector("#sbeResBox");
            var rTxt = stage.querySelector("#sbeResTxt");
            if (rBox && rTxt) {
              window.SB_Core.fitTextInBox(rTxt, rBox, { numericOnly: false, singleLine: false, minSize: 48, force: !!force });
            }
          }
        }

        function paint() {
          var exitArmed = exitGuard.isArmed();
          var resHtml = finished
            ? '<div class="sb-result-overlay" role="dialog" aria-modal="true">' +
              '  <div class="sb-result-body">' +
              '    <div class="sb-result-title-box" id="sbeResBox">' +
              '      <span class="sb-result-title-text" id="sbeResTxt">시간 종료!</span>' +
              '    </div>' +
              '  </div>' +
              '  <div class="sb-result-actions">' +
              '    <button type="button" class="sb-btn sb-btn--primary" data-tb="again">다시</button>' +
              '    <button type="button" class="sb-btn" data-tb="exit">나가기</button>' +
              '  </div>' +
              '</div>'
            : "";

          stage.innerHTML =
            '<div class="sb-big-shell">' +
            '  <button type="button" class="sb-big-exit ' + (exitArmed ? "sb-btn--confirm" : "") + '" data-tb="top-exit">' +
                 (exitArmed ? "한 번 더 누르면 나가기" : "나가기") +
            '  </button>' +
            '  <div class="sb-big-stage" id="sbeTimerBox">' +
            '    <span class="sb-big-display is-numeric ' + colorClass() + '" id="sbeTimerVal">' + formatMMSS(remainingMs / 1000) + '</span>' +
            '  </div>' +
            '  <div class="sb-big-controls">' +
            '    <button type="button" class="sb-btn ' + (running ? "sb-btn--danger" : "sb-btn--primary") + '" data-tb="toggle">' + (running ? "일시정지" : "시작") + '</button>' +
            '    <button type="button" class="sb-btn" data-tb="reset">리셋</button>' +
            '  </div>' +
               resHtml +
            '</div>';

          window.requestAnimationFrame(function () { fit(true); });
        }

        function tick() {
          if (!running) return;
          remainingMs = Math.max(0, endAt - performance.now());
          var wholeSec = Math.ceil(remainingMs / 1000);
          if (wholeSec !== lastWholeSec) {
            lastWholeSec = wholeSec;
            var el = stage.querySelector("#sbeTimerVal");
            if (el) {
              el.textContent = formatMMSS(wholeSec);
              el.className = "sb-big-display is-numeric " + colorClass();
              fit(false);
            }
            if (cfg.timer.countdownBeep && wholeSec > 0 && wholeSec <= 3) {
              window.SB_Core.audio.playCountdown(wholeSec);
            }
          }
          if (remainingMs <= 0) {
            stopLoop();
            remainingMs = 0;
            finished = true;
            window.SB_Core.audio.playFinish();
            paint();
            return;
          }
          rafId = window.requestAnimationFrame(tick);
        }

        var onClick = function (ev) {
          var b = ev.target.closest("[data-tb]");
          if (!b) return;
          var act = b.getAttribute("data-tb");
          if (act === "top-exit") {
            if (running && !exitGuard.isArmed()) {
              window.SB_Core.audio.playClick();
              exitGuard.arm(function () { if (running) paint(); });
              paint();
              return;
            }
            window.SB_Core.audio.playClick();
            resetStandby();
            onExitToSetting();
            return;
          }
          if (act === "toggle") {
            if (finished) return;
            if (running) {
              stopLoop();
              window.SB_Core.audio.playClick();
              paint();
              return;
            }
            if (remainingMs <= 0) remainingMs = cfg.timer.seconds * 1000;
            running = true;
            endAt = performance.now() + remainingMs;
            lastWholeSec = Math.ceil(remainingMs / 1000);
            window.SB_Core.audio.playStart();
            paint();
            rafId = window.requestAnimationFrame(tick);
            return;
          }
          if (act === "reset" || act === "again") {
            window.SB_Core.audio.playClick();
            resetStandby();
            paint();
            return;
          }
          if (act === "exit") {
            window.SB_Core.audio.playClick();
            resetStandby();
            onExitToSetting();
          }
        };

        stage.addEventListener("click", onClick);
        paint();
        return function () {
          stopLoop();
          stage.removeEventListener("click", onClick);
        };
      }
    };
  }

  /* 2. 스톱워치 */
  function buildStopwatch() {
    return {
      mountSetting: function (host, rerender) {
        var laps = Array.isArray(cfg.sw.laps) ? cfg.sw.laps : [];
        var lapsHtml = laps.length
          ? '<div class="sbe-lap-list">' +
            laps
              .map(function (ms, idx) {
                return (
                  '<div class="sbe-lap-row">' +
                  '  <span class="sbe-lap-rank">' + (idx + 1) + '등 도착</span>' +
                  '  <span>' + formatElapsed(ms, cfg.sw.decimals) + '</span>' +
                  '</div>'
                );
              })
              .join("") +
            '</div>'
          : '<span style="color:#a6b2cc;font-weight:700;">큰화면에서 [기록] 버튼을 누르면 도착 순서대로 자동 저장됩니다.</span>';

        host.innerHTML =
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">표시 형식 및 알림</h3>' +
          '  <div class="sbe-btn-group">' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (!cfg.sw.decimals ? "sb-btn--accent" : "") + '" data-sw-dec="0">분:초 (00:00)</button>' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (cfg.sw.decimals ? "sb-btn--accent" : "") + '" data-sw-dec="1">소수점 (00:00.00)</button>' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (cfg.sw.tenSecBeep ? "sb-btn--active" : "") + '" data-sw-beep>' +
               (cfg.sw.tenSecBeep ? "🔔 10초마다 알림 켜짐" : "🔕 10초마다 알림 꺼짐") +
          '    </button>' +
          '  </div>' +
          '</div>' +
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">저장된 도착 기록 (' + laps.length + '건)</h3>' +
             lapsHtml +
          (laps.length
            ? '<div class="sbe-btn-group"><button type="button" class="sb-btn sb-btn--danger" data-sw-clear>기록 전체 비우기</button></div>'
            : "") +
          '</div>';

        var onClick = function (ev) {
          var decBtn = ev.target.closest("[data-sw-dec]");
          if (decBtn) {
            window.SB_Core.audio.playClick();
            cfg.sw.decimals = decBtn.getAttribute("data-sw-dec") === "1";
            writeStore(KEYS.sw, cfg.sw);
            rerender();
            return;
          }
          if (ev.target.closest("[data-sw-beep]")) {
            window.SB_Core.audio.playClick();
            cfg.sw.tenSecBeep = !cfg.sw.tenSecBeep;
            writeStore(KEYS.sw, cfg.sw);
            rerender();
            return;
          }
          if (ev.target.closest("[data-sw-clear]")) {
            window.SB_Core.audio.playClick();
            cfg.sw.laps = [];
            writeStore(KEYS.sw, cfg.sw);
            rerender();
          }
        };
        host.addEventListener("click", onClick);
        return function () { host.removeEventListener("click", onClick); };
      },

      mountBig: function (stage, onExitToSetting) {
        var running = false;
        var elapsedMs = 0;
        var startAt = 0;
        var lastTenMark = 0;
        var lastRenderBucket = -1;
        var rafId = 0;
        var exitGuard = createExitGuard();

        function stopLoop() {
          if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
          running = false;
        }

        function fit(force) {
          var box = stage.querySelector("#sbeSwBox");
          var el = stage.querySelector("#sbeSwVal");
          if (box && el) {
            window.SB_Core.fitTextInBox(el, box, { numericOnly: true, singleLine: true, minSize: 64, force: !!force });
          }
        }

        function paint() {
          var exitArmed = exitGuard.isArmed();
          var laps = Array.isArray(cfg.sw.laps) ? cfg.sw.laps : [];
          var recentLaps = laps.slice(-4);
          var lapStrip = recentLaps.length
            ? '<div class="sbe-big-lap-strip">' +
              recentLaps
                .map(function (ms, idx) {
                  var rank = laps.length - recentLaps.length + idx + 1;
                  return '<span class="sbe-big-lap-pill">' + rank + "등 " + formatElapsed(ms, cfg.sw.decimals) + "</span>";
                })
                .join("") +
              '</div>'
            : "";

          stage.innerHTML =
            '<div class="sb-big-shell">' +
            '  <button type="button" class="sb-big-exit ' + (exitArmed ? "sb-btn--confirm" : "") + '" data-swb="top-exit">' +
                 (exitArmed ? "한 번 더 누르면 나가기" : "나가기") +
            '  </button>' +
            '  <div class="sb-big-stage" id="sbeSwBox">' +
            '    <span class="sb-big-display is-numeric" id="sbeSwVal">' + formatElapsed(elapsedMs, cfg.sw.decimals) + '</span>' +
                 lapStrip +
            '  </div>' +
            '  <div class="sb-big-controls">' +
            '    <button type="button" class="sb-btn ' + (running ? "sb-btn--danger" : "sb-btn--primary") + '" data-swb="toggle">' + (running ? "일시정지" : "시작") + '</button>' +
            '    <button type="button" class="sb-btn sb-btn--accent" data-swb="lap">기록</button>' +
            '    <button type="button" class="sb-btn" data-swb="reset">리셋</button>' +
            '  </div>' +
            '</div>';

          window.requestAnimationFrame(function () { fit(true); });
        }

        function tick() {
          if (!running) return;
          elapsedMs = performance.now() - startAt;
          var tenBucket = Math.floor(elapsedMs / 10000);
          if (cfg.sw.tenSecBeep && tenBucket > lastTenMark) {
            lastTenMark = tenBucket;
            window.SB_Core.audio.playTick();
          }
          var bucket = cfg.sw.decimals ? Math.floor(elapsedMs / 30) : Math.floor(elapsedMs / 250);
          if (bucket !== lastRenderBucket) {
            lastRenderBucket = bucket;
            var el = stage.querySelector("#sbeSwVal");
            if (el) {
              el.textContent = formatElapsed(elapsedMs, cfg.sw.decimals);
              fit(false);
            }
          }
          rafId = window.requestAnimationFrame(tick);
        }

        var onClick = function (ev) {
          var b = ev.target.closest("[data-swb]");
          if (!b) return;
          var act = b.getAttribute("data-swb");
          if (act === "top-exit") {
            if (running && !exitGuard.isArmed()) {
              window.SB_Core.audio.playClick();
              exitGuard.arm(function () { if (running) paint(); });
              paint();
              return;
            }
            window.SB_Core.audio.playClick();
            stopLoop();
            onExitToSetting();
            return;
          }
          if (act === "toggle") {
            if (running) {
              elapsedMs = performance.now() - startAt;
              stopLoop();
              window.SB_Core.audio.playClick();
              paint();
              return;
            }
            running = true;
            startAt = performance.now() - elapsedMs;
            lastTenMark = Math.floor(elapsedMs / 10000);
            lastRenderBucket = -1;
            window.SB_Core.audio.playStart();
            paint();
            rafId = window.requestAnimationFrame(tick);
            return;
          }
          if (act === "lap") {
            var cur = running ? performance.now() - startAt : elapsedMs;
            if (cur <= 0) return;
            window.SB_Core.audio.playTick();
            cfg.sw.laps.push(Math.floor(cur));
            writeStore(KEYS.sw, cfg.sw);
            paint();
            return;
          }
          if (act === "reset") {
            window.SB_Core.audio.playClick();
            stopLoop();
            elapsedMs = 0;
            lastTenMark = 0;
            exitGuard.reset();
            cfg.sw.laps = [];
            writeStore(KEYS.sw, cfg.sw);
            paint();
          }
        };

        stage.addEventListener("click", onClick);
        paint();
        return function () {
          stopLoop();
          stage.removeEventListener("click", onClick);
        };
      }
    };
  }

  /* 3. 운동 주사위 */
  function buildDice() {
    var PIP_MAP = {
      1: [5],
      2: [1, 9],
      3: [1, 5, 9],
      4: [1, 3, 7, 9],
      5: [1, 3, 5, 7, 9],
      6: [1, 3, 4, 6, 7, 9]
    };

    function renderDieFace(faceValue, isSecond) {
      var cls = "sbe-die-box" + (isSecond ? " is-second" : "");
      if (!faceValue) {
        return '<div class="' + cls + '"><span class="sbe-die-qmark">?</span></div>';
      }
      var active = PIP_MAP[faceValue] || [5];
      var cells = "";
      for (var pos = 1; pos <= 9; pos++) {
        if (active.indexOf(pos) >= 0) {
          var aceCls = faceValue === 1 && pos === 5 ? " is-ace" : "";
          cells += '<span class="sbe-die-pip' + aceCls + '"></span>';
        } else {
          cells += "<span></span>";
        }
      }
      return '<div class="' + cls + '">' + cells + "</div>";
    }

    return {
      mountSetting: function (host, rerender) {
        var isTwo = cfg.dice.count === 2;
        var minSum = isTwo ? 2 : 1;
        var maxSum = isTwo ? 12 : 6;
        var table = isTwo ? cfg.dice.double : cfg.dice.single;

        var itemsHtml = "";
        for (var n = minSum; n <= maxSum; n++) {
          itemsHtml +=
            '<div class="sbe-dice-item">' +
            '  <span class="sbe-dice-num">' + n + '</span>' +
            '  <input type="text" class="sbe-input" data-dice-val="' + n + '" value="' + esc(table[n] || "") + '" placeholder="운동 내용">' +
            '</div>';
        }

        host.innerHTML =
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">주사위 개수</h3>' +
          '  <div class="sbe-btn-group">' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (!isTwo ? "sb-btn--accent" : "") + '" data-dice-cnt="1">🎲 주사위 1개 (1~6)</button>' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (isTwo ? "sb-btn--accent" : "") + '" data-dice-cnt="2">🎲🎲 주사위 2개 (2~12)</button>' +
          '  </div>' +
          '</div>' +
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">눈 합계별 운동 항목</h3>' +
          '  <div class="sbe-dice-grid">' + itemsHtml + '</div>' +
          '  <div class="sbe-btn-group">' +
          '    <button type="button" class="sb-btn sb-btn--sm" data-dice-reset-def>기본 운동 목록으로 초기화</button>' +
          '  </div>' +
          '</div>';

        var onClick = function (ev) {
          var cntBtn = ev.target.closest("[data-dice-cnt]");
          if (cntBtn) {
            window.SB_Core.audio.playClick();
            cfg.dice.count = Number(cntBtn.getAttribute("data-dice-cnt")) === 2 ? 2 : 1;
            writeStore(KEYS.dice, cfg.dice);
            rerender();
            return;
          }
          if (ev.target.closest("[data-dice-reset-def]")) {
            window.SB_Core.audio.playClick();
            if (cfg.dice.count === 2) {
              cfg.dice.double = Object.assign({}, DEFAULT_DICE_DOUBLE);
            } else {
              cfg.dice.single = Object.assign({}, DEFAULT_DICE_SINGLE);
            }
            writeStore(KEYS.dice, cfg.dice);
            rerender();
          }
        };

        var onInput = function (ev) {
          var inp = ev.target.closest("[data-dice-val]");
          if (!inp) return;
          var key = Number(inp.getAttribute("data-dice-val"));
          if (cfg.dice.count === 2) cfg.dice.double[key] = inp.value;
          else cfg.dice.single[key] = inp.value;
          writeStore(KEYS.dice, cfg.dice);
        };

        host.addEventListener("click", onClick);
        host.addEventListener("input", onInput);
        return function () {
          host.removeEventListener("click", onClick);
          host.removeEventListener("input", onInput);
        };
      },

      mountBig: function (stage, onExitToSetting) {
        var rolling = false;
        var die1 = 0;
        var die2 = 0;
        var finished = false;
        var rollTimer = 0;
        var popupTimer = 0;

        function clearTimers() {
          if (rollTimer) { window.clearInterval(rollTimer); rollTimer = 0; }
          if (popupTimer) { window.clearTimeout(popupTimer); popupTimer = 0; }
        }

        function resetStandby() {
          clearTimers();
          rolling = false;
          die1 = 0;
          die2 = 0;
          finished = false;
        }

        function fitResult() {
          if (!finished) return;
          var rBox = stage.querySelector("#sbeDiceResBox");
          var rTxt = stage.querySelector("#sbeDiceResTxt");
          if (rBox && rTxt) {
            window.SB_Core.fitTextInBox(rTxt, rBox, { numericOnly: false, singleLine: false, minSize: 48, force: true });
          }
        }

        function paint() {
          var isTwo = cfg.dice.count === 2;
          var sum = isTwo ? die1 + die2 : die1;
          var table = isTwo ? cfg.dice.double : cfg.dice.single;
          var moveText = (table[sum] || (sum + "번 운동")).trim();
          var formulaText = isTwo ? (die1 + " + " + die2 + " = " + sum) : ("주사위 눈 " + die1);

          var resHtml = finished
            ? '<div class="sb-result-overlay" role="dialog" aria-modal="true">' +
              '  <div class="sb-result-body">' +
              '    <div class="sbe-result-sub-formula">' + esc(formulaText) + '</div>' +
              '    <div class="sb-result-title-box" id="sbeDiceResBox">' +
              '      <span class="sb-result-title-text" id="sbeDiceResTxt">' + esc(moveText) + '</span>' +
              '    </div>' +
              '  </div>' +
              '  <div class="sb-result-actions">' +
              '    <button type="button" class="sb-btn sb-btn--primary" data-db="again">다시</button>' +
              '    <button type="button" class="sb-btn" data-db="exit">나가기</button>' +
              '  </div>' +
              '</div>'
            : "";

          stage.innerHTML =
            '<div class="sb-big-shell">' +
            '  <button type="button" class="sb-big-exit" data-db="top-exit">나가기</button>' +
            '  <div class="sb-big-stage">' +
            '    <div class="sbe-dice-stage">' +
                   renderDieFace(die1, false) +
                   (isTwo ? renderDieFace(die2, true) : "") +
            '    </div>' +
            '  </div>' +
            '  <div class="sb-big-controls">' +
            '    <button type="button" class="sb-btn sb-btn--primary" data-db="roll" ' + (rolling ? "disabled" : "") + '>' +
                 (rolling ? "굴리는 중..." : "굴리기") +
            '    </button>' +
            '  </div>' +
               resHtml +
            '</div>';

          if (rolling) {
            stage.querySelectorAll(".sbe-die-box").forEach(function (el) {
              el.classList.add("is-rolling");
            });
          }
          window.requestAnimationFrame(fitResult);
        }

        function startRoll() {
          if (rolling) return;
          clearTimers();
          rolling = true;
          finished = false;
          window.SB_Core.audio.playDiceRoll();

          var ticks = 0;
          die1 = randomInt(1, 6);
          die2 = randomInt(1, 6);
          paint();

          rollTimer = window.setInterval(function () {
            ticks++;
            die1 = randomInt(1, 6);
            die2 = randomInt(1, 6);
            var wrap = stage.querySelector(".sbe-dice-stage");
            if (wrap) {
              wrap.innerHTML =
                renderDieFace(die1, false) +
                (cfg.dice.count === 2 ? renderDieFace(die2, true) : "");
              wrap.querySelectorAll(".sbe-die-box").forEach(function (el) {
                el.classList.add("is-rolling");
              });
            }
            if (ticks >= 10) {
              window.clearInterval(rollTimer);
              rollTimer = 0;
              rolling = false;
              paint();
              popupTimer = window.setTimeout(function () {
                finished = true;
                window.SB_Core.audio.playFinish();
                var sum = cfg.dice.count === 2 ? die1 + die2 : die1;
                var table = cfg.dice.count === 2 ? cfg.dice.double : cfg.dice.single;
                window.SB_Core.audio.speakDynamic(table[sum] || "");
                paint();
              }, 380);
            }
          }, 75);
        }

        var onClick = function (ev) {
          var b = ev.target.closest("[data-db]");
          if (!b) return;
          var act = b.getAttribute("data-db");
          if (act === "roll") {
            startRoll();
            return;
          }
          if (act === "again") {
            window.SB_Core.audio.playClick();
            resetStandby();
            paint();
            return;
          }
          if (act === "top-exit" || act === "exit") {
            window.SB_Core.audio.playClick();
            resetStandby();
            onExitToSetting();
          }
        };

        stage.addEventListener("click", onClick);
        paint();
        return function () {
          clearTimers();
          stage.removeEventListener("click", onClick);
        };
      }
    };
  }

  /* 4. 추첨·조 편성 */
  function buildDraw() {
    var TEAM_COLORS = ["#38bdf8", "#fb7185", "#facc15", "#4ade80", "#c084fc", "#fb923c"];

    function parseNames(text) {
      return String(text || "")
        .split(/[\r\n,]+/)
        .map(function (s) { return s.trim(); })
        .filter(Boolean);
    }

    return {
      mountSetting: function (host, rerender) {
        var names = parseNames(cfg.draw.rosterText);
        var isTeam = cfg.draw.mode === "team";

        var teamCountHtml = [2, 3, 4, 5, 6]
          .map(function (n) {
            var active = cfg.draw.teamCount === n ? "sb-btn--active" : "";
            return '<button type="button" class="sb-btn sbe-chip-btn ' + active + '" data-dr-tcnt="' + n + '">' + n + "팀</button>";
          })
          .join("");

        host.innerHTML =
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">추첨 방식</h3>' +
          '  <div class="sbe-btn-group">' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (!isTeam ? "sb-btn--accent" : "") + '" data-dr-mode="one">🎯 한 명 뽑기</button>' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (isTeam ? "sb-btn--accent" : "") + '" data-dr-mode="team">👥 팀 나누기</button>' +
          (isTeam
            ? ""
            : '<button type="button" class="sb-btn sbe-mode-btn ' + (cfg.draw.removePicked ? "sb-btn--active" : "") + '" data-dr-rem>' +
              (cfg.draw.removePicked ? "✔ 뽑힌 사람 제외 켜짐" : "뽑힌 사람 제외 꺼짐") +
              "</button>") +
          '  </div>' +
          (isTeam ? '<div class="sbe-btn-group">' + teamCountHtml + "</div>" : "") +
          '</div>' +
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">참가자 명단 (현재 ' + names.length + '명 · 줄바꿈 또는 쉼표 구분)</h3>' +
          '  <textarea class="sbe-textarea sbe-roster-textarea" id="sbeDrawRoster" placeholder="이름을 입력하세요">' + esc(cfg.draw.rosterText) + '</textarea>' +
          '  <div class="sbe-btn-group">' +
          '    <button type="button" class="sb-btn sb-btn--accent" data-dr-load-sheet>📋 출석부 명단 불러오기</button>' +
          '    <button type="button" class="sb-btn sb-btn--sm" data-dr-sample>샘플 12명 채우기</button>' +
          '  </div>' +
          '</div>';

        var onClick = function (ev) {
          var modeBtn = ev.target.closest("[data-dr-mode]");
          if (modeBtn) {
            window.SB_Core.audio.playClick();
            cfg.draw.mode = modeBtn.getAttribute("data-dr-mode") === "team" ? "team" : "one";
            writeStore(KEYS.draw, cfg.draw);
            rerender();
            return;
          }
          if (ev.target.closest("[data-dr-rem]")) {
            window.SB_Core.audio.playClick();
            cfg.draw.removePicked = !cfg.draw.removePicked;
            writeStore(KEYS.draw, cfg.draw);
            rerender();
            return;
          }
          var tcnt = ev.target.closest("[data-dr-tcnt]");
          if (tcnt) {
            window.SB_Core.audio.playClick();
            cfg.draw.teamCount = Number(tcnt.getAttribute("data-dr-tcnt")) || 2;
            writeStore(KEYS.draw, cfg.draw);
            rerender();
            return;
          }
          if (ev.target.closest("[data-dr-sample]")) {
            window.SB_Core.audio.playClick();
            cfg.draw.rosterText = "김민준\n이서연\n박도윤\n최지우\n정하준\n강서윤\n조예준\n윤하은\n장시우\n임지아\n한주원\n오수아";
            writeStore(KEYS.draw, cfg.draw);
            rerender();
            return;
          }
          if (ev.target.closest("[data-dr-load-sheet]")) {
            window.SB_Core.audio.playClick();
            var token = "";
            try { token = window.sessionStorage.getItem("dojo-spec-session") || ""; } catch (_e) {}
            if (!token) {
              window.SB_Core.showToast("출석 기록에서 코치 PIN 로그인 후 불러올 수 있습니다.");
              return;
            }
            window.fetch("/api/spec/roster", { headers: { "x-spec-session": token } })
              .then(function (r) { return r.json(); })
              .then(function (data) {
                var list = Array.isArray(data.names) ? data.names : [];
                if (!list.length) {
                  window.SB_Core.showToast("불러올 출석부 명단이 없습니다.");
                  return;
                }
                cfg.draw.rosterText = list.join("\n");
                writeStore(KEYS.draw, cfg.draw);
                window.SB_Core.showToast(list.length + "명 명단을 불러왔습니다.");
                rerender();
              })
              .catch(function () {
                window.SB_Core.showToast("출석부 명단을 불러오지 못했습니다.");
              });
          }
        };

        var ta = host.querySelector("#sbeDrawRoster");
        var onInput = function () {
          cfg.draw.rosterText = ta.value;
          writeStore(KEYS.draw, cfg.draw);
        };

        host.addEventListener("click", onClick);
        if (ta) ta.addEventListener("input", onInput);
        return function () {
          host.removeEventListener("click", onClick);
          if (ta) ta.removeEventListener("input", onInput);
        };
      },

      mountBig: function (stage, onExitToSetting) {
        var allNames = parseNames(cfg.draw.rosterText);
        if (!allNames.length) allNames = ["1번", "2번", "3번", "4번"];
        var pool = allNames.slice();
        var finished = false;
        var winner = "";
        var teams = [];

        function resetStandby() {
          finished = false;
          winner = "";
          teams = [];
        }

        function fit() {
          var box = stage.querySelector("#sbeDrawBox");
          var el = stage.querySelector("#sbeDrawStandby");
          if (box && el) {
            window.SB_Core.fitTextInBox(el, box, { numericOnly: true, singleLine: true, minSize: 72, force: true });
          }
          if (finished && cfg.draw.mode === "one") {
            var rBox = stage.querySelector("#sbeDrawResBox");
            var rTxt = stage.querySelector("#sbeDrawResTxt");
            if (rBox && rTxt) {
              window.SB_Core.fitTextInBox(rTxt, rBox, { numericOnly: false, singleLine: false, minSize: 56, force: true });
            }
          }
        }

        function paint() {
          var isTeam = cfg.draw.mode === "team";
          var resHtml = "";

          if (finished && !isTeam) {
            resHtml =
              '<div class="sb-result-overlay" role="dialog" aria-modal="true">' +
              '  <div class="sb-result-body">' +
              '    <div class="sb-result-title-box" id="sbeDrawResBox">' +
              '      <span class="sb-result-title-text" id="sbeDrawResTxt">' + esc(winner) + '</span>' +
              '    </div>' +
              '  </div>' +
              '  <div class="sb-result-actions">' +
              '    <button type="button" class="sb-btn sb-btn--primary" data-drb="again">다시</button>' +
              '    <button type="button" class="sb-btn" data-drb="exit">나가기</button>' +
              '  </div>' +
              '</div>';
          } else if (finished && isTeam) {
            var gridCls = "sbe-teams-result-grid sbe-teams-result-grid--" + teams.length;
            var cards = teams
              .map(function (members, idx) {
                var color = TEAM_COLORS[idx % TEAM_COLORS.length];
                var chips = members
                  .map(function (m) {
                    return '<span class="sbe-team-member-chip">' + esc(m) + "</span>";
                  })
                  .join("");
                return (
                  '<div class="sbe-team-card" style="--team-color:' + color + '">' +
                  '  <div class="sbe-team-head">' + (idx + 1) + "팀 (" + members.length + "명)</div>" +
                  '  <div class="sbe-team-members">' + chips + "</div>" +
                  '</div>'
                );
              })
              .join("");

            resHtml =
              '<div class="sb-result-overlay" role="dialog" aria-modal="true">' +
              '  <div class="sb-result-body">' +
              '    <div class="' + gridCls + '">' + cards + '</div>' +
              '  </div>' +
              '  <div class="sb-result-actions">' +
              '    <button type="button" class="sb-btn sb-btn--primary" data-drb="again">다시</button>' +
              '    <button type="button" class="sb-btn" data-drb="exit">나가기</button>' +
              '  </div>' +
              '</div>';
          }

          var standbyText = isTeam ? (cfg.draw.teamCount + "팀 편성") : "?";
          var mainBtnText = isTeam ? "조 편성" : "뽑기";
          var showPoolReset = !isTeam && cfg.draw.removePicked && pool.length < allNames.length;

          stage.innerHTML =
            '<div class="sb-big-shell">' +
            '  <button type="button" class="sb-big-exit" data-drb="top-exit">나가기</button>' +
            '  <div class="sb-big-stage" id="sbeDrawBox">' +
            '    <span class="sb-big-display ' + (isTeam ? "" : "is-numeric") + '" id="sbeDrawStandby">' + esc(standbyText) + '</span>' +
            '  </div>' +
            '  <div class="sb-big-controls">' +
            '    <button type="button" class="sb-btn sb-btn--primary" data-drb="run">' + mainBtnText + '</button>' +
            (showPoolReset ? '<button type="button" class="sb-btn" data-drb="reset-pool">명단 복원 (' + pool.length + "/" + allNames.length + ")</button>" : "") +
            '  </div>' +
               resHtml +
            '</div>';

          window.requestAnimationFrame(fit);
        }

        var onClick = function (ev) {
          var b = ev.target.closest("[data-drb]");
          if (!b) return;
          var act = b.getAttribute("data-drb");
          if (act === "run") {
            if (cfg.draw.mode === "team") {
              var shuffled = shuffleArray(allNames);
              var tCount = Math.max(2, Math.min(6, cfg.draw.teamCount || 2));
              teams = [];
              for (var i = 0; i < tCount; i++) teams.push([]);
              for (var j = 0; j < shuffled.length; j++) {
                teams[j % tCount].push(shuffled[j]);
              }
              finished = true;
              window.SB_Core.audio.playFinish();
              paint();
              return;
            }
            if (!pool.length) pool = allNames.slice();
            var idx = randomInt(0, pool.length - 1);
            winner = pool[idx];
            if (cfg.draw.removePicked) {
              pool.splice(idx, 1);
            }
            finished = true;
            window.SB_Core.audio.playFinish();
            window.SB_Core.audio.speakDynamic(winner);
            paint();
            return;
          }
          if (act === "reset-pool") {
            window.SB_Core.audio.playClick();
            pool = allNames.slice();
            paint();
            return;
          }
          if (act === "again") {
            window.SB_Core.audio.playClick();
            resetStandby();
            paint();
            return;
          }
          if (act === "top-exit" || act === "exit") {
            window.SB_Core.audio.playClick();
            resetStandby();
            onExitToSetting();
          }
        };

        stage.addEventListener("click", onClick);
        paint();
        return function () { stage.removeEventListener("click", onClick); };
      }
    };
  }

  /* 5. 반응 도전 */
  function buildReaction() {
    var INTERVALS = [2, 3, 4, 5];

    return {
      mountSetting: function (host, rerender) {
        var moves = Array.isArray(cfg.reaction.moves) && cfg.reaction.moves.length
          ? cfg.reaction.moves
          : DEFAULT_REACTION_MOVES.slice();

        var intBtns = INTERVALS.map(function (sec) {
          var active = cfg.reaction.intervalSec === sec ? "sb-btn--active" : "";
          return '<button type="button" class="sb-btn sbe-chip-btn ' + active + '" data-re-int="' + sec + '">' + sec + "초마다</button>";
        }).join("");

        var chips = moves
          .map(function (m, idx) {
            return (
              '<span class="sbe-move-chip">' +
              '  <span>' + esc(m) + '</span>' +
              '  <button type="button" class="sbe-move-del" data-re-del="' + idx + '" aria-label="삭제">✕</button>' +
              '</span>'
            );
          })
          .join("");

        host.innerHTML =
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">제한 시간 (10초 단위)</h3>' +
          '  <div class="sbe-btn-group">' +
          '    <button type="button" class="sb-btn sbe-chip-btn" data-re-dur="-10">− 10초</button>' +
          '    <span class="sbe-timer-digits" style="font-size:48px;">' + formatMMSS(cfg.reaction.durationSec) + '</span>' +
          '    <button type="button" class="sb-btn sbe-chip-btn" data-re-dur="10">+ 10초</button>' +
          '  </div>' +
          '</div>' +
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">동작 전환 간격</h3>' +
          '  <div class="sbe-btn-group">' + intBtns + '</div>' +
          '</div>' +
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">반응 동작 목록 (' + moves.length + '개)</h3>' +
          '  <div class="sbe-tag-pool">' + chips + '</div>' +
          '  <div class="sbe-btn-group">' +
          '    <input type="text" class="sbe-input" id="sbeReNewMove" placeholder="새 동작 입력 (예: 뒤차기)" maxlength="20">' +
          '    <button type="button" class="sb-btn sb-btn--accent" data-re-add>추가</button>' +
          '    <button type="button" class="sb-btn sb-btn--sm" data-re-def>기본값 복원</button>' +
          '  </div>' +
          '</div>';

        var onClick = function (ev) {
          var dur = ev.target.closest("[data-re-dur]");
          if (dur) {
            window.SB_Core.audio.playClick();
            var delta = Number(dur.getAttribute("data-re-dur")) || 0;
            cfg.reaction.durationSec = Math.max(10, Math.min(600, cfg.reaction.durationSec + delta));
            writeStore(KEYS.reaction, cfg.reaction);
            rerender();
            return;
          }
          var intBtn = ev.target.closest("[data-re-int]");
          if (intBtn) {
            window.SB_Core.audio.playClick();
            cfg.reaction.intervalSec = Number(intBtn.getAttribute("data-re-int")) || 3;
            writeStore(KEYS.reaction, cfg.reaction);
            rerender();
            return;
          }
          var delBtn = ev.target.closest("[data-re-del]");
          if (delBtn) {
            if (cfg.reaction.moves.length <= 2) {
              window.SB_Core.showToast("최소 2개 이상의 동작이 필요합니다.");
              return;
            }
            window.SB_Core.audio.playClick();
            var idx = Number(delBtn.getAttribute("data-re-del"));
            cfg.reaction.moves.splice(idx, 1);
            writeStore(KEYS.reaction, cfg.reaction);
            rerender();
            return;
          }
          if (ev.target.closest("[data-re-add]")) {
            var inp = host.querySelector("#sbeReNewMove");
            var val = (inp ? inp.value : "").trim();
            if (!val) return;
            window.SB_Core.audio.playClick();
            cfg.reaction.moves.push(val);
            writeStore(KEYS.reaction, cfg.reaction);
            rerender();
            return;
          }
          if (ev.target.closest("[data-re-def]")) {
            window.SB_Core.audio.playClick();
            cfg.reaction.moves = DEFAULT_REACTION_MOVES.slice();
            writeStore(KEYS.reaction, cfg.reaction);
            rerender();
          }
        };

        host.addEventListener("click", onClick);
        return function () { host.removeEventListener("click", onClick); };
      },

      mountBig: function (stage, onExitToSetting) {
        var moves = Array.isArray(cfg.reaction.moves) && cfg.reaction.moves.length
          ? cfg.reaction.moves
          : DEFAULT_REACTION_MOVES;
        var running = false;
        var finished = false;
        var remainingMs = cfg.reaction.durationSec * 1000;
        var endAt = 0;
        var nextSwitchAt = 0;
        var lastWholeSec = cfg.reaction.durationSec;
        var currentText = "준비";
        var rafId = 0;
        var exitGuard = createExitGuard();

        function stopLoop() {
          if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
          running = false;
        }

        function resetStandby() {
          stopLoop();
          finished = false;
          remainingMs = cfg.reaction.durationSec * 1000;
          lastWholeSec = cfg.reaction.durationSec;
          currentText = "준비";
          exitGuard.reset();
        }

        function pickNextMove() {
          if (moves.length === 1) return moves[0];
          var candidate = moves[randomInt(0, moves.length - 1)];
          if (candidate === currentText) {
            candidate = moves[(moves.indexOf(candidate) + 1) % moves.length];
          }
          return candidate;
        }

        function fit(force) {
          var box = stage.querySelector("#sbeReBox");
          var el = stage.querySelector("#sbeReText");
          if (box && el) {
            window.SB_Core.fitTextInBox(el, box, { numericOnly: false, singleLine: false, minSize: 56, force: !!force });
          }
          if (finished) {
            var rBox = stage.querySelector("#sbeReResBox");
            var rTxt = stage.querySelector("#sbeReResTxt");
            if (rBox && rTxt) {
              window.SB_Core.fitTextInBox(rTxt, rBox, { numericOnly: false, singleLine: false, minSize: 48, force: !!force });
            }
          }
        }

        function paint() {
          var exitArmed = exitGuard.isArmed();
          var resHtml = finished
            ? '<div class="sb-result-overlay" role="dialog" aria-modal="true">' +
              '  <div class="sb-result-body">' +
              '    <div class="sb-result-title-box" id="sbeReResBox">' +
              '      <span class="sb-result-title-text" id="sbeReResTxt">시간 종료!</span>' +
              '    </div>' +
              '  </div>' +
              '  <div class="sb-result-actions">' +
              '    <button type="button" class="sb-btn sb-btn--primary" data-reb="again">다시</button>' +
              '    <button type="button" class="sb-btn" data-reb="exit">나가기</button>' +
              '  </div>' +
              '</div>'
            : "";

          stage.innerHTML =
            '<div class="sb-big-shell">' +
            '  <div class="sbe-big-hud-top" id="sbeReHud">남은 시간 ' + formatMMSS(remainingMs / 1000) + '</div>' +
            '  <button type="button" class="sb-big-exit ' + (exitArmed ? "sb-btn--confirm" : "") + '" data-reb="top-exit">' +
                 (exitArmed ? "한 번 더 누르면 나가기" : "나가기") +
            '  </button>' +
            '  <div class="sb-big-stage" id="sbeReBox">' +
            '    <span class="sb-big-display" id="sbeReText" style="color:' + (running ? "#facc15" : "#ffffff") + ';">' + esc(currentText) + '</span>' +
            '  </div>' +
            '  <div class="sb-big-controls">' +
            '    <button type="button" class="sb-btn ' + (running ? "sb-btn--danger" : "sb-btn--primary") + '" data-reb="toggle">' + (running ? "정지" : "시작") + '</button>' +
            '  </div>' +
               resHtml +
            '</div>';

          window.requestAnimationFrame(function () { fit(true); });
        }

        function tick() {
          if (!running) return;
          var now = performance.now();
          remainingMs = Math.max(0, endAt - now);

          var wholeSec = Math.ceil(remainingMs / 1000);
          if (wholeSec !== lastWholeSec) {
            lastWholeSec = wholeSec;
            var hud = stage.querySelector("#sbeReHud");
            if (hud) hud.textContent = "남은 시간 " + formatMMSS(wholeSec);
          }

          if (remainingMs <= 0) {
            stopLoop();
            remainingMs = 0;
            finished = true;
            window.SB_Core.audio.playFinish();
            paint();
            return;
          }

          if (now >= nextSwitchAt) {
            currentText = pickNextMove();
            nextSwitchAt = now + (cfg.reaction.intervalSec || 3) * 1000;
            window.SB_Core.audio.playTick();
            window.SB_Core.audio.speakDynamic(currentText);
            var el = stage.querySelector("#sbeReText");
            if (el) {
              el.textContent = currentText;
              fit(true);
            }
          }

          rafId = window.requestAnimationFrame(tick);
        }

        var onClick = function (ev) {
          var b = ev.target.closest("[data-reb]");
          if (!b) return;
          var act = b.getAttribute("data-reb");
          if (act === "top-exit") {
            if (running && !exitGuard.isArmed()) {
              window.SB_Core.audio.playClick();
              exitGuard.arm(function () { if (running) paint(); });
              paint();
              return;
            }
            window.SB_Core.audio.playClick();
            resetStandby();
            onExitToSetting();
            return;
          }
          if (act === "toggle") {
            if (running) {
              resetStandby();
              window.SB_Core.audio.playClick();
              paint();
              return;
            }
            running = true;
            finished = false;
            remainingMs = cfg.reaction.durationSec * 1000;
            endAt = performance.now() + remainingMs;
            lastWholeSec = cfg.reaction.durationSec;
            currentText = pickNextMove();
            nextSwitchAt = performance.now() + (cfg.reaction.intervalSec || 3) * 1000;
            window.SB_Core.audio.playStart();
            window.SB_Core.audio.speakDynamic(currentText);
            paint();
            rafId = window.requestAnimationFrame(tick);
            return;
          }
          if (act === "again") {
            window.SB_Core.audio.playClick();
            resetStandby();
            paint();
            return;
          }
          if (act === "exit") {
            window.SB_Core.audio.playClick();
            resetStandby();
            onExitToSetting();
          }
        };

        stage.addEventListener("click", onClick);
        paint();
        return function () {
          stopLoop();
          stage.removeEventListener("click", onClick);
        };
      }
    };
  }

  /* 6. 폭탄 게임 */
  function buildBomb() {
    var RANGES = [
      { label: "짧게 (5~15초)", min: 5, max: 15 },
      { label: "기본 (8~35초)", min: 8, max: 35 },
      { label: "길게 (15~60초)", min: 15, max: 60 }
    ];

    return {
      mountSetting: function (host, rerender) {
        var presetsHtml = RANGES.map(function (r) {
          var active = cfg.bomb.minSec === r.min && cfg.bomb.maxSec === r.max ? "sb-btn--active" : "";
          return '<button type="button" class="sb-btn sbe-mode-btn ' + active + '" data-bm-rng="' + r.min + ":" + r.max + '">' + r.label + "</button>";
        }).join("");

        host.innerHTML =
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">폭발 시간 범위 (무작위 추첨)</h3>' +
          '  <div class="sbe-btn-group">' + presetsHtml + '</div>' +
          '  <div class="sbe-btn-group">' +
          '    <button type="button" class="sb-btn sbe-chip-btn" data-bm-min="-5">최소 −5초</button>' +
          '    <span style="font-size:28px;font-weight:800;color:#facc15;font-variant-numeric:tabular-nums;">' + cfg.bomb.minSec + "초 ~ " + cfg.bomb.maxSec + "초</span>" +
          '    <button type="button" class="sb-btn sbe-chip-btn" data-bm-max="5">최대 +5초</button>' +
          '  </div>' +
          '</div>' +
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">소리 설정</h3>' +
          '  <div class="sbe-btn-group">' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (cfg.bomb.tickSound ? "sb-btn--active" : "") + '" data-bm-tick>' +
               (cfg.bomb.tickSound ? "🔔 째깍 소리 켜짐" : "🔕 째깍 소리 꺼짐") +
          '    </button>' +
          '    <button type="button" class="sb-btn sbe-mode-btn sb-btn--danger" data-bm-test>💥 폭발음 테스트</button>' +
          '  </div>' +
          '</div>';

        var onClick = function (ev) {
          var rng = ev.target.closest("[data-bm-rng]");
          if (rng) {
            window.SB_Core.audio.playClick();
            var parts = rng.getAttribute("data-bm-rng").split(":");
            cfg.bomb.minSec = Number(parts[0]) || 8;
            cfg.bomb.maxSec = Number(parts[1]) || 35;
            writeStore(KEYS.bomb, cfg.bomb);
            rerender();
            return;
          }
          if (ev.target.closest("[data-bm-min]")) {
            window.SB_Core.audio.playClick();
            cfg.bomb.minSec = Math.max(3, Math.min(cfg.bomb.maxSec - 2, cfg.bomb.minSec - 5));
            writeStore(KEYS.bomb, cfg.bomb);
            rerender();
            return;
          }
          if (ev.target.closest("[data-bm-max]")) {
            window.SB_Core.audio.playClick();
            cfg.bomb.maxSec = Math.max(cfg.bomb.minSec + 2, Math.min(300, cfg.bomb.maxSec + 5));
            writeStore(KEYS.bomb, cfg.bomb);
            rerender();
            return;
          }
          if (ev.target.closest("[data-bm-tick]")) {
            window.SB_Core.audio.playClick();
            cfg.bomb.tickSound = !cfg.bomb.tickSound;
            writeStore(KEYS.bomb, cfg.bomb);
            rerender();
            return;
          }
          if (ev.target.closest("[data-bm-test]")) {
            window.SB_Core.audio.playExplosion();
          }
        };

        host.addEventListener("click", onClick);
        return function () { host.removeEventListener("click", onClick); };
      },

      mountBig: function (stage, onExitToSetting) {
        var running = false;
        var exploded = false;
        var explodeAt = 0;
        var totalDurationMs = 15000;
        var nextTickAt = 0;
        var rafId = 0;
        var exitGuard = createExitGuard();

        function stopLoop() {
          if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
          running = false;
        }

        function resetStandby() {
          stopLoop();
          exploded = false;
          exitGuard.reset();
        }

        function fit(force) {
          var box = stage.querySelector("#sbeBombBox");
          var el = stage.querySelector("#sbeBombText");
          if (box && el) {
            window.SB_Core.fitTextInBox(el, box, { numericOnly: false, singleLine: true, minSize: 64, force: !!force });
          }
          if (exploded) {
            var rBox = stage.querySelector("#sbeBombResBox");
            var rTxt = stage.querySelector("#sbeBombResTxt");
            if (rBox && rTxt) {
              window.SB_Core.fitTextInBox(rTxt, rBox, { numericOnly: false, singleLine: true, minSize: 64, force: !!force });
            }
          }
        }

        function paint() {
          var exitArmed = exitGuard.isArmed();
          var centerLabel = running ? "폭탄 전달!" : "폭탄 게임";
          var centerCls = "sb-big-display " + (running ? "is-bomb-running" : "is-bomb-idle");

          var resHtml = exploded
            ? '<div class="sb-result-overlay" role="dialog" aria-modal="true">' +
              '  <div class="sb-result-body">' +
              '    <div class="sb-result-title-box" id="sbeBombResBox">' +
              '      <span class="sb-result-title-text" id="sbeBombResTxt" style="color:#fb7185;">펑!!</span>' +
              '    </div>' +
              '  </div>' +
              '  <div class="sb-result-actions">' +
              '    <button type="button" class="sb-btn sb-btn--primary" data-bmb="again">다시</button>' +
              '    <button type="button" class="sb-btn" data-bmb="exit">나가기</button>' +
              '  </div>' +
              '</div>'
            : "";

          stage.innerHTML =
            '<div class="sb-big-shell">' +
            '  <button type="button" class="sb-big-exit ' + (exitArmed ? "sb-btn--confirm" : "") + '" data-bmb="top-exit">' +
                 (exitArmed ? "한 번 더 누르면 나가기" : "나가기") +
            '  </button>' +
            '  <div class="sb-big-stage" id="sbeBombBox">' +
            '    <span class="' + centerCls + '" id="sbeBombText">' + centerLabel + '</span>' +
            '  </div>' +
            '  <div class="sb-big-controls">' +
            '    <button type="button" class="sb-btn ' + (running ? "sb-btn--danger" : "sb-btn--primary") + '" data-bmb="toggle">' + (running ? "정지" : "시작") + '</button>' +
            '  </div>' +
               resHtml +
            '</div>';

          window.requestAnimationFrame(function () { fit(true); });
        }

        function tick() {
          if (!running) return;
          var now = performance.now();
          var rem = explodeAt - now;
          if (rem <= 0) {
            stopLoop();
            exploded = true;
            window.SB_Core.audio.playExplosion();
            paint();
            return;
          }
          if (cfg.bomb.tickSound && now >= nextTickAt) {
            var ratio = Math.max(0, Math.min(1, rem / totalDurationMs));
            var interval = Math.max(160, Math.round(200 + ratio * 650));
            nextTickAt = now + interval;
            window.SB_Core.audio.playTick();
          }
          rafId = window.requestAnimationFrame(tick);
        }

        var onClick = function (ev) {
          var b = ev.target.closest("[data-bmb]");
          if (!b) return;
          var act = b.getAttribute("data-bmb");
          if (act === "top-exit") {
            if (running && !exitGuard.isArmed()) {
              window.SB_Core.audio.playClick();
              exitGuard.arm(function () { if (running) paint(); });
              paint();
              return;
            }
            window.SB_Core.audio.playClick();
            resetStandby();
            onExitToSetting();
            return;
          }
          if (act === "toggle") {
            if (running) {
              resetStandby();
              window.SB_Core.audio.playClick();
              paint();
              return;
            }
            var minS = Math.max(3, Number(cfg.bomb.minSec) || 8);
            var maxS = Math.max(minS + 1, Number(cfg.bomb.maxSec) || 35);
            totalDurationMs = randomInt(minS * 1000, maxS * 1000);
            explodeAt = performance.now() + totalDurationMs;
            nextTickAt = performance.now() + 400;
            running = true;
            exploded = false;
            window.SB_Core.audio.playStart();
            paint();
            rafId = window.requestAnimationFrame(tick);
            return;
          }
          if (act === "again") {
            window.SB_Core.audio.playClick();
            resetStandby();
            paint();
            return;
          }
          if (act === "exit") {
            window.SB_Core.audio.playClick();
            resetStandby();
            onExitToSetting();
          }
        };

        stage.addEventListener("click", onClick);
        paint();
        return function () {
          stopLoop();
          stage.removeEventListener("click", onClick);
        };
      }
    };
  }

  /* 7. 차량 추적 (기존 /api/vehicles 실시간 연동) */
  function buildVehicle() {
    var vehicles = [];
    var home = { lat: 35.2145, lng: 126.8425, name: "아이퍼스트 태권도", configured: false };
    var serverConnected = false;

    function fetchSnapshot(cb) {
      window.fetch("/api/vehicles")
        .then(function (res) {
          if (!res.ok) throw new Error("fetch_fail");
          return res.json();
        })
        .then(function (data) {
          serverConnected = true;
          if (Array.isArray(data.vehicles)) vehicles = data.vehicles;
          if (data.home) home = data.home;
          if (typeof cb === "function") cb();
        })
        .catch(function () {
          serverConnected = false;
          if (typeof cb === "function") cb();
        });
    }

    function latLngToWorld(lat, lng, z) {
      var clamped = Math.max(-85.0511, Math.min(85.0511, lat));
      var sin = Math.sin((clamped * Math.PI) / 180);
      var size = 256 * Math.pow(2, z);
      var x = ((lng + 180) / 360) * size;
      var y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size;
      return { x: x, y: y };
    }

    return {
      mountSetting: function (host, rerender) {
        var listHtml = vehicles.length
          ? '<div class="sbe-veh-list">' +
            vehicles
              .map(function (v) {
                var live = v.live && v.live.updatedAt && (Date.now() - v.live.updatedAt <= 60000);
                var statusLabel = live ? ("운행 중 · " + (v.live.speedKmh || 0) + "km/h") : "GPS 대기 중";
                return (
                  '<div class="sbe-veh-card" style="--v-color:' + esc(v.color || "#38bdf8") + '">' +
                  '  <div class="sbe-veh-card-head">' +
                  '    <span class="sbe-veh-name">🚌 ' + esc(v.name) + '</span>' +
                  '    <span class="sbe-veh-status ' + (live ? "is-live" : "") + '">' + statusLabel + '</span>' +
                  '  </div>' +
                  '  <div class="sbe-veh-meta">' + esc(v.memo || "공기계 GPS 연결 링크로 실시간 위치 수신") + '</div>' +
                  '  <div class="sbe-btn-group" style="justify-content:flex-start;">' +
                  '    <button type="button" class="sb-btn sb-btn--sm sb-btn--accent" data-vh-copy="' + esc(v.id) + '">공기계 링크 복사</button>' +
                  '    <button type="button" class="sb-btn sb-btn--sm sb-btn--danger" data-vh-del="' + esc(v.id) + '">삭제</button>' +
                  '  </div>' +
                  '</div>'
                );
              })
              .join("") +
            '</div>'
          : '<span style="color:#a6b2cc;font-weight:700;">등록된 도장 차량이 없습니다. 아래에서 새 차량을 등록해 주세요.</span>';

        host.innerHTML =
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">실시간 차량 추적 (' + (serverConnected ? "서버 연결됨" : "로컬 대기") + " · 기준: " + esc(home.name) + ')</h3>' +
             listHtml +
          '  <div class="sbe-btn-group">' +
          '    <input type="text" class="sbe-input" id="sbeVehName" placeholder="새 차량 이름 (예: 1호차)" maxlength="30">' +
          '    <input type="text" class="sbe-input" id="sbeVehMemo" placeholder="메모 (예: 오후 하원)" maxlength="50">' +
          '    <button type="button" class="sb-btn sb-btn--primary" data-vh-add>+ 차량 등록</button>' +
          '  </div>' +
          '</div>';

        var onClick = function (ev) {
          if (ev.target.closest("[data-vh-add]")) {
            var nameInp = host.querySelector("#sbeVehName");
            var memoInp = host.querySelector("#sbeVehMemo");
            var name = (nameInp ? nameInp.value : "").trim();
            var memo = (memoInp ? memoInp.value : "").trim();
            if (!name) {
              window.SB_Core.showToast("차량 이름을 입력해 주세요.");
              return;
            }
            window.SB_Core.audio.playClick();
            window.fetch("/api/vehicles", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: name, memo: memo })
            })
              .then(function (r) { return r.json(); })
              .then(function () {
                window.SB_Core.showToast(name + " 차량을 등록했습니다.");
                fetchSnapshot(rerender);
              })
              .catch(function () {
                window.SB_Core.showToast("차량 등록 요청에 실패했습니다.");
              });
            return;
          }

          var copyBtn = ev.target.closest("[data-vh-copy]");
          if (copyBtn) {
            var id = copyBtn.getAttribute("data-vh-copy");
            var target = vehicles.find(function (v) { return v.id === id; });
            if (!target) return;
            window.SB_Core.audio.playClick();
            var url = window.location.origin + "/vehicle-gps?id=" + encodeURIComponent(target.id) + "&token=" + encodeURIComponent(target.token || "");
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(url).then(function () {
                window.SB_Core.showToast("차량 공기계 송신 링크를 복사했습니다.");
              }).catch(function () {
                window.SB_Core.showToast(url);
              });
            } else {
              window.SB_Core.showToast(url);
            }
            return;
          }

          var delBtn = ev.target.closest("[data-vh-del]");
          if (delBtn) {
            var delId = delBtn.getAttribute("data-vh-del");
            window.SB_Core.audio.playClick();
            window.fetch("/api/vehicles/" + encodeURIComponent(delId), { method: "DELETE" })
              .then(function () {
                window.SB_Core.showToast("차량을 삭제했습니다.");
                fetchSnapshot(rerender);
              })
              .catch(function () {
                window.SB_Core.showToast("차량 삭제에 실패했습니다.");
              });
          }
        };

        host.addEventListener("click", onClick);
        fetchSnapshot(function () {
          if (host.isConnected) {
            var titleEl = host.querySelector(".sb-setting-section-title");
            if (titleEl) {
              titleEl.textContent = "실시간 차량 추적 (" + (serverConnected ? "서버 연결됨" : "로컬 대기") + " · 기준: " + home.name + ")";
            }
          }
        });

        return function () { host.removeEventListener("click", onClick); };
      },

      mountBig: function (stage, onExitToSetting) {
        var zoom = 15;
        var centerLat = home.lat;
        var centerLng = home.lng;
        var pollTimer = 0;

        function recenter() {
          var liveVeh = vehicles.find(function (v) { return v.live && Number.isFinite(v.live.lat); });
          if (liveVeh) {
            centerLat = liveVeh.live.lat;
            centerLng = liveVeh.live.lng;
          } else {
            centerLat = home.lat;
            centerLng = home.lng;
          }
        }

        function paintMap() {
          var w = 1224;
          var h = 584;
          var cWorld = latLngToWorld(centerLat, centerLng, zoom);
          var topLeftX = cWorld.x - w / 2;
          var topLeftY = cWorld.y - h / 2;
          var maxIdx = Math.pow(2, zoom);

          var minTX = Math.floor(topLeftX / 256);
          var maxTX = Math.floor((topLeftX + w) / 256);
          var minTY = Math.max(0, Math.floor(topLeftY / 256));
          var maxTY = Math.min(maxIdx - 1, Math.floor((topLeftY + h) / 256));

          var tilesHtml = "";
          for (var ty = minTY; ty <= maxTY; ty++) {
            for (var tx = minTX; tx <= maxTX; tx++) {
              var wx = ((tx % maxIdx) + maxIdx) % maxIdx;
              var left = Math.round(tx * 256 - topLeftX);
              var top = Math.round(ty * 256 - topLeftY);
              var src = "https://basemaps.cartocdn.com/rastertiles/voyager/" + zoom + "/" + wx + "/" + ty + "@2x.png";
              tilesHtml += '<img class="sbe-map-tile" src="' + src + '" alt="" style="left:' + left + "px;top:" + top + 'px;">';
            }
          }

          var markersHtml = "";
          var homeW = latLngToWorld(home.lat, home.lng, zoom);
          var hx = Math.round(homeW.x - topLeftX);
          var hy = Math.round(homeW.y - topLeftY);
          markersHtml += '<div class="sbe-map-pin sbe-map-pin--home" style="left:' + hx + "px;top:" + hy + 'px;">🥋 ' + esc(home.name) + "</div>";

          var activeCount = 0;
          vehicles.forEach(function (v) {
            if (!v.live || !Number.isFinite(v.live.lat)) return;
            activeCount++;
            var vw = latLngToWorld(v.live.lat, v.live.lng, zoom);
            var vx = Math.round(vw.x - topLeftX);
            var vy = Math.round(vw.y - topLeftY);
            markersHtml +=
              '<div class="sbe-map-pin sbe-map-pin--bus" style="left:' + vx + "px;top:" + vy + "px;background:" + esc(v.color || "#0284c7") + ';">🚌 ' +
              esc(v.name) + " (" + (v.live.speedKmh || 0) + "km/h)</div>";
          });

          stage.innerHTML =
            '<div class="sb-big-shell">' +
            '  <button type="button" class="sb-big-exit" data-vhb="exit">나가기</button>' +
            '  <div class="sb-big-stage" style="padding:62px 28px 16px;">' +
            '    <div class="sbe-map-wrap">' +
            '      <div class="sbe-map-hud">' +
            '        <span class="sbe-map-pill">등록 차량 ' + vehicles.length + '대 · 수신 ' + activeCount + '대</span>' +
            '      </div>' +
            '      <div class="sbe-map-tiles">' + tilesHtml + '</div>' +
            '      <div class="sbe-map-markers">' + markersHtml + '</div>' +
            '    </div>' +
            '  </div>' +
            '  <div class="sb-big-controls">' +
            '    <button type="button" class="sb-btn sb-btn--primary" data-vhb="recenter">차량 위치</button>' +
            '    <button type="button" class="sb-btn" data-vhb="home">도장 위치</button>' +
            '    <button type="button" class="sb-btn" data-vhb="zoom-in">확대 +</button>' +
            '    <button type="button" class="sb-btn" data-vhb="zoom-out">축소 −</button>' +
            '  </div>' +
            '</div>';
        }

        var onClick = function (ev) {
          var b = ev.target.closest("[data-vhb]");
          if (!b) return;
          var act = b.getAttribute("data-vhb");
          window.SB_Core.audio.playClick();
          if (act === "exit") {
            onExitToSetting();
            return;
          }
          if (act === "recenter") {
            recenter();
            paintMap();
            return;
          }
          if (act === "home") {
            centerLat = home.lat;
            centerLng = home.lng;
            paintMap();
            return;
          }
          if (act === "zoom-in") {
            zoom = Math.min(18, zoom + 1);
            paintMap();
            return;
          }
          if (act === "zoom-out") {
            zoom = Math.max(11, zoom - 1);
            paintMap();
          }
        };

        stage.addEventListener("click", onClick);
        fetchSnapshot(function () {
          recenter();
          paintMap();
        });
        paintMap();
        pollTimer = window.setInterval(function () {
          fetchSnapshot(paintMap);
        }, 5000);

        return function () {
          if (pollTimer) window.clearInterval(pollTimer);
          stage.removeEventListener("click", onClick);
        };
      }
    };
  }

  /* 8. 와이파이 QR */
  function buildWifi() {
    function escapeWifiField(str) {
      return String(str || "").replace(/([\x5C\x3B\x2C\x3A\x22])/g, "\\$1");
    }

    function buildWifiPayload() {
      var auth = cfg.wifi.auth || "WPA";
      var ssid = escapeWifiField(cfg.wifi.ssid || "iFirst_Taekwondo");
      var pass = escapeWifiField(cfg.wifi.password || "");
      if (auth === "nopass" || !pass) {
        return "WIFI:T:nopass;S:" + ssid + ";;";
      }
      return "WIFI:T:" + auth + ";S:" + ssid + ";P:" + pass + ";;";
    }

    function renderQrInto(container, payload) {
      if (!container) return;
      if (typeof window.qrcode === "function") {
        try {
          var qr = window.qrcode(0, "M");
          qr.addData(payload);
          qr.make();
          container.innerHTML = qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
          return;
        } catch (_e) {
          // fallback below
        }
      }
      container.innerHTML =
        '<div style="color:#0f172a;font-size:18px;font-weight:800;text-align:center;padding:16px;">' +
        esc(payload) +
        "</div>";
    }

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML =
          '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">와이파이 접속 정보 설정</h3>' +
          '  <div class="sbe-btn-group">' +
          '    <input type="text" class="sbe-input" id="sbeWifiSsid" value="' + esc(cfg.wifi.ssid) + '" placeholder="와이파이 이름 (SSID)" style="min-width:260px;">' +
          '    <input type="text" class="sbe-input" id="sbeWifiPass" value="' + esc(cfg.wifi.password) + '" placeholder="비밀번호 (없으면 비움)" style="min-width:240px;">' +
          '  </div>' +
          '  <div class="sbe-btn-group">' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (cfg.wifi.auth === "WPA" ? "sb-btn--accent" : "") + '" data-wf-auth="WPA">WPA / WPA2 (일반)</button>' +
          '    <button type="button" class="sb-btn sbe-mode-btn ' + (cfg.wifi.auth === "nopass" ? "sb-btn--accent" : "") + '" data-wf-auth="nopass">비밀번호 없음</button>' +
          '  </div>' +
          '</div>';

        var ssidInp = host.querySelector("#sbeWifiSsid");
        var passInp = host.querySelector("#sbeWifiPass");

        var onInput = function () {
          cfg.wifi.ssid = ssidInp ? ssidInp.value : "";
          cfg.wifi.password = passInp ? passInp.value : "";
          writeStore(KEYS.wifi, cfg.wifi);
        };

        var onClick = function (ev) {
          var authBtn = ev.target.closest("[data-wf-auth]");
          if (authBtn) {
            window.SB_Core.audio.playClick();
            cfg.wifi.auth = authBtn.getAttribute("data-wf-auth") === "nopass" ? "nopass" : "WPA";
            writeStore(KEYS.wifi, cfg.wifi);
            rerender();
          }
        };

        if (ssidInp) ssidInp.addEventListener("input", onInput);
        if (passInp) passInp.addEventListener("input", onInput);
        host.addEventListener("click", onClick);

        return function () {
          if (ssidInp) ssidInp.removeEventListener("input", onInput);
          if (passInp) passInp.removeEventListener("input", onInput);
          host.removeEventListener("click", onClick);
        };
      },

      mountBig: function (stage, onExitToSetting) {
        var hidePass = false;

        function paint() {
          var ssidText = (cfg.wifi.ssid || "와이파이 이름 미설정").trim();
          var hasPass = cfg.wifi.auth !== "nopass" && Boolean(cfg.wifi.password);
          var passDisplay = !hasPass ? "비밀번호 없음" : (hidePass ? "••••••••" : cfg.wifi.password);

          stage.innerHTML =
            '<div class="sb-big-shell">' +
            '  <button type="button" class="sb-big-exit" data-wfb="exit">나가기</button>' +
            '  <div class="sb-big-stage">' +
            '    <div class="sbe-wifi-big">' +
            '      <div class="sbe-wifi-qr-card" id="sbeWifiQrBox"></div>' +
            '      <div class="sbe-wifi-info-card">' +
            '        <div class="sbe-wifi-field">' +
            '          <span class="sbe-wifi-label">와이파이 이름 (Wi-Fi)</span>' +
            '          <span class="sbe-wifi-value">' + esc(ssidText) + '</span>' +
            '        </div>' +
            '        <div class="sbe-wifi-field">' +
            '          <span class="sbe-wifi-label">비밀번호</span>' +
            '          <span class="sbe-wifi-value">' + esc(passDisplay) + '</span>' +
            '        </div>' +
            '      </div>' +
            '    </div>' +
            '  </div>' +
            '  <div class="sb-big-controls">' +
            (hasPass
              ? '<button type="button" class="sb-btn" data-wfb="toggle-pass">' + (hidePass ? "비밀번호 보이기" : "비밀번호 가리기") + "</button>"
              : '<button type="button" class="sb-btn" data-wfb="exit">설정으로 돌아가기</button>') +
            '  </div>' +
            '</div>';

          renderQrInto(stage.querySelector("#sbeWifiQrBox"), buildWifiPayload());
        }

        var onClick = function (ev) {
          var b = ev.target.closest("[data-wfb]");
          if (!b) return;
          var act = b.getAttribute("data-wfb");
          window.SB_Core.audio.playClick();
          if (act === "exit") {
            onExitToSetting();
            return;
          }
          if (act === "toggle-pass") {
            hidePass = !hidePass;
            paint();
          }
        };

        stage.addEventListener("click", onClick);
        paint();
        return function () { stage.removeEventListener("click", onClick); };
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

  if (window.SB_Core && typeof window.SB_Core.registerModule === "function") {
    window.SB_Core.registerModule("equipment", {
      mountSetting: function (host, opts) {
        var tool = tools[opts.toolId] || tools.timer;
        var cleanup = null;
        function renderSelf() {
          if (typeof cleanup === "function") cleanup();
          cleanup = tool.mountSetting(host, renderSelf);
        }
        renderSelf();
        return function () {
          if (typeof cleanup === "function") cleanup();
        };
      },
      mountBig: function (stage, opts) {
        var tool = tools[opts.toolId] || tools.timer;
        return tool.mountBig(stage, opts.onExitToSetting);
      }
    });
  }
})();
