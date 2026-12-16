/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 홈·카테고리 팝업·모듈 라우터 (sb-home.js)
 * 기준: RULES.md (v85 / 20261216-sb4)
 * 흐름: 홈화면 → 카테고리 팝업 → 세팅창 → 화면 전환(큰화면) → 시작 → 결과 팝업
 * ========================================================================== */
(function () {
  "use strict";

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
        { id: "stopwatch", tab: "스톱워치", name: "스톱워치", icon: "⏲️", desc: "기록 측정 / 10초 알림", ready: true, accent: "#60a5fa" },
        { id: "dice", tab: "주사위", name: "운동 주사위", icon: "🎲", desc: "1개 / 2개 주사위 운동", ready: true, accent: "#a78bfa" },
        { id: "draw", tab: "추첨·조", name: "추첨·조 편성", icon: "🎯", desc: "한 명 뽑기 / 팀 나누기", ready: true, accent: "#f472b6" },
        { id: "reaction", tab: "반응도전", name: "반응 도전", icon: "⚡", desc: "신호 동작 순발력 게임", ready: true, accent: "#facc15" },
        { id: "bomb", tab: "폭탄게임", name: "폭탄 게임", icon: "💣", desc: "랜덤 타이머 폭탄 넘기기", ready: true, accent: "#fb7185" },
        { id: "vehicle", tab: "차량추적", name: "차량 추적", icon: "🚌", desc: "도장 차량 실시간 위치", ready: true, accent: "#34d399" },
        { id: "wifi", tab: "와이파이", name: "와이파이 QR", iconSvg: WIFI_SVG, desc: "초등관 와이파이 접속", ready: true, accent: "#22d3ee" }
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

    var activeCleanup = null;

    var state = {
      screen: "home",
      openCategoryId: null,
      categoryId: "equipment",
      toolId: "timer"
    };

    function runCleanup() {
      if (typeof activeCleanup === "function") {
        try {
          activeCleanup();
        } catch (_e) {
          // ignore
        }
        activeCleanup = null;
      }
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

      return (
        renderTopbar() +
        '<main class="sb-main">' +
        '  <div class="sb-setting-shell">' +
        '    <div class="sb-setting-top">' +
        '      <button type="button" class="sb-btn sb-setting-back" data-act="setting-back">← 이전</button>' +
        '      <div class="sb-setting-tabs" role="tablist">' + tabsHtml + '</div>' +
        '    </div>' +
        '    <div class="sb-setting-body" id="sbSettingMount">' +
        '      <div class="sb-setting-section">' +
        '        <h3 class="sb-setting-section-title">' + tool.name + ' 준비 중...</h3>' +
        '      </div>' +
        '    </div>' +
        '    <div class="sb-setting-bottom">' +
        '      <button type="button" class="sb-btn sb-btn--primary sb-launch-btn" data-act="enter-big" ' +
               (tool.ready ? "" : "disabled") + '>화면 전환</button>' +
        '    </div>' +
        '  </div>' +
        '</main>'
      );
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

    function mountActiveModule() {
      var mod = window.SB_Core.getModule(state.categoryId);
      if (state.screen === "setting") {
        var host = document.getElementById("sbSettingMount");
        if (host && mod && typeof mod.mountSetting === "function") {
          activeCleanup = mod.mountSetting(host, {
            toolId: state.toolId,
            onEnterBig: function () {
              state.screen = "big";
              render();
            }
          });
        }
      } else if (state.screen === "big") {
        if (mod && typeof mod.mountBig === "function") {
          activeCleanup = mod.mountBig(stage, {
            toolId: state.toolId,
            onExitToSetting: function () {
              state.screen = "setting";
              render();
            }
          });
        }
      }
    }

    function render() {
      runCleanup();
      if (state.screen === "home") {
        window.SB_Core.releaseWakeLock();
        stage.innerHTML = renderTopbar() + renderHomeCentral();
      } else if (state.screen === "setting") {
        window.SB_Core.releaseWakeLock();
        stage.innerHTML = renderSettingScreen();
        mountActiveModule();
      } else if (state.screen === "big") {
        window.SB_Core.acquireWakeLock();
        stage.innerHTML = "";
        mountActiveModule();
      }
      bindSafeAssets();
    }

    window.SB_Core.onModuleReady(function (name) {
      if (name === state.categoryId && (state.screen === "setting" || state.screen === "big")) {
        render();
      }
    });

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

      if (act === "enter-big") {
        window.SB_Core.audio.playClick();
        state.screen = "big";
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
