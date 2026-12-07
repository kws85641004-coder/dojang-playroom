/* Monday interval / Tabata clock. Work time starts only after the complete go cue. */
(() => {
  'use strict';
  const LEGACY_KEY = 'dojang-monday-interval-v1';
  const KEYS = {interval:'dojang-monday-interval-v2', tabata:'dojang-monday-tabata-v1'};
  const EXERCISES = ['가볍게 제자리 걷기', '작은 스쿼트', '줄 없이 리듬 점프', '한 발 균형'];
  const LIMITS = {prep:[1,30,'준비 시간'], work:[5,600,'운동 시간'], rest:[0,300,'휴식 시간'], rounds:[1,30,'라운드']};
  const esc = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const fmt = seconds => `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;

  function defaults(mode) {
    return {prep:5, work:mode === 'tabata' ? 20 : 30, rest:mode === 'tabata' ? 10 : 15,
      rounds:mode === 'tabata' ? 8 : 4, title:mode === 'tabata' ? '나의 타바타' : '나의 체력 인터벌', exercises:[...EXERCISES]};
  }
  function validate(config) {
    for (const [key,[min,max,label]] of Object.entries(LIMITS)) {
      if (!Number.isInteger(config[key]) || config[key] < min || config[key] > max) {
        throw new Error(`${label}를 ${min}~${max}의 정수로 입력해 주세요.`);
      }
    }
    if (!Array.isArray(config.exercises) || !config.exercises.length || config.exercises.some(x => typeof x !== 'string' || !x.trim())) {
      throw new Error('운동 이름을 한 줄에 하나씩 입력해 주세요.');
    }
    return {...config, title:String(config.title || '나의 운동').trim() || '나의 운동', exercises:config.exercises.map(s => s.trim())};
  }

  function mount(host, {mode = 'interval'} = {}) {
    mode = mode === 'tabata' ? 'tabata' : 'interval';
    let config = defaults(mode), notice = '';
    try {
      // The old profile belongs to interval only; never overwrite its exercises or other saved data.
      const raw = localStorage.getItem(KEYS[mode]) || (mode === 'interval' ? localStorage.getItem(LEGACY_KEY) : null);
      if (raw) config = validate({...config, ...JSON.parse(raw)});
    } catch { notice = '저장된 설정을 읽지 못해 기본 시간으로 열었어요.'; }
    let status = 'idle', phase = 'work', round = 0, remaining = config.work * 1000;
    let deadline = 0, handle = null, preparationWatch = null, cancelPreparation = null;
    let disposed = false, token = 0, preparationPhase = 'ready', preparationCount = config.prep;
    let draft, dirty = false;
    const live = () => !disposed && host.isConnected;
    const q = selector => host.querySelector(selector);
    const exercise = (at = round) => config.exercises[at % config.exercises.length];
    function resetDraft() {
      draft = {title:config.title, prep:String(config.prep), work:String(config.work), rest:String(config.rest),
        rounds:String(config.rounds), exercises:config.exercises.join('\n')};
      dirty = false;
    }
    resetDraft();

    function stop(quiet = false) {
      token++;
      if (status === 'running') remaining = Math.max(0, deadline - Date.now());
      const active = status === 'preparing' || status === 'running';
      const cancel = cancelPreparation;
      cancelPreparation = null;
      cancel?.();
      clearInterval(handle); handle = null;
      clearInterval(preparationWatch); preparationWatch = null;
      deadline = 0;
      if (status === 'preparing') status = 'idle';
      else if (status === 'running') status = 'paused';
      if (active && !quiet) window.clockAudio?.stop?.();
    }
    function persist() {
      try {
        localStorage.setItem(KEYS[mode], JSON.stringify(config));
        notice = '설정을 적용하고 이 브라우저에 저장했어요.';
      } catch { notice = '이번 화면에는 적용했지만 브라우저 저장은 실패했어요.'; }
    }
    function remainingTotal() {
      if (status === 'finished') return 0;
      return Math.max(0, remaining + (phase === 'work' ? config.rest * 1000 : 0)
        + (config.rounds - round - 1) * (config.work + config.rest) * 1000);
    }
    function setNotice(message) { if (q('#miNotice')) q('#miNotice').textContent = message; }
    function readDraft() {
      for (const field of ['title','prep','work','rest','rounds','exercises']) {
        draft[field] = q(`#mi${field[0].toUpperCase()}${field.slice(1)}`).value;
      }
      dirty = draft.title !== config.title || draft.exercises !== config.exercises.join('\n')
        || Object.keys(LIMITS).some(key => draft[key] !== String(config[key]));
      q('#miApply').textContent = dirty ? '변경 적용·저장' : '설정 적용·저장';
      q('.mi-settings').classList.toggle('mi-dirty', dirty);
      setNotice(dirty ? '아직 적용되지 않은 변경이 있어요. 적용·저장 후 시작해 주세요.' : notice);
    }
    function stepper(key, label, unit) {
      const [min,max] = LIMITS[key], id = `mi${key[0].toUpperCase()}${key.slice(1)}`;
      return `<div class="mi-setting-row"><label for="${id}">${label}<small>${min}–${max}${unit}</small></label><div class="mi-stepper"><button type="button" data-mi-step="-1" data-mi-field="${key}" aria-label="${label} 줄이기">−</button><div class="mi-input-unit"><input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${esc(draft[key])}"><span>${unit}</span></div><button type="button" data-mi-step="1" data-mi-field="${key}" aria-label="${label} 늘리기">+</button></div></div>`;
    }
    function render() {
      if (!live()) return;
      host.innerHTML = `<section class="mi-clock" data-mi-mode="${mode}" aria-label="${mode === 'tabata' ? '타바타' : '인터벌'} 타이머">
        <div class="mi-main"><header class="mi-heading"><div><span class="ml-kicker">MONDAY / ${mode === 'tabata' ? 'TABATA' : 'INTERVAL'}</span><h2 id="miTitleDisplay">${esc(config.title)}</h2></div><span class="mi-mode-tag">${mode === 'tabata' ? '타바타' : '인터벌'}</span></header>
        <div class="mi-stage" data-mi-stage><div class="mi-state"><b id="miPhase"></b><span id="miSessionState"></span></div><div class="mi-digit" id="miClock" role="timer" aria-label="현재 단계 남은 시간"></div><span class="mi-exercise-label" id="miExerciseLabel">지금 할 운동</span><h3 id="miExercise"></h3><p id="miNext"></p><p class="mi-preparation" id="miPreparation" role="status" aria-live="polite"></p></div>
        <div class="mi-progress-line"><div class="mi-round-ring" id="miProgress" role="progressbar" aria-label="전체 라운드 진행" aria-valuemin="0" aria-valuemax="${config.rounds}"><span id="miRoundNumber"></span></div><div class="mi-progress-copy"><span class="mi-caption">ROUND PROGRESS</span><b id="miRound"></b><span>전체 남은 시간 <strong id="miTotalRemaining"></strong></span></div><div class="mi-total"><span>총 운동 + 휴식</span><b>${fmt((config.work + config.rest) * config.rounds)}</b></div></div>
        <div class="mi-actions"><button type="button" id="miToggle"></button><button type="button" id="miReset">처음부터</button></div></div>
        <aside class="mi-settings ${dirty ? 'mi-dirty' : ''}" aria-label="시간과 운동 설정"><div class="mi-settings-heading"><span class="ml-kicker">MAKE IT YOURS</span><h3>내 운동 설정</h3><p>시간을 조절하고, 적용한 뒤 시작해요.</p></div>
        <div class="mi-fields">${stepper('prep','준비','초')}${stepper('work','운동','초')}${stepper('rest','휴식','초')}${stepper('rounds','라운드','회')}</div>
        <div class="mi-presets" role="group" aria-label="시간 빠른 설정"><button type="button" data-mi-preset="interval">인터벌 <small>30 / 15 × 4</small></button><button type="button" data-mi-preset="tabata">타바타 <small>20 / 10 × 8</small></button><button type="button" data-mi-preset="easy">가볍게 <small>15 / 15 × 4</small></button></div>
        <label class="mi-list-label" for="miTitle">운동 제목</label><input id="miTitle" type="text" value="${esc(draft.title)}" maxlength="100">
        <label class="mi-list-label" for="miExercises">운동 순서 · 한 줄에 하나씩</label><textarea id="miExercises" rows="4" spellcheck="false">${esc(draft.exercises)}</textarea><p class="mi-edit-help">위에서부터 순서대로 반복해요. 줄을 옮기면 운동 순서도 바뀌어요.</p>
        <button type="button" id="miApply">${dirty ? '변경 적용·저장' : '설정 적용·저장'}</button><p id="miNotice" class="mi-notice" role="status">${esc(dirty ? '아직 적용되지 않은 변경이 있어요. 적용·저장 후 시작해 주세요.' : notice)}</p><p class="mi-edit-help">진행 중 적용하면 현재 운동을 취소하고 처음으로 돌아가요.</p></aside>
        <p class="ml-safety">타바타 기본은 20초 운동 · 10초 휴식 × 8라운드. 아이들 수준에 맞게 조절하고 불편하면 멈춰요. 마지막 라운드의 휴식까지 포함해요.</p></section>`;
      q('#miToggle').onclick = toggle;
      q('#miReset').onclick = reset;
      q('#miApply').onclick = applyDraft;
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
        const values = preset === 'tabata' ? {work:20,rest:10,rounds:8,title:'나의 타바타'}
          : preset === 'easy' ? {work:15,rest:15,rounds:4,title:'가볍게 인터벌'} : {work:30,rest:15,rounds:4,title:'나의 체력 인터벌'};
        for (const [key,value] of Object.entries(values)) q(`#mi${key[0].toUpperCase()}${key.slice(1)}`).value = String(value);
        readDraft();
      };
      update();
    }
    function update() {
      if (!live()) { stop(); return; }
      const preparing = status === 'preparing', finished = status === 'finished';
      q('#miClock').textContent = preparing ? String(preparationCount) : fmt(Math.ceil(remaining / 1000));
      q('#miPhase').textContent = finished ? '모두 완료!' : preparing ? (preparationPhase === 'start' ? '시작!' : '준비') : status === 'idle' ? '준비됐나요?' : phase === 'work' ? '운동' : '휴식';
      q('#miSessionState').textContent = status === 'paused' ? '일시정지' : phase === 'rest' && round === config.rounds - 1 ? '마지막 휴식' : preparing ? '측정 전' : '';
      q('[data-mi-stage]').className = `mi-stage mi-${preparing || status === 'idle' ? 'ready' : finished ? 'finished' : phase}`;
      q('#miExercise').textContent = exercise();
      q('#miExerciseLabel').textContent = phase === 'rest' ? '방금 한 운동 · 지금은 쉬어요' : '지금 할 운동';
      q('#miNext').textContent = finished ? '오늘의 운동을 모두 마쳤어요.' : round < config.rounds - 1 ? `다음 운동 · ${exercise(round + 1)}` : phase === 'rest' ? '마지막 휴식 · 이번 휴식을 마치면 모두 완료해요.' : config.rest ? '다음 · 마지막 휴식 후 모두 완료해요.' : '이번 운동을 마치면 모두 완료해요.';
      q('#miPreparation').textContent = preparing ? preparationPhase === 'ready' ? '준비… 안내가 끝나면 카운트다운해요.' : preparationPhase === 'gap' ? `${preparationCount}초 후 시작 안내` : '시작! 안내가 끝나면 운동 시간을 측정해요.'
        : status === 'paused' ? '남은 시간 그대로, 준비 안내 없이 이어서 시작해요.' : finished ? '모두 수고했어요!' : `준비 안내 → ${config.prep}초 카운트다운 → 시작 안내 후 측정해요.`;
      q('#miRound').textContent = `${round + 1} / ${config.rounds} 세트`;
      q('#miRoundNumber').textContent = `${finished ? config.rounds : round + 1}`;
      const total = (config.work + config.rest) * config.rounds * 1000;
      const progress = Math.min(1, Math.max(0, 1 - remainingTotal() / total));
      q('#miProgress').style.setProperty('--mi-progress', `${progress * 360}deg`);
      q('#miProgress').setAttribute('aria-valuenow', String(Number((progress * config.rounds).toFixed(2))));
      q('#miProgress').setAttribute('aria-valuetext', `${round + 1} / ${config.rounds} 라운드, ${Math.round(progress * 100)}% 완료`);
      q('#miTotalRemaining').textContent = fmt(Math.ceil(remainingTotal() / 1000));
      q('#miToggle').textContent = status === 'running' ? '일시정지' : preparing ? '준비 취소' : status === 'paused' ? '계속하기' : finished ? '다시 시작' : '준비하고 시작';
    }
    function finish() {
      stop(true); status = 'finished'; remaining = 0;
      window.clockAudio?.end?.('운동 완료!'); update();
    }
    function tick() {
      if (status !== 'running') return;
      if (!live()) { stop(); return; }
      const now = Date.now(); let transitioned = false;
      while (now >= deadline) {
        if (phase === 'work' && config.rest > 0) { phase = 'rest'; deadline += config.rest * 1000; }
        else {
          if (round + 1 >= config.rounds) { finish(); return; }
          round++; phase = 'work'; deadline += config.work * 1000;
        }
        transitioned = true;
      }
      remaining = Math.max(0, deadline - now); update();
      if (transitioned) window.clockAudio?.cycle?.(Math.ceil(remaining / 1000), phase === 'work' ? '운동 시작' : '휴식');
      window.clockAudio?.tick?.(Math.ceil(remaining / 1000));
    }
    function run() {
      clearInterval(preparationWatch); preparationWatch = null;
      status = 'running'; deadline = Date.now() + remaining;
      update(); handle = setInterval(tick, 100);
    }
    function fallbackPrepare({onPhase,onGapTick,onStart,gapMs}) {
      const timers = []; let gapHandle = null;
      onPhase('ready');
      timers.push(setTimeout(() => {
        onPhase('gap'); const gapDeadline = Date.now() + gapMs;
        onGapTick(Math.ceil(gapMs / 1000));
        gapHandle = setInterval(() => onGapTick(Math.max(0, Math.ceil((gapDeadline - Date.now()) / 1000))), 100);
      }, 1020));
      timers.push(setTimeout(() => { clearInterval(gapHandle); onPhase('start'); }, 1020 + gapMs));
      timers.push(setTimeout(onStart, 1020 + gapMs + 1010));
      return () => { timers.forEach(clearTimeout); clearInterval(gapHandle); };
    }
    function toggle() {
      if (status === 'running' || status === 'preparing') { stop(); update(); return; }
      readDraft();
      if (dirty) { setNotice('변경한 설정을 먼저 적용·저장해 주세요.'); return; }
      if (status === 'finished') { round = 0; phase = 'work'; remaining = config.work * 1000; status = 'idle'; }
      if (status === 'paused') { window.clockAudio?.resume?.(Math.ceil(remaining / 1000)); run(); return; }
      // Do not call pauseClocksForNavigation: it would close this tool's own MondayLab host.
      if (typeof stopTimer === 'function') stopTimer(true);
      window.pauseDodgeClock?.(true); window.pauseDayClocks?.(true); window.stopClassToolSessions?.();
      status = 'preparing'; preparationPhase = 'ready'; preparationCount = config.prep;
      const current = ++token;
      update();
      const valid = () => live() && status === 'preparing' && current === token;
      const onStart = () => {
        if (!valid()) return;
        const cancel = cancelPreparation; cancelPreparation = null;
        cancel?.(); run();
      };
      const onPhase = value => { if (valid()) { preparationPhase = value; update(); } };
      const onGapTick = seconds => { if (valid()) { preparationCount = Math.max(1, Math.ceil(seconds)); update(); } };
      preparationWatch = setInterval(() => { if (!live()) stop(); }, 100);
      const callbacks = {onPhase, onStart, gapMs:config.prep * 1000, onGapTick};
      try {
        const cancel = window.clockAudio?.prepare ? window.clockAudio.prepare(config.work, callbacks) : fallbackPrepare(callbacks);
        if (valid()) cancelPreparation = typeof cancel === 'function' ? cancel : fallbackPrepare(callbacks);
        else if (typeof cancel === 'function') cancel();
      } catch {
        // An unavailable audio implementation must not skip preparation or start work early.
        if (valid()) cancelPreparation = fallbackPrepare(callbacks);
      }
    }
    function reset() {
      stop(); status = 'idle'; phase = 'work'; round = 0; remaining = config.work * 1000; update();
    }
    function applyDraft() {
      readDraft();
      try {
        if (Object.keys(LIMITS).some(key => !draft[key].trim())) throw new Error('시간과 횟수의 빈칸을 채워 주세요.');
        configure({...Object.fromEntries(Object.keys(LIMITS).map(key => [key, Number(draft[key])])),
          title:draft.title, exercises:draft.exercises.split(/\r?\n/).map(x => x.trim()).filter(Boolean)});
      } catch (error) { setNotice(error.message); }
    }
    function configure(options = {}) {
      if (disposed) return;
      const next = validate({...config,...options});
      stop(); config = next; status = 'idle'; phase = 'work'; round = 0; remaining = config.work * 1000;
      resetDraft(); persist(); render();
    }
    function onInactive() {
      if (status !== 'running' && status !== 'preparing') return;
      const wasPreparing = status === 'preparing';
      stop(); update();
      if (live()) q('#miPreparation').textContent = wasPreparing ? '화면을 벗어나 준비를 취소했어요.' : '화면을 벗어나 일시정지했어요. 남은 시간부터 이어서 시작하세요.';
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
