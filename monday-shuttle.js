/* 20m common beep-test, 8.0 km/h start variant. No PAPS grading or arrival sensing. */
(function (root) {
  'use strict';

  const KEY = 'dojang-monday-shuttle-v1';
  const COUNTS = [7,8,8,9,9,10,10,11,11,11,12,12,13,13,13,14,14,15,15,16,16];
  const SPEEDS = [8,9,9.5,10,10.5,11,11.5,12,12.5,13,13.5,14,14.5,15,15.5,16,16.5,17,17.5,18,18.5];
  const LEVELS = Object.freeze(COUNTS.map((legs, index) => Object.freeze({ level:index + 1, legs, speed:SPEEDS[index] })));
  const DEFAULTS = Object.freeze({ distance:20, multiplier:1, startLevel:1, voice:'round' });
  const COUNT_ONES = ['','하나','둘','셋','넷','다섯','여섯','일곱','여덟','아홉'];
  const COUNT_TENS = ['','열','스물','서른','마흔','쉰','예순','일흔','여든','아흔'];
  function koreanCount(n) {
    if (n < 10) return COUNT_ONES[n];
    if (n < 100) return COUNT_TENS[Math.floor(n / 10)] + COUNT_ONES[n % 10];
    return String(n);
  }
  const LATE_LIMIT_MS = 1000;

  function validateSettings(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('설정을 읽을 수 없어요.');
    const { distance, multiplier, startLevel, voice } = value;
    const rawGoal = value.goal === undefined || value.goal === null || value.goal === '' ? 0 : Number(value.goal);
    const goal = Number.isInteger(rawGoal) && rawGoal >= 0 && rawGoal <= 200 ? rawGoal : 0;
    if (![3,4,5,6,7,8,9,10,15,20].includes(distance)) throw new Error('편도 거리는 3m~10m, 15m, 20m 중에서 골라 주세요.');
    if (!Number.isFinite(multiplier) || multiplier < 0.5 || multiplier > 1.5 || Math.abs(multiplier * 20 - Math.round(multiplier * 20)) > 0.000001) {
      throw new Error('배속은 0.50~1.50 사이, 0.05 단위로 입력해 주세요.');
    }
    if (!Number.isInteger(startLevel) || startLevel < 1 || startLevel > 21) throw new Error('시작 단계는 1~21 중에서 골라 주세요.');
    if (!['round','leg'].includes(voice)) throw new Error('음성 기준을 골라 주세요.');
    return { distance, multiplier:Math.round(multiplier * 20) / 20, startLevel, voice, goal };
  }

  function totalLegs(startLevel = 1) {
    return LEVELS.slice(startLevel - 1).reduce((sum, row) => sum + row.legs, 0);
  }

  // completed is the number of signalled legs in this session, including a later starting level.
  function legAt(completed, startLevel = 1) {
    if (!Number.isInteger(completed) || completed < 0 || !Number.isInteger(startLevel) || startLevel < 1 || startLevel > 21) return null;
    let offset = completed;
    for (const row of LEVELS.slice(startLevel - 1)) {
      if (offset < row.legs) return { ...row, index:offset + 1 };
      offset -= row.legs;
    }
    return null;
  }

  function intervalMs(speed, distance = 20, multiplier = 1) {
    return distance * 3600 / speed / multiplier;
  }

  function fullRounds(completed) { return Math.floor(completed / 2); }
  function countForMode(completed, mode) {
    if (!Number.isInteger(completed) || completed < 0) return null;
    if (mode === 'leg') return completed;
    if (mode === 'round') return fullRounds(completed);
    return null;
  }
  const helpers = Object.freeze({ levels:LEVELS, defaults:DEFAULTS, totalLegs, legAt, intervalMs, fullRounds, countForMode, validateSettings, lateLimitMs:LATE_LIMIT_MS });
  const SHUTTLE_TIERS = [
    { min: 1, max: 2, tier: 1, badge: '🟢 워밍업 스타트', color: '#34d399' },
    { min: 3, max: 4, tier: 2, badge: '🔵 스피드 업!', color: '#38bdf8' },
    { min: 5, max: 7, tier: 3, badge: '🟣 터보 부스트!', color: '#a855f7' },
    { min: 8, max: 10, tier: 4, badge: '🟠 불꽃 질주!', color: '#f97316' },
    { min: 11, max: 14, tier: 5, badge: '🔴 한계 돌파!', color: '#ef4444' },
    { min: 15, max: 21, tier: 6, badge: '👑 전설의 러너!', color: '#facc15' }
  ];
  function shuttleTierFor(level) {
    return SHUTTLE_TIERS.find(t => level >= t.min && level <= t.max) || SHUTTLE_TIERS[SHUTTLE_TIERS.length - 1];
  }
  const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const speedText = value => Number(value.toFixed(2)).toString();
  // Round upwards so the visible clock never says 0.0 before its signal.
  const secondsText = ms => (Math.ceil(Math.max(0, ms) / 100) / 10).toFixed(1);

  function mount(host) {
    if (!host || typeof host.querySelector !== 'function') throw new TypeError('셔틀런을 표시할 영역이 필요해요.');
    const doc = host.ownerDocument;
    let config = { ...DEFAULTS }, notice = '';
    try {
      const raw = root.localStorage.getItem(KEY);
      if (raw !== null) config = validateSettings(JSON.parse(raw));
    } catch (_) {
      notice = '저장된 설정을 읽지 못해 기본값으로 열었어요. 적용·저장 전까지 기존 저장값은 바꾸지 않아요.';
    }
    let status = 'idle', completed = 0, remaining = 0, deadline = 0;
    let elapsedBase = 0, runStartedAt = 0;
    let timer = null, cancelPreparation = null, token = 0, disposed = false, audioOwned = false;
    let phaseText = '시작을 누르면 즉시 출발해요. 신호마다 반대편 선으로 이동해요.';
    let observer = null;
    const q = selector => host.querySelector(selector);
    const live = () => !disposed && host.isConnected;
    const clockNow = () => root.performance?.now?.() ?? root.Date.now();
    const currentLeg = () => legAt(completed, config.startLevel);
    const duration = () => {
      const leg = currentLeg();
      return leg ? intervalMs(leg.speed, config.distance, config.multiplier) : 0;
    };
    remaining = duration();

    function clearTimer() { root.clearTimeout(timer); timer = null; }
    function silence() { root.DojangBGM?.stop?.();
      if (audioOwned) root.clockAudio?.stop();
      audioOwned = false;
    }
    function cancelPending() {
      token++;
      const cancel = cancelPreparation;
      cancelPreparation = null;
      if (typeof cancel === 'function') cancel();
      clearTimer();
    }
    function persist() {
      try {
        root.localStorage.setItem(KEY, JSON.stringify(config));
        return '설정을 이 브라우저에 저장했어요.';
      } catch (_) { return '이번 화면에는 적용했지만 브라우저 저장은 실패했어요.'; }
    }
    function state() {
      return Object.freeze({ status, completed, rounds:fullRounds(completed), remaining:status === 'running' ? Math.max(0, deadline - clockNow()) : remaining, deadline, settings:Object.freeze({ ...config }), nextLeg:currentLeg() });
    }

    function tableMarkup() {
      let cumulative = 0;
      return LEVELS.map(row => {
        cumulative += row.legs;
        return `<tr><th scope="row">${row.level}</th><td>${row.legs}</td><td>${row.speed.toFixed(1)}</td><td>${(intervalMs(row.speed) / 1000).toFixed(3)}</td><td>${cumulative}</td></tr>`;
      }).join('');
    }

    function render() {
      if (!live()) { if (!disposed) close(); return; }
      host.innerHTML = `<section class="ms-shuttle" aria-label="점점 빨라지는 셔틀런">
        <header class="ms-heading"><div><span class="ms-kicker">월요일 · 체력 리듬</span><h2>점점 빨라지는 <em>셔틀런</em></h2><p>신호에 맞춰 선에서 선으로, 단계가 오르면 조금 더 빠르게.</p></div><span class="ms-protocol">20m 비프테스트<br><b>8.0km/h 시작형</b></span></header>
        <div class="ms-layout">
          <div class="ms-main">
            <div class="ms-stage" data-ms-stage>
              <div class="ms-stage-top"><span id="msStatus">시작 전</span><span class="ms-tier-badge" id="msTierBadge">🟢 워밍업 스타트</span><span id="msLevel"></span></div>
              <div class="ms-round"><strong id="msRounds">0</strong><span id="msCountLabel">완료 왕복</span></div>
              <div class="ms-direction" id="msDirection">첫 출발 전</div>
              <div class="ms-countdown"><span>다음 신호까지</span><strong id="msCountdown">9.0</strong><span>초</span></div>
              <div class="ms-elapsed" id="msElapsed" role="timer" aria-label="진행 시간">00:00</div>
              <div class="ms-progress" id="msProgress" role="progressbar" aria-label="현재 편도 구간 진행" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="msProgressFill"></span></div>
              <p class="ms-next" id="msNext"></p>
              <p class="ms-phase" id="msPhase" role="status" aria-live="polite">${esc(phaseText)}</p>
              <div class="ms-goal-celebration" id="msGoalCelebration" hidden role="status" aria-live="assertive"><div class="ms-goal-trophy">🏆</div><strong class="ms-goal-title" id="msGoalTitle">목표 달성!</strong><p class="ms-goal-sub" id="msGoalSub">정말 대단해요!</p><button type="button" class="ms-goal-close" id="msGoalClose">확인</button></div>
            </div>
            <div class="ms-actions"><button type="button" class="ms-primary" id="msToggle">시작</button><button type="button" id="msReset">처음부터</button></div>
            <p class="ms-count-note">큰 숫자와 음성은 선택한 편도 또는 왕복 횟수만 안내해요. 실제 도착 자동 감지 아님</p>
            <p class="ms-definition"><b>1편도 구간</b> = 한쪽 선에서 반대쪽 선까지 · <b>1왕복</b> = 편도 2구간<br>진행 단계는 편도 신호 기준이며, 큰 숫자와 음성은 선택한 방식으로만 세어요.</p>
          </div>
          <aside class="ms-sidebar" aria-label="셔틀런 설정과 속도">
            <div class="ms-speed-panel"><span class="ms-small-label" id="msReference"></span><dl><div><dt>기본 속도</dt><dd id="msBaseSpeed"></dd></div><div><dt>적용 속도</dt><dd id="msEffectiveSpeed"></dd></div></dl><p id="msInterval"></p></div>
            <form class="ms-settings" id="msSettings" novalidate>
              <h3>수업에 맞게 조절</h3>
              <label for="msDistance">편도 거리<select id="msDistance">${[3,4,5,6,7,8,9,10,15,20].map(n => `<option value="${n}" ${config.distance === n ? 'selected' : ''}>${n}m${n === 20 ? ' · 기본' : ''}</option>`).join('')}</select></label>
              <label for="msMultiplier">속도 배속 <span>0.50~1.50 · 0.05 단위</span><input id="msMultiplier" type="number" min="0.5" max="1.5" step="0.05" value="${config.multiplier.toFixed(2)}" inputmode="decimal"></label>
              <label for="msStartLevel">시작 단계<select id="msStartLevel">${LEVELS.map(row => `<option value="${row.level}" ${row.level === config.startLevel ? 'selected' : ''}>${row.level}단계 · ${row.speed.toFixed(1)}km/h</option>`).join('')}</select></label>
              <label for="msVoice">화면·음성 카운트<select id="msVoice"><option value="leg" ${config.voice === 'leg' ? 'selected' : ''}>편도 도착마다 · 하나, 둘, 셋</option><option value="round" ${config.voice === 'round' ? 'selected' : ''}>왕복 도착마다 · 돌아온 뒤</option></select></label>
              <label for="msGoal">목표 횟수<select id="msGoal"><option value="0" ${!config.goal ? 'selected' : ''}>목표 없음</option>${Array.from({length: 20}, (_, i) => (i + 1) * 10).map(n => `<option value="${n}" ${config.goal === n ? 'selected' : ''}>${n}회</option>`).join('')}</select></label>
              <p class="ms-apply-note">배속·음성은 진행 중 적용 가능해요. 배속을 바꾸면 남은 구간 비율을 유지해요.<br><b>거리·시작 단계를 바꾸면 횟수를 지우고 처음부터 적용해요.</b></p>
              <button type="submit" id="msApply">설정 적용·저장</button>
              <p class="ms-notice" id="msNotice" role="status" aria-live="polite">${esc(notice)}</p>
            </form>
          </aside>
        </div>
        <details class="ms-details"><summary>진행 방식 · 21단계 전체 표 · 출처</summary>
          <div class="ms-method"><p>기본값은 <b>20m 일반 비프테스트 8.0km/h 시작형</b>이에요. 1단계 7편도 구간을 마치면 2단계가 되고, 이후에도 표의 구간 수를 채울 때만 빨라져요. 고정 시간으로 끝나는 타이머가 아니며, 21단계 마지막 신호에서 <b>표 완료</b>로 끝나요.</p>
          <p>구간 간격(초) = 거리(m) × 3.6 ÷ 기본 속도(km/h) ÷ 배속. 20m·1배속은 <b>기본표준형(참고용)</b>, 거리 또는 배속을 바꾸면 <b>수업용 변형</b>이에요. 공식 PAPS 검사나 공식 체력 등급 판정이 아니며, 실제 이동·도착·개인 체력은 자동 측정하지 않아요.</p>
          <p>단계는 대략 1분이지만 정확히 60초로 끊지 않아요. 아래 간격은 20m·1배속 기준이며 표시만 반올림했어요. 계산에는 반올림 전 값을 사용해요.</p>
          <p>탭을 숨기면 신호 누락을 막기 위해 자동 일시정지해요. 신호 시각보다 1초 넘게 늦게 실행되면 놓친 구간을 더하지 않고 멈춰요. 이때 계속하면 해당 편도 구간의 전체 시간을 다시 드려요. 일반 일시정지는 남은 시간을 그대로 이어가요.</p></div>
          <div class="ms-table-wrap" tabindex="0" aria-label="21단계 표 가로 스크롤"><table><caption>20m · 1배속 · 8.0km/h 시작형 전체 표</caption><thead><tr><th scope="col">단계</th><th scope="col">편도 구간 수</th><th scope="col">속도 km/h</th><th scope="col">구간 간격 초</th><th scope="col">누적 편도 구간</th></tr></thead><tbody>${tableMarkup()}</tbody></table></div>
          <p class="ms-sources">표 출처: <a href="https://www.topendsports.com/testing/beep-table.htm" target="_blank" rel="noopener noreferrer">Topend Sports · Beep Test Calculations</a> · <a href="https://www.beeptestguide.com/table.htm" target="_blank" rel="noopener noreferrer">Beep Test Guide · 전체 표</a></p>
          <p class="ms-variation">버전 주의: <a href="https://pubmed.ncbi.nlm.nih.gov/3184250/" target="_blank" rel="noopener noreferrer">Léger 등(1988)</a>의 8.5km/h 시작형은 이 화면의 8.0km/h 시작형과 같지 않아요. 서로 다른 첫 단계나 공식 검사 기준을 섞지 않았어요.</p>
        </details>
      </section>`;
      q('#msToggle').onclick = toggle;
      q('#msReset').onclick = reset;
      const goalClose = q('#msGoalClose'); if (goalClose) goalClose.onclick = () => { const box = q('#msGoalCelebration'); if (box) box.hidden = true; };
      q('#msSettings').onsubmit = event => {
        event.preventDefault();
        try {
          const value = q('#msMultiplier').value;
          if (!value.trim()) throw new Error('배속의 빈칸을 채워 주세요.');
          configure({ distance:Number(q('#msDistance').value), multiplier:Number(value), startLevel:Number(q('#msStartLevel').value), voice:q('#msVoice').value, goal:Number(q('#msGoal')?.value || 0) });
        } catch (error) { notice = error.message; q('#msNotice').textContent = notice; }
      };
      update();
    }

    function update() {
      if (!live()) { if (!disposed) close(); return; }
      const leg = currentLeg();
      const shown = leg || { ...LEVELS[20], index:LEVELS[20].legs };
      const ms = status === 'running' ? Math.max(0, deadline - clockNow()) : remaining;
      const progress = status === 'finished' ? 100 : Math.max(0, Math.min(100, (1 - ms / duration()) * 100));
      const tierInfo = shuttleTierFor(shown.level);
      const stageEl = q('[data-ms-stage]');
      stageEl.dataset.state = status;
      stageEl.dataset.tier = String(tierInfo.tier);
      const tierBadge = q('#msTierBadge');
      if (tierBadge) tierBadge.textContent = status === 'finished' ? '🏆 올 클리어!' : `${tierInfo.badge} · Lv.${shown.level}`;
      q('#msStatus').textContent = ({ idle:'시작 전', preparing:'출발 준비', running:'신호에 맞춰 이동', paused:'일시정지', finished:'표 완료' })[status];
      q('#msLevel').textContent = status === 'finished' ? '21단계 완료' : `${shown.level}단계 · 다음 ${shown.index} / ${shown.legs}구간`;
      const roundsEl = q('#msRounds');
      const nextCountStr = String(countForMode(completed, config.voice));
      if (roundsEl.textContent !== nextCountStr) {
        roundsEl.textContent = nextCountStr;
        roundsEl.classList.remove('ms-count-pop');
        void roundsEl.offsetWidth;
        roundsEl.classList.add('ms-count-pop');
      }
      q('#msCountLabel').textContent = config.voice === 'leg' ? '편도' : '왕복';
      const elapsedEl = q('#msElapsed');
      if (elapsedEl) {
        const elapsedSec = Math.floor((elapsedBase + (status === 'running' ? Math.max(0, clockNow() - runStartedAt) : 0)) / 1000);
        elapsedEl.textContent = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;
      }
      q('#msDirection').textContent = status === 'finished' ? '전체 표 진행 완료' : completed === 0 ? '첫 출발 전' : completed % 2 ? '다음 신호는 돌아오는 구간' : '왕복 도착 · 다음 출발';
      q('#msCountdown').textContent = secondsText(ms);
      q('#msProgress').setAttribute('aria-valuenow', String(Math.round(progress)));
      q('#msProgressFill').style.width = `${progress}%`;
      q('#msBaseSpeed').textContent = `${speedText(shown.speed)} km/h`;
      q('#msEffectiveSpeed').textContent = `${speedText(shown.speed * config.multiplier)} km/h`;
      q('#msInterval').textContent = `${config.distance}m · ${config.multiplier.toFixed(2)}배 · 편도 ${(intervalMs(shown.speed, config.distance, config.multiplier) / 1000).toFixed(2)}초`;
      q('#msReference').textContent = config.distance === 20 && config.multiplier === 1 ? '기본표준형 · 참고용 / 공식 등급 아님' : '수업용 변형 · 공식 검사 아님';
      const next = LEVELS[shown.level];
      const countUnit = config.voice === 'leg' ? '편도' : '왕복';
      q('#msNext').textContent = status === 'finished' ? `${countForMode(completed, config.voice)}${countUnit} 완료 · 수고했어요. 충분히 쉬어요.` : next ? `이 단계 ${shown.legs - shown.index + 1}구간 뒤 → ${next.level}단계 · ${speedText(next.speed * config.multiplier)}km/h` : `마지막 단계 · ${shown.legs - shown.index + 1}구간 뒤 표 완료`;
      q('#msPhase').textContent = phaseText;
      q('#msToggle').textContent = ({ idle:'시작', preparing:'일시정지', running:'일시정지', paused:'계속하기', finished:'다시 시작' })[status];
    }

    function schedule() {
      clearTimer();
      if (!live()) { close(); return; }
      if (status !== 'running' && status !== 'preparing') return;
      const delay = status === 'running' ? Math.max(1, Math.min(50, deadline - clockNow())) : 100;
      timer = root.setTimeout(heartbeat, delay);
    }

    function pause(message = '일시정지했어요. 남은 시간부터 계속할 수 있어요.', restartLeg = false) {
      if (disposed) return;
      if (!live()) { close(); return; }
      if (status !== 'running' && status !== 'preparing') return;
      if (status === 'running') elapsedBase += Math.max(0, clockNow() - runStartedAt);
      const wasPreparing = status === 'preparing';
      const left = status === 'running' ? deadline - clockNow() : remaining;
      cancelPending();
      silence();
      status = wasPreparing ? 'idle' : 'paused';
      remaining = restartLeg || left <= 0 ? duration() : left;
      deadline = 0;
      phaseText = message;
      update();
    }

    function announce(leg, next) {
      const countDue = config.voice === 'leg' || completed % 2 === 0;
      const messages = [];
      if (countDue) {
        const count = config.voice === 'leg' ? completed : fullRounds(completed);
        messages.push(koreanCount(count));
      }
      if (next && next.level > leg.level) messages.push(`${next.level}단계`);
      if (messages.length) root.sayGame?.(messages.join(', '));
    }

    function heartbeat() {
      timer = null;
      if (!live()) { close(); return; }
      if (status === 'preparing') { schedule(); return; }
      if (status !== 'running') return;
      const now = clockNow();
      if (now - deadline > LATE_LIMIT_MS) {
        pause('신호 실행이 1초 넘게 늦어 자동 일시정지했어요. 놓친 횟수는 더하지 않아요. 계속하면 이 편도 구간을 처음부터 진행해요.', true);
        return;
      }
      if (now >= deadline) {
        const leg = currentLeg();
        completed++;
        const next = currentLeg();
        // Count only completed arrivals; announce a new level on the exact transition signal.
        announce(leg, next);
        if (next && next.level > leg.level) {
          const nextTier = shuttleTierFor(next.level);
          root.playGameSound?.('levelUp');
          root.triggerGameFx?.('levelup', q('[data-ms-stage]'), {
            label: `⚡ ${next.level}단계 진입!`,
            color: nextTier.color
          });
        } else {
          root.playGameSound?.('shuttle');
        }
        const reachedCount = countForMode(completed, config.voice);
        if (config.goal > 0 && reachedCount >= config.goal) {
          elapsedBase += Math.max(0, clockNow() - runStartedAt);
          status = 'finished';
          root.DojangBGM?.stop?.();
          remaining = 0;
          deadline = 0;
          phaseText = `목표 ${config.goal}회 달성! 정말 멋져요!`;
          update();
          const unit = config.voice === 'leg' ? '편도' : '왕복';
          root.showIfirstResultPopup?.(q('[data-ms-stage]'), '목표 달성!', `${unit} ${reachedCount}회 완주 성공! 최고예요!`, '#34d399', () => { reset(); });
          try {
            root.playGameSound?.('fanfare');
            root.setTimeout(() => root.playGameSound?.('levelUp'), 350);
            root.sayGame?.(`목표 ${config.goal}회 달성! 정말 멋져요!`);
            const st = q('[data-ms-stage]');
            root.triggerGameFx?.('confetti', st);
            root.setTimeout(() => root.triggerGameFx?.('confetti', st), 450);
            root.setTimeout(() => root.triggerGameFx?.('confetti', st), 950);
          } catch (_) {}
          return;
        }
        if (!next) {
          elapsedBase += Math.max(0, clockNow() - runStartedAt);
          status = 'finished';
          root.DojangBGM?.stop?.();
          remaining = 0;
          deadline = 0;
          phaseText = '표 완료. 선생님과 함께 천천히 걸으며 충분히 쉬어요.';
          update();
          const unitDone = config.voice === 'leg' ? '편도' : '왕복';
          root.showIfirstResultPopup?.(q('[data-ms-stage]'), '셔틀런 완료!', `${countForMode(completed, config.voice)}${unitDone} 완주 · 수고했어요!`, '#34d399', () => { reset(); });
          return;
        }
        // Add to the original deadline, never to callback time: ordinary jitter cannot accumulate.
        deadline += duration();
      }
      remaining = Math.max(0, deadline - now);
      update();
      schedule();
    }

    function run() {
      if (!live()) { close(); return; }
      if (doc.visibilityState === 'hidden') {
        phaseText = '화면이 숨겨져 출발하지 않았어요. 화면으로 돌아온 뒤 시작해 주세요.';
        update();
        return;
      }
      const celBox = q('#msGoalCelebration'); if (celBox) celBox.hidden = true;
      const resuming = status === 'paused';
      const begin = () => {
        if (!live() || (status !== 'preparing' && status !== 'paused')) return;
        status = 'running';
        runStartedAt = clockNow();
        deadline = clockNow() + remaining;
        phaseText = '신호마다 반대편 선으로 이동해요. 무리하지 말고 사범님 안내를 따라요.';
        audioOwned = true;
        update();
        schedule();
        if (!resuming) root.playGameSound?.('shuttle');
        root.DojangBGM?.play?.('dodge');
      };
      if (resuming) { begin(); root.clockAudio?.resume?.(null); return; }
      status = 'preparing';
      phaseText = '준비 안내가 끝나면 시작해요.';
      audioOwned = true;
      update();
      const currentToken = token;
      const onPhase = phase => {
        if (!live() || token !== currentToken || status !== 'preparing') return;
        phaseText = phase === 'gap' ? '준비 완료 · 곧 시작해요.' : phase === 'start' ? '시작!' : '준비…';
        update();
      };
      try {
        if (typeof root.clockAudio?.prepare === 'function') {
          cancelPreparation = root.clockAudio.prepare(null, {gapMs:1000,startText:'시작',startOnSpeechBegin:true,onPhase,onStart:begin});
        } else {
          timer = root.setTimeout(begin, 3000);
          cancelPreparation = () => root.clearTimeout(timer);
        }
      } catch {
        timer = root.setTimeout(begin, 3000);
        cancelPreparation = () => root.clearTimeout(timer);
      }
    }

    function toggle() {
      if (!live()) { close(); return; }
      if (status === 'running') { pause(); return; }
      if (status === 'preparing') { pause('준비를 취소했어요. 준비하고 시작을 누르면 다시 출발해요.'); return; }
      if (status === 'finished') reset();
      if (status === 'paused') {
        run();
        return;
      }
      // Do not call pauseClocksForNavigation/stopClassToolSessions here: they may close this mount.
      if (typeof root.stopTimer === 'function') root.stopTimer(true);
      root.pauseDodgeClock?.(true);
      root.pauseDayClocks?.(true);
      remaining = duration();
      run();
    }

    function reset() {
      if (disposed) return;
      cancelPending();
      silence();
      root.hideIfirstResultPopup?.(q('[data-ms-stage]'));
      const celBox = q('#msGoalCelebration'); if (celBox) celBox.hidden = true;
      status = 'idle'; completed = 0; deadline = 0; remaining = duration(); elapsedBase = 0;
      phaseText = '시작을 누르면 즉시 출발해요. 신호마다 반대편 선으로 이동해요.';
      update();
    }

    function configure(options = {}) {
      if (disposed) return;
      const next = validateSettings({ ...config, ...options });
      const structuralChange = next.distance !== config.distance || next.startLevel !== config.startLevel;
      if (status === 'running' && clockNow() >= deadline) heartbeat();
      const fraction = duration() ? Math.max(0, Math.min(1, (status === 'running' ? deadline - clockNow() : remaining) / duration())) : 1;
      if (structuralChange) {
        cancelPending(); silence();
        status = 'idle'; completed = 0; deadline = 0; elapsedBase = 0;
      }
      config = next;
      remaining = duration() * (structuralChange ? 1 : fraction);
      if (status === 'running') { deadline = clockNow() + remaining; schedule(); }
      notice = `${structuralChange ? '거리·시작 단계 변경으로 횟수를 초기화했어요. ' : '남은 구간 비율을 유지해 적용했어요. '}${persist()}`;
      if (structuralChange) phaseText = '설정을 적용했어요. 시작을 눌러 바로 출발해요.';
      render();
    }

    function onVisibility() {
      if (doc.visibilityState === 'hidden') pause('탭이나 화면이 숨겨져 자동 일시정지했어요. 화면으로 돌아온 뒤 계속하기를 눌러 주세요.');
    }
    function close() {
      if (disposed) return;
      cancelPending(); silence(); disposed = true;
      doc.removeEventListener('visibilitychange', onVisibility);
      root.removeEventListener('pagehide', close);
      observer?.disconnect();
      host.replaceChildren();
    }
    doc.addEventListener('visibilitychange', onVisibility);
    root.addEventListener('pagehide', close);
    if (typeof root.MutationObserver === 'function') {
      observer = new root.MutationObserver(() => { if (!live()) close(); });
      observer.observe(doc.documentElement, { childList:true, subtree:true });
    }
    render();
    return Object.freeze({ close, pause, configure, getState:state });
  }

  const api = Object.freeze({ mount, protocol:helpers });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && root.document) root.MondayShuttle = api;
})(typeof window !== 'undefined' ? window : globalThis);
