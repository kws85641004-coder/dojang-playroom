/* 아이퍼스트 플레이룸 — 금요일 「몸으로 말해요」 게임 모듈 */
(function (global) {
  'use strict';

  const STORAGE_TOPICS_KEY = 'ifirst_charades_topics_v1';
  const STORAGE_PREFS_KEY = 'ifirst_charades_prefs_v1';
  const STORAGE_RECENT_KEY = 'ifirst_charades_recent_v1';
  const NO_REPEAT_ROUNDS = 3;

  const DEFAULT_TOPICS = [
    {
      id: 'taekwondo', name: '태권도', icon: '🥋', builtin: true,
      words: [
        '앞차기', '돌려차기', '옆차기', '뒤차기', '내려차기', '송판 격파', '품새', '겨루기',
        '기합', '차렷 경례', '도복 입기', '띠 묶기', '줄넘기', '팔굽혀펴기', '윗몸일으키기',
        '앞구르기', '호구 쓰기', '사범님', '관장님', '승급심사', '1등 시상식', '발차기 미트'
      ]
    },
    {
      id: 'animals', name: '동물', icon: '🐯', builtin: true,
      words: [
        '호랑이', '사자', '코끼리', '기린', '원숭이', '펭귄', '캥거루', '개구리',
        '토끼', '거북이', '악어', '뱀', '고릴라', '곰', '강아지', '고양이',
        '닭', '오리', '독수리', '돌고래', '상어', '문어', '꽃게', '타조'
      ]
    },
    {
      id: 'sports', name: '운동·놀이', icon: '🏃', builtin: true,
      words: [
        '축구', '농구', '야구', '수영', '배드민턴', '볼링', '탁구', '줄다리기',
        '피구', '술래잡기', '무궁화 꽃이 피었습니다', '제기차기', '팽이치기', '스키',
        '스케이트', '양궁', '복싱', '씨름', '역도', '골프', '턱걸이', '달리기 경주'
      ]
    },
    {
      id: 'food', name: '음식', icon: '🍔', builtin: true,
      words: [
        '라면', '햄버거', '피자', '치킨', '아이스크림', '수박', '떡볶이', '김밥',
        '스파게티', '솜사탕', '옥수수', '바나나', '핫도그', '만두', '짜장면',
        '탕후루', '붕어빵', '팝콘', '뜨거운 국', '레몬 먹기', '콜라 마시기', '김치'
      ]
    },
    {
      id: 'jobs', name: '직업', icon: '🚒', builtin: true,
      words: [
        '소방관', '경찰관', '의사', '요리사', '선생님', '태권도 사범님', '파일럿', '우주비행사',
        '가수', '마술사', '사진작가', '미용사', '축구선수', '배달원', '버스 기사',
        '치과의사', '화가', '지휘자', '농부', '로봇 과학자'
      ]
    },
    {
      id: 'characters', name: '만화·캐릭터', icon: '🎬', builtin: true,
      words: [
        '해리포터', '뽀로로', '캐치 티니핑', '아기상어', '마리오', '둘리', '스파이더맨',
        '쿵푸팬더', '로빈', '헐크', '미키마우스', '타노스', '도라에몽', '피카츄',
        '펭수', '아이언맨', '엘사', '짱구', '배트맨', '미니언즈', '피노키오', '쿠로미'
      ]
    },
    {
      id: 'daily', name: '일상 동작', icon: '🏠', builtin: true,
      words: [
        '라면 끓이기', '졸기', '버스 타기', '거울 보기', '자전거 타기', '청소기 돌리기',
        '문 열기', '머리 감기', '재채기', '설거지', '게임하기', '하품',
        '양치질', '샤워하기', '우산 쓰기', '사진 찍기', '전화 받기', '신발 끈 묶기',
        '모기 잡기', '엘리베이터 타기', '책 읽기', '배 아플 때'
      ]
    }
  ];

  const RECIPES = [
    {
      name: '🔥 인기 만화 + 일상 꿀잼 조합',
      desc: '만화·캐릭터 + 일상 동작 (60초 · 아이들이 가장 신나해요)',
      topics: ['characters', 'daily'],
      duration: 60
    },
    {
      name: '🥋 태권도장 스페셜',
      desc: '태권도 + 운동·놀이 + 일상 동작 (60초)',
      topics: ['taekwondo', 'sports', 'daily'],
      duration: 60
    },
    {
      name: '🐯 유치부 · 저학년 추천',
      desc: '동물 + 음식 + 만화·캐릭터 (90초 · 쉬운 동작 중심)',
      topics: ['animals', 'food', 'characters'],
      duration: 90
    },
    {
      name: '🎉 올스타 총출동 스피드전',
      desc: '모든 기본 주제 전체 섞기 (90초)',
      topics: DEFAULT_TOPICS.map(t => t.id),
      duration: 90
    }
  ];

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function loadTopics() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_TOPICS_KEY) || 'null');
      if (Array.isArray(saved) && saved.length) {
        return saved.filter(t => t && t.id && t.name && Array.isArray(t.words) && t.words.length);
      }
    } catch (_) {}
    return DEFAULT_TOPICS.map(t => ({ ...t, words: t.words.slice() }));
  }

  function saveTopics(list) {
    try { localStorage.setItem(STORAGE_TOPICS_KEY, JSON.stringify(list)); } catch (_) {}
  }

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        return {
          mode: saved.mode === 'phone' ? 'phone' : 'screen',
          selected: Array.isArray(saved.selected) && saved.selected.length ? saved.selected : ['characters', 'daily'],
          duration: [30, 60, 90, 120].includes(Number(saved.duration)) ? Number(saved.duration) : 60
        };
      }
    } catch (_) {}
    return { mode: 'screen', selected: ['characters', 'daily'], duration: 60 };
  }

  function savePrefs(prefs) {
    try { localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs)); } catch (_) {}
  }

  function loadRecentRounds() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_RECENT_KEY) || '[]');
      if (Array.isArray(saved)) {
        return saved
          .filter(r => Array.isArray(r) && r.length)
          .map(r => r.map(w => String(w || '').trim()).filter(Boolean))
          .slice(-NO_REPEAT_ROUNDS);
      }
    } catch (_) {}
    return [];
  }

  function saveRecentRounds(rounds) {
    try { localStorage.setItem(STORAGE_RECENT_KEY, JSON.stringify(rounds.slice(-NO_REPEAT_ROUNDS))); } catch (_) {}
  }

  /* =========================================================
     Web Audio 게임 효과음 엔진 (정답 · 패스 · 3-2-1 · 종료)
     ========================================================= */
  let sfxCtx = null;
  function getAudioCtx() {
    try {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      if (!sfxCtx || sfxCtx.state === 'closed') sfxCtx = new Ctx();
      if (sfxCtx.state === 'suspended') sfxCtx.resume().catch(() => {});
      return sfxCtx;
    } catch (_) {
      return null;
    }
  }

  function isSoundEnabled() {
    const btn = document.getElementById('soundToggle');
    return !btn || btn.getAttribute('aria-pressed') !== 'false';
  }

  function effectGainScale() {
    const slider = document.getElementById('effectVolumeInput');
    const pct = slider ? Number(slider.value) : 100;
    const clamped = Number.isFinite(pct) ? Math.max(0, Math.min(300, pct)) : 100;
    return Math.min(1.4, (clamped / 100) * 0.45);
  }

  function playTone(freq, startOffset, duration, type = 'triangle', peak = 0.5, slideTo = null) {
    if (!isSoundEnabled()) return;
    const ctx = getAudioCtx();
    const scale = effectGainScale();
    if (!ctx || scale <= 0) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak * scale, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const sfx = {
    countdown(n) {
      if (n > 0) {
        playTone(n === 1 ? 784 : 587, 0, 0.19, 'triangle', 0.65);
      } else {
        // 출발! 경쾌한 팡파르
        playTone(523.25, 0, 0.14, 'triangle', 0.65);
        playTone(659.25, 0.08, 0.16, 'triangle', 0.7);
        playTone(1046.5, 0.16, 0.34, 'triangle', 0.8);
      }
    },
    correct(streak = 1) {
      const boost = Math.min(streak - 1, 6) * 45;
      playTone(587.33 + boost, 0, 0.11, 'triangle', 0.75);
      playTone(880 + boost, 0.075, 0.16, 'triangle', 0.82);
      playTone(1174.66 + boost, 0.145, 0.24, 'sine', 0.7);
    },
    pass() {
      // 재미있는 만화 패스 "우웅~" 슬라이드 사운드
      playTone(420, 0, 0.18, 'sawtooth', 0.42, 210);
      playTone(250, 0.11, 0.22, 'triangle', 0.5, 145);
    },
    tick() {
      playTone(880, 0, 0.07, 'square', 0.28);
    },
    finish() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => playTone(f, i * 0.09, i === 3 ? 0.45 : 0.15, 'triangle', 0.75));
    }
  };

  function mount(hostEl) {
    if (!hostEl) return () => {};
    let topics = loadTopics();
    let prefs = loadPrefs();
    // Ensure selected topics exist
    prefs.selected = prefs.selected.filter(id => topics.some(t => t.id === id));
    if (!prefs.selected.length && topics.length) prefs.selected = [topics[0].id];

    const st = {
      phase: 'setup', // 'setup' | 'countdown' | 'playing' | 'result'
      countdownNum: 3,
      countdownTimer: null,
      tickTimer: null,
      deadline: 0,
      secondsLeft: prefs.duration,
      deck: [],
      deckIndex: 0,
      roundShownWords: new Set(),
      historyCommitted: false,
      correctWords: [],
      passedWords: [],
      streak: 0,
      bestStreak: 0,
      modal: null, // { type: 'edit'|'new'|'recipe', topicId }
      overlayEl: null,
      modalEl: null,
      tiltLock: false,
      gamepadRaf: 0,
      lastPadButtons: [],
      destroyed: false
    };

    const root = document.createElement('section');
    root.className = 'ch-root';
    root.setAttribute('aria-label', '몸으로 말해요 게임');
    hostEl.replaceChildren(root);

    function overlayHost() {
      return document.getElementById('app') || document.body;
    }

    function clearTimers() {
      clearTimeout(st.countdownTimer);
      clearInterval(st.tickTimer);
      st.countdownTimer = null;
      st.tickTimer = null;
      if (st.gamepadRaf) { cancelAnimationFrame(st.gamepadRaf); st.gamepadRaf = 0; }
      global.removeEventListener('deviceorientation', onTilt);
    }

    function removeOverlay() {
      if (st.overlayEl) { st.overlayEl.remove(); st.overlayEl = null; }
    }

    function removeModal() {
      if (st.modalEl) { st.modalEl.remove(); st.modalEl = null; }
      st.modal = null;
    }

    function selectedWordPool() {
      const pool = [];
      const seen = new Set();
      for (const id of prefs.selected) {
        const topic = topics.find(t => t.id === id);
        if (!topic) continue;
        for (const w of topic.words) {
          const clean = String(w || '').trim();
          if (clean && !seen.has(clean)) {
            seen.add(clean);
            pool.push({ word: clean, topic: `${topic.icon || '🎭'} ${topic.name}` });
          }
        }
      }
      return pool;
    }

    function excludedWordSet() {
      const set = new Set();
      for (const round of loadRecentRounds()) {
        for (const w of round) set.add(w);
      }
      return set;
    }

    function buildNonRepeatingDeck(pool) {
      const excluded = excludedWordSet();
      const fresh = pool.filter(item => !excluded.has(item.word));
      const fallback = pool.filter(item => excluded.has(item.word));
      return [...shuffle(fresh), ...shuffle(fallback)];
    }

    function commitRoundHistory() {
      if (st.historyCommitted || !st.roundShownWords || st.roundShownWords.size === 0) return;
      st.historyCommitted = true;
      const next = [...loadRecentRounds(), Array.from(st.roundShownWords)].slice(-NO_REPEAT_ROUNDS);
      saveRecentRounds(next);
    }

    /* ----- Setup Screen ----- */
    function renderSetup() {
      commitRoundHistory();
      removeOverlay();
      clearTimers();
      st.phase = 'setup';
      const pool = selectedWordPool();
      const poolCount = pool.length;
      const excluded = excludedWordSet();
      const excludedInPool = pool.filter(item => excluded.has(item.word)).length;
      const totalExcluded = excluded.size;

      root.innerHTML = `
        <div class="ch-setup-wrap">
          <div class="ch-setup-title">
            <span aria-hidden="true">🎭</span>
            <h2>몸으로 말해요</h2>
          </div>

          <section class="ch-card">
            <h3 class="ch-card-label">어떻게 할까요?</h3>
            <div class="ch-mode-grid">
              <button type="button" class="ch-mode-btn" data-ch-mode="screen" aria-pressed="${prefs.mode === 'screen'}">
                <strong>📺 큰 화면 모드</strong>
                <p>맞추는 친구들은 화면을 등지고, 한 명이 멀리서 몸으로 설명해요. 진행자가 넘겨요.</p>
              </button>
              <button type="button" class="ch-mode-btn" data-ch-mode="phone" aria-pressed="${prefs.mode === 'phone'}">
                <strong>📱 폰 머리 모드</strong>
                <p>폰을 이마에 대고 친구들이 몸으로 설명해요. 폰을 아래로 숙이면 정답, 위로 올리면 패스.</p>
              </button>
            </div>
          </section>

          <section class="ch-card">
            <h3 class="ch-card-label">
              <span>주제 (여러 개 골라요)</span>
              <small>${prefs.selected.length}개 주제 · 새 문제 ${Math.max(0, poolCount - excludedInPool)}/${poolCount}개${totalExcluded ? ` (최근 3판 제외 ${totalExcluded}개)` : ''}</small>
            </h3>
            <div class="ch-topic-pills" id="chTopicPills">
              ${topics.map(t => `
                <button type="button" class="ch-topic-pill" data-ch-topic="${esc(t.id)}" aria-pressed="${prefs.selected.includes(t.id)}">
                  <span aria-hidden="true">${esc(t.icon || '🎭')}</span>
                  <span>${esc(t.name)}</span>
                </button>
              `).join('')}
            </div>
            <div class="ch-topic-tools">
              <button type="button" class="ch-tool-btn" data-ch-action="new-topic">＋ 새 주제</button>
              <button type="button" class="ch-tool-btn" data-ch-action="recipe">🧪 레시피</button>
              <button type="button" class="ch-tool-btn" data-ch-action="edit-selected">✏️ 선택 주제 수정</button>
              <button type="button" class="ch-tool-btn ch-tool-reset" data-ch-action="reset-history" ${totalExcluded === 0 ? 'disabled' : ''}>🔄 리셋${totalExcluded ? ` (${totalExcluded})` : ''}</button>
            </div>
            <p class="ch-topic-hint">주제를 길게 누르면 바로 수정 팝업이 열려요. 나온 문제는 3판 동안 중복 출제되지 않아요 (리셋 버튼으로 초기화).</p>
          </section>

          <section class="ch-card">
            <h3 class="ch-card-label">한 판 시간</h3>
            <div class="ch-time-row">
              ${[30, 60, 90, 120].map(sec => `
                <button type="button" class="ch-time-btn" data-ch-duration="${sec}" aria-pressed="${prefs.duration === sec}">${sec}초</button>
              `).join('')}
            </div>
          </section>

          <button type="button" class="ch-start-btn" data-ch-action="start" ${poolCount === 0 ? 'disabled' : ''}>시작하기</button>
          <p class="ch-key-hint">큰 화면 모드 조작: <b>Space / Enter / → = 정답</b>, <b>X / ← = 못 맞춤(패스)</b> (발표용 리모컨·게임 패드도 돼요)</p>
        </div>
      `;

      bindSetupEvents();
    }

    function bindSetupEvents() {
      root.querySelectorAll('[data-ch-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          prefs.mode = btn.dataset.chMode;
          savePrefs(prefs);
          renderSetup();
        });
      });

      root.querySelectorAll('[data-ch-duration]').forEach(btn => {
        btn.addEventListener('click', () => {
          prefs.duration = Number(btn.dataset.chDuration);
          savePrefs(prefs);
          renderSetup();
        });
      });

      // Topic toggle + direct long-press to open edit popup immediately
      root.querySelectorAll('[data-ch-topic]').forEach(btn => {
        let pressTimer = null;
        let startX = 0;
        let startY = 0;
        let longPressed = false;

        btn.addEventListener('pointerdown', e => {
          startX = e.clientX;
          startY = e.clientY;
          longPressed = false;
          pressTimer = setTimeout(() => {
            longPressed = true;
            openTopicModal('edit', btn.dataset.chTopic);
          }, 420);
        });
        btn.addEventListener('pointermove', e => {
          if (!pressTimer) return;
          if (Math.hypot(e.clientX - startX, e.clientY - startY) > 14) {
            clearTimeout(pressTimer);
            pressTimer = null;
          }
        });
        const finishPress = () => {
          clearTimeout(pressTimer);
          pressTimer = null;
        };
        btn.addEventListener('pointerup', finishPress);
        btn.addEventListener('pointercancel', finishPress);
        btn.addEventListener('contextmenu', e => e.preventDefault());

        btn.addEventListener('click', () => {
          if (longPressed) { longPressed = false; return; }
          const id = btn.dataset.chTopic;
          if (prefs.selected.includes(id)) {
            if (prefs.selected.length > 1) prefs.selected = prefs.selected.filter(x => x !== id);
          } else {
            prefs.selected = [...prefs.selected, id];
          }
          savePrefs(prefs);
          renderSetup();
        });
      });

      root.querySelector('[data-ch-action="new-topic"]')?.addEventListener('click', () => openTopicModal('new'));
      root.querySelector('[data-ch-action="recipe"]')?.addEventListener('click', () => openRecipeModal());
      root.querySelector('[data-ch-action="edit-selected"]')?.addEventListener('click', () => {
        const targetId = prefs.selected[prefs.selected.length - 1] || topics[0]?.id;
        if (targetId) openTopicModal('edit', targetId);
      });
      root.querySelector('[data-ch-action="reset-history"]')?.addEventListener('click', () => {
        saveRecentRounds([]);
        window.playGameSound?.('choose');
        renderSetup();
      });
      root.querySelector('[data-ch-action="start"]')?.addEventListener('click', () => beginCountdown());
    }

    /* ----- Topic & Recipe Modals ----- */
    function openTopicModal(type, topicId = '') {
      removeModal();
      const existing = type === 'edit' ? topics.find(t => t.id === topicId) : null;
      const modalOverlay = document.createElement('div');
      modalOverlay.className = 'ch-modal-overlay';
      modalOverlay.innerHTML = `
        <div class="ch-modal" role="dialog" aria-modal="true" aria-label="${existing ? '주제 수정' : '새 주제 만들기'}">
          <h3>${existing ? `✏️ 「${esc(existing.name)}」 주제 수정` : '＋ 새 주제 만들기'}</h3>
          <label>주제 이름
            <input type="text" id="chTopicNameInp" maxlength="20" value="${esc(existing?.name || '')}" placeholder="예: 우리 도장 친구들">
          </label>
          <label>아이콘 (선택)
            <input type="text" id="chTopicIconInp" maxlength="4" value="${esc(existing?.icon || '⭐')}" placeholder="예: ⭐">
          </label>
          <label>단어 목록 (쉼표 또는 줄바꿈으로 구분 · 최소 3개)
            <textarea id="chTopicWordsInp" placeholder="예: 앞차기, 돌려차기, 사범님, 송판 격파">${esc(existing ? existing.words.join(', ') : '')}</textarea>
          </label>
          <div class="ch-modal-actions">
            ${existing && !existing.builtin ? '<button type="button" class="ch-modal-danger" data-ch-modal-del>주제 삭제</button>' : ''}
            <button type="button" data-ch-modal-close>취소</button>
            <button type="button" class="ch-modal-primary" data-ch-modal-save>저장</button>
          </div>
        </div>
      `;
      modalOverlay.addEventListener('click', e => {
        if (e.target === modalOverlay || e.target.closest('[data-ch-modal-close]')) removeModal();
      });
      modalOverlay.querySelector('[data-ch-modal-save]')?.addEventListener('click', () => {
        const name = (modalOverlay.querySelector('#chTopicNameInp').value || '').trim();
        const icon = (modalOverlay.querySelector('#chTopicIconInp').value || '🎭').trim().slice(0, 4) || '🎭';
        const words = (modalOverlay.querySelector('#chTopicWordsInp').value || '')
          .split(/[\n,]+/)
          .map(s => s.trim())
          .filter(Boolean);
        if (!name) return alert('주제 이름을 입력해 주세요.');
        if (words.length < 3) return alert('단어를 최소 3개 이상 입력해 주세요.');
        if (existing) {
          existing.name = name;
          existing.icon = icon;
          existing.words = [...new Set(words)];
        } else {
          const newId = 'custom-' + Date.now().toString(36);
          topics.push({ id: newId, name, icon, builtin: false, words: [...new Set(words)] });
          prefs.selected = [...new Set([...prefs.selected, newId])];
          savePrefs(prefs);
        }
        saveTopics(topics);
        removeModal();
        renderSetup();
      });
      modalOverlay.querySelector('[data-ch-modal-del]')?.addEventListener('click', () => {
        if (!existing || existing.builtin) return;
        topics = topics.filter(t => t.id !== existing.id);
        prefs.selected = prefs.selected.filter(id => id !== existing.id);
        if (!prefs.selected.length && topics.length) prefs.selected = [topics[0].id];
        saveTopics(topics);
        savePrefs(prefs);
        removeModal();
        renderSetup();
      });
      overlayHost().appendChild(modalOverlay);
      st.modalEl = modalOverlay;
    }

    function openRecipeModal() {
      removeModal();
      const modalOverlay = document.createElement('div');
      modalOverlay.className = 'ch-modal-overlay';
      modalOverlay.innerHTML = `
        <div class="ch-modal" role="dialog" aria-modal="true" aria-label="추천 주제 레시피">
          <h3>🧪 추천 조합 레시피</h3>
          <div class="ch-recipe-list">
            ${RECIPES.map((r, idx) => `
              <button type="button" class="ch-recipe-btn" data-ch-recipe="${idx}">
                <strong>${esc(r.name)}</strong>
                <span>${esc(r.desc)}</span>
              </button>
            `).join('')}
          </div>
          <div class="ch-modal-actions">
            <button type="button" data-ch-modal-close>닫기</button>
          </div>
        </div>
      `;
      modalOverlay.addEventListener('click', e => {
        if (e.target === modalOverlay || e.target.closest('[data-ch-modal-close]')) removeModal();
      });
      modalOverlay.querySelectorAll('[data-ch-recipe]').forEach(btn => {
        btn.addEventListener('click', () => {
          const recipe = RECIPES[Number(btn.dataset.chRecipe)];
          if (!recipe) return;
          prefs.selected = recipe.topics.filter(id => topics.some(t => t.id === id));
          prefs.duration = recipe.duration;
          savePrefs(prefs);
          removeModal();
          renderSetup();
        });
      });
      overlayHost().appendChild(modalOverlay);
      st.modalEl = modalOverlay;
    }

    /* ----- 3초 카운트다운 ----- */
    function ensureStageOverlay() {
      if (!st.overlayEl) {
        const el = document.createElement('div');
        el.className = 'ch-stage-overlay';
        el.setAttribute('data-suppress-game-speech', '');
        overlayHost().appendChild(el);
        st.overlayEl = el;
      }
      return st.overlayEl;
    }

    async function requestMotionIfNeeded() {
      if (prefs.mode !== 'phone') return;
      try {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          await DeviceOrientationEvent.requestPermission();
        }
      } catch (_) {}
    }

    function beginCountdown() {
      const pool = selectedWordPool();
      if (!pool.length) return;
      requestMotionIfNeeded();
      clearTimers();
      st.phase = 'countdown';
      st.deck = buildNonRepeatingDeck(pool);
      st.deckIndex = 0;
      st.roundShownWords = new Set();
      st.historyCommitted = false;
      st.correctWords = [];
      st.passedWords = [];
      st.streak = 0;
      st.bestStreak = 0;
      st.secondsLeft = prefs.duration;
      st.countdownNum = 3;

      const overlay = ensureStageOverlay();
      overlay.classList.remove('fx-correct', 'fx-pass', 'fx-urgent');

      const paintStep = step => {
        if (st.destroyed || st.phase !== 'countdown') return;
        const isGo = step === 0;
        sfx.countdown(step);
        overlay.innerHTML = `
          <div class="ch-hud">
            <div class="ch-hud-left">${prefs.mode === 'phone' ? '📱 폰 머리 모드' : '📺 큰 화면 모드'}</div>
            <div class="ch-hud-timer">${prefs.duration}초</div>
            <div class="ch-hud-right"><button type="button" class="ch-quit-btn" data-ch-quit>취소</button></div>
          </div>
          <div class="ch-countdown-view">
            <span class="ch-countdown-kicker">곧 문제가 나와요!</span>
            <div class="ch-countdown-num${isGo ? ' is-go' : ''}" data-ch-countdown="${isGo ? 'go' : step}">${isGo ? '출발!' : step}</div>
            <p class="ch-countdown-sub">${prefs.mode === 'phone' ? '스마트폰을 이마에 대고 준비하세요!' : '맞추는 친구들은 화면을 등지고 준비하세요!'}</p>
          </div>
        `;
        overlay.querySelector('[data-ch-quit]')?.addEventListener('click', renderSetup);
      };

      paintStep(3);
      st.countdownTimer = setTimeout(() => {
        paintStep(2);
        st.countdownTimer = setTimeout(() => {
          paintStep(1);
          st.countdownTimer = setTimeout(() => {
            paintStep(0);
            st.countdownTimer = setTimeout(() => {
              startRound();
            }, 520);
          }, 950);
        }, 950);
      }, 950);
    }

    /* ----- 게임 진행 ----- */
    function currentCard() {
      if (st.deckIndex >= st.deck.length) {
        st.deck = shuffle(selectedWordPool());
        st.deckIndex = 0;
      }
      return st.deck[st.deckIndex];
    }

    function spawnParticles(container, kind) {
      if (!container) return;
      const colors = kind === 'correct'
        ? ['#34d399', '#fbbf24', '#fde047', '#6ee7b7', '#38bdf8', '#f97316']
        : ['#fb923c', '#f97316', '#fde68a', '#fca5a5'];
      const count = kind === 'correct' ? 24 : 12;
      for (let i = 0; i < count; i++) {
        const p = document.createElement('span');
        p.className = 'ch-particle';
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const dist = (kind === 'correct' ? 140 : 90) + Math.random() * 190;
        p.style.left = '50%';
        p.style.top = '48%';
        p.style.background = colors[i % colors.length];
        p.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
        p.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist)}px`);
        p.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 640)}deg`);
        p.style.setProperty('--dur', `${(0.55 + Math.random() * 0.3).toFixed(2)}s`);
        container.appendChild(p);
        setTimeout(() => p.remove(), 900);
      }
    }

    function triggerActionEffect(kind) {
      const overlay = st.overlayEl;
      if (!overlay) return;
      overlay.classList.remove('fx-correct', 'fx-pass');
      void overlay.offsetWidth;
      overlay.classList.add(kind === 'correct' ? 'fx-correct' : 'fx-pass');

      const wordStage = overlay.querySelector('.ch-word-stage');
      if (wordStage) {
        wordStage.querySelectorAll('.ch-fx-stamp').forEach(n => n.remove());
        const stamp = document.createElement('div');
        stamp.className = `ch-fx-stamp ${kind === 'correct' ? 'is-correct' : 'is-pass'}`;
        stamp.textContent = kind === 'correct'
          ? (st.streak >= 3 ? `🔥 ${st.streak}연속 정답!` : '⭕ 정답! +1')
          : '⏭ 패스!';
        wordStage.appendChild(stamp);
        setTimeout(() => stamp.remove(), 620);
      }
      spawnParticles(overlay.querySelector('.ch-particles'), kind);
    }

    function answerCurrent(kind) {
      if (st.phase !== 'playing') return;
      const card = currentCard();
      if (!card) return;
      if (kind === 'correct') {
        st.correctWords.push(card.word);
        st.streak += 1;
        if (st.streak > st.bestStreak) st.bestStreak = st.streak;
        sfx.correct(st.streak);
      } else {
        st.passedWords.push(card.word);
        st.streak = 0;
        sfx.pass();
      }
      st.deckIndex += 1;
      paintPlayingWord();
      triggerActionEffect(kind);
    }

    function paintPlayingWord() {
      const overlay = st.overlayEl;
      if (!overlay || st.phase !== 'playing') return;
      const card = currentCard();
      if (card?.word) st.roundShownWords.add(card.word);
      const remaining = Math.max(0, st.deck.length - st.deckIndex);

      const hudLeft = overlay.querySelector('#chHudCounts');
      if (hudLeft) {
        hudLeft.innerHTML = `정답 ${st.correctWords.length} · 패스 ${st.passedWords.length}`
          + (st.streak >= 2 ? ` <span class="ch-streak-pill">🔥 ${st.streak}연속</span>` : '');
      }
      const topicTag = overlay.querySelector('#chTopicTag');
      if (topicTag) topicTag.textContent = card.topic;

      const wordEl = overlay.querySelector('#chBigWord');
      if (wordEl) {
        wordEl.className = `ch-big-word${card.word.length >= 7 ? ' is-long' : ''}`;
        wordEl.textContent = card.word;
        // Re-trigger entry pop animation cleanly
        wordEl.style.animation = 'none';
        void wordEl.offsetWidth;
        wordEl.style.animation = '';
      }
      const scoreBig = overlay.querySelector('#chScoreBig');
      if (scoreBig) scoreBig.textContent = String(st.correctWords.length);
      const remainEl = overlay.querySelector('#chRemainCount');
      if (remainEl) remainEl.textContent = `남은 문제 ${remaining}`;
    }

    function startRound() {
      if (st.destroyed) return;
      st.phase = 'playing';
      st.deadline = Date.now() + prefs.duration * 1000;
      st.secondsLeft = prefs.duration;
      const overlay = ensureStageOverlay();

      overlay.innerHTML = `
        <div class="ch-top-progress"><i id="chProgressFill" style="width:100%"></i></div>
        <div class="ch-hud">
          <div class="ch-hud-left" id="chHudCounts">정답 0 · 패스 0</div>
          <div class="ch-hud-timer" id="chHudTimer">${prefs.duration}초</div>
          <div class="ch-hud-right"><button type="button" class="ch-quit-btn" data-ch-quit>그만</button></div>
        </div>
        <div class="ch-word-stage">
          <div class="ch-particles" aria-hidden="true"></div>
          <span class="ch-topic-tag" id="chTopicTag"></span>
          <h1 class="ch-big-word" id="chBigWord"></h1>
          ${prefs.mode === 'phone' ? '<p class="ch-phone-guide">📱 아래로 숙이면 정답 · 위로 올리면 패스 (아래 버튼 터치도 가능)</p>' : ''}
        </div>
        <div class="ch-controls">
          <button type="button" class="ch-action-btn ch-btn-pass" data-ch-pass><kbd>X</kbd><span>못 맞춤</span></button>
          <div class="ch-center-score">
            <span>정답</span>
            <strong id="chScoreBig">0</strong>
            <small id="chRemainCount">남은 문제 ${st.deck.length}</small>
          </div>
          <button type="button" class="ch-action-btn ch-btn-correct" data-ch-correct><kbd>Space</kbd><span>정답</span></button>
        </div>
      `;

      overlay.querySelector('[data-ch-pass]')?.addEventListener('click', () => answerCurrent('pass'));
      overlay.querySelector('[data-ch-correct]')?.addEventListener('click', () => answerCurrent('correct'));
      overlay.querySelector('[data-ch-quit]')?.addEventListener('click', finishRound);
      paintPlayingWord();

      if (prefs.mode === 'phone') {
        st.tiltLock = false;
        global.addEventListener('deviceorientation', onTilt);
      }
      pollGamepad();

      st.tickTimer = setInterval(() => {
        if (st.phase !== 'playing') return;
        const leftMs = Math.max(0, st.deadline - Date.now());
        const sec = Math.ceil(leftMs / 1000);
        const fill = overlay.querySelector('#chProgressFill');
        if (fill) fill.style.width = `${Math.max(0, (leftMs / (prefs.duration * 1000)) * 100)}%`;
        if (sec !== st.secondsLeft) {
          st.secondsLeft = sec;
          const timerEl = overlay.querySelector('#chHudTimer');
          if (timerEl) timerEl.textContent = `${sec}초`;
          overlay.classList.toggle('fx-urgent', sec > 0 && sec <= 10);
          if (sec > 0 && sec <= 10) sfx.tick();
          if (sec <= 0) finishRound();
        }
      }, 100);
    }

    function onTilt(e) {
      if (st.phase !== 'playing') return;
      const beta = Number(e.beta);
      const gamma = Number(e.gamma);
      // Forehead landscape/portrait tilt detection
      const tiltVal = Math.abs(gamma) > 25 ? gamma : beta;
      if (!Number.isFinite(tiltVal)) return;
      if (!st.tiltLock) {
        if (beta > 55 && beta < 125) {
          // Neutral upright on forehead
          return;
        }
        if (beta <= 42 || (gamma < -48 && gamma > -85)) {
          st.tiltLock = true;
          answerCurrent('correct');
        } else if (beta >= 135 || (gamma > 48 && gamma < 85)) {
          st.tiltLock = true;
          answerCurrent('pass');
        }
      } else if (beta > 60 && beta < 118 && Math.abs(gamma) < 30) {
        st.tiltLock = false;
      }
    }

    function pollGamepad() {
      if (st.phase !== 'playing' || st.destroyed) return;
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads && pads[0];
      if (pad && pad.buttons) {
        const pressed = pad.buttons.map(b => Boolean(b?.pressed));
        const justPressed = idx => pressed[idx] && !st.lastPadButtons[idx];
        if (justPressed(0) || justPressed(15)) answerCurrent('correct');
        else if (justPressed(1) || justPressed(14)) answerCurrent('pass');
        st.lastPadButtons = pressed;
      }
      st.gamepadRaf = requestAnimationFrame(pollGamepad);
    }

    function onKeyDown(e) {
      if (st.destroyed || st.phase !== 'playing') return;
      if (['Space', 'Enter', 'ArrowRight', 'PageDown'].includes(e.code)) {
        e.preventDefault();
        answerCurrent('correct');
      } else if (['KeyX', 'ArrowLeft', 'PageUp'].includes(e.code)) {
        e.preventDefault();
        answerCurrent('pass');
      } else if (e.code === 'Escape') {
        e.preventDefault();
        finishRound();
      }
    }
    document.addEventListener('keydown', onKeyDown);

    /* ----- 결과 화면 ----- */
    function rankTitle(count) {
      if (count >= 20) return '👑 전설의 표현왕';
      if (count >= 12) return '🔥 환상의 팀워크';
      if (count >= 6) return '⭐ 몸짓 에이스';
      return '👏 도전 완료!';
    }

    function finishRound() {
      clearTimers();
      commitRoundHistory();
      st.phase = 'result';
      sfx.finish();
      const overlay = ensureStageOverlay();
      overlay.classList.remove('fx-correct', 'fx-pass', 'fx-urgent');

      const correctHtml = st.correctWords.length
        ? st.correctWords.map(w => `<span class="ch-chip-correct">${esc(w)}</span>`).join('')
        : '<span class="ch-result-empty">없어요</span>';
      const passHtml = st.passedWords.length
        ? st.passedWords.map(w => `<span class="ch-chip-pass">${esc(w)}</span>`).join('')
        : '<span class="ch-result-empty">없어요</span>';

      overlay.innerHTML = `
        <div class="ch-particles" id="chResultParticles" aria-hidden="true"></div>
        <div class="ch-result-view">
          <div class="ch-result-inner">
            <div class="ch-result-hero">
              <h2>🎉 ${st.correctWords.length}개 맞췄어요!</h2>
              <span class="ch-result-rank">${rankTitle(st.correctWords.length)}${st.bestStreak >= 3 ? ` · 최대 ${st.bestStreak}연속` : ''}</span>
            </div>

            <section class="ch-result-section">
              <h3>✅ 정답 (${st.correctWords.length})</h3>
              <div class="ch-result-chips">${correctHtml}</div>
            </section>

            <section class="ch-result-section">
              <h3>⏭ 패스 (${st.passedWords.length})</h3>
              <div class="ch-result-chips">${passHtml}</div>
            </section>

            <div class="ch-result-actions">
              <button type="button" class="ch-result-again" data-ch-again>한 번 더</button>
              <button type="button" class="ch-result-back" data-ch-back>설정으로</button>
            </div>
          </div>
        </div>
      `;

      spawnParticles(overlay.querySelector('#chResultParticles'), 'correct');
      overlay.querySelector('[data-ch-again]')?.addEventListener('click', beginCountdown);
      overlay.querySelector('[data-ch-back]')?.addEventListener('click', renderSetup);
    }

    renderSetup();

    return () => {
      st.destroyed = true;
      clearTimers();
      removeOverlay();
      removeModal();
      document.removeEventListener('keydown', onKeyDown);
    };
  }

  global.DojangCharades = { mount, DEFAULT_TOPICS, RECIPES };
})(window);
