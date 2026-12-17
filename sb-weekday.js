/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 요일별 수업 (월~금) 통합 모듈 (sb-weekday.js)
 * 기준: RULES.md (v88 / 20261217-sb7)
 * ========================================================================== */
(function () {
  "use strict";

  var Core = window.SB_Core;
  if (!Core || !Core.isActive) return;

  function mk(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = String(text);
    return el;
  }

  function readStore(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return Object.assign({}, fallback);
      return Object.assign({}, fallback, JSON.parse(raw) || {});
    } catch (_e) {
      return Object.assign({}, fallback);
    }
  }

  function writeStore(key, val) {
    try { window.localStorage.setItem(key, JSON.stringify(val)); } catch (_e) {}
  }

  function formatMMSS(sec) {
    var s = Math.max(0, Math.ceil(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  function randInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  function shuffle(arr) {
    var c = arr.slice();
    for (var i = c.length - 1; i > 0; i--) {
      var j = randInt(0, i);
      var t = c[i]; c[i] = c[j]; c[j] = t;
    }
    return c;
  }

  /* ==========================================================================
   * 1. 월요일 (체력) — 인터벌 · 서킷 · 셔틀런 · 운동 룰렛 · 왕중왕전
   * ======================================================================== */
  function buildMonday() {
    var activeSub = "interval";

    /* 인터벌·서킷 설정 분리 (옛 monday-interval.js 기준 계승)
       인터벌: 운동별 시간, 휴식 없이 바로 다음 운동, 반복 1~30회.
       서킷: 운동별 시간·목표(선택), 운동 후 휴식(0~300초), 반복 1~30회. */
    var INT_MAX_EX = 12;
    function clampNum(v, min, max, fb) {
      var n = Math.round(Number(v));
      return isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
    }
    function normEx(raw, fbSec) {
      if (raw && typeof raw === "object") {
        return {
          name: String(raw.name || "").trim().slice(0, 40),
          seconds: clampNum(raw.seconds != null ? raw.seconds : raw.work, 5, 600, fbSec || 30),
          goal: String(raw.goal != null ? raw.goal : (raw.reps ? raw.reps + "회" : "")).trim().slice(0, 40)
        };
      }
      var text = String(raw || "").trim();
      var m = text.match(/^(.*?)[\s·,]*(\d{1,3})\s*초$/);
      if (m) return { name: m[1].trim(), seconds: clampNum(m[2], 5, 600, 30), goal: "" };
      m = text.match(/^(.*?)\s*(\d{1,3})\s*회$/);
      if (m) return { name: m[1].trim(), seconds: fbSec || 30, goal: m[2] + "회" };
      return { name: text, seconds: fbSec || 30, goal: "" };
    }
    function normModeCfg(raw, def) {
      var r = raw && typeof raw === "object" ? raw : {};
      var fbSec = clampNum(r.workSec != null ? r.workSec : r.work, 5, 600, 30);
      var list = Array.isArray(r.exercises) && r.exercises.length
        ? r.exercises.slice(0, INT_MAX_EX).map(function (x) { return normEx(x, fbSec); })
        : def.exercises.map(function (x) { return normEx(x, 30); });
      if (!list.length) list = def.exercises.map(function (x) { return normEx(x, 30); });
      return {
        repeats: clampNum(r.repeats != null ? r.repeats : r.rounds, 1, 30, def.repeats),
        restSec: clampNum(r.restSec != null ? r.restSec : r.rest, 0, 300, def.restSec),
        countVoice: r.countVoice !== false,
        presetId: typeof r.presetId === "string" ? r.presetId : "",
        exercises: list
      };
    }
    function normModeState(raw, def) {
      var st = normModeCfg(raw, def);
      st.customPresets = (raw && Array.isArray(raw.customPresets) ? raw.customPresets : [])
        .filter(function (x) { return x && x.id && x.name && x.cfg; }).slice(0, 8)
        .map(function (x) {
          return { id: String(x.id), name: String(x.name).slice(0, 24), cfg: normModeCfg(x.cfg, def) };
        });
      return st;
    }
    var INT_DEFAULTS = {
      interval: { repeats: 4, restSec: 0, countVoice: true, presetId: "", exercises: [
        { name: "천천히 달리기", seconds: 30, goal: "" },
        { name: "빠른 달리기", seconds: 20, goal: "" }
      ] },
      circuit: { repeats: 2, restSec: 15, countVoice: true, presetId: "", exercises: [
        { name: "작은 스쿼트", seconds: 30, goal: "" },
        { name: "줄 없이 리듬 점프", seconds: 30, goal: "" },
        { name: "한 발 균형", seconds: 30, goal: "" },
        { name: "가볍게 제자리 걷기", seconds: 30, goal: "" }
      ] }
    };
    var INT_PRESETS = {
      interval: [
        { id: "builtin-run", name: "달리기 인터벌", cfg: { repeats: 4, restSec: 0, exercises: [
          { name: "천천히 달리기", seconds: 30, goal: "" }, { name: "빠른 달리기", seconds: 20, goal: "" } ] } },
        { id: "builtin-fit", name: "체력 인터벌", cfg: { repeats: 3, restSec: 0, exercises: [
          { name: "작은 스쿼트", seconds: 30, goal: "" }, { name: "줄 없이 리듬 점프", seconds: 20, goal: "" },
          { name: "한 발 균형", seconds: 20, goal: "" } ] } }
      ],
      circuit: [
        { id: "builtin-circuit", name: "기본 서킷", cfg: { repeats: 2, restSec: 15, exercises: [
          { name: "작은 스쿼트", seconds: 30, goal: "" }, { name: "줄 없이 리듬 점프", seconds: 30, goal: "" },
          { name: "한 발 균형", seconds: 30, goal: "" }, { name: "가볍게 제자리 걷기", seconds: 30, goal: "" } ] } },
        { id: "builtin-circuit-high", name: "고학년 서킷", cfg: { repeats: 3, restSec: 20, exercises: [
          { name: "버피 테스트", seconds: 30, goal: "" }, { name: "점핑잭", seconds: 30, goal: "" },
          { name: "마운틴 클라이머", seconds: 30, goal: "" }, { name: "스쿼트 점프", seconds: 30, goal: "" },
          { name: "플랭크 버티기", seconds: 30, goal: "" } ] } }
      ]
    };
    function loadModeState(mode) {
      var def = INT_DEFAULTS[mode];
      try {
        var raw = window.localStorage.getItem("ifirst_sb_mon_" + mode + "_v2");
        if (raw) return normModeState(JSON.parse(raw), def);
        /* 옛 공유 설정(v1)은 양쪽으로 각각 복사해 이관하고, 이후에는 따로 저장된다. */
        var legacy = window.localStorage.getItem("ifirst_sb_mon_int_v1");
        if (legacy) return normModeState(JSON.parse(legacy), def);
      } catch (_e) {}
      return normModeState(null, def);
    }
    var intervalSt = loadModeState("interval");
    var circuitSt = loadModeState("circuit");
    function modeSt(isCircuit) { return isCircuit ? circuitSt : intervalSt; }
    function saveMode(isCircuit) {
      writeStore("ifirst_sb_mon_" + (isCircuit ? "circuit" : "interval") + "_v2", modeSt(isCircuit));
    }
    function modeExercises(isCircuit) {
      var list = modeSt(isCircuit).exercises.filter(function (x) { return x && x.name && x.name.trim(); });
      return list.length ? list : [{ name: "제자리 뛰기", seconds: 30, goal: "" }];
    }

    var shuttleSt = readStore("ifirst_sb_mon_shuttle_v1", {
      distance: 10,
      speedMult: 1.0,
      startLevel: 1,
      goal: 0,
      voiceMode: "leg"
    });
    var SHUTTLE_COUNTS = [7, 8, 8, 9, 9, 10, 10, 11, 11, 11, 12, 12, 13, 13, 13, 14, 14, 15, 15, 16, 16];
    var SHUTTLE_SPEEDS = [8, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16, 16.5, 17, 17.5, 18, 18.5];

    var WHEEL_PRESETS = {
      run: {
        name: "달리기 룰렛",
        items: ["제자리 달리기 20초", "무릎 올려 걷기 20초", "옆걸음 왕복 2회", "왕복 달리기 2회", "빠르게 걷기 30초", "지그재그 달리기 2회"]
      },
      strength: {
        name: "근력 룰렛",
        items: ["스쿼트 15회", "팔굽혀펴기 10회", "버피 테스트 10회", "플랭크 30초", "런지 좌우 10회", "윗몸일으키기 15회"]
      },
      flex: {
        name: "유연성 룰렛",
        items: ["앞으로 굽히기 20초", "나비 자세 20초", "다리 찢기 20초", "어깨 스트레칭 20초", "허리 비틀기 좌우", "발목 돌리기 20초"]
      }
    };
    /* 룰렛 편집 보존: 프리셋마다 항목을 따로 저장해, 프리셋을 바꿔도 편집분이 덮이지 않는다.
       옛 저장값(preset+items)은 해당 프리셋의 편집분으로 이관한다. */
    var WHEEL_MIN = 2;
    var WHEEL_MAX = 12;
    function normWheelItems(raw, pk) {
      var list = Array.isArray(raw)
        ? raw.map(function (x) { return String(x == null ? "" : x).slice(0, 40); }).slice(0, WHEEL_MAX)
        : [];
      return list.length >= WHEEL_MIN ? list : WHEEL_PRESETS[pk].items.slice();
    }
    var wheelSt = (function () {
      var raw = null;
      try { raw = JSON.parse(window.localStorage.getItem("ifirst_sb_mon_wheel_v1") || "null"); } catch (_e) {}
      var preset = raw && WHEEL_PRESETS[raw.preset] ? raw.preset : "run";
      var byPreset = {};
      ["run", "strength", "flex"].forEach(function (pk) {
        byPreset[pk] = normWheelItems(raw && raw.byPreset ? raw.byPreset[pk] : null, pk);
      });
      if (raw && !raw.byPreset && Array.isArray(raw.items)) {
        byPreset[preset] = normWheelItems(raw.items, preset);
      }
      return { preset: preset, byPreset: byPreset, items: byPreset[preset] };
    })();
    function saveWheel() {
      wheelSt.items = wheelSt.byPreset[wheelSt.preset];
      writeStore("ifirst_sb_mon_wheel_v1", wheelSt);
    }
    function switchWheelPreset(pk) {
      if (!WHEEL_PRESETS[pk]) return;
      wheelSt.preset = pk;
      wheelSt.items = wheelSt.byPreset[pk];
      saveWheel();
    }
    function wheelEdited(pk) {
      return JSON.stringify(wheelSt.byPreset[pk]) !== JSON.stringify(WHEEL_PRESETS[pk].items);
    }

    var kingSt = readStore("ifirst_sb_mon_king_v1", {
      stepSec: 30,
      moves: ["모아뛰기", "번갈아뛰기", "이중뛰기"]
    });

    var SUBS = [
      ["interval", "🔥 인터벌"],
      ["circuit", "🔁 서킷"],
      ["shuttle", "🏃 셔틀런"],
      ["wheel", "🎡 운동 룰렛"],
      ["king", "👑 왕중왕전"]
    ];

    function mountIntervalBig(isCircuit, onExit) {
      var st = modeSt(isCircuit);
      var list = modeExercises(isCircuit);
      var running = false;
      var paused = false;
      var phase = "work"; // work | rest (rest는 서킷에서만)
      var exIdx = 0;
      var roundIdx = 0;
      var remSec = list[0].seconds;
      var timer = null;

      var wrap = mk("div", "sbw-interval-stage");
      var badge = mk("div", "sbw-phase-badge is-work", isCircuit ? "서킷 운동" : "운동");
      var nameEl = mk("div", "sbw-interval-name", list[0].name);
      var goalEl = mk("div", "sbw-interval-goal", "");
      var clockEl = mk("div", "sbw-interval-clock", formatMMSS(remSec));
      wrap.append(nameEl, goalEl, clockEl);

      var hudPill = mk("div", "sb-big-hud-pill", "");
      var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      toggleBtn.type = "button";
      var resetBtn = mk("button", "sb-btn", "처음부터");
      resetBtn.type = "button";

      var big = Core.openBigScreen({
        hasHud: true,
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () {
          running = false;
          window.clearInterval(timer);
        }
      });

      function nextPos() {
        var nIdx = exIdx + 1;
        var nRound = roundIdx;
        if (nIdx >= list.length) { nIdx = 0; nRound++; }
        return { idx: nIdx, round: nRound };
      }
      function isLastPos() {
        return exIdx === list.length - 1 && roundIdx === st.repeats - 1;
      }

      function paint() {
        var cur = list[exIdx] || list[0];
        var nxt = list[nextPos().idx] || list[0];
        var counting = isCircuit && phase === "rest" && remSec <= 5 && remSec >= 1;
        hudPill.textContent = (exIdx + 1) + "/" + list.length + "번째 · " + (roundIdx + 1) + "/" + st.repeats + "반복";
        badge.className = "sbw-phase-badge " + (phase === "work" ? "is-work" : "is-rest");
        badge.textContent = phase === "work" ? (isCircuit ? "서킷 운동" : "운동") : (counting ? "준비하세요" : "휴식");
        nameEl.textContent = phase === "work" ? cur.name : ("다음: " + nxt.name);
        goalEl.textContent = isCircuit
          ? (phase === "work"
            ? (cur.goal ? "목표 " + cur.goal : "")
            : (nxt.goal ? "목표 " + nxt.goal : ""))
          : "";
        clockEl.textContent = formatMMSS(remSec);
        clockEl.classList.toggle("is-countdown", counting);
        Core.fitTextInBox(nameEl, nameEl, { min: 44, max: 155, singleLine: "auto", padX: 0.94, padY: 0.88 });
        if (goalEl.textContent) {
          Core.fitTextInBox(goalEl, goalEl, { min: 22, max: 46, singleLine: true, padX: 0.94, padY: 0.9 });
        }
        Core.fitTextInBox(clockEl, clockEl, { min: 96, max: 350, singleLine: true, padX: 0.92, padY: 0.9, lineHeight: 1.02 });
      }

      function resetAll() {
        running = false;
        paused = false;
        window.clearInterval(timer);
        phase = "work";
        exIdx = 0;
        roundIdx = 0;
        remSec = list[0].seconds;
        toggleBtn.textContent = "시작";
        toggleBtn.className = "sb-btn sb-btn-primary";
        paint();
      }

      function advance() {
        var n = nextPos();
        exIdx = n.idx;
        roundIdx = n.round;
        phase = "work";
        remSec = list[exIdx].seconds;
        Core.audio.start();
      }

      function stepSec() {
        if (!running || paused) return;
        remSec--;
        /* 서킷 휴식은 끝나기 5초 전부터, 운동은 3초 전부터 카운트한다. */
        var countFrom = isCircuit && phase === "rest" ? 5 : 3;
        if (remSec <= countFrom && remSec >= 1) {
          Core.audio.warnTick();
          if (st.countVoice) Core.audio.speak(String(remSec));
        }
        if (remSec <= 0) {
          if (phase === "work") {
            if (isLastPos()) {
              running = false;
              window.clearInterval(timer);
              remSec = 0;
              paint();
              Core.audio.fanfare();
              big.showResult({
                title: "운동 완료!",
                sub: (isCircuit ? "서킷" : "인터벌") + " " + st.repeats + "회 반복 완료",
                singleLine: true,
                onRetry: resetAll
              });
              return;
            }
            if (isCircuit && st.restSec > 0) {
              phase = "rest";
              remSec = st.restSec;
              Core.audio.whistleLong();
              if (st.restSec <= 5 && st.countVoice) Core.audio.speak(String(remSec));
            } else {
              advance(); /* 인터벌은 휴식 없이 바로 다음 운동 */
            }
          } else {
            advance();
          }
        }
        paint();
      }

      toggleBtn.addEventListener("click", function () {
        if (!running) {
          running = true;
          paused = false;
          toggleBtn.textContent = "일시정지";
          toggleBtn.className = "sb-btn sb-btn-danger";
          Core.audio.start();
          if (st.countVoice) Core.audio.speak("시작");
          paint();
          window.clearInterval(timer);
          timer = window.setInterval(stepSec, 1000);
        } else if (!paused) {
          paused = true;
          toggleBtn.textContent = "계속";
          toggleBtn.className = "sb-btn sb-btn-primary";
          Core.audio.click();
        } else {
          paused = false;
          toggleBtn.textContent = "일시정지";
          toggleBtn.className = "sb-btn sb-btn-danger";
          Core.audio.start();
        }
      });

      resetBtn.addEventListener("click", function () {
        Core.audio.click();
        resetAll();
      });

      big.hud.append(badge, hudPill);
      big.stage.appendChild(wrap);
      big.foot.append(toggleBtn, resetBtn);
      window.requestAnimationFrame(paint);
    }

    function mountShuttleBig(onExit) {
      var running = false;
      var completed = 0;
      var legTimer = null;

      function currentLevelInfo(done) {
        var off = done;
        for (var lv = shuttleSt.startLevel; lv <= 21; lv++) {
          var legs = SHUTTLE_COUNTS[lv - 1];
          if (off < legs) return { level: lv, speed: SHUTTLE_SPEEDS[lv - 1], idx: off + 1, legs: legs };
          off -= legs;
        }
        return null;
      }

      var hudPill = mk("div", "sb-big-hud-pill", "");
      var display = mk("div", "sb-big-display", "0");
      var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      toggleBtn.type = "button";
      var resetBtn = mk("button", "sb-btn", "리셋");
      resetBtn.type = "button";

      var big = Core.openBigScreen({
        hasHud: true,
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () {
          running = false;
          window.clearTimeout(legTimer);
        }
      });

      function shownCount() {
        return shuttleSt.voiceMode === "round" ? Math.floor(completed / 2) : completed;
      }

      function paint() {
        var info = currentLevelInfo(completed) || { level: 21, speed: 18.5, idx: 1, legs: 16 };
        hudPill.textContent = info.level + "단계 · " + shuttleSt.distance + "m · " + info.speed + "km/h" + (shuttleSt.goal > 0 ? (" · 목표 " + shuttleSt.goal) : "");
        display.textContent = String(shownCount());
        display.style.color = "#facc15";
        Core.fitTextInBox(display, big.stage, { min: 90, max: 420, singleLine: true, padX: 0.9, padY: 0.82 });
      }

      function resetAll() {
        running = false;
        window.clearTimeout(legTimer);
        completed = 0;
        toggleBtn.textContent = "시작";
        toggleBtn.className = "sb-btn sb-btn-primary";
        paint();
      }

      function scheduleNext() {
        if (!running) return;
        var info = currentLevelInfo(completed);
        if (!info) {
          running = false;
          Core.audio.fanfare();
          big.showResult({ title: "완주 축하!", sub: "총 " + shownCount() + "회 달성", onRetry: resetAll });
          return;
        }
        var ms = Math.max(1200, Math.round((shuttleSt.distance * 3600) / info.speed / shuttleSt.speedMult));
        legTimer = window.setTimeout(function () {
          if (!running) return;
          completed++;
          var cnt = shownCount();
          Core.audio.whistle();
          if (shuttleSt.voiceMode === "leg" || completed % 2 === 0) {
            Core.audio.speak(String(cnt));
          }
          paint();
          if (shuttleSt.goal > 0 && cnt >= shuttleSt.goal) {
            running = false;
            Core.audio.fanfare();
            big.showResult({ title: "목표 달성!", sub: cnt + "회 완료!", onRetry: resetAll });
            return;
          }
          scheduleNext();
        }, ms);
      }

      toggleBtn.addEventListener("click", function () {
        if (running) {
          running = false;
          window.clearTimeout(legTimer);
          toggleBtn.textContent = "계속";
          toggleBtn.className = "sb-btn sb-btn-primary";
          Core.audio.click();
        } else {
          running = true;
          toggleBtn.textContent = "일시정지";
          toggleBtn.className = "sb-btn sb-btn-danger";
          Core.audio.start();
          if (completed === 0) Core.audio.speak("시작");
          scheduleNext();
        }
      });

      resetBtn.addEventListener("click", function () {
        Core.audio.click();
        resetAll();
      });

      big.hud.appendChild(hudPill);
      big.stage.appendChild(display);
      big.foot.append(toggleBtn, resetBtn);
      window.requestAnimationFrame(paint);
    }

    function mountWheelBig(onExit) {
      var COLORS = ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#fb7185", "#60a5fa", "#f472b6", "#2dd4bf", "#fb923c", "#c084fc", "#4ade80", "#facc15"];
      var spinning = false;
      var curAngle = 0;
      var raf = null;

      var wrap = mk("div", "sbw-wheel-wrap");
      var pointer = mk("div", "sbw-wheel-pointer");
      var svgNS = "http://www.w3.org/2000/svg";
      var svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("viewBox", "0 0 560 560");
      svg.setAttribute("class", "sbw-wheel-svg");

      var spinBtn = mk("button", "sbw-wheel-spin-btn", "돌리기");
      spinBtn.type = "button";

      wrap.append(pointer, svg, spinBtn);

      var big = Core.openBigScreen({
        tight: true,
        isRunning: function () { return spinning; },
        onExit: onExit,
        onCleanup: function () {
          spinning = false;
          if (raf) cancelAnimationFrame(raf);
        }
      });

      function drawWheel() {
        var items = wheelSt.items.filter(Boolean);
        if (items.length < 2) items = WHEEL_PRESETS.run.items.slice();
        while (svg.firstChild) svg.removeChild(svg.firstChild);

        var count = items.length;
        var step = 360 / count;
        var cx = 280, cy = 280, r = 258;

        for (var i = 0; i < count; i++) {
          var a1 = (i * step - step / 2 - 90) * Math.PI / 180;
          var a2 = (i * step + step / 2 - 90) * Math.PI / 180;
          var x1 = cx + r * Math.cos(a1);
          var y1 = cy + r * Math.sin(a1);
          var x2 = cx + r * Math.cos(a2);
          var y2 = cy + r * Math.sin(a2);
          var path = document.createElementNS(svgNS, "path");
          path.setAttribute("d", "M " + cx + " " + cy + " L " + x1.toFixed(2) + " " + y1.toFixed(2) + " A " + r + " " + r + " 0 " + (step > 180 ? 1 : 0) + " 1 " + x2.toFixed(2) + " " + y2.toFixed(2) + " Z");
          path.setAttribute("fill", COLORS[i % COLORS.length]);
          path.setAttribute("stroke", "#0b0f1a");
          path.setAttribute("stroke-width", "3.5");
          svg.appendChild(path);

          // 방사형(안→바깥) 배치로 칸 경계선 침범 원천 차단
          var midDeg = i * step;
          var radDeg = midDeg - 90;
          var txt = String(items[i] || "").trim();
          var label = txt.length > 13 ? (txt.slice(0, 12) + "…") : txt;
          var fSize = label.length <= 7 ? 21 : (label.length <= 10 ? 18 : 16);
          if (count >= 10) fSize = Math.min(fSize, 15);

          var text = document.createElementNS(svgNS, "text");
          text.setAttribute("x", String(cx + 158));
          text.setAttribute("y", String(cy));
          text.setAttribute("text-anchor", "middle");
          text.setAttribute("dominant-baseline", "central");
          text.setAttribute("fill", "#0b0f1a");
          text.setAttribute("font-size", String(fSize));
          text.setAttribute("font-weight", "800");
          text.setAttribute("transform", "rotate(" + radDeg.toFixed(2) + " " + cx + " " + cy + ")");
          text.textContent = label;
          svg.appendChild(text);
        }
      }

      drawWheel();

      function spin() {
        if (spinning) return;
        var items = wheelSt.items.filter(Boolean);
        if (items.length < 2) items = WHEEL_PRESETS.run.items.slice();
        spinning = true;
        spinBtn.disabled = true;
        Core.audio.start();

        var winIdx = randInt(0, items.length - 1);
        var step = 360 / items.length;
        var targetNorm = ((360 - winIdx * step) % 360 + 360) % 360;
        var startAngle = curAngle;
        var delta = 360 * 5 + ((targetNorm - (startAngle % 360) + 360) % 360);
        var dur = 3200;
        var t0 = performance.now();
        var lastTickSlice = -1;

        function anim(now) {
          if (!spinning) return;
          var p = Math.min(1, (now - t0) / dur);
          var ease = 1 - Math.pow(1 - p, 4);
          curAngle = startAngle + delta * ease;
          svg.style.transform = "rotate(" + curAngle.toFixed(2) + "deg)";
          var sliceNow = Math.floor((((360 - (curAngle % 360)) % 360) + step / 2) / step) % items.length;
          if (sliceNow !== lastTickSlice) {
            lastTickSlice = sliceNow;
            Core.audio.tick();
          }
          if (p < 1) {
            raf = requestAnimationFrame(anim);
          } else {
            spinning = false;
            spinBtn.disabled = false;
            Core.audio.fanfare();
            big.showResult({
              sub: WHEEL_PRESETS[wheelSt.preset] ? WHEEL_PRESETS[wheelSt.preset].name : "운동 룰렛",
              title: items[winIdx],
              singleLine: "auto",
              retryLabel: "다시 돌리기",
              onRetry: spin
            });
          }
        }
        raf = requestAnimationFrame(anim);
      }

      spinBtn.addEventListener("click", spin);
      big.stage.appendChild(wrap);

      ["run", "strength", "flex"].forEach(function (pk) {
        var b = mk("button", "sb-btn" + (wheelSt.preset === pk ? " is-active" : ""), WHEEL_PRESETS[pk].name);
        b.type = "button";
        b.addEventListener("click", function () {
          if (spinning) return;
          Core.audio.click();
          switchWheelPreset(pk); /* 편집분 보존: 프리셋별 저장 항목을 불러온다 */
          big.foot.querySelectorAll(".sb-btn").forEach(function (x) { x.classList.remove("is-active"); });
          b.classList.add("is-active");
          drawWheel();
        });
        big.foot.appendChild(b);
      });
    }

    function mountKingBig(onExit) {
      var moves = kingSt.moves.filter(Boolean);
      if (!moves.length) moves = ["모아뛰기", "번갈아뛰기", "이중뛰기"];
      var running = false;
      var elapsed = 0;
      var timer = null;

      var hudElapsed = mk("div", "sb-big-hud-pill", "경과 00:00");
      var hudNext = mk("div", "sb-big-hud-pill", "다음 동작까지 " + kingSt.stepSec + "초");
      hudNext.style.color = "#38bdf8";

      var display = mk("div", "sb-big-display", moves[0]);
      var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      toggleBtn.type = "button";
      var resetBtn = mk("button", "sb-btn", "리셋");
      resetBtn.type = "button";
      var winBtn = mk("button", "sb-btn sb-btn-warn", "👑 우승 확정");
      winBtn.type = "button";

      var big = Core.openBigScreen({
        hasHud: true,
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () {
          running = false;
          window.clearInterval(timer);
        }
      });

      function paint() {
        var idx = Math.floor(elapsed / Math.max(5, kingSt.stepSec)) % moves.length;
        var rem = Math.max(5, kingSt.stepSec) - (elapsed % Math.max(5, kingSt.stepSec));
        hudElapsed.textContent = "경과 " + formatMMSS(elapsed);
        hudNext.textContent = "다음 동작까지 " + rem + "초";
        display.textContent = moves[idx];
        display.style.color = "#facc15";
        Core.fitTextInBox(display, big.stage, { min: 64, max: 320, singleLine: "auto", padX: 0.88, padY: 0.8 });
      }

      function resetAll() {
        running = false;
        window.clearInterval(timer);
        elapsed = 0;
        toggleBtn.textContent = "시작";
        toggleBtn.className = "sb-btn sb-btn-primary";
        paint();
      }

      toggleBtn.addEventListener("click", function () {
        if (running) {
          running = false;
          window.clearInterval(timer);
          toggleBtn.textContent = "계속";
          toggleBtn.className = "sb-btn sb-btn-primary";
          Core.audio.click();
        } else {
          running = true;
          toggleBtn.textContent = "일시정지";
          toggleBtn.className = "sb-btn sb-btn-danger";
          Core.audio.start();
          timer = window.setInterval(function () {
            elapsed++;
            if (elapsed % Math.max(5, kingSt.stepSec) === 0) Core.audio.whistle();
            paint();
          }, 1000);
        }
      });

      resetBtn.addEventListener("click", function () { Core.audio.click(); resetAll(); });
      winBtn.addEventListener("click", function () {
        running = false;
        window.clearInterval(timer);
        Core.audio.fanfare();
        big.showResult({
          sub: "줄넘기 왕중왕전 (" + formatMMSS(elapsed) + ")",
          title: "👑 우승 축하!",
          singleLine: true,
          onRetry: resetAll
        });
      });

      big.hud.append(hudElapsed, hudNext);
      big.stage.appendChild(display);
      big.foot.append(toggleBtn, resetBtn, winBtn);
      window.requestAnimationFrame(paint);
    }

    return {
      mountSetting: function (host, opts, rerender) {
        if (opts.subId && SUBS.some(function (s) { return s[0] === opts.subId; })) {
          activeSub = opts.subId;
          opts.subId = null;
        }
        host.innerHTML = "";
        opts.setFootVisible(true);

        var subCard = mk("div", "sb-setting-card");
        var subRow = mk("div", "sbw-subtabs");
        SUBS.forEach(function (pair) {
          var b = mk("button", "sbw-subtab" + (activeSub === pair[0] ? " is-active" : ""), pair[1]);
          b.type = "button";
          b.addEventListener("click", function () {
            Core.audio.click();
            activeSub = pair[0];
            rerender();
          });
          subRow.appendChild(b);
        });
        subCard.appendChild(subRow);
        host.appendChild(subCard);

        if (activeSub === "interval" || activeSub === "circuit") {
          var isCir = activeSub === "circuit";
          var st = modeSt(isCir);
          function touch() { st.presetId = ""; saveMode(isCir); }
          var c1 = mk("div", "sb-setting-card");
          c1.appendChild(mk("h3", "sb-setting-card-title",
            isCir ? "서킷 설정 · 운동 후 휴식, 휴식 끝나기 5초 전부터 카운트"
                  : "인터벌 설정 · 휴식 없이 바로 다음 운동"));
          var r1 = mk("div", "sbe-btn-group");
          function mkSpin(label, val, unit, step, min, max, fn) {
            var box = mk("div", "sbe-timer-direct");
            var bm = mk("button", "sb-btn", "-");
            bm.type = "button"; bm.style.height = "38px";
            var lab = mk("span", "sbw-spin-label", label);
            var inp = mk("input", "sbe-input sbw-spin-input");
            inp.type = "number"; inp.min = String(min); inp.max = String(max);
            inp.step = String(step); inp.value = String(val);
            inp.setAttribute("aria-label", label);
            var un = mk("span", "sbw-spin-label", unit);
            var bp = mk("button", "sb-btn", "+");
            bp.type = "button"; bp.style.height = "38px";
            bm.addEventListener("click", function () { Core.audio.click(); fn(clampNum(val - step, min, max, val)); touch(); rerender(); });
            bp.addEventListener("click", function () { Core.audio.click(); fn(clampNum(val + step, min, max, val)); touch(); rerender(); });
            inp.addEventListener("change", function () { fn(clampNum(inp.value, min, max, val)); touch(); rerender(); });
            box.append(bm, lab, inp, un, bp);
            return box;
          }
          r1.appendChild(mkSpin("반복", st.repeats, "회", 1, 1, 30, function (v) { st.repeats = v; }));
          if (isCir) {
            r1.appendChild(mkSpin("휴식", st.restSec, "초", 5, 0, 300, function (v) { st.restSec = v; }));
          }
          var vBtn = mk("button", "sb-btn" + (st.countVoice ? " is-active" : ""), st.countVoice ? "🔊 숫자 음성 켜짐" : "🔇 숫자 음성 꺼짐");
          vBtn.type = "button";
          vBtn.addEventListener("click", function () {
            Core.audio.click();
            st.countVoice = !st.countVoice;
            saveMode(isCir);
            rerender();
          });
          r1.appendChild(vBtn);
          c1.appendChild(r1);

          /* 프리셋: 기본 + 내가 저장한 프리셋 (모드별로 따로) */
          var rp = mk("div", "sbe-btn-group");
          function applyPreset(preset) {
            var cfg = normModeCfg(preset.cfg, INT_DEFAULTS[isCir ? "circuit" : "interval"]);
            st.repeats = cfg.repeats;
            st.restSec = isCir ? cfg.restSec : 0;
            st.exercises = cfg.exercises;
            st.presetId = preset.id;
            saveMode(isCir);
            rerender();
          }
          INT_PRESETS[isCir ? "circuit" : "interval"].concat(st.customPresets).forEach(function (preset) {
            var chip = mk("span", "sbw-preset-chip");
            var b = mk("button", "sb-btn sbe-chip-btn" + (st.presetId === preset.id ? " is-active" : ""), preset.name);
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); applyPreset(preset); });
            chip.appendChild(b);
            if (preset.id.indexOf("custom-") === 0) {
              var del = mk("button", "sbw-preset-del", "✕");
              del.type = "button";
              del.setAttribute("aria-label", preset.name + " 프리셋 삭제");
              del.addEventListener("click", function () {
                Core.audio.click();
                st.customPresets = st.customPresets.filter(function (x) { return x.id !== preset.id; });
                if (st.presetId === preset.id) st.presetId = "";
                saveMode(isCir);
                rerender();
              });
              chip.appendChild(del);
            }
            rp.appendChild(chip);
          });
          var saveRow = mk("div", "sbe-btn-group");
          var presetNameInp = mk("input", "sbe-input sbw-preset-name");
          presetNameInp.placeholder = "프리셋 이름 (예: 월요 5시부 루틴)";
          presetNameInp.maxLength = 24;
          var savePresetBtn = mk("button", "sb-btn", "현재 설정 저장");
          savePresetBtn.type = "button";
          savePresetBtn.addEventListener("click", function () {
            Core.audio.click();
            var name = presetNameInp.value.trim() || ("내 프리셋 " + (st.customPresets.length + 1));
            var id = "custom-" + Date.now();
            st.customPresets.push({
              id: id,
              name: name,
              cfg: normModeCfg(JSON.parse(JSON.stringify(st)), INT_DEFAULTS[isCir ? "circuit" : "interval"])
            });
            st.customPresets = st.customPresets.slice(-8);
            st.presetId = id;
            saveMode(isCir);
            rerender();
          });
          saveRow.append(presetNameInp, savePresetBtn);
          var totalSec = modeExercises(isCir).reduce(function (a, x) { return a + x.seconds; }, 0) * st.repeats
            + (isCir ? st.restSec * Math.max(0, modeExercises(isCir).length * st.repeats - 1) : 0);
          var hint = mk("p", "sbe-hint",
            "운동 " + modeExercises(isCir).length + "개 × " + st.repeats + "회 반복 · 총 약 " + formatMMSS(totalSec)
            + (isCir ? " (휴식 포함)" : " (휴식 없음)"));
          c1.append(rp, saveRow, hint);

          var c2 = mk("div", "sb-setting-card");
          c2.appendChild(mk("h3", "sb-setting-card-title",
            isCir ? "운동 순서 · 이름과 시간 · 목표(선택)" : "운동 순서 · 이름과 시간"));
          var g2 = mk("div", "sbw-grid-2");
          st.exercises.forEach(function (ex, i) {
            var row = mk("div", "sbw-ex-row");
            row.appendChild(mk("span", "sbw-ex-order", String(i + 1)));
            var inp = mk("input", "sbe-input");
            inp.value = ex.name;
            inp.placeholder = "운동 이름";
            inp.maxLength = 40;
            inp.setAttribute("aria-label", (i + 1) + "번째 운동 이름");
            inp.addEventListener("input", function () { ex.name = inp.value; touch(); });
            var secInp = mk("input", "sbe-input sbw-ex-sec");
            secInp.type = "number"; secInp.min = "5"; secInp.max = "600"; secInp.step = "5";
            secInp.value = String(ex.seconds);
            secInp.setAttribute("aria-label", (i + 1) + "번째 운동 시간(초)");
            secInp.addEventListener("change", function () {
              ex.seconds = clampNum(secInp.value, 5, 600, 30);
              touch();
              rerender();
            });
            row.append(inp, secInp, mk("span", "sbw-spin-label", "초"));
            if (isCir) {
              var goalInp = mk("input", "sbe-input sbw-ex-goal");
              goalInp.value = ex.goal || "";
              goalInp.placeholder = "목표(선택)";
              goalInp.maxLength = 40;
              goalInp.setAttribute("aria-label", (i + 1) + "번째 운동 목표");
              goalInp.addEventListener("input", function () { ex.goal = goalInp.value; touch(); });
              row.appendChild(goalInp);
            }
            var delB = mk("button", "sbw-ex-del", "✕");
            delB.type = "button";
            delB.disabled = st.exercises.length <= 1;
            delB.setAttribute("aria-label", (i + 1) + "번째 운동 삭제");
            delB.addEventListener("click", function () {
              Core.audio.click();
              st.exercises.splice(i, 1);
              touch();
              rerender();
            });
            row.appendChild(delB);
            g2.appendChild(row);
          });
          var addEx = mk("button", "sb-btn sb-btn-primary",
            st.exercises.length >= INT_MAX_EX ? "최대 " + INT_MAX_EX + "개예요" : "+ 운동 추가");
          addEx.type = "button";
          addEx.disabled = st.exercises.length >= INT_MAX_EX;
          addEx.addEventListener("click", function () {
            Core.audio.click();
            st.exercises.push({ name: "새 운동 " + (st.exercises.length + 1), seconds: 30, goal: "" });
            touch();
            rerender();
          });
          c2.append(g2, addEx);
          host.append(c1, c2);
        } else if (activeSub === "shuttle") {
          var cs = mk("div", "sb-setting-card");
          cs.appendChild(mk("h3", "sb-setting-card-title", "셔틀런 거리 · 배속 · 목표 설정"));
          var rd = mk("div", "sbe-btn-group");
          [5, 8, 10, 15, 20].forEach(function (d) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (shuttleSt.distance === d ? " is-active" : ""), d + "m");
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); shuttleSt.distance = d; writeStore("ifirst_sb_mon_shuttle_v1", shuttleSt); rerender(); });
            rd.appendChild(b);
          });
          var rg = mk("div", "sbe-btn-group");
          [[0, "목표 없음"], [20, "20회"], [30, "30회"], [50, "50회"], [100, "100회"]].forEach(function (g) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (shuttleSt.goal === g[0] ? " is-active" : ""), g[1]);
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); shuttleSt.goal = g[0]; writeStore("ifirst_sb_mon_shuttle_v1", shuttleSt); rerender(); });
            rg.appendChild(b);
          });
          var rv = mk("div", "sbe-btn-group");
          [["leg", "편도 카운트"], ["round", "왕복 카운트"]].forEach(function (m) {
            var b = mk("button", "sb-btn sbe-mode-btn" + (shuttleSt.voiceMode === m[0] ? " is-active" : ""), m[1]);
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); shuttleSt.voiceMode = m[0]; writeStore("ifirst_sb_mon_shuttle_v1", shuttleSt); rerender(); });
            rv.appendChild(b);
          });
          cs.append(rd, rg, rv);
          host.appendChild(cs);
        } else if (activeSub === "wheel") {
          var cw = mk("div", "sb-setting-card");
          cw.appendChild(mk("h3", "sb-setting-card-title", "운동 룰렛 프리셋 및 항목 편집"));
          var rp = mk("div", "sbe-btn-group");
          ["run", "strength", "flex"].forEach(function (pk) {
            var b = mk("button", "sb-btn sbe-mode-btn" + (wheelSt.preset === pk ? " is-active" : ""),
              WHEEL_PRESETS[pk].name + (wheelEdited(pk) ? " · 편집됨" : ""));
            b.type = "button";
            b.addEventListener("click", function () {
              Core.audio.click();
              switchWheelPreset(pk); /* 편집분 보존: 덮어쓰지 않고 프리셋별 저장 항목으로 전환 */
              rerender();
            });
            rp.appendChild(b);
          });
          var gw = mk("div", "sbw-grid-3");
          wheelSt.byPreset[wheelSt.preset].forEach(function (txt, idx) {
            var cell = mk("div", "sbw-ex-cell");
            var inp = mk("input", "sbe-input");
            inp.value = txt;
            inp.maxLength = 40;
            inp.setAttribute("aria-label", (idx + 1) + "번째 룰렛 항목");
            inp.addEventListener("input", function () {
              wheelSt.byPreset[wheelSt.preset][idx] = inp.value;
              saveWheel();
            });
            var delB = mk("button", "sbw-ex-del", "✕");
            delB.type = "button";
            delB.disabled = wheelSt.byPreset[wheelSt.preset].length <= WHEEL_MIN;
            delB.setAttribute("aria-label", (idx + 1) + "번째 룰렛 항목 삭제");
            delB.addEventListener("click", function () {
              Core.audio.click();
              wheelSt.byPreset[wheelSt.preset].splice(idx, 1);
              saveWheel();
              rerender();
            });
            cell.append(inp, delB);
            gw.appendChild(cell);
          });
          var wheelBtns = mk("div", "sbe-btn-group");
          var addItem = mk("button", "sb-btn sb-btn-primary",
            wheelSt.byPreset[wheelSt.preset].length >= WHEEL_MAX ? "최대 " + WHEEL_MAX + "칸이에요" : "+ 항목 추가");
          addItem.type = "button";
          addItem.disabled = wheelSt.byPreset[wheelSt.preset].length >= WHEEL_MAX;
          addItem.addEventListener("click", function () {
            Core.audio.click();
            wheelSt.byPreset[wheelSt.preset].push("새 운동 " + (wheelSt.byPreset[wheelSt.preset].length + 1));
            saveWheel();
            rerender();
          });
          var resetPreset = mk("button", "sb-btn", "프리셋 원래대로");
          resetPreset.type = "button";
          var resetArmed = false;
          resetPreset.addEventListener("click", function () {
            Core.audio.click();
            if (!wheelEdited(wheelSt.preset)) return;
            if (!resetArmed) {
              resetArmed = true;
              resetPreset.textContent = "편집분이 사라져요 · 한 번 더 누르면 원래대로";
              resetPreset.classList.add("sb-btn-danger");
              return;
            }
            wheelSt.byPreset[wheelSt.preset] = WHEEL_PRESETS[wheelSt.preset].items.slice();
            saveWheel();
            rerender();
          });
          wheelBtns.append(addItem, resetPreset);
          var wheelHint = mk("p", "sbe-hint",
            "프리셋을 바꿔도 편집한 항목은 그대로 남아요. 항목은 " + WHEEL_MIN + "~" + WHEEL_MAX + "칸까지예요.");
          cw.append(rp, gw, wheelBtns, wheelHint);
          host.appendChild(cw);
        } else {
          var ck = mk("div", "sb-setting-card");
          ck.appendChild(mk("h3", "sb-setting-card-title", "왕중왕전 3동작 및 전환 간격"));
          var rk = mk("div", "sbe-btn-group");
          [15, 20, 30, 45, 60].forEach(function (sec) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (kingSt.stepSec === sec ? " is-active" : ""), sec + "초마다 전환");
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); kingSt.stepSec = sec; writeStore("ifirst_sb_mon_king_v1", kingSt); rerender(); });
            rk.appendChild(b);
          });
          var gk = mk("div", "sbw-grid-3");
          kingSt.moves.forEach(function (mv, i) {
            var inp = mk("input", "sbe-input");
            inp.value = mv;
            inp.addEventListener("input", function () {
              kingSt.moves[i] = inp.value;
              writeStore("ifirst_sb_mon_king_v1", kingSt);
            });
            gk.appendChild(inp);
          });
          ck.append(rk, gk);
          host.appendChild(ck);
        }
        return null;
      },

      mountBig: function (onExit) {
        if (activeSub === "interval") mountIntervalBig(false, onExit);
        else if (activeSub === "circuit") mountIntervalBig(true, onExit);
        else if (activeSub === "shuttle") mountShuttleBig(onExit);
        else if (activeSub === "wheel") mountWheelBig(onExit);
        else mountKingBig(onExit);
      }
    };
  }

  /* ==========================================================================
   * 2. 화요일 (도구) — 요일별 빠른 이동 & 장비실 원터치 허브
   * ======================================================================== */
  function buildTuesday() {
    var DAY_LINKS = [
      { id: "mon", icon: "🏃", name: "월요일 (체력)", desc: "인터벌 · 서킷 · 셔틀런 · 룰렛", accent: "#f97316" },
      { id: "wed", icon: "🥋", name: "수요일 (품새)", desc: "기본동작 · 품새 배우기 · 퀴즈", accent: "#38bdf8" },
      { id: "thu", icon: "🔥", name: "목요일 (겨루기)", desc: "전광판 · 콤보 · 타격 · 보스", accent: "#fb7185" },
      { id: "fri", icon: "🏐", name: "금요일 (게임)", desc: "능력 피구 · 몸으로 말해요", accent: "#34d399" }
    ];
    var EQUIP_LINKS = [
      ["timer", "⏱️ 수업 타이머"],
      ["stopwatch", "⏲️ 스톱워치"],
      ["dice", "🎲 운동 주사위"],
      ["draw", "🎯 추첨·조 편성"],
      ["reaction", "⚡ 반응 도전"],
      ["bomb", "💣 폭탄 게임"]
    ];

    return {
      mountSetting: function (host, opts) {
        host.innerHTML = "";
        opts.setFootVisible(false);

        var hub = mk("div", "sbw-tue-hub");
        var days = mk("div", "sbw-tue-days");
        DAY_LINKS.forEach(function (d) {
          var card = mk("button", "sbw-tue-day-card");
          card.type = "button";
          card.style.setProperty("--t-accent", d.accent);
          card.append(
            mk("div", "sbw-tue-day-icon", d.icon),
            mk("div", "sbw-tue-day-name", d.name),
            mk("div", "sbw-tue-day-desc", d.desc)
          );
          card.addEventListener("click", function () {
            Core.audio.click();
            Core.openTool("weekday", d.id);
          });
          days.appendChild(card);
        });

        var eqCard = mk("div", "sb-setting-card");
        eqCard.appendChild(mk("h3", "sb-setting-card-title", "장비실 빠른 실행"));
        var eqRow = mk("div", "sbe-btn-group");
        EQUIP_LINKS.forEach(function (pair) {
          var b = mk("button", "sb-btn sbe-mode-btn", pair[1]);
          b.type = "button";
          b.addEventListener("click", function () {
            Core.audio.click();
            Core.openTool("equipment", pair[0]);
          });
          eqRow.appendChild(b);
        });
        eqCard.appendChild(eqRow);

        hub.append(days, eqCard);
        host.appendChild(hub);
        return null;
      },
      mountBig: function () {}
    };
  }

  /* ==========================================================================
   * 3. 수요일 (품새) — 8종 (window.PoomsaePhotoData 실제 사진 100% 연동)
   * ======================================================================== */
  function buildWednesday() {
    var activeSub = "learn";
    var selectedForm = "taegeuk-1";
    var basicCat = "all";
    var quizForms = { "taegeuk-1": true, "taegeuk-2": true, "taegeuk-3": true, "taegeuk-4": true, "taegeuk-5": true, "taegeuk-6": true, "taegeuk-7": true, "taegeuk-8": true };

    var SUBS = [
      ["basic", "기본동작"],
      ["learn", "품새 배우기"],
      ["quiz", "품새 퀴즈"],
      ["listen", "듣고 맞추기"],
      ["look", "보고 맞추기"],
      ["required", "유급자 필수"],
      ["belt", "띠 묶기"],
      ["dobok", "도복 정리"]
    ];

    var CARE_STEPS = {
      belt: [
        ["허리에 띠 감기", "띠 가운데를 허리에 대고 양 끝을 앞으로 가져옵니다."],
        ["양 끝 맞추기", "양 끝의 길이를 맞추고 꼬인 곳을 폅니다."],
        ["띠 겹쳐 매듭 만들기", "왼쪽 띠 위에 오른쪽 띠를 올려 아래에서 위로 통과시킵니다."],
        ["위쪽 띠 내리기", "위로 올라간 띠를 자연스럽게 아래로 내립니다."],
        ["아래쪽 띠 구부리기", "아래쪽 띠를 둥글게 고리 모양으로 잡습니다."],
        ["위쪽 띠 고리에 넣기", "위쪽 띠 끝을 고리에 넣어 통과시킵니다."],
        ["양 끝 당기기", "양 끝을 옆으로 힘껏 당겨 매듭을 고정합니다."],
        ["도복 정리하기", "도복 깃과 옷매무새를 단정히 정리합니다."]
      ],
      dobok: [
        ["상의 펼치기", "도복 상의를 바닥에 가지런히 펼칩니다."],
        ["소매 접기", "양 소매를 몸통 안쪽으로 접습니다."],
        ["바지 올리기", "반으로 접은 바지를 상의 위에 올립니다."],
        ["상의 양옆 접기", "상의 양옆을 안쪽으로 접어 직사각형으로 만듭니다."],
        ["위아래로 반 접기", "도복을 위아래로 반 접습니다."],
        ["한 번 더 접기", "접은 도복을 다시 반으로 접어 크기를 줄입니다."],
        ["띠 위에 놓기", "띠를 펴고 그 위에 접은 도복을 올립니다."],
        ["띠로 묶기", "띠로 도복을 단단하게 묶어 완성합니다."],
        ["가방에 넣기", "정리한 도복을 가방에 넣습니다."]
      ]
    };

    function ensurePoomsaeData(cb) {
      if (window.PoomsaePhotoData && Array.isArray(window.PoomsaePhotoData.sets)) {
        if (cb) cb();
        return;
      }
      if (!document.querySelector('script[data-sb-poomsae-data="1"]')) {
        var s = document.createElement("script");
        s.src = "/poomsae-data.js";
        s.setAttribute("data-sb-poomsae-data", "1");
        s.addEventListener("load", function () { if (cb) cb(); }, { once: true });
        document.head.appendChild(s);
      }
    }

    function getSets() {
      return (window.PoomsaePhotoData && Array.isArray(window.PoomsaePhotoData.sets)) ? window.PoomsaePhotoData.sets : [];
    }

    function findSet(id) {
      return getSets().find(function (s) { return s.id === id; }) || null;
    }

    function isActionCard(card) {
      var l = String(card && card.label || "").replace(/\s+/g, "");
      return !!l && !/^(차렷|준비|바로|쉬어|끝|종료)/.test(l);
    }

    function buildGroupedEntries(set) {
      if (!set || !Array.isArray(set.cards)) return [];
      var out = [];
      var num = 0;
      var raw = set.cards;
      for (var i = 0; i < raw.length; i++) {
        var c = raw[i];
        if (!isActionCard(c)) {
          out.push({ cards: [c], isAction: false, num: 0, label: c.label || "", stance: c.stance || "" });
          continue;
        }
        var m = /^(\d+)/.exec(String(c.step || ""));
        var base = m ? m[1] : "";
        var grp = [c];
        while (base && i + 1 < raw.length && isActionCard(raw[i + 1])) {
          var m2 = /^(\d+)/.exec(String(raw[i + 1].step || ""));
          if (m2 && m2[1] === base) { i++; grp.push(raw[i]); } else break;
        }
        num++;
        out.push({
          cards: grp,
          isAction: true,
          num: num,
          label: grp.map(function (x) { return x.label; }).join(" → "),
          stance: grp.map(function (x) { return x.stance; }).filter(Boolean).join(" → ")
        });
      }
      return out;
    }

    function makePhotoNodes(cards, concealAlt) {
      var wrap = mk("div", "sbw-poomsae-photos");
      cards.forEach(function (c, idx) {
        if (idx > 0) wrap.appendChild(mk("span", "sbw-poomsae-arrow", "→"));
        var box = mk("div", "sbw-poomsae-img-box");
        var img = document.createElement("img");
        img.src = c.image || "";
        img.alt = concealAlt ? "동작 사진" : (c.label || "품새 사진");
        img.addEventListener("error", function () {
          box.innerHTML = "";
          var fb = mk("div", "", "사진 준비 중");
          fb.style.color = "#475569";
          fb.style.fontWeight = "800";
          fb.style.fontSize = "24px";
          box.appendChild(fb);
        }, { once: true });
        box.appendChild(img);
        wrap.appendChild(box);
      });
      return wrap;
    }

    function mountGalleryBig(entries, titlePrefix, onExit) {
      var idx = 0;
      var big = Core.openBigScreen({ onExit: onExit });
      var stageWrap = mk("div", "sbw-poomsae-stage");
      big.stage.appendChild(stageWrap);

      var prevBtn = mk("button", "sb-btn", "◀ 이전");
      prevBtn.type = "button";
      var readBtn = mk("button", "sb-btn sb-btn-warn", "🔊 구령 읽기");
      readBtn.type = "button";
      var nextBtn = mk("button", "sb-btn sb-btn-primary", "다음 ▶");
      nextBtn.type = "button";
      big.foot.append(prevBtn, readBtn, nextBtn);

      function paint() {
        stageWrap.innerHTML = "";
        var e = entries[idx];
        if (!e) {
          stageWrap.appendChild(mk("div", "sb-big-display", "품새 데이터를 불러오는 중입니다."));
          return;
        }
        var cap = mk("div", "sbw-poomsae-caption");
        var metaText = titlePrefix + " · " + (idx + 1) + "/" + entries.length + (e.stance ? (" · " + e.stance) : "");
        cap.append(
          mk("div", "sbw-poomsae-meta", metaText),
          mk("div", "sbw-poomsae-label", (e.num ? (e.num + "동작 · ") : "") + e.label)
        );
        stageWrap.append(cap, makePhotoNodes(e.cards, false));
      }

      prevBtn.addEventListener("click", function () { Core.audio.click(); idx = (idx - 1 + entries.length) % entries.length; paint(); });
      nextBtn.addEventListener("click", function () { Core.audio.click(); idx = (idx + 1) % entries.length; paint(); });
      readBtn.addEventListener("click", function () {
        var e = entries[idx];
        if (!e) return;
        Core.audio.speak((e.num ? (e.num + "동작. ") : "") + (e.stance ? (e.stance + ", ") : "") + e.label.replace(/→/g, ", "));
      });
      paint();
    }

    function mountQuizBig(onExit) {
      var bank = [];
      Object.keys(quizForms).forEach(function (fid) {
        if (!quizForms[fid]) return;
        var s = findSet(fid);
        if (!s) return;
        buildGroupedEntries(s).filter(function (e) { return e.isAction; }).forEach(function (e) {
          bank.push({ form: s.heading || fid, entry: e });
        });
      });

      var cur = null;
      var revealed = false;
      var big = Core.openBigScreen({ onExit: onExit });
      var stageWrap = mk("div", "sbw-poomsae-stage");
      big.stage.appendChild(stageWrap);

      var actionBtn = mk("button", "sb-btn sb-btn-primary", "정답 보기");
      actionBtn.type = "button";
      actionBtn.style.minWidth = "180px";
      big.foot.appendChild(actionBtn);

      function nextQ() {
        cur = bank.length ? bank[randInt(0, bank.length - 1)] : null;
        revealed = false;
        actionBtn.textContent = "정답 보기";
        paint();
      }

      function paint() {
        stageWrap.innerHTML = "";
        if (!cur) {
          stageWrap.appendChild(mk("div", "sb-big-display", "선택된 품새 문제가 없습니다."));
          return;
        }
        if (!revealed) {
          var qEl = mk("div", "sb-big-display", cur.form + " " + cur.entry.num + "동작은?");
          qEl.style.color = "#facc15";
          stageWrap.appendChild(qEl);
          window.requestAnimationFrame(function () {
            Core.fitTextInBox(qEl, stageWrap, { min: 48, max: 180, singleLine: false, padX: 0.9, padY: 0.8 });
          });
        } else {
          var cap = mk("div", "sbw-poomsae-caption");
          cap.append(
            mk("div", "sbw-poomsae-meta", cur.form + " " + cur.entry.num + "동작 정답" + (cur.entry.stance ? (" · " + cur.entry.stance) : "")),
            mk("div", "sbw-poomsae-label", cur.entry.label)
          );
          stageWrap.append(cap, makePhotoNodes(cur.entry.cards, false));
        }
      }

      actionBtn.addEventListener("click", function () {
        if (!revealed) {
          revealed = true;
          Core.audio.fanfare();
          actionBtn.textContent = "다음 문제 ▶";
          paint();
        } else {
          Core.audio.click();
          nextQ();
        }
      });

      nextQ();
    }

    function mountListenBig(onExit) {
      var activeIds = Object.keys(quizForms).filter(function (k) { return quizForms[k]; });
      if (activeIds.length < 4) activeIds = ["taegeuk-1", "taegeuk-2", "taegeuk-3", "taegeuk-4", "taegeuk-5", "taegeuk-6", "taegeuk-7", "taegeuk-8"];

      var targetId = "";
      var seq = [];
      var cueIdx = 0;
      var cueTimer = null;
      var answered = false;

      var big = Core.openBigScreen({
        hasHud: true,
        onExit: onExit,
        onCleanup: function () {
          window.clearTimeout(cueTimer);
          Core.audio.stopSpeech();
        }
      });

      var hud = mk("div", "sb-big-hud-pill", "동작을 듣고 어떤 품새인지 맞혀보세요!");
      big.hud.appendChild(hud);
      var grid = mk("div", "sbw-listen-grid");
      big.stage.appendChild(grid);

      var replayBtn = mk("button", "sb-btn sb-btn-warn", "🔊 다시 듣기");
      replayBtn.type = "button";
      var nextBtn = mk("button", "sb-btn sb-btn-primary", "다음 문제 ▶");
      nextBtn.type = "button";
      big.foot.append(replayBtn, nextBtn);

      function speakSeq() {
        window.clearTimeout(cueTimer);
        if (!seq.length || answered) return;
        var e = seq[cueIdx % seq.length];
        hud.textContent = "🔊 " + e.num + "동작 듣는 중...";
        Core.audio.speak(e.num + "동작. " + (e.stance ? (e.stance + ", ") : "") + e.label.replace(/→/g, ", "), function () {
          if (answered) return;
          cueIdx++;
          if (cueIdx < Math.min(seq.length, 6)) {
            cueTimer = window.setTimeout(speakSeq, 900);
          }
        });
      }

      function loadRound() {
        window.clearTimeout(cueTimer);
        Core.audio.stopSpeech();
        answered = false;
        cueIdx = 0;
        var picked = shuffle(activeIds).slice(0, 4);
        targetId = picked[0];
        var opts = shuffle(picked);
        var set = findSet(targetId);
        seq = buildGroupedEntries(set).filter(function (e) { return e.isAction; });

        grid.innerHTML = "";
        opts.forEach(function (oid) {
          var s = findSet(oid);
          var label = (s && s.heading) || ("태극 " + oid.split("-")[1] + "장");
          var btn = mk("button", "sbw-listen-opt", label);
          btn.type = "button";
          btn.addEventListener("click", function () {
            if (answered) return;
            answered = true;
            window.clearTimeout(cueTimer);
            Core.audio.stopSpeech();
            if (oid === targetId) {
              btn.classList.add("is-correct");
              hud.textContent = "⭕ 정답! " + label;
              Core.audio.fanfare();
            } else {
              btn.classList.add("is-wrong");
              var right = findSet(targetId);
              hud.textContent = "❌ 아쉽네요! 정답은 " + ((right && right.heading) || targetId);
              Core.audio.hit();
            }
          });
          grid.appendChild(btn);
        });
        speakSeq();
      }

      replayBtn.addEventListener("click", function () { cueIdx = 0; answered = false; speakSeq(); });
      nextBtn.addEventListener("click", function () { Core.audio.click(); loadRound(); });
      loadRound();
    }

    function mountLookBig(onExit) {
      var basics = ["basic-stance", "basic-block", "basic-hand", "basic-kick", "basic-other"];
      var pool = [];
      basics.forEach(function (bid) {
        var s = findSet(bid);
        if (s && Array.isArray(s.cards)) {
          s.cards.forEach(function (c) { if (c.label && c.image) pool.push(c); });
        }
      });
      pool = shuffle(pool);
      var idx = 0;

      var big = Core.openBigScreen({ onExit: onExit });
      var stageWrap = mk("div", "sbw-poomsae-stage");
      big.stage.appendChild(stageWrap);

      var prevBtn = mk("button", "sb-btn", "◀ 이전");
      prevBtn.type = "button";
      var ansBtn = mk("button", "sb-btn sb-btn-warn", "정답 보기");
      ansBtn.type = "button";
      var nextBtn = mk("button", "sb-btn sb-btn-primary", "다음 ▶");
      nextBtn.type = "button";
      big.foot.append(prevBtn, ansBtn, nextBtn);

      function paint() {
        stageWrap.innerHTML = "";
        var card = pool[idx];
        if (!card) {
          stageWrap.appendChild(mk("div", "sb-big-display", "기본동작 사진이 없습니다."));
          return;
        }
        stageWrap.appendChild(makePhotoNodes([card], true));
      }

      prevBtn.addEventListener("click", function () { Core.audio.click(); idx = (idx - 1 + pool.length) % pool.length; paint(); });
      nextBtn.addEventListener("click", function () { Core.audio.click(); idx = (idx + 1) % pool.length; paint(); });
      ansBtn.addEventListener("click", function () {
        var card = pool[idx];
        if (!card) return;
        Core.audio.fanfare();
        big.showResult({
          sub: "보고 맞추기 정답",
          title: card.label,
          retryLabel: "다음 문제",
          onRetry: function () {
            idx = (idx + 1) % pool.length;
            paint();
          }
        });
      });
      paint();
    }

    return {
      mountSetting: function (host, opts, rerender) {
        ensurePoomsaeData();
        host.innerHTML = "";
        opts.setFootVisible(true);

        var subCard = mk("div", "sb-setting-card");
        var subRow = mk("div", "sbw-subtabs");
        SUBS.forEach(function (p) {
          var b = mk("button", "sbw-subtab" + (activeSub === p[0] ? " is-active" : ""), p[1]);
          b.type = "button";
          b.addEventListener("click", function () { Core.audio.click(); activeSub = p[0]; rerender(); });
          subRow.appendChild(b);
        });
        subCard.appendChild(subRow);
        host.appendChild(subCard);

        var c2 = mk("div", "sb-setting-card");
        if (activeSub === "learn") {
          c2.appendChild(mk("h3", "sb-setting-card-title", "배울 품새 선택"));
          var r = mk("div", "sbe-btn-group");
          for (var i = 1; i <= 8; i++) {
            (function (n) {
              var id = "taegeuk-" + n;
              var b = mk("button", "sb-btn sbe-chip-btn" + (selectedForm === id ? " is-active" : ""), "태극 " + n + "장");
              b.type = "button";
              b.addEventListener("click", function () { Core.audio.click(); selectedForm = id; rerender(); });
              r.appendChild(b);
            })(i);
          }
          c2.appendChild(r);
        } else if (activeSub === "basic") {
          c2.appendChild(mk("h3", "sb-setting-card-title", "기본동작 분류 선택"));
          var rb = mk("div", "sbe-btn-group");
          [["all", "전체"], ["basic-stance", "서기"], ["basic-block", "막기 1"], ["basic-hand", "막기 2"], ["basic-kick", "차기"], ["basic-other", "치기·지르기"]].forEach(function (pair) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (basicCat === pair[0] ? " is-active" : ""), pair[1]);
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); basicCat = pair[0]; rerender(); });
            rb.appendChild(b);
          });
          c2.appendChild(rb);
        } else if (activeSub === "quiz" || activeSub === "listen") {
          c2.appendChild(mk("h3", "sb-setting-card-title", "출제 범위 선택 (복수 선택 가능)"));
          var rq = mk("div", "sbe-btn-group");
          for (var j = 1; j <= 8; j++) {
            (function (n) {
              var id = "taegeuk-" + n;
              var b = mk("button", "sb-btn sbe-chip-btn" + (quizForms[id] ? " is-active" : ""), "태극 " + n + "장");
              b.type = "button";
              b.addEventListener("click", function () { Core.audio.click(); quizForms[id] = !quizForms[id]; rerender(); });
              rq.appendChild(b);
            })(j);
          }
          c2.appendChild(rq);
        } else {
          var infoMap = {
            look: "기본동작 실사진을 보고 동작 이름을 맞히는 순발력 퀴즈입니다.",
            required: "유급자 승급 심사 필수 18동작을 큰 사진으로 함께 확인합니다.",
            belt: "태권도 띠 묶는 법 8단계를 큰 화면으로 따라 해봅니다.",
            dobok: "도복 정리 방법 9단계를 큰 화면으로 따라 해봅니다."
          };
          var p = mk("div", "", infoMap[activeSub] || "");
          p.style.fontSize = "19px";
          p.style.fontWeight = "800";
          p.style.color = "#cbd5e1";
          p.style.padding = "22px 0";
          c2.appendChild(p);
        }
        host.appendChild(c2);
        return null;
      },

      mountBig: function (onExit) {
        if (activeSub === "learn") {
          var s = findSet(selectedForm);
          mountGalleryBig(buildGroupedEntries(s), (s && s.heading) || "품새 배우기", onExit);
        } else if (activeSub === "basic") {
          var ids = basicCat === "all" ? ["basic-stance", "basic-block", "basic-hand", "basic-kick", "basic-other"] : [basicCat];
          var list = [];
          ids.forEach(function (id) {
            var set = findSet(id);
            if (set && set.cards) set.cards.forEach(function (c) { list.push({ cards: [c], num: 0, label: c.label, stance: c.stance || "" }); });
          });
          mountGalleryBig(list, "기본동작", onExit);
        } else if (activeSub === "required") {
          var rs = findSet("required");
          var rlist = (rs && rs.cards || []).map(function (c, i) { return { cards: [c], num: i + 1, label: c.label, stance: c.stance || "" }; });
          mountGalleryBig(rlist, "유급자 필수 동작", onExit);
        } else if (activeSub === "belt" || activeSub === "dobok") {
          var steps = CARE_STEPS[activeSub];
          var clist = steps.map(function (pair, i) {
            var n = String(i + 1).padStart(2, "0");
            return {
              cards: [{ image: "/assets/poomsae/care/" + activeSub + "-" + n + "-1.webp", label: pair[0] }],
              num: i + 1,
              label: pair[0],
              stance: pair[1]
            };
          });
          mountGalleryBig(clist, activeSub === "belt" ? "띠 묶는 법" : "도복 정리 방법", onExit);
        } else if (activeSub === "quiz") {
          mountQuizBig(onExit);
        } else if (activeSub === "listen") {
          mountListenBig(onExit);
        } else {
          mountLookBig(onExit);
        }
      }
    };
  }

  /* ==========================================================================
   * 4. 목요일 (겨루기) — 심판 전광판 · 발차기 콤보 · 타격/파워 · 보스 · 릴레이
   * ======================================================================== */
  function buildThursday() {
    var activeSub = "referee";

    var refSt = readStore("ifirst_sb_thu_ref_v1", { court: 1, seconds: 60, blueName: "청팀", redName: "홍팀" });
    var comboSt = readStore("ifirst_sb_thu_combo_v1", { items: ["앞차기", "돌려차기", "옆차기", "내려차기", "뒤차기", "뒤후려차기"] });
    var strikeSt = readStore("ifirst_sb_thu_strike_v1", { mode: "count", teams: 10, seconds: 30 });
    var bossSt = readStore("ifirst_sb_thu_boss_v1", { name: "드래곤 보스", hp: 500, seconds: 60 });
    var relaySt = readStore("ifirst_sb_thu_relay_v1", { target: 100, seconds: 60 });

    /* 발차기 카운트: 옛 설정(ifirst_kick_count_v1)·프리셋을 그대로 계승하고 같은 키에 저장해 옛 화면과 동기화 */
    var KICK_BUILTIN = [
      { id: "builtin-low", name: "저학년 50회 루틴", cfg: { intervalSec: 2.5, restSec: 3, items: [{ name: "앞차기", target: 50 }, { name: "앞돌려차기", target: 50 }] } },
      { id: "builtin-high", name: "고학년 100회 루틴", cfg: { intervalSec: 2, restSec: 3, items: [{ name: "앞차기", target: 100 }, { name: "앞돌려차기", target: 100 }, { name: "뒤차기", target: 100 }] } },
      { id: "builtin-exam", name: "심사 대비 4종", cfg: { intervalSec: 2, restSec: 5, items: [{ name: "앞차기", target: 30 }, { name: "돌려차기", target: 30 }, { name: "옆차기", target: 30 }, { name: "뒤차기", target: 30 }] } }
    ];
    function cloneKickCfg(cfg) {
      var items = (cfg && Array.isArray(cfg.items) ? cfg.items : []).map(function (it) {
        return { name: String((it && it.name) || "앞차기").slice(0, 30), target: Math.max(1, Math.min(999, Math.round(Number(it && it.target) || 100))) };
      }).filter(function (it) { return it.name.trim(); });
      return {
        intervalSec: Math.max(0.5, Math.min(10, Number(cfg && cfg.intervalSec) || 2)),
        restSec: [0, 3, 5, 10].indexOf(Number(cfg && cfg.restSec)) !== -1 ? Number(cfg.restSec) : 3,
        items: items.length ? items : [{ name: "앞차기", target: 100 }]
      };
    }
    function loadKickCfg() {
      try {
        var saved = JSON.parse(window.localStorage.getItem("ifirst_kick_count_v1") || "null");
        if (saved && Array.isArray(saved.items) && saved.items.length) return cloneKickCfg(saved);
      } catch (_e) {}
      return cloneKickCfg(KICK_BUILTIN[1].cfg);
    }
    function saveKickCfg() {
      try { window.localStorage.setItem("ifirst_kick_count_v1", JSON.stringify(kickSt)); } catch (_e) {}
    }
    function loadKickPresets() {
      var list = KICK_BUILTIN.slice();
      try {
        var arr = JSON.parse(window.localStorage.getItem("ifirst_kick_presets_v1") || "[]");
        if (Array.isArray(arr)) arr.forEach(function (pr) {
          if (pr && pr.id && pr.name && pr.cfg && Array.isArray(pr.cfg.items) && pr.cfg.items.length) {
            list.push({ id: String(pr.id), name: String(pr.name), cfg: cloneKickCfg(pr.cfg) });
          }
        });
      } catch (_e) {}
      return list;
    }
    var kickSt = loadKickCfg();

    var SUBS = [
      ["referee", "⚖️ 심판 전광판"],
      ["combo", "🦶 발차기 콤보"],
      ["kickcount", "🦵 발차기 카운트"],
      ["strike", "💥 타격·파워"],
      ["boss", "🐉 보스 격파"],
      ["relay", "🏁 릴레이 대결"]
    ];

    function mountRefereeBig(onExit) {
      var blue = 0, red = 0, bluePen = 0, redPen = 0;
      var history = [];
      var rem = refSt.seconds;
      var running = false;
      var timer = null;

      var big = Core.openBigScreen({
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () { running = false; window.clearInterval(timer); }
      });

      var wrap = mk("div", "sbw-ref-wrap");
      var clockbar = mk("div", "sbw-ref-clockbar");
      var courtLbl = mk("span", "", refSt.court + "경기장");
      courtLbl.style.fontSize = "24px"; courtLbl.style.fontWeight = "800"; courtLbl.style.color = "#38bdf8";
      var clockEl = mk("span", "sbw-ref-clock", formatMMSS(rem));
      var startBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      startBtn.type = "button";
      var rstClockBtn = mk("button", "sb-btn", "시간 리셋");
      rstClockBtn.type = "button";
      clockbar.append(courtLbl, clockEl, startBtn, rstClockBtn);

      var boards = mk("div", "sbw-ref-boards");
      function makeSide(sideKey, cls, title) {
        var box = mk("div", "sbw-ref-side " + cls);
        var nm = mk("div", "sbw-ref-name", title);
        var sc = mk("div", "sbw-ref-score", "0");
        var pen = mk("div", "sbw-ref-pen", "감점 0");
        var pts = mk("div", "sbw-ref-pts");
        [1, 2, 3, 4, 5, 6].forEach(function (pt) {
          var b = mk("button", "sb-btn", "+" + pt);
          b.type = "button";
          b.style.height = "42px";
          b.style.padding = "0 14px";
          b.addEventListener("click", function () {
            Core.audio.tick();
            history.push([blue, red, bluePen, redPen]);
            if (sideKey === "blue") blue += pt; else red += pt;
            sync();
          });
          pts.appendChild(b);
        });
        var penBtn = mk("button", "sb-btn sb-btn-warn", "감점");
        penBtn.type = "button";
        penBtn.style.height = "42px";
        penBtn.addEventListener("click", function () {
          Core.audio.warnTick();
          history.push([blue, red, bluePen, redPen]);
          if (sideKey === "blue") { bluePen++; red++; } else { redPen++; blue++; }
          sync();
        });
        pts.appendChild(penBtn);
        box.append(nm, sc, pen, pts);
        return { box: box, sc: sc, pen: pen };
      }

      var bSide = makeSide("blue", "is-blue", refSt.blueName || "청팀");
      var rSide = makeSide("red", "is-red", refSt.redName || "홍팀");
      boards.append(bSide.box, rSide.box);
      wrap.append(clockbar, boards);

      function sync() {
        bSide.sc.textContent = String(blue);
        rSide.sc.textContent = String(red);
        bSide.pen.textContent = "감점 " + bluePen;
        rSide.pen.textContent = "감점 " + redPen;
        clockEl.textContent = formatMMSS(rem);
      }

      function resetAll() {
        running = false;
        window.clearInterval(timer);
        blue = 0; red = 0; bluePen = 0; redPen = 0; history = [];
        rem = refSt.seconds;
        startBtn.textContent = "시작";
        startBtn.className = "sb-btn sb-btn-primary";
        sync();
      }

      startBtn.addEventListener("click", function () {
        if (running) {
          running = false;
          window.clearInterval(timer);
          startBtn.textContent = "계속";
          startBtn.className = "sb-btn sb-btn-primary";
          Core.audio.click();
        } else {
          if (rem <= 0) rem = refSt.seconds;
          running = true;
          startBtn.textContent = "일시정지";
          startBtn.className = "sb-btn sb-btn-danger";
          Core.audio.start();
          timer = window.setInterval(function () {
            rem--;
            sync();
            if (rem <= 3 && rem > 0) Core.audio.warnTick();
            if (rem <= 0) {
              running = false;
              window.clearInterval(timer);
              Core.audio.endChime(true);
              big.showResult({
                render: function (resMain) {
                  var vs = mk("div", "sbw-vs-result");
                  var bc = mk("div", "sbw-vs-card is-blue" + (blue > red ? " is-win" : ""));
                  bc.append(mk("div", "sbw-ref-name", (refSt.blueName || "청팀") + (blue > red ? " 👑 승리!" : "")), mk("div", "sbw-ref-score", String(blue)));
                  var rc = mk("div", "sbw-vs-card is-red" + (red > blue ? " is-win" : ""));
                  rc.append(mk("div", "sbw-ref-name", (refSt.redName || "홍팀") + (red > blue ? " 👑 승리!" : "")), mk("div", "sbw-ref-score", String(red)));
                  vs.append(bc, rc);
                  resMain.appendChild(vs);
                },
                onRetry: resetAll
              });
            }
          }, 1000);
        }
      });

      rstClockBtn.addEventListener("click", function () {
        Core.audio.click();
        running = false;
        window.clearInterval(timer);
        rem = refSt.seconds;
        startBtn.textContent = "시작";
        startBtn.className = "sb-btn sb-btn-primary";
        sync();
      });

      var undoBtn = mk("button", "sb-btn", "↩ 되돌리기");
      undoBtn.type = "button";
      undoBtn.addEventListener("click", function () {
        if (!history.length) return;
        Core.audio.click();
        var prev = history.pop();
        blue = prev[0]; red = prev[1]; bluePen = prev[2]; redPen = prev[3];
        sync();
      });

      var qrBtn = mk("button", "sb-btn sb-btn-primary", "📱 심판 QR 연결");
      qrBtn.type = "button";
      qrBtn.addEventListener("click", function () {
        Core.audio.click();
        var u = new URL("/join", window.location.origin);
        u.searchParams.set("court", String(refSt.court));
        Core.showQrModal("⚖️ " + refSt.court + "경기장 심판 QR", u.href, "심판 휴대폰으로 스캔해 점수를 입력할 수 있습니다");
      });

      var allRstBtn = mk("button", "sb-btn sb-btn-danger", "전체 초기화");
      allRstBtn.type = "button";
      allRstBtn.addEventListener("click", function () { Core.audio.click(); resetAll(); });

      big.stage.appendChild(wrap);
      big.foot.append(undoBtn, qrBtn, allRstBtn);
      sync();
    }

    function mountComboBig(onExit) {
      var list = comboSt.items.filter(Boolean);
      if (list.length < 3) list = ["앞차기", "돌려차기", "옆차기", "내려차기", "뒤차기", "뒤후려차기"];

      var big = Core.openBigScreen({ onExit: onExit });
      var stack = mk("div", "sbw-combo-stack");
      big.stage.appendChild(stack);

      function rollCombo() {
        stack.innerHTML = "";
        var picks = shuffle(list).slice(0, 3);
        picks.forEach(function (mv, i) {
          var card = mk("div", "sbw-combo-card");
          card.append(mk("div", "sbw-combo-num", String(i + 1)), mk("div", "sbw-combo-text", mv));
          stack.appendChild(card);
        });
        Core.audio.fanfare();
      }

      var drawBtn = mk("button", "sb-btn sb-btn-primary", "🦶 새 콤보 뽑기");
      drawBtn.type = "button";
      drawBtn.style.minWidth = "180px";
      drawBtn.addEventListener("click", rollCombo);
      big.foot.appendChild(drawBtn);
      rollCombo();
    }

    function mountStrikeBig(onExit) {
      var tCount = Math.max(1, Math.min(10, strikeSt.teams || 10));
      var rem = strikeSt.seconds;
      var running = false;
      var timer = null;
      var scores = [];
      for (var i = 0; i < tCount; i++) {
        scores.push({ id: i + 1, name: (i + 1) + "팀", side: i < Math.ceil(tCount / 2) ? "blue" : "red", connected: false, count: 0, maxPower: 0 });
      }

      var hudTime = mk("div", "sb-big-hud-pill", "남은 시간 " + formatMMSS(rem));
      var modeTitle = strikeSt.mode === "count" ? "횟수 챌린지" : (strikeSt.mode === "power" ? "최고 파워전" : "청·홍 파워전");
      var hudMode = mk("div", "sb-big-hud-pill", modeTitle);
      hudMode.style.color = "#38bdf8";

      var big = Core.openBigScreen({
        hasHud: true,
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () { running = false; window.clearInterval(timer); }
      });

      var grid = mk("div", "sbw-strike-grid");

      function paintGrid() {
        grid.innerHTML = "";
        scores.forEach(function (t) {
          var isRed = strikeSt.mode === "vs" && t.side === "red";
          var card = mk("div", "sbw-strike-card" + (isRed ? " is-red" : "") + (!t.connected ? " is-waiting" : ""));
          var mainVal = strikeSt.mode === "count" ? String(t.count) : String(t.maxPower);
          var subTxt = strikeSt.mode === "count" ? (t.connected ? ("최고 " + t.maxPower + "P") : "QR 대기 (터치 테스트)") : (t.connected ? (t.count + "회 타격") : "QR 대기 (터치 테스트)");
          card.append(
            mk("div", "sbw-strike-name", (strikeSt.mode === "vs" ? (isRed ? "홍 " : "청 ") : "") + t.name),
            mk("div", "sbw-strike-val", mainVal),
            mk("div", "sbw-strike-sub", subTxt)
          );
          card.addEventListener("click", function () {
            if (!running) {
              t.connected = !t.connected;
              Core.audio.click();
              paintGrid();
              return;
            }
            t.connected = true;
            t.count++;
            var pwr = randInt(45, 99);
            if (pwr > t.maxPower) t.maxPower = pwr;
            Core.audio.hit();
            paintGrid();
          });
          grid.appendChild(card);
        });
      }

      function resetAll() {
        running = false;
        window.clearInterval(timer);
        rem = strikeSt.seconds;
        scores.forEach(function (t) { t.count = 0; t.maxPower = 0; });
        hudTime.textContent = "남은 시간 " + formatMMSS(rem);
        startBtn.textContent = "시작";
        startBtn.className = "sb-btn sb-btn-primary";
        paintGrid();
      }

      var startBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      startBtn.type = "button";
      var qrBtn = mk("button", "sb-btn sb-btn-warn", "📱 참가 QR");
      qrBtn.type = "button";
      var rstBtn = mk("button", "sb-btn", "리셋");
      rstBtn.type = "button";

      qrBtn.addEventListener("click", function () {
        Core.audio.click();
        Core.showQrModal("💥 " + modeTitle + " QR 참가", window.location.origin + "/join", "센서 휴대폰으로 QR을 스캔해 팀에 참가하세요");
      });

      startBtn.addEventListener("click", function () {
        if (running) {
          running = false;
          window.clearInterval(timer);
          startBtn.textContent = "계속";
          startBtn.className = "sb-btn sb-btn-primary";
          Core.audio.click();
          return;
        }
        if (rem <= 0) rem = strikeSt.seconds;
        running = true;
        startBtn.textContent = "일시정지";
        startBtn.className = "sb-btn sb-btn-danger";
        Core.audio.start();
        timer = window.setInterval(function () {
          rem--;
          hudTime.textContent = "남은 시간 " + formatMMSS(rem);
          if (rem <= 3 && rem > 0) Core.audio.warnTick();
          if (rem <= 0) {
            running = false;
            window.clearInterval(timer);
            Core.audio.fanfare();
            big.showResult({
              render: function (resMain) {
                if (strikeSt.mode === "vs") {
                  var bSum = scores.filter(function (x) { return x.side === "blue"; }).reduce(function (a, b) { return a + b.maxPower; }, 0);
                  var rSum = scores.filter(function (x) { return x.side === "red"; }).reduce(function (a, b) { return a + b.maxPower; }, 0);
                  var vs = mk("div", "sbw-vs-result");
                  var bc = mk("div", "sbw-vs-card is-blue" + (bSum >= rSum ? " is-win" : ""));
                  bc.append(mk("div", "sbw-ref-name", "청팀" + (bSum > rSum ? " 👑 승리!" : "")), mk("div", "sbw-ref-score", String(bSum)));
                  var rc = mk("div", "sbw-vs-card is-red" + (rSum > bSum ? " is-win" : ""));
                  rc.append(mk("div", "sbw-ref-name", "홍팀" + (rSum > bSum ? " 👑 승리!" : "")), mk("div", "sbw-ref-score", String(rSum)));
                  vs.append(bc, rc);
                  resMain.appendChild(vs);
                } else {
                  var sorted = scores.slice().sort(function (a, b) {
                    return strikeSt.mode === "count" ? (b.count - a.count) : (b.maxPower - a.maxPower);
                  });
                  var top = sorted[0];
                  var val = strikeSt.mode === "count" ? (top.count + "회") : (top.maxPower + "P");
                  var sub = mk("div", "sb-result-sub", "🏆 1위 우승 (" + modeTitle + ")");
                  var tit = mk("div", "sb-result-title", top.name + " · " + val);
                  resMain.append(sub, tit);
                  window.requestAnimationFrame(function () {
                    Core.fitTextInBox(tit, resMain, { min: 48, max: 220, singleLine: true, padX: 0.9, padY: 0.7 });
                  });
                }
              },
              onRetry: resetAll
            });
          }
        }, 1000);
      });

      rstBtn.addEventListener("click", function () { Core.audio.click(); resetAll(); });

      big.hud.append(hudMode, hudTime);
      big.stage.appendChild(grid);
      big.foot.append(startBtn, qrBtn, rstBtn);
      paintGrid();
    }

    function mountBossBig(onExit) {
      var hp = bossSt.hp;
      var maxHp = bossSt.hp;
      var rem = bossSt.seconds;
      var running = false;
      var timer = null;

      var big = Core.openBigScreen({
        hasHud: true,
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () { running = false; window.clearInterval(timer); }
      });

      var hudTime = mk("div", "sb-big-hud-pill", "남은 시간 " + formatMMSS(rem));
      var wrap = mk("div", "sbw-boss-wrap");

      // 제8 원칙 유일 예외: 보스 격파 HP 게이지
      var hpWrap = mk("div", "sbw-boss-hp-wrap");
      var hpHead = mk("div", "sbw-boss-hp-head");
      var hpName = mk("span", "", "🐉 " + (bossSt.name || "보스 몬스터"));
      var hpNum = mk("span", "", hp + " / " + maxHp + " HP");
      hpNum.style.color = "#facc15";
      hpHead.append(hpName, hpNum);

      var track = mk("div", "sbw-boss-hp-track");
      var fill = mk("div", "sbw-boss-hp-fill");
      fill.style.width = "100%";
      track.appendChild(fill);
      hpWrap.append(hpHead, track);

      var avatar = mk("div", "sbw-boss-avatar");
      var em = mk("div", "sbw-boss-emoji", "🐉");
      avatar.appendChild(em);

      function syncBoss() {
        var pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
        fill.style.width = pct.toFixed(1) + "%";
        hpNum.textContent = Math.max(0, hp) + " / " + maxHp + " HP";
        hudTime.textContent = "남은 시간 " + formatMMSS(rem);
      }

      function hitBoss(dmg) {
        if (!running) return;
        hp = Math.max(0, hp - dmg);
        Core.audio.hit();
        em.style.transform = "scale(0.9)";
        window.setTimeout(function () { em.style.transform = "scale(1)"; }, 100);
        syncBoss();
        if (hp <= 0) {
          running = false;
          window.clearInterval(timer);
          Core.audio.fanfare();
          big.showResult({
            sub: (bossSt.name || "보스") + " 클리어!",
            title: "보스 격파 성공!",
            singleLine: true,
            onRetry: resetAll
          });
        }
      }

      avatar.addEventListener("click", function () { hitBoss(25); });

      function resetAll() {
        running = false;
        window.clearInterval(timer);
        hp = maxHp;
        rem = bossSt.seconds;
        startBtn.textContent = "시작";
        startBtn.className = "sb-btn sb-btn-primary";
        syncBoss();
      }

      var startBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      startBtn.type = "button";
      var hitBtn = mk("button", "sb-btn sb-btn-danger", "💥 타격 (+25)");
      hitBtn.type = "button";
      var qrBtn = mk("button", "sb-btn sb-btn-warn", "📱 참가 QR");
      qrBtn.type = "button";

      startBtn.addEventListener("click", function () {
        if (running) {
          running = false;
          window.clearInterval(timer);
          startBtn.textContent = "계속";
          startBtn.className = "sb-btn sb-btn-primary";
          return;
        }
        running = true;
        startBtn.textContent = "일시정지";
        startBtn.className = "sb-btn sb-btn-danger";
        Core.audio.start();
        timer = window.setInterval(function () {
          rem--;
          syncBoss();
          if (rem <= 0) {
            running = false;
            window.clearInterval(timer);
            Core.audio.endChime(true);
            big.showResult({ title: "시간 종료!", sub: "남은 HP " + hp, onRetry: resetAll });
          }
        }, 1000);
      });

      hitBtn.addEventListener("click", function () { hitBoss(25); });
      qrBtn.addEventListener("click", function () {
        Core.audio.click();
        Core.showQrModal("🐉 보스 격파 QR 참가", window.location.origin + "/join", "모두 함께 보스를 공격해 쓰러뜨리세요!");
      });

      wrap.append(hpWrap, avatar);
      big.hud.appendChild(hudTime);
      big.stage.appendChild(wrap);
      big.foot.append(startBtn, hitBtn, qrBtn);
      syncBoss();
    }

    function mountRelayBig(onExit) {
      var bCnt = 0, rCnt = 0;
      var rem = relaySt.seconds;
      var running = false;
      var timer = null;

      var big = Core.openBigScreen({
        hasHud: true,
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () { running = false; window.clearInterval(timer); }
      });

      var hudTime = mk("div", "sb-big-hud-pill", "목표 " + relaySt.target + "회 · 남은 시간 " + formatMMSS(rem));
      var boards = mk("div", "sbw-ref-boards");
      boards.style.width = "100%";
      boards.style.height = "100%";

      var bBox = mk("div", "sbw-ref-side is-blue");
      var bSc = mk("div", "sbw-ref-score", "0");
      var bBtn = mk("button", "sb-btn sb-btn-primary", "청팀 +1");
      bBtn.type = "button";
      bBox.append(mk("div", "sbw-ref-name", "청팀 릴레이"), bSc, bBtn);

      var rBox = mk("div", "sbw-ref-side is-red");
      var rSc = mk("div", "sbw-ref-score", "0");
      var rBtn = mk("button", "sb-btn sb-btn-danger", "홍팀 +1");
      rBtn.type = "button";
      rBox.append(mk("div", "sbw-ref-name", "홍팀 릴레이"), rSc, rBtn);
      boards.append(bBox, rBox);

      function finishRelay() {
        running = false;
        window.clearInterval(timer);
        Core.audio.fanfare();
        big.showResult({
          render: function (resMain) {
            var vs = mk("div", "sbw-vs-result");
            var bc = mk("div", "sbw-vs-card is-blue" + (bCnt >= rCnt ? " is-win" : ""));
            bc.append(mk("div", "sbw-ref-name", "청팀" + (bCnt > rCnt ? " 👑 승리!" : "")), mk("div", "sbw-ref-score", String(bCnt)));
            var rc = mk("div", "sbw-vs-card is-red" + (rCnt > bCnt ? " is-win" : ""));
            rc.append(mk("div", "sbw-ref-name", "홍팀" + (rCnt > bCnt ? " 👑 승리!" : "")), mk("div", "sbw-ref-score", String(rCnt)));
            vs.append(bc, rc);
            resMain.appendChild(vs);
          },
          onRetry: resetAll
        });
      }

      function sync() {
        bSc.textContent = String(bCnt);
        rSc.textContent = String(rCnt);
        hudTime.textContent = "목표 " + relaySt.target + "회 · 남은 시간 " + formatMMSS(rem);
      }

      function resetAll() {
        running = false;
        window.clearInterval(timer);
        bCnt = 0; rCnt = 0; rem = relaySt.seconds;
        startBtn.textContent = "시작";
        startBtn.className = "sb-btn sb-btn-primary";
        sync();
      }

      bBtn.addEventListener("click", function () {
        if (!running) return;
        bCnt++;
        Core.audio.hit();
        sync();
        if (bCnt >= relaySt.target) finishRelay();
      });

      rBtn.addEventListener("click", function () {
        if (!running) return;
        rCnt++;
        Core.audio.hit();
        sync();
        if (rCnt >= relaySt.target) finishRelay();
      });

      var startBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      startBtn.type = "button";
      var qrBtn = mk("button", "sb-btn sb-btn-warn", "📱 참가 QR");
      qrBtn.type = "button";

      startBtn.addEventListener("click", function () {
        if (running) {
          running = false;
          window.clearInterval(timer);
          startBtn.textContent = "계속";
          startBtn.className = "sb-btn sb-btn-primary";
          return;
        }
        running = true;
        startBtn.textContent = "일시정지";
        startBtn.className = "sb-btn sb-btn-danger";
        Core.audio.start();
        timer = window.setInterval(function () {
          rem--;
          sync();
          if (rem <= 0) finishRelay();
        }, 1000);
      });

      qrBtn.addEventListener("click", function () {
        Core.audio.click();
        Core.showQrModal("🏁 릴레이 대결 QR 참가", window.location.origin + "/join", "청팀·홍팀으로 나뉘어 목표 횟수를 먼저 채우세요!");
      });

      big.hud.appendChild(hudTime);
      big.stage.appendChild(boards);
      big.foot.append(startBtn, qrBtn);
      sync();
    }

    function mountKickCountBig(onExit) {
      var cfg = cloneKickCfg(kickSt);
      var index = 0, count = 0, status = "idle"; // idle|preparing|running|resting|paused|finished
      var pausedPhase = null, timer = null, deadline = 0, remainingMs = null, restLeft = 0, prepToken = 0;

      var big = Core.openBigScreen({
        isRunning: function () { return status === "running" || status === "resting" || status === "preparing"; },
        onExit: onExit,
        onCleanup: function () { prepToken++; window.clearTimeout(timer); }
      });

      var wrap = mk("div", "sbw-kick-wrap");
      var orderEl = mk("div", "sbw-kick-order", "");
      var nameEl = mk("div", "sbw-kick-name", "");
      var countEl = mk("div", "sbw-kick-count", "0");
      var targetEl = mk("div", "sbw-kick-target", "");
      var phaseEl = mk("div", "sbw-kick-phase", "");
      wrap.append(orderEl, nameEl, countEl, targetEl, phaseEl);

      var toggleBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      toggleBtn.type = "button";
      var skipBtn = mk("button", "sb-btn", "다음 종목");
      skipBtn.type = "button";
      var resetBtn = mk("button", "sb-btn", "처음부터");
      resetBtn.type = "button";

      function item() { return cfg.items[index] || { name: "발차기", target: 0 }; }
      function paint() {
        var it = item();
        var next = cfg.items[index + 1];
        orderEl.textContent = (index + 1) + " / " + cfg.items.length + " 종목" + (next ? " · 다음: " + next.name + " " + next.target + "회" : " · 마지막 종목");
        nameEl.textContent = it.name;
        countEl.textContent = String(count);
        targetEl.textContent = "/ " + it.target + "회";
        var pct = it.target > 0 ? Math.min(100, Math.round(count / it.target * 100)) : 0;
        if (status === "preparing") phaseEl.textContent = "준비";
        else if (status === "running") phaseEl.textContent = pct >= 100 ? "🏆 목표 달성!" : pct >= 80 ? "⚡ 라스트 스퍼트! (" + pct + "%)" : pct >= 50 ? "🔥 절반 돌파! (" + pct + "%)" : "신호음에 맞춰 힘차게! (" + cfg.intervalSec + "초 간격)";
        else if (status === "resting") phaseEl.textContent = "종목 완료! " + restLeft + "초 뒤 다음 발차기";
        else if (status === "paused") phaseEl.textContent = "일시정지 중";
        else if (status === "finished") phaseEl.textContent = "🎉 모든 목표 완료!";
        else phaseEl.textContent = "시작을 누르면 신호음에 맞춰 세어요";
        toggleBtn.textContent = (status === "running" || status === "resting" || status === "preparing") ? "일시정지"
          : status === "paused" ? "계속하기" : status === "finished" ? "다시 시작" : "시작";
        toggleBtn.className = "sb-btn " + (status === "running" || status === "resting" ? "sb-btn-danger" : "sb-btn-primary");
        skipBtn.disabled = index + 1 >= cfg.items.length;
        window.requestAnimationFrame(function () {
          Core.fitTextInBox(nameEl, wrap, { min: 40, max: 150, singleLine: true, padX: 0.92, padY: 0.3 });
          Core.fitTextInBox(countEl, wrap, { min: 80, max: 340, singleLine: true, padX: 0.92, padY: 0.45 });
        });
      }
      function stopTimers() { prepToken++; window.clearTimeout(timer); timer = null; }
      function schedule() { timer = window.setTimeout(beat, Math.max(0, deadline - performance.now())); }
      function restTick() {
        if (status !== "resting") return;
        restLeft = Math.ceil(Math.max(0, deadline - performance.now()) / 1000);
        if (restLeft <= 0) { index++; count = 0; status = "running"; deadline = performance.now(); beat(); }
        else { paint(); timer = window.setTimeout(restTick, Math.min(100, Math.max(10, deadline - performance.now()))); }
      }
      function completeStep() {
        stopTimers();
        Core.audio.endChime(false);
        if (index + 1 < cfg.items.length) {
          if (cfg.restSec > 0) { status = "resting"; deadline = performance.now() + cfg.restSec * 1000; restTick(); }
          else { index++; count = 0; status = "running"; deadline = performance.now() + cfg.intervalSec * 1000; paint(); schedule(); }
        } else {
          status = "finished";
          paint();
          var total = cfg.items.reduce(function (a, it) { return a + it.target; }, 0);
          big.showResult({ title: "목표 달성!", sub: "총 " + total + "회 완료", singleLine: true, onRetry: function () { resetAll(); start(); } });
        }
      }
      function beat() {
        if (status !== "running") return;
        var it = item();
        count++;
        if (count === Math.ceil(it.target / 2) && it.target >= 10) Core.audio.fanfare();
        else Core.audio.warnTick();
        paint();
        if (count >= it.target) { completeStep(); return; }
        deadline += cfg.intervalSec * 1000;
        if (deadline <= performance.now()) deadline = performance.now() + cfg.intervalSec * 1000;
        schedule();
      }
      function start() {
        stopTimers();
        var resuming = status === "paused" && remainingMs != null;
        if (status === "finished") { index = 0; count = 0; }
        if (resuming) {
          status = pausedPhase || "running";
          deadline = performance.now() + remainingMs;
          paint();
          if (status === "resting") restTick(); else schedule();
          return;
        }
        status = "preparing";
        paint();
        var token = prepToken;
        timer = window.setTimeout(function () {
          if (status !== "preparing" || token !== prepToken) return;
          status = "running";
          deadline = performance.now();
          Core.audio.start();
          beat();
        }, 2000);
      }
      function pause() {
        if (status === "running" || status === "resting") {
          pausedPhase = status;
          remainingMs = Math.max(0, deadline - performance.now());
        } else { pausedPhase = "running"; remainingMs = cfg.intervalSec * 1000; }
        stopTimers();
        status = "paused";
        paint();
      }
      function resetAll() {
        stopTimers();
        index = 0; count = 0; status = "idle"; remainingMs = null; pausedPhase = null;
        paint();
      }
      toggleBtn.addEventListener("click", function () {
        if (status === "running" || status === "resting" || status === "preparing") pause();
        else start();
      });
      skipBtn.addEventListener("click", function () {
        if (index + 1 >= cfg.items.length) return;
        Core.audio.click();
        var wasRunning = status === "running" || status === "resting";
        stopTimers();
        index++; count = 0;
        if (wasRunning) { status = "running"; deadline = performance.now() + cfg.intervalSec * 1000; schedule(); }
        else if (status !== "idle") { status = "paused"; pausedPhase = "running"; remainingMs = cfg.intervalSec * 1000; }
        paint();
      });
      resetBtn.addEventListener("click", function () { Core.audio.click(); resetAll(); });

      big.stage.appendChild(wrap);
      big.foot.append(toggleBtn, skipBtn, resetBtn);
      paint();
    }


    return {
      mountSetting: function (host, opts, rerender) {
        host.innerHTML = "";
        opts.setFootVisible(true);

        var subCard = mk("div", "sb-setting-card");
        var subRow = mk("div", "sbw-subtabs");
        SUBS.forEach(function (p) {
          var b = mk("button", "sbw-subtab" + (activeSub === p[0] ? " is-active" : ""), p[1]);
          b.type = "button";
          b.addEventListener("click", function () { Core.audio.click(); activeSub = p[0]; rerender(); });
          subRow.appendChild(b);
        });
        subCard.appendChild(subRow);
        host.appendChild(subCard);

        var c = mk("div", "sb-setting-card");
        if (activeSub === "referee") {
          c.appendChild(mk("h3", "sb-setting-card-title", "경기장 · 라운드 시간 · 선수명"));
          var r1 = mk("div", "sbe-btn-group");
          [30, 60, 90, 120].forEach(function (s) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (refSt.seconds === s ? " is-active" : ""), s + "초");
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); refSt.seconds = s; writeStore("ifirst_sb_thu_ref_v1", refSt); rerender(); });
            r1.appendChild(b);
          });
          var r2 = mk("div", "sbe-btn-group");
          var bIn = mk("input", "sbe-input"); bIn.value = refSt.blueName; bIn.placeholder = "청팀 이름";
          bIn.addEventListener("input", function () { refSt.blueName = bIn.value; writeStore("ifirst_sb_thu_ref_v1", refSt); });
          var rIn = mk("input", "sbe-input"); rIn.value = refSt.redName; rIn.placeholder = "홍팀 이름";
          rIn.addEventListener("input", function () { refSt.redName = rIn.value; writeStore("ifirst_sb_thu_ref_v1", refSt); });
          r2.append(bIn, rIn);
          c.append(r1, r2);
        } else if (activeSub === "kickcount") {
          c.appendChild(mk("h3", "sb-setting-card-title", "발차기 카운트 프리셋 · 신호 간격 · 종목"));
          var kp = mk("div", "sbe-btn-group");
          loadKickPresets().forEach(function (pr) {
            var b = mk("button", "sb-btn sbe-chip-btn", pr.name);
            b.type = "button";
            b.addEventListener("click", function () {
              Core.audio.click();
              kickSt = cloneKickCfg(pr.cfg);
              saveKickCfg();
              rerender();
            });
            kp.appendChild(b);
          });
          var savePresetBtn = mk("button", "sb-btn sbe-chip-btn", "현재 설정 프리셋 저장");
          savePresetBtn.type = "button";
          savePresetBtn.addEventListener("click", function () {
            Core.audio.click();
            var name = "내 프리셋 " + new Date().toLocaleDateString("ko-KR");
            try {
              var arr = JSON.parse(window.localStorage.getItem("ifirst_kick_presets_v1") || "[]");
              if (!Array.isArray(arr)) arr = [];
              arr.push({ id: "user-" + Date.now(), name: name, cfg: cloneKickCfg(kickSt) });
              window.localStorage.setItem("ifirst_kick_presets_v1", JSON.stringify(arr));
            } catch (_e) {}
            rerender();
          });
          kp.appendChild(savePresetBtn);
          c.appendChild(kp);

          var ki = mk("div", "sbe-btn-group");
          ki.appendChild(mk("span", "sbe-timer-unit", "신호 간격"));
          [1, 1.5, 2, 2.5, 3].forEach(function (sec) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (kickSt.intervalSec === sec ? " is-active" : ""), sec + "초");
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); kickSt.intervalSec = sec; saveKickCfg(); rerender(); });
            ki.appendChild(b);
          });
          ki.appendChild(mk("span", "sbe-timer-unit", "종목 사이 휴식"));
          [0, 3, 5, 10].forEach(function (sec) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (kickSt.restSec === sec ? " is-active" : ""), sec === 0 ? "없음" : sec + "초");
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); kickSt.restSec = sec; saveKickCfg(); rerender(); });
            ki.appendChild(b);
          });
          c.appendChild(ki);

          var klist = mk("div", "sbw-kick-list");
          kickSt.items.forEach(function (it, i) {
            var row = mk("div", "sbw-kick-row");
            var nameIn = mk("input", "sbe-input");
            nameIn.value = it.name;
            nameIn.placeholder = "발차기 이름";
            nameIn.addEventListener("input", function () { kickSt.items[i].name = nameIn.value.slice(0, 30); saveKickCfg(); });
            var targetIn = mk("input", "sbe-input sbw-kick-target-in");
            targetIn.type = "number";
            targetIn.min = "1";
            targetIn.max = "999";
            targetIn.value = String(it.target);
            targetIn.addEventListener("input", function () {
              kickSt.items[i].target = Math.max(1, Math.min(999, Math.round(Number(targetIn.value) || 1)));
              saveKickCfg();
            });
            var delBtn = mk("button", "sb-btn sb-btn-danger", "삭제");
            delBtn.type = "button";
            delBtn.disabled = kickSt.items.length <= 1;
            delBtn.addEventListener("click", function () {
              Core.audio.click();
              kickSt.items.splice(i, 1);
              saveKickCfg();
              rerender();
            });
            row.append(nameIn, targetIn, mk("span", "sbe-timer-unit", "회"), delBtn);
            klist.appendChild(row);
          });
          var addBtn = mk("button", "sb-btn", "+ 종목 추가");
          addBtn.type = "button";
          addBtn.addEventListener("click", function () {
            Core.audio.click();
            kickSt.items.push({ name: "앞차기", target: 50 });
            saveKickCfg();
            rerender();
          });
          klist.appendChild(addBtn);
          c.appendChild(klist);
        } else if (activeSub === "combo") {
          c.appendChild(mk("h3", "sb-setting-card-title", "발차기 콤보 동작 목록"));
          var g = mk("div", "sbw-grid-3");
          comboSt.items.forEach(function (mv, i) {
            var inp = mk("input", "sbe-input");
            inp.value = mv;
            inp.addEventListener("input", function () { comboSt.items[i] = inp.value; writeStore("ifirst_sb_thu_combo_v1", comboSt); });
            g.appendChild(inp);
          });
          c.appendChild(g);
        } else if (activeSub === "strike") {
          c.appendChild(mk("h3", "sb-setting-card-title", "타격·파워 챌린지 모드 및 제한 시간"));
          var rm = mk("div", "sbe-btn-group");
          [["count", "횟수 챌린지"], ["power", "최고 파워전"], ["vs", "청·홍 파워전"]].forEach(function (m) {
            var b = mk("button", "sb-btn sbe-mode-btn" + (strikeSt.mode === m[0] ? " is-active" : ""), m[1]);
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); strikeSt.mode = m[0]; writeStore("ifirst_sb_thu_strike_v1", strikeSt); rerender(); });
            rm.appendChild(b);
          });
          var rt = mk("div", "sbe-btn-group");
          [15, 30, 45, 60].forEach(function (sec) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (strikeSt.seconds === sec ? " is-active" : ""), sec + "초");
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); strikeSt.seconds = sec; writeStore("ifirst_sb_thu_strike_v1", strikeSt); rerender(); });
            rt.appendChild(b);
          });
          c.append(rm, rt);
        } else if (activeSub === "boss") {
          c.appendChild(mk("h3", "sb-setting-card-title", "보스 HP 및 제한 시간"));
          var rb = mk("div", "sbe-btn-group");
          [300, 500, 1000, 2000].forEach(function (hp) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (bossSt.hp === hp ? " is-active" : ""), "HP " + hp);
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); bossSt.hp = hp; writeStore("ifirst_sb_thu_boss_v1", bossSt); rerender(); });
            rb.appendChild(b);
          });
          c.appendChild(rb);
        } else {
          c.appendChild(mk("h3", "sb-setting-card-title", "릴레이 목표 타격 수"));
          var rr = mk("div", "sbe-btn-group");
          [50, 100, 150, 200].forEach(function (t) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (relaySt.target === t ? " is-active" : ""), t + "회");
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); relaySt.target = t; writeStore("ifirst_sb_thu_relay_v1", relaySt); rerender(); });
            rr.appendChild(b);
          });
          c.appendChild(rr);
        }
        host.appendChild(c);
        return null;
      },

      mountBig: function (onExit) {
        if (activeSub === "referee") mountRefereeBig(onExit);
        else if (activeSub === "combo") mountComboBig(onExit);
        else if (activeSub === "kickcount") mountKickCountBig(onExit);
        else if (activeSub === "strike") mountStrikeBig(onExit);
        else if (activeSub === "boss") mountBossBig(onExit);
        else mountRelayBig(onExit);
      }
    };
  }

  /* ==========================================================================
   * 5. 금요일 (게임) — 능력 피구 (26종 호환 · 3카드 선택 · 3배 종료음) · 몸으로 말해요
   * ======================================================================== */
  function buildFriday() {
    var activeSub = "dodge";
    var POWER_KEY = "dojang_arcade_dodge_powers_v3";
    var DEFAULT_POWERS = [
      { id: "p01", name: "반대 손잡이", desc: "모두 약한 손으로 던져요", tier: "fun", enabled: true },
      { id: "p02", name: "손이 시려워", desc: "공 잡기를 잠시 쉬어요", tier: "fun", enabled: true },
      { id: "p03", name: "너도 같이 가자", desc: "아웃될 때 함께 나설 친구 한 명을 골라요", tier: "strategy", enabled: true },
      { id: "p04", name: "팅팅탱탱", desc: "바닥에 튕긴 공도 잘 살피며 튕겨내요", tier: "fun", enabled: true },
      { id: "p05", name: "왕 vs 왕", desc: "각 팀 대표끼리 정면 대결을 펼쳐요", tier: "flip", enabled: true },
      { id: "p06", name: "공이 두 개라고?", desc: "공을 두 개로 늘려 박진감 넘치게 진행해요", tier: "strategy", enabled: true },
      { id: "p07", name: "헤딩 장인", desc: "머리로 공을 쳐내며 방어해 봐요", tier: "fun", enabled: true },
      { id: "p08", name: "운명의 짝궁", desc: "짝꿍과 함께 움직이며 서로를 지켜요", tier: "strategy", enabled: true },
      { id: "p09", name: "잡았다 요놈!", desc: "공을 잡으면 팀 분위기를 단숨에 끌어올려요", tier: "strategy", enabled: true },
      { id: "p10", name: "한 번 더!!", desc: "연속으로 한 번 더 기회를 얻어요", tier: "strategy", enabled: true },
      { id: "p11", name: "띠용띠용", desc: "탄력 있게 통통 튀며 공을 피해요", tier: "fun", enabled: true },
      { id: "p12", name: "티키타카", desc: "짧고 빠른 패스로 호흡을 맞춰요", tier: "strategy", enabled: true },
      { id: "p13", name: "목숨부자", desc: "여유 목숨으로 든든하게 버텨요", tier: "fun", enabled: true },
      { id: "p14", name: "마음의 눈", desc: "날아오는 공의 흐름을 집중해서 읽어요", tier: "fun", enabled: true },
      { id: "p15", name: "황금 몸통", desc: "단단한 몸통 방어로 공을 막아내요", tier: "fun", enabled: true },
      { id: "p16", name: "깡총깡총", desc: "가볍게 폴짝폴짝 뛰며 공을 피해요", tier: "fun", enabled: true },
      { id: "p17", name: "스파이크", desc: "강하고 빠른 스파이크 공격을 날려요", tier: "strategy", enabled: true },
      { id: "p18", name: "코끼리 좀비", desc: "묵직하게 버티며 끝까지 살아남아요", tier: "fun", enabled: true },
      { id: "p19", name: "황금 엉덩이", desc: "엉덩이까지 든든하게 방어해요", tier: "fun", enabled: true },
      { id: "p20", name: "황금 손바닥", desc: "손바닥 감각으로 공을 안정적으로 막아내요", tier: "fun", enabled: true },
      { id: "p21", name: "황금 다리", desc: "빠르고 튼튼한 다리 움직임으로 회피해요", tier: "fun", enabled: true },
      { id: "p22", name: "운동좀비", desc: "지치지 않고 끝까지 움직여요", tier: "strategy", enabled: true },
      { id: "p23", name: "깽깽이 피구", desc: "한 발 깽깽이로 균형을 잡으며 피해요", tier: "fun", enabled: true },
      { id: "p24", name: "쉿! 도서관 피구", desc: "조용하고 차분하게 집중해서 플레이해요", tier: "fun", enabled: true },
      { id: "p25", name: "두 손 공손히", desc: "두 손을 공손히 모은 자세로 규칙을 지켜요", tier: "fun", enabled: true },
      { id: "p26", name: "축구왕 슛돌이", desc: "발기술과 스텝으로 재치 있게 움직여요", tier: "fun", enabled: true }
    ];

    function loadPowers() {
      try {
        var raw = JSON.parse(window.localStorage.getItem(POWER_KEY) || "null");
        if (Array.isArray(raw) && raw.length) return raw;
      } catch (_e) {}
      return DEFAULT_POWERS.slice();
    }

    var dodgeSt = readStore("ifirst_sb_fri_dodge_v1", { seconds: 180 });
    var TIER_STYLE = {
      fun: { label: "💚 재미", color: "#4ade80" },
      strategy: { label: "💛 전략", color: "#facc15" },
      flip: { label: "❤️ 판뒤집기", color: "#fb7185" }
    };

    var CHARADES_TOPICS = {
      taekwondo: {
        name: "태권도",
        words: ["앞차기", "돌려차기", "옆차기", "뒤차기", "내려차기", "송판 격파", "품새", "겨루기", "기합", "도복 입기", "띠 묶기", "줄넘기", "팔굽혀펴기", "앞구르기", "호구 쓰기", "관장님", "사범님", "승급심사", "미트 차기", "다리 찢기", "주춤서기", "학다리서기", "차렷 경례", "버피 테스트"]
      },
      animals: {
        name: "동물",
        words: ["호랑이", "사자", "코끼리", "기린", "원숭이", "펭귄", "캥거루", "개구리", "토끼", "거북이", "악어", "뱀", "고릴라", "강아지", "고양이", "닭", "오리", "독수리", "상어", "문어", "판다", "치타", "공룡", "돌고래"]
      },
      food: {
        name: "음식",
        words: ["라면", "떡볶이", "피자", "햄버거", "치킨", "아이스크림", "수박", "바나나", "김밥", "만두", "짜장면", "탕후루", "솜사탕", "팝콘", "스파게티", "삼겹살", "초밥", "붕어빵", "핫도그", "도넛", "귤 까먹기", "레몬 먹기"]
      },
      sports: {
        name: "스포츠·놀이",
        words: ["축구", "농구", "야구", "배드민턴", "수영", "스키", "스케이트", "볼링", "탁구", "양궁", "복싱", "피구", "술래잡기", "무궁화꽃이피었습니다", "줄다리기", "제기차기", "딱지치기", "자전거 타기", "스케이트보드", "클라이밍"]
      },
      jobs: {
        name: "직업·사물",
        words: ["소방관", "경찰관", "의사", "요리사", "선생님", "우주비행사", "가수", "마술사", "미용사", "치과의사", "버스 기사", "로봇", "비행기", "청소기", "세탁기", "선풍기", "스마트폰", "카메라", "기타 치기", "드럼 치기"]
      }
    };
    var charSt = readStore("ifirst_sb_fri_char_v1", { topic: "taekwondo", seconds: 90 });

    function mountDodgeBig(onExit) {
      var powers = loadPowers().filter(function (p) { return p.enabled !== false; });
      if (powers.length < 3) powers = DEFAULT_POWERS.slice();
      var chosen = null;
      var rem = dodgeSt.seconds;
      var running = false;
      var timer = null;
      var blueOut = 0, redOut = 0;

      var big = Core.openBigScreen({
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () { running = false; window.clearInterval(timer); }
      });

      function showPickStage() {
        running = false;
        window.clearInterval(timer);
        chosen = null;
        rem = dodgeSt.seconds;
        blueOut = 0; redOut = 0;
        big.stage.innerHTML = "";
        big.foot.innerHTML = "";

        var picks = shuffle(powers).slice(0, 3);
        var grid = mk("div", "sbw-dodge-pick-grid");
        picks.forEach(function (card) {
          var meta = TIER_STYLE[card.tier] || TIER_STYLE.fun;
          var el = mk("button", "sbw-dodge-card");
          el.type = "button";
          el.style.setProperty("--d-accent", meta.color);
          el.append(
            mk("span", "sbw-dodge-tier", meta.label),
            mk("div", "sbw-dodge-name", card.name),
            mk("div", "sbw-dodge-desc", card.desc || "")
          );
          el.addEventListener("click", function () {
            Core.audio.cardFlip();
            chosen = card;
            showMatchStage();
          });
          grid.appendChild(el);
        });
        big.stage.appendChild(grid);

        var rerollBtn = mk("button", "sb-btn sb-btn-primary", "🔄 능력 3장 다시 뽑기");
        rerollBtn.type = "button";
        rerollBtn.addEventListener("click", function () { Core.audio.cardFlip(); showPickStage(); });
        big.foot.appendChild(rerollBtn);
      }

      function showMatchStage() {
        big.stage.innerHTML = "";
        big.foot.innerHTML = "";

        var wrap = mk("div", "sbw-dodge-match");
        var banner = mk("div", "sbw-dodge-banner");
        var bLeft = mk("div", "");
        var bNm = mk("div", "", "⚡ " + chosen.name);
        bNm.style.fontSize = "34px"; bNm.style.fontWeight = "800"; bNm.style.color = "#facc15";
        var bDs = mk("div", "", chosen.desc || "");
        bDs.style.fontSize = "22px"; bDs.style.fontWeight = "800"; bDs.style.color = "#e2e8f0";
        bLeft.append(bNm, bDs);
        banner.appendChild(bLeft);

        var clockEl = mk("div", "sb-big-display", formatMMSS(rem));
        clockEl.style.flex = "1 1 0";

        var scores = mk("div", "sbw-dodge-scores");
        var bBox = mk("div", "sbw-dodge-team-box is-blue");
        var bVal = mk("span", "", "청팀 아웃 " + blueOut);
        var bPlus = mk("button", "sb-btn sb-btn-primary", "+1");
        bPlus.type = "button";
        bPlus.addEventListener("click", function () { Core.audio.tick(); blueOut++; bVal.textContent = "청팀 아웃 " + blueOut; });
        bBox.append(bVal, bPlus);

        var rBox = mk("div", "sbw-dodge-team-box is-red");
        var rVal = mk("span", "", "홍팀 아웃 " + redOut);
        var rPlus = mk("button", "sb-btn sb-btn-danger", "+1");
        rPlus.type = "button";
        rPlus.addEventListener("click", function () { Core.audio.tick(); redOut++; rVal.textContent = "홍팀 아웃 " + redOut; });
        rBox.append(rVal, rPlus);
        scores.append(bBox, rBox);

        wrap.append(banner, clockEl, scores);
        big.stage.appendChild(wrap);

        function paintClock() {
          clockEl.textContent = formatMMSS(rem);
          clockEl.style.color = rem <= 10 ? "#fb7185" : "#ffffff";
          Core.fitTextInBox(clockEl, clockEl, { min: 80, max: 280, singleLine: true, padX: 0.9, padY: 0.86 });
        }

        var toggleBtn = mk("button", "sb-btn sb-btn-primary", "경기 시작");
        toggleBtn.type = "button";
        var repickBtn = mk("button", "sb-btn sb-btn-warn", "능력 다시 뽑기");
        repickBtn.type = "button";
        var rstBtn = mk("button", "sb-btn", "시간 리셋");
        rstBtn.type = "button";

        toggleBtn.addEventListener("click", function () {
          if (running) {
            running = false;
            window.clearInterval(timer);
            toggleBtn.textContent = "계속";
            toggleBtn.className = "sb-btn sb-btn-primary";
            Core.audio.click();
          } else {
            if (rem <= 0) rem = dodgeSt.seconds;
            running = true;
            toggleBtn.textContent = "일시정지";
            toggleBtn.className = "sb-btn sb-btn-danger";
            Core.audio.start();
            timer = window.setInterval(function () {
              rem--;
              paintClock();
              if (rem <= 3 && rem > 0) Core.audio.warnTick();
              if (rem <= 0) {
                running = false;
                window.clearInterval(timer);
                // 시간 종료 시 안내 음성 없이 3배 증폭 종료 신호음만 재생
                Core.audio.endChime(true);
                big.showResult({
                  title: "경기 종료!",
                  sub: "청팀 아웃 " + blueOut + " · 홍팀 아웃 " + redOut,
                  singleLine: true,
                  onRetry: showPickStage
                });
              }
            }, 1000);
          }
        });

        repickBtn.addEventListener("click", function () { Core.audio.cardFlip(); showPickStage(); });
        rstBtn.addEventListener("click", function () {
          Core.audio.click();
          running = false;
          window.clearInterval(timer);
          rem = dodgeSt.seconds;
          toggleBtn.textContent = "경기 시작";
          toggleBtn.className = "sb-btn sb-btn-primary";
          paintClock();
        });

        big.foot.append(toggleBtn, repickBtn, rstBtn);
        window.requestAnimationFrame(paintClock);
      }

      showPickStage();
    }

    function mountCharadesBig(onExit) {
      var topic = CHARADES_TOPICS[charSt.topic] || CHARADES_TOPICS.taekwondo;
      var deck = shuffle(topic.words);
      var idx = 0;
      var score = 0;
      var rem = charSt.seconds;
      var running = false;
      var timer = null;

      var hudTime = mk("div", "sb-big-hud-pill", "남은 시간 " + formatMMSS(rem));
      var hudScore = mk("div", "sb-big-hud-pill", "맞춤 " + score + "개");
      hudScore.style.color = "#34d399";

      var display = mk("div", "sb-big-display", topic.name + " 준비!");
      var startBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      startBtn.type = "button";
      var passBtn = mk("button", "sb-btn sb-btn-warn", "패스");
      passBtn.type = "button";
      passBtn.style.display = "none";
      var okBtn = mk("button", "sb-btn sb-btn-success", "⭕ 정답!");
      okBtn.type = "button";
      okBtn.style.display = "none";

      var big = Core.openBigScreen({
        hasHud: true,
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () { running = false; window.clearInterval(timer); }
      });

      function showWord(txt, color) {
        display.textContent = txt;
        display.style.color = color || "#facc15";
        Core.fitTextInBox(display, big.stage, { min: 56, max: 320, singleLine: "auto", padX: 0.88, padY: 0.8 });
      }

      function nextCard() {
        idx++;
        if (idx >= deck.length) { deck = shuffle(topic.words); idx = 0; }
        showWord(deck[idx], "#facc15");
      }

      function resetAll() {
        running = false;
        window.clearInterval(timer);
        score = 0;
        rem = charSt.seconds;
        deck = shuffle(topic.words);
        idx = 0;
        hudTime.textContent = "남은 시간 " + formatMMSS(rem);
        hudScore.textContent = "맞춤 0개";
        startBtn.style.display = "inline-flex";
        passBtn.style.display = "none";
        okBtn.style.display = "none";
        showWord(topic.name + " 준비!", "#ffffff");
      }

      startBtn.addEventListener("click", function () {
        running = true;
        startBtn.style.display = "none";
        passBtn.style.display = "inline-flex";
        okBtn.style.display = "inline-flex";
        Core.audio.start();
        showWord(deck[idx], "#facc15");
        timer = window.setInterval(function () {
          rem--;
          hudTime.textContent = "남은 시간 " + formatMMSS(rem);
          if (rem <= 3 && rem > 0) Core.audio.warnTick();
          if (rem <= 0) {
            running = false;
            window.clearInterval(timer);
            Core.audio.fanfare();
            big.showResult({
              sub: "몸으로 말해요 (" + topic.name + ")",
              title: "총 " + score + "개 성공!",
              singleLine: true,
              onRetry: resetAll
            });
          }
        }, 1000);
      });

      passBtn.addEventListener("click", function () { Core.audio.click(); nextCard(); });
      okBtn.addEventListener("click", function () {
        score++;
        hudScore.textContent = "맞춤 " + score + "개";
        Core.audio.fanfare();
        nextCard();
      });

      big.hud.append(hudTime, hudScore);
      big.stage.appendChild(display);
      big.foot.append(startBtn, passBtn, okBtn);
      window.requestAnimationFrame(resetAll);
    }

    return {
      mountSetting: function (host, opts, rerender) {
        host.innerHTML = "";
        opts.setFootVisible(true);

        var subCard = mk("div", "sb-setting-card");
        var subRow = mk("div", "sbw-subtabs");
        [["dodge", "🏐 능력 피구"], ["charades", "🎭 몸으로 말해요"]].forEach(function (p) {
          var b = mk("button", "sbw-subtab" + (activeSub === p[0] ? " is-active" : ""), p[1]);
          b.type = "button";
          b.addEventListener("click", function () { Core.audio.click(); activeSub = p[0]; rerender(); });
          subRow.appendChild(b);
        });
        subCard.appendChild(subRow);
        host.appendChild(subCard);

        var c = mk("div", "sb-setting-card");
        if (activeSub === "dodge") {
          c.appendChild(mk("h3", "sb-setting-card-title", "능력 피구 경기 시간 (26종 능력 자동 연동)"));
          var r = mk("div", "sbe-btn-group");
          [120, 180, 240, 300].forEach(function (s) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (dodgeSt.seconds === s ? " is-active" : ""), (s / 60) + "분");
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); dodgeSt.seconds = s; writeStore("ifirst_sb_fri_dodge_v1", dodgeSt); rerender(); });
            r.appendChild(b);
          });
          c.appendChild(r);
        } else {
          c.appendChild(mk("h3", "sb-setting-card-title", "초등학생용 주제 5종 및 제한 시간"));
          var rt = mk("div", "sbe-btn-group");
          Object.keys(CHARADES_TOPICS).forEach(function (tk) {
            var b = mk("button", "sb-btn sbe-mode-btn" + (charSt.topic === tk ? " is-active" : ""), CHARADES_TOPICS[tk].name);
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); charSt.topic = tk; writeStore("ifirst_sb_fri_char_v1", charSt); rerender(); });
            rt.appendChild(b);
          });
          var rs = mk("div", "sbe-btn-group");
          [60, 90, 120, 180].forEach(function (sec) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (charSt.seconds === sec ? " is-active" : ""), sec + "초");
            b.type = "button";
            b.addEventListener("click", function () { Core.audio.click(); charSt.seconds = sec; writeStore("ifirst_sb_fri_char_v1", charSt); rerender(); });
            rs.appendChild(b);
          });
          c.append(rt, rs);
        }
        host.appendChild(c);
        return null;
      },

      mountBig: function (onExit) {
        if (activeSub === "dodge") mountDodgeBig(onExit);
        else mountCharadesBig(onExit);
      }
    };
  }

  var days = {
    mon: buildMonday(),
    tue: buildTuesday(),
    wed: buildWednesday(),
    thu: buildThursday(),
    fri: buildFriday()
  };

  Core.registerModule("weekday", {
    mountSetting: function (host, opts) {
      var day = days[opts.toolId] || days.mon;
      var cleanup = null;
      function renderSelf() {
        if (typeof cleanup === "function") cleanup();
        cleanup = day.mountSetting(host, opts, renderSelf);
      }
      renderSelf();
      return function () {
        if (typeof cleanup === "function") cleanup();
      };
    },
    mountBig: function (opts) {
      var day = days[opts.toolId] || days.mon;
      day.mountBig(opts.onExitToSetting);
    }
  });
})();
