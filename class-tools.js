const classTools = {
  tab: 'teams',
  auth: {
    token: sessionStorage.getItem('dojo-spec-session') || ''
  },
  attendance: {
    loaded: false,
    loading: false,
    requestId: 0,
    error: '',
    date: todayIsoDate(),
    names: [],
    records: {},
    selectedMark: '2'
  },
  faceQueue: {
    loaded: false,
    loading: false,
    error: '',
    entries: [],
    selectedIds: new Set()
  },
  teams: {
    sourceFilter: '',
    mode: 'name',
    count: 2,
    drawn: '',
    groups: [],
    removePicked: false,
    text: Array.from({ length: 8 }, (_, i) => `친구 ${i + 1}`).join('\n')
  }
};

const ATT_MODES = [
  { mark: '2', label: '2시부', color: '#38bdf8', bg: 'rgba(56,189,248,0.2)' },
  { mark: '3', label: '3시부', color: '#60a5fa', bg: 'rgba(96,165,250,0.2)' },
  { mark: '4', label: '4시부', color: '#a78bfa', bg: 'rgba(167,139,250,0.2)' },
  { mark: '5', label: '5시부', color: '#34d399', bg: 'rgba(52,211,153,0.2)' },
  { mark: '휴', label: '휴원', color: '#fb7185', bg: 'rgba(251,113,133,0.2)' }
];

function todayIsoDate() {
  // Both coach attendance and the entry kiosk use the dojang's Korea date.
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function safeText(v) {
  if (typeof esc === 'function') return esc(String(v ?? ''));
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setSpecToken(token) {
  classTools.auth.token = token || '';
  if (token) sessionStorage.setItem('dojo-spec-session', token);
  else sessionStorage.removeItem('dojo-spec-session');
}

async function specFetch(path, options = {}) {
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(classTools.auth.token ? { 'x-spec-session': classTools.auth.token } : {}),
    ...(options.headers || {})
  };
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    setSpecToken('');
    const err = new Error('unauthorized');
    err.code = 401;
    throw err;
  }
  if (!res.ok) {
    throw new Error(data.error || `요청 실패 (${res.status})`);
  }
  return data;
}

function renderPinGate(el, title, subtitle, onUnlocked) {
  el.innerHTML = `
    <div class="tool-heading">
      <div>
        <small style="color:#38bdf8;">코치 인증</small>
        <h2>${safeText(title)}</h2>
        <p>${safeText(subtitle)}</p>
      </div>
    </div>
    <div style="max-width:480px;margin:0 auto;padding:22px;border-radius:20px;background:#202032;border:1px solid #35394a;text-align:center;">
      <div style="font-size:22px;font-weight:800;color:#fff;">코치 비밀번호(PIN)를 입력해 주세요</div>
      <div style="display:flex;gap:10px;justify-content:center;margin:16px 0;">
        <input id="coachPinInput" type="password" inputmode="numeric" placeholder="PIN 입력" style="width:200px;padding:12px;border-radius:12px;border:1px solid #454858;background:#10141c;color:#fff;text-align:center;font-size:22px;letter-spacing:4px;" />
        <button id="coachPinSubmit" style="padding:12px 20px;border-radius:12px;border:none;background:#fde047;color:#0f172a;font-size:18px;font-weight:800;cursor:pointer;">열기</button>
      </div>
      <div id="coachPinError" style="min-height:24px;color:#fb7185;font-weight:700;"></div>
    </div>
  `;
  const submit = async () => {
    const pin = ($('#coachPinInput')?.value || '').trim();
    const errEl = $('#coachPinError');
    if (!pin) {
      if (errEl) errEl.textContent = 'PIN을 입력해 주세요.';
      return;
    }
    try {
      const res = await fetch('/api/spec/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        if (errEl) {
          errEl.textContent = data.error === 'too_many_attempts'
            ? '입력을 여러 번 틀렸어요. 잠시 후 다시 시도해 주세요.'
            : '비밀번호가 맞지 않아요.';
        }
        return;
      }
      setSpecToken(data.token);
      playGameSound?.('choose');
      onUnlocked();
    } catch {
      if (errEl) errEl.textContent = '서버와 연결하지 못했어요.';
    }
  };
  $('#coachPinSubmit').onclick = submit;
  $('#coachPinInput').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  setTimeout(() => $('#coachPinInput')?.focus(), 0);
}

async function ensureAttendanceData(dateStr = classTools.attendance.date, force = false) {
  const dateChanged = classTools.attendance.date !== dateStr;
  classTools.attendance.date = dateStr;
  if (classTools.attendance.loading && !force && !dateChanged) return false;
  if (classTools.attendance.loaded && !dateChanged && !force) return;
  const requestId = ++classTools.attendance.requestId;
  classTools.attendance.loading = true;
  try {
    const [rosterRes, attRes] = await Promise.all([
      specFetch(`/api/spec/roster?date=${encodeURIComponent(dateStr)}`),
      specFetch(`/api/spec/attendance?date=${encodeURIComponent(dateStr)}`)
    ]);
    if (requestId !== classTools.attendance.requestId || dateStr !== classTools.attendance.date) return false;
    const names = Array.isArray(rosterRes.names) ? rosterRes.names : [];
    const attMap = attRes.attendance || {};
    const records = {};
    names.forEach(n => { records[n] = String(attMap[n] ?? '').trim(); });
    classTools.attendance.names = names;
    classTools.attendance.records = records;
    classTools.attendance.loaded = true;
    classTools.attendance.error = '';
    return true;
  } catch (error) {
    if (requestId !== classTools.attendance.requestId || dateStr !== classTools.attendance.date) return false;
    classTools.attendance.error = error.message || '출석부를 불러오지 못했어요.';
    throw error;
  } finally {
    if (requestId === classTools.attendance.requestId) classTools.attendance.loading = false;
  }
}

async function ensureFaceQueueData(force = false) {
  const s = classTools;
  if (s.faceQueue.loading || (s.faceQueue.loaded && !force)) return;
  s.faceQueue.loading = true;
  s.faceQueue.error = '';
  try {
    const result = await specFetch(`/api/spec/face-queue?date=${encodeURIComponent(s.attendance.date)}`);
    s.faceQueue.entries = Array.isArray(result.entries) ? result.entries : [];
    const validIds = new Set(s.faceQueue.entries.filter(entry => entry.status === 'waiting').map(entry => entry.id));
    s.faceQueue.selectedIds = new Set([...s.faceQueue.selectedIds].filter(id => validIds.has(id)));
    s.faceQueue.loaded = true;
  } catch (error) {
    s.faceQueue.error = error.message || '얼굴 출석 대기 명단을 불러오지 못했어요.';
    throw error;
  } finally {
    s.faceQueue.loading = false;
  }
}

function getAttendanceVisual(mark) {
  const m = String(mark || '').trim();
  const found = ATT_MODES.find(x => x.mark === m);
  if (found) {
    return {
      text: found.mark === '휴' ? '⏸ 휴원' : `✅ ${found.label}`,
      border: found.color,
      bg: found.bg,
      labelColor: found.color
    };
  }
  if (m) {
    return { text: `✅ ${m}`, border: '#38bdf8', bg: 'rgba(56,189,248,0.18)', labelColor: '#38bdf8' };
  }
  return { text: '○ 대기', border: '#454858', bg: '#202032', labelColor: '#a5abbc' };
}

function renderClassTools() {
  const r = $('#activityRoot');
  if (!r) return;
  window.SpecRecords?.close?.();
  const equipment = classTools.tab === 'teams';
  if (!['teams', 'attendance', 'facequeue', 'spec'].includes(classTools.tab)) classTools.tab = 'attendance';
  // The teams implementation is shared, but it never appears in operations.
  // Week lessons keep their day navigation in the outer app shell.
  const navigation = state.navigationContext === 'classroom' ? '' : equipment
    ? window.referenceToolNavHtml?.('random') || ''
    : window.operationsNavHtml?.(classTools.tab) || '';
  r.innerHTML = `
    ${navigation}
    <section id="toolContent" class="class-tool-content"></section>
  `;
  window.bindReferenceToolNav?.(r);
  window.bindOperationsNav?.(r);
  drawClassToolContent();
}

function drawClassToolContent() {
  const el = $('#toolContent');
  if (!el) return;
  const s = classTools;
  el.dataset.tool = s.tab;

  switch (s.tab) {
    case 'attendance': {
      if (!s.auth.token) {
        renderPinGate(el, '도장 출석 체크', '구글 시트 출석부를 불러오려면 코치 PIN을 입력해 주세요.', () => drawClassToolContent());
        return;
      }

      const paintAttendance = () => {
        const names = s.attendance.names;
        const presentCount = names.filter(n => {
          const v = String(s.attendance.records[n] || '').trim();
          return Boolean(v && v !== '휴');
        }).length;

        el.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
            <div>
              <small style="color:#38bdf8;font-weight:800;">출석 관리</small>
              <h2 style="margin:2px 0;font-size:28px;">도장 출석 체크</h2>
              <p style="margin:0;color:#a5abbc;font-size:16px;">위에서 타임을 고른 뒤 학생 이름을 누르면 시트에 바로 기록됩니다.</p>
            </div>
            <b id="attCountBadge" style="padding:10px 16px;border-radius:14px;background:#202032;border:1px solid #38bdf8;color:#38bdf8;font-size:20px;">출석 ${presentCount}/${names.length}명</b>
          </div>

          <!-- 타임 선택 바 (2시부 · 3시부 · 4시부 · 5시부 · 휴원) -->
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;padding:12px;border-radius:16px;background:#202032;border:1px solid #35394a;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <span style="font-size:16px;font-weight:800;color:#a5abbc;margin-right:4px;">기록할 타임:</span>
              ${ATT_MODES.map(m => {
                const active = s.attendance.selectedMark === m.mark;
                return `
                  <button type="button" data-att-mode="${safeText(m.mark)}" style="padding:9px 15px;border-radius:12px;border:2px solid ${active ? m.color : '#454858'};background:${active ? m.color : '#10141c'};color:${active ? '#0f172a' : '#f8fafc'};font-size:16px;font-weight:800;cursor:pointer;">
                    ${safeText(m.label)}
                  </button>
                `;
              }).join('')}
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <input type="date" id="attDateInput" value="${safeText(s.attendance.date)}" style="font-size:16px;padding:8px 12px;" />
              <button type="button" id="attRefreshBtn" style="padding:9px 14px;border-radius:12px;border:1px solid #454858;background:#10141c;color:#fff;font-size:16px;font-weight:800;cursor:pointer;">새로고침</button>
              <button type="button" id="attLockBtn" style="padding:9px 14px;border-radius:12px;border:1px solid #454858;background:#10141c;color:#fff;font-size:16px;font-weight:800;cursor:pointer;">잠금</button>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:10px;">
            ${names.map(name => {
              const mark = String(s.attendance.records[name] || '').trim();
              const vis = getAttendanceVisual(mark);
              return `
                <button type="button" data-att-name="${safeText(name)}" style="min-height:78px;padding:12px;border-radius:15px;border:1.5px solid ${vis.border};background:${vis.bg};color:#fff;cursor:pointer;display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;transition:border-color 0.12s,background 0.12s;">
                  <span class="att-status-text" style="font-size:16px;color:${vis.labelColor};font-weight:800;">${vis.text}</span>
                  <b style="font-size:18px;">${safeText(name)}</b>
                </button>
              `;
            }).join('')}
          </div>
        `;

        el.querySelectorAll('[data-att-mode]').forEach(btn => {
          btn.onclick = () => {
            s.attendance.selectedMark = btn.dataset.attMode;
            paintAttendance();
          };
        });

        $('#attDateInput').onchange = (e) => {
          s.attendance.date = e.target.value || todayIsoDate();
          s.attendance.loaded = false;
          drawClassToolContent();
        };
        $('#attRefreshBtn').onclick = () => {
          s.attendance.loaded = false;
          drawClassToolContent();
        };
        $('#attLockBtn').onclick = () => {
          setSpecToken('');
          s.attendance.loaded = false;
          drawClassToolContent();
        };

        el.querySelectorAll('[data-att-name]').forEach(btn => {
          btn.onclick = async () => {
            const name = btn.dataset.attName;
            const savedDate = s.attendance.date;
            const prevMark = String(s.attendance.records[name] || '').trim();
            const nextMark = prevMark === s.attendance.selectedMark ? '' : s.attendance.selectedMark;

            // 1) 화면 색상과 문구를 즉시 반영 (버벅거림 제거)
            s.attendance.records[name] = nextMark;
            const vis = getAttendanceVisual(nextMark);
            btn.style.borderColor = vis.border;
            btn.style.background = vis.bg;
            const stEl = btn.querySelector('.att-status-text');
            if (stEl) {
              stEl.textContent = vis.text;
              stEl.style.color = vis.labelColor;
            }
            const cnt = names.filter(n => {
              const v = String(s.attendance.records[n] || '').trim();
              return Boolean(v && v !== '휴');
            }).length;
            const badge = $('#attCountBadge');
            if (badge) badge.textContent = `출석 ${cnt}/${names.length}명`;
            playGameSound?.('choose');

            // 2) 백그라운드로 구글 시트에 저장
            try {
              await specFetch('/api/spec/attendance', {
                method: 'POST',
                body: JSON.stringify({ date: savedDate, studentName: name, mark: nextMark })
              });
            } catch (err) {
              // 저장 실패 시에만 이전 상태로 복구
              if (s.attendance.date !== savedDate) return;
              s.attendance.records[name] = prevMark;
              const prevVis = getAttendanceVisual(prevMark);
              btn.style.borderColor = prevVis.border;
              btn.style.background = prevVis.bg;
              if (stEl) {
                stEl.textContent = prevVis.text;
                stEl.style.color = prevVis.labelColor;
              }
              if (err.code === 401) drawClassToolContent();
              else toast?.(err.message || '시트 저장 중 오류가 발생했어요.');
            }
          };
        });
      };

      if (s.attendance.loaded) {
        paintAttendance();
        return;
      }
      el.innerHTML = `<div style="padding:28px;text-align:center;font-size:19px;color:#a5abbc;">출석부를 불러오는 중이에요…</div>`;
      ensureAttendanceData(s.attendance.date, true).then(() => {
        if (classTools.tab === 'attendance') paintAttendance();
      }).catch(err => {
        if (err.code === 401) drawClassToolContent();
        else el.innerHTML = `<div style="padding:24px;text-align:center;color:#fb7185;">출석부를 불러오지 못했어요. (${safeText(err.message)})</div>`;
      });
      break;
    }

    case 'facequeue': {
      if (!s.auth.token) {
        renderPinGate(el, '얼굴 출석 대기 명단', '사범님 PIN으로 인증한 뒤 대기 학생을 타임별로 배정해 주세요.', () => drawClassToolContent());
        return;
      }
      const paintQueue = () => {
        const waiting = s.faceQueue.entries.filter(entry => entry.status === 'waiting');
        const assigned = s.faceQueue.entries.filter(entry => entry.status === 'assigned');
        const selected = s.faceQueue.selectedIds;
        el.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px;">
            <div><small style="color:#38bdf8;font-weight:800;">출석 대기</small><h2 style="margin:2px 0;font-size:28px;">얼굴 출석 대기 명단</h2><p style="margin:0;color:#a5abbc;font-size:16px;">아이들이 인식되어 대기 중이에요. 선택한 인원만 타임을 지정합니다.</p></div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><input type="date" id="faceQueueDate" value="${safeText(s.attendance.date)}" style="font-size:16px;padding:8px 12px;"><button type="button" id="faceQueueRefresh" style="padding:9px 14px;border-radius:12px;border:1px solid #454858;background:#10141c;color:#fff;font-size:16px;font-weight:800;cursor:pointer;">새로고침</button><a href="/face-kiosk" target="_blank" rel="noopener" style="padding:10px 14px;border-radius:12px;background:#202032;border:1px solid #454858;color:#fff;font-weight:800;text-decoration:none;">입구 키오스크 열기</a></div>
          </div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:14px;margin-bottom:14px;border-radius:16px;background:#202032;border:1px solid #35394a;">
            <button type="button" id="faceSelectAll" style="padding:10px 14px;border-radius:12px;border:1px solid #454858;background:#10141c;color:#fff;font-weight:800;">${waiting.length && waiting.every(entry => selected.has(entry.id)) ? '선택 해제' : '대기자 전체 선택'}</button>
            <label for="faceQueueMark" style="color:#cbd5e1;font-weight:800;">선택한 학생 타임:</label>
            <select id="faceQueueMark" style="font-size:16px;padding:10px 14px;border-radius:12px;background:#10141c;color:#fff;border:1px solid #454858;">${ATT_MODES.filter(mode => ['2','3','4','5'].includes(mode.mark)).map(mode => `<option value="${mode.mark}">${safeText(mode.label)}</option>`).join('')}</select>
            <button type="button" id="faceAssignBtn" ${selected.size ? '' : 'disabled'} style="padding:11px 18px;border-radius:12px;border:0;background:${selected.size ? '#4ade80' : '#454858'};color:${selected.size ? '#092016' : '#a5abbc'};font-size:16px;font-weight:900;cursor:${selected.size ? 'pointer' : 'not-allowed'};">${selected.size}명 타임 배정·출석 기록</button>
            <button type="button" id="faceQueueLock" style="margin-left:auto;padding:9px 14px;border-radius:12px;border:1px solid #454858;background:#10141c;color:#fff;font-size:16px;font-weight:800;cursor:pointer;">잠금</button>
          </div>
          ${s.faceQueue.error ? `<div style="color:#fb7185;padding:10px 0;">${safeText(s.faceQueue.error)}</div>` : ''}
          <h3 style="margin:16px 0 10px;">대기 중 · ${waiting.length}명</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;">
            ${waiting.map(entry => `<label style="display:flex;align-items:center;gap:12px;min-height:76px;padding:14px;border-radius:15px;border:1.5px solid ${selected.has(entry.id) ? '#4ade80' : '#454858'};background:${selected.has(entry.id) ? 'rgba(74,222,128,.12)' : '#202032'};cursor:pointer;"><input type="checkbox" data-face-queue-id="${safeText(entry.id)}" ${selected.has(entry.id) ? 'checked' : ''} style="width:22px;height:22px;accent-color:#4ade80;"><span><b style="display:block;font-size:18px;">${safeText(entry.studentName)}</b><small style="color:#a5abbc;">도착 ${safeText(String(entry.arrivedAt || '').slice(11,16))}</small></span></label>`).join('') || '<div style="color:#a5abbc;padding:16px;">현재 대기 중인 학생이 없어요.</div>'}
          </div>
          ${assigned.length ? `<h3 style="margin:22px 0 10px;">오늘 배정 완료 · ${assigned.length}명</h3><div style="display:flex;gap:8px;flex-wrap:wrap;">${assigned.map(entry => `<span style="padding:9px 12px;border-radius:12px;background:#202032;border:1px solid #454858;color:#cbd5e1;">${safeText(entry.studentName)} · ${safeText(ATT_MODES.find(mode => mode.mark === entry.mark)?.label || entry.mark)}</span>`).join('')}</div>` : ''}
          <p style="margin-top:18px;color:#a5abbc;font-size:16px;">타임을 지정하지 않은 친구는 계속 대기 상태로 남습니다. 나중에 선택해 배정할 수 있어요.</p>
        `;
        el.querySelectorAll('[data-face-queue-id]').forEach(input => input.onchange = () => {
          if (input.checked) selected.add(input.dataset.faceQueueId); else selected.delete(input.dataset.faceQueueId);
          paintQueue();
        });
        $('#faceQueueDate').onchange = event => { s.attendance.date = event.target.value || todayIsoDate(); s.faceQueue.loaded = false; s.faceQueue.selectedIds.clear(); drawClassToolContent(); };
        $('#faceQueueRefresh').onclick = async () => { s.faceQueue.loaded = false; try { await ensureFaceQueueData(true); paintQueue(); } catch (error) { s.faceQueue.error = error.message; paintQueue(); } };
        $('#faceSelectAll').onclick = () => { if (waiting.length && waiting.every(entry => selected.has(entry.id))) selected.clear(); else waiting.forEach(entry => selected.add(entry.id)); paintQueue(); };
        $('#faceQueueLock').onclick = () => { setSpecToken(''); s.faceQueue.loaded = false; drawClassToolContent(); };
        $('#faceAssignBtn').onclick = async () => {
          const button = $('#faceAssignBtn');
          const chosenMark = $('#faceQueueMark').value;
          button.disabled = true;
          try {
            const result = await specFetch('/api/spec/face-queue/assign', { method: 'POST', body: JSON.stringify({ date: s.attendance.date, ids: [...selected], mark: chosenMark }) });
            selected.clear();
            s.faceQueue.loaded = false;
            s.attendance.loaded = false;
            await Promise.all([ensureFaceQueueData(true), ensureAttendanceData(s.attendance.date, true)]);
            toast?.(`${result.assigned.length}명을 ${ATT_MODES.find(mode => mode.mark === chosenMark)?.label || '타임'}으로 배정했어요.`);
            paintQueue();
          } catch (error) {
            if (error.code === 401) drawClassToolContent();
            else { s.faceQueue.error = error.message; toast?.(error.message || '타임 배정에 실패했어요.'); paintQueue(); }
          }
        };
      };
      if (s.faceQueue.loaded) { paintQueue(); return; }
      el.innerHTML = '<div style="padding:28px;text-align:center;font-size:19px;color:#a5abbc;">얼굴 출석 대기 명단을 불러오는 중이에요…</div>';
      ensureFaceQueueData(true).then(() => { if (classTools.tab === 'facequeue') paintQueue(); }).catch(error => {
        if (error.code === 401) drawClassToolContent();
        else { s.faceQueue.error = error.message; paintQueue(); }
      });
      break;
    }

    case 'spec': {
      window.SpecRecords.mount(el);
      break;
    }

    case 'teams':
    default: {
      const t = s.teams;
      t.groups ||= [];
      t.mode = t.mode === 'teams' ? 'teams' : 'name';
      const namesFromText = () => Array.from(new Set(t.text.split(/\r?\n/).map(name => name.trim()).filter(Boolean)));
      el.innerHTML = `
        <section class="reference-random" aria-label="추첨·조 편성">
          <div class="random-display">
            <header class="random-heading"><h2>추첨·조 편성</h2><span id="randomParticipantCount">${namesFromText().length}명 참여</span></header>
            <p class="random-cue" id="randomCue">${t.mode === 'teams' ? '함께할 팀을 공평하게 나눠요' : '오늘의 주인공은 누구일까요?'}</p>
            <div id="randomNameResult" class="random-name-result" role="status" aria-live="polite" ${t.mode === 'teams' ? 'hidden' : ''}>${safeText(t.drawn || '?')}</div>
            <div id="teamResult" class="random-team-result" role="status" aria-live="polite" ${t.mode === 'name' ? 'hidden' : ''}></div>
            <p class="random-display-note">같은 명단으로 한 명 추첨과 조 편성을 사용해요.</p>
          </div>
          <aside class="random-settings" aria-label="추첨 설정">
            <div class="random-mode-switch" role="group" aria-label="진행 방식">
              <button type="button" data-random-mode="name" aria-pressed="${t.mode === 'name'}">한 명 뽑기</button>
              <button type="button" data-random-mode="teams" aria-pressed="${t.mode === 'teams'}">팀 나누기</button>
            </div>
            <div class="random-primary-row">
              <button type="button" id="drawOneName" ${t.mode === 'teams' ? 'hidden' : ''}>추첨!</button>
              <button type="button" id="splitTeams" ${t.mode === 'name' ? 'hidden' : ''}>팀 나누기</button>
              <button type="button" id="resetRandomName">결과 지우기</button>
            </div>
            <div class="random-team-count" ${t.mode === 'name' ? 'hidden' : ''}><label for="teamCount">나눌 팀 수</label><select id="teamCount">${[2, 3, 4].map(count => `<option value="${count}" ${Number(t.count) === count ? 'selected' : ''}>${count}팀</option>`).join('')}</select></div>
            <div class="random-roster-heading"><label for="teamNames">참가자 명단</label><span>한 줄에 한 명씩</span></div>
            <textarea id="teamNames" spellcheck="false" aria-describedby="randomRosterHint">${safeText(t.text)}</textarea>
            <p id="randomRosterHint" class="random-roster-hint">같은 이름은 한 번만 참여해요.</p>
            <fieldset class="random-attendance-source"><legend>오늘 출석부에서 불러오기</legend><div>
              ${[['ALL', '전체 출석'], ['2', '2시부'], ['3', '3시부'], ['4', '4시부'], ['5', '5시부']].map(([key, label]) => `<button type="button" data-load-att="${key}" aria-pressed="${t.sourceFilter === key}">${label}</button>`).join('')}
            </div></fieldset>
            <label class="random-remove"><input id="randomRemovePicked" type="checkbox" ${t.removePicked ? 'checked' : ''}> 뽑힌 친구는 명단에서 빼기</label>
          </aside>
        </section>
      `;

      const paintGroups = () => {
        $('#teamResult').innerHTML = t.groups.length ? t.groups.map((group, index) => `<article class="team-result-card"><h3>${index + 1}팀 <small>${group.length}명</small></h3><p>${group.map(safeText).join(' · ') || '참가자 없음'}</p></article>`).join('') : '<p class="random-team-empty">팀 나누기를 누르면<br>여기에 팀이 나타나요.</p>';
      };
      const paintCount = () => { $('#randomParticipantCount').textContent = `${namesFromText().length}명 참여`; };
      paintGroups();
      $('#teamNames').oninput = event => {
        t.text = event.target.value;
        t.sourceFilter = '';
        el.querySelectorAll('[data-load-att]').forEach(button => button.setAttribute('aria-pressed', 'false'));
        paintCount();
      };
      $('#teamCount').onchange = event => { t.count = Number(event.target.value); };
      $('#randomRemovePicked').onchange = event => { t.removePicked = event.target.checked; };
      el.querySelectorAll('[data-random-mode]').forEach(button => {
        button.onclick = () => { t.mode = button.dataset.randomMode; drawClassToolContent(); };
      });
      $('#resetRandomName').onclick = () => {
        t.drawn = ''; t.groups = [];
        $('#randomNameResult').textContent = '?';
        paintGroups();
      };
      el.querySelectorAll('[data-load-att]').forEach(button => {
        button.onclick = async () => {
          const filterKey = button.dataset.loadAtt;
          if (!s.auth.token) {
            renderPinGate(el, '출석부 명단 불러오기', '오늘 출석한 인원을 불러오려면 코치 PIN을 입력해 주세요.', () => {
              t.sourceFilter = filterKey;
              drawClassToolContent();
              el.querySelector(`[data-load-att="${filterKey}"]`)?.click();
            });
            return;
          }
          button.disabled = true;
          try {
            toast?.('오늘 출석 명단을 불러오는 중이에요…');
            await ensureAttendanceData(todayIsoDate(), true);
            const matched = s.attendance.names.filter(name => {
              const mark = String(s.attendance.records[name] || '').trim();
              return Boolean(mark && mark !== '휴' && (filterKey === 'ALL' || mark === filterKey));
            });
            t.sourceFilter = filterKey;
            t.text = matched.join('\n');
            t.drawn = ''; t.groups = [];
            if (s.tab === 'teams') drawClassToolContent();
            toast?.(matched.length ? `${matched.length}명을 불러왔어요.` : '해당 타임에 출석 체크된 인원이 아직 없어요.');
          } catch (error) {
            if (error.code === 401 && s.tab === 'teams') drawClassToolContent();
            else toast?.(error.message || '출석부를 불러오지 못했어요.');
          } finally {
            button.disabled = false;
          }
        };
      });
      $('#drawOneName').onclick = () => {
        const names = namesFromText();
        if (!names.length) { toast?.('먼저 참가자 이름을 입력하거나 출석부에서 불러와 주세요.'); return; }
        const selected = names[Math.floor(Math.random() * names.length)];
        t.drawn = selected;
        $('#randomNameResult').textContent = selected;
        if (t.removePicked) {
          t.text = names.filter(name => name !== selected).join('\n');
          $('#teamNames').value = t.text;
          paintCount();
        }
        window.playGameSound?.('draw');
      };
      $('#splitTeams').onclick = () => {
        const names = namesFromText();
        if (names.length < 2) { toast?.('두 명 이상 입력해 주세요.'); return; }
        t.count = Number($('#teamCount').value);
        for (let index = names.length - 1; index > 0; index--) {
          const target = Math.floor(Math.random() * (index + 1));
          [names[index], names[target]] = [names[target], names[index]];
        }
        t.groups = Array.from({ length: t.count }, () => []);
        names.forEach((name, index) => t.groups[index % t.count].push(name));
        paintGroups();
        window.playGameSound?.('draw');
      };
      break;
    }
  }
}

window.addEventListener('beforeunload', () => { window.DojangPoomsaeStudio?.stopSpeaking?.(); });
function stopClassToolSessions() { window.SpecRecords?.close?.(); window.DojangPoomsaeStudio?.stopSpeaking?.(); }
