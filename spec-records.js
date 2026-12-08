(() => {
  const TOKEN_KEY = 'dojo-spec-session-v1';
  const state = { root: null, token: '', names: [], records: [], editing: null, loading: false };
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
      error.status = response.status;
      error.code = payload.error;
      throw error;
    }
    return payload;
  };
  const statusMessage = (message, isError = false) => {
    const node = state.root?.querySelector('[data-spec-status]');
    if (node) { node.textContent = message; node.classList.toggle('error', isError); }
  };
  const frame = (content, extraClass = '') => {
    if (state.root) state.root.innerHTML = `<section class="spec-shell ${extraClass}">${content}</section>`;
  };
  const showSetup = () => {
    frame(`<header class="spec-header"><div><small>COACH TOOL · RECORD ROOM</small><h2>스펙쌓기</h2><p>행사와 심사 참여 이력을 모아 보는 기록실이에요.</p></div><span class="spec-badge">준비 중</span></header>
      <div class="spec-setup"><b>Render 연결 설정이 아직 필요해요.</b><p>웹앱이 출석부를 읽고 기록을 저장하도록 Render 서비스에 아래 항목을 설정한 뒤 다시 열어 주세요.</p><ol><li><code>SPEC_SPREADSHEET_ID</code> — 공유해 주신 스프레드시트 ID</li><li><code>SPEC_ADMIN_PIN</code> — 코치 화면을 여는 비밀번호(PIN)</li><li>서비스 계정 키 JSON을 Render Secret File로 추가하고 <code>GOOGLE_SERVICE_ACCOUNT_FILE=/etc/secrets/dojang-spec-service-account.json</code> 설정</li></ol><p>서비스 계정은 출석부 파일에 공유되어 있어야 합니다. 기록은 이 파일 안에 별도 <b>스펙쌓기</b> 탭으로 저장됩니다.</p></div>`);
  };
  const showLogin = (error = '') => {
    frame(`<header class="spec-header"><div><small>COACH TOOL · RECORD ROOM</small><h2>스펙쌓기</h2><p>행사·심사 참여 이력을 차곡차곡 남겨요.</p></div><span class="spec-badge">코치 전용</span></header>
      <form class="spec-login" data-spec-login><label for="specPin">코치 PIN</label><input id="specPin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="32" placeholder="Render에서 설정한 PIN" required><button class="spec-primary" type="submit">기록실 열기</button><p data-spec-status class="spec-status ${error ? 'error' : ''}">${escapeHtml(error)}</p></form>`);
    state.root.querySelector('[data-spec-login]').addEventListener('submit', async event => {
      event.preventDefault();
      const button = event.currentTarget.querySelector('button');
      button.disabled = true;
      try {
        const result = await request('/api/spec/auth', { method: 'POST', body: JSON.stringify({ pin: new FormData(event.currentTarget).get('pin') }) });
        state.token = result.token;
        sessionStorage.setItem(TOKEN_KEY, state.token);
        await loadData();
      } catch (error) {
        button.disabled = false;
        const message = error.status === 429 ? '잠시 후 다시 시도해 주세요.' : error.code === 'invalid_pin' ? 'PIN이 맞지 않아요. 다시 입력해 주세요.' : '인증을 완료하지 못했어요. Render 설정을 확인해 주세요.';
        showLogin(message);
      }
    });
  };
  const draw = () => {
    const editing = state.editing;
    const todayValue = editing?.date || today();
    const studentOptions = state.names.map(name => `<option value="${escapeHtml(name)}" ${editing?.studentName === name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('');
    const recordCards = state.records.length ? state.records.map(record => `<article class="spec-record-card">
      <div class="spec-record-main"><span class="spec-kind">${escapeHtml(record.kind)}</span><time>${escapeHtml(record.date)}</time><h3>${escapeHtml(record.studentName)}</h3><b>${escapeHtml(record.title)}</b>${record.result ? `<span class="spec-result">${escapeHtml(record.result)}</span>` : ''}${record.memo ? `<p>${escapeHtml(record.memo)}</p>` : ''}</div>
      <div class="spec-record-actions"><button type="button" data-edit="${escapeHtml(record.id)}">수정</button><button type="button" class="delete" data-delete="${escapeHtml(record.id)}">삭제</button></div>
    </article>`).join('') : '<div class="spec-empty">아직 기록이 없어요. 첫 참여 기록을 추가해 보세요.</div>';
    frame(`<header class="spec-header"><div><small>COACH TOOL · RECORD ROOM</small><h2>스펙쌓기</h2><p>아이들의 행사와 심사 참여를 기록하고 함께 성장해요.</p></div><div class="spec-head-actions"><span class="spec-badge">${state.records.length}개 기록</span><button type="button" data-spec-logout class="spec-logout">잠금</button></div></header>
      <div class="spec-layout"><form class="spec-form" data-spec-form>
        <div class="spec-form-title"><div><small>${editing ? 'EDIT RECORD' : 'NEW RECORD'}</small><h3>${editing ? '기록 수정' : '새 참여 기록'}</h3></div>${editing ? '<button type="button" data-cancel-edit class="spec-cancel">취소</button>' : ''}</div>
        <label>아이 이름<select name="studentName" required><option value="">명단에서 선택</option>${studentOptions}</select></label>
        <div class="spec-fields"><label>참여 날짜<input type="date" name="date" value="${escapeHtml(todayValue)}" required></label><label>구분<select name="kind" required><option value="행사" ${editing?.kind === '행사' ? 'selected' : ''}>행사</option><option value="심사" ${editing?.kind === '심사' ? 'selected' : ''}>심사</option><option value="기타" ${editing?.kind === '기타' ? 'selected' : ''}>기타</option></select></label></div>
        <label>행사·심사 이름<input name="title" maxlength="120" value="${escapeHtml(editing?.title || '')}" placeholder="예: 승급 심사, 태권도 대회" required></label>
        <label>결과·급수 <span class="spec-optional">선택</span><input name="result" maxlength="120" value="${escapeHtml(editing?.result || '')}" placeholder="예: 1위, 2품 승급"></label>
        <label>메모 <span class="spec-optional">선택</span><textarea name="memo" maxlength="500" rows="2" placeholder="간단한 메모">${escapeHtml(editing?.memo || '')}</textarea></label>
        <button class="spec-primary" type="submit">${editing ? '수정 내용 저장' : '기록 저장'}</button><p data-spec-status class="spec-status" aria-live="polite"></p>
      </form><section class="spec-records"><div class="spec-list-title"><div><small>PARTICIPATION HISTORY</small><h3>참여 기록</h3></div><span>최신순</span></div><div class="spec-record-list">${recordCards}</div></section></div>`);

    state.root.querySelector('[data-spec-form]').addEventListener('submit', saveRecord);
    state.root.querySelector('[data-spec-logout]').addEventListener('click', () => {
      state.token = ''; state.names = []; state.records = []; state.editing = null; sessionStorage.removeItem(TOKEN_KEY); showLogin();
    });
    state.root.querySelector('[data-cancel-edit]')?.addEventListener('click', () => { state.editing = null; draw(); });
    state.root.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => {
      state.editing = state.records.find(record => record.id === button.dataset.edit) || null;
      draw();
      state.root.querySelector('[data-spec-form]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
    state.root.querySelectorAll('[data-delete]').forEach(button => button.addEventListener('click', async () => {
      const record = state.records.find(item => item.id === button.dataset.delete);
      if (!record || !window.confirm(`${record.studentName}의 “${record.title}” 기록을 삭제할까요?`)) return;
      button.disabled = true;
      try { await request(`/api/spec/records/${encodeURIComponent(record.id)}`, { method: 'DELETE' }); await loadData(); }
      catch (error) { button.disabled = false; statusMessage(error.message, true); }
    }));
  };
  const saveRecord = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    const data = Object.fromEntries(new FormData(form).entries());
    button.disabled = true;
    statusMessage('시트에 저장하고 있어요…');
    try {
      const editingId = state.editing?.id;
      await request(editingId ? `/api/spec/records/${encodeURIComponent(editingId)}` : '/api/spec/records', {
        method: editingId ? 'PUT' : 'POST', body: JSON.stringify(data)
      });
      state.editing = null;
      await loadData();
    } catch (error) {
      button.disabled = false;
      statusMessage(error.message || '저장하지 못했어요.', true);
    }
  };
  const loadData = async () => {
    state.loading = true;
    try {
      const [roster, records] = await Promise.all([request('/api/spec/roster'), request('/api/spec/records')]);
      state.names = roster.names || [];
      state.records = records.records || [];
      state.loading = false;
      draw();
      if (!state.names.length) statusMessage('출석부에서 이름을 찾지 못했어요. 명단 탭과 성명 열을 확인해 주세요.', true);
    } catch (error) {
      state.loading = false;
      if (error.status === 401) {
        state.token = ''; sessionStorage.removeItem(TOKEN_KEY); showLogin('인증 시간이 끝났어요. PIN을 다시 입력해 주세요.'); return;
      }
      frame(`<header class="spec-header"><div><small>COACH TOOL · RECORD ROOM</small><h2>스펙쌓기</h2></div><button type="button" data-spec-retry class="spec-cancel">다시 시도</button></header><div class="spec-setup spec-error">${escapeHtml(error.message || '시트에 연결하지 못했어요.')}</div>`);
      state.root.querySelector('[data-spec-retry]').addEventListener('click', loadData);
    }
  };
  const mount = async rootNode => {
    state.root = rootNode;
    try {
      const status = await request('/api/spec/status');
      if (!status.configured) { showSetup(); return; }
      state.token = sessionStorage.getItem(TOKEN_KEY) || '';
      if (state.token) await loadData();
      else showLogin();
    } catch {
      frame('<header class="spec-header"><div><small>COACH TOOL · RECORD ROOM</small><h2>스펙쌓기</h2></div></header><div class="spec-setup spec-error">서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.</div>');
    }
  };
  window.SpecRecords = Object.freeze({ mount });
})();
