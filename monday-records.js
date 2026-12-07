/* Partner-entered Monday rope records. Local-only; no clocks or network calls. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MondayRecords = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const KEY = 'dojang-monday-rope-records-v1';
  const EVENTS = Object.freeze(['이중뛰기', '모아뛰기', '번갈아뛰기', '스피드 줄넘기']);
  const DURATIONS = Object.freeze([30, 60, 120]);
  const mounts = new WeakMap();
  let serial = 0;
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalizeName = value => String(value).normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ko-KR');
  const today = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  function fail(field, message) { const error = new Error(message); error.field = field; throw error; }
  function text(value, field, label, max, required) {
    if (typeof value !== 'string') fail(field, `${label}을 확인해 주세요.`);
    const result = value.trim();
    if ((required && !result) || Array.from(result).length > max) fail(field, `${label}은 ${required ? '1' : '0'}~${max}자로 입력해 주세요.`);
    return result;
  }
  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    if (year < 1 || month < 1 || month > 12 || day < 1) return false;
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  }
  function validateRecord(input) {
    if (!input || typeof input !== 'object') fail('name', '기록을 확인해 주세요.');
    const name = text(input.name, 'name', '아이 이름', 40, true);
    if (!validDate(input.date)) fail('date', '측정일을 올바른 YYYY-MM-DD 날짜로 입력해 주세요.');
    if (!EVENTS.includes(input.event)) fail('event', '줄넘기 종목을 선택해 주세요.');
    const duration = typeof input.duration === 'string' && /^(30|60|120)$/.test(input.duration) ? Number(input.duration) : input.duration;
    if (!DURATIONS.includes(duration)) fail('duration', '측정 시간은 30초, 60초, 120초 중에서 선택해 주세요.');
    const count = typeof input.count === 'string' && /^\d+$/.test(input.count) ? Number(input.count) : input.count;
    if (!Number.isInteger(count) || count < 0 || count > 9999) fail('count', '횟수는 0~9999의 정수로 입력해 주세요.');
    return {name, date: input.date, event: input.event, duration, count,
      partner: text(input.partner === undefined ? '' : input.partner, 'partner', '기록 파트너 이름', 40, false),
      note: text(input.note === undefined ? '' : input.note, 'note', '메모', 200, false)};
  }
  function parseRecords(raw) {
    if (raw === null) return [];
    const data = JSON.parse(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.records)) throw new Error('알 수 없는 기록 형식');
    const ids = new Set();
    return data.records.map(record => {
      if (!record || typeof record.id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(record.id) || ids.has(record.id)) throw new Error('기록 ID 오류');
      ids.add(record.id);
      return {id: record.id, ...validateRecord(record)};
    });
  }
  function rankRecords(records, options = {}) {
    const event = options.event || EVENTS[0], duration = Number(options.duration || 30), date = options.date || '';
    const best = new Map();
    records.forEach(record => {
      if (record.event !== event || record.duration !== duration || (date && record.date !== date)) return;
      const key = normalizeName(record.name), prior = best.get(key);
      if (!prior || record.count > prior.count || (record.count === prior.count && `${record.date}/${record.id}` < `${prior.date}/${prior.id}`)) best.set(key, record);
    });
    const sorted = [...best.values()].sort((a, b) => b.count - a.count || normalizeName(a.name).localeCompare(normalizeName(b.name), 'ko'));
    let rank = 0;
    return sorted.map((record, index) => { if (!index || record.count !== sorted[index - 1].count) rank = index + 1; return {...record, rank}; });
  }
  function csvCell(value) {
    let content = String(value);
    // Guard formula prefixes even after whitespace/control characters (Excel/Sheets).
    if (/^[\s\u0000-\u001f]*[=+\-@]/.test(content) || /^[\t\r\n]/.test(content)) content = "'" + content;
    return '"' + content.replace(/"/g, '""') + '"';
  }
  function toCSV(records) {
    const rows = [['아이 이름', '측정일', '종목', '측정 시간(초)', '횟수', '기록 파트너', '메모'],
      ...records.map(r => [r.name, r.date, r.event, r.duration, r.count, r.partner, r.note])];
    return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
  function mount(host) {
    if (!host || !host.ownerDocument) throw new TypeError('기록을 표시할 요소가 필요해요.');
    mounts.get(host)?.();
    const doc = host.ownerDocument, win = doc.defaultView, prefix = `mr${++serial}`;
    const root = doc.createElement('section'); root.className = 'mr-room'; root.setAttribute('aria-label', '월요일 줄넘기 기록실');
    let records = [], snapshot = null, rawBackup = null, locked = '', corrupt = false, disposed = false;
    let editing = null, pending = null, filter = '', notice = '', noticeError = false;
    let exactFilter = false;
    let draft = blank();
    const ranking = {event: EVENTS[0], duration: '30', scope: 'all', date: today()};
    function blank() { return {name: '', date: today(), event: EVENTS[0], duration: '30', count: '', partner: '', note: ''}; }
    try {
      snapshot = win.localStorage.getItem(KEY); rawBackup = snapshot;
      try { records = parseRecords(snapshot); }
      catch { corrupt = true; locked = '저장된 기록 형식을 확인할 수 없어 읽기 전용으로 열었어요. 원본은 덮어쓰지 않았어요. 원본 백업 후에만 초기화를 결정해 주세요.'; }
    } catch { locked = '브라우저 저장소에 접근할 수 없어 읽기 전용이에요. 기존 기록이 있을 수 있으므로 새 기록을 저장하지 않아요. 브라우저 설정을 확인하고 다시 열어 주세요.'; }
    host.replaceChildren(root);
    const q = selector => root.querySelector(selector);
    const options = (values, selected, suffix = '') => values.map(value => `<option value="${esc(value)}"${String(value) === String(selected) ? ' selected' : ''}>${esc(value)}${suffix}</option>`).join('');
    function status(message, error = false) {
      notice = message; noticeError = error;
      const node = q('[data-mr-status]');
      if (node) { node.textContent = message; node.classList.toggle('mr-error', error); }
    }
    function lock(message, raw) {
      locked = message; rawBackup = raw;
      try { parseRecords(raw); corrupt = false; } catch { corrupt = true; }
      pending = null; render();
    }
    function commit(next) {
      if (locked || disposed) return false;
      try {
        const current = win.localStorage.getItem(KEY);
        if (current !== snapshot) {
          lock('다른 화면에서 저장된 기록이 바뀌었어요. 덮어쓰지 않고 읽기 전용으로 전환했어요. 이 화면의 입력은 남아 있어요. 기록실을 다시 열어 최신 기록을 확인해 주세요.', current);
          return false;
        }
        const encoded = JSON.stringify({version: 1, records: next});
        win.localStorage.setItem(KEY, encoded);
        snapshot = encoded; rawBackup = encoded; records = next;
        return true;
      } catch {
        status('저장에 실패했어요. 기존 기록과 입력 내용은 그대로예요. 저장 공간·브라우저 설정을 확인한 뒤 다시 시도해 주세요.', true);
        return false;
      }
    }
    function render() {
      if (disposed) return;
      root.innerHTML = `<header class="mr-heading"><div><span class="mr-kicker">MONDAY · ROPE RECORDS</span><h2>뛴 만큼, 자란 만큼.</h2><p>파트너가 세어 주고, 내 이름으로 남기는 줄넘기 기록실</p></div><span class="mr-total">${corrupt ? '원본 보호 중' : `${records.length}개의 도전`}</span></header>
        <aside class="mr-local"><b>이 기기 · 이 브라우저에만 저장돼요.</b> 이름과 기록은 서버로 보내지 않아요. 다른 기기와 공유되지 않으며, 브라우저 데이터 삭제·기기 변경 시 사라질 수 있어요. CSV를 주기적으로 백업하고 공용 화면의 이름 노출에 주의해 주세요.</aside>
        <p class="mr-name-note">동명이인은 꼭 구분해 주세요. 서로 다른 아이는 <b>고유한 전체 이름</b> 또는 <b>김민수 A / 김민수 B</b>로 입력해요. 공백·대소문자·전각 차이만 있는 이름은 같은 아이로 묶어요.</p>
        <div class="mr-storage" ${locked ? '' : 'hidden'}><p role="alert">${esc(locked)}</p>${rawBackup !== null ? '<button type="button" data-mr-action="raw">저장 원본 백업</button>' : ''}${corrupt ? '<button type="button" data-mr-action="reset">원본 초기화…</button>' : ''}</div>
        <p data-mr-status class="mr-status${noticeError ? ' mr-error' : ''}" role="status" aria-live="polite">${esc(notice)}</p>
        <div data-mr-confirm></div><div class="mr-workspace"><section class="mr-panel mr-entry"><div class="mr-panel-title"><span class="mr-kicker">01 · PARTNER ENTRY</span><h3>${editing ? '기록 수정하기' : '오늘의 도전 남기기'}</h3></div>
        <form data-mr-form novalidate><fieldset ${locked ? 'disabled' : ''}><legend class="mr-sr-only">파트너 수동 기록 입력</legend><div class="mr-fields">
          <label class="mr-span">아이 이름 <input name="name" maxlength="40" autocomplete="off" required value="${esc(draft.name)}" placeholder="예: 김민수 A"></label>
          <label>측정일 <input name="date" type="date" required value="${esc(draft.date)}"></label>
          <label>줄넘기 종목 <select name="event">${options(EVENTS, draft.event)}</select></label>
          <label>측정 시간 <select name="duration">${options(DURATIONS, draft.duration, '초')}</select></label>
          <label>성공 횟수 <span class="mr-input-unit"><input name="count" type="number" inputmode="numeric" min="0" max="9999" step="1" required value="${esc(draft.count)}" placeholder="0"><span>회</span></span></label>
          <label class="mr-span">기록 파트너 <small>선택 · 40자 이내</small><input name="partner" maxlength="40" autocomplete="off" value="${esc(draft.partner)}"></label>
          <label class="mr-span">메모 <small>선택 · 200자 이내</small><textarea name="note" rows="2" maxlength="200">${esc(draft.note)}</textarea></label>
        </div><p class="mr-help">30초가 기본이에요. 순위는 <b>같은 종목 + 같은 시간</b>끼리만 비교해요. 다음 측정일에도 새 기록을 추가하면 성장 이력이 쌓여요. 자동 측정·예약은 없어요.</p><div class="mr-actions"><button class="mr-primary" type="submit">${editing ? '수정 내용 저장' : '기록 저장하기'}</button>${editing ? '<button type="button" data-mr-action="cancel-edit">수정 취소</button>' : ''}</div></fieldset></form></section>
        <section class="mr-panel mr-ranking" aria-label="줄넘기 명예의 전당"><span class="mr-kicker">02 · PERSONAL BEST</span><h3>나의 최고, 우리의 자랑</h3><div class="mr-rank-controls">
          <label>종목 <select data-mr-rank="event">${options(EVENTS, ranking.event)}</select></label><label>시간 <select data-mr-rank="duration">${options(DURATIONS, ranking.duration, '초')}</select></label>
          <label>비교 범위 <select data-mr-rank="scope"><option value="all"${ranking.scope === 'all' ? ' selected' : ''}>전체 기간</option><option value="date"${ranking.scope === 'date' ? ' selected' : ''}>특정 측정일</option></select></label><label data-mr-rank-date ${ranking.scope === 'date' ? '' : 'hidden'}>측정일 <input type="date" data-mr-rank="date" value="${esc(ranking.date)}" list="${prefix}dates"></label>
          <datalist id="${prefix}dates">${[...new Set(records.map(r => r.date))].sort().map(date => `<option value="${date}"></option>`).join('')}</datalist>
        </div><div data-mr-leaderboard aria-live="polite"></div></section></div>
        <section class="mr-panel mr-history" aria-label="전체 기록과 개인 이력"><div class="mr-history-heading"><div><span class="mr-kicker">03 · GROWTH LOG</span><h3>한 번 한 번이 나의 성장</h3></div><button type="button" data-mr-action="csv" ${!records.length || corrupt ? 'disabled' : ''}>전체 기록 CSV 백업</button></div><label class="mr-filter">아이 이름으로 이력 찾기 <input type="search" data-mr-filter value="${esc(filter)}" maxlength="40" placeholder="전체 이름 또는 이름 일부" autocomplete="off"></label><div data-mr-history></div></section>`;
      renderRanks(); renderHistory(); renderConfirm();
    }
    function renderRanks() {
      const target = q('[data-mr-leaderboard]');
      if (!target) return;
      if (corrupt) { target.innerHTML = '<p class="mr-empty">원본 확인 전에는 순위를 계산하지 않아요.</p>'; return; }
      if (ranking.scope === 'date' && !validDate(ranking.date)) { target.innerHTML = '<p class="mr-empty">비교할 측정일을 선택해 주세요.</p>'; return; }
      const ranks = rankRecords(records, {event: ranking.event, duration: ranking.duration, date: ranking.scope === 'date' ? ranking.date : ''});
      target.innerHTML = `<p class="mr-help">${esc(ranking.event)} · ${esc(ranking.duration)}초 · ${ranking.scope === 'all' ? '전체 기간' : esc(ranking.date)}<br>아이별 최고 기록 1개 · 동점은 공동 순위 (1, 1, 3)</p>` + (ranks.length ?
        `<div class="mr-podium">${ranks.filter(r => r.rank <= 3).map(r => `<article class="mr-champion mr-place-${r.rank}"><span>${r.rank}위${ranks.filter(x => x.count === r.count).length > 1 ? ' · 공동' : ''}</span><h4>${esc(r.name)}</h4><strong>${r.count}<small>회</small></strong><p>${r.date} · 개인 최고</p></article>`).join('')}</div><ol class="mr-rank-list" aria-label="전체 순위">${ranks.map(r => `<li data-mr-rank-row="${r.rank}"><b>${r.rank}위</b><button type="button" data-mr-action="history" data-mr-id="${r.id}" aria-label="${esc(r.name)} 개인 이력 보기">${esc(r.name)}</button><strong>${r.count}<small>회</small></strong></li>`).join('')}</ol>` : '<p class="mr-empty">아직 이 조건의 기록이 없어요.<br>첫 번째 도전의 주인공이 되어 보세요!</p>');
    }
    function renderHistory() {
      const target = q('[data-mr-history]'); if (!target) return;
      if (corrupt) { target.innerHTML = '<p class="mr-empty">원본은 보존되어 있어요. 원본 백업으로 확인해 주세요.</p>'; return; }
      const best = new Map();
      const group = r => JSON.stringify([normalizeName(r.name), r.event, r.duration]);
      records.forEach(r => best.set(group(r), Math.max(best.get(group(r)) ?? -1, r.count)));
      const visible = records.filter(r => exactFilter ? normalizeName(r.name) === normalizeName(filter) : normalizeName(r.name).includes(normalizeName(filter))).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
      target.innerHTML = `<p class="mr-history-count">${filter ? `“${esc(filter)}” 이름 검색 · ` : '전체 이력 · '}${visible.length}개의 도전 <small>개인 최고 배지는 전체 기간 · 같은 종목/시간 기준</small></p>` + (visible.length ? `<div class="mr-log-list">${visible.map(r => `<article class="mr-log" data-mr-record="${r.id}"><div class="mr-log-main"><span class="mr-log-date">${r.date}</span><h4>${esc(r.name)} ${r.count === best.get(group(r)) ? '<span class="mr-pr">개인 최고</span>' : ''}</h4><p>${esc(r.event)} · ${r.duration}초${r.partner ? ` · 기록: ${esc(r.partner)}` : ''}</p>${r.note ? `<p class="mr-log-note">${esc(r.note)}</p>` : ''}</div><strong class="mr-log-score">${r.count}<small>회</small></strong><div class="mr-log-actions"><button type="button" data-mr-action="edit" data-mr-id="${r.id}" ${locked ? 'disabled' : ''} aria-label="${esc(r.name)} ${r.date} 기록 수정">수정</button><button type="button" data-mr-action="delete" data-mr-id="${r.id}" ${locked ? 'disabled' : ''} aria-label="${esc(r.name)} ${r.date} 기록 삭제">삭제</button></div></article>`).join('')}</div>` : '<p class="mr-empty">표시할 기록이 없어요. 이름 필터를 확인하거나 새 도전을 남겨 주세요.</p>');
    }
    function renderConfirm() {
      const target = q('[data-mr-confirm]');
      if (!pending) { target.replaceChildren(); return; }
      const record = records.find(r => r.id === pending.id);
      target.innerHTML = `<div class="mr-confirm" role="group" aria-label="${pending.type === 'reset' ? '원본 초기화 확인' : '기록 삭제 확인'}"><h3>${pending.type === 'reset' ? '보존된 원본을 정말 초기화할까요?' : '이 기록을 정말 삭제할까요?'}</h3><p>${pending.type === 'reset' ? '이 브라우저의 줄넘기 원본 전체가 빈 기록으로 바뀌며 되돌릴 수 없어요. 먼저 원본 백업을 내려받아 주세요.' : `${esc(record.name)} · ${record.date} · ${esc(record.event)} · ${record.duration}초 · ${record.count}회. 삭제하면 되돌릴 수 없어요.`}</p><div class="mr-actions"><button type="button" data-mr-action="confirm" class="mr-danger">${pending.type === 'reset' ? '원본을 지우고 새로 시작' : '이 기록 삭제'}</button><button type="button" data-mr-action="cancel-confirm">취소 · 유지하기</button></div></div>`;
    }
    function download(content, extension, type) {
      let url;
      try {
        const blob = new win.Blob([content], {type});
        url = win.URL.createObjectURL(blob);
        const link = doc.createElement('a'); link.href = url; link.download = `monday-rope-records-${today()}.${extension}`;
        root.appendChild(link); link.click(); link.remove();
        status('백업 파일 다운로드를 요청했어요. 다운로드 폴더를 확인해 주세요. 이름이 포함되니 안전하게 보관해 주세요.');
      } catch { status('백업 파일을 만들지 못했어요. 이 브라우저의 다운로드 기능을 확인해 주세요. 원본은 그대로예요.', true); }
      finally { if (url) win.URL.revokeObjectURL(url); }
    }
    function onInput(event) {
      if (disposed) return;
      if (event.target.matches('[data-mr-filter]')) { filter = event.target.value; exactFilter = false; renderHistory(); }
      else if (event.target.closest('[data-mr-form]') && Object.hasOwn(draft, event.target.name)) draft[event.target.name] = event.target.value;
    }
    function onChange(event) {
      onInput(event);
      if (event.target.matches('[data-mr-rank]')) {
        ranking[event.target.dataset.mrRank] = event.target.value;
        q('[data-mr-rank-date]').hidden = ranking.scope !== 'date'; renderRanks();
      }
    }
    function onSubmit(event) {
      if (!event.target.matches('[data-mr-form]') || disposed) return;
      event.preventDefault(); if (locked) return;
      const form = event.target;
      Object.keys(draft).forEach(key => { draft[key] = form.elements.namedItem(key).value; });
      let entry;
      try { entry = validateRecord(draft); }
      catch (error) { status(error.message, true); form.elements.namedItem(error.field)?.focus(); return; }
      const wasEditing = Boolean(editing);
      const id = editing || newId();
      const next = wasEditing ? records.map(r => r.id === editing ? {id, ...entry} : r) : [...records, {id, ...entry}];
      if (commit(next)) {
        editing = null; pending = null; draft = {...draft, name: '', count: '', partner: '', note: ''};
        ranking.event = entry.event; ranking.duration = String(entry.duration);
        if (ranking.scope === 'date') ranking.date = entry.date;
        notice = wasEditing ? '수정한 기록을 저장했어요. 순위도 다시 계산했어요.' : '멋진 도전을 저장했어요! 다음 측정일에도 새 기록을 남겨요.'; noticeError = false; render();
      }
    }
    function newId() {
      let id;
      do { id = win.crypto?.randomUUID ? win.crypto.randomUUID() : `r${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${++serial}`; } while (records.some(r => r.id === id));
      return id;
    }
    function onClick(event) {
      const button = event.target.closest('button[data-mr-action]');
      if (!button || !root.contains(button) || button.disabled || disposed) return;
      const action = button.dataset.mrAction, id = button.dataset.mrId;
      const record = records.find(r => r.id === id);
      if (action === 'csv') { if (!corrupt && records.length) download(toCSV(records), 'csv', 'text/csv;charset=utf-8'); return; }
      if (action === 'raw') { if (rawBackup !== null) download(rawBackup, 'txt', 'text/plain;charset=utf-8'); return; }
      if (action === 'history' && record) { filter = record.name; exactFilter = true; q('[data-mr-filter]').value = filter; renderHistory(); q('[data-mr-filter]').focus(); return; }
      if (action === 'cancel-confirm') { pending = null; renderConfirm(); return; }
      if (action === 'reset' && corrupt) { pending = {type: 'reset'}; renderConfirm(); q('[data-mr-action="cancel-confirm"]').focus(); return; }
      if (action === 'confirm' && pending?.type === 'reset' && corrupt) {
        try {
          const current = win.localStorage.getItem(KEY);
          if (current !== rawBackup) { lock('저장 원본이 바뀌었어요. 새 원본을 덮어쓰지 않았어요. 기록실을 다시 열어 주세요.', current); return; }
          const encoded = JSON.stringify({version: 1, records: []}); win.localStorage.setItem(KEY, encoded);
          records = []; snapshot = encoded; rawBackup = encoded; corrupt = false; locked = ''; pending = null; editing = null; draft = blank();
          notice = '확인한 원본을 초기화했어요. 이제 새 기록을 저장할 수 있어요.'; noticeError = false; render();
        } catch { status('초기화 저장에 실패했어요. 보존된 원본은 그대로예요.', true); }
        return;
      }
      if (locked) return;
      if (action === 'cancel-edit') { editing = null; draft = blank(); notice = '수정을 취소했어요. 저장된 기록은 그대로예요.'; noticeError = false; render(); return; }
      if (action === 'edit' && record) {
        editing = id; draft = {...record}; delete draft.id; pending = null; notice = '저장 버튼을 눌러야 수정 내용이 반영돼요.'; noticeError = false; render(); q('[name="name"]').focus();
      } else if (action === 'delete' && record) {
        pending = {type: 'delete', id}; renderConfirm(); q('[data-mr-action="cancel-confirm"]').focus();
      } else if (action === 'confirm' && pending?.type === 'delete') {
        const deletedId = pending.id;
        if (commit(records.filter(r => r.id !== deletedId))) {
          if (editing === deletedId) { editing = null; draft = blank(); }
          pending = null; notice = '기록을 삭제했어요. 순위와 개인 최고도 다시 계산했어요.'; noticeError = false; render();
        }
      }
    }
    function onStorage(event) {
      if (!disposed && event.key === KEY && event.newValue !== snapshot) lock('다른 화면에서 기록이 바뀌었어요. 현재 입력과 기존 화면을 보호하기 위해 읽기 전용으로 전환했어요. 기록실을 다시 열어 주세요.', event.newValue);
      else if (!disposed && event.key === null) {
        try { const current = win.localStorage.getItem(KEY); if (current !== snapshot) lock('브라우저 저장 기록이 바뀌었어요. 기록실을 다시 열어 주세요.', current); } catch { lock('브라우저 저장소를 확인할 수 없어 읽기 전용으로 전환했어요.', rawBackup); }
      }
    }
    root.addEventListener('input', onInput); root.addEventListener('change', onChange); root.addEventListener('submit', onSubmit); root.addEventListener('click', onClick); win.addEventListener('storage', onStorage);
    function cleanup() {
      if (disposed) return; disposed = true;
      root.removeEventListener('input', onInput); root.removeEventListener('change', onChange); root.removeEventListener('submit', onSubmit); root.removeEventListener('click', onClick); win.removeEventListener('storage', onStorage);
      root.remove(); if (mounts.get(host) === cleanup) mounts.delete(host);
    }
    mounts.set(host, cleanup); render(); return cleanup;
  }
  return Object.freeze({mount, KEY, EVENTS, DURATIONS, normalizeName, validDate, validateRecord, parseRecords, rankRecords, csvCell, toCSV, today});
});
