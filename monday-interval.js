/* Monday interval + circuit clock.
   인터벌: 운동마다 정한 시간만큼 하고 휴식 없이 바로 다음 운동으로 넘어가며 반복한다.
   서킷: 운동 → 정한 휴식(끝나기 5초 전부터 카운트) → 다음 운동을 반복한다.
   준비 음성은 명시적 단계로 진행하고 오디오에 게이트되지 않는다. */
(() => {
  'use strict';
  const LEGACY_KEY = 'dojang-monday-interval-v1';
  const KEY_V2 = 'dojang-monday-interval-v2';
  const KEY = 'dojang-monday-interval-v3';
  const PRESET_KEY = 'dojang-monday-interval-presets-v2';
  const MAX_EXERCISES = 12;
  const LIMITS = {repeats:[1,30,'반복 횟수'], rest:[0,300,'휴식 시간']};
  const esc = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const fmt = seconds => `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;
  const clampInt = (value, min, max, fallback) => {
    const n = Number(value);
    return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
  };

  // 운동 한 개는 {name, seconds, goal}. goal은 서킷에서만 쓰는 선택 입력이다.
  // 옛 저장값({name,reps}, "스쿼트 20회", "달리기 30초", 문자열)도 읽는다.
  function parseExercise(value, fallbackSeconds = 30) {
    if (value && typeof value === 'object') {
      const goal = value.goal === undefined || value.goal === null || value.goal === ''
        ? (value.reps ? `${value.reps}회` : '') : String(value.goal);
      return {
        name:String(value.name || '').trim(),
        seconds:clampInt(value.seconds ?? value.work, 5, 600, fallbackSeconds),
        goal:goal.trim().slice(0, 40)
      };
    }
    const text = String(value || '').trim();
    const sec = text.match(/^(.*?)[\s·,]*(\d{1,3})\s*초$/);
    if (sec) return {name:sec[1].trim(), seconds:clampInt(sec[2], 5, 600, fallbackSeconds), goal:''};
    const reps = text.match(/^(.*?)[\s·,]*(\d{1,3})\s*회$/) || text.match(/^(.*?)\s*[x×]\s*(\d{1,3})$/i);
    if (reps) return {name:reps[1].trim(), seconds:fallbackSeconds, goal:`${reps[2]}회`};
    return {name:text, seconds:fallbackSeconds, goal:''};
  }
  const formatExercise = item => `${item.name} ${item.seconds}초`;

  function defaults(mode) {
    if (mode === 'circuit') {
      return {title:'나의 서킷 운동', repeats:2, rest:15, slots:0, exercises:[
        {name:'작은 스쿼트', seconds:30, goal:''},
        {name:'줄 없이 리듬 점프', seconds:30, goal:''},
        {name:'한 발 균형', seconds:30, goal:''},
        {name:'가볍게 제자리 걷기', seconds:30, goal:''}
      ]};
    }
    return {title:'나의 체력 인터벌', repeats:4, rest:15, slots:0, exercises:[
      {name:'천천히 달리기', seconds:30, goal:''},
      {name:'빠른 달리기', seconds:20, goal:''}
    ]};
  }
  function validate(raw, mode) {
    const base = defaults(mode);
    const cfg = {...base, ...(raw && typeof raw === 'object' ? raw : {})};
    const fallbackSeconds = clampInt(cfg.work, 5, 600, 30);
    const list = typeof cfg.exercises === 'string' ? cfg.exercises.split(/\r?\n/) : cfg.exercises;
    if (!Array.isArray(list) || !list.length || list.length > MAX_EXERCISES) {
      throw new Error(`운동을 1~${MAX_EXERCISES}개까지 순서대로 입력해 주세요.`);
    }
    const exercises = list.map(item => parseExercise(item, fallbackSeconds));
    if (exercises.some(x => !x.name)) throw new Error('운동 이름을 모두 입력해 주세요.');
    let repeats = clampInt(raw && raw.repeats, 1, 30, 0);
    let slots = clampInt(raw && raw.slots, 0, 30 * MAX_EXERCISES, 0);
    if (!repeats && Number.isInteger(cfg.rounds) && cfg.rounds >= 1) {
      // 옛 rounds는 전체 운동 칸 수였다. 순서 길이에 맞춰 반복 횟수로 바꾼다.
      repeats = Math.max(1, Math.ceil(cfg.rounds / exercises.length));
      slots = Math.min(cfg.rounds, repeats * exercises.length);
    }
    if (!repeats) repeats = base.repeats;
    if (slots > repeats * exercises.length) slots = 0;
    return {
      title:String(cfg.title || base.title).trim() || base.title,
      repeats,
      rest:clampInt(cfg.rest, 0, 300, base.rest),
      slots,
      exercises
    };
  }

  const BUILTIN_PRESETS = [
    {id:'builtin-run', builtin:true, mode:'interval', name:'달리기 인터벌', config:{title:'달리기 인터벌', repeats:4, rest:15, slots:0,
      exercises:[{name:'천천히 달리기', seconds:30, goal:''}, {name:'빠른 달리기', seconds:20, goal:''}]}},
    {id:'builtin-fit', builtin:true, mode:'interval', name:'체력 인터벌', config:{title:'체력 인터벌', repeats:3, rest:15, slots:0,
      exercises:[{name:'작은 스쿼트', seconds:30, goal:''}, {name:'줄 없이 리듬 점프', seconds:20, goal:''}, {name:'한 발 균형', seconds:20, goal:''}]}},
    {id:'builtin-circuit', builtin:true, mode:'circuit', name:'기본 서킷', config:{title:'기본 서킷', repeats:2, rest:15, slots:0,
      exercises:[{name:'작은 스쿼트', seconds:30, goal:''}, {name:'줄 없이 리듬 점프', seconds:30, goal:''},
        {name:'한 발 균형', seconds:30, goal:''}, {name:'가볍게 제자리 걷기', seconds:30, goal:''}]}},
    {id:'builtin-circuit-high', builtin:true, mode:'circuit', name:'고학년 서킷', config:{title:'고학년 서킷', repeats:3, rest:20, slots:0,
      exercises:[{name:'버피 테스트', seconds:30, goal:''}, {name:'점핑잭', seconds:30, goal:''},
        {name:'마운틴 클라이머', seconds:30, goal:''}, {name:'스쿼트 점프', seconds:30, goal:''}, {name:'플랭크 버티기', seconds:30, goal:''}]}}
  ];
  function loadPresets() {
    try {
      const arr = JSON.parse(localStorage.getItem(PRESET_KEY) || '[]');
      return Array.isArray(arr) ? arr.filter(p => p && p.id && p.name && p.config && (p.mode === 'interval' || p.mode === 'circuit')) : [];
    } catch { return []; }
  }
  function savePresets(list) {
    try { localStorage.setItem(PRESET_KEY, JSON.stringify(list)); return true; } catch { return false; }
  }

  function mount(host) {
    let mode = 'interval';
    let configs = {interval:defaults('interval'), circuit:defaults('circuit')};
    let notice = '';
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        configs = {interval:validate(saved.interval, 'interval'), circuit:validate(saved.circuit, 'circuit')};
        mode = saved.mode === 'circuit' ? 'circuit' : 'interval';
      } else {
        const old = localStorage.getItem(KEY_V2) || localStorage.getItem(LEGACY_KEY);
        if (old) {
          const parsed = JSON.parse(old);
          configs.interval = validate(parsed, 'interval');
          configs.circuit = validate({...parsed, title:'나의 서킷 운동'}, 'circuit');
        }
      }
    } catch { notice = '저장된 설정을 읽지 못해 기본 설정으로 열었어요.'; }
    let config = configs[mode];
    let status = 'idle', phase = 'work', index = 0;
    let remaining = config.exercises[0].seconds * 1000;
    let deadline = 0, handle = null, cancelPreparation = null, preparationToken = 0;
    let disposed = false, lastRestCount = 0;
    let draft, dirty = false, syncedLines = '';
    const live = () => !disposed && host.isConnected;
    const now = () => performance.now();
    const q = selector => host.querySelector(selector);
    const totalSlots = () => config.slots || config.repeats * config.exercises.length;
    const exerciseAt = at => config.exercises[at % config.exercises.length];
    const workMs = at => exerciseAt(at).seconds * 1000;
    const restMs = () => mode === 'circuit' ? config.rest * 1000 : 0;
    function totalMs() {
      let sum = 0;
      for (let i = 0; i < totalSlots(); i++) sum += workMs(i);
      return sum + Math.max(0, totalSlots() - 1) * restMs();
    }
    function remainingTotal() {
      if (status === 'finished') return 0;
      if (status === 'idle') return totalMs();
      let sum = remaining;
      if (phase === 'work' && index + 1 < totalSlots()) sum += restMs();
      for (let i = index + 1; i < totalSlots(); i++) {
        sum += workMs(i);
        if (i + 1 < totalSlots()) sum += restMs();
      }
      return sum;
    }
    function resetDraft() {
      draft = {title:config.title, repeats:String(config.repeats), rest:String(config.rest),
        exercises:config.exercises.map(x => ({name:x.name, seconds:String(x.seconds), goal:x.goal}))};
      dirty = false;
    }
    resetDraft();

    function stop(quiet = false) {
      if (status === 'running') remaining = Math.max(0, deadline - now());
      const active = status === 'running' || status === 'preparing';
      preparationToken++;
      cancelPreparation?.(); cancelPreparation = null;
      clearInterval(handle); handle = null;
      deadline = 0;
      if (status === 'running') status = 'paused';
      else if (status === 'preparing') { status = 'idle'; phase = 'work'; index = 0; remaining = workMs(0); }
      if (active && !quiet) window.clockAudio?.stop?.();
    }
    function persist() {
      configs[mode] = config;
      try {
        localStorage.setItem(KEY, JSON.stringify({mode, interval:configs.interval, circuit:configs.circuit}));
        // 옛 버전으로 되돌아가도 읽을 수 있게 v2 형식도 함께 남긴다.
        localStorage.setItem(KEY_V2, JSON.stringify({
          work:config.exercises[0].seconds, rest:config.rest, rounds:totalSlots(), title:config.title,
          exercises:config.exercises.map(x => ({name:x.name, reps:Number.parseInt(x.goal, 10) || 0}))
        }));
        notice = '설정을 적용하고 이 브라우저에 저장했어요.';
      } catch { notice = '이번 화면에는 적용했지만 브라우저 저장은 실패했어요.'; }
    }
    function setNotice(message) { notice = message; if (q('#miNotice')) q('#miNotice').textContent = message; }
    const draftExercise = item => ({name:item.name.trim(), seconds:Number(item.seconds), goal:(item.goal || '').trim()});
    function readDraft() {
      draft.title = q('#miTitle').value;
      draft.repeats = q('#miRepeats').value;
      const restInput = q('#miRest');
      if (restInput) draft.rest = restInput.value;
      const rows = host.querySelectorAll('[data-mi-row]');
      if (rows.length) {
        draft.exercises = [...rows].map(row => ({
          name:row.querySelector('[data-mi-name]').value,
          seconds:row.querySelector('[data-mi-seconds]').value,
          goal:row.querySelector('[data-mi-goal]')?.value || ''
        }));
      }
      const sync = q('#miExercises');
      if (sync) {
        sync.value = draft.exercises.map(item => `${item.name.trim()} ${item.seconds}초`).join('\n');
        syncedLines = sync.value;
      }
      dirty = draft.title !== config.title
        || draft.repeats !== String(config.repeats)
        || (mode === 'circuit' && draft.rest !== String(config.rest))
        || JSON.stringify(draft.exercises.map(draftExercise)) !== JSON.stringify(config.exercises);
      q('#miApply').textContent = dirty ? '변경 적용·저장' : '설정 적용·저장';
      q('.mi-settings').classList.toggle('mi-dirty', dirty);
      setNotice(dirty ? '아직 적용되지 않은 변경이 있어요. 적용·저장 후 시작해 주세요.' : notice);
    }
    function exerciseRow(item, at) {
      const goalField = mode === 'circuit'
        ? `<input type="text" data-mi-goal value="${esc(item.goal)}" maxlength="40" placeholder="목표(선택)" aria-label="${at + 1}번째 운동 목표">` : '';
      return `<div class="mi-exercise-row${mode === 'circuit' ? ' mi-row-circuit' : ''}" data-mi-row><span class="mi-exercise-order" aria-hidden="true">${at + 1}</span><input type="text" data-mi-name value="${esc(item.name)}" maxlength="40" placeholder="운동 이름" aria-label="${at + 1}번째 운동 이름"><div class="mi-exercise-seconds"><input type="number" data-mi-seconds value="${esc(item.seconds)}" min="5" max="600" step="1" inputmode="numeric" placeholder="시간" aria-label="${at + 1}번째 운동 시간"><span>초</span></div>${goalField}<button type="button" data-mi-remove aria-label="${at + 1}번째 운동 삭제"${draft.exercises.length <= 1 ? ' disabled' : ''}>×</button></div>`;
    }
    function renderRows() {
      const box = q('#miExerciseRows');
      if (!box) return;
      box.innerHTML = draft.exercises.map(exerciseRow).join('');
      for (const input of host.querySelectorAll('[data-mi-row] input')) {
        input.oninput = readDraft; input.onchange = readDraft;
      }
      host.querySelectorAll('[data-mi-remove]').forEach((button, at) => {
        button.onclick = () => {
          readDraft();
          draft.exercises.splice(at, 1);
          if (!draft.exercises.length) draft.exercises = [{name:'', seconds:'30', goal:''}];
          renderRows(); readDraft();
        };
      });
      const add = q('#miAddExercise');
      if (add) add.disabled = draft.exercises.length >= MAX_EXERCISES;
    }
    function onSyncInput() {
      const sync = q('#miExercises');
      if (!sync || sync.value === syncedLines) { readDraft(); return; }
      const items = sync.value.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
        .slice(0, MAX_EXERCISES).map(item => parseExercise(item, 30));
      draft.exercises = items.length
        ? items.map(x => ({name:x.name, seconds:String(x.seconds), goal:x.goal}))
        : [{name:'', seconds:'30', goal:''}];
      renderRows(); readDraft();
    }
    function stepper(key, label, unit) {
      const [min,max] = LIMITS[key], id = `mi${key[0].toUpperCase()}${key.slice(1)}`;
      return `<div class="mi-setting-row"><label for="${id}">${label}<small>${min}–${max}${unit}</small></label><div class="mi-stepper"><button type="button" data-mi-step="-1" data-mi-field="${key}" aria-label="${label} 줄이기">−</button><div class="mi-input-unit"><input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${esc(draft[key])}"><span>${unit}</span></div><button type="button" data-mi-step="1" data-mi-field="${key}" aria-label="${label} 늘리기">+</button></div></div>`;
    }
    function presetSummary(cfg) {
      const first = cfg.exercises.slice(0, 2).map(x => x.name).join(' → ');
      return `${first}${cfg.exercises.length > 2 ? ' …' : ''} · ${cfg.repeats}회 반복`;
    }
    function renderPresets() {
      const box = q('#miPresetList');
      if (!box) return;
      const all = [...BUILTIN_PRESETS.filter(p => p.mode === mode), ...loadPresets().filter(p => p.mode === mode)];
      box.innerHTML = all.map(p => `<span class="mi-preset-chip"><button type="button" data-mi-preset-load="${esc(p.id)}">${esc(p.name)}<small>${esc(presetSummary(p.config))}</small></button>${p.builtin ? '' : `<button type="button" class="mi-preset-del" data-mi-preset-del="${esc(p.id)}" aria-label="${esc(p.name)} 프리셋 삭제">×</button>`}</span>`).join('');
      box.querySelectorAll('[data-mi-preset-load]').forEach(button => {
        button.onclick = () => {
          const found = all.find(p => p.id === button.dataset.miPresetLoad);
          if (!found) return;
          configure({...found.config});
          setNotice(`‘${found.name}’ 프리셋을 불러왔어요.`);
        };
      });
      box.querySelectorAll('[data-mi-preset-del]').forEach(button => {
        button.onclick = () => {
          savePresets(loadPresets().filter(p => p.id !== button.dataset.miPresetDel));
          renderPresets();
          setNotice('프리셋을 삭제했어요.');
        };
      });
    }
    function render() {
      if (!live()) return;
      const modeName = mode === 'circuit' ? '서킷' : '인터벌';
      host.innerHTML = `<section class="mi-clock" data-mi-current-mode="${mode}" aria-label="${modeName} 타이머">
        <div class="mi-main"><header class="mi-heading"><div><span class="ml-kicker">MONDAY / ${mode.toUpperCase()}</span><h2 id="miTitleDisplay">${esc(config.title)}</h2></div><span class="mi-mode-tag">${modeName}</span></header>
        <div class="mi-stage" data-mi-stage><div class="mi-state"><b id="miPhase"></b><span id="miSessionState"></span></div><span class="mi-phase-badge" id="miPhaseBadge"></span><div class="mi-digit" id="miClock" role="timer" aria-label="현재 단계 남은 시간"></div><span class="mi-exercise-label" id="miExerciseLabel">지금 할 운동</span><h3 id="miExercise"></h3><p id="miNext"></p><p class="mi-preparation" id="miPreparation" role="status" aria-live="polite"></p></div>
        <div class="mi-progress-line"><div class="mi-round-ring" id="miProgress" role="progressbar" aria-label="전체 진행" aria-valuemin="0" aria-valuemax="${totalSlots()}"><span id="miRoundNumber"></span></div><div class="mi-progress-copy"><span class="mi-caption">PROGRESS</span><b id="miRound"></b><span>전체 남은 시간 <strong id="miTotalRemaining"></strong></span></div><div class="mi-total"><span>총 시간</span><b>${fmt(Math.round(totalMs() / 1000))}</b></div></div>
        <div class="mi-actions"><button type="button" id="miToggle"></button><button type="button" id="miReset">처음부터</button><button type="button" class="ifirst-timer-voice-btn" data-timer-voice-toggle aria-pressed="true">🔊 숫자 음성 켜짐</button></div>
        <nav class="mi-mode-switch" aria-label="인터벌과 서킷 선택"><button type="button" data-mi-mode="interval" aria-pressed="${mode === 'interval'}"><b>인터벌</b><small>휴식 없이 바로 다음 운동</small></button><button type="button" data-mi-mode="circuit" aria-pressed="${mode === 'circuit'}"><b>서킷</b><small>운동 후 휴식, 5초 전 카운트</small></button></nav></div>
        <aside class="mi-settings ${dirty ? 'mi-dirty' : ''}" aria-label="시간과 운동 설정"><div class="mi-settings-heading"><span class="ml-kicker">MAKE IT YOURS</span><h3>내 운동 설정</h3><p>시간을 조절하고, 적용한 뒤 시작해요.</p></div>
        <div class="mi-fields">${stepper('repeats','반복','회')}${mode === 'circuit' ? stepper('rest','휴식','초') : ''}</div>
        <div class="mi-preset-panel ifirst-mi-presets"><div class="mi-preset-head"><h4>${modeName} 프리셋</h4><small>누르면 바로 적용·저장돼요</small></div>
        <div class="mi-preset-chips" id="miPresetList"></div>
        <div class="mi-preset-save"><input type="text" id="miPresetName" maxlength="24" placeholder="프리셋 이름 (예: 월요 5시부 루틴)" aria-label="프리셋 이름"><button type="button" id="miPresetSave">현재 설정 저장</button></div></div>
        <details class="mi-more" open><summary>운동 제목 · 운동 순서 세부 설정</summary>
        <label class="mi-list-label" for="miTitle">운동 제목</label><input id="miTitle" type="text" value="${esc(draft.title)}" maxlength="100">
        <span class="mi-list-label" id="miExerciseListLabel">${mode === 'circuit' ? '운동 순서 · 이름과 시간 · 목표(선택)' : '운동 순서 · 이름과 시간'}</span>
        <div class="mi-exercise-rows" id="miExerciseRows" role="group" aria-labelledby="miExerciseListLabel"></div>
        <button type="button" id="miAddExercise" class="mi-add-exercise">+ 운동 추가</button>
        <p class="mi-edit-help">${mode === 'circuit'
          ? '위에서부터 순서대로 운동하고, 운동마다 정한 휴식을 쉬어요. 휴식이 끝나기 5초 전부터 숫자로 세어 줘요. 목표는 적어도 되고 비워 둬도 돼요. 전체 순서를 반복 횟수만큼 돌아요.'
          : '위에서부터 순서대로, 운동마다 정한 시간만큼 하고 휴식 없이 바로 다음 운동으로 넘어가요. 전체 순서를 반복 횟수만큼 돌아요. 운동은 6개 이상도 추가할 수 있어요.'}</p>
        <textarea id="miExercises" class="mi-exercises-sync" aria-hidden="true" tabindex="-1">${esc(config.exercises.map(formatExercise).join('\n'))}</textarea>
        </details>
        <button type="button" id="miApply">${dirty ? '변경 적용·저장' : '설정 적용·저장'}</button><p id="miNotice" class="mi-notice" role="status">${esc(dirty ? '아직 적용되지 않은 변경이 있어요. 적용·저장 후 시작해 주세요.' : notice)}</p><p class="mi-edit-help">진행 중 적용하면 현재 운동을 취소하고 처음으로 돌아가요.</p></aside>
        <p class="ml-safety">운동 시간을 수업에 맞게 조절해요. 불편하면 바로 멈추고 충분히 쉬어요.${mode === 'circuit' ? ' 휴식이 끝나기 5초 전부터 카운트해 다음 운동을 준비해요.' : ' 운동이 끝나면 바로 다음 운동이 시작돼요.'}</p></section>`;
      q('.mi-main').insertBefore(q('.mi-progress-line'), q('.mi-stage'));
      syncedLines = q('#miExercises').value;
      renderRows();
      renderPresets();
      q('#miToggle').onclick = toggle;
      q('#miReset').onclick = reset;
      q('#miApply').onclick = applyDraft;
      host.querySelectorAll('[data-mi-mode]').forEach(button => {
        button.onclick = () => switchMode(button.dataset.miMode);
      });
      q('#miPresetSave').onclick = () => {
        readDraft();
        if (dirty) { setNotice('변경한 설정을 먼저 적용·저장한 뒤 프리셋으로 저장해 주세요.'); return; }
        const name = q('#miPresetName').value.trim();
        if (!name) { setNotice('프리셋 이름을 입력해 주세요.'); return; }
        const list = loadPresets().filter(p => !(p.mode === mode && p.name === name));
        list.push({id:`mi-${Date.now()}`, name, mode, config:JSON.parse(JSON.stringify(config))});
        if (!savePresets(list)) { setNotice('프리셋 저장에 실패했어요.'); return; }
        q('#miPresetName').value = '';
        renderPresets();
        setNotice(`‘${name}’ 프리셋을 저장했어요.`);
      };
      window.syncTimerVoiceControls?.();
      for (const input of host.querySelectorAll('.mi-settings input, .mi-settings textarea')) {
        if (input.id === 'miPresetName') continue;
        input.oninput = readDraft; input.onchange = readDraft;
      }
      for (const button of host.querySelectorAll('[data-mi-step]')) button.onclick = () => {
        const key = button.dataset.miField, [min,max] = LIMITS[key];
        const input = q(`#mi${key[0].toUpperCase()}${key.slice(1)}`);
        const number = input.value.trim() === '' ? config[key] : Number(input.value);
        input.value = String(Math.max(min, Math.min(max, (Number.isFinite(number) ? Math.round(number) : config[key]) + Number(button.dataset.miStep))));
        readDraft();
      };
      q('#miAddExercise').onclick = () => {
        readDraft();
        if (draft.exercises.length >= MAX_EXERCISES) return;
        draft.exercises.push({name:'', seconds:'30', goal:''});
        renderRows(); readDraft();
        [...host.querySelectorAll('[data-mi-name]')].at(-1)?.focus?.();
      };
      const sync = q('#miExercises');
      sync.oninput = onSyncInput; sync.onchange = onSyncInput;
      update();
    }
    function switchMode(next) {
      if (next === mode || (next !== 'interval' && next !== 'circuit')) return;
      stop(true);
      configs[mode] = config;
      mode = next;
      config = configs[mode];
      status = 'idle'; phase = 'work'; index = 0; remaining = workMs(0); lastRestCount = 0;
      resetDraft();
      persist();
      notice = mode === 'circuit' ? '서킷 화면이에요. 운동 후 휴식하고, 끝나기 5초 전부터 세어 줘요.' : '인터벌 화면이에요. 휴식 없이 바로 다음 운동으로 넘어가요.';
      render();
    }
    function update() {
      if (!live()) { stop(); return; }
      const preparing = status === 'preparing', finished = status === 'finished';
      const current = exerciseAt(index), sequenceLength = config.exercises.length;
      const position = index % sequenceLength + 1;
      const repeatIndex = Math.floor(index / sequenceLength) + 1;
      const phaseLabel = finished ? '모두 완료!' : status === 'idle' ? '시작 준비' : preparing ? '운동 준비'
        : phase === 'work' ? '운동' : '휴식';
      q('#miClock').textContent = status === 'idle' ? '준비됐나요?' : fmt(Math.ceil(remaining / 1000));
      q('#miClock').classList.toggle('mi-clock-ready', status === 'idle');
      q('#miPhase').textContent = phaseLabel;
      q('#miPhaseBadge').textContent = status === 'paused' ? `${phaseLabel} · 일시정지` : phaseLabel;
      q('#miSessionState').textContent = status === 'paused' ? '일시정지'
        : preparing ? '준비 음성 후 시작' : phase === 'rest' ? '끝나기 5초 전부터 세어요' : '';
      const miActive = preparing || status === 'running' || status === 'paused';
      q('[data-mi-stage]').className = `mi-stage mi-${status === 'idle' ? 'ready' : finished ? 'finished' : phase}${miActive ? ' mi-is-active' : ''}`;
      q('#miExercise').textContent = finished ? '수고했어요!' : current.name;
      q('#miExerciseLabel').textContent = phase === 'rest' ? '방금 한 운동 · 지금은 쉬어요' : '지금 할 운동';
      if (finished) {
        q('#miNext').textContent = '오늘의 운동을 모두 마쳤어요.';
      } else if (phase === 'rest') {
        q('#miNext').textContent = `다음 ${exerciseAt(index + 1).name} · ${exerciseAt(index + 1).seconds}초`;
      } else {
        const parts = [`${position}/${sequenceLength}번째 · ${repeatIndex}/${config.repeats} 반복`];
        if (mode === 'circuit' && current.goal) parts.push(`목표 ${current.goal}`);
        parts.push(index + 1 < totalSlots()
          ? (mode === 'circuit' && config.rest > 0 ? `끝나면 휴식 ${config.rest}초` : `다음 ${exerciseAt(index + 1).name}`)
          : '마지막 운동');
        q('#miNext').textContent = parts.join(' · ');
      }
      q('#miPreparation').textContent = status === 'paused' ? '남은 시간 그대로 바로 이어서 시작해요.'
        : finished ? '모두 수고했어요!'
        : preparing ? '준비 음성이 끝나면 시작 안내와 함께 첫 운동을 시작해요.'
        : status === 'idle' ? (mode === 'circuit'
            ? '시작을 누르면 준비 음성 뒤 첫 운동을 시작하고, 운동마다 휴식이 있어요.'
            : '시작을 누르면 준비 음성 뒤 첫 운동을 시작하고, 끝나면 바로 다음 운동으로 넘어가요.')
        : phase === 'rest' ? '휴식 중이에요. 끝나기 5초 전부터 숫자로 세어 줘요.' : '';
      q('#miRound').textContent = `${repeatIndex} / ${config.repeats} 반복`;
      q('#miRoundNumber').textContent = `${finished ? totalSlots() : index + 1}`;
      const total = totalMs();
      const progress = total ? Math.min(1, Math.max(0, 1 - remainingTotal() / total)) : 1;
      q('#miProgress').style.setProperty('--mi-progress', `${progress * 360}deg`);
      q('#miProgress').setAttribute('aria-valuenow', String(Number((progress * totalSlots()).toFixed(2))));
      q('#miProgress').setAttribute('aria-valuetext', `${index + 1} / ${totalSlots()} 운동, ${Math.round(progress * 100)}% 완료`);
      q('#miTotalRemaining').textContent = fmt(Math.ceil(remainingTotal() / 1000));
      q('#miToggle').textContent = status === 'running' || preparing ? '일시정지' : status === 'paused' ? '계속하기' : finished ? '다시 시작' : '시작';
    }
    function finish() {
      stop(true); status = 'finished'; phase = 'work'; remaining = 0;
      window.clockAudio?.end?.('운동 완료!');
      update();
      window.showIfirstResultPopup?.(q('[data-mi-stage]'), '시간 종료!',
        mode === 'circuit' ? '서킷 운동을 모두 마쳤어요!' : '인터벌 운동을 모두 마쳤어요!', '#f59e0b',
        () => { index = 0; phase = 'work'; remaining = workMs(0); status = 'idle'; update(); });
    }
    function tick() {
      if (status !== 'running') return;
      if (!live()) { stop(); return; }
      const at = now(); let transitioned = false;
      while (at >= deadline) {
        if (phase === 'work') {
          if (index + 1 >= totalSlots()) { finish(); return; }
          if (mode === 'circuit' && config.rest > 0) { phase = 'rest'; deadline += config.rest * 1000; }
          else { index++; deadline += workMs(index); }
        } else {
          index++; phase = 'work'; deadline += workMs(index);
        }
        transitioned = true;
      }
      remaining = Math.max(0, deadline - at);
      update();
      if (transitioned) {
        lastRestCount = 0;
        if (mode === 'circuit' && phase === 'rest') {
          window.playGameSound?.('whistleLong');
        } else {
          window.clockAudio?.cycle?.(Math.ceil(remaining / 1000),
            phase === 'rest' ? '휴식' : `${exerciseAt(index).name} 시작`);
        }
      }
      if (mode === 'circuit' && phase === 'rest') {
        const n = Math.ceil(remaining / 1000);
        if (n >= 1 && n <= 5 && n !== lastRestCount) {
          lastRestCount = n;
          window.sayGame?.(String(n));
        }
      }
      window.clockAudio?.tick?.(Math.ceil(remaining / 1000));
    }
    function run() {
      const resuming = status === 'paused';
      if (resuming) {
        status = 'running'; deadline = now() + remaining;
        update(); handle = setInterval(tick, 100);
        window.clockAudio?.resume?.(Math.ceil(remaining / 1000));
        return;
      }
      status = 'preparing'; phase = 'work'; index = 0; remaining = workMs(0); lastRestCount = 0;
      const token = ++preparationToken;
      const begin = () => {
        if (!live() || status !== 'preparing' || token !== preparationToken) return;
        cancelPreparation = null; status = 'running'; deadline = now() + remaining;
        update(); handle = setInterval(tick, 100);
      };
      const onPhase = () => { if (live() && status === 'preparing' && token === preparationToken) update(); };
      update();
      try {
        if (typeof window.clockAudio?.prepare === 'function') {
          cancelPreparation = window.clockAudio.prepare(null, {gapMs:1000,startText:'시작',startOnSpeechBegin:true,onPhase,onStart:begin});
        } else {
          const timer = setTimeout(begin, 3000);
          cancelPreparation = () => clearTimeout(timer);
        }
      } catch {
        const timer = setTimeout(begin, 3000);
        cancelPreparation = () => clearTimeout(timer);
      }
    }
    function toggle() {
      if (!live()) { stop(); return; }
      if (status === 'running') { tick(); if (status === 'running') { stop(); update(); } return; }
      readDraft();
      if (dirty) { setNotice('변경한 설정을 먼저 적용·저장해 주세요.'); return; }
      if (status === 'finished') { index = 0; phase = 'work'; remaining = workMs(0); status = 'idle'; }
      if (status === 'preparing') { stop(); update(); return; }
      if (status === 'paused') { run(); return; }
      if (typeof stopTimer === 'function') stopTimer(true);
      window.pauseDodgeClock?.(true); window.pauseDayClocks?.(true); window.stopClassToolSessions?.();
      phase = 'work'; index = 0; remaining = workMs(0);
      run();
    }
    function reset() {
      stop(); status = 'idle'; phase = 'work'; index = 0; remaining = workMs(0); lastRestCount = 0;
      window.hideIfirstResultPopup?.(q('[data-mi-stage]'));
      update();
    }
    function applyDraft() {
      readDraft();
      try {
        if (!draft.repeats.trim() || (mode === 'circuit' && !draft.rest.trim())) {
          throw new Error('반복 횟수와 휴식 시간의 빈칸을 채워 주세요.');
        }
        const exercises = draft.exercises.map((item, at) => {
          const parsed = draftExercise(item);
          if (!parsed.name) throw new Error(`${at + 1}번째 운동 이름을 입력해 주세요.`);
          if (!Number.isInteger(parsed.seconds) || parsed.seconds < 5 || parsed.seconds > 600) {
            throw new Error(`${at + 1}번째 운동 시간을 5~600초의 정수로 입력해 주세요.`);
          }
          return parsed;
        });
        const repeats = Number(draft.repeats);
        if (!Number.isInteger(repeats) || repeats < 1 || repeats > 30) throw new Error('반복 횟수를 1~30의 정수로 입력해 주세요.');
        const rest = mode === 'circuit' ? Number(draft.rest) : config.rest;
        if (!Number.isInteger(rest) || rest < 0 || rest > 300) throw new Error('휴식 시간을 0~300초의 정수로 입력해 주세요.');
        configure({title:draft.title, repeats, rest, slots:0, exercises});
      } catch (error) { setNotice(error.message); }
    }
    function configure(options = {}) {
      if (disposed) return;
      const opts = {...options};
      if (opts.mode === 'interval' || opts.mode === 'circuit') {
        configs[mode] = config;
        mode = opts.mode;
        config = configs[mode];
        delete opts.mode;
      }
      const merged = {...config, ...opts};
      if (opts.work !== undefined && opts.exercises === undefined) {
        merged.exercises = config.exercises.map(x => ({...x, seconds:clampInt(opts.work, 5, 600, x.seconds)}));
      }
      if (opts.rounds !== undefined && opts.repeats === undefined) {
        merged.repeats = Math.max(1, Math.ceil(opts.rounds / merged.exercises.length));
        merged.slots = Math.min(opts.rounds, merged.repeats * merged.exercises.length);
      }
      if (opts.repeats !== undefined && opts.slots === undefined) merged.slots = 0;
      const next = validate(merged, mode);
      stop(true);
      config = next; status = 'idle'; phase = 'work'; index = 0; remaining = workMs(0); lastRestCount = 0;
      resetDraft(); persist(); render();
    }
    function onInactive() {
      if (status !== 'running') return;
      stop(); update();
      if (live()) q('#miPreparation').textContent = '화면을 벗어나 일시정지했어요. 남은 시간부터 이어서 시작하세요.';
    }
    const onVisibility = () => { if (document.hidden) onInactive(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onInactive);
    function close() {
      if (disposed) return;
      stop(true); disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onInactive);
      host.replaceChildren();
    }
    render();
    return Object.freeze({configure, close, switchMode});
  }
  window.MondayInterval = Object.freeze({mount});
})();
