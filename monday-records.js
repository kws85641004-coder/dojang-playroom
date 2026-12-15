(() => {
  'use strict';
  const SHEET_API_URL = 'https://script.google.com/macros/s/AKfycbwpteq1It2MQ3cZ07YDR1mXUnZP2Vt2MXSxLExriM6ZcwGx7awb85EZ7dy6plqDamB7ow/exec';
  const STORAGE_KEY = 'dojang_arcade_jump_records_v1';
  const ROSTER_CACHE_KEY = 'dojang_arcade_sheet_students_v1';
  const TOKEN_KEY = 'dojo-spec-session';
  const EVENTS = ['이중뛰기', '모아뛰기', '구보뛰기', '번갈아뛰기', '8자마라톤'];
  const DURATIONS = ['30초', '60초', '120초'];
  let serverDate = '';
  const todayStr = () => {
    if (serverDate) return serverDate;
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const state = {
    students: [], records: [], selectedGroup: '', selectedStudent: '',
    selectedEvent: EVENTS[0], selectedDuration: DURATIONS[0], selectedDate: todayStr(), count: '',
    filterName: '', bestEvent: EVENTS[0], bestDuration: DURATIONS[0], bestScope: 'all',
    mode: 'unknown', year: 0, needsLogin: false, syncing: false, saving: false, statusText: '출석부 동기화 대기 중'
  };
  let mountedHost = null;
  let syncPromise = null;
  let refreshTimer = null;

  function normalizeRec(item, idx = 0) {
    let event = String(item.event || EVENTS[0]).trim();
    let duration = String(item.duration || '').trim();
    const match = event.match(/^(.*?)\s*\((\d+초)\)$/);
    if (match) { event = match[1].trim(); if (!duration) duration = match[2]; }
    return {
      id: item.id || `${item.rowNumber || 'local'}_${item.date || ''}_${item.name || ''}_${idx}`,
      rowNumber: Number(item.rowNumber || 0) || 0,
      date: String(item.date || todayStr()).slice(0, 10), group: String(item.group || '').trim(),
      name: String(item.name || '').trim(), category: String(item.category || '줄넘기').trim(),
      event, duration: duration || DURATIONS[0], value: Number(item.value ?? item.count ?? 0) || 0,
      unit: String(item.unit || '회').trim(),
      // Keep historical sheet fields in the cache; they are intentionally not editing controls.
      partner: String(item.partner || '').trim(), memo: String(item.memo || '').trim(),
      source: item.source || 'legacy', editable: item.editable === true, year: Number(item.year || 0)
    };
  }

  function loadCache() {
    try {
      const records = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (Array.isArray(records)) state.records = records.filter(r => r && r.name).map(normalizeRec);
    } catch (_) {}
    try {
      const students = JSON.parse(localStorage.getItem(ROSTER_CACHE_KEY) || '[]');
      if (Array.isArray(students)) state.students = students.filter(s => s && s.name);
    } catch (_) {}
  }

  function saveCache() {
    if (state.mode !== 'legacy') return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records)); } catch (_) {}
    try { localStorage.setItem(ROSTER_CACHE_KEY, JSON.stringify(state.students)); } catch (_) {}
  }

  async function checkMode() {
    const response = await fetch('/api/spec/status', { cache: 'no-store' });
    const status = await response.json();
    const year = Number(status.year);
    if (!response.ok || !Number.isInteger(year) || year < 2026 || year > 9999) throw new Error('서버 연도를 확인하지 못했어요. 새로고침 후 다시 시도해 주세요.');
    const next = year >= 2027 ? 'annual' : 'legacy';
    if (state.mode !== next || state.year !== year) {
      state.records = []; state.students = []; state.selectedStudent = ''; state.selectedGroup = '';
      state.mode = next; state.year = year; state.needsLogin = false;
      if (next === 'legacy') loadCache();
      else serverDate = '';
    }
    return next;
  }

  async function annualRequest(payload) {
    let token = '';
    try { token = sessionStorage.getItem(TOKEN_KEY) || ''; } catch (_) {}
    if (!token) { state.needsLogin = true; state.records = []; state.students = []; throw new Error('코치 PIN으로 기록실을 열어 주세요.'); }
    const response = await fetch('/api/spec/fitness', {
      method: payload ? 'POST' : 'GET', cache: 'no-store',
      headers: { 'X-Spec-Session': token, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
      ...(payload ? { body: JSON.stringify(payload) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
      state.needsLogin = true; state.records = []; state.students = [];
      try {
        if (sessionStorage.getItem(TOKEN_KEY) === token) {
          if (typeof setSpecToken === 'function') setSpecToken(''); else sessionStorage.removeItem(TOKEN_KEY);
        }
      } catch (_) {}
    }
    if (!response.ok || !data.ok) throw new Error(data.error || '해당 연도 기록 연결을 확인해 주세요.');
    state.needsLogin = false;
    return data;
  }

  function syncSheetData() {
    if (syncPromise) return syncPromise;
    state.syncing = true;
    state.statusText = '출석부와 기록을 불러오고 있어요…';
    render();
    syncPromise = (async () => {
      try {
        const mode = await checkMode();
        if (mode === 'annual') {
          const data = await annualRequest();
          if (Number(data.year) !== state.year || !/^\d{4}-\d{2}-\d{2}$/.test(data.date || '')) throw new Error('서버 연도 확인이 필요해요. 다시 새로고침해 주세요.');
          const previousDate = serverDate;
          serverDate = data.date;
          if (!previousDate || state.selectedDate.slice(0, 4) !== String(state.year)) state.selectedDate = serverDate;
          state.students = (data.students || []).map(s => ({ name: String(s.name || '').trim(), group: String(s.group || '미분류').trim() })).filter(s => s.name);
          state.records = (data.records || []).map(normalizeRec).filter(r => r.name);
          // The old Apps Script is history-only after rollover. Never reuse its cache.
          const unavailable = Array.isArray(data.unavailableYears) ? data.unavailableYears : [];
          let historyWarning = unavailable.length ? ` · ${unavailable.join('년, ')}년 기록에 연결하지 못했어요` : '';
          try {
            const response = await fetch(`${SHEET_API_URL}?action=all&t=${Date.now()}`, { method: 'GET' });
            if (!response.ok) throw new Error('legacy_read');
            const old = await response.json();
            if (!old.ok || !Array.isArray(old.records)) throw new Error('legacy_read');
            const historical = old.records.filter(r => r && /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')) && String(r.date).slice(0, 4) < '2027').map((r, i) => {
              const record = normalizeRec(r, i);
              return { ...record, id: `legacy:${record.id}`, source: 'legacy', editable: false };
            });
            state.records.push(...historical.filter(r => r.name));
          } catch (_) { historyWarning += ' · 기존 체력 기록 연결은 확인이 필요해요'; }
          state.statusText = `${state.year}년 출석부 연동 완료 · 명단 ${state.students.length}명 · 기록 ${state.records.length}건${historyWarning}`;
        } else {
          const response = await fetch(`${SHEET_API_URL}?action=all&t=${Date.now()}`, { method: 'GET' });
          if (!response.ok) throw new Error('sheet_connection');
          const data = await response.json();
          if (!data?.ok) throw new Error('sheet_response');
          if (Array.isArray(data.students)) state.students = data.students.map(s => ({ name: String(s.name || '').trim(), raw: String(s.raw || s.name || '').trim(), group: String(s.group || '미분류').trim() })).filter(s => s.name);
          if (Array.isArray(data.records)) state.records = data.records.filter(Boolean).map(normalizeRec).filter(r => r.name);
          saveCache();
          state.statusText = `출석부 연동 완료 · 명단 ${state.students.length}명 · 기록 ${state.records.length}건`;
        }
      } catch (error) {
        state.statusText = state.mode === 'legacy' ? '연결을 확인해 주세요. 저장된 출석부와 기록을 표시하고 있어요.' : (error.message || '기록 연결을 확인해 주세요.');
      } finally {
        state.syncing = false; syncPromise = null; render();
      }
    })();
    return syncPromise;
  }

  async function sendAnnualAction(payload, message) {
    if (state.saving) return;
    state.saving = true; state.statusText = '기록을 저장하고 있어요…'; render();
    try {
      const result = await annualRequest(payload);
      if (result.record) {
        state.records = state.records.filter(r => r.id !== result.record.id);
        state.records.push(normalizeRec(result.record));
      } else if (result.deletedId) state.records = state.records.filter(r => r.id !== result.deletedId);
      else throw new Error('저장 결과를 확인하지 못했어요. 새로고침해 주세요.');
      if (payload.action === 'add') state.count = '';
      state.statusText = message;
    } catch (error) { state.statusText = `${error.message} 저장 완료로 처리하지 않았어요. 새로고침으로 반영 여부를 확인해 주세요.`; }
    finally { state.saving = false; render(); }
  }

  async function allowMutation() {
    if (state.saving || state.syncing) return false;
    const previousYear = state.year;
    try {
      await checkMode();
      if (previousYear !== state.year) { await syncSheetData(); return false; }
      return true;
    } catch (error) { state.statusText = error.message; render(); return false; }
  }

  async function sendSheetAction(payload, pendingMsg, doneMsg) {
    if (state.saving) return;
    state.saving = true;
    state.statusText = pendingMsg;
    render();
    try {
      if (await checkMode() !== 'legacy' || String(payload.date || '').slice(0, 4) >= '2027') throw new Error('annual_only');
      await fetch(SHEET_API_URL, {
        method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      state.statusText = doneMsg;
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => { refreshTimer = null; syncSheetData(); }, 1200);
    } catch (_) {
      state.statusText = state.mode === 'legacy' ? '전송하지 못했어요. 로컬 기록은 보관되어 있어요. 인터넷 연결을 확인해 주세요.' : '연도가 전환되었어요. 출석부를 새로고침하고 다시 저장해 주세요.';
    } finally {
      state.saving = false;
      render();
    }
  }

  function sheetPayload(rec, action) {
    return {
      action, ...(action === 'update' ? { rowNumber: rec.rowNumber } : {}),
      date: rec.date, group: rec.group, name: rec.name, category: rec.category,
      event: `${rec.event} (${rec.duration})`, value: rec.value, unit: rec.unit
    };
  }

  async function saveRecord(event) {
    event.preventDefault();
    if (!await allowMutation()) return;
    if (!state.selectedStudent) { alert('출석부에서 아이 이름을 선택해 주세요.'); return; }
    const count = Number(state.count);
    if (!state.selectedDate || !Number.isFinite(count) || count < 0 || !Number.isInteger(count)) {
      alert('측정일과 0 이상의 올바른 횟수를 입력해 주세요.'); return;
    }
    const student = state.students.find(s => s.name === state.selectedStudent && (!state.selectedGroup || s.group === state.selectedGroup));
    if (!student) { alert('출석부에서 아이 이름을 다시 선택해 주세요.'); return; }
    const rec = normalizeRec({
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      date: state.selectedDate, group: student.group, name: student.name, category: '줄넘기',
      event: state.selectedEvent, duration: state.selectedDuration, value: count, unit: '회'
    });
    if (state.mode === 'annual') {
      await sendAnnualAction({ ...rec, action: 'add' }, `${rec.name} 기록을 해당 연도 시트에 저장했어요.`);
      return;
    }
    if (rec.date.slice(0, 4) >= '2027') { alert('2027년 이후 기록은 해당 연도에 Node 연결로만 저장할 수 있어요.'); return; }
    state.records.push(rec);
    state.count = '';
    saveCache();
    sendSheetAction(sheetPayload(rec, 'add'), `${rec.name} 기록 저장 중…`, `${rec.name} 기록 저장 요청을 보냈어요. 시트 동기화 후 반영 여부를 확인해 주세요.`);
  }

  function requireSheetRow(rec) {
    if (rec.rowNumber) return true;
    alert('아직 시트 행 번호가 동기화되지 않았습니다. [출석부 새로고침]을 누른 뒤 다시 시도해 주세요.');
    return false;
  }

  async function editRecord(rec) {
    if (!await allowMutation()) return;
    if (state.mode === 'legacy' && rec.date.slice(0, 4) >= '2027') { alert('2027년 이후 측정 기록은 기존 연결에서 변경할 수 없어요.'); return; }
    if (state.mode === 'annual' ? !canEdit(rec) : !requireSheetRow(rec)) return;
    const value = prompt(`[${rec.name} · ${rec.event} (${rec.duration})]\n수정할 횟수를 입력해 주세요:`, String(rec.value));
    if (value === null) return;
    const nextValue = Number(value.trim());
    if (!value.trim() || !Number.isFinite(nextValue) || nextValue < 0 || !Number.isInteger(nextValue)) {
      alert('0 이상의 올바른 횟수를 입력해 주세요.'); return;
    }
    if (state.mode === 'annual') {
      await sendAnnualAction({ ...rec, value: nextValue, action: 'update' }, `${rec.name} 기록을 수정했어요.`); return;
    }
    rec.value = nextValue;
    saveCache();
    sendSheetAction(sheetPayload(rec, 'update'), `${rec.name} 기록 수정 중…`, `${rec.name} 기록 수정 요청을 보냈어요. 시트 동기화 후 반영 여부를 확인해 주세요.`);
  }

  async function removeRecord(rec) {
    if (!await allowMutation()) return;
    if (state.mode === 'legacy' && rec.date.slice(0, 4) >= '2027') { alert('2027년 이후 측정 기록은 기존 연결에서 변경할 수 없어요.'); return; }
    if (state.mode === 'annual' ? !canEdit(rec) : !requireSheetRow(rec)) return;
    if (!confirm(`[${rec.name} · ${rec.date} · ${rec.event} ${rec.value}${rec.unit}]\n이 기록을 스프레드시트에서 정말 삭제할까요?`)) return;
    if (state.mode === 'annual') {
      await sendAnnualAction({ action: 'delete', id: rec.id, date: rec.date }, `${rec.name} 기록을 삭제했어요.`); return;
    }
    state.records = state.records.filter(r => r.id !== rec.id);
    saveCache();
    sendSheetAction({ action: 'delete', rowNumber: rec.rowNumber }, `${rec.name} 기록 삭제 중…`, `${rec.name} 기록 삭제 요청을 보냈어요. 시트 동기화 후 반영 여부를 확인해 주세요.`);
  }

  function getFilteredRecords() {
    const query = state.filterName.trim().toLowerCase();
    return state.records.filter(r => (!query || `${r.name} ${r.group}`.toLowerCase().includes(query))
      && (!state.bestEvent || r.event === state.bestEvent)
      && (!state.bestDuration || r.duration === state.bestDuration)
      && (state.bestScope !== 'today' || r.date === todayStr()));
  }

  function getBestList(records) {
    const best = new Map();
    records.forEach(rec => {
      const key = `${rec.name}__${rec.group}`;
      const previous = best.get(key);
      if (!previous || rec.value > previous.value || (rec.value === previous.value && rec.date > previous.date)) best.set(key, rec);
    });
    return Array.from(best.values()).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'ko'));
  }

  function exportRecords() {
    const rows = [['측정일', '부별', '이름', '분류', '종목', '시간', '횟수', '단위'],
      ...getFilteredRecords().map(r => [r.date, r.group, r.name, r.category, r.event, r.duration, r.value, r.unit])];
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replace(/^[=+@-]/, "'$&").replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `줄넘기-기록-${todayStr()}.csv`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function options(values, selected) {
    return values.map(value => `<option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(value)}</option>`).join('');
  }

  const canEdit = rec => state.mode === 'legacy' || (state.mode === 'annual' && rec.source === 'annual' && rec.editable && rec.year === state.year);

  function render() {
    if (!mountedHost) return;
    const groups = [...new Set([...state.students, ...state.records].map(item => item.group).filter(Boolean))];
    const students = state.students.filter(s => !state.selectedGroup || s.group === state.selectedGroup);
    const records = getFilteredRecords();
    const bestList = getBestList(records);
    const average = records.length ? Math.round(records.reduce((sum, r) => sum + r.value, 0) / records.length * 10) / 10 : 0;
    const focused = document.activeElement;
    const searchFocused = mountedHost.contains(focused) && focused?.id === 'jumpFilterInp';
    const caret = searchFocused ? focused.selectionStart : null;
    mountedHost.innerHTML = `
      <section id="jumpRecordsPanel" class="jump-record-room" aria-label="줄넘기 기록실">
        <header class="jump-record-header">
          <div><p class="jump-record-kicker">기록실 · 줄넘기</p><h2 class="jump-record-title">오늘의 도전, 내일의 성장</h2></div>
          <button type="button" id="jumpSyncBtn" class="jump-record-sync" ${state.syncing || state.saving ? 'disabled' : ''}>${state.syncing ? '불러오는 중…' : '출석부 새로고침'}</button>
        </header>
        <p class="jump-record-status" role="status" aria-live="polite">${escapeHtml(state.statusText)}</p>
        ${state.mode === 'annual' && state.needsLogin ? `<form id="jumpPinForm" class="jump-record-card"><h3>코치 기록실 잠금 해제</h3><label for="jumpCoachPin">코치 PIN<input id="jumpCoachPin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="32" required></label><button type="submit" ${state.syncing ? 'disabled' : ''}>기록실 열기</button></form>` : ''}
        <div class="jump-record-layout">
          <form class="jump-record-card jump-record-entry" id="jumpRecordForm">
            <div class="jump-record-section-title"><h3>기록 입력</h3><span>출석부 명단 연동</span></div>
            <div class="jump-record-fields">
              <label for="jumpGroupSel">부별 선택<select id="jumpGroupSel"><option value="">전체 부별</option>${options(groups, state.selectedGroup)}</select></label>
              <label for="jumpStudentSel">아이 이름<select id="jumpStudentSel" required><option value="">출석부 명단</option>${students.map(s => `<option value="${escapeHtml(s.name)}" data-group="${escapeHtml(s.group)}" ${state.selectedStudent === s.name ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}</select></label>
              <label id="jumpDateField" for="jumpDateInp">측정일<input id="jumpDateInp" type="date" value="${escapeHtml(state.selectedDate)}" required></label>
              <label for="jumpEventSel">줄넘기 종목<select id="jumpEventSel">${options(EVENTS, state.selectedEvent)}</select></label>
              <label for="jumpDurationSel">측정 시간<select id="jumpDurationSel">${options(DURATIONS, state.selectedDuration)}</select></label>
              <label class="jump-record-count" for="jumpCountInp">성공 횟수 <span>회</span><input id="jumpCountInp" type="number" inputmode="numeric" min="0" step="1" value="${escapeHtml(state.count)}" placeholder="0" required></label>
            </div>
            <button type="submit" id="jumpSaveBtn" ${state.saving || state.syncing || state.mode === 'unknown' || state.needsLogin || (state.mode === 'annual' && !state.students.length) ? 'disabled' : ''}>${state.saving ? '저장 요청 중…' : '기록 저장하기'}</button>
            <p class="jump-record-help">출석부에서 아이를 선택하면 스프레드시트에 저장해요.</p>
          </form>
          <section class="jump-record-results" aria-label="기록 요약과 순위">
            <div class="jump-record-summary">
              <div><span>기록 수</span><strong>${records.length}<small>건</small></strong></div>
              <div><span>참여 인원</span><strong>${bestList.length}<small>명</small></strong></div>
              <div><span>최고 기록</span><strong>${bestList[0]?.value ?? 0}<small>회</small></strong></div>
              <div><span>평균 기록</span><strong>${average}<small>회</small></strong></div>
            </div>
            <div class="jump-record-card jump-record-ranking">
              <div class="jump-record-section-title"><h3>우리의 최고 기록</h3><span class="jump-record-title-actions"><button type="button" class="records-focus-btn" data-sf-open="#app .jump-record-room" data-suppress-game-speech aria-label="줄넘기 기록 큰화면으로 보기">⛶ 큰화면</button><button type="button" id="jumpExportBtn" ${records.length ? '' : 'disabled'}>CSV 내보내기</button></span></div>
              <div class="jump-record-filters">
                <label for="bestEventSel">종목<select id="bestEventSel">${options(EVENTS, state.bestEvent)}</select></label>
                <label for="bestDurationSel">측정 시간<select id="bestDurationSel">${options(DURATIONS, state.bestDuration)}</select></label>
                <label for="bestScopeSel">기간<select id="bestScopeSel"><option value="all" ${state.bestScope === 'all' ? 'selected' : ''}>전체 기간</option><option value="today" ${state.bestScope === 'today' ? 'selected' : ''}>오늘 기록</option></select></label>
                <label class="jump-record-search" for="jumpFilterInp">이름·부별 검색<input id="jumpFilterInp" type="search" value="${escapeHtml(state.filterName)}" placeholder="아이 이름 또는 부별 검색"></label>
              </div>
              <div class="jump-record-rank-list">${bestList.length ? bestList.slice(0, 30).map((item, index) => `
                <article class="jump-record-best-row" data-rank="${index + 1}">
                  <span class="jump-record-place">${index + 1}<small>위</small></span>
                  <div class="jump-record-person"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.group)} · <time datetime="${escapeHtml(item.date)}">${escapeHtml(item.date)}</time></span></div>
                  <div class="jump-record-best-score">${item.value}<small>${escapeHtml(item.unit)}</small></div>
                  <div class="jump-record-best-actions"><button type="button" data-edit-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(item.name)} 기록 수정" ${state.saving || state.syncing || !canEdit(item) ? 'disabled' : ''}>수정</button><button type="button" data-del-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(item.name)} 기록 삭제" ${state.saving || state.syncing || !canEdit(item) ? 'disabled' : ''}>삭제</button></div>
                </article>`).join('') : '<div class="jump-record-empty"><b>아직 이 조건의 기록이 없어요.</b><span>왼쪽에서 첫 도전을 남겨 주세요.</span></div>'}</div>
              <p class="jump-record-help">아이별 최고 기록을 표시해요. 같은 기록이면 최근 측정일을 보여 줘요.</p>
            </div>
          </section>
        </div>
      </section>`;
    bindEvents();
    if (searchFocused) {
      const input = mountedHost.querySelector('#jumpFilterInp');
      input.focus();
      if (caret != null) input.setSelectionRange(caret, caret);
    }
  }

  function bindEvents() {
    const root = mountedHost;
    root.querySelector('#jumpPinForm')?.addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const pin = new FormData(form).get('pin');
      form.querySelector('button').disabled = true;
      try {
        const response = await fetch('/api/spec/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) });
        const data = await response.json();
        if (!response.ok || !data.token || (data.scope && data.scope !== 'coach')) throw new Error('코치 PIN과 연결 설정을 확인해 주세요.');
        if (typeof setSpecToken === 'function') setSpecToken(data.token); else sessionStorage.setItem(TOKEN_KEY, data.token);
        state.needsLogin = false;
        await syncSheetData();
      } catch (error) { state.statusText = error.message; render(); }
    });
    const bindValue = (id, key, redraw = false) => {
      root.querySelector(`#${id}`).addEventListener('change', event => { state[key] = event.target.value; if (redraw) render(); });
    };
    root.querySelector('#jumpSyncBtn').addEventListener('click', syncSheetData);
    root.querySelector('#jumpRecordForm').addEventListener('submit', saveRecord);
    root.querySelector('#jumpExportBtn').addEventListener('click', exportRecords);
    root.querySelector('#jumpGroupSel').addEventListener('change', event => { state.selectedGroup = event.target.value; state.selectedStudent = ''; render(); });
    root.querySelector('#jumpStudentSel').addEventListener('change', event => {
      state.selectedStudent = event.target.value;
      if (!state.selectedGroup) state.selectedGroup = event.target.selectedOptions[0]?.dataset.group || '';
      render();
    });
    bindValue('jumpDateInp', 'selectedDate');
    bindValue('jumpEventSel', 'selectedEvent');
    bindValue('jumpDurationSel', 'selectedDuration');
    root.querySelector('#jumpCountInp').addEventListener('input', event => { state.count = event.target.value; });
    bindValue('bestEventSel', 'bestEvent', true);
    bindValue('bestDurationSel', 'bestDuration', true);
    bindValue('bestScopeSel', 'bestScope', true);
    root.querySelector('#jumpFilterInp').addEventListener('input', event => { state.filterName = event.target.value; render(); });
    // One scoped action handler replaces the two document-wide edit/delete binding loops.
    root.querySelector('.jump-record-rank-list').addEventListener('click', event => {
      const button = event.target.closest('[data-edit-id], [data-del-id]');
      if (!button || button.disabled) return;
      const record = state.records.find(r => r.id === (button.dataset.editId || button.dataset.delId));
      if (record) (button.hasAttribute('data-edit-id') ? editRecord : removeRecord)(record);
    });
  }

  function mount(host) {
    if (!host || typeof host.replaceChildren !== 'function') throw new TypeError('줄넘기 기록실을 표시할 영역이 필요해요.');
    if (mountedHost && mountedHost !== host) mountedHost.replaceChildren();
    mountedHost = host;
    render();
    syncSheetData();
    return () => {
      if (mountedHost !== host) return;
      mountedHost = null;
      host.replaceChildren();
    };
  }

  window.MondayRecords = Object.freeze({ mount });
})();
