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

  function parseEventAndDuration(rawEvent, rawDuration) {
    let ev = String(rawEvent || '이중뛰기').trim();
    let du = String(rawDuration || '').trim();
    const match = ev.match(/^(.*?)\s*\((\d+초)\)$/);
    if (match) {
      ev = match[1].trim();
      if (!du) du = match[2].trim();
    }
    if (!du) du = '30초';
    return { event: ev, duration: du };
  }

  function normalizeRec(item, idx = 0) {
    const parsed = parseEventAndDuration(item.event, item.duration);
    return {
      id: item.id || `${item.rowNumber || 'local'}_${item.date || ''}_${item.name || ''}_${idx}`,
      rowNumber: Number(item.rowNumber || 0) || 0,
      date: String(item.date || todayStr()).slice(0, 10),
      group: String(item.group || '').trim(),
      name: String(item.name || '').trim(),
      category: String(item.category || '줄넘기').trim(),
      event: parsed.event,
      duration: parsed.duration,
      value: Number(item.value ?? item.count ?? 0) || 0,
      unit: String(item.unit || '회').trim(),
      partner: String(item.partner || '').trim(),
      memo: String(item.memo || '').trim()
    };
  }

  function isJumpRecordsActive() {
    const bodyText = document.body ? document.body.innerText : '';
    const hasMondayStage = bodyText.includes('월요일') && bodyText.includes('줄넘기 기록실');
    const hasHomeCards = bodyText.includes('화요일') && bodyText.includes('수요일') && bodyText.includes('목요일');
    if (hasHomeCards && !hasMondayStage) return false;

    const activeEls = Array.from(document.querySelectorAll('[aria-selected="true"], .active, .selected, [data-active="true"]'));
    const activeMatch = activeEls.some(el => {
      const txt = (el.textContent || '').trim();
      return txt.includes('줄넘기 기록실');
    });
    if (activeMatch) return true;

    const headings = Array.from(document.querySelectorAll('h1, h2, h3, .stage-title, .tool-title'));
    return headings.some(h => (h.textContent || '').includes('줄넘기 기록실'));
  }

  async function syncSheetData() {
    state.syncing = true;
    state.statusText = '구글 스프레드시트 출석부·기록 불러오는 중...';
    if (isJumpRecordsActive()) render();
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
      if (isJumpRecordsActive()) render();
    }
  }

  async function sendSheetAction(payload, pendingMsg, doneMsg) {
    state.statusText = pendingMsg;
    render();
    try {
      await fetch(SHEET_API_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      state.statusText = doneMsg;
      setTimeout(syncSheetData, 1200);
    } catch (err) {
      state.statusText = '전송 중 오류 발생 (인터넷 연결을 확인해 주세요)';
    }
    render();
  }

  async function pushRecordToSheet(rec) {
    state.records.push(rec);
    saveCache();
    await sendSheetAction(
      {
        action: 'add',
        date: rec.date,
        group: rec.group,
        name: rec.name,
        category: rec.category,
        event: `${rec.event} (${rec.duration})`,
        value: rec.value,
        unit: rec.unit,
        partner: rec.partner,
        memo: rec.memo
      },
      `${rec.name} 기록(${rec.value}${rec.unit}) 저장 중...`,
      `${rec.name} 기록이 '체력측정기록' 시트에 저장되었습니다.`
    );
  }

  async function editRecord(rec) {
    if (!rec.rowNumber) {
      alert('아직 시트 행 번호가 동기화되지 않았습니다. 우측 상단 [출석부 새로고침]을 한 번 누른 뒤 다시 시도해 주세요.');
      return;
    }
    const nextValStr = prompt(`[${rec.name} · ${rec.event} (${rec.duration})]\n수정할 횟수를 입력해 주세요:`, String(rec.value));
    if (nextValStr === null) return;
    const nextVal = Number(nextValStr.trim());
    if (Number.isNaN(nextVal) || nextVal < 0) {
      alert('0 이상의 숫자만 입력해 주세요.');
      return;
    }
    const nextMemo = prompt('메모 수정 (그대로 두려면 확인):', rec.memo || '');
    const finalMemo = nextMemo === null ? rec.memo : nextMemo.trim();

    rec.value = nextVal;
    rec.memo = finalMemo;
    saveCache();

    await sendSheetAction(
      {
        action: 'update',
        rowNumber: rec.rowNumber,
        date: rec.date,
        group: rec.group,
        name: rec.name,
        category: rec.category,
        event: `${rec.event} (${rec.duration})`,
        value: nextVal,
        unit: rec.unit,
        partner: rec.partner,
        memo: finalMemo
      },
      `${rec.name} 기록 수정 중...`,
      `${rec.name} 기록이 ${nextVal}${rec.unit}(으)로 수정되었습니다.`
    );
  }

  async function removeRecord(rec) {
    if
