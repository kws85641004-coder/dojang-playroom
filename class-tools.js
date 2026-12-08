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
    <div class="quiz-card" style="max-width:480px;">
      <div class="quiz-question" style="font-size:24px;">코치 비밀번호(PIN)를 입력해 주세요</div>
      <div style="display:flex;gap:10px;justify-content:center;margin:16px 0;">
        <input id="coachPinInput" type="password" inputmode="numeric" placeholder="PIN 입력" style="width:200px;padding:12px;border-radius:12px;border:1px solid #64748b;background:#0f172a;color:#fff;text-align:center;font-size:22px;letter-spacing:4px;" />
        <button class="tool-primary" id="coachPinSubmit" style="font-size:19px;">열기</button>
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
    <h1 class="activity-title" style="font-size:clamp(28px,3.6vw,42px);">도구함</h1>
    <p class="activity-intro" style="font-size:17px;">수업에 필요한 출석·스펙·조 편성 도구를 한눈에 사용해요.</p>
    <section class="dojo-tool-wrap">
      <div class="tool-tabs" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;">
        ${tabs.map(([id, icon, label]) => `
          <button class="tool-tab ${classTools.tab === id ? 'selected' : ''}" data-tool-tab="${id}" style="padding:15px 14px;font-size:18px;">
            <span style="font-size:22px;">${icon}</span>${label}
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
      el.innerHTML = `<div class="spec-loading" style="font-size:20px;">출석부를 불러오는 중이에요…</div>`;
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
            <b class="tool-score" style="font-size:24px;">출석 ${presentCount}/${names.length}명</b>
          </div>
          <div class="att-toolbar">
            <input type="date" id="attDateInput" class="att-date-input" value="${safeText(s.attendance.date)}" style="font-size:17px;padding:10px 14px;" />
            <div class="tool-actions" style="margin:0">
              <button class="tool-secondary" id="attRefreshBtn" style="font-size:17px;">새로고침</button>
              <button class="tool-secondary" id="attLockBtn" style="font-size:17px;">잠금</button>
            </div>
          </div>
          <div class="att-grid" style="grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:12px;">
            ${names.map(name => {
              const isPresent = Boolean(s.attendance.records[name]);
              return `
                <button class="att-btn ${isPresent ? 'present' : ''}" data-att-name="${safeText(name)}" style="min-height:82px;padding:14px;">
                  <span style="font-size:14px;">${isPresent ? '✅ 출석' : '○ 대기'}</span>
                  <b style="font-size:21px;">${safeText(name)}</b>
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
            <b style="font-size:20px;">${safeText(ed.studentName)}</b>
            <input id="specLabelInput" class="spec-inline-input" style="font-size:17px;padding:10px 14px;" placeholder="내용 (예: 1품, 피구, 키즈카페)" value="${safeText(ed.label)}" />
            <input id="specDateInput" class="spec-inline-input" style="width:115px;font-size:17px;padding:10px 12px;" placeholder="날짜 (예: 26.12)" value="${safeText(ed.date)}" />
            <button class="tool-primary" id="specSaveEntryBtn" style="font-size:18px;">저장</button>
            ${ed.id ? `<button class="tool-secondary" id="specDeleteEntryBtn" style="font-size:18px;">삭제</button>` : ''}
            <button class="tool-secondary" id="specCancelEntryBtn" style="font-size:18px;">취소</button>
          </div>
        ` : '';

        el.innerHTML = `
          <div class="tool-heading">
            <div>
              <small>SPEC STICKER BOARD${s.spec.monthTab ? ` · ${safeText(s.spec.monthTab)} 명단` : ''}</small>
              <h2>스펙쌓기</h2>
              <p>이름 옆 + 칸을 눌러 내용과 날짜만 간단히 추가·수정하세요.</p>
            </div>
            <b class="tool-score" style="font-size:24px;">${filtered.length}명</b>
          </div>
          <div class="spec-board-toolbar">
            <input id="specSearchInput" class="spec-search-input" style="font-size:17px;padding:10px 14px;" placeholder="이름 검색" value="${safeText(s.spec.filter)}" />
            <div class="tool-actions" style="margin:0">
              <button class="tool-secondary" id="specReloadBtn" style="font-size:17px;">새로고침</button>
              <button class="tool-secondary" id="specLockBtn" style="font-size:17px;">잠금</button>
            </div>
          </div>
          ${editorHtml}
          <div class="spec-sticker-grid" style="gap:14px;">
            ${filtered.map(st => `
              <div class="spec-student-row" style="padding:14px 16px;">
                <div class="spec-student-name" style="font-size:22px;min-width:86px;">${safeText(st.name)}</div>
                <div class="spec-slots" style="gap:8px;">
                  ${st.entries.map((ent, idx) => `
                    <button class="spec-badge" data-edit-student="${safeText(st.name)}" data-edit-index="${idx}" title="눌러서 수정" style="padding:7px 12px;">
                      <b style="font-size:15px;">${safeText(ent.label)}</b>
                      <small style="font-size:12px;">${safeText(ent.date || '')}</small>
                    </button>
                  `).join('')}
                  <button class="spec-add-slot" data-add-student="${safeText(st.name)}" title="내용 추가" style="width:42px;height:42px;font-size:24px;">+</button>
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
      el.innerHTML = `<div class="spec-loading" style="font-size:20px;">스펙 스티커판을 불러오는 중이에요…</div>`;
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
        <label class="tool-label" for="teamNames" style="font-size:17px;">참가자</label>
        <textarea id="teamNames" class="tool-textarea" style="font-size:18px;min-height:150px;" placeholder="예: 태권용사\n별빛 발차기\n...">${Array.from({ length: 8 }, (_, i) => `친구 ${i + 1}`).join('\n')}</textarea>
        <div class="team-options">
          <label style="font-size:18px;">팀 수 <select id="teamCount" style="font-size:18px;padding:10px 16px;"><option>2</option><option>3</option><option>4</option></select></label>
          <button class="tool-primary" id="splitTeams" style="font-size:19px;">섞어서 팀 나누기</button>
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
          <article class="team-result-card"><b style="font-size:24px;">팀 ${i + 1}</b><span style="font-size:19px;">${g.map(esc).join(' · ')}</span></article>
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

/* ===== 수요일 품새(품새 퀴즈 · 품새 배우기 · 듣고 맞추기) ===== */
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
  const POOMSAE_BANK = [
    { poomsae: '태극 1장', soundType: 'block', moves: ['아래막기', '몸통지르기', '몸통바깥막기', '몸통지르기', '얼굴막기', '앞차기'] },
    { poomsae: '태극 2장', soundType: 'kick', moves: ['아래막기', '앞차기', '얼굴지르기', '몸통안막기', '앞차기', '몸통지르기'] },
    { poomsae: '태극 3장', soundType: 'punch', moves: ['아래막기', '앞차기', '몸통지르기', '손날목치기', '앞차기', '몸통지르기'] },
    { poomsae: '태극 4장', soundType: 'kiai', moves: ['손날몸통막기', '앞차기', '관통찌르기', '등주먹얼굴앞치기', '옆차기'] },
    { poomsae: '태극 5장', soundType: 'kick', moves: ['아래막기', '메주먹내려치기', '앞차기', '몸통안막기', '옆차기'] },
    { poomsae: '태극 6장', soundType: 'block', moves: ['바탕손몸통막기', '앞차기', '얼굴막기', '몸통바깥막기', '앞차기'] },
    { poomsae: '태극 7장', soundType: 'kiai', moves: ['손날아래막기', '범서기', '안주먹몸통막기', '앞차기', '가위막기'] },
    { poomsae: '태극 8장', soundType: 'punch', moves: ['몸통바깥막기', '앞차기', '몸통지르기', '뒤차기', '얼굴막기'] },
    { poomsae: '고려', soundType: 'kiai', moves: ['선풍기막기', '옆차기', '한손날얼굴치기', '바탕손턱치기', '돌려차기'] }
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

  function playTechniqueAudio(type) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx(), now = ctx.currentTime, osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.type = type === 'block' ? 'triangle' : type === 'kick' ? 'square' : 'sawtooth';
        osc.frequency.setValueAtTime(type === 'kiai' ? 340 : 190, now);
        osc.frequency.exponentialRampToValueAtTime(85, now + 0.35);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.4);
      }
    } catch {}
    try {
      if ('speechSynthesis' in window) {
        const msg = type === 'block' ? '탁! 막기 소리' : type === 'punch' ? '칫! 지르기 소리' : type === 'kick' ? '차악! 차기 소리' : '기합! 소리';
        const u = new SpeechSynthesisUtterance(msg);
        u.lang = 'ko-KR';
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      }
    } catch {}
  }

  const st = { mode: null, basics: loadBasics(), cat: '전체', editId: '', quiz: null, ans: null, listen: null, listenMsg: '' };
  function pickQuiz() {
    const p = POOMSAE_BANK[Math.floor(Math.random() * POOMSAE_BANK.length)];
    const ans = p.moves[Math.floor(Math.random() * p.moves.length)];
    const pool = st.basics.map(b => b.name).filter(n => n !== ans).sort(() => Math.random() - 0.5).slice(0, 2);
    const options = [ans, ...pool].sort(() => Math.random() - 0.5);
    st.quiz = { q: `${p.poomsae} 주요 동작으로 알맞은 것은?`, options, answerIndex: options.indexOf(ans) };
  }
  function pickListen() { st.listen = POOMSAE_BANK[Math.floor(Math.random() * POOMSAE_BANK.length)]; st.listenMsg = ''; }

  function backButtonHtml() {
    return `<button type="button" class="back-link" id="wedBackHomeBtn" style="font-size:18px;padding:10px 16px;margin-bottom:14px;">← 수업 홈으로</button>`;
  }

  function mount(el) {
    if (!el) return;
    if (!st.mode) {
      el.innerHTML = `${backButtonHtml()}<div style="padding:26px;border-radius:22px;background:#181c2c;border:1px solid #353d5c;color:#fff;"><h2 style="margin:0 0 8px;font:36px Jua;">수요일 품새</h2><p style="margin:0 0 22px;color:#cbd5e1;font-size:18px;">원하는 항목을 눌러 들어가세요.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;"><button type="button" data-pm="quiz" style="padding:28px 20px;border-radius:18px;border:1px solid #4f46e5;background:#222a44;color:#fff;font:28px Jua;cursor:pointer;">🧠 품새 퀴즈</button><button type="button" data-pm="learn" style="padding:28px 20px;border-radius:18px;border:1px solid #0ea5e9;background:#1c3148;color:#fff;font:28px Jua;cursor:pointer;">🥋 품새 배우기</button><button type="button" data-pm="listen" style="padding:28px 20px;border-radius:18px;border:1px solid #10b981;background:#1a3836;color:#fff;font:28px Jua;cursor:pointer;">👂 듣고 맞추기</button></div></div>`;
      el.querySelector('#wedBackHomeBtn')?.addEventListener('click', () => { st.mode = null; if (typeof showView === 'function') showView('home'); });
      el.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => { st.mode = b.dataset.pm; st.ans = null; if (st.mode === 'quiz') pickQuiz(); if (st.mode === 'listen') pickListen(); mount(el); });
      return;
    }
    const top = `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px;"><button type="button" class="back-link" id="wedBackHomeBtn" style="font-size:17px;padding:9px 14px;">← 수업 홈으로</button><button type="button" id="pmBack" style="padding:9px 14px;border-radius:10px;border:1px solid #475569;background:#242c44;color:#fff;font-size:16px;font-weight:800;cursor:pointer;">← 품새 메뉴</button><button type="button" data-pm="quiz" style="padding:9px 14px;border-radius:10px;border:1px solid #475569;background:#1b2236;color:#fff;font-size:16px;font-weight:700;cursor:pointer;">품새 퀴즈</button><button type="button" data-pm="learn" style="padding:9px 14px;border-radius:10px;border:1px solid #475569;background:#1b2236;color:#fff;font-size:16px;font-weight:700;cursor:pointer;">품새 배우기</button><button type="button" data-pm="listen" style="padding:9px 14px;border-radius:10px;border:1px solid #475569;background:#1b2236;color:#fff;font-size:16px;font-weight:700;cursor:pointer;">듣고 맞추기</button></div>`;
    if (st.mode === 'learn') {
      const cats = ['전체', '서기동작', '지르기 동작', '찌르기 동작', '치기 동작', '차기 동작', '막기 동작'];
      const items = st.cat === '전체' ? st.basics : st.basics.filter(x => x.category === st.cat);
      const ed = st.basics.find(x => x.id === st.editId) || null;
      el.innerHTML = `<div style="padding:22px;border-radius:22px;background:#181c2c;border:1px solid #353d5c;color:#fff;">${top}<h2 style="margin:0 0 12px;font:32px Jua;">품새 배우기</h2><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">${cats.map(c => `<button type="button" data-c="${c}" style="padding:8px 14px;border-radius:999px;border:1px solid #475569;background:${st.cat===c?'#0284c7':'#22293e'};color:#fff;font-size:15px;font-weight:700;cursor:pointer;">${c}</button>`).join('')}</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;margin-bottom:16px;">${items.map(x => `<div style="padding:14px;border-radius:14px;background:#22283d;border:1px solid #3c4666;"><div style="font-size:13px;color:#7dd3fc;font-weight:800;">${x.category}</div><div style="font:23px Jua;margin:4px 0;">${x.name}</div><div style="font-size:15px;color:#cbd5e1;margin-bottom:10px;">${x.tip}</div><button type="button" data-ed="${x.id}" style="padding:7px 11px;border-radius:8px;border:1px solid #64748b;background:#181e30;color:#fff;font-size:14px;cursor:pointer;">수정</button> <button type="button" data-rm="${x.id}" style="padding:7px 11px;border-radius:8px;border:1px solid #f87171;background:#3a1d28;color:#fca5a5;font-size:14px;cursor:pointer;">삭제</button></div>`).join('')}</div><div style="display:flex;gap:8px;flex-wrap:wrap;"><select id="bCat" style="padding:10px;border-radius:10px;background:#111626;color:#fff;border:1px solid #475569;font-size:15px;">${cats.slice(1).map(c => `<option ${(ed?.category||'서기동작')===c?'selected':''}>${c}</option>`).join('')}</select><input id="bName" placeholder="동작 이름" value="${ed?.name||''}" style="padding:10px;border-radius:10px;background:#111626;color:#fff;border:1px solid #475569;font-size:15px;"><input id="bTip" placeholder="설명" value="${ed?.tip||''}" style="padding:10px;border-radius:10px;background:#111626;color:#fff;border:1px solid #475569;font-size:15px;flex:1;"><button type="button" id="bSave" style="padding:10px 16px;border-radius:10px;border:none;background:#22c55e;color:#fff;font-size:16px;font-weight:800;cursor:pointer;">${ed?'수정 저장':'추가'}</button></div></div>`;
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
    } else if (st.mode === 'listen') {
      if (!st.listen) pickListen();
      const opts = POOMSAE_BANK.map(x => x.poomsae).sort(() => Math.random() - 0.5).slice(0, 4);
      if (!opts.includes(st.listen.poomsae)) opts[0] = st.listen.poomsae;
      opts.sort(() => Math.random() - 0.5);
      el.innerHTML = `<div style="padding:24px;border-radius:22px;background:#181c2c;border:1px solid #353d5c;color:#fff;text-align:center;">${top}<h2 style="margin:0 0 14px;font:32px Jua;">듣고 맞추기</h2><button type="button" id="sndPlay" style="padding:16px 28px;border-radius:15px;border:none;background:#10b981;color:#fff;font:24px Jua;cursor:pointer;">🔊 소리 듣기</button><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;max-width:580px;margin:18px auto;">${opts.map(n => `<button type="button" data-g="${n}" style="padding:16px;border-radius:13px;border:1px solid #475569;background:#222a40;color:#fff;font:22px Jua;cursor:pointer;">${n}</button>`).join('')}</div><div style="min-height:30px;font:22px Jua;color:#fde047;">${st.listenMsg}</div><button type="button" id="sndNext" style="margin-top:12px;padding:12px 20px;border-radius:12px;border:none;background:#6366f1;color:#fff;font:19px Jua;cursor:pointer;">다음 문제</button></div>`;
      el.querySelector('#sndPlay').onclick = () => playTechniqueAudio(st.listen.soundType);
      el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { st.listenMsg = b.dataset.g === st.listen.poomsae ? `정답! (${st.listen.poomsae})` : `아쉬워요, 정답은 ${st.listen.poomsae}예요.`; mount(el); });
      el.querySelector('#sndNext').onclick = () => { pickListen(); mount(el); };
    } else {
      if (!st.quiz) pickQuiz();
      el.innerHTML = `<div style="padding:24px;border-radius:22px;background:#181c2c;border:1px solid #353d5c;color:#fff;text-align:center;">${top}<h2 style="margin:0 0 14px;font:32px Jua;">품새 퀴즈</h2><div style="font:26px Jua;margin-bottom:16px;">${st.quiz.q}</div><div style="display:grid;gap:11px;max-width:620px;margin:0 auto;">${st.quiz.options.map((o, i) => `<button type="button" data-qo="${i}" style="padding:15px;border-radius:13px;border:1px solid #475569;background:#222a40;color:#fff;font-size:19px;font-weight:700;cursor:pointer;">${o}</button>`).join('')}</div><div style="min-height:30px;margin-top:14px;font:22px Jua;color:#85e6cb;">${st.ans === null ? '' : (st.ans === st.quiz.answerIndex ? '정답이에요!' : `정답은 '${st.quiz.options[st.quiz.answerIndex]}'예요.`)}</div><button type="button" id="qNext" style="margin-top:12px;padding:12px 20px;border-radius:12px;border:none;background:#4f46e5;color:#fff;font:19px Jua;cursor:pointer;">다음 퀴즈</button></div>`;
      el.querySelectorAll('[data-qo]').forEach(b => b.onclick = () => { st.ans = +b.dataset.qo; mount(el); });
      el.querySelector('#qNext').onclick = () => { st.ans = null; pickQuiz(); mount(el); };
    }
    el.querySelector('#wedBackHomeBtn')?.addEventListener('click', () => { st.mode = null; if (typeof showView === 'function') showView('home'); });
    el.querySelector('#pmBack')?.addEventListener('click', () => { st.mode = null; mount(el); });
    el.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => { st.mode = b.dataset.pm; st.ans = null; if (st.mode === 'quiz') pickQuiz(); if (st.mode === 'listen') pickListen(); mount(el); });
  }

  window.DojangPoomsaeStudio = { mount, resetMode: () => { st.mode = null; } };
  const origRenderWeek = window.renderWeek;
  if (typeof origRenderWeek === 'function') {
    window.renderWeek = function () {
      origRenderWeek.apply(this, arguments);
      if (typeof chosenDay !== 'undefined' && chosenDay === '수요일') {
        setTimeout(() => mount(document.querySelector('#activityRoot') || document.querySelector('#main')), 30);
      }
    };
  }
})();
