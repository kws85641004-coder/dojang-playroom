/* Standalone Monday mini-games. Each mount owns its DOM, events, and timers. */
(() => {
  'use strict';
  let activeClose = null;
  const activities = [
    ['signal', '반응 신호', '순발력 도전'],
    ['bomb', '폭탄 게임', '차례차례 전달'],
    ['fate', '운명의 판', '오늘의 동작 뽑기']
  ];
  const ropeDefaults = ['양발 모아 뛰기', '번갈아 뛰기', '가위바위보 뛰기', '뒤로 뛰기', '한 발 뛰기', '이중 뛰기'];
  const safeDefaults = ['멋진 기합 외치기', '기본 준비 자세 만들기', '친구에게 엄지 척 칭찬하기', '앞차기 천천히 3회', '균형 잡고 한 발 서기', '도장에 씩씩하게 인사하기', '옆차기 자세 따라 하기', '오늘 가장 잘한 점 말하기'];
  const sound = name => { try { window.playGameSound?.(name); } catch (_) {} };
  const shuffled = list => {
    const result = list.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  const lines = value => value.split(/\r?\n/).map(name => name.trim()).filter(Boolean);

  function mount(host, opts = { mode: 'rope' }) {
    close();
    const mode = opts?.mode === 'equipment' ? 'equipment' : 'rope';
    let disposed = false, activity = mode === 'rope' ? 'rope' : activities.some(([id]) => id === opts?.tab) ? opts.tab : 'signal';
    let timer = null, timerEpoch = 0, detachObserver = null;
    let ropeState = 'idle', ropeElapsed = 0, ropeStartedAt = 0, ropePhase = '';
    let ropeConfig = null, ropePlayers = [], ropeWinner = '', ropeStep = 0, ropeMove = 0, ropeLastVoice = 0;
    let preparationToken = 0, cancelPreparation = null, fallbackTimer = null;
    let signalState = 'idle', signalMs = 0, signalStartedAt = 0;
    let bombNames = [], bombRunning = false, bombResult = '', bombExploded = false;
    let turn = 0, passes = 0, bombStartedAt = 0, bombDuration = 0;
    let drawing = false, fateResult = '';
    const drafts = { 'rope-players': '', 'rope-moves': ropeDefaults.join('\n'), 'rope-winner': '', 'bomb-players': '', 'fate-items': safeDefaults.join('\n') };
    const options = { 'rope-interval': '20', 'rope-order': 'random', 'rope-voice': 'on', 'rope-read': 'on', 'rope-preview': 'off', 'signal-delay': 'normal', 'bomb-duration': 'random' };
    const settingsOpen = { rope: false, signal: true, bomb: true, fate: true };
    const warnings = { rope: '', fate: '' };
    const root = el('section', 'mg-root');
    root.dataset.mode = mode;
    root.setAttribute('aria-label', mode === 'rope' ? '왕중왕전 · 줄넘기 오래 뛰기' : '장비실 미니게임');
    const nav = el('nav', 'mg-nav');
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', '게임 선택');
    const panel = el('div', 'mg-panel');
    if (mode === 'equipment') root.append(nav);
    root.append(panel);
    host.replaceChildren(root);
    if (mode === 'equipment') activities.forEach(([id, title, sub]) => {
      const button = el('button', 'mg-tab');
      button.type = 'button';
      button.dataset.activity = id;
      button.setAttribute('aria-pressed', 'false');
      button.append(el('b', '', title), el('small', '', sub));
      nav.append(button);
    });

    function el(tag, cls, text) {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text != null) node.textContent = text;
      return node;
    }
    function btn(label, action, cls = 'mg-button') {
      const button = el('button', cls, label);
      button.type = 'button';
      button.dataset.action = action;
      if (mode === 'rope') button.setAttribute('data-suppress-game-speech', '');
      return button;
    }
    function captureDrafts() {
      panel.querySelectorAll('[data-field]').forEach(input => { drafts[input.dataset.field] = input.value; });
      panel.querySelectorAll('[data-option]').forEach(input => { options[input.dataset.option] = input.value; });
      const details = panel.querySelector('.mg-settings');
      if (details) settingsOpen[details.dataset.for] = details.open;
    }
    function stopTimer() {
      timerEpoch++;
      if (timer !== null) {
        window.clearTimeout(timer);
        window.clearInterval(timer);
        timer = null;
      }
    }
    function schedule(fn, delay, repeating = false) {
      stopTimer();
      const epoch = timerEpoch;
      const run = () => {
        if (disposed || epoch !== timerEpoch) return;
        if (!repeating) timer = null;
        fn();
      };
      timer = repeating ? window.setInterval(run, delay) : window.setTimeout(run, delay);
    }
    function layout(title, note, leftMetric, rightMetric) {
      const display = el('section', 'mg-display');
      display.setAttribute('aria-label', `${title} 화면`);
      const metrics = el('div', 'mg-metrics');
      [leftMetric, rightMetric].forEach(([label, value]) => {
        const item = el('div', 'mg-metric');
        item.append(el('span', '', label), el('b', '', value));
        metrics.append(item);
      });
      const stage = el('div', 'mg-stage');
      const footer = el('div', 'mg-display-footer');
      footer.append(el('div', 'mg-stage-rule'), el('p', 'mg-stage-note', note));
      display.append(metrics, stage, footer);
      const controls = el('aside', 'mg-controls');
      controls.setAttribute('aria-label', `${title} 조작과 설정`);
      controls.append(el('div', 'mg-kicker', mode === 'rope' ? 'JUMP ROPE · LAST STANDING' : 'EQUIPMENT · PLAYROOM'), el('h2', 'mg-control-title', title));
      panel.append(display, controls);
      return { display, stage, controls };
    }
    function controlRow(controls, primary, reset) {
      const row = el('div', 'mg-control-row');
      row.append(primary, reset);
      controls.append(row);
    }
    function chips(controls, values) {
      const row = el('div', 'mg-chips');
      values.forEach(value => row.append(el('span', '', value)));
      controls.append(row);
    }
    function settings(controls, title = '설정') {
      const details = el('details', 'mg-settings');
      details.dataset.for = activity;
      details.open = settingsOpen[activity];
      const summary = el('summary', '', title);
      const content = el('div', 'mg-settings-body');
      details.append(summary, content);
      controls.append(details);
      return content;
    }
    function textarea(parent, labelText, field, placeholder, rows = 5) {
      const label = el('label', 'mg-field', labelText);
      const input = el('textarea', 'mg-input');
      input.dataset.field = field;
      input.rows = rows;
      input.value = drafts[field];
      input.placeholder = placeholder;
      input.setAttribute('aria-label', `${labelText} · 한 줄에 하나씩 입력`);
      input.spellcheck = false;
      label.append(input);
      parent.append(label);
      return input;
    }
    function select(parent, labelText, key, values) {
      const label = el('label', 'mg-field', labelText);
      const input = el('select', 'mg-select');
      input.dataset.option = key;
      values.forEach(([value, text]) => {
        const option = el('option', '', text);
        option.value = value;
        input.append(option);
      });
      input.value = options[key];
      label.append(input);
      parent.append(label);
    }
    function hint(parent, text) { parent.append(el('p', 'mg-hint', text)); }
    function warning(parent, text) {
      if (!text) return;
      const message = el('p', 'mg-warning', text);
      message.setAttribute('role', 'alert');
      parent.append(message);
    }
    function render() {
      if (disposed) return;
      const focused = panel.contains(document.activeElement) ? document.activeElement.dataset.action : null;
      captureDrafts();
      panel.replaceChildren();
      root.dataset.game = activity;
      nav.querySelectorAll('[data-activity]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.activity === activity));
      });
      if (activity === 'rope') renderRope();
      else if (activity === 'signal') renderSignal();
      else if (activity === 'bomb') renderBomb();
      else renderFate();
      if (focused) {
        const nextAction = activity === 'signal' && focused === 'signal-start' ? 'react'
          : activity === 'signal' && focused === 'react' && signalState !== 'wait' && signalState !== 'go' ? 'signal-start'
          : activity === 'bomb' && focused === 'bomb-start' && bombRunning ? 'bomb-pass' : focused;
        const next = Array.from(panel.querySelectorAll('[data-action]')).find(button => button.dataset.action === nextAction && !button.disabled);
        (next || panel.querySelector('.mg-primary:not(:disabled)'))?.focus({ preventScroll: true });
      }
    }

    const ropeTime = ms => {
      const value = Math.floor(Math.max(0, ms) / 10);
      return `${Math.floor(value / 6000)}:${String(Math.floor(value / 100) % 60).padStart(2, '0')}.${String(value % 100).padStart(2, '0')}`;
    };
    const currentRopeTime = () => ropeState === 'running' ? ropeElapsed + performance.now() - ropeStartedAt : ropeElapsed;
    const recordTime = () => Math.floor(currentRopeTime() / 10) * 10;
    const ropePhaseText = () => ropePhase === 'start' ? '시작!' : ropePhase === 'gap' ? '1초 대기' : '준비';
    const ropeActive = () => ['preparing', 'running', 'paused'].includes(ropeState);
    function renderRope() {
      const remaining = ropePlayers.filter(player => player.outAt === null);
      const phase = ropeState === 'preparing';
      const finished = ropeState === 'finished';
      const move = ropeConfig?.moves[ropeMove] || ropeDefaults[0];
      const status = { idle: '줄넘기 동작을 따라 계속 뛰어요. 가장 오래 남은 친구가 우승해요.', preparing: '준비 → 1초 대기 → 시작! 안내가 끝나면 시간을 재요.', running: '동작이 바뀌어도 계속 뛰어요. 멈춘 친구는 선생님이 탈락을 기록해요.', paused: '시간과 동작 변경을 멈췄어요. 계속하기도 준비 후에 시작해요.', finished: '끝까지 도전한 모든 친구에게 큰 박수를 보내요.' };
      const { display, stage, controls } = layout('왕중왕전', status[ropeState], ['동작', ropeConfig ? String(ropeStep + 1) : '0'], ['경과 시간', ropeTime(currentRopeTime())]);
      display.dataset.state = ropeState;
      display.querySelector('.mg-metric:first-child b').dataset.ropeStep = '';
      const clock = display.querySelector('.mg-metric:last-child b');
      clock.classList.add('mg-rope-clock');
      clock.dataset.ropeElapsed = '';
      clock.setAttribute('role', 'timer');
      clock.setAttribute('aria-live', 'off');
      const content = el('div', 'mg-rope-content');
      const live = el('p', 'mg-rope-status', finished ? '오늘의 왕중왕' : phase ? ropePhaseText() : ropeState === 'paused' ? '일시정지' : ropeState === 'idle' ? '줄넘기 오래 뛰기' : '지금 동작');
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      live.dataset.ropeStatus = '';
      const title = el('h3', `mg-giant mg-rope-move${ropeState === 'idle' ? ' is-idle' : ''}`, finished ? ropeWinner : phase ? ropePhaseText() : ropeState === 'idle' ? '왕중왕전' : move);
      title.dataset.ropeMove = '';
      content.append(live, title);
      const caption = el('p', 'mg-rope-caption', phase ? `첫 동작 · ${move}` : finished ? `${ropeTime(ropeElapsed)} · 끝까지 뛰었어요!` : ropeState === 'idle' ? '마지막까지 뛰는 친구가 우승!' : ropePlayers.length ? `${remaining.length}명 도전 중 · 끝까지 뛰어요!` : '끝까지 뛰어요!');
      caption.dataset.ropeCaption = '';
      content.append(caption);
      const preview = el('p', 'mg-rope-next');
      preview.dataset.ropePreview = '';
      content.append(preview);
      stage.append(content);
      const primary = btn(phase ? `${ropePhaseText()} · 취소` : ropeState === 'running' ? '일시정지' : ropeState === 'paused' ? '계속하기' : finished ? '다시 시작' : '시작', 'rope-toggle', 'mg-button mg-primary');
      if (phase) primary.setAttribute('aria-label', '준비 취소');
      controlRow(controls, primary, btn('리셋', 'rope-reset', 'mg-button mg-secondary'));
      chips(controls, [ropeConfig?.order === 'ordered' || (!ropeConfig && options['rope-order'] === 'ordered') ? '적은 순서대로' : '랜덤 · 연속 중복 없음', `${ropeConfig?.interval || options['rope-interval']}초씩`, '마지막까지 도전']);
      if (ropePlayers.length && ropeState !== 'idle') renderRopeRoster(controls);
      if (!ropePlayers.length && ropeState !== 'finished') {
        const label = el('label', 'mg-field', '우승자 이름 · 선택');
        const input = el('input', 'mg-input mg-single-input');
        input.type = 'text'; input.maxLength = 80; input.dataset.field = 'rope-winner';
        input.value = drafts['rope-winner']; input.placeholder = '마지막까지 남은 친구';
        label.append(input); controls.append(label);
        const finish = btn('우승 확정', 'rope-finish', 'mg-button mg-secondary mg-rope-finish');
        finish.disabled = !['running', 'paused'].includes(ropeState);
        controls.append(finish);
      } else if (ropePlayers.length && ropeState !== 'finished') {
        const finish = btn('남은 친구 공동 우승 · 경기 종료', 'rope-finish', 'mg-button mg-secondary mg-rope-finish');
        finish.disabled = !['running', 'paused'].includes(ropeState);
        controls.append(finish);
      }
      const body = settings(controls, '설정 · 동작과 참가자');
      const intervalLabel = el('label', 'mg-field', '한 동작 시간 · 초');
      const interval = el('input', 'mg-input mg-single-input');
      interval.type = 'number'; interval.min = '1'; interval.max = '600'; interval.step = '1';
      interval.dataset.option = 'rope-interval'; interval.value = options['rope-interval'];
      intervalLabel.append(interval); body.append(intervalLabel);
      select(body, '동작 순서', 'rope-order', [['random', '랜덤 · 같은 동작은 연달아 나오지 않아요'], ['ordered', '적은 순서대로 · 끝나면 처음부터']]);
      textarea(body, '줄넘기 동작 · 한 줄에 하나', 'rope-moves', ropeDefaults.join('\n'), 6);
      textarea(body, '참가자 이름 · 선택', 'rope-players', '명단 없이도 시작할 수 있어요.\n이름을 적으면 탈락 기록과 순위를 남겨요.', 4);
      select(body, '10초마다 경과 시간 안내', 'rope-voice', [['on', '켜기'], ['off', '끄기']]);
      select(body, '동작 이름 읽어주기', 'rope-read', [['on', '켜기'], ['off', '끄기']]);
      select(body, '다음 동작 미리 보기', 'rope-preview', [['off', '숨기기'], ['on', '보이기 · 순서대로 진행할 때']]);
      hint(body, '이름은 한 줄에 하나씩 적어요. 명단이 있으면 각 친구의 탈락 버튼을 누르세요. 마지막 한 명은 자동 우승해요.');
      hint(body, '동작과 명단은 시작 전에 설정해요. 리셋해도 입력한 내용은 남아요.');
      if (ropeActive()) body.querySelectorAll('input, textarea, select').forEach(input => { input.disabled = true; });
      warning(controls, warnings.rope);
      hint(controls, '주변 간격을 확보하고 무리하지 않아요. Space 시작·일시정지 · R 리셋');
      const meter = display.querySelector('.mg-stage-rule');
      meter.classList.add('mg-rope-meter'); meter.setAttribute('aria-hidden', 'true');
      meter.append(el('span', 'mg-rope-fill'));
      const change = el('p', 'mg-rope-change'); change.dataset.ropeChange = '';
      display.querySelector('.mg-display-footer').prepend(change);
      paintRope();
    }
    function renderRopeRoster(controls) {
      const section = el('section', 'mg-roster');
      section.setAttribute('aria-label', '참가자 탈락 기록과 순위');
      section.append(el('h3', '', ropeState === 'finished' ? '최종 순위 · 오래 뛴 순서' : `참가자 · ${ropePlayers.filter(p => p.outAt === null).length}명 남음`));
      const list = el('ol', 'mg-roster-list');
      const results = ropeState === 'finished'
        ? ropePlayers.slice().sort((a, b) => Number(b.survived) - Number(a.survived) || b.outAt - a.outAt || a.id - b.id)
        : ropePlayers.slice().sort((a, b) => Number(a.outAt !== null) - Number(b.outAt !== null) || (b.outAt || 0) - (a.outAt || 0) || a.id - b.id);
      let rank = 1;
      results.forEach((player, index) => {
        if (ropeState === 'finished' && index && (player.survived !== results[index - 1].survived || player.outAt !== results[index - 1].outAt)) rank = index + 1;
        const item = el('li', `mg-roster-item${player.outAt !== null ? ' is-out' : ''}`);
        const name = el('span', 'mg-roster-name', player.name);
        const stamp = el('small', 'mg-roster-time', player.outAt === null ? '뛰는 중' : `${ropeTime(player.outAt)}${player.survived ? ' · 최종 생존' : ropeState === 'finished' ? '' : ' 탈락'}`);
        const info = el('div', 'mg-roster-info'); info.append(name, stamp);
        if (ropeState === 'finished') item.append(el('b', 'mg-roster-rank', `${rank}위`), info);
        else {
          const out = btn(player.outAt === null ? '탈락 기록' : '기록 완료', 'rope-out', 'mg-button mg-rope-out');
          out.dataset.player = String(player.id);
          out.setAttribute('aria-label', `${player.name} 탈락 기록`);
          out.disabled = player.outAt !== null || !['running', 'paused'].includes(ropeState);
          item.append(info, out);
        }
        list.append(item);
      });
      section.append(list);
      hint(section, '마지막까지 남은 친구가 1위예요. 탈락 시각이 같으면 공동 순위예요.');
      controls.append(section);
    }
    function paintRope() {
      if (disposed || activity !== 'rope') return;
      const elapsed = currentRopeTime();
      const clock = panel.querySelector('[data-rope-elapsed]');
      if (clock) clock.textContent = ropeTime(elapsed);
      const active = ['running', 'paused'].includes(ropeState);
      const left = ropeConfig ? Math.max(0, ropeConfig.interval * 1000 - elapsed % (ropeConfig.interval * 1000)) : 0;
      const fill = panel.querySelector('.mg-rope-fill');
      if (fill) fill.style.width = `${ropeConfig && active ? left / (ropeConfig.interval * 10) : 100}%`;
      const change = panel.querySelector('[data-rope-change]');
      if (change) change.textContent = active ? `다음 동작까지 ${Math.ceil(left / 1000)}초${ropeState === 'paused' ? ' · 멈춤' : ''}` : ropeState === 'finished' ? '경기 완료' : '시작 안내 후 동작이 바뀌어요';
      const preview = panel.querySelector('[data-rope-preview]');
      if (preview) preview.textContent = active && ropeConfig?.preview && ropeConfig.order === 'ordered' ? `다음 · ${ropeConfig.moves[(ropeMove + 1) % ropeConfig.moves.length]}` : '';
    }
    function tickRope() {
      if (disposed || ropeState !== 'running') return;
      if (!root.isConnected) { dispose(); return; }
      const elapsed = currentRopeTime();
      const step = Math.floor(elapsed / (ropeConfig.interval * 1000));
      if (step > ropeStep) {
        ropeStep = step;
        if (ropeConfig.moves.length > 1) {
          ropeMove = ropeConfig.order === 'ordered' ? step % ropeConfig.moves.length : (ropeMove + 1 + Math.floor(Math.random() * (ropeConfig.moves.length - 1))) % ropeConfig.moves.length;
        }
        const title = panel.querySelector('[data-rope-move]');
        if (title) title.textContent = ropeConfig.moves[ropeMove];
        const count = panel.querySelector('[data-rope-step]');
        if (count) count.textContent = String(step + 1);
        const live = panel.querySelector('[data-rope-status]');
        if (live) live.textContent = `동작 ${step + 1} · ${ropeConfig.moves[ropeMove]}`;
        if (ropeConfig.read) window.sayGame?.(ropeConfig.moves[ropeMove]);
        sound('tap');
      }
      const milestone = Math.floor(elapsed / 10000) * 10;
      if (milestone >= 10 && milestone > ropeLastVoice) {
        ropeLastVoice = milestone;
        if (ropeConfig.voice) window.clockAudio?.elapsed?.(milestone);
      }
      paintRope();
    }
    function cancelRopePreparation() {
      preparationToken++;
      const cancel = cancelPreparation; cancelPreparation = null;
      cancel?.();
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      fallbackTimer = null; ropePhase = '';
    }
    function beginRope() {
      captureDrafts();
      if (ropeState === 'idle' || ropeState === 'finished') {
        const moves = Array.from(new Set(lines(drafts['rope-moves'])));
        const interval = Number(options['rope-interval']);
        if (!moves.length || !Number.isInteger(interval) || interval < 1 || interval > 600) {
          warnings.rope = !moves.length ? '줄넘기 동작을 한 개 이상 입력해 주세요.' : '한 동작 시간을 1~600초 사이의 정수로 입력해 주세요.';
          const details = panel.querySelector('.mg-settings');
          if (details) details.open = true;
          settingsOpen.rope = true; render(); return;
        }
        ropeElapsed = 0; ropeStep = 0; ropeWinner = ''; ropeLastVoice = 0;
        ropeConfig = { moves, interval, order: options['rope-order'], voice: options['rope-voice'] === 'on', read: options['rope-read'] === 'on', preview: options['rope-preview'] === 'on' };
        ropeMove = ropeConfig.order === 'ordered' ? 0 : Math.floor(Math.random() * moves.length);
        ropePlayers = lines(drafts['rope-players']).map((name, id) => ({ id, name, outAt: null, survived: false }));
      }
      warnings.rope = ''; settingsOpen.rope = false;
      const details = panel.querySelector('.mg-settings');
      if (details) details.open = false;
      stopTimer(); cancelRopePreparation();
      ropeState = 'preparing'; ropePhase = 'ready';
      const token = preparationToken;
      const valid = () => !disposed && root.isConnected && ropeState === 'preparing' && token === preparationToken;
      const onPhase = next => { if (valid()) { ropePhase = next; render(); } };
      const onStart = () => {
        if (!valid()) return;
        cancelPreparation = null; ropePhase = ''; ropeState = 'running';
        ropeLastVoice = Math.floor(ropeElapsed / 10000) * 10;
        window.clockAudio?.countUp?.(ropeElapsed / 1000);
        ropeStartedAt = performance.now();
        schedule(tickRope, 40, true); render();
        if (ropeConfig.read) window.sayGame?.(ropeConfig.moves[ropeMove]);
      };
      render();
      if (typeof window.clockAudio?.prepare === 'function') {
        const cancel = window.clockAudio.prepare(null, { gapMs: 1000, onPhase, onStart });
        if (valid()) cancelPreparation = cancel;
      } else {
        fallbackTimer = window.setTimeout(() => {
          if (!valid()) return;
          onPhase('gap');
          fallbackTimer = window.setTimeout(() => {
            if (!valid()) return;
            onPhase('start'); fallbackTimer = window.setTimeout(onStart, 700);
          }, 1000);
        }, 700);
      }
    }
    function toggleRope() {
      if (ropeState === 'preparing') {
        cancelRopePreparation(); window.clockAudio?.stop?.();
        ropeState = 'paused'; render();
      } else if (ropeState === 'running') {
        tickRope(); ropeElapsed = currentRopeTime(); ropeState = 'paused';
        stopTimer(); window.clockAudio?.stop?.(); render();
      } else beginRope();
    }
    function eliminateRope(id) {
      if (!['running', 'paused'].includes(ropeState)) return;
      const player = ropePlayers.find(item => item.id === id);
      if (!player || player.outAt !== null) return;
      player.outAt = recordTime();
      const remaining = ropePlayers.filter(item => item.outAt === null);
      if (remaining.length <= 1) finishRope();
      else { sound('choose'); render(); }
    }
    function finishRope() {
      if (!['running', 'paused'].includes(ropeState)) return;
      captureDrafts();
      ropeElapsed = recordTime(); stopTimer(); cancelRopePreparation();
      const standing = ropePlayers.filter(player => player.outAt === null);
      standing.forEach(player => { player.outAt = ropeElapsed; player.survived = true; });
      if (ropePlayers.length) {
        const longest = Math.max(...ropePlayers.map(player => player.outAt));
        const winners = standing.length ? standing : ropePlayers.filter(player => player.outAt === longest);
        ropeWinner = `${winners.map(player => player.name).join(' · ')}${winners.length > 1 ? ' 공동 우승' : ''}`;
      } else ropeWinner = drafts['rope-winner'].trim() || '마지막까지 남은 친구';
      ropeState = 'finished';
      if (typeof window.clockAudio?.end === 'function') window.clockAudio.end('왕중왕전 종료! 끝까지 잘 뛰었어요.');
      else sound('buzzer');
      render();
    }
    function resetRope() {
      captureDrafts(); stopTimer(); cancelRopePreparation(); window.clockAudio?.stop?.();
      ropeState = 'idle'; ropeElapsed = 0; ropeStartedAt = 0; ropeConfig = null;
      ropePlayers = []; ropeWinner = ''; ropeStep = 0; ropeMove = 0; ropeLastVoice = 0; warnings.rope = '';
      render();
    }

    function renderSignal() {
      const messages = { idle: '준비', wait: '기다려요', go: '지금!', early: '너무 빨라요', result: String(signalMs) };
      const notes = { idle: '시작을 누르고 초록 신호를 기다리세요.', wait: '아직 누르지 마세요. 초록색으로 바뀌면 바로 눌러요!', go: '초록 신호! 지금 반응 버튼을 누르세요.', early: '초록 신호 전에 눌렀어요. 다시 도전해요.', result: '초록 신호가 뜬 뒤 버튼을 누르기까지의 시간이에요.' };
      const { display, stage, controls } = layout('반응 신호', notes[signalState], ['상태', signalState === 'go' ? '초록 신호' : signalState === 'wait' ? '대기 중' : '반응 도전'], ['기록', signalState === 'result' ? `${signalMs} ms` : '—']);
      display.dataset.state = signalState;
      const result = el('div', 'mg-signal-box');
      result.setAttribute('role', 'status');
      result.setAttribute('aria-live', 'assertive');
      result.append(el('b', 'mg-giant', messages[signalState]));
      if (signalState === 'result') result.append(el('span', 'mg-result-caption', '밀리초 · ms'));
      stage.append(result);
      const reacting = signalState === 'wait' || signalState === 'go';
      const primary = btn(reacting ? '반응 버튼' : signalState === 'idle' ? '시작' : '다시 도전', reacting ? 'react' : 'signal-start', 'mg-button mg-primary');
      controlRow(controls, primary, btn('리셋', 'signal-reset', 'mg-button mg-secondary'));
      chips(controls, ['초록 신호에 반응', 'ms 기록', '무작위 대기']);
      const body = settings(controls);
      select(body, '신호 대기 시간', 'signal-delay', [['normal', '기본 · 1.5~5초'], ['quick', '빠르게 · 1~3초'], ['slow', '차분하게 · 3~7초']]);
      hint(body, '주황색은 대기, 초록색은 출발 신호예요. 너무 일찍 누르면 다시 도전해요.');
      hint(controls, '버튼에 초점을 두고 Space 또는 Enter로도 반응할 수 있어요.');
    }
    function startSignal() {
      if (signalState === 'wait' || signalState === 'go') return;
      captureDrafts();
      signalState = 'wait';
      signalMs = 0;
      const delays = { normal: [1500, 3500], quick: [1000, 2000], slow: [3000, 4000] };
      const [minimum, range] = delays[options['signal-delay']] || delays.normal;
      render();
      schedule(() => {
        if (activity !== 'signal') return;
        signalState = 'go';
        render();
        signalStartedAt = performance.now();
        sound('draw');
      }, minimum + Math.random() * range);
    }
    function reactSignal() {
      if (signalState === 'wait') { stopTimer(); signalState = 'early'; sound('buzzer'); }
      else if (signalState === 'go') { signalMs = Math.max(0, Math.round(performance.now() - signalStartedAt)); signalState = 'result'; sound('choose'); }
      else return;
      render();
    }

    function renderBomb() {
      const current = bombNames.length ? bombNames[turn % bombNames.length] : '';
      const { display, stage, controls } = layout('폭탄 게임', bombRunning ? '폭탄을 가진 친구가 버튼을 눌러 다음 친구에게 전달해요.' : bombResult || '이름을 적고 시작해요. 폭탄이 터지면 멈춰요!', ['전달', `${passes}회`], ['라운드', bombRunning ? '진행 중' : bombExploded ? '종료' : '준비']);
      display.dataset.state = bombExploded ? 'exploded' : bombRunning ? 'running' : 'idle';
      const status = el('div', 'mg-bomb-status');
      status.setAttribute('role', 'status');
      status.append(el('span', 'mg-result-label', bombExploded ? '폭탄이 터졌어요!' : bombRunning ? '지금 폭탄을 가진 친구' : '폭탄을 전달해요'), el('b', `mg-giant${current ? ' mg-name' : ''}`, current || '폭탄 게임'));
      if (bombExploded) status.append(el('span', 'mg-result-caption', '친구에게 박수! 다시 도전해요.'));
      stage.append(status);
      const primary = btn(bombRunning ? '다음 친구에게 전달' : '시작', bombRunning ? 'bomb-pass' : 'bomb-start', 'mg-button mg-primary');
      controlRow(controls, primary, btn('리셋', 'bomb-reset', 'mg-button mg-secondary'));
      const stop = btn('정지', 'bomb-stop', 'mg-button mg-secondary mg-stop');
      stop.disabled = !bombRunning;
      controls.append(stop);
      chips(controls, [options['bomb-duration'] === 'random' ? '8~35초 랜덤' : `${options['bomb-duration']}초`, '순서대로 전달', '안전한 놀이']);
      const body = settings(controls, '설정 · 참가자');
      textarea(body, '참가자 목록', 'bomb-players', '예:\n지우\n민준\n서연', 4);
      select(body, '폭탄 시간 · 다음 시작부터 적용', 'bomb-duration', [['random', '랜덤 · 8~35초'], ['10', '10초'], ['20', '20초'], ['30', '30초']]);
      hint(body, '두 명 이상의 이름을 적어요. 처음 가진 친구는 무작위로 정해져요.');
      if (bombResult) warning(controls, bombResult);
      hint(controls, '서로 밀거나 던지지 않아요. 버튼으로만 폭탄을 전달해요.');
      const meter = display.querySelector('.mg-stage-rule');
      meter.classList.add('mg-bomb-meter');
      meter.setAttribute('aria-hidden', 'true');
      const fill = el('span', 'mg-bomb-fill');
      meter.append(fill);
      updateFuse();
    }
    function updateFuse() {
      const fill = panel.querySelector('.mg-bomb-fill');
      if (fill) fill.style.width = `${bombDuration ? Math.min(100, (performance.now() - bombStartedAt) / bombDuration * 100) : 0}%`;
    }
    function startBomb() {
      if (bombRunning) return;
      captureDrafts();
      const names = lines(drafts['bomb-players']);
      if (names.length < 2) { bombResult = '두 명 이상의 이름을 입력해 주세요.'; render(); return; }
      bombNames = names;
      turn = Math.floor(Math.random() * names.length);
      passes = 0;
      bombResult = '';
      bombExploded = false;
      bombRunning = true;
      bombStartedAt = performance.now();
      bombDuration = options['bomb-duration'] === 'random' ? 8000 + Math.random() * 27000 : Number(options['bomb-duration']) * 1000;
      schedule(() => {
        if (!bombRunning || activity !== 'bomb') return;
        updateFuse();
        if (performance.now() - bombStartedAt >= bombDuration) {
          stopTimer();
          bombRunning = false;
          bombExploded = true;
          bombResult = `${bombNames[turn % bombNames.length]} 친구가 폭탄을 가지고 있었어요.`;
          sound('buzzer');
          render();
        }
      }, 100, true);
      sound('tap');
      render();
    }
    function passBomb() {
      if (!bombRunning) return;
      turn++;
      passes++;
      sound('tap');
      render();
    }

    function renderFate() {
      const { display, stage, controls } = layout('운명의 판', drawing ? '목록을 섞고 있어요. 잠시만 기다려요.' : fateResult ? '오늘의 동작이 정해졌어요. 편안한 범위에서 도전해요.' : '목록을 바꾸고, 오늘의 동작을 뽑아보세요.', ['항목', `${lines(drafts['fate-items']).length}개`], ['상태', drawing ? '섞는 중' : fateResult ? '선택 완료' : '준비']);
      display.dataset.state = drawing ? 'drawing' : fateResult ? 'result' : 'idle';
      const result = el('div', 'mg-fate-result');
      result.setAttribute('role', 'status');
      result.append(el('span', 'mg-result-label', drawing ? '운명의 판을 섞는 중' : fateResult ? '오늘의 동작' : '어떤 동작이 나올까요?'), el('b', fateResult && !drawing ? 'mg-fate-choice' : 'mg-question', drawing ? '…' : fateResult || '?'));
      stage.append(result);
      const draw = btn(drawing ? '섞는 중…' : fateResult ? '다시 뽑기' : '섞고 뽑기', 'draw', 'mg-button mg-primary');
      draw.disabled = drawing;
      controlRow(controls, draw, btn('리셋', 'fate-reset', 'mg-button mg-secondary'));
      chips(controls, ['무작위 뽑기', '직접 목록 편집', '동작 · 칭찬']);
      const body = settings(controls, '설정 · 동작 목록');
      textarea(body, '동작·칭찬 목록', 'fate-items', '예:\n기합 외치기\n친구 칭찬하기', 6);
      body.append(btn('기본 목록 불러오기', 'fate-defaults', 'mg-button mg-secondary mg-defaults'));
      hint(body, '한 줄에 항목 하나씩 적어요. 기본 목록은 안전한 동작과 칭찬으로 구성돼요.');
      warning(controls, warnings.fate);
      hint(controls, '아프거나 어려운 동작은 무리하지 않아요. 리셋해도 편집한 목록은 남아 있어요.');
    }
    function drawFate() {
      if (drawing) return;
      captureDrafts();
      const values = lines(drafts['fate-items']);
      if (!values.length) { warnings.fate = '항목을 한 개 이상 입력해 주세요.'; render(); return; }
      warnings.fate = '';
      drawing = true;
      fateResult = '';
      render();
      sound('draw');
      schedule(() => {
        if (activity !== 'fate') return;
        fateResult = shuffled(values)[0];
        drawing = false;
        sound('choose');
        render();
      }, 650);
    }
    function resetBomb() {
      stopTimer();
      bombRunning = false;
      bombExploded = false;
      bombNames = [];
      bombResult = '';
      turn = 0;
      passes = 0;
      bombDuration = 0;
    }
    function handleClick(event) {
      const target = event.target.closest('button');
      if (!target || !root.contains(target) || disposed || target.disabled) return;
      if (target.dataset.activity) {
        if (mode !== 'equipment' || !activities.some(([id]) => id === target.dataset.activity)) return;
        if (activity === target.dataset.activity) return;
        captureDrafts();
        stopTimer();
        if (bombRunning) { bombRunning = false; bombResult = '화면을 옮겨 게임을 멈췄어요. 다시 시작해요.'; }
        if (signalState === 'wait' || signalState === 'go') { signalState = 'idle'; signalMs = 0; }
        drawing = false;
        activity = target.dataset.activity;
        render();
        return;
      }
      const action = target.dataset.action;
      if (action === 'rope-toggle') toggleRope();
      else if (action === 'rope-reset') resetRope();
      else if (action === 'rope-out') eliminateRope(Number(target.dataset.player));
      else if (action === 'rope-finish') finishRope();
      else if (action === 'signal-start') startSignal();
      else if (action === 'react') reactSignal();
      else if (action === 'signal-reset') { stopTimer(); signalState = 'idle'; signalMs = 0; render(); }
      else if (action === 'bomb-start') startBomb();
      else if (action === 'bomb-pass') passBomb();
      else if (action === 'bomb-stop') { stopTimer(); bombRunning = false; bombResult = '게임을 멈췄어요. 시작을 누르면 새 라운드를 시작해요.'; render(); }
      else if (action === 'bomb-reset') { resetBomb(); render(); }
      else if (action === 'draw') drawFate();
      else if (action === 'fate-reset' || action === 'fate-defaults') {
        stopTimer();
        drawing = false;
        fateResult = '';
        warnings.fate = '';
        if (action === 'fate-defaults') {
          drafts['fate-items'] = safeDefaults.join('\n');
          const input = panel.querySelector('[data-field="fate-items"]');
          if (input) input.value = drafts['fate-items'];
        }
        render();
      }
    }
    function handleKey(event) {
      if (mode !== 'rope' || disposed || !root.isConnected || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target.closest('input, textarea, select, button, a, summary, [contenteditable="true"]')) return;
      if (event.code === 'Space') { event.preventDefault(); toggleRope(); }
      else if (event.key.toLowerCase() === 'r') { event.preventDefault(); resetRope(); }
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      stopTimer();
      cancelRopePreparation();
      if (mode === 'rope') window.clockAudio?.stop?.();
      bombRunning = false;
      drawing = false;
      detachObserver?.disconnect();
      root.removeEventListener('click', handleClick);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('pagehide', dispose);
      root.remove();
      if (activeClose === dispose) activeClose = null;
    }
    root.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('pagehide', dispose);
    if (typeof MutationObserver === 'function') {
      detachObserver = new MutationObserver(() => { if (!root.isConnected) dispose(); });
      detachObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
    activeClose = dispose;
    render();
    return dispose;
  }
  function close() { const fn = activeClose; activeClose = null; fn?.(); }
  window.MondayGames = Object.freeze({ mount, close });
})();
