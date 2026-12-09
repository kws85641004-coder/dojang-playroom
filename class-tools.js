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
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
  const tabs = [
    ['teams', '추첨·조 편성'],
    ['attendance', '출석 체크'],
    ['facequeue', '얼굴 출석 대기'],
    ['spec', '스펙쌓기']
  ];
  if (!tabs.some(([id]) => id === classTools.tab)) classTools.tab = 'teams';
  // All entry points share this shell and the same teams renderer. utility is
  // retained as navigation metadata only; it never selects a second template.
  r.innerHTML = `
    ${window.referenceToolNavHtml?.(classTools.tab === 'teams' ? 'random' : '') || ''}
    <nav class="class-management-nav" aria-label="수업 관리" ${classTools.tab === 'teams' ? 'hidden' : ''}>
      <strong>관리</strong>
      ${tabs.map(([id, label]) => `<button type="button" data-tool-tab="${id}" aria-pressed="${classTools.tab === id}">${label}</button>`).join('')}
    </nav>
    <section id="toolContent" class="class-tool-content"></section>
  `;
  window.bindReferenceToolNav?.(r);
  r.querySelectorAll('[data-tool-tab]').forEach(b => {
    b.onclick = () => {
      classTools.tab = b.dataset.toolTab;
      classTools.utility = classTools.tab === 'teams' ? 'random' : null;
      renderClassTools();
    };
  });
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

/* ===== 수요일 품새 (기본동작/품새 분리 + 태극 1~8장 전체 번호 + 번호 퀴즈 + 순차 음성 듣고 맞추기) ===== */
(function () {
  const STORAGE_KEY = 'dojang_poomsae_basics_v1';
  const DEFAULT_BASICS = [
    { id: 'st1', category: '서기동작', name: '주춤서기', tip: '양발을 어깨너비 두 배로 벌리고 무릎을 굽혀 체중을 고르게 실어요.' },
    { id: 'st2', category: '서기동작', name: '앞굽이', tip: '앞무릎을 굽혀 발끝이 넘지 않게 하고 뒷발은 곧게 뻗어요.' },
    { id: 'st3', category: '서기동작', name: '뒷굽이', tip: '체중을 뒷발에 두고 허리를 바로 세워 균형을 잡아요.' },
    { id: 'pn1', category: '지르기 동작', name: '몸통 지르기', tip: '주먹을 꽉 쥐고 몸통 중앙으로 빠르고 곧게 뻗어 지릅니다.' },
    { id: 'pn2', category: '지르기 동작', name: '얼굴 지르기', tip: '시선을 유지하며 얼굴 높이에 맞춰 정확하게 지릅니다.' },
    { id: 'tk1', category: '찌르기 동작', name: '한손 끝 찌르기', tip: '손가락 끝을 모아 표적을 향해 날카롭고 곧게 뻗어 찌릅니다.' },
    { id: 'stf1', category: '치기 동작', name: '등주먹 앞치기', tip: '손등 바깥쪽으로 원을 그리며 빠르게 치고 바로 당깁니다.' },
    { id: 'stf2', category: '치기 동작', name: '메주먹 내려치기', tip: '주먹 아래쪽으로 위에서 아래로 힘차게 내려칩니다.' },
    { id: 'kk1', category: '차기 동작', name: '앞차기', tip: '무릎을 끌어올린 뒤 발끝을 펴고 차며 다시 무릎을 접어요.' },
    { id: 'kk2', category: '차기 동작', name: '돌려차기', tip: '축발을 돌리며 허리 회전과 함께 옆에서 휘둘러 차요.' },
    { id: 'kk3', category: '차기 동작', name: '옆차기', tip: '옆구리를 틀어 발뒤꿈치·발날로 힘차게 뻗어 차요.' },
    { id: 'bk1', category: '막기 동작', name: '아래막기', tip: '팔뚝 바깥쪽으로 아래에서 위로 쓸어내리며 막아요.' },
    { id: 'bk2', category: '막기 동작', name: '몸통 바깥막기', tip: '안에서 바깥쪽으로 팔을 뻗어 몸통 공격을 막아요.' },
    { id: 'bk3', category: '막기 동작', name: '얼굴막기', tip: '이마 위쪽으로 단단히 올려 얼굴을 보호해요.' }
  ];

  const POOMSAE_SEQUENCES = [
    {
      name: '태극 1장',
      moves: [
        '왼 앞서기 아래막기', '오른 앞서기 몸통 지르기', '오른 앞서기 아래막기', '왼 앞서기 몸통 지르기',
        '왼 앞굽이 아래막기', '몸통 바로 지르기', '오른 앞서기 몸통 안막기', '왼 앞서기 몸통 바로 지르기',
        '왼 앞서기 몸통 안막기', '오른 앞서기 몸통 바로 지르기', '오른 앞굽이 아래막기', '몸통 바로 지르기',
        '왼 앞서기 얼굴막기', '오른 앞차고 몸통 지르기', '오른 앞서기 얼굴막기', '왼 앞차고 몸통 지르기',
        '왼 앞굽이 아래막기', '오른 앞굽이 몸통 지르기 (기합!)'
      ]
    },
    {
      name: '태극 2장',
      moves: [
        '왼 앞서기 아래막기', '오른 앞굽이 몸통 지르기', '오른 앞서기 아래막기', '왼 앞굽이 몸통 지르기',
        '왼 앞서기 몸통 안막기', '오른 앞서기 몸통 안막기', '왼 앞서기 아래막기', '오른 앞차고 앞굽이 얼굴 지르기',
        '오른 앞서기 아래막기', '왼 앞차고 앞굽이 얼굴 지르기', '왼 앞서기 얼굴막기', '오른 앞서기 얼굴막기',
        '왼 앞서기 몸통 안막기', '오른 앞서기 몸통 안막기', '왼 앞서기 아래막기', '오른 앞차고 몸통 지르기',
        '왼 앞차고 몸통 지르기', '오른 앞차고 몸통 지르기 (기합!)'
      ]
    },
    {
      name: '태극 3장',
      moves: [
        '왼 앞서기 아래막기', '오른 앞차고 앞굽이 두번 지르기', '오른 앞서기 아래막기', '왼 앞차고 앞굽이 두번 지르기',
        '왼 앞서기 한손날 목치기', '오른 앞서기 한손날 목치기', '왼 뒷굽이 한손날 몸통 바깥막기', '오른 앞굽이 몸통 지르기',
        '오른 뒷굽이 한손날 몸통 바깥막기', '왼 앞굽이 몸통 지르기', '왼 앞서기 몸통 안막기', '오른 앞서기 몸통 안막기',
        '왼 앞서기 아래막기', '오른 앞차고 앞굽이 두번 지르기', '오른 앞서기 아래막기', '왼 앞차고 앞굽이 두번 지르기',
        '왼 앞서기 아래막고 몸통 지르기', '오른 앞서기 아래막고 몸통 지르기', '왼 앞차고 아래막고 지르기', '오른 앞차고 아래막고 지르기 (기합!)'
      ]
    },
    {
      name: '태극 4장',
      moves: [
        '왼 뒷굽이 손날 몸통막기', '오른 앞굽이 편손끝 세워 찌르기', '오른 뒷굽이 손날 몸통막기', '왼 앞굽이 편손끝 세워 찌르기',
        '왼 앞굽이 제비품 목치기', '오른 앞차고 앞굽이 몸통 지르기', '왼 옆차기', '오른 옆차고 뒷굽이 손날 몸통막기',
        '왼 뒷굽이 몸통 바깥막기', '오른 앞차고 뒷굽이 몸통 안막기', '오른 뒷굽이 몸통 바깥막기', '왼 앞차고 뒷굽이 몸통 안막기',
        '왼 앞굽이 제비품 목치기', '오른 앞차고 앞굽이 등주먹 앞치기', '왼 앞서기 몸통 막고 지르기', '오른 앞서기 몸통 막고 지르기',
        '왼 앞굽이 몸통 막고 두번 지르기', '오른 앞굽이 몸통 막고 두번 지르기 (기합!)'
      ]
    },
    {
      name: '태극 5장',
      moves: [
        '왼 앞굽이 아래막기', '왼 서기 메주먹 내려치기', '오른 앞굽이 아래막기', '오른 서기 메주먹 내려치기',
        '왼 앞굽이 몸통 안막고 바깥막기', '오른 앞차고 앞굽이 등주먹 앞치기·몸통 안막기', '왼 앞차고 앞굽이 등주먹 앞치기·몸통 안막기', '오른 앞굽이 등주먹 앞치기',
        '왼 뒷굽이 한손날 몸통 바깥막기', '오른 앞굽이 팔굽 돌려치기', '오른 뒷굽이 한손날 몸통 바깥막기', '왼 앞굽이 팔굽 돌려치기',
        '왼 앞굽이 아래막고 몸통 안막기', '오른 앞차고 앞굽이 아래막고 몸통 안막기', '왼 앞굽이 얼굴막기', '오른 옆차고 팔굽 표적치기',
        '오른 앞굽이 얼굴막기', '왼 옆차고 팔굽 표적치기', '왼 앞굽이 아래막고 몸통 안막기', '오른 앞차고 꼬아서기 등주먹 앞치기 (기합!)'
      ]
    },
    {
      name: '태극 6장',
      moves: [
        '왼 앞굽이 아래막기', '오른 앞차고 뒷굽이 몸통 바깥막기', '오른 앞굽이 아래막기', '왼 앞차고 뒷굽이 몸통 바깥막기',
        '왼 앞굽이 한손날 얼굴 비틀어막기', '오른 돌려차기', '왼 앞굽이 몸통 바깥막고 지르기', '오른 앞차고 앞굽이 몸통 지르기',
        '오른 앞굽이 몸통 바깥막고 지르기', '왼 앞차고 앞굽이 몸통 지르기', '나란히서기 아래 헤쳐막기', '오른 앞굽이 한손날 얼굴 비틀어막기',
        '왼 돌려차기 (기합!)', '오른 앞굽이 아래막기', '왼 앞차고 뒷굽이 몸통 바깥막기', '왼 앞굽이 아래막기',
        '오른 앞차고 뒷굽이 몸통 바깥막기', '왼 뒷굽이 손날 몸통막기', '오른 뒷굽이 손날 몸통막기', '왼 앞굽이 바탕손 몸통막고 지르기', '오른 앞굽이 바탕손 몸통막고 지르기'
      ]
    },
    {
      name: '태극 7장',
      moves: [
        '왼 범서기 바탕손 몸통 안막기', '오른 앞차고 범서기 몸통 안막기', '오른 범서기 바탕손 몸통 안막기', '왼 앞차고 범서기 몸통 안막기',
        '왼 뒷굽이 손날 아래막기', '오른 뒷굽이 손날 아래막기', '왼 범서기 바탕손 거들어 몸통 안막고 등주먹 앞치기', '오른 범서기 바탕손 거들어 몸통 안막고 등주먹 앞치기',
        '모아서기 보주먹', '왼 앞굽이 가위막기 2회', '오른 앞굽이 가위막기 2회', '왼 앞굽이 몸통 헤쳐막기',
        '무릎 올려치고 뒤꼬아서기 두주먹 젖혀지르기', '왼 앞굽이 엇걸어 아래막기', '오른 앞굽이 몸통 헤쳐막기', '무릎 올려치고 뒤꼬아서기 두주먹 젖혀지르기',
        '오른 앞굽이 엇걸어 아래막기', '왼 앞서기 등주먹 바깥치기', '표적차고 주춤서기 팔굽 표적치기', '오른 앞서기 등주먹 바깥치기',
        '표적차고 주춤서기 팔굽 표적치기', '주춤서기 한손날 옆막기', '주춤서기 옆지르기 (기합!)'
      ]
    },
    {
      name: '태극 8장',
      moves: [
        '왼 뒷굽이 거들어 몸통 바깥막기', '왼 앞굽이 몸통 바로 지르기', '오른 두발 당상 앞차기 (기합!)·몸통 안막고 두번 지르기', '오른 앞굽이 몸통 바로 지르기',
        '왼 앞굽이 산틀막기', '오른 앞굽이 당겨 턱지르기', '왼 앞굽이 당겨 턱지르기', '오른 앞굽이 산틀막기',
        '왼 뒷굽이 손날 몸통막기', '오른 앞굽이 몸통 바로 지르기', '오른 앞차고 뒤로 물러나 범서기 바탕손 몸통막기', '왼 범서기 손날 몸통막기',
        '오른 앞차고 앞굽이 몸통 지르기', '오른 범서기 바탕손 몸통막기', '오른 범서기 손날 몸통막기', '왼 앞차고 앞굽이 몸통 지르기',
        '왼 범서기 바탕손 몸통막기', '오른 뒷굽이 거들어 아래막기', '왼 앞차고 뛰어 앞차기 (기합!)·몸통 안막고 두번 지르기', '왼 뒷굽이 한손날 몸통 바깥막기',
        '왼 앞굽이 팔굽 돌려치기·등주먹 앞치기·몸통 지르기', '오른 뒷굽이 한손날 몸통 바깥막기', '오른 앞굽이 팔굽 돌려치기·등주먹 앞치기·몸통 지르기'
      ]
    }
  ];

  function loadBasics() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (Array.isArray(raw) && raw.length) return raw;
    } catch {}
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_BASICS));
    return DEFAULT_BASICS.map(x => ({ ...x }));
  }
  function saveBasics(list) { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); }

  let listenSpeechTimer = null;
  function stopSpeaking() {
    clearTimeout(listenSpeechTimer);
    listenSpeechTimer = null;
    try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch {}
  }

  function speakPoomsaeMoves(poomsaeObj) {
    stopSpeaking();
    if (!('speechSynthesis' in window) || !poomsaeObj) return;
    const sampleMoves = poomsaeObj.moves.slice(0, 8);
    const counts = ['하나','둘','셋','넷','다섯','여섯','일곱','여덟'];
    const script = sampleMoves.map((move, index) => `${counts[index]}. ${move}.`).join(' ');
    // One utterance prevents the first cue from lagging behind later counts and keeps one steady voice/rhythm.
    if (typeof window.sayGame === 'function') { window.sayGame(`준비. ${script}`); return; }
    const u = new SpeechSynthesisUtterance(`준비. ${script}`);
    const voiceSettings = window.dojangAudioSettings?.get?.() || {};
    u.lang = 'ko-KR';
    u.rate = voiceSettings.speechRate ?? 0.92;
    u.volume = voiceSettings.speechVolume == null ? 1 : voiceSettings.speechVolume / 100;
    const voices = window.dojangAudioSettings?.voices?.() || [];
    const preferred = voices.find(voice => voice.voiceURI === voiceSettings.voiceURI);
    if (preferred) u.voice = speechSynthesis.getVoices().find(voice => voice.voiceURI === preferred.voiceURI) || null;
    speechSynthesis.speak(u);
  }

  const st = {
    mode: null,
    learnSub: null,
    selectedPoomsaeIdx: 0,
    basics: loadBasics(),
    cat: '전체',
    editId: '',
    quiz: null,
    ans: null,
    listen: null,
    listenOpts: [],
    listenMsg: ''
  };

  function pickQuiz() {
    const p = POOMSAE_SEQUENCES[Math.floor(Math.random() * POOMSAE_SEQUENCES.length)];
    const moveIdx = Math.floor(Math.random() * p.moves.length);
    const ans = p.moves[moveIdx];
    const allMoves = POOMSAE_SEQUENCES.flatMap(x => x.moves).filter(m => m !== ans);
    const uniquePool = Array.from(new Set(allMoves)).sort(() => Math.random() - 0.5).slice(0, 3);
    const options = [ans, ...uniquePool].sort(() => Math.random() - 0.5);
    st.quiz = {
      q: `${p.name} ${moveIdx + 1}번 동작은?`,
      options,
      answerIndex: options.indexOf(ans)
    };
    st.ans = null;
  }

  function pickListen() {
    stopSpeaking();
    const target = POOMSAE_SEQUENCES[Math.floor(Math.random() * POOMSAE_SEQUENCES.length)];
    const others = POOMSAE_SEQUENCES.filter(x => x.name !== target.name).sort(() => Math.random() - 0.5).slice(0, 3);
    st.listen = target;
    st.listenOpts = [target.name, ...others.map(x => x.name)].sort(() => Math.random() - 0.5);
    st.listenMsg = '';
  }

  function mount(el) {
    if (!el) return;
    const modes = [['learn', '품새 배우기', '기본 자세와 태극 1~8장 전체 동작', '🥋'], ['quiz', '품새 퀴즈', '번호를 보고 알맞은 동작 고르기', '✦'], ['listen', '듣고 맞추기', '동작을 순서대로 듣고 품새 맞히기', '♫']];
    const top = `<nav class="poomsae-nav" aria-label="품새 학습"><button type="button" id="pmBack">품새 메뉴</button>${modes.map(([mode, label]) => `<button type="button" data-pm="${mode}" aria-pressed="${st.mode === mode}">${label}</button>`).join('')}</nav>`;
    let body = '';
    if (!st.mode) {
      stopSpeaking();
      body = `<header class="poomsae-heading"><h2>품새 연습실</h2><p>자세를 배우고, 순서를 익히고, 함께 맞혀요.</p></header><div class="poomsae-menu-grid">${modes.map(([mode, label, description, icon]) => `<button type="button" data-pm="${mode}" class="poomsae-menu-card"><span class="poomsae-menu-icon" aria-hidden="true">${icon}</span><h3>${label}</h3><p>${description}</p><span class="poomsae-card-arrow" aria-hidden="true">→</span></button>`).join('')}</div>`;
    } else if (st.mode === 'learn') {
      if (!st.learnSub) {
        body = `<header class="poomsae-heading"><h2>품새 배우기</h2><p>먼저 기본동작을 익히거나 품새 전체 순서를 살펴보세요.</p></header><div class="poomsae-menu-grid poomsae-learn-grid"><button type="button" data-learn-sub="basics" class="poomsae-menu-card"><span class="poomsae-menu-icon" aria-hidden="true">✊</span><h3>기본동작</h3><p>서기 · 지르기 · 찌르기 · 치기 · 차기 · 막기</p><span class="poomsae-card-arrow" aria-hidden="true">→</span></button><button type="button" data-learn-sub="poomsae" class="poomsae-menu-card"><span class="poomsae-menu-icon" aria-hidden="true">🥋</span><h3>태극 1장~8장</h3><p>처음부터 끝까지 번호별 전체 동작 보기</p><span class="poomsae-card-arrow" aria-hidden="true">→</span></button></div>`;
      } else if (st.learnSub === 'basics') {
        const cats = ['전체', '서기동작', '지르기 동작', '찌르기 동작', '치기 동작', '차기 동작', '막기 동작'];
        const items = st.cat === '전체' ? st.basics : st.basics.filter(item => item.category === st.cat);
        const ed = st.basics.find(item => item.id === st.editId) || null;
        body = `<header class="poomsae-heading poomsae-heading-row"><div><h2>기본동작</h2><p>한 동작씩 정확한 자세로 연습해요.</p></div><button type="button" id="learnSubBackBtn">학습 종류 선택</button></header>
          <div class="poomsae-filter" role="group" aria-label="동작 종류">${cats.map(category => `<button type="button" data-c="${category}" aria-pressed="${st.cat === category}">${category}</button>`).join('')}</div>
          <div class="poomsae-basic-grid">${items.map(item => `<article class="poomsae-basic-card"><span class="poomsae-basic-category">${safeText(item.category)}</span><h3 class="poomsae-basic-name">${safeText(item.name)}</h3><p class="poomsae-basic-tip">${safeText(item.tip)}</p><div class="poomsae-card-actions"><button type="button" data-ed="${safeText(item.id)}">수정</button><button type="button" data-rm="${safeText(item.id)}" class="poomsae-danger">삭제</button></div></article>`).join('') || '<p>이 종류에 등록된 동작이 없어요. 아래에서 추가해 주세요.</p>'}</div>
          <details class="poomsae-editor" ${ed ? 'open' : ''}><summary>${ed ? '기본동작 수정' : '기본동작 추가·편집'}</summary><div class="poomsae-editor-fields"><label>동작 종류<select id="bCat">${cats.slice(1).map(category => `<option ${(ed?.category || '서기동작') === category ? 'selected' : ''}>${category}</option>`).join('')}</select></label><label>동작 이름<input id="bName" placeholder="예: 앞굽이" value="${safeText(ed?.name || '')}"></label><label class="poomsae-tip-field">자세 설명<input id="bTip" placeholder="자세와 주의할 점" value="${safeText(ed?.tip || '')}"></label><button type="button" id="bSave" class="poomsae-primary">${ed ? '수정 저장' : '동작 추가'}</button></div></details>`;
      } else {
        const cur = POOMSAE_SEQUENCES[st.selectedPoomsaeIdx] || POOMSAE_SEQUENCES[0];
        body = `<header class="poomsae-heading poomsae-heading-row"><div><h2>${cur.name} 전체 동작</h2><p>1번부터 ${cur.moves.length}번까지 순서대로 연습해요.</p></div><button type="button" id="learnSubBackBtn">학습 종류 선택</button></header><div class="poomsae-filter" role="group" aria-label="태극 품새 선택">${POOMSAE_SEQUENCES.map((poomsae, index) => `<button type="button" data-pick-poom="${index}" aria-pressed="${st.selectedPoomsaeIdx === index}">${poomsae.name}</button>`).join('')}</div><div class="poomsae-move-grid">${cur.moves.map((move, index) => `<article class="poomsae-move-card"><span class="poomsae-move-no">${index + 1}</span><span class="poomsae-move-name">${safeText(move)}</span></article>`).join('')}</div>`;
      }
    } else if (st.mode === 'listen') {
      if (!st.listen) pickListen();
      body = `<div class="poomsae-workspace"><section class="poomsae-question-panel"><span class="poomsae-eyebrow">듣고 맞추기</span><h2>어떤 품새일까요?</h2><div class="poomsae-listen-visual" aria-hidden="true">하나,<br>둘, 셋…</div><p>1번부터 8번까지 차례대로 들어보세요.</p></section><aside class="poomsae-answer-panel"><div class="poomsae-listen-controls"><button type="button" id="sndPlay" class="poomsae-primary">소리 듣기</button><button type="button" id="sndStop">멈추기</button></div><p class="poomsae-answer-label">몇 장인지 골라 주세요.</p><div class="poomsae-listen-options">${st.listenOpts.map(name => `<button type="button" data-g="${name}">${name}</button>`).join('')}</div><p class="poomsae-feedback" role="status" aria-live="polite">${safeText(st.listenMsg)}</p><button type="button" id="sndNext" class="poomsae-next">다음 문제 →</button></aside></div>`;
    } else {
      if (!st.quiz) pickQuiz();
      body = `<div class="poomsae-workspace"><section class="poomsae-question-panel"><span class="poomsae-eyebrow">품새 퀴즈</span><h2 class="poomsae-question">${safeText(st.quiz.q)}</h2><p>알맞은 동작을 찾아 눌러 주세요.</p></section><aside class="poomsae-answer-panel"><span class="poomsae-answer-label">정답을 골라 주세요.</span><div class="poomsae-quiz-options">${st.quiz.options.map((option, index) => `<button type="button" data-qo="${index}" aria-pressed="${st.ans === index}" class="${st.ans !== null && index === st.quiz.answerIndex ? 'is-correct' : st.ans === index ? 'is-wrong' : ''}"><span>${index + 1}</span>${safeText(option)}</button>`).join('')}</div><p class="poomsae-feedback" role="status" aria-live="polite">${st.ans === null ? '' : st.ans === st.quiz.answerIndex ? '정답이에요!' : `정답은 ‘${safeText(st.quiz.options[st.quiz.answerIndex])}’예요.`}</p><button type="button" id="qNext" class="poomsae-next">다음 퀴즈 →</button></aside></div>`;
    }
    el.innerHTML = `<section class="poomsae-studio" aria-label="품새 연습실">${st.mode ? top : ''}${body}</section>`;
    el.querySelector('#pmBack')?.addEventListener('click', () => { stopSpeaking(); st.mode = null; st.learnSub = null; mount(el); });
    el.querySelectorAll('[data-pm]').forEach(button => button.onclick = () => {
      stopSpeaking(); st.mode = button.dataset.pm; st.learnSub = null;
      if (st.mode === 'quiz') pickQuiz();
      if (st.mode === 'listen') pickListen();
      mount(el);
    });
    el.querySelectorAll('[data-learn-sub]').forEach(button => button.onclick = () => { st.learnSub = button.dataset.learnSub; mount(el); });
    el.querySelector('#learnSubBackBtn')?.addEventListener('click', () => { st.learnSub = null; mount(el); });
    el.querySelectorAll('[data-c]').forEach(button => button.onclick = () => { st.cat = button.dataset.c; mount(el); });
    el.querySelectorAll('[data-ed]').forEach(button => button.onclick = () => { st.editId = button.dataset.ed; mount(el); el.querySelector('#bName')?.focus(); });
    el.querySelectorAll('[data-rm]').forEach(button => button.onclick = () => { st.basics = st.basics.filter(item => item.id !== button.dataset.rm); saveBasics(st.basics); mount(el); });
    el.querySelector('#bSave')?.addEventListener('click', () => {
      const category = el.querySelector('#bCat').value;
      const name = el.querySelector('#bName').value.trim();
      const tip = el.querySelector('#bTip').value.trim() || '정확한 자세로 연습해요.';
      if (!name) { el.querySelector('#bName').focus(); return; }
      const ed = st.basics.find(item => item.id === st.editId);
      if (ed) { ed.category = category; ed.name = name; ed.tip = tip; st.editId = ''; }
      else st.basics.push({ id: 'b_' + Date.now(), category, name, tip });
      saveBasics(st.basics); mount(el);
    });
    el.querySelectorAll('[data-pick-poom]').forEach(button => button.onclick = () => { st.selectedPoomsaeIdx = Number(button.dataset.pickPoom); mount(el); });
    el.querySelector('#sndPlay')?.addEventListener('click', () => speakPoomsaeMoves(st.listen));
    el.querySelector('#sndStop')?.addEventListener('click', stopSpeaking);
    el.querySelectorAll('[data-g]').forEach(button => button.onclick = () => { stopSpeaking(); st.listenMsg = button.dataset.g === st.listen.name ? `정답이에요! (${st.listen.name})` : `아쉬워요, 정답은 ${st.listen.name}이에요.`; mount(el); });
    el.querySelector('#sndNext')?.addEventListener('click', () => { pickListen(); mount(el); });
    el.querySelectorAll('[data-qo]').forEach(button => button.onclick = () => { st.ans = Number(button.dataset.qo); mount(el); });
    el.querySelector('#qNext')?.addEventListener('click', () => { pickQuiz(); mount(el); });
  }

  window.DojangPoomsaeStudio = { mount, stopSpeaking, resetMode: () => { stopSpeaking(); st.mode = null; st.learnSub = null; } };
})();
