(function () {
  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // 도복 입은 달리기 캐릭터 (팔다리 스윙은 CSS 애니메이션)
  function runnerSvg() {
    return `
      <svg class="relay-char" viewBox="0 0 64 84" aria-hidden="true" focusable="false">
        <ellipse class="relay-char-shadow" cx="32" cy="79" rx="19" ry="4"></ellipse>
        <g class="relay-speed-lines" stroke="currentColor" stroke-width="3" stroke-linecap="round">
          <line x1="1" y1="30" x2="13" y2="30"></line>
          <line x1="0" y1="42" x2="15" y2="42"></line>
          <line x1="2" y1="54" x2="13" y2="54"></line>
        </g>
        <g class="relay-char-body">
          <g class="relay-limb relay-arm-back">
            <line x1="29" y1="31" x2="20" y2="45" stroke="#f8fafc" stroke-width="8" stroke-linecap="round"></line>
            <circle cx="19" cy="47" r="4" fill="#fcd9b8"></circle>
          </g>
          <g class="relay-limb relay-leg-back">
            <polyline points="30,50 22,66 17,73" fill="none" stroke="#e2e8f0" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"></polyline>
            <ellipse cx="15" cy="75" rx="6" ry="3.4" fill="#1e293b"></ellipse>
          </g>
          <path d="M27 26 L45 26 L47 52 L25 52 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.6"></path>
          <path d="M31 26 L36 38 L41 26" fill="none" stroke="#94a3b8" stroke-width="2.4" stroke-linejoin="round"></path>
          <rect x="25" y="45" width="22" height="6" rx="2" fill="currentColor"></rect>
          <circle cx="37" cy="15" r="10" fill="#fcd9b8"></circle>
          <path d="M27 14 a10 10 0 0 1 20 0 l0 -3 a10 8 0 0 0 -20 0 Z" fill="#1f2937"></path>
          <rect x="27" y="10" width="20" height="5" rx="2.4" fill="currentColor"></rect>
          <circle cx="41" cy="17" r="1.7" fill="#1f2937"></circle>
          <path d="M40 22 q3 2 6 0" fill="none" stroke="#b45309" stroke-width="1.8" stroke-linecap="round"></path>
          <g class="relay-limb relay-leg-front">
            <polyline points="41,50 49,63 55,69" fill="none" stroke="#ffffff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"></polyline>
            <ellipse cx="57" cy="71" rx="6" ry="3.4" fill="#1e293b"></ellipse>
          </g>
          <g class="relay-limb relay-arm-front">
            <line x1="44" y1="31" x2="53" y2="43" stroke="#ffffff" stroke-width="8" stroke-linecap="round"></line>
            <circle cx="54" cy="45" r="4" fill="#fcd9b8"></circle>
          </g>
        </g>
      </svg>`;
  }

  function runnerLeft(pct) {
    // 캐릭터 너비(64px)만큼 빼서 0%~100% 구간 안에 온전히 들어오게 한다
    return `calc(${pct.toFixed(1)}% - ${(pct * 0.64).toFixed(1)}px)`;
  }

  let activeInstance = null;

  function mount(host, ctx = {}) {
    if (!host) return () => {};
    if (activeInstance) activeInstance.cleanup();

    let targetSteps = 30;
    let timeLimitSec = 60; // 0 = 무제한
    let blueScore = 0;
    let redScore = 0;
    let status = 'idle'; // idle | preparing | running | finished
    let winner = ''; // 'blue' | 'red' | 'draw'
    let finishReason = ''; // 'goal' | 'timeout'
    let showQr = false;
    let popupClosed = false;
    let feed = [];
    let startedAt = 0;
    let deadline = 0;
    let elapsedMs = 0;
    let leftMs = timeLimitSec * 1000;
    let tickTimer = null;
    let cancelPrep = null;
    let disposed = false;

    function clearTimers() {
      if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
      if (typeof cancelPrep === 'function') { try { cancelPrep(); } catch {} cancelPrep = null; }
    }

    function setServerRunning(running) {
      try { ctx.setKickRunning?.(running); } catch {}
    }

    function resetRace() {
      clearTimers();
      setServerRunning(false);
      window.DojangBGM?.stop?.();
      blueScore = 0;
      redScore = 0;
      status = 'idle';
      popupClosed = false;
      winner = '';
      finishReason = '';
      feed = [];
      elapsedMs = 0;
      leftMs = timeLimitSec * 1000;
      render();
    }

    function getTeamCounts() {
      const people = Object.values(ctx.getPeople?.() || {});
      let blue = 0, red = 0;
      people.forEach(p => {
        if ((Number(p.team) || 1) % 2 === 1) blue += 1;
        else red += 1;
      });
      return { total: people.length, blue, red };
    }

    function finishRace(reason) {
      clearTimers();
      setServerRunning(false);
      window.DojangBGM?.stop?.();
      status = 'finished';
      popupClosed = false;
      finishReason = reason;
      if (blueScore > redScore) winner = 'blue';
      else if (redScore > blueScore) winner = 'red';
      else winner = 'draw';
      if (reason === 'goal') {
        elapsedMs = Date.now() - startedAt;
      } else {
        leftMs = 0;
        elapsedMs = timeLimitSec * 1000;
      }
      render();
      window.playGameSound?.(winner === 'draw' ? 'levelUp' : 'rouletteWin');
      const track = host.querySelector('.relay-stadium');
      window.triggerGameFx?.('confetti', track);
    }

    function advance(side, amount, actorLabel) {
      if (disposed || status !== 'running') return;
      const step = Math.max(1, Math.round(amount || 1));
      if (side === 'blue') blueScore = Math.min(targetSteps, blueScore + step);
      else redScore = Math.min(targetSteps, redScore + step);

      feed.unshift({ side, text: `${actorLabel} +${step}` });
      if (feed.length > 5) feed.pop();

      const runnerEl = host.querySelector(`[data-relay-runner="${side}"]`);
      if (runnerEl) {
        runnerEl.classList.remove('is-dash');
        void runnerEl.offsetWidth;
        runnerEl.classList.add('is-dash');
        const trackEl = runnerEl.closest('.relay-track-bar');
        if (trackEl) {
          const dust = document.createElement('span');
          dust.className = 'relay-dust';
          dust.textContent = '💨';
          dust.style.left = runnerEl.style.left;
          trackEl.appendChild(dust);
          setTimeout(() => dust.remove(), 620);
        }
      }

      if (blueScore >= targetSteps || redScore >= targetSteps) {
        finishRace('goal');
        return;
      }

      window.playGameSound?.(side === 'blue' ? 'tap' : 'choose');
      paintLive();
    }

    function clockDisplayText() {
      if (timeLimitSec > 0) return `${(Math.max(0, leftMs) / 1000).toFixed(1)}초`;
      return `${(elapsedMs / 1000).toFixed(1)}초`;
    }

    function paintLive() {
      const bPct = targetSteps > 0 ? Math.min(100, (blueScore / targetSteps) * 100) : 0;
      const rPct = targetSteps > 0 ? Math.min(100, (redScore / targetSteps) * 100) : 0;

      const bFill = host.querySelector('[data-relay-fill="blue"]');
      const rFill = host.querySelector('[data-relay-fill="red"]');
      const bRun = host.querySelector('[data-relay-runner="blue"]');
      const rRun = host.querySelector('[data-relay-runner="red"]');
      if (bFill) bFill.style.width = `${bPct.toFixed(1)}%`;
      if (rFill) rFill.style.width = `${rPct.toFixed(1)}%`;
      if (bRun) bRun.style.left = runnerLeft(bPct);
      if (rRun) rRun.style.left = runnerLeft(rPct);

      const bScoreEl = host.querySelector('[data-relay-score="blue"]');
      const rScoreEl = host.querySelector('[data-relay-score="red"]');
      if (bScoreEl) bScoreEl.textContent = `${blueScore} / ${targetSteps}`;
      if (rScoreEl) rScoreEl.textContent = `${redScore} / ${targetSteps}`;

      const bCrown = host.querySelector('[data-relay-crown="blue"]');
      const rCrown = host.querySelector('[data-relay-crown="red"]');
      if (bCrown) bCrown.hidden = !(blueScore > redScore);
      if (rCrown) rCrown.hidden = !(redScore > blueScore);

      const clockEl = host.querySelector('[data-relay-clock]');
      if (clockEl) {
        clockEl.textContent = clockDisplayText();
        clockEl.classList.toggle('is-urgent', status === 'running' && timeLimitSec > 0 && leftMs <= 10000);
      }

      const feedEl = host.querySelector('[data-relay-feed]');
      if (feedEl) {
        feedEl.innerHTML = feed.length
          ? feed.map(f => `<span class="relay-feed-chip is-${f.side}">${esc(f.text)}</span>`).join('')
          : '<span class="relay-feed-empty">발차기 센서나 청·홍 버튼으로 캐릭터를 결승선까지 달리게 하세요!</span>';
      }
    }

    function startRace() {
      if (status === 'running' || status === 'preparing') return;
      if (status === 'finished') {
        blueScore = 0;
        redScore = 0;
        winner = '';
        finishReason = '';
        feed = [];
        elapsedMs = 0;
        leftMs = timeLimitSec * 1000;
      }
      status = 'preparing';
      render();
      const begin = () => {
        if (disposed || status !== 'preparing') return;
        cancelPrep = null;
        status = 'running';
        startedAt = Date.now() - elapsedMs;
        deadline = Date.now() + leftMs;
        setServerRunning(true);
        window.DojangBGM?.play?.('race');
        render();
        tickTimer = setInterval(() => {
          if (disposed || status !== 'running') { clearTimers(); return; }
          if (timeLimitSec > 0) {
            leftMs = Math.max(0, deadline - Date.now());
            if (leftMs <= 0) {
              finishRace('timeout');
              return;
            }
          } else {
            elapsedMs = Date.now() - startedAt;
          }
          const clockEl = host.querySelector('[data-relay-clock]');
          if (clockEl) {
            clockEl.textContent = clockDisplayText();
            clockEl.classList.toggle('is-urgent', timeLimitSec > 0 && leftMs <= 10000);
          }
        }, 80);
      };
      try {
        if (typeof window.clockAudio?.prepare === 'function') {
          cancelPrep = window.clockAudio.prepare(null, { gapMs: 1000, startText: '시작', onStart: begin });
        } else {
          const t = setTimeout(begin, 1500);
          cancelPrep = () => clearTimeout(t);
        }
      } catch {
        const t = setTimeout(begin, 1500);
        cancelPrep = () => clearTimeout(t);
      }
    }

    function pauseRace() {
      if (status !== 'running' && status !== 'preparing') return;
      if (status === 'running' && timeLimitSec > 0) leftMs = Math.max(0, deadline - Date.now());
      clearTimers();
      setServerRunning(false);
      window.DojangBGM?.stop?.();
      status = 'idle';
      render();
    }

    function render() {
      if (disposed) return;
      const counts = getTeamCounts();
      const bPct = targetSteps > 0 ? Math.min(100, (blueScore / targetSteps) * 100) : 0;
      const rPct = targetSteps > 0 ? Math.min(100, (redScore / targetSteps) * 100) : 0;
      const sessionCode = ctx.getSessionCode?.() || '';
      const qrUrl = sessionCode ? (ctx.getKickJoinUrl?.() || `${location.origin}/join?code=${encodeURIComponent(sessionCode)}&mode=kick`) : '';
      const qrSrc = showQr && qrUrl && typeof window.makeQrDataUrl === 'function' ? window.makeQrDataUrl(qrUrl) : '';
      const locked = status === 'running' || status === 'preparing';

      const winTitle = winner === 'draw'
        ? '🤝 동점 무승부!!'
        : `${winner === 'blue' ? '🔵 청팀' : '🔴 홍팀'} ${finishReason === 'timeout' ? '시간 종료 판정승!!' : '결승선 통과 · 우승!!'}`;

      host.innerHTML = `
        <section class="relay-room">
          <header class="relay-head">
            <div>
              <span class="relay-kicker">목요일 · 실시간 팀 대항전</span>
              <h2>🏃 청팀 vs 홍팀 릴레이 대결</h2>
            </div>
            <div class="relay-head-controls">
              <span class="relay-conn-pill" data-relay-conn>QR 연결 ${counts.total}팀 (🔵${counts.blue} · 🔴${counts.red})</span>
              <button type="button" class="relay-btn" data-relay-reconnect>🔄 전체 재접속</button>
              <button type="button" class="relay-btn" data-relay-qr>${showQr ? 'QR 숨기기' : '📱 참가 QR 보기'}</button>
            </div>
          </header>

          ${showQr && qrSrc ? `
            <div class="relay-qr-banner">
              <img src="${qrSrc}" alt="릴레이 대결 휴대폰 참가 QR" width="144" height="144">
              <div>
                <h3>홀수 팀 = 🔵 청팀 · 짝수 팀 = 🔴 홍팀 자동 배정!</h3>
                <p>타격 챌린지에 이미 연결된 휴대폰은 그대로 쓸 수 있어요. 휴대폰 없이 아래 버튼으로 사범님이 직접 눌러 진행할 수도 있어요 · 연결 코드 <b>${esc(sessionCode)}</b></p>
              </div>
            </div>
          ` : ''}

          <div class="relay-stadium" data-status="${status}">
            <div class="relay-top-bar">
              <span class="relay-badge">${status === 'finished' ? (winner === 'draw' ? '🤝 무승부!' : winner === 'blue' ? '🏆 🔵 청팀 우승!!' : '🏆 🔴 홍팀 우승!!') : status === 'preparing' ? '⚡ 출발 준비!' : status === 'running' ? '🔥 전력 질주 중!' : '🏁 출발 대기'}</span>
              <div class="relay-clock-wrap">
                <small>${timeLimitSec > 0 ? '남은 시간' : '경과 시간'}</small>
                <div class="relay-clock ${status === 'running' && timeLimitSec > 0 && leftMs <= 10000 ? 'is-urgent' : ''}" data-relay-clock>${clockDisplayText()}</div>
              </div>
              <span class="relay-goal-pill">목표 <b>${targetSteps}</b> · ${timeLimitSec > 0 ? `제한 ${timeLimitSec}초` : '시간 무제한'}</span>
            </div>

            <div class="relay-tracks">
              <div class="relay-lane is-blue">
                <div class="relay-lane-head">
                  <strong>🔵 청팀 <small>(홀수 팀)</small></strong>
                  <span class="relay-crown" data-relay-crown="blue" ${blueScore > redScore ? '' : 'hidden'}>👑 선두!</span>
                  <b data-relay-score="blue">${blueScore} / ${targetSteps}</b>
                </div>
                <div class="relay-track-bar">
                  <div class="relay-track-marks" aria-hidden="true"><span>START</span><span>25%</span><span>50%</span><span>75%</span><span>🏁</span></div>
                  <div class="relay-track-fill is-blue" data-relay-fill="blue" style="width:${bPct.toFixed(1)}%"></div>
                  <div class="relay-runner is-blue ${status === 'finished' ? (winner === 'blue' ? 'is-winner' : winner === 'red' ? 'is-loser' : '') : ''}" data-relay-runner="blue" style="left:${runnerLeft(bPct)}">${runnerSvg()}</div>
                </div>
              </div>

              <div class="relay-lane is-red">
                <div class="relay-lane-head">
                  <strong>🔴 홍팀 <small>(짝수 팀)</small></strong>
                  <span class="relay-crown" data-relay-crown="red" ${redScore > blueScore ? '' : 'hidden'}>👑 선두!</span>
                  <b data-relay-score="red">${redScore} / ${targetSteps}</b>
                </div>
                <div class="relay-track-bar">
                  <div class="relay-track-marks" aria-hidden="true"><span>START</span><span>25%</span><span>50%</span><span>75%</span><span>🏁</span></div>
                  <div class="relay-track-fill is-red" data-relay-fill="red" style="width:${rPct.toFixed(1)}%"></div>
                  <div class="relay-runner is-red ${status === 'finished' ? (winner === 'red' ? 'is-winner' : winner === 'blue' ? 'is-loser' : '') : ''}" data-relay-runner="red" style="left:${runnerLeft(rPct)}">${runnerSvg()}</div>
                </div>
              </div>
            </div>

            ${status === 'finished' && !popupClosed ? `
              <div class="pb-result-overlay relay-result-overlay is-team" role="dialog" aria-modal="true" aria-label="릴레이 대결 결과">
                <div class="pb-result-split">
                  <div class="pb-result-half is-blue ${winner === 'blue' ? 'is-winner' : winner === 'red' ? 'is-loser' : 'is-draw'}">
                    <div class="pb-result-badge">${winner === 'blue' ? '🏆 청팀 우승!!' : winner === 'draw' ? '🤝 무승부' : '🔵 청팀'}</div>
                    <div class="pb-result-score"><strong>${blueScore}</strong><span>/ ${targetSteps}</span></div>
                    <div class="pb-result-meta">${finishReason === 'timeout' ? `제한 시간 ${timeLimitSec}초 종료` : winner === 'blue' ? `⚡ 달성 기록 ${(elapsedMs / 1000).toFixed(1)}초` : `결승선까지 ${Math.max(0, targetSteps - blueScore)}회 남음`}</div>
                  </div>
                  <div class="pb-result-half is-red ${winner === 'red' ? 'is-winner' : winner === 'blue' ? 'is-loser' : 'is-draw'}">
                    <div class="pb-result-badge">${winner === 'red' ? '🏆 홍팀 우승!!' : winner === 'draw' ? '🤝 무승부' : '🔴 홍팀'}</div>
                    <div class="pb-result-score"><strong>${redScore}</strong><span>/ ${targetSteps}</span></div>
                    <div class="pb-result-meta">${finishReason === 'timeout' ? `제한 시간 ${timeLimitSec}초 종료` : winner === 'red' ? `⚡ 달성 기록 ${(elapsedMs / 1000).toFixed(1)}초` : `결승선까지 ${Math.max(0, targetSteps - redScore)}회 남음`}</div>
                  </div>
                </div>
                <div class="pb-result-actions">
                  <button type="button" class="pb-result-btn is-primary" data-relay-popup-again>🔄 다시 대결</button>
                  <button type="button" class="pb-result-btn" data-relay-popup-close>닫기</button>
                </div>
              </div>
            ` : status === 'finished' ? `
              <div class="relay-winner-banner is-${winner}">
                <h3>🏆 ${winTitle}</h3>
                <p>최종 스코어 🔵 ${blueScore} : ${redScore} 🔴 · ${finishReason === 'timeout' ? `제한 시간 ${timeLimitSec}초 종료` : `달성 기록 ${(elapsedMs / 1000).toFixed(1)}초`}</p>
              </div>
            ` : ''}

            <div class="relay-bottom-bar">
              <div class="relay-feed" data-relay-feed>
                ${feed.length
                  ? feed.map(f => `<span class="relay-feed-chip is-${f.side}">${esc(f.text)}</span>`).join('')
                  : '<span class="relay-feed-empty">발차기 센서나 청·홍 버튼으로 캐릭터를 결승선까지 달리게 하세요!</span>'}
              </div>

              <div class="relay-touch-pad">
                <button type="button" class="relay-boost-btn is-blue" data-relay-boost="blue" ${status !== 'running' ? 'disabled' : ''}>🔵 청팀 전진! (+1)</button>
                <button type="button" class="relay-boost-btn is-red" data-relay-boost="red" ${status !== 'running' ? 'disabled' : ''}>🔴 홍팀 전진! (+1)</button>
              </div>

              <div class="relay-actions">
                <button type="button" class="relay-btn is-primary" data-relay-start>${locked ? '일시정지' : status === 'finished' ? '🔄 다시 대결!' : '🏁 릴레이 출발!'}</button>
                <button type="button" class="relay-btn" data-relay-reset>초기화</button>
              </div>
            </div>

            <form class="relay-settings-bar" data-relay-settings>
              <div class="relay-setting-group">
                <span class="relay-setting-label">🎯 결승선 목표</span>
                <div class="relay-preset-row">
                  ${[20, 30, 50, 100].map(n => `<button type="button" class="relay-chip-btn ${targetSteps === n ? 'is-on' : ''}" data-relay-goal="${n}" ${locked ? 'disabled' : ''}>${n}</button>`).join('')}
                  <input type="number" name="targetSteps" min="5" max="999" value="${targetSteps}" aria-label="목표 직접 입력" ${locked ? 'disabled' : ''}>
                  <span>회</span>
                </div>
              </div>
              <div class="relay-setting-group">
                <span class="relay-setting-label">⏱️ 제한 시간</span>
                <div class="relay-preset-row">
                  ${[[0,'무제한'],[30,'30초'],[60,'60초'],[90,'90초']].map(([s,lbl]) => `<button type="button" class="relay-chip-btn ${timeLimitSec === s ? 'is-on' : ''}" data-relay-time="${s}" ${locked ? 'disabled' : ''}>${lbl}</button>`).join('')}
                  <input type="number" name="timeLimitSec" min="0" max="600" value="${timeLimitSec}" aria-label="제한 시간 직접 입력(초, 0은 무제한)" ${locked ? 'disabled' : ''}>
                  <span>초</span>
                </div>
              </div>
              <button type="submit" class="relay-btn relay-apply-btn" ${locked ? 'disabled' : ''}>설정 적용</button>
            </form>
          </div>
        </section>
      `;

      host.querySelector('[data-relay-start]')?.addEventListener('click', () => {
        if (status === 'running' || status === 'preparing') pauseRace();
        else startRace();
      });
      host.querySelector('[data-relay-reset]')?.addEventListener('click', resetRace);
      host.querySelector('[data-relay-popup-again]')?.addEventListener('click', () => { popupClosed = false; startRace(); });
      host.querySelector('[data-relay-popup-close]')?.addEventListener('click', () => { popupClosed = true; render(); });
      host.querySelector('[data-relay-qr]')?.addEventListener('click', () => { showQr = !showQr; render(); });
      host.querySelector('[data-relay-reconnect]')?.addEventListener('click', () => ctx.reconnectKickPhones?.());
      host.querySelectorAll('[data-relay-boost]').forEach(btn => {
        btn.addEventListener('click', () => {
          const side = btn.dataset.relayBoost;
          advance(side, 1, side === 'blue' ? '🔵 청팀 터치' : '🔴 홍팀 터치');
        });
      });
      host.querySelectorAll('[data-relay-goal]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (locked) return;
          targetSteps = Number(btn.dataset.relayGoal) || 30;
          resetRace();
        });
      });
      host.querySelectorAll('[data-relay-time]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (locked) return;
          timeLimitSec = Math.max(0, Number(btn.dataset.relayTime) || 0);
          resetRace();
        });
      });
      host.querySelector('[data-relay-settings]')?.addEventListener('submit', e => {
        e.preventDefault();
        if (locked) return;
        const fd = new FormData(e.currentTarget);
        targetSteps = Math.max(5, Math.min(999, Math.round(Number(fd.get('targetSteps')) || targetSteps)));
        const rawSec = fd.get('timeLimitSec');
        timeLimitSec = rawSec === '' ? 0 : Math.max(0, Math.min(600, Math.round(Number(rawSec) || 0)));
        resetRace();
      });
    }

    const instance = {
      onKick(person) {
        if (disposed || status !== 'running' || !person) return;
        const teamNum = Number(person.team) || 1;
        const side = teamNum % 2 === 1 ? 'blue' : 'red';
        advance(side, 1, `${teamNum}팀(${side === 'blue' ? '청' : '홍'})`);
      },
      onPeopleChange() {
        if (disposed) return;
        const c = getTeamCounts();
        const el = host.querySelector('[data-relay-conn]');
        if (el) el.textContent = `QR 연결 ${c.total}팀 (🔵${c.blue} · 🔴${c.red})`;
      },
      cleanup() {
        if (disposed) return;
        disposed = true;
        clearTimers();
        setServerRunning(false);
        window.DojangBGM?.stop?.();
        if (activeInstance === instance) activeInstance = null;
      }
    };

    activeInstance = instance;
    render();
    return instance.cleanup;
  }

  window.DojangRelayRace = {
    mount,
    onKick(person) { activeInstance?.onKick(person); },
    onPeopleChange() { activeInstance?.onPeopleChange(); },
    isActive() { return Boolean(activeInstance); }
  };
})();
