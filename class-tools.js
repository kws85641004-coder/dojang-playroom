const classTools = {
  tab: 'teams',
  combo: [],
  comboAt: 0,
  noise: { stream: null, ctx: null, raf: 0 },
  auth: {
    token: sessionStorage.getItem('dojo-spec-session') || ''
  },
  spec: {
    loaded: false,
    loading: false,
    error: '',
    monthTab: '',
    students: [],
    filter: '',
    editing: null,
    rankLimit: 10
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

function defaultShortDate() {
  const d = new Date();
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yy}.${mm}`;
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
        <small style="color:#38bdf8;">COACH AUTH</small>
        <h2>${safeText(title)}</h2>
        <p>${safeText(subtitle)}</p>
      </div>
    </div>
    <div style="max-width:480px;margin:0 auto;padding:22px;border-radius:20px;background:#182035;border:1px solid #2a334d;text-align:center;">
      <div style="font-size:22px;font-weight:800;color:#fff;">코치 비밀번호(PIN)를 입력해 주세요</div>
      <div style="display:flex;gap:10px;justify-content:center;margin:16px 0;">
        <input id="coachPinInput" type="password" inputmode="numeric" placeholder="PIN 입력" style="width:200px;padding:12px;border-radius:12px;border:1px solid #394566;background:#0d1220;color:#fff;text-align:center;font-size:22px;letter-spacing:4px;" />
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

async function ensureSpecData(force = false) {
  if (classTools.spec.loading) return;
  if (classTools.spec.loaded && !force) return;
  classTools.spec.loading = true;
  classTools.spec.error = '';
  try {
    const [rosterRes, recRes] = await Promise.all([
      specFetch('/api/spec/roster'),
      specFetch('/api/spec/records')
    ]);
    const names = Array.isArray(rosterRes.names) ? rosterRes.names : [];
    const records = Array.isArray(recRes.records) ? recRes.records : [];
    const grouped = new Map();
    names.forEach(n => grouped.set(n, []));
    records.forEach(r => {
      const name = String(r.studentName || '').trim();
      if (!name) return;
      if (!grouped.has(name)) grouped.set(name, []);
      grouped.get(name).push({
        id: r.id,
        label: String(r.title || '').trim(),
        date: String(r.date || '').trim()
      });
    });
    classTools.spec.monthTab = rosterRes.monthTab || '';
    classTools.spec.students = Array.from(grouped.entries()).map(([name, entries]) => ({ name, entries }));
    classTools.spec.loaded = true;
  } finally {
    classTools.spec.loading = false;
  }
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
  return { text: '○ 대기', border: '#2f3a59', bg: '#182035', labelColor: '#94a3b8' };
}

function renderClassTools() {
  const r = $('#activityRoot');
  if (!r) return;
  if(classTools.utility==='random'){
    r.innerHTML=`${window.referenceToolNavHtml('random')}<div id="toolContent" class="reference-random-host"></div>`;
    window.bindReferenceToolNav(r);
    drawClassToolContent();
    return;
  }

  const tabs = [
    ['teams', '🎲', '조 편성'],
    ['attendance', '📋', '출석 체크'],
    ['facequeue', '🙂', '얼굴 출석 대기'],
    ['spec', '🏅', '스펙쌓기']
  ];
  if (!tabs.some(([id]) => id === classTools.tab)) classTools.tab = 'teams';

  r.innerHTML = `
    <h1 class="activity-title" style="font-size:34px;">도구함</h1>
    <p class="activity-intro" style="font-size:16px;color:#94a3b8;">수업에 필요한 출석·스펙·조 편성 도구를 한눈에 사용해요.</p>
    <nav class="toolbox-shortcuts" aria-label="수업 도구 바로가기">
      <button type="button" class="toolbox-shortcut" data-tool-launch="timer"><span class="toolbox-icon" aria-hidden="true">⏱</span><span><b>수업 타이머</b><small>기존 타이머 열기</small></span></button>
      <button type="button" class="toolbox-shortcut" data-tool-launch="stopwatch"><span class="toolbox-icon" aria-hidden="true">◷</span><span><b>스톱워치</b><small>구간 기록 포함</small></span></button>
      <button type="button" class="toolbox-shortcut" data-tool-launch="dice"><span class="toolbox-icon" aria-hidden="true">🎲</span><span><b>운동 주사위</b><small>기존 주사위 사용</small></span></button>
      <button type="button" class="toolbox-shortcut" data-tool-launch="random"><span class="toolbox-icon" aria-hidden="true">✦</span><span><b>랜덤 추첨</b><small>출석 명단에서 한 명</small></span></button>
    </nav>
    <section style="background:#121726;border:1px solid #2a334d;border-radius:22px;padding:20px;">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:18px;">
        ${tabs.map(([id, icon, label]) => {
          const active = classTools.tab === id;
          return `
            <button type="button" data-tool-tab="${id}" style="padding:15px 14px;border-radius:15px;border:1.5px solid ${active?'#38bdf8':'#2f3a59'};background:${active?'#38bdf8':'#182035'};color:${active?'#0f172a':'#f8fafc'};font-size:19px;font-weight:800;cursor:pointer;">
              <span>${icon}</span> ${label}
            </button>
          `;
        }).join('')}
      </div>
      <div id="toolContent"></div>
    </section>
  `;

  r.querySelectorAll('[data-tool-launch]').forEach(button => {
    button.onclick = () => {
      const kind = button.dataset.toolLaunch;
      if (kind === 'random') {
        classTools.tab = 'teams';
        classTools.utility = 'random';
        renderClassTools();
        return;
      }
      window.openToolboxUtility?.(kind);
    };
  });

  r.querySelectorAll('[data-tool-tab]').forEach(b => {
    b.onclick = () => {
      if (classTools.tab === 'noise' && b.dataset.toolTab !== 'noise') stopNoiseMeter();
      classTools.tab = b.dataset.toolTab;
      renderClassTools();
    };
  });

  drawClassToolContent();
}

function drawClassToolContent() {
  const el = $('#toolContent');
  if (!el) return;
  const s = classTools;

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
              <small style="color:#38bdf8;font-weight:800;">ATTENDANCE CHECK</small>
              <h2 style="margin:2px 0;font-size:28px;">도장 출석 체크</h2>
              <p style="margin:0;color:#94a3b8;font-size:15px;">위에서 타임을 고른 뒤 학생 이름을 누르면 시트에 바로 기록됩니다.</p>
            </div>
            <b id="attCountBadge" style="padding:10px 16px;border-radius:14px;background:#182035;border:1px solid #38bdf8;color:#38bdf8;font-size:20px;">출석 ${presentCount}/${names.length}명</b>
          </div>

          <!-- 타임 선택 바 (2시부 · 3시부 · 4시부 · 5시부 · 휴원) -->
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;padding:12px;border-radius:16px;background:#182035;border:1px solid #2a334d;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <span style="font-size:14px;font-weight:800;color:#94a3b8;margin-right:4px;">기록할 타임:</span>
              ${ATT_MODES.map(m => {
                const active = s.attendance.selectedMark === m.mark;
                return `
                  <button type="button" data-att-mode="${safeText(m.mark)}" style="padding:9px 15px;border-radius:12px;border:2px solid ${active ? m.color : '#394566'};background:${active ? m.color : '#0d1220'};color:${active ? '#0f172a' : '#f8fafc'};font-size:16px;font-weight:800;cursor:pointer;">
                    ${safeText(m.label)}
                  </button>
                `;
              }).join('')}
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <input type="date" id="attDateInput" value="${safeText(s.attendance.date)}" style="font-size:15px;padding:8px 12px;" />
              <button type="button" id="attRefreshBtn" style="padding:9px 14px;border-radius:12px;border:1px solid #394566;background:#0d1220;color:#fff;font-size:14px;font-weight:800;cursor:pointer;">새로고침</button>
              <button type="button" id="attLockBtn" style="padding:9px 14px;border-radius:12px;border:1px solid #394566;background:#0d1220;color:#fff;font-size:14px;font-weight:800;cursor:pointer;">잠금</button>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:10px;">
            ${names.map(name => {
              const mark = String(s.attendance.records[name] || '').trim();
              const vis = getAttendanceVisual(mark);
              return `
                <button type="button" data-att-name="${safeText(name)}" style="min-height:78px;padding:12px;border-radius:15px;border:1.5px solid ${vis.border};background:${vis.bg};color:#fff;cursor:pointer;display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;transition:border-color 0.12s,background 0.12s;">
                  <span class="att-status-text" style="font-size:13px;color:${vis.labelColor};font-weight:800;">${vis.text}</span>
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
      el.innerHTML = `<div style="padding:28px;text-align:center;font-size:19px;color:#94a3b8;">출석부를 불러오는 중이에요…</div>`;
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
            <div><small style="color:#38bdf8;font-weight:800;">FACE ATTENDANCE QUEUE</small><h2 style="margin:2px 0;font-size:28px;">얼굴 출석 대기 명단</h2><p style="margin:0;color:#94a3b8;font-size:15px;">아이들이 인식되어 대기 중이에요. 선택한 인원만 타임을 지정합니다.</p></div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><input type="date" id="faceQueueDate" value="${safeText(s.attendance.date)}" style="font-size:15px;padding:8px 12px;"><button type="button" id="faceQueueRefresh" style="padding:9px 14px;border-radius:12px;border:1px solid #394566;background:#0d1220;color:#fff;font-size:14px;font-weight:800;cursor:pointer;">새로고침</button><a href="/face-kiosk" target="_blank" rel="noopener" style="padding:10px 14px;border-radius:12px;background:#182035;border:1px solid #394566;color:#fff;font-weight:800;text-decoration:none;">입구 키오스크 열기</a></div>
          </div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:14px;margin-bottom:14px;border-radius:16px;background:#182035;border:1px solid #2a334d;">
            <button type="button" id="faceSelectAll" style="padding:10px 14px;border-radius:12px;border:1px solid #394566;background:#0d1220;color:#fff;font-weight:800;">${waiting.length && waiting.every(entry => selected.has(entry.id)) ? '선택 해제' : '대기자 전체 선택'}</button>
            <label for="faceQueueMark" style="color:#cbd5e1;font-weight:800;">선택한 학생 타임:</label>
            <select id="faceQueueMark" style="font-size:16px;padding:10px 14px;border-radius:12px;background:#0d1220;color:#fff;border:1px solid #394566;">${ATT_MODES.filter(mode => ['2','3','4','5'].includes(mode.mark)).map(mode => `<option value="${mode.mark}">${safeText(mode.label)}</option>`).join('')}</select>
            <button type="button" id="faceAssignBtn" ${selected.size ? '' : 'disabled'} style="padding:11px 18px;border-radius:12px;border:0;background:${selected.size ? '#4ade80' : '#394566'};color:${selected.size ? '#092016' : '#94a3b8'};font-size:16px;font-weight:900;cursor:${selected.size ? 'pointer' : 'not-allowed'};">${selected.size}명 타임 배정·출석 기록</button>
            <button type="button" id="faceQueueLock" style="margin-left:auto;padding:9px 14px;border-radius:12px;border:1px solid #394566;background:#0d1220;color:#fff;font-size:14px;font-weight:800;cursor:pointer;">잠금</button>
          </div>
          ${s.faceQueue.error ? `<div style="color:#fb7185;padding:10px 0;">${safeText(s.faceQueue.error)}</div>` : ''}
          <h3 style="margin:16px 0 10px;">대기 중 · ${waiting.length}명</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;">
            ${waiting.map(entry => `<label style="display:flex;align-items:center;gap:12px;min-height:76px;padding:14px;border-radius:15px;border:1.5px solid ${selected.has(entry.id) ? '#4ade80' : '#394566'};background:${selected.has(entry.id) ? 'rgba(74,222,128,.12)' : '#182035'};cursor:pointer;"><input type="checkbox" data-face-queue-id="${safeText(entry.id)}" ${selected.has(entry.id) ? 'checked' : ''} style="width:22px;height:22px;accent-color:#4ade80;"><span><b style="display:block;font-size:18px;">${safeText(entry.studentName)}</b><small style="color:#94a3b8;">도착 ${safeText(String(entry.arrivedAt || '').slice(11,16))}</small></span></label>`).join('') || '<div style="color:#94a3b8;padding:16px;">현재 대기 중인 학생이 없어요.</div>'}
          </div>
          ${assigned.length ? `<h3 style="margin:22px 0 10px;">오늘 배정 완료 · ${assigned.length}명</h3><div style="display:flex;gap:8px;flex-wrap:wrap;">${assigned.map(entry => `<span style="padding:9px 12px;border-radius:12px;background:#182035;border:1px solid #394566;color:#cbd5e1;">${safeText(entry.studentName)} · ${safeText(ATT_MODES.find(mode => mode.mark === entry.mark)?.label || entry.mark)}</span>`).join('')}</div>` : ''}
          <p style="margin-top:18px;color:#94a3b8;font-size:14px;">타임을 지정하지 않은 친구는 계속 대기 상태로 남습니다. 나중에 선택해 배정할 수 있어요.</p>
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
      el.innerHTML = '<div style="padding:28px;text-align:center;font-size:19px;color:#94a3b8;">얼굴 출석 대기 명단을 불러오는 중이에요…</div>';
      ensureFaceQueueData(true).then(() => { if (classTools.tab === 'facequeue') paintQueue(); }).catch(error => {
        if (error.code === 401) drawClassToolContent();
        else { s.faceQueue.error = error.message; paintQueue(); }
      });
      break;
    }

    case 'spec': {
      if (!s.auth.token) {
        renderPinGate(el, '스펙쌓기', '출석부 명단과 스펙 스티커판을 열려면 코치 PIN을 입력해 주세요.', () => drawClassToolContent());
        return;
      }
      const paintSpec = () => {
        const q = s.spec.filter.trim().toLowerCase();
        const filtered = q
          ? s.spec.students.filter(st => st.name.toLowerCase().includes(q))
          : s.spec.students;

        const rankLimit = Math.max(1, Math.min(50, Number(s.spec.rankLimit) || 10));
        const ranked = [...s.spec.students]
          .filter(st => st.entries.length > 0)
          .sort((a, b) => b.entries.length - a.entries.length || a.name.localeCompare(b.name, 'ko'))
          .slice(0, rankLimit);

        const ed = s.spec.editing;
        const editorHtml = ed ? `
          <div style="margin-bottom:14px;padding:14px;border-radius:16px;background:#182035;border:1.5px solid #38bdf8;display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <b style="font-size:19px;color:#fde047;">${safeText(ed.studentName)}</b>
            <input id="specLabelInput" style="font-size:16px;padding:10px 14px;" placeholder="내용 (예: 1품, 피구, 키즈카페)" value="${safeText(ed.label)}" />
            <input id="specDateInput" style="width:115px;font-size:16px;padding:10px 12px;" placeholder="날짜 (예: 26.12)" value="${safeText(ed.date)}" />
            <button type="button" id="specSaveEntryBtn" style="padding:10px 18px;border-radius:12px;border:none;background:#fde047;color:#0f172a;font-size:16px;font-weight:800;cursor:pointer;">저장</button>
            ${ed.id ? `<button type="button" id="specDeleteEntryBtn" style="padding:10px 14px;border-radius:12px;border:1px solid #fb7185;background:#2a1724;color:#fda4af;font-size:15px;font-weight:700;cursor:pointer;">삭제</button>` : ''}
            <button type="button" id="specCancelEntryBtn" style="padding:10px 14px;border-radius:12px;border:1px solid #394566;background:#121726;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">취소</button>
          </div>
        ` : '';

        el.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
            <div>
              <small style="color:#38bdf8;font-weight:800;">SPEC STICKER BOARD${s.spec.monthTab ? ` · ${safeText(s.spec.monthTab)} 명단` : ''}</small>
              <h2 style="margin:2px 0;font-size:28px;">스펙쌓기</h2>
              <p style="margin:0;color:#94a3b8;font-size:15px;">이름 옆 + 칸을 눌러 내용과 날짜만 간단히 추가·수정하세요.</p>
            </div>
            <b style="padding:10px 16px;border-radius:14px;background:#182035;border:1px solid #38bdf8;color:#38bdf8;font-size:20px;">${filtered.length}명</b>
          </div>

          <!-- 상단 스펙 순위표 (순위 개수 조절 가능) -->
          <div style="margin-bottom:16px;padding:16px;border-radius:18px;background:#182035;border:1.5px solid #2f3a59;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
              <div style="font-size:19px;font-weight:800;color:#fde047;">🏆 스펙 순위 (상위 ${rankLimit}등)</div>
              <div style="display:flex;align-items:center;gap:8px;">
                <label style="font-size:14px;color:#cbd5e1;font-weight:700;">표시 순위:</label>
                <input id="specRankLimitInput" type="number" min="1" max="50" value="${rankLimit}" style="width:72px;padding:6px 8px;text-align:center;font-size:15px;" />
                <span style="font-size:14px;color:#94a3b8;">등까지</span>
              </div>
            </div>
            ${ranked.length ? `
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;">
                ${ranked.map((st, idx) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:12px;background:#0d1220;border:1px solid ${idx < 3 ? '#fde047' : '#2a334d'};">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                      <b style="color:${idx < 3 ? '#fde047' : '#38bdf8'};font-size:16px;">${idx + 1}등</b>
                      <span style="font-size:15px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${safeText(st.name)}</span>
                    </div>
                    <b style="color:#7dd3fc;font-size:15px;flex-shrink:0;">${st.entries.length}개</b>
                  </div>
                `).join('')}
              </div>
            ` : `<div style="color:#94a3b8;font-size:14px;">아직 등록된 스펙 기록이 없어요.</div>`}
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
            <input id="specSearchInput" style="font-size:16px;padding:10px 14px;" placeholder="이름 검색" value="${safeText(s.spec.filter)}" />
            <div style="display:flex;gap:8px;">
              <button type="button" id="specReloadBtn" style="padding:10px 16px;border-radius:12px;border:1px solid #394566;background:#182035;color:#fff;font-size:15px;font-weight:800;cursor:pointer;">새로고침</button>
              <button type="button" id="specLockBtn" style="padding:10px 16px;border-radius:12px;border:1px solid #394566;background:#182035;color:#fff;font-size:15px;font-weight:800;cursor:pointer;">잠금</button>
            </div>
          </div>
          ${editorHtml}
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px;">
            ${filtered.map(st => `
              <div style="display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:16px;background:#182035;border:1px solid #2a334d;">
                <div style="font-size:20px;font-weight:800;color:#fff;min-width:86px;flex-shrink:0;">${safeText(st.name)}</div>
                <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;flex:1;">
                  ${st.entries.map((ent, idx) => `
                    <button type="button" data-edit-student="${safeText(st.name)}" data-edit-index="${idx}" style="display:inline-flex;flex-direction:column;align-items:center;padding:6px 12px;border-radius:12px;background:#121726;border:1px solid #38bdf8;color:#fff;cursor:pointer;">
                      <b style="font-size:14px;">${safeText(ent.label)}</b>
                      <small style="font-size:12px;color:#fde047;">${safeText(ent.date || '')}</small>
                    </button>
                  `).join('')}
                  <button type="button" data-add-student="${safeText(st.name)}" style="width:40px;height:40px;border-radius:50%;border:1.5px dashed #38bdf8;background:#121726;color:#38bdf8;font-size:22px;font-weight:900;cursor:pointer;">+</button>
                </div>
              </div>
            `).join('')}
          </div>
        `;

        $('#specRankLimitInput').onchange = (e) => {
          s.spec.rankLimit = Math.max(1, Math.min(50, Number(e.target.value) || 10));
          paintSpec();
        };
        $('#specSearchInput').oninput = (e) => { s.spec.filter = e.target.value; paintSpec(); };
        $('#specReloadBtn').onclick = () => { s.spec.loaded = false; s.spec.editing = null; drawClassToolContent(); };
        $('#specLockBtn').onclick = () => { setSpecToken(''); s.spec.loaded = false; s.spec.editing = null; drawClassToolContent(); };

        el.querySelectorAll('[data-add-student]').forEach(btn => {
          btn.onclick = () => {
            s.spec.editing = { studentName: btn.dataset.addStudent, id: '', label: '', date: defaultShortDate() };
            paintSpec();
            setTimeout(() => $('#specLabelInput')?.focus(), 0);
          };
        });

        el.querySelectorAll('[data-edit-student]').forEach(btn => {
          btn.onclick = () => {
            const name = btn.dataset.editStudent;
            const idx = +btn.dataset.editIndex;
            const target = s.spec.students.find(x => x.name === name);
            const item = target?.entries[idx];
            if (!item) return;
            s.spec.editing = { studentName: name, id: item.id, label: item.label || '', date: item.date || defaultShortDate() };
            paintSpec();
            setTimeout(() => $('#specLabelInput')?.focus(), 0);
          };
        });

        if (ed) {
          const commitSave = async () => {
            const label = ($('#specLabelInput')?.value || '').trim();
            const date = ($('#specDateInput')?.value || '').trim() || defaultShortDate();
            if (!label) { toast?.('내용을 입력해 주세요.'); return; }
            const payload = { studentName: ed.studentName, date, kind: '스펙', title: label, result: '', memo: '' };
            try {
              if (ed.id) {
                await specFetch(`/api/spec/records/${encodeURIComponent(ed.id)}`, { method: 'PUT', body: JSON.stringify(payload) });
              } else {
                await specFetch('/api/spec/records', { method: 'POST', body: JSON.stringify(payload) });
              }
              s.spec.editing = null; s.spec.loaded = false;
              playGameSound?.('choose');
              drawClassToolContent();
            } catch (err) {
              if (err.code === 401) drawClassToolContent();
              else toast?.(err.message || '저장 중 오류가 발생했어요.');
            }
          };

          $('#specSaveEntryBtn').onclick = commitSave;
          $('#specLabelInput').onkeydown = (e) => { if (e.key === 'Enter') commitSave(); };
          $('#specDateInput').onkeydown = (e) => { if (e.key === 'Enter') commitSave(); };
          $('#specDeleteEntryBtn')?.addEventListener('click', async () => {
            if (!ed.id) return;
            try {
              await specFetch(`/api/spec/records/${encodeURIComponent(ed.id)}`, { method: 'DELETE' });
              s.spec.editing = null; s.spec.loaded = false;
              drawClassToolContent();
            } catch (err) {
              if (err.code === 401) drawClassToolContent();
              else toast?.(err.message || '삭제 중 오류가 발생했어요.');
            }
          });
          $('#specCancelEntryBtn').onclick = () => { s.spec.editing = null; paintSpec(); };
        }
      };

      if (s.spec.loaded) { paintSpec(); return; }
      el.innerHTML = `<div style="padding:28px;text-align:center;font-size:19px;color:#94a3b8;">스펙 스티커판을 불러오는 중이에요…</div>`;
      ensureSpecData(true).then(() => { if (classTools.tab === 'spec') paintSpec(); }).catch(err => {
        if (err.code === 401) drawClassToolContent();
        else el.innerHTML = `<div style="padding:24px;text-align:center;color:#fb7185;">명단을 불러오지 못했어요. (${safeText(err.message)})</div>`;
      });
      break;
    }

    case 'teams':
    default: {
      const randomView=s.utility==='random';
      el.innerHTML = `
        ${randomView?`<section class="reference-random"><div class="random-display"><span class="rt-label">랜덤 추첨 · 리스트</span><p class="random-cue">추첨 버튼을 눌러 주세요</p><div id="randomNameResult" class="random-name-result" role="status" aria-live="polite">${safeText(s.teams.drawn||'?')}</div><div id="teamResult" class="random-team-result"></div></div><aside class="random-settings"><div class="random-primary-row"><button type="button" id="drawOneName">추첨!</button><button type="button" id="resetRandomName">처음부터</button></div>`:''}
        <div style="margin-bottom:14px;">
          <h2 style="margin:2px 0;font-size:28px;">${randomView?'참가자 명단':'공평하게 조 나누기'}</h2>
          <p style="margin:0;color:#94a3b8;font-size:15px;">${randomView?'한 줄에 한 명씩 적거나 출석부에서 불러와요.':'오늘 출석한 인원을 타임별로 바로 불러와 조를 나눌 수 있어요.'}</p>
        </div>

        <!-- 출석부 연동 불러오기 바 -->
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px;padding:12px;border-radius:16px;background:#182035;border:1px solid #2a334d;">
          <span style="font-size:14px;font-weight:800;color:#38bdf8;">오늘 출석부 불러오기:</span>
          ${[['ALL', '전체 출석'], ['2', '2시부'], ['3', '3시부'], ['4', '4시부'], ['5', '5시부']].map(([key, label]) => `
            <button type="button" data-load-att="${key}" style="padding:8px 14px;border-radius:11px;border:1.5px solid ${s.teams.sourceFilter===key?'#38bdf8':'#394566'};background:${s.teams.sourceFilter===key?'#38bdf8':'#0d1220'};color:${s.teams.sourceFilter===key?'#0f172a':'#fff'};font-size:15px;font-weight:800;cursor:pointer;">
              ${label}
            </button>
          `).join('')}
        </div>

        <label for="teamNames" style="display:block;font-size:16px;font-weight:800;margin-bottom:6px;">참가자 명단</label>
        <textarea id="teamNames" style="width:100%;min-height:150px;padding:14px;font-size:17px;box-sizing:border-box;">${safeText(s.teams.text)}</textarea>
        ${randomView?'<details class="random-team-options"><summary>조 편성도 함께 사용</summary>':''}
        <div style="display:flex;justify-content:center;align-items:center;gap:14px;flex-wrap:wrap;margin:16px 0;">
          <label style="font-size:17px;font-weight:800;">팀 수 <select id="teamCount" style="font-size:17px;padding:9px 14px;"><option>2</option><option>3</option><option>4</option></select></label>
          <button type="button" id="splitTeams" style="padding:11px 22px;border-radius:13px;border:none;background:#fde047;color:#0f172a;font-size:17px;font-weight:800;cursor:pointer;">섞어서 팀 나누기</button>
          ${randomView?'':`<button type="button" id="drawOneName" style="padding:11px 22px;border-radius:13px;border:1px solid #c38cff;background:linear-gradient(135deg,#3a2b55,#241d37);color:#fff;font-size:17px;font-weight:800;cursor:pointer;">랜덤으로 한 명 뽑기</button>`}
        </div>
        ${randomView?'</details>':''}
        ${randomView?`<label class="random-remove"><input id="randomRemovePicked" type="checkbox" ${s.teams.removePicked?'checked':''}> 뽑힌 친구는 명단에서 빼기</label><p class="rt-audio-note">출석부 · 조 편성 명단을 함께 사용해요.</p></aside></section>`:`<div id="randomNameResult" class="random-name-result" role="status" aria-live="polite">참가자 명단을 입력하거나 출석부에서 불러와 주세요.</div><div id="teamResult" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;"></div>`}
      `;

      $('#teamNames').oninput = (e) => { s.teams.text = e.target.value; };
      if(randomView){$('#resetRandomName').onclick=()=>{s.teams.drawn='';$('#randomNameResult').textContent='?';$('#teamResult').replaceChildren();};$('#randomRemovePicked').onchange=event=>{s.teams.removePicked=event.target.checked;};}

      el.querySelectorAll('[data-load-att]').forEach(btn => {
        btn.onclick = async () => {
          const filterKey = btn.dataset.loadAtt;
          if (!s.auth.token) {
            renderPinGate(el, '출석부 명단 불러오기', '오늘 출석한 인원을 불러오려면 코치 PIN을 입력해 주세요.', () => {
              s.teams.sourceFilter = filterKey;
              drawClassToolContent();
              setTimeout(() => el.querySelector(`[data-load-att="${filterKey}"]`)?.click(), 50);
            });
            return;
          }
          try {
            toast?.('오늘 출석 명단을 불러오는 중이에요…');
            await ensureAttendanceData(todayIsoDate(), true);
            const matched = s.attendance.names.filter(name => {
              const mark = String(s.attendance.records[name] || '').trim();
              if (!mark || mark === '휴') return false;
              if (filterKey === 'ALL') return true;
              return mark === filterKey;
            });
            s.teams.sourceFilter = filterKey;
            s.teams.text = matched.join('\n');
            drawClassToolContent();
            if (!matched.length) toast?.('해당 타임에 출석 체크된 인원이 아직 없어요.');
            else toast?.(`${matched.length}명을 불러왔어요.`);
          } catch (err) {
            if (err.code === 401) drawClassToolContent();
            else toast?.(err.message || '출석부를 불러오지 못했어요.');
          }
        };
      });

      $('#drawOneName').onclick = () => {
        const names = Array.from(new Set($('#teamNames').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean)));
        if (!names.length) { toast('먼저 참가자 이름을 입력하거나 출석부에서 불러와 주세요.'); return; }
        const selected = names[Math.floor(Math.random() * names.length)];
        s.teams.drawn=selected;
        $('#randomNameResult').textContent = randomView?selected:`오늘 뽑힌 친구 · ${selected}`;
        if(randomView&&s.teams.removePicked){s.teams.text=names.filter(name=>name!==selected).join('\n');$('#teamNames').value=s.teams.text;}
        window.playGameSound?.('draw');
      };

      $('#splitTeams').onclick = () => {
        const names = $('#teamNames').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
        if (names.length < 2) { toast('두 명 이상 입력해 주세요.'); return; }
        const n = +$('#teamCount').value;
        for (let i = names.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [names[i], names[j]] = [names[j], names[i]];
        }
        const groups = Array.from({ length: n }, () => []);
        names.forEach((x, i) => groups[i % n].push(x));
        $('#teamResult').innerHTML = groups.map((g, i) => `
          <article style="padding:16px;border-radius:16px;background:#182035;border:1px solid #2a334d;"><b style="display:block;font-size:21px;color:#fde047;margin-bottom:6px;">팀 ${i + 1} (${g.length}명)</b><span style="font-size:17px;">${g.map(esc).join(' · ')}</span></article>
        `).join('');
        window.playGameSound?.('draw');
      };
      break;
    }
  }
}

function stopNoiseMeter() {
  cancelAnimationFrame(classTools.noise.raf);
  classTools.noise.stream?.getTracks().forEach(t => t.stop());
  classTools.noise.stream = null;
  classTools.noise.ctx?.close();
  classTools.noise.ctx = null;
  classTools.noise.raf = 0;
}

window.addEventListener('beforeunload', () => { stopNoiseMeter(); window.DojangPoomsaeStudio?.stopSpeaking?.(); });
function stopClassToolSessions() { stopNoiseMeter(); window.DojangPoomsaeStudio?.stopSpeaking?.(); }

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
    if (!st.mode) {
      stopSpeaking();
      el.innerHTML = `
        <div style="padding:24px;border-radius:22px;background:#121726;border:1px solid #2a334d;color:#fff;">
          <h2 style="margin:0 0 6px;font-size:28px;">수요일 품새</h2>
          <p style="margin:0 0 18px;color:#94a3b8;font-size:16px;">원하는 항목을 눌러 들어가세요.</p>
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;">
            <button type="button" data-pm="quiz" style="padding:28px 18px;border-radius:18px;border:1.5px solid #2f3a59;background:#182035;color:#fff;font-size:23px;font-weight:800;cursor:pointer;">🧠 품새 퀴즈</button>
            <button type="button" data-pm="learn" style="padding:28px 18px;border-radius:18px;border:1.5px solid #2f3a59;background:#182035;color:#fff;font-size:23px;font-weight:800;cursor:pointer;">🥋 품새 배우기</button>
            <button type="button" data-pm="listen" style="padding:28px 18px;border-radius:18px;border:1.5px solid #2f3a59;background:#182035;color:#fff;font-size:23px;font-weight:800;cursor:pointer;">👂 듣고 맞추기</button>
          </div>
        </div>
      `;
      el.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => {
        st.mode = b.dataset.pm;
        st.learnSub = null;
        if (st.mode === 'quiz') pickQuiz();
        if (st.mode === 'listen') pickListen();
        mount(el);
      });
      return;
    }

    const top = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
        <button type="button" id="pmBack" style="padding:9px 14px;border-radius:12px;border:1px solid #394566;background:#182035;color:#fde047;font-size:15px;font-weight:800;cursor:pointer;">← 품새 메뉴</button>
        ${[['quiz','품새 퀴즈'],['learn','품새 배우기'],['listen','듣고 맞추기']].map(([m, label]) => `
          <button type="button" data-pm="${m}" style="padding:9px 14px;border-radius:12px;border:1.5px solid ${st.mode===m?'#38bdf8':'#2f3a59'};background:${st.mode===m?'#38bdf8':'#182035'};color:${st.mode===m?'#0f172a':'#fff'};font-size:15px;font-weight:800;cursor:pointer;">${label}</button>
        `).join('')}
      </div>
    `;

    if (st.mode === 'learn') {
      if (!st.learnSub) {
        el.innerHTML = `
          <div style="padding:24px;border-radius:22px;background:#121726;border:1px solid #2a334d;color:#fff;">
            ${top}
            <h2 style="margin:0 0 8px;font-size:28px;">품새 배우기</h2>
            <p style="margin:0 0 18px;color:#94a3b8;font-size:16px;">기본동작 또는 품새(태극 1장~8장)를 선택하면 큰 화면으로 열립니다.</p>
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;">
              <button type="button" data-learn-sub="basics" style="padding:36px 20px;border-radius:20px;border:1.5px solid #2f3a59;background:#182035;color:#fff;cursor:pointer;text-align:center;">
                <div style="font-size:36px;margin-bottom:8px;">✊</div>
                <div style="font-size:26px;font-weight:800;margin-bottom:6px;">기본동작</div>
                <div style="font-size:15px;color:#94a3b8;">서기 · 지르기 · 찌르기 · 치기 · 차기 · 막기</div>
              </button>
              <button type="button" data-learn-sub="poomsae" style="padding:36px 20px;border-radius:20px;border:1.5px solid #2f3a59;background:#182035;color:#fff;cursor:pointer;text-align:center;">
                <div style="font-size:36px;margin-bottom:8px;">🥋</div>
                <div style="font-size:26px;font-weight:800;margin-bottom:6px;">품새 (태극 1장~8장)</div>
                <div style="font-size:15px;color:#94a3b8;">1번부터 끝번까지 전체 동작 순서 보기</div>
              </button>
            </div>
          </div>
        `;
        el.querySelectorAll('[data-learn-sub]').forEach(b => b.onclick = () => {
          st.learnSub = b.dataset.learnSub;
          mount(el);
        });
      } else if (st.learnSub === 'basics') {
        const cats = ['전체', '서기동작', '지르기 동작', '찌르기 동작', '치기 동작', '차기 동작', '막기 동작'];
        const items = st.cat === '전체' ? st.basics : st.basics.filter(x => x.category === st.cat);
        const ed = st.basics.find(x => x.id === st.editId) || null;
        el.innerHTML = `
          <div style="padding:22px;border-radius:22px;background:#121726;border:1px solid #2a334d;color:#fff;">
            ${top}
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
              <h2 style="margin:0;font-size:28px;">기본동작</h2>
              <button type="button" id="learnSubBackBtn" style="padding:9px 14px;border-radius:10px;border:1px solid #394566;background:#182035;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">← 기본동작 / 품새 선택으로</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
              ${cats.map(c => `<button type="button" data-c="${c}" style="padding:8px 14px;border-radius:999px;border:1px solid #394566;background:${st.cat===c?'#38bdf8':'#182035'};color:${st.cat===c?'#0f172a':'#fff'};font-size:14px;font-weight:800;cursor:pointer;">${c}</button>`).join('')}
            </div>
            <div class="poomsae-basic-grid">
              ${items.map(x => `
                <div class="poomsae-basic-card">
                  <div class="poomsae-basic-category">${safeText(x.category)}</div>
                  <div class="poomsae-basic-name">${safeText(x.name)}</div>
                  <div class="poomsae-basic-tip">${safeText(x.tip)}</div>
                  <button type="button" data-ed="${x.id}" style="padding:6px 11px;border-radius:9px;border:1px solid #394566;background:#121726;color:#fff;font-size:13px;font-weight:700;cursor:pointer;">수정</button>
                  <button type="button" data-rm="${x.id}" style="padding:6px 11px;border-radius:9px;border:1px solid #f87171;background:#2a1724;color:#fca5a5;font-size:13px;font-weight:700;cursor:pointer;">삭제</button>
                </div>
              `).join('')}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <select id="bCat" style="padding:10px;font-size:15px;">${cats.slice(1).map(c => `<option ${(ed?.category||'서기동작')===c?'selected':''}>${c}</option>`).join('')}</select>
              <input id="bName" placeholder="동작 이름" value="${ed?.name||''}" style="padding:10px;font-size:15px;">
              <input id="bTip" placeholder="설명" value="${ed?.tip||''}" style="padding:10px;font-size:15px;flex:1;">
              <button type="button" id="bSave" style="padding:10px 16px;border-radius:12px;border:none;background:#fde047;color:#0f172a;font-size:16px;font-weight:800;cursor:pointer;">${ed?'수정 저장':'추가'}</button>
            </div>
          </div>
        `;
        el.querySelector('#learnSubBackBtn').onclick = () => { st.learnSub = null; mount(el); };
        el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { st.cat = b.dataset.c; mount(el); });
        el.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { st.editId = b.dataset.ed; mount(el); });
        el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { st.basics = st.basics.filter(x => x.id !== b.dataset.rm); saveBasics(st.basics); mount(el); });
        el.querySelector('#bSave').onclick = () => {
          const category = el.querySelector('#bCat').value, name = (el.querySelector('#bName').value || '').trim(), tip = (el.querySelector('#bTip').value || '').trim() || '정확한 자세로 연습해요.';
          if (!name) return;
          if (ed) { ed.category = category; ed.name = name; ed.tip = tip; st.editId = ''; }
          else st.basics.push({ id: 'b_' + Date.now(), category, name, tip });
          saveBasics(st.basics); mount(el);
        };
      } else {
        const cur = POOMSAE_SEQUENCES[st.selectedPoomsaeIdx] || POOMSAE_SEQUENCES[0];
        el.innerHTML = `
          <div style="padding:22px;border-radius:22px;background:#121726;border:1px solid #2a334d;color:#fff;">
            ${top}
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
              <h2 style="margin:0;font-size:28px;">${cur.name} 전체 동작 (1번~${cur.moves.length}번)</h2>
              <button type="button" id="learnSubBackBtn" style="padding:9px 14px;border-radius:10px;border:1px solid #394566;background:#182035;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">← 기본동작 / 품새 선택으로</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
              ${POOMSAE_SEQUENCES.map((p, idx) => `
                <button type="button" data-pick-poom="${idx}" style="padding:9px 14px;border-radius:12px;border:1.5px solid ${st.selectedPoomsaeIdx===idx?'#38bdf8':'#2f3a59'};background:${st.selectedPoomsaeIdx===idx?'#38bdf8':'#182035'};color:${st.selectedPoomsaeIdx===idx?'#0f172a':'#fff'};font-size:15px;font-weight:800;cursor:pointer;">${p.name}</button>
              `).join('')}
            </div>
            <div class="poomsae-move-grid">
              ${cur.moves.map((m, idx) => `
                <div class="poomsae-move-card">
                  <span class="poomsae-move-no">${idx + 1}</span>
                  <span class="poomsae-move-name">${safeText(m)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        `;
        el.querySelector('#learnSubBackBtn').onclick = () => { st.learnSub = null; mount(el); };
        el.querySelectorAll('[data-pick-poom]').forEach(b => b.onclick = () => {
          st.selectedPoomsaeIdx = +b.dataset.pickPoom;
          mount(el);
        });
      }
    } else if (st.mode === 'listen') {
      if (!st.listen) pickListen();
      el.innerHTML = `
        <div style="padding:24px;border-radius:22px;background:#121726;border:1px solid #2a334d;color:#fff;text-align:center;">
          ${top}
          <h2 style="margin:0 0 8px;font-size:28px;">듣고 맞추기</h2>
          <p style="margin:0 0 18px;color:#94a3b8;font-size:16px;">소리 듣기를 누르면 랜덤 품새의 1번 동작부터 차례대로 읽어줍니다. 몇 장인지 맞춰보세요!</p>
          <div style="display:flex;justify-content:center;gap:10px;margin-bottom:18px;">
            <button type="button" id="sndPlay" style="padding:15px 26px;border-radius:15px;border:none;background:#38bdf8;color:#0f172a;font-size:21px;font-weight:800;cursor:pointer;">🔊 소리 듣기</button>
            <button type="button" id="sndStop" style="padding:15px 20px;border-radius:15px;border:1px solid #394566;background:#182035;color:#fff;font-size:17px;font-weight:700;cursor:pointer;">⏹ 멈추기</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;max-width:580px;margin:0 auto 16px;">
            ${st.listenOpts.map(n => `
              <button type="button" data-g="${n}" style="padding:16px;border-radius:14px;border:1.5px solid #2f3a59;background:#182035;color:#fff;font-size:21px;font-weight:800;cursor:pointer;">${n}</button>
            `).join('')}
          </div>
          <div style="min-height:30px;font-size:21px;font-weight:800;color:#fde047;">${st.listenMsg}</div>
          <button type="button" id="sndNext" style="margin-top:12px;padding:12px 22px;border-radius:12px;border:none;background:#fde047;color:#0f172a;font-size:17px;font-weight:800;cursor:pointer;">다음 문제</button>
        </div>
      `;
      el.querySelector('#sndPlay').onclick = () => speakPoomsaeMoves(st.listen);
      el.querySelector('#sndStop').onclick = stopSpeaking;
      el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
        stopSpeaking();
        st.listenMsg = b.dataset.g === st.listen.name
          ? `정답이에요! (${st.listen.name})`
          : `아쉬워요, 정답은 ${st.listen.name}이에요.`;
        mount(el);
      });
      el.querySelector('#sndNext').onclick = () => { pickListen(); mount(el); };
    } else {
      if (!st.quiz) pickQuiz();
      el.innerHTML = `
        <div style="padding:24px;border-radius:22px;background:#121726;border:1px solid #2a334d;color:#fff;text-align:center;">
          ${top}
          <h2 style="margin:0 0 12px;font-size:28px;">품새 퀴즈</h2>
          <div style="font-size:26px;font-weight:800;color:#fde047;margin-bottom:18px;">${st.quiz.q}</div>
          <div style="display:grid;gap:11px;max-width:620px;margin:0 auto;">
            ${st.quiz.options.map((o, i) => `
              <button type="button" data-qo="${i}" style="padding:15px;border-radius:14px;border:1.5px solid #2f3a59;background:#182035;color:#fff;font-size:18px;font-weight:700;cursor:pointer;">${o}</button>
            `).join('')}
          </div>
          <div style="min-height:30px;margin-top:14px;font-size:21px;font-weight:800;color:#38bdf8;">
            ${st.ans === null ? '' : (st.ans === st.quiz.answerIndex ? '정답이에요!' : `정답은 '${st.quiz.options[st.quiz.answerIndex]}'예요.`)}
          </div>
          <button type="button" id="qNext" style="margin-top:12px;padding:12px 22px;border-radius:12px;border:none;background:#fde047;color:#0f172a;font-size:17px;font-weight:800;cursor:pointer;">다음 퀴즈</button>
        </div>
      `;
      el.querySelectorAll('[data-qo]').forEach(b => b.onclick = () => { st.ans = +b.dataset.qo; mount(el); });
      el.querySelector('#qNext').onclick = () => { pickQuiz(); mount(el); };
    }

    el.querySelector('#pmBack')?.addEventListener('click', () => { stopSpeaking(); st.mode = null; st.learnSub = null; mount(el); });
    el.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => {
      stopSpeaking();
      st.mode = b.dataset.pm;
      st.learnSub = null;
      if (st.mode === 'quiz') pickQuiz();
      if (st.mode === 'listen') pickListen();
      mount(el);
    });
  }

  window.DojangPoomsaeStudio = { mount, stopSpeaking, resetMode: () => { stopSpeaking(); st.mode = null; st.learnSub = null; } };
})();
