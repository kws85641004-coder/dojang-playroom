/* Monday exercise wheel. Parent owns navigation and calls the returned cleanup. */
(function (host) {
  'use strict';

  const MIN = 2;
  const MAX = 12;
  const STORAGE_KEY = 'dojang-monday-wheel-v1';
  const DEFAULTS = ['제자리 달리기 20초', '무릎 올려 걷기 20초', '옆걸음 왕복 2회', '가벼운 왕복 달리기 2회', '빠르게 걷기 30초', '콘 사이 지그재그 2회', '짧은 발걸음 20초', '천천히 달리기 30초'];
  const COLORS = ['#d4b6ff', '#ffd3ab', '#b5e7d2', '#b8d8ff', '#ffbfcf', '#f7e4a3', '#bae7eb', '#dfc9f4', '#d2e5ae', '#f8c7b3', '#c4c9f8', '#f0c4df'];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const mounts = new WeakMap();
  let nextId = 0;
  const sessionValues = new Map();
  const unsavedValues = new Map();

  function normalize(angle) { return ((angle % 360) + 360) % 360; }
  function indexAtPointer(rotation, count) {
    // Slice 0 is CENTRED at twelve o'clock; positive rotation is clockwise.
    return Math.floor((normalize(-rotation) + 180 / count) / (360 / count)) % count;
  }
  function targetRotation(index, count) { return normalize(-index * 360 / count); }
  function spinDestination(current, index, count, turns = 5) {
    return current + turns * 360 + normalize(targetRotation(index, count) - normalize(current));
  }
  function easeOut(progress) { return 1 - Math.pow(1 - progress, 4); }
  function point(angle, radius) {
    const radians = angle * Math.PI / 180;
    return { x: 260 + radius * Math.sin(radians), y: 260 - radius * Math.cos(radians) };
  }
  function sectorPath(index, count) {
    const step = 360 / count;
    const a = point(index * step - step / 2, 216);
    const b = point(index * step + step / 2, 216);
    return `M 260 260 L ${a.x.toFixed(4)} ${a.y.toFixed(4)} A 216 216 0 ${step > 180 ? 1 : 0} 1 ${b.x.toFixed(4)} ${b.y.toFixed(4)} Z`;
  }
  function validValues(values) {
    return Array.isArray(values) && values.length >= MIN && values.length <= MAX &&
      values.every(value => typeof value === 'string' && value.trim().length > 0);
  }
  function graphemes(text) {
    if (typeof Intl.Segmenter === 'function') {
      return Array.from(new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(text), part => part.segment);
    }
    return Array.from(text);
  }
  function wrapLabel(text, capacity, limit) {
    const chars = graphemes(String(text).replace(/\s+/g, ' ').trim());
    const lines = [];
    const weight = char => /^[\x20-\x7e]$/.test(char) ? 0.56 : 1;
    let cursor = 0;
    while (cursor < chars.length && lines.length < limit) {
      while (chars[cursor] === ' ') cursor++;
      let end = cursor;
      let width = 0;
      while (end < chars.length && width + weight(chars[end]) <= capacity) width += weight(chars[end++]);
      if (end === cursor) end++;
      // Prefer a word boundary, but split long Korean/Latin names rather than overflow.
      if (end < chars.length && chars[end] !== ' ') {
        const gap = chars.slice(cursor, end).lastIndexOf(' ');
        if (gap > 0) end = cursor + gap;
      }
      let line = chars.slice(cursor, end).join('').trim();
      cursor = end;
      while (chars[cursor] === ' ') cursor++;
      if (lines.length === limit - 1 && cursor < chars.length) {
        const last = graphemes(line);
        while (last.length && last.reduce((sum, char) => sum + weight(char), 0) + 1 > capacity) last.pop();
        line = last.join('').trimEnd() + '…';
      }
      lines.push(line);
    }
    return lines.length ? lines : [''];
  }
  function randomIndex(count, environment) {
    const crypto = environment.crypto;
    if (crypto && typeof crypto.getRandomValues === 'function') {
      const buffer = new Uint32Array(1);
      const ceiling = Math.floor(4294967296 / count) * count;
      try {
        do { crypto.getRandomValues(buffer); } while (buffer[0] >= ceiling);
        return buffer[0] % count;
      } catch (_) { /* A denied crypto API can still use the ordinary RNG. */ }
    }
    return Math.floor(Math.random() * count);
  }

  function mount(container, options = {}) {
    if (!container || typeof container.appendChild !== 'function') throw new TypeError('룰렛을 넣을 DOM 요소가 필요합니다.');
    const previous = mounts.get(container);
    if (previous) previous();
    const doc = container.ownerDocument || host.document;
    const win = doc.defaultView || host;
    const config = options && typeof options === 'object' ? options : {};
    const storageKey = typeof config.storageKey === 'string' && config.storageKey ? config.storageKey : STORAGE_KEY;
    const defaults = validValues(config.defaults) ? config.defaults.slice() : DEFAULTS.slice();
    const wheelTitle = typeof config.title === 'string' && config.title.trim() ? config.title.trim() : '달리기 룰렛';
    const kickerText = typeof config.kicker === 'string' && config.kicker.trim() ? config.kicker.trim() : 'MONDAY / PLAY';
    const helpText = typeof config.helpText === 'string' && config.helpText.trim() ? config.helpText.trim() : '2~12칸 · 달리기 과제와 시간을 바로 수정해요. 서로 부딪히지 않을 공간을 확보하고, 속도·거리·시간은 사범님 지도에 맞춰 조절해요.';
    const prefix = 'mw-' + (++nextId);
    const disposers = [];
    const composing = new Set();
    let disposed = false;
    let spinning = false;
    let animationFrame = null;
    let layoutFrame = null;
    let rotation = 0;
    let destination = 0;
    let selected = -1;
    let fields = [];
    let paths = [];
    let labels = [];
    let storageMessage = '';
    let storageProblem = false;
    let restoredEmpty = false;
    let motionQuery = null;

    const requestFrame = win.requestAnimationFrame
      ? fn => win.requestAnimationFrame(fn)
      : fn => win.setTimeout(() => fn(win.performance.now()), 16);
    const cancelFrame = win.cancelAnimationFrame
      ? id => win.cancelAnimationFrame(id)
      : id => win.clearTimeout(id);
    function listen(target, type, handler, options) {
      target.addEventListener(type, handler, options);
      disposers.push(() => target.removeEventListener(type, handler, options));
    }
    function element(tag, className, text) {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }
    function setText(node, text) {
      if (node.textContent !== text) node.textContent = text;
    }
    function svgElement(tag, attributes, text) {
      const node = doc.createElementNS(SVG_NS, tag);
      Object.entries(attributes || {}).forEach(([key, value]) => node.setAttribute(key, String(value)));
      if (text !== undefined) node.textContent = text;
      return node;
    }
    function button(className, text) {
      const node = element('button', className, text);
      node.type = 'button';
      return node;
    }
    function loadValues() {
      try {
        const raw = win.localStorage.getItem(storageKey);
        const unsaved = unsavedValues.get(storageKey);
        if (unsaved) {
          storageProblem = true;
          storageMessage = '저장하지 못한 변경은 이 화면에서만 유지돼요. 새로고침하면 사라질 수 있어요.';
          return unsaved.slice();
        }
        if (!raw) return defaults.slice();
        const stored = JSON.parse(raw);
        if (stored && stored.version === 1 && validValues(stored.items)) return stored.items.slice();
        throw new Error('invalid saved exercises');
      } catch (_) {
        storageProblem = true;
        storageMessage = '저장 목록을 읽지 못했어요. 이 화면에서 사용할 수 있지만 저장 여부를 확인해 주세요.';
        return sessionValues.has(storageKey) ? sessionValues.get(storageKey).slice() : defaults.slice();
      }
    }
    const entries = loadValues().map(value => ({ value, fallback: value }));
    sessionValues.set(storageKey, entries.map(entry => entry.value));

    const root = element('section', 'mw-root');
    root.setAttribute('aria-labelledby', prefix + '-title');
    const layout = element('div', 'md-layout mw-layout');
    const play = element('div', 'md-play mw-play');
    const head = element('header', 'md-panelhead mw-panelhead');
    const kicker = element('span', 'md-kicker mw-kicker', kickerText);
    kicker.setAttribute('aria-hidden', 'true');
    const title = element('h2', 'mw-title', wheelTitle);
    title.id = prefix + '-title';
    head.append(kicker, title);

    const stage = element('div', 'mw-stage');
    const svg = svgElement('svg', { viewBox: '0 0 520 520', class: 'mw-wheel', role: 'img', 'aria-labelledby': prefix + '-svgtitle ' + prefix + '-svgdesc' });
    const svgTitle = svgElement('title', { id: prefix + '-svgtitle' }, wheelTitle);
    const svgDescription = svgElement('desc', { id: prefix + '-svgdesc' }, '맨 위의 고정 화살표가 가리키는 칸이 선택됩니다. 전체 운동명은 운동 목록과 선택 결과에서 읽을 수 있습니다.');
    const outer = svgElement('g', { 'aria-hidden': 'true', class: 'mw-ring' });
    outer.appendChild(svgElement('circle', { cx: 260, cy: 260, r: 244, fill: '#292332', stroke: '#625174', 'stroke-width': 2 }));
    outer.appendChild(svgElement('circle', { cx: 260, cy: 260, r: 226, fill: '#17171f', stroke: '#ae91cb', 'stroke-width': 2 }));
    for (let i = 0; i < 40; i++) {
      const p = point(i * 9, 238);
      outer.appendChild(svgElement('circle', { cx: p.x.toFixed(3), cy: p.y.toFixed(3), r: 4, fill: i % 2 ? '#c4a4ff' : '#ffe7b2', class: 'mw-bulb' }));
    }
    const rotor = svgElement('g', { class: 'mw-rotor', 'aria-hidden': 'true' });
    // Separate upright labels travel WITH their slice centres, not the fixed pointer.
    const labelLayer = svgElement('g', { class: 'mw-labels', 'aria-hidden': 'true' });
    const hub = svgElement('g', { 'aria-hidden': 'true', class: 'mw-hub' });
    hub.appendChild(svgElement('circle', { cx: 260, cy: 260, r: 46, fill: '#1b1d28', stroke: '#f7f1ff', 'stroke-width': 3 }));
    const pointer = svgElement('g', { class: 'mw-pointer', 'aria-hidden': 'true' });
    pointer.appendChild(svgElement('path', { d: 'M244 22 Q260 15 276 22 L260 68 Z', fill: '#ffe8aa', stroke: '#17171f', 'stroke-width': 4, 'stroke-linejoin': 'round' }));
    svg.append(svgTitle, svgDescription, outer, rotor, labelLayer, hub, pointer);
    stage.appendChild(svg);

    const result = element('div', 'md-result mw-result');
    result.id = prefix + '-result';
    result.setAttribute('role', 'status');
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('aria-atomic', 'true');
    const resultCaption = element('span', 'mw-result-caption');
    const resultValue = element('strong', 'mw-result-value');
    result.append(resultCaption, resultValue);
    result.addEventListener('click', () => { if (result.classList.contains('mw-has-result')) result.classList.remove('mw-has-result'); });
    const spin = button('md-primary mw-primary mw-hub-spin', '돌리기');
    spin.id = 'spinBtn'; // The shell's delegated draw effect intentionally uses this ID.
    spin.setAttribute('aria-describedby', prefix + '-status');
    spin.setAttribute('aria-label', '룰렛 돌리기');
    stage.appendChild(spin);
    const status = element('p', 'md-status mw-status');
    status.id = prefix + '-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    play.append(head, stage, result, status);

    const controls = element('aside', 'md-controls mw-controls');
    controls.setAttribute('aria-labelledby', prefix + '-editor-title');
    const editorHead = element('header', 'mw-editor-head');
    const editorTitle = element('h3', 'mw-editor-title', '운동 목록');
    editorTitle.id = prefix + '-editor-title';
    const countChip = element('span', 'md-chip mw-count');
    editorHead.append(editorTitle, countChip);
    const help = element('p', 'mw-help', helpText);
    help.id = prefix + '-help';
    const fieldset = element('fieldset', 'mw-fields');
    fieldset.appendChild(element('legend', 'mw-sr-only', '룰렛에 넣을 운동 편집'));
    const editor = element('ol', 'mw-editor');
    fieldset.appendChild(editor);
    const add = button('mw-add', '+ 운동 추가');
    fieldset.appendChild(add);
    const saveNote = element('p', 'mw-save-note');
    saveNote.id = prefix + '-save';
    saveNote.setAttribute('role', 'status');
    saveNote.setAttribute('aria-live', 'polite');
    controls.append(editorHead, help, fieldset, saveNote);
    layout.append(play, controls);
    root.appendChild(layout);
    container.replaceChildren(root);

    function autosize(input) {
      input.style.height = 'auto';
      input.style.height = Math.max(46, input.scrollHeight + 2) + 'px';
    }
    function canonicalValues() { return entries.map(entry => entry.value.trim() ? entry.value : entry.fallback); }
    function showSaveState() {
      setText(saveNote, storageMessage || '이 기기에 자동 저장돼요. 모든 칸의 추첨 확률은 같아요.');
      saveNote.classList.toggle('mw-save-warning', storageProblem);
    }
    function persist() {
      const values = canonicalValues();
      sessionValues.set(storageKey, values.slice());
      try {
        win.localStorage.setItem(storageKey, JSON.stringify({ version: 1, items: values }));
        unsavedValues.delete(storageKey);
        storageProblem = false;
        storageMessage = entries.some(entry => !entry.value.trim())
          ? '빈 칸은 저장하지 않아요. 이전 이름을 유지하고 있어요.'
          : '변경 사항을 이 기기에 저장했어요. 모든 칸의 추첨 확률은 같아요.';
      } catch (_) {
        unsavedValues.set(storageKey, values.slice());
        storageProblem = true;
        storageMessage = '자동 저장에 실패했어요. 지금은 사용할 수 있지만 새로고침하면 변경이 사라질 수 있어요.';
      }
      showSaveState();
    }
    function resetResult() {
      selected = -1;
      result.removeAttribute('data-winner');
      result.classList.remove('mw-has-result', 'mw-result-long', 'mw-result-xlong');
      setText(resultCaption, '오늘은 어떤 운동을 할까요?');
      setText(resultValue, '돌려서 골라요');
      paths.forEach(path => path.classList.remove('mw-selected-slice'));
      labels.forEach(label => label.classList.remove('mw-selected-label'));
    }
    function updateState() {
      const invalid = entries.map((entry, index) => entry.value.trim() ? -1 : index).filter(index => index >= 0);
      spin.disabled = spinning || composing.size > 0 || invalid.length > 0;
      fieldset.disabled = spinning;
      fields.forEach((field, index) => {
        field.input.disabled = spinning;
        field.remove.disabled = spinning || composing.size > 0 || entries.length === MIN;
        field.input.setAttribute('aria-invalid', String(invalid.includes(index)));
        field.row.classList.toggle('mw-invalid-row', invalid.includes(index));
        field.row.classList.toggle('mw-winning-row', selected === index);
      });
      add.disabled = spinning || composing.size > 0 || entries.length >= MAX;
      setText(add, entries.length >= MAX ? '최대 12칸이에요' : '+ 운동 추가');
      setText(countChip, entries.length + '칸');
      play.setAttribute('aria-busy', String(spinning));
      root.classList.toggle('mw-is-spinning', spinning);
      setText(spin, spinning ? '추첨중' : '돌리기');
      let message;
      if (spinning) message = '룰렛이 멈출 때까지 잠깐 기다려요. 목록 수정은 추첨 후에 가능해요.';
      else if (composing.size) message = '한글 입력을 마친 뒤 룰렛을 돌릴 수 있어요.';
      else if (invalid.length) message = (invalid[0] + 1) + '번 운동명을 입력해 주세요. 빈 칸을 떠나면 이전 이름으로 되돌려요.';
      else if (restoredEmpty) message = '빈 칸은 사용할 수 없어 이전 이름으로 되돌렸어요. 다시 수정할 수 있어요.';
      else if (selected >= 0) message = (selected + 1) + '번 칸 당첨! 주변을 확인하고 편안한 속도로 시작해요. 힘들거나 아프면 쉬어요.';
      else message = '목록을 확인하고 돌려요. 위쪽 화살표가 오늘의 운동을 골라줘요.';
      setText(status, message);
    }
    function drawRotation(angle) {
      rotor.setAttribute('transform', `rotate(${angle} 260 260)`);
      labels.forEach((label, index) => {
        const radius = entries.length >= 10 ? 168 : entries.length <= 6 ? 142 : 156;
        const p = point(index * 360 / entries.length + angle, radius);
        label.setAttribute('transform', `translate(${p.x.toFixed(4)} ${p.y.toFixed(4)})`);
      });
    }
    function renderWheel() {
      rotor.replaceChildren();
      labelLayer.replaceChildren();
      paths = [];
      labels = [];
      const dense = entries.length >= 10;
      const fontSize = dense ? 15 : entries.length === 9 ? 18 : entries.length >= 7 ? 20 : 23;
      const capacity = dense ? 4 : 4;
      const lineLimit = 3;
      const lineGap = fontSize * (dense ? 1 : 1.18);
      entries.forEach((entry, index) => {
        const path = svgElement('path', { d: sectorPath(index, entries.length), fill: COLORS[index], class: 'mw-slice', 'data-index': index });
        rotor.appendChild(path);
        paths.push(path);
        const label = svgElement('g', { class: 'mw-label', 'data-index': index });
        const lines = wrapLabel(entry.value.trim() ? entry.value : entry.fallback, capacity, lineLimit);
        const text = svgElement('text', { 'text-anchor': 'middle', 'font-size': fontSize, fill: '#262135' });
        lines.forEach((line, lineIndex) => {
          text.appendChild(svgElement('tspan', { x: 0, y: (lineIndex - (lines.length - 1) / 2) * lineGap + fontSize * 0.34 }, line));
        });
        label.appendChild(text);
        labelLayer.appendChild(label);
        labels.push(label);
      });
      drawRotation(rotation);
      svg.setAttribute('data-count', entries.length);
    }
    function renderEditor() {
      editor.replaceChildren();
      fields = entries.map((entry, index) => {
        const row = element('li', 'mw-row');
        const label = element('label', 'mw-row-number', String(index + 1).padStart(2, '0'));
        const input = element('textarea', 'mw-input');
        input.id = prefix + '-exercise-' + index;
        input.rows = 1;
        input.value = entry.value;
        input.setAttribute('data-index', index);
        input.setAttribute('aria-label', (index + 1) + '번 운동명');
        input.setAttribute('aria-describedby', prefix + '-help ' + prefix + '-status');
        input.setAttribute('spellcheck', 'false');
        input.setAttribute('wrap', 'soft');
        label.htmlFor = input.id;
        const remove = button('mw-remove', '×');
        remove.setAttribute('data-remove', index);
        remove.setAttribute('aria-label', (index + 1) + '번 운동 삭제');
        remove.title = '이 운동 삭제 (최소 2칸)';
        row.append(label, input, remove);
        editor.appendChild(row);
        autosize(input);
        return { row, input, remove };
      });
      updateState();
    }
    function inputIndex(target) {
      if (!target || typeof target.getAttribute !== 'function') return -1;
      const value = target.getAttribute('data-index');
      if (value === null) return -1;
      const index = Number(value);
      return fields[index] && fields[index].input === target ? index : -1;
    }
    function commitInput(input) {
      const index = inputIndex(input);
      if (index < 0 || spinning || disposed) return;
      restoredEmpty = false;
      entries[index].value = input.value;
      autosize(input);
      resetResult();
      renderWheel();
      persist();
      updateState();
    }
    listen(editor, 'focusin', event => {
      const index = inputIndex(event.target);
      if (index >= 0 && entries[index].value.trim()) entries[index].fallback = entries[index].value;
    });
    listen(editor, 'compositionstart', event => {
      if (spinning || inputIndex(event.target) < 0) return;
      composing.add(event.target);
      restoredEmpty = false;
      updateState();
    });
    listen(editor, 'input', event => {
      if (disposed || spinning || inputIndex(event.target) < 0) return;
      if (event.isComposing || composing.has(event.target)) { autosize(event.target); return; }
      commitInput(event.target);
    });
    listen(editor, 'compositionend', event => {
      composing.delete(event.target);
      commitInput(event.target);
    });
    listen(editor, 'focusout', event => {
      const index = inputIndex(event.target);
      if (index < 0 || spinning || disposed || composing.has(event.target)) return;
      const entry = entries[index];
      if (entry.value === event.target.value && entry.value.trim()) {
        entry.fallback = entry.value;
        autosize(event.target);
        updateState();
        return;
      }
      // Also covers a value changed by an autofill tool without an input event.
      entry.value = event.target.value;
      if (!entry.value.trim()) {
        entry.value = entry.fallback;
        event.target.value = entry.value;
        restoredEmpty = true;
      } else {
        entry.fallback = entry.value;
        restoredEmpty = false;
      }
      resetResult();
      autosize(event.target);
      renderWheel();
      persist();
      updateState();
    });
    listen(editor, 'click', event => {
      const target = event.target && event.target.closest ? event.target.closest('[data-remove]') : null;
      if (!target || disposed || spinning || composing.size || entries.length <= MIN) return;
      const index = Number(target.getAttribute('data-remove'));
      if (!fields[index] || fields[index].remove !== target || target.disabled) return;
      entries.splice(index, 1);
      restoredEmpty = false;
      rotation = 0;
      resetResult();
      renderWheel();
      renderEditor();
      persist();
      fields[Math.min(index, fields.length - 1)].input.focus();
    });
    listen(add, 'click', () => {
      if (disposed || spinning || composing.size || entries.length >= MAX) return;
      let number = entries.length + 1;
      while (entries.some(entry => entry.value === '운동 ' + number)) number++;
      const value = '운동 ' + number;
      entries.push({ value, fallback: value });
      restoredEmpty = false;
      rotation = 0;
      resetResult();
      renderWheel();
      renderEditor();
      persist();
      const input = fields[fields.length - 1].input;
      input.focus();
      input.select();
    });

    function finishSpin() {
      if (disposed || !spinning) return;
      if (animationFrame !== null) cancelFrame(animationFrame);
      animationFrame = null;
      rotation = normalize(destination);
      drawRotation(rotation);
      selected = indexAtPointer(rotation, entries.length);
      spinning = false;
      paths[selected].classList.add('mw-selected-slice');
      labels[selected].classList.add('mw-selected-label');
      result.classList.add('mw-has-result');
      const winnerLength = graphemes(entries[selected].value.trim()).length;
      result.classList.toggle('mw-result-long', winnerLength > 8);
      result.classList.toggle('mw-result-xlong', winnerLength > 12);
      setText(resultCaption, '오늘의 운동 · ' + (selected + 1) + '번 칸');
      setText(resultValue, entries[selected].value);
      result.setAttribute('data-winner', selected);
      result.classList.remove('is-winner-pop');
      void result.offsetWidth;
      result.classList.add('is-winner-pop');
      try { win.playGameSound?.('rouletteWin'); } catch (_) {}
      try { win.triggerGameFx?.('confetti', stage); } catch (_) {}
      try {
        const rawText = String(entries[selected].value || '').trim();
        const m = rawText.match(/^(.*?)\s+((?:좌우\s*)?\d+\s*(?:초(?:씩|동안|간)?|분(?:씩|동안|간)?|회|번|세트|개)(?:\s*(?:동안|씩)?\s*\d+\s*(?:초|분|회|번|세트|개))*)$/);
        const exName = m && m[1].trim() ? m[1].trim() : rawText;
        const exMetric = m && m[2] ? m[2].trim() : '';
        win.showIfirstResultPopup?.(play, exName, '오늘의 운동 · ' + (selected + 1) + '번 칸', '#a871ed', () => {
          resetResult();
          updateState();
        }, { metric: exMetric, popupKind: 'wheel' });
      } catch (_) {}
      updateState();
    }
    listen(spin, 'click', () => {
      if (disposed || spinning || composing.size || entries.some(entry => !entry.value.trim())) return;
      restoredEmpty = false;
      resetResult();
      result.removeAttribute('data-winner');
      spinning = true;
      setText(resultCaption, '두근두근, 오늘의 운동은?');
      setText(resultValue, '고르는 중…');
      updateState();
      const startAngle = rotation;
      const index = randomIndex(entries.length, win);
      destination = spinDestination(startAngle, index, entries.length);
      if (motionQuery && motionQuery.matches) {
        // One frame gives assistive technology a clear busy state, with no rotation.
        animationFrame = requestFrame(finishSpin);
        return;
      }
      const began = win.performance.now();
      let lastTickSlice = indexAtPointer(startAngle, entries.length);
      function animate(now) {
        animationFrame = null;
        if (disposed || !spinning) return;
        const progress = Math.min(1, Math.max(0, (now - began) / 4600));
        rotation = startAngle + (destination - startAngle) * easeOut(progress);
        drawRotation(rotation);
        const curSlice = indexAtPointer(rotation, entries.length);
        if (curSlice !== lastTickSlice) {
          lastTickSlice = curSlice;
          try { win.playGameSound?.('rouletteTick'); } catch (_) {}
        }
        if (progress >= 1) finishSpin();
        else animationFrame = requestFrame(animate);
      }
      animationFrame = requestFrame(animate);
    });
    if (typeof win.matchMedia === 'function') {
      motionQuery = win.matchMedia('(prefers-reduced-motion: reduce)');
      const onMotionChange = event => { if (event.matches && spinning) finishSpin(); };
      if (typeof motionQuery.addEventListener === 'function') listen(motionQuery, 'change', onMotionChange);
      else if (typeof motionQuery.addListener === 'function') {
        motionQuery.addListener(onMotionChange);
        disposers.push(() => motionQuery.removeListener(onMotionChange));
      }
    }
    listen(win, 'resize', () => {
      if (layoutFrame !== null) cancelFrame(layoutFrame);
      layoutFrame = requestFrame(() => {
        layoutFrame = null;
        if (!disposed) fields.forEach(field => autosize(field.input));
      });
    });
    function cleanup() {
      if (disposed) return;
      disposed = true;
      spinning = false;
      if (animationFrame !== null) cancelFrame(animationFrame);
      if (layoutFrame !== null) cancelFrame(layoutFrame);
      animationFrame = layoutFrame = null;
      composing.clear();
      disposers.splice(0).forEach(dispose => dispose());
      if (mounts.get(container) === cleanup) mounts.delete(container);
      root.remove();
      fields = [];
      paths = [];
      labels = [];
    }
    mounts.set(container, cleanup);
    renderWheel();
    renderEditor();
    resetResult();
    updateState();
    showSaveState();
    return cleanup;
  }

  const api = Object.freeze({ mount });
  host.MondayWheel = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = { mount, internals: { MIN, MAX, STORAGE_KEY, DEFAULTS, normalize, indexAtPointer, targetRotation, spinDestination, sectorPath, wrapLabel, validValues, easeOut, randomIndex } };
  }
})(typeof window !== 'undefined' ? window : globalThis);
