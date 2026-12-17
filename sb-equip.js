/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 장비실 8종 모듈 (sb-equip.js)
 * 기준: RULES.md (v88 / 20261217-sb7)
 * ========================================================================== */
(function () {
  "use strict";

  var Core = window.SB_Core;
  if (!Core || !Core.isActive) return;

  var KEYS = {
    timer: "ifirst_sb_eq_timer_v2",
    sw: "ifirst_sb_eq_sw_v2",
    dice: "ifirst_sb_eq_dice_v2",
    draw: "ifirst_sb_eq_draw_v2",
    reaction: "ifirst_sb_eq_reaction_v2",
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

  function randInt(min, max) {
    var span = max - min + 1;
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

  /* ==========================================================================
   * 1. 수업 타이머 (즉시 반영 입력 · 진한 파랑 선택 · 1줄 종료 팝업)
   * ======================================================================== */
  function buildTimer() {
    var st = readStore(KEYS.timer, { seconds: 60, mode: "work", countSound: true });

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";
        var curMin = Math.floor(st.seconds / 60);
        var curSec = st.seconds % 60;

        // 카드 1: 설정된 시간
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

        // 카드 2: 빠른 시간 선택 (진한 파랑 강조 통일)
        var c2 = mk("div", "sb-setting-card");
        c2.appendChild(mk("h3", "sb-setting-card-title", "빠른 시간 선택"));
        var preRow = mk("div", "sbe-btn-group");
        [[10, "10초"], [30, "30초"], [60, "1분"], [120, "2분"], [180, "3분"], [300, "5분"]].forEach(function (p) {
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

        // 카드 3: 수업 모드 및 알림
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

        modeRow.append(workBtn, restBtn, cntBtn);
        c3.appendChild(modeRow);

        host.append(c1, c2, c3);
        return null;
      },

      mountBig: function (onExit) {
        var totalMs = Math.max(5000, st.seconds * 1000);
        var remMs = totalMs;
        var running = false;
        var endAt = 0;
        var raf = null;
        var lastBeepSec = -1;

        var display = mk("div", "sb-big-display");
        var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
        toggleBtn.type = "button";
        var resetBtn = mk("button", "sb-btn", "리셋");
        resetBtn.type = "button";

        var big = Core.openBigScreen({
          isRunning: function () { return running; },
          onExit: onExit,
          onCleanup: function () {
            running = false;
            if (raf) cancelAnimationFrame(raf);
          }
        });

        function paintClock() {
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
              onRetry: resetAll
            });
            return;
          }
          raf = requestAnimationFrame(tick);
        }

        toggleBtn.addEventListener("click", function () {
          if (running) {
            running = false;
            if (raf) cancelAnimationFrame(raf);
            raf = null;
            toggleBtn.textContent = "계속";
            toggleBtn.className = "sb-btn sb-btn-primary";
            Core.audio.click();
          } else {
            if (remMs <= 0) remMs = totalMs;
            running = true;
            endAt = performance.now() + remMs;
            toggleBtn.textContent = "일시정지";
            toggleBtn.className = "sb-btn sb-btn-danger";
            Core.audio.start();
            raf = requestAnimationFrame(tick);
          }
        });

        resetBtn.addEventListener("click", function () {
          Core.audio.click();
          resetAll();
        });

        big.stage.appendChild(display);
        big.foot.append(toggleBtn, resetBtn);
        window.requestAnimationFrame(paintClock);
      }
    };
  }

  /* ==========================================================================
   * 2. 스톱워치 (1·2·3등 고정 · 도착 소수점 필수 · 4열 그리드 · 새 판 자동 초기화)
   * ======================================================================== */
  function buildStopwatch() {
    var st = readStore(KEYS.sw, { showDecimals: false, tenSecAlert: false, laps: [] });
    if (!Array.isArray(st.laps)) st.laps = [];

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";

        var c1 = mk("div", "sb-setting-card");
        c1.appendChild(mk("h3", "sb-setting-card-title", "표시 형식 및 알림"));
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

        var bTen = mk("button", "sb-btn sbe-mode-btn" + (st.tenSecAlert ? " is-active" : ""), st.tenSecAlert ? "🔔 10초마다 알림 켜짐" : "🔕 10초마다 알림 꺼짐");
        bTen.type = "button";
        bTen.addEventListener("click", function () {
          Core.audio.click();
          st.tenSecAlert = !st.tenSecAlert;
          writeStore(KEYS.sw, st);
          rerender();
        });

        row1.append(bSec, bDec, bTen);
        c1.appendChild(row1);

        // 카드 2: 저장된 도착 기록 (가로 4열 그리드 + 상단 우측 비우기 버튼 고정)
        var c2 = mk("div", "sb-setting-card");
        var head2 = mk("div", "sb-setting-card-head");
        head2.appendChild(mk("h3", "sb-setting-card-title", "저장된 도착 기록 (" + st.laps.length + "건 · 소수점 정밀 기록)"));
        if (st.laps.length > 0) {
          var clearBtn = mk("button", "sb-btn sb-btn-danger", "기록 전체 비우기");
          clearBtn.type = "button";
          clearBtn.style.height = "38px";
          clearBtn.style.padding = "0 14px";
          clearBtn.style.fontSize = "14px";
          clearBtn.addEventListener("click", function () {
            Core.audio.click();
            st.laps = [];
            writeStore(KEYS.sw, st);
            rerender();
          });
          head2.appendChild(clearBtn);
        }
        c2.appendChild(head2);

        if (st.laps.length === 0) {
          var empty = mk("div", "", "큰화면에서 '기록'을 누르면 도착 순위와 소수점 시간이 여기에 저장됩니다.");
          empty.style.color = "#64748b";
          empty.style.fontWeight = "800";
          empty.style.padding = "22px 0";
          c2.appendChild(empty);
        } else {
          var grid = mk("div", "sbe-lap-grid");
          st.laps.forEach(function (ms, idx) {
            var rank = idx + 1;
            var rCls = "sbe-lap-row" + (rank === 1 ? " is-top1" : rank === 2 ? " is-top2" : rank === 3 ? " is-top3" : "");
            var row = mk("div", rCls);
            row.append(
              mk("span", "sbe-lap-rank", rank + "등 도착"),
              mk("span", "", formatElapsed(ms, true))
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
        var elapsedMs = 0;
        var startedAt = 0;
        var raf = null;
        var lastTen = 0;
        var sessionLaps = []; // 큰화면 새 측정 세션 독립 관리

        var display = mk("div", "sb-big-display", formatElapsed(0, st.showDecimals));
        var lapStrip = mk("div", "sbe-big-lap-strip");

        var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
        toggleBtn.type = "button";
        var lapBtn = mk("button", "sb-btn sb-btn-primary", "기록");
        lapBtn.type = "button";
        var decBtn = mk("button", "sb-btn" + (st.showDecimals ? " is-active" : ""), st.showDecimals ? "소수점 ON" : "소수점 OFF");
        decBtn.type = "button";
        var resetBtn = mk("button", "sb-btn", "리셋");
        resetBtn.type = "button";

        var big = Core.openBigScreen({
          bottomStrip: true,
          isRunning: function () { return running; },
          onExit: onExit,
          onCleanup: function () {
            running = false;
            if (raf) cancelAnimationFrame(raf);
          }
        });

        function paintLaps() {
          lapStrip.innerHTML = "";
          if (!sessionLaps.length) return;
          // 1·2·3등은 항상 고정 표시, 4등 이상이면 최신 1~2건 추가 표시
          var indices = [];
          for (var i = 0; i < Math.min(3, sessionLaps.length); i++) indices.push(i);
          if (sessionLaps.length >= 4) indices.push(sessionLaps.length - 1);

          indices.forEach(function (idx) {
            var rank = idx + 1;
            var cls = "sbe-big-lap-pill" + (rank === 1 ? " is-gold" : rank === 2 ? " is-silver" : rank === 3 ? " is-bronze" : "");
            lapStrip.appendChild(mk("span", cls, rank + "등 " + formatElapsed(sessionLaps[idx], true)));
          });
        }

        function paintClock() {
          display.textContent = formatElapsed(elapsedMs, st.showDecimals);
          Core.fitTextInBox(display, big.stage, { min: 64, max: 400, singleLine: true, padX: 0.9, padY: 0.72 });
        }

        function tick() {
          if (!running) return;
          elapsedMs = performance.now() - startedAt;
          if (st.tenSecAlert) {
            var bucket = Math.floor(elapsedMs / 10000);
            if (bucket > lastTen) {
              lastTen = bucket;
              Core.audio.tick();
            }
          }
          paintClock();
          raf = requestAnimationFrame(tick);
        }

        toggleBtn.addEventListener("click", function () {
          if (running) {
            running = false;
            if (raf) cancelAnimationFrame(raf);
            raf = null;
            toggleBtn.textContent = "계속";
            toggleBtn.className = "sb-btn sb-btn-primary";
            Core.audio.click();
          } else {
            // 0초에서 새 측정 시작 시 이전 판 기록 자동 초기화 (기록 뒤섞임 버그 차단)
            if (elapsedMs === 0) {
              sessionLaps = [];
              st.laps = [];
              writeStore(KEYS.sw, st);
              paintLaps();
            }
            running = true;
            startedAt = performance.now() - elapsedMs;
            toggleBtn.textContent = "일시정지";
            toggleBtn.className = "sb-btn sb-btn-danger";
            Core.audio.start();
            raf = requestAnimationFrame(tick);
          }
        });

        lapBtn.addEventListener("click", function () {
          if (elapsedMs <= 0) return;
          Core.audio.tick();
          sessionLaps.push(Math.round(elapsedMs));
          st.laps = sessionLaps.slice();
          writeStore(KEYS.sw, st);
          paintLaps();
        });

        decBtn.addEventListener("click", function () {
          Core.audio.click();
          st.showDecimals = !st.showDecimals;
          writeStore(KEYS.sw, st);
          decBtn.textContent = st.showDecimals ? "소수점 ON" : "소수점 OFF";
          decBtn.classList.toggle("is-active", st.showDecimals);
          paintClock();
        });

        resetBtn.addEventListener("click", function () {
          Core.audio.click();
          running = false;
          if (raf) cancelAnimationFrame(raf);
          raf = null;
          elapsedMs = 0;
          lastTen = 0;
          sessionLaps = [];
          st.laps = [];
          writeStore(KEYS.sw, st);
          toggleBtn.textContent = "시작";
          toggleBtn.className = "sb-btn sb-btn-primary";
          paintLaps();
          paintClock();
        });

        big.stage.append(display, lapStrip);
        big.foot.append(toggleBtn, lapBtn, decBtn, resetBtn);
        window.requestAnimationFrame(paintClock);
      }
    };
  }

  /* ==========================================================================
   * 3. 운동 주사위 (3D 입체 정육면체 바운스 굴림 · 팝업 없이 한 화면 결과 유지)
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

        var arena = mk("div", "sbe-dice-arena");
        var stage3d = mk("div", "sbe-dice-stage3d");
        var lanes = [];
        for (var i = 0; i < st.count; i++) {
          var ln = createCubeLane(i === 1);
          lanes.push(ln);
          stage3d.appendChild(ln.lane);
        }

        var resultBar = mk("div", "sbe-dice-result-bar");
        var eqEl = mk("div", "sbe-dice-eq", st.count === 2 ? "주사위 2개 준비 완료" : "주사위 1개 준비 완료");
        var missionEl = mk("div", "sbe-dice-mission", "아래 '굴리기' 버튼을 눌러 주세요!");
        resultBar.append(eqEl, missionEl);
        arena.append(stage3d, resultBar);

        var rollBtn = mk("button", "sb-btn sb-btn-primary", "🎲 굴리기");
        rollBtn.type = "button";
        rollBtn.style.minWidth = "168px";

        var big = Core.openBigScreen({
          tight: true,
          isRunning: function () { return rolling; },
          onExit: onExit,
          onCleanup: function () {
            rolling = false;
            rafs.forEach(function (id) { cancelAnimationFrame(id); });
            rafs = [];
          }
        });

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

            // 3단 탄성 포물선 바운스
            var bounceY = 0;
            if (t < 0.5) {
              var p1 = t / 0.5;
              bounceY = Math.sin(p1 * Math.PI) * 115;
            } else if (t < 0.78) {
              if (!bounced1) { bounced1 = true; Core.audio.diceBounce(0.45); }
              var p2 = (t - 0.5) / 0.28;
              bounceY = Math.sin(p2 * Math.PI) * 58;
            } else if (t < 0.94) {
              if (!bounced2) { bounced2 = true; Core.audio.diceBounce(0.25); }
              var p3 = (t - 0.78) / 0.16;
              bounceY = Math.sin(p3 * Math.PI) * 18;
            } else {
              var settle = (t - 0.94) / 0.06;
              rx = endX - 12 * settle;
              ry = endY + 14 * settle;
            }

            var driftX = Math.sin(t * Math.PI * 2) * (1 - t) * 26 * dirSign;
            laneObj.body.style.transform = "translate3d(" + driftX.toFixed(1) + "px, " + (-bounceY).toFixed(1) + "px, 0)";
            laneObj.cube.style.transform = "rotateX(" + rx.toFixed(1) + "deg) rotateY(" + ry.toFixed(1) + "deg)";
            var sc = Math.max(0.45, 1 - bounceY / 260);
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
          eqEl.textContent = "굴리는 중...";
          missionEl.textContent = "어떤 운동이 나올까요?";
          Core.audio.diceBounce(0.5);

          var results = [];
          var finished = 0;
          lanes.forEach(function (ln, idx) {
            var val = randInt(1, 6);
            results.push(val);
            animateDie(ln, val, idx * 90, 1650 + idx * 140, idx === 0 ? 1 : -1, function () {
              finished++;
              if (finished === lanes.length) {
                rolling = false;
                rollBtn.disabled = false;
                var sum = results.reduce(function (a, b) { return a + b; }, 0);
                var mission = (st.missions[sum] || DEFAULT_MISSIONS[sum] || "운동 미션!").trim();
                eqEl.textContent = results.length === 2 ? (results[0] + " + " + results[1] + " = " + sum) : ("나온 눈: " + sum);
                missionEl.textContent = mission;
                Core.fitTextInBox(missionEl, resultBar, { min: 30, max: 66, singleLine: true, padX: 0.94, padY: 0.62 });
                Core.audio.fanfare();
              }
            });
          });
        }

        rollBtn.addEventListener("click", doRoll);
        big.stage.appendChild(arena);
        big.foot.appendChild(rollBtn);
      }
    };
  }

  /* ==========================================================================
   * 4. 추첨·조 편성 (넓은 명단 · 팀 카드 학생 이름 자동 대형 확대)
   * ======================================================================== */
  function buildDraw() {
    var SAMPLE_12 = ["김민준", "이서연", "박도윤", "최지우", "정하준", "강서윤", "조예준", "윤하은", "장시우", "임지아", "한유준", "오채원"];
    var st = readStore(KEYS.draw, {
      mode: "single",
      teamCount: 2,
      excludePicked: false,
      rosterText: SAMPLE_12.slice(0, 8).join("\n")
    });

    function parseRoster(txt) {
      return String(txt || "")
        .split(/[\n,]+/)
        .map(function (s) { return s.trim(); })
        .filter(Boolean);
    }

    var TEAM_COLORS = ["#38bdf8", "#fb7185", "#facc15", "#34d399", "#a78bfa", "#fb923c"];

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
          writeStore(KEYS.draw, st);
          rerender();
        });

        var bTeam = mk("button", "sb-btn sbe-mode-btn" + (st.mode === "team" ? " is-active" : ""), "👥 팀 나누기");
        bTeam.type = "button";
        bTeam.addEventListener("click", function () {
          Core.audio.click();
          st.mode = "team";
          writeStore(KEYS.draw, st);
          rerender();
        });

        r1.append(bSingle, bTeam);

        if (st.mode === "single") {
          var bEx = mk("button", "sb-btn sbe-mode-btn" + (st.excludePicked ? " is-active" : ""), st.excludePicked ? "뽑힌 사람 제외 켜짐" : "뽑힌 사람 제외 꺼짐");
          bEx.type = "button";
          bEx.addEventListener("click", function () {
            Core.audio.click();
            st.excludePicked = !st.excludePicked;
            writeStore(KEYS.draw, st);
            rerender();
          });
          r1.appendChild(bEx);
        } else {
          [2, 3, 4, 5, 6].forEach(function (cnt) {
            var bt = mk("button", "sb-btn sbe-chip-btn" + (st.teamCount === cnt ? " is-active" : ""), cnt + "팀");
            bt.type = "button";
            bt.style.minWidth = "76px";
            bt.addEventListener("click", function () {
              Core.audio.click();
              st.teamCount = cnt;
              writeStore(KEYS.draw, st);
              rerender();
            });
            r1.appendChild(bt);
          });
        }
        c1.appendChild(r1);

        // 카드 2: 전체 가로 폭 참가자 명단
        var c2 = mk("div", "sb-setting-card");
        var head2 = mk("div", "sb-setting-card-head");
        var countTitle = mk("h3", "sb-setting-card-title", "참가자 명단 (현재 " + names.length + "명 · 줄바꿈 또는 쉼표 구분)");
        var btnGroup2 = mk("div", "");
        btnGroup2.style.display = "flex";
        btnGroup2.style.gap = "8px";

        var loadRosterBtn = mk("button", "sb-btn sb-btn-primary", "📋 출석부 명단 불러오기");
        loadRosterBtn.type = "button";
        loadRosterBtn.style.height = "38px";
        loadRosterBtn.style.fontSize = "14px";
        loadRosterBtn.addEventListener("click", function () {
          Core.audio.click();
          var token = "";
          try { token = sessionStorage.getItem("dojo-spec-session") || ""; } catch (_e) {}
          var headers = token ? { "X-Spec-Session": token } : {};
          fetch("/api/spec/roster", { headers: headers })
            .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
            .then(function (data) {
              var list = Array.isArray(data.names) ? data.names : (Array.isArray(data.roster) ? data.roster : []);
              if (list.length) {
                st.rosterText = list.map(function (n) { return String(n).replace(/\([^)]*\)/g, "").trim(); }).filter(Boolean).join(", ");
                writeStore(KEYS.draw, st);
                Core.toast("출석부 명단 " + list.length + "명을 불러왔습니다.");
                rerender();
              } else {
                Core.toast("불러올 출석부 명단이 없습니다.");
              }
            })
            .catch(function () {
              Core.toast("출석부 연동은 코치 로그인 후 사용 가능합니다.");
            });
        });

        var sampleBtn = mk("button", "sb-btn sb-btn-ghost", "샘플 12명 채우기");
        sampleBtn.type = "button";
        sampleBtn.style.height = "38px";
        sampleBtn.style.fontSize = "14px";
        sampleBtn.addEventListener("click", function () {
          Core.audio.click();
          st.rosterText = SAMPLE_12.join(", ");
          writeStore(KEYS.draw, st);
          rerender();
        });

        btnGroup2.append(loadRosterBtn, sampleBtn);
        head2.append(countTitle, btnGroup2);

        var ta = mk("textarea", "sbe-textarea sbe-roster-area");
        ta.value = st.rosterText;
        ta.placeholder = "학생 이름을 쉼표(,) 또는 줄바꿈으로 입력하세요.";
        ta.addEventListener("input", function () {
          st.rosterText = ta.value;
          writeStore(KEYS.draw, st);
          countTitle.textContent = "참가자 명단 (현재 " + parseRoster(st.rosterText).length + "명 · 줄바꿈 또는 쉼표 구분)";
        });

        var chips = mk("div", "sbe-roster-chips");
        names.slice(0, 24).forEach(function (nm) {
          chips.appendChild(mk("span", "sbe-roster-chip", nm));
        });

        c2.append(head2, ta, chips);
        host.append(c1, c2);
        return null;
      },

      mountBig: function (onExit) {
        var pool = parseRoster(st.rosterText);
        if (!pool.length) pool = SAMPLE_12.slice(0, 8);
        var remaining = pool.slice();
        var spinning = false;
        var spinTimer = null;

        var display = mk("div", "sb-big-display", st.mode === "single" ? "?" : (st.teamCount + "팀 편성"));
        var actionBtn = mk("button", "sb-btn sb-btn-primary", st.mode === "single" ? "뽑기" : "조 편성");
        actionBtn.type = "button";
        actionBtn.style.minWidth = "140px";

        var big = Core.openBigScreen({
          isRunning: function () { return spinning; },
          onExit: onExit,
          onCleanup: function () {
            spinning = false;
            window.clearTimeout(spinTimer);
          }
        });

        function resetIdle() {
          spinning = false;
          window.clearTimeout(spinTimer);
          display.textContent = st.mode === "single" ? "?" : (st.teamCount + "팀 편성");
          Core.fitTextInBox(display, big.stage, { min: 64, max: 360, singleLine: true, padX: 0.86, padY: 0.82 });
        }

        function doSingleDraw() {
          if (spinning) return;
          if (!remaining.length) remaining = pool.slice();
          spinning = true;
          var steps = 14;
          var idx = 0;

          function step() {
            if (!spinning) return;
            var pick = remaining[randInt(0, remaining.length - 1)];
            display.textContent = pick;
            Core.fitTextInBox(display, big.stage, { min: 64, max: 340, singleLine: true, padX: 0.84, padY: 0.8 });
            Core.audio.tick();
            idx++;
            if (idx < steps) {
              spinTimer = window.setTimeout(step, 55 + idx * 14);
            } else {
              spinning = false;
              var winIdx = randInt(0, remaining.length - 1);
              var winner = remaining[winIdx];
              if (st.excludePicked) remaining.splice(winIdx, 1);
              Core.audio.fanfare();
              big.showResult({
                title: winner,
                singleLine: true,
                onRetry: resetIdle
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

              // 팀 수·인원수에 맞춰 학생 이름 글씨 자동 대형 확대 (제6 원칙 보완)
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
                  var pill = mk("span", "sbe-member-pill", name);
                  pill.style.fontSize = fontPx + "px";
                  mWrap.appendChild(pill);
                });
                card.appendChild(mWrap);
                grid.appendChild(card);
              });
              resMain.appendChild(grid);
            },
            onRetry: resetIdle
          });
        }

        actionBtn.addEventListener("click", function () {
          if (st.mode === "single") doSingleDraw();
          else doTeamDraw();
        });

        big.stage.appendChild(display);
        big.foot.appendChild(actionBtn);
        window.requestAnimationFrame(resetIdle);
      }
    };
  }

  /* ==========================================================================
   * 5. 반응 도전 (상단 HUD 안전 분리 · 8자 이내 1줄 우선 · 파랑 강조 통일)
   * ======================================================================== */
  function buildReaction() {
    var DEFAULT_MOVES = ["앞차기", "돌려차기", "제자리 점프", "앉았다 일어나기", "만세", "버피", "왼손 들기", "오른손 들기"];
    var st = readStore(KEYS.reaction, { duration: 60, interval: 3, moves: DEFAULT_MOVES.slice() });
    if (!Array.isArray(st.moves) || !st.moves.length) st.moves = DEFAULT_MOVES.slice();

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";

        var c1 = mk("div", "sb-setting-card");
        c1.appendChild(mk("h3", "sb-setting-card-title", "제한 시간 (10초 단위)"));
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
        r1.append(bMinus, dig, bPlus);
        c1.appendChild(r1);

        var c2 = mk("div", "sb-setting-card");
        c2.appendChild(mk("h3", "sb-setting-card-title", "동작 전환 간격"));
        var r2 = mk("div", "sbe-btn-group");
        [2, 3, 4, 5].forEach(function (sec) {
          var b = mk("button", "sb-btn sbe-chip-btn" + (st.interval === sec ? " is-active" : ""), sec + "초마다");
          b.type = "button";
          b.addEventListener("click", function () {
            Core.audio.click();
            st.interval = sec;
            writeStore(KEYS.reaction, st);
            rerender();
          });
          r2.appendChild(b);
        });
        c2.appendChild(r2);

        var c3 = mk("div", "sb-setting-card");
        c3.appendChild(mk("h3", "sb-setting-card-title", "반응 동작 목록 (" + st.moves.length + "개)"));
        var tags = mk("div", "sbe-tag-list");
        st.moves.forEach(function (mv, idx) {
          var item = mk("span", "sbe-tag-item");
          item.appendChild(document.createTextNode(mv));
          var del = mk("button", "sbe-tag-del", "✕");
          del.type = "button";
          del.addEventListener("click", function () {
            if (st.moves.length <= 2) return;
            Core.audio.click();
            st.moves.splice(idx, 1);
            writeStore(KEYS.reaction, st);
            rerender();
          });
          item.appendChild(del);
          tags.appendChild(item);
        });

        var addRow = mk("div", "sbe-btn-group");
        var inp = mk("input", "sbe-input");
        inp.type = "text";
        inp.placeholder = "새 동작 입력 (예: 뒤차기)";
        inp.style.width = "260px";
        var addBtn = mk("button", "sb-btn sb-btn-primary", "추가");
        addBtn.type = "button";
        addBtn.addEventListener("click", function () {
          var v = inp.value.trim();
          if (!v) return;
          Core.audio.click();
          st.moves.push(v);
          writeStore(KEYS.reaction, st);
          rerender();
        });
        var rstBtn = mk("button", "sb-btn sb-btn-ghost", "기본값 복원");
        rstBtn.type = "button";
        rstBtn.addEventListener("click", function () {
          Core.audio.click();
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
        var running = false;
        var remSec = st.duration;
        var secTimer = null;
        var moveTimer = null;
        var lastMove = "";

        var hudPill = mk("div", "sb-big-hud-pill", "남은 시간 " + formatMMSS(remSec));
        var display = mk("div", "sb-big-display", "준비");
        var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
        toggleBtn.type = "button";

        var big = Core.openBigScreen({
          hasHud: true,
          isRunning: function () { return running; },
          onExit: onExit,
          onCleanup: function () {
            running = false;
            window.clearInterval(secTimer);
            window.clearInterval(moveTimer);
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

        function resetGame() {
          running = false;
          window.clearInterval(secTimer);
          window.clearInterval(moveTimer);
          remSec = st.duration;
          hudPill.textContent = "남은 시간 " + formatMMSS(remSec);
          toggleBtn.textContent = "시작";
          toggleBtn.className = "sb-btn sb-btn-primary";
          paintText("준비", false);
        }

        function nextMove() {
          var pool = st.moves.length > 1 ? st.moves.filter(function (m) { return m !== lastMove; }) : st.moves;
          var pick = pool[randInt(0, pool.length - 1)] || "앞차기";
          lastMove = pick;
          Core.audio.tick();
          paintText(pick, true);
        }

        toggleBtn.addEventListener("click", function () {
          if (running) {
            Core.audio.click();
            resetGame();
            return;
          }
          running = true;
          remSec = st.duration;
          hudPill.textContent = "남은 시간 " + formatMMSS(remSec);
          toggleBtn.textContent = "정지";
          toggleBtn.className = "sb-btn sb-btn-danger";
          Core.audio.start();
          nextMove();
          moveTimer = window.setInterval(nextMove, st.interval * 1000);
          secTimer = window.setInterval(function () {
            remSec--;
            hudPill.textContent = "남은 시간 " + formatMMSS(remSec);
            if (remSec <= 3 && remSec > 0) Core.audio.warnTick();
            if (remSec <= 0) {
              running = false;
              window.clearInterval(secTimer);
              window.clearInterval(moveTimer);
              Core.audio.endChime(true);
              big.showResult({
                title: "시간 종료!",
                singleLine: true,
                onRetry: resetGame
              });
            }
          }, 1000);
        });

        big.hud.appendChild(hudPill);
        big.stage.appendChild(display);
        big.foot.appendChild(toggleBtn);
        window.requestAnimationFrame(resetGame);
      }
    };
  }

  /* ==========================================================================
   * 6. 폭탄 게임 (최소/최대 양방향 -5/+5초 완비 · window.clearTimeout 안전)
   * ======================================================================== */
  function buildBomb() {
    var st = readStore(KEYS.bomb, { minSec: 8, maxSec: 35, tickSound: true });

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";

        var c1 = mk("div", "sb-setting-card");
        c1.appendChild(mk("h3", "sb-setting-card-title", "폭발 시간 범위 (무작위 추첨)"));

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
            writeStore(KEYS.bomb, st);
            rerender();
          });
          return b;
        }

        adjRow.append(
          mkAdj("최소 -5초", function () { st.minSec = Math.max(3, st.minSec - 5); }),
          mkAdj("최소 +5초", function () { st.minSec = Math.min(st.maxSec - 2, st.minSec + 5); }),
          mk("span", "sbe-bomb-range", st.minSec + "초 ~ " + st.maxSec + "초"),
          mkAdj("최대 -5초", function () { st.maxSec = Math.max(st.minSec + 2, st.maxSec - 5); }),
          mkAdj("최대 +5초", function () { st.maxSec = Math.min(180, st.maxSec + 5); })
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
        r2.append(tickBtn, testBtn);
        c2.appendChild(r2);

        host.append(c1, c2);
        return null;
      },

      mountBig: function (onExit) {
        var running = false;
        var boomTimer = null;
        var tickTimer = null;

        var display = mk("div", "sb-big-display", "폭탄 게임");
        var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
        toggleBtn.type = "button";

        var big = Core.openBigScreen({
          isRunning: function () { return running; },
          onExit: onExit,
          onCleanup: function () {
            running = false;
            window.clearTimeout(boomTimer);
            window.clearTimeout(tickTimer);
          }
        });

        function paintMain(txt, color) {
          display.textContent = txt;
          display.style.color = color || "#ffffff";
          Core.fitTextInBox(display, big.stage, { min: 64, max: 340, singleLine: true, padX: 0.88, padY: 0.8 });
        }

        function resetBomb() {
          running = false;
          window.clearTimeout(boomTimer);
          window.clearTimeout(tickTimer);
          toggleBtn.textContent = "시작";
          toggleBtn.className = "sb-btn sb-btn-primary";
          paintMain("폭탄 게임", "#ffffff");
        }

        toggleBtn.addEventListener("click", function () {
          if (running) {
            Core.audio.click();
            resetBomb();
            return;
          }
          running = true;
          toggleBtn.textContent = "정지";
          toggleBtn.className = "sb-btn sb-btn-danger";
          Core.audio.start();
          paintMain("넘기세요!", "#facc15");

          var totalMs = randInt(st.minSec * 1000, st.maxSec * 1000);
          var endAt = performance.now() + totalMs;

          function scheduleTick() {
            if (!running) return;
            var rem = endAt - performance.now();
            if (rem <= 0) return;
            if (st.tickSound) Core.audio.tick();
            var ratio = Math.max(0, Math.min(1, rem / totalMs));
            var delay = Math.max(110, Math.round(110 + ratio * 480));
            tickTimer = window.setTimeout(scheduleTick, delay);
          }
          scheduleTick();

          boomTimer = window.setTimeout(function () {
            if (!running) return;
            running = false;
            window.clearTimeout(tickTimer);
            Core.audio.explosion();
            big.showResult({
              title: "펑!!",
              color: "#fb7185",
              singleLine: true,
              onRetry: resetBomb
            });
          }, totalMs);
        });

        big.stage.appendChild(display);
        big.foot.appendChild(toggleBtn);
        window.requestAnimationFrame(resetBomb);
      }
    };
  }

  /* ==========================================================================
   * 7. 차량 추적 (공기계 QR 연결 모달 · 단일 카드 중앙 배치)
   * ======================================================================== */
  function buildVehicle() {
    var vehicles = [{ id: "bus-1", name: "1호차", memo: "스타렉스", token: "demo", live: null }];
    var serverConnected = false;

    function fetchVehicles(cb) {
      fetch("/api/vehicles", { cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
        .then(function (data) {
          serverConnected = true;
          if (Array.isArray(data.vehicles)) vehicles = data.vehicles;
          cb();
        })
        .catch(function () {
          serverConnected = false;
          cb();
        });
    }

    return {
      mountSetting: function (host, rerender) {
        host.innerHTML = "";
        var alive = true;

        var c1 = mk("div", "sb-setting-card");
        var headTitle = mk("h3", "sb-setting-card-title", "실시간 차량 추적 (" + (serverConnected ? "서버 연결됨" : "연결 확인 중") + " · 기준: 아이퍼스트 태권도)");
        c1.appendChild(headTitle);

        var grid = mk("div", "sbe-veh-grid");
        function drawCards() {
          grid.innerHTML = "";
          vehicles.forEach(function (v) {
            var card = mk("div", "sbe-veh-card");
            var top = mk("div", "sbe-veh-top");
            top.append(
              mk("div", "sbe-veh-name", "🚌 " + (v.name || "차량")),
              mk("span", "sbe-veh-status", v.live && v.live.updatedAt ? "GPS 수신 중" : "GPS 대기 중")
            );
            var memo = mk("div", "", v.memo || "");
            memo.style.color = "#94a3b8";
            memo.style.fontWeight = "700";

            var acts = mk("div", "");
            acts.style.display = "flex";
            acts.style.gap = "8px";

            var qrBtn = mk("button", "sb-btn sb-btn-primary", "📱 공기계 QR 연결");
            qrBtn.type = "button";
            qrBtn.style.height = "40px";
            qrBtn.addEventListener("click", function () {
              Core.audio.click();
              var u = new URL("/vehicle-gps", window.location.origin);
              u.searchParams.set("id", v.id || "bus-1");
              if (v.token) u.searchParams.set("token", v.token);
              Core.showQrModal("🚌 " + (v.name || "차량") + " 공기계 QR 연결", u.href, "차량 공기계 카메라로 QR을 스캔해 GPS를 켜주세요");
            });

            var delBtn = mk("button", "sb-btn sb-btn-danger", "삭제");
            delBtn.type = "button";
            delBtn.style.height = "40px";
            delBtn.addEventListener("click", function () {
              Core.audio.click();
              if (serverConnected && v.id) {
                fetch("/api/vehicles/" + encodeURIComponent(v.id), { method: "DELETE" })
                  .finally(function () { fetchVehicles(function () { if (alive) rerender(); }); });
              } else {
                vehicles = vehicles.filter(function (x) { return x !== v; });
                rerender();
              }
            });

            acts.append(qrBtn, delBtn);
            card.append(top, memo, acts);
            grid.appendChild(card);
          });
        }
        drawCards();

        var addRow = mk("div", "sbe-btn-group");
        var nameIn = mk("input", "sbe-input");
        nameIn.placeholder = "새 차량 이름 (예: 2호차)";
        nameIn.style.width = "220px";
        var memoIn = mk("input", "sbe-input");
        memoIn.placeholder = "메모 (예: 오후 하원)";
        memoIn.style.width = "220px";
        var addBtn = mk("button", "sb-btn sb-btn-primary", "+ 차량 등록");
        addBtn.type = "button";
        addBtn.addEventListener("click", function () {
          var nm = nameIn.value.trim();
          if (!nm) return;
          Core.audio.click();
          if (serverConnected) {
            fetch("/api/vehicles", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: nm, memo: memoIn.value.trim() })
            }).finally(function () { fetchVehicles(function () { if (alive) rerender(); }); });
          } else {
            vehicles.push({ id: "bus-" + Date.now(), name: nm, memo: memoIn.value.trim(), token: "local" });
            rerender();
          }
        });
        addRow.append(nameIn, memoIn, addBtn);

        c1.append(grid, addRow);
        host.appendChild(c1);

        fetchVehicles(function () {
          if (!alive) return;
          headTitle.textContent = "실시간 차량 추적 (" + (serverConnected ? "서버 연결됨" : "오프라인 대기") + " · 기준: 아이퍼스트 태권도)";
          drawCards();
        });

        return function () { alive = false; };
      },

      mountBig: function (onExit) {
        var zoom = 16;
        var poll = null;

        var wrap = mk("div", "sbe-veh-map-wrap");
        var mapInfo = mk("div", "sb-big-display", "🚌 실시간 차량 위치 수신 대기 중");
        mapInfo.style.fontSize = "34px";
        mapInfo.style.color = "#e2e8f0";
        mapInfo.style.padding = "24px";

        var zoomBox = mk("div", "sbe-veh-zoom");
        var zIn = mk("button", "sb-btn sb-btn-primary", "+ 확대");
        zIn.type = "button";
        var zOut = mk("button", "sb-btn", "- 축소");
        zOut.type = "button";
        zIn.addEventListener("click", function () { Core.audio.click(); zoom = Math.min(18, zoom + 1); Core.toast("지도 확대 (레벨 " + zoom + ")"); });
        zOut.addEventListener("click", function () { Core.audio.click(); zoom = Math.max(12, zoom - 1); Core.toast("지도 축소 (레벨 " + zoom + ")"); });
        zoomBox.append(zIn, zOut);
        wrap.append(mapInfo, zoomBox);

        var qrFootBtn = mk("button", "sb-btn sb-btn-primary", "📱 공기계 QR 연결");
        qrFootBtn.type = "button";
        qrFootBtn.addEventListener("click", function () {
          Core.audio.click();
          var v = vehicles[0] || { id: "bus-1", name: "1호차", token: "" };
          var u = new URL("/vehicle-gps", window.location.origin);
          u.searchParams.set("id", v.id);
          if (v.token) u.searchParams.set("token", v.token);
          Core.showQrModal("🚌 " + v.name + " 공기계 QR", u.href, "공기계에서 QR을 스캔하면 실시간 위치가 전송됩니다");
        });

        var big = Core.openBigScreen({
          onExit: onExit,
          onCleanup: function () { window.clearInterval(poll); }
        });

        function refreshLive() {
          fetchVehicles(function () {
            var active = vehicles.filter(function (v) { return v.live && v.live.lat; });
            if (active.length) {
              mapInfo.textContent = active.map(function (v) {
                return "🚌 " + v.name + " (" + Number(v.live.lat).toFixed(4) + ", " + Number(v.live.lng).toFixed(4) + ")";
              }).join("   |   ");
            } else {
              mapInfo.textContent = "🚌 등록 차량 " + vehicles.length + "대 · 공기계 GPS 송신 대기 중";
            }
          });
        }
        refreshLive();
        poll = window.setInterval(refreshLive, 5000);

        big.stage.appendChild(wrap);
        big.foot.appendChild(qrFootBtn);
      }
    };
  }

  /* ==========================================================================
   * 8. 와이파이 QR
   * ======================================================================== */
  function buildWifi() {
    var st = readStore(KEYS.wifi, { ssid: "iFirst_Dojang", password: "", security: "WPA", showPw: true });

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
        pwIn.value = st.password;
        pwIn.placeholder = "비밀번호";
        pwIn.style.width = "260px";
        pwIn.addEventListener("input", function () {
          st.password = pwIn.value;
          writeStore(KEYS.wifi, st);
        });

        r1.append(ssidIn, pwIn);

        var r2 = mk("div", "sbe-btn-group");
        [["WPA", "WPA/WPA2"], ["nopass", "비밀번호 없음"]].forEach(function (opt) {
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

        var showBtn = mk("button", "sb-btn sbe-mode-btn" + (st.showPw ? " is-active" : ""), st.showPw ? "큰화면 비밀번호 표시" : "큰화면 비밀번호 숨김");
        showBtn.type = "button";
        showBtn.addEventListener("click", function () {
          Core.audio.click();
          st.showPw = !st.showPw;
          writeStore(KEYS.wifi, st);
          rerender();
        });
        r2.appendChild(showBtn);

        c1.append(r1, r2);
        host.appendChild(c1);
        return null;
      },

      mountBig: function (onExit) {
        var big = Core.openBigScreen({ onExit: onExit });
        var wrap = mk("div", "sbe-wifi-big");
        var qrCard = mk("div", "sbe-wifi-qr-card");
        var url = Core.makeQrDataUrl(wifiPayload());
        if (url) {
          var img = document.createElement("img");
          img.src = url;
          img.alt = "와이파이 QR";
          qrCard.appendChild(img);
        } else {
          qrCard.appendChild(mk("div", "", "QR 코드를 생성할 수 없습니다."));
        }
        var pwLine = mk("div", "sbe-wifi-pw", st.showPw && st.password ? ("비밀번호: " + st.password) : "카메라로 QR을 스캔해 바로 접속하세요");
        wrap.append(
          qrCard,
          mk("div", "sbe-wifi-ssid", "📶 " + (st.ssid || "와이파이")),
          pwLine
        );
        big.stage.appendChild(wrap);
        if (st.password) {
          var pwToggle = mk("button", "sb-btn", st.showPw ? "비밀번호 숨기기" : "비밀번호 보기");
          pwToggle.type = "button";
          pwToggle.addEventListener("click", function () {
            Core.audio.click();
            st.showPw = !st.showPw;
            writeStore(KEYS.wifi, st);
            pwLine.textContent = st.showPw ? ("비밀번호: " + st.password) : "카메라로 QR을 스캔해 바로 접속하세요";
            pwToggle.textContent = st.showPw ? "비밀번호 숨기기" : "비밀번호 보기";
          });
          big.foot.appendChild(pwToggle);
        }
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
        cleanup = tool.mountSetting(host, renderSelf);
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
