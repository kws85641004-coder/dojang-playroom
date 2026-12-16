(() => {
  'use strict';
  const TOKEN_KEY = 'dojo-spec-session';
  // The old setting counted people; do not silently reuse it as a sticker minimum.
  const RANK_MIN_KEY = 'dojo-spec-ranking-min-stickers-v2';
  const validRankMin = value => Number.isInteger(value) && value >= 1 && value <= 100;
  const readRankMin = () => {
    try { const value = Number(localStorage.getItem(RANK_MIN_KEY)); return validRankMin(value) ? value : 1; }
    catch (_) { return 1; }
  };
  const NAME_PAGE_SIZE = 120;
  const STICKER_PAGE_SIZE = 16;
  const KINDS = ['심사', '대회', '행사', '합숙'];
  const state = {
    root: null, token: '', names: [], records: [], editing: null, loading: false, saving: false,
    filterName: '', filterKind: '', generation: 0, draft: null, selectedNames: new Set(),
    rosterQuery: '', batchId: '', completedNames: new Set(), batchResults: [], message: '', messageError: false,
    rankMin: readRankMin(), detailNameLimit: NAME_PAGE_SIZE, detailStickerLimits: new Map(), focusView: '',
    year: null, rosterError: '', unavailableYears: []
  };
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const koreaCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
  const today = () => koreaCalendar.format(new Date());
  const blankDraft = () => ({ date: today().slice(0, 7) + '-01', kind: '심사', title: '', result: '' });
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
    state.filterName = ''; state.filterKind = ''; state.focusView = ''; resetDetailLimits();
    state.year = null; state.rosterError = ''; state.unavailableYears = [];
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
    if (/^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/.test(value)) return `${value.slice(0, 4)}년 ${Number(value.slice(5, 7))}월`;
    if (/^\d{4}$/.test(value)) return `${value}년`;
    if (/^(\d{2})년([12]학기)$/.test(value)) return `20${value.slice(0,2)}년 ${value.slice(3)}`;
    if (/^[12]학기$/.test(value)) return value;
    return value === '미기재' ? '시기 미기재' : value;
  };
  const stickerDate = record => {
    const original = originalPeriod(record);
    const value = original || String(record.date || '');
    const month = value.match(/^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/);
    const year = value.match(/^\d{4}$/);
    const term = value.match(/^(\d{2})년([12]학기)$/);
    if (month) return { label: `${month[1].slice(2)}.${Number(month[2])}`, full: original ? periodLabel(original) : value, order: value, datetime: value };
    if (year) return { label: `${value.slice(2)}년`, full: periodLabel(value), order: value, datetime: value };
    if (term) return { label: `${term[1]}년 ${term[2]}`, full: periodLabel(value), order: `20${term[1]}-${term[2][0] === '2' ? '07' : '01'}` };
    return { label: original ? periodLabel(original) : (value || '시기 미기재'), full: original ? periodLabel(original) : (value || '시기 미기재'), order: '' };
  };
  const stickerTitle = record => {
    const title = String(record.title || '').trim();
    const result = String(record.result || '').trim();
    return /\d+\s*[품단급]/.test(result) ? result : (title || result || '제목 없음');
  };
  const ko = new Intl.Collator('ko');
  const searchable = value => String(value ?? '').normalize('NFC').toLowerCase();
  const displayStudentName = value => String(value ?? '').replace(/\s*[(\[（][^)\]）]*[)\]）]/g, '').replace(/\s+/g, ' ').trim() || String(value ?? '').trim();
  const resetDetailLimits = () => { state.detailNameLimit = NAME_PAGE_SIZE; state.detailStickerLimits.clear(); };
  // One saved record equals one sticker. All categories count in the ranking.
  const participationData = () => {
    const byName = new Map([...new Set([...state.names, ...state.records.map(record => record.studentName)])].filter(Boolean).map(name => [name, []]));
    state.records.forEach(record => byName.get(record.studentName)?.push(record));
    const ranking = [...byName].filter(([, rows]) => rows.length).map(([name, rows]) => ({ name, count: rows.length }))
      .sort((a, b) => b.count - a.count || ko.compare(a.name, b.name));
    let rank = 0;
    ranking.forEach((item, index) => { if (!index || item.count !== ranking[index - 1].count) rank += 1; item.rank = rank; item.medal = rank <= 3 ? ['gold', 'silver', 'bronze'][rank - 1] : ''; });
    return { byName, ranking };
  };
  const rankMarkup = () => `<section class="spec-ranking spec-panel" aria-labelledby="specRankingHeading">
    <div class="spec-panel-heading"><h3 id="specRankingHeading">순위표</h3><span data-spec-ranking-count role="status"></span></div>
    <div class="spec-rank-settings"><label for="specRankLimit">최소 스티커 개수<input id="specRankLimit" type="number" inputmode="numeric" min="1" max="100" step="1" required value="${state.rankMin}" aria-describedby="specRankHelp specRankSettingStatus"></label><p id="specRankHelp">설정한 개수 이상 모은 아이를 모두 보여줘요.</p><span id="specRankSettingStatus" role="status"></span></div>
    <ol class="spec-ranking-list" data-spec-ranking-list aria-label="스티커 순위"></ol></section>`;
  const detailMarkup = () => `<section class="spec-records spec-panel" aria-labelledby="specDetailsHeading">
    <div class="spec-panel-heading"><h3 id="specDetailsHeading">상세기록표</h3></div>
    ${state.unavailableYears.length ? `<p class="spec-row-empty" role="status">${escapeHtml(state.unavailableYears.join('년, '))}년 기록을 불러오지 못했어요. 현재 연결된 기록만 표시해요.</p>` : ''}
    <div class="spec-filters"><label for="specFilterName">기록 검색<input id="specFilterName" type="search" value="${escapeHtml(state.filterName)}" placeholder="이름·내용·날짜 검색" autocomplete="off"></label><label for="specFilterKind">분류<select id="specFilterKind"><option value="">전체</option>${KINDS.map(kind => `<option value="${kind}" ${state.filterKind === kind ? 'selected' : ''}>${kind}</option>`).join('')}</select></label></div>
    <p class="spec-list-count" data-spec-detail-count role="status"></p><div class="spec-student-list" data-spec-student-list></div>
    <button class="spec-detail-more" type="button" data-spec-more-names hidden>아이 더 보기</button></section>`;
  const rankGridDims = count => {
    const n = Math.max(1, Number(count) || 1);
    if (n <= 4) return { cols: n, rows: 1 };
    if (n <= 10) return { cols: Math.ceil(n / 2), rows: 2 };
    if (n <= 18) return { cols: Math.ceil(n / 3), rows: 3 };
    if (n <= 28) return { cols: Math.ceil(n / 4), rows: 4 };
    if (n <= 45) return { cols: Math.ceil(n / 5), rows: 5 };
    const cols = Math.ceil(Math.sqrt(n * 1.85));
    return { cols, rows: Math.ceil(n / cols) };
  };
  const updateRanking = ranking => {
    const shown = ranking.filter(item => item.count >= state.rankMin);
    state.root.querySelector('[data-spec-ranking-count]').textContent = `${state.rankMin}개 이상 · ${shown.length}명`;
    const listEl = state.root.querySelector('[data-spec-ranking-list]');
    const dims = rankGridDims(shown.length);
    listEl.style.setProperty('--spec-cols', String(dims.cols));
    listEl.style.setProperty('--spec-rows', String(dims.rows));
    listEl.dataset.rankCount = String(shown.length);
    listEl.classList.toggle('is-dense', shown.length > 18);
    listEl.classList.toggle('is-ultra-dense', shown.length > 35);
    listEl.innerHTML = shown.length ? shown.map(item => {
      const shownName = displayStudentName(item.name);
      return `<li value="${item.rank}" class="${item.medal ? `spec-rank-${item.medal}` : ''}"><button type="button" data-spec-rank-name="${escapeHtml(item.name)}" aria-label="${escapeHtml(shownName)}, ${item.rank}등, 스티커 ${item.count}개, 상세기록 보기"><span class="spec-rank-number spec-rank-count-badge">${item.count}개</span><b>${escapeHtml(shownName)}</b></button></li>`;
    }).join('') : '<li class="spec-row-empty">기준을 충족한 아이가 아직 없어요.</li>';
  };
  const detailRows = byName => {
    const query = searchable(state.filterName).trim();
    const terms = query ? query.split(/\s+/) : [];
    return [...byName].sort(([a], [b]) => ko.compare(a, b)).flatMap(([name, rows]) => {
      const student = searchable(name);
      const unmatchedTerms = terms.filter(term => !student.includes(term));
      const stickers = rows.filter(record => !state.filterKind || record.kind === state.filterKind).map(record => ({ record, date: stickerDate(record) }))
        .filter(({ record, date }) => {
          if (!unmatchedTerms.length) return true;
          const content = searchable([record.title, record.result, record.kind, date.label, date.full, date.datetime, date.order].join(' '));
          return unmatchedTerms.every(term => content.includes(term));
        })
        .sort((a, b) => b.date.order.localeCompare(a.date.order) || String(b.record.updatedAt || '').localeCompare(String(a.record.updatedAt || '')) || String(a.record.id).localeCompare(String(b.record.id)));
      return !stickers.length && (state.filterKind || unmatchedTerms.length) ? [] : [{ name, stickers }];
    });
  };
  const inlineEditorMarkup = record => `<form class="spec-sticker-editor" data-inline-edit="${escapeHtml(record.id)}">
    <label>참여 연월<input type="month" name="month" value="${escapeHtml(String(record.date || '').slice(0, 7))}" required></label>
    <label>분류<select name="kind" required>${!KINDS.includes(record.kind) ? `<option value="${escapeHtml(record.kind)}" selected>기존 분류 · ${escapeHtml(record.kind)}</option>` : ''}${KINDS.map(kind => `<option value="${kind}" ${record.kind === kind ? 'selected' : ''}>${kind}</option>`).join('')}</select></label>
    <label>행사·심사 이름<input name="title" maxlength="120" value="${escapeHtml(record.title)}" required></label>
    <label>결과·급수<input name="result" maxlength="120" value="${escapeHtml(record.result || '')}"></label>
    <div class="spec-record-actions"><button class="spec-primary" type="submit">저장</button><button type="button" data-inline-cancel="${escapeHtml(record.id)}">취소</button></div>
    <p class="spec-inline-status" role="status" aria-live="polite"></p></form>`;
  const stickerMarkup = ({ record, date }) => `<li class="spec-sticker"><details class="spec-sticker-card" data-spec-sticker-id="${escapeHtml(record.id)}">
    <summary><strong class="spec-sticker-title">${escapeHtml(stickerTitle(record))}</strong>${date.datetime ? `<time class="spec-sticker-date" datetime="${escapeHtml(date.datetime)}" title="${escapeHtml(date.full)}">${escapeHtml(date.label)}</time>` : `<span class="spec-sticker-date">${escapeHtml(date.label)}</span>`}</summary>
    <div class="spec-sticker-detail">
    ${record.sourceYear ? `<p>${escapeHtml(record.sourceYear)}년 파일 · 조회 전용</p>` : `<div class="spec-record-actions"><button type="button" data-edit="${escapeHtml(record.id)}" aria-label="${escapeHtml(record.studentName)} ${escapeHtml(stickerTitle(record))} 기록 수정" ${state.saving ? 'disabled' : ''}>수정</button><button type="button" class="delete" data-delete="${escapeHtml(record.id)}" aria-label="${escapeHtml(record.studentName)} ${escapeHtml(stickerTitle(record))} 기록 삭제" ${state.saving ? 'disabled' : ''}>삭제</button></div>`}</div></details></li>`;
  const updateDetails = byName => {
    const rows = detailRows(byName);
    const list = state.root.querySelector('[data-spec-student-list]');
    const opened = new Set([...list.querySelectorAll('details[open]')].map(item => item.dataset.specStickerId));
    state.root.querySelector('[data-spec-detail-count]').textContent = `${rows.length}명 · 스티커 ${rows.reduce((sum, row) => sum + row.stickers.length, 0)}개`;
    list.innerHTML = rows.length ? rows.slice(0, state.detailNameLimit).map(({ name, stickers }) => {
      const limit = state.detailStickerLimits.get(name) || STICKER_PAGE_SIZE;
      const shownName = displayStudentName(name);
      return `<article class="spec-student-row" data-spec-student="${escapeHtml(name)}"><header class="spec-student-name"><h4 tabindex="-1">${escapeHtml(shownName)}</h4></header><div class="spec-student-content">${stickers.length ? `<ul class="spec-stickers" aria-label="${escapeHtml(shownName)} 참여 기록">${stickers.slice(0, limit).map(stickerMarkup).join('')}</ul>` : '<p class="spec-row-empty">아직 기록이 없어요.</p>'}${stickers.length > limit ? `<button class="spec-sticker-more" type="button" data-spec-more-stickers="${escapeHtml(name)}">스티커 ${stickers.length - limit}개 더 보기</button>` : ''}</div></article>`;
    }).join('') : '<p class="spec-row-empty">조건에 맞는 기록이 없어요.</p>';
    for (const item of list.querySelectorAll('details')) if (opened.has(item.dataset.specStickerId)) item.open = true;
    const more = state.root.querySelector('[data-spec-more-names]');
    more.hidden = rows.length <= state.detailNameLimit;
    more.textContent = more.hidden ? '아이 더 보기' : `아이 ${rows.length - state.detailNameLimit}명 더 보기`;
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
    const keys = ['month', 'kind', 'title', 'result', ...(state.editing ? ['studentName'] : [])];
    const draft = Object.fromEntries(keys.map(key => [key, form.elements.namedItem(key)?.value || '']));
    draft.date = draft.month ? `${draft.month}-01` : ''; delete draft.month;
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
    const { byName, ranking } = participationData();
    // Historical names remain editable even after leaving the current attendance roster.
    const names = [...new Set([...state.names, ...(editing?.studentName ? [editing.studentName] : [])])];
    const studentOptions = names.map(name => `<option value="${escapeHtml(name)}" ${draft.studentName === name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('');
    frame(`${heading('', `<span class="spec-header-actions"><button type="button" class="records-focus-btn" data-spec-focus-open data-sf-open="#app .spec-shell" data-suppress-game-speech aria-label="스펙쌓기 큰화면으로 보기">⛶ 큰화면</button><button type="button" data-spec-logout class="spec-logout" ${state.saving ? 'disabled' : ''}>잠금</button></span>`)}
      <div class="spec-focus-chooser" role="group" aria-label="큰화면으로 볼 표 고르기">
        <button type="button" class="spec-chooser-card is-ranking" data-spec-focus-view="ranking">
          <span class="spec-chooser-badge">🏆 TOP RANKING</span>
          <span class="spec-chooser-icon" aria-hidden="true">🏆</span>
          <strong>순위표</strong>
          <span>스티커 순위를 한눈에 크게 봐요</span>
          <em class="spec-chooser-cta">순위표 열기 →</em>
        </button>
        <button type="button" class="spec-chooser-card is-detail" data-spec-focus-view="detail">
          <span class="spec-chooser-badge">⭐ FULL LOG</span>
          <span class="spec-chooser-icon" aria-hidden="true">📋</span>
          <strong>상세 기록표</strong>
          <span>아이별 스티커 기록을 자세히 봐요</span>
          <em class="spec-chooser-cta">상세 기록표 열기 →</em>
        </button>
      </div>
      <button type="button" class="spec-focus-back" data-spec-focus-view="">← 표 고르기로</button>
      <div class="spec-layout">${rankMarkup()}${detailMarkup()}<form class="spec-form spec-panel" data-spec-form aria-labelledby="specFormHeading">
        <div class="spec-form-title"><h3 id="specFormHeading">${editing ? '참여 기록 수정' : '새 참여 기록'}</h3>${editing ? `<button type="button" data-cancel-edit class="spec-cancel" ${state.saving ? 'disabled' : ''}>취소</button>` : '<span>여러 아이 한 번에 등록</span>'}</div>
        ${state.rosterError ? `<p class="spec-status error" role="status">${escapeHtml(state.rosterError)}</p><button type="button" data-spec-year-reload class="spec-cancel">출석부 다시 연결</button>` : ''}
        <fieldset class="spec-form-fields" ${state.saving || state.rosterError ? 'disabled' : ''}>
        ${editing ? `<label for="specStudentName">아이 이름<select id="specStudentName" name="studentName" required><option value="">출석부 명단</option>${studentOptions}</select></label><p class="spec-edit-note">이 기록 한 건만 수정해요. 다른 아이의 기록은 바뀌지 않아요.</p>` : ''}
        ${editing && originalPeriod(editing) ? `<p class="spec-edit-note spec-import-note">원본 시기: ${escapeHtml(periodLabel(originalPeriod(editing)))}. 참여 월을 선택해 주세요.</p>` : ''}
        <label class="spec-date-field" for="specDate">참여 연월<input id="specDate" type="month" name="month" value="${escapeHtml(String(draft.date || '').slice(0,7))}" required></label>
        <label for="specKind">구분<select id="specKind" name="kind" required>${editing && !KINDS.includes(editing.kind) ? `<option value="${escapeHtml(editing.kind)}" selected>기존 분류 · ${escapeHtml(editing.kind)}</option>` : ''}${KINDS.map(kind => `<option value="${kind}" ${draft.kind === kind ? 'selected' : ''}>${kind}</option>`).join('')}</select></label>
        <label for="specTitle">행사·심사 이름<input id="specTitle" name="title" maxlength="120" value="${escapeHtml(draft.title)}" placeholder="예: 승급 심사, 태권도 대회" required></label>
        <label for="specResult">결과·급수 <span class="spec-optional">선택</span><input id="specResult" name="result" maxlength="120" value="${escapeHtml(draft.result)}" placeholder="예: 1위, 2품 승급"></label>
        ${editing ? '' : rosterMarkup()}</fieldset>
        <button class="spec-primary" id="specSaveRecord" type="submit" ${state.saving || state.rosterError ? 'disabled' : ''}>${submitLabel()}</button><p data-spec-status class="spec-status ${state.messageError ? 'error' : ''}" role="status" aria-live="polite">${escapeHtml(state.message)}</p>
        <section class="spec-batch-progress" id="specBatchProgress" data-spec-progress aria-labelledby="specProgressHeading" aria-live="polite" aria-relevant="text" hidden></section>
      </form></div>`);
    const root = state.root;
    const shell = root.querySelector('.spec-shell');
    if (shell) shell.dataset.specFocus = state.focusView;
    root.querySelector('[data-spec-focus-open]')?.addEventListener('click', () => {
      // 큰화면에 들어갈 때는 순위표/상세 기록표 배너부터 고르게 한다.
      state.focusView = '';
      if (shell) shell.dataset.specFocus = '';
    });
    root.querySelectorAll('[data-spec-focus-view]').forEach(button => button.addEventListener('click', () => {
      state.focusView = button.dataset.specFocusView || '';
      if (shell) shell.dataset.specFocus = state.focusView;
    }));
    const form = root.querySelector('[data-spec-form]');
    form.addEventListener('submit', saveRecord);
    root.querySelector('[data-spec-year-reload]')?.addEventListener('click', loadData);
    const rememberDraft = event => {
      if (state.saving || !['month', 'kind', 'title', 'result', 'studentName'].includes(event.target.name)) return;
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
    const search = root.querySelector('#specFilterName');
    const category = root.querySelector('#specFilterKind');
    const list = root.querySelector('[data-spec-student-list]');
    root.querySelector('#specRankLimit').addEventListener('change', event => {
      const limit = Number(event.target.value);
      const status = root.querySelector('#specRankSettingStatus');
      if (!validRankMin(limit)) {
        status.textContent = `1~100 사이의 정수를 입력해 주세요. 현재 ${state.rankMin}개 이상을 표시하고 있어요.`;
        event.target.setAttribute('aria-invalid', 'true');
        return;
      }
      event.target.removeAttribute('aria-invalid');
      state.rankMin = limit;
      try { localStorage.setItem(RANK_MIN_KEY, String(limit)); status.textContent = '이 기기에 기준을 저장했어요.'; }
      catch (_) { status.textContent = '이번 화면에만 적용했어요.'; }
      updateRanking(ranking);
    });
    const applyDetailFilters = () => {
      state.filterName = search.value; state.filterKind = category.value;
      resetDetailLimits(); updateDetails(byName); list.scrollTop = 0;
    };
    search.addEventListener('input', applyDetailFilters);
    category.addEventListener('change', applyDetailFilters);
    root.querySelector('[data-spec-ranking-list]').addEventListener('click', event => {
      const name = event.target.closest('[data-spec-rank-name]')?.dataset.specRankName;
      if (!name) return;
      const locate = () => [...list.querySelectorAll('[data-spec-student]')].find(row => row.dataset.specStudent === name);
      let row = locate();
      if (!row) {
        search.value = ''; category.value = ''; state.filterName = ''; state.filterKind = '';
        const index = [...byName.keys()].sort(ko.compare).indexOf(name);
        state.detailNameLimit = Math.max(state.detailNameLimit, index + 1);
        updateDetails(byName);
        row = locate();
      }
      row?.querySelector('h4')?.focus();
    });
    root.querySelector('[data-spec-more-names]').addEventListener('click', () => {
      const firstNew = state.detailNameLimit;
      state.detailNameLimit += NAME_PAGE_SIZE;
      updateDetails(byName);
      list.querySelectorAll('h4')[firstNew]?.focus();
    });
    // A single list handler owns both record actions, with no global selector bindings.
    list.addEventListener('click', async event => {
      const more = event.target.closest('[data-spec-more-stickers]');
      if (more) {
        const name = more.dataset.specMoreStickers;
        const firstNew = state.detailStickerLimits.get(name) || STICKER_PAGE_SIZE;
        state.detailStickerLimits.set(name, firstNew + STICKER_PAGE_SIZE);
        updateDetails(byName);
        const row = [...list.querySelectorAll('[data-spec-student]')].find(item => item.dataset.specStudent === name);
        row?.querySelectorAll('summary')[firstNew]?.focus();
        return;
      }
      const button = event.target.closest('[data-edit], [data-delete]');
      if (!button || button.disabled || state.saving) return;
      const record = state.records.find(item => item.id === (button.dataset.edit || button.dataset.delete));
      if (!record) return;
      if (button.hasAttribute('data-edit')) {
        const card = button.closest('.spec-sticker-card');
        const detail = card?.querySelector('.spec-sticker-detail');
        if (!detail) return;
        detail.innerHTML = inlineEditorMarkup(record);
        detail.querySelector('[name="title"]')?.focus({ preventScroll: true });
        detail.querySelector('[data-inline-cancel]')?.addEventListener('click', () => updateDetails(byName));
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
    list.addEventListener('submit', async event => {
      const form = event.target.closest('[data-inline-edit]');
      if (!form || state.saving) return;
      event.preventDefault();
      if (!form.reportValidity()) return;
      const record = state.records.find(item => item.id === form.dataset.inlineEdit);
      if (!record) return;
      const values = new FormData(form);
      const data = { studentName:record.studentName, date:`${values.get('month')}-01`, kind:String(values.get('kind') || ''), title:String(values.get('title') || '').trim(), result:String(values.get('result') || '').trim(), memo:record.memo || '' };
      if (originalPeriod(record) && data.date !== record.date) data.memo = data.memo.replace(/\[원본시기:([^\]\r\n]{1,80})\]/g, '[수정전원본시기:$1]');
      state.saving = true;
      form.querySelectorAll('button, input, select').forEach(control => { control.disabled = true; });
      try {
        const updated = await request(`/api/spec/records/${encodeURIComponent(record.id)}`, { method:'PUT', body:JSON.stringify(data) });
        if (!state.root || !list.isConnected) return;
        state.records = state.records.map(item => item.id === record.id ? { ...item, ...(updated.record || data), ...data, updatedAt:new Date().toISOString() } : item);
        state.saving = false;
        const refreshed = participationData(); updateRanking(refreshed.ranking); updateDetails(refreshed.byName);
      } catch (error) {
        state.saving = false;
        const status = form.querySelector('.spec-inline-status');
        if (status) status.textContent = error.message || '수정 내용을 저장하지 못했어요.';
        form.querySelectorAll('button, input, select').forEach(control => { control.disabled = false; });
      }
    });
    updateRanking(ranking); updateDetails(byName); updateRoster(); updateProgress();
  };
  const saveRecord = async event => {
    event.preventDefault();
    if (state.saving || state.rosterError) return;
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
      const response = await request('/api/spec/records/batch', {method:'POST', body:JSON.stringify({batchId:state.batchId, year:state.year ?? undefined, records:names.map(studentName => ({...data,studentName}))})});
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
      const [rosterResult, recordsResult] = await Promise.allSettled([request('/api/spec/roster'), request('/api/spec/records')]);
      if (generation !== state.generation) return;
      const unauthorized = [rosterResult, recordsResult].find(result => result.status === 'rejected' && result.reason.status === 401);
      if (unauthorized) throw unauthorized.reason;
      if (recordsResult.status === 'rejected') throw recordsResult.reason;
      const roster = rosterResult.value || {};
      const records = recordsResult.value;
      const nextYear = roster.year ?? records.year ?? null;
      if (state.year != null && nextYear != null && state.year !== nextYear) {
        resetDraft(); state.editing = null; state.batchResults = []; statusMessage('새해 출석부를 불러왔어요. 아이를 다시 선택해 주세요.');
      }
      state.year = nextYear;
      state.names = [...new Set(Array.isArray(roster.names) ? roster.names : [])];
      state.rosterError = rosterResult.reason?.message || (!state.names.length ? '출석부에서 이름을 찾지 못했어요. 월별 탭과 성명 열을 확인해 주세요.' : '');
      state.unavailableYears = Array.isArray(records.unavailableYears) ? records.unavailableYears : [];
      state.records = Array.isArray(records.records) ? records.records : [];
      state.loading = false;
      draw();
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
