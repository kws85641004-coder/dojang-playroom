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
    editing: null
  },
  attendance: {
    loaded: false,
    loading: false,
    error: '',
    date: todayIsoDate(),
    names: [],
    records: {}
  }
};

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
        <small>COACH AUTH</small>
        <h2>${safeText(title)}</h2>
        <p>${safeText(subtitle)}</p>
      </div>
    </div>
    <div class="quiz-card" style="max-width:440px;">
      <div class="quiz-question" style="font-size:22px;">코치 비밀번호(PIN)를 입력해 주세요</div>
      <div style="display:flex;gap:8px;justify-content:center;margin:14px 0;">
        <input id="coachPinInput" type="password" inputmode="numeric" placeholder="PIN 입력" class="spec-inline-input" style="width:180px;text-align:center;font-size:20px;letter-spacing:4px;" />
        <button class="tool-primary" id="coachPinSubmit">열기</button>
      </div>
      <div id="coachPinError" class="quiz-result" style="color:#fa7d81;"></div>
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
  classTools.attendance.date = dateStr;
  if (classTools.attendance.loading && !force) return;
  classTools.attendance.loading = true;
  try {
    const [rosterRes, attRes] = await Promise.all([
      specFetch('/api/spec/roster'),
      specFetch(`/api/spec/attendance?date=${encodeURIComponent(dateStr)}`)
    ]);
    const names = Array.isArray(rosterRes.names) ? rosterRes.names : [];
    const attMap = attRes.attendance || {};
    const records = {};
    names.forEach(n => { records[n] = Boolean(attMap[n]); });
    classTools.attendance.names = names;
    classTools.attendance.records = records;
    classTools.attendance.loaded = true;
  } finally {
    classTools.attendance.loading = false;
  }
}

function renderClassTools() {
  const r = $('#activityRoot');
  if (!r) return;

  const tabs = [
    ['teams', '🎲', '조 편성'],
    ['attendance', '📋', '출석 체크'],
    ['spec', '🏅', '스펙쌓기']
  ];
  if (!tabs.some(([id]) => id === classTools.tab)) classTools.tab = 'teams';

  r.innerHTML = `
    <h1 class="activity-title">도구함</h1>
    <p class="activity-intro">수업에 필요한 출석·스펙·조 편성 도구를 한눈에 사용해요.</p>
    <section class="dojo-tool-wrap">
      <div class="tool-tabs" style="grid-template-columns:repeat(3,minmax(0,1fr));">
        ${tabs.map(([id, icon, label]) => `
          <button class="tool-tab ${classTools.tab === id ? 'selected' : ''}" data-tool-tab="${id}">
            <span>${icon}</span>${label}
          </button>
        `).join('')}
      </div>
      <div id="toolContent" class="tool-content"></div>
    </section>
  `;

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
      el.innerHTML = `<div class="spec-loading">출석부를 불러오는 중이에요…</div>`;
      ensureAttendanceData(s.attendance.date, true).then(() => {
        if (classTools.tab !== 'attendance') return;
        const names = s.attendance.names;
        const presentCount = names.filter(n => s.attendance.records[n]).length;
        el.innerHTML = `
          <div class="tool-heading">
            <div>
              <small>ATTENDANCE CHECK</small>
              <h2>도장 출석 체크</h2>
              <p>이름을 눌러 오늘 출석을 바로 체크하세요. (시트에 자동 저장)</p>
            </div>
            <b class="tool-score">출석 ${presentCount}/${names.length}명</b>
          </div>
          <div class="att-toolbar">
            <input type="date" id="attDateInput" class="att-date-input" value="${safeText(s.attendance.date)}" />
            <div class="tool-actions" style="margin:0">
              <button class="tool-secondary" id="attRefreshBtn">새로고침</button>
              <button class="tool-secondary" id="attLockBtn">잠금</button>
            </div>
          </div>
          <div class="att-grid">
            ${names.map(name => {
              const isPresent = Boolean(s.attendance.records[name]);
              return `
                <button class="att-btn ${isPresent ? 'present' : ''}" data-att-name="${safeText(name)}">
                  <span>${isPresent ? '✅ 출석' : '○ 대기'}</span>
                  <b>${safeText(name)}</b>
                </button>
              `;
            }).join('')}
          </div>
        `;
        $('#attDateInput').onchange = (e) => {
          s.attendance.date = e.target.value || todayIsoDate();
          drawClassToolContent();
        };
        $('#attRefreshBtn').onclick = () => drawClassToolContent();
        $('#attLockBtn').onclick = () => { setSpecToken(''); drawClassToolContent(); };
        el.querySelectorAll('[data-att-name]').forEach(btn => {
          btn.onclick = async () => {
            const name = btn.dataset.attName;
            const nextVal = !s.attendance.records[name];
            s.attendance.records[name] = nextVal;
            btn.classList.toggle('present', nextVal);
            btn.querySelector('span').textContent = nextVal ? '✅ 출석' : '○ 대기';
            const cnt = names.filter(n => s.attendance.records[n]).length;
            const scoreEl = el.querySelector('.tool-score');
            if (scoreEl) scoreEl.textContent = `출석 ${cnt}/${names.length}명`;
            playGameSound?.('choose');
            try {
              await specFetch('/api/spec/attendance', {
                method: 'POST',
                body: JSON.stringify({ date: s.attendance.date, studentName: name, present: nextVal })
              });
            } catch (err) {
              if (err.code === 401) drawClassToolContent();
              else toast?.('시트 저장 중 오류가 발생했어요.');
            }
          };
        });
      }).catch(err => {
        if (err.code === 401) drawClassToolContent();
        else el.innerHTML = `<div class="spec-loading">출석부를 불러오지 못했어요. (${safeText(err.message)})</div>`;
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

        const ed = s.spec.editing;
        const editorHtml = ed ? `
          <div class="spec-editor-box" id="specEditorBox">
            <b>${safeText(ed.studentName)}</b>
            <input id="specLabelInput" class="spec-inline-input" placeholder="내용 (예: 1품, 피구, 키즈카페)" value="${safeText(ed.label)}" />
            <input id="specDateInput" class="spec-inline-input" style="width:105px" placeholder="날짜 (예: 26.12)" value="${safeText(ed.date)}" />
            <button class="tool-primary" id="specSaveEntryBtn">저장</button>
            ${ed.id ? `<button class="tool-secondary" id="specDeleteEntryBtn">삭제</button>` : ''}
            <button class="tool-secondary" id="specCancelEntryBtn">취소</button>
          </div>
        ` : '';

        el.innerHTML = `
          <div class="tool-heading">
            <div>
              <small>SPEC STICKER BOARD${s.spec.monthTab ? ` · ${safeText(s.spec.monthTab)} 명단` : ''}</small>
              <h2>스펙쌓기</h2>
              <p>이름 옆 + 칸을 눌러 내용과 날짜만 간단히 추가·수정하세요.</p>
            </div>
            <b class="tool-score">${filtered.length}명</b>
          </div>
          <div class="spec-board-toolbar">
            <input id="specSearchInput" class="spec-search-input" placeholder="이름 검색" value="${safeText(s.spec.filter)}" />
            <div class="tool-actions" style="margin:0">
              <button class="tool-secondary" id="specReloadBtn">새로고침</button>
              <button class="tool-secondary" id="specLockBtn">잠금</button>
            </div>
          </div>
          ${editorHtml}
          <div class="spec-sticker-grid">
            ${filtered.map(st => `
              <div class="spec-student-row">
                <div class="spec-student-name">${safeText(st.name)}</div>
                <div class="spec-slots">
                  ${st.entries.map((ent, idx) => `
                    <button class="spec-badge" data-edit-student="${safeText(st.name)}" data-edit-index="${idx}" title="눌러서 수정">
                      <b>${safeText(ent.label)}</b>
                      <small>${safeText(ent.date || '')}</small>
                    </button>
                  `).join('')}
                  <button class="spec-add-slot" data-add-student="${safeText(st.name)}" title="내용 추가">+</button>
                </div>
              </div>
            `).join('')}
          </div>
        `;

        $('#specSearchInput').oninput = (e) => {
          s.spec.filter = e.target.value;
          paintSpec();
        };

        $('#specReloadBtn').onclick = () => {
          s.spec.loaded = false;
          s.spec.editing = null;
          drawClassToolContent();
        };

        $('#specLockBtn').onclick = () => {
          setSpecToken('');
          s.spec.loaded = false;
          s.spec.editing = null;
          drawClassToolContent();
        };

        el.querySelectorAll('[data-add-student]').forEach(btn => {
          btn.onclick = () => {
            s.spec.editing = {
              studentName: btn.dataset.addStudent,
              id: '',
              label: '',
              date: defaultShortDate()
            };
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
            s.spec.editing = {
              studentName: name,
              id: item.id,
              label: item.label || '',
              date: item.date || defaultShortDate()
            };
            paintSpec();
            setTimeout(() => $('#specLabelInput')?.focus(), 0);
          };
        });

        if (ed) {
          const commitSave = async () => {
            const label = ($('#specLabelInput')?.value || '').trim();
            const date = ($('#specDateInput')?.value || '').trim() || defaultShortDate();
            if (!label) {
              toast?.('내용을 입력해 주세요.');
              return;
            }
            const payload = {
              studentName: ed.studentName,
              date,
              kind: '스펙',
              title: label,
              result: '',
              memo: ''
            };
            try {
              if (ed.id) {
                await specFetch(`/api/spec/records/${encodeURIComponent(ed.id)}`, {
                  method: 'PUT',
                  body: JSON.stringify(payload)
                });
              } else {
                await specFetch('/api/spec/records', {
                  method: 'POST',
                  body: JSON.stringify(payload)
                });
              }
              s.spec.editing = null;
              s.spec.loaded = false;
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
              s.spec.editing = null;
              s.spec.loaded = false;
              drawClassToolContent();
            } catch (err) {
              if (err.code === 401) drawClassToolContent();
              else toast?.(err.message || '삭제 중 오류가 발생했어요.');
            }
          });
          $('#specCancelEntryBtn').onclick = () => {
            s.spec.editing = null;
            paintSpec();
          };
        }
      };

      if (s.spec.loaded) {
        paintSpec();
        return;
      }
      el.innerHTML = `<div class="spec-loading">스펙 스티커판을 불러오는 중이에요…</div>`;
      ensureSpecData(true).then(() => {
        if (classTools.tab === 'spec') paintSpec();
      }).catch(err => {
        if (err.code === 401) drawClassToolContent();
        else el.innerHTML = `<div class="spec-loading">명단을 불러오지 못했어요. (${safeText(err.message)})</div>`;
      });
      break;
    }

    case 'teams':
    default: {
      el.innerHTML = `
        <div class="tool-heading"><div><small>FAIR TEAM DRAW</small><h2>공평하게 조 나누기</h2><p>이름이나 별명을 한 줄에 하나씩 입력해 섞어보세요.</p></div></div>
        <label class="tool-label" for="teamNames">참가자</label>
        <textarea id="teamNames" class="tool-textarea" placeholder="예: 태권용사\n별빛 발차기\n...">${Array.from({ length: 8 }, (_, i) => `친구 ${i + 1}`).join('\n')}</textarea>
        <div class="team-options">
          <label>팀 수 <select id="teamCount"><option>2</option><option>3</option><option>4</option></select></label>
          <button class="tool-primary" id="splitTeams">섞어서 팀 나누기</button>
        </div>
        <div id="teamResult" class="team-result"></div>
      `;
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
          <article class="team-result-card"><b>팀 ${i + 1}</b><span>${g.map(esc).join(' · ')}</span></article>
        `).join('');
        playGameSound?.('draw');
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

window.addEventListener('beforeunload', () => { stopNoiseMeter(); });
function stopClassToolSessions() { stopNoiseMeter(); }
