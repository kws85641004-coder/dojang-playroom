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
  function optionNames(entries, answer) {
    const pool = Array.from(new Set(entries.map(e => text(e.label)).filter(l => l.trim() && l !== answer)));
    return shuffled([answer, ...shuffled(pool).slice(0, 3)]);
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
      set: 'taegeuk-1', category: 'all', selected: 0,
      question: null, answer: null, hint: false,
      beatSeconds: 3, running: false, paused: false, phase: '', cue: -1, sequence: [],
      listenTarget: 'random', listenSetId: '', listenOptions: [], listenLastSetId: '',
      lookStarted: false, lookCard: null, lookRevealed: false, lookHistory: [], lookAuto: false, lookSeconds: 3
    };
    let disposed = false, sets = [], timer = null, dataTimer = null, cancelPrepare = null, generation = 0, galleryScroll = 0;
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
        if (!concealName) item.append(node('span', 'ps-linked-tag', (CIRCLED[index] || String(index + 1)) + ' ' + (text(card.label).trim() || '동작')));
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
    function stopAudio(quiet) {
      generation++; clearTimeout(timer); timer = null;
      if (typeof cancelPrepare === 'function') cancelPrepare(); cancelPrepare = null;
      const wasRunning = state.running;
      state.running = false;
      if (wasRunning) global.clockAudio?.stop?.();
      if (!quiet) state.phase = '일시정지 중이에요. 재시작을 누르면 이어서 들려드려요.';
    }
    function resetListenState() {
      stopAudio(true);
      state.paused = false; state.cue = -1; state.sequence = []; state.listenSetId = ''; state.listenOptions = []; state.answer = null; state.phase = '';
    }
    function resetLookState() {
      clearLookTimers();
      state.lookStarted = false; state.lookCard = null; state.lookRevealed = false; state.lookHistory = [];
    }
    function resetExercise() {
      state.selected = 0; state.question = null; state.answer = null; state.hint = false; galleryScroll = 0;
      resetListenState(); resetLookState();
    }
    function switchTab(tab) { stopAudio(true); clearLookTimers(); state.tab = tab; resetExercise(); render(); }
    function pickQuestion(entry) {
      const pool = questionBank();
      const previous = state.question?.entry;
      const candidates = pool.filter(item => item !== previous);
      const chosen = entry || shuffled(candidates.length ? candidates : pool)[0];
      state.question = chosen ? { entry: chosen, options: optionNames(pool, text(chosen.label)) } : null;
      state.answer = null; state.hint = false;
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
        heading.append(node('h2', '', TABS.find(([id]) => id === state.tab)[1]), node('p', '', CARE[state.tab].length + '단계 · 사진을 눌러 크게 보고 순서대로 따라 해요.'));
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
        heading.append(node('p', '', '마지막 제출 자료를 따로 모았어요. 기본동작과 겹치는 사진도 그대로 확인해요.'));
      } else {
        heading.className = 'ps-heading';
        heading.append(node('p', '', state.tab === 'learn' ? '실제 동작은 1동작부터 순서대로 세고, 연결 동작은 한 화면에 묶어 보여줘요.' : state.tab === 'basic' ? '사진을 누르면 크게 볼 수 있어요. 원본 번호와 동작 이름을 그대로 따라가요.' : '품새 배우기의 1동작부터 연결 동작까지 그대로 출제돼요.'));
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

    function renderCare() {
      const kind = state.tab, steps = CARE[kind];
      const workspace = node('div', 'ps-care-workspace');
      const gallery = node('ol', 'ps-care-gallery'); gallery.setAttribute('aria-label', '관리 방법 단계 목록');
      const detail = node('article', 'ps-care-detail'); detail.setAttribute('aria-label', '선택한 단계 크게 보기');
      function zoom(image, label) {
        const dialog = node('dialog', 'ps-care-zoom'); dialog.setAttribute('aria-label', label + ' 사진 확대');
        const header = node('div', 'ps-care-zoom-header');
        const dismiss = button('닫기', '', () => dialog.close());
        header.append(node('strong', '', label), dismiss);
        dialog.append(header, photo({ image, label }, 'ps-care-zoom-photo'));
        dialog.addEventListener('close', () => dialog.remove(), { once: true });
        root.append(dialog); dialog.showModal(); dismiss.focus();
      }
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
        const images = node('div', 'ps-care-photos'); images.dataset.views = String(paths(state.selected).length);
        paths(state.selected).forEach((image, v) => {
          const imgLabel = (state.selected + 1) + '단계 ' + label + ' · 사진 ' + (v + 1);
          const enlarge = button('', 'ps-care-photo-button', () => zoom(image, imgLabel));
          enlarge.setAttribute('aria-label', imgLabel + ' 크게 보기');
          enlarge.append(photo({ image, label: imgLabel }, 'ps-care-photo'), node('span', 'ps-care-enlarge-label', '크게 보기'));
          images.append(enlarge);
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

    function renderGallery() {
      const entries = entriesForView();
      if (!entries.length) { empty('이 자료의 사진과 동작 이름을 준비 중이에요. 다른 종류를 선택해 주세요.'); return; }
      const learning = state.tab === 'learn';
      const totalActions = learning ? entries.filter(e => e.isAction).length : entries.length;
      state.selected = Math.max(0, Math.min(state.selected, entries.length - 1));
      const workspace = node('div', 'ps-study-workspace');
      const gallery = node('div', 'ps-gallery'); gallery.setAttribute('aria-label', '동작 순서 사진 목록');
      const detail = node('article', 'ps-detail'); detail.setAttribute('aria-label', '선택한 동작 크게 보기');
      function select(pos, scrollToCard) {
        state.selected = pos;
        gallery.querySelectorAll('[data-ps-card]').forEach((b, i) => { b.setAttribute('aria-pressed', String(i === pos)); if (i === pos && scrollToCard) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
        updateDetail();
      }
      entries.forEach((entry, pos) => {
        const b = button('', 'ps-gallery-card', () => select(pos, false)); b.dataset.psCard = String(pos);
        b.setAttribute('aria-pressed', String(state.selected === pos));
        b.append(photo(entry.cards[0], 'ps-thumb'));
        if (learning) { if (entry.isAction) b.append(node('span', 'ps-gallery-number', entry.actionNumber + '동작')); }
        else if (entry.step) b.append(node('span', 'ps-gallery-number', entry.step + '번'));
        b.append(node('strong', 'ps-gallery-label', entry.label));
        if (learning && entry.cards.length > 1) b.append(node('span', 'ps-gallery-linked-badge', '연결 ' + entry.cards.length + '장'));
        if (state.tab === 'basic') b.append(node('small', 'ps-gallery-category', entry.set?.heading || BASICS.find(([id]) => id === entry.set?.id)?.[1] || ''));
        if (entry.stance) b.append(node('span', 'ps-gallery-stance', entry.stance));
        const badge = warning(entry); if (badge) b.append(badge); gallery.append(b);
      });
      function updateDetail() {
        const entry = entries[state.selected]; detail.replaceChildren();
        const meta = node('div', 'ps-detail-meta');
        if (learning) {
          if (entry.isAction) {
            meta.append(node('strong', 'ps-ordinal ps-step-count', entry.actionNumber + '동작'));
            if (entry.cards.length > 1) meta.append(node('span', 'ps-linked-pill', '연결 ' + entry.cards.length + '동작'));
          }
        } else {
          meta.append(node('strong', 'ps-ordinal', (entry.step || (state.selected + 1)) + '번 · 사진 ' + (state.selected + 1) + ' / ' + entries.length));
        }
        const badge = warning(entry); if (badge) meta.append(badge);
        const caption = node('div', 'ps-caption');
        caption.append(node('h3', 'ps-action-label', entry.label));
        if (entry.stance) caption.append(node('p', 'ps-stance', entry.stance));
        else if (state.tab === 'basic' && entry.set?.heading) caption.append(node('p', 'ps-stance', entry.set.heading));
        const controls = node('div', 'ps-detail-controls');
        const prev = button('이전 동작', '', () => select(state.selected - 1, true)); prev.disabled = state.selected === 0; prev.dataset.psPrevious = '';
        const next = button('다음 동작', 'ps-primary', () => select(state.selected + 1, true)); next.disabled = state.selected === entries.length - 1; next.dataset.psNext = '';
        const posLabel = learning ? (entry.isAction ? entry.actionNumber + '동작 / ' + totalActions + '동작' : entry.label) : (state.selected + 1) + ' / ' + entries.length;
        controls.append(prev, node('span', 'ps-position', posLabel), next);
        detail.append(meta, photoGroup(entry.cards, 'ps-detail-photo', false), caption, controls);
      }
      workspace.append(gallery, detail); body.append(workspace); gallery.scrollTop = galleryScroll;
      gallery.addEventListener('scroll', () => { galleryScroll = gallery.scrollTop; }); updateDetail();
    }

    function renderAnswers(panel, question) {
      const answers = node('div', 'ps-answers');
      question.options.forEach((label, pos) => {
        const b = button('', 'ps-answer', () => { state.answer = label; render(); });
        b.append(node('span', 'ps-answer-number', pos + 1), node('strong', '', label)); b.dataset.psAnswer = String(pos);
        b.setAttribute('aria-pressed', String(state.answer === label));
        if (state.answer != null) { b.disabled = true; if (label === text(question.entry.label)) b.classList.add('is-correct'); else if (label === state.answer) b.classList.add('is-wrong'); }
        answers.append(b);
      });
      const feedback = node('p', 'ps-feedback'); feedback.setAttribute('role', 'status');
      if (state.answer != null) feedback.textContent = state.answer === text(question.entry.label) ? '정답이에요! ' + question.entry.actionNumber + '동작 · ' + text(question.entry.label) : '정답은 ‘' + text(question.entry.label) + '’예요.';
      panel.append(answers, feedback);
    }

    function renderQuiz() {
      if (!state.question) pickQuestion();
      if (!state.question) { empty('준비·바로·종료를 제외한 동작 이름이 아직 없어요. 다른 품새를 선택해 주세요.'); return; }
      const q = state.question;
      const workspace = node('div', 'ps-question-workspace');
      const prompt = node('section', 'ps-prompt');
      prompt.append(node('span', 'ps-eyebrow', '품새 퀴즈'), node('h3', 'ps-question-title', q.entry.actionNumber + '동작은?' + (q.entry.cards.length > 1 ? ' (연결 ' + q.entry.cards.length + '동작)' : '')));
      if (state.hint || state.answer != null) prompt.append(photoGroup(q.entry.cards, 'ps-question-photo', state.answer == null));
      else prompt.append(node('div', 'ps-hidden-photo', '배운 순서를 떠올려 동작 이름을 골라요'));
      prompt.append(button(state.hint ? '사진 힌트 닫기' : '사진 힌트 보기', 'ps-hint-button', () => { state.hint = !state.hint; render(); }));
      prompt.append(node('p', 'ps-question-note', '동작을 고른 뒤 사진과 비교할 수 있어요.'));
      const panel = node('section', 'ps-answer-panel'); panel.append(node('p', 'ps-answer-intro', '알맞은 동작 이름')); renderAnswers(panel, q);
      panel.append(button('다음 퀴즈', 'ps-primary ps-next-question', () => { pickQuestion(); render(); }));
      workspace.append(prompt, panel); body.append(workspace);
    }

    /* ===== 듣고 맞추기: 몇 장인지 숨기고 동작 음성만 들려준 뒤 4지선다로 품새 맞추기 ===== */
    function runListenCue(startIndex, runGen) {
      const valid = () => !disposed && state.running && generation === runGen && root.isConnected && state.tab === 'listen';
      function step(index, deadline) {
        if (!valid()) return;
        if (index >= state.sequence.length) {
          stopAudio(true);
          state.paused = false;
          state.phase = '모든 동작을 다 들려드렸어요. 알맞은 품새를 골라 주세요!';
          render();
          return;
        }
        state.cue = index;
        state.phase = (index + 1) + '동작 듣는 중… (' + (index + 1) + ' / ' + state.sequence.length + ')';
        const phaseEl = root.querySelector('[data-ps-listen-phase]');
        if (phaseEl) phaseEl.textContent = state.phase;
        global.sayGame?.(spokenAction(state.sequence[index]));
        const intervalMs = state.beatSeconds * 1000;
        timer = setTimeout(() => step(index + 1, deadline + intervalMs), Math.max(200, deadline + intervalMs - Date.now()));
      }
      step(startIndex, Date.now());
    }

    function startListenQuiz() {
      if (disposed) return;
      const available = TAEGEUK_IDS.filter(id => questionBank(findSet(id)).length > 0);
      if (!available.length) { state.phase = '품새 자료를 불러오는 중이에요.'; render(); return; }
      if (typeof global.sayGame !== 'function') { state.phase = '공용 음성 안내를 불러오지 못했어요. 새로고침해 주세요.'; render(); return; }
      stopAudio(true);
      let chosenId = state.listenTarget;
      if (chosenId === 'random' || !available.includes(chosenId)) {
        const candidates = available.filter(id => id !== state.listenLastSetId);
        chosenId = shuffled(candidates.length ? candidates : available)[0];
      }
      state.listenSetId = chosenId;
      state.listenLastSetId = chosenId;
      state.sequence = questionBank(findSet(chosenId));
      const wrongs = shuffled(TAEGEUK_IDS.filter(id => id !== chosenId)).slice(0, 3);
      state.listenOptions = shuffled([chosenId, ...wrongs]);
      state.answer = null;
      state.cue = -1;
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
        const resumeIdx = state.cue >= 0 && state.cue < state.sequence.length ? state.cue : 0;
        const runGen = ++generation;
        render();
        runListenCue(resumeIdx, runGen);
      }
    }

    function renderListen() {
      const stage = node('section', 'ps-listen-stage');
      const statusBox = node('div', 'ps-listen-status-box');
      const phaseEl = node('div', 'ps-listen-phase-big', state.phase || '아래 [랜덤 품새 퀴즈] 버튼을 눌러 시작해요');
      phaseEl.setAttribute('role', 'status'); phaseEl.dataset.psListenPhase = '';
      statusBox.append(phaseEl);
      if (state.answer != null && state.listenSetId) {
        const isCorrect = state.answer === state.listenSetId;
        const fb = node('p', 'ps-listen-feedback ' + (isCorrect ? 'is-ok' : 'is-no'), isCorrect ? '정답이에요! ' + setTitle(state.listenSetId) + '이에요!' : '아쉬워요! 정답은 ' + setTitle(state.listenSetId) + '이에요.');
        fb.setAttribute('role', 'status');
        statusBox.append(fb);
      }
      stage.append(statusBox);

      // 중앙 큰 4지선다 객관식
      const choices = node('div', 'ps-listen-choices');
      if (state.listenOptions.length) {
        state.listenOptions.forEach((id, idx) => {
          const b = button('', 'ps-listen-choice', () => {
            if (state.answer != null) return;
            state.answer = id;
            state.paused = false;
            stopAudio(true);
            state.phase = state.answer === state.listenSetId ? '정답 확인 완료!' : '정답을 확인해 보세요!';
            render();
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

      // 중앙 아래 가로 조작 바: 랜덤 품새 퀴즈 | 품새 선택 | 일시정지/재시작 | 초기화 | 간격(1~6초, 기본 3초)
      const bar = node('div', 'ps-listen-bar');
      const startBtn = button('랜덤 품새 퀴즈', 'ps-primary ps-listen-start', startListenQuiz);

      const targetSelect = node('select', 'ps-listen-select');
      targetSelect.dataset.suppressGameSpeech = '';
      targetSelect.setAttribute('aria-label', '출제 품새 선택');
      const randOpt = node('option', '', '품새 선택: 랜덤'); randOpt.value = 'random'; randOpt.selected = state.listenTarget === 'random';
      targetSelect.append(randOpt);
      TAEGEUK_IDS.forEach((id, idx) => {
        const o = node('option', '', (idx + 1) + '장 직접 선택'); o.value = id; o.selected = state.listenTarget === id;
        targetSelect.append(o);
      });
      targetSelect.addEventListener('change', () => { state.listenTarget = targetSelect.value; });

      const pauseBtn = button(state.paused ? '재시작' : '일시정지', 'ps-listen-btn', toggleListenPause);
      pauseBtn.disabled = (!state.running && !state.paused) || state.answer != null;

      const resetBtn = button('초기화', 'ps-listen-btn', () => { resetListenState(); render(); });

      const paceSelect = node('select', 'ps-listen-select');
      paceSelect.dataset.suppressGameSpeech = '';
      paceSelect.setAttribute('aria-label', '동작 간격 선택');
      [1, 2, 3, 4, 5, 6].forEach(sec => {
        const o = node('option', '', '간격 ' + sec + '초'); o.value = sec; o.selected = sec === state.beatSeconds;
        paceSelect.append(o);
      });
      paceSelect.addEventListener('change', () => { state.beatSeconds = Number(paceSelect.value); });

      bar.append(startBtn, targetSelect, pauseBtn, resetBtn, paceSelect);
      stage.append(bar);
      body.append(stage);
    }

    /* ===== 보고 맞추기: 기본동작 랜덤 사진 퀴즈 (최근 3개 제외, 고정 위치 정답, 자동 넘기기) ===== */
    function pickLookCard() {
      const pool = basicPool();
      if (!pool.length) return null;
      const candidates = pool.filter(card => !state.lookHistory.includes(card));
      const chosen = shuffled(candidates.length ? candidates : pool)[0];
      state.lookHistory.push(chosen);
      if (state.lookHistory.length > 3) state.lookHistory.shift();
      return chosen;
    }

    function updateLookAnswerSlot() {
      const slot = root.querySelector('[data-ps-look-slot]');
      if (!slot || !state.lookCard) return;
      slot.replaceChildren();
      if (state.lookRevealed) {
        slot.append(node('div', 'ps-look-answer-text', text(state.lookCard.label)));
      } else {
        const revealBtn = button('정답', 'ps-primary ps-look-reveal-btn', () => {
          state.lookRevealed = true;
          updateLookAnswerSlot();
          if (state.lookAuto) {
            clearLookTimers();
            lookNextTimer = setTimeout(() => { if (!disposed && state.tab === 'look' && state.lookStarted && state.lookAuto) advanceLookCard(); }, (state.lookSeconds * 1000) / 2);
          }
        });
        slot.append(revealBtn);
      }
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
          updateLookAnswerSlot();
        }, halfMs);
        lookNextTimer = setTimeout(() => {
          if (disposed || state.tab !== 'look' || !state.lookStarted || !state.lookAuto) return;
          advanceLookCard();
        }, totalMs);
      } else {
        lookNextTimer = setTimeout(() => {
          if (disposed || state.tab !== 'look' || !state.lookStarted || !state.lookAuto) return;
          advanceLookCard();
        }, halfMs);
      }
    }

    function advanceLookCard() {
      clearLookTimers();
      state.lookCard = pickLookCard();
      state.lookRevealed = false;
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
          advanceLookCard();
        });
        startWrap.append(startBtn);
        stage.append(startWrap);
        body.append(stage);
        return;
      }

      if (!state.lookCard) state.lookCard = pickLookCard();
      const photoFrame = photo(state.lookCard, 'ps-look-photo', true);
      stage.append(photoFrame);

      // 사진 아래 고정 높이 조작 줄: [정답 버튼 -> 동작 이름] + [다음]
      const controls = node('div', 'ps-look-controls');
      const answerSlot = node('div', 'ps-look-answer-slot');
      answerSlot.dataset.psLookSlot = '';
      const nextBtn = button('다음', 'ps-look-next-btn', advanceLookCard);
      controls.append(answerSlot, nextBtn);
      stage.append(controls);

      // 자동 넘기기 바: [자동 넘기기 ON/OFF] + [2초~6초 선택 (기본 3초)]
      const autoBar = node('div', 'ps-look-autobar');
      const autoBtn = button(state.lookAuto ? '자동 넘기기: 켜짐' : '자동 넘기기: 꺼짐', 'ps-look-auto-btn', () => {
        state.lookAuto = !state.lookAuto;
        if (state.lookAuto) scheduleLookAuto(); else clearLookTimers();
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

      autoBar.append(autoBtn, secSelect);
      stage.append(autoBar);
      body.append(stage);
      updateLookAnswerSlot();
    }

    function render() {
      if (disposed) return;
      renderNavigation(); body.replaceChildren();
      root.classList.toggle('ps-care-active', !!CARE[state.tab]);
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
