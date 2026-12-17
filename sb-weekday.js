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

  /* 준비 단계 통일: 처음 시작할 때만 '준비 음성·텍스트 → 큰 휘슬 1초 → 바로 진행'을 거치고, 일시정지 후 계속은 바로 잇는다.
     gate()가 true를 돌려주면 준비 중/취소로 처리된 것이니 호출 쪽은 시작하지 않는다. */
  function createPrep(opts) {
    var noStartSound = !!(opts && opts.noStartSound);
    var preparing = false;
    var cancelFn = null;
    var startedOnce = false;
    var api = {
      isPreparing: function () { return preparing; },
      cancel: function () {
        preparing = false;
        if (cancelFn) { cancelFn(); cancelFn = null; }
      },
      reset: function () { startedOnce = false; api.cancel(); },
      markStarted: function () { startedOnce = true; },
      gate: function (btn, onReady, begin) {
        if (preparing) {
          api.cancel();
          if (btn) { btn.textContent = "시작"; btn.className = "sb-btn sb-btn-primary"; }
          return true;
        }
        if (startedOnce) return false;
        preparing = true;
        if (btn) { btn.textContent = "준비 취소"; btn.className = "sb-btn sb-btn-warn"; }
        cancelFn = Core.prepareReadyStart({
          noStartSound: noStartSound,
          onPhase: function (ph) { if (ph === "ready" && onReady) onReady(); },
          onStart: function () {
            preparing = false;
            cancelFn = null;
            startedOnce = true;
            begin(true);
          }
        });
        return true;
      }
    };
    return api;
  }

  /* 새로고침 위치 유지: 요일 내부 서브탭까지 저장한다 (sb-home POS_KEY와 동일). */
  function saveSbPos(toolId, subId) {
    try {
      window.sessionStorage.setItem("ifirst_sb_pos_v1",
        JSON.stringify({ cat: "weekday", tool: toolId, sub: subId || null }));
    } catch (_e) {}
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
    /* 배속은 0.50~1.50 범위에서 0.05 단위로만 저장한다(부동소수점 오차 정리 포함). */
    function normSpeedMult(v) {
      var n = Number(v);
      if (!isFinite(n)) n = 1;
      n = Math.max(0.5, Math.min(1.5, n));
      return Math.round(Math.round(n / 0.05) * 0.05 * 100) / 100;
    }
    function normShuttle() {
      if ([5, 8, 10, 15, 20].indexOf(shuttleSt.distance) === -1) shuttleSt.distance = 10;
      shuttleSt.speedMult = normSpeedMult(shuttleSt.speedMult);
      shuttleSt.startLevel = clampNum(shuttleSt.startLevel, 1, 21, 1);
      shuttleSt.goal = clampNum(shuttleSt.goal, 0, 1000, 0);
      if (shuttleSt.voiceMode !== "round") shuttleSt.voiceMode = "leg";
    }
    function saveShuttle() {
      normShuttle();
      writeStore("ifirst_sb_mon_shuttle_v1", shuttleSt);
    }
    normShuttle();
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
      /* 저장된 편집분은 항목이 1개 이하여도 그대로 둔다.
         프리셋으로 몰래 대체하지 않고, 설정·큰화면에서 부족함을 알린다. */
      if (!Array.isArray(raw)) return WHEEL_PRESETS[pk].items.slice();
      return raw.map(function (x) { return String(x == null ? "" : x).slice(0, 40); }).slice(0, WHEEL_MAX);
    }
    function wheelValidItems() {
      return wheelSt.byPreset[wheelSt.preset]
        .map(function (x) { return String(x || "").trim(); }).filter(Boolean);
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

    var KING_MIN_MOVES = 1;
    var KING_MAX_MOVES = 12;
    var kingSt = readStore("ifirst_sb_mon_king_v1", {
      stepSec: 30,
      moves: ["모아뛰기", "번갈아뛰기", "이중뛰기"],
      rosterText: "",
      randomOrder: false
    });
    function normKing() {
      if ([15, 20, 30, 45, 60].indexOf(kingSt.stepSec) === -1) kingSt.stepSec = 30;
      if (!Array.isArray(kingSt.moves) || !kingSt.moves.length) {
        kingSt.moves = ["모아뛰기", "번갈아뛰기", "이중뛰기"];
      }
      kingSt.moves = kingSt.moves.slice(0, KING_MAX_MOVES)
        .map(function (x) { return String(x == null ? "" : x).slice(0, 40); });
      if (kingSt.moves.length < KING_MIN_MOVES) kingSt.moves = ["모아뛰기"];
      kingSt.rosterText = String(kingSt.rosterText || "").slice(0, 4000);
      kingSt.randomOrder = kingSt.randomOrder === true;
    }
    function saveKing() {
      normKing();
      writeStore("ifirst_sb_mon_king_v1", kingSt);
    }
    /* 참가자 명단: 줄바꿈/쉼표로 나누고, 같은 이름은 한 번만 참여한다. */
    function parseKingRoster(txt) {
      var seen = {};
      return String(txt || "")
        .split(/[\n,]+/)
        .map(function (x) { return x.trim().slice(0, 20); })
        .filter(function (nm) {
          if (!nm || seen[nm]) return false;
          seen[nm] = true;
          return true;
        });
    }
    normKing();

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
      var prep = createPrep();
      var preparing = false;
      var started = false;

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
      big.stage.classList.add("sbw-interval-big");

      function nextPos() {
        var nIdx = exIdx + 1;
        var nRound = roundIdx;
        if (nIdx >= list.length) { nIdx = 0; nRound++; }
        return { idx: nIdx, round: nRound };
      }
      function isLastPos() {
        return exIdx === list.length - 1 && roundIdx === st.repeats - 1;
      }

      /* 전체 남은 시간: 현재 구간 + 남은 운동 + (서킷) 사이 휴식 전부 포함 */
      function totalRemainSec() {
        var workSum = list.reduce(function (a, x) { return a + x.seconds; }, 0);
        var roundsAfter = Math.max(0, st.repeats - 1 - roundIdx);
        var afterInRound = list.slice(exIdx + 1).reduce(function (a, x) { return a + x.seconds; }, 0);
        var worksAfter = (list.length - 1 - exIdx) + roundsAfter * list.length;
        if (phase === "rest") {
          var restsAfter = isCircuit ? Math.max(0, worksAfter - 1) * st.restSec : 0;
          return Math.max(0, remSec) + afterInRound + roundsAfter * workSum + restsAfter;
        }
        var rests = isCircuit ? Math.max(0, worksAfter) * st.restSec : 0;
        return Math.max(0, remSec) + afterInRound + roundsAfter * workSum + rests;
      }

      function paint() {
        var cur = list[exIdx] || list[0];
        var nxt = list[nextPos().idx] || list[0];
        var counting = isCircuit && phase === "rest" && remSec <= 5 && remSec >= 1;
        hudPill.textContent = (exIdx + 1) + "/" + list.length + "번째 · " + (roundIdx + 1) + "/" + st.repeats + "반복"
          + " · 전체 남은 " + formatMMSS(totalRemainSec());
        badge.className = "sbw-phase-badge " + (phase === "work" ? "is-work" : "is-rest");
        badge.textContent = preparing ? "준비" : (phase === "work" ? (isCircuit ? "서킷 운동" : "운동") : (counting ? "준비하세요" : "휴식"));
        nameEl.textContent = (preparing || !started) ? "준비" : (phase === "work" ? cur.name : ("다음: " + nxt.name));
        goalEl.textContent = isCircuit
          ? (phase === "work"
            ? (cur.goal ? "목표 " + cur.goal : "")
            : (nxt.goal ? "목표 " + nxt.goal : ""))
          : "";
        clockEl.textContent = formatMMSS(remSec);
        clockEl.classList.toggle("is-countdown", counting);
        Core.fitTextInBox(nameEl, nameEl, { min: 44, max: 180, singleLine: true, padX: 0.98, padY: 0.98 });
        goalEl.style.display = goalEl.textContent ? "flex" : "none";
        if (goalEl.textContent) {
          Core.fitTextInBox(goalEl, goalEl, { min: 22, max: 46, singleLine: true, padX: 0.94, padY: 0.9 });
        }
        Core.fitTextInBox(clockEl, clockEl, { min: 96, max: 560, singleLine: true, padX: 0.98, padY: 0.98, lineHeight: 1.0 });
      }

      function resetAll() {
        running = false;
        paused = false;
        preparing = false;
        started = false;
        prep.reset();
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
        Core.audio.whistle();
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
                // 결과 팝업 '다시' = 재시작으로 통일한다.
                onRetry: function () { resetAll(); }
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

      function startRun(fromPrep) {
        if (!fromPrep) {
          /* 제3 원칙 4번: 준비 음성·텍스트 → 큰 휘슬 1초 → 바로 진행 */
          if (prep.gate(toggleBtn, function () { preparing = true; paint(); },
            function () { preparing = false; startRun(true); })) return;
          preparing = false;
        }
        running = true;
        paused = false;
        started = true;
        toggleBtn.textContent = "일시정지";
        toggleBtn.className = "sb-btn sb-btn-danger";
        paint();
        window.clearInterval(timer);
        timer = window.setInterval(stepSec, 1000);
      }

      toggleBtn.addEventListener("click", function () {
        if (!running) {
          startRun();
        } else if (!paused) {
          paused = true;
          toggleBtn.textContent = "계속";
          toggleBtn.className = "sb-btn sb-btn-primary";
          } else {
          paused = false;
          toggleBtn.textContent = "일시정지";
          toggleBtn.className = "sb-btn sb-btn-danger";
          }
      });

      resetBtn.addEventListener("click", function () {
        resetAll();
      });

      big.hud.append(badge, hudPill);
      big.stage.appendChild(wrap);
      big.foot.append(toggleBtn, resetBtn);
      window.requestAnimationFrame(paint);
    }

    function mountShuttleBig(onExit) {
      /* phase: idle(시작 전) → prep(준비) → leg(구간 진행) → done(종료)
         일시정지하면 현재 단계의 남은 시간(remainMs)을 그대로 보존해,
         재개할 때 구간을 처음부터 다시 세지 않고 남은 만큼만 이어서 센다. */
      var running = false;   // 세션 진행 중(일시정지 포함) — 나가기 확인 기준
      var paused = false;
      var phase = "idle";
      var completed = 0;
      var timer = null;
      var endsAt = 0;
      var remainMs = null;
      var PREP_MS = 1800;

      function currentLevelInfo(done) {
        var off = done;
        for (var lv = shuttleSt.startLevel; lv <= 21; lv++) {
          var legs = SHUTTLE_COUNTS[lv - 1];
          if (off < legs) return { level: lv, speed: SHUTTLE_SPEEDS[lv - 1], idx: off + 1, legs: legs };
          off -= legs;
        }
        return null;
      }

      function legMs(info) {
        return Math.max(1200, Math.round((shuttleSt.distance * 3600) / info.speed / shuttleSt.speedMult));
      }

      var hudPill = mk("div", "sb-big-hud-pill", "");
      var hudSpeed = mk("div", "sb-big-hud-pill", "");
      hudSpeed.style.color = "#38bdf8";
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
          paused = false;
          window.clearTimeout(timer);
        }
      });

      function shownCount() {
        return shuttleSt.voiceMode === "round" ? Math.floor(completed / 2) : completed;
      }

      function paint() {
        var info = currentLevelInfo(completed) || { level: 21, speed: 18.5, idx: 1, legs: 16 };
        hudPill.textContent = info.level + "단계 · " + shuttleSt.distance + "m · " + info.speed + "km/h"
          + (shuttleSt.goal > 0 ? (" · 목표 " + shuttleSt.goal) : "");
        hudSpeed.textContent = "배속 " + shuttleSt.speedMult.toFixed(2) + "×"
          + (phase === "prep" ? " · 준비" : (paused ? " · 일시정지" : ""));
        display.textContent = (phase === "prep" || phase === "idle") ? "준비" : String(shownCount());
        display.style.color = "#facc15";
        Core.fitTextInBox(display, big.stage, { min: 90, max: 580, singleLine: true, padX: 0.94, padY: 0.94 });
      }

      function setToggle(label, cls) {
        toggleBtn.textContent = label;
        toggleBtn.className = "sb-btn " + cls;
      }

      function resetAll() {
        running = false;
        paused = false;
        phase = "idle";
        window.clearTimeout(timer);
        remainMs = null;
        completed = 0;
        setToggle("시작", "sb-btn-primary");
        paint();
      }

      function schedule(ms) {
        window.clearTimeout(timer);
        remainMs = null;
        endsAt = Date.now() + ms;
        timer = window.setTimeout(onPhaseEnd, ms);
      }

      function finish(title, sub) {
        running = false;
        paused = false;
        phase = "done";
        window.clearTimeout(timer);
        remainMs = null;
        Core.audio.fanfare();
        // 결과 팝업 '다시' = 재시작으로 통일한다.
        big.showResult({ title: title, sub: sub, singleLine: true, onRetry: function () { resetAll(); } });
      }

      function startLeg() {
        var info = currentLevelInfo(completed);
        if (!info) {
          finish("완주 축하!", "총 " + shownCount() + "회 달성");
          return;
        }
        phase = "leg";
        paint();
        schedule(legMs(info));
      }

      function onPhaseEnd() {
        if (!running || paused) return;
        if (phase === "prep") {
          /* 큰 휘슬 1초가 울리면 바로 첫 구간을 진행한다. */
          Core.audio.whistleLong();
          startLeg();
          return;
        }
        if (phase !== "leg") return;
        completed++;
        var cnt = shownCount();
        /* 셔틀런은 음성으로 숫자를 읽지 않고 출발음 신호만 준다. */
        Core.audio.whistleLong();
        paint();
        if (shuttleSt.goal > 0 && cnt >= shuttleSt.goal) {
          finish("목표 달성!", cnt + "회 완료!");
          return;
        }
        startLeg();
      }

      function startSession() {
        /* 처음 시작: 준비 텍스트·음성 뒤 큰 휘슬 1초가 울리면 바로 첫 구간을 진행한다. */
        running = true;
        paused = false;
        phase = "prep";
        setToggle("일시정지", "sb-btn-danger");
        Core.audio.speak("준비");
        paint();
        schedule(PREP_MS);
      }

      toggleBtn.addEventListener("click", function () {
        if (running && !paused) {
          /* 일시정지: 남은 구간 시간을 ms 단위로 보존한다. */
          paused = true;
          remainMs = Math.max(0, endsAt - Date.now());
          window.clearTimeout(timer);
          setToggle("계속", "sb-btn-primary");
          paint();
        } else if (running && paused) {
          /* 재개: 보존한 남은 시간만큼만 이어서 센다(구간 전체 재시작 아님). */
          paused = false;
          setToggle("일시정지", "sb-btn-danger");
          paint();
          schedule(remainMs == null ? 0 : remainMs);
        } else {
          startSession();
        }
      });

      resetBtn.addEventListener("click", function () {
        resetAll();
      });

      big.hud.append(hudPill, hudSpeed);
      big.stage.appendChild(display);
      big.foot.append(toggleBtn, resetBtn);
      window.requestAnimationFrame(paint);
    }

    function mountWheelBig(onExit) {
      var COLORS = ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#fb7185", "#60a5fa", "#f472b6", "#2dd4bf", "#fb923c", "#c084fc", "#4ade80", "#facc15"];
      var spinning = false;
      var curAngle = 0;
      var raf = null;

      var layout = mk("div", "sbw-wheel-layout");
      var wrap = mk("div", "sbw-wheel-wrap");
      var listEl = mk("div", "sbw-wheel-list");
      var pointer = mk("div", "sbw-wheel-pointer");
      var svgNS = "http://www.w3.org/2000/svg";
      var svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("viewBox", "0 0 560 560");
      svg.setAttribute("class", "sbw-wheel-svg");

      var spinBtn = mk("button", "sbw-wheel-spin-btn", "돌리기");
      spinBtn.type = "button";

      wrap.append(pointer, svg, spinBtn);
      layout.append(wrap, listEl);
      var listRows = [];
      function paintWheelList(items, activeIdx) {
        listEl.innerHTML = "";
        listRows = [];
        var fontPx = items.length <= 6 ? 40 : (items.length <= 9 ? 34 : 29);
        items.forEach(function (txt, i) {
          var row = mk("div", "sbw-wheel-list-row" + (i === activeIdx ? " is-active" : ""));
          row.style.setProperty("--w-accent", COLORS[i % COLORS.length]);
          var dot = mk("span", "sbw-wheel-list-dot");
          var label = mk("span", "sbw-wheel-list-label", txt);
          label.style.fontSize = fontPx + "px";
          row.append(dot, label);
          listEl.appendChild(row);
          listRows.push(row);
        });
      }
      function highlightWheelList(idx) {
        listRows.forEach(function (row, i) {
          row.classList.toggle("is-active", i === idx);
        });
      }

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
        var items = wheelValidItems();
        while (svg.firstChild) svg.removeChild(svg.firstChild);
        if (items.length < WHEEL_MIN) {
          /* 프리셋으로 몰래 바꾸지 않고 부족한 상태를 그대로 보여 준다. */
          var msg = document.createElementNS(svgNS, "text");
          msg.setAttribute("x", "280");
          msg.setAttribute("y", "280");
          msg.setAttribute("text-anchor", "middle");
          msg.setAttribute("dominant-baseline", "central");
          msg.setAttribute("fill", "#facc15");
          msg.setAttribute("font-size", "30");
          msg.setAttribute("font-weight", "800");
          msg.textContent = "항목이 " + WHEEL_MIN + "개 이상 필요해요";
          svg.appendChild(msg);
          spinBtn.disabled = true;
          spinBtn.textContent = "항목 부족";
          return;
        }
        spinBtn.disabled = false;
        spinBtn.textContent = "돌리기";
        paintWheelList(items, -1);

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

          /* 원판 안 텍스트 없음: 옆 큰 목록이 항목을 보여 준다 (v118). */
        }
      }

      drawWheel();

      function spin() {
        if (spinning) return;
        var items = wheelValidItems();
        if (items.length < WHEEL_MIN) {
          Core.toast("룰렛 항목이 " + WHEEL_MIN + "개 이상 필요해요. 설정에서 항목을 채워 주세요.");
          return;
        }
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
            highlightWheelList(sliceNow);
            Core.audio.tick();
          }
          if (p < 1) {
            raf = requestAnimationFrame(anim);
          } else {
            spinning = false;
            spinBtn.disabled = false;
            highlightWheelList(winIdx);
            Core.audio.fanfare();
            var winText = String(items[winIdx] || "").trim();
            var winParts = winText.match(/^(.*?)\s*(\d+\s*(?:회|초|분|개))$/);
            var winName = winParts ? winParts[1].trim() : winText;
            var winCount = winParts ? winParts[2].replace(/\s+/g, "") : "";
            big.showResult({
              render: function (resMain) {
                var sub = mk("div", "sb-result-sub", WHEEL_PRESETS[wheelSt.preset] ? WHEEL_PRESETS[wheelSt.preset].name : "운동 룰렛");
                var nameEl = mk("div", "sbe-dice-mission", winName);
                resMain.append(sub, nameEl);
                var countEl = null;
                if (winCount) {
                  countEl = mk("div", "sbe-dice-count", winCount);
                  resMain.appendChild(countEl);
                }
                window.requestAnimationFrame(function () {
                  Core.fitTextInBox(nameEl, resMain, { min: 48, max: 300, singleLine: true, padX: 0.9, padY: winCount ? 0.42 : 0.62 });
                  if (countEl) Core.fitTextInBox(countEl, resMain, { min: 40, max: 170, singleLine: true, padX: 0.9, padY: 0.26 });
                });
              },
              onRetry: function () { spinBtn.disabled = false; paintWheelList(items, -1); }
            });
          }
        }
        raf = requestAnimationFrame(anim);
      }

      spinBtn.addEventListener("click", spin);
      big.stage.appendChild(layout);

      ["run", "strength", "flex"].forEach(function (pk) {
        var b = mk("button", "sb-btn" + (wheelSt.preset === pk ? " is-active" : ""), WHEEL_PRESETS[pk].name);
        b.type = "button";
        b.addEventListener("click", function () {
          if (spinning) return;
          switchWheelPreset(pk); /* 편집분 보존: 프리셋별 저장 항목을 불러온다 */
          big.foot.querySelectorAll(".sb-btn").forEach(function (x) { x.classList.remove("is-active"); });
          b.classList.add("is-active");
          drawWheel();
        });
        big.foot.appendChild(b);
      });
    }

    function mountKingBig(onExit) {
      var baseMoves = kingSt.moves.map(function (x) { return String(x || "").trim(); }).filter(Boolean);
      if (!baseMoves.length) baseMoves = ["모아뛰기", "번갈아뛰기", "이중뛰기"];
      var moves = baseMoves.slice();
      var roster = parseKingRoster(kingSt.rosterText);
      var alive = roster.slice();
      var eliminated = []; /* { name, order(탈락 순서), elapsed(경과 초) } */
      var running = false; /* 세션 진행 중(일시정지 포함) */
      var paused = false;
      var pickingWinner = false;
      var wasRunningBeforePick = false;
      var finished = false;
      var elapsed = 0;
      var timer = null;
      var prep = createPrep();
      var preparing = false;
      var started = false;

      var hudElapsed = mk("div", "sb-big-hud-pill", "경과 00:00");
      var hudNext = mk("div", "sb-big-hud-pill", "다음 동작까지 " + kingSt.stepSec + "초");
      hudNext.style.color = "#38bdf8";
      var hudAlive = mk("div", "sb-big-hud-pill", "");
      hudAlive.style.color = "#34d399";

      var wrap = mk("div", "");
      wrap.style.width = "100%";
      wrap.style.height = "100%";
      wrap.style.minHeight = "0";
      wrap.style.display = "flex";
      wrap.style.flexDirection = "column";
      wrap.style.alignItems = "center";
      wrap.style.gap = "10px";

      var display = mk("div", "sb-big-display", "준비");
      display.style.flex = "1 1 0";
      display.style.height = "auto";
      display.style.minHeight = "0";

      /* 생존자 탈락 버튼 + 탈락 순서·순위 패널 (명단이 있을 때만 크게 차지한다) */
      var panel = mk("div", "");
      panel.style.flex = "0 1 auto";
      panel.style.width = "min(980px, 100%)";
      panel.style.maxHeight = "44%";
      panel.style.overflowY = "auto";
      panel.style.boxSizing = "border-box";
      panel.style.padding = "10px 14px";
      panel.style.borderRadius = "16px";
      panel.style.border = "1px solid rgba(255, 255, 255, 0.14)";
      panel.style.background = "rgba(13, 19, 35, 0.92)";
      panel.style.display = "flex";
      panel.style.flexDirection = "column";
      panel.style.alignItems = "center";
      panel.style.gap = "8px";

      var panelTitle = mk("div", "", "");
      panelTitle.style.maxWidth = "100%";
      panelTitle.style.whiteSpace = "nowrap";
      panelTitle.style.overflow = "hidden";
      panelTitle.style.textOverflow = "ellipsis";
      panelTitle.style.fontSize = "16px";
      panelTitle.style.fontWeight = "800";
      panelTitle.style.color = "#cbd5e1";

      var aliveRow = mk("div", "");
      aliveRow.style.display = "flex";
      aliveRow.style.flexWrap = "wrap";
      aliveRow.style.justifyContent = "center";
      aliveRow.style.gap = "8px";
      aliveRow.style.width = "100%";

      var rankLine = mk("div", "", "");
      rankLine.style.maxWidth = "100%";
      rankLine.style.textAlign = "center";
      rankLine.style.fontSize = "15px";
      rankLine.style.fontWeight = "800";
      rankLine.style.lineHeight = "1.45";
      rankLine.style.color = "#94a3b8";

      panel.append(panelTitle, aliveRow, rankLine);
      wrap.append(display, panel);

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
          paused = false;
          prep.cancel();
          window.clearInterval(timer);
        }
      });

      function stepSec() { return Math.max(5, kingSt.stepSec); }

      /* 탈락자 순위: 생존자가 모두 위에 남으므로 탈락 시점에 순위가 확정된다. */
      function eliminatedRank(rec) {
        return roster.length - rec.order + 1;
      }

      function rankingRows(winner) {
        var rows = [];
        if (winner) rows.push({ rank: 1, label: "1위", name: winner, note: "" });
        var others = alive.filter(function (nm) { return nm !== winner; });
        others.forEach(function (nm) {
          rows.push({
            rank: winner ? 2 : null,
            label: winner ? (others.length > 1 ? "공동 2위" : "2위") : "생존",
            name: nm,
            note: ""
          });
        });
        eliminated.slice().reverse().forEach(function (rec) {
          rows.push({
            rank: eliminatedRank(rec),
            label: eliminatedRank(rec) + "위",
            name: rec.name,
            note: "탈락 " + rec.order + "번째 · " + formatMMSS(rec.elapsed)
          });
        });
        return rows;
      }

      function paint() {
        var idx = Math.floor(elapsed / stepSec()) % moves.length;
        var rem = stepSec() - (elapsed % stepSec());
        hudElapsed.textContent = "경과 " + formatMMSS(elapsed);
        hudNext.textContent = "다음 동작까지 " + rem + "초";
        hudAlive.textContent = roster.length ? ("생존 " + alive.length + "명") : "";
        hudAlive.style.display = roster.length ? "" : "none";
        display.textContent = (preparing || !started) ? "준비" : (pickingWinner ? "우승자를 선택하세요" : moves[idx]);
        display.style.color = "#facc15";
        Core.fitTextInBox(display, display, { min: 48, max: 250, singleLine: true, padX: 0.9, padY: 0.9, letterSpacing: "0" });
        winBtn.style.display = (started && !finished) ? "" : "none";
        panel.style.display = (started && roster.length) ? "flex" : "none";
      }

      function paintPanel() {
        aliveRow.innerHTML = "";
        if (!roster.length) {
          panelTitle.textContent = "설정에서 참가자 명단을 넣으면 탈락·순위를 기록할 수 있어요";
          rankLine.textContent = "";
          return;
        }
        if (pickingWinner) {
          panelTitle.textContent = "👑 우승자 이름을 누르세요 (생존 " + alive.length + "명)";
        } else if (alive.length === 1) {
          panelTitle.textContent = "생존 1명 · " + alive[0] + " — 우승 확정을 누르면 자동 우승이에요";
        } else {
          panelTitle.textContent = "탈락한 친구 이름을 누르세요 · 생존 " + alive.length + "명 / 탈락 " + eliminated.length + "명";
        }
        alive.forEach(function (nm) {
          var b = mk("button", "sb-btn" + (pickingWinner ? " sb-btn-primary" : ""),
            (pickingWinner ? "👑 " : "✕ ") + nm);
          b.type = "button";
          b.style.height = "40px";
          b.style.padding = "0 14px";
          b.style.fontSize = "15px";
          /* 마지막 1명은 탈락시킬 수 없다(그 친구가 우승자). */
          b.disabled = finished || (!pickingWinner && alive.length <= 1);
          b.setAttribute("aria-label", pickingWinner ? (nm + " 우승 확정") : (nm + " 탈락 기록"));
          b.addEventListener("click", function () {
            if (pickingWinner) confirmWinner(nm);
            else eliminate(nm);
          });
          aliveRow.appendChild(b);
        });
        if (pickingWinner) {
          var cancel = mk("button", "sb-btn", "선택 취소");
          cancel.type = "button";
          cancel.style.height = "40px";
          cancel.style.fontSize = "15px";
          cancel.addEventListener("click", function () {
            pickingWinner = false;
            paint();
            paintPanel();
            if (wasRunningBeforePick && running) resumeTimer();
          });
          aliveRow.appendChild(cancel);
        } else if (eliminated.length && !finished) {
          var undo = mk("button", "sb-btn", "↩ 탈락 취소");
          undo.type = "button";
          undo.style.height = "40px";
          undo.style.fontSize = "15px";
          undo.addEventListener("click", function () {
            var rec = eliminated.pop();
            if (rec) alive.push(rec.name);
            paint();
            paintPanel();
          });
          aliveRow.appendChild(undo);
        }
        if (eliminated.length) {
          rankLine.textContent = "순위  " + eliminated.slice().reverse().map(function (rec) {
            return eliminatedRank(rec) + "위 " + rec.name + " (" + formatMMSS(rec.elapsed) + ")";
          }).join(" · ");
        } else {
          rankLine.textContent = "아직 탈락한 친구가 없어요";
        }
      }

      function eliminate(nm) {
        if (finished || alive.length <= 1) return;
        var i = alive.indexOf(nm);
        if (i === -1) return;
        alive.splice(i, 1);
        eliminated.push({ name: nm, order: eliminated.length + 1, elapsed: elapsed });
        if (alive.length === 1) Core.audio.speak("생존 한 명");
        paint();
        paintPanel();
      }

      function stopTimer() {
        window.clearInterval(timer);
        timer = null;
      }

      function resumeTimer() {
        paused = false;
        toggleBtn.textContent = "일시정지";
        toggleBtn.className = "sb-btn sb-btn-danger";
        stopTimer();
        timer = window.setInterval(function () {
          elapsed++;
          if (elapsed % stepSec() === 0) Core.audio.whistle();
          paint();
        }, 1000);
      }

      function resetAll() {
        running = false;
        paused = false;
        preparing = false;
        prep.reset();
        pickingWinner = false;
        finished = false;
        started = false;
        stopTimer();
        elapsed = 0;
        moves = baseMoves.slice();
        alive = roster.slice();
        eliminated = [];
        toggleBtn.textContent = "시작";
        toggleBtn.className = "sb-btn sb-btn-primary";
        paint();
        paintPanel();
      }

      function confirmWinner(winner) {
        running = false;
        paused = false;
        pickingWinner = false;
        finished = true;
        stopTimer();
        Core.audio.fanfare();
        if (winner) Core.audio.speak(winner + " 우승 축하합니다");
        var rows = winner ? rankingRows(winner) : [];
        big.showResult({
          render: function (resMain) {
            var sub = mk("div", "sb-result-sub",
              "줄넘기 왕중왕전 (" + formatMMSS(elapsed) + ")");
            var title = mk("div", "sb-result-title",
              winner ? ("👑 " + winner + " 우승!") : "👑 우승 축하!");
            title.style.flex = "0 1 auto";
            title.style.whiteSpace = "nowrap";
            resMain.append(sub, title);
            if (rows.length) {
              var list = mk("div", "");
              list.style.width = "min(760px, 92%)";
              list.style.maxHeight = "42%";
              list.style.overflowY = "auto";
              list.style.display = "flex";
              list.style.flexDirection = "column";
              list.style.gap = "4px";
              list.style.fontSize = "20px";
              list.style.fontWeight = "800";
              list.style.color = "#e2e8f0";
              list.style.textAlign = "center";
              rows.forEach(function (r) {
                var medal = r.rank === 1 ? "🥇 " : (r.rank === 2 ? "🥈 " : (r.rank === 3 ? "🥉 " : ""));
                var row = mk("div", "",
                  medal + r.label + " " + r.name + (r.note ? (" · " + r.note) : ""));
                row.style.whiteSpace = "nowrap";
                row.style.overflow = "hidden";
                row.style.textOverflow = "ellipsis";
                list.appendChild(row);
              });
              resMain.appendChild(list);
            }
            window.requestAnimationFrame(function () {
              Core.fitTextInBox(title, resMain,
                { min: 40, max: 220, singleLine: true, padX: 0.88, padY: 0.5 });
            });
          },
          // 결과 팝업 '다시' = 재시작으로 통일한다.
          onRetry: function () { resetAll(); }
        });
        paint();
        paintPanel();
      }

      function startKing(fromPrep) {
        if (!fromPrep) {
          /* 제3 원칙 4번: 준비 음성·텍스트 → 큰 휘슬 1초 → 바로 진행 */
          if (prep.gate(toggleBtn, function () { preparing = true; paint(); },
            function () { preparing = false; startKing(true); })) return;
          preparing = false;
        }
        /* 시작 시점에 랜덤 순서 토글이 켜져 있으면 동작 순서를 섞는다. */
        if (kingSt.randomOrder) moves = shuffle(baseMoves);
        started = true;
        running = true;
        resumeTimer();
        paint();
      }

      toggleBtn.addEventListener("click", function () {
        if (finished) return;
        if (running && !paused) {
          paused = true;
          stopTimer();
          toggleBtn.textContent = "계속";
          toggleBtn.className = "sb-btn sb-btn-primary";
          } else if (running && paused) {
          resumeTimer();
        } else {
          startKing();
        }
      });

      resetBtn.addEventListener("click", function () { resetAll(); });
      winBtn.addEventListener("click", function () {
        if (finished) return;
        if (!roster.length) {
          confirmWinner("");
          return;
        }
        if (alive.length === 1) {
          confirmWinner(alive[0]); /* 생존 1명이면 자동 우승 */
          return;
        }
        /* 생존자가 여럿이면 우승자 이름을 골라 확정한다(타이머는 잠시 멈춤). */
        wasRunningBeforePick = running && !paused;
        if (wasRunningBeforePick) {
          paused = true;
          stopTimer();
          toggleBtn.textContent = "계속";
          toggleBtn.className = "sb-btn sb-btn-primary";
        }
        pickingWinner = true;
        paint();
        paintPanel();
      });

      big.hud.append(hudElapsed, hudNext, hudAlive);
      big.stage.appendChild(wrap);
      big.foot.append(toggleBtn, resetBtn, winBtn);
      paintPanel();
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
            activeSub = pair[0];
            saveSbPos("mon", activeSub);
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
            bm.addEventListener("click", function () { fn(clampNum(val - step, min, max, val)); touch(); rerender(); });
            bp.addEventListener("click", function () { fn(clampNum(val + step, min, max, val)); touch(); rerender(); });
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
            b.addEventListener("click", function () { applyPreset(preset); });
            chip.appendChild(b);
            if (preset.id.indexOf("custom-") === 0) {
              var del = mk("button", "sbw-preset-del", "✕");
              del.type = "button";
              del.setAttribute("aria-label", preset.name + " 프리셋 삭제");
              del.addEventListener("click", function () {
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
            st.exercises.push({ name: "새 운동 " + (st.exercises.length + 1), seconds: 30, goal: "" });
            touch();
            rerender();
          });
          c2.append(g2, addEx);
          host.append(c1, c2);
        } else if (activeSub === "shuttle") {
          var cs = mk("div", "sb-setting-card");
          cs.appendChild(mk("h3", "sb-setting-card-title", "셔틀런 거리 · 배속 · 시작 단계 · 목표 설정"));
          var rd = mk("div", "sbe-btn-group");
          [5, 8, 10, 15, 20].forEach(function (d) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (shuttleSt.distance === d ? " is-active" : ""), d + "m");
            b.type = "button";
            b.addEventListener("click", function () { shuttleSt.distance = d; saveShuttle(); rerender(); });
            rd.appendChild(b);
          });
          /* 배속(0.50~1.50, 0.05 단위) · 시작 단계(1~21) 조절 */
          var rSpin = mk("div", "sbe-btn-group");
          function mkShuttleSpin(label, valueText, unit, aria, step, min, max, onStep, onDirect) {
            var box = mk("div", "sbe-timer-direct");
            var bm = mk("button", "sb-btn", "-");
            bm.type = "button"; bm.style.height = "38px";
            bm.setAttribute("aria-label", label + " 줄이기");
            var lab = mk("span", "sbw-spin-label", label);
            var inp = mk("input", "sbe-input sbw-spin-input");
            inp.type = "number"; inp.min = String(min); inp.max = String(max);
            inp.step = String(step); inp.value = valueText;
            inp.setAttribute("aria-label", aria);
            var un = mk("span", "sbw-spin-label", unit);
            var bp = mk("button", "sb-btn", "+");
            bp.type = "button"; bp.style.height = "38px";
            bp.setAttribute("aria-label", label + " 늘리기");
            bm.addEventListener("click", function () { onStep(-step); saveShuttle(); rerender(); });
            bp.addEventListener("click", function () { onStep(step); saveShuttle(); rerender(); });
            inp.addEventListener("change", function () { onDirect(inp.value); saveShuttle(); rerender(); });
            box.append(bm, lab, inp, un, bp);
            return box;
          }
          rSpin.appendChild(mkShuttleSpin(
            "배속", shuttleSt.speedMult.toFixed(2), "×", "배속 (0.50에서 1.50, 0.05 단위)",
            0.05, 0.5, 1.5,
            function (d) { shuttleSt.speedMult = normSpeedMult(shuttleSt.speedMult + d); },
            function (v) { shuttleSt.speedMult = normSpeedMult(v); }
          ));
          rSpin.appendChild(mkShuttleSpin(
            "시작 단계", String(shuttleSt.startLevel), "단계", "시작 단계 (1에서 21)",
            1, 1, 21,
            function (d) { shuttleSt.startLevel = clampNum(shuttleSt.startLevel + d, 1, 21, 1); },
            function (v) { shuttleSt.startLevel = clampNum(v, 1, 21, shuttleSt.startLevel); }
          ));
          var speedReset = mk("button", "sb-btn sbe-chip-btn" + (shuttleSt.speedMult === 1 ? " is-active" : ""), "배속 1.00 초기화");
          speedReset.type = "button";
          speedReset.addEventListener("click", function () {
            shuttleSt.speedMult = 1; saveShuttle(); rerender();
          });
          rSpin.appendChild(speedReset);
          var rg = mk("div", "sbe-btn-group");
          [[0, "목표 없음"], [20, "20회"], [30, "30회"], [50, "50회"], [100, "100회"]].forEach(function (g) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (shuttleSt.goal === g[0] ? " is-active" : ""), g[1]);
            b.type = "button";
            b.addEventListener("click", function () { shuttleSt.goal = g[0]; saveShuttle(); rerender(); });
            rg.appendChild(b);
          });
          var rv = mk("div", "sbe-btn-group");
          [["leg", "편도 카운트"], ["round", "왕복 카운트"]].forEach(function (m) {
            var b = mk("button", "sb-btn sbe-mode-btn" + (shuttleSt.voiceMode === m[0] ? " is-active" : ""), m[1]);
            b.type = "button";
            b.addEventListener("click", function () { shuttleSt.voiceMode = m[0]; saveShuttle(); rerender(); });
            rv.appendChild(b);
          });
          var shuttleHint = mk("p", "sbe-hint",
            "배속 0.50~1.50 (0.05 단위) · 시작 단계 1~21단계부터 시작해요. 큰화면에서 준비 후 출발 신호가 울리고, 일시정지하면 남은 구간 시간부터 이어져요.");
          cs.append(rd, rSpin, rg, rv, shuttleHint);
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
              var cnt = wheelValidItems().length;
              if (typeof wheelHint !== "undefined" && wheelHint) {
                wheelHint.textContent = cnt < WHEEL_MIN
                  ? "⚠ 채워진 항목이 " + cnt + "개예요. " + WHEEL_MIN + "개 이상 채워야 룰렛을 돌릴 수 있어요. (프리셋으로 자동 대체하지 않아요)"
                  : "프리셋을 바꿔도 편집한 항목은 그대로 남아요. 항목은 " + WHEEL_MIN + "~" + WHEEL_MAX + "칸까지예요.";
              }
            });
            var delB = mk("button", "sbw-ex-del", "✕");
            delB.type = "button";
            delB.disabled = wheelSt.byPreset[wheelSt.preset].length <= WHEEL_MIN;
            delB.setAttribute("aria-label", (idx + 1) + "번째 룰렛 항목 삭제");
            delB.addEventListener("click", function () {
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
            wheelSt.byPreset[wheelSt.preset].push("새 운동 " + (wheelSt.byPreset[wheelSt.preset].length + 1));
            saveWheel();
            rerender();
          });
          var resetPreset = mk("button", "sb-btn", "프리셋 원래대로");
          resetPreset.type = "button";
          var resetArmed = false;
          resetPreset.addEventListener("click", function () {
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
          var wheelValidCnt = wheelValidItems().length;
          var wheelHint = mk("p", "sbe-hint",
            wheelValidCnt < WHEEL_MIN
              ? "⚠ 채워진 항목이 " + wheelValidCnt + "개예요. " + WHEEL_MIN + "개 이상 채워야 룰렛을 돌릴 수 있어요. (프리셋으로 자동 대체하지 않아요)"
              : "프리셋을 바꿔도 편집한 항목은 그대로 남아요. 항목은 " + WHEEL_MIN + "~" + WHEEL_MAX + "칸까지예요.");
          cw.append(rp, gw, wheelBtns, wheelHint);
          host.appendChild(cw);
        } else {
          var ck = mk("div", "sb-setting-card");
          ck.appendChild(mk("h3", "sb-setting-card-title", "왕중왕전 동작 · 전환 간격 · 랜덤 순서"));
          var rk = mk("div", "sbe-btn-group");
          [15, 20, 30, 45, 60].forEach(function (sec) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (kingSt.stepSec === sec ? " is-active" : ""), sec + "초마다 전환");
            b.type = "button";
            b.addEventListener("click", function () { kingSt.stepSec = sec; saveKing(); rerender(); });
            rk.appendChild(b);
          });
          var randBtn = mk("button", "sb-btn sbe-mode-btn" + (kingSt.randomOrder ? " is-active" : ""),
            kingSt.randomOrder ? "🔀 랜덤 순서 켜짐" : "🔀 랜덤 순서 꺼짐");
          randBtn.type = "button";
          randBtn.addEventListener("click", function () {
            kingSt.randomOrder = !kingSt.randomOrder;
            saveKing();
            rerender();
          });
          rk.appendChild(randBtn);
          var gk = mk("div", "sbw-grid-3");
          kingSt.moves.forEach(function (mv, i) {
            var cell = mk("div", "sbw-ex-cell");
            var inp = mk("input", "sbe-input");
            inp.value = mv;
            inp.maxLength = 40;
            inp.placeholder = "동작 이름";
            inp.setAttribute("aria-label", (i + 1) + "번째 왕중왕전 동작");
            inp.addEventListener("input", function () {
              kingSt.moves[i] = inp.value;
              saveKing();
            });
            var delB = mk("button", "sbw-ex-del", "✕");
            delB.type = "button";
            delB.disabled = kingSt.moves.length <= KING_MIN_MOVES;
            delB.setAttribute("aria-label", (i + 1) + "번째 동작 삭제");
            delB.addEventListener("click", function () {
              kingSt.moves.splice(i, 1);
              saveKing();
              rerender();
            });
            cell.append(inp, delB);
            gk.appendChild(cell);
          });
          var addMove = mk("button", "sb-btn sb-btn-primary",
            kingSt.moves.length >= KING_MAX_MOVES ? "최대 " + KING_MAX_MOVES + "개예요" : "+ 동작 추가");
          addMove.type = "button";
          addMove.disabled = kingSt.moves.length >= KING_MAX_MOVES;
          addMove.addEventListener("click", function () {
            kingSt.moves.push("새 동작 " + (kingSt.moves.length + 1));
            saveKing();
            rerender();
          });
          var kingHint = mk("p", "sbe-hint",
            "동작은 " + KING_MIN_MOVES + "~" + KING_MAX_MOVES + "개까지예요. 랜덤 순서를 켜면 시작할 때 동작 순서를 섞어요.");
          ck.append(rk, gk, addMove, kingHint);
          host.appendChild(ck);

          var ck2 = mk("div", "sb-setting-card");
          var rosterTitle = mk("h3", "sb-setting-card-title",
            "참가자 명단 (현재 " + parseKingRoster(kingSt.rosterText).length + "명 · 중복 자동 제거)");
          var rosterTa = mk("textarea", "sbe-textarea");
          rosterTa.value = kingSt.rosterText;
          rosterTa.placeholder = "참가자 이름을 줄바꿈 또는 쉼표(,)로 입력하세요. 같은 이름은 한 번만 참여해요.";
          rosterTa.maxLength = 4000;
          rosterTa.style.width = "100%";
          rosterTa.style.minHeight = "96px";
          rosterTa.style.boxSizing = "border-box";
          rosterTa.style.resize = "vertical";
          rosterTa.setAttribute("aria-label", "왕중왕전 참가자 명단");
          rosterTa.addEventListener("input", function () {
            kingSt.rosterText = rosterTa.value;
            saveKing();
            rosterTitle.textContent =
              "참가자 명단 (현재 " + parseKingRoster(kingSt.rosterText).length + "명 · 중복 자동 제거)";
          });
          var rosterBtns = mk("div", "sbe-btn-group");
          var clearRoster = mk("button", "sb-btn", "명단 비우기");
          clearRoster.type = "button";
          clearRoster.addEventListener("click", function () {
            kingSt.rosterText = "";
            saveKing();
            rerender();
          });
          rosterBtns.appendChild(clearRoster);
          var rosterHint = mk("p", "sbe-hint",
            "큰화면에서 탈락한 친구 이름을 누르면 탈락 순서·경과 시간과 순위가 기록돼요. 생존 1명이면 우승이 자동 확정되고, 여럿이면 우승자 이름을 골라요.");
          ck2.append(rosterTitle, rosterTa, rosterBtns, rosterHint);
          host.appendChild(ck2);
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
      { id: "tue", icon: "🎯", name: "화요일 (도구)", desc: "요일별 · 장비실 빠른 허브", accent: "#facc15" },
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
      ["bomb", "💣 폭탄 게임"],
      ["vehicle", "🚌 차량 추적"],
      ["wifi", "📶 와이파이 QR"]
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
          /* 카테고리 카드: 주요 이미지와 제목만 (RULES 제3 원칙 8번) */
          card.append(
            mk("div", "sbw-tue-day-icon", d.icon),
            mk("div", "sbw-tue-day-name", d.name)
          );
          card.addEventListener("click", function () {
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
    /* 듣고 맞추기 범위는 품새 퀴즈와 따로 둔다 (옛 listenRange 분리 계승) */
    var listenForms = { "taegeuk-1": true, "taegeuk-2": true, "taegeuk-3": true, "taegeuk-4": true, "taegeuk-5": true, "taegeuk-6": true, "taegeuk-7": true, "taegeuk-8": true };
    var listenTarget = "random";  /* random | taegeuk-N 직접 선택 (옛 기능) */
    var requiredMode = "gallery"; /* gallery=함께 보기, quiz=개별 문제 */
    var listenCueCount = 0;       /* 듣고 맞추기: 읽어줄 동작 수 (0=전체, 옛 기본은 전 동작) */
    var listenGapMs = 3000;       /* 듣고 맞추기: 동작 사이 간격 (옛 기본 3초) */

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

    /* 단계 설명은 옛 poomsae-study.js 캡션 그대로 계승. 세 번째 값은 사진 장수
       (띠 7단계·도복 8단계만 두 번째 사진이 있다: belt-07-2 / dobok-08-2). */
    var CARE_STEPS = {
      belt: [
        ["허리에 띠 감기", "띠 가운데를 허리에 대고 감싼 뒤, 양 끝을 앞으로 가져와요."],
        ["양 끝 맞추기", "양 끝의 길이를 맞추고 꼬인 곳을 펴요."],
        ["띠 겹쳐 매듭 만들기", "왼쪽 띠 위에 오른쪽 띠를 올려요. 위쪽 띠를 아래에서 위로 넣어 쭉 당겨요."],
        ["위쪽 띠 내리기", "가운데 매듭이 꼬이지 않았는지 보고, 위로 올라간 띠를 아래로 내려요."],
        ["아래쪽 띠 구부리기", "아래쪽 띠를 둥글게 구부려요."],
        ["위쪽 띠 고리에 넣기", "위쪽 띠 끝을 고리에 넣어 통과시켜요."],
        ["양 끝 당기기", "양 끝을 옆으로 당겨 매듭을 단단하게 만들어요.", 2],
        ["도복 정리하기", "구겨진 도복을 가지런히 정리해요."]
      ],
      dobok: [
        ["상의 펼치기", "도복 상의를 펼쳐 놓아요."],
        ["소매 접기", "양 소매를 안쪽으로 접어요."],
        ["바지 올리기", "도복 바지를 상의 위에 올려요."],
        ["상의 양옆 접기", "상의 양옆을 안쪽으로 접어요."],
        ["위아래로 반 접기", "도복을 위아래로 반 접어요."],
        ["한 번 더 접기", "접은 도복을 다시 반으로 접어요."],
        ["띠 위에 놓기", "띠를 깔고 그 위에 접은 도복을 올려요."],
        ["띠로 묶기", "띠로 도복을 묶어요.", 2],
        ["가방에 넣기", "묶은 도복을 가방에 넣어요."]
      ]
    };

    function dataReady() {
      return !!(window.PoomsaePhotoData && Array.isArray(window.PoomsaePhotoData.sets));
    }

    /* 데이터 로드 전 화면 전환해도 '불러오는 중'에 고정되지 않게:
       로딩 중 재호출도 콜백을 큐에 쌓아 로드 완료 시 전부 실행하고,
       실패하면 스크립트 태그를 지워 다시 시도할 수 있게 한다. */
    var dataWaiters = [];
    function ensurePoomsaeData(cb) {
      if (dataReady()) { if (cb) cb(true); return; }
      if (cb) dataWaiters.push(cb);
      if (document.querySelector('script[data-sb-poomsae-data="1"]')) return;
      var s = document.createElement("script");
      s.src = "/poomsae-data.js";
      s.setAttribute("data-sb-poomsae-data", "1");
      function drain(ok) {
        var waiters = dataWaiters;
        dataWaiters = [];
        waiters.forEach(function (fn) { fn(ok); });
      }
      s.addEventListener("load", function () { drain(dataReady()); }, { once: true });
      s.addEventListener("error", function () { s.remove(); drain(false); }, { once: true });
      document.head.appendChild(s);
    }

    function getSets() {
      return dataReady() ? window.PoomsaePhotoData.sets : [];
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

    /* 긴 동작 이름도 한 줄로: 길이에 따라 자동 축소 (줄바꿈 금지) */
    function fitOneLine(el, box, maxPx) {
      window.requestAnimationFrame(function () {
        Core.fitTextInBox(el, box, { min: 24, max: maxPx || 84, singleLine: true, padX: 0.97, padY: 0.2 });
      });
    }

    /* 시작 화면: 제목만 크게, 설명 텍스트 없음 */
    function titleOnlyScreen(stageWrap, title) {
      stageWrap.innerHTML = "";
      var wrap = mk("div", "sbw-start-wrap");
      var titleEl = mk("div", "sbw-start-title sbw-quiz-start-title", title);
      wrap.appendChild(titleEl);
      stageWrap.appendChild(wrap);
      window.requestAnimationFrame(function () {
        Core.fitTextInBox(titleEl, stageWrap, { min: 80, max: 340, singleLine: true, padX: 0.94, padY: 0.8 });
      });
    }

    function startScreen(stageWrap, title, guide) {
      stageWrap.innerHTML = "";
      var wrap = mk("div", "sbw-start-wrap");
      wrap.append(mk("div", "sbw-start-title", title), mk("div", "sbw-start-guide", guide));
      stageWrap.appendChild(wrap);
    }

    /* 품새 음성 숫자 읽기: 개수(두 개)로 들리지 않게 한자어 번호(일·이·삼)로 읽는다.
       예: 태극 2장 → 태극 이장, 2동작 → 이동작, 막기 1 → 막기 일 */
    function sinoNum(n) {
      var d = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
      n = parseInt(n, 10);
      if (!isFinite(n) || n <= 0) return String(n);
      if (n < 10) return d[n];
      if (n < 100) return (Math.floor(n / 10) > 1 ? d[Math.floor(n / 10)] : "") + "십" + d[n % 10];
      return String(n).split("").map(function (c) { return d[Number(c)] || "영"; }).join("");
    }
    function speakPoomsae(text, cb) {
      Core.audio.speak(String(text).replace(/\d+/g, function (m) { return sinoNum(m); }), cb);
    }
    /* 연결 동작(사진 여러 장) 구령: 서기를 몰아서 읽지 않고 사진 순서대로
       각 사진의 서기+동작을 읽는다. 예: 앞 굽이 앞 차기, 앞 굽이 얼굴 반대 지르기 */
    function entrySpeechText(e) {
      if (e && Array.isArray(e.cards) && e.cards.length) {
        return e.cards.map(function (c) {
          return ((c && c.stance) ? (c.stance + " ") : "") + ((c && c.label) || "");
        }).filter(Boolean).join(", ");
      }
      return ((e && e.stance) ? (e.stance + ", ") : "") + String((e && e.label) || "").replace(/→/g, ", ");
    }

    /* 수요일 슬라이드 공통 (기본동작·품새배우기·유급자·띠묶기·도복정리):
       상단(번호·구령 읽기·나가기) / 중앙(이름·사진만) / 하단(이전·사진들·다음)
       세 영역은 서로 침범하지 않는다 (RULES 제3 원칙 7번). */
    /* 옛 poomsae-study.js warning() 그대로: uncertain 우선, 그다음 incomplete */
    function warningText(entry) {
      var cards = (entry && entry.cards) || [];
      if (cards.some(function (c) { return c && c.uncertain; })) return "원본 글씨 확인 필요";
      if (cards.some(function (c) { return c && c.incomplete; })) return "원본 일부 잘림";
      return "";
    }
    function pill(text, bg, fg) {
      var el = mk("span", "", text);
      el.style.cssText = "display:inline-block;padding:3px 14px;border-radius:999px;font-size:18px;font-weight:800;white-space:nowrap;background:" + bg + ";color:" + fg + ";";
      return el;
    }

    function mountGalleryBig(entries, titlePrefix, onExit, opts) {
      opts = opts || {};
      var idx = 0;
      var big = Core.openBigScreen({
        tight: true,
        onExit: onExit,
        onCleanup: function () { document.removeEventListener("keydown", onKey); }
      });
      var stageWrap = mk("div", "sbw-poomsae-stage sbw-slide-stage");
      big.stage.appendChild(stageWrap);

      /* 상단 영역: 왼쪽 품새 전환(있을 때만) · 가운데 동작 번호 · 오른쪽 구령 읽기(나가기 옆) */
      var topBar = mk("div", "sbw-slide-top");
      var topLeft = mk("div", "sbw-slide-top-left");
      var numberEl = mk("div", "sbw-slide-number");
      var readBtn = mk("button", "sb-btn sb-btn-warn sbw-slide-read", "🔊 구령 읽기");
      readBtn.type = "button";
      topBar.append(topLeft, numberEl, readBtn);
      stageWrap.appendChild(topBar);

      var prevBtn = mk("button", "sb-btn sbw-nav-btn", "◀ 이전");
      prevBtn.type = "button";
      var nextBtn = mk("button", "sb-btn sb-btn-primary sbw-nav-btn", "다음 ▶");
      nextBtn.type = "button";

      /* 중앙 영역: 동작 이름과 사진만 */
      var mainWrap = mk("div", "sbw-gallery-main sbw-slide-main");
      stageWrap.appendChild(mainWrap);

      /* 하단 영역: 이전·다음 사이에는 슬라이드 사진들만 */
      var thumbStrip = mk("div", "sbw-thumb-strip sbw-slide-thumbs");
      big.foot.classList.add("sbw-foot-spread", "sbw-slide-foot");
      big.foot.append(prevBtn, thumbStrip, nextBtn);
      var thumbBtns = [];
      function buildThumbs() {
        thumbStrip.innerHTML = "";
        thumbBtns = entries.map(function (e, i) {
          var b = mk("button", "sbw-thumb");
          b.type = "button";
          var warn = warningText(e);
          b.title = (e.num ? e.num + (opts.unitLabel || "동작") + " · " : "") + e.label + (warn ? (" · ⚠ " + warn) : "");
          var img = document.createElement("img");
          img.loading = "lazy";
          img.src = (e.cards && e.cards[0] && e.cards[0].image) || "";
          img.alt = "";
          img.addEventListener("error", function () { img.remove(); }, { once: true });
          b.setAttribute("aria-label", (e.num ? e.num + (opts.unitLabel || "동작") + " " : "") + e.label);
          b.appendChild(img);
          b.addEventListener("click", function () {
            if (i === idx) return;
            idx = i;
            paint();
          });
          thumbStrip.appendChild(b);
          return b;
        });
      }
      buildThumbs();

      /* 품새 배우기: 큰화면 안에서 태극 1~8장 전환 (설정으로 나가지 않음) */
      var formRow = null;
      var formBtns = [];
      if (opts.formSwitch) {
        formRow = mk("div", "sbw-slide-forms");
        var formLabel = mk("span", "", "태극");
        formLabel.style.cssText = "font-size:19px;font-weight:800;color:#94a3b8;white-space:nowrap;";
        formRow.appendChild(formLabel);
        for (var fn = 1; fn <= 8; fn++) {
          (function (n) {
            var fid = "taegeuk-" + n;
            var fb = mk("button", "sb-btn", n + "장");
            fb.type = "button";
            fb.style.cssText = "flex:0 0 auto;width:54px;height:42px;font-size:17px;font-weight:800;padding:0;";
            fb.setAttribute("aria-label", "태극 " + n + "장으로 전환");
            fb.addEventListener("click", function () {
              if (opts.formSwitch.current === fid) return;
              var next = opts.formSwitch.onChange(fid);
              if (!next) return;
              opts.formSwitch.current = fid;
              entries = next.entries || [];
              titlePrefix = next.title || titlePrefix;
              idx = 0;
              buildThumbs();
              paint();
            });
            formBtns.push({ id: fid, btn: fb });
            formRow.appendChild(fb);
          })(fn);
        }
        topLeft.appendChild(formRow);
      }

      function paint() {
        mainWrap.innerHTML = "";
        var e = entries[idx];
        prevBtn.disabled = idx <= 0;
        nextBtn.disabled = idx >= entries.length - 1;
        readBtn.disabled = !e;
        thumbBtns.forEach(function (b, i) { b.classList.toggle("is-active", i === idx); });
        formBtns.forEach(function (f) {
          var on = opts.formSwitch && opts.formSwitch.current === f.id;
          f.btn.classList.toggle("is-active", !!on);
          f.btn.style.background = on ? "#2563eb" : "";
          f.btn.style.color = on ? "#ffffff" : "";
          f.btn.setAttribute("aria-pressed", String(!!on));
        });
        var activeThumb = thumbBtns[idx];
        if (activeThumb) {
          try { activeThumb.scrollIntoView({ block: "nearest", inline: "center" }); } catch (_e) {}
        }
        if (!e) {
          numberEl.textContent = titlePrefix;
          mainWrap.appendChild(mk("div", "sbw-start-guide", "보여줄 사진이 없습니다."));
          return;
        }
        /* 상단: 동작 번호만. 중앙: 동작 이름과 사진만 (설명·안내 문구 없음) */
        var warn = warningText(e);
        numberEl.textContent = titlePrefix + " · " + (e.num ? (e.num + (opts.unitLabel || "동작") + " · ") : "") +
          (idx + 1) + "/" + entries.length + (warn ? " · ⚠" : "");
        var labelEl = mk("div", "sbw-poomsae-label sbw-slide-label", e.label);
        var photos = makePhotoNodes(e.cards, false);
        photos.classList.add("sbw-slide-photos");
        mainWrap.append(labelEl, photos);
        fitOneLine(labelEl, mainWrap, 84);
      }

      function go(delta) {
        var next = idx + delta;
        if (next < 0 || next >= entries.length) return;
        idx = next;
        paint();
      }
      function onKey(ev) {
        if (ev.key === "ArrowLeft") go(-1);
        else if (ev.key === "ArrowRight") go(1);
      }
      document.addEventListener("keydown", onKey);

      prevBtn.addEventListener("click", function () { go(-1); });
      nextBtn.addEventListener("click", function () { go(1); });
      readBtn.addEventListener("click", function () {
        readBtn.blur();
        var e = entries[idx];
        if (!e) return;
        speakPoomsae((e.num ? (e.num + (opts.unitLabel || "동작") + ". ") : "") +
          entrySpeechText(e) + (e.desc ? (". " + e.desc) : ""));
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
      var lastKey = "";
      var qCount = 0;
      var started = false;
      var big = Core.openBigScreen({ onExit: onExit });
      var stageWrap = mk("div", "sbw-poomsae-stage");
      big.stage.appendChild(stageWrap);

      var actionBtn = mk("button", "sb-btn sb-btn-primary sbw-nav-btn", "▶ 시작");
      actionBtn.type = "button";
      big.foot.appendChild(actionBtn);

      function pick() {
        if (!bank.length) return null;
        var candidates = bank.filter(function (q) { return (q.form + "|" + q.entry.num) !== lastKey; });
        var pool = candidates.length ? candidates : bank;
        var q = pool[randInt(0, pool.length - 1)];
        lastKey = q.form + "|" + q.entry.num;
        return q;
      }

      function nextQ() {
        cur = pick();
        qCount++;
        actionBtn.textContent = "정답 보기";
        paint();
        if (cur) speakPoomsae(cur.form + " " + cur.entry.num + "번 동작은 무엇일까요?");
      }

      function paint() {
        if (!started) {
          if (bank.length) {
            titleOnlyScreen(stageWrap, "품새 퀴즈");
          } else {
            startScreen(stageWrap, "품새 퀴즈", "선택된 품새 문제가 없습니다. 설정에서 출제 범위를 골라주세요.");
          }
          actionBtn.disabled = !bank.length;
          return;
        }
        stageWrap.innerHTML = "";
        if (!cur) {
          stageWrap.appendChild(mk("div", "sbw-start-guide", "선택된 품새 문제가 없습니다."));
          return;
        }
        var wrap = mk("div", "sbw-start-wrap");
        var qEl = mk("div", "sbw-quiz-question", cur.form + " " + cur.entry.num + "번 동작은?");
        wrap.append(mk("div", "sbw-poomsae-meta", qCount + "번째 문제"), qEl);
        stageWrap.appendChild(wrap);
        window.requestAnimationFrame(function () {
          Core.fitTextInBox(qEl, stageWrap, { min: 48, max: 180, singleLine: false, padX: 0.92, padY: 0.6 });
        });
      }

      function reveal() {
        if (!cur) return;
        Core.audio.fanfare();
        speakPoomsae("정답은 " + entrySpeechText(cur.entry) + "입니다.");
        big.showResult({
          /* 결과 팝업 '다시' = 재시작으로 통일 (문제 수 처음부터) */
          onRetry: function () { qCount = 0; lastKey = ""; nextQ(); },
          render: function (resMain) {
            /* 수요일 슬라이드 원칙: 상단 번호 / 중앙 이름·사진만 여백 없이 / 하단 버튼 분리 */
            resMain.classList.add("sbw-quiz-answer");
            var topEl = mk("div", "sbw-slide-number",
              cur.form + " " + cur.entry.num + "번 동작 정답" + (cur.entry.stance ? (" · " + cur.entry.stance) : ""));
            var labelEl = mk("div", "sbw-poomsae-label sbw-slide-label", cur.entry.label);
            var photos = makePhotoNodes(cur.entry.cards, false);
            photos.classList.add("sbw-slide-photos");
            resMain.append(topEl, labelEl, photos);
            fitOneLine(labelEl, resMain, 96);
          }
        });
      }

      actionBtn.addEventListener("click", function () {
        if (!started) {
          started = true;
          nextQ();
        } else {
          reveal();
        }
      });

      paint();
    }

    function mountListenBig(onExit) {
      /* 범위가 3장 이하여도 전체로 강제하지 않는다.
         정답은 범위 안에서, 오답 보기는 범위 밖에서 채운다 (옛 방식). */
      var activeIds = Object.keys(listenForms).filter(function (k) { return listenForms[k]; });
      if (!activeIds.length) activeIds = ["taegeuk-1"];
      var ALL_IDS = ["taegeuk-1", "taegeuk-2", "taegeuk-3", "taegeuk-4", "taegeuk-5", "taegeuk-6", "taegeuk-7", "taegeuk-8"];
      var streak = 0;

      var targetId = "";
      var lastTargetId = "";
      var seq = [];
      var cueIdx = 0;
      var cueTimer = null;
      var started = false;
      var paused = false;
      var answered = false;
      var speakGen = 0;
      /* 듣고 맞추기 예외: 준비 음성 후 출발음 없음 (RULES 제5 원칙) */
      var prep = createPrep({ noStartSound: true });
      var CUE_MAX = listenCueCount; /* 0이면 전 동작 */

      var big = Core.openBigScreen({
        hasHud: true,
        onExit: onExit,
        onCleanup: function () {
          prep.cancel();
          speakGen++;
          window.clearTimeout(cueTimer);
          Core.audio.stopSpeech();
        }
      });

      var hud = mk("div", "sb-big-hud-pill", "▶ 시작을 누르면 동작을 읽어줘요");
      big.hud.appendChild(hud);
      var grid = mk("div", "sbw-listen-grid");
      big.stage.appendChild(grid);

      var startBtn = mk("button", "sb-btn sb-btn-primary sbw-nav-btn", "▶ 시작");
      startBtn.type = "button";
      var pauseBtn = mk("button", "sb-btn sb-btn-warn", "⏸ 일시정지");
      pauseBtn.type = "button";
      var nextBtn = mk("button", "sb-btn sbw-nav-btn", "다음 문제 ▶");
      nextBtn.type = "button";
      var resetBtn = mk("button", "sb-btn sbw-nav-btn", "초기화");
      resetBtn.type = "button";
      big.foot.classList.add("sbw-foot-spread");
      big.foot.append(startBtn, pauseBtn, resetBtn, nextBtn);

      function cueTotal() { return CUE_MAX > 0 ? Math.min(seq.length, CUE_MAX) : seq.length; }

      function syncButtons() {
        startBtn.textContent = !started ? "▶ 시작" : "🔊 다시 듣기";
        startBtn.disabled = answered;
        pauseBtn.textContent = paused ? "▶ 계속 듣기" : "⏸ 일시정지";
        pauseBtn.disabled = !started || answered;
      }

      function stopCues() {
        speakGen++;
        window.clearTimeout(cueTimer);
        Core.audio.stopSpeech();
      }

      function speakSeq() {
        window.clearTimeout(cueTimer);
        if (!seq.length || answered || paused || !started) return;
        if (cueIdx >= cueTotal()) {
          hud.textContent = "어떤 품새일까요? 골라보세요!";
          return;
        }
        var gen = ++speakGen;
        var e = seq[cueIdx];
        var voiceOff = !Core.prefs.soundEnabled || !Core.prefs.speechEnabled ||
          !(Number(Core.prefs.speechVolume) > 0);
        hud.textContent = voiceOff
          ? "👀 " + e.num + "동작. " + e.label + " (" + (cueIdx + 1) + "/" + cueTotal() + ")"
          : "🔊 " + e.num + "동작 듣는 중... (" + (cueIdx + 1) + "/" + cueTotal() + ")";
        if (voiceOff) {
          /* 음성이 꺼져 있어도 안내가 연속으로 쏟아지지 않게 간격을 두고 한 동작씩 보여준다 */
          cueTimer = window.setTimeout(function () {
            if (gen !== speakGen || answered || paused) return;
            cueIdx++;
            if (cueIdx < cueTotal()) speakSeq();
            else hud.textContent = "어떤 품새일까요? 골라보세요!";
          }, Math.max(listenGapMs, 1200));
          return;
        }
        speakPoomsae(e.num + "동작. " + entrySpeechText(e), function () {
          if (gen !== speakGen || answered || paused) return;
          cueIdx++;
          if (cueIdx < cueTotal()) {
            cueTimer = window.setTimeout(speakSeq, listenGapMs);
          } else {
            hud.textContent = "어떤 품새일까요? 골라보세요!";
          }
        });
      }

      function loadRound(autoStart) {
        stopCues();
        answered = false;
        paused = false;
        started = !!autoStart;
        cueIdx = 0;
        if (listenTarget !== "random" && ALL_IDS.indexOf(listenTarget) !== -1) {
          targetId = listenTarget; /* 직접 선택한 품새로 출제 */
        } else {
          var candidates = activeIds.filter(function (id) { return id !== lastTargetId; });
          targetId = shuffle(candidates.length ? candidates : activeIds)[0];
        }
        lastTargetId = targetId;
        var inRangeWrongs = shuffle(activeIds.filter(function (id) { return id !== targetId; }));
        var otherWrongs = shuffle(ALL_IDS.filter(function (id) {
          return id !== targetId && inRangeWrongs.indexOf(id) === -1;
        }));
        var opts = shuffle([targetId].concat(inRangeWrongs.concat(otherWrongs).slice(0, 3)));
        seq = buildGroupedEntries(findSet(targetId)).filter(function (e) { return e.isAction; });

        grid.innerHTML = "";
        opts.forEach(function (oid) {
          var s = findSet(oid);
          var label = (s && s.heading) || ("태극 " + oid.split("-")[1] + "장");
          var btn = mk("button", "sbw-listen-opt", label);
          btn.type = "button";
          btn.addEventListener("click", function () {
            if (answered) return;
            if (!started) {
              hud.textContent = "먼저 ▶ 시작을 눌러 동작을 들어보세요!";
              return;
            }
            answered = true;
            stopCues();
            grid.querySelectorAll(".sbw-listen-opt").forEach(function (b) { b.disabled = true; });
            if (oid === targetId) {
              streak++;
              btn.classList.add("is-correct");
              hud.textContent = "⭕ 정답! " + label + (streak >= 2 ? " · 🔥 " + streak + "연속 정답!" : "");
              Core.audio.fanfare();
            } else {
              streak = 0;
              btn.classList.add("is-wrong");
              grid.querySelectorAll(".sbw-listen-opt").forEach(function (b) {
                var right = findSet(targetId);
                if (b.textContent === ((right && right.heading) || targetId)) b.classList.add("is-correct");
              });
              var rightSet = findSet(targetId);
              hud.textContent = "❌ 아쉽네요! 정답은 " + ((rightSet && rightSet.heading) || targetId);
              Core.audio.hit();
            }
            syncButtons();
          });
          grid.appendChild(btn);
        });
        window.requestAnimationFrame(function () {
          grid.querySelectorAll(".sbw-listen-opt").forEach(function (b) {
            Core.fitTextInBox(b, b, { min: 44, max: 150, singleLine: true, padX: 0.94, padY: 0.8 });
          });
        });
        hud.textContent = started ? "잘 들어보세요!" : "▶ 시작을 누르면 동작을 읽어줘요";
        syncButtons();
        if (started) speakSeq();
      }

      startBtn.addEventListener("click", function () {
        if (answered) return;
        var beginListen = function () {
          started = true;
          paused = false;
          cueIdx = 0;
          stopCues();
          syncButtons();
          speakSeq();
        };
        if (!started) {
          /* 처음 시작은 준비 단계를 거친다 */
          if (prep.gate(startBtn, function () { hud.textContent = "준비"; }, beginListen)) return;
        }
        beginListen();
      });
      pauseBtn.addEventListener("click", function () {
        if (!started || answered) return;
        if (paused) {
          paused = false;
          syncButtons();
          speakSeq();
        } else {
          paused = true;
          stopCues();
          hud.textContent = "⏸ 일시정지 중이에요";
          syncButtons();
        }
      });
      nextBtn.addEventListener("click", function () {
        prep.reset();
        loadRound(false);
        if (prep.gate(startBtn, function () { hud.textContent = "준비"; }, function () {
          started = true;
          syncButtons();
          speakSeq();
        })) return;
        started = true;
        syncButtons();
        speakSeq();
      });
      resetBtn.addEventListener("click", function () {
        prep.reset();
        streak = 0;
        lastTargetId = "";
        loadRound(false);
        hud.textContent = "초기화했어요. ▶ 시작을 누르면 동작을 읽어줘요";
      });
      loadRound(false);
    }


    /* 유급자 필수 개별 문제: 18동작을 한 장씩 사진만 보고 이름 맞히기.
       같은 동작은 18개를 다 돌기 전에는 다시 나오지 않는다. */
    function mountRequiredQuizBig(onExit) {
      var rs = findSet("required");
      var pool = (rs && rs.cards || []).map(function (c, i) {
        return { cards: [c], num: i + 1, label: c.label, stance: c.stance || "" };
      });
      var queue = shuffle(pool.slice());
      var history = [];
      var histIdx = -1;
      var started = false;
      var revealed = false;

      var big = Core.openBigScreen({ tight: true, onExit: onExit });
      var stageWrap = mk("div", "sbw-poomsae-stage");
      big.stage.appendChild(stageWrap);

      var prevBtn = mk("button", "sb-btn sbw-nav-btn", "◀ 이전");
      prevBtn.type = "button";
      var actionBtn = mk("button", "sb-btn sb-btn-primary sbw-nav-btn", "▶ 시작");
      actionBtn.type = "button";
      var readBtn = mk("button", "sb-btn sb-btn-warn", "🔊 이름 읽기");
      readBtn.type = "button";
      big.foot.classList.add("sbw-foot-spread");
      big.foot.append(prevBtn, actionBtn, readBtn);

      function paint() {
        stageWrap.innerHTML = "";
        prevBtn.disabled = !started || histIdx <= 0;
        var cur = history[histIdx];
        readBtn.disabled = !cur || !revealed;
        if (!pool.length) {
          stageWrap.appendChild(mk("div", "sbw-start-guide", "유급자 필수 동작 사진이 없습니다."));
          actionBtn.disabled = true;
          return;
        }
        if (!started) {
          startScreen(stageWrap, "유급자 필수 개별 문제",
            "필수 " + pool.length + "동작을 한 장씩 보여줘요. 시작을 누르면 첫 문제가 나와요.");
          actionBtn.textContent = "▶ 시작";
          return;
        }
        actionBtn.textContent = revealed ? "다음 문제 ▶" : "정답 보기";
        var cap = mk("div", "sbw-poomsae-caption");
        cap.appendChild(mk("div", "sbw-poomsae-meta",
          "유급자 필수 · " + (histIdx + 1) + "번째 문제" + (revealed && cur.num ? (" · " + cur.num + "번 동작") : "")));
        var warn = warningText(cur);
        if (warn) cap.appendChild(pill("⚠ " + warn, "#713f12", "#fde68a"));
        var answerEl = mk("div", "sbw-look-answer" + (revealed ? " is-revealed" : ""),
          revealed ? cur.label : "? ? ?");
        stageWrap.append(cap, makePhotoNodes(cur.cards, true), answerEl);
        if (revealed) fitOneLine(answerEl, stageWrap, 72);
      }
      function advance() {
        if (histIdx < history.length - 1) {
          histIdx++;
        } else {
          if (!queue.length) queue = shuffle(pool.slice());
          var last = history[history.length - 1];
          if (queue.length > 1 && last && queue[0] === last) queue.push(queue.shift());
          history.push(queue.shift());
          histIdx = history.length - 1;
        }
        revealed = false;
        paint();
      }
      prevBtn.addEventListener("click", function () {
        if (!started || histIdx <= 0) return;
        histIdx--;
        revealed = false;
        paint();
      });
      actionBtn.addEventListener("click", function () {
        if (!started) { started = true; advance(); return; }
        if (revealed) { advance(); return; }
        revealed = true;
        Core.audio.fanfare();
        paint();
      });
      readBtn.addEventListener("click", function () {
        var cur = history[histIdx];
        if (cur && revealed) speakPoomsae(cur.label);
      });
      paint();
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

      var started = false;
      var revealed = false;
      var history = [];
      var histIdx = -1;
      var auto = false;
      var autoSec = 3; /* 옛 기본 3초 */
      var revealTimer = null;
      var nextTimer = null;

      var big = Core.openBigScreen({
        tight: true,
        onExit: onExit,
        onCleanup: function () { clearTimers(); }
      });
      var stageWrap = mk("div", "sbw-poomsae-stage");
      big.stage.appendChild(stageWrap);

      var prevBtn = mk("button", "sb-btn sbw-nav-btn", "◀ 이전");
      prevBtn.type = "button";
      var ansBtn = mk("button", "sb-btn sb-btn-primary sbw-nav-btn", "▶ 시작");
      ansBtn.type = "button";
      var autoBtn = mk("button", "sb-btn", "자동 넘기기: 꺼짐");
      autoBtn.type = "button";
      var secBtn = mk("button", "sb-btn", autoSec + "초");
      secBtn.type = "button";
      var autoGroup = mk("div", "sbw-foot-group");
      autoGroup.append(autoBtn, secBtn);
      big.foot.classList.add("sbw-foot-spread");
      big.foot.append(prevBtn, autoGroup, ansBtn);

      function clearTimers() {
        window.clearTimeout(revealTimer);
        window.clearTimeout(nextTimer);
        revealTimer = null;
        nextTimer = null;
      }

      function pickCard() {
        if (!pool.length) return null;
        var recent = history.slice(-3);
        var candidates = pool.filter(function (c) { return recent.indexOf(c) < 0; });
        var src = candidates.length ? candidates : pool;
        return src[randInt(0, src.length - 1)];
      }

      function scheduleAuto() {
        clearTimers();
        if (!auto || !started || !history[histIdx]) return;
        var halfMs = autoSec * 500;
        if (!revealed) {
          revealTimer = window.setTimeout(function () { reveal(true); }, halfMs);
          nextTimer = window.setTimeout(function () { advance(true); }, autoSec * 1000);
        } else {
          nextTimer = window.setTimeout(function () { advance(true); }, halfMs);
        }
      }

      function paint() {
        stageWrap.innerHTML = "";
        prevBtn.disabled = !started || histIdx <= 0;
        autoBtn.textContent = "자동 넘기기: " + (auto ? "켜짐" : "꺼짐");
        autoBtn.classList.toggle("is-active", auto);
        secBtn.textContent = autoSec + "초";
        secBtn.disabled = false; /* 자동을 켜기 전에도 시간을 정할 수 있다 */
        if (!pool.length) {
          stageWrap.appendChild(mk("div", "sbw-start-guide", "기본동작 사진이 없습니다."));
          ansBtn.disabled = true;
          return;
        }
        if (!started) {
          titleOnlyScreen(stageWrap, "보고 맞추기");
          ansBtn.textContent = "▶ 시작";
          return;
        }
        var card = history[histIdx];
        ansBtn.textContent = revealed ? "다음 문제 ▶" : "정답 보기";
        /* 수요일 슬라이드 원칙: 상단 번호 / 중앙 사진·이름 여백 없이 / 하단 버튼 분리 */
        stageWrap.classList.add("sbw-slide-stage");
        var topBar = mk("div", "sbw-slide-top");
        topBar.append(mk("div", "sbw-slide-top-left"),
          mk("div", "sbw-slide-number", "보고 맞추기 · " + (histIdx + 1) + "번째 문제"));
        var mainWrap = mk("div", "sbw-gallery-main sbw-slide-main");
        /* 중앙 영역: 이름(정답 전 ???)과 사진만 여백 없이 */
        var answerEl = mk("div", "sbw-poomsae-label sbw-slide-label sbw-look-name" + (revealed ? " is-revealed" : ""),
          revealed ? card.label : "? ? ?");
        var photos = makePhotoNodes([card], true);
        photos.classList.add("sbw-slide-photos");
        mainWrap.append(answerEl, photos);
        stageWrap.append(topBar, mainWrap);
        fitOneLine(answerEl, mainWrap, 84);
      }

      function reveal(fromAuto) {
        if (!started || revealed || !history[histIdx]) return;
        revealed = true;
        if (!fromAuto) Core.audio.fanfare();
        else {}
        paint();
        if (auto && !fromAuto) scheduleAuto();
      }

      function advance(fromAuto) {
        clearTimers();
        if (histIdx < history.length - 1) {
          histIdx++;
        } else {
          var card = pickCard();
          if (!card) return;
          history.push(card);
          histIdx = history.length - 1;
        }
        revealed = false;
                paint();
        scheduleAuto();
      }

      prevBtn.addEventListener("click", function () {
        if (!started || histIdx <= 0) return;
        clearTimers();
        histIdx--;
        revealed = false;
        paint();
        scheduleAuto();
      });
      ansBtn.addEventListener("click", function () {
        if (!started) {
          started = true;
          advance(false);
          return;
        }
        if (revealed) {
          advance(false);
        } else {
          reveal(false);
        }
      });
      autoBtn.addEventListener("click", function () {
        auto = !auto;
        paint();
        scheduleAuto();
      });
      secBtn.addEventListener("click", function () {
        autoSec = autoSec >= 6 ? 2 : autoSec + 1;
        paint();
        scheduleAuto();
      });
      paint();
    }

    return {
      mountSetting: function (host, opts, rerender) {
        if (opts.subId && SUBS.some(function (s) { return s[0] === opts.subId; })) {
          activeSub = opts.subId;
          opts.subId = null;
        }
        host.innerHTML = "";
        opts.setFootVisible(true);
        if (!dataReady()) {
          ensurePoomsaeData(function () { if (host.isConnected) rerender(); });
        }

        var subCard = mk("div", "sb-setting-card");
        var subRow = mk("div", "sbw-subtabs");
        SUBS.forEach(function (p) {
          var b = mk("button", "sbw-subtab" + (activeSub === p[0] ? " is-active" : ""), p[1]);
          b.type = "button";
          b.addEventListener("click", function () { activeSub = p[0]; saveSbPos("wed", activeSub); rerender(); });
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
              b.addEventListener("click", function () { selectedForm = id; rerender(); });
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
            b.addEventListener("click", function () { basicCat = pair[0]; rerender(); });
            rb.appendChild(b);
          });
          c2.appendChild(rb);
        } else if (activeSub === "quiz" || activeSub === "listen") {
          var rangeForms = activeSub === "listen" ? listenForms : quizForms;
          c2.appendChild(mk("h3", "sb-setting-card-title",
            (activeSub === "listen" ? "듣고 맞추기" : "품새 퀴즈") + " 출제 범위 선택 (복수 선택 가능 · 최소 1장)"));
          var rq = mk("div", "sbe-btn-group");
          var allOn = [1, 2, 3, 4, 5, 6, 7, 8].every(function (n) { return rangeForms["taegeuk-" + n]; });
          var allBtn = mk("button", "sb-btn sbe-chip-btn" + (allOn ? " is-active" : ""), "전체");
          allBtn.type = "button";
          allBtn.addEventListener("click", function () {
            for (var a = 1; a <= 8; a++) rangeForms["taegeuk-" + a] = true;
            rerender();
          });
          rq.appendChild(allBtn);
          for (var j = 1; j <= 8; j++) {
            (function (n) {
              var id = "taegeuk-" + n;
              var b = mk("button", "sb-btn sbe-chip-btn" + (rangeForms[id] ? " is-active" : ""), "태극 " + n + "장");
              b.type = "button";
              b.addEventListener("click", function () {
                if (rangeForms[id]) {
                  var onCnt = Object.keys(rangeForms).filter(function (k) { return rangeForms[k]; }).length;
                  if (onCnt <= 1) { Core.toast("출제 범위는 최소 1장 이상 선택해 주세요."); return; }
                }
                rangeForms[id] = !rangeForms[id];
                rerender();
              });
              rq.appendChild(b);
            })(j);
          }
          c2.appendChild(rq);
          if (activeSub === "listen") {
            c2.appendChild(mk("h3", "sb-setting-card-title", "출제 품새 (랜덤 또는 직접 선택)"));
            var rt2 = mk("div", "sbe-btn-group");
            [["random", "랜덤"]].concat([1, 2, 3, 4, 5, 6, 7, 8].map(function (n) {
              return ["taegeuk-" + n, n + "장 직접"];
            })).forEach(function (pair) {
              var b = mk("button", "sb-btn sbe-chip-btn" + (listenTarget === pair[0] ? " is-active" : ""), pair[1]);
              b.type = "button";
              b.addEventListener("click", function () { listenTarget = pair[0]; rerender(); });
              rt2.appendChild(b);
            });
            c2.appendChild(rt2);
            c2.appendChild(mk("h3", "sb-setting-card-title", "읽어줄 동작 수"));
            var rc = mk("div", "sbe-btn-group");
            [[0, "전체"], [3, "3개"], [4, "4개"], [5, "5개"], [6, "6개"], [8, "8개"], [10, "10개"]].forEach(function (pair) {
              var b = mk("button", "sb-btn sbe-chip-btn" + (listenCueCount === pair[0] ? " is-active" : ""), pair[1]);
              b.type = "button";
              b.addEventListener("click", function () { listenCueCount = pair[0]; rerender(); });
              rc.appendChild(b);
            });
            c2.appendChild(rc);
            c2.appendChild(mk("h3", "sb-setting-card-title", "동작 사이 간격"));
            var rg = mk("div", "sbe-btn-group");
            [[1000, "1초"], [2000, "2초"], [3000, "3초"], [4000, "4초"], [5000, "5초"], [6000, "6초"]].forEach(function (pair) {
              var b = mk("button", "sb-btn sbe-chip-btn" + (listenGapMs === pair[0] ? " is-active" : ""), pair[1]);
              b.type = "button";
              b.addEventListener("click", function () { listenGapMs = pair[0]; rerender(); });
              rg.appendChild(b);
            });
            c2.appendChild(rg);
          }
        } else if (activeSub === "required") {
          c2.appendChild(mk("h3", "sb-setting-card-title", "유급자 필수 방식"));
          var rr = mk("div", "sbe-btn-group");
          [["gallery", "함께 보기"], ["quiz", "개별 문제"]].forEach(function (pair) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (requiredMode === pair[0] ? " is-active" : ""), pair[1]);
            b.type = "button";
            b.addEventListener("click", function () { requiredMode = pair[0]; rerender(); });
            rr.appendChild(b);
          });
          c2.appendChild(rr);
          var rp = mk("div", "", requiredMode === "quiz"
            ? "필수 18동작을 한 장씩 사진만 보고 이름을 맞혀요."
            : "유급자 승급 심사 필수 18동작을 큰 사진으로 함께 확인합니다.");
          rp.style.cssText = "font-size:19px;font-weight:800;color:#cbd5e1;padding:14px 0 4px;";
          c2.appendChild(rp);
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
        if (!dataReady() && activeSub !== "belt" && activeSub !== "dobok") {
          var loading = mk("div", "sbw-data-loading", "사진 데이터를 불러오는 중이에요. 화면 전환을 눌러도 로딩이 끝나면 자동으로 열려요.");
          c2.appendChild(loading);
        }
        host.appendChild(c2);
        return null;
      },

      mountBig: function (onExit) {
        var sub = activeSub;
        function launch() {
          if (sub === "learn") {
            var s = findSet(selectedForm);
            mountGalleryBig(buildGroupedEntries(s), (s && s.heading) || "품새 배우기", onExit, {
              formSwitch: {
                current: selectedForm,
                onChange: function (fid) {
                  selectedForm = fid;
                  var ns = findSet(fid);
                  return { entries: buildGroupedEntries(ns), title: (ns && ns.heading) || "품새 배우기" };
                }
              }
            });
          } else if (sub === "basic") {
            var ids = basicCat === "all" ? ["basic-stance", "basic-block", "basic-hand", "basic-kick", "basic-other"] : [basicCat];
            var list = [];
            ids.forEach(function (id) {
              var set = findSet(id);
              if (set && set.cards) set.cards.forEach(function (c) { list.push({ cards: [c], num: 0, label: c.label, stance: c.stance || "" }); });
            });
            mountGalleryBig(list, "기본동작", onExit);
          } else if (sub === "required" && requiredMode === "quiz") {
            mountRequiredQuizBig(onExit);
          } else if (sub === "required") {
            var rs = findSet("required");
            var rlist = (rs && rs.cards || []).map(function (c, i) { return { cards: [c], num: i + 1, label: c.label, stance: c.stance || "" }; });
            mountGalleryBig(rlist, "유급자 필수 동작", onExit);
          } else if (sub === "belt" || sub === "dobok") {
            var steps = CARE_STEPS[sub];
            var clist = steps.map(function (pair, i) {
              var n = String(i + 1).padStart(2, "0");
              var views = pair[2] || 1;
              var cards = [];
              for (var v = 1; v <= views; v++) {
                cards.push({ image: "/assets/poomsae/care/" + sub + "-" + n + "-" + v + ".webp", label: pair[0] });
              }
              return { cards: cards, num: i + 1, label: pair[0], stance: "", desc: pair[1] };
            });
            mountGalleryBig(clist, sub === "belt" ? "띠 묶는 법" : "도복 정리 방법", onExit, { unitLabel: "단계" });
          } else if (sub === "quiz") {
            mountQuizBig(onExit);
          } else if (sub === "listen") {
            mountListenBig(onExit);
          } else {
            mountLookBig(onExit);
          }
        }

        /* 띠·도복은 사진 데이터 없이 바로 열리고, 나머지는 로드 완료 후 자동 전환.
           로딩 화면에서 나가면 뒤늦게 열리지 않는다. */
        if (sub === "belt" || sub === "dobok" || dataReady()) {
          launch();
          return;
        }
        var cancelled = false;
        var big = Core.openBigScreen({
          onExit: function () { cancelled = true; if (onExit) onExit(); }
        });
        var stageWrap = mk("div", "sbw-poomsae-stage");
        big.stage.appendChild(stageWrap);
        startScreen(stageWrap, "사진 불러오는 중...", "잠시만 기다려주세요. 다 불러오면 자동으로 열려요.");
        ensurePoomsaeData(function (ok) {
          if (cancelled) return;
          if (ok) {
            launch();
            return;
          }
          startScreen(stageWrap, "사진을 불러오지 못했어요", "인터넷 연결을 확인하고 다시 시도해주세요.");
          big.foot.innerHTML = "";
          var retryBtn = mk("button", "sb-btn sb-btn-primary sbw-nav-btn", "다시 시도");
          retryBtn.type = "button";
          retryBtn.addEventListener("click", function () {
            startScreen(stageWrap, "사진 불러오는 중...", "잠시만 기다려주세요. 다 불러오면 자동으로 열려요.");
            big.foot.innerHTML = "";
            ensurePoomsaeData(function (ok2) {
              if (cancelled) return;
              if (ok2) launch();
              else startScreen(stageWrap, "사진을 불러오지 못했어요", "나가기를 눌러 설정으로 돌아가주세요.");
            });
          });
          big.foot.appendChild(retryBtn);
        });
      }
    };
  }

  /* ==========================================================================
   * 4. 목요일 (겨루기) — 심판 전광판 · 발차기 콤보 · 타격/파워 · 보스 · 릴레이
   * 옛 화면 규칙 계승: app.js(전광판·콤보·센서) · boss-raid.js · power-battle.js · relay-race.js
   * 학생 폰 실연결: 타격·파워·보스·릴레이는 기존 세션 API/SSE에 연결해 QR 참여코드·
 * 초기화 차단·배터리 표시·릴레이 QR 팀배정이 실동작한다 (심판 폰만 별도 숙제).
   * ======================================================================== */
  function buildThursday() {
    var activeSub = "referee";

    function clampNum(v, lo, hi, fallback) {
      var n = Number(v);
      if (!isFinite(n)) n = fallback;
      return Math.max(lo, Math.min(hi, n));
    }
    function chip(label, active, onClick) {
      var b = mk("button", "sb-btn sbe-chip-btn" + (active ? " is-active" : ""), label);
      b.type = "button";
      b.addEventListener("click", function () { onClick(); });
      return b;
    }
    function setRow(labelText) {
      var row = mk("div", "sbe-btn-group sbw-set-row");
      if (labelText) row.appendChild(mk("span", "sbw-set-label", labelText));
      return row;
    }
    function hwNotice(text) {
      return mk("div", "sbw-hw-notice", text);
    }
    /* 직접 입력 숫자칸: 바꾸면 범위로 잘라 저장하고 화면을 다시 그린다 */
    function numDirect(value, min, max, label, onApply) {
      var inp = mk("input", "sbe-input sbw-num-input");
      inp.type = "number";
      inp.min = String(min); inp.max = String(max); inp.step = "1"; inp.inputMode = "numeric";
      inp.value = String(value);
      inp.setAttribute("aria-label", label);
      inp.addEventListener("change", function () {
        onApply(Math.round(clampNum(inp.value, min, max, value)));
      });
      return inp;
    }
    var HW_REF = "📱 심판 폰 실시간 연결은 준비 중이에요 (제미나이 숙제)";

    /* ── 심판 전광판 설정: 경기장 1~10 (옛 전광판 10경기장)
       10경기장 점수·선수명·라운드를 함께 보관해 큰화면에서 오가며 동시 채점한다.
       심판 폰 실시간 연결은 제미나이 숙제라 여기서 가짜로 만들지 않는다. ── */
    var refSt = readStore("ifirst_sb_thu_ref_v1", { court: 1, seconds: 90, blueName: "청팀", redName: "홍팀", courts: null });
    refSt.court = Math.round(clampNum(refSt.court, 1, 10, 1));
    refSt.seconds = Math.round(clampNum(refSt.seconds, 1, 999, 90));
    function normCourt(raw, idx) {
      var c = raw && typeof raw === "object" ? raw : {};
      return {
        blueName: String(c.blueName || (idx + 1) + "경기장 청색").slice(0, 24),
        redName: String(c.redName || (idx + 1) + "경기장 홍색").slice(0, 24),
        round: Math.round(clampNum(c.round, 1, 99, 1)),
        blue: Math.max(0, Math.round(Number(c.blue) || 0)),
        red: Math.max(0, Math.round(Number(c.red) || 0)),
        bluePen: Math.max(0, Math.round(Number(c.bluePen) || 0)),
        redPen: Math.max(0, Math.round(Number(c.redPen) || 0))
      };
    }
    refSt.courts = Array.from({ length: 10 }, function (_v, i) {
      return normCourt(Array.isArray(refSt.courts) ? refSt.courts[i] : null, i);
    });
    /* 옛 단일 경기장 이름 설정 이관: 선택 경기장이 기본 이름일 때만 덮는다 */
    (function migrateRefNames() {
      var cur = refSt.courts[refSt.court - 1];
      if (refSt.blueName && refSt.blueName !== "청팀" && /청색$/.test(cur.blueName)) cur.blueName = String(refSt.blueName).slice(0, 24);
      if (refSt.redName && refSt.redName !== "홍팀" && /홍색$/.test(cur.redName)) cur.redName = String(refSt.redName).slice(0, 24);
    })();
    function saveRef() {
      var cur = refSt.courts[refSt.court - 1];
      refSt.blueName = cur.blueName;
      refSt.redName = cur.redName;
      writeStore("ifirst_sb_thu_ref_v1", refSt);
    }
    /* 옛 감점 사유 안내(app.js renderSparringPenaltyGuide) 요약 계승 */
    var PENALTY_GUIDE = [
      ["경기 진행", ["한계선 밖으로 나가기", "넘어지기", "경기를 피하거나 지연하기"]],
      ["상대 방해", ["상대를 잡거나 규정에 어긋나게 밀기", "다리로 막거나 상대 공격을 방해하기", "허공에 발차기를 반복하거나 허리 아래 방향으로 차거나 가격하기"]],
      ["금지된 접촉", ["‘갈려’ 뒤에 상대를 공격하기", "손으로 머리를 치거나 무릎·이마로 가격하기", "넘어진 상대를 공격하기", "붙은 상태에서 규정에 어긋나게 몸통·뒤통수 보호대 가격하기"]],
      ["경기 예절", ["심판 지시를 따르지 않기", "부적절한 항의·모욕 등 선수나 지도자의 비신사적 행동"]]
    ];

    /* ── 발차기 콤보: 옛 항목 키(dojang_thursday_combos_v1)와 동기화 ── */
    var COMBO_DEFAULT = ["앞차기", "돌려차기", "옆차기", "내려차기", "뒤차기", "뒤후려차기"];
    var comboSt = readStore("ifirst_sb_thu_combo_v1", { items: null, total: 0, autoOn: false, autoSec: 4 });
    (function loadComboItems() {
      var items = null;
      try {
        var raw = JSON.parse(window.localStorage.getItem("dojang_thursday_combos_v1") || "null");
        if (Array.isArray(raw) && raw.length) items = raw;
      } catch (_e) {}
      if (!items && Array.isArray(comboSt.items) && comboSt.items.length) items = comboSt.items;
      comboSt.items = (items || COMBO_DEFAULT).map(function (x) { return String(x).trim(); }).filter(Boolean);
      if (!comboSt.items.length) comboSt.items = COMBO_DEFAULT.slice();
    })();
    comboSt.total = Math.max(0, Math.round(Number(comboSt.total) || 0));
    comboSt.autoOn = !!comboSt.autoOn;
    comboSt.autoSec = [2, 3, 4, 5, 6, 8, 10].indexOf(Number(comboSt.autoSec)) !== -1 ? Number(comboSt.autoSec) : 4;
    function saveCombo() {
      writeStore("ifirst_sb_thu_combo_v1", comboSt);
      try { window.localStorage.setItem("dojang_thursday_combos_v1", JSON.stringify(comboSt.items)); } catch (_e) {}
    }
    /* 옛 콤보 등급: 누적 10/19/28/37/49 경계 */
    function comboTier(total) {
      if (total >= 49) return "👑 LEGENDARY MASTER!";
      if (total >= 37) return "🔴 SUPER NOVA!";
      if (total >= 28) return "🟠 FIRE COMBO!";
      if (total >= 19) return "🟣 HYPER COMBO!";
      if (total >= 10) return "🔵 SPEED COMBO!";
      return "🟢 WARM-UP COMBO";
    }

    /* ── 타격·파워: 센서 설정은 옛 전역 키(dojang_kick_global_settings_v1)와 동기화
       감도 threshold 1~150(기본 18) · 중복 방지 cooldown 100~2000ms(기본 450) · 파워 배율 0.01~3(기본 1) ── */
    var strikeSt = readStore("ifirst_sb_thu_strike_v1", { mode: "count", teams: 10, seconds: 30, sensorByTeam: null });
    if (["count", "power", "vs"].indexOf(strikeSt.mode) === -1) strikeSt.mode = "count";
    strikeSt.teams = Math.round(clampNum(strikeSt.teams, 1, 10, 10));
    /* 청·홍 파워전은 청·홍이 모두 있어야 한다: 1팀이면 홍팀이 없어 항상 청팀 승리였다 */
    if (strikeSt.mode === "vs" && strikeSt.teams < 2) strikeSt.teams = 2;
    /* 제한 시간 0 = 무제한 (옛 파워 대결 규칙) */
    strikeSt.seconds = Math.round(clampNum(strikeSt.seconds, 0, 3600, 30));
    if (!strikeSt.sensorByTeam || typeof strikeSt.sensorByTeam !== "object") strikeSt.sensorByTeam = {};
    function saveStrike() { writeStore("ifirst_sb_thu_strike_v1", strikeSt); }
    var sensorSt = { threshold: 18, cooldown: 450, powerScale: 1 };
    (function loadSensor() {
      try {
        var v = JSON.parse(window.localStorage.getItem("dojang_kick_global_settings_v1") || "null");
        if (v && typeof v.threshold === "number" && typeof v.cooldown === "number" && typeof v.powerScale === "number") {
          sensorSt = {
            threshold: clampNum(v.threshold, 1, 150, 18),
            cooldown: clampNum(v.cooldown, 100, 2000, 450),
            powerScale: clampNum(v.powerScale, 0.01, 3, 1)
          };
        }
      } catch (_e) {}
    })();
    function saveSensor() {
      try { window.localStorage.setItem("dojang_kick_global_settings_v1", JSON.stringify(sensorSt)); } catch (_e) {}
    }
    function sensorSummaryOf(st) {
      return "감도 " + st.threshold + " · 중복 방지 " + (st.cooldown / 1000).toFixed(2) + "초 · 파워 " + Number(st.powerScale).toFixed(2) + "x";
    }
    function sensorSummary() { return sensorSummaryOf(sensorSt); }
    /* 개인(팀)별 센서 설정: 옛 화면의 팀별 개별 적용(sensorOverride)에 대응.
       학생 폰 실연결 전이라 값만 보관하고, 연결되면 팀별로 적용할 수 있게 표시한다. */
    function teamSensor(teamId) {
      var ov = strikeSt.sensorByTeam[String(teamId)];
      if (!ov || typeof ov !== "object") return null;
      return {
        threshold: clampNum(ov.threshold, 1, 150, sensorSt.threshold),
        cooldown: clampNum(ov.cooldown, 100, 2000, sensorSt.cooldown),
        powerScale: clampNum(ov.powerScale, 0.01, 3, sensorSt.powerScale)
      };
    }
    function effectiveSensor(teamId) { return teamSensor(teamId) || sensorSt; }
    /* 옛 파워 등급 (power-battle.js) */
    function powerGrade(p) {
      if (p >= 430) return "👑 전설";
      if (p >= 350) return "🐉 드래곤";
      if (p >= 260) return "💥 폭파";
      if (p >= 180) return "⚡ 번개";
      if (p >= 100) return "🔥 강타";
      return "💨 워밍업";
    }

    /* ── 보스 격파: 옛 보스 4종 · 모드 · 방어막 (boss-raid.js) ── */
    var BOSSES = [
      { id: "golem", name: "바위 골렘", emoji: "🪨", sprite: "/boss-golem-char.png", tier: "입문", hp: 3000, sec: 30, desc: "단단한 바위 갑옷을 발차기로 산산조각 내자!" },
      { id: "tiger", name: "화염 타이거", emoji: "🐯", sprite: "/boss-tiger-char.png", tier: "중급", hp: 6000, sec: 45, desc: "불꽃을 뿜는 호랑이를 모두 힘을 합쳐 제압하자!" },
      { id: "dragon", name: "강철 드래곤", emoji: "🐉", sprite: "/boss-dragon-char.png", tier: "고급", hp: 10000, sec: 60, desc: "하늘의 강철 용을 연속 발차기로 쓰러뜨리자!" },
      { id: "demon", name: "암흑 대마왕", emoji: "👑", sprite: "/boss-demon-char.png", tier: "전설", hp: 18000, sec: 60, desc: "도장 최강 보스! 전원이 끝까지 힘을 모아야 깰 수 있다!" }
    ];
    /* 수동 파워 최대값: 한 번 입력으로 보스가 녹지 않게 옛 파워 등급 상한 근처로 제한 */
    var BOSS_POWER_MAX = 500;
    var bossSt = readStore("ifirst_sb_thu_boss_v1", { bossId: "golem", mode: "normal", minPower: 180, hp: 3000, seconds: 30 });
    function curBoss() {
      for (var i = 0; i < BOSSES.length; i++) if (BOSSES[i].id === bossSt.bossId) return BOSSES[i];
      return BOSSES[0];
    }
    bossSt.bossId = curBoss().id;
    if (bossSt.mode !== "power") bossSt.mode = "normal";
    bossSt.minPower = Math.round(clampNum(bossSt.minPower, 50, 450, 180));
    bossSt.hp = Math.round(clampNum(bossSt.hp, 500, 99999, curBoss().hp));
    bossSt.seconds = Math.round(clampNum(bossSt.seconds, 10, 300, curBoss().sec));

    /* ── 릴레이: 목표 20/30/50/100 · 제한 시간 0=무제한 (relay-race.js) ── */
    var relaySt = readStore("ifirst_sb_thu_relay_v1", { target: 30, seconds: 60 });
    relaySt.target = Math.round(clampNum(relaySt.target, 5, 999, 30));
    relaySt.seconds = Math.round(clampNum(relaySt.seconds, 0, 600, 60));

    /* ── 학생 폰 실연결 (타격·파워·보스·릴레이 공통) ──────────────────────
       서버와 학생 폰(/join)은 옛 화면 완성본을 그대로 재사용한다:
       회전 토큰 QR, 참가자 초기화 시 옛 QR·재접속·새 ID 차단, 나가기/뒤로가기
       잠금, 검은 배터리 대기 화면, 배터리 20% 이하 표시가 이미 실동작한다.
       스케치북은 사범님 화면 쪽만 기존 세션 API/SSE에 연결한다.
       세션은 스케치북 전용으로 따로 만든다: ?new=1에서도 옛 app.js가
       백그라운드 세션을 만들지만 그 UI는 숨겨져 있고, 옛 화면으로 돌아가면
       새로고침되며 새 세션을 만들므로 학생 폰이 갈라질 일이 없다. ── */
    var phone = {
      code: "", coachToken: "", joinToken: "", people: {}, kickState: null,
      es: null, starting: null, status: "idle", listeners: []
    };
    function phonePeople() {
      return Object.keys(phone.people || {}).map(function (k) { return phone.people[k]; })
        .sort(function (a, b) { return (a.team || 0) - (b.team || 0); });
    }
    function phoneNotify(evt) {
      phone.listeners = phone.listeners.filter(function (fn) {
        try { return fn(evt) !== false; } catch (_e) { return false; }
      });
    }
    function phoneSubscribe(fn) {
      phone.listeners.push(fn);
      return function () {
        phone.listeners = phone.listeners.filter(function (f) { return f !== fn; });
      };
    }
    function phoneApi(path, body) {
      var headers = { "Content-Type": "application/json" };
      if (phone.coachToken) headers["X-Coach-Token"] = phone.coachToken;
      return fetch(path, {
        method: "POST", headers: headers, body: JSON.stringify(body || {})
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
          if (!r.ok) throw new Error((data && data.error) || ("http_" + r.status));
          return data;
        });
      });
    }
    function phoneJoinUrl() {
      return window.location.origin + "/join?code=" + encodeURIComponent(phone.code)
        + "&mode=kick" + (phone.joinToken ? "&jt=" + encodeURIComponent(phone.joinToken) : "");
    }
    function phoneLowBattery() {
      return phonePeople().filter(function (p) {
        return typeof p.battery === "number" && p.battery <= 20 && !p.batteryCharging;
      });
    }
    function phoneStatusText() {
      if (phone.status === "error") return "📱 학생 폰 연결 실패 · 인터넷을 확인하고 QR 버튼을 다시 눌러 주세요";
      if (!phone.code) return "📱 학생 폰 연결 준비 중…";
      var text = "📱 학생 폰 연결 " + phonePeople().length + "팀 · 연결 코드 " + phone.code;
      var low = phoneLowBattery();
      if (low.length) {
        text += " · 🪫 배터리 낮음: " + low.map(function (p) {
          return (p.name || p.team + "팀") + " " + p.battery + "%";
        }).join(" · ");
      }
      return text;
    }
    function phoneApplyEvent(d) {
      if (!d || typeof d !== "object") return;
      if (d.people) phone.people = d.people;
      if (d.type === "kick" && d.person && d.person.id) phone.people[d.person.id] = d.person;
      if (d.kickState) phone.kickState = d.kickState;
      phoneApplyTeamSensors();
      phoneNotify(d);
    }
    function phoneOpenEvents() {
      if (phone.es || !phone.code || typeof window.EventSource === "undefined") return;
      var es = new window.EventSource("/api/session/" + encodeURIComponent(phone.code) + "/events");
      phone.es = es;
      es.onmessage = function (e) {
        try { phoneApplyEvent(JSON.parse(e.data)); } catch (_e) {}
      };
      es.onerror = function () { /* EventSource가 자동 재연결한다 */ };
    }
    function ensurePhone() {
      if (phone.code) return Promise.resolve(phone);
      if (phone.starting) return phone.starting;
      phone.status = "starting";
      phoneNotify(null);
      phone.starting = phoneApi("/api/session", {
        kickDefaults: {
          threshold: sensorSt.threshold, cooldown: sensorSt.cooldown, powerScale: sensorSt.powerScale
        }
      }).then(function (x) {
        phone.code = x.code || "";
        phone.coachToken = x.coachToken || "";
        phone.joinToken = x.joinToken || "";
        phone.kickState = x.kickState || null;
        phone.status = "ready";
        phoneOpenEvents();
        phoneNotify(null);
        return phone;
      }).catch(function (err) {
        phone.status = "error";
        phone.starting = null;
        phoneNotify(null);
        throw err;
      });
      return phone.starting;
    }
    /* 팀 수·측정 중 상태를 서버에 맞춘다. 학생 폰은 kickState.running일 때만
       센서 측정을 하므로 시작/일시정지/종료/나가기마다 반드시 동기화한다. */
    function phoneSync(patch) {
      return ensurePhone().then(function () {
        return phoneApi("/api/session/" + encodeURIComponent(phone.code) + "/kick-sync", patch || {});
      }).then(function (x) {
        if (x && x.people) phone.people = x.people;
        if (x && x.kickState) phone.kickState = x.kickState;
        phoneNotify(null);
        return x;
      }).catch(function () { return null; });
    }
    function phoneSetRunning(running, teamCount) {
      var patch = { running: !!running };
      if (teamCount) patch.teamCount = teamCount;
      return phoneSync(patch);
    }
    /* 라운드 점수 초기화: 서버 기록을 비우고 roundId를 올려 옛 기록이
       새 라운드에 섞이지 않게 한다 (참가자 연결은 유지). */
    function phoneResetScores() {
      return ensurePhone().then(function () {
        return phoneApi("/api/session/" + encodeURIComponent(phone.code) + "/kick-reset", {});
      }).then(function (x) {
        if (x && x.people) phone.people = x.people;
        if (x && x.kickState) phone.kickState = x.kickState;
        phoneNotify(null);
        return x;
      }).catch(function () { return null; });
    }
    /* 전체 센서 설정을 서버에 적용한다. 전역 적용은 서버가 개인 설정을
       지우므로, 이어서 팀별 개별 설정을 다시 입힌다. */
    function phoneSyncSensor() {
      if (!phone.code) return Promise.resolve(null);
      return phoneApi("/api/session/" + encodeURIComponent(phone.code) + "/kick-settings", {
        scope: "global",
        threshold: sensorSt.threshold, cooldown: sensorSt.cooldown, powerScale: sensorSt.powerScale
      }).then(function (x) {
        if (x && x.people) phone.people = x.people;
        if (x && x.kickState) phone.kickState = x.kickState;
        phoneApplyTeamSensors(true);
        phoneNotify(null);
        return x;
      }).catch(function () { return null; });
    }
    var phoneSensorApplying = false;
    function phoneApplyTeamSensors(force) {
      if (!phone.code || phoneSensorApplying) return;
      var jobs = phonePeople().filter(function (p) {
        var own = teamSensor(p.team);
        if (!own) return false;
        if (force) return true;
        var cur = p.sensorOverride;
        return !cur || cur.threshold !== own.threshold
          || cur.cooldown !== own.cooldown || cur.powerScale !== own.powerScale;
      });
      if (!jobs.length) return;
      phoneSensorApplying = true;
      var chain = Promise.resolve();
      jobs.forEach(function (p) {
        var own = teamSensor(p.team);
        chain = chain.then(function () {
          return phoneApi("/api/session/" + encodeURIComponent(phone.code) + "/kick-settings", {
            scope: "participant", participantId: p.id,
            threshold: own.threshold, cooldown: own.cooldown, powerScale: own.powerScale
          });
        });
      });
      chain.then(function () { phoneSensorApplying = false; },
        function () { phoneSensorApplying = false; });
    }
    function phoneShowQr(title, subtitle) {
      return ensurePhone().then(function () {
        Core.showQrModal(title, phoneJoinUrl(),
          (subtitle || "스마트폰 카메라로 QR을 스캔하면 바로 참가해요")
          + " · 연결 코드 " + phone.code);
      }).catch(function () {
        Core.toast("학생 폰 연결을 준비하지 못했어요. 인터넷 연결을 확인해 주세요.");
      });
    }
    /* 참가자 초기화: 서버가 토큰을 회전시켜 옛 QR·재접속·새 ID를 모두 막고,
       새 QR로만 다시 들어올 수 있다. 초기화 뒤 새 QR을 바로 보여 준다. */
    function phoneResetParticipants(title) {
      if (!window.confirm("모든 학생 폰 연결과 참가 기록을 지울까요? 초기화하면 기존 QR로는 다시 들어올 수 없고, 새 QR을 보여줘야 다시 참가할 수 있어요.")) {
        return Promise.resolve(null);
      }
      return ensurePhone().then(function () {
        return phoneApi("/api/session/" + encodeURIComponent(phone.code) + "/participants-reset", {});
      }).then(function (x) {
        phone.people = (x && x.people) || {};
        if (x && x.joinToken) phone.joinToken = x.joinToken;
        if (x && x.kickState) phone.kickState = x.kickState;
        phoneNotify({ type: "participants-reset" });
        Core.toast("참가자를 초기화했어요. 새 QR을 보여 주세요.");
        return phoneShowQr(title, "새 QR을 스캔해야 다시 참가할 수 있어요");
      }).catch(function () {
        Core.toast("참가자 초기화에 실패했어요. 연결을 확인해 주세요.");
        return null;
      });
    }
    /* 연결 상태 + QR + 참가자 초기화 바. 설정 카드와 큰화면 공용. */
    function makePhoneBar(title, teamCount) {
      var bar = mk("div", "sbw-phone-bar");
      var status = mk("span", "sbw-phone-status", phoneStatusText());
      var qrBtn = mk("button", "sb-btn sb-btn-primary", "📱 참가 QR 보기");
      qrBtn.type = "button";
      qrBtn.setAttribute("aria-haspopup", "dialog");
      var resetBtn = mk("button", "sb-btn sb-btn-danger", "참가자 초기화");
      resetBtn.type = "button";
      qrBtn.addEventListener("click", function () { phoneShowQr(title); });
      resetBtn.addEventListener("click", function () { phoneResetParticipants(title); });
      bar.append(status, qrBtn, resetBtn);
      var barSeen = false;
      phoneSubscribe(function () {
        /* 바가 화면에 붙기 전 첫 알림에 리스너가 지워지지 않게 한다 */
        if (bar.isConnected) barSeen = true;
        else if (barSeen) return false;
        status.textContent = phoneStatusText();
        return true;
      });
      ensurePhone().then(function () {
        if (teamCount) phoneSync({ teamCount: teamCount });
        status.textContent = phoneStatusText();
      }).catch(function () { status.textContent = phoneStatusText(); });
      return bar;
    }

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
    var kickPresetRenameId = null;
    function saveKickPresets(list) {
      try { window.localStorage.setItem("ifirst_kick_presets_v1", JSON.stringify(list)); } catch (_e) {}
    }
    function loadUserKickPresets() {
      return loadKickPresets().filter(function (pr) { return KICK_BUILTIN.every(function (b) { return b.id !== pr.id; }); });
    }
    /* 현재 설정과 똑같은 프리셋을 표시한다 (설정을 바꾸면 표시가 사라진다) */
    function isCurrentKickPreset(pr) {
      return JSON.stringify(cloneKickCfg(pr.cfg)) === JSON.stringify(cloneKickCfg(kickSt));
    }

    var SUBS = [
      ["referee", "⚖️ 심판 전광판"],
      ["combo", "🦶 발차기 콤보"],
      ["kickcount", "🦵 발차기 카운트"],
      ["strike", "💥 타격·파워"],
      ["boss", "🐉 보스 격파"],
      ["relay", "🏁 릴레이 대결"]
    ];

    /* 청·홍 2분할 결과 (동점 무승부 포함) — 결과는 큰화면 안 팝업 */
    function vsResult(big, blueName, blueVal, redName, redVal, subText, onRetry) {
      big.showResult({
        render: function (resMain) {
          var wrap = mk("div", "sbw-vs-outer");
          var head = mk("div", "sbw-vs-head",
            blueVal > redVal ? "🏆 " + blueName + " 승리!" : redVal > blueVal ? "🏆 " + redName + " 승리!" : "🤝 동점 무승부!");
          var vs = mk("div", "sbw-vs-result");
          var bc = mk("div", "sbw-vs-card is-blue" + (blueVal > redVal ? " is-win" : blueVal === redVal ? " is-draw" : ""));
          bc.append(mk("div", "sbw-ref-name", blueName), mk("div", "sbw-ref-score", String(blueVal)));
          var rc = mk("div", "sbw-vs-card is-red" + (redVal > blueVal ? " is-win" : blueVal === redVal ? " is-draw" : ""));
          rc.append(mk("div", "sbw-ref-name", redName), mk("div", "sbw-ref-score", String(redVal)));
          vs.append(bc, rc);
          wrap.append(head, vs);
          if (subText) wrap.appendChild(mk("div", "sbw-vs-sub", subText));
          resMain.appendChild(wrap);
          window.requestAnimationFrame(function () {
            Core.fitTextInBox(head, wrap, { min: 28, max: 84, singleLine: true, padX: 0.94, padY: 0.2 });
          });
        },
        onRetry: onRetry
      });
    }

    function mountRefereeBig(onExit) {
      /* 10경기장 동시 채점: 경기장을 오가도 각 경기장 점수·감점이 그대로 남는다.
         심판 폰 실시간 연결은 제미나이 숙제 — 이 화면 직접 입력만으로 채점한다. */
      var courtIdx = refSt.court - 1;
      var history = []; /* {court, blue, red, bluePen, redPen} */
      var rem = refSt.seconds;
      var running = false;
      var timer = null;
      var prep = createPrep();
      var guideOpen = false;
      /* 옛 전광판 전체 보기(10경기장 5×2)가 기본, 카드 누르면 한 경기장 상세 */
      var viewAll = true;

      var big = Core.openBigScreen({
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () { prep.cancel(); running = false; window.clearInterval(timer); }
      });

      function court() { return refSt.courts[courtIdx]; }

      var wrap = mk("div", "sbw-ref-wrap");
      /* 옛 전광판 배치 계승: 상단 라운드 타이머 바 (배치·기능만, 옛 규칙은 가져오지 않음) */
      var clockbar = mk("div", "sbw-ref-clockbar");
      var courtLbl = mk("span", "sbw-ref-court", "라운드 타이머");
      var clockEl = mk("span", "sbw-ref-clock", formatMMSS(rem));
      var startBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      startBtn.type = "button";
      var rstClockBtn = mk("button", "sb-btn", "초기화");
      rstClockBtn.type = "button";
      var numVoiceBtn = mk("button", "sb-btn", "");
      numVoiceBtn.type = "button";
      function syncNumVoice() {
        numVoiceBtn.textContent = refSt.numVoice === false ? "🔇 숫자 음성 꺼짐" : "🔊 숫자 음성 켜짐";
        numVoiceBtn.classList.toggle("is-active", refSt.numVoice !== false);
        numVoiceBtn.setAttribute("aria-pressed", String(refSt.numVoice !== false));
      }
      numVoiceBtn.addEventListener("click", function () {
        refSt.numVoice = refSt.numVoice === false;
        saveRef(); syncNumVoice();
      });
      var secInput = document.createElement("input");
      secInput.type = "number"; secInput.min = "1"; secInput.max = "999";
      secInput.className = "sbw-ref-sec-input";
      secInput.value = String(refSt.seconds);
      secInput.setAttribute("aria-label", "라운드 시간 초");
      var secApplyBtn = mk("button", "sb-btn", "적용");
      secApplyBtn.type = "button";
      secApplyBtn.addEventListener("click", function () {
        refSt.seconds = Math.round(clampNum(secInput.value, 1, 999, 90));
        secInput.value = String(refSt.seconds);
        rem = refSt.seconds;
        saveRef(); sync();
      });
      var secUnit = mk("span", "sbw-ref-sec-unit", "초");
      clockbar.append(courtLbl, clockEl, startBtn, rstClockBtn, numVoiceBtn, secInput, secUnit, secApplyBtn);
      syncNumVoice();

      /* 10경기장 한눈에: 점수가 보이는 버튼을 눌러 경기장 전환 */
      var courtStrip = mk("div", "sbw-ref-courts");
      courtStrip.setAttribute("aria-label", "경기장 선택 · 10경기장 점수");
      var courtBtns = refSt.courts.map(function (_c, i) {
        var b = mk("button", "sbw-ref-court-btn", "");
        b.type = "button";
        b.addEventListener("click", function () {
          if (courtIdx === i) return;
          courtIdx = i;
          refSt.court = i + 1;
          saveRef();
          sync();
        });
        courtStrip.appendChild(b);
        return b;
      });

      var viewBtn = mk("button", "sb-btn", "한 경기장 크게");
      viewBtn.type = "button";
      /* 옛 전광판 제목 바: 실시간 심판 전광판 + 접속/기준/초기화 버튼 */
      var titlebar = mk("div", "sbw-ref-titlebar");
      var titleLbl = mk("span", "sbw-ref-title", "실시간 심판 전광판");
      var wakeLbl = mk("span", "sbw-ref-wake", "화면 켜짐 유지 중");
      var joinBtn = mk("button", "sb-btn sb-btn-primary", "📱 심판 접속");
      joinBtn.type = "button";
      joinBtn.addEventListener("click", function () { Core.toast(HW_REF); });
      var rejoinBtn = mk("button", "sb-btn", "전체 심판 재접속");
      rejoinBtn.type = "button";
      rejoinBtn.addEventListener("click", function () { Core.toast(HW_REF); });
      var stdBtn = mk("button", "sb-btn", "득점 기준");
      stdBtn.type = "button";
      stdBtn.addEventListener("click", function () { Core.toast("주먹 몸통 1 · 발 몸통 2 · 발 머리 3 · 몸통 회전 4 · 머리 회전 6"); });
      var titleGuideBtn = mk("button", "sb-btn", "감점 사유 보기");
      titleGuideBtn.type = "button";
      var allResetBtn = mk("button", "sb-btn sb-btn-danger", "전체 심판 초기화");
      allResetBtn.type = "button";
      allResetBtn.addEventListener("click", function () {
        pushHistory();
        refSt.courts.forEach(function (cc) { cc.blue = 0; cc.red = 0; cc.bluePen = 0; cc.redPen = 0; });
        saveRef(); sync();
      });
      titlebar.append(titleLbl, wakeLbl, joinBtn, rejoinBtn, stdBtn, titleGuideBtn, allResetBtn, viewBtn);

      /* 옛 전체 보기: 라운드 타이머 상단 + 경기장별 청·홍 점수 카드 5×2 */
      var allGrid = mk("div", "sbw-ref-all");
      allGrid.setAttribute("aria-label", "10경기장 전체 보기");
      var allCards = refSt.courts.map(function (_c, i) {
        var card = mk("button", "sbw-ref-card");
        card.type = "button";
        var head = mk("div", "sbw-ref-card-head");
        var headName = mk("span", "sbw-ref-card-court", (i + 1) + "경기장");
        var waitPill = mk("span", "sbw-ref-wait", "대기 0/1");
        head.append(headName, waitPill);
        var body = mk("div", "sbw-ref-card-body");
        function half(cls, sideLbl) {
          var h = mk("div", "sbw-ref-half " + cls);
          var nm = mk("div", "sbw-ref-half-name", "");
          var sc = mk("div", "sbw-ref-half-score", "0");
          h.append(mk("div", "sbw-ref-half-side", sideLbl), nm, sc);
          return { box: h, nm: nm, sc: sc };
        }
        var blueHalf = half("is-blue", "청");
        var redHalf = half("is-red", "홍");
        body.append(blueHalf.box, redHalf.box);
        var foot = mk("div", "sbw-ref-card-foot", "▶ 선수·심판 설정");
        card.append(head, body, foot);
        card.addEventListener("click", function () {
          courtIdx = i;
          refSt.court = i + 1;
          saveRef();
          viewAll = false;
          sync();
        });
        allGrid.appendChild(card);
        return { card: card, blueHalf: blueHalf, redHalf: redHalf };
      });
      viewBtn.addEventListener("click", function () {
        viewAll = !viewAll;
        sync();
      });

      var boards = mk("div", "sbw-ref-boards");
      function pushHistory() {
        var c = court();
        history.push({ court: courtIdx, blue: c.blue, red: c.red, bluePen: c.bluePen, redPen: c.redPen });
        if (history.length > 100) history.shift();
      }
      /* 옛 득점 기준: 주먹 몸통 1 · 발 몸통 2 · 발 머리 3 · 몸통 회전 4 · 머리 회전 6 (+5 없음) */
      var POINTS = [[1, "+1 주먹"], [2, "+2 몸통"], [3, "+3 상단"], [4, "+4 몸통회전"], [6, "+6 머리회전"]];
      function makeSide(sideKey, cls) {
        var box = mk("div", "sbw-ref-side " + cls);
        var nm = mk("div", "sbw-ref-name", "");
        var sc = mk("div", "sbw-ref-score", "0");
        var pen = mk("div", "sbw-ref-pen", "감점 0");
        var pts = mk("div", "sbw-ref-pts");
        POINTS.forEach(function (p) {
          var b = mk("button", "sb-btn", p[1]);
          b.type = "button";
          b.addEventListener("click", function () {
            Core.audio.tick();
            pushHistory();
            court()[sideKey] += p[0];
            saveRef();
            sync();
          });
          pts.appendChild(b);
        });
        /* 감점 복원(옛 규칙): 반칙한 쪽을 짧게 누르면 상대 +1, 0.55초 길게 누르면 상대 +2 */
        var penBtn = mk("button", "sb-btn sb-btn-warn", "감점 (상대 +1 · 길게 +2)");
        penBtn.type = "button";
        var longTimer = null, longFired = false;
        function applyPenalty(ptsToOpp) {
          Core.audio.warnTick();
          pushHistory();
          var c = court();
          if (sideKey === "blue") { c.bluePen++; c.red += ptsToOpp; } else { c.redPen++; c.blue += ptsToOpp; }
          saveRef();
          sync();
        }
        penBtn.addEventListener("pointerdown", function () {
          longFired = false;
          window.clearTimeout(longTimer);
          longTimer = window.setTimeout(function () { longFired = true; applyPenalty(2); }, 550);
        });
        ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) {
          penBtn.addEventListener(ev, function () { window.clearTimeout(longTimer); });
        });
        penBtn.addEventListener("click", function (e) {
          window.clearTimeout(longTimer);
          if (longFired) { longFired = false; return; }
          applyPenalty(e && e.shiftKey ? 2 : 1);
        });
        pts.appendChild(penBtn);
        box.append(nm, sc, pen, pts);
        return { box: box, nm: nm, sc: sc, pen: pen, penBtn: penBtn };
      }

      var bSide = makeSide("blue", "is-blue");
      var rSide = makeSide("red", "is-red");
      boards.append(bSide.box, rSide.box);

      /* 감점 사유 안내 (옛 화면 감점 사유 보기) */
      var guide = mk("div", "sbw-penalty-guide");
      guide.hidden = true;
      guide.appendChild(mk("h3", "", "겨루기 감점 사유"));
      guide.appendChild(mk("p", "", "반칙한 선수의 점수를 빼지 않아요. 감점을 선언하면 기본은 상대에게 +1점, 길게 누르면 +2점이에요."));
      var guideGrid = mk("div", "sbw-penalty-grid");
      PENALTY_GUIDE.forEach(function (g) {
        var sec = mk("section", "");
        sec.appendChild(mk("h4", "", g[0]));
        var ul = mk("ul", "");
        g[1].forEach(function (reason) { ul.appendChild(mk("li", "", reason)); });
        sec.appendChild(ul);
        guideGrid.appendChild(sec);
      });
      guide.appendChild(guideGrid);

      wrap.append(clockbar, titlebar, allGrid, courtStrip, boards, guide);

      function sync() {
        var c = court();
        courtLbl.textContent = (courtIdx + 1) + "경기장 · " + c.round + "라운드";
        bSide.nm.textContent = c.blueName;
        rSide.nm.textContent = c.redName;
        bSide.sc.textContent = String(c.blue);
        rSide.sc.textContent = String(c.red);
        bSide.pen.textContent = "감점 " + c.bluePen;
        rSide.pen.textContent = "감점 " + c.redPen;
        bSide.penBtn.setAttribute("aria-label", c.blueName + " 감점, 짧게 누르면 상대 1점, 길게 누르면 상대 2점");
        rSide.penBtn.setAttribute("aria-label", c.redName + " 감점, 짧게 누르면 상대 1점, 길게 누르면 상대 2점");
        clockEl.textContent = formatMMSS(rem);
        allGrid.style.display = viewAll ? "grid" : "none";
        courtStrip.style.display = viewAll ? "none" : "grid";
        boards.style.display = viewAll ? "none" : "grid";
        viewBtn.textContent = viewAll ? "한 경기장 크게" : "10경기장 전체 보기";
        courtLbl.textContent = viewAll ? "라운드 타이머" : (courtIdx + 1) + "경기장 · " + c.round + "라운드";
        titlebar.style.display = viewAll ? "flex" : "none";
        allCards.forEach(function (ac, i) {
          var cc = refSt.courts[i];
          ac.blueHalf.nm.textContent = cc.blueName;
          ac.redHalf.nm.textContent = cc.redName;
          ac.blueHalf.sc.textContent = String(cc.blue);
          ac.redHalf.sc.textContent = String(cc.red);
          ac.card.classList.toggle("is-active", i === courtIdx);
          ac.card.setAttribute("aria-label", (i + 1) + "경기장 크게 보기, 청 " + cc.blueName + " " + cc.blue + "점, 홍 " + cc.redName + " " + cc.red + "점");
        });
        courtBtns.forEach(function (b, i) {
          var cc = refSt.courts[i];
          b.textContent = (i + 1) + "경기장 " + cc.blue + ":" + cc.red;
          b.classList.toggle("is-active", i === courtIdx);
          b.setAttribute("aria-pressed", String(i === courtIdx));
          b.setAttribute("aria-label", (i + 1) + "경기장 " + cc.blueName + " " + cc.blue + "점, " + cc.redName + " " + cc.red + "점");
        });
      }
      function stopClock(label) {
        running = false;
        phaseText = label === "계속" ? "일시정지" : "시작 대기";
        paintClock();
        window.clearInterval(timer);
        timer = null;
        startBtn.textContent = label;
        startBtn.className = "sb-btn sb-btn-primary";
      }
      function resetCourt() {
        var c = court();
        c.blue = 0; c.red = 0; c.bluePen = 0; c.redPen = 0;
        saveRef();
      }
      function resetAll() {
        prep.reset();
        stopClock("시작");
        resetCourt();
        history = history.filter(function (h) { return h.court !== courtIdx; });
        rem = refSt.seconds;
        sync();
      }

      startBtn.addEventListener("click", function () {
        if (running) { stopClock("계속"); return; }
        if (prep.gate(startBtn, function () { clockEl.textContent = "준비"; }, function () { startBtn.click(); })) return;
        if (rem <= 0) rem = refSt.seconds;
        running = true;
        startBtn.textContent = "일시정지";
        startBtn.className = "sb-btn sb-btn-danger";
        sync();
        window.clearInterval(timer);
        timer = window.setInterval(function () {
          rem--;
          sync();
          if (refSt.numVoice !== false && rem > 0 && (rem <= 10 || rem % 30 === 0)) Core.audio.speak(String(rem));
          if (rem <= 3 && rem > 0) Core.audio.warnTick();
          if (rem <= 0) {
            stopClock("시작");
            Core.audio.endChime(true);
            var c = court();
            vsResult(big, c.blueName, c.blue, c.redName, c.red,
              (courtIdx + 1) + "경기장 " + c.round + "라운드 · 감점 청 " + c.bluePen + " : 홍 " + c.redPen,
              function () { resetAll(); });
          }
        }, 1000);
      });
      rstClockBtn.addEventListener("click", function () {
        stopClock("시작");
        rem = refSt.seconds;
        sync();
      });

      var undoBtn = mk("button", "sb-btn", "↩ 되돌리기");
      undoBtn.type = "button";
      undoBtn.addEventListener("click", function () {
        if (!history.length) return;
        var prev = history.pop();
        var c = refSt.courts[prev.court];
        c.blue = prev.blue; c.red = prev.red; c.bluePen = prev.bluePen; c.redPen = prev.redPen;
        courtIdx = prev.court;
        refSt.court = courtIdx + 1;
        saveRef();
        sync();
      });
      var guideBtn = mk("button", "sb-btn", "감점 사유 보기");
      guideBtn.type = "button";
      guideBtn.setAttribute("aria-expanded", "false");
      guideBtn.addEventListener("click", function () {
        guideOpen = !guideOpen;
        guide.hidden = !guideOpen;
        wrap.classList.toggle("is-guide-open", guideOpen);
        guideBtn.textContent = guideOpen ? "감점 사유 숨기기" : "감점 사유 보기";
        guideBtn.setAttribute("aria-expanded", String(guideOpen));
      });
      var allRstBtn = mk("button", "sb-btn sb-btn-danger", "이 경기장 초기화");
      allRstBtn.type = "button";
      allRstBtn.addEventListener("click", function () { resetAll(); });

      titleGuideBtn.addEventListener("click", function () { guideBtn.click(); });
      big.stage.appendChild(wrap);
      big.foot.append(undoBtn, guideBtn, allRstBtn);
      sync();
    }

    function mountComboBig(onExit) {
      var seq = [];
      var autoRunning = false;
      var autoTimer = null;

      var big = Core.openBigScreen({
        isRunning: function () { return autoRunning; },
        onExit: onExit,
        onCleanup: function () { autoRunning = false; window.clearInterval(autoTimer); }
      });

      var wrap = mk("div", "sbw-combo-wrap");
      var head = mk("div", "sbw-combo-head");
      var totalEl = mk("div", "sbw-combo-total", "");
      var tierEl = mk("div", "sbw-combo-tier", "");
      head.append(totalEl, tierEl);
      var stack = mk("div", "sbw-combo-stack");
      wrap.append(head, stack);
      big.stage.appendChild(wrap);

      function paintHead() {
        totalEl.textContent = "🔥 " + comboSt.total + " COMBO";
        tierEl.textContent = comboTier(comboSt.total);
      }
      function paintEmpty() {
        stack.innerHTML = "";
        var hint = mk("div", "sbw-combo-empty",
          comboSt.autoOn ? "⚡ [3동작 콤보 뽑기]를 누르면 자동 넘기기가 시작돼요!" : "⚡ [3동작 콤보 뽑기]를 누르면 연속 발차기 미션이 등장해요!");
        stack.appendChild(hint);
        window.requestAnimationFrame(function () {
          Core.fitTextInBox(hint, stack, { min: 24, max: 64, singleLine: true, padX: 0.94, padY: 0.6 });
        });
      }
      /* 옛 뽑기: 항목에서 중복 허용 3동작, 누적 +3 */
      function rollCombo() {
        var list = comboSt.items.filter(Boolean);
        if (!list.length) return;
        var base = comboSt.total;
        seq = [0, 1, 2].map(function () { return list[Math.floor(Math.random() * list.length)]; });
        comboSt.total += seq.length;
        saveCombo();
        stack.innerHTML = "";
        seq.forEach(function (mv, i) {
          var card = mk("div", "sbw-combo-card");
          var txt = mk("div", "sbw-combo-text", mv);
          card.append(mk("div", "sbw-combo-num", String(base + i + 1)), txt);
          stack.appendChild(card);
          window.requestAnimationFrame(function () {
            Core.fitTextInBox(txt, card, { min: 32, max: 120, singleLine: true, padX: 0.72, padY: 0.8 });
          });
        });
        paintHead();
        Core.audio.fanfare();
      }
      /* 자동 넘김 표시는 이 함수 하나로만 정한다: 설정(comboSt.autoOn)과 실제 동작(autoRunning)이
         어긋나 보이지 않게 켜짐(뽑기 후 시작)/켜짐(N초)/꺼짐을 구분해 표시한다. */
      function syncAutoBtn() {
        if (autoRunning) {
          autoBtn.textContent = "자동 넘기기: 켜짐 (" + comboSt.autoSec + "초)";
          autoBtn.className = "sb-btn sb-btn-primary";
        } else if (comboSt.autoOn) {
          autoBtn.textContent = "자동 넘기기: 켜짐 (뽑기 후 시작)";
          autoBtn.className = "sb-btn sb-btn-primary";
        } else {
          autoBtn.textContent = "자동 넘기기: 꺼짐";
          autoBtn.className = "sb-btn";
        }
        autoBtn.setAttribute("aria-pressed", String(!!comboSt.autoOn));
      }
      function stopAuto() {
        autoRunning = false;
        window.clearInterval(autoTimer);
        autoTimer = null;
        syncAutoBtn();
      }
      function startAuto() {
        window.clearInterval(autoTimer);
        autoRunning = true;
        syncAutoBtn();
        autoTimer = window.setInterval(function () {
          if (document.hidden) return;
          rollCombo();
        }, comboSt.autoSec * 1000);
      }

      var drawBtn = mk("button", "sb-btn sb-btn-primary", "🦶 3동작 콤보 뽑기");
      drawBtn.type = "button";
      drawBtn.addEventListener("click", function () {
        rollCombo();
        if (comboSt.autoOn && !autoRunning) startAuto();
      });
      var autoBtn = mk("button", "sb-btn", "자동 넘기기: 꺼짐");
      autoBtn.type = "button";
      autoBtn.addEventListener("click", function () {
        if (autoRunning) { comboSt.autoOn = false; saveCombo(); stopAuto(); }
        else { comboSt.autoOn = true; saveCombo(); if (!seq.length) rollCombo(); startAuto(); }
      });
      var rstBtn = mk("button", "sb-btn sb-btn-danger", "초기화");
      rstBtn.type = "button";
      rstBtn.addEventListener("click", function () {
        /* 초기화해도 자동 넘김 설정은 유지한다 (표시만 실제 상태와 맞춘다) */
        stopAuto();
        seq = [];
        comboSt.total = 0;
        saveCombo();
        paintHead();
        paintEmpty();
        syncAutoBtn();
      });

      big.foot.append(drawBtn, autoBtn, rstBtn);
      /* 진입 즉시 자동 뽑기 금지: 빈 안내 상태로 시작한다 */
      paintHead();
      paintEmpty();
      syncAutoBtn();
    }

    function mountStrikeBig(onExit) {
      var tCount = strikeSt.teams;
      var unlimited = strikeSt.seconds <= 0;
      var rem = strikeSt.seconds;
      var elapsed = 0;
      var running = false;
      var timer = null;
      var prep = createPrep();
      /* 청·홍 홀짝 규칙(옛 규칙): 홀수 팀 = 청, 짝수 팀 = 홍 */
      var scores = [];
      for (var i = 0; i < tCount; i++) {
        scores.push({ id: i + 1, name: (i + 1) + "팀", side: (i + 1) % 2 === 1 ? "blue" : "red", count: 0, maxPower: 0, totalPower: 0, lastPower: 0 });
      }
      var modeTitle = strikeSt.mode === "count" ? "횟수 챌린지" : (strikeSt.mode === "power" ? "최고 파워전" : "청·홍 파워전");
      /* 최고 파워전·청·홍 파워전은 횟수 챌린지 레이아웃(상단 타이머 바 +
         10팀 카드 5×2, 큰 숫자, 하단 점수)에 텍스트만 바꿔 적용한다.
         횟수 챌린지 화면 자체는 그대로 둔다. */
      var powerLayout = strikeSt.mode !== "count";
      var phaseText = "시작 대기";

      var hudMode = mk("div", "sb-big-hud-pill", modeTitle);
      hudMode.style.color = "#38bdf8";
      function strikeClockText() {
        return unlimited ? "무제한 · 경과 시간 " + formatMMSS(elapsed) : "남은 시간 " + formatMMSS(rem);
      }
      var hudTime = mk("div", "sb-big-hud-pill", strikeClockText());
      var phaseEl = mk("span", "sbw-strike-phase", phaseText);
      var clockEl = mk("span", "sbw-strike-clock", formatMMSS(unlimited ? elapsed : rem));
      function paintClock() {
        hudTime.textContent = strikeClockText();
        phaseEl.textContent = phaseText;
        clockEl.textContent = formatMMSS(unlimited ? elapsed : rem);
      }

      var unsubPhone = null;
      var big = Core.openBigScreen({
        hasHud: !powerLayout,
        tight: powerLayout,
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () {
          prep.cancel(); running = false; window.clearInterval(timer);
          if (unsubPhone) unsubPhone();
          phoneSetRunning(false);
        }
      });

      var wrap = mk("div", "sbw-strike-wrap" + (powerLayout ? " is-power-layout" : ""));
      var grid = mk("div", "sbw-strike-grid");
      var cols = Math.min(5, tCount);
      grid.style.gridTemplateColumns = "repeat(" + cols + ", minmax(0, 1fr))";
      grid.style.gridTemplateRows = "repeat(" + Math.ceil(tCount / cols) + ", minmax(0, 1fr))";
      var topBar = null;
      if (powerLayout) {
        /* 상단 바: 상태 · 타이머 · 시작/초기화/참가자 초기화/순위 (+ 참가 QR) */
        topBar = mk("div", "sbw-strike-topbar");
        topBar.append(phaseEl, clockEl);
        wrap.append(topBar, grid);
        ensurePhone().then(function () { phoneSync({ teamCount: tCount }); }).catch(function () {});
      } else {
        var notice = makePhoneBar("📱 타격·파워 참가 QR", tCount);
        wrap.append(grid, notice);
      }

      /* 학생 폰 기록 반영: 횟수·최고·최근 파워는 서버 people에서 읽고,
         파워 합계만 킥 이벤트로 쌓는다 (옛 파워 대결 방식). */
      function syncScoresFromPhone() {
        var byTeam = {};
        phonePeople().forEach(function (p) { byTeam[p.team] = p; });
        scores.forEach(function (t) {
          var p = byTeam[t.id];
          t.connected = !!p;
          t.battery = p && typeof p.battery === "number" ? p.battery : null;
          t.batteryCharging = !!(p && p.batteryCharging);
          if (p) {
            t.count = Math.max(0, (p.hits || 0) - (t.baseHits || 0));
            t.maxPower = Math.max(t.maxPower, p.best || 0);
            t.lastPower = p.power || 0;
          }
        });
      }
      function paintGrid() {
        syncScoresFromPhone();
        grid.innerHTML = "";
        scores.forEach(function (t) {
          var isRed = strikeSt.mode === "vs" && t.side === "red";
          var card = mk("div", "sbw-strike-card" + (t.connected ? " is-connected" : " is-waiting") + (isRed ? " is-red" : ""));
          var mainVal = strikeSt.mode === "count" ? String(t.count) : String(t.maxPower);
          var ownSensor = teamSensor(t.id);
          var sub = t.connected
            ? "● 연결됨 · 최근 파워 " + t.lastPower + " · 최고 " + t.maxPower
              + (t.battery !== null && t.battery <= 20 && !t.batteryCharging ? " · 🪫 " + t.battery + "%" : "")
            : "QR 대기 중 · " + (ownSensor ? "개별 센서 " + sensorSummaryOf(ownSensor) : "전체 센서 적용");
          if (powerLayout) {
            card.classList.add("is-power");
            var head = mk("div", "sbw-strike-head");
            head.append(
              mk("span", "sbw-strike-name",
                (strikeSt.mode === "vs" ? (isRed ? "홍 " : "청 ") : "") + t.name + (t.connected ? "" : " 대기")),
              mk("span", "sbw-strike-status",
                t.connected
                  ? "● 연결" + (t.battery !== null && t.battery <= 20 && !t.batteryCharging ? " · 🪫 " + t.battery + "%" : "")
                  : "대기")
            );
            var valRow = mk("div", "sbw-strike-valrow");
            valRow.append(mk("span", "sbw-strike-val", mainVal), mk("span", "sbw-strike-unit", "점"));
            var foot = mk("div", "sbw-strike-sub");
            foot.append(
              mk("span", "", strikeSt.mode === "vs" ? "파워 합계 " : "최근 파워 "),
              mk("b", "", strikeSt.mode === "vs"
                ? t.totalPower.toLocaleString() + "점"
                : t.lastPower + " / 500점 · " + t.count + "회")
            );
            card.append(head, valRow, foot);
          } else {
            card.append(
              mk("div", "sbw-strike-name", (strikeSt.mode === "vs" ? (isRed ? "🔴 홍 " : "🔵 청 ") : "") + t.name),
              mk("div", "sbw-strike-val", mainVal),
              mk("div", "sbw-strike-sub", sub)
            );
          }
          grid.appendChild(card);
        });
      }
      unsubPhone = phoneSubscribe(function (evt) {
        if (evt && evt.type === "kick" && evt.person) {
          var t = scores[evt.person.team - 1];
          if (t && running) t.totalPower += Math.max(0, evt.person.power || 0);
        }
        if (evt && evt.type === "participants-reset") {
          scores.forEach(function (x) { x.baseHits = 0; x.count = 0; x.maxPower = 0; x.totalPower = 0; x.lastPower = 0; });
        }
        paintGrid();
        return true;
      });
      function stopClock(label) {
        running = false;
        window.clearInterval(timer);
        timer = null;
        startBtn.textContent = label;
        startBtn.className = "sb-btn sb-btn-primary";
        phoneSetRunning(false, tCount);
      }
      function resetAll() {
        prep.reset();
        stopClock("시작");
        rem = strikeSt.seconds;
        elapsed = 0;
        scores.forEach(function (t) { t.baseHits = 0; t.count = 0; t.maxPower = 0; t.totalPower = 0; t.lastPower = 0; });
        paintClock();
        paintGrid();
        /* 서버 기록도 비워 학생 폰 누적 횟수와 맞춘다 (연결은 유지) */
        phoneResetScores().then(paintGrid);
      }
      function finishStrike() {
        stopClock("시작");
        phaseText = "종료";
        paintClock();
        Core.audio.fanfare();
        if (strikeSt.mode === "vs") {
          /* 옛 청·홍 파워전: 팀 파워 합계 대결, 동점은 무승부.
             한쪽 팀이 아예 없으면(1팀 구조) 승리로 판정하지 않는다. */
          var bTeams = scores.filter(function (x) { return x.side === "blue"; });
          var rTeams = scores.filter(function (x) { return x.side === "red"; });
          var bSum = bTeams.reduce(function (a, b) { return a + b.totalPower; }, 0);
          var rSum = rTeams.reduce(function (a, b) { return a + b.totalPower; }, 0);
          if (!bTeams.length || !rTeams.length) {
            vsResult(big, "청팀 (홀수 팀)", bSum, "홍팀 (짝수 팀)", rSum,
              "청·홍 파워전은 최소 2팀이 필요해요 · 설정에서 팀 수를 늘려 주세요",
              function () { resetAll(); });
            return;
          }
          vsResult(big, "청팀 (홀수 팀)", bSum, "홍팀 (짝수 팀)", rSum,
            bSum === 0 && rSum === 0 ? "연결된 기록이 없어요 · 참가 QR로 학생 폰을 연결해 주세요" : "파워 합계 대결",
            function () { resetAll(); });
          return;
        }
        big.showResult({
          render: function (resMain) {
            var hasRecord = scores.some(function (t) { return strikeSt.mode === "count" ? t.count > 0 : t.maxPower > 0; });
            var box = mk("div", "sbw-rank-box");
            box.appendChild(mk("div", "sbw-rank-head", "🏆 최종 순위표 (" + modeTitle + ")"));
            if (!hasRecord) {
              box.appendChild(mk("div", "sbw-rank-empty", "측정된 기록이 없어요"));
              box.appendChild(hwNotice("참가 QR로 학생 폰을 연결한 뒤 시작을 눌러 주세요"));
            } else {
              var sorted = scores.slice().sort(function (a, b) {
                return strikeSt.mode === "count"
                  ? (b.count - a.count || b.maxPower - a.maxPower)
                  : (b.maxPower - a.maxPower || b.totalPower - a.totalPower || b.lastPower - a.lastPower);
              });
              var table = mk("table", "sbw-rank-table");
              var thead = mk("thead");
              var htr = mk("tr");
              (strikeSt.mode === "count" ? ["순위", "팀", "횟수", "최고 파워"] : ["순위", "팀", "최고 파워", "최근", "횟수", "합계", "등급"])
                .forEach(function (h) { htr.appendChild(mk("th", "", h)); });
              thead.appendChild(htr);
              var tbody = mk("tbody");
              var rank = 0;
              sorted.forEach(function (t, idx) {
                var key = strikeSt.mode === "count" ? t.count : t.maxPower;
                var prevKey = idx === 0 ? null : (strikeSt.mode === "count" ? sorted[idx - 1].count : sorted[idx - 1].maxPower);
                if (idx === 0 || prevKey !== key) rank = idx + 1;
                var medal = rank === 1 ? "👑" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : rank + "위";
                var tr = mk("tr", rank === 1 ? "is-first" : "");
                var cells = strikeSt.mode === "count"
                  ? [medal, t.name, t.count + "회", String(t.maxPower)]
                  : [medal, t.name, String(t.maxPower), String(t.lastPower), t.count + "회", t.totalPower.toLocaleString(), powerGrade(t.maxPower)];
                cells.forEach(function (c) { tr.appendChild(mk("td", "", c)); });
                tbody.appendChild(tr);
              });
              table.append(thead, tbody);
              box.appendChild(table);
            }
            resMain.appendChild(box);
          },
          onRetry: function () { resetAll(); }
        });
      }

      var startBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      startBtn.type = "button";
      var finishBtn = mk("button", "sb-btn sb-btn-success", powerLayout ? "순위" : "종료 · 결과");
      finishBtn.type = "button";
      var rstBtn = mk("button", "sb-btn", powerLayout ? "초기화" : "리셋");
      rstBtn.type = "button";
      var qrBtn = mk("button", "sb-btn", "참가 QR");
      qrBtn.type = "button";
      qrBtn.setAttribute("aria-haspopup", "dialog");
      qrBtn.addEventListener("click", function () { phoneShowQr("📱 타격·파워 참가 QR"); });
      var partBtn = mk("button", "sb-btn", "참가자 초기화");
      partBtn.type = "button";
      partBtn.addEventListener("click", function () { phoneResetParticipants("📱 타격·파워 참가 QR"); });
      startBtn.addEventListener("click", function () {
        if (running) { stopClock("계속"); return; }
        if (prep.gate(startBtn, function () { phaseText = "준비 중"; hudTime.textContent = "준비"; phaseEl.textContent = phaseText; }, function () { startBtn.click(); })) return;
        if (!unlimited && rem <= 0) rem = strikeSt.seconds;
        running = true;
        phaseText = "측정 중";
        phoneSetRunning(true, tCount);
        startBtn.textContent = "일시정지";
        startBtn.className = "sb-btn sb-btn-danger";
        paintClock();
        window.clearInterval(timer);
        timer = window.setInterval(function () {
          elapsed++;
          if (!unlimited) {
            rem--;
            if (rem <= 3 && rem > 0) Core.audio.warnTick();
          }
          paintClock();
          if (!unlimited && rem <= 0) finishStrike();
        }, 1000);
      });
      /* 무제한일 때 끝내는 길 (제한 시간이어도 중간 종료 가능) */
      finishBtn.addEventListener("click", function () { finishStrike(); });
      rstBtn.addEventListener("click", function () { resetAll(); });

      if (powerLayout) {
        topBar.append(startBtn, rstBtn, partBtn, qrBtn, finishBtn);
      } else {
        big.hud.append(hudMode, hudTime);
        big.foot.append(startBtn, finishBtn, rstBtn);
      }
      big.stage.appendChild(wrap);
      paintClock();
      paintGrid();
    }

    function mountBossBig(onExit) {
      var boss = curBoss();
      var maxHp = bossSt.hp;
      var hp = maxHp;
      var rem = bossSt.seconds;
      var running = false;
      var timer = null;
      var prep = createPrep();
      var totalHits = 0, blockedHits = 0, totalDamage = 0, bestShot = 0;
      var feed = [];

      var hudMode = mk("div", "sb-big-hud-pill",
        bossSt.mode === "power" ? "⚡ 파워 모드 · 방어막 " + bossSt.minPower + "+" : "⚔️ 일반 모드 (연타 협동)");
      hudMode.style.color = "#facc15";
      var hudTime = mk("div", "sb-big-hud-pill", "남은 시간 " + formatMMSS(rem));

      var unsubPhone = null;
      var big = Core.openBigScreen({
        hasHud: true,
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () {
          prep.cancel(); running = false; window.clearInterval(timer);
          if (unsubPhone) unsubPhone();
          phoneSetRunning(false);
        }
      });

      var wrap = mk("div", "sbw-boss-wrap");
      var hpWrap = mk("div", "sbw-boss-hp-wrap");
      var hpHead = mk("div", "sbw-boss-hp-head");
      var hpName = mk("span", "", boss.emoji + " " + boss.name + " (" + boss.tier + ")");
      var hpNum = mk("span", "", "");
      hpNum.style.color = "#facc15";
      hpHead.append(hpName, hpNum);
      var track = mk("div", "sbw-boss-hp-track");
      var fill = mk("div", "sbw-boss-hp-fill");
      track.appendChild(fill);
      var phaseEl = mk("div", "sbw-boss-phase", "");
      hpWrap.append(hpHead, track, phaseEl);

      var mid = mk("div", "sbw-boss-mid");
      var avatar = mk("div", "sbw-boss-avatar");
      var img = mk("img", "sbw-boss-img");
      img.src = boss.sprite;
      img.alt = boss.name;
      img.addEventListener("error", function () {
        img.remove();
        avatar.appendChild(mk("div", "sbw-boss-emoji", boss.emoji));
      });
      avatar.appendChild(img);
      var side = mk("div", "sbw-boss-side");
      var descEl = mk("div", "sbw-boss-desc",
        boss.desc + (bossSt.mode === "power"
          ? " 약한 발차기는 튕겨낸다! 파워 " + bossSt.minPower + " 이상 강타로 방어막을 깨뜨려라! (260+ 1.5배 · 350+ 2.2배 필살기)"
          : " 제한 시간 안에 모두 힘을 합쳐 보스 HP를 0으로 만들자!"));
      var statsEl = mk("div", "sbw-boss-stats", "");
      var quickRow = mk("div", "sbw-boss-quick");
      quickRow.appendChild(mk("span", "sbw-set-label", "수동 타격 빠른 버튼"));
      var logEl = mk("div", "sbw-boss-log");
      side.append(descEl, statsEl, quickRow, logEl);
      mid.append(avatar, side);

      var notice = makePhoneBar("📱 보스 격파 참가 QR", 10);
      wrap.append(hpWrap, mid, notice);
      /* 학생 폰 타격이 그대로 보스 데미지가 된다 */
      unsubPhone = phoneSubscribe(function (evt) {
        if (evt && evt.type === "kick" && evt.person && running) {
          applyPower(evt.person.power, evt.person.team + "팀");
        }
        return true;
      });

      function phaseText() {
        var pct = maxHp > 0 ? (hp / maxHp) * 100 : 0;
        if (hp <= 0) return "🏆 보스 격파 대성공!!";
        if (pct <= 20) return "🔴 빈사 상태! 최후의 일격!";
        if (pct <= 50) return "🟠 보스 분노 모드! 전력 질주!";
        if (pct <= 75) return "🩹 상처 입은 보스! 계속 공격!";
        return bossSt.mode === "power" ? "🛡️ 파워 방어막 (" + bossSt.minPower + "+ 관통 · 260+ 1.5배 · 350+ 2.2배 필살기)" : "🟢 협동 공격 개시!";
      }
      function syncBoss() {
        var pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
        fill.style.width = pct.toFixed(1) + "%";
        hpNum.textContent = Math.max(0, hp).toLocaleString() + " / " + maxHp.toLocaleString() + " HP (" + Math.ceil(pct) + "%)";
        hudTime.textContent = "남은 시간 " + formatMMSS(rem);
        phaseEl.textContent = phaseText();
        statsEl.textContent = (bossSt.mode === "power"
          ? "강타 " + totalHits + "회 · 막힘 " + blockedHits + "회"
          : "타격 " + totalHits + "회") + " · 총 데미지 " + totalDamage.toLocaleString()
          + (bestShot > 0 ? " · 👑 최고 일격 " + bestShot : "");
        logEl.innerHTML = "";
        if (!feed.length) {
          logEl.appendChild(mk("div", "sbw-boss-log-empty",
            bossSt.mode === "power" ? "파워 " + bossSt.minPower + " 이상 강타로 방어막을 뚫어 보세요!" : "타격하면 데미지 로그가 여기에 떠요!"));
        } else {
          feed.forEach(function (f) {
            logEl.appendChild(mk("div", "sbw-boss-log-item" + (f.cls ? " " + f.cls : ""), f.text));
          });
        }
      }
      function pushFeed(text, cls) {
        feed.unshift({ text: text, cls: cls || "" });
        if (feed.length > 20) feed.length = 20;
      }
      function stopClock(label) {
        running = false;
        window.clearInterval(timer);
        timer = null;
        startBtn.textContent = label;
        startBtn.className = "sb-btn sb-btn-primary";
        phoneSetRunning(false, 10);
      }
      function resetAll() {
        prep.reset();
        stopClock("시작");
        hp = maxHp;
        rem = bossSt.seconds;
        totalHits = 0; blockedHits = 0; totalDamage = 0; bestShot = 0; feed = [];
        syncBoss();
      }
      function finishVictory() {
        stopClock("시작");
        Core.audio.fanfare();
        syncBoss();
        big.showResult({
          sub: boss.name + " 클리어! · 타격 " + totalHits + "회 · 총 데미지 " + totalDamage.toLocaleString(),
          title: "보스 격파 성공!",
          singleLine: true,
          onRetry: function () { resetAll(); }
        });
      }
      function finishDefeat() {
        stopClock("시작");
        Core.audio.endChime(true);
        syncBoss();
        big.showResult({
          sub: "남은 HP " + hp.toLocaleString() + " · 타격 " + totalHits + "회 · 총 데미지 " + totalDamage.toLocaleString()
            + (bossSt.mode === "power" ? " · 튕겨냄 " + blockedHits + "회" : ""),
          title: "😈 " + boss.name + " 승리!",
          singleLine: true,
          onRetry: function () { resetAll(); }
        });
      }
      /* 피격 반응: 옛 화면처럼 데미지 숫자가 떠오르고 보스가 흔들린다 (막힘은 다른 색) */
      function bossHitFx(text, variant) {
        var floatEl = mk("div", "sbw-boss-float" + (variant ? " is-" + variant : ""), text);
        floatEl.style.left = (30 + Math.random() * 40) + "%";
        floatEl.style.top = (18 + Math.random() * 26) + "%";
        avatar.appendChild(floatEl);
        window.setTimeout(function () { floatEl.remove(); }, 900);
        avatar.classList.remove("is-hit", "is-blocked");
        void avatar.offsetWidth;
        avatar.classList.add(variant === "blocked" ? "is-blocked" : "is-hit");
        window.setTimeout(function () { avatar.classList.remove("is-hit", "is-blocked"); }, 450);
      }
      /* 옛 데미지 규칙: 일반 = max(40, 파워×0.65), 데미지 180+ 크리티컬.
         파워 모드 = 방어막 미만 튕겨냄, 260+ 1.5배 크리티컬, 350+ 2.2배 필살기 */
      function applyPower(power, actor) {
        if (!running) { pushFeed("시작을 먼저 눌러 주세요", "is-blocked"); syncBoss(); return; }
        /* 파워 최대값 제한: 입력이 커도 BOSS_POWER_MAX까지만 적용한다 */
        var p = Math.min(BOSS_POWER_MAX, Math.max(0, Math.round(Number(power) || 0)));
        if (p <= 0) return;
        if (bossSt.mode === "power" && p < bossSt.minPower) {
          blockedHits++;
          pushFeed("🛡️ 튕겨냄! (" + (actor ? actor + " · " : "") + "파워 " + p + " < " + bossSt.minPower + ")", "is-blocked");
          Core.audio.warnTick();
          bossHitFx("🛡️ 막힘! (" + p + ")", "blocked");
          syncBoss();
          return;
        }
        var dmg, label, cls = "";
        if (bossSt.mode === "power" && p >= 350) { dmg = Math.round(p * 2.2); label = "🐉 필살기!! (파워 " + p + ")"; cls = "is-super"; }
        else if (bossSt.mode === "power" && p >= 260) { dmg = Math.round(p * 1.5); label = "💥 강타 크리티컬! (파워 " + p + ")"; cls = "is-crit"; }
        else if (bossSt.mode === "power") { dmg = p; label = "⚡ 방어막 관통! (파워 " + p + ")"; }
        else {
          dmg = Math.max(40, Math.round(p * 0.65));
          label = dmg >= 180 ? "💥 크리티컬! (파워 " + p + ")" : "타격! (파워 " + p + ")";
          if (dmg >= 180) cls = "is-crit";
        }
        dmg = Math.max(15, dmg);
        hp = Math.max(0, hp - dmg);
        totalHits++;
        totalDamage += dmg;
        if (p > bestShot) bestShot = p;
        pushFeed((actor ? actor + " " : "") + label + " -" + dmg.toLocaleString(), cls);
        Core.audio.hit();
        bossHitFx((cls === "is-super" ? "🐉 필살기 -" : cls === "is-crit" ? "💥 -" : "-") + dmg.toLocaleString(),
          cls === "is-super" ? "super" : cls === "is-crit" ? "crit" : "");
        syncBoss();
        if (hp <= 0) finishVictory();
      }

      var startBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      startBtn.type = "button";
      var powerIn = mk("input", "sbe-input sbw-num-input");
      powerIn.type = "number";
      powerIn.min = "1";
      powerIn.max = String(BOSS_POWER_MAX);
      powerIn.placeholder = "파워 입력 (최대 " + BOSS_POWER_MAX + ")";
      powerIn.setAttribute("aria-label", "수동 파워 입력");
      var hitBtn = mk("button", "sb-btn sb-btn-danger", "💥 타격 적용");
      hitBtn.type = "button";
      var rstBtn = mk("button", "sb-btn", "리셋");
      rstBtn.type = "button";

      startBtn.addEventListener("click", function () {
        if (running) { stopClock("계속"); return; }
        if (prep.gate(startBtn, function () { hudTime.textContent = "준비"; }, function () { startBtn.click(); })) return;
        if (rem <= 0 || hp <= 0) { resetAll(); prep.markStarted(); }
        running = true;
        phoneSetRunning(true, 10);
        startBtn.textContent = "일시정지";
        startBtn.className = "sb-btn sb-btn-danger";
        window.clearInterval(timer);
        timer = window.setInterval(function () {
          rem--;
          syncBoss();
          if (rem <= 3 && rem > 0) Core.audio.warnTick();
          if (rem <= 0) finishDefeat();
        }, 1000);
      });
      hitBtn.addEventListener("click", function () { applyPower(powerIn.value); });
      /* 수동 타격 빠른 버튼: 옛 수동 타격(+150)/수동 파워 킥을 값 보이는 버튼으로.
         무작위 가짜 파워 없이 눌린 파워 그대로 적용한다. */
      (bossSt.mode === "power" ? [100, 180, 260, 350] : [100, 150, 200, 260]).forEach(function (pw) {
        var qb = mk("button", "sb-btn sb-btn-danger sbw-boss-quick-btn", "💥 파워 " + pw);
        qb.type = "button";
        qb.setAttribute("aria-label", "수동 타격 파워 " + pw + " 적용");
        qb.addEventListener("click", function () { applyPower(pw); });
        quickRow.appendChild(qb);
      });
      powerIn.addEventListener("keydown", function (e) { if (e.key === "Enter") applyPower(powerIn.value); });
      rstBtn.addEventListener("click", function () { resetAll(); });

      big.hud.append(hudMode, hudTime);
      big.stage.appendChild(wrap);
      big.foot.append(startBtn, powerIn, hitBtn, rstBtn);
      syncBoss();
    }

    function mountRelayBig(onExit) {
      var bCnt = 0, rCnt = 0;
      var unlimited = relaySt.seconds <= 0;
      /* 결승 기록 0.1초 단위: 시작 시각 기준으로 재고 일시정지 구간은 빼 준다 */
      var elapsedMs = 0;
      var startedAt = 0;
      var running = false;
      var timer = null;
      var finished = false;
      var lastWarnSec = -1;
      var prep = createPrep();

      var unsubPhone = null;
      var big = Core.openBigScreen({
        hasHud: true,
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () {
          prep.cancel(); running = false; window.clearInterval(timer);
          if (unsubPhone) unsubPhone();
          phoneSetRunning(false);
        }
      });

      function nowElapsedMs() {
        return elapsedMs + (running && startedAt ? Date.now() - startedAt : 0);
      }
      function remainSec() {
        return Math.max(0, Math.ceil(relaySt.seconds - nowElapsedMs() / 1000));
      }
      function clockText() {
        return "목표 " + relaySt.target + "회 · " + (unlimited
          ? "경과 시간 " + (nowElapsedMs() / 1000).toFixed(1) + "초"
          : "남은 시간 " + formatMMSS(remainSec()));
      }
      var hudTime = mk("div", "sb-big-hud-pill", clockText());
      var wrap = mk("div", "sbw-relay-wrap");
      var boards = mk("div", "sbw-ref-boards");

      function makeRelaySide(cls, title, side) {
        var box = mk("div", "sbw-ref-side " + cls);
        var lead = mk("div", "sbw-relay-lead", "👑 선두!");
        lead.hidden = true;
        var sc = mk("div", "sbw-ref-score", "0");
        var btnRow = mk("div", "sbw-relay-btns");
        var plusBtn = mk("button", "sb-btn " + (side === "blue" ? "sb-btn-primary" : "sb-btn-danger"),
          (side === "blue" ? "청팀" : "홍팀") + " +1");
        plusBtn.type = "button";
        var minusBtn = mk("button", "sb-btn", "−1 정정");
        minusBtn.type = "button";
        minusBtn.setAttribute("aria-label", title + " 1회 정정");
        plusBtn.addEventListener("click", function () { advance(side); });
        minusBtn.addEventListener("click", function () { correct(side); });
        btnRow.append(plusBtn, minusBtn);
        box.append(mk("div", "sbw-ref-name", title), lead, sc,
          mk("div", "sbw-ref-pen", "/ " + relaySt.target + "회"), btnRow);
        return { box: box, lead: lead, sc: sc, minusBtn: minusBtn };
      }
      var bSide = makeRelaySide("is-blue", "🔵 청팀 릴레이 (홀수 팀)", "blue");
      var rSide = makeRelaySide("is-red", "🔴 홍팀 릴레이 (짝수 팀)", "red");
      boards.append(bSide.box, rSide.box);
      var notice = makePhoneBar("📱 릴레이 참가 QR (홀수 팀 청 · 짝수 팀 홍)", 10);
      wrap.append(boards, notice);
      /* QR 팀배정: 홀수 팀은 청, 짝수 팀은 홍으로 한 칸씩 전진한다 */
      unsubPhone = phoneSubscribe(function (evt) {
        if (evt && evt.type === "kick" && evt.person && running && !finished) {
          advance((Number(evt.person.team) || 1) % 2 === 1 ? "blue" : "red");
        }
        return true;
      });

      function sync() {
        bSide.sc.textContent = String(bCnt);
        rSide.sc.textContent = String(rCnt);
        /* 선두 표시: 앞선 쪽에만 왕관, 동점이면 둘 다 숨긴다 */
        bSide.lead.hidden = !(bCnt > rCnt);
        rSide.lead.hidden = !(rCnt > bCnt);
        bSide.box.classList.toggle("is-leading", bCnt > rCnt);
        rSide.box.classList.toggle("is-leading", rCnt > bCnt);
        bSide.minusBtn.disabled = bCnt <= 0 || finished;
        rSide.minusBtn.disabled = rCnt <= 0 || finished;
        hudTime.textContent = clockText();
      }
      function stopClock(label) {
        if (running) elapsedMs = nowElapsedMs();
        running = false;
        startedAt = 0;
        window.clearInterval(timer);
        timer = null;
        startBtn.textContent = label;
        startBtn.className = "sb-btn sb-btn-primary";
        phoneSetRunning(false, 10);
      }
      function resetAll() {
        prep.reset();
        stopClock("시작");
        bCnt = 0; rCnt = 0; elapsedMs = 0; finished = false; lastWarnSec = -1;
        sync();
      }
      /* 동점 처리(옛 규칙): 시간 종료 시 동점이면 무승부, 목표 도달이 먼저면 그 팀 우승 */
      function finishRelay(reason) {
        finished = true;
        stopClock("시작");
        sync();
        Core.audio.fanfare();
        var sub = reason === "goal"
          ? "결승선 통과 · 달성 기록 " + (elapsedMs / 1000).toFixed(1) + "초"
          : "제한 시간 " + relaySt.seconds + "초 종료" + (bCnt === rCnt ? " · 동점 무승부" : " · 판정승");
        vsResult(big, "청팀", bCnt, "홍팀", rCnt, sub, function () { resetAll(); });
      }
      function advance(side) {
        if (!running || finished) return;
        if (side === "blue") bCnt = Math.min(relaySt.target, bCnt + 1);
        else rCnt = Math.min(relaySt.target, rCnt + 1);
        Core.audio.hit();
        sync();
        if (bCnt >= relaySt.target || rCnt >= relaySt.target) finishRelay("goal");
      }
      /* -1 정정: 잘못 누른 횟수를 되돌린다 (0 아래로는 안 내려간다) */
      function correct(side) {
        if (finished) return;
        if (side === "blue") { if (bCnt <= 0) return; bCnt--; }
        else { if (rCnt <= 0) return; rCnt--; }
        sync();
      }

      var startBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      startBtn.type = "button";
      var rstBtn = mk("button", "sb-btn", "초기화");
      rstBtn.type = "button";
      startBtn.addEventListener("click", function () {
        if (running) { stopClock("계속"); sync(); return; }
        if (prep.gate(startBtn, function () { hudTime.textContent = "준비"; }, function () { startBtn.click(); })) return;
        if (finished || (!unlimited && remainSec() <= 0)) { resetAll(); prep.markStarted(); }
        running = true;
        phoneSetRunning(true, 10);
        startedAt = Date.now();
        startBtn.textContent = "일시정지";
        startBtn.className = "sb-btn sb-btn-danger";
        sync();
        window.clearInterval(timer);
        timer = window.setInterval(function () {
          if (!unlimited) {
            var rem = remainSec();
            if (rem <= 3 && rem > 0 && rem !== lastWarnSec) { lastWarnSec = rem; Core.audio.warnTick(); }
            sync();
            if (nowElapsedMs() >= relaySt.seconds * 1000) finishRelay("timeout");
          } else {
            sync();
          }
        }, 100);
      });
      rstBtn.addEventListener("click", function () { resetAll(); });

      big.hud.appendChild(hudTime);
      big.stage.appendChild(wrap);
      big.foot.append(startBtn, rstBtn);
      sync();
    }

    function mountKickCountBig(onExit) {
      var cfg = cloneKickCfg(kickSt);
      var index = 0, count = 0, status = "idle"; // idle|preparing|running|resting|paused|finished
      /* 실제 수행 횟수만 쌓는다: 건너뛴 종목의 남은 목표는 총횟수에 넣지 않는다 */
      var performedTotal = 0, skippedCount = 0, currentCounted = false;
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
        if (restLeft <= 0) { index++; count = 0; currentCounted = false; status = "running"; deadline = performance.now(); beat(); }
        else { paint(); timer = window.setTimeout(restTick, Math.min(100, Math.max(10, deadline - performance.now()))); }
      }
      function completeStep() {
        stopTimers();
        performedTotal += count;
        currentCounted = true;
        Core.audio.endChime(false);
        if (index + 1 < cfg.items.length) {
          if (cfg.restSec > 0) { status = "resting"; deadline = performance.now() + cfg.restSec * 1000; restTick(); }
          else { index++; count = 0; currentCounted = false; status = "running"; deadline = performance.now() + cfg.intervalSec * 1000; paint(); schedule(); }
        } else {
          status = "finished";
          paint();
          big.showResult({ title: "목표 달성!",
            sub: "총 " + performedTotal + "회 완료" + (skippedCount ? " (건너뛴 종목 " + skippedCount + "개 제외)" : ""),
            singleLine: true, onRetry: function () { resetAll(); } });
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
      function beginAfterPrep(token) {
        if (status !== "preparing" || token !== prepToken) return;
        status = "running";
        deadline = performance.now();
        Core.audio.whistleLong();
        beat();
      }
      function start() {
        stopTimers();
        var resuming = status === "paused" && remainingMs != null;
        if (status === "finished") { index = 0; count = 0; performedTotal = 0; skippedCount = 0; currentCounted = false; }
        if (resuming) {
          status = pausedPhase || "running";
          deadline = performance.now() + remainingMs;
          paint();
          if (status === "preparing") {
            /* 준비 중 일시정지했으면 준비 단계를 마저 거친 뒤 시작한다 (준비 건너뛰기 금지) */
            var resumeToken = prepToken;
            timer = window.setTimeout(function () { beginAfterPrep(resumeToken); }, Math.max(0, remainingMs));
          } else if (status === "resting") restTick();
          else schedule();
          return;
        }
        status = "preparing";
        deadline = performance.now() + 2000;
        paint();
        var token = prepToken;
        timer = window.setTimeout(function () { beginAfterPrep(token); }, 2000);
      }
      function pause() {
        if (status === "running" || status === "resting" || status === "preparing") {
          /* 준비 중 일시정지: 남은 준비 시간을 보관해 재개 때 준비를 유지한다 */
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
        performedTotal = 0; skippedCount = 0; currentCounted = false;
        paint();
      }
      toggleBtn.addEventListener("click", function () {
        if (status === "running" || status === "resting" || status === "preparing") pause();
        else start();
      });
      skipBtn.addEventListener("click", function () {
        if (index + 1 >= cfg.items.length) return;
        var wasRunning = status === "running" || status === "resting";
        stopTimers();
        /* 건너뛰기: 지금까지 한 횟수만 총횟수에 넣고 남은 목표는 제외한다 */
        if (!currentCounted) performedTotal += count;
        skippedCount++;
        index++; count = 0; currentCounted = false;
        if (wasRunning) { status = "running"; deadline = performance.now() + cfg.intervalSec * 1000; schedule(); }
        else if (status !== "idle") { status = "paused"; pausedPhase = "running"; remainingMs = cfg.intervalSec * 1000; }
        paint();
      });
      resetBtn.addEventListener("click", function () { resetAll(); });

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
          b.addEventListener("click", function () { activeSub = p[0]; rerender(); });
          subRow.appendChild(b);
        });
        subCard.appendChild(subRow);
        host.appendChild(subCard);

        var c = mk("div", "sb-setting-card");
        if (activeSub === "referee") {
          c.appendChild(mk("h3", "sb-setting-card-title", "경기장 · 라운드 시간 · 선수명 (10경기장 동시 채점)"));
          var rc = setRow("경기장");
          [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].forEach(function (n) {
            var cc = refSt.courts[n - 1];
            rc.appendChild(chip(n + "경기장 " + cc.blue + ":" + cc.red, refSt.court === n, function () {
              refSt.court = n; saveRef(); rerender();
            }));
          });
          var curCourt = refSt.courts[refSt.court - 1];
          var r1 = setRow("라운드 시간");
          [30, 60, 90, 120].forEach(function (sec) {
            r1.appendChild(chip(sec + "초", refSt.seconds === sec, function () {
              refSt.seconds = sec; saveRef(); rerender();
            }));
          });
          r1.append(numDirect(refSt.seconds, 1, 999, "라운드 시간 직접 입력 (초)", function (v) {
            refSt.seconds = v; saveRef(); rerender();
          }), mk("span", "sbw-set-label", "초 직접 입력"));
          var rRound = setRow(refSt.court + "경기장 라운드");
          [1, 2, 3].forEach(function (r) {
            rRound.appendChild(chip(r + "라운드", curCourt.round === r, function () {
              curCourt.round = r; saveRef(); rerender();
            }));
          });
          rRound.append(numDirect(curCourt.round, 1, 99, "라운드 직접 입력", function (v) {
            curCourt.round = v; saveRef(); rerender();
          }), mk("span", "sbw-set-label", "라운드 직접 입력"));
          var r2 = setRow(refSt.court + "경기장 선수명");
          var bIn = mk("input", "sbe-input"); bIn.value = curCourt.blueName; bIn.placeholder = "청색 선수 이름"; bIn.maxLength = 24;
          bIn.setAttribute("aria-label", refSt.court + "경기장 청색 선수");
          bIn.addEventListener("input", function () { curCourt.blueName = bIn.value.slice(0, 24); saveRef(); });
          bIn.addEventListener("change", function () {
            if (!bIn.value.trim()) { curCourt.blueName = refSt.court + "경기장 청색"; bIn.value = curCourt.blueName; saveRef(); }
          });
          var rIn = mk("input", "sbe-input"); rIn.value = curCourt.redName; rIn.placeholder = "홍색 선수 이름"; rIn.maxLength = 24;
          rIn.setAttribute("aria-label", refSt.court + "경기장 홍색 선수");
          rIn.addEventListener("input", function () { curCourt.redName = rIn.value.slice(0, 24); saveRef(); });
          rIn.addEventListener("change", function () {
            if (!rIn.value.trim()) { curCourt.redName = refSt.court + "경기장 홍색"; rIn.value = curCourt.redName; saveRef(); }
          });
          r2.append(bIn, rIn);
          var guideBox = mk("div", "sbw-penalty-guide is-setting");
          guideBox.appendChild(mk("h3", "", "겨루기 감점 사유"));
          guideBox.appendChild(mk("p", "", "반칙한 선수의 점수를 빼지 않아요. 감점을 선언하면 기본은 상대에게 +1점, 길게 누르면 +2점이에요."));
          var gGrid = mk("div", "sbw-penalty-grid");
          PENALTY_GUIDE.forEach(function (g) {
            var sec = mk("section", "");
            sec.appendChild(mk("h4", "", g[0]));
            var ul = mk("ul", "");
            g[1].forEach(function (reason) { ul.appendChild(mk("li", "", reason)); });
            sec.appendChild(ul);
            gGrid.appendChild(sec);
          });
          guideBox.appendChild(gGrid);
          c.append(rc, r1, rRound, r2, guideBox,
            hwNotice(HW_REF + " · 득점 +1/+2/+3/+4/+6, 감점은 짧게 상대 +1 · 길게 상대 +2 · 큰화면에서 10경기장을 오가며 채점해요"));
        } else if (activeSub === "kickcount") {
          c.appendChild(mk("h3", "sb-setting-card-title", "발차기 카운트 프리셋 · 신호 간격 · 종목"));
          var kp = mk("div", "sbe-btn-group sbw-preset-group");
          var anyCurrent = false;
          loadKickPresets().forEach(function (pr) {
            var isUser = KICK_BUILTIN.every(function (b) { return b.id !== pr.id; });
            var isCurrent = isCurrentKickPreset(pr);
            if (isCurrent) anyCurrent = true;
            var wrapP = mk("span", "sbw-preset-chip");
            var b = mk("button", "sb-btn sbe-chip-btn" + (isCurrent ? " is-active" : ""),
              pr.name + (isCurrent ? " · 현재" : ""));
            b.type = "button";
            b.setAttribute("aria-pressed", String(isCurrent));
            b.addEventListener("click", function () {
              kickSt = cloneKickCfg(pr.cfg);
              kickPresetRenameId = null;
              saveKickCfg();
              rerender();
            });
            wrapP.appendChild(b);
            if (isUser) {
              var renBtn = mk("button", "sb-btn sbe-chip-btn sbw-preset-mini", "이름 변경");
              renBtn.type = "button";
              renBtn.setAttribute("aria-label", pr.name + " 프리셋 이름 변경");
              renBtn.addEventListener("click", function () {
                kickPresetRenameId = kickPresetRenameId === pr.id ? null : pr.id;
                rerender();
              });
              var delPBtn = mk("button", "sb-btn sbe-chip-btn sb-btn-danger sbw-preset-mini", "삭제");
              delPBtn.type = "button";
              delPBtn.setAttribute("aria-label", pr.name + " 프리셋 삭제");
              delPBtn.addEventListener("click", function () {
                saveKickPresets(loadUserKickPresets().filter(function (x) { return x.id !== pr.id; }));
                if (kickPresetRenameId === pr.id) kickPresetRenameId = null;
                rerender();
              });
              wrapP.append(renBtn, delPBtn);
            }
            kp.appendChild(wrapP);
          });
          c.appendChild(kp);
          if (!anyCurrent) {
            c.appendChild(mk("p", "sbe-hint", "현재 설정은 저장된 프리셋과 달라요. 프리셋을 누르면 그 설정으로 바뀌어요."));
          }
          if (kickPresetRenameId) {
            var targetPreset = loadUserKickPresets().filter(function (x) { return x.id === kickPresetRenameId; })[0];
            if (targetPreset) {
              var renRow = setRow("프리셋 이름 변경");
              var renIn = mk("input", "sbe-input");
              renIn.value = targetPreset.name;
              renIn.maxLength = 24;
              renIn.placeholder = "새 프리셋 이름";
              renIn.setAttribute("aria-label", "새 프리셋 이름");
              var renSave = mk("button", "sb-btn sbe-chip-btn sb-btn-primary", "이름 저장");
              renSave.type = "button";
              renSave.addEventListener("click", function () {
                var nm = renIn.value.trim().slice(0, 24);
                if (!nm) { Core.toast("프리셋 이름을 입력해 주세요."); return; }
                saveKickPresets(loadUserKickPresets().map(function (x) {
                  return x.id === targetPreset.id ? { id: x.id, name: nm, cfg: cloneKickCfg(x.cfg) } : x;
                }));
                kickPresetRenameId = null;
                rerender();
              });
              renRow.append(renIn, renSave);
              c.appendChild(renRow);
            } else {
              kickPresetRenameId = null;
            }
          }
          var saveRow = setRow("새 프리셋");
          var presetNameIn = mk("input", "sbe-input");
          presetNameIn.maxLength = 24;
          presetNameIn.placeholder = "프리셋 이름 (예: 목요 4시부 발차기)";
          presetNameIn.setAttribute("aria-label", "새 프리셋 이름");
          var savePresetBtn = mk("button", "sb-btn sbe-chip-btn", "현재 설정 프리셋 저장");
          savePresetBtn.type = "button";
          savePresetBtn.addEventListener("click", function () {
            var name = presetNameIn.value.trim().slice(0, 24)
              || ("내 프리셋 " + new Date().toLocaleDateString("ko-KR"));
            var arr = loadUserKickPresets().filter(function (x) { return x.name !== name; });
            arr.push({ id: "user-" + Date.now(), name: name, cfg: cloneKickCfg(kickSt) });
            saveKickPresets(arr);
            rerender();
          });
          saveRow.append(presetNameIn, savePresetBtn);
          c.appendChild(saveRow);

          var ki = mk("div", "sbe-btn-group");
          ki.appendChild(mk("span", "sbe-timer-unit", "신호 간격"));
          [1, 1.5, 2, 2.5, 3].forEach(function (sec) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (kickSt.intervalSec === sec ? " is-active" : ""), sec + "초");
            b.type = "button";
            b.addEventListener("click", function () { kickSt.intervalSec = sec; saveKickCfg(); rerender(); });
            ki.appendChild(b);
          });
          ki.appendChild(mk("span", "sbe-timer-unit", "종목 사이 휴식"));
          [0, 3, 5, 10].forEach(function (sec) {
            var b = mk("button", "sb-btn sbe-chip-btn" + (kickSt.restSec === sec ? " is-active" : ""), sec === 0 ? "없음" : sec + "초");
            b.type = "button";
            b.addEventListener("click", function () { kickSt.restSec = sec; saveKickCfg(); rerender(); });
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
            kickSt.items.push({ name: "앞차기", target: 50 });
            saveKickCfg();
            rerender();
          });
          klist.appendChild(addBtn);
          c.appendChild(klist);
        } else if (activeSub === "combo") {
          c.appendChild(mk("h3", "sb-setting-card-title", "발차기 콤보 동작 목록 · 자동 넘기기"));
          var ra = setRow("자동 넘기기");
          ra.appendChild(chip(comboSt.autoOn ? "켜짐" : "꺼짐", comboSt.autoOn, function () {
            comboSt.autoOn = !comboSt.autoOn; saveCombo(); rerender();
          }));
          [2, 3, 4, 5, 6, 8, 10].forEach(function (s) {
            ra.appendChild(chip(s + "초", comboSt.autoSec === s, function () {
              comboSt.autoSec = s; saveCombo(); rerender();
            }));
          });
          c.appendChild(ra);
          var list = mk("div", "sbw-kick-list");
          comboSt.items.forEach(function (mv, i) {
            var row = mk("div", "sbw-kick-row");
            var inp = mk("input", "sbe-input");
            inp.value = mv;
            inp.placeholder = "발차기 이름";
            inp.setAttribute("aria-label", "콤보 동작 " + (i + 1));
            inp.addEventListener("input", function () {
              /* 빈 동작은 저장하지 않는다: 지우는 중에도 옛 이름이 남아 빈 카드가 뽑히지 않는다 */
              var txt = inp.value.trim();
              inp.classList.toggle("is-invalid", !txt);
              if (!txt) return;
              comboSt.items[i] = txt;
              saveCombo();
            });
            inp.addEventListener("change", function () {
              if (!inp.value.trim()) {
                inp.value = comboSt.items[i];
                inp.classList.remove("is-invalid");
                Core.toast("빈 동작은 저장할 수 없어요. 이름을 입력하거나 삭제해 주세요.");
              } else {
                inp.value = comboSt.items[i];
              }
            });
            var del = mk("button", "sb-btn sb-btn-danger", "삭제");
            del.type = "button";
            del.disabled = comboSt.items.length <= 1;
            del.addEventListener("click", function () {
              comboSt.items.splice(i, 1);
              saveCombo();
              rerender();
            });
            row.append(inp, del);
            list.appendChild(row);
          });
          var addRow = mk("div", "sbw-kick-row");
          var addIn = mk("input", "sbe-input");
          addIn.placeholder = "동작 추가 · 예: 뛰어앞차기";
          var addBtn = mk("button", "sb-btn sb-btn-primary", "항목 추가");
          addBtn.type = "button";
          function addItem() {
            var txt = addIn.value.trim();
            if (!txt) return;
            comboSt.items.push(txt);
            saveCombo();
            rerender();
          }
          addBtn.addEventListener("click", addItem);
          addIn.addEventListener("keydown", function (e) { if (e.key === "Enter") addItem(); });
          addRow.append(addIn, addBtn);
          list.appendChild(addRow);
          c.appendChild(list);
          c.appendChild(hwNotice("누적 " + comboSt.total + " COMBO · " + comboTier(comboSt.total) + " · 큰화면 진입만으로는 뽑히지 않아요"));
        } else if (activeSub === "strike") {
          c.appendChild(mk("h3", "sb-setting-card-title", "타격·파워 모드 · 팀 수 · 시간 · 센서 설정"));
          var rm = setRow("모드");
          [["count", "횟수 챌린지"], ["power", "최고 파워전"], ["vs", "청·홍 파워전 (홀수 청 · 짝수 홍)"]].forEach(function (m) {
            rm.appendChild(chip(m[1], strikeSt.mode === m[0], function () {
              strikeSt.mode = m[0];
              /* 청·홍 파워전은 최소 2팀 (1팀이면 홍팀이 없어 항상 청팀 승리였다) */
              if (strikeSt.mode === "vs" && strikeSt.teams < 2) strikeSt.teams = 2;
              saveStrike(); rerender();
            }));
          });
          var minTeams = strikeSt.mode === "vs" ? 2 : 1;
          var rteam = setRow("팀 수");
          var decBtn = chip("− 팀 줄이기", false, function () {
            strikeSt.teams = Math.max(minTeams, strikeSt.teams - 1); saveStrike(); rerender();
          });
          decBtn.disabled = strikeSt.teams <= minTeams;
          var incBtn = chip("+ 팀 추가", false, function () {
            strikeSt.teams = Math.min(10, strikeSt.teams + 1); saveStrike(); rerender();
          });
          incBtn.disabled = strikeSt.teams >= 10;
          rteam.append(decBtn, mk("span", "sbw-set-label", strikeSt.teams + "팀"), incBtn);
          if (strikeSt.mode === "vs") {
            rteam.appendChild(mk("span", "sbw-set-label", "청·홍 파워전은 최소 2팀"));
          }
          var rt = setRow("제한 시간");
          [[0, "무제한"], [15, "15초"], [30, "30초"], [45, "45초"], [60, "60초"]].forEach(function (pair) {
            rt.appendChild(chip(pair[1], strikeSt.seconds === pair[0], function () {
              strikeSt.seconds = pair[0]; saveStrike(); rerender();
            }));
          });
          rt.append(numDirect(strikeSt.seconds, 0, 3600, "제한 시간 직접 입력 (초, 0은 무제한)", function (v) {
            strikeSt.seconds = v; saveStrike(); rerender();
          }), mk("span", "sbw-set-label", "초 직접 입력 (0=무제한)"));
          c.append(rm, rteam, rt);
          function sensorFields(getSt, onChange) {
            var row = mk("div", "sbe-btn-group sbw-set-row");
            [["threshold", "감도 기준 (1~150, 낮을수록 민감)", 1, 150, 1],
             ["cooldown", "중복 방지 ms (100~2000)", 100, 2000, 10],
             ["powerScale", "파워 배율 (0.01~3)", 0.01, 3, 0.01]].forEach(function (f) {
              var lab = mk("label", "sbw-sensor-field");
              lab.appendChild(mk("span", "sbw-set-label", f[1]));
              var inp = mk("input", "sbe-input sbw-num-input");
              inp.type = "number";
              inp.min = String(f[2]); inp.max = String(f[3]); inp.step = String(f[4]);
              inp.value = String(getSt()[f[0]]);
              inp.addEventListener("change", function () {
                var st = getSt();
                st[f[0]] = clampNum(inp.value, f[2], f[3], st[f[0]]);
                inp.value = String(st[f[0]]);
                onChange(st);
              });
              lab.appendChild(inp);
              row.appendChild(lab);
            });
            return row;
          }
          var rs = setRow("전체 센서 설정");
          rs.appendChild(sensorFields(function () { return sensorSt; }, function () { saveSensor(); phoneSyncSensor(); }));
          c.appendChild(rs);
          /* 개인(팀)별 센서 설정: 팀을 골라 개별 값을 저장하거나 전체 설정으로 되돌린다 */
          var sensorTeam = Math.min(strikeSt.teams, Math.max(1, Number(strikeSt.sensorTeam) || 1));
          var rTeamPick = setRow("개인 센서 설정");
          for (var ti = 1; ti <= strikeSt.teams; ti++) {
            (function (teamId) {
              var own = teamSensor(teamId);
              rTeamPick.appendChild(chip(teamId + "팀" + (own ? " · 개별" : ""), sensorTeam === teamId, function () {
                strikeSt.sensorTeam = teamId; saveStrike(); rerender();
              }));
            })(ti);
          }
          c.appendChild(rTeamPick);
          var ownNow = teamSensor(sensorTeam);
          var rOwn = setRow(sensorTeam + "팀 센서");
          if (ownNow) {
            rOwn.appendChild(sensorFields(function () { return teamSensor(sensorTeam); }, function (st) {
              strikeSt.sensorByTeam[String(sensorTeam)] = st;
              saveStrike();
              phoneApplyTeamSensors(true);
            }));
            var clearOwn = chip("전체 설정 따르기", false, function () {
              delete strikeSt.sensorByTeam[String(sensorTeam)];
              saveStrike(); phoneSyncSensor(); rerender();
            });
            rOwn.appendChild(clearOwn);
          } else {
            rOwn.appendChild(mk("span", "sbw-set-label", "전체 설정 적용 중 (" + sensorSummary() + ")"));
            rOwn.appendChild(chip(sensorTeam + "팀만 따로 설정", false, function () {
              strikeSt.sensorByTeam[String(sensorTeam)] = {
                threshold: sensorSt.threshold, cooldown: sensorSt.cooldown, powerScale: sensorSt.powerScale
              };
              saveStrike(); phoneApplyTeamSensors(true); rerender();
            }));
          }
          c.appendChild(rOwn);
          c.appendChild(makePhoneBar("📱 타격·파워 참가 QR", strikeSt.teams));
          c.appendChild(hwNotice("센서 설정은 학생 폰에 바로 적용돼요 · 전체 설정은 옛 화면과 같은 키에 저장돼요"));
        } else if (activeSub === "boss") {
          c.appendChild(mk("h3", "sb-setting-card-title", "보스 선택 · 전투 방식 · HP · 제한 시간"));
          var rBoss = setRow("보스");
          BOSSES.forEach(function (b) {
            rBoss.appendChild(chip(b.emoji + " " + b.name + " (" + b.tier + " · HP " + b.hp.toLocaleString() + " · " + b.sec + "초)",
              bossSt.bossId === b.id, function () {
                bossSt.bossId = b.id; bossSt.hp = b.hp; bossSt.seconds = b.sec;
                writeStore("ifirst_sb_thu_boss_v1", bossSt); rerender();
              }));
          });
          var rMode = setRow("전투 방식");
          rMode.appendChild(chip("⚔️ 일반 모드 (연타 협동)", bossSt.mode === "normal", function () {
            bossSt.mode = "normal"; writeStore("ifirst_sb_thu_boss_v1", bossSt); rerender();
          }));
          rMode.appendChild(chip("⚡ 파워 모드 (강타 방어막)", bossSt.mode === "power", function () {
            bossSt.mode = "power"; writeStore("ifirst_sb_thu_boss_v1", bossSt); rerender();
          }));
          c.append(rBoss, rMode);
          if (bossSt.mode === "power") {
            var rShield = setRow("방어막 컷라인");
            [100, 150, 180, 220, 260].forEach(function (v) {
              rShield.appendChild(chip(v + "+", bossSt.minPower === v, function () {
                bossSt.minPower = v; writeStore("ifirst_sb_thu_boss_v1", bossSt); rerender();
              }));
            });
            rShield.append(numDirect(bossSt.minPower, 50, 450, "방어막 컷라인 직접 입력", function (v) {
              bossSt.minPower = v; writeStore("ifirst_sb_thu_boss_v1", bossSt); rerender();
            }), mk("span", "sbw-set-label", "직접 입력 (50~450)"));
            c.appendChild(rShield);
          }
          c.appendChild(mk("p", "sbe-hint", curBoss().desc));
          var rHp = setRow("보스 HP · 시간");
          var hpIn = mk("input", "sbe-input sbw-num-input");
          hpIn.type = "number"; hpIn.min = "500"; hpIn.max = "99999"; hpIn.step = "500";
          hpIn.value = String(bossSt.hp);
          hpIn.setAttribute("aria-label", "보스 체력 HP");
          hpIn.addEventListener("change", function () {
            bossSt.hp = Math.round(clampNum(hpIn.value, 500, 99999, bossSt.hp));
            hpIn.value = String(bossSt.hp);
            writeStore("ifirst_sb_thu_boss_v1", bossSt);
          });
          rHp.appendChild(hpIn);
          [30, 45, 60, 90].forEach(function (sec) {
            rHp.appendChild(chip(sec + "초", bossSt.seconds === sec, function () {
              bossSt.seconds = sec; writeStore("ifirst_sb_thu_boss_v1", bossSt); rerender();
            }));
          });
          rHp.append(numDirect(bossSt.seconds, 10, 300, "제한 시간 직접 입력 (초)", function (v) {
            bossSt.seconds = v; writeStore("ifirst_sb_thu_boss_v1", bossSt); rerender();
          }), mk("span", "sbw-set-label", "초 직접 입력"));
          c.appendChild(rHp);
          c.appendChild(makePhoneBar("📱 보스 격파 참가 QR", 10));
          c.appendChild(hwNotice("학생 폰 타격이 보스 데미지가 돼요 · 수동 파워 입력도 함께 쓸 수 있어요"));
        } else {
          c.appendChild(mk("h3", "sb-setting-card-title", "릴레이 목표 · 제한 시간"));
          var rr = setRow("결승선 목표");
          [20, 30, 50, 100].forEach(function (t) {
            rr.appendChild(chip(t + "회", relaySt.target === t, function () {
              relaySt.target = t; writeStore("ifirst_sb_thu_relay_v1", relaySt); rerender();
            }));
          });
          rr.append(numDirect(relaySt.target, 5, 999, "결승선 목표 직접 입력 (회)", function (v) {
            relaySt.target = v; writeStore("ifirst_sb_thu_relay_v1", relaySt); rerender();
          }), mk("span", "sbw-set-label", "회 직접 입력"));
          var rTime = setRow("제한 시간");
          [[0, "무제한"], [30, "30초"], [60, "60초"], [90, "90초"]].forEach(function (p) {
            rTime.appendChild(chip(p[1], relaySt.seconds === p[0], function () {
              relaySt.seconds = p[0]; writeStore("ifirst_sb_thu_relay_v1", relaySt); rerender();
            }));
          });
          rTime.append(numDirect(relaySt.seconds, 0, 600, "제한 시간 직접 입력 (초, 0은 무제한)", function (v) {
            relaySt.seconds = v; writeStore("ifirst_sb_thu_relay_v1", relaySt); rerender();
          }), mk("span", "sbw-set-label", "초 직접 입력 (0=무제한)"));
          c.append(rr, rTime);
          c.appendChild(makePhoneBar("📱 릴레이 참가 QR (홀수 팀 청 · 짝수 팀 홍)", 10));
          c.appendChild(hwNotice("QR로 참가하면 홀수 팀 청 · 짝수 팀 홍으로 자동 배정돼요 · 시간 종료 동점은 무승부예요"));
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
   * 5. 금요일 (게임) — 능력 피구 · 몸으로 말해요
   *    옛 데이터 계승: 능력 dojang_arcade_dodge_powers_v3 (app.js와 동일 키),
   *    주제 ifirst_charades_topics_v2 · 설정 ifirst_charades_prefs_v1 ·
   *    최근 단어 ifirst_charades_recent_v1 (charades-game.js와 동일 키).
   *    옛 기본 주제는 charades-game.js의 DojangCharades.DEFAULT_TOPICS(11종)를
   *    그대로 읽어 복원한다(체크리스트의 "12종"과 달리 실제 옛 데이터는 11종).
   * ======================================================================== */
  function buildFriday() {
    var activeSub = "dodge";
    var POWER_KEY = "dojang_arcade_dodge_powers_v3";
    var CHAR_TOPICS_KEY = "ifirst_charades_topics_v2";
    var CHAR_PREFS_KEY = "ifirst_charades_prefs_v1";
    var CHAR_RECENT_KEY = "ifirst_charades_recent_v1";
    var DEFAULT_POWERS = [
      { id: "p01", name: "반대 손잡이", desc: "모두 약한 손으로 던져요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p02", name: "손이 시려워", desc: "공 잡기를 잠시 쉬어요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p03", name: "너도 같이 가자", desc: "아웃될 때 함께 나설 친구 한 명을 골라요", tier: "strategy", scope: "team", duration: "즉발", enabled: true },
      { id: "p04", name: "팅팅탱탱", desc: "바닥에 튕긴 공도 잘 살피며 튕겨내요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p05", name: "왕 vs 왕", desc: "각 팀 대표끼리 정면 대결을 펼쳐요", tier: "flip", scope: "team", duration: "즉발", enabled: true },
      { id: "p06", name: "공이 두 개라고?", desc: "공을 두 개로 늘려 박진감 넘치게 진행해요", tier: "strategy", scope: "team", duration: "즉발", enabled: true },
      { id: "p07", name: "헤딩 장인", desc: "머리로 공을 쳐내며 방어해 봐요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p08", name: "운명의 짝궁", desc: "짝꿍과 함께 움직이며 서로를 지켜요", tier: "strategy", scope: "team", duration: "즉발", enabled: true },
      { id: "p09", name: "잡았다 요놈!", desc: "공을 잡으면 팀 분위기를 단숨에 끌어올려요", tier: "strategy", scope: "team", duration: "즉발", enabled: true },
      { id: "p10", name: "한 번 더!!", desc: "연속으로 한 번 더 기회를 얻어요", tier: "strategy", scope: "team", duration: "즉발", enabled: true },
      { id: "p11", name: "띠용띠용", desc: "탄력 있게 통통 튀며 공을 피해요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p12", name: "티키타카", desc: "짧고 빠른 패스로 호흡을 맞춰요", tier: "strategy", scope: "team", duration: "즉발", enabled: true },
      { id: "p13", name: "목숨부자", desc: "여유 목숨으로 든든하게 버텨요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p14", name: "마음의 눈", desc: "날아오는 공의 흐름을 집중해서 읽어요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p15", name: "황금 몸통", desc: "단단한 몸통 방어로 공을 막아내요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p16", name: "깡총깡총", desc: "가볍게 폴짝폴짝 뛰며 공을 피해요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p17", name: "스파이크", desc: "강하고 빠른 스파이크 공격을 날려요", tier: "strategy", scope: "team", duration: "즉발", enabled: true },
      { id: "p18", name: "코끼리 좀비", desc: "묵직하게 버티며 끝까지 살아남아요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p19", name: "황금 엉덩이", desc: "엉덩이까지 든든하게 방어해요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p20", name: "황금 손바닥", desc: "손바닥 감각으로 공을 안정적으로 막아내요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p21", name: "황금 다리", desc: "빠르고 튼튼한 다리 움직임으로 회피해요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p22", name: "운동좀비", desc: "지치지 않고 끝까지 움직여요", tier: "strategy", scope: "team", duration: "즉발", enabled: true },
      { id: "p23", name: "깽깽이 피구", desc: "한 발 깽깽이로 균형을 잡으며 피해요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p24", name: "쉿! 도서관 피구", desc: "조용하고 차분하게 집중해서 플레이해요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p25", name: "두 손 공손히", desc: "두 손을 공손히 모은 자세로 규칙을 지켜요", tier: "fun", scope: "team", duration: "즉발", enabled: true },
      { id: "p26", name: "축구왕 슛돌이", desc: "발기술과 스텝으로 재치 있게 움직여요", tier: "fun", scope: "team", duration: "즉발", enabled: true }
    ];
    var TIER_STYLE = {
      fun: { label: "💚 재미", color: "#4ade80" },
      strategy: { label: "💛 전략", color: "#facc15" },
      flip: { label: "❤️ 판뒤집기", color: "#fb7185" }
    };

    function clampSec(v, min, max, fb) {
      var n = Math.round(Number(v));
      return isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
    }
    function normPower(p, i) {
      var s = p && typeof p === "object" ? p : {};
      return {
        id: String(s.id || ("p" + String(i + 1).padStart(2, "0"))),
        name: String(s.name || "새 능력").trim() || "새 능력",
        desc: String(s.desc != null ? s.desc : (s.description != null ? s.description : "")),
        tier: TIER_STYLE[s.tier] ? s.tier : "fun",
        scope: s.scope === "random" ? "random" : "team",
        duration: String(s.duration || "즉발"),
        enabled: s.enabled !== false,
        instantWin: s.instantWin === true
      };
    }
    /* 옛 저장 데이터 계승: app.js loadDodgePowers와 같은 키·같은 정규화.
       단 scope는 옛 app.js가 team으로 강제하던 것과 달리 저장값을 보존한다
       (옛 라이브가 다시 읽으면 team으로 읽히므로 호환 문제는 없다). */
    function loadPowers() {
      try {
        var raw = JSON.parse(window.localStorage.getItem(POWER_KEY) || "null");
        if (Array.isArray(raw) && raw.length) return raw.map(normPower);
      } catch (_e) {}
      return DEFAULT_POWERS.map(normPower);
    }
    function savePowers(list) {
      try { window.localStorage.setItem(POWER_KEY, JSON.stringify(list.map(normPower))); } catch (_e) {}
    }

    var dodgeSt = readStore("ifirst_sb_fri_dodge_v1", { seconds: 180, countVoice: true });
    dodgeSt.seconds = clampSec(dodgeSt.seconds, 10, 1800, 180);
    if (typeof dodgeSt.countVoice !== "boolean") {
      /* 옛 타이머 숫자 음성 설정(timerCountVoice)을 이어받는다 */
      try {
        var legacyAudio = JSON.parse(window.localStorage.getItem("dojang-audio-settings-v1") || "null");
        dodgeSt.countVoice = !(legacyAudio && legacyAudio.timerCountVoice === false);
      } catch (_e) { dodgeSt.countVoice = true; }
    }
    function saveDodgeSt() { writeStore("ifirst_sb_fri_dodge_v1", dodgeSt); }

    /* ── 몸으로 말해요: 옛 주제·설정 계승 ── */
    function defaultTopics() {
      var src = window.DojangCharades && Array.isArray(window.DojangCharades.DEFAULT_TOPICS)
        ? window.DojangCharades.DEFAULT_TOPICS : [];
      var list = src.filter(function (t) { return t && t.id && t.name && Array.isArray(t.words) && t.words.length; })
        .map(function (t) {
          return { id: String(t.id), name: String(t.name), icon: String(t.icon || "🎭"),
            builtin: t.builtin !== false, words: t.words.map(String) };
        });
      if (list.length) return list;
      /* charades-game.js가 없을 때만 쓰는 최소 폴백 */
      return [{ id: "taekwondo", name: "태권도", icon: "🥋", builtin: true,
        words: ["앞차기", "돌려차기", "품새", "겨루기", "기합", "줄넘기", "앞구르기", "송판 격파"] }];
    }
    function loadTopics() {
      try {
        var saved = JSON.parse(window.localStorage.getItem(CHAR_TOPICS_KEY) || "null");
        if (Array.isArray(saved) && saved.length) {
          var list = saved.filter(function (t) { return t && t.id && t.name && Array.isArray(t.words) && t.words.length; })
            .map(function (t) {
              return { id: String(t.id), name: String(t.name), icon: String(t.icon || "🎭"),
                builtin: t.builtin === true,
                words: t.words.map(function (w) { return String(w).trim(); }).filter(Boolean) };
            }).filter(function (t) { return t.words.length; });
          if (list.length) return list;
        }
      } catch (_e) {}
      return defaultTopics();
    }
    function saveTopics(list) {
      try { window.localStorage.setItem(CHAR_TOPICS_KEY, JSON.stringify(list)); } catch (_e) {}
    }
    var topics = loadTopics();
    /* 옛 prefs 우선, 없으면 스케치북 v1 설정(topic/seconds)에서 이관 */
    var charSt = (function () {
      var topics0 = topics;
      try {
        var p = JSON.parse(window.localStorage.getItem(CHAR_PREFS_KEY) || "null");
        if (p && typeof p === "object") {
          var sel = (Array.isArray(p.selected) ? p.selected : [])
            .filter(function (id) { return topics0.some(function (t) { return t.id === id; }); });
          return { mode: p.mode === "phone" ? "phone" : "screen",
            selected: sel.length ? sel : [topics0[0].id],
            seconds: clampSec(p.duration, 10, 600, 60) };
        }
      } catch (_e) {}
      var sb = readStore("ifirst_sb_fri_char_v1", { topic: "taekwondo", seconds: 90 });
      var first = topics0.some(function (t) { return t.id === sb.topic; }) ? sb.topic : topics0[0].id;
      return { mode: "screen", selected: [first], seconds: clampSec(sb.seconds, 10, 600, 90) };
    })();
    function saveCharSt() {
      try {
        window.localStorage.setItem(CHAR_PREFS_KEY, JSON.stringify({
          mode: charSt.mode, selected: charSt.selected.slice(), duration: charSt.seconds }));
      } catch (_e) {}
      writeStore("ifirst_sb_fri_char_v1", { topic: charSt.selected[0], seconds: charSt.seconds });
    }
    function selectedTopics() {
      var list = topics.filter(function (t) { return charSt.selected.indexOf(t.id) !== -1; });
      return list.length ? list : topics.slice(0, 1);
    }
    function loadRecent() {
      try {
        var r = JSON.parse(window.localStorage.getItem(CHAR_RECENT_KEY) || "[]");
        if (Array.isArray(r)) return r.filter(Array.isArray);
      } catch (_e) {}
      return [];
    }
    function recentWordCount() {
      var seen = {};
      loadRecent().forEach(function (round) {
        round.forEach(function (w) { if (w) seen[w] = true; });
      });
      return Object.keys(seen).length;
    }
    /* 추천 조합: 옛 charades-game.js RECIPES를 그대로 읽고, 없을 때만 같은 내용으로 폴백 */
    function charRecipes() {
      var src = window.DojangCharades && Array.isArray(window.DojangCharades.RECIPES)
        ? window.DojangCharades.RECIPES : null;
      var list = src || [
        { name: "🔥 인기 만화 + 학교 꿀잼 조합", desc: "만화·캐릭터 + 학교·교실 (60초 · 아이들이 가장 신나해요)", topics: ["characters", "school"], duration: 60 },
        { name: "🥋 태권도장 스페셜", desc: "태권도 + 운동·놀이 + 동물 (60초)", topics: ["taekwondo", "sports", "animals"], duration: 60 },
        { name: "🐯 유치부 · 저학년 추천", desc: "동물 + 음식 + 만화·캐릭터 (90초 · 쉬운 동작 중심)", topics: ["animals", "food", "characters"], duration: 90 },
        { name: "🎉 올스타 총출동 스피드전", desc: "모든 기본 주제 전체 섞기 (90초)", topics: topics.map(function (t) { return t.id; }), duration: 90 }
      ];
      return list.filter(function (r) { return r && r.name && Array.isArray(r.topics); })
        .map(function (r) {
          return { name: String(r.name), desc: String(r.desc || ""),
            topics: r.topics.filter(function (id) { return topics.some(function (t) { return t.id === id; }); }),
            duration: clampSec(r.duration, 10, 600, 60) };
        }).filter(function (r) { return r.topics.length; });
    }

    var powerEditorOpen = false;
    var topicEditId = null; /* null | "new" | topic id */
    /* 편집 초안 보호: 설정값을 바꿔 화면이 다시 그려져도 편집 중 DOM을 그대로 옮긴다.
       (능력 편집기 내부 초안·주제 입력값이 rerender로 사라지는 문제 방지) */
    var preservedDrafts = {};
    function draftKey() {
      if (activeSub === "dodge" && powerEditorOpen) return "power";
      if (activeSub === "charades" && topicEditId) return "topic:" + topicEditId;
      return null;
    }
    function preserveDraft(host) {
      if (!host) return;
      var node = host.querySelector(".sbw-fri-editor-card, .sbw-topic-editor-card");
      if (!node) return;
      /* 편집 대상이 바뀐 경우에도 초안은 원래 키로 보관한다 */
      var key = node.dataset.draftKey || draftKey();
      if (!key) return;
      node.remove();
      preservedDrafts[key] = node;
    }

    /* ── 능력 피구 큰화면: 뒤집기 → 선택 → 경기 → 승패 판정 ── */
    function mountDodgeBig(onExit) {
      var powers = loadPowers().filter(function (p) { return p.enabled; });
      if (powers.length < 3) powers = DEFAULT_POWERS.map(normPower);
      var chosen = null;
      var rem = dodgeSt.seconds;
      var running = false;
      var timer = null;
      var blueOut = 0, redOut = 0;

      var prep = createPrep();
      var big = Core.openBigScreen({
        isRunning: function () { return running; },
        onExit: onExit,
        onCleanup: function () { prep.cancel(); running = false; window.clearInterval(timer); }
      });

      function showPickStage() {
        prep.reset();
        running = false;
        window.clearInterval(timer);
        chosen = null;
        rem = dodgeSt.seconds;
        blueOut = 0; redOut = 0;
        big.stage.innerHTML = "";
        big.foot.innerHTML = "";

        var picks = shuffle(powers).slice(0, 3);
        var revealed = {};
        var guide = mk("div", "sbw-fri-guide", "카드를 뒤집어 확인하고, 원하는 카드를 한 번 더 눌러 골라요");
        var grid = mk("div", "sbw-dodge-pick-grid");
        var startBtn = mk("button", "sb-btn sb-btn-primary", "이 능력으로 시작");
        startBtn.type = "button";
        startBtn.disabled = true;

        function paintCards(justFlippedId) {
          grid.innerHTML = "";
          picks.forEach(function (card, i) {
            var meta = TIER_STYLE[card.tier] || TIER_STYLE.fun;
            var el = mk("button", "sbw-dodge-card");
            el.type = "button";
            el.style.setProperty("--d-accent", meta.color);
            if (!revealed[card.id]) {
              el.classList.add("is-facedown");
              el.setAttribute("aria-label", "능력 카드 " + (i + 1) + " 뒤집어서 능력 확인");
              el.append(
                mk("span", "sbw-dodge-tier", "아이퍼스트 능력 카드"),
                mk("div", "sbw-dodge-back-mark", "?"),
                mk("div", "sbw-dodge-name", "무슨 능력일까?"),
                mk("span", "sbw-dodge-action", "터치해서 능력 뒤집기 ✦")
              );
            } else {
              var isSel = chosen && chosen.id === card.id;
              if (isSel) el.classList.add("is-selected");
              if (justFlippedId === card.id) el.classList.add("is-just-flipped");
              el.setAttribute("aria-pressed", String(!!isSel));
              el.append(
                mk("span", "sbw-dodge-tier", meta.label + (isSel ? " · 👑 선택 확정" : "")),
                mk("div", "sbw-dodge-name", card.name),
                mk("div", "sbw-dodge-desc", card.desc || ""),
                mk("span", "sbw-dodge-tags",
                  (card.scope === "random" ? "개인 · 랜덤" : "팀 전체") + " · " + card.duration +
                  (card.instantWin ? " · 즉시 승리 조건" : "")),
                mk("span", "sbw-dodge-action", isSel ? "✦ 이번 판 능력 확정 ✦" : "이 능력 선택하기 →")
              );
            }
            /* 긴 이름·설명도 카드 밖으로 잘리지 않게 자동 축소한다 */
            window.requestAnimationFrame(function () {
              var nm = el.querySelector(".sbw-dodge-name");
              if (nm) Core.fitTextInBox(nm, nm, { min: 20, max: 44, singleLine: false, padX: 0.96, padY: 0.94 });
              var ds = el.querySelector(".sbw-dodge-desc");
              if (ds && ds.textContent) Core.fitTextInBox(ds, ds, { min: 15, max: 26, singleLine: false, padX: 0.96, padY: 0.94 });
            });
            el.addEventListener("click", function () {
              if (!revealed[card.id]) {
                revealed[card.id] = true;
                Core.audio.cardFlip();
                paintCards(card.id);
              } else {
                chosen = card;
                startBtn.disabled = false;
                paintCards(null);
              }
            });
            grid.appendChild(el);
          });
        }
        paintCards(null);

        var wrap = mk("div", "sbw-fri-pick-wrap");
        wrap.append(guide, grid);
        big.stage.appendChild(wrap);

        var rerollBtn = mk("button", "sb-btn sb-btn-warn", "🔄 능력 3장 다시 뽑기");
        rerollBtn.type = "button";
        rerollBtn.addEventListener("click", function () { Core.audio.cardFlip(); showPickStage(); });
        startBtn.addEventListener("click", function () {
          if (!chosen) return;
          showMatchStage();
        });
        big.foot.append(rerollBtn, startBtn);
      }

      function finishMatch() {
        running = false;
        window.clearInterval(timer);
        var title = blueOut === redOut ? "무승부!"
          : (blueOut < redOut ? "청팀 승리!" : "홍팀 승리!");
        big.showResult({
          title: title,
          sub: "⚡ " + chosen.name + " · 청팀 아웃 " + blueOut + " · 홍팀 아웃 " + redOut +
            " (아웃이 적은 팀이 이겨요)",
          singleLine: true,
          onRetry: showPickStage
        });
      }

      function showMatchStage() {
        big.stage.innerHTML = "";
        big.foot.innerHTML = "";
        rem = dodgeSt.seconds;
        blueOut = 0; redOut = 0;

        var wrap = mk("div", "sbw-dodge-match");
        var banner = mk("div", "sbw-dodge-banner");
        var bLeft = mk("div", "");
        var bNm = mk("div", "", "⚡ " + chosen.name);
        bNm.style.fontSize = "34px"; bNm.style.fontWeight = "800"; bNm.style.color = "#facc15";
        bNm.style.wordBreak = "keep-all"; bNm.style.overflowWrap = "anywhere";
        var bDs = mk("div", "", chosen.desc || "");
        bDs.style.fontSize = "22px"; bDs.style.fontWeight = "800"; bDs.style.color = "#e2e8f0";
        bDs.style.wordBreak = "keep-all"; bDs.style.overflowWrap = "anywhere";
        bLeft.append(bNm, bDs);
        banner.appendChild(bLeft);

        var clockEl = mk("div", "sb-big-display", formatMMSS(rem));
        clockEl.style.flex = "1 1 0";

        function teamBox(cls, label, get, set) {
          var box = mk("div", "sbw-dodge-team-box " + cls);
          var val = mk("span", "", label + " 아웃 " + get());
          var minus = mk("button", "sb-btn sbw-fri-step", "−1");
          minus.type = "button";
          minus.setAttribute("aria-label", label + " 아웃 1개 정정");
          var plus = mk("button", "sb-btn sbw-fri-step " +
            (cls === "is-blue" ? "sb-btn-primary" : "sb-btn-danger"), "+1");
          plus.type = "button";
          minus.addEventListener("click", function () {
            if (get() <= 0) return;
            set(get() - 1);
            val.textContent = label + " 아웃 " + get();
          });
          plus.addEventListener("click", function () {
            set(get() + 1);
            Core.audio.tick();
            val.textContent = label + " 아웃 " + get();
          });
          box.append(val, minus, plus);
          return box;
        }
        var scores = mk("div", "sbw-dodge-scores");
        scores.append(
          teamBox("is-blue", "청팀", function () { return blueOut; }, function (v) { blueOut = v; }),
          teamBox("is-red", "홍팀", function () { return redOut; }, function (v) { redOut = v; })
        );
        wrap.append(banner, clockEl, scores);
        big.stage.appendChild(wrap);

        function paintClock() {
          clockEl.textContent = formatMMSS(rem);
          clockEl.style.color = rem <= 10 ? "#fb7185" : "#ffffff";
          Core.fitTextInBox(clockEl, clockEl, { min: 80, max: 280, singleLine: true, padX: 0.9, padY: 0.86 });
        }

        var endAt = 0;
        var remMs = rem * 1000;
        var lastSpokenSec = -1;
        function speakCount(sec) {
          if (!dodgeSt.countVoice || sec === lastSpokenSec) return;
          if (sec >= 1 && sec <= 10) { lastSpokenSec = sec; Core.audio.speak(String(sec)); }
          else if (sec === 30 || sec === 60) { lastSpokenSec = sec; Core.audio.speak(sec + "초 남았어요"); }
        }
        var toggleBtn = mk("button", "sb-btn sb-btn-primary", "경기 시작");
        toggleBtn.type = "button";
        var finishBtn = mk("button", "sb-btn sb-btn-success", "종료 · 승패 판정");
        finishBtn.type = "button";
        var repickBtn = mk("button", "sb-btn sb-btn-warn", "능력 다시 뽑기");
        repickBtn.type = "button";
        var rstBtn = mk("button", "sb-btn", "시간 리셋");
        rstBtn.type = "button";

        toggleBtn.addEventListener("click", function () {
          if (running) {
            running = false;
            window.clearInterval(timer);
            remMs = Math.max(0, endAt - Date.now());
            rem = Math.ceil(remMs / 1000);
            paintClock();
            toggleBtn.textContent = "계속";
            toggleBtn.className = "sb-btn sb-btn-primary";
            } else if (prep.gate(toggleBtn, function () { clockEl.textContent = "준비"; }, function () { toggleBtn.click(); })) {
            if (!prep.isPreparing()) { toggleBtn.textContent = "경기 시작"; paintClock(); }
            return;
          } else {
            if (rem <= 0) { rem = dodgeSt.seconds; remMs = rem * 1000; }
            running = true;
            toggleBtn.textContent = "일시정지";
            toggleBtn.className = "sb-btn sb-btn-danger";
            /* setInterval 누적 오차를 막기 위해 종료 시각 기준으로 센다 */
            endAt = Date.now() + remMs;
            window.clearInterval(timer);
            timer = window.setInterval(function () {
              remMs = Math.max(0, endAt - Date.now());
              var nextRem = Math.ceil(remMs / 1000);
              if (nextRem !== rem) {
                rem = nextRem;
                paintClock();
                if (rem <= 3 && rem > 0) Core.audio.warnTick();
                speakCount(rem);
              }
              if (remMs <= 0) {
                rem = 0;
                paintClock();
                /* 시간 종료 시 안내 음성 없이 3배 증폭 종료 신호음만 재생 */
                Core.audio.endChime(true);
                finishMatch();
              }
            }, 100);
          }
        });
        finishBtn.addEventListener("click", function () {
          Core.audio.endChime(true);
          finishMatch();
        });
        repickBtn.addEventListener("click", function () { Core.audio.cardFlip(); showPickStage(); });
        rstBtn.addEventListener("click", function () {
          prep.reset();
          running = false;
          window.clearInterval(timer);
          rem = dodgeSt.seconds;
          remMs = rem * 1000;
          lastSpokenSec = -1;
          toggleBtn.textContent = "경기 시작";
          toggleBtn.className = "sb-btn sb-btn-primary";
          paintClock();
        });

        big.foot.append(toggleBtn, finishBtn, repickBtn, rstBtn);
        window.requestAnimationFrame(paintClock);
      }

      showPickStage();
    }

    /* ── 몸으로 말해요 큰화면: 카운트다운 → 진행(일시정지·폰 머리 센서) → 등급 결과 ── */
    function rankTitle(count) {
      if (count >= 20) return "👑 전설의 표현왕";
      if (count >= 12) return "🔥 환상의 팀워크";
      if (count >= 6) return "⭐ 몸짓 에이스";
      return "👏 도전 완료!";
    }
    function mountCharadesBig(onExit) {
      var sel = selectedTopics();
      var pool = [];
      var seenWords = {};
      sel.forEach(function (t) {
        t.words.forEach(function (w) {
          var word = String(w || "").trim();
          /* 주제가 겹쳐도 같은 단어는 한 번만 출제한다 */
          if (!word || seenWords[word]) return;
          seenWords[word] = true;
          pool.push({ word: word, topic: t.name });
        });
      });
      /* 최근 3판에 나온 단어는 풀에 여유가 있을 때 제외(옛 방식 계승) */
      var recentWords = {};
      loadRecent().forEach(function (round) {
        round.forEach(function (w) { recentWords[w] = true; });
      });
      var fresh = pool.filter(function (c) { return !recentWords[c.word]; });
      var deck = shuffle(fresh.length >= 10 ? fresh : pool);
      var idx = 0;
      var correctWords = [], passedWords = [], shownWords = [];
      var streak = 0, bestStreak = 0;
      var rem = charSt.seconds;
      var phase = "ready"; /* ready | countdown | playing | paused | result */
      var timer = null, cdTimer = null;
      var tiltLock = false;

      var hudTime = mk("div", "sb-big-hud-pill", "남은 시간 " + formatMMSS(rem));
      var hudScore = mk("div", "sb-big-hud-pill", "정답 0 · 패스 0");
      hudScore.style.color = "#34d399";
      var topicTag = mk("div", "sbw-fri-topic-tag", sel.map(function (t) { return t.icon + " " + t.name; }).join(" · "));
      var display = mk("div", "sb-big-display", "준비!");
      var guide = mk("div", "sbw-fri-guide",
        charSt.mode === "phone"
          ? "📱 폰을 이마에 대세요 · 아래로 숙이면 정답 · 위로 올리면 패스 (버튼 터치도 가능)"
          : "맞추는 친구들은 화면을 등지고 준비하세요! (키보드: 스페이스 정답 · X 패스)");
      var startBtn = mk("button", "sb-btn sb-btn-primary", "시작");
      startBtn.type = "button";
      var passBtn = mk("button", "sb-btn sb-btn-warn", "⏭ 패스");
      passBtn.type = "button";
      passBtn.style.display = "none";
      var pauseBtn = mk("button", "sb-btn", "일시정지");
      pauseBtn.type = "button";
      pauseBtn.style.display = "none";
      var okBtn = mk("button", "sb-btn sb-btn-success", "⭕ 정답!");
      okBtn.type = "button";
      okBtn.style.display = "none";

      var big = Core.openBigScreen({
        hasHud: true,
        isRunning: function () { return phase === "playing" || phase === "countdown"; },
        onExit: onExit,
        onCleanup: function () {
          phase = "result";
          window.clearInterval(timer);
          window.clearTimeout(cdTimer);
          window.removeEventListener("deviceorientation", onTilt);
          document.removeEventListener("keydown", onCharKey);
        }
      });

      function showWord(txt, color) {
        display.textContent = txt;
        display.style.color = color || "#facc15";
        Core.fitTextInBox(display, big.stage, { min: 48, max: 320, singleLine: "auto", padX: 0.88, padY: 0.72 });
      }
      function paintHud() {
        hudTime.textContent = "남은 시간 " + formatMMSS(rem);
        hudTime.style.color = rem <= 10 && phase === "playing" ? "#fb7185" : "";
        hudScore.textContent = "정답 " + correctWords.length + " · 패스 " + passedWords.length +
          (streak >= 2 ? " · 🔥 " + streak + "연속" : "");
      }
      function currentCard() {
        if (idx >= deck.length) {
          var last = deck.length ? deck[deck.length - 1].word : null;
          /* 이번 판에 이미 나온 단어는 새 단어가 남아 있을 때 뒤로 미룬다 */
          var shown = {};
          shownWords.forEach(function (w) { shown[w] = true; });
          var freshPool = pool.filter(function (c) { return !shown[c.word]; });
          deck = shuffle(freshPool.length ? freshPool : pool);
          if (deck.length > 1 && deck[0].word === last) {
            var t = deck[0]; deck[0] = deck[1]; deck[1] = t;
          }
          idx = 0;
        }
        return deck[idx];
      }
      function paintCard() {
        var card = currentCard();
        if (!card) return;
        shownWords.push(card.word);
        topicTag.textContent = card.topic;
        showWord(card.word, "#facc15");
        paintHud();
      }
      function answer(kind) {
        if (phase !== "playing") return;
        var card = currentCard();
        if (!card) return;
        if (kind === "correct") {
          correctWords.push(card.word);
          streak++;
          if (streak > bestStreak) bestStreak = streak;
          Core.audio.fanfare();
        } else {
          passedWords.push(card.word);
          streak = 0;
          }
        idx++;
        paintCard();
      }
      /* 폰 머리 모드 센서: 옛 charades-game.js onTilt 기준 그대로.
         HTTPS + 기기 방향 센서 + (iOS) 권한 허용이 필요하며, 안 되면 버튼으로 진행. */
      function onTilt(e) {
        if (phase !== "playing") return;
        var beta = Number(e.beta), gamma = Number(e.gamma);
        if (!isFinite(beta) && !isFinite(gamma)) return;
        if (!tiltLock) {
          if (beta > 55 && beta < 125) return;
          if (beta <= 42 || (gamma < -48 && gamma > -85)) {
            tiltLock = true;
            answer("correct");
          } else if (beta >= 135 || (gamma > 48 && gamma < 85)) {
            tiltLock = true;
            answer("pass");
          }
        } else if (beta > 60 && beta < 118 && Math.abs(gamma) < 30) {
          tiltLock = false;
        }
      }
      function requestMotion() {
        if (charSt.mode !== "phone") return;
        try {
          if (typeof window.DeviceOrientationEvent !== "undefined" &&
              typeof window.DeviceOrientationEvent.requestPermission === "function") {
            window.DeviceOrientationEvent.requestPermission().catch(function () {});
          }
        } catch (_e) {}
      }
      function finish() {
        phase = "result";
        window.clearInterval(timer);
        window.removeEventListener("deviceorientation", onTilt);
        var rounds = loadRecent();
        rounds.push(Array.from(new Set(shownWords)));
        try {
          window.localStorage.setItem(CHAR_RECENT_KEY, JSON.stringify(rounds.slice(-3)));
        } catch (_e) {}
        Core.audio.fanfare();
        big.showResult({
          onRetry: function () { resetAll(); },
          render: function (main) {
            main.classList.add("sbw-fri-result");
            var title = mk("div", "sb-result-title", correctWords.length + "개 맞췄어요!");
            var rank = mk("div", "sbw-fri-rank",
              rankTitle(correctWords.length) + (bestStreak >= 3 ? " · 최대 " + bestStreak + "연속" : ""));
            main.append(title, rank);
            [["✅ 정답", correctWords, "is-correct"], ["⏭ 패스", passedWords, "is-pass"]]
              .forEach(function (sec) {
                var box = mk("div", "sbw-fri-result-sec");
                box.appendChild(mk("h3", "", sec[0] + " (" + sec[1].length + ")"));
                var chips = mk("div", "sbw-fri-chips");
                if (sec[1].length) {
                  sec[1].forEach(function (w) { chips.appendChild(mk("span", "sbw-fri-chip " + sec[2], w)); });
                } else {
                  chips.appendChild(mk("span", "sbw-fri-chip is-empty", "없어요"));
                }
                box.appendChild(chips);
                main.appendChild(box);
              });
            window.requestAnimationFrame(function () {
              Core.fitTextInBox(title, main, { min: 36, max: 96, singleLine: true, padX: 0.94, padY: 0.22 });
            });
          }
        });
      }
      function tick() {
        rem--;
        paintHud();
        if (rem <= 3 && rem > 0) Core.audio.warnTick();
        if (rem <= 0) finish();
      }
      function beginPlay() {
        phase = "playing";
        startBtn.style.display = "none";
        passBtn.style.display = "inline-flex";
        pauseBtn.style.display = "inline-flex";
        pauseBtn.textContent = "일시정지";
        okBtn.style.display = "inline-flex";
        if (charSt.mode === "phone") {
          tiltLock = false;
          window.addEventListener("deviceorientation", onTilt);
        }
        paintCard();
        timer = window.setInterval(tick, 1000);
      }
      function resetAll() {
        phase = "ready";
        window.clearInterval(timer);
        window.clearTimeout(cdTimer);
        window.removeEventListener("deviceorientation", onTilt);
        deck = shuffle(fresh.length >= 10 ? fresh : pool);
        idx = 0;
        correctWords = []; passedWords = []; shownWords = [];
        streak = 0; bestStreak = 0;
        rem = charSt.seconds;
        topicTag.textContent = sel.map(function (t) { return t.icon + " " + t.name; }).join(" · ");
        startBtn.style.display = "inline-flex";
        passBtn.style.display = "none";
        pauseBtn.style.display = "none";
        okBtn.style.display = "none";
        paintHud();
        showWord("준비!", "#ffffff");
      }
      startBtn.addEventListener("click", function () {
        if (phase !== "ready") return;
        requestMotion();
        phase = "countdown";
        startBtn.style.display = "none";
        showWord("준비", "#ffffff");
        Core.prepareReadyStart({
          onPhase: function (ph) { if (ph === "ready") showWord("준비", "#ffffff"); },
          onStart: function () { if (phase === "countdown") beginPlay(); }
        });
      });
      pauseBtn.addEventListener("click", function () {
        if (phase === "playing") {
          phase = "paused";
          window.clearInterval(timer);
          pauseBtn.textContent = "계속";
          showWord("일시정지", "#ffffff");
          } else if (phase === "paused") {
          phase = "playing";
          pauseBtn.textContent = "일시정지";
          var card = currentCard();
          if (card) showWord(card.word, "#facc15");
          timer = window.setInterval(tick, 1000);
        }
      });
      passBtn.addEventListener("click", function () { answer("pass"); });
      okBtn.addEventListener("click", function () { answer("correct"); });
      /* 키보드 진행 (옛 화면 기준): 스페이스/엔터/→ 정답, X/← 패스, Esc 종료 */
      function onCharKey(e) {
        if (phase !== "playing" && phase !== "paused") return;
        if (e.code === "Escape") {
          if (phase === "playing" || phase === "paused") { e.preventDefault(); finish(); }
          return;
        }
        if (phase !== "playing") return;
        if (["Space", "Enter", "ArrowRight", "PageDown"].indexOf(e.code) !== -1) {
          e.preventDefault();
          answer("correct");
        } else if (["KeyX", "ArrowLeft", "PageUp"].indexOf(e.code) !== -1) {
          e.preventDefault();
          answer("pass");
        }
      }
      document.addEventListener("keydown", onCharKey);

      var wrap = mk("div", "sbw-fri-char-wrap");
      wrap.append(topicTag, display, guide);
      big.hud.append(hudTime, hudScore);
      big.stage.appendChild(wrap);
      big.foot.append(passBtn, pauseBtn, startBtn, okBtn);
      window.requestAnimationFrame(resetAll);
    }

    /* ── 설정 화면 ── */
    function timeDirectRow(currentSec, min, max, onApply) {
      var row = mk("div", "sbw-fri-direct");
      var minInp = mk("input", "sbe-input sbw-fri-num");
      minInp.type = "number"; minInp.min = "0"; minInp.max = "30"; minInp.inputMode = "numeric";
      minInp.value = String(Math.floor(currentSec / 60));
      minInp.setAttribute("aria-label", "분 직접 입력");
      var secInp = mk("input", "sbe-input sbw-fri-num");
      secInp.type = "number"; secInp.min = "0"; secInp.max = "59"; secInp.inputMode = "numeric";
      secInp.value = String(currentSec % 60);
      secInp.setAttribute("aria-label", "초 직접 입력");
      var apply = mk("button", "sb-btn sbe-chip-btn", "직접 입력 적용");
      apply.type = "button";
      apply.addEventListener("click", function () {
        var total = clampSec((Number(minInp.value) || 0) * 60 + (Number(secInp.value) || 0), min, max, currentSec);
        onApply(total);
      });
      row.append(minInp, mk("span", "sbw-fri-unit", "분"), secInp, mk("span", "sbw-fri-unit", "초"), apply);
      return row;
    }

    function mountDodgeSetting(host, rerender) {
      var c = mk("div", "sb-setting-card");
      var powers = loadPowers();
      var enabledCount = powers.filter(function (p) { return p.enabled; }).length;
      c.appendChild(mk("h3", "sb-setting-card-title",
        "능력 피구 경기 시간 · 능력 " + powers.length + "종 중 " + enabledCount + "종 사용" +
        (enabledCount < 3 ? " (3종 미만이면 기본 26종으로 진행)" : "")));
      var r = mk("div", "sbe-btn-group");
      [120, 180, 240, 300].forEach(function (s) {
        var b = mk("button", "sb-btn sbe-chip-btn" + (dodgeSt.seconds === s ? " is-active" : ""), (s / 60) + "분");
        b.type = "button";
        b.addEventListener("click", function () {
          dodgeSt.seconds = s; saveDodgeSt(); rerender();
        });
        r.appendChild(b);
      });
      var voiceBtn = mk("button", "sb-btn sbe-mode-btn" + (dodgeSt.countVoice ? " is-active" : ""),
        dodgeSt.countVoice ? "🔊 숫자 음성 켜짐" : "🔇 숫자 음성 꺼짐");
      voiceBtn.type = "button";
      voiceBtn.addEventListener("click", function () {
        dodgeSt.countVoice = !dodgeSt.countVoice;
        saveDodgeSt();
        try {
          var audioCfg = JSON.parse(window.localStorage.getItem("dojang-audio-settings-v1") || "{}") || {};
          audioCfg.timerCountVoice = dodgeSt.countVoice;
          window.localStorage.setItem("dojang-audio-settings-v1", JSON.stringify(audioCfg));
        } catch (_e) {}
        rerender();
      });
      r.appendChild(voiceBtn);
      c.append(r, timeDirectRow(dodgeSt.seconds, 10, 1800, function (total) {
        dodgeSt.seconds = total; saveDodgeSt(); rerender();
      }));
      var editBtn = mk("button", "sb-btn sbe-mode-btn" + (powerEditorOpen ? " is-active" : ""),
        powerEditorOpen ? "능력 편집기 닫기" : "✏️ 능력 편집기 (추가·수정·삭제)");
      editBtn.type = "button";
      editBtn.addEventListener("click", function () {
        powerEditorOpen = !powerEditorOpen; rerender();
      });
      c.appendChild(editBtn);
      host.appendChild(c);

      if (powerEditorOpen) {
        if (preservedDrafts.power) {
          host.appendChild(preservedDrafts.power);
          delete preservedDrafts.power;
          return;
        }
        var ec = mk("div", "sb-setting-card sbw-fri-editor-card");
        ec.dataset.draftKey = "power";
        if (window.DodgeEditor && typeof window.DodgeEditor.mount === "function") {
          /* 옛 dodge-editor.js 재사용: 저장 키가 같아 옛 라이브와 편집분이 공유된다 */
          window.DodgeEditor.mount(ec, {
            cards: loadPowers(),
            onSave: function (cards) {
              /* 편집 검증: 사용 중 능력이 3개 미만이면 저장하지 않는다
                 (예외를 던지면 편집기가 초안을 유지한 채 오류를 보여 준다). */
              var list = Array.isArray(cards) ? cards : [];
              var enabledCnt = list.filter(function (x) { return x && x.enabled !== false; }).length;
              if (enabledCnt < 3) {
                throw new Error("사용 중인 능력이 " + enabledCnt + "개예요. 최소 3개 이상 켜 주세요.");
              }
              var seenNames = {};
              for (var ci = 0; ci < list.length; ci++) {
                var nm = String(list[ci] && list[ci].name || "").trim();
                if (!nm) throw new Error("이름이 빈 능력이 있어요. 이름을 입력해 주세요.");
                if (seenNames[nm]) throw new Error("같은 이름의 능력이 있어요: " + nm);
                seenNames[nm] = true;
              }
              savePowers(list);
              delete preservedDrafts.power;
              powerEditorOpen = false;
              rerender();
            },
            onReset: function () {
              savePowers(DEFAULT_POWERS);
              delete preservedDrafts.power;
              powerEditorOpen = false;
              rerender();
            },
            onCancel: function () { delete preservedDrafts.power; powerEditorOpen = false; rerender(); }
          });
        } else {
          ec.appendChild(mk("p", "sbe-hint", "능력 편집기를 불러오지 못했어요. 새로고침 후 다시 열어 주세요."));
        }
        host.appendChild(ec);
      }
    }

    function mountCharSetting(host, rerender) {
      var c = mk("div", "sb-setting-card");
      c.appendChild(mk("h3", "sb-setting-card-title",
        "몸으로 말해요 · 주제 " + topics.length + "종 (여러 개 선택 가능)"));
      var rm = mk("div", "sbe-btn-group");
      [["screen", "📺 큰 화면 모드"], ["phone", "📱 폰 머리 모드"]].forEach(function (p) {
        var b = mk("button", "sb-btn sbe-mode-btn" + (charSt.mode === p[0] ? " is-active" : ""), p[1]);
        b.type = "button";
        b.addEventListener("click", function () {
          charSt.mode = p[0]; saveCharSt(); rerender();
        });
        rm.appendChild(b);
      });
      c.appendChild(rm);
      if (charSt.mode === "phone") {
        c.appendChild(mk("p", "sbe-hint",
          "폰을 이마에 대고 아래로 숙이면 정답, 위로 올리면 패스예요. 센서가 안 되면 큰화면 버튼으로 진행할 수 있어요."));
      }
      /* 추천 조합 레시피 (옛 화면) */
      var recipeRow = mk("div", "sbe-btn-group sbw-recipe-group");
      recipeRow.appendChild(mk("span", "sbw-set-label", "🧪 추천 조합"));
      charRecipes().forEach(function (r) {
        var isOn = charSt.seconds === r.duration
          && charSt.selected.length === r.topics.length
          && r.topics.every(function (id) { return charSt.selected.indexOf(id) !== -1; });
        var rb = mk("button", "sb-btn sbe-chip-btn sbw-recipe-btn" + (isOn ? " is-active" : ""),
          r.name + (r.desc ? " · " + r.desc : ""));
        rb.type = "button";
        rb.setAttribute("aria-pressed", String(isOn));
        rb.addEventListener("click", function () {
          charSt.selected = r.topics.slice();
          charSt.seconds = r.duration;
          saveCharSt();
          rerender();
        });
        recipeRow.appendChild(rb);
      });
      c.appendChild(recipeRow);
      var rt = mk("div", "sbe-btn-group");
      topics.forEach(function (t) {
        var on = charSt.selected.indexOf(t.id) !== -1;
        var b = mk("button", "sb-btn sbe-mode-btn" + (on ? " is-active" : ""),
          t.icon + " " + t.name + " (" + t.words.length + ")");
        b.type = "button";
        b.setAttribute("aria-pressed", String(on));
        b.title = "길게 누르면 주제 수정";
        /* 길게 눌러 수정 (옛 화면 420ms): 짧게 누르면 선택 토글 */
        var pressTimer = null, longPressed = false, startX = 0, startY = 0;
        b.addEventListener("pointerdown", function (e) {
          startX = e.clientX; startY = e.clientY; longPressed = false;
          window.clearTimeout(pressTimer);
          pressTimer = window.setTimeout(function () {
            longPressed = true;
            topicEditId = t.id;
            rerender();
          }, 420);
        });
        b.addEventListener("pointermove", function (e) {
          if (pressTimer && Math.hypot(e.clientX - startX, e.clientY - startY) > 14) {
            window.clearTimeout(pressTimer);
            pressTimer = null;
          }
        });
        ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) {
          b.addEventListener(ev, function () { window.clearTimeout(pressTimer); pressTimer = null; });
        });
        b.addEventListener("contextmenu", function (e) { e.preventDefault(); });
        b.addEventListener("click", function () {
          if (longPressed) { longPressed = false; return; }
          if (on) {
            if (charSt.selected.length <= 1) return;
            charSt.selected = charSt.selected.filter(function (id) { return id !== t.id; });
          } else {
            charSt.selected.push(t.id);
          }
          saveCharSt(); rerender();
        });
        rt.appendChild(b);
      });
      c.appendChild(rt);
      c.appendChild(mk("p", "sbe-hint", "주제를 길게 누르면 바로 수정할 수 있어요."));
      var rs = mk("div", "sbe-btn-group");
      [30, 60, 90, 120].forEach(function (sec) {
        var b = mk("button", "sb-btn sbe-chip-btn" + (charSt.seconds === sec ? " is-active" : ""), sec + "초");
        b.type = "button";
        b.addEventListener("click", function () {
          charSt.seconds = sec; saveCharSt(); rerender();
        });
        rs.appendChild(b);
      });
      c.append(rs, timeDirectRow(charSt.seconds, 10, 600, function (total) {
        charSt.seconds = total; saveCharSt(); rerender();
      }));
      var editRow = mk("div", "sbe-btn-group");
      var newBtn = mk("button", "sb-btn sbe-chip-btn" + (topicEditId === "new" ? " is-active" : ""), "＋ 새 주제");
      newBtn.type = "button";
      newBtn.addEventListener("click", function () {
        topicEditId = topicEditId === "new" ? null : "new"; rerender();
      });
      editRow.appendChild(newBtn);
      selectedTopics().forEach(function (t) {
        var b = mk("button", "sb-btn sbe-chip-btn" + (topicEditId === t.id ? " is-active" : ""),
          "✏️ " + t.name + " 수정");
        b.type = "button";
        b.addEventListener("click", function () {
          topicEditId = topicEditId === t.id ? null : t.id; rerender();
        });
        editRow.appendChild(b);
      });
      /* 최근 단어 리셋: 최근 3판 제외 기록을 지워 같은 단어가 다시 나올 수 있게 한다 */
      var recentCnt = recentWordCount();
      var recentResetBtn = mk("button", "sb-btn sbe-chip-btn",
        "🔄 최근 단어 리셋" + (recentCnt ? " (" + recentCnt + "개 제외 중)" : ""));
      recentResetBtn.type = "button";
      recentResetBtn.disabled = recentCnt === 0;
      recentResetBtn.addEventListener("click", function () {
        try { window.localStorage.setItem(CHAR_RECENT_KEY, JSON.stringify([])); } catch (_e) {}
        rerender();
      });
      editRow.appendChild(recentResetBtn);
      var resetBtn = mk("button", "sb-btn sbe-chip-btn", "기본 주제 복원");
      resetBtn.type = "button";
      var resetArmed = false;
      resetBtn.addEventListener("click", function () {
        if (!resetArmed) {
          /* 확인 없이 사용자 주제가 사라지지 않게 한 번 더 묻는다 */
          resetArmed = true;
          resetBtn.textContent = "내가 만든 주제가 사라져요 · 한 번 더 누르면 복원";
          resetBtn.classList.add("sb-btn-danger");
          return;
        }
        preservedDrafts = {};
        topics = defaultTopics();
        saveTopics(topics);
        charSt.selected = charSt.selected.filter(function (id) {
          return topics.some(function (t) { return t.id === id; });
        });
        if (!charSt.selected.length) charSt.selected = [topics[0].id];
        topicEditId = null;
        saveCharSt(); rerender();
      });
      editRow.appendChild(resetBtn);
      c.appendChild(editRow);
      host.appendChild(c);

      if (topicEditId) {
        var draftNode = preservedDrafts["topic:" + topicEditId];
        if (draftNode) {
          host.appendChild(draftNode);
          delete preservedDrafts["topic:" + topicEditId];
          return;
        }
        var existing = topicEditId === "new" ? null
          : topics.filter(function (t) { return t.id === topicEditId; })[0];
        if (topicEditId !== "new" && !existing) { topicEditId = null; return; }
        var ec = mk("div", "sb-setting-card sbw-topic-editor-card");
        ec.dataset.draftKey = "topic:" + topicEditId;
        ec.appendChild(mk("h3", "sb-setting-card-title",
          existing ? "「" + existing.name + "」 주제 수정" : "새 주제 만들기"));
        var nameInp = mk("input", "sbe-input sbw-fri-topic-name");
        nameInp.type = "text"; nameInp.maxLength = 20;
        nameInp.placeholder = "주제 이름";
        nameInp.value = existing ? existing.name : "";
        var wordsTa = mk("textarea", "sbe-textarea sbw-fri-topic-words");
        wordsTa.rows = 5;
        wordsTa.placeholder = "단어를 쉼표나 줄바꿈으로 나눠 입력 (최소 3개)";
        wordsTa.value = existing ? existing.words.join(", ") : "";
        var msg = mk("p", "sbe-hint", "");
        var btnRow = mk("div", "sbe-btn-group");
        var saveBtn = mk("button", "sb-btn sbe-chip-btn sb-btn-primary", "저장");
        saveBtn.type = "button";
        saveBtn.addEventListener("click", function () {
          var name = nameInp.value.trim();
          var seen = {};
          var words = wordsTa.value.split(/[,\n]/)
            .map(function (w) { return w.trim(); })
            .filter(function (w) { if (!w || seen[w]) return false; seen[w] = true; return true; });
          if (!name) { msg.textContent = "주제 이름을 입력해 주세요."; return; }
          if (words.length < 3) { msg.textContent = "단어를 최소 3개 이상 입력해 주세요."; return; }
          if (existing) {
            existing.name = name;
            existing.words = words;
          } else {
            var nid = "custom-" + Date.now().toString(36);
            topics.push({ id: nid, name: name, icon: "🎭", builtin: false, words: words });
            charSt.selected.push(nid);
          }
          saveTopics(topics);
          saveCharSt();
          delete preservedDrafts["topic:" + topicEditId];
          topicEditId = null;
          rerender();
        });
        btnRow.appendChild(saveBtn);
        if (existing && !existing.builtin) {
          var delBtn = mk("button", "sb-btn sbe-chip-btn sb-btn-danger", "주제 삭제");
          delBtn.type = "button";
          delBtn.addEventListener("click", function () {
            topics = topics.filter(function (t) { return t.id !== existing.id; });
            charSt.selected = charSt.selected.filter(function (id) { return id !== existing.id; });
            if (!charSt.selected.length && topics.length) charSt.selected = [topics[0].id];
            saveTopics(topics);
            saveCharSt();
            delete preservedDrafts["topic:" + topicEditId];
            topicEditId = null;
            rerender();
          });
          btnRow.appendChild(delBtn);
        }
        var cancelBtn = mk("button", "sb-btn sbe-chip-btn", "취소");
        cancelBtn.type = "button";
        cancelBtn.addEventListener("click", function () {
          delete preservedDrafts["topic:" + topicEditId];
          topicEditId = null; rerender();
        });
        btnRow.appendChild(cancelBtn);
        ec.append(nameInp, wordsTa, msg, btnRow);
        host.appendChild(ec);
      }
    }

    return {
      mountSetting: function (host, opts, rerender) {
        if (opts.subId === "dodge" || opts.subId === "charades") {
          activeSub = opts.subId;
          opts.subId = null;
        }
        host.innerHTML = "";
        opts.setFootVisible(true);
        /* 다시 그리기 전에 편집 초안을 떼어 보관한다 */
        function safeRerender() {
          preserveDraft(host);
          rerender();
        }

        var subCard = mk("div", "sb-setting-card");
        var subRow = mk("div", "sbw-subtabs");
        [["dodge", "🏐 능력 피구"], ["charades", "🎭 몸으로 말해요"]].forEach(function (p) {
          var b = mk("button", "sbw-subtab" + (activeSub === p[0] ? " is-active" : ""), p[1]);
          b.type = "button";
          b.addEventListener("click", function () {
            preserveDraft(host);
            activeSub = p[0];
            saveSbPos("fri", activeSub);
            rerender();
          });
          subRow.appendChild(b);
        });
        subCard.appendChild(subRow);
        host.appendChild(subCard);

        if (activeSub === "dodge") mountDodgeSetting(host, safeRerender);
        else mountCharSetting(host, safeRerender);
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
