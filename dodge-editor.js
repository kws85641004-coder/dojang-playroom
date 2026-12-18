/* 한국어 능력 피구 편집기. 저장 전 변경은 내부 초안에만 보관합니다. */
(function (global) {
  'use strict';
  let sequence = 0;
  const tiers = [
    { id: 'fun', label: '재미', color: '#4ade80' },
    { id: 'strategy', label: '전략', color: '#facc15' },
    { id: 'flip', label: '판뒤집기', color: '#fb7185' }
  ];
  const scopes = [
    { id: 'team', label: '팀 전체' },
    { id: 'random', label: '개인 · 랜덤' }
  ];
  const durations = ['즉발', '한 턴', '한 라운드', '경기 내내'];

  function mount(container, options) {
    if (!container || container.nodeType !== 1) throw new TypeError('편집기를 넣을 DOM 요소가 필요합니다.');
    const config = options || {};
    if (!Array.isArray(config.cards)) throw new TypeError('cards 배열이 필요합니다.');
    ['onSave', 'onReset', 'onCancel'].forEach(function (key) {
      if (typeof config[key] !== 'function') throw new TypeError(key + ' 함수가 필요합니다.');
    });
    if (container.__dodgeEditorDispose) container.__dodgeEditorDispose();
    const doc = container.ownerDocument;
    const prefix = 'dodge-powers-' + (++sequence) + '-';
    const copy = function (value) { return value && typeof value === 'object' ? Object.assign({}, value) : {}; };
    const draft = config.cards.map(function (card, index) {
      const item = copy(card);
      if (item.id == null || item.id === '') item.id = 'power-import-' + index;
      item.name = item.name == null ? '' : String(item.name);
      item._editorEffect = String(item.desc != null ? item.desc : item.description != null ? item.description : '');
      item.tier = item.tier || 'fun'; item.scope = item.scope || 'team';
      item.duration = item.duration || '즉발'; item.enabled = item.enabled !== false;
      item.instantWin = item.instantWin === true;
      return item;
    });
    let selected = draft.length ? 0 : -1;
    let busy = false;
    const removers = [];
    function el(tag, cls, text) {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    }
    function listen(node, event, fn) { node.addEventListener(event, fn); removers.push(function () { node.removeEventListener(event, fn); }); }
    const root = el('section', 'dodge-editor');
    root.setAttribute('aria-labelledby', prefix + 'heading');
    const header = el('header', 'de-header');
    const titleBox = el('div');
    titleBox.append(el('p', 'de-eyebrow', '증강 피구 · 설정'), el('h2', 'de-title', '능력 편집기'));
    const count = el('p', 'de-count'); count.setAttribute('aria-live', 'polite');
    header.append(titleBox, count);
    const columns = el('div', 'de-columns');
    const listPanel = el('section', 'de-panel de-list-panel');
    const listTitle = el('h3', 'de-panel-title', '능력 목록');
    const list = el('div', 'de-list'); list.setAttribute('role', 'list');
    const add = el('button', 'de-button de-add', '+ 새 능력 추가'); add.type = 'button';
    listPanel.append(listTitle, list, add);

    const editPanel = el('section', 'de-panel de-edit-panel');
    const editTitle = el('h3', 'de-panel-title', '선택 능력 편집');
    const form = el('form', 'de-form'); form.noValidate = true;
    function labeled(labelText, input, id, help) {
      const wrap = el('div', 'de-field'); const label = el('label', 'de-label', labelText); label.htmlFor = id;
      input.id = id; wrap.append(label, input); if (help) wrap.append(help); return wrap;
    }
    const name = el('input', 'de-input'); name.type = 'text'; name.maxLength = 80; name.autocomplete = 'off'; name.required = true;
    const desc = el('textarea', 'de-input de-desc'); desc.rows = 4;
    const tier = el('select', 'de-input'); tiers.forEach(function (v) { const o = el('option', '', v.label); o.value = v.id; tier.append(o); });
    const scope = el('select', 'de-input'); scopes.forEach(function (v) { const o = el('option', '', v.label); o.value = v.id; scope.append(o); });
    const duration = el('select', 'de-input'); durations.forEach(function (v) { const o = el('option', '', v); o.value = v; duration.append(o); });
    const instantWrap = el('label', 'de-check-field'); const instant = el('input'); instant.type = 'checkbox'; instant.id = prefix + 'instant';
    instantWrap.append(instant, el('span', '', '즉시 승리 조건'));
    const error = el('p', 'de-error'); error.id = prefix + 'error'; error.hidden = true; error.setAttribute('role', 'alert');
    [name, desc, tier, scope, duration].forEach(function (input, i) { input.setAttribute('aria-describedby', prefix + 'error'); if (i === 0) input.setAttribute('aria-required', 'true'); });
    form.append(labeled('능력 이름', name, prefix + 'name'), labeled('설명 · 효과', desc, prefix + 'desc'),
      labeled('적용 범위', scope, prefix + 'scope'), labeled('지속시간', duration, prefix + 'duration'),
      labeled('등급', tier, prefix + 'tier'), instantWrap, error);
    const editActions = el('div', 'de-edit-actions');
    const remove = el('button', 'de-button de-delete', '능력 삭제'); remove.type = 'button';
    editActions.append(remove); form.append(editActions); editPanel.append(editTitle, form);
    columns.append(listPanel, editPanel);
    const status = el('p', 'de-status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const footer = el('footer', 'de-footer');
    const actions = el('div', 'de-actions');
    const copyData = el('button', 'de-button de-copy-data', '데이터 복사'); copyData.type = 'button';
    const reset = el('button', 'de-button de-reset', '기본 목록 복원'); reset.type = 'button';
    const cancel = el('button', 'de-button de-cancel', '취소'); cancel.type = 'button';
    const save = el('button', 'de-button de-save', '저장'); save.type = 'button';
    actions.append(copyData, reset, cancel, save); footer.append(actions);
    root.append(header, columns, status, footer); container.append(root);
    function current() { return selected >= 0 ? draft[selected] : null; }
    function setStatus(text, isError) { status.textContent = text || ''; status.classList.toggle('is-error', !!isError); }
    function capture() {
      const item = current(); if (!item) return;
      item.name = name.value; item._editorEffect = desc.value; item.scope = scope.value;
      item.duration = duration.value; item.tier = tier.value; item.instantWin = instant.checked;
    }
    function exportCards() {
      return draft.map(function (item) {
        const result = copy(item); const effect = String(result._editorEffect == null ? '' : result._editorEffect).trim();
        delete result._editorEffect;
        if (Object.prototype.hasOwnProperty.call(result, 'desc') || !Object.prototype.hasOwnProperty.call(result, 'description')) result.desc = effect;
        if (Object.prototype.hasOwnProperty.call(result, 'description')) result.description = effect;
        result.name = String(result.name == null ? '' : result.name).trim();
        return result;
      });
    }
    listen(copyData, 'click', function () {
      capture();
      const text = JSON.stringify(exportCards());
      const done = function () { setStatus('능력 데이터를 복사했어요. 새 앱 능력피구 편집에서 데이터 붙여넣기를 누르세요.'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(); });
      } else fallbackCopy();
      function fallbackCopy() {
        const ta = doc.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        doc.body.append(ta); ta.select();
        try { doc.execCommand('copy'); done(); } catch (e) { setStatus('복사에 실패했어요.', true); }
        ta.remove();
      }
    });
    function render() {
      list.replaceChildren();
      count.textContent = draft.length + '개 등록 · ' + draft.filter(function (x) { return x.enabled; }).length + '개 활성화';
      draft.forEach(function (item, index) {
        const row = el('div', 'de-card' + (index === selected ? ' is-selected' : '')); row.setAttribute('role', 'listitem');
        const toggleLabel = el('label', 'de-toggle'); const toggle = el('input'); toggle.type = 'checkbox'; toggle.checked = item.enabled; toggle.id = prefix + 'enabled-' + index;
        toggle.setAttribute('aria-label', (item.name || '이름 없는 능력') + ' 활성화');
        toggleLabel.append(toggle, el('span', '', '사용'));
        const pick = el('button', 'de-card-pick'); pick.type = 'button'; pick.setAttribute('aria-pressed', String(index === selected));
        const heading = el('span', 'de-card-heading'); heading.append(el('strong', 'de-card-name', item.name || '이름 없음'));
        const badge = el('span', 'de-tier-badge', (tiers.find(function (x) { return x.id === item.tier; }) || { label: item.tier }).label); badge.dataset.tier = String(item.tier || '');
        const meta = el('span', 'de-card-meta', (item.scope === 'random' ? '개인 · 랜덤' : item.scope === 'team' ? '팀 전체' : String(item.scope)) + ' · ' + String(item.duration || '즉발'));
        heading.append(badge, meta); pick.append(heading);
        row.append(toggleLabel, pick); list.append(row);
        listen(toggle, 'change', function () { item.enabled = toggle.checked; render(); setStatus('활성화 상태는 초안에 반영됐어요. 저장을 눌러야 적용됩니다.'); });
        listen(pick, 'click', function () { capture(); selected = index; error.hidden = true; render(); name.focus(); });
      });
      const item = current(); editPanel.hidden = !item; form.hidden = !item;
      if (!item) { editTitle.textContent = '능력을 추가해 주세요'; name.value = ''; desc.value = ''; remove.disabled = true; }
      else {
        editTitle.textContent = item.name ? '편집 · ' + item.name : '새 능력 편집';
        name.value = item.name; desc.value = item._editorEffect; scope.value = item.scope; duration.value = durations.includes(item.duration) ? item.duration : '즉발'; tier.value = tiers.some(function (x) { return x.id === item.tier; }) ? item.tier : 'fun'; instant.checked = item.instantWin;
        remove.disabled = false;
      }
    }
    [name, desc, scope, duration, tier, instant].forEach(function (input) {
      listen(input, input.type === 'checkbox' || input.tagName === 'SELECT' ? 'change' : 'input', function () { capture(); error.hidden = true; updateSummary(); });
    });
    function updateSummary() {
      count.textContent = draft.length + '개 등록 · ' + draft.filter(function (x) { return x.enabled; }).length + '개 활성화';
      const row = list.children[selected]; const item = current();
      if (row && item) {
        row.querySelector('.de-card-name').textContent = item.name || '이름 없음';
        const badge = row.querySelector('.de-tier-badge');
        badge.textContent = (tiers.find(function (x) { return x.id === item.tier; }) || { label: item.tier }).label;
        badge.dataset.tier = String(item.tier || '');
        row.querySelector('.de-card-meta').textContent = (item.scope === 'random' ? '개인 · 랜덤' : item.scope === 'team' ? '팀 전체' : String(item.scope)) + ' · ' + String(item.duration || '즉발');
        editTitle.textContent = item.name ? '편집 · ' + item.name : '새 능력 편집';
      }
    }
    listen(add, 'click', function () {
      capture(); let id;
      do { id = 'power-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9); }
      while (draft.some(function (item) { return String(item.id) === id; }));
      draft.push({ id: id, name: '', desc: '', tier: 'fun', scope: 'team', duration: '즉발', enabled: true, instantWin: false, _editorEffect: '' });
      selected = draft.length - 1; setStatus('새 능력을 추가했어요. 이름과 설명을 입력해 주세요.'); render(); name.focus();
    });
    listen(remove, 'click', function () {
      if (!current()) return;
      const deleted = current().name || '선택한 능력'; draft.splice(selected, 1); selected = draft.length ? Math.min(selected, draft.length - 1) : -1;
      error.hidden = true; setStatus(deleted + ' 능력을 목록에서 삭제했어요. 저장해야 적용됩니다.'); render();
    });
    listen(save, 'click', function () {
      if (busy) return; capture(); error.hidden = true;
      const invalid = draft.findIndex(function (item) { return !String(item.name || '').trim(); });
      if (invalid >= 0) { selected = invalid; render(); error.textContent = '능력 이름을 입력해 주세요.'; error.hidden = false; name.setAttribute('aria-invalid', 'true'); name.focus(); return; }
      name.removeAttribute('aria-invalid'); busy = true; save.disabled = true; setStatus('저장 중…');
      try {
        const result = config.onSave(exportCards());
        if (result && typeof result.then === 'function') Promise.resolve(result).then(function () { cleanup(); }, failed);
        else cleanup();
      } catch (e) { failed(e); }
    });
    function failed(e) { if (disposed) return; busy = false; save.disabled = false; setStatus('저장하지 못했어요. 변경 내용은 초안에 남아 있습니다. ' + (e && e.message ? e.message : ''), true); }
    let disposed = false;
    function cleanup() { if (disposed) return; disposed = true; removers.forEach(function (fn) { fn(); }); if (container.__dodgeEditorDispose === dispose) delete container.__dodgeEditorDispose; if (root.parentNode === container) root.remove(); }
    function dispose() { cleanup(); }
    listen(cancel, 'click', function () { if (!busy) { config.onCancel(); cleanup(); } });
    listen(reset, 'click', function () {
      if (busy) return; busy = true; reset.disabled = true; setStatus('기본 능력 목록으로 복원 중…');
      try { const result = config.onReset(); if (result && typeof result.then === 'function') Promise.resolve(result).then(cleanup, function (e) { busy = false; reset.disabled = false; setStatus('기본 목록을 복원하지 못했어요. ' + (e && e.message ? e.message : ''), true); }); else cleanup(); }
      catch (e) { busy = false; reset.disabled = false; setStatus('기본 목록을 복원하지 못했어요. ' + (e && e.message ? e.message : ''), true); }
    });
    container.__dodgeEditorDispose = dispose;
    render();
    return dispose;
  }
  global.DodgeEditor = Object.freeze({ mount: mount });
})(window);
