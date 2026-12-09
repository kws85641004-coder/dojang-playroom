(() => {
  'use strict';
  const TOKEN_KEY = 'dojo-spec-session';
  const state = { root: null, token: '', names: [], records: [], editing: null, loading: false, saving: false, filterName: '', filterKind: '', generation: 0 };
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const today = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const request = async (path, options = {}) => {
    const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(state.token ? { 'X-Spec-Session': state.token } : {}), ...(options.headers || {}) };
    const response = await fetch(path, { ...options, headers });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.error || '요청을 처리하지 못했어요.');
      error.status = response.status; error.code = payload.error;
      throw error;
    }
    return payload;
  };
  const statusMessage = (message, isError = false) => {
    const node = state.root?.querySelector('[data-spec-status]');
    if (node) { node.textContent = message; node.classList.toggle('error', isError); }
  };
  const frame = content => {
    if (state.root) state.root.innerHTML = `<section class="spec-shell" aria-label="스펙쌓기 기록실">${content}</section>`;
  };
  const heading = (description, actions = '') => `<header class="spec-header"><div><p class="spec-kicker">성장 기록실 · 스펙쌓기</p><h2>스펙쌓기</h2>${description ? `<p>${description}</p>` : ''}</div>${actions}</header>`;
  const clearSession = () => {
    state.token = ''; state.names = []; state.records = []; state.editing = null; state.saving = false;
    sessionStorage.removeItem(TOKEN_KEY);
    if (typeof setSpecToken === 'function') setSpecToken('');
  };
  const showSetup = () => {
    frame(`${heading('참여의 순간을 한곳에 모으는 종합스펙 기록실이에요.', '<span class="spec-badge">연결 설정 필요</span>')}
      <div class="spec-setup"><h3>스프레드시트를 연결해 주세요.</h3><p>출석부를 읽고 기록을 저장하려면 Render 서비스에 아래 항목을 설정한 뒤 다시 열어 주세요.</p><ol><li><code>SPEC_SPREADSHEET_ID</code> — 출석부 스프레드시트 ID</li><li><code>SPEC_ADMIN_PIN</code> — 코치 화면을 여는 비밀번호(PIN)</li><li>서비스 계정 키 JSON을 Render Secret File로 추가하고 <code>GOOGLE_SERVICE_ACCOUNT_FILE=/etc/secrets/dojang-spec-service-account.json</code> 설정</li></ol><p>서비스 계정에 출석부 파일을 공유해 주세요. 기록은 같은 파일의 <b>스펙쌓기</b> 탭에 저장돼요.</p></div>`);
  };
  const showLogin = (error = '') => {
    frame(`${heading('행사·심사 참여 이력을 안전하게 남겨요.', '<span class="spec-badge">코치 전용</span>')}
      <form class="spec-login" data-spec-login><h3>기록실 잠금 해제</h3><p>코치 PIN을 입력해 주세요.</p><label for="specPin">코치 PIN<input id="specPin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="32" placeholder="코치 PIN 입력" required></label><button class="spec-primary" type="submit">기록실 열기</button><p data-spec-status class="spec-status ${error ? 'error' : ''}" role="status">${escapeHtml(error)}</p></form>`);
    state.root.querySelector('[data-spec-login]').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector('button');
      const generation = state.generation;
      button.disabled = true;
      try {
        const result = await request('/api/spec/auth', { method: 'POST', body: JSON.stringify({ pin: new FormData(form).get('pin') }) });
        if (generation !== state.generation) return;
        state.token = result.token;
        sessionStorage.setItem(TOKEN_KEY, state.token);
        if (typeof setSpecToken === 'function') setSpecToken(state.token);
        await loadData();
      } catch (error) {
        if (generation !== state.generation) return;
        button.disabled = false;
        const message = error.status === 429 ? '잠시 후 다시 시도해 주세요.' : error.code === 'invalid_pin' ? 'PIN이 맞지 않아요. 다시 입력해 주세요.' : '인증을 완료하지 못했어요. Render 설정을 확인해 주세요.';
        showLogin(message);
      }
    });
  };
  const filteredRecords = () => {
    const query = state.filterName.trim().toLowerCase();
    return state.records.filter(record => (!query || `${record.studentName} ${record.title} ${record.result || ''}`.toLowerCase().includes(query)) && (!state.filterKind || record.kind === state.filterKind))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  };
  const exportRecords = () => {
    const rows = [['참여 날짜', '아이 이름', '구분', '행사·심사 이름', '결과·급수'], ...filteredRecords().map(r => [r.date, r.studentName, r.kind, r.title, r.result])];
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replace(/^[=+@-]/, "'$&").replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `행사심사-기록-${today()}.csv`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const draw = () => {
    const editing = state.editing;
    const records = filteredRecords();
    // Historical names remain editable even after leaving the current attendance roster.
    const names = [...new Set([...state.names, ...(editing?.studentName ? [editing.studentName] : [])])];
    const studentOptions = names.map(name => `<option value="${escapeHtml(name)}" ${editing?.studentName === name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('');
    const focused = document.activeElement;
    const searchFocused = state.root?.contains(focused) && focused?.id === 'specFilterName';
    const caret = searchFocused ? focused.selectionStart : null;
    const recordCards = records.length ? records.map(record => `<article class="spec-record-card">
      <div class="spec-record-main"><div class="spec-record-meta"><span class="spec-kind">${escapeHtml(record.kind)}</span><time datetime="${escapeHtml(record.date)}">${escapeHtml(record.date)}</time></div><h3>${escapeHtml(record.studentName)}</h3><b>${escapeHtml(record.title)}</b>${record.result ? `<span class="spec-result">${escapeHtml(record.result)}</span>` : ''}</div>
      <div class="spec-record-actions"><button type="button" data-edit="${escapeHtml(record.id)}" aria-label="${escapeHtml(record.studentName)} 기록 수정" ${state.saving ? 'disabled' : ''}>수정</button><button type="button" class="delete" data-delete="${escapeHtml(record.id)}" aria-label="${escapeHtml(record.studentName)} 기록 삭제" ${state.saving ? 'disabled' : ''}>삭제</button></div>
    </article>`).join('') : '<div class="spec-empty"><b>아직 참여 기록이 없어요.</b><span>새 기록을 남기거나 검색 조건을 바꿔 주세요.</span></div>';
    frame(`${heading('행사와 심사, 아이들의 도전을 기억해요.', '<button type="button" data-spec-logout class="spec-logout">기록실 잠금</button>')}
      <div class="spec-layout"><form class="spec-form" data-spec-form>
        <div class="spec-form-title"><h3>${editing ? '참여 기록 수정' : '새 참여 기록'}</h3>${editing ? '<button type="button" data-cancel-edit class="spec-cancel">취소</button>' : '<span>출석부 명단 연동</span>'}</div>
        <label for="specStudentName">아이 이름<select id="specStudentName" name="studentName" required><option value="">출석부 명단</option>${studentOptions}</select></label>
        <label class="spec-date-field" for="specDate">참여 날짜<input id="specDate" type="date" name="date" value="${escapeHtml(editing?.date || today())}" required></label>
        <label for="specKind">구분<select id="specKind" name="kind" required>${['스펙', '행사', '심사', '기타'].map(kind => `<option value="${kind}" ${editing?.kind === kind ? 'selected' : ''}>${kind}</option>`).join('')}</select></label>
        <label for="specTitle">행사·심사 이름<input id="specTitle" name="title" maxlength="120" value="${escapeHtml(editing?.title || '')}" placeholder="예: 승급 심사, 태권도 대회" required></label>
        <label for="specResult">결과·급수 <span class="spec-optional">선택</span><input id="specResult" name="result" maxlength="120" value="${escapeHtml(editing?.result || '')}" placeholder="예: 1위, 2품 승급"></label>
        <button class="spec-primary" type="submit" ${state.saving ? 'disabled' : ''}>${state.saving ? '저장 중…' : editing ? '수정 내용 저장' : '기록 저장하기'}</button><p data-spec-status class="spec-status" role="status" aria-live="polite"></p>
      </form><section class="spec-results" aria-label="참여 요약과 기록">
        <div class="spec-summary"><div><span>전체 기록</span><strong>${state.records.length}<small>건</small></strong></div><div><span>참여 인원</span><strong>${new Set(state.records.map(r => r.studentName)).size}<small>명</small></strong></div><div><span>심사 기록</span><strong>${state.records.filter(r => r.kind === '심사').length}<small>건</small></strong></div></div>
        <section class="spec-records"><div class="spec-list-title"><h3>참여 기록</h3><button type="button" data-spec-export ${records.length ? '' : 'disabled'}>CSV 내보내기</button></div>
          <div class="spec-filters"><label for="specFilterName">이름·참여 내용<input id="specFilterName" type="search" value="${escapeHtml(state.filterName)}" placeholder="아이 이름 또는 참여 내용 검색"></label><label for="specFilterKind">구분<select id="specFilterKind"><option value="">전체</option>${['행사', '심사', '기타', '스펙'].map(kind => `<option value="${kind}" ${state.filterKind === kind ? 'selected' : ''}>${kind}</option>`).join('')}</select></label></div>
          <p class="spec-list-count">${records.length}개 기록 · 최근 참여일순</p><div class="spec-record-list">${recordCards}</div>
        </section></section></div>`);
    const root = state.root;
    root.querySelector('[data-spec-form]').addEventListener('submit', saveRecord);
    root.querySelector('[data-spec-logout]').addEventListener('click', () => { state.generation++; clearSession(); showLogin(); });
    root.querySelector('[data-cancel-edit]')?.addEventListener('click', () => { state.editing = null; draw(); });
    root.querySelector('[data-spec-export]').addEventListener('click', exportRecords);
    root.querySelector('#specFilterName').addEventListener('input', event => { state.filterName = event.target.value; updateList(); });
    root.querySelector('#specFilterKind').addEventListener('change', event => { state.filterKind = event.target.value; updateList(); });
    // A single list handler owns both record actions, with no global selector bindings.
    root.querySelector('.spec-record-list').addEventListener('click', async event => {
      const button = event.target.closest('[data-edit], [data-delete]');
      if (!button || button.disabled || state.saving) return;
      const record = state.records.find(item => item.id === (button.dataset.edit || button.dataset.delete));
      if (!record) return;
      if (button.hasAttribute('data-edit')) {
        state.editing = record; draw();
        root.querySelector('[data-spec-form]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return;
      }
      if (!window.confirm(`${record.studentName}의 “${record.title}” 기록을 삭제할까요?`)) return;
      state.saving = true; button.disabled = true;
      const generation = state.generation;
      try {
        await request(`/api/spec/records/${encodeURIComponent(record.id)}`, { method: 'DELETE' });
        if (generation !== state.generation) return;
        if (state.editing?.id === record.id) state.editing = null;
        state.saving = false; await loadData();
      } catch (error) {
        if (generation !== state.generation) return;
        state.saving = false; button.disabled = false; statusMessage(error.message, true);
      }
    });
    if (searchFocused) {
      const input = root.querySelector('#specFilterName'); input.focus();
      if (caret != null) input.setSelectionRange(caret, caret);
    }
  };
  // Filter changes must not discard an unsaved form or move the date back to today.
  const updateList = () => {
    const form = state.root.querySelector('[data-spec-form]');
    const draft = Object.fromEntries(new FormData(form).entries());
    draw();
    const replacement = state.root.querySelector('[data-spec-form]');
    Object.entries(draft).forEach(([name, value]) => { const input = replacement.elements.namedItem(name); if (input) input.value = value; });
  };
  const saveRecord = async event => {
    event.preventDefault();
    if (state.saving) return;
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    const data = Object.fromEntries(new FormData(form).entries());
    // The memo control is retired; editing a historical record must not erase its data.
    data.memo = state.editing?.memo || '';
    const generation = state.generation;
    state.saving = true; button.disabled = true;
    statusMessage('시트에 저장하고 있어요…');
    try {
      const editingId = state.editing?.id;
      await request(editingId ? `/api/spec/records/${encodeURIComponent(editingId)}` : '/api/spec/records', {
        method: editingId ? 'PUT' : 'POST', body: JSON.stringify(data)
      });
      if (generation !== state.generation) return;
      state.editing = null; state.saving = false;
      await loadData();
    } catch (error) {
      if (generation !== state.generation) return;
      state.saving = false; button.disabled = false;
      statusMessage(error.message || '저장하지 못했어요.', true);
    }
  };
  const showLoadError = message => {
    frame(`${heading('출석부와 기록 연결 상태를 확인해 주세요.', '<button type="button" data-spec-retry class="spec-cancel">다시 시도</button>')}<div class="spec-setup spec-error" role="alert">${escapeHtml(message)}</div>`);
    state.root.querySelector('[data-spec-retry]').addEventListener('click', loadData);
  };
  const loadData = async () => {
    const generation = state.generation;
    state.loading = true;
    try {
      const [roster, records] = await Promise.all([request('/api/spec/roster'), request('/api/spec/records')]);
      if (generation !== state.generation) return;
      state.names = Array.isArray(roster.names) ? roster.names : [];
      state.records = Array.isArray(records.records) ? records.records : [];
      state.loading = false;
      draw();
      if (!state.names.length) statusMessage('출석부에서 이름을 찾지 못했어요. 명단 탭과 성명 열을 확인해 주세요.', true);
    } catch (error) {
      if (generation !== state.generation) return;
      state.loading = false;
      if (error.status === 401) { clearSession(); showLogin('인증 시간이 끝났어요. PIN을 다시 입력해 주세요.'); return; }
      showLoadError(error.message || '시트에 연결하지 못했어요.');
    }
  };
  const mount = async rootNode => {
    if (!rootNode || typeof rootNode.replaceChildren !== 'function') throw new TypeError('기록실을 표시할 영역이 필요해요.');
    state.root = rootNode;
    const generation = ++state.generation;
    frame(`${heading('출석부와 기록을 연결하고 있어요.')}<div class="spec-loading" role="status">기록실을 준비하고 있어요…</div>`);
    try {
      const status = await request('/api/spec/status');
      if (generation !== state.generation) return;
      if (!status.configured) { showSetup(); return; }
      state.token = sessionStorage.getItem(TOKEN_KEY) || '';
      if (state.token) await loadData(); else showLogin();
    } catch (_) {
      if (generation === state.generation) showLoadError('서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.');
    }
  };
  const close = () => { state.generation++; state.root = null; state.saving = false; state.loading = false; };
  window.SpecRecords = Object.freeze({ mount, close });
})();
