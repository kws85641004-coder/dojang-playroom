/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 홈·카테고리·라우터 (sb-home.js)
 * 기준: RULES.md (v88 / 20261217-sb7)
 * ========================================================================== */
(function () {
  "use strict";

  var Core = window.SB_Core;
  if (!Core || !Core.isActive) return;

  var WIFI_SVG =
    '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">' +
    '<path d="M10 25C22 14 42 14 54 25" stroke="#38bdf8" stroke-width="5.5" stroke-linecap="round"/>' +
    '<path d="M18 34C26 27 38 27 46 34" stroke="#38bdf8" stroke-width="5.5" stroke-linecap="round"/>' +
    '<path d="M26 43C29.5 40 34.5 40 38 43" stroke="#38bdf8" stroke-width="5.5" stroke-linecap="round"/>' +
    '<circle cx="32" cy="51" r="4.5" fill="#38bdf8"/>' +
    "</svg>";

  var CATEGORIES = [
    {
      id: "equipment",
      title: "장비실",
      eyebrow: "수업 도구 및 실시간 차량 추적",
      icon: "🧰",
      accent: "#38bdf8",
      gridClass: "sb-cat-grid--cols-4",
      items: [
        { id: "timer", short: "타이머", title: "수업 타이머", desc: "운동 / 휴식 카운트다운", icon: "⏱️", accent: "#38bdf8", ready: true },
        { id: "stopwatch", short: "스톱워치", title: "스톱워치", desc: "기록 측정 / 10초 알림", icon: "⏲️", accent: "#60a5fa", ready: true },
        { id: "dice", short: "주사위", title: "운동 주사위", desc: "3D 1개 / 2개 주사위", icon: "🎲", accent: "#a78bfa", ready: true },
        { id: "draw", short: "추첨·조", title: "추첨·조 편성", desc: "한 명 뽑기 / 팀 나누기", icon: "🎯", accent: "#f472b6", ready: true },
        { id: "reaction", short: "반응도전", title: "반응 도전", desc: "신호 동작 순발력 게임", icon: "⚡", accent: "#facc15", ready: true },
        { id: "bomb", short: "폭탄게임", title: "폭탄 게임", desc: "랜덤 타이머 폭탄 넘기기", icon: "💣", accent: "#fb7185", ready: true },
        { id: "vehicle", short: "차량추적", title: "차량 추적", desc: "도장 차량 실시간 위치", icon: "🚌", accent: "#34d399", ready: true },
        { id: "wifi", short: "와이파이", title: "와이파이 QR", desc: "초등관 와이파이 접속", iconHtml: WIFI_SVG, accent: "#22d3ee", ready: true }
      ]
    },
    {
      id: "weekday",
      title: "요일별 수업",
      eyebrow: "월요일부터 금요일까지",
      icon: "🥋",
      accent: "#a78bfa",
      gridClass: "sb-cat-grid--flex3",
      items: [
        { id: "mon", short: "월요일", title: "월요일 (체력)", desc: "인터벌 / 서킷 / 셔틀런 / 룰렛 / 왕중왕전", icon: "🏃", accent: "#f97316", ready: true },
        { id: "tue", short: "화요일", title: "화요일 (도구)", desc: "월·수·목·금 및 장비실 빠른 허브", icon: "🎯", accent: "#facc15", ready: true },
        { id: "wed", short: "수요일", title: "수요일 (품새)", desc: "기본동작 / 배우기 / 퀴즈 / 듣고·보고 / 필수·띠", icon: "🥋", accent: "#38bdf8", ready: true },
        { id: "thu", short: "목요일", title: "목요일 (겨루기)", desc: "전광판 / 콤보 / 타격·파워 / 보스 / 릴레이", icon: "🔥", accent: "#fb7185", ready: true },
        { id: "fri", short: "금요일", title: "금요일 (게임)", desc: "능력 피구 / 몸으로 말해요", icon: "🏐", accent: "#34d399", ready: true }
      ]
    },
    {
      id: "records",
      title: "출석·기록",
      eyebrow: "초등관 / 유아관 / 점프스타 / 플러스",
      icon: "📋",
      accent: "#34d399",
      gridClass: "sb-cat-grid--flex3",
      items: [
        { id: "attendance", short: "출석체크", title: "출석 체크", desc: "월별 출석 확인", icon: "✅", accent: "#34d399", ready: false },
        { id: "face", short: "얼굴출석", title: "얼굴 출석", desc: "키오스크 도착 대기", icon: "📷", accent: "#38bdf8", ready: false },
        { id: "spec", short: "스펙쌓기", title: "스펙쌓기", desc: "행사·심사 순위표", icon: "🏆", accent: "#facc15", ready: false },
        { id: "jump", short: "줄넘기", title: "줄넘기 기록실", desc: "종목별 최고 기록", icon: "🪢", accent: "#a78bfa", ready: true },
        { id: "timeline", short: "타임라인", title: "연간 타임라인", desc: "월별 행사 일정", icon: "🗓️", accent: "#f472b6", ready: false }
      ]
    }
  ];

  var refs = null;
  var activeCleanup = null;
  /* 새로고침해도 보던 화면으로 돌아온다 (같은 탭 세션 안에서만 유지). */
  var POS_KEY = "ifirst_sb_pos_v1";
  function savePos(catId, toolId, subId) {
    try {
      if (!catId) window.sessionStorage.removeItem(POS_KEY);
      else window.sessionStorage.setItem(POS_KEY, JSON.stringify({ cat: catId, tool: toolId, sub: subId || null }));
    } catch (_e) {}
  }
  function loadPos() {
    try {
      var raw = window.sessionStorage.getItem(POS_KEY);
      var pos = raw ? JSON.parse(raw) : null;
      if (!pos || !pos.cat || !pos.tool) return null;
      var cat = CATEGORIES.find(function (c) { return c.id === pos.cat; });
      if (!cat || !cat.items.some(function (i) { return i.id === pos.tool; })) return null;
      return pos;
    } catch (_e) { return null; }
  }

  function clearCleanup() {
    if (typeof activeCleanup === "function") {
      try { activeCleanup(); } catch (_e) {}
      activeCleanup = null;
    }
  }

  function renderHome() {
    savePos(null);
    clearCleanup();
    Core.closeBigScreen();
    refs.main.innerHTML = "";

    var board = document.createElement("div");
    board.className = "sb-home-board";

    CATEGORIES.forEach(function (cat) {
      var card = document.createElement("button");
      card.type = "button";
      card.className = "sb-home-card";
      card.style.setProperty("--card-accent", cat.accent);

      var top = document.createElement("div");
      top.className = "sb-home-card-top";

      var iconBox = document.createElement("div");
      iconBox.className = "sb-home-card-icon";
      iconBox.textContent = cat.icon;

      var eye = document.createElement("div");
      eye.className = "sb-home-card-eyebrow";
      eye.textContent = cat.eyebrow;

      var title = document.createElement("h2");
      title.className = "sb-home-card-title";
      title.textContent = cat.title;

      var chips = document.createElement("div");
      chips.className = "sb-home-chip-list";
      cat.items.forEach(function (item) {
        var chip = document.createElement("span");
        chip.className = "sb-home-chip";
        chip.textContent = item.short;
        chips.appendChild(chip);
      });

      top.append(iconBox, eye, title, chips);

      var foot = document.createElement("div");
      foot.className = "sb-home-card-foot";
      var count = document.createElement("span");
      count.textContent = cat.items.length + "개 메뉴 열기";
      var arrow = document.createElement("span");
      arrow.className = "sb-home-card-arrow";
      arrow.textContent = "→";
      foot.append(count, arrow);

      card.append(top, foot);
      card.addEventListener("click", function () {
        Core.audio.click();
        openCategoryPopup(cat);
      });
      board.appendChild(card);
    });

    refs.main.appendChild(board);
  }

  function openCategoryPopup(cat) {
    var old = refs.main.querySelector(".sb-cat-backdrop");
    if (old) old.remove();

    var backdrop = document.createElement("div");
    backdrop.className = "sb-cat-backdrop";

    var popup = document.createElement("div");
    popup.className = "sb-cat-popup";

    var head = document.createElement("div");
    head.className = "sb-cat-popup-head";

    var titleWrap = document.createElement("div");
    titleWrap.className = "sb-cat-popup-title-wrap";
    var pIcon = document.createElement("span");
    pIcon.className = "sb-cat-popup-icon";
    pIcon.textContent = cat.icon;
    var pTitle = document.createElement("h3");
    pTitle.className = "sb-cat-popup-title";
    pTitle.textContent = cat.title;
    titleWrap.append(pIcon, pTitle);

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sb-btn sb-btn-ghost";
    closeBtn.style.height = "42px";
    closeBtn.textContent = "닫기 ✕";
    closeBtn.addEventListener("click", function () {
      Core.audio.click();
      backdrop.remove();
    });
    head.append(titleWrap, closeBtn);

    var grid = document.createElement("div");
    grid.className = "sb-cat-grid " + (cat.gridClass || "sb-cat-grid--cols-4");

    cat.items.forEach(function (item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sb-cat-item" + (item.ready ? "" : " is-soon");
      btn.style.setProperty("--item-accent", item.accent || cat.accent);

      var ic = document.createElement("div");
      ic.className = "sb-cat-item-icon";
      if (item.iconHtml) {
        ic.innerHTML = item.iconHtml;
      } else {
        ic.textContent = item.icon;
      }

      var nm = document.createElement("div");
      nm.className = "sb-cat-item-name";
      nm.textContent = item.title;

      var ds = document.createElement("div");
      ds.className = "sb-cat-item-desc";
      ds.textContent = item.desc;

      btn.append(ic, nm, ds);
      if (!item.ready) {
        var bdg = document.createElement("span");
        bdg.className = "sb-cat-item-badge";
        bdg.textContent = "4단계 예정";
        btn.appendChild(bdg);
      }

      btn.addEventListener("click", function () {
        Core.audio.click();
        backdrop.remove();
        openToolScreen(cat.id, item.id);
      });
      grid.appendChild(btn);
    });

    popup.append(head, grid);
    backdrop.appendChild(popup);
    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop) {
        Core.audio.click();
        backdrop.remove();
      }
    });
    refs.main.appendChild(backdrop);
  }

  function openToolScreen(categoryId, toolId, subId) {
    var cat = CATEGORIES.find(function (c) { return c.id === categoryId; }) || CATEGORIES[0];
    var current = cat.items.find(function (i) { return i.id === toolId; }) || cat.items[0];
    var currentSub = subId || null;

    function paint() {
      var prevPos = loadPos();
      var keepSub = currentSub || (prevPos && prevPos.cat === cat.id && prevPos.tool === current.id ? prevPos.sub : null);
      savePos(cat.id, current.id, keepSub);
      clearCleanup();
      Core.closeBigScreen();
      refs.main.innerHTML = "";

      var shell = document.createElement("div");
      shell.className = "sb-setting-shell";

      var top = document.createElement("div");
      top.className = "sb-setting-top";

      var backBtn = document.createElement("button");
      backBtn.type = "button";
      backBtn.className = "sb-setting-back";
      backBtn.textContent = "← 이전";
      backBtn.addEventListener("click", function () {
        Core.audio.click();
        renderHome();
      });

      var tabs = document.createElement("div");
      tabs.className = "sb-setting-tabs";
      cat.items.forEach(function (item) {
        var tb = document.createElement("button");
        tb.type = "button";
        tb.className = "sb-setting-tab" + (item.id === current.id ? " is-active" : "");
        tb.textContent = item.short;
        tb.addEventListener("click", function () {
          Core.audio.click();
          current = item;
          currentSub = null;
          paint();
        });
        tabs.appendChild(tb);
      });

      top.append(backBtn, tabs);

      var body = document.createElement("div");
      body.className = "sb-setting-body";

      var foot = document.createElement("div");
      foot.className = "sb-setting-foot";

      var launchBtn = document.createElement("button");
      launchBtn.type = "button";
      launchBtn.className = "sb-btn sb-btn-primary sb-launch-btn";
      launchBtn.textContent = "화면 전환";

      foot.appendChild(launchBtn);
      shell.append(top, body, foot);
      refs.main.appendChild(shell);

      var isHubOnly = cat.id === "weekday" && current.id === "tue";
      if (isHubOnly) {
        foot.style.display = "none";
      }

      if (!current.ready) {
        var soon = document.createElement("div");
        soon.className = "sb-soon-panel";
        var sIcon = document.createElement("div");
        sIcon.style.fontSize = "72px";
        sIcon.textContent = current.icon || "📋";
        var sTitle = document.createElement("div");
        sTitle.style.fontSize = "32px";
        sTitle.style.fontWeight = "800";
        sTitle.style.color = "#ffffff";
        sTitle.textContent = current.title + " — 4단계 이식 예정";
        var sDesc = document.createElement("div");
        sDesc.style.fontSize = "18px";
        sDesc.style.fontWeight = "800";
        sDesc.style.color = "#94a3b8";
        sDesc.textContent = "출석·기록 메뉴는 기존 라이브 화면(설정 → 기존 화면 열기)에서 바로 사용하실 수 있습니다.";
        soon.append(sIcon, sTitle, sDesc);
        body.appendChild(soon);
        launchBtn.disabled = true;
        return;
      }

      Core.ensureModule(cat.id, function (mod) {
        if (!body.isConnected) return;
        activeCleanup = mod.mountSetting(body, {
          toolId: current.id,
          subId: currentSub,
          setFootVisible: function (visible) {
            foot.style.display = visible ? "flex" : "none";
          },
          setLaunchLabel: function (label) {
            launchBtn.textContent = label || "화면 전환";
          },
          launchNow: function (overrideSub) {
            doLaunch(mod, overrideSub);
          }
        });

        function doLaunch(m, overrideSub) {
          if (typeof m.mountBig === "function") {
            /* 큰화면으로 넘어가면 설정 화면의 연결·타이머를 끊는다
               (예: 차량추적 설정 쪽 SSE가 큰화면과 이중으로 도는 문제 방지).
               나가면 paint()가 설정 화면을 다시 마운트한다. */
            clearCleanup();
            m.mountBig({
              toolId: current.id,
              subId: overrideSub || currentSub,
              onExitToSetting: function () {
                paint();
              }
            });
          }
        }

        launchBtn.addEventListener("click", function () {
          Core.audio.click();
          doLaunch(mod, null);
        });
      });
    }

    paint();
  }

  function boot() {
    refs = Core.mountShell(renderHome);
    Core.setOpenToolHandler(openToolScreen);
    var pos = loadPos();
    if (pos) openToolScreen(pos.cat, pos.tool, pos.sub);
    else renderHome();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
