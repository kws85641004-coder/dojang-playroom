(() => {
  const SHEET_API_URL = 'https://script.google.com/macros/s/AKfycbwpteq1It2MQ3cZ07YDR1mXUnZP2Vt2MXSxLExriM6ZcwGx7awb85EZ7dy6plqDamB7ow/exec';
  const STORAGE_KEY = 'dojang_arcade_jump_records_v1';
  const ROSTER_CACHE_KEY = 'dojang_arcade_sheet_students_v1';

  const EVENTS = ['이중뛰기', '모아뛰기', '구보뛰기', '번갈아뛰기', '8자마라톤'];
  const DURATIONS = ['30초', '60초', '120초'];

  const state = {
    students: [],
    records: [],
    selectedGroup: '',
    selectedStudent: '',
    selectedEvent: '이중뛰기',
    selectedDuration: '30초',
    filterName: '',
    bestEvent: '이중뛰기',
    bestDuration: '30초',
    bestScope: 'all',
    syncing: false,
    statusText: '출석부 동기화 대기 중'
  };

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function loadCache() {
    try {
      const r = localStorage.getItem(STORAGE_KEY);
      if (r) state.records = JSON.parse(r) || [];
    } catch (_) {}
    try {
      const s = localStorage.getItem(ROSTER_CACHE_KEY);
      if (s) state.students = JSON.parse(s) || [];
    } catch (_) {}
  }

  function saveCache() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records));
    } catch (_) {}
    try {
      localStorage.setItem(ROSTER_CACHE_KEY, JSON.stringify(state.students));
    } catch (_) {}
  }

  function normalizeRec(item, idx = 0) {
    return {
      id: item.id || `${item.date || ''}_${item.name || ''}_${item.event || ''}_${item.value || 0}_${idx}`,
      date: String(item.date || todayStr()).slice(0, 10),
      group: String(item.group || '').trim(),
      name: String(item.name || '').trim(),
      category: String(item.category || '줄넘기').trim(),
      event: String(item.event || '이중뛰기').trim(),
      duration: String(item.duration || '30초').trim(),
      value: Number(item.value ?? item.count ?? 0) || 0,
      unit: String(item.unit || '회').trim(),
      partner: String(item.partner || '').trim(),
      memo: String(item.memo || '').trim()
    };
  }

  async function syncSheetData() {
    state.syncing = true;
    state.statusText = '구글 스프레드시트 출석부·기록 불러오는 중...';
    render();
    try {
      const res = await fetch(`${SHEET_API_URL}?action=all&t=${Date.now()}`, { method: 'GET' });
      const data = await res.json();
      if (data && data.ok) {
        if (Array.isArray(data.students)) {
          state.students = data.students
            .map(s => ({
              name: String(s.name || '').trim(),
              raw: String(s.raw || s.name || '').trim(),
              group: String(s.group || '미분류').trim()
            }))
            .filter(s => s.name);
        }
        if (Array.isArray(data.records)) {
          state.records = data.records
            .map((r, i) => normalizeRec(r, i))
            .filter(r => r.name);
        }
        saveCache();
        state.statusText = `2026 초등관 출석부 연동 완료 (명단 ${state.students.length}명 · 기록 ${state.records.length}건)`;
      } else {
        state.statusText = '출석부 응답 확인 필요 (로컬 캐시 표시 중)';
      }
    } catch (err) {
      state.statusText = '오프라인/연결 대기 중 (로컬 캐시 사용 가능)';
    } finally {
      state.syncing = false;
      render();
    }
  }

  async function pushRecordToSheet(rec) {
    state.records.push(rec);
    saveCache();
    state.statusText = `${rec.name} 기록(${rec.value}${rec.unit}) 스프레드시트 저장 중...`;
    render();

    try {
      await fetch(SHEET_API_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(rec)
      });
      state.statusText = `${rec.name} 기록이 '체력측정기록' 시트에 전송되었습니다.`;
      setTimeout(syncSheetData, 1200);
    } catch (err) {
      state.statusText = '전송 중 오류 발생 (기기에 임시 저장됨)';
    }
    render();
  }

  function findMountContainer() {
    const candidates = [
      document.getElementById('mondayRecordsView'),
      document.getElementById('jumpRecordsView'),
      document.getElementById('monday-records-root'),
      document.getElementById('toolMount'),
      document.getElementById('stageMount'),
      document.querySelector('.monday-tool-panel'),
      document.querySelector('.tool-workspace'),
      document.querySelector('.program-detail'),
      document.querySelector('main')
    ].filter(Boolean);

    for (const el of candidates) {
      if (el.tagName === 'MAIN') {
        let host = document.getElementById('royJumpRecordsHost');
        if (!host) {
          host = document.createElement('section');
          host.id = 'royJumpRecordsHost';
          host.style.marginTop = '20px';
          el.appendChild(host);
        }
        return host;
      }
      return el;
    }
    return document.body;
  }

  function getGroups() {
    const set = new Set();
    state.students.forEach(s => s.group && set.add(s.group));
    state.records.forEach(r => r.group && set.add(r.group));
    return Array.from(set);
  }

  function getFilteredStudents() {
    if (!state.selectedGroup) return state.students;
    return state.students.filter(s => s.group === state.selectedGroup);
  }

  function getBestList() {
    const filtered = state.records.filter(r => {
      if (state.bestEvent && r.event !== state.bestEvent) return false;
      if (state.bestDuration && r.duration && r.duration !== state.bestDuration) return false;
      if (state.bestScope === 'today' && r.date !== todayStr()) return false;
      return true;
    });

    const map = new Map();
    filtered.forEach(r => {
      const key = `${r.name}__${r.group}`;
      const prev = map.get(key);
      if (!prev || r.value > prev.value) {
        map.set(key, r);
      }
    });

    return Array.from(map.values()).sort((a, b) => b.value - a.value);
  }

  function getGrowthList() {
    const q = state.filterName.trim().toLowerCase();
    return state.records
      .filter(r => !q || r.name.toLowerCase().includes(q) || r.group.toLowerCase().includes(q))
      .slice()
      .reverse();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function render() {
    const host = findMountContainer();
    if (!host) return;

    const groups = getGroups();
    const students = getFilteredStudents();
    const bestList = getBestList();
    const growthList = getGrowthList();

    host.innerHTML = `
      <div id="jumpRecordsPanel" style="max-width:980px;margin:18px auto 48px;padding:20px;border-radius:18px;background:rgba(20,18,34,0.92);border:1px solid rgba(255,255,255,0.14);color:#f5f5fa;font-family:inherit;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;">
          <div>
            <div style="font-size:12px;letter-spacing:0.08em;color:#f3a683;font-weight:700;">JUMP ROPE LOG · GOOGLE SHEETS SYNC</div>
            <h2 style="margin:4px 0 0;font-size:22px;">줄넘기 기록실</h2>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-size:12px;padding:6px 10px;border-radius:999px;background:rgba(255,255,255,0.08);">${escapeHtml(state.statusText)}</span>
            <button type="button" id="jumpSyncBtn" style="padding:8px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:#2b2845;color:#fff;cursor:pointer;font-weight:600;">
              ${state.syncing ? '불러오는 중...' : '출석부 새로고침'}
            </button>
          </div>
        </div>

        <div style="padding:16px;border-radius:14px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);margin-bottom:16px;">
          <h3 style="margin:0 0 12px;font-size:16px;">오늘의 도전 남기기</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:10px;">
            <div>
              <label style="display:block;font-size:12px;opacity:0.8;margin-bottom:4px;">부별 선택</label>
              <select id="jumpGroupSel" style="width:100%;padding:9px;border-radius:10px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);">
                <option value="">전체 부별</option>
                ${groups.map(g => `<option value="${escapeHtml(g)}" ${state.selectedGroup === g ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('')}
              </select>
            </div>

            <div>
              <label style="display:block;font-size:12px;opacity:0.8;margin-bottom:4px;">아이 이름 (출석부 선택 또는 직접 입력)</label>
              <select id="jumpStudentSel" style="width:100%;padding:9px;border-radius:10px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);">
                <option value="">출석부 명단에서 선택 (${students.length}명)</option>
                ${students.map(s => `<option value="${escapeHtml(s.name)}" data-group="${escapeHtml(s.group)}" ${state.selectedStudent === s.name ? 'selected' : ''}>${escapeHtml(s.name)}${state.selectedGroup ? '' : ` (${escapeHtml(s.group)})`}</option>`).join('')}
              </select>
            </div>

            <div>
              <label style="display:block;font-size:12px;opacity:0.8;margin-bottom:4px;">직접 입력(선택)</label>
              <input id="jumpNameDirect" type="text" value="${escapeHtml(state.selectedStudent)}" placeholder="예: 김단수" style="width:100%;padding:9px;border-radius:10px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);box-sizing:border-box;" />
            </div>

            <div>
              <label style="display:block;font-size:12px;opacity:0.8;margin-bottom:4px;">측정일</label>
              <input id="jumpDateInp" type="date" value="${todayStr()}" style="width:100%;padding:9px;border-radius:10px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);box-sizing:border-box;" />
            </div>

            <div>
              <label style="display:block;font-size:12px;opacity:0.8;margin-bottom:4px;">줄넘기 종목</label>
              <select id="jumpEventSel" style="width:100%;padding:9px;border-radius:10px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);">
                ${EVENTS.map(ev => `<option value="${ev}" ${state.selectedEvent === ev ? 'selected' : ''}>${ev}</option>`).join('')}
              </select>
            </div>

            <div>
              <label style="display:block;font-size:12px;opacity:0.8;margin-bottom:4px;">측정 시간</label>
              <select id="jumpDurationSel" style="width:100%;padding:9px;border-radius:10px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);">
                ${DURATIONS.map(du => `<option value="${du}" ${state.selectedDuration === du ? 'selected' : ''}>${du}</option>`).join('')}
              </select>
            </div>

            <div>
              <label style="display:block;font-size:12px;opacity:0.8;margin-bottom:4px;">성공 횟수 (회)</label>
              <input id="jumpCountInp" type="number" min="0" placeholder="0" style="width:100%;padding:9px;border-radius:10px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);box-sizing:border-box;" />
            </div>

            <div>
              <label style="display:block;font-size:12px;opacity:0.8;margin-bottom:4px;">기록 파트너 (선택)</label>
              <input id="jumpPartnerInp" type="text" placeholder="세어 준 친구/사범님" style="width:100%;padding:9px;border-radius:10px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);box-sizing:border-box;" />
            </div>
          </div>

          <div style="margin-bottom:12px;">
            <label style="display:block;font-size:12px;opacity:0.8;margin-bottom:4px;">메모 (선택)</label>
            <input id="jumpMemoInp" type="text" placeholder="예: 연속 기록 갱신, 자세 좋음" style="width:100%;padding:9px;border-radius:10px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);box-sizing:border-box;" />
          </div>

          <button type="button" id="jumpSaveBtn" style="width:100%;padding:12px;border-radius:12px;border:none;background:#f3c68f;color:#181524;font-weight:800;font-size:15px;cursor:pointer;">
            기록 저장하기 (스프레드시트 자동 저장)
          </button>
        </div>

        <div style="padding:16px;border-radius:14px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);margin-bottom:16px;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
            <h3 style="margin:0;font-size:16px;">나의 최고, 우리의 자랑</h3>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <select id="bestEventSel" style="padding:6px 8px;border-radius:8px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);">
                ${EVENTS.map(ev => `<option value="${ev}" ${state.bestEvent === ev ? 'selected' : ''}>${ev}</option>`).join('')}
              </select>
              <select id="bestDurationSel" style="padding:6px 8px;border-radius:8px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);">
                ${DURATIONS.map(du => `<option value="${du}" ${state.bestDuration === du ? 'selected' : ''}>${du}</option>`).join('')}
              </select>
              <select id="bestScopeSel" style="padding:6px 8px;border-radius:8px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);">
                <option value="all" ${state.bestScope === 'all' ? 'selected' : ''}>전체 기간</option>
                <option value="today" ${state.bestScope === 'today' ? 'selected' : ''}>오늘 기록</option>
              </select>
            </div>
          </div>

          ${
            bestList.length
              ? bestList.slice(0, 10).map((item, idx) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-radius:10px;background:rgba(255,255,255,0.04);margin-bottom:6px;">
                    <div><strong>${idx + 1}위 · ${escapeHtml(item.name)}</strong> <span style="opacity:0.75;font-size:12px;">${escapeHtml(item.group)}</span></div>
                    <div style="font-weight:700;color:#ffd166;">${item.value}${escapeHtml(item.unit)}</div>
                  </div>
                `).join('')
              : `<div style="padding:14px;border-radius:10px;background:rgba(255,255,255,0.03);opacity:0.8;font-size:14px;">아직 이 조건의 기록이 없어요. 첫 도전의 주인공이 되어 보세요!</div>`
          }
        </div>

        <div style="padding:16px;border-radius:14px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
            <h3 style="margin:0;font-size:16px;">한 번 한 번이 나의 성장 (총 ${growthList.length}건)</h3>
            <input id="jumpFilterInp" type="text" value="${escapeHtml(state.filterName)}" placeholder="아이 이름 또는 부별 검색" style="padding:7px 10px;border-radius:8px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.18);" />
          </div>

          ${
            growthList.length
              ? growthList.slice(0, 30).map(rec => `
                  <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,0.04);margin-bottom:6px;">
                    <div>
                      <strong>${escapeHtml(rec.name)}</strong>
                      ${rec.group ? `<span style="opacity:0.75;font-size:12px;">(${escapeHtml(rec.group)})</span>` : ''}
                      <div style="font-size:12px;opacity:0.8;">${escapeHtml(rec.date)} · ${escapeHtml(rec.event)}${rec.duration ? ` · ${escapeHtml(rec.duration)}` : ''}${rec.partner ? ` · 파트너: ${escapeHtml(rec.partner)}` : ''}</div>
                      ${rec.memo ? `<div style="font-size:12px;opacity:0.7;">메모: ${escapeHtml(rec.memo)}</div>` : ''}
                    </div>
                    <div style="font-size:16px;font-weight:800;color:#8be9fd;">${rec.value}${escapeHtml(rec.unit)}</div>
                  </div>
                `).join('')
              : `<div style="padding:14px;border-radius:10px;background:rgba(255,255,255,0.03);opacity:0.8;font-size:14px;">표시할 기록이 없어요. 새 도전을 남겨 주세요!</div>`
          }
        </div>
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    const syncBtn = document.getElementById('jumpSyncBtn');
    if (syncBtn) syncBtn.onclick = () => syncSheetData();

    const groupSel = document.getElementById('jumpGroupSel');
    if (groupSel) {
      groupSel.onchange = () => {
        state.selectedGroup = groupSel.value;
        state.selectedStudent = '';
        render();
      };
    }

    const studentSel = document.getElementById('jumpStudentSel');
    if (studentSel) {
      studentSel.onchange = () => {
        state.selectedStudent = studentSel.value;
        const opt = studentSel.options[studentSel.selectedIndex];
        if (opt && opt.dataset.group && !state.selectedGroup) {
          state.selectedGroup = opt.dataset.group;
        }
        render();
      };
    }

    const nameDirect = document.getElementById('jumpNameDirect');
    if (nameDirect) {
      nameDirect.oninput = () => {
        state.selectedStudent = nameDirect.value;
      };
    }

    const eventSel = document.getElementById('jumpEventSel');
    if (eventSel) eventSel.onchange = () => { state.selectedEvent = eventSel.value; };

    const durationSel = document.getElementById('jumpDurationSel');
    if (durationSel) durationSel.onchange = () => { state.selectedDuration = durationSel.value; };

    const saveBtn = document.getElementById('jumpSaveBtn');
    if (saveBtn) {
      saveBtn.onclick = () => {
        const directVal = (document.getElementById('jumpNameDirect')?.value || '').trim();
        const selVal = (document.getElementById('jumpStudentSel')?.value || '').trim();
        const nameVal = directVal || selVal;
        const dateVal = document.getElementById('jumpDateInp')?.value || todayStr();
        const evVal = document.getElementById('jumpEventSel')?.value || state.selectedEvent;
        const duVal = document.getElementById('jumpDurationSel')?.value || state.selectedDuration;
        const countVal = Number(document.getElementById('jumpCountInp')?.value || 0);
        const partnerVal = (document.getElementById('jumpPartnerInp')?.value || '').trim();
        const memoVal = (document.getElementById('jumpMemoInp')?.value || '').trim();

        if (!nameVal) {
          alert('아이 이름을 선택하거나 입력해 주세요.');
          return;
        }

        const matched = state.students.find(s => s.name === nameVal);
        const groupVal = matched ? matched.group : (state.selectedGroup || '');

        const eventWithDuration = duVal ? `${evVal} (${duVal})` : evVal;

        pushRecordToSheet(normalizeRec({
          date: dateVal,
          group: groupVal,
          name: nameVal,
          category: '줄넘기',
          event: eventWithDuration,
          duration: duVal,
          value: countVal,
          unit: '회',
          partner: partnerVal,
          memo: memoVal
        }));
      };
    }

    const bestEv = document.getElementById('bestEventSel');
    if (bestEv) bestEv.onchange = () => { state.bestEvent = bestEv.value; render(); };

    const bestDu = document.getElementById('bestDurationSel');
    if (bestDu) bestDu.onchange = () => { state.bestDuration = bestDu.value; render(); };

    const bestSc = document.getElementById('bestScopeSel');
    if (bestSc) bestSc.onchange = () => { state.bestScope = bestSc.value; render(); };

    const filterInp = document.getElementById('jumpFilterInp');
    if (filterInp) {
      filterInp.oninput = () => {
        state.filterName = filterInp.value;
        render();
      };
    }
  }

  loadCache();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      render();
      syncSheetData();
    });
  } else {
    render();
    syncSheetData();
  }
})();
