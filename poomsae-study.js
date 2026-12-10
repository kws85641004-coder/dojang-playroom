/* Photo-caption driven Wednesday studio. No substitute movements or remote images.
 * Load after class-tools.js and poomsae-data.js. Both public names share one lifecycle.
 */
(function (global) {
  'use strict';
  const TABS = [['basic', '기본동작'], ['learn', '품새 배우기'], ['quiz', '품새 퀴즈'], ['listen', '듣고 맞추기'], ['required', '유급자 필수 동작'], ['belt', '띠 묶는 법'], ['dobok', '도복 정리 방법']];
  // Care photos are independent of the original movement/quiz datasets.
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
  let active = null;

  function text(value) { return value == null ? '' : String(value); }
  function isAction(card) {
    const isBookend = value => /^(?:차렷(?:자세|동작|서기)?|.*준비(?:자세|동작|서기)?|바로(?:자세|동작)?|쉬어|돌아(?:가기|오기)?|복귀(?:동작)?|끝|종료|마무리(?:동작)?|ready|return|end)(?:\([^)]*\))?$/i.test(text(value).replace(/\s+/g, ''));
    return !!text(card.label).trim() && !isBookend(card.label) && !isBookend(card.step);
  }
  function shuffled(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
    return copy;
  }
  function optionNames(cards, answer) {
    const pool = Array.from(new Set(cards.map(card => text(card.label)).filter(label => label.trim() && label !== answer)));
    return shuffled([answer, ...shuffled(pool).slice(0, 3)]);
  }
  function close() { if (active) { const old = active; active = null; old.dispose(); } }

  function mount(host, options = {}) {
    close();
    if (!host || host.nodeType !== 1) return null;
    const doc = host.ownerDocument;
    const state = { tab: TABS.some(([id]) => id === options.tab) ? options.tab : 'learn', set: 'taegeuk-1', category: 'all', selected: 0, question: null, answer: null, hint: false, beatSeconds: 6, running: false, phase: '', cue: -1, sequence: [], beatMs: 6000 };
    let disposed = false, sets = [], timer = null, dataTimer = null, cancelPrepare = null, generation = 0, galleryScroll = 0;
    const movementNumbers = new WeakMap();
    let root, body, heading, filters, nav, resizeObserver, detachObserver;
    const rootListeners = [];
    function node(tag, cls, value) {
      const element = doc.createElement(tag);
      if (cls) element.className = cls;
      if (value != null) element.textContent = text(value);
      return element;
    }
    function button(label, cls, action) {
      const element = node('button', cls, label); element.type = 'button'; element.dataset.suppressGameSpeech = '';
      element.addEventListener('click', action); return element;
    }
    function on(target, type, callback) { target.addEventListener(type, callback); rootListeners.push(() => target.removeEventListener(type, callback)); }
    function findSet(id) { return sets.find(set => set.id === id); }
    function currentSet() { return findSet(state.set); }
    function cardsForView() {
      if (state.tab === 'required') return (findSet('required')?.cards || []).map(card => ({ card, set: findSet('required') }));
      if (state.tab === 'basic') return BASICS.filter(([id]) => state.category === 'all' || state.category === id).flatMap(([id]) => (findSet(id)?.cards || []).map(card => ({ card, set: findSet(id) })));
      return (currentSet()?.cards || []).map(card => ({ card, set: currentSet() }));
    }
    function sourceStep(card, position) { return text(card.step).trim() ? text(card.step) : text(card.index).trim() ? text(card.index) : String(position + 1); }
    function movementNumber(card, position) { return movementNumbers.has(card) ? movementNumbers.get(card) : sourceStep(card, position); }
    function questionBank() { return (currentSet()?.cards || []).filter((card, position) => isAction(card) && movementNumber(card, position)); }
    function spokenAction(card) {
      // Read substeps explicitly, rather than letting TTS interpret 12.1 as a decimal.
      const number = movementNumber(card, currentSet().cards.indexOf(card)).replace(/[.-]/g, ' 다시 ').replace(/[a-z]/gi, letter => ' ' + ({ a: '에이', b: '비', c: '씨' }[letter.toLowerCase()] || letter));
      return number + '번. ' + text(card.label);
    }
    function ordinal(card, position, count) { return sourceStep(card, position) + '번 · 사진 ' + (position + 1) + ' / ' + count; }
    function safeImage(value) {
      if (typeof value !== 'string' || !value.trim()) return '';
      try {
        const url = new URL(value, doc.baseURI);
        if (!/^(https?:|file:)$/.test(url.protocol) || url.origin !== new URL(doc.baseURI).origin) return '';
        // Bump this revision when replacing Taegeuk photos without changing their paths.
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
      const img = node('img'); img.alt = concealName ? '이 번호의 동작 사진' : text(card.label) || '제출된 동작 사진';
      img.loading = cls === 'ps-thumb' ? 'lazy' : 'eager';
      img.decoding = 'async'; img.draggable = false;
      img.addEventListener('error', () => { img.remove(); if (!fallback.parentNode) frame.append(fallback); }, { once: true });
      img.src = src; frame.append(img); return frame;
    }
    function warning(card) {
      if (!card.incomplete && !card.uncertain) return null;
      return node('span', 'ps-warning', card.uncertain ? '원본 글씨 확인 필요' : '원본 일부 잘림');
    }
    function fit() {
      if (disposed || !root.isConnected) return;
      const top = root.getBoundingClientRect().top;
      // The surrounding app owns its toolbar/day switcher; only the gallery scrolls.
      root.style.setProperty('--ps-height', Math.max(440, global.innerHeight - Math.max(0, top) - 18) + 'px');
    }
    function stopAudio(quiet) {
      generation++; clearTimeout(timer); timer = null;
      if (typeof cancelPrepare === 'function') cancelPrepare(); cancelPrepare = null;
      const wasRunning = state.running;
      state.running = false;
      if (wasRunning) global.clockAudio?.stop?.();
      if (!quiet) state.phase = '멈췄어요. 다시 들으면 처음부터 시작해요.';
    }
    function resetExercise() { state.selected = 0; state.question = null; state.answer = null; state.hint = false; state.cue = -1; state.sequence = []; state.phase = ''; galleryScroll = 0; }
    function switchTab(tab) { stopAudio(true); state.tab = tab; resetExercise(); render(); }
    function pickQuestion(card) {
      const pool = questionBank();
      const previous = state.question?.card;
      const candidates = pool.filter(item => item !== previous);
      const chosen = card || shuffled(candidates.length ? candidates : pool)[0];
      const position = chosen ? currentSet().cards.indexOf(chosen) : -1;
      const disambiguate = chosen && pool.some(item => item !== chosen && text(item.label) !== text(chosen.label) && movementNumber(item, currentSet().cards.indexOf(item)) === movementNumber(chosen, position));
      state.question = chosen ? { card: chosen, position, disambiguate, options: optionNames(pool, text(chosen.label)) } : null;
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
      const title = state.tab === 'basic' ? '기본동작' : state.tab === 'required' ? '유급자 필수 동작' : (currentSet()?.heading || '태극 ' + state.set.split('-')[1] + '장');
      heading.append(node('h2', '', title));
      if (state.tab === 'required') {
        heading.className = 'ps-heading ps-required-banner';
        heading.append(node('p', '', '마지막 제출 자료를 따로 모았어요. 기본동작과 겹치는 사진도 그대로 확인해요.'));
      } else {
        heading.className = 'ps-heading';
        heading.append(node('p', '', state.tab === 'learn' ? '퀴즈와 듣고 맞추기의 답안지예요. 실제 동작은 1번부터, 연결 동작은 12.1·12.2처럼 묶어서 배워요. 차렷·준비·바로·쉬어는 세지 않아요. 사진의 동작 이름은 그대로 유지했어요.' : state.tab === 'basic' ? '사진을 누르면 크게 볼 수 있어요. 원본 번호와 동작 이름을 그대로 따라가요.' : state.tab === 'quiz' ? '품새 배우기에서 배운 번호와 동작 이름이 그대로 출제돼요.' : '품새 배우기의 번호와 동작을 순서대로 들어요. 준비 안내 뒤 3초를 기다려요.'));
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
    function empty(message) { body.append(node('p', 'ps-empty', message)); }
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
      const paths = position => {
        const count = steps[position][2] || 1;
        return Array.from({ length: count }, (_, view) => '/assets/poomsae/care/' + kind + '-' + String(position + 1).padStart(2, '0') + '-' + (view + 1) + '.webp');
      };
      function select(position, reveal) {
        state.selected = Math.max(0, Math.min(position, steps.length - 1));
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
      steps.forEach(([label], position) => {
        const item = node('li');
        const b = button('', 'ps-care-card', () => select(position, false)); b.dataset.psCareStep = String(position + 1);
        b.setAttribute('aria-label', (position + 1) + '단계 ' + label);
        b.append(photo({ image: paths(position)[0], label }, 'ps-thumb'), node('span', 'ps-gallery-number', (position + 1) + '단계'), node('strong', 'ps-care-label', label));
        item.append(b); gallery.append(item);
      });
      function updateDetail() {
        const [label, caption] = steps[state.selected]; detail.replaceChildren();
        const ordinal = node('strong', 'ps-ordinal', (state.selected + 1) + '단계 · ' + steps.length + '단계 중');
        const images = node('div', 'ps-care-photos'); images.dataset.views = String(paths(state.selected).length);
        paths(state.selected).forEach((image, view) => {
          const imageLabel = (state.selected + 1) + '단계 ' + label + ' · 사진 ' + (view + 1);
          const enlarge = button('', 'ps-care-photo-button', () => zoom(image, imageLabel));
          enlarge.setAttribute('aria-label', imageLabel + ' 크게 보기');
          enlarge.append(photo({ image, label: imageLabel }, 'ps-care-photo'), node('span', 'ps-care-enlarge-label', '크게 보기'));
          images.append(enlarge);
        });
        const captionBox = node('div', 'ps-care-caption'); captionBox.setAttribute('aria-live', 'polite');
        captionBox.append(node('h3', '', (state.selected + 1) + '. ' + label), node('p', '', caption));
        const controls = node('div', 'ps-detail-controls');
        const previous = button('이전 단계', '', () => select(state.selected - 1, true)); previous.disabled = state.selected === 0; previous.dataset.psPrevious = '';
        const next = button('다음 단계', 'ps-primary', () => select(state.selected + 1, true)); next.disabled = state.selected === steps.length - 1; next.dataset.psNext = '';
        controls.append(previous, node('span', 'ps-position', (state.selected + 1) + ' / ' + steps.length), next);
        detail.append(ordinal, images, captionBox, controls);
      }
      workspace.append(gallery, detail); body.append(workspace); select(state.selected, false);
    }
    function renderGallery() {
      const records = cardsForView();
      if (!records.length) { empty('이 자료의 사진과 동작 이름을 준비 중이에요. 다른 종류를 선택해 주세요.'); return; }
      const learning = state.tab === 'learn';
      const numbers = records.map(({ card }, position) => learning ? movementNumber(card, position) : sourceStep(card, position));
      state.selected = Math.max(0, Math.min(state.selected, records.length - 1));
      const workspace = node('div', 'ps-study-workspace');
      const gallery = node('div', 'ps-gallery'); gallery.setAttribute('aria-label', '원본 순서 동작 사진 목록');
      const detail = node('article', 'ps-detail'); detail.setAttribute('aria-label', '선택한 동작 크게 보기');
      function select(position, scrollToCard) {
        state.selected = position;
        gallery.querySelectorAll('[data-ps-card]').forEach((b, i) => { b.setAttribute('aria-pressed', String(i === position)); if (i === position && scrollToCard) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
        updateDetail();
      }
      records.forEach(({ card, set }, position) => {
        const b = button('', 'ps-gallery-card', () => select(position, false)); b.dataset.psCard = String(position);
        b.setAttribute('aria-pressed', String(state.selected === position));
        b.append(photo(card, 'ps-thumb'));
        if (numbers[position]) b.append(node('span', 'ps-gallery-number', numbers[position] + '번'));
        b.append(node('strong', 'ps-gallery-label', text(card.label) || '동작 이름 확인 필요'));
        if (state.tab === 'basic') b.append(node('small', 'ps-gallery-category', set.heading || BASICS.find(([id]) => id === set.id)?.[1] || ''));
        if (card.stance) b.append(node('span', 'ps-gallery-stance', card.stance));
        const badge = warning(card); if (badge) b.append(badge); gallery.append(b);
      });
      function updateDetail() {
        const { card, set } = records[state.selected]; detail.replaceChildren();
        const detailOrdinal = learning ? (numbers[state.selected] ? '동작 ' + numbers[state.selected] + '번 · ' : '') + '사진 ' + (state.selected + 1) + ' / ' + records.length : ordinal(card, state.selected, records.length);
        const meta = node('div', 'ps-detail-meta'); meta.append(node('strong', 'ps-ordinal', detailOrdinal));
        const badge = warning(card); if (badge) meta.append(badge);
        const caption = node('div', 'ps-caption');
        caption.append(node('h3', 'ps-action-label', text(card.label) || '동작 이름 확인 필요'));
        if (card.stance) caption.append(node('p', 'ps-stance', card.stance));
        else if (state.tab === 'basic' && set.heading) caption.append(node('p', 'ps-stance', set.heading));
        const controls = node('div', 'ps-detail-controls');
        const previous = button('이전 동작', '', () => select(state.selected - 1, true)); previous.disabled = state.selected === 0; previous.dataset.psPrevious = '';
        const next = button('다음 동작', 'ps-primary', () => select(state.selected + 1, true)); next.disabled = state.selected === records.length - 1; next.dataset.psNext = '';
        controls.append(previous, node('span', 'ps-position', (state.selected + 1) + ' / ' + records.length), next);
        detail.append(meta, photo(card, 'ps-detail-photo'), caption, controls);
      }
      workspace.append(gallery, detail); body.append(workspace); gallery.scrollTop = galleryScroll;
      gallery.addEventListener('scroll', () => { galleryScroll = gallery.scrollTop; }); updateDetail();
    }
    function renderAnswers(panel, question) {
      const answers = node('div', 'ps-answers');
      question.options.forEach((label, position) => {
        const b = button('', 'ps-answer', () => { state.answer = label; render(); });
        b.append(node('span', 'ps-answer-number', position + 1), node('strong', '', label)); b.dataset.psAnswer = String(position);
        b.setAttribute('aria-pressed', String(state.answer === label));
        if (state.answer != null) { b.disabled = true; if (label === text(question.card.label)) b.classList.add('is-correct'); else if (label === state.answer) b.classList.add('is-wrong'); }
        answers.append(b);
      });
      const feedback = node('p', 'ps-feedback'); feedback.setAttribute('role', 'status');
      if (state.answer != null) feedback.textContent = state.answer === text(question.card.label) ? '정답이에요! ' + text(question.card.label) : '정답은 ‘' + text(question.card.label) + '’예요.';
      panel.append(answers, feedback);
    }
    function renderQuiz() {
      if (!state.question) pickQuestion();
      if (!state.question) { empty('준비·바로·종료를 제외한 동작 이름이 아직 없어요. 다른 품새를 선택해 주세요.'); return; }
      const q = state.question;
      const workspace = node('div', 'ps-question-workspace');
      const prompt = node('section', 'ps-prompt');
      prompt.append(node('span', 'ps-eyebrow', '품새 퀴즈'), node('h3', 'ps-question-title', movementNumber(q.card, q.position) + '번 동작은?'));
      if (q.disambiguate || state.hint || state.answer != null) prompt.append(photo(q.card, 'ps-question-photo', true));
      else prompt.append(node('div', 'ps-hidden-photo', '배운 순서를 떠올려 동작 이름을 골라요'));
      if (!q.disambiguate) prompt.append(button(state.hint ? '사진 힌트 닫기' : '사진 힌트 보기', 'ps-hint-button', () => { state.hint = !state.hint; render(); }));
      prompt.append(node('p', 'ps-question-note', q.disambiguate ? '같은 연결 번호에 여러 동작이 있어요. 사진 속 동작 이름을 골라요.' : '동작을 고른 뒤 원본 사진과 비교할 수 있어요.'));
      const panel = node('section', 'ps-answer-panel'); panel.append(node('p', 'ps-answer-intro', '알맞은 동작 이름')); renderAnswers(panel, q);
      panel.append(button('다음 퀴즈', 'ps-primary ps-next-question', () => { pickQuestion(); render(); }));
      workspace.append(prompt, panel); body.append(workspace);
    }
    function renderListen() {
      const pool = questionBank();
      if (!pool.length) { empty('들을 수 있는 동작 이름이 아직 없어요. 다른 품새를 선택해 주세요.'); return; }
      const workspace = node('div', 'ps-question-workspace ps-listen-workspace');
      const prompt = node('section', 'ps-prompt ps-listen-prompt');
      prompt.append(node('span', 'ps-eyebrow', '듣고 맞추기'));
      const phase = node('div', 'ps-listen-phase', state.phase || '소리 듣기를 눌러 시작해요'); phase.setAttribute('role', 'status'); phase.dataset.psPhase = ''; prompt.append(phase);
      const q = state.question;
      const count = node('strong', 'ps-listen-count', state.cue >= 0 ? (state.cue + 1) + ' / ' + state.sequence.length : pool.length + '개 동작'); prompt.append(count);
      if (q && state.cue >= 0) {
        prompt.append(node('p', 'ps-listen-step', movementNumber(q.card, q.position) + '번 동작'));
        if (state.hint || state.answer != null) prompt.append(photo(q.card, 'ps-listen-photo', true));
        else prompt.append(node('div', 'ps-hidden-photo', '들린 동작의 이름은?'));
        prompt.append(button(state.hint ? '사진 힌트 닫기' : '사진 힌트 보기', 'ps-hint-button', () => { state.hint = !state.hint; render(); }));
      } else prompt.append(node('div', 'ps-hidden-photo', '사진 순서대로, 한 동작씩'));
      const panel = node('section', 'ps-answer-panel ps-listen-panel');
      const controls = node('div', 'ps-listen-controls');
      const play = button(state.running ? '듣는 중' : '소리 듣기', 'ps-primary', startListening); play.disabled = state.running; play.dataset.psPlay = '';
      const stop = button('멈추기', '', () => { stopAudio(false); render(); }); stop.disabled = !state.running; stop.dataset.psStop = ''; controls.append(play, stop);
      const pace = node('label', 'ps-pace', '동작 간격'); const select = node('select'); select.dataset.suppressGameSpeech = ''; select.setAttribute('aria-label', '동작 사이 간격');
      [4, 6, 8, 10].forEach(seconds => { const o = node('option', '', seconds + '초'); o.value = seconds; o.selected = seconds === state.beatSeconds; select.append(o); });
      select.disabled = state.running; select.addEventListener('change', () => { state.beatSeconds = Number(select.value); }); pace.append(select);
      panel.append(controls, pace, node('p', 'ps-listen-note', '차렷·준비·바로·쉬어 제외 · 품새 배우기와 같은 번호로 읽어요. 연결·반복 동작은 사진 순서를 유지해요. 전역 음성·속도·볼륨 설정을 사용해요.'));
      if (state.running || state.cue >= 0) panel.append(node('p', 'ps-actual-pace', '이번 듣기: 동작마다 ' + (state.beatMs / 1000).toFixed(1) + '초'));
      if (q && state.cue >= 0) renderAnswers(panel, q);
      else panel.append(node('p', 'ps-answer-intro', '각 동작을 듣고 원본의 이름을 골라 주세요.'));
      workspace.append(prompt, panel); body.append(workspace);
    }
    function startListening() {
      if (state.running || disposed) return;
      if (typeof global.sayGame !== 'function' || typeof global.clockAudio?.prepare !== 'function') { state.phase = '공용 음성 안내를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'; render(); return; }
      stopAudio(true);
      state.sequence = questionBank();
      if (!state.sequence.length) return;
      state.running = true; state.cue = -1; state.question = null; state.answer = null; state.hint = false; state.phase = '준비';
      // One fixed period for the whole sequence; allow longer source captions at the selected voice rate.
      const rate = Number(global.dojangAudioSettings?.get?.().speechRate) || 0.92;
      const longest = Math.max(...state.sequence.map(card => spokenAction(card).length));
      state.beatMs = Math.max(state.beatSeconds * 1000, Math.ceil((longest / (5.5 * rate) + 0.8) * 1000 / 500) * 500);
      const run = generation; render();
      const valid = () => !disposed && state.running && generation === run && root.isConnected && state.tab === 'listen';
      function cue(index, deadline) {
        if (!valid()) return;
        if (index >= state.sequence.length) { stopAudio(true); state.phase = '전체 동작을 다 들었어요.'; render(); return; }
        state.cue = index; pickQuestion(state.sequence[index]); state.phase = '듣고 동작 이름을 골라요'; render();
        global.sayGame(spokenAction(state.sequence[index]));
        timer = setTimeout(() => cue(index + 1, deadline + state.beatMs), Math.max(0, deadline + state.beatMs - Date.now()));
      }
      cancelPrepare = global.clockAudio.prepare(null, {
        gapMs: 3000,
        onPhase(phase) { if (!valid()) return; state.phase = phase === 'ready' ? '준비' : phase === 'gap' ? '3초 뒤 시작해요' : '시작'; const label = root.querySelector('[data-ps-phase]'); if (label) label.textContent = state.phase; },
        onGapTick(left) { if (!valid()) return; state.phase = left + '초 뒤 시작해요'; const label = root.querySelector('[data-ps-phase]'); if (label) label.textContent = state.phase; },
        onStart() { cancelPrepare = null; if (valid()) cue(0, Date.now()); }
      });
    }
    function render() {
      if (disposed) return;
      renderNavigation(); body.replaceChildren();
      root.classList.toggle('ps-care-active', !!CARE[state.tab]);
      if (CARE[state.tab]) renderCare();
      else if (!sets.length) empty('제출된 사진 자료를 불러오는 중이에요.');
      else if (state.tab === 'quiz') renderQuiz();
      else if (state.tab === 'listen') renderListen();
      else renderGallery();
      fit();
    }
    function loadData() {
      if (disposed) return;
      const incoming = global.PoomsaePhotoData?.sets;
      if (!Array.isArray(incoming) || !incoming.length) { dataTimer = setTimeout(loadData, 250); return; }
      // Do not sort by numeric step: 11-1, 11-2 and repeated actions are distinct source photos.
      sets = incoming.filter(set => set && typeof set.id === 'string').map(set => ({ id: set.id, heading: text(set.heading), cards: Array.isArray(set.cards) ? set.cards.filter(card => card && typeof card === 'object') : [] }));
      sets.filter(set => /^taegeuk-[1-8]$/.test(set.id)).forEach(set => {
        // Derive each form's offset from its first action, never from photo index.
        // Preserve every suffix, repeated number and source gap; do not invent missing steps.
        const parsed = set.cards.map((card, position) => isAction(card) ? /^(\d+)((?:[.-]\d+)*[a-z]*)$/i.exec(sourceStep(card, position).trim()) : null);
        const first = parsed.find(Boolean);
        const offset = first ? Number(first[1]) - 1 : 0;
        set.cards.forEach((card, position) => {
          const part = parsed[position];
          movementNumbers.set(card, part && Number(part[1]) - offset > 0 ? String(Number(part[1]) - offset) + part[2] : '');
        });
      });
      render();
    }
    root = node('section', 'ps-studio'); root.dataset.suppressGameSpeech = ''; root.setAttribute('aria-label', '사진으로 배우는 품새 연습실');
    nav = node('nav', 'ps-nav'); nav.setAttribute('aria-label', '품새 학습');
    heading = node('header', 'ps-heading'); filters = node('div', 'ps-filters'); filters.setAttribute('role', 'group'); body = node('div', 'ps-body');
    root.append(nav, filters, heading, body); host.replaceChildren(root);
    const instance = { dispose() {
      if (disposed) return;
      stopAudio(true); disposed = true; clearTimeout(dataTimer);
      rootListeners.forEach(remove => remove()); resizeObserver?.disconnect(); detachObserver?.disconnect();
      root.remove(); if (active === instance) active = null;
    } };
    active = instance;
    on(global, 'resize', fit); on(global, 'pagehide', close);
    on(doc, 'visibilitychange', () => { if (doc.hidden && state.running) { stopAudio(false); render(); } });
    on(root, 'keydown', event => {
      if (event.target.matches('input,select,textarea') || !['learn', 'basic', 'required', 'belt', 'dobok'].includes(state.tab)) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        const control = root.querySelector(event.key === 'ArrowRight' ? '[data-ps-next]' : '[data-ps-previous]');
        if (control && !control.disabled) { event.preventDefault(); control.click(); }
      }
    });
    if (global.ResizeObserver) { resizeObserver = new global.ResizeObserver(fit); resizeObserver.observe(host); }
    // Legacy routes remove their host; immediately cancel any pending voice/countdown then.
    if (global.MutationObserver) { detachObserver = new global.MutationObserver(() => { if (!root.isConnected) instance.dispose(); }); detachObserver.observe(doc.documentElement, { childList: true, subtree: true }); }
    render(); loadData(); return instance.dispose;
  }
  const api = Object.freeze({ mount, close, stopSpeaking: close, resetMode: close });
  global.PoomsaeStudy = api;
  global.DojangPoomsaeStudio = api;
})(window);
