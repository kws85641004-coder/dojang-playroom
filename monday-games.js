/* Standalone Monday mini-games. Each mount owns its DOM, events, and timers. */
(() => {
  'use strict';
  let activeClose = null;
  const activities = [
    ['bracket', '왕중왕전', '토너먼트 대진'],
    ['signal', '반응 신호', '순발력 도전'],
    ['bomb', '폭탄 게임', '차례차례 전달'],
    ['fate', '운명의 판', '오늘의 동작 뽑기']
  ];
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

  function mount(host) {
    close();
    let disposed = false, activity = 'bracket', timer = null, timerEpoch = 0;
    let matchups = [], champion = '', roundNumber = 0, entrants = 0;
    let signalState = 'idle', signalMs = 0, signalStartedAt = 0;
    let bombNames = [], bombRunning = false, bombResult = '', bombExploded = false;
    let turn = 0, passes = 0, bombStartedAt = 0, bombDuration = 0;
    let drawing = false, fateResult = '';
    const drafts = { players: '', 'bomb-players': '', 'fate-items': safeDefaults.join('\n') };
    const options = { 'signal-delay': 'normal', 'bomb-duration': 'random' };
    const settingsOpen = { bracket: true, signal: true, bomb: true, fate: true };
    const warnings = { bracket: '', fate: '' };
    const root = el('section', 'mg-root');
    root.setAttribute('aria-label', '월요일 미니게임');
    const nav = el('nav', 'mg-nav');
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', '게임 선택');
    const panel = el('div', 'mg-panel');
    root.append(nav, panel);
    host.replaceChildren(root);
    activities.forEach(([id, title, sub]) => {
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
      controls.append(el('div', 'mg-kicker', 'MONDAY · PLAYROOM'), el('h2', 'mg-control-title', title));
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
      if (activity === 'bracket') renderBracket();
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

    function renderBracket() {
      const { stage, controls } = layout('왕중왕전', champion ? '오늘의 왕중왕에게 큰 박수를 보내요.' : matchups.length ? '승리한 친구를 눌러 다음 대진으로 진행해요.' : '참가자를 적고, 오늘의 왕중왕을 가려보세요.', ['참가자', String(entrants || lines(drafts.players).length)], ['라운드', champion ? '완료' : roundNumber ? String(roundNumber) : '준비']);
      if (champion) {
        const result = el('div', 'mg-champion');
        result.setAttribute('role', 'status');
        result.append(el('span', 'mg-result-label', '오늘의 왕중왕'), el('b', 'mg-winner-name', champion), el('span', 'mg-result-caption', '왕중왕 등극!'));
        stage.append(result);
      } else if (matchups.length) {
        stage.classList.add('mg-stage-matches');
        stage.append(el('h3', 'mg-round-title', `ROUND ${roundNumber} · ${matchups.length === 1 ? '결승' : '승자를 선택하세요'}`));
        const cards = el('div', 'mg-cards');
        matchups.forEach((match, index) => {
          const card = el('article', `mg-card${match.winner !== null ? ' is-decided' : ''}`);
          card.append(el('span', 'mg-card-label', `대결 ${index + 1}${match.b === null ? ' · 부전승' : ''}`));
          if (match.winner !== null) {
            card.append(el('h3', '', match.winner), el('p', 'mg-card-status', match.b === null ? '자동으로 다음 라운드 진출' : '승리 · 다음 라운드 진출'));
          } else {
            const choices = el('div', 'mg-match-choices');
            ['a', 'b'].forEach((side, i) => {
              if (i) choices.append(el('span', 'mg-vs', 'VS'));
              const choice = btn(match[side], 'winner', 'mg-button mg-player');
              choice.dataset.index = String(index);
              choice.dataset.side = side;
              choice.setAttribute('aria-label', `${match[side]} 승리 선택`);
              choices.append(choice);
            });
            card.append(choices);
          }
          cards.append(card);
        });
        stage.append(cards);
      } else {
        stage.append(el('h3', 'mg-giant mg-bracket-title', '왕중왕전'));
      }
      controlRow(controls, btn(matchups.length || champion ? '새 대진 · 다시 시작' : '대진 생성 · 시작', 'make-bracket', 'mg-button mg-primary'), btn('리셋', 'bracket-reset', 'mg-button mg-secondary'));
      chips(controls, ['무작위 대진', '홀수 인원 부전승', '승자 선택']);
      const body = settings(controls, '설정 · 참가자');
      textarea(body, '참가자 목록', 'players', '예:\n하늘\n보람\n도윤');
      hint(body, '한 줄에 이름 하나씩 입력해요. 두 명부터 시작할 수 있고, 홀수 인원은 자동으로 부전승 처리돼요.');
      warning(controls, warnings.bracket);
      hint(controls, '새 대진은 현재 경기를 다시 만들어요. 리셋해도 입력한 이름은 남아 있어요.');
    }
    function makeRound(names) {
      matchups = [];
      roundNumber++;
      for (let i = 0; i < names.length; i += 2) {
        const second = names[i + 1] ?? null;
        matchups.push({ a: names[i], b: second, winner: second === null ? names[i] : null });
      }
      if (matchups.length === 1 && matchups[0].winner !== null) {
        champion = matchups[0].winner;
        matchups = [];
      }
    }
    function makeBracket() {
      captureDrafts();
      const names = lines(drafts.players);
      if (names.length < 2) {
        warnings.bracket = '두 명 이상의 참가자를 입력해 주세요.';
        render();
        return;
      }
      warnings.bracket = '';
      champion = '';
      roundNumber = 0;
      entrants = names.length;
      makeRound(shuffled(names));
      sound('draw');
      render();
    }
    function advanceWinner(index, side) {
      const match = matchups[index];
      if (!match || match.winner !== null || !['a', 'b'].includes(side) || match[side] === null) return;
      match.winner = match[side];
      if (matchups.every(item => item.winner !== null)) {
        const winners = matchups.map(item => item.winner);
        if (winners.length === 1) { champion = winners[0]; matchups = []; }
        else makeRound(winners);
      }
      sound('choose');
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
      if (action === 'make-bracket') makeBracket();
      else if (action === 'winner') advanceWinner(Number(target.dataset.index), target.dataset.side);
      else if (action === 'bracket-reset') { stopTimer(); matchups = []; champion = ''; roundNumber = 0; entrants = 0; warnings.bracket = ''; render(); }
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
    function dispose() {
      if (disposed) return;
      disposed = true;
      stopTimer();
      bombRunning = false;
      drawing = false;
      root.removeEventListener('click', handleClick);
      root.remove();
      if (activeClose === dispose) activeClose = null;
    }
    root.addEventListener('click', handleClick);
    activeClose = dispose;
    render();
    return dispose;
  }
  function close() { const fn = activeClose; activeClose = null; fn?.(); }
  window.MondayGames = Object.freeze({ mount, close });
})();
