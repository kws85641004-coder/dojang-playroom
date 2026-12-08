const classTools = {
  tab: 'missions',
  shuttle: { on: false, left: 20, period: 20, count: 0, handle: null },
  balance: {
    on: false,
    start: 0,
    elapsed: 0,
    completed: false,
    timer: null,
    best: +localStorage.getItem('dojo-balance-best') || 0
  },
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
    students: [], // [{ name, entries: [{ id, label, date }] }]
    filter: '',
    editing: null // { studentName, id, label, date }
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

const missionDefaults = [
  '준비 자세 10초 유지',
  '앞차기 좌우 5회씩',
  '친구에게 예의 바르게 인사하기',
  '태극 품새 동작 5개 복습',
  '한 발 균형 10초 도전',
  '안전 약속 한 가지 말하기'
];

const sparQuiz = [
  ['겨루기를 시작하기 전에 가장 먼저 할 일은?', ['보호구와 공간을 확인하기', '바로 달려들기', '친구를 밀어보기'], 0],
  ['사범님이 “그만”이라고 하면?', ['즉시 멈추고 사범님을 보기', '계속 움직이기', '친구와 부딪쳐 보기'], 0],
  ['겨루기 연습은 어떻게 해야 할까요?', ['보호구를 착용하고 감독 아래 안전하게', '아무 보호구 없이 세게', '상대를 잡아당기며'], 0],
  ['친구가 불편하거나 아프다고 하면?', ['멈추고 사범님께 알리기', '더 세게 하기', '모른 척하기'], 0]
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

function missionStorageKey() {
  return `dojo-missions-${todayIsoDate()}`;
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
    ['missions', '⭐', '오늘의 미션'],
    ['poomsae', '🥋', '품새 퀴즈'],
    ['teams', '🎲', '조 편성'],
    ['shuttle', '🏃', '셔틀런'],
    ['combo', '🦶', '발차기 콤보'],
    ['balance', '⚖️', '균형 챌린지'],
    ['attendance', '📋', '출석 체크'],
    ['spec', '🏅', '스펙쌓기']
  ];

  r.innerHTML = `
    <h1 class="activity-title">코치 도구함</h1>
    <p class="activity-intro">오늘 수업을 더 재미있고 안전하게 만드는 도구예요.</p>
    <section class="dojo-tool-wrap">
      <div class="tool-tabs">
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
      if (classTools.tab === 'shuttle' && b.dataset.toolTab !== 'shuttle') stopShuttle();
      if (classTools.tab === 'balance' && b.dataset.toolTab !== 'balance') stopBalance();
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

    case 'missions': {
      let done = [];
      try { done = JSON.parse(localStorage.getItem(missionStorageKey()) || '[]'); } catch {}
      el.innerHTML = `
        <div class="tool-heading">
          <div><small>MISSION BOARD</small><h2>오늘의 미션</h2><p>한 가지씩 완수하고 도전 별을 모아요.</p></div>
          <b class="tool-score">⭐ ${done.length}/${missionDefaults.length}</b>
        </div>
        <div class="mission-list">
          ${missionDefaults.map((m, i) => `
            <button class="mission-item ${done.includes(i) ? 'done' : ''}" data-mission="${i}">
              <span>${done.includes(i) ? '✓' : '○'}</span><b>${m}</b><small>${done.includes(i) ? '완료' : '눌러서 완료'}</small>
            </button>
          `).join('')}
        </div>
        <div class="tool-actions"><button class="tool-primary" id="missionReset">오늘 미션 초기화</button></div>
      `;
      el.querySelectorAll('[data-mission]').forEach(b => {
        b.onclick = () => {
          let a = [];
          try { a = JSON.parse(localStorage.getItem(missionStorageKey()) || '[]'); } catch {}
          const i = +b.dataset.mission;
          a = a.includes(i) ? a.filter(x => x !== i) : [...a, i];
          localStorage.setItem(missionStorageKey(), JSON.stringify(a));
          renderClassTools();
          if (a.includes(i)) playGameSound?.('choose');
        };
      });
      $('#missionReset').onclick = () => {
        localStorage.removeItem(missionStorageKey());
        renderClassTools();
      };
      break;
    }

    case 'poomsae': {
      el.innerHTML = `
        <div class="tool-heading"><div><small>POOMSAE QUIZ</small><h2>태극 1장 순서 퀴즈</h2><p>동작 순서를 떠올리고 정답을 골라요.</p></div></div>
        <div class="quiz-card">
          <div class="quiz-question" id="poomQuestion">시작 버튼을 눌러 문제를 뽑아보세요.</div>
          <div class="quiz-options" id="poomOptions"></div>
          <div id="poomResult" class="quiz-result"></div>
          <button class="tool-primary" id="poomNext">문제 뽑기</button>
        </div>
      `;
      $('#poomNext').onclick = () => {
        const i = Math.floor(Math.random() * ilJang.length), correct = ilJang[i], opts = [correct];
        while (opts.length < 3) {
          const v = ilJang[Math.floor(Math.random() * ilJang.length)];
          if (!opts.includes(v)) opts.push(v);
        }
        opts.sort(() => Math.random() - 0.5);
        $('#poomQuestion').textContent = `태극 1장 ${i + 1}번 동작은?`;
        $('#poomResult').textContent = '';
        $('#poomOptions').innerHTML = opts.map(o => `<button class="quiz-option" data-correct="${o === correct}">${o}</button>`).join('');
        document.querySelectorAll('.quiz-option').forEach(b => {
          b.onclick = () => {
            if (b.dataset.correct === 'true') {
              b.classList.add('right');
              $('#poomResult').textContent = '정답이에요! 멋져요.';
              playGameSound?.('choose');
            } else {
              b.classList.add('wrong');
              $('#poomResult').textContent = '한 번 더 생각해봐요.';
            }
          };
        });
      };
      break;
    }

    case 'teams': {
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

    case 'shuttle': {
      el.innerHTML = `
        <div class="tool-heading"><div><small>SHUTTLE RUN</small><h2>왕복 달리기 신호</h2><p>왕복 구간 길이에 맞춰 신호 간격을 정하세요.</p></div></div>
        <div class="shuttle-screen">
          <span>왕복 횟수</span><strong id="shuttleCount">${s.shuttle.count}</strong>
          <div class="shuttle-clock" id="shuttleClock">${String(Math.floor(s.shuttle.left / 60)).padStart(2, '0')}:${String(s.shuttle.left % 60).padStart(2, '0')}</div>
          <div class="shuttle-presets">${[10, 15, 20, 30].map(v => `<button data-shuttle-period="${v}" class="${s.shuttle.period === v ? 'selected' : ''}">${v}초</button>`).join('')}</div>
          <div class="tool-actions">
            <button class="tool-primary" id="shuttleToggle">${s.shuttle.on ? '일시정지' : '시작'}</button>
            <button class="tool-secondary" id="shuttleReset">처음부터</button>
          </div>
        </div>
        <p class="tool-disclaimer">사범님 신호와 안전한 이동 공간을 먼저 확인하고 시작하세요.</p>
      `;
      wireShuttle();
      break;
    }

    case 'combo': {
      el.innerHTML = `
        <div class="tool-heading"><div><small>KICK COMBO</small><h2>발차기 콤보 따라 하기</h2><p>무리하지 않고 사범님 시범을 보고 천천히 따라 해요.</p></div></div>
        <div class="combo-screen">
          <div class="combo-sequence">${s.combo.length ? s.combo.map((x, i) => `<span class="combo-step ${i < s.comboAt ? 'complete' : ''} ${i === s.comboAt ? 'current' : ''}"><small>${i + 1}</small><b>${x}</b></span>`).join('<i>→</i>') : '콤보를 뽑아 시작해요!'}</div>
          <div class="tool-actions">
            <button class="tool-primary" id="comboDraw">새 콤보 뽑기</button>
            ${s.combo.length ? `<button class="tool-secondary" id="comboNext">${s.comboAt >= s.combo.length ? '다시 하기' : '다음 동작'}</button>` : ''}
          </div>
        </div>
      `;
      $('#comboDraw').onclick = () => {
        const moves = ['앞차기', '돌려차기', '옆차기', '내려차기', '뒤차기'];
        s.combo = Array.from({ length: 3 }, () => moves[Math.floor(Math.random() * moves.length)]);
        s.comboAt = 0;
        renderClassTools();
        sayGame?.(`준비. ${s.combo.join(', ')}`);
        playGameSound?.('draw');
      };
      $('#comboNext')?.addEventListener('click', () => {
        if (s.comboAt >= s.combo.length) s.comboAt = 0;
        else s.comboAt++;
        renderClassTools();
        if (s.comboAt === s.combo.length) {
          sayGame?.('콤보 완료! 잘했어요.');
          playGameSound?.('choose');
        } else {
          sayGame?.(s.combo[s.comboAt]);
        }
      });
      break;
    }

    case 'balance': {
      el.innerHTML = `
        <div class="tool-heading"><div><small>BALANCE CHALLENGE</small><h2>나만의 균형 챌린지</h2><p>안전한 바닥에서 한 발로 서서 자세를 유지해요.</p></div><b class="tool-score">최고 ${s.balance.best.toFixed(1)}초</b></div>
        <div class="balance-screen">
          <div class="balance-clock" id="balanceClock">0.0</div><span>초</span>
          <div class="balance-meter"><i id="balanceMeter"></i></div>
          <div class="tool-actions">
            <button class="tool-primary" id="balanceToggle">${s.balance.on ? '멈추기' : '도전 시작'}</button>
            <button class="tool-secondary" id="balanceReset">기록 초기화</button>
          </div>
        </div>
        <p class="tool-disclaimer">휘청이거나 불편하면 즉시 두 발로 서서 멈추세요. 친구와 부딪치지 않는 간격을 둡니다.</p>
      `;
      wireBalance();
      break;
    }
  }
}

function stopShuttle(quiet = false) {
  const s = classTools.shuttle;
  if (s.on && s.deadline) { s.remainingMs = Math.max(0, s.deadline - Date.now()); s.left = Math.ceil(s.remainingMs / 1000); }
  cancelClockPreparation(s);
  clearInterval(s.handle); s.handle = null; s.on = false; s.deadline = 0;
  paintClockButton($('#shuttleToggle'), s, s.hasStarted ? '계속하기' : '시작');
  if (!quiet) window.clockAudio?.stop();
}

function stopBalance(completed = false, quiet = false) {
  const b = classTools.balance, active = b.on;
  if (active) b.elapsed = Math.max(0, (performance.now() - b.start) / 1000);
  cancelClockPreparation(b);
  clearInterval(b.timer); b.timer = null; b.on = false; if (completed && active) b.completed = true;
  if (b.elapsed > b.best) { b.best = b.elapsed; localStorage.setItem('dojo-balance-best', String(b.best)); }
  paintClockButton($('#balanceToggle'), b, b.hasStarted && !b.completed ? '계속 측정' : '도전 시작', '멈추기');
  if (!quiet) { if (completed && active) window.clockAudio?.end('균형 측정 완료!'); else window.clockAudio?.stop(); }
}

window.cleanupClassClocks = () => {
  if ((classTools.shuttle.on || classTools.shuttle.preparing) && (state.view !== 'toolbox' || classTools.tab !== 'shuttle' || !classTools.shuttle.node?.isConnected || $('#shuttleClock') !== classTools.shuttle.node)) stopShuttle();
  if ((classTools.balance.on || classTools.balance.preparing) && (state.view !== 'toolbox' || classTools.tab !== 'balance' || !classTools.balance.node?.isConnected || $('#balanceClock') !== classTools.balance.node || !$('#balanceMeter'))) stopBalance();
};

function wireShuttle() {
  const s = classTools.shuttle, clock = $('#shuttleClock'), count = $('#shuttleCount'), button = $('#shuttleToggle');
  if (s.on || s.preparing) stopShuttle(); s.node = clock;
  const paint = () => paintClockButton(button, s, s.hasStarted ? '계속하기' : '시작'); paint();
  document.querySelectorAll('[data-shuttle-period]').forEach(b => {
    b.onclick = () => { stopShuttle(); s.hasStarted = false; s.period = +b.dataset.shuttlePeriod; s.left = s.period; renderClassTools(); };
  });
  button.onclick = () => {
    if (s.on || s.preparing) { stopShuttle(); renderClassTools(); return; }
    if (s.left <= 0) { s.left = s.period; s.hasStarted = false; }
    beginClockMeasurement(s, s.left, {
      isCurrent: () => state.view === 'toolbox' && classTools.tab === 'shuttle' && clock.isConnected && $('#shuttleClock') === clock && $('#shuttleCount') === count && $('#shuttleToggle') === button,
      paint,
      onStart: () => {
        clearInterval(s.handle); s.on = true; s.deadline = Date.now() + (s.remainingMs ?? s.left * 1000);
        s.handle = setInterval(() => {
          if (state.view !== 'toolbox' || classTools.tab !== 'shuttle' || !clock.isConnected || $('#shuttleClock') !== clock || $('#shuttleCount') !== count) { stopShuttle(); return; }
          const left = Math.max(0, Math.ceil((s.deadline - Date.now()) / 1000));
          if (left === s.left) return;
          s.left = left; window.clockAudio?.tick(left);
          if (left <= 0) { s.count++; s.left = s.period; s.deadline = Date.now() + s.period * 1000; window.clockAudio?.cycle(s.period); }
          clock.textContent = fmt(s.left); count.textContent = String(s.count);
        }, 100);
      }
    });
  };
  $('#shuttleReset').onclick = () => { stopShuttle(); s.hasStarted = false; s.count = 0; s.left = s.period; renderClassTools(); };
}

function wireBalance() {
  const b = classTools.balance, clock = $('#balanceClock'), meter = $('#balanceMeter'), button = $('#balanceToggle');
  if (b.on || b.preparing) stopBalance(); b.node = clock;
  const paint = () => {
    clock.textContent = b.elapsed.toFixed(1);
    meter.style.width = `${Math.min(b.elapsed / 30 * 100, 100)}%`;
    paintClockButton(button, b, b.hasStarted && !b.completed ? '계속 측정' : '도전 시작', '멈추기');
  };
  paint();
  button.onclick = () => {
    if (b.on || b.preparing) { stopBalance(b.on); renderClassTools(); return; }
    if (b.completed) { b.elapsed = 0; b.completed = false; b.hasStarted = false; }
    beginClockMeasurement(b, null, {
      isCurrent: () => state.view === 'toolbox' && classTools.tab === 'balance' && clock.isConnected && $('#balanceClock') === clock && $('#balanceMeter') === meter && $('#balanceToggle') === button,
      paint,
      onStart: () => {
        clearInterval(b.timer); b.on = true; b.start = performance.now() - b.elapsed * 1000;
        b.timer = setInterval(() => {
          if (state.view !== 'toolbox' || classTools.tab !== 'balance' || !clock.isConnected || $('#balanceClock') !== clock || $('#balanceMeter') !== meter) { stopBalance(); return; }
          b.elapsed = Math.max(0, (performance.now() - b.start) / 1000);
          clock.textContent = b.elapsed.toFixed(1);
          meter.style.width = `${Math.min(b.elapsed / 30 * 100, 100)}%`;
        }, 100);
      }
    });
  };
  $('#balanceReset').onclick = () => {
    stopBalance(); b.hasStarted = false; b.elapsed = 0; b.completed = false; b.best = 0;
    localStorage.removeItem('dojo-balance-best'); renderClassTools();
  };
}

function stopNoiseMeter() {
  cancelAnimationFrame(classTools.noise.raf);
  classTools.noise.stream?.getTracks().forEach(t => t.stop());
  classTools.noise.stream = null;
  classTools.noise.ctx?.close();
  classTools.noise.ctx = null;
  classTools.noise.raf = 0;
}

window.addEventListener('beforeunload', () => { stopShuttle(); stopBalance(); stopNoiseMeter(); });
function stopClassToolSessions() { stopShuttle(); stopBalance(); stopNoiseMeter(); }
