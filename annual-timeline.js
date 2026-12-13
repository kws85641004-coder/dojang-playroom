(function () {
  'use strict';

  const STORAGE_KEY = 'ifirst_annual_timeline_v1';
  const SYNCED_KEY = 'ifirst_annual_timeline_synced_v1';
  const TOKEN_KEY = 'dojo-spec-session';
  const CATEGORIES = ['정규 프로그램', '특별 행사', '심사·승급', '대회·시범', '방학 특강'];
  const STATUS_META = {
    done: { label: '완료', cls: 'st-done' },
    active: { label: '진행 중', cls: 'st-active' },
    planned: { label: '예정', cls: 'st-planned' }
  };

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function makeId() {
    return 'tl_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function sanitizeItem(raw) {
    const nowYear = new Date().getFullYear();
    const year = Math.min(2099, Math.max(2020, Number(raw?.year) || nowYear));
    const month = Math.min(12, Math.max(1, Number(raw?.month) || 1));
    const status = ['done', 'active', 'planned'].includes(raw?.status) ? raw.status : 'planned';
    const category = CATEGORIES.includes(raw?.category) ? raw.category : CATEGORIES[0];
    const targetCount = Math.max(0, Math.min(9999, Math.round(Number(raw?.targetCount) || 0)));
    const participants = Array.isArray(raw?.participants)
      ? Array.from(new Set(raw.participants.map(n => String(n || '').trim()).filter(Boolean)))
      : [];
    const actualRaw = Math.max(0, Math.min(9999, Math.round(Number(raw?.actualCount) || 0)));
    const actualCount = participants.length > 0 ? participants.length : actualRaw;
    return {
      id: String(raw?.id || makeId()),
      year,
      month,
      day: String(raw?.day || '').trim().slice(0, 20),
      title: String(raw?.title || '').trim().slice(0, 80),
      category,
      status,
      targetCount,
      actualCount,
      participants,
      memo: String(raw?.memo || '').trim().slice(0, 500),
      updatedAt: String(raw?.updatedAt || '')
    };
  }

  function readLocalItems() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.map(sanitizeItem).filter(x => x.title) : [];
    } catch (_) {
      return [];
    }
  }

  function writeLocalItems(items) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (_) {}
  }

  // Server sync rides the existing coach PIN session (x-spec-session).
  // Without a session the timeline stays device-local; nothing is sent.
  function specToken() {
    try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch (_) { return ''; }
  }

  function readSyncedIds() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SYNCED_KEY) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) { return {}; }
  }

  function writeSyncedIds(map) {
    try { localStorage.setItem(SYNCED_KEY, JSON.stringify(map)); } catch (_) {}
  }

  async function timelineRequest(payload) {
    const token = specToken();
    if (!token) return null;
    const res = await fetch('/api/spec/timeline', {
      method: payload ? 'POST' : 'GET',
      cache: 'no-store',
      headers: { 'X-Spec-Session': token, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
      ...(payload ? { body: JSON.stringify(payload) } : {})
    });
    if (res.status === 401 || res.status === 403) {
      try { if (sessionStorage.getItem(TOKEN_KEY) === token) sessionStorage.removeItem(TOKEN_KEY); } catch (_) {}
      return null;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'timeline_sync_failed');
    return data;
  }



  async function loadRosterNames() {
    const names = new Set();
    // 1) Try server spec/attendance roster if available
    try {
      const token = specToken();
      const res = token
        ? await fetch('/api/spec/roster', { cache: 'no-store', headers: { 'X-Spec-Session': token } })
        : null;
      if (res && res.ok) {
        const data = await res.json();
        const list = Array.isArray(data?.students) ? data.students
          : Array.isArray(data?.roster) ? data.roster
          : Array.isArray(data) ? data : [];
        list.forEach(item => {
          const n = typeof item === 'string' ? item : (item?.name || item?.studentName || '');
          if (String(n).trim()) names.add(String(n).trim());
        });
      }
    } catch (_) {}

    // 2) Fallback: check localStorage attendance / team names
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !/(roster|attendance|student|team)/i.test(k)) continue;
        const v = localStorage.getItem(k);
        if (!v || v.length > 100000) continue;
        if (v.startsWith('[') || v.startsWith('{')) {
          try {
            const obj = JSON.parse(v);
            const arr = Array.isArray(obj) ? obj : (Array.isArray(obj?.students) ? obj.students : Array.isArray(obj?.names) ? obj.names : []);
            arr.forEach(entry => {
              const n = typeof entry === 'string' ? entry : entry?.name;
              if (n && String(n).trim().length <= 16) names.add(String(n).trim());
            });
          } catch (_) {}
        }
      }
    } catch (_) {}

    return Array.from(names).sort((a, b) => a.localeCompare(b, 'ko'));
  }

  function mount(host) {
    if (!host) return () => {};
    const now = new Date();
    let disposed = false;
    let selectedYear = now.getFullYear();
    let viewMode = 'timeline'; // 'timeline' | 'review'
    let statusFilter = 'all';
    let categoryFilter = 'all';
    let items = readLocalItems();
    let rosterNames = [];
    let syncText = specToken() ? '서버 동기화 확인 중…' : '기기 자동 저장 (코치 PIN 로그인 시 서버 동기화)';
    let modalState = null; // null | { mode: 'create'|'edit', draft: {...}, rosterQuery: '' }

    function clockText() {
      const t = new Date();
      return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    }

    async function pushItem(item) {
      const data = await timelineRequest({ action: 'upsert', item });
      if (!data) return false;
      const synced = readSyncedIds();
      synced[item.id] = data.item?.updatedAt || '';
      writeSyncedIds(synced);
      const local = items.find(x => x.id === item.id);
      if (local && data.item?.updatedAt) { local.updatedAt = data.item.updatedAt; writeLocalItems(items); }
      return true;
    }

    async function pushDelete(item) {
      const data = await timelineRequest({ action: 'delete', id: item.id, year: item.year });
      if (!data) return false;
      const synced = readSyncedIds();
      delete synced[item.id];
      writeSyncedIds(synced);
      return true;
    }

    // Local save always happens first; server sync is best-effort on top and
    // never blocks or rolls back the device copy.
    function syncSave(changed, removed) {
      writeLocalItems(items);
      if (!specToken()) {
        syncText = `기기 저장 완료 (${clockText()}) · 코치 PIN 로그인 시 서버 동기화`;
        renderSyncLabel();
        return;
      }
      syncText = '서버 동기화 중…';
      renderSyncLabel();
      (async () => {
        try {
          if (removed) await pushDelete(removed);
          if (changed) {
            for (const item of [].concat(changed)) await pushItem(item);
          }
          if (!disposed) { syncText = `서버 동기화 완료 (${clockText()})`; renderSyncLabel(); }
        } catch (_) {
          if (!disposed) { syncText = `기기 저장 완료 (${clockText()}) · 서버 동기화 실패, 다음 접속 때 재시도`; renderSyncLabel(); }
        }
      })();
    }

    async function pullFromServer() {
      if (!specToken()) return;
      try {
        const data = await timelineRequest(null);
        if (!data || disposed) {
          if (!disposed && !specToken()) { syncText = '기기 자동 저장 (코치 PIN 로그인 시 서버 동기화)'; renderSyncLabel(); }
          return;
        }
        const serverItems = (Array.isArray(data.items) ? data.items : []).map(sanitizeItem).filter(x => x.title);
        const synced = readSyncedIds();
        const serverById = new Map(serverItems.map(x => [x.id, x]));
        const merged = new Map(serverById);
        const toPush = [];
        for (const local of items) {
          const server = serverById.get(local.id);
          if (!server) {
            // Known-synced but absent on the server means it was deleted on
            // another device; never-synced means it was created offline here.
            if (!(local.id in synced)) { merged.set(local.id, local); toPush.push(local); }
          } else if (String(local.updatedAt) > String(server.updatedAt) && synced[local.id] !== local.updatedAt) {
            merged.set(local.id, local);
            toPush.push(local);
          }
        }
        items = Array.from(merged.values());
        writeLocalItems(items);
        const nextSynced = {};
        for (const item of serverItems) nextSynced[item.id] = item.updatedAt || '';
        writeSyncedIds(nextSynced);
        if (!modalState) render();
        for (const item of toPush) await pushItem(item);
        if (!disposed) { syncText = `서버 동기화 완료 (${clockText()})`; renderSyncLabel(); }
      } catch (_) {
        if (!disposed) { syncText = '기기 자동 저장 · 서버 동기화 실패'; renderSyncLabel(); }
      }
    }

    function renderSyncLabel() {
      const el = host.querySelector('[data-at-sync]');
      if (el) el.textContent = syncText;
    }

    function yearItems() {
      return items
        .filter(it => it.year === selectedYear)
        .sort((a, b) => a.month - b.month || a.day.localeCompare(b.day, 'ko') || a.title.localeCompare(b.title, 'ko'));
    }

    function filteredItems() {
      return yearItems().filter(it => {
        if (statusFilter !== 'all' && it.status !== statusFilter) return false;
        if (categoryFilter !== 'all' && it.category !== categoryFilter) return false;
        return true;
      });
    }

    function openModal(itemOrMonth) {
      if (typeof itemOrMonth === 'number') {
        modalState = {
          mode: 'create',
          rosterQuery: '',
          draft: sanitizeItem({
            id: makeId(),
            year: selectedYear,
            month: itemOrMonth,
            status: (selectedYear < now.getFullYear() || (selectedYear === now.getFullYear() && itemOrMonth < now.getMonth() + 1)) ? 'done' : 'planned',
            category: '정규 프로그램',
            title: '',
            day: '',
            targetCount: 0,
            actualCount: 0,
            participants: [],
            memo: ''
          })
        };
      } else {
        modalState = {
          mode: 'edit',
          rosterQuery: '',
          draft: sanitizeItem({ ...itemOrMonth, participants: [...(itemOrMonth.participants || [])] })
        };
      }
      render();
    }

    function closeModal() {
      modalState = null;
      render();
    }

    function renderSummary(list) {
      const doneCount = list.filter(x => x.status === 'done').length;
      const planCount = list.filter(x => x.status === 'planned' || x.status === 'active').length;
      const totalPeople = list.reduce((sum, x) => sum + (x.actualCount || 0), 0);
      const withTarget = list.filter(x => x.targetCount > 0);
      const avgRate = withTarget.length
        ? Math.round(withTarget.reduce((s, x) => s + Math.min(100, (x.actualCount / x.targetCount) * 100), 0) / withTarget.length)
        : 0;

      return `
        <div class="at-summary">
          <div class="at-kpi is-done"><span>완료 프로그램</span><strong>${doneCount}건</strong></div>
          <div class="at-kpi is-plan"><span>진행·예정</span><strong>${planCount}건</strong></div>
          <div class="at-kpi is-people"><span>누적 참여 인원</span><strong>${totalPeople.toLocaleString()}명</strong></div>
          <div class="at-kpi is-rate"><span>평균 참여율</span><strong>${withTarget.length ? avgRate + '%' : '—'}</strong></div>
        </div>`;
    }

    function renderTimelineGrid(list) {
      const currentMonth = selectedYear === now.getFullYear() ? (now.getMonth() + 1) : -1;
      const monthsHtml = Array.from({ length: 12 }, (_, idx) => {
        const m = idx + 1;
        const mItems = list.filter(x => x.month === m);
        const cards = mItems.length
          ? mItems.map(it => {
              const st = STATUS_META[it.status] || STATUS_META.planned;
              const rate = it.targetCount > 0 ? Math.round((it.actualCount / it.targetCount) * 100) : null;
              const peopleText = it.actualCount > 0 || it.targetCount > 0
                ? (it.targetCount > 0 ? `👥 ${it.actualCount}/${it.targetCount}명 (${rate}%)` : `👥 ${it.actualCount}명`)
                : '';
              const checkTag = it.participants.length > 0 ? ` · 명단 ${it.participants.length}명` : '';
              return `
                <article class="at-item" data-status="${esc(it.status)}" data-edit-id="${esc(it.id)}" tabindex="0" role="button">
                  <div class="at-item-top">
                    <div class="at-badges">
                      <span class="at-badge ${st.cls}">${st.label}</span>
                      <span class="at-badge cat">${esc(it.category)}</span>
                    </div>
                    ${it.day ? `<span class="at-item-date">${esc(it.day)}</span>` : ''}
                  </div>
                  <div class="at-item-title">${esc(it.title)}</div>
                  ${peopleText ? `<div class="at-item-meta"><span>${esc(peopleText + checkTag)}</span></div>` : ''}
                  ${it.memo ? `<div class="at-item-memo">${esc(it.memo)}</div>` : ''}
                </article>`;
            }).join('')
          : `<div class="at-empty-month">등록된 일정 없음</div>`;

        return `
          <section class="at-month${m === currentMonth ? ' is-current-month' : ''}">
            <div class="at-month-head">
              <h3>${m}월${m === currentMonth ? '<span class="at-now-tag">이번 달</span>' : ''}</h3>
              <button type="button" class="at-month-add" data-add-month="${m}">+ 추가</button>
            </div>
            ${cards}
          </section>`;
      }).join('');

      return `<div class="at-grid">${monthsHtml}</div>`;
    }

    function renderReview(list) {
      const doneList = list.filter(x => x.status === 'done');
      const totalPeople = doneList.reduce((s, x) => s + (x.actualCount || 0), 0);
      const rows = list.length
        ? list.map(it => {
            const st = STATUS_META[it.status] || STATUS_META.planned;
            const rate = it.targetCount > 0 ? ` (${Math.round((it.actualCount / it.targetCount) * 100)}%)` : '';
            const people = it.actualCount > 0 || it.targetCount > 0
              ? `${it.actualCount}${it.targetCount > 0 ? '/' + it.targetCount : ''}명${rate}`
              : '인원 미입력';
            const namesLine = it.participants.length
              ? `참여자: ${it.participants.slice(0, 12).join(', ')}${it.participants.length > 12 ? ` 외 ${it.participants.length - 12}명` : ''}`
              : '';
            return `
              <div class="at-review-row" data-edit-id="${esc(it.id)}" style="cursor:pointer;">
                <div class="at-review-month">${it.month}월</div>
                <div class="at-review-body">
                  <strong><span class="at-badge ${st.cls}" style="margin-right:6px;">${st.label}</span>${esc(it.title)} <span class="at-badge cat">${esc(it.category)}</span></strong>
                  <p>${esc(it.memo || namesLine || '메모 없음')}</p>
                </div>
                <div class="at-review-count">${esc(people)}</div>
              </div>`;
          }).join('')
        : `<div class="at-empty-month" style="padding:40px 0;">${selectedYear}년에 등록된 프로그램·행사가 없습니다. 상단의 '+ 일정 추가' 버튼으로 기록해 보세요.</div>`;

      return `
        <div class="at-review">
          <div class="at-review-head">
            <div>
              <h3>🏆 ${selectedYear}년 한 해 돌아보기</h3>
              <p>완료 ${doneList.length}건 · 전체 ${list.length}건 · 완료 행사 누적 참여 ${totalPeople.toLocaleString()}명</p>
            </div>
            <div class="at-header-actions">
              <button type="button" class="at-btn" data-at-print>🖨️ 인쇄 / PDF</button>
              <button type="button" class="at-btn" data-at-export>💾 백업 저장</button>
              <button type="button" class="at-btn" data-at-import>📂 불러오기</button>
            </div>
          </div>
          <div class="at-review-list">${rows}</div>
        </div>`;
    }

    function renderModal() {
      if (!modalState) return '';
      const d = modalState.draft;
      const q = modalState.rosterQuery.trim().toLowerCase();
      const allKnownNames = Array.from(new Set([...rosterNames, ...(d.participants || [])])).sort((a, b) => a.localeCompare(b, 'ko'));
      const filteredNames = q ? allKnownNames.filter(n => n.toLowerCase().includes(q)) : allKnownNames;

      const rosterHtml = filteredNames.length
        ? filteredNames.map(name => {
            const checked = d.participants.includes(name);
            return `<button type="button" class="at-student-chip" data-toggle-student="${esc(name)}" aria-pressed="${checked}">${checked ? '✓ ' : ''}${esc(name)}</button>`;
          }).join('')
        : `<span style="font-size:13px;color:#8e96a8;">불러온 출석 명단이 없거나 검색 결과가 없습니다. 아래 칸에 이름을 직접 추가하거나 숫자만 입력해도 됩니다.</span>`;

      return `
        <div class="at-modal-backdrop" data-modal-backdrop>
          <div class="at-modal" role="dialog" aria-modal="true" aria-label="프로그램·행사 편집">
            <div class="at-modal-head">
              <h3>${modalState.mode === 'create' ? '월별 프로그램 · 행사 추가' : '프로그램 · 행사 수정'}</h3>
              <button type="button" class="at-btn" data-modal-close>닫기</button>
            </div>
            <div class="at-form-grid">
              <div class="at-field full">
                <label for="atTitle">프로그램 / 행사 이름 *</label>
                <input id="atTitle" type="text" value="${esc(d.title)}" placeholder="예: 어린이날 도장 운동회, 3월 공개심사, 줄넘기 특강" />
              </div>
              <div class="at-field">
                <label for="atYear">연도</label>
                <input id="atYear" type="number" min="2020" max="2099" value="${d.year}" />
              </div>
              <div class="at-field">
                <label for="atMonth">월</label>
                <select id="atMonth">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${d.month === i + 1 ? 'selected' : ''}>${i + 1}월</option>`).join('')}</select>
              </div>
              <div class="at-field">
                <label for="atCategory">분류</label>
                <select id="atCategory">${CATEGORIES.map(c => `<option value="${esc(c)}" ${d.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
              </div>
              <div class="at-field">
                <label for="atStatus">진행 상태</label>
                <select id="atStatus">
                  <option value="done" ${d.status === 'done' ? 'selected' : ''}>완료 (진행함)</option>
                  <option value="active" ${d.status === 'active' ? 'selected' : ''}>진행 중</option>
                  <option value="planned" ${d.status === 'planned' ? 'selected' : ''}>예정 (앞으로 할 일정)</option>
                </select>
              </div>
              <div class="at-field">
                <label for="atDay">날짜 · 주차 (선택)</label>
                <input id="atDay" type="text" value="${esc(d.day)}" placeholder="예: 15일, 둘째 주 토요일" />
              </div>
              <div class="at-field">
                <label for="atTarget">목표 인원 (명)</label>
                <input id="atTarget" type="number" min="0" max="9999" value="${d.targetCount}" />
              </div>
              <div class="at-field full">
                <label for="atActual">실제 참여 인원 (명) ${d.participants.length > 0 ? '— 명단 체크 인원으로 자동 반영됨' : '— 직접 입력 또는 아래 명단 체크'}</label>
                <input id="atActual" type="number" min="0" max="9999" value="${d.participants.length > 0 ? d.participants.length : d.actualCount}" ${d.participants.length > 0 ? 'readonly' : ''} />
              </div>
              <div class="at-field full">
                <label>출석 명단 연동 참여 체크 (선택 · 현재 ${d.participants.length}명 체크됨)</label>
                <div class="at-roster-box">
                  <div class="at-roster-top">
                    <input type="text" id="atRosterSearch" value="${esc(modalState.rosterQuery)}" placeholder="관원 이름 검색..." />
                    <input type="text" id="atQuickName" placeholder="이름 직접 추가 후 Enter" style="max-width:190px;" />
                    ${d.participants.length ? `<button type="button" class="at-btn" style="height:34px;font-size:12px;" data-clear-students>체크 초기화</button>` : ''}
                  </div>
                  <div class="at-roster-list">${rosterHtml}</div>
                </div>
              </div>
              <div class="at-field full">
                <label for="atMemo">회고 · 메모 (잘된 점, 준비물, 내년 개선점)</label>
                <textarea id="atMemo" placeholder="행사를 돌아보며 기억할 내용을 남겨두세요.">${esc(d.memo)}</textarea>
              </div>
            </div>
            <div class="at-modal-foot">
              <div>
                ${modalState.mode === 'edit' ? `<button type="button" class="at-btn at-btn-danger" data-modal-delete>삭제</button>` : ''}
              </div>
              <div class="at-header-actions">
                <button type="button" class="at-btn" data-modal-close>취소</button>
                <button type="button" class="at-btn at-primary" data-modal-save>저장</button>
              </div>
            </div>
          </div>
        </div>`;
    }

    function captureDraftFromDom() {
      if (!modalState) return;
      const d = modalState.draft;
      const val = id => host.querySelector('#' + id)?.value;
      if (val('atTitle') !== undefined) d.title = val('atTitle');
      if (val('atYear') !== undefined) d.year = Number(val('atYear')) || selectedYear;
      if (val('atMonth') !== undefined) d.month = Number(val('atMonth')) || 1;
      if (val('atCategory') !== undefined) d.category = val('atCategory');
      if (val('atStatus') !== undefined) d.status = val('atStatus');
      if (val('atDay') !== undefined) d.day = val('atDay');
      if (val('atTarget') !== undefined) d.targetCount = Math.max(0, Number(val('atTarget')) || 0);
      if (d.participants.length === 0 && val('atActual') !== undefined) {
        d.actualCount = Math.max(0, Number(val('atActual')) || 0);
      } else {
        d.actualCount = d.participants.length;
      }
      if (val('atMemo') !== undefined) d.memo = val('atMemo');
    }

    function render() {
      if (disposed) return;
      const allForYear = yearItems();
      const shown = filteredItems();

      host.innerHTML = `
        <section class="at-root" aria-label="연간 월별 프로그램·행사 타임라인">
          <header class="at-header">
            <div class="at-title-group">
              <h2>연간 타임라인</h2>
              <div class="at-year-nav">
                <button type="button" data-year-delta="-1" aria-label="이전 연도">◀</button>
                <strong>${selectedYear}년</strong>
                <button type="button" data-year-delta="1" aria-label="다음 연도">▶</button>
              </div>
            </div>
            <div class="at-header-actions">
              <button type="button" class="at-btn${viewMode === 'timeline' ? ' is-active' : ''}" data-view="timeline">📅 월별 타임라인</button>
              <button type="button" class="at-btn${viewMode === 'review' ? ' is-active' : ''}" data-view="review">✨ 한 해 돌아보기</button>
              <button type="button" class="at-btn at-primary" data-add-month="${now.getMonth() + 1}">+ 일정 추가</button>
            </div>
          </header>

          ${renderSummary(allForYear)}

          <div class="at-filters">
            <div class="at-chip-group" role="group" aria-label="상태 필터">
              ${[['all', '전체'], ['done', '완료'], ['active', '진행 중'], ['planned', '예정']].map(([k, label]) =>
                `<button type="button" class="at-chip" data-status-filter="${k}" aria-pressed="${statusFilter === k}">${label}</button>`
              ).join('')}
            </div>
            <div class="at-chip-group" role="group" aria-label="분류 필터">
              <button type="button" class="at-chip" data-cat-filter="all" aria-pressed="${categoryFilter === 'all'}">전체 분류</button>
              ${CATEGORIES.map(c =>
                `<button type="button" class="at-chip" data-cat-filter="${esc(c)}" aria-pressed="${categoryFilter === c}">${esc(c)}</button>`
              ).join('')}
            </div>
            <span class="at-sync-badge" data-at-sync>${esc(syncText)}</span>
          </div>

          ${viewMode === 'timeline' ? renderTimelineGrid(shown) : renderReview(shown)}
          ${renderModal()}
          <input type="file" accept="application/json" hidden data-at-import-file />
        </section>`;
    }

    function onClick(event) {
      const target = event.target.closest('button, [data-edit-id], [data-modal-backdrop]');
      if (!target) return;

      if (target.hasAttribute('data-modal-backdrop') && event.target === target) {
        closeModal();
        return;
      }
      if (target.hasAttribute('data-year-delta')) {
        selectedYear += Number(target.dataset.yearDelta);
        render();
        return;
      }
      if (target.hasAttribute('data-view')) {
        viewMode = target.dataset.view;
        render();
        return;
      }
      if (target.hasAttribute('data-status-filter')) {
        statusFilter = target.dataset.statusFilter;
        render();
        return;
      }
      if (target.hasAttribute('data-cat-filter')) {
        categoryFilter = target.dataset.catFilter;
        render();
        return;
      }
      if (target.hasAttribute('data-add-month')) {
        openModal(Number(target.dataset.addMonth) || 1);
        return;
      }
      if (target.hasAttribute('data-edit-id')) {
        const found = items.find(x => x.id === target.dataset.editId);
        if (found) openModal(found);
        return;
      }
      if (target.hasAttribute('data-modal-close')) {
        closeModal();
        return;
      }
      if (target.hasAttribute('data-toggle-student') && modalState) {
        captureDraftFromDom();
        const name = target.dataset.toggleStudent;
        const idx = modalState.draft.participants.indexOf(name);
        if (idx >= 0) modalState.draft.participants.splice(idx, 1);
        else modalState.draft.participants.push(name);
        modalState.draft.actualCount = modalState.draft.participants.length;
        render();
        return;
      }
      if (target.hasAttribute('data-clear-students') && modalState) {
        captureDraftFromDom();
        modalState.draft.participants = [];
        modalState.draft.actualCount = 0;
        render();
        return;
      }
      if (target.hasAttribute('data-modal-save') && modalState) {
        captureDraftFromDom();
        const saved = sanitizeItem(modalState.draft);
        if (!saved.title) {
          host.querySelector('#atTitle')?.focus();
          return;
        }
        saved.updatedAt = new Date().toISOString();
        const existingIdx = items.findIndex(x => x.id === saved.id);
        const previous = existingIdx >= 0 ? items[existingIdx] : null;
        if (existingIdx >= 0) items[existingIdx] = saved;
        else items.push(saved);
        selectedYear = saved.year;
        modalState = null;
        render();
        // A year change moves the row between per-year spreadsheets.
        syncSave(saved, previous && previous.year !== saved.year ? previous : null);
        return;
      }
      if (target.hasAttribute('data-modal-delete') && modalState) {
        const removed = items.find(x => x.id === modalState.draft.id) || modalState.draft;
        items = items.filter(x => x.id !== modalState.draft.id);
        modalState = null;
        render();
        syncSave(null, removed);
        return;
      }
      if (target.hasAttribute('data-at-print')) {
        window.print();
        return;
      }
      if (target.hasAttribute('data-at-export')) {
        const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), items }, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `ifirst-timeline-${selectedYear}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        return;
      }
      if (target.hasAttribute('data-at-import')) {
        host.querySelector('[data-at-import-file]')?.click();
      }
    }

    function onInput(event) {
      if (event.target.id === 'atRosterSearch' && modalState) {
        captureDraftFromDom();
        modalState.rosterQuery = event.target.value;
        const pos = event.target.selectionStart;
        render();
        const searchEl = host.querySelector('#atRosterSearch');
        if (searchEl) {
          searchEl.focus();
          if (typeof pos === 'number') searchEl.setSelectionRange(pos, pos);
        }
      }
    }

    function onKeyDown(event) {
      if (event.target.id === 'atQuickName' && event.key === 'Enter' && modalState) {
        event.preventDefault();
        const name = event.target.value.trim();
        if (!name) return;
        captureDraftFromDom();
        if (!modalState.draft.participants.includes(name)) modalState.draft.participants.push(name);
        if (!rosterNames.includes(name)) rosterNames.push(name);
        modalState.draft.actualCount = modalState.draft.participants.length;
        render();
        host.querySelector('#atQuickName')?.focus();
      }
    }

    function onChange(event) {
      if (!event.target.hasAttribute('data-at-import-file')) return;
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.items) ? parsed.items : []);
          if (!arr.length) return;
          const map = new Map(items.map(x => [x.id, x]));
          const imported = arr.map(sanitizeItem).filter(x => x.title)
            .map(x => ({ ...x, updatedAt: new Date().toISOString() }));
          imported.forEach(x => map.set(x.id, x));
          items = Array.from(map.values());
          render();
          syncSave(imported);
        } catch (_) {}
      };
      reader.readAsText(file, 'utf-8');
    }

    host.addEventListener('click', onClick);
    host.addEventListener('input', onInput);
    host.addEventListener('keydown', onKeyDown);
    host.addEventListener('change', onChange);

    render();

    pullFromServer();

    // Load student roster names for optional attendance checklist
    loadRosterNames().then(names => {
      if (disposed) return;
      rosterNames = names;
      render();
    });

    return function cleanup() {
      disposed = true;
      host.removeEventListener('click', onClick);
      host.removeEventListener('input', onInput);
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('change', onChange);
    };
  }

  window.DojangAnnualTimeline = { mount };
})();
