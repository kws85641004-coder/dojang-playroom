const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwpteq1It2MQ3cZ07YDR1mXUnZP2Vt2MXSxLExriM6ZcwGx7awb85EZ7dy6plqDamB7ow/exec';
const LOCAL_STORAGE_KEY = 'dojang_jump_records_v1';

let sheetStudents = [];
let jumpRecords = [];

function loadLocalRecords() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalRecords(records) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(records));
  } catch (e) {}
}

function normalizeRecord(item) {
  return {
    id: item.id || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    date: item.date || new Date().toISOString().slice(0, 10),
    group: item.group || '',
    name: String(item.name || '').trim(),
    category: item.category || '줄넘기',
    event: item.event || '이중뛰기',
    duration: item.duration || '30초',
    value: Number(item.value ?? item.count ?? 0),
    unit: item.unit || '회',
    partner: item.partner || '',
    memo: item.memo || ''
  };
}

function renderStudentOptions() {
  const nameSelect = document.getElementById('jumpStudentSelect') || document.querySelector('select[name="studentName"]');
  const groupSelect = document.getElementById('jumpGroupSelect') || document.querySelector('select[name="groupName"]');

  if (!nameSelect || !sheetStudents.length) return;

  const selectedGroup = groupSelect ? groupSelect.value : '';
  const filtered = selectedGroup
    ? sheetStudents.filter(s => s.group === selectedGroup)
    : sheetStudents;

  const currentVal = nameSelect.value;
  nameSelect.innerHTML = '';

  const defaultOpt = document.createElement('option');
  defaultOpt.value = '';
  defaultOpt.textContent = '출석부에서 아이 선택';
  nameSelect.appendChild(defaultOpt);

  filtered.forEach(st => {
    const opt = document.createElement('option');
    opt.value = st.name;
    opt.textContent = selectedGroup ? st.name : `${st.name} (${st.group})`;
    opt.dataset.group = st.group;
    nameSelect.appendChild(opt);
  });

  if (currentVal) {
    nameSelect.value = currentVal;
  }
}

function renderGroupOptions() {
  const groupSelect = document.getElementById('jumpGroupSelect') || document.querySelector('select[name="groupName"]');
  if (!groupSelect || !sheetStudents.length) return;

  const groups = [...new Set(sheetStudents.map(s => s.group).filter(Boolean))];
  const prev = groupSelect.value;
  groupSelect.innerHTML = '<option value="">전체 부별</option>';
  groups.forEach(g => {
    const opt = document.createElement('option');
    opt.value = g;
    opt.textContent = g;
    groupSelect.appendChild(opt);
  });
  if (prev) groupSelect.value = prev;
}

function renderJumpRecordsList() {
  const listEl =
    document.getElementById('jumpRecordsList') ||
    document.getElementById('growthLogList') ||
    document.querySelector('[data-jump-records-list]');

  if (!listEl) return;

  if (!jumpRecords.length) {
    listEl.innerHTML = '<div class="empty-record">아직 저장된 줄넘기 기록이 없어요. 첫 도전을 남겨 보세요!</div>';
    return;
  }

  listEl.innerHTML = jumpRecords
    .slice()
    .reverse()
    .map(rec => `
      <div class="jump-record-item" style="padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.12);margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <strong>${rec.name}</strong>
          ${rec.group ? `<span style="opacity:0.75;font-size:0.85em;">(${rec.group})</span>` : ''}
          <div style="font-size:0.85em;opacity:0.8;">${rec.date} · ${rec.event} · ${rec.duration}</div>
          ${rec.memo ? `<div style="font-size:0.8em;opacity:0.7;">메모: ${rec.memo}</div>` : ''}
        </div>
        <div style="font-size:1.15em;font-weight:700;">${rec.value}${rec.unit}</div>
      </div>
    `)
    .join('');
}

async function fetchFromGoogleSheet() {
  try {
    const res = await fetch(`${APPS_SCRIPT_URL}?action=all`, { method: 'GET' });
    const data = await res.json();
    if (data && data.ok) {
      if (Array.isArray(data.students)) {
        sheetStudents = data.students;
        renderGroupOptions();
        renderStudentOptions();
      }
      if (Array.isArray(data.records)) {
        const remoteNormalized = data.records.map(r => normalizeRecord({
          date: r.date,
          group: r.group,
          name: r.name,
          category: r.category || '줄넘기',
          event: r.event || '이중뛰기',
          duration: '30초',
          value: r.value,
          unit: r.unit || '회',
          partner: r.partner || '',
          memo: r.memo || ''
        }));
        jumpRecords = remoteNormalized;
        saveLocalRecords(jumpRecords);
        renderJumpRecordsList();
      }
    }
  } catch (err) {
    console.warn('스프레드시트 동기화 대기 중:', err);
  }
}

async function saveJumpRecordToSheet(record) {
  const normalized = normalizeRecord(record);
  jumpRecords.push(normalized);
  saveLocalRecords(jumpRecords);
  renderJumpRecordsList();

  try {
    await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        date: normalized.date,
        group: normalized.group,
        name: normalized.name,
        category: normalized.category,
        event: normalized.event,
        value: normalized.value,
        unit: normalized.unit,
        partner: normalized.partner,
        memo: normalized.memo
      })
    });
    setTimeout(fetchFromGoogleSheet, 1000);
  } catch (err) {
    console.error('스프레드시트 저장 실패:', err);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  jumpRecords = loadLocalRecords();
  renderJumpRecordsList();
  fetchFromGoogleSheet();

  const groupSelect = document.getElementById('jumpGroupSelect') || document.querySelector('select[name="groupName"]');
  if (groupSelect) {
    groupSelect.addEventListener('change', renderStudentOptions);
  }

  const saveBtn =
    document.getElementById('saveJumpRecordBtn') ||
    document.querySelector('[data-save-jump-record]') ||
    Array.from(document.querySelectorAll('button')).find(btn => btn.textContent && btn.textContent.includes('기록 저장'));

  if (saveBtn) {
    saveBtn.addEventListener('click', (e) => {
      e.preventDefault();
      const nameInput =
        document.getElementById('jumpStudentSelect') ||
        document.getElementById('jumpNameInput') ||
        document.querySelector('input[placeholder*="김단수"], input[name="studentName"], select[name="studentName"]');
      const dateInput = document.querySelector('input[type="date"]');
      const eventSelect = document.querySelectorAll('select')[1] || document.querySelector('select');
      const durationSelect = document.querySelectorAll('select')[2];
      const countInput =
        document.getElementById('jumpCountInput') ||
        document.querySelector('input[type="number"]');
      const partnerInput = document.querySelector('input[placeholder*="파트너"], input[name="partner"]');
      const memoInput = document.querySelector('input[placeholder*="메모"], textarea, input[name="memo"]');

      const studentName = nameInput ? String(nameInput.value || '').trim() : '';
      const countVal = countInput ? Number(countInput.value || 0) : 0;

      if (!studentName) {
        alert('아이 이름을 선택하거나 입력해 주세요.');
        return;
      }

      const matchedStudent = sheetStudents.find(s => s.name === studentName);

      saveJumpRecordToSheet({
        date: dateInput && dateInput.value ? dateInput.value : new Date().toISOString().slice(0, 10),
        group: matchedStudent ? matchedStudent.group : (groupSelect ? groupSelect.value : ''),
        name: studentName,
        category: '줄넘기',
        event: eventSelect && eventSelect.value ? eventSelect.value : '이중뛰기',
        duration: durationSelect && durationSelect.value ? durationSelect.value : '30초',
        value: countVal,
        unit: '회',
        partner: partnerInput ? partnerInput.value.trim() : '',
        memo: memoInput ? memoInput.value.trim() : ''
      });
    });
  }
});
