/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 홈·카테고리 팝업·1단계 시범 타이머 (sb-home.js)
 * 기준: RULES.md (v84 / 20261216-sb3)
 * 흐름: 홈화면 → 카테고리 팝업 → 세팅창 → 화면 전환(큰화면) → 시작 → 결과 팝업
 * ========================================================================== */
(function () {
  "use strict";

  var TIMER_STORE_KEY = "ifirst_sb_timer_v3";

  var WIFI_SVG =
    '<svg viewBox="0 0 64 64" fill="none" stroke="#22d3ee" stroke-width="5.5" stroke-linecap="round">' +
    '<path d="M8 24C21.5 11.5 42.5 11.5 56 24"/>' +
    '<path d="M16.5 34C25.5 25.5 38.5 25.5 47.5 34"/>' +
    '<path d="M25 43.5C29 39.8 35 39.8 39 43.5"/>' +
    '<circle cx="32" cy="52" r="3.5" fill="#22d3ee" stroke="none"/>' +
    '</svg>';

  var CATEGORIES = [
    {
      id: "equipment",
      eyebrow: "수업 도구 및 실시간 차량 추적",
      title: "장비실",
      icon: "🧰",
      accent: "#38bdf8",
      gridCols: 4,
      tools: [
        { id: "timer", tab: "타이머", name: "수업 타이머", icon: "⏱️", desc: "운동 / 휴식 카운트다운", ready: true, accent: "#38bdf8" },
        { id: "stopwatch", tab: "스톱워치", name: "스톱워치", icon: "⏲️", desc: "기록 측정 / 10초 알림", ready: false, accent: "#60a5fa" },
        { id: "dice", tab: "주사위", name: "운동 주사위", icon: "🎲", desc: "1개 / 2개 주사위 운동", ready: false, accent: "#a78bfa" },
        { id: "draw", tab: "추첨·조", name: "추첨·조 편성", icon: "🎯", desc: "한 명 뽑기 / 팀 나누기", ready: false, accent: "#f472b6" },
        { id: "reaction", tab: "반응도전", name: "반응 도전", icon: "⚡", desc: "신호 동작 순발력 게임", ready: false, accent: "#facc15" },
        { id: "bomb", tab: "폭탄게임", name: "폭탄 게임", icon: "💣", desc: "랜덤 타이머 폭탄 넘기기", ready: false, accent: "#fb7185" },
        { id: "vehicle", tab: "차량추적", name: "차량 추적", icon: "🚌", desc: "도장 차량 실시간 위치", ready: false, accent: "#34d399" },
        { id: "wifi", tab: "와이파이", name: "와이파이 QR", iconSvg: WIFI_SVG, desc: "초등관 와이파이 접속", ready: false, accent: "#22d3ee" }
      ]
    },
    {
      id: "weekday",
      eyebrow: "월요일부터 금요일까지",
      title: "요일별 수업",
      icon: "🥋",
      accent: "#a855f7",
      gridCols: 3,
      tools: [
        { id: "mon", tab: "월요일", name: "월요일 (체력)", icon: "🏃", desc: "인터벌 / 서킷 / 셔틀런 / 룰렛 / 왕중왕전", ready: false, accent: "#fb923c" },
        { id: "tue", tab: "화요일", name: "화요일 (도구)", icon: "🎯", desc: "요일별 도구 활동 허브", ready: false, accent: "#facc15" },
        { id: "wed", tab: "수요일", name: "수요일 (품새)", icon: "🥋", desc: "기본동작 / 품새 배우기 / 퀴즈", ready: false, accent: "#38bdf8" },
        { id: "thu", tab: "목요일", name: "목요일 (겨루기)", icon: "🔥", desc: "전광판 / 콤보 / 타격 / 보스 / 릴레이", ready: false, accent: "#f43f5e" },
        { id: "fri", tab: "금요일", name: "금요일 (게임)", icon: "🏐", desc: "능력 피구 / 몸으로 말해요", ready: false, accent: "#4ade80" }
      ]
    },
    {
      id: "records",
      eyebrow: "초등관 / 유아관 / 점프스타 / 플러스",
      title: "출석·기록",
      icon: "📋",
      accent: "#22c55e",
      gridCols: 3,
      tools: [
        { id: "attendance", tab: "출석체크", name: "출석 체크", icon: "✅", desc: "월별 구글 시트 출석 관리", ready: false, accent: "#22c55e" },
        { id: "face", tab: "얼굴출석", name: "얼굴출석 키오스크", icon: "📸", desc: "입구 자동 얼굴 인식 출석", ready: false, accent: "#14b8a6" },
        { id: "spec", tab: "스펙쌓기", name: "스펙쌓기", icon: "🏅", desc: "심사 및 행사 이력 / 순위표", ready: false, accent: "#facc15" },
        { id: "jump", tab: "줄넘기", name: "줄넘기 기록실", icon: "🪢", desc: "종목별 최고 기록 / 순위", ready: false, accent: "#38bdf8" },
        { id: "timeline", tab: "타임라인", name: "연간 타임라인", icon: "🗓️", desc: "연도별 도장 행사 기록", ready: false, accent: "#a78bfa" }
      ]
    }
  ];

  var TIMER_PRESETS = [
    { label: "10초", sec: 10 },
    { label: "30초", sec: 30 },
    { label: "1분", sec: 60 },
    { label: "2분", sec: 120 },
    { label: "3분", sec: 180 },
    { label: "5분", sec: 300 }
  ];

  function loadTimerConfig() {
    var fallback = { mode: "work", seconds: 10, countdownBeep: true };
    try {
      var raw = window.localStorage.getItem(TIMER_STORE_KEY);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return {
        mode: parsed.mode === "rest" ? "rest" : "work",
        seconds: Math.max(5, Math.min(3600, Number(parsed.seconds) || 10)),
        countdownBeep: parsed.countdownBeep !== false
      };
    } catch (_e) {
      return fallback;
    }
  }

  function saveTimerConfig(cfg) {
    try {
      window.localStorage.setItem(TIMER_STORE_KEY, JSON.stringify(cfg));
    } catch (_e) {
      // ignore
    }
  }

  function formatMMSS(totalSec) {
    var clamped = Math.max(0, Math.ceil(totalSec));
    var m = Math.floor(clamped / 60);
    var s = clamped % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function getCategory(id) {
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === id) return CATEGORIES[i];
    }
    return CATEGORIES[0];
  }

  function getTool(cat, toolId) {
    for (var i = 0; i < cat.tools.length; i++) {
      if (cat.tools[i].id === toolId) return cat.tools[i];
    }
    return cat.tools[0];
  }

  function boot() {
    if (!window.SB_Core || !window.SB_Core.shouldActivate()) return;
    var stage = window.SB_Core.mount();
    if (!stage) return;

    var state = {
      screen: "home",
      openCategoryId: null,
      categoryId: "equipment",
      toolId: "timer",
      timerConfig: loadTimerConfig(),
      timer: {
        running: false,
        remainingMs: 10000,
        endAt: 0,
        lastWholeSec: 10,
        rafId: 0,
        finished: false,
        exitArmedUntil: 0
      }
    };
    state.timer.remainingMs = state.timerConfig.seconds * 1000;
    state.timer.lastWholeSec = state.timerConfig.seconds;

    function stopTimerLoop() {
      if (state.timer.rafId) {
        window.cancelAnimationFrame(state.timer.rafId);
        state.timer.rafId = 0;
      }
      state.timer.running = false;
    }

    function resetTimerToStandby() {
      stopTimerLoop();
      state.timer.remainingMs = state.timerConfig.seconds * 1000;
      state.timer.lastWholeSec = state.timerConfig.seconds;
      state.timer.finished = false;
      state.timer.exitArmedUntil = 0;
    }

    function renderTopbar() {
      var soundOn = !!window.SB_Core.prefs.soundEnabled;
      var tvSafe = !!window.SB_Core.prefs.tvSafe;
      return (
        '<header class="sb-topbar">' +
        '  <button type="button" class="sb-brand" data-act="go-home" aria-label="아이퍼스트 플레이룸 홈으로">' +
        '    <img class="sb-brand-icon" src="/assets/install/icon-192.png" alt="아이퍼스트">' +
        '    <span class="sb-brand-name">아이퍼스트 플레이룸</span>' +
        '  </button>' +
        '  <div class="sb-topbar-actions">' +
        '    <button type="button" class="sb-btn ' + (soundOn ? "sb-btn--active" : "") + '" data-act="toggle-sound">' +
             (soundOn ? "🔊 소리 켜짐" : "🔇 소리 꺼짐") +
        '    </button>' +
        '    <button type="button" class="sb-btn ' + (tvSafe ? "sb-btn--active" : "") + '" data-act="toggle-tvsafe">' +
             (tvSafe ? "📺 TV 여백 93%" : "📺 TV 여백 끔") +
        '    </button>' +
        '    <button type="button" class="sb-btn" data-act="open-settings">⚙ 설정</button>' +
        '  </div>' +
        '</header>'
      );
    }

    function renderHomeCentral() {
      var cardsHtml = CATEGORIES.map(function (cat) {
        var chipsHtml = cat.tools
          .map(function (t) {
            return '<span class="sb-home-chip">' + t.tab + "</span>";
          })
          .join("");

        return (
          '<button type="button" class="sb-home-card" style="--card-accent:' + cat.accent + '" data-act="open-cat" data-cat="' + cat.id + '">' +
          '  <div class="sb-home-card-top">' +
          '    <div class="sb-home-card-icon" aria-hidden="true">' + cat.icon + '</div>' +
          '    <div class="sb-home-card-eyebrow">' + cat.eyebrow + '</div>' +
          '    <h2 class="sb-home-card-title">' + cat.title + '</h2>' +
          '    <div class="sb-home-chip-list">' + chipsHtml + '</div>' +
          '  </div>' +
          '  <div class="sb-home-card-foot">' +
          '    <span>' + cat.tools.length + '개 메뉴 열기</span>' +
          '    <span class="sb-home-card-arrow" aria-hidden="true">→</span>' +
          '  </div>' +
          '</button>'
        );
      }).join("");

      var popupHtml = "";
      if (state.openCategoryId) {
        var cat = getCategory(state.openCategoryId);
        var colsClass = cat.gridCols === 4 ? "sb-cat-grid--cols-4" : "sb-cat-grid--cols-3";
        var itemsHtml = cat.tools
          .map(function (t) {
            var iconVisual = t.iconSvg ? t.iconSvg : t.icon;
            return (
              '<button type="button" class="sb-cat-item ' + (t.ready ? "" : "is-soon") + '" style="--item-accent:' + t.accent + '" data-act="pick-tool" data-cat="' + cat.id + '" data-tool="' + t.id + '">' +
              '  <span class="sb-cat-item-icon" aria-hidden="true">' + iconVisual + '</span>' +
              '  <span class="sb-cat-item-name">' + t.name + '</span>' +
              '  <span class="sb-cat-item-desc">' + t.desc + '</span>' +
              '</button>'
            );
          })
          .join("");

        popupHtml =
          '<div class="sb-cat-backdrop" data-act="close-cat-bg">' +
          '  <section class="sb-cat-popup" role="dialog" aria-label="' + cat.title + ' 메뉴">' +
          '    <div class="sb-cat-popup-head">' +
          '      <div class="sb-cat-popup-title-wrap">' +
          '        <span class="sb-cat-popup-icon" aria-hidden="true">' + cat.icon + '</span>' +
          '        <h2 class="sb-cat-popup-title">' + cat.title + '</h2>' +
          '      </div>' +
          '      <button type="button" class="sb-btn" data-act="close-cat">닫기 ✕</button>' +
          '    </div>' +
          '    <div class="sb-cat-grid ' + colsClass + '">' + itemsHtml + '</div>' +
          '  </section>' +
          '</div>';
      }

      return '<main class="sb-main"><div class="sb-home-board">' + cardsHtml + '</div>' + popupHtml + '</main>';
    }

    function renderTimerSettingBody() {
      var cfg = state.timerConfig;
      var curMin = Math.floor(cfg.seconds / 60);
      var curSec = cfg.seconds % 60;

      var presetHtml = TIMER_PRESETS.map(function (p) {
        var active = cfg.seconds === p.sec ? "sb-btn--active" : "";
        return (
          '<button type="button" class="sb-btn sb-timer-chip-btn ' + active + '" data-act="timer-preset" data-sec="' + p.sec + '">' +
          p.label +
          '</button>'
        );
      }).join("");

      return (
        '<div class="sb-setting-section">' +
        '  <h3 class="sb-setting-section-title">설정된 시간</h3>' +
        '  <div class="sb-timer-preview">' +
        '    <span class="sb-timer-preview-digits" id="sbTimerPreview">' + formatMMSS(cfg.seconds) + '</span>' +
        '    <div class="sb-timer-direct">' +
        '      <input type="number" class="sb-timer-input" id="sbTimerMinInput" min="0" max="60" value="' + curMin + '" aria-label="분">' +
        '      <span class="sb-timer-unit">분</span>' +
        '      <input type="number" class="sb-timer-input" id="sbTimerSecInput" min="0" max="59" value="' + curSec + '" aria-label="초">' +
        '      <span class="sb-timer-unit">초</span>' +
        '      <button type="button" class="sb-btn sb-btn--accent" data-act="timer-apply-direct">적용</button>' +
        '    </div>' +
        '  </div>' +
        '  <div class="sb-timer-btn-group">' +
        '    <button type="button" class="sb-btn sb-timer-chip-btn" data-act="timer-step" data-delta="-60">− 1분</button>' +
        '    <button type="button" class="sb-btn sb-timer-chip-btn" data-act="timer-step" data-delta="-10">− 10초</button>' +
        '    <button type="button" class="sb-btn sb-timer-chip-btn" data-act="timer-step" data-delta="10">+ 10초</button>' +
        '    <button type="button" class="sb-btn sb-timer-chip-btn" data-act="timer-step" data-delta="60">+ 1분</button>' +
        '  </div>' +
        '</div>' +
        '<div class="sb-setting-section">' +
        '  <h3 class="sb-setting-section-title">빠른 시간 선택</h3>' +
        '  <div class="sb-timer-btn-group">' + presetHtml + '</div>' +
        '</div>' +
        '<div class="sb-setting-section">' +
        '  <h3 class="sb-setting-section-title">수업 모드 및 알림</h3>' +
        '  <div class="sb-timer-btn-group">' +
        '    <button type="button" class="sb-btn sb-timer-mode-btn ' + (cfg.mode === "work" ? "sb-btn--accent" : "") + '" data-act="timer-mode" data-mode="work">🔥 운동 타이머</button>' +
        '    <button type="button" class="sb-btn sb-timer-mode-btn ' + (cfg.mode === "rest" ? "sb-btn--accent" : "") + '" data-act="timer-mode" data-mode="rest">💧 휴식 타이머</button>' +
        '    <button type="button" class="sb-btn sb-timer-mode-btn ' + (cfg.countdownBeep ? "sb-btn--active" : "") + '" data-act="timer-toggle-beep">' +
             (cfg.countdownBeep ? "🔔 3초 카운트음 켜짐" : "🔕 3초 카운트음 꺼짐") +
        '    </button>' +
        '  </div>' +
        '</div>'
      );
    }

    function renderSettingScreen() {
      var cat = getCategory(state.categoryId);
      var tool = getTool(cat, state.toolId);

      var tabsHtml = cat.tools
        .map(function (t) {
          var cls = "sb-setting-tab" + (t.id === tool.id ? " is-active" : "") + (t.ready ? "" : " is-soon");
          return (
            '<button type="button" class="' + cls + '" data-act="switch-tab" data-tool="' + t.id + '">' +
            t.tab +
            '</button>'
          );
        })
        .join("");

      var bodyHtml = tool.id === "timer"
        ? renderTimerSettingBody()
        : '<div class="sb-setting-section">' +
          '  <h3 class="sb-setting-section-title">' + tool.icon + " " + tool.name + '</h3>' +
          '  <div class="sb-setting-row">' +
          '    <span>다음 단계에서 새 스케치북 규격으로 이식 예정입니다. 현재는 수업 타이머를 바로 테스트할 수 있습니다.</span>' +
          '  </div>' +
          '</div>';

      return (
        renderTopbar() +
        '<main class="sb-main">' +
        '  <div class="sb-setting-shell">' +
        '    <div class="sb-setting-top">' +
        '      <button type="button" class="sb-btn sb-setting-back" data-act="setting-back">← 이전</button>' +
        '      <div class="sb-setting-tabs" role="tablist">' + tabsHtml + '</div>' +
        '    </div>' +
        '    <div class="sb-setting-body">' + bodyHtml + '</div>' +
        '    <div class="sb-setting-bottom">' +
        '      <button type="button" class="sb-btn sb-btn--primary sb-launch-btn" data-act="enter-big" ' +
               (tool.ready ? "" : "disabled") + '>화면 전환</button>' +
        '    </div>' +
        '  </div>' +
        '</main>'
      );
    }

    function getTimerDisplayClass() {
      var sec = Math.ceil(state.timer.remainingMs / 1000);
      if (state.timer.running && sec <= 3) return "is-timer-urgent";
      if (state.timer.running && sec <= 10) return "is-timer-warn";
      return state.timerConfig.mode === "rest" ? "is-timer-rest" : "is-timer-work";
    }

    function renderBigScreen() {
      var exitArmed = Date.now() < state.timer.exitArmedUntil;
      var exitLabel = exitArmed ? "한 번 더 누르면 나가기" : "나가기";
      var exitCls = "sb-big-exit" + (exitArmed ? " sb-btn--confirm" : "");
      var mainBtnLabel = state.timer.running ? "일시정지" : "시작";
      var mainBtnCls = state.timer.running ? "sb-btn sb-btn--danger" : "sb-btn sb-btn--primary";

      var resultHtml = "";
      if (state.timer.finished) {
        resultHtml =
          '<div class="sb-result-overlay" role="dialog" aria-modal="true" aria-label="결과">' +
          '  <div class="sb-result-body">' +
          '    <div class="sb-result-title-box" id="sbResultTitleBox">' +
          '      <span class="sb-result-title-text" id="sbResultTitleText">시간 종료!</span>' +
          '    </div>' +
          '  </div>' +
          '  <div class="sb-result-actions">' +
          '    <button type="button" class="sb-btn sb-btn--primary" data-act="result-again">다시</button>' +
          '    <button type="button" class="sb-btn" data-act="result-exit">나가기</button>' +
          '  </div>' +
          '</div>';
      }

      return (
        '<div class="sb-big-shell">' +
        '  <button type="button" class="' + exitCls + '" data-act="big-exit">' + exitLabel + '</button>' +
        '  <div class="sb-big-stage" id="sbBigStage">' +
        '    <span class="sb-big-display is-numeric ' + getTimerDisplayClass() + '" id="sbBigTimerDigits">' +
             formatMMSS(state.timer.remainingMs / 1000) +
        '    </span>' +
        '  </div>' +
        '  <div class="sb-big-controls">' +
        '    <button type="button" class="' + mainBtnCls + '" data-act="timer-toggle">' + mainBtnLabel + '</button>' +
        '    <button type="button" class="sb-btn" data-act="timer-reset">리셋</button>' +
        '  </div>' +
           resultHtml +
        '</div>'
      );
    }

    function fitActiveBigText(force) {
      if (state.screen !== "big") return;
      var stageBox = document.getElementById("sbBigStage");
      var digitsEl = document.getElementById("sbBigTimerDigits");
      if (stageBox && digitsEl) {
        window.SB_Core.fitTextInBox(digitsEl, stageBox, {
          numericOnly: true,
          singleLine: true,
          minSize: 64,
          force: !!force
        });
      }
      if (state.timer.finished) {
        var resTitleBox = document.getElementById("sbResultTitleBox");
        var resTitleText = document.getElementById("sbResultTitleText");
        if (resTitleBox && resTitleText) {
          window.SB_Core.fitTextInBox(resTitleText, resTitleBox, {
            numericOnly: false,
            singleLine: false,
            minSize: 48,
            force: !!force
          });
        }
      }
    }

    function bindSafeAssets() {
      var brandImg = stage.querySelector(".sb-brand-icon");
      if (brandImg && !brandImg.dataset.sbBound) {
        brandImg.dataset.sbBound = "1";
        brandImg.addEventListener("error", function () {
          brandImg.style.display = "none";
        });
      }
    }

    function render() {
      if (state.screen === "home") {
        window.SB_Core.releaseWakeLock();
        stage.innerHTML = renderTopbar() + renderHomeCentral();
      } else if (state.screen === "setting") {
        window.SB_Core.releaseWakeLock();
        stage.innerHTML = renderSettingScreen();
      } else if (state.screen === "big") {
        window.SB_Core.acquireWakeLock();
        stage.innerHTML = renderBigScreen();
        window.requestAnimationFrame(function () {
          fitActiveBigText(true);
        });
      }
      bindSafeAssets();
    }

    function tickTimer() {
      if (!state.timer.running) return;
      var rem = Math.max(0, state.timer.endAt - performance.now());
      state.timer.remainingMs = rem;

      var wholeSec = Math.ceil(rem / 1000);
      if (wholeSec !== state.timer.lastWholeSec) {
        state.timer.lastWholeSec = wholeSec;
        var digitsEl = document.getElementById("sbBigTimerDigits");
        if (digitsEl) {
          digitsEl.textContent = formatMMSS(wholeSec);
          digitsEl.className = "sb-big-display is-numeric " + getTimerDisplayClass();
          fitActiveBigText(false);
        }
        if (state.timerConfig.countdownBeep && wholeSec > 0 && wholeSec <= 3) {
          window.SB_Core.audio.playCountdown(wholeSec);
        }
      }

      if (rem <= 0) {
        stopTimerLoop();
        state.timer.remainingMs = 0;
        state.timer.finished = true;
        window.SB_Core.audio.playFinish();
        render();
        return;
      }

      state.timer.rafId = window.requestAnimationFrame(tickTimer);
    }

    function startOrPauseTimer() {
      if (state.timer.finished) return;
      if (state.timer.running) {
        stopTimerLoop();
        window.SB_Core.audio.playClick();
        render();
        return;
      }
      if (state.timer.remainingMs <= 0) {
        state.timer.remainingMs = state.timerConfig.seconds * 1000;
      }
      state.timer.running = true;
      state.timer.endAt = performance.now() + state.timer.remainingMs;
      state.timer.lastWholeSec = Math.ceil(state.timer.remainingMs / 1000);
      window.SB_Core.audio.playStart();
      render();
      state.timer.rafId = window.requestAnimationFrame(tickTimer);
    }

    stage.addEventListener("click", function (ev) {
      if (ev.target.classList && ev.target.classList.contains("sb-cat-backdrop")) {
        window.SB_Core.audio.playClick();
        state.openCategoryId = null;
        render();
        return;
      }

      var btn = ev.target.closest("[data-act]");
      if (!btn) return;
      var act = btn.getAttribute("data-act");

      if (act === "go-home") {
        window.SB_Core.audio.playClick();
        stopTimerLoop();
        state.screen = "home";
        state.openCategoryId = null;
        render();
        return;
      }

      if (act === "toggle-sound") {
        window.SB_Core.setPref("soundEnabled", !window.SB_Core.prefs.soundEnabled);
        if (window.SB_Core.prefs.soundEnabled) window.SB_Core.audio.playClick();
        render();
        return;
      }

      if (act === "toggle-tvsafe") {
        window.SB_Core.audio.playClick();
        window.SB_Core.setPref("tvSafe", !window.SB_Core.prefs.tvSafe);
        render();
        return;
      }

      if (act === "open-settings") {
        window.SB_Core.audio.playClick();
        window.SB_Core.openSettingsModal(function () {
          render();
        });
        return;
      }

      if (act === "open-cat") {
        window.SB_Core.audio.playClick();
        state.openCategoryId = btn.getAttribute("data-cat");
        render();
        return;
      }

      if (act === "close-cat") {
        window.SB_Core.audio.playClick();
        state.openCategoryId = null;
        render();
        return;
      }

      if (act === "pick-tool") {
        window.SB_Core.audio.playClick();
        var catId = btn.getAttribute("data-cat");
        var toolId = btn.getAttribute("data-tool");
        var cat = getCategory(catId);
        var tool = getTool(cat, toolId);
        if (!tool.ready) {
          window.SB_Core.showToast(tool.name + "은(는) 다음 단계에서 이식됩니다.");
          return;
        }
        state.categoryId = catId;
        state.toolId = toolId;
        state.openCategoryId = null;
        state.screen = "setting";
        render();
        return;
      }

      if (act === "setting-back") {
        window.SB_Core.audio.playClick();
        state.screen = "home";
        state.openCategoryId = state.categoryId;
        render();
        return;
      }

      if (act === "switch-tab") {
        window.SB_Core.audio.playClick();
        var nextId = btn.getAttribute("data-tool");
        var curCat = getCategory(state.categoryId);
        var nextTool = getTool(curCat, nextId);
        if (!nextTool.ready) {
          window.SB_Core.showToast(nextTool.name + "은(는) 다음 단계에서 이식됩니다.");
          return;
        }
        state.toolId = nextId;
        render();
        return;
      }

      if (act === "timer-apply-direct") {
        window.SB_Core.audio.playClick();
        var minEl = document.getElementById("sbTimerMinInput");
        var secEl = document.getElementById("sbTimerSecInput");
        var m = Math.max(0, Math.min(60, parseInt(minEl ? minEl.value : "0", 10) || 0));
        var s = Math.max(0, Math.min(59, parseInt(secEl ? secEl.value : "0", 10) || 0));
        var total = Math.max(5, Math.min(3600, m * 60 + s));
        state.timerConfig.seconds = total;
        saveTimerConfig(state.timerConfig);
        render();
        return;
      }

      if (act === "timer-preset") {
        window.SB_Core.audio.playClick();
        var sec = Number(btn.getAttribute("data-sec")) || 10;
        state.timerConfig.seconds = sec;
        saveTimerConfig(state.timerConfig);
        render();
        return;
      }

      if (act === "timer-step") {
        window.SB_Core.audio.playClick();
        var delta = Number(btn.getAttribute("data-delta")) || 0;
        state.timerConfig.seconds = Math.max(5, Math.min(3600, state.timerConfig.seconds + delta));
        saveTimerConfig(state.timerConfig);
        render();
        return;
      }

      if (act === "timer-mode") {
        window.SB_Core.audio.playClick();
        state.timerConfig.mode = btn.getAttribute("data-mode") === "rest" ? "rest" : "work";
        saveTimerConfig(state.timerConfig);
        render();
        return;
      }

      if (act === "timer-toggle-beep") {
        window.SB_Core.audio.playClick();
        state.timerConfig.countdownBeep = !state.timerConfig.countdownBeep;
        saveTimerConfig(state.timerConfig);
        render();
        return;
      }

      if (act === "enter-big") {
        window.SB_Core.audio.playClick();
        resetTimerToStandby();
        state.screen = "big";
        render();
        return;
      }

      if (act === "big-exit") {
        if (state.timer.running && Date.now() >= state.timer.exitArmedUntil) {
          window.SB_Core.audio.playClick();
          state.timer.exitArmedUntil = Date.now() + 2500;
          render();
          window.setTimeout(function () {
            if (state.screen === "big" && state.timer.running && Date.now() >= state.timer.exitArmedUntil) {
              render();
            }
          }, 2600);
          return;
        }
        window.SB_Core.audio.playClick();
        resetTimerToStandby();
        state.screen = "setting";
        render();
        return;
      }

      if (act === "timer-toggle") {
        startOrPauseTimer();
        return;
      }

      if (act === "timer-reset") {
        window.SB_Core.audio.playClick();
        resetTimerToStandby();
        render();
        return;
      }

      if (act === "result-again") {
        window.SB_Core.audio.playClick();
        resetTimerToStandby();
        render();
        return;
      }

      if (act === "result-exit") {
        window.SB_Core.audio.playClick();
        resetTimerToStandby();
        state.screen = "setting";
        render();
      }
    });

    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
