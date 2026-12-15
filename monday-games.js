/* Standalone Monday mini-games. Each mount owns its DOM, events, and timers. */
(() => {
  'use strict';
  let activeClose = null;
  const equipmentActivities = ['signal', 'bomb'];
  const signalDefaults = ['앞차기', '몸통 지르기', '아래 막기', '만세', '한 발 서기', '제자리 점프'];
  const signalStorageKey = 'dojang-playroom.signal-movements.v1';
  const ropeDefaults = ['양발 모아 뛰기', '번갈아 뛰기', '가위바위보 뛰기', '뒤로 뛰기', '한 발 뛰기', '이중 뛰기'];
  const sound = name => { try { window.playGameSound?.(name); } catch (_) {} };
  const lines = value => value.split(/\r?\n/).map(name => name.trim()).filter(Boolean);

  function mount(host, opts = { mode: 'rope' }) {
    close();
    const mode = opts?.mode === 'equipment' ? 'equipment' : 'rope';
    let disposed = false, activity = mode === 'rope' ? 'rope' : equipmentActivities.includes(opts?.tab) ? opts.tab : 'signal';
    let timer = null, timerEpoch = 0, detachObserver = null;
    let ropeState = 'idle', ropeElapsed = 0, ropeStartedAt = 0, ropePhase = '';
    let ropeConfig = null, ropePlayers = [], ropeWinner = '', ropeStep = 0, ropeMove = 0, ropeLastVoice = 0;
    let preparationToken = 0, cancelPreparation = null, fallbackTimer = null;
    let signalState = 'idle', signalMovement = '', lastSignalMovement = '';
    let signalMoves = signalDefaults.slice(), editingMovement = -1;
    let signalConfig = null, signalElapsed = 0, signalStartedAt = 0, signalNextAt = 0;
    let signalPreparationToken = 0, cancelSignalReady = null, signalFallback = null, signalPhase = '';
    let signalEndedNaturally = false;
    let signalNotice = '';
    let bombRunning = false, bombResult = '', bombExploded = false;
    if (mode === 'equipment') {
      try {
        const saved = JSON.parse(window.localStorage.getItem(signalStorageKey));
        if (Array.isArray(saved) && saved.every(value => typeof value === 'string' && value.trim() && value.trim().length <= 40)) {
          signalMoves = Array.from(new Set(saved.map(value => value.trim())));
        }
      } catch (_) {}
    }
    const drafts = { 'rope-players': '', 'rope-moves': ropeDefaults.join('\n'), 'rope-winner': '', 'signal-new': '', 'signal-edit': '' };
    const options = { 'rope-interval': '20', 'rope-order': 'random', 'rope-voice': 'on', 'rope-read': 'on', 'rope-preview': 'off', 'signal-delay': 'normal', 'signal-duration': '60', 'bomb-min': '8', 'bomb-max': '35' };
    const settingsOpen = { rope: false, signal: true, bomb: true };
    const warnings = { rope: '', signal: '', bomb: '' };
    const root = el('section', 'mg-root');
    root.dataset.mode = mode;
    root.setAttribute('aria-label', mode === 'rope' ? '왕중왕전 · 줄넘기 오래 뛰기' : '장비실 미니게임');
    const panel = el('div', 'mg-panel');
    root.append(panel);
    host.replaceChildren(root);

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
        if (!root.isConnected) { dispose(); return; }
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
    function controlRow(controls, ...buttons) {
      const row = el('div', 'mg-control-row');
      row.append(...buttons.filter(Boolean));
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
      const ws = document.querySelector('#app > .workspace');
      const prevWsTop = ws ? ws.scrollTop : 0;
      const prevWinX = window.scrollX;
      const prevWinY = window.scrollY;
      const focused = panel.contains(document.activeElement) ? document.activeElement.dataset.action : null;
      captureDrafts();
      panel.replaceChildren();
      root.dataset.game = activity;
      if (activity === 'rope') renderRope();
      else if (activity === 'signal') renderSignal();
      else if (activity === 'bomb') renderBomb();
      if (focused) {
        const next = Array.from(panel.querySelectorAll('[data-action]')).find(button => button.dataset.action === focused && !button.disabled);
        (next || panel.querySelector('.mg-primary:not(:disabled)'))?.focus({ preventScroll: true });
      }
      const restoreScroll = () => {
        if (ws && Math.abs(ws.scrollTop - prevWsTop) > 1) ws.scrollTop = prevWsTop;
        if (Math.abs(window.scrollY - prevWinY) > 1) window.scrollTo(prevWinX, prevWinY);
      };
      restoreScroll();
      if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(restoreScroll);
    }

    const ropeTime = ms => {
      const totalSec = Math.floor(Math.max(0, ms) / 1000);
      return `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, '0')}`;
    };
    const currentRopeTime = () => ropeState === 'running' ? ropeElapsed + performance.now() - ropeStartedAt : ropeElapsed;
    const recordTime = () => Math.floor(currentRopeTime() / 10) * 10;
    const ropePhaseText = () => ropePhase === 'start' ? '시작!' : '준비';
    const ropeActive = () => ['preparing', 'running', 'paused'].includes(ropeState);
    function renderRope() {
      const remaining = ropePlayers.filter(player => player.outAt === null);
      const phase = ropeState === 'preparing';
      const finished = ropeState === 'finished';
      const move = ropeConfig?.moves[ropeMove] || ropeDefaults[0];
      const status = { idle: '줄넘기 동작을 따라 계속 뛰어요. 가장 오래 남은 친구가 우승해요.', preparing: '준비 안내가 끝나면 시간을 재요.', running: '동작이 바뀌어도 계속 뛰어요. 멈춘 친구는 선생님이 탈락을 기록해요.', paused: '시간과 동작 변경을 멈췄어요. 계속하기도 준비 후에 시작해요.', finished: '끝까지 도전한 모든 친구에게 큰 박수를 보내요.' };
      const { display, stage, controls } = layout('왕중왕전', status[ropeState], ['동작', ropeConfig ? String(ropeStep + 1) : '0'], ['경과 시간', ropeTime(currentRopeTime())]);
      display.dataset.state = ropeState;
      display.querySelector('.mg-metric:first-child b').dataset.ropeStep = '';
      const clock = display.querySelector('.mg-metric:last-child b');
      clock.classList.add('mg-rope-clock');
      clock.dataset.ropeElapsed = '';
      clock.setAttribute('role', 'timer');
      clock.setAttribute('aria-live', 'off');
      const nextMetric = el('div', 'mg-metric mg-metric-next');
      const nextVal = el('b', 'mg-rope-clock', '—');
      nextVal.dataset.ropeChange = '';
      nextMetric.append(el('span', '', '다음 동작까지'), nextVal);
      display.querySelector('.mg-metrics').append(nextMetric);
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
      const resetBtn = btn('리셋', 'rope-reset', 'mg-button mg-secondary');
      if (ropeState !== 'finished') {
        const finish = btn(ropePlayers.length ? '공동 우승 · 종료' : '우승 확정', 'rope-finish', 'mg-button mg-secondary mg-rope-finish');
        finish.disabled = !['running', 'paused'].includes(ropeState);
        controlRow(controls, primary, resetBtn, finish);
      } else {
        controlRow(controls, primary, resetBtn);
      }
      chips(controls, [ropeConfig?.order === 'ordered' || (!ropeConfig && options['rope-order'] === 'ordered') ? '적은 순서대로' : '랜덤 · 연속 중복 없음', `${ropeConfig?.interval || options['rope-interval']}초씩`, '마지막까지 도전']);
      if (ropePlayers.length && ropeState !== 'idle') renderRopeRoster(controls);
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
      if (change) change.textContent = active ? `${Math.ceil(left / 1000)}초` : ropeState === 'finished' ? '완료' : '—';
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
        const cancel = window.clockAudio.prepare(null, { gapMs: 1000, startOnSpeechBegin: true, onPhase, onStart });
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
      } else ropeWinner = '우승 축하합니다!';
      ropeState = 'finished';
      try {
        window.playGameSound?.('fanfare');
        if (typeof window.clockAudio?.end === 'function') window.clockAudio.end('왕중왕전 우승을 축하합니다!');
        else sound('buzzer');
      } catch (_) {}
      render();
      const escGame = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      let ropeRankHtml = '';
      if (ropePlayers.length) {
        const sorted = ropePlayers.slice().sort((a, b) => Number(b.survived) - Number(a.survived) || b.outAt - a.outAt || a.id - b.id);
        let r = 1;
        ropeRankHtml = `<ol class="ifirst-popup-rank-list">${sorted.map((p, idx) => {
          if (idx && (p.survived !== sorted[idx - 1].survived || p.outAt !== sorted[idx - 1].outAt)) r = idx + 1;
          return `<li><b>${r}위</b><span>${escGame(p.name)}</span><small>${ropeTime(p.outAt)}${p.survived ? ' · 최종 생존' : ''}</small></li>`;
        }).join('')}</ol>`;
      }
      window.showIfirstResultPopup?.(panel.querySelector('.mg-display'), ropeWinner, `${ropeTime(ropeElapsed)} · 끝까지 뛰었어요!`, '#facc15', () => { resetRope(); }, ropeRankHtml ? { extraHtml: ropeRankHtml } : null);
      try {
        const winTitle = panel.querySelector('[data-rope-move]');
        if (winTitle) winTitle.classList.add('is-rope-celebrate');
        window.triggerGameFx?.('confetti', panel);
        window.setTimeout(() => window.triggerGameFx?.('confetti', panel), 450);
      } catch (_) {}
    }
    function resetRope() {
      captureDrafts(); stopTimer(); cancelRopePreparation(); window.clockAudio?.stop?.();
      window.hideIfirstResultPopup?.(panel);
      ropeState = 'idle'; ropeElapsed = 0; ropeStartedAt = 0; ropeConfig = null;
      ropePlayers = []; ropeWinner = ''; ropeStep = 0; ropeMove = 0; ropeLastVoice = 0; warnings.rope = '';
      render();
    }

    function setDraft(field, value) {
      drafts[field] = value;
      const input = panel.querySelector(`[data-field="${field}"]`);
      if (input) input.value = value;
    }
    function persistSignalMoves() {
      try {
        window.localStorage.setItem(signalStorageKey, JSON.stringify(signalMoves));
        signalNotice = '동작 목록을 저장했어요.';
      } catch (_) {
        signalNotice = '';
        warnings.signal = '이 브라우저에 저장하지 못했어요. 현재 화면에서는 사용할 수 있어요.';
      }
    }
    function renderMovementEditor(parent) {
      const busy = signalActive();
      const section = el('section', 'mg-movement-editor');
      section.setAttribute('aria-label', '반응 도전 동작 목록 편집');
      section.append(el('h3', '', `동작 목록 · ${signalMoves.length}개`));
      const list = el('ul', 'mg-movement-list');
      signalMoves.forEach((movement, index) => {
        const item = el('li', 'mg-movement-item');
        const actions = el('div', 'mg-movement-actions');
        if (editingMovement === index) {
          const input = el('input', 'mg-input mg-single-input');
          input.type = 'text'; input.maxLength = 40;
          input.dataset.field = 'signal-edit'; input.value = drafts['signal-edit'];
          input.setAttribute('aria-label', `${movement} 동작 수정`);
          input.disabled = busy;
          item.append(input);
          actions.append(btn('저장', 'signal-save', 'mg-button mg-movement-button'), btn('취소', 'signal-edit-cancel', 'mg-button mg-movement-button'));
        } else {
          item.append(el('span', 'mg-movement-text', movement));
          const edit = btn('수정', 'signal-edit', 'mg-button mg-movement-button');
          edit.dataset.movement = String(index); edit.setAttribute('aria-label', `${movement} 수정`);
          const remove = btn('삭제', 'signal-delete', 'mg-button mg-movement-button');
          remove.dataset.movement = String(index); remove.setAttribute('aria-label', `${movement} 삭제`);
          edit.disabled = editingMovement !== -1;
          remove.disabled = editingMovement !== -1;
          actions.append(edit, remove);
        }
        if (busy) actions.querySelectorAll('button').forEach(button => { button.disabled = true; });
        item.append(actions); list.append(item);
      });
      section.append(list);
      const add = el('div', 'mg-movement-add');
      const label = el('label', 'mg-field', '새 동작');
      const input = el('input', 'mg-input mg-single-input');
      input.type = 'text'; input.maxLength = 40; input.dataset.field = 'signal-new';
      input.value = drafts['signal-new']; input.placeholder = '예: 앞차기';
      input.setAttribute('aria-label', '추가할 새 동작'); input.disabled = busy || editingMovement !== -1;
      label.append(input);
      const button = btn('추가', 'signal-add', 'mg-button mg-secondary');
      button.disabled = busy || editingMovement !== -1;
      add.append(label, button); section.append(add);
      hint(section, '아이들이 따라 할 동작을 짧게 적어요. 추가·수정·삭제한 목록은 자동으로 저장돼요.');
      parent.append(section);
    }
    function renderSignal() {
      const phaseText = signalPhase === 'start' ? '시작!' : signalPhase === 'gap' ? '1초 대기' : '준비';
      const messages = { idle: '준비', preparing: phaseText, show: signalMovement, paused: signalMovement || '준비', finished: signalEndedNaturally ? '도전 완료!' : '도전 정지' };
      const statuses = { idle: '준비', preparing: '시작 준비', show: '동작 도전', paused: '일시정지', finished: '종료' };
      const notes = { idle: '정한 시간 동안 바뀌는 동작을 몸으로 따라 해요.', preparing: '준비 안내가 끝나면 시간과 동작 도전이 시작돼요.', show: '화면에 나온 동작을 따라 해요. 시간이 끝날 때까지 계속 바뀌어요!', paused: '시간과 동작 변경을 멈췄어요. 계속하기를 누르면 다시 준비해요.', finished: signalEndedNaturally ? '시간이 끝났어요. 끝까지 도전한 모두에게 박수를 보내요!' : '도전을 멈췄어요. 시작을 누르면 새 도전을 시작해요.' };
      const { display, stage, controls } = layout('반응 도전', notes[signalState], ['상태', statuses[signalState]], ['진행', '몸으로 따라 해요']);
      display.dataset.state = signalState;
      const result = el('div', 'mg-signal-box');
      result.append(el('span', 'mg-result-label', signalState === 'show' ? '지금 동작' : statuses[signalState]));
      const movement = el('b', 'mg-giant mg-signal-movement', messages[signalState]);
      movement.dataset.signalMovement = '';
      movement.setAttribute('role', 'status'); movement.setAttribute('aria-live', 'polite'); movement.setAttribute('aria-atomic', 'true');
      const clock = el('p', 'mg-signal-clock'); clock.dataset.signalRemaining = '';
      clock.setAttribute('role', 'timer'); clock.setAttribute('aria-live', 'off');
      result.append(movement, clock);
      stage.append(result);
      const primary = btn(signalState === 'preparing' ? '준비 취소' : signalState === 'show' ? '일시정지' : signalState === 'paused' ? '계속하기' : signalState === 'finished' ? '다시 시작' : '시작', signalActive() ? 'signal-pause' : 'signal-start', 'mg-button mg-primary');
      primary.disabled = editingMovement !== -1;
      const curSec = Math.max(10, Math.min(600, Math.round((Number(options['signal-duration']) || 60) / 10) * 10));
      const durPill = el('div', 'mg-duration-pill');
      const durLabel = el('strong', '', '시간');
      const minusBtn = btn('−10초', 'signal-dur-minus', 'mg-dur-btn');
      const plusBtn = btn('+10초', 'signal-dur-plus', 'mg-dur-btn');
      minusBtn.disabled = signalActive() || curSec <= 10;
      plusBtn.disabled = signalActive() || curSec >= 600;
      durPill.append(durLabel, minusBtn, plusBtn);
      const stop = btn('정지', 'signal-stop', 'mg-button mg-secondary mg-stop');
      stop.disabled = !signalActive();
      controlRow(controls, durPill, primary, stop, btn('리셋', 'signal-reset', 'mg-button mg-secondary'));
      chips(controls, ['몸으로 동작 따라 하기', '시간 동안 연속 도전', '연속 중복 없음']);
      const body = settings(controls, '설정 · 시간과 동작 목록');
      const durationLabel = el('label', 'mg-field', '도전 시간 · 초 (10초 단위)');
      const duration = el('input', 'mg-input mg-single-input');
      duration.type = 'number'; duration.min = '10'; duration.max = '600'; duration.step = '10';
      duration.dataset.option = 'signal-duration'; duration.value = String(curSec);
      durationLabel.append(duration); body.append(durationLabel);
      select(body, '동작 변경 속도', 'signal-delay', [['quick', '빠르게 · 0.3~1초'], ['normal', '보통 · 1~3초'], ['slow', '느리게 · 3~5초']]);
      renderMovementEditor(body);
      if (signalActive()) body.querySelectorAll('input, select').forEach(input => { input.disabled = true; });
      hint(body, '기본 60초(1분) · 10초 단위로 10~600초까지 설정할 수 있어요. 진행 중에는 설정과 동작 목록을 바꿀 수 없어요.');
      warning(controls, warnings.signal);
      if (signalNotice) {
        const notice = el('p', 'mg-hint mg-saved-notice', signalNotice);
        notice.setAttribute('role', 'status'); controls.append(notice);
      }
      hint(controls, '버튼을 누르지 않고 몸으로 따라 해요. 주변 친구와 간격을 확보해요.');
      paintSignal();
    }
    function signalActive() { return ['preparing', 'show', 'paused'].includes(signalState); }
    function currentSignalElapsed() { return signalElapsed + (signalState === 'show' ? performance.now() - signalStartedAt : 0); }
    function signalRemaining() { return Math.max(0, (signalConfig?.duration || Number(options['signal-duration']) * 1000 || 60000) - currentSignalElapsed()); }
    function paintSignal() {
      const clock = panel.querySelector('[data-signal-remaining]');
      const seconds = Math.ceil(signalRemaining() / 1000);
      if (clock) clock.textContent = `남은 시간 ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}${signalState === 'paused' ? ' · 멈춤' : ''}`;
    }
    function nextSignalMovement() {
      const choices = signalConfig.moves.length > 1 ? signalConfig.moves.filter(movement => movement !== lastSignalMovement) : signalConfig.moves;
      signalMovement = choices[Math.floor(Math.random() * choices.length)]; lastSignalMovement = signalMovement;
      const [minimum, range] = signalConfig.delay;
      signalNextAt = currentSignalElapsed() + minimum + Math.random() * range;
      const movement = panel.querySelector('[data-signal-movement]');
      if (movement) movement.textContent = signalMovement;
      sound('draw');
    }
    function tickSignal() {
      if (signalState !== 'show') return;
      if (signalRemaining() <= 0) { finishSignal(true); return; }
      if (currentSignalElapsed() >= signalNextAt) nextSignalMovement();
      paintSignal();
      window.clockAudio?.tick?.(Math.ceil(signalRemaining() / 1000));
    }
    function cancelSignalPreparation() {
      signalPreparationToken++;
      const cancel = cancelSignalReady; cancelSignalReady = null; cancel?.();
      if (signalFallback !== null) window.clearTimeout(signalFallback);
      signalFallback = null; signalPhase = '';
    }
    function startSignal() {
      if (signalActive() || editingMovement !== -1) return;
      captureDrafts();
      const seconds = Number(options['signal-duration']);
      if (!signalMoves.length || !Number.isInteger(seconds) || seconds < 10 || seconds > 600 || seconds % 10 !== 0) {
        warnings.signal = !signalMoves.length ? '동작을 한 개 이상 추가해 주세요.' : '도전 시간을 10~600초 사이 10초 단위로 입력해 주세요.'; settingsOpen.signal = true;
        const details = panel.querySelector('.mg-settings');
        if (details) details.open = true;
        render(); return;
      }
      const delays = { normal: [1000, 2000], quick: [300, 700], slow: [3000, 2000] };
      signalConfig = { duration: seconds * 1000, moves: signalMoves.slice(), delay: delays[options['signal-delay']] || delays.normal };
      signalElapsed = 0; signalNextAt = 0; signalMovement = ''; signalEndedNaturally = false;
      warnings.signal = ''; signalNotice = ''; prepareSignal();
    }
    function prepareSignal() {
      stopTimer(); cancelSignalPreparation();
      signalState = 'preparing'; signalPhase = 'ready';
      settingsOpen.signal = false;
      const details = panel.querySelector('.mg-settings');
      if (details) details.open = false;
      const token = signalPreparationToken;
      const valid = () => {
        if (!root.isConnected && !disposed) dispose();
        return !disposed && activity === 'signal' && signalState === 'preparing' && token === signalPreparationToken;
      };
      const onPhase = phase => { if (valid()) { signalPhase = phase; render(); } };
      const onStart = () => {
        if (!valid()) return;
        cancelSignalReady = null; signalFallback = null; signalPhase = ''; signalState = 'show'; signalStartedAt = performance.now();
        if (!signalMovement) nextSignalMovement();
        schedule(tickSignal, 25, true); render();
      };
      const fallback = () => {
        signalFallback = window.setTimeout(() => {
          if (!valid()) return;
          onPhase('gap'); signalFallback = window.setTimeout(() => {
            if (!valid()) return;
            onPhase('start'); signalFallback = window.setTimeout(onStart, 700);
          }, 1000);
        }, 700);
      };
      render();
      try {
        if (typeof window.clockAudio?.prepare === 'function') {
          const cancel = window.clockAudio.prepare(Math.ceil(signalRemaining() / 1000), { gapMs: 1000, onPhase, onStart });
          if (valid()) { if (typeof cancel === 'function') cancelSignalReady = cancel; else fallback(); }
          else if (typeof cancel === 'function') cancel();
        } else fallback();
      } catch (_) { if (valid()) fallback(); }
    }
    function pauseSignal() {
      if (signalState === 'paused') { prepareSignal(); return; }
      if (!['preparing', 'show'].includes(signalState)) return;
      if (signalState === 'show') {
        tickSignal(); if (signalState !== 'show') return;
        signalElapsed = currentSignalElapsed();
      }
      stopTimer(); cancelSignalPreparation(); window.clockAudio?.stop?.();
      signalState = 'paused'; render();
    }
    function finishSignal(natural = false) {
      if (!signalActive()) return;
      signalElapsed = natural ? signalConfig.duration : currentSignalElapsed();
      stopTimer(); cancelSignalPreparation(); signalState = 'finished'; signalEndedNaturally = natural;
      if (natural) {
        if (typeof window.clockAudio?.end === 'function') window.clockAudio.end('반응 도전 종료! 끝까지 잘했어요.');
        else sound('buzzer');
      } else window.clockAudio?.stop?.();
      render();
      if (natural || (root.getAttribute('data-dojang-focus-host') === 'true' && signalElapsed > 0)) {
        window.showIfirstResultPopup?.(panel.querySelector('.mg-display'), natural ? '시간 종료!' : '반응 도전 완료!', natural ? '끝까지 도전한 모두에게 박수!' : `진행 ${Math.max(1, Math.round(signalElapsed / 1000))}초 완료!`, '#f97316', () => resetSignal());
      }
    }
    function resetSignal() {
      stopTimer(); cancelSignalPreparation(); window.clockAudio?.stop?.();
      window.hideIfirstResultPopup?.(panel);
      signalState = 'idle'; signalMovement = ''; signalConfig = null; signalElapsed = 0; signalNextAt = 0;
      warnings.signal = ''; signalNotice = ''; render();
    }
    function editSignal(action, index) {
      if (signalActive()) return;
      captureDrafts(); warnings.signal = ''; signalNotice = '';
      if (action === 'signal-edit' && editingMovement === -1 && signalMoves[index] !== undefined) {
        editingMovement = index; setDraft('signal-edit', signalMoves[index]);
      } else if (action === 'signal-edit-cancel') {
        editingMovement = -1; setDraft('signal-edit', '');
      } else if (action === 'signal-delete' && editingMovement === -1 && signalMoves[index] !== undefined) {
        signalMoves.splice(index, 1); persistSignalMoves();
      } else if (action === 'signal-add' || action === 'signal-save') {
        if (action === 'signal-add' && editingMovement !== -1) return;
        if (action === 'signal-save' && editingMovement === -1) return;
        const field = action === 'signal-add' ? 'signal-new' : 'signal-edit';
        const movement = drafts[field].trim();
        if (!movement || movement.length > 40) warnings.signal = '동작을 1~40자로 입력해 주세요.';
        else if (signalMoves.some((value, i) => value === movement && (action === 'signal-add' || i !== editingMovement))) warnings.signal = '같은 동작이 이미 있어요. 다른 동작을 입력해 주세요.';
        else {
          if (action === 'signal-add') signalMoves.push(movement);
          else { signalMoves[editingMovement] = movement; editingMovement = -1; }
          setDraft(field, ''); persistSignalMoves();
        }
      }
      render();
      if (action === 'signal-edit') panel.querySelector('[data-field="signal-edit"]')?.focus();
    }

    let bombPreparing = false, bombPhase = '', bombPrepToken = 0, cancelBombReady = null, bombFallback = null;
    function cancelBombPrep() {
      bombPrepToken += 1;
      const cancel = cancelBombReady; cancelBombReady = null;
      if (typeof cancel === 'function') cancel();
      if (bombFallback !== null) window.clearTimeout(bombFallback); bombFallback = null;
      bombPreparing = false; bombPhase = '';
    }
    function renderBomb() {
      const phaseLabel = bombPhase === 'start' ? '시작!' : '준비';
      const note = bombPreparing ? '준비 안내가 끝나면 폭탄이 시작돼요.' : bombRunning ? '공이나 휴대폰을 옆 친구에게 전달해요. 폭탄이 터지면 멈춰요!' : bombResult || '시작을 누른 뒤 공이나 휴대폰을 친구에게 전달해요.';
      const { display, stage, controls } = layout('폭탄 게임', note, ['상태', bombPreparing ? '시작 준비' : bombRunning ? '진행 중' : bombExploded ? '종료' : '준비'], ['놀이 방법', '실제로 전달해요']);
      display.dataset.state = bombExploded ? 'exploded' : bombPreparing ? 'preparing' : bombRunning ? 'running' : 'idle';
      const status = el('div', 'mg-bomb-status');
      status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'assertive'); status.setAttribute('aria-atomic', 'true');
      const bombIcon = el('div', 'mg-bomb-visual ' + (bombExploded ? 'is-boom' : bombRunning ? 'is-live' : ''), bombExploded ? '💥' : '💣');
      status.append(bombIcon, el('span', 'mg-result-label', bombExploded ? '폭탄이 터졌어요!' : bombPreparing ? '곧 시작해요!' : bombRunning ? '언제 터질지 몰라요!' : '함께 준비해요'), el('b', 'mg-giant', bombExploded ? '펑!!' : bombPreparing ? phaseLabel : bombRunning ? '폭탄 전달!' : '폭탄 게임'));
      if (bombExploded) status.append(el('span', 'mg-result-caption', '모두 멈춰요!'));
      stage.append(status);
      const primary = btn(bombPreparing ? '준비 중...' : bombRunning ? '게임 진행 중' : bombExploded ? '다시 시작' : '시작', 'bomb-start', 'mg-button mg-primary');
      primary.disabled = bombRunning || bombPreparing;
      const stop = btn('정지', 'bomb-stop', 'mg-button mg-secondary mg-stop');
      stop.disabled = !bombRunning && !bombPreparing;
      controlRow(controls, primary, stop, btn('리셋', 'bomb-reset', 'mg-button mg-secondary'));
      chips(controls, ['공 · 휴대폰 전달', '무작위 폭발', '안전하게 건네기']);
      if (!bombRunning) {
        const body = settings(controls, '설정 · 무작위 폭탄 시간');
        const range = el('div', 'mg-bomb-range');
        [['bomb-min', '최소 시간 · 초'], ['bomb-max', '최대 시간 · 초']].forEach(([key, title]) => {
          const label = el('label', 'mg-field', title);
          const input = el('input', 'mg-input mg-single-input');
          input.type = 'number'; input.min = '1'; input.max = '600'; input.step = '1';
          input.dataset.option = key; input.value = options[key];
          label.append(input); range.append(label);
        });
        body.append(range);
        hint(body, '1~600초 사이의 정수를 입력해요. 최대 시간은 최소 시간보다 커야 해요. 그 사이에서 무작위로 터져요.');
      }
      warning(controls, warnings.bomb);
      hint(controls, '공이나 휴대폰을 던지지 말고 안전하게 건네줘요. 화면을 옮기면 게임이 멈춰요.');
    }
    function startBomb() {
      if (bombRunning) return;
      captureDrafts();
      const minimum = Number(options['bomb-min']), maximum = Number(options['bomb-max']);
      if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < 1 || maximum > 600 || minimum >= maximum) {
        warnings.bomb = '최소·최대 시간을 1~600초 사이의 정수로 입력해 주세요. 최대 시간이 더 커야 해요.';
        settingsOpen.bomb = true;
        const details = panel.querySelector('.mg-settings');
        if (details) details.open = true;
        render(); return;
      }
      if (bombPreparing) return;
      warnings.bomb = ''; bombResult = ''; bombExploded = false;
      cancelBombPrep();
      bombPreparing = true; bombPhase = 'ready';
      const token = bombPrepToken;
      const valid = () => !disposed && root.isConnected && activity === 'bomb' && bombPreparing && token === bombPrepToken;
      const onPhase = p => { if (valid()) { bombPhase = p; render(); } };
      const onStart = () => {
        if (!valid()) return;
        cancelBombReady = null; bombFallback = null; bombPreparing = false; bombPhase = ''; bombRunning = true;
        const duration = (minimum + Math.random() * (maximum - minimum)) * 1000;
        schedule(() => {
          if (!bombRunning || activity !== 'bomb') return;
          bombRunning = false; bombExploded = true;
          bombResult = '폭탄이 터졌어요! 모두 멈추고 다시 준비해요.';
          sound('bombBoom');
          render();
          window.showIfirstResultPopup?.(panel.querySelector('.mg-display'), '펑!!', '폭탄이 터졌어요! 모두 멈춰요!', '#ef4444', () => { stopTimer(); cancelBombPrep(); bombRunning = false; bombExploded = false; bombResult = ''; render(); });
          try { window.triggerGameFx?.('explosion', panel, { label: '💥 펑!!' }); } catch (_) {}
        }, duration);
        sound('tap'); render();
      };
      const fallback = () => {
        bombFallback = window.setTimeout(() => {
          if (!valid()) return;
          onPhase('gap');
          bombFallback = window.setTimeout(() => {
            if (!valid()) return;
            onPhase('start');
            bombFallback = window.setTimeout(onStart, 700);
          }, 1000);
        }, 700);
      };
      render();
      try {
        if (typeof window.clockAudio?.prepare === 'function') {
          const cancel = window.clockAudio.prepare(null, { gapMs: 1000, startText: '시작', onPhase, onStart });
          if (valid()) { if (typeof cancel === 'function') cancelBombReady = cancel; else fallback(); }
          else if (typeof cancel === 'function') cancel();
        } else fallback();
      } catch (_) { if (valid()) fallback(); }
    }
    function resetBomb() {
      cancelBombPrep(); stopTimer(); window.hideIfirstResultPopup?.(panel); bombRunning = false; bombExploded = false; bombResult = ''; warnings.bomb = '';
    }
    function handleClick(event) {
      const target = event.target.closest('button');
      if (!target || !root.contains(target) || disposed || target.disabled) return;
      const action = target.dataset.action;
      if (action === 'rope-toggle') toggleRope();
      else if (action === 'rope-reset') resetRope();
      else if (action === 'rope-out') eliminateRope(Number(target.dataset.player));
      else if (action === 'rope-finish') finishRope();
      else if (action === 'signal-dur-minus' || action === 'signal-dur-plus') {
        if (signalActive()) return;
        captureDrafts();
        const cur = Math.max(10, Math.min(600, Math.round((Number(options['signal-duration']) || 60) / 10) * 10));
        const next = Math.max(10, Math.min(600, cur + (action === 'signal-dur-plus' ? 10 : -10)));
        options['signal-duration'] = String(next);
        const durInput = panel.querySelector('[data-option="signal-duration"]');
        if (durInput) durInput.value = String(next);
        signalConfig = null;
        signalElapsed = 0;
        signalState = 'idle';
        render();
        return;
      }
      if (action === 'signal-start') startSignal();
      else if (action === 'signal-pause') pauseSignal();
      else if (action === 'signal-stop') finishSignal();
      else if (action === 'signal-reset') resetSignal();
      else if (['signal-add', 'signal-edit', 'signal-save', 'signal-edit-cancel', 'signal-delete'].includes(action)) editSignal(action, Number(target.dataset.movement));
      else if (action === 'bomb-start') startBomb();
      else if (action === 'bomb-stop') {
        const wasRunning = bombRunning;
        cancelBombPrep(); stopTimer(); bombRunning = false;
        bombResult = '게임을 멈췄어요. 시작을 누르면 새 라운드를 시작해요.';
        render();
        if (wasRunning && root.getAttribute('data-dojang-focus-host') === 'true') {
          window.showIfirstResultPopup?.(panel.querySelector('.mg-display'), '폭탄 정지!', '게임을 멈췄어요. 다시 시작하거나 설정으로 돌아갈 수 있어요.', '#f28fb7', () => { resetBomb(); render(); });
        }
      }
      else if (action === 'bomb-reset') { resetBomb(); render(); }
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
      cancelSignalPreparation();
      cancelBombPrep();
      if (mode === 'rope' || activity === 'signal' || activity === 'bomb') window.clockAudio?.stop?.();
      bombRunning = false;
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
