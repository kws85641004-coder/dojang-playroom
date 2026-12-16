/* =========================================================
   아이퍼스트 플레이룸 — 새 스케치북 홈화면·진입 컨트롤러 (sb-home.js)
   제2·3·4 원칙 준수: 홈화면 → 팝업 배너 → 세팅창(3단) → 큰화면(3단) → 결과 팝업(2단)
   ========================================================= */
(() => {
  'use strict';
  if (!window.SB) return;

  const { els, Audio, openPopup, closePopup, openBigScreen, showResultPopup, fitElementInBox } = window.SB;

  // 카테고리 및 하위 도구 정의 (1단계: 전체 뼈대 + 수업 타이머 시범 연결)
  const CATEGORIES = [
    {
      id: 'equipment',
      title: '장비실',
      icon: '⏱️',
      accent: '#f97316',
      sub: '수업 타이머 · 스톱워치 · 주사위 · 추첨 등',
      items: [
        { id: 'timer', title: '수업 타이머', icon: '⏲️', desc: '분·초 카운트다운', ready: true },
        { id: 'stopwatch', title: '스톱워치', icon: '⏱️', desc: '기록 측정 · 2단계 예정', ready: false },
        { id: 'dice', title: '운동 주사위', icon: '🎲', desc: '주사위 미션 · 2단계 예정', ready: false },
        { id: 'random', title: '추첨·조편성', icon: '🎯', desc: '팀 나누기 · 2단계 예정', ready: false },
        { id: 'games', title: '반응·폭탄 게임', icon: '⚡', desc: '수업 게임 · 2단계 예정', ready: false },
        { id: 'vehicle', title: '차량·QR 도구', icon: '🚌', desc: '도장 도구 · 4단계 예정', ready: false }
      ]
    },
    {
      id: 'weekday',
      title: '요일별 수업',
      icon: '🥋',
      accent: '#dc2626',
      sub: '월(서킷·셔틀) · 화수목금 수업 프로그램',
      items: [
        { id: 'mon', title: '월요일 프로그램', icon: '🔥', desc: '서킷 · 인터벌 · 셔틀런 · 2단계 예정', ready: false },
        { id: 'tue', title: '화요일 품새', icon: '🥋', desc: '품새 지도 · 3단계 예정', ready: false },
        { id: 'wed', title: '수요일 겨루기', icon: '🥊', desc: '심판실 · 경기장 · 3단계 예정', ready: false },
        { id: 'thu', title: '목요일 챌린지', icon: '🏆', desc: '발차기 · 파워배틀 · 3단계 예정', ready: false },
        { id: 'fri', title: '금요일 능력피구', icon: '🏐', desc: '능력 카드 피구 · 3단계 예정', ready: false }
      ]
    },
    {
      id: 'records',
      title: '출석 · 기록',
      icon: '📋',
      accent: '#fbbf24',
      sub: '얼굴 출석 · 측정 기록 · 연간 타임라인',
      items: [
        { id: 'face', title: '얼굴 출석', icon: '📸', desc: '카메라 출석 · 4단계 예정', ready: false },
        { id: 'spec', title: '체력 · 승급 기록', icon: '📊', desc: '개인 기록 관리 · 4단계 예정', ready: false },
        { id: 'timeline', title: '연간 타임라인', icon: '🗓️', desc: '월별 일정 · 4단계 예정', ready: false }
      ]
    }
  ];

  // 제2 원칙: 홈화면 중앙 배너 렌더링
  function renderHome() {
    els.center.innerHTML = `
      <div class="sb-home-grid">
        ${CATEGORIES.map(cat => `
          <button type="button" class="sb-home-banner" data-sb-cat="${cat.id}" style="--sb-accent:${cat.accent}">
            <span class="sb-home-banner-badge">${cat.icon}</span>
            <span class="sb-home-banner-title">${cat.title}</span>
            <span class="sb-home-banner-sub">${cat.sub}</span>
          </button>
        `).join('')}
      </div>
    `;
    els.center.querySelectorAll('[data-sb-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cat = CATEGORIES.find(c => c.id === btn.dataset.sbCat);
        if (cat) openCategoryPopup(cat);
      });
    });
  }

  // 제3 원칙 1번: 중앙 배너 클릭 → 작은 배너 팝업
  function openCategoryPopup(cat) {
    openPopup(`${cat.icon} ${cat.title}`, body => {
      body.innerHTML = `
        <div class="sb-sub-grid">
          ${cat.items.map(item => `
            <button type="button" class="sb-sub-banner" data-sb-item="${item.id}">
              <span class="sb-sub-banner-icon">${item.icon}</span>
              <span class="sb-sub-banner-title">${item.title}</span>
              <span class="sb-sub-banner-desc">${item.desc}</span>
            </button>
          `).join('')}
        </div>
      `;
      body.querySelectorAll('[data-sb-item]').forEach(btn => {
        btn.addEventListener('click', () => {
          closePopup();
          renderSettingScreen(cat, btn.dataset.sbItem);
        });
      });
    });
  }

  // 제3 원칙 2번: 세팅창 (상단: 이전+카테고리 1줄 / 중앙: 세팅창만 / 하단: 화면 전환만)
  function renderSettingScreen(cat, activeItemId) {
    let currentItem = cat.items.find(i => i.id === activeItemId) || cat.items[0];
    let timerState = { minutes: 5, seconds: 0 };

    function paint() {
      els.center.innerHTML = `
        <div class="sb-setting-view">
          <div class="sb-setting-top">
            <button type="button" class="sb-setting-back" id="sbSettingBack">← 이전</button>
            <div class="sb-setting-tabs">
              ${cat.items.map(item => `
                <button type="button" class="sb-setting-tab${item.id === currentItem.id ? ' is-active' : ''}" data-sb-tab="${item.id}">
                  ${item.icon} ${item.title}
                </button>
              `).join('')}
            </div>
          </div>
          <div class="sb-setting-body" id="sbSettingBody"></div>
          <div class="sb-setting-bottom">
            <button type="button" class="sb-launch-btn" id="sbLaunchBtn">화면 전환</button>
          </div>
        </div>
      `;

      els.center.querySelector('#sbSettingBack').addEventListener('click', renderHome);
      els.center.querySelectorAll('[data-sb-tab]').forEach(tab => {
        tab.addEventListener('click', () => {
          currentItem = cat.items.find(i => i.id === tab.dataset.sbTab) || currentItem;
          paint();
        });
      });

      const body = els.center.querySelector('#sbSettingBody');
      if (currentItem.id === 'timer') {
        renderTimerSetting(body, timerState);
      } else {
        body.innerHTML = `
          <div class="sb-timer-setting">
            <div class="sb-field">
              <label>${currentItem.icon} ${currentItem.title}</label>
              <div style="padding:18px 8px;color:#cbd5e1;font-size:16px;font-weight:700;text-align:center;">
                새 스케치북 1단계 공통 틀이 준비되었습니다. 다음 단계에서 이 화면을 그려 넣습니다.
              </div>
            </div>
          </div>
        `;
      }

      els.center.querySelector('#sbLaunchBtn').addEventListener('click', () => {
        if (currentItem.id === 'timer') {
          launchTimerBigScreen(timerState);
        } else {
          launchPlaceholderBigScreen(currentItem);
        }
      });
    }

    paint();
  }

  function renderTimerSetting(body, state) {
    body.innerHTML = `
      <div class="sb-timer-setting">
        <div class="sb-timer-presets">
          ${[1, 3, 5, 10, 15].map(m => `<button type="button" class="sb-btn" data-min="${m}">${m}분</button>`).join('')}
        </div>
        <div class="sb-timer-custom">
          <div class="sb-field">
            <label for="sbTimerMin">분</label>
            <input id="sbTimerMin" type="number" min="0" max="99" value="${state.minutes}">
          </div>
          <div class="sb-field">
            <label for="sbTimerSec">초</label>
            <input id="sbTimerSec" type="number" min="0" max="59" value="${state.seconds}">
          </div>
        </div>
      </div>
    `;
    const minInput = body.querySelector('#sbTimerMin');
    const secInput = body.querySelector('#sbTimerSec');
    const sync = () => {
      state.minutes = Math.max(0, Math.min(99, parseInt(minInput.value, 10) || 0));
      state.seconds = Math.max(0, Math.min(59, parseInt(secInput.value, 10) || 0));
    };
    minInput.addEventListener('input', sync);
    secInput.addEventListener('input', sync);
    body.querySelectorAll('[data-min]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.minutes = parseInt(btn.dataset.min, 10);
        state.seconds = 0;
        minInput.value = state.minutes;
        secInput.value = 0;
      });
    });
  }

  // 제3 원칙 3번 & 4번: 큰화면 (상단 오른쪽 나가기만 / 중앙 최대 / 하단 1줄 중앙) + 결과 팝업
  function launchTimerBigScreen(state) {
    const totalMs = Math.max(1000, (state.minutes * 60 + state.seconds) * 1000);
    let remaining = totalMs;
    let running = false;
    let rafId = null;
    let endAt = 0;
    let clockEl = null;
    let mainBox = null;
    let toggleBtn = null;

    const fmt = ms => {
      const s = Math.max(0, Math.ceil(ms / 1000));
      const m = Math.floor(s / 60);
      const sec = s % 60;
      return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    };

    const stopLoop = () => {
      running = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (toggleBtn) toggleBtn.textContent = '시작';
    };

    const resetTimer = () => {
      stopLoop();
      remaining = totalMs;
      if (clockEl) {
        clockEl.textContent = fmt(remaining);
        fitElementInBox(clockEl, mainBox, 64, 300);
      }
    };

    const tick = () => {
      if (!running) return;
      remaining = Math.max(0, endAt - performance.now());
      if (clockEl) clockEl.textContent = fmt(remaining);
      if (remaining <= 0) {
        stopLoop();
        Audio.endChime();
        showResultPopup(resMain => {
          resMain.innerHTML = `
            <div class="sb-result-title">시간 종료!</div>
            <div class="sb-result-sub">수업 타이머 (${fmt(totalMs)}) 완료</div>
          `;
        });
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    openBigScreen({
      // 제3 원칙 3번: 요청 없으면 상단 왼쪽·중앙은 비우고 오른쪽 '나가기' 버튼만 유지
      renderMain: main => {
        mainBox = main;
        clockEl = document.createElement('div');
        clockEl.className = 'sb-timer-big-clock sb-num';
        clockEl.textContent = fmt(remaining);
        main.appendChild(clockEl);
        requestAnimationFrame(() => fitElementInBox(clockEl, mainBox, 64, 300));
      },
      renderBottom: bottom => {
        toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'sb-btn sb-btn-warn';
        toggleBtn.textContent = '시작';
        toggleBtn.addEventListener('click', () => {
          if (running) {
            stopLoop();
            toggleBtn.textContent = '계속';
          } else {
            if (remaining <= 0) remaining = totalMs;
            running = true;
            endAt = performance.now() + remaining;
            toggleBtn.textContent = '일시정지';
            Audio.tone(880, 0.12);
            rafId = requestAnimationFrame(tick);
          }
        });

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'sb-btn';
        resetBtn.textContent = '처음부터';
        resetBtn.addEventListener('click', resetTimer);

        bottom.append(toggleBtn, resetBtn);
      },
      onExit: stopLoop,
      onRetry: resetTimer
    });
  }

  function launchPlaceholderBigScreen(item) {
    openBigScreen({
      renderMain: main => {
        const title = document.createElement('div');
        title.style.fontSize = '64px';
        title.style.fontWeight = '800';
        title.style.color = '#fde047';
        title.textContent = `${item.icon} ${item.title}`;
        main.appendChild(title);
      },
      renderBottom: bottom => {
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'sb-btn sb-btn-primary';
        okBtn.textContent = '완료 테스트';
        okBtn.addEventListener('click', () => {
          showResultPopup(resMain => {
            resMain.innerHTML = `<div class="sb-result-title">완료!</div><div class="sb-result-sub">${item.title} 결과 팝업 테스트</div>`;
          });
        });
        bottom.appendChild(okBtn);
      }
    });
  }

  renderHome();
})();
