/* Photo-caption driven Wednesday studio. Load after class-tools.js and poomsae-data.js. */
(function (global) {
  'use strict';
  const TABS = [
    ['basic', '기본동작'], ['learn', '품새 배우기'], ['quiz', '품새 퀴즈'],
    ['listen', '듣고 맞추기'], ['look', '보고 맞추기'],
    ['required', '유급자 필수 동작'], ['belt', '띠 묶는 법'], ['dobok', '도복 정리 방법']
  ];
  const CARE = {
    belt: [
      ['허리에 띠 감기', '띠 가운데를 허리에 대고 감싼 뒤, 양 끝을 앞으로 가져와요.'],
      ['양 끝 맞추기', '양 끝의 길이를 맞추고 꼬인 곳을 펴요.'],
      ['띠 겹쳐 매듭 만들기', '왼쪽 띠 위에 오른쪽 띠를 올려요. 위쪽 띠를 아래에서 위로 넣어 쭉 당겨요.'],
      ['위쪽 띠 내리기', '가운데 매듭이 꼬이지 않았는지 보고, 위로 올라간 띠를 아래로 내려요.'],
      ['아래쪽 띠 구부리기', '아래쪽 띠를 둥글게 구부려요.'],
      ['위쪽 띠 고리에 넣기', '위쪽 띠 끝을 고리에 넣어 통과시켜요.'],
      ['양 끝 당기기', '양 끝을 옆으로 당겨 매듭을 단단하게 만들어요.', 2],
      ['도복 정리하기', '구겨진 도복을 가지런히 정리해요.']
    ],
    dobok: [
      ['상의 펼치기', '도복 상의를 펼쳐 놓아요.'],
      ['소매 접기', '양 소매를 안쪽으로 접어요.'],
      ['바지 올리기', '도복 바지를 상의 위에 올려요.'],
      ['상의 양옆 접기', '상의 양옆을 안쪽으로 접어요.'],
      ['위아래로 반 접기', '도복을 위아래로 반 접어요.'],
      ['한 번 더 접기', '접은 도복을 다시 반으로 접어요.'],
      ['띠 위에 놓기', '띠를 깔고 그 위에 접은 도복을 올려요.'],
      ['띠로 묶기', '띠로 도복을 묶어요.', 2],
      ['가방에 넣기', '묶은 도복을 가방에 넣어요.']
    ]
  };
  const BASICS = [['basic-stance', '서기'], ['basic-block', '막기 1'], ['basic-hand', '막기 2'], ['basic-kick', '차기'], ['basic-other', '치기·지르기']];
  const TAEGEUK_IDS = ['taegeuk-1', 'taegeuk-2', 'taegeuk-3', 'taegeuk-4', 'taegeuk-5', 'taegeuk-6', 'taegeuk-7', 'taegeuk-8'];
  const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
  let active = null;

  function text(v) { return v == null ? '' : String(v); }
  function isAction(card) {
    const isBookend = v => /^(?:차렷(?:자세|동작|서기)?|.*준비(?:자세|동작|서기)?|바로(?:자세|동작)?|쉬어|돌아(?:가기|오기)?|복귀(?:동작)?|끝|종료|마무리(?:동작)?|ready|return|end)(?:\([^)]*\))?$/i.test(text(v).replace(/\s+/g, ''));
    return !!text(card.label).trim() && !isBookend(card.label) && !isBookend(card.step);
  }
  function shuffled(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
    return copy;
  }
  function sourceStep(card, pos) { return text(card.step).trim() ? text(card.step) : text(card.index).trim() ? text(card.index) : String(pos + 1); }
  function leadingStepNumber(card, pos) { const m = /^(\d+)/.exec(sourceStep(card, pos).trim()); return m ? m[1] : ''; }
  function combinedLabel(cards) {
    const names = [];
    cards.forEach(c => { const l = text(c.label).trim(); if (l && names[names.length - 1] !== l) names.push(l); });
    return names.join(' → ') || '동작 이름 확인 필요';
  }
  function combinedStance(cards) {
    const stances = [];
    cards.forEach(c => { const s = text(c.stance).trim(); if (s && stances[stances.length - 1] !== s) stances.push(s); });
    return stances.join(' → ');
  }
  function buildTaegeukEntries(set) {
    const entries = [];
    let actionCount = 0;
    const raw = set?.cards || [];
    for (let i = 0; i < raw.length; i++) {
      const card = raw[i];
      if (!isAction(card)) {
        entries.push({ cards: [card], set, isAction: false, actionNumber: 0, label: text(card.label).trim() || '동작 이름 확인 필요', stance: text(card.stance).trim(), incomplete: !!card.incomplete, uncertain: !!card.uncertain });
        continue;
      }
      const base = leadingStepNumber(card, i);
      const group = [card];
      while (base && i + 1 < raw.length && isAction(raw[i + 1]) && leadingStepNumber(raw[i + 1], i + 1) === base) { i++; group.push(raw[i]); }
      actionCount++;
      entries.push({ cards: group, set, isAction: true, actionNumber: actionCount, label: combinedLabel(group), stance: combinedStance(group), incomplete: group.some(c => c.incomplete), uncertain: group.some(c => c.uncertain) });
    }
    return entries;
  }
  function close() { if (active) { const old = active; active = null; old.dispose(); } }

  function mount(host, options = {}) {
    close();
    if (!host || host.nodeType !== 1) return null;
    const doc = host.ownerDocument;
    const state = {
      tab: TABS.some(([id]) => id === options.tab) ? options.tab : 'learn',
      set: 'taegeuk-1', category: 'all', selected: 0, setPickerOpen: false,
      quizRange: new Set(TAEGEUK_IDS), quizItem: null, quizRevealed: false,
      beatSeconds: 3, running: false, paused: false, phase: '', cue: -1, cueWaitNext: false, sequence: [],
      listenRange: new Set(TAEGEUK_IDS), listenTarget: 'random', listenSetId: '', listenOptions: [], listenLastSetId: '', answer: null, listenStreak: 0,
      lookStarted: false, lookCard: null, lookRevealed: false, lookHistory: [], lookIndex: -1, lookAuto: false, lookSeconds: 3
    };
    let disposed = false, sets = [], timer = null, speechWatchdog = null, dataTimer = null, cancelPrepare = null, generation = 0, galleryScroll = 0;
    let activeUtterance = null;
    let lookRevealTimer = null, lookNextTimer = null;
    const groupedCache = new WeakMap();
    let root, body, heading, filters, nav, resizeObserver, detachObserver;
    const rootListeners = [];

    function node(tag, cls, value) { const el = doc.createElement(tag); if (cls) el.className = cls; if (value != null) el.textContent = text(value); return el; }
    function button(label, cls, action) { const el = node('button', cls, label); el.type = 'button'; el.dataset.suppressGameSpeech = ''; el.addEventListener('click', action); return el; }
    function on(target, type, cb) { target.addEventListener(type, cb); rootListeners.push(() => target.removeEventListener(type, cb)); }
    function findSet(id) { return sets.find(s => s.id === id); }
    function currentSet() { return findSet(state.set); }
    function setTitle(id) { return findSet(id)?.heading || ('태극 ' + id.split('-')[1] + '장'); }
    function taegeukEntries(set) { if (!set) return []; if (!groupedCache.has(set)) groupedCache.set(set, buildTaegeukEntries(set)); return groupedCache.get(set); }
    function entriesForView() {
      if (state.tab === 'learn') return taegeukEntries(currentSet());
      if (state.tab === 'required') {
        const set = findSet('required');
        return (set?.cards || []).map((card, pos) => ({ cards: [card], set, isAction: true, actionNumber: 0, step: sourceStep(card, pos), label: text(card.label) || '동작 이름 확인 필요', stance: text(card.stance), incomplete: !!card.incomplete, uncertain: !!card.uncertain }));
      }
      if (state.tab === 'basic') {
        return BASICS.filter(([id]) => state.category === 'all' || state.category === id).flatMap(([id]) => {
          const set = findSet(id);
          return (set?.cards || []).map((card, pos) => ({ cards: [card], set, isAction: true, actionNumber: 0, step: sourceStep(card, pos), label: text(card.label) || '동작 이름 확인 필요', stance: text(card.stance), incomplete: !!card.incomplete, uncertain: !!card.uncertain }));
        });
      }
      return taegeukEntries(currentSet());
    }
    function basicPool() {
      return BASICS.flatMap(([id]) => (findSet(id)?.cards || []).filter(c => text(c.label).trim() && text(c.image).trim()));
    }
    function questionBank(setObj) { return taegeukEntries(setObj || currentSet()).filter(e => e.isAction); }
    function spokenAction(entry) { return entry.actionNumber + '동작. ' + text(entry.label).replace(/\s*→\s*/g, ', '); }
    function safeImage(value) {
      if (typeof value !== 'string' || !value.trim()) return '';
      try {
        const url = new URL(value, doc.baseURI);
        if (!/^(https?:|file:)$/.test(url.protocol) || url.origin !== new URL(doc.baseURI).origin) return '';
        if (/^\/assets\/poomsae\/taegeuk-[1-8]\/step-\d+\.webp$/.test(url.pathname)) url.searchParams.set('v', '20261210-photo-clean-2');
        if (/^\/assets\/poomsae\/care\/(?:belt|dobok)-\d{2}-[12]\.webp$/.test(url.pathname)) url.searchParams.set('v', '20261210-care-clean-1');
        return url.href;
      } catch (_) { return ''; }
    }
    function photo(card, cls, concealName) {
      const frame = node('div', 'ps-photo ' + (cls || ''));
      const fallback = node('div', 'ps-photo-fallback', '이미지를 확인할 수 없어요');
      fallback.append(node('small', '', '사진 자료를 준비 중이거나 파일을 불러오지 못했어요.'));
      const src = safeImage(card.image);
      if (!src) { frame.append(fallback); return frame; }
      const img = node('img'); img.alt = concealName ? '동작 사진' : text(card.label) || '제출된 동작 사진';
      img.loading = cls === 'ps-thumb' ? 'lazy' : 'eager';
      img.decoding = 'async'; img.draggable = false;
      img.addEventListener('error', () => { img.remove(); if (!fallback.parentNode) frame.append(fallback); }, { once: true });
      img.src = src; frame.append(img); return frame;
    }
    function photoGroup(cards, cls, concealName) {
      if (!Array.isArray(cards) || cards.length <= 1) return photo(cards?.[0] || {}, cls, concealName);
      const group = node('div', 'ps-photo ps-photo-group ' + (cls || ''));
      group.dataset.count = String(cards.length);
      cards.forEach((card, index) => {
        if (index > 0) { const arrow = node('span', 'ps-linked-arrow', '→'); arrow.setAttribute('aria-hidden', 'true'); group.append(arrow); }
        const item = node('div', 'ps-linked-item');
        const imgBox = node('div', 'ps-linked-frame');
        const fallback = node('div', 'ps-photo-fallback', '이미지를 확인할 수 없어요');
        const src = safeImage(card.image);
        if (!src) imgBox.append(fallback);
        else {
          const img = node('img');
          img.alt = concealName ? '연결 동작 사진 ' + (index + 1) : text(card.label) || '연결 동작 사진 ' + (index + 1);
          img.loading = 'eager'; img.decoding = 'async'; img.draggable = false;
          img.addEventListener('error', () => { img.remove(); if (!fallback.parentNode) imgBox.append(fallback); }, { once: true });
          img.src = src; imgBox.append(img);
        }
        item.append(imgBox);
        group.append(item);
      });
      return group;
    }
    function warning(item) { return (!item.incomplete && !item.uncertain) ? null : node('span', 'ps-warning', item.uncertain ? '원본 글씨 확인 필요' : '원본 일부 잘림'); }
    function fit() {
      if (disposed || !root.isConnected) return;
      const top = root.getBoundingClientRect().top;
      root.style.setProperty('--ps-height', Math.max(440, global.innerHeight - Math.max(0, top) - 18) + 'px');
    }
    function clearLookTimers() { clearTimeout(lookRevealTimer); clearTimeout(lookNextTimer); lookRevealTimer = null; lookNextTimer = null; }
    function cancelActiveSpeech() {
      clearTimeout(speechWatchdog); speechWatchdog = null;
      if (activeUtterance) { activeUtterance.onend = null; activeUtterance.onerror = null; activeUtterance = null; }
      try { global.speechSynthesis?.cancel?.(); } catch (_) {}
    }
    function stopAudio(quiet) {
      generation++; clearTimeout(timer); timer = null;
      cancelActiveSpeech();
      if (typeof cancelPrepare === 'function') cancelPrepare(); cancelPrepare = null;
      const wasRunning = state.running;
      state.running = false;
      if (wasRunning) global.clockAudio?.stop?.();
      if (!quiet) state.phase = '일시정지 중이에요. 재시작을 누르면 이어서 들려드려요.';
    }
    function resetListenState() {
      stopAudio(true);
      state.paused = false; state.cue = -1; state.cueWaitNext = false; state.sequence = []; state.listenSetId = ''; state.listenOptions = []; state.answer = null; state.phase = '';
    }
    function resetLookState() {
      clearLookTimers();
      state.lookStarted = false; state.lookCard = null; state.lookRevealed = false; state.lookHistory = []; state.lookIndex = -1;
    }
    function resetExercise() {
      state.selected = 0; state.quizItem = null; state.quizRevealed = false; state.answer = null; state.setPickerOpen = false; galleryScroll = 0;
      resetListenState(); resetLookState();
    }
    function switchTab(tab) { stopAudio(true); clearLookTimers(); state.tab = tab; resetExercise(); render(); }

    /* 공통 기출 범위 선택 UI (1장~8장 다중 선택 + 전체) */
    function renderRangeBar(rangeSet, onChanged) {
      const box = node('div', 'ps-range-bar');
      box.append(node('span', 'ps-range-label', '기출 범위'));
      const btns = node('div', 'ps-range-buttons');
      const allBtn = button('전체', 'ps-range-btn', () => {
        TAEGEUK_IDS.forEach(id => rangeSet.add(id));
        onChanged();
      });
      allBtn.setAttribute('aria-pressed', String(rangeSet.size === TAEGEUK_IDS.length));
      btns.append(allBtn);
      TAEGEUK_IDS.forEach((id, idx) => {
        const b = button((idx + 1) + '장', 'ps-range-btn', () => {
          if (rangeSet.has(id)) {
            if (rangeSet.size <= 1) return; // 최소 1장은 유지
            rangeSet.delete(id);
          } else {
            rangeSet.add(id);
          }
          onChanged();
        });
        b.setAttribute('aria-pressed', String(rangeSet.has(id)));
        btns.append(b);
      });
      box.append(btns);
      return box;
    }

    function renderNavigation() {
      nav.replaceChildren();
      TABS.forEach(([id, label]) => {
        const b = button(label, 'ps-tab', () => switchTab(id)); b.dataset.psTab = id;
        b.setAttribute('aria-pressed', String(state.tab === id)); nav.append(b);
      });
      heading.replaceChildren();
      if (CARE[state.tab]) {
        heading.className = 'ps-heading';
        heading.append(node('h2', '', TABS.find(([id]) => id === state.tab)[1]), node('p', '', CARE[state.tab].length + '단계 · 순서대로 따라 해요.'));
        filters.replaceChildren(); filters.hidden = true;
        return;
      }
      if (state.tab === 'quiz') {
        heading.className = 'ps-heading';
        heading.append(node('h2', '', '품새 퀴즈'), node('p', '', '기출 범위 안에서 랜덤 동작이 나와요. 정답 보기를 누르면 사진이 크게 열려요.'));
        filters.replaceChildren(); filters.hidden = true;
        return;
      }
      if (state.tab === 'listen') {
        heading.className = 'ps-heading';
        heading.append(node('h2', '', '듣고 맞추기'), node('p', '', '동작 안내를 듣고 태극 몇 장인지 객관식에서 맞춰 보세요.'));
        filters.replaceChildren(); filters.hidden = true;
        return;
      }
      if (state.tab === 'look') {
        heading.className = 'ps-heading';
        heading.append(node('h2', '', '보고 맞추기'), node('p', '', '기본동작 사진을 보고 이름을 맞춰 보세요.'));
        filters.replaceChildren(); filters.hidden = true;
        return;
      }
      const title = state.tab === 'basic' ? '기본동작' : state.tab === 'required' ? '유급자 필수 동작' : setTitle(state.set);
      heading.append(node('h2', '', title));
      if (state.tab === 'required') {
        heading.className = 'ps-heading ps-required-banner';
      } else {
        heading.className = 'ps-heading';
        heading.append(node('p', '', state.tab === 'learn' ? '실제 동작은 1번부터 순서대로 세고, 연결 동작은 한 화면에 묶어 보여줘요.' : '사진을 누르면 크게 볼 수 있어요. 원본 번호와 동작 이름을 그대로 따라가요.'));
      }
      filters.replaceChildren(); filters.hidden = state.tab === 'required';
      if (state.tab === 'basic') {
        [['all', '전체'], ...BASICS].forEach(([id, label]) => {
          const b = button(findSet(id)?.heading || label, 'ps-category', () => { state.category = id; state.selected = 0; galleryScroll = 0; render(); });
          b.dataset.psCategory = id; b.setAttribute('aria-pressed', String(state.category === id)); filters.append(b);
        });
        filters.setAttribute('aria-label', '기본동작 종류');
      } else if (state.tab !== 'required') {
        filters.setAttribute('aria-label', '태극 1장부터 8장 선택');
        for (let n = 1; n <= 8; n++) {
          const id = 'taegeuk-' + n;
          const b = button('', 'ps-set-tab', () => { stopAudio(true); state.set = id; resetExercise(); render(); });
          b.append(node('strong', '', n), node('span', '', '장')); b.dataset.psSet = id;
          b.setAttribute('aria-label', '태극 ' + n + '장'); b.setAttribute('aria-pressed', String(state.set === id)); filters.append(b);
        }
      }
    }
    function empty(msg) { body.append(node('p', 'ps-empty', msg)); }

    /* ===== 띠 묶는 법 · 도복 정리 방법 (크게보기 버튼 제거, 2장 나란히 최대 크기) ===== */
    function renderCare() {
      const kind = state.tab, steps = CARE[kind];
      const workspace = node('div', 'ps-care-workspace');
      const gallery = node('ol', 'ps-care-gallery'); gallery.setAttribute('aria-label', '관리 방법 단계 목록');
      const detail = node('article', 'ps-care-detail'); detail.setAttribute('aria-label', '선택한 단계 크게 보기');
      const paths = pos => Array.from({ length: steps[pos][2] || 1 }, (_, v) => '/assets/poomsae/care/' + kind + '-' + String(pos + 1).padStart(2, '0') + '-' + (v + 1) + '.webp');
      function select(pos, reveal) {
        state.selected = Math.max(0, Math.min(pos, steps.length - 1));
        gallery.querySelectorAll('[data-ps-care-step]').forEach((b, i) => {
          b.setAttribute('aria-pressed', String(i === state.selected));
          if (reveal && i === state.selected) {
            const item = b.parentNode;
            if (gallery.scrollWidth > gallery.clientWidth) gallery.scrollLeft = Math.max(0, item.offsetLeft - gallery.offsetLeft - gallery.clientWidth / 2 + item.clientWidth / 2);
            else gallery.scrollTop = Math.max(0, item.offsetTop - gallery.offsetTop - gallery.clientHeight / 2 + item.clientHeight / 2);
          }
        });
        updateDetail();
      }
      steps.forEach(([label], pos) => {
        const item = node('li');
        const b = button('', 'ps-care-card', () => select(pos, false)); b.dataset.psCareStep = String(pos + 1);
        b.setAttribute('aria-label', (pos + 1) + '단계 ' + label);
        b.append(photo({ image: paths(pos)[0], label }, 'ps-thumb'), node('span', 'ps-gallery-number', (pos + 1) + '단계'), node('strong', 'ps-care-label', label));
        item.append(b); gallery.append(item);
      });
      function updateDetail() {
        const [label, caption] = steps[state.selected]; detail.replaceChildren();
        const ordinalEl = node('strong', 'ps-ordinal', (state.selected + 1) + '단계 · ' + steps.length + '단계 중');
        const imgList = paths(state.selected);
        const images = node('div', 'ps-care-photos'); images.dataset.views = String(imgList.length);
        imgList.forEach((image, v) => {
          const imgLabel = (state.selected + 1) + '단계 ' + label + (imgList.length > 1 ? ' · 사진 ' + (v + 1) : '');
          images.append(photo({ image, label: imgLabel }, 'ps-care-photo'));
        });
        const captionBox = node('div', 'ps-care-caption'); captionBox.setAttribute('aria-live', 'polite');
        captionBox.append(node('h3', '', (state.selected + 1) + '. ' + label), node('p', '', caption));
        const controls = node('div', 'ps-detail-controls');
        const prev = button('이전 단계', '', () => select(state.selected - 1, true)); prev.disabled = state.selected === 0; prev.dataset.psPrevious = '';
        const next = button('다음 단계', 'ps-primary', () => select(state.selected + 1, true)); next.disabled = state.selected === steps.length - 1; next.dataset.psNext = '';
        controls.append(prev, node('span', 'ps-position', (state.selected + 1) + ' / ' + steps.length), next);
        detail.append(ordinalEl, images, captionBox, controls);
      }
      workspace.append(gallery, detail); body.append(workspace); select(state.selected, false);
    }

    /* ===== 품새 배우기 · 기본동작 · 유급자 필수 동작 ===== */
    function renderGallery() {
      const entries = entriesForView();
      if (!entries.length) { empty('이 자료의 사진과 동작 이름을 준비 중이에요. 다른 종류를 선택해 주세요.'); return; }
      const learning = state.tab === 'learn';
      const totalActions = learning ? entries.filter(e => e.isAction).length : entries.length;
      state.selected = Math.max(0, Math.min(state.selected, entries.length - 1));
      const workspace = node('div', 'ps-study-workspace' + (learning ? ' ps-learning-workspace' : ''));
      const bottomBar = node('div', 'ps-bottom-bar');
      const gallery = node('div', 'ps-gallery'); gallery.setAttribute('aria-label', '동작 순서 사진 목록');
      const detail = node('article', 'ps-detail'); detail.setAttribute('aria-label', '선택한 동작 크게 보기');
      const prevBtn = button('◀ 이전 동작', 'ps-nav-side ps-nav-prev', () => select(state.selected - 1, true));
      prevBtn.dataset.psPrevious = '';
      const nextBtn = button('다음 동작 ▶', 'ps-primary ps-nav-side ps-nav-next', () => select(state.selected + 1, true));
      nextBtn.dataset.psNext = '';
      bottomBar.append(prevBtn, gallery, nextBtn);
      function select(pos, scrollToCard) {
        state.selected = pos; state.setPickerOpen = false;
        gallery.querySelectorAll('[data-ps-card]').forEach((b, i) => { b.setAttribute('aria-pressed', String(i === pos)); if (i === pos && scrollToCard) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
        updateDetail();
      }
      entries.forEach((entry, pos) => {
        const b = button('', 'ps-gallery-card', () => select(pos, false)); b.dataset.psCard = String(pos);
        b.setAttribute('aria-pressed', String(state.selected === pos));
        const ordinal = learning ? (entry.isAction ? entry.actionNumber + '번' : '') : (entry.step ? entry.step + '번' : '');
        b.setAttribute('aria-label', [ordinal, entry.label, entry.stance].filter(Boolean).join(' · '));
        b.append(photo(entry.cards[0], 'ps-thumb'));
        if (ordinal) b.append(node('span', 'ps-gallery-number', ordinal));
        if (!learning) {
          b.append(node('strong', 'ps-gallery-label', entry.label));
          if (state.tab === 'basic') b.append(node('small', 'ps-gallery-category', entry.set?.heading || BASICS.find(([id]) => id === entry.set?.id)?.[1] || ''));
          if (entry.stance) b.append(node('span', 'ps-gallery-stance', entry.stance));
          const badge = warning(entry); if (badge) b.append(badge);
        }
        gallery.append(b);
      });
      function updateDetail() {
        const entry = entries[state.selected]; detail.replaceChildren();
        prevBtn.disabled = state.selected === 0;
        nextBtn.disabled = state.selected === entries.length - 1;
        const posLabel = learning ? (entry.isAction ? entry.actionNumber + '번 / ' + totalActions + '번' : entry.label) : (entry.step || (state.selected + 1)) + '번 / ' + entries.length + '번';
        const topHeader = node('div', 'ps-study-top');
        const topLeft = node('div', 'ps-study-top-left');
        const ordinalEl = node('span', 'ps-ordinal', learning ? (entry.isAction ? entry.actionNumber + '번' : entry.label) : (entry.step || (state.selected + 1)) + '번');
        ordinalEl.hidden = true;
        /* 품새 배우기: 동작 이름 옆 네모 칸(위치·연결 표시)을 누르면 품새 선택 목록이 열린다 */
        const toggleSetPicker = () => { state.setPickerOpen = !state.setPickerOpen; updateDetail(); };
        let positionEl;
        if (learning) {
          positionEl = button(posLabel, 'ps-position ps-top-position ps-set-picker-toggle', toggleSetPicker);
          positionEl.setAttribute('aria-label', posLabel + ' · 품새 선택 목록 ' + (state.setPickerOpen ? '닫기' : '열기'));
          positionEl.setAttribute('aria-haspopup', 'true');
          positionEl.setAttribute('aria-expanded', String(state.setPickerOpen));
        } else {
          positionEl = node('span', 'ps-position ps-top-position', posLabel);
        }
        topLeft.append(ordinalEl, positionEl);
        const topRight = node('div', 'ps-study-top-right');
        if (learning && entry.isAction && entry.cards.length > 1) {
          const linkedEl = button('연결 ' + entry.cards.length + '동작', 'ps-linked-pill ps-set-picker-toggle', toggleSetPicker);
          linkedEl.setAttribute('aria-label', '연결 ' + entry.cards.length + '동작 · 품새 선택 목록 ' + (state.setPickerOpen ? '닫기' : '열기'));
          linkedEl.setAttribute('aria-haspopup', 'true');
          linkedEl.setAttribute('aria-expanded', String(state.setPickerOpen));
          topRight.append(linkedEl);
        } else if (learning) {
          const pickerEl = button(setTitle(state.set), 'ps-current-set ps-set-picker-toggle', toggleSetPicker);
          pickerEl.setAttribute('aria-label', setTitle(state.set) + ' · 품새 선택 목록 ' + (state.setPickerOpen ? '닫기' : '열기'));
          pickerEl.setAttribute('aria-haspopup', 'true');
          pickerEl.setAttribute('aria-expanded', String(state.setPickerOpen));
          topRight.append(pickerEl);
        }
        const caption = node('div', 'ps-caption ps-top-caption');
        caption.append(node('h3', 'ps-action-label', entry.label));
        if (entry.stance) caption.append(node('p', 'ps-stance', entry.stance));
        else if (state.tab === 'basic' && entry.set?.heading) caption.append(node('p', 'ps-stance', entry.set.heading));
        topHeader.append(topLeft, caption, topRight);
        detail.append(topHeader);
        if (learning && state.setPickerOpen) {
          const picker = node('div', 'ps-set-picker');
          picker.setAttribute('role', 'group');
          picker.setAttribute('aria-label', '품새 선택 목록');
          picker.append(node('span', 'ps-set-picker-title', '품새 선택'));
          TAEGEUK_IDS.forEach((id, idx) => {
            const item = button('태극 ' + (idx + 1) + '장', 'ps-set-picker-item', () => {
              stopAudio(true); state.set = id; resetExercise(); render();
            });
            item.dataset.psPickerSet = id;
            item.setAttribute('aria-pressed', String(state.set === id));
            picker.append(item);
          });
          detail.append(picker);
        }
        detail.append(photoGroup(entry.cards, 'ps-detail-photo', false));
        const badge = warning(entry); if (badge) detail.append(badge);
      }
      workspace.append(detail, bottomBar); body.append(workspace); gallery.scrollTop = galleryScroll;
      gallery.addEventListener('scroll', () => { galleryScroll = gallery.scrollTop; }); updateDetail();
    }

    /* ===== 품새 퀴즈: 기출 범위 내 랜덤 장·동작 -> 중앙 큰 문제 -> 정답 보기 시 사진 크게 + 아래 작은 문제 ===== */
    function quizPool() {
      const selectedIds = TAEGEUK_IDS.filter(id => state.quizRange.has(id));
      const ids = selectedIds.length ? selectedIds : TAEGEUK_IDS;
      return ids.flatMap(id => {
        const setObj = findSet(id);
        return questionBank(setObj).map(entry => ({ setId: id, heading: setTitle(id), entry }));
      });
    }
    function pickQuizItem() {
      const pool = quizPool();
      if (!pool.length) { state.quizItem = null; state.quizRevealed = false; return; }
      const prev = state.quizItem;
      const candidates = prev ? pool.filter(item => !(item.setId === prev.setId && item.entry.actionNumber === prev.entry.actionNumber)) : pool;
      state.quizItem = shuffled(candidates.length ? candidates : pool)[0];
      state.quizRevealed = false;
    }
    function renderQuiz() {
      const pool = quizPool();
      if (!pool.length) { empty('품새 자료를 불러오는 중이에요.'); return; }
      if (!state.quizItem || !state.quizRange.has(state.quizItem.setId)) pickQuizItem();
      const item = state.quizItem;
      const questionText = item.heading + ' ' + item.entry.actionNumber + '번';

      const stage = node('section', 'ps-quiz-stage');
      const card = node('div', 'ps-quiz-card');
      if (!state.quizRevealed) {
        const promptWrap = node('div', 'ps-quiz-prompt-center');
        promptWrap.append(node('div', 'ps-quiz-big-question', questionText));
        card.append(promptWrap);
      } else {
        card.append(photoGroup(item.entry.cards, 'ps-quiz-answer-photo', false));
        const sub = node('div', 'ps-quiz-answer-meta');
        sub.append(node('span', 'ps-quiz-small-question', questionText));
        sub.append(node('strong', 'ps-quiz-answer-name', item.entry.label));
        if (item.entry.stance) sub.append(node('span', 'ps-quiz-answer-stance', item.entry.stance));
        card.append(sub);
      }
      stage.append(card);

      const controls = node('div', 'ps-quiz-controls');
      const revealBtn = button('정답 보기', state.quizRevealed ? 'ps-quiz-btn' : 'ps-primary ps-quiz-btn', () => {
        state.quizRevealed = true;
        global.playGameSound?.('diceWin');
        render();
        const c = root.querySelector('.ps-quiz-card');
        if (c) { c.classList.add('is-reveal-pop'); global.triggerGameFx?.('confetti', c); }
      });
      revealBtn.disabled = state.quizRevealed;
      const nextBtn = button('다음 문제', state.quizRevealed ? 'ps-primary ps-quiz-btn' : 'ps-quiz-btn', () => {
        pickQuizItem();
        render();
      });
      controls.append(revealBtn, nextBtn);
      stage.append(controls);

      stage.append(renderRangeBar(state.quizRange, () => {
        if (!state.quizItem || !state.quizRange.has(state.quizItem.setId)) pickQuizItem();
        render();
      }));
      body.append(stage);
    }

    /* ===== 듣고 맞추기: 동작 음성이 완전히 끝난 뒤 지정 간격(기본 3초, 1~6초) 후 다음 동작 ===== */
    function speakActionAndWait(spokenText, runGen, onFinished) {
      cancelActiveSpeech();
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(speechWatchdog); speechWatchdog = null;
        activeUtterance = null;
        onFinished();
      };
      const audioEnabled = global.dojangAudioSettings?.enabled ? global.dojangAudioSettings.enabled() : true;
      const synth = global.speechSynthesis;
      const Utterance = global.SpeechSynthesisUtterance;
      if (!audioEnabled || !synth || !Utterance) {
        const estMs = Math.max(900, Math.min(3500, spokenText.length * 140));
        speechWatchdog = setTimeout(finish, estMs);
        return;
      }
      try {
        if (synth.paused && typeof synth.resume === 'function') synth.resume();
        const cfg = global.dojangAudioSettings?.get?.() || { speechVolume: 100, speechRate: 1, voiceURI: '' };
        const rate = Number(cfg.speechRate) || 1;
        const u = new Utterance(spokenText);
        u.lang = 'ko-KR';
        u.rate = rate;
        u.pitch = 1.05;
        u.volume = Math.max(0, Math.min(1, (Number(cfg.speechVolume ?? 100)) / 100));
        const voices = synth.getVoices().filter(v => /^ko(?:[-_]|$)/i.test(v.lang || ''));
        const voice = (cfg.voiceURI ? voices.find(v => v.voiceURI === cfg.voiceURI) : null)
          || voices.find(v => v.default && v.localService)
          || voices.find(v => v.localService)
          || voices.find(v => v.default)
          || null;
        if (voice) u.voice = voice;
        activeUtterance = u;
        u.onend = finish;
        u.onerror = finish;
        const watchdogMs = Math.max(4500, Math.ceil((spokenText.length * 240) / rate) + 1800);
        speechWatchdog = setTimeout(finish, watchdogMs);
        synth.speak(u);
      } catch (_) {
        speechWatchdog = setTimeout(finish, 1200);
      }
    }

    function runListenCue(startIndex, runGen) {
      const valid = () => !disposed && state.running && generation === runGen && root.isConnected && state.tab === 'listen';
      function step(index) {
        if (!valid()) return;
        if (index >= state.sequence.length) {
          stopAudio(true);
          state.paused = false;
          state.phase = '모든 동작을 다 들려드렸어요. 알맞은 품새를 골라 주세요!';
          render();
          return;
        }
        state.cue = index;
        state.cueWaitNext = false;
        state.phase = (index + 1) + '번 듣는 중… (' + (index + 1) + ' / ' + state.sequence.length + ')';
        const phaseEl = root.querySelector('[data-ps-listen-phase]');
        if (phaseEl) phaseEl.textContent = state.phase;

        speakActionAndWait(spokenAction(state.sequence[index]), runGen, () => {
          if (!valid()) return;
          if (index + 1 >= state.sequence.length) {
            stopAudio(true);
            state.paused = false;
            state.phase = '모든 동작을 다 들려드렸어요. 알맞은 품새를 골라 주세요!';
            render();
            return;
          }
          state.cueWaitNext = true;
          state.phase = (index + 1) + '번 안내 완료 · ' + state.beatSeconds + '초 뒤 다음 동작';
          const pEl = root.querySelector('[data-ps-listen-phase]');
          if (pEl) pEl.textContent = state.phase;
          timer = setTimeout(() => {
            if (!valid()) return;
            state.cueWaitNext = false;
            step(index + 1);
          }, state.beatSeconds * 1000);
        });
      }
      step(startIndex);
    }

    function startListenQuiz() {
      if (disposed) return;
      const rangeIds = TAEGEUK_IDS.filter(id => state.listenRange.has(id) && questionBank(findSet(id)).length > 0);
      const allAvailable = TAEGEUK_IDS.filter(id => questionBank(findSet(id)).length > 0);
      const poolIds = rangeIds.length ? rangeIds : allAvailable;
      if (!poolIds.length) { state.phase = '품새 자료를 불러오는 중이에요.'; render(); return; }
      stopAudio(true);

      let chosenId = state.listenTarget;
      if (chosenId === 'random' || !allAvailable.includes(chosenId)) {
        const candidates = poolIds.filter(id => id !== state.listenLastSetId);
        chosenId = shuffled(candidates.length ? candidates : poolIds)[0];
      }
      state.listenSetId = chosenId;
      state.listenLastSetId = chosenId;
      state.sequence = questionBank(findSet(chosenId));
      const inRangeWrongs = shuffled(poolIds.filter(id => id !== chosenId));
      const otherWrongs = shuffled(TAEGEUK_IDS.filter(id => id !== chosenId && !inRangeWrongs.includes(id)));
      const wrongs = [...inRangeWrongs, ...otherWrongs].slice(0, 3);
      state.listenOptions = shuffled([chosenId, ...wrongs]);
      state.answer = null;
      state.cue = -1;
      state.cueWaitNext = false;
      state.paused = false;
      state.running = true;
      state.phase = '준비… 곧 동작을 들려드려요';
      const runGen = generation;
      render();
      const valid = () => !disposed && state.running && generation === runGen && root.isConnected && state.tab === 'listen';
      if (typeof global.clockAudio?.prepare === 'function') {
        cancelPrepare = global.clockAudio.prepare(null, {
          gapMs: 1000,
          onPhase(ph) {
            if (!valid()) return;
            state.phase = ph === 'ready' ? '준비' : ph === 'gap' ? '잠시 대기…' : '시작!';
            const phaseEl = root.querySelector('[data-ps-listen-phase]');
            if (phaseEl) phaseEl.textContent = state.phase;
          },
          onStart() { cancelPrepare = null; if (valid()) runListenCue(0, runGen); }
        });
      } else {
        runListenCue(0, runGen);
      }
    }

    function toggleListenPause() {
      if (!state.listenSetId || state.answer != null) return;
      if (state.running) {
        stopAudio(false);
        state.paused = true;
        render();
      } else if (state.paused && state.sequence.length) {
        state.paused = false;
        state.running = true;
        const baseIdx = state.cue >= 0 ? (state.cueWaitNext ? state.cue + 1 : state.cue) : 0;
        const resumeIdx = Math.min(baseIdx, state.sequence.length - 1);
        const runGen = ++generation;
        render();
        runListenCue(resumeIdx, runGen);
      }
    }

    function renderListen() {
      const stage = node('section', 'ps-listen-stage' + (state.answer != null ? ' is-answered' : ''));
      const statusBox = node('div', 'ps-listen-status-box');
      const phaseEl = node('div', 'ps-listen-phase-big', state.phase || '아래 [랜덤 품새 퀴즈] 버튼을 눌러 시작해요');
      phaseEl.setAttribute('role', 'status'); phaseEl.dataset.psListenPhase = '';
      statusBox.append(phaseEl);
      if (state.listenStreak >= 2) {
        statusBox.append(node('span', 'ps-streak-badge', `🔥 ${state.listenStreak}연속 정답!`));
      }
      if (state.answer != null && state.listenSetId) {
        const isCorrect = state.answer === state.listenSetId;
        const fb = node('p', 'ps-listen-feedback ' + (isCorrect ? 'is-ok' : 'is-no'), isCorrect ? '🎉 정답이에요! ' + setTitle(state.listenSetId) + '이에요!' : '😅 아쉬워요! 정답은 ' + setTitle(state.listenSetId) + '이에요.');
        fb.setAttribute('role', 'status');
        statusBox.append(fb);
      }
      stage.append(statusBox);

      const choices = node('div', 'ps-listen-choices');
      if (state.listenOptions.length) {
        state.listenOptions.forEach((id, idx) => {
          const b = button('', 'ps-listen-choice', () => {
            if (state.answer != null) return;
            state.answer = id;
            state.paused = false;
            stopAudio(true);
            const ok = state.answer === state.listenSetId;
            state.listenStreak = ok ? (state.listenStreak || 0) + 1 : 0;
            state.phase = ok ? '🎉 정답 확인 완료!' : '정답을 확인해 보세요!';
            global.playGameSound?.(ok ? 'diceWin' : 'wrong');
            render();
            if (ok) {
              const target = root.querySelector('.ps-listen-stage');
              global.triggerGameFx?.('confetti', target);
            }
          });
          b.append(node('span', 'ps-choice-num', String(idx + 1)), node('strong', '', setTitle(id)));
          b.setAttribute('aria-pressed', String(state.answer === id));
          if (state.answer != null) {
            b.disabled = true;
            if (id === state.listenSetId) b.classList.add('is-correct');
            else if (id === state.answer) b.classList.add('is-wrong');
          }
          choices.append(b);
        });
      } else {
        for (let i = 1; i <= 4; i++) {
          const placeholder = node('div', 'ps-listen-choice-placeholder');
          placeholder.append(node('span', 'ps-choice-num', String(i)), node('strong', '', '태극 ?장'));
          choices.append(placeholder);
        }
      }
      stage.append(choices);

      const bar = node('div', 'ps-listen-bar');
      const startLabel = () => state.listenTarget === 'random' ? '랜덤 품새 퀴즈' : setTitle(state.listenTarget) + ' 듣기 시작';
      const startBtn = button(startLabel(), 'ps-primary ps-listen-start', startListenQuiz);

      const targetSelect = node('select', 'ps-listen-select');
      targetSelect.dataset.suppressGameSpeech = '';
      targetSelect.setAttribute('aria-label', '출제 품새 선택');
      const randOpt = node('option', '', '품새 선택: 랜덤'); randOpt.value = 'random'; randOpt.selected = state.listenTarget === 'random';
      targetSelect.append(randOpt);
      TAEGEUK_IDS.forEach((id, idx) => {
        const o = node('option', '', (idx + 1) + '장 직접 선택'); o.value = id; o.selected = state.listenTarget === id;
        targetSelect.append(o);
      });
      targetSelect.addEventListener('change', () => { state.listenTarget = targetSelect.value; startBtn.textContent = startLabel(); });

      const pauseBtn = button(state.paused ? '재시작' : '일시정지', 'ps-listen-btn', toggleListenPause);
      pauseBtn.disabled = (!state.running && !state.paused) || state.answer != null;

      const resetBtn = button('초기화', 'ps-listen-btn', () => { resetListenState(); render(); });

      const paceSelect = node('select', 'ps-listen-select');
      paceSelect.dataset.suppressGameSpeech = '';
      paceSelect.setAttribute('aria-label', '동작 끝난 뒤 간격 선택');
      [1, 2, 3, 4, 5, 6].forEach(sec => {
        const o = node('option', '', '간격 ' + sec + '초'); o.value = sec; o.selected = sec === state.beatSeconds;
        paceSelect.append(o);
      });
      paceSelect.addEventListener('change', () => { state.beatSeconds = Number(paceSelect.value); });

      bar.append(startBtn, targetSelect, pauseBtn, resetBtn, paceSelect);
      stage.append(bar);
      stage.append(renderRangeBar(state.listenRange, () => render()));
      body.append(stage);
    }

    /* ===== 보고 맞추기: 큰 사진 + 사진 아래 전용 대형 정답 칸 + 작은 정답/다음/자동 넘기기 버튼 + 자동 전환 효과음 ===== */
    function pickLookCard() {
      const pool = basicPool();
      if (!pool.length) return null;
      const recent = state.lookHistory.slice(-3);
      const candidates = pool.filter(card => !recent.includes(card));
      const chosen = shuffled(candidates.length ? candidates : pool)[0];
      if (state.lookIndex < state.lookHistory.length - 1) {
        state.lookHistory = state.lookHistory.slice(0, state.lookIndex + 1);
      }
      state.lookHistory.push(chosen);
      state.lookIndex = state.lookHistory.length - 1;
      return chosen;
    }
    function prevLookCard() {
      if (state.lookIndex <= 0) return;
      clearLookTimers();
      state.lookIndex -= 1;
      state.lookCard = state.lookHistory[state.lookIndex];
      state.lookRevealed = false;
      render();
      scheduleLookAuto();
    }

    function paintLookAnswer() {
      const display = root.querySelector('[data-ps-look-answer]');
      const revealBtn = root.querySelector('[data-ps-look-reveal]');
      if (display) {
        display.textContent = state.lookRevealed && state.lookCard ? text(state.lookCard.label) : '';
        display.classList.toggle('is-revealed', !!(state.lookRevealed && state.lookCard));
      }
      if (revealBtn) revealBtn.disabled = !!state.lookRevealed;
    }

    function scheduleLookAuto() {
      clearLookTimers();
      if (!state.lookAuto || !state.lookStarted || !state.lookCard || disposed || state.tab !== 'look') return;
      const totalMs = state.lookSeconds * 1000;
      const halfMs = totalMs / 2;
      if (!state.lookRevealed) {
        lookRevealTimer = setTimeout(() => {
          if (disposed || state.tab !== 'look' || !state.lookStarted) return;
          state.lookRevealed = true;
          paintLookAnswer();
        }, halfMs);
        lookNextTimer = setTimeout(() => {
          if (disposed || state.tab !== 'look' || !state.lookStarted || !state.lookAuto) return;
          advanceLookCard(true);
        }, totalMs);
      } else {
        lookNextTimer = setTimeout(() => {
          if (disposed || state.tab !== 'look' || !state.lookStarted || !state.lookAuto) return;
          advanceLookCard(true);
        }, halfMs);
      }
    }

    function advanceLookCard(isAuto) {
      clearLookTimers();
      if (state.lookIndex >= 0 && state.lookIndex < state.lookHistory.length - 1) {
        state.lookIndex += 1;
        state.lookCard = state.lookHistory[state.lookIndex];
      } else {
        state.lookCard = pickLookCard();
      }
      state.lookRevealed = false;
      if (isAuto) global.playGameSound?.('count');
      render();
      scheduleLookAuto();
    }

    function renderLook() {
      const pool = basicPool();
      if (!pool.length) { empty('기본동작 사진을 불러오는 중이에요.'); return; }
      const stage = node('section', 'ps-look-stage');
      if (!state.lookStarted) {
        const startWrap = node('div', 'ps-look-idle');
        const startBtn = button('시작', 'ps-primary ps-look-start-btn', () => {
          state.lookStarted = true;
          state.lookHistory = [];
          state.lookIndex = -1;
          advanceLookCard(false);
        });
        startWrap.append(startBtn);
        stage.append(startWrap);
        body.append(stage);
        return;
      }

      if (!state.lookCard) state.lookCard = pickLookCard();
      stage.append(photo(state.lookCard, 'ps-look-photo', true));

      // 사진 바로 아래 고정 높이 대형 정답 영역 (정답이 떠도 사진 위치 변동 없음)
      const answerBox = node('div', 'ps-look-answer-display');
      answerBox.dataset.psLookAnswer = '';
      answerBox.setAttribute('role', 'status');
      answerBox.setAttribute('aria-live', 'polite');
      stage.append(answerBox);

      // 컴팩트 하단 조작 바: [이전] [정답] [다음] [자동 넘기기] [2~6초]
      const bar = node('div', 'ps-look-bar');
      const prevBtn = button('이전', 'ps-look-btn', () => prevLookCard());
      prevBtn.disabled = state.lookIndex <= 0;
      const revealBtn = button('정답', 'ps-primary ps-look-btn', () => {
        if (state.lookRevealed) return;
        state.lookRevealed = true;
        paintLookAnswer();
        if (state.lookAuto) {
          clearLookTimers();
          lookNextTimer = setTimeout(() => { if (!disposed && state.tab === 'look' && state.lookStarted && state.lookAuto) advanceLookCard(true); }, (state.lookSeconds * 1000) / 2);
        }
      });
      revealBtn.dataset.psLookReveal = '';

      const nextBtn = button('다음', 'ps-look-btn', () => advanceLookCard(false));

      const autoBtn = button(state.lookAuto ? '자동 넘기기: 켜짐' : '자동 넘기기: 꺼짐', 'ps-look-auto-btn', () => {
        state.lookAuto = !state.lookAuto;
        clearLookTimers();
        render();
        if (state.lookAuto) scheduleLookAuto();
      });
      autoBtn.setAttribute('aria-pressed', String(state.lookAuto));

      const secSelect = node('select', 'ps-look-sec-select');
      secSelect.dataset.suppressGameSpeech = '';
      secSelect.setAttribute('aria-label', '자동 넘기기 시간 선택');
      [2, 3, 4, 5, 6].forEach(sec => {
        const half = (sec / 2).toFixed(sec % 2 ? 1 : 0);
        const o = node('option', '', sec + '초 (정답 ' + half + '초 후)');
        o.value = sec; o.selected = sec === state.lookSeconds;
        secSelect.append(o);
      });
      secSelect.addEventListener('change', () => {
        state.lookSeconds = Number(secSelect.value);
        if (state.lookAuto) scheduleLookAuto();
      });

      bar.append(prevBtn, revealBtn, nextBtn, autoBtn, secSelect);
      stage.append(bar);
      body.append(stage);
      paintLookAnswer();
    }

    function render() {
      if (disposed) return;
      renderNavigation(); body.replaceChildren();
      root.classList.toggle('ps-care-active', !!CARE[state.tab]);
      root.classList.toggle('ps-learn-active', state.tab === 'learn');
      root.classList.toggle('ps-listen-active', state.tab === 'listen');
      if (CARE[state.tab]) renderCare();
      else if (!sets.length) empty('제출된 사진 자료를 불러오는 중이에요.');
      else if (state.tab === 'quiz') renderQuiz();
      else if (state.tab === 'listen') renderListen();
      else if (state.tab === 'look') renderLook();
      else renderGallery();
      fit();
    }
    function loadData() {
      if (disposed) return;
      const incoming = global.PoomsaePhotoData?.sets;
      if (!Array.isArray(incoming) || !incoming.length) { dataTimer = setTimeout(loadData, 250); return; }
      sets = incoming.filter(s => s && typeof s.id === 'string').map(s => ({ id: s.id, heading: text(s.heading), cards: Array.isArray(s.cards) ? s.cards.filter(c => c && typeof c === 'object') : [] }));
      render();
    }

    root = node('section', 'ps-studio'); root.dataset.suppressGameSpeech = ''; root.setAttribute('aria-label', '사진으로 배우는 품새 연습실');
    nav = node('nav', 'ps-nav'); nav.setAttribute('aria-label', '품새 학습');
    heading = node('header', 'ps-heading'); filters = node('div', 'ps-filters'); filters.setAttribute('role', 'group'); body = node('div', 'ps-body');
    root.append(nav, filters, heading, body); host.replaceChildren(root);
    const instance = { dispose() {
      if (disposed) return;
      stopAudio(true); clearLookTimers(); disposed = true; clearTimeout(dataTimer);
      rootListeners.forEach(r => r()); resizeObserver?.disconnect(); detachObserver?.disconnect();
      root.remove(); if (active === instance) active = null;
    } };
    active = instance;
    on(global, 'resize', fit); on(global, 'pagehide', close);
    on(doc, 'visibilitychange', () => {
      if (doc.hidden) {
        clearLookTimers();
        if (state.running) { stopAudio(false); state.paused = true; render(); }
      } else if (state.tab === 'look' && state.lookAuto && state.lookStarted) {
        scheduleLookAuto();
      }
    });
    on(root, 'keydown', e => {
      if (e.target.matches('input,select,textarea') || !['learn', 'basic', 'required', 'belt', 'dobok'].includes(state.tab)) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const ctrl = root.querySelector(e.key === 'ArrowRight' ? '[data-ps-next]' : '[data-ps-previous]');
        if (ctrl && !ctrl.disabled) { e.preventDefault(); ctrl.click(); }
      }
    });
    if (global.ResizeObserver) { resizeObserver = new global.ResizeObserver(fit); resizeObserver.observe(host); }
    if (global.MutationObserver) { detachObserver = new global.MutationObserver(() => { if (!root.isConnected) instance.dispose(); }); detachObserver.observe(doc.documentElement, { childList: true, subtree: true }); }
    render(); loadData(); return instance.dispose;
  }
  const api = Object.freeze({ mount, close, stopSpeaking: close, resetMode: close });
  global.PoomsaeStudy = api;
  global.DojangPoomsaeStudio = api;
})(window);
