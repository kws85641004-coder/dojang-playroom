(() => {
  'use strict';
  const TOKEN_KEY = 'dojo-spec-session';
  // Only the display limit is stored on this coach device; never names or records.
  const RANK_LIMIT_KEY = 'dojo-spec-ranking-limit-v1';
  const validRankLimit = value => Number.isInteger(value) && value >= 1 && value <= 100;
  const readRankLimit = () => {
    try { const value = Number(localStorage.getItem(RANK_LIMIT_KEY)); return validRankLimit(value) ? value : 10; }
    catch (_) { return 10; }
  };
  const NAME_PAGE_SIZE = 12;
  const STICKER_PAGE_SIZE = 20;
  const state = {
    root: null, token: '', names: [], records: [], editing: null, loading: false, saving: false,
    filterName: '', filterKind: '', generation: 0, draft: null, selectedNames: new Set(),
    rosterQuery: '', batchId: '', completedNames: new Set(), batchResults: [], message: '', messageError: false,
    participationKind: '', rankLimit: readRankLimit(), boardQuery: '', boardName: '', namePage: 0, stickerPage: 0
  };
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const today = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const blankDraft = () => ({ date: today(), kind: '스펙', title: '', result: '' });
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
    state.message = message; state.messageError = isError;
    const node = state.root?.querySelector('[data-spec-status]');
    if (node) { node.textContent = message; node.classList.toggle('error', isError); }
  };
  const frame = content => {
    if (state.root) state.root.innerHTML = `<section class="spec-shell" aria-label="스펙쌓기 기록실">${content}</section>`;
  };
  const heading = (description, actions = '') => `<header class="spec-header"><div><p class="spec-kicker">성장 기록실 · 스펙쌓기</p><h2>스펙쌓기</h2>${description ? `<p>${description}</p>` : ''}</div>${actions}</header>`;
  const resetDraft = () => {
    state.draft = null; state.batchId = ''; state.selectedNames.clear(); state.completedNames.clear(); state.rosterQuery = '';
  };
  const clearSession = () => {
    state.token = ''; state.names = []; state.records = []; state.editing = null; state.saving = false;
    resetDraft(); state.batchResults = []; state.message = ''; state.messageError = false;
    state.boardName = ''; state.boardQuery = ''; state.namePage = 0; state.stickerPage = 0;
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
  // Imported notes may know a month/term, not an exact participation day.
  const originalPeriod = record => String(record.memo || '').match(/\[원본시기:([^\]\r\n]{1,80})\]/)?.[1].trim() || '';
  const periodLabel = value => {
    if (/^(\d{4})-(0[1-9]|1[0-2])$/.test(value)) return `${value.slice(0, 4)}년 ${Number(value.slice(5))}월 (일자 미기재)`;
    if (/^\d{4}$/.test(value)) return `${value}년 (월·일자 미기재)`;
    if (/^\d{2}년[12]학기$/.test(value)) return `20${value.slice(0,2)}년 ${value.slice(3)} (일자 미기재)`;
    if (/^[12]학기$/.test(value)) return `${value} (연도·일자 미기재)`;
    return value === '미기재' ? '시기 미기재' : value;
  };
  const recordDateMarkup = record => {
    const period = originalPeriod(record);
    return period ? `<time class="spec-original-period"${/^\d{4}-(0[1-9]|1[0-2])$/.test(period) ? ` datetime="${escapeHtml(period)}"` : ''}>${escapeHtml(periodLabel(period))}</time><span class="spec-registered-date">이관 등록일 ${escapeHtml(record.date)}</span>` : `<time datetime="${escapeHtml(record.date)}">${escapeHtml(record.date)}</time>`;
  };
  // A saved participation row is one sticker. No attendance, grades or other APIs
  // are merged, and imported rows keep their original kind and period semantics.
  const participationData = () => {
    const records = state.records.filter(record => !state.participationKind || record.kind === state.participationKind);
    const byName = new Map([...new Set([...state.names, ...state.records.map(record => record.studentName)])].filter(Boolean).map(name => [name, []]));
    records.forEach(record => { if (byName.has(record.studentName)) byName.get(record.studentName).push(record); });
    const ranking = [...byName].filter(([, rows]) => rows.length).map(([name, rows]) => ({ name, count: rows.length }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));
    let rank = 0;
    ranking.forEach((item, index) => { if (!index || item.count !== ranking[index - 1].count) rank = index + 1; item.rank = rank; });
    return { byName, ranking };
  };
  const participationMarkup = () => `<section class="spec-participation" aria-labelledby="specParticipationHeading" data-spec-participation>
    <div class="spec-participation-header"><div><h3 id="specParticipationHeading">참여 기록 · 스티커판</h3><p id="specParticipationHelp">기존 참여 기록 1건 = 스티커 1장. 기본은 스펙·행사·심사·기타 전체이며, 출석 횟수나 결과 점수는 합산하지 않아요.</p></div>
      <div class="spec-participation-controls"><label for="specParticipationKind">집계 구분<select id="specParticipationKind" aria-describedby="specParticipationHelp"><option value="">전체 구분</option>${['스펙', '행사', '심사', '기타'].map(kind => `<option value="${kind}" ${state.participationKind === kind ? 'selected' : ''}>${kind}</option>`).join('')}</select></label>
      <label for="specRankLimit">순위표 표시 인원 (1~100명)<input id="specRankLimit" type="number" inputmode="numeric" min="1" max="100" step="1" required value="${state.rankLimit}" aria-describedby="specRankHelp specRankSettingStatus"><span id="specRankSettingStatus" role="status"></span></label></div></div>
    <section class="spec-ranking" aria-labelledby="specRankingHeading"><div class="spec-ranking-heading"><h4 id="specRankingHeading">참여 순위표</h4><span data-spec-ranking-count role="status"></span></div>
      <p id="specRankHelp">표시 인원은 이 기기에만 저장돼요. 동률은 같은 순위로, 이름순으로 표시 인원까지만 보여요. 0회는 순위에서 제외해요.</p>
      <ol class="spec-ranking-list" data-spec-ranking-list aria-label="참여 횟수 순위"></ol>
    </section>
    <section class="spec-sticker-board" aria-labelledby="specBoardHeading"><div class="spec-board-toolbar"><h4 id="specBoardHeading">아이별 스티커판</h4><label for="specBoardSearch">스티커판 이름 검색<input id="specBoardSearch" type="search" value="${escapeHtml(state.boardQuery)}" placeholder="기존 이름으로 찾기" autocomplete="off"></label></div>
      <div class="spec-board-names" data-spec-board-names role="group" aria-label="스티커판을 볼 아이"></div>
      <div class="spec-board-pager"><button type="button" data-spec-name-page="-1" aria-label="이전 이름 목록">이전</button><span data-spec-name-page-label role="status"></span><button type="button" data-spec-name-page="1" aria-label="다음 이름 목록">다음</button></div>
      <div data-spec-board-detail aria-live="polite"></div>
      <div class="spec-board-pager"><button type="button" data-spec-sticker-page="-1" aria-label="이전 스티커 페이지">이전</button><span data-spec-sticker-page-label role="status"></span><button type="button" data-spec-sticker-page="1" aria-label="다음 스티커 페이지">다음</button></div>
    </section>
  </section>`;
  const updateParticipation = () => {
    const panel = state.root?.querySelector('[data-spec-participation]');
    if (!panel) return;
    const { byName, ranking } = participationData();
    const query = state.boardQuery.trim().toLowerCase();
    const names = [...byName.keys()].filter(name => !query || name.toLowerCase().includes(query)).sort((a, b) => a.localeCompare(b, 'ko'));
    if (!names.includes(state.boardName)) { state.boardName = names.includes(ranking[0]?.name) ? ranking[0].name : names[0] || ''; state.stickerPage = 0; }
    const namePages = Math.max(1, Math.ceil(names.length / NAME_PAGE_SIZE));
    state.namePage = Math.max(0, Math.min(state.namePage, namePages - 1));
    const ranked = ranking.slice(0, state.rankLimit);
    const scope = state.participationKind || '전체 구분';
    panel.querySelector('[data-spec-ranking-count]').textContent = `${scope} · ${ranked.length} / ${ranking.length}명`;
    panel.querySelector('[data-spec-ranking-list]').innerHTML = ranked.length ? ranked.map(item => `<li value="${item.rank}"><button type="button" data-spec-board-name="${escapeHtml(item.name)}" aria-label="${escapeHtml(item.name)} ${item.rank}위, ${item.count}회 참여, 스티커판 보기"><span class="spec-rank-number" aria-hidden="true">${item.rank}위</span><b>${escapeHtml(item.name)}</b><strong>${item.count}<small>회</small></strong></button></li>`).join('') : '<li class="spec-participation-empty">이 구분의 참여 기록이 아직 없어요.</li>';
    panel.querySelector('[data-spec-board-names]').innerHTML = names.slice(state.namePage * NAME_PAGE_SIZE, (state.namePage + 1) * NAME_PAGE_SIZE).map(name => `<button type="button" data-spec-board-name="${escapeHtml(name)}" aria-pressed="${state.boardName === name}">${escapeHtml(name)}<span>${byName.get(name).length}회</span></button>`).join('') || '<p class="spec-participation-empty">검색한 이름이 없어요.</p>';
    panel.querySelector('[data-spec-name-page-label]').textContent = names.length ? `이름 ${names.length}명 · ${state.namePage + 1} / ${namePages}` : '이름 0명';
    panel.querySelector('[data-spec-name-page="-1"]').disabled = !state.namePage;
    panel.querySelector('[data-spec-name-page="1"]').disabled = state.namePage + 1 >= namePages;
    const rows = [...(byName.get(state.boardName) || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) || String(a.id).localeCompare(String(b.id)));
    const stickerPages = Math.max(1, Math.ceil(rows.length / STICKER_PAGE_SIZE));
    state.stickerPage = Math.max(0, Math.min(state.stickerPage, stickerPages - 1));
    const start = state.stickerPage * STICKER_PAGE_SIZE;
    panel.querySelector('[data-spec-board-detail]').innerHTML = state.boardName ? `<div class="spec-board-total"><div><b>${escapeHtml(state.boardName)}</b><span>${escapeHtml(scope)} · 누적 참여</span></div><strong>${rows.length}<small>회</small></strong></div>
      ${rows.length ? `<ol class="spec-stickers" aria-label="${escapeHtml(state.boardName)}의 참여 스티커" start="${start + 1}">${rows.slice(start, start + STICKER_PAGE_SIZE).map((record, index) => {
        const date = originalPeriod(record) ? periodLabel(originalPeriod(record)) : record.date;
        const label = `${start + index + 1}번째 참여 · ${record.kind} · ${date} · ${record.title}${record.result ? ` · ${record.result}` : ''}`;
        return `<li class="spec-sticker" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"><span class="spec-sticker-star" aria-hidden="true">★</span><span aria-hidden="true">${start + index + 1}</span></li>`;
      }).join('')}</ol><p class="spec-sticker-help">스티커 1장 = 기록 1건 · 참여일·이관 등록일 최신순 · 상세 내용은 아래 참여 기록에서 확인해요.</p>` : '<p class="spec-participation-empty">이 구분의 참여 기록이 아직 없어요. 첫 참여를 기다리고 있어요.</p>'}` : '<p class="spec-participation-empty">출석부 또는 기존 기록에 있는 이름을 검색해 주세요.</p>';
    panel.querySelector('[data-spec-sticker-page-label]').textContent = rows.length ? `스티커 ${start + 1}–${Math.min(start + STICKER_PAGE_SIZE, rows.length)} / ${rows.length}장` : '스티커 0장';
    panel.querySelector('[data-spec-sticker-page="-1"]').disabled = !state.stickerPage;
    panel.querySelector('[data-spec-sticker-page="1"]').disabled = state.stickerPage + 1 >= stickerPages;
  };
  const bindParticipation = () => {
    const panel = state.root.querySelector('[data-spec-participation]');
    panel.querySelector('#specParticipationKind').addEventListener('change', event => { state.participationKind = event.target.value; state.stickerPage = 0; updateParticipation(); });
    panel.querySelector('#specRankLimit').addEventListener('change', event => {
      const limit = Number(event.target.value);
      const status = panel.querySelector('#specRankSettingStatus');
      if (!validRankLimit(limit)) { status.textContent = '1~100 사이의 정수를 입력해 주세요.'; event.target.setAttribute('aria-invalid', 'true'); return; }
      event.target.removeAttribute('aria-invalid');
      state.rankLimit = limit;
      try { localStorage.setItem(RANK_LIMIT_KEY, String(limit)); status.textContent = `상위 ${limit}명 · 이 기기에 저장했어요.`; }
      catch (_) { status.textContent = `상위 ${limit}명 · 기기 저장을 못했어요. 이번 화면에서만 적용돼요.`; }
      updateParticipation();
    });
    panel.querySelector('#specBoardSearch').addEventListener('input', event => { state.boardQuery = event.target.value; state.namePage = 0; updateParticipation(); });
    panel.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      if (button.hasAttribute('data-spec-board-name')) {
        state.boardName = button.dataset.specBoardName; state.stickerPage = 0;
        // A rank click must reveal its student even if the name search hid them.
        state.boardQuery = ''; panel.querySelector('#specBoardSearch').value = '';
        const names = [...participationData().byName.keys()].sort((a, b) => a.localeCompare(b, 'ko'));
        state.namePage = Math.max(0, Math.floor(names.indexOf(state.boardName) / NAME_PAGE_SIZE));
        updateParticipation();
        const namesPanel = panel.querySelector('[data-spec-board-names]');
        [...namesPanel.querySelectorAll('button')].find(item => item.dataset.specBoardName === state.boardName)?.focus({ preventScroll: true });
      } else if (button.hasAttribute('data-spec-name-page')) { state.namePage += Number(button.dataset.specNamePage); updateParticipation(); }
      else if (button.hasAttribute('data-spec-sticker-page')) { state.stickerPage += Number(button.dataset.specStickerPage); updateParticipation(); }
    });
    updateParticipation();
  };
  const filteredRecords = () => {
    const query = state.filterName.trim().toLowerCase();
    return state.records.filter(record => (!query || `${record.studentName} ${record.title} ${record.result || ''} ${originalPeriod(record)}`.toLowerCase().includes(query)) && (!state.filterKind || record.kind === state.filterKind))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  };
  const exportRecords = () => {
    const records = filteredRecords();
    const rows = [['참여 날짜', '아이 이름', '구분', '행사·심사 이름', '결과·급수'], ...records.map(r => [originalPeriod(r) ? periodLabel(originalPeriod(r)) : r.date, r.studentName, r.kind, r.title, r.result])];
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replace(/^[=+@-]/, "'$&").replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `행사심사-기록-${today()}.csv`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const visibleNames = () => {
    const query = state.rosterQuery.trim().toLowerCase();
    return state.names.filter(name => !query || name.toLowerCase().includes(query));
  };
  const submitLabel = () => state.saving ? '저장 중…' : state.editing ? '수정 내용 저장' : `선택한 ${state.selectedNames.size}명 기록 등록`;
  const rosterMarkup = () => `<section class="spec-roster" aria-labelledby="specRosterHeading">
    <div class="spec-roster-heading"><h4 id="specRosterHeading">기록을 등록할 아이</h4><strong id="specSelectedCount" role="status" aria-live="polite"></strong></div>
    <p class="spec-roster-help" id="specRosterHelp">선택한 아이 모두에게 위 내용을 똑같이 등록해요.</p>
    <label for="specRosterSearch">출석부 이름 검색<input id="specRosterSearch" type="search" value="${escapeHtml(state.rosterQuery)}" placeholder="이름으로 찾기" autocomplete="off" aria-describedby="specRosterHelp"></label>
    <div class="spec-roster-tools"><span data-spec-roster-count></span><div><button type="button" id="specSelectAll" data-spec-select-all>전체 선택</button><button type="button" id="specSelectNone" data-spec-select-none>전체 해제</button></div></div>
    <div class="spec-roster-list" id="specRosterList" data-spec-roster-list role="group" aria-label="등록할 아이 선택"></div>
  </section>`;
  // Only roster nodes change while searching; the shared draft and input focus stay intact.
  const updateRoster = () => {
    if (!state.root || state.editing) return;
    const list = state.root.querySelector('[data-spec-roster-list]');
    if (!list) return;
    const focusedName = list.contains(document.activeElement) ? document.activeElement.value : null;
    const names = visibleNames();
    list.innerHTML = names.length ? names.map(name => {
      const done = state.completedNames.has(name);
      return `<label class="spec-roster-option ${done ? 'is-complete' : ''}"><input type="checkbox" name="students" value="${escapeHtml(name)}" ${state.selectedNames.has(name) ? 'checked' : ''} ${state.saving || done ? 'disabled' : ''}><span>${escapeHtml(name)}</span>${done ? '<small>등록 완료</small>' : ''}</label>`;
    }).join('') : `<p class="spec-roster-empty">${state.names.length ? '검색한 이름이 없어요.' : '출석부에 등록된 아이가 없어요.'}</p>`;
    state.root.querySelector('#specSelectedCount').textContent = `${state.selectedNames.size}명 선택`;
    state.root.querySelector('[data-spec-roster-count]').textContent = `명단 ${state.names.length}명${state.rosterQuery.trim() ? ` · 검색 ${names.length}명` : ''}`;
    const selectAll = state.root.querySelector('[data-spec-select-all]');
    selectAll.textContent = state.rosterQuery.trim() ? '검색 결과 전체 선택' : '전체 선택';
    selectAll.disabled = state.saving || !names.some(name => !state.completedNames.has(name) && !state.selectedNames.has(name));
    state.root.querySelector('[data-spec-select-none]').disabled = state.saving || !state.selectedNames.size;
    state.root.querySelector('[data-spec-form] button[type="submit"]').textContent = submitLabel();
    if (focusedName != null) [...list.querySelectorAll('input')].find(input => input.value === focusedName && !input.disabled)?.focus({ preventScroll: true });
  };
  const updateProgress = () => {
    const panel = state.root?.querySelector('[data-spec-progress]');
    if (!panel) return;
    panel.hidden = !state.batchResults.length;
    const done = state.batchResults.filter(item => item.status === 'success' || item.status === 'error').length;
    panel.innerHTML = state.batchResults.length ? `<h4 id="specProgressHeading">${state.saving ? '등록 진행' : '등록 결과'} <span>${done} / ${state.batchResults.length}명</span></h4><ul>${state.batchResults.map(item => `<li class="spec-progress-${item.status}"><b>${escapeHtml(item.name)}</b><span>${escapeHtml(item.status === 'success' ? '등록 완료' : item.status === 'saving' ? '저장 중…' : item.status === 'error' ? `실패 · ${item.error}` : '대기 중')}</span></li>`).join('')}</ul>` : '';
  };
  const captureDraft = form => {
    // Read controls directly: FormData omits disabled controls during a batch.
    const keys = ['date', 'kind', 'title', 'result', ...(state.editing ? ['studentName'] : [])];
    const draft = Object.fromEntries(keys.map(key => [key, form.elements.namedItem(key)?.value || '']));
    const changed = state.draft && ['date', 'kind', 'title', 'result'].some(key => state.draft[key] !== draft[key]);
    state.draft = draft;
    if (changed && !state.saving) state.batchId = '';
    if (!state.editing && changed && !state.saving && state.completedNames.size) {
      // A changed spec is a new batch; unchanged retries cannot reselect known successes.
      state.completedNames.clear(); state.batchResults = []; statusMessage(''); updateProgress(); updateRoster();
    }
    return draft;
  };
  const draw = () => {
    const editing = state.editing;
    const draft = state.draft || editing || blankDraft();
    const records = filteredRecords();
    // Historical names remain editable even after leaving the current attendance roster.
    const names = [...new Set([...state.names, ...(editing?.studentName ? [editing.studentName] : [])])];
    const studentOptions = names.map(name => `<option value="${escapeHtml(name)}" ${draft.studentName === name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('');
    const focused = document.activeElement;
    const searchFocused = state.root?.contains(focused) && focused?.id === 'specFilterName';
    const caret = searchFocused ? focused.selectionStart : null;
    const recordCards = records.length ? records.map(record => `<article class="spec-record-card">
      <div class="spec-record-main"><div class="spec-record-meta"><span class="spec-kind">${escapeHtml(record.kind)}</span>${recordDateMarkup(record)}</div><h3>${escapeHtml(record.studentName)}</h3><b>${escapeHtml(record.title)}</b>${record.result ? `<span class="spec-result">${escapeHtml(record.result)}</span>` : ''}</div>
      <div class="spec-record-actions"><button type="button" data-edit="${escapeHtml(record.id)}" aria-label="${escapeHtml(record.studentName)} 기록 수정" ${state.saving ? 'disabled' : ''}>수정</button><button type="button" class="delete" data-delete="${escapeHtml(record.id)}" aria-label="${escapeHtml(record.studentName)} 기록 삭제" ${state.saving ? 'disabled' : ''}>삭제</button></div>
    </article>`).join('') : '<div class="spec-empty"><b>아직 참여 기록이 없어요.</b><span>새 기록을 남기거나 검색 조건을 바꿔 주세요.</span></div>';
    frame(`${heading('행사와 심사, 아이들의 도전을 기억해요.', `<button type="button" data-spec-logout class="spec-logout" ${state.saving ? 'disabled' : ''}>기록실 잠금</button>`)}
      ${participationMarkup()}
      <div class="spec-layout"><form class="spec-form" data-spec-form>
        <div class="spec-form-title"><h3>${editing ? '참여 기록 수정' : '새 참여 기록'}</h3>${editing ? `<button type="button" data-cancel-edit class="spec-cancel" ${state.saving ? 'disabled' : ''}>취소</button>` : '<span>여러 아이 한 번에 등록</span>'}</div>
        <fieldset class="spec-form-fields" ${state.saving ? 'disabled' : ''}>
        ${editing ? `<label for="specStudentName">아이 이름<select id="specStudentName" name="studentName" required><option value="">출석부 명단</option>${studentOptions}</select></label><p class="spec-edit-note">이 기록 한 건만 수정해요. 다른 아이의 기록은 바뀌지 않아요.</p>` : ''}
        ${editing && originalPeriod(editing) ? `<p class="spec-edit-note spec-import-note">원본 시기: ${escapeHtml(periodLabel(originalPeriod(editing)))}. 아래 날짜는 실제 행사일이 아닌 이관 등록일이에요. 날짜를 바꿔 저장하면 새 날짜를 참여일로 사용하고, 원본 시기는 참고 메모로 보존해요.</p>` : ''}
        <label class="spec-date-field" for="specDate">${editing && originalPeriod(editing) ? '이관 등록일 (실제 참여 날짜로 수정 가능)' : '참여 날짜'}<input id="specDate" type="date" name="date" value="${escapeHtml(draft.date)}" required></label>
        <label for="specKind">구분<select id="specKind" name="kind" required>${['스펙', '행사', '심사', '기타'].map(kind => `<option value="${kind}" ${draft.kind === kind ? 'selected' : ''}>${kind}</option>`).join('')}</select></label>
        <label for="specTitle">행사·심사 이름<input id="specTitle" name="title" maxlength="120" value="${escapeHtml(draft.title)}" placeholder="예: 승급 심사, 태권도 대회" required></label>
        <label for="specResult">결과·급수 <span class="spec-optional">선택</span><input id="specResult" name="result" maxlength="120" value="${escapeHtml(draft.result)}" placeholder="예: 1위, 2품 승급"></label>
        ${editing ? '' : rosterMarkup()}</fieldset>
        <button class="spec-primary" id="specSaveRecord" type="submit" ${state.saving ? 'disabled' : ''}>${submitLabel()}</button><p data-spec-status class="spec-status ${state.messageError ? 'error' : ''}" role="status" aria-live="polite">${escapeHtml(state.message)}</p>
        <section class="spec-batch-progress" id="specBatchProgress" data-spec-progress aria-labelledby="specProgressHeading" aria-live="polite" aria-relevant="text" hidden></section>
      </form><section class="spec-results" aria-label="참여 요약과 기록">
        <div class="spec-summary"><div><span>전체 기록</span><strong>${state.records.length}<small>건</small></strong></div><div><span>참여 인원</span><strong>${new Set(state.records.map(r => r.studentName)).size}<small>명</small></strong></div><div><span>심사 기록</span><strong>${state.records.filter(r => r.kind === '심사').length}<small>건</small></strong></div></div>
        <section class="spec-records"><div class="spec-list-title"><h3>참여 기록 상세</h3><button type="button" data-spec-export ${records.length ? '' : 'disabled'}>CSV 내보내기</button></div>
          <div class="spec-filters"><label for="specFilterName">이름·참여 내용<input id="specFilterName" type="search" value="${escapeHtml(state.filterName)}" placeholder="아이 이름 또는 참여 내용 검색"></label><label for="specFilterKind">구분<select id="specFilterKind"><option value="">전체</option>${['행사', '심사', '기타', '스펙'].map(kind => `<option value="${kind}" ${state.filterKind === kind ? 'selected' : ''}>${kind}</option>`).join('')}</select></label></div>
          <p class="spec-list-count">${records.length}개 기록 · 최근 참여일순</p><div class="spec-record-list">${recordCards}</div>
        </section></section></div>`);
    const root = state.root;
    const form = root.querySelector('[data-spec-form]');
    form.addEventListener('submit', saveRecord);
    const rememberDraft = event => {
      if (state.saving || !['date', 'kind', 'title', 'result', 'studentName'].includes(event.target.name)) return;
      captureDraft(form);
    };
    form.addEventListener('input', rememberDraft);
    form.addEventListener('change', rememberDraft);
    root.querySelector('[data-spec-logout]').addEventListener('click', () => { if (state.saving) return; state.generation++; clearSession(); showLogin(); });
    root.querySelector('[data-cancel-edit]')?.addEventListener('click', () => { if (state.saving) return; state.editing = null; resetDraft(); state.batchResults = []; statusMessage(''); draw(); });
    root.querySelector('#specRosterSearch')?.addEventListener('input', event => { state.rosterQuery = event.target.value; updateRoster(); });
    root.querySelector('[data-spec-roster-list]')?.addEventListener('change', event => {
      const input = event.target.closest('input[type="checkbox"]');
      if (!input || state.saving || state.completedNames.has(input.value)) return;
      if (input.checked) state.selectedNames.add(input.value); else state.selectedNames.delete(input.value);
      updateRoster();
    });
    root.querySelector('[data-spec-select-all]')?.addEventListener('click', () => {
      if (state.saving) return;
      visibleNames().forEach(name => { if (!state.completedNames.has(name)) state.selectedNames.add(name); }); updateRoster();
    });
    root.querySelector('[data-spec-select-none]')?.addEventListener('click', () => { if (!state.saving) { state.selectedNames.clear(); updateRoster(); } });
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
        resetDraft(); state.batchResults = []; statusMessage(''); state.editing = record; state.draft = { ...record }; draw();
        root.querySelector('[data-spec-form]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return;
      }
      if (!window.confirm(`${record.studentName}의 “${record.title}” 기록을 삭제할까요?`)) return;
      captureDraft(form); state.saving = true; button.disabled = true;
      const generation = state.generation;
      try {
        await request(`/api/spec/records/${encodeURIComponent(record.id)}`, { method: 'DELETE' });
        if (generation !== state.generation) return;
        if (state.editing?.id === record.id) { state.editing = null; resetDraft(); }
        state.saving = false; await loadData();
      } catch (error) {
        if (generation !== state.generation) return;
        state.saving = false; button.disabled = false; statusMessage(error.message, true);
      }
    });
    bindParticipation(); updateRoster(); updateProgress();
    if (searchFocused) {
      const input = root.querySelector('#specFilterName'); input.focus();
      if (caret != null) input.setSelectionRange(caret, caret);
    }
  };
  // Filter changes must not discard an unsaved form or move the date back to today.
  const updateList = () => { captureDraft(state.root.querySelector('[data-spec-form]')); draw(); };
  const saveRecord = async event => {
    event.preventDefault();
    if (state.saving) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = { ...captureDraft(form) };
    const editingId = state.editing?.id;
    // The memo control is retired; editing a historical record must not erase its data.
    data.memo = state.editing?.memo || '';
    if (editingId && originalPeriod(state.editing) && data.date !== state.editing.date) {
      data.memo = data.memo.replace(/\[원본시기:([^\]\r\n]{1,80})\]/g, '[수정전원본시기:$1]');
    }
    const names = editingId ? [data.studentName] : state.names.filter(name => state.selectedNames.has(name) && !state.completedNames.has(name));
    if (!names.length) { statusMessage('기록을 등록할 아이를 한 명 이상 선택해 주세요.', true); return; }
    if (!editingId && !window.confirm(`선택한 ${names.length}명에게 같은 기록을 등록할까요?\n${data.date} · ${data.kind} · ${data.title}\n${names.slice(0, 6).join(', ')}${names.length > 6 ? ` 외 ${names.length - 6}명` : ''}${data.result ? `\n결과·급수: ${data.result}` : ''}`)) return;
    const generation = state.generation;
    state.saving = true;
    state.batchResults = editingId ? [] : names.map(name => ({ name, status: 'waiting', error: '' }));
    statusMessage(editingId ? '수정 내용을 저장하고 있어요…' : `${names.length}명 기록을 한 번에 저장하고 있어요…`);
    draw();
    if (editingId) {
      try {
        await request(`/api/spec/records/${encodeURIComponent(editingId)}`, { method: 'PUT', body: JSON.stringify(data) });
        if (generation !== state.generation) return;
        state.records = state.records.map(record => record.id === editingId ? { ...record, ...data, updatedAt: new Date().toISOString() } : record);
        state.editing = null; resetDraft(); state.saving = false;
        statusMessage('기록 한 건을 수정했어요.'); draw();
      } catch (error) {
        if (generation !== state.generation) return;
        state.saving = false; statusMessage(error.message || '저장하지 못했어요.', true); draw();
      }
      return;
    }
    // Keep the batch ID after an uncertain network response: retry is idempotent.
    state.batchId ||= window.crypto?.randomUUID?.() || `batch_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    let authExpired = false;
    state.batchResults.forEach(item => { item.status = 'saving'; }); updateProgress();
    try {
      const response = await request('/api/spec/records/batch', {method:'POST', body:JSON.stringify({batchId:state.batchId, records:names.map(studentName => ({...data,studentName}))})});
      if (generation !== state.generation) return;
      const saved = Array.isArray(response.records) ? response.records : [];
      if (!names.every(name => saved.some(record => record.studentName === name && record.id))) throw new Error('저장 결과를 확인하지 못했어요. 같은 내용으로 다시 시도하면 중복 없이 확인해요.');
      for (const item of state.batchResults) {
        item.status='success'; state.selectedNames.delete(item.name); state.completedNames.add(item.name);
      }
      for (const record of saved) if (!state.records.some(existing => existing.id === record.id)) state.records.push(record);
    } catch (error) {
      if (generation !== state.generation) return;
      authExpired=error.status===401;
      state.batchResults.forEach(item => {item.status='error';item.error=authExpired?'인증 시간이 끝났어요. 기록실을 다시 열어 주세요.':error.message || '저장 확인을 못했어요. 다시 시도해 주세요.';});
    }
    updateRoster(); updateProgress();
    if (generation !== state.generation) return;
    const successes = state.batchResults.filter(item => item.status === 'success').length;
    const failures = state.batchResults.filter(item => item.status === 'error').length;
    state.saving = false;
    if (!failures) resetDraft();
    statusMessage(`총 ${names.length}명 중 ${successes}명 등록 완료 · ${failures}명 실패.${failures ? ' 입력 내용과 실패한 아이 선택을 유지했어요. 다시 등록하면 실패한 아이만 재시도해요.' : ' 모두 저장했어요.'}${authExpired ? ' 인증이 만료되어 남은 등록을 중단했어요.' : ''}`, failures > 0);
    draw();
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
      state.names = [...new Set(Array.isArray(roster.names) ? roster.names : [])];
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
