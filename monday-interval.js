/* Monday interval clock. Explicit preparation is timed, never gated by audio. */
(() => {
  'use strict';
  const LEGACY_KEY = 'dojang-monday-interval-v1';
  const KEY = 'dojang-monday-interval-v2';
  const EXERCISES = ['가볍게 제자리 걷기', '작은 스쿼트', '줄 없이 리듬 점프', '한 발 균형'];
  const LIMITS = {work:[5,600,'운동 시간'], rest:[0,300,'휴식 시간'], rounds:[1,30,'라운드']};
  // 휴식이 끝나면 다음 운동 전에 보여 주는 '준비 시작' 단계 길이(초).
  const PREP_SECONDS = 3;
  const MAX_EXERCISES = 30, MAX_REPS = 999;
  const esc = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const fmt = seconds => `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;
  // 운동 한 개는 {name, reps}. reps 0은 횟수 없이 시간만으로 진행한다는 뜻이다.
  // 옛 저장값/프리셋의 문자열("스쿼트", "스쿼트 20회")도 그대로 읽는다.
  function parseExercise(value) {
    if (value && typeof value === 'object') {
      return {name:String(value.name || '').trim(), reps:value.reps === '' || value.reps == null ? 0 : Number(value.reps)};
    }
    const text = String(value || '').trim();
    const match = text.match(/^(.*?)[\s·,]*(\d{1,3})\s*회$/) || text.match(/^(.*?)\s*[x×]\s*(\d{1,3})$/i);
    return match ? {name:match[1].trim(), reps:Number(match[2])} : {name:text, reps:0};
  }
  const formatExercise = item => item.reps ? `${item.name} ${item.reps}회` : item.name;

  function defaults() {
    return {prep:0, work:30, rest:15, rounds:4, title:'나의 체력 인터벌', exercises:EXERCISES.map(name => ({name, reps:0}))};
  }
  function validate(config) {
    for (const [key,[min,max,label]] of Object.entries(LIMITS)) {
      if (!Number.isInteger(config[key]) || config[key] < min || config[key] > max) {
        throw new Error(`${label}를 ${min}~${max}의 정수로 입력해 주세요.`);
      }
    }
    const raw = typeof config.exercises === 'string' ? config.exercises.split(/\r?\n/) : config.exercises;
    if (!Array.isArray(raw) || !raw.length || raw.length > MAX_EXERCISES) {
      throw new Error(`운동을 1~${MAX_EXERCISES}개까지 순서대로 입력해 주세요.`);
    }
    const exercises = raw.map(parseExercise);
    if (exercises.some(x => !x.name || !Number.isInteger(x.reps) || x.reps < 0 || x.reps > MAX_REPS)) {
      throw new Error(`운동 이름과 횟수(0~${MAX_REPS}회)를 확인해 주세요.`);
    }
    return {...config, prep:0, title:String(config.title || '나의 운동').trim() || '나의 운동', exercises};
  }

  function mount(host) {
    const mode = 'interval';
    let config = defaults(), notice = '';
    try {
      // The old profile belongs to interval only; never overwrite its exercises or other saved data.
      const raw = localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY);
      if (raw) config = validate({...config, ...JSON.parse(raw)});
    } catch { notice = '저장된 설정을 읽지 못해 기본 시간으로 열었어요.'; }
    let status = 'idle', phase = 'work', round = 0, remaining = config.work * 1000;
    let deadline = 0, handle = null, cancelPreparation = null, preparationToken = 0;
    let disposed = false;
    let draft, dirty = false, syncedLines = '';
    const live = () => !disposed && host.isConnected;
    const now = () => performance.now();
    const q = selector => host.querySelector(selector);
    const exercise = (at = round) => config.exercises[at % config.exercises.length];
    // 준비 시작은 휴식이 있을 때만, 마지막 휴식 뒤에는 넣지 않는다.
    const prepMs = () => config.rest > 0 ? PREP_SECONDS * 1000 : 0;
    const cycleMs = () => (config.work + config.rest) * 1000 + prepMs();
    const totalMs = () => config.rounds * (config.work + config.rest) * 1000 + Math.max(0, config.rounds - 1) * prepMs();
    function resetDraft() {
      draft = {title:config.title, work:String(config.work), rest:String(config.rest),
        rounds:String(config.rounds),
        exercises:config.exercises.map(x => ({name:x.name, reps:x.reps ? String(x.reps) : ''}))};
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
      else if (status === 'preparing') { status = 'idle'; phase = 'work'; remaining = config.work * 1000; }
      if (active && !quiet) window.clockAudio?.stop?.();
    }
    function persist() {
      try {
        localStorage.setItem(KEY, JSON.stringify(config));
        notice = '설정을 적용하고 이 브라우저에 저장했어요.';
      } catch { notice = '이번 화면에는 적용했지만 브라우저 저장은 실패했어요.'; }
    }
    function remainingTotal() {
      if (status === 'finished') return 0;
      if (status === 'idle') return totalMs();
      const laterRounds = (config.rounds - round - 1) * cycleMs();
      if (phase === 'prep') return remaining + (config.work + config.rest) * 1000 + laterRounds;
      if (phase === 'work') return remaining + config.rest * 1000 + laterRounds;
      return remaining + laterRounds;
    }
    function setNotice(message) { if (q('#miNotice')) q('#miNotice').textContent = message; }
    const draftExercise = item => ({name:item.name.trim(), reps:item.reps.trim() === '' ? 0 : Number(item.reps)});
    function readDraft() {
      for (const field of ['title','work','rest','rounds']) {
        draft[field] = q(`#mi${field[0].toUpperCase()}${field.slice(1)}`).value;
      }
      const rows = host.querySelectorAll('[data-mi-row]');
      if (rows.length) {
        draft.exercises = [...rows].map(row => ({
          name:row.querySelector('[data-mi-name]').value,
          reps:row.querySelector('[data-mi-reps]').value
        }));
      }
      // 숨은 #miExercises는 기존 프리셋 저장/불러오기(ifirst-upgrade.js)와의 호환용 동기화 칸이다.
      const sync = q('#miExercises');
      if (sync) {
        sync.value = draft.exercises.map(item => formatExercise(draftExercise(item))).join('\n');
        syncedLines = sync.value;
      }
      dirty = draft.title !== config.title
        || JSON.stringify(draft.exercises.map(draftExercise)) !== JSON.stringify(config.exercises)
        || Object.keys(LIMITS).some(key => draft[key] !== String(config[key]));
      q('#miApply').textContent = dirty ? '변경 적용·저장' : '설정 적용·저장';
      q('.mi-settings').classList.toggle('mi-dirty', dirty);
      setNotice(dirty ? '아직 적용되지 않은 변경이 있어요. 적용·저장 후 시작해 주세요.' : notice);
    }
    function exerciseRow(item, index) {
      return `<div class="mi-exercise-row" data-mi-row><span class="mi-exercise-order" aria-hidden="true">${index + 1}</span><input type="text" data-mi-name value="${esc(item.name)}" maxlength="40" placeholder="운동 이름" aria-label="${index + 1}번째 운동 이름"><div class="mi-exercise-reps"><input type="number" data-mi-reps value="${esc(item.reps)}" min="0" max="${MAX_REPS}" step="1" inputmode="numeric" placeholder="횟수" aria-label="${index + 1}번째 운동 횟수"><span>회</span></div><button type="button" data-mi-remove aria-label="${index + 1}번째 운동 삭제"${draft.exercises.length <= 1 ? ' disabled' : ''}>×</button></div>`;
    }
    function renderRows() {
      const box = q('#miExerciseRows');
      if (!box) return;
      box.innerHTML = draft.exercises.map(exerciseRow).join('');
      for (const input of host.querySelectorAll('[data-mi-row] input')) {
        input.oninput = readDraft; input.onchange = readDraft;
      }
      const removeButtons = host.querySelectorAll('[data-mi-remove]');
      removeButtons.forEach((button, index) => {
        button.onclick = () => {
          readDraft();
          draft.exercises.splice(index, 1);
          if (!draft.exercises.length) draft.exercises = [{name:'', reps:''}];
          renderRows(); readDraft();
        };
      });
      const add = q('#miAddExercise');
      if (add) add.disabled = draft.exercises.length >= MAX_EXERCISES;
    }
    // 프리셋 불러오기가 숨은 칸 값을 바꾸면 행 편집기로 되읽는다.
    function onSyncInput() {
      const sync = q('#miExercises');
      if (!sync || sync.value === syncedLines) { readDraft(); return; }
      const items = sync.value.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
        .slice(0, MAX_EXERCISES).map(parseExercise);
      draft.exercises = items.length
        ? items.map(x => ({name:x.name, reps:x.reps ? String(x.reps) : ''}))
        : [{name:'', reps:''}];
      renderRows(); readDraft();
    }
    function stepper(key, label, unit) {
      const [min,max] = LIMITS[key], id = `mi${key[0].toUpperCase()}${key.slice(1)}`;
      return `<div class="mi-setting-row"><label for="${id}">${label}<small>${min}–${max}${unit}</small></label><div class="mi-stepper"><button type="button" data-mi-step="-1" data-mi-field="${key}" aria-label="${label} 줄이기">−</button><div class="mi-input-unit"><input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${esc(draft[key])}"><span>${unit}</span></div><button type="button" data-mi-step="1" data-mi-field="${key}" aria-label="${label} 늘리기">+</button></div></div>`;
    }
    function render() {
      if (!live()) return;
      host.innerHTML = `<section class="mi-clock" data-mi-mode="${mode}" aria-label="인터벌 타이머">
        <div class="mi-main"><header class="mi-heading"><div><span class="ml-kicker">MONDAY / INTERVAL</span><h2 id="miTitleDisplay">${esc(config.title)}</h2></div><span class="mi-mode-tag">인터벌</span></header>
        <div class="mi-stage" data-mi-stage><div class="mi-state"><b id="miPhase"></b><span id="miSessionState"></span></div><span class="mi-phase-badge" id="miPhaseBadge"></span><div class="mi-digit" id="miClock" role="timer" aria-label="현재 단계 남은 시간"></div><span class="mi-exercise-label" id="miExerciseLabel">지금 할 운동</span><h3 id="miExercise"></h3><p id="miNext"></p><p class="mi-preparation" id="miPreparation" role="status" aria-live="polite"></p></div>
        <div class="mi-progress-line"><div class="mi-round-ring" id="miProgress" role="progressbar" aria-label="전체 라운드 진행" aria-valuemin="0" aria-valuemax="${config.rounds}"><span id="miRoundNumber"></span></div><div class="mi-progress-copy"><span class="mi-caption">ROUND PROGRESS</span><b id="miRound"></b><span>전체 남은 시간 <strong id="miTotalRemaining"></strong></span></div><div class="mi-total"><span>총 운동 + 휴식 + 준비</span><b>${fmt(totalMs() / 1000)}</b></div></div>
        <div class="mi-actions"><button type="button" id="miToggle"></button><button type="button" id="miReset">처음부터</button><button type="button" class="ifirst-timer-voice-btn" data-timer-voice-toggle aria-pressed="true">🔊 숫자 음성 켜짐</button></div></div>
        <aside class="mi-settings ${dirty ? 'mi-dirty' : ''}" aria-label="시간과 운동 설정"><div class="mi-settings-heading"><span class="ml-kicker">MAKE IT YOURS</span><h3>내 운동 설정</h3><p>시간을 조절하고, 적용한 뒤 시작해요.</p></div>
        <div class="mi-fields">${stepper('work','운동','초')}${stepper('rest','휴식','초')}${stepper('rounds','라운드','회')}</div>
        <div class="mi-presets" role="group" aria-label="시간 빠른 설정"><button type="button" data-mi-preset="interval">기본 인터벌 <small>30 / 15 × 4</small></button><button type="button" data-mi-preset="easy">가볍게 <small>15 / 15 × 4</small></button></div>
        <details class="mi-more"><summary>운동 제목 · 운동 순서 세부 설정</summary>
        <label class="mi-list-label" for="miTitle">운동 제목</label><input id="miTitle" type="text" value="${esc(draft.title)}" maxlength="100">
        <span class="mi-list-label" id="miExerciseListLabel">운동 순서 · 이름과 횟수</span>
        <div class="mi-exercise-rows" id="miExerciseRows" role="group" aria-labelledby="miExerciseListLabel"></div>
        <button type="button" id="miAddExercise" class="mi-add-exercise">+ 운동 추가</button>
        <p class="mi-edit-help">위에서부터 순서대로 진행해요(예: 스쿼트 20회 → 팔굽혀펴기 10회). 횟수를 비우면 시간만으로 진행하고, 라운드가 운동 개수보다 적으면 적용할 때 라운드를 운동 개수만큼 늘려요.</p>
        <textarea id="miExercises" class="mi-exercises-sync" aria-hidden="true" tabindex="-1">${esc(config.exercises.map(formatExercise).join('\n'))}</textarea>
        </details>
        <button type="button" id="miApply">${dirty ? '변경 적용·저장' : '설정 적용·저장'}</button><p id="miNotice" class="mi-notice" role="status">${esc(dirty ? '아직 적용되지 않은 변경이 있어요. 적용·저장 후 시작해 주세요.' : notice)}</p><p class="mi-edit-help">진행 중 적용하면 현재 운동을 취소하고 처음으로 돌아가요.</p></aside>
        <p class="ml-safety">운동과 휴식 시간을 수업에 맞게 조절해요. 불편하면 바로 멈추고 충분히 쉬어요. 휴식이 끝나면 준비 시작 단계가 나오고, 마지막 라운드의 휴식까지 포함해요.</p></section>`;
      q('.mi-main').insertBefore(q('.mi-progress-line'),q('.mi-stage'));
      syncedLines = q('#miExercises').value;
      renderRows();
      q('#miToggle').onclick = toggle;
      q('#miReset').onclick = reset;
      q('#miApply').onclick = applyDraft;
      window.syncTimerVoiceControls?.();
      for (const input of host.querySelectorAll('.mi-settings input, .mi-settings textarea')) {
        input.oninput = readDraft; input.onchange = readDraft;
      }
      for (const button of host.querySelectorAll('[data-mi-step]')) button.onclick = () => {
        const key = button.dataset.miField, [min,max] = LIMITS[key];
        const input = q(`#mi${key[0].toUpperCase()}${key.slice(1)}`);
        const number = input.value.trim() === '' ? config[key] : Number(input.value);
        input.value = String(Math.max(min, Math.min(max, (Number.isFinite(number) ? Math.round(number) : config[key]) + Number(button.dataset.miStep))));
        readDraft();
      };
      for (const button of host.querySelectorAll('[data-mi-preset]')) button.onclick = () => {
        readDraft();
        const preset = button.dataset.miPreset;
        const values = preset === 'easy' ? {work:15,rest:15,rounds:4,title:'가볍게 인터벌'} : {work:30,rest:15,rounds:4,title:'나의 체력 인터벌'};
        for (const [key,value] of Object.entries(values)) q(`#mi${key[0].toUpperCase()}${key.slice(1)}`).value = String(value);
        readDraft();
      };
      q('#miAddExercise').onclick = () => {
        readDraft();
        if (draft.exercises.length >= MAX_EXERCISES) return;
        draft.exercises.push({name:'', reps:''});
        renderRows(); readDraft();
        [...host.querySelectorAll('[data-mi-name]')].at(-1)?.focus?.();
      };
      const sync = q('#miExercises');
      sync.oninput = onSyncInput; sync.onchange = onSyncInput;
      update();
    }
    function update() {
      if (!live()) { stop(); return; }
      const preparing = status === 'preparing', finished = status === 'finished';
      const current = exercise(), sequenceLength = config.exercises.length;
      const position = round % sequenceLength + 1;
      const setIndex = Math.floor(round / sequenceLength) + 1;
      const totalSets = Math.ceil(config.rounds / sequenceLength);
      const phaseLabel = finished ? '모두 완료!' : status === 'idle' ? '시작 준비' : preparing ? '준비 중'
        : phase === 'prep' ? '준비 시작' : phase === 'work' ? '운동' : '휴식';
      q('#miClock').textContent = status === 'idle' ? '준비됐나요?' : fmt(Math.ceil(remaining / 1000));
      q('#miClock').classList.toggle('mi-clock-ready', status === 'idle');
      q('#miPhase').textContent = phaseLabel;
      q('#miPhaseBadge').textContent = status === 'paused' ? `${phaseLabel} · 일시정지` : phaseLabel;
      q('#miSessionState').textContent = status === 'paused' ? '일시정지' : phase === 'prep' ? '곧 시작해요'
        : phase === 'rest' && round === config.rounds - 1 ? '마지막 휴식' : preparing ? '준비 음성 후 2초 뒤 시작' : '';
      const miActive = status === 'running' || status === 'paused';
      q('[data-mi-stage]').className = `mi-stage mi-${preparing || status === 'idle' ? 'ready' : finished ? 'finished' : phase}${miActive ? ' mi-is-active' : ''}`;
      q('#miExercise').textContent = formatExercise(current);
      q('#miExerciseLabel').textContent = phase === 'rest' ? '방금 한 운동 · 지금은 쉬어요'
        : phase === 'prep' ? '준비 시작 · 다음 운동' : '지금 할 운동';
      if (finished) {
        q('#miNext').textContent = '오늘의 운동을 모두 마쳤어요.';
      } else if (phase === 'prep') {
        q('#miNext').textContent = sequenceLength > 1
          ? `순서 ${position}/${sequenceLength} · ${setIndex}/${totalSets}세트 · 곧 시작해요` : '곧 시작해요';
      } else if (phase === 'rest') {
        q('#miNext').textContent = round < config.rounds - 1
          ? `다음 ${formatExercise(exercise(round + 1))} · 휴식 후 준비 시작`
          : '마지막 휴식 · 끝나면 모두 완료해요.';
      } else {
        const parts = [];
        if (current.reps && miActive) {
          // 횟수는 운동 시간을 나눈 페이스 안내다. 남은 시간 비율만큼 줄여 보여 준다.
          const leftReps = Math.max(1, Math.min(current.reps, Math.ceil(current.reps * remaining / (config.work * 1000))));
          parts.push(`남은 횟수 약 ${leftReps}회`);
        }
        if (sequenceLength > 1) parts.push(`순서 ${position}/${sequenceLength} · ${setIndex}/${totalSets}세트`);
        parts.push(round < config.rounds - 1 ? `다음 ${formatExercise(exercise(round + 1))}`
          : config.rest ? '마지막 운동 · 휴식 후 완료' : '마지막 운동');
        q('#miNext').textContent = parts.join(' · ');
      }
      q('#miPreparation').textContent = status === 'paused' ? '남은 시간 그대로 바로 이어서 시작해요.'
        : finished ? '모두 수고했어요!'
        : phase === 'prep' ? '준비 시작! 다음 운동 자세를 잡아요.'
        : preparing ? '준비 음성이 끝나고 2초 뒤 “운동 시작” 안내와 함께 측정해요.'
        : status === 'idle' ? '시작을 누르면 준비 음성 뒤 운동을 시작하고, 휴식이 끝나면 준비 시작 단계가 나와요.'
        : phase === 'rest' && round < config.rounds - 1 ? '휴식 중이에요. 끝나면 준비 시작 단계가 나와요.' : '';
      q('#miRound').textContent = `${round + 1} / ${config.rounds} 세트`;
      q('#miRoundNumber').textContent = `${finished ? config.rounds : round + 1}`;
      const total = totalMs();
      const progress = Math.min(1, Math.max(0, 1 - remainingTotal() / total));
      q('#miProgress').style.setProperty('--mi-progress', `${progress * 360}deg`);
      q('#miProgress').setAttribute('aria-valuenow', String(Number((progress * config.rounds).toFixed(2))));
      q('#miProgress').setAttribute('aria-valuetext', `${round + 1} / ${config.rounds} 라운드, ${Math.round(progress * 100)}% 완료`);
      q('#miTotalRemaining').textContent = fmt(Math.ceil(remainingTotal() / 1000));
      q('#miToggle').textContent = status === 'running' || preparing ? '일시정지' : status === 'paused' ? '계속하기' : finished ? '다시 시작' : '시작';
    }
    function finish() {
      stop(true); status = 'finished'; remaining = 0;
      window.clockAudio?.end?.('운동 완료!'); update(); window.showIfirstResultPopup?.(q('[data-mi-stage]'), '시간 종료!', '오늘의 인터벌 운동을 모두 마쳤어요!', '#f59e0b', () => { round = 0; phase = 'work'; remaining = config.work * 1000; status = 'idle'; update(); });
    }
    function tick() {
      if (status !== 'running') return;
      if (!live()) { stop(); return; }
      const at = now(); let transitioned = false;
      while (at >= deadline) {
        if (phase === 'prep') { phase = 'work'; deadline += config.work * 1000; }
        else if (phase === 'work' && config.rest > 0) { phase = 'rest'; deadline += config.rest * 1000; }
        else {
          if (round + 1 >= config.rounds) { finish(); return; }
          round++;
          // 휴식이 끝난 뒤에만 '준비 시작' 단계를 거치고, 휴식 0초면 바로 다음 운동으로 간다.
          if (phase === 'rest') { phase = 'prep'; deadline += PREP_SECONDS * 1000; }
          else { phase = 'work'; deadline += config.work * 1000; }
        }
        transitioned = true;
      }
      remaining = Math.max(0, deadline - at); update();
      if (transitioned) window.clockAudio?.cycle?.(Math.ceil(remaining / 1000), phase === 'work' ? '운동 시작' : phase === 'prep' ? '준비' : '휴식');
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
      status = 'preparing'; phase = 'work'; remaining = config.work * 1000;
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
      if (status === 'running') { tick(); stop(); update(); return; }
      readDraft();
      if (dirty) { setNotice('변경한 설정을 먼저 적용·저장해 주세요.'); return; }
      if (status === 'finished') { round = 0; phase = 'work'; remaining = config.work * 1000; status = 'idle'; }
      if (status === 'preparing') { stop(); update(); return; }
      if (status === 'paused') { run(); return; }
      // Do not call pauseClocksForNavigation: it would close this tool's own MondayLab host.
      if (typeof stopTimer === 'function') stopTimer(true);
      window.pauseDodgeClock?.(true); window.pauseDayClocks?.(true); window.stopClassToolSessions?.();
      phase = 'work';
      remaining = config.work * 1000;
      run();
    }
    function reset() {
      stop(); status = 'idle'; phase = 'work'; round = 0; remaining = config.work * 1000;
      window.hideIfirstResultPopup?.(q('[data-mi-stage]'));
      update();
    }
    function applyDraft() {
      readDraft();
      try {
        if (Object.keys(LIMITS).some(key => !draft[key].trim())) throw new Error('시간과 횟수의 빈칸을 채워 주세요.');
        const exercises = draft.exercises.map((item, index) => {
          const parsed = draftExercise(item);
          if (!parsed.name) throw new Error(`${index + 1}번째 운동 이름을 입력해 주세요.`);
          if (!Number.isInteger(parsed.reps) || parsed.reps < 0 || parsed.reps > MAX_REPS) {
            throw new Error(`${index + 1}번째 운동 횟수를 0~${MAX_REPS}의 정수로 입력해 주세요.`);
          }
          return parsed;
        });
        let rounds = Number(draft.rounds);
        // 정한 운동 순서를 한 번은 모두 진행할 수 있게 라운드를 운동 개수까지 늘린다.
        const adjusted = Number.isInteger(rounds) && rounds >= 1 && rounds < exercises.length;
        if (adjusted) rounds = exercises.length;
        configure({work:Number(draft.work), rest:Number(draft.rest), rounds, title:draft.title, exercises});
        if (adjusted) {
          notice = `운동 순서를 모두 진행하도록 라운드를 ${rounds}회로 맞췄어요.`;
          setNotice(notice);
        }
      } catch (error) { setNotice(error.message); }
    }
    function configure(options = {}) {
      if (disposed) return;
      const next = validate({...config,...options});
      stop(); config = next; status = 'idle'; phase = 'work'; round = 0; remaining = config.work * 1000;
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
      stop(); disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onInactive);
      host.replaceChildren();
    }
    render();
    return Object.freeze({configure, close});
  }
  window.MondayInterval = Object.freeze({mount});
})();
