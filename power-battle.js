(function () {
  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const MAX_POWER = 500;

  function getPowerGrade(power) {
    if (power >= 430) return { tier: 6, icon: '👑', label: '전설의 일격!!', color: '#fde047' };
    if (power >= 350) return { tier: 5, icon: '🐉', label: '드래곤 스트라이크!', color: '#f97316' };
    if (power >= 260) return { tier: 4, icon: '💥', label: '초강력 폭파!', color: '#fb7185' };
    if (power >= 180) return { tier: 3, icon: '⚡', label: '번개 킥!', color: '#38bdf8' };
    if (power >= 100) return { tier: 2, icon: '🔥', label: '강타!', color: '#34d399' };
    return { tier: 1, icon: '💨', label: '워밍업', color: '#94a3b8' };
  }

  let activeInstance = null;

  function mount(host, ctx = {}) {
    if (!host) return () => {};
    if (activeInstance) activeInstance.cleanup();

    let mode = 'best'; // 'best' (단발 최고 기록전) | 'team' (청·홍 파워 합산전)
    let timeLimitSec = 60; // 0 = 무제한
    let status = 'idle'; // idle | preparing | running | finished
    let showQr = false;
    let slotCount = 4; // 활성 팀 수(추가 가능, 최대 18). 큰화면 칸은 6x3 18칸 고정

    // Best-hit mode state
    let recordPower = 0;
    let recordHolder = '';
    let teamBest = {}; // { key: { label, team, best, last, hits } }

    // Team-power clash mode state
    let bluePower = 0;
    let redPower = 0;
    let blueBest = 0;
    let redBest = 0;
    let blueHits = 0;
    let redHits = 0;

    // Last impact display
    let lastImpact = null; // { power, actor, side, isNewRecord, grade, at }
    let lastHitKey = '';
    let recentLog = [];
    let winnerText = '';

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

    function resetBattle() {
      clearTimers();
      setServerRunning(false);
      window.DojangBGM?.stop?.();
      status = 'idle';
      recordPower = 0;
      recordHolder = '';
      teamBest = {};
      bluePower = 0;
      redPower = 0;
      blueBest = 0;
      redBest = 0;
      blueHits = 0;
      redHits = 0;
      lastImpact = null;
      lastHitKey = '';
      recentLog = [];
      winnerText = '';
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

    function clockDisplayText() {
      if (timeLimitSec > 0) return `${(Math.max(0, leftMs) / 1000).toFixed(1)}초`;
      return `${(elapsedMs / 1000).toFixed(1)}초`;
    }

    function finishBattle() {
      clearTimers();
      setServerRunning(false);
      window.DojangBGM?.stop?.();
      status = 'finished';
      leftMs = 0;
      elapsedMs = timeLimitSec > 0 ? timeLimitSec * 1000 : (Date.now() - startedAt);
      if (mode === 'best') {
        winnerText = recordPower > 0
          ? `👑 ${recordHolder} 최고 파워 ${recordPower}점 우승!!`
          : '측정된 파워 기록이 없어요';
      } else {
        if (bluePower > redPower) winnerText = `🏆 🔵 청팀 파워 승리!! (${bluePower.toLocaleString()} vs ${redPower.toLocaleString()})`;
        else if (redPower > bluePower) winnerText = `🏆 🔴 홍팀 파워 승리!! (${redPower.toLocaleString()} vs ${bluePower.toLocaleString()})`;
        else winnerText = `🤝 동점 무승부!! (${bluePower.toLocaleString()}점)`;
      }
      render();
      window.playGameSound?.('rouletteWin');
      const stage = host.querySelector('.pb-stage');
      window.triggerGameFx?.('confetti', stage);
    }

    function registerPowerHit(powerRaw, actorLabel, teamNum) {
      if (disposed || status !== 'running') return;
      const power = Math.max(10, Math.min(MAX_POWER, Math.round(Number(powerRaw) || 0)));
      const side = (Number(teamNum) || 1) % 2 === 1 ? 'blue' : 'red';
      const grade = getPowerGrade(power);
      let isNewRecord = false;

      if (power > recordPower) {
        recordPower = power;
        recordHolder = actorLabel;
        isNewRecord = true;
      }

      const key = String(teamNum || actorLabel);
      if (!teamBest[key]) {
        teamBest[key] = { label: actorLabel, team: Number(teamNum) || 0, best: 0, last: 0, hits: 0, total: 0 };
      }
      teamBest[key].label = actorLabel;
      teamBest[key].last = power;
      teamBest[key].hits += 1;
      teamBest[key].total = (teamBest[key].total || 0) + power;
      if (power > teamBest[key].best) teamBest[key].best = power;
      lastHitKey = key;

      if (side === 'blue') {
        bluePower += power;
        blueHits += 1;
        if (power > blueBest) blueBest = power;
      } else {
        redPower += power;
        redHits += 1;
        if (power > redBest) redBest = power;
      }

      lastImpact = { power, actor: actorLabel, side, isNewRecord, grade, at: Date.now() };
      recentLog.unshift({ power, actor: actorLabel, side, grade, isNewRecord });
      if (recentLog.length > 6) recentLog.pop();

      // Audio & Visual FX
      const stage = host.querySelector('.pb-stage');
      if (isNewRecord && mode === 'best') {
        window.playGameSound?.(power >= 350 ? 'rouletteWin' : 'levelUp');
        if (power >= 180) window.triggerGameFx?.('confetti', stage);
      } else if (power >= 350) {
        window.playGameSound?.('bombBoom');
      } else if (power >= 220) {
        window.playGameSound?.('levelUp');
      } else {
        window.playGameSound?.(side === 'blue' ? 'tap' : 'choose');
      }

      paintLive(power >= 260, isNewRecord);
    }

    function getSortedLeaderboard() {
      return Object.values(teamBest).sort((a, b) => b.best - a.best || (b.total || 0) - (a.total || 0) || b.last - a.last);
    }

    // 연결된 팀 + 이미 측정 기록이 있는 팀을 합쳐 팀별 측정 화면 목록을 만든다
    function getTeamCards() {
      const byKey = {};
      Object.values(ctx.getPeople?.() || {}).forEach(person => {
        const team = Number(person.team) || 0;
        if (!team) return;
        const key = String(team);
        byKey[key] = {
          key, team, label: person.name || `${team}팀`,
          best: 0, last: 0, hits: 0, total: 0, connected: true
        };
      });
      Object.entries(teamBest).forEach(([key, item]) => {
        if (byKey[key]) {
          Object.assign(byKey[key], {
            best: item.best, last: item.last, hits: item.hits, total: item.total || 0
          });
        } else {
          byKey[key] = { key, connected: false, total: 0, ...item };
        }
      });
      const cards = Object.values(byKey).sort((a, b) => (a.team || 999) - (b.team || 999) || a.label.localeCompare(b.label));
      // 최고 파워 기준 실시간 순위 (동점은 같은 순위)
      const ranked = cards.filter(c => c.best > 0).sort((a, b) => b.best - a.best || b.total - a.total);
      ranked.forEach((card, idx) => {
        card.rank = idx > 0 && ranked[idx - 1].best === card.best ? ranked[idx - 1].rank : idx + 1;
      });
      return cards;
    }

    function teamCardsHtml() {
      const cards = getTeamCards();
      if (!cards.length) {
        return Array.from({ length: 18 }, (_, i) => `
          <div class="pb-team-card is-ghost ${i >= slotCount ? 'is-inactive-slot' : ''}">
            <div class="pb-card-head"><strong>${i + 1}팀</strong><span class="pb-card-rank">${i >= slotCount ? '팀 추가 대기' : '연결 대기'}</span></div>
            <div class="pb-card-num-row"><strong class="pb-card-num">0</strong><span>/ ${MAX_POWER}</span></div>
            <div class="pb-card-gauge"><div class="pb-card-gauge-fill" style="--pb-w:0%"></div></div>
            <div class="pb-card-grade">📱 QR로 연결하면 여기에 측정 화면이 떠요</div>
            <div class="pb-card-foot">최고 0 · 0회</div>
          </div>
        `).join('');
      }
      const filled = [...cards];
      for (let t = 1; filled.length < 18 && t <= 18; t++) {
        if (!filled.some(c => c.team === t)) filled.push({ key: 'ghost-' + t, team: t, label: t + '팀', best: 0, last: 0, hits: 0, total: 0, connected: false, ghost: true });
      }
      filled.sort((a, b) => (a.team || 999) - (b.team || 999));
      return filled.slice(0, 18).map(card => {
        const grade = getPowerGrade(card.last || 0);
        const side = card.team ? (card.team % 2 === 1 ? 'blue' : 'red') : 'none';
        const pct = Math.min(100, ((card.last || 0) / MAX_POWER) * 100);
        const medal = card.rank === 1 ? '👑 1위' : card.rank === 2 ? '🥈 2위' : card.rank === 3 ? '🥉 3위' : card.rank ? `${card.rank}위` : '측정 전';
        return `
          <div class="pb-team-card is-${side} ${card.ghost ? 'is-ghost' : ''} ${card.ghost && card.team > slotCount ? 'is-inactive-slot' : ''} ${card.rank === 1 ? 'is-leader' : ''} ${card.key === lastHitKey ? 'is-last-hit' : ''}" data-pb-card="${esc(card.key)}" style="--pb-card-color:${grade.color}">
            <div class="pb-card-head">
              <strong>${card.team ? (side === 'blue' ? '🔵' : '🔴') : '⚡'} ${esc(card.label)}</strong>
              <span class="pb-card-rank">${card.ghost ? (card.team > slotCount ? '팀 추가 대기' : '연결 대기') : medal}</span>
            </div>
            <div class="pb-card-num-row">
              <strong class="pb-card-num">${card.last || 0}</strong><span>/ ${MAX_POWER}</span>
              ${card.connected ? '<i class="pb-card-conn" title="연결됨"></i>' : ''}
            </div>
            <div class="pb-card-gauge"><div class="pb-card-gauge-fill" data-tier="${grade.tier}" style="--pb-w:${pct.toFixed(1)}%"></div></div>
            <div class="pb-card-grade">${card.hits ? `${grade.icon} ${grade.label}` : '⚡ 첫 발차기 대기 중'}</div>
            <div class="pb-card-foot">최고 <b>${card.best}</b> · ${card.hits}회 · 합계 ${(card.total || 0).toLocaleString()}</div>
          </div>
        `;
      }).join('');
    }

    function teamGridClass() {
      const count = getTeamCards().length;
      return 'is-fixed18';
    }

    // 종료 후 최종 순위표
    function rankingTableHtml() {
      const rows = getSortedLeaderboard();
      if (!rows.length) {
        return '<div class="pb-rank-empty">측정된 기록이 없어요. 다시 대결해 보세요!</div>';
      }
      let rank = 0;
      const body = rows.map((item, idx) => {
        if (idx === 0 || rows[idx - 1].best !== item.best) rank = idx + 1;
        const g = getPowerGrade(item.best);
        const medal = rank === 1 ? '👑' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `${rank}위`;
        const side = item.team ? (item.team % 2 === 1 ? '🔵' : '🔴') : '⚡';
        return `
          <tr class="${rank === 1 ? 'is-first' : ''}">
            <td class="pb-table-rank">${medal}</td>
            <td class="pb-table-name">${side} ${esc(item.label)}</td>
            <td class="pb-table-best">${g.icon} ${item.best}</td>
            <td>${item.last}</td>
            <td>${item.hits}회</td>
            <td>${(item.total || 0).toLocaleString()}</td>
            <td>${g.label}</td>
          </tr>
        `;
      }).join('');
      return `
        <div class="pb-table-wrap">
          <table class="pb-ranking-table">
            <thead><tr><th>순위</th><th>팀</th><th>최고 파워</th><th>최근</th><th>횟수</th><th>합계</th><th>등급</th></tr></thead>
            <tbody>${body}</tbody>
          </table>
        </div>
      `;
    }

    function paintTeamCards() {
      const grid = host.querySelector('[data-pb-team-grid]');
      if (grid) {
        grid.className = `pb-team-grid ${teamGridClass()}`;
        grid.innerHTML = teamCardsHtml();
      }
      const countEl = host.querySelector('[data-pb-team-count]');
      if (countEl) countEl.textContent = `${slotCount}팀 활성 · 18칸 고정`;
    }

    function paintLive(heavyHit, isNewRecord) {
      const stage = host.querySelector('.pb-stage');
      if (stage) {
        stage.dataset.tier = String(lastImpact?.grade?.tier || 1);
        stage.classList.remove('is-hit-pulse', 'is-heavy-hit');
        void stage.offsetWidth;
        stage.classList.add('is-hit-pulse');
        if (heavyHit) stage.classList.add('is-heavy-hit');
      }

      const meterNum = host.querySelector('[data-pb-power-num]');
      const meterFill = host.querySelector('[data-pb-meter-fill]');
      const gradeBadge = host.querySelector('[data-pb-grade]');
      const actorEl = host.querySelector('[data-pb-actor]');
      const recNum = host.querySelector('[data-pb-record-num]');
      const recHolder = host.querySelector('[data-pb-record-holder]');
      const newRecBanner = host.querySelector('[data-pb-new-record]');

      if (lastImpact) {
        const pct = Math.min(100, (lastImpact.power / MAX_POWER) * 100);
        if (meterNum) {
          meterNum.textContent = String(lastImpact.power);
          meterNum.style.color = lastImpact.grade.color;
          meterNum.classList.remove('is-pop');
          void meterNum.offsetWidth;
          meterNum.classList.add('is-pop');
        }
        if (meterFill) {
          meterFill.style.width = `${pct}%`;
          meterFill.dataset.tier = String(lastImpact.grade.tier);
        }
        if (gradeBadge) {
          gradeBadge.textContent = `${lastImpact.grade.icon} ${lastImpact.grade.label}`;
          gradeBadge.style.borderColor = lastImpact.grade.color;
          gradeBadge.style.color = lastImpact.grade.color;
        }
        if (actorEl) {
          actorEl.textContent = `${lastImpact.actor}의 발차기!`;
        }
      }

      if (recNum) recNum.textContent = recordPower > 0 ? `${recordPower}점` : '대기 중';
      if (recHolder) recHolder.textContent = recordHolder || '첫 기록을 세워 보세요';

      if (newRecBanner) {
        newRecBanner.classList.toggle('is-show', Boolean(isNewRecord && mode === 'best'));
      }

      // Team clash live update
      if (mode === 'team') {
        const total = bluePower + redPower;
        const bluePct = total > 0 ? Math.max(8, Math.min(92, (bluePower / total) * 100)) : 50;
        const bVal = host.querySelector('[data-pb-blue-total]');
        const rVal = host.querySelector('[data-pb-red-total]');
        const bSub = host.querySelector('[data-pb-blue-sub]');
        const rSub = host.querySelector('[data-pb-red-sub]');
        const bBeam = host.querySelector('[data-pb-beam-blue]');
        const rBeam = host.querySelector('[data-pb-beam-red]');
        if (bVal) bVal.textContent = bluePower.toLocaleString();
        if (rVal) rVal.textContent = redPower.toLocaleString();
        if (bSub) bSub.textContent = `최고 ${blueBest} · ${blueHits}회`;
        if (rSub) rSub.textContent = `최고 ${redBest} · ${redHits}회`;
        if (bBeam) bBeam.style.width = `${bluePct}%`;
        if (rBeam) rBeam.style.width = `${100 - bluePct}%`;
      }
      paintTeamCards();

      const logEl = host.querySelector('[data-pb-log]');
      if (logEl) {
        logEl.innerHTML = recentLog.length
          ? recentLog.map(item => `<span class="pb-log-chip is-${item.side} ${item.isNewRecord ? 'is-rec' : ''}">${item.grade.icon} ${esc(item.actor)} <b>${item.power}</b></span>`).join('')
          : '<span class="pb-log-empty">시작 후 QR 휴대폰을 차면 실시간 파워가 측정돼요!</span>';
      }
    }

    function startBattle() {
      if (status === 'running' || status === 'preparing') return;
      if (status === 'finished') resetBattle();
      status = 'preparing';
      render();
      const begin = () => {
        if (disposed || status !== 'preparing') return;
        status = 'running';
        startedAt = Date.now() - elapsedMs;
        deadline = Date.now() + leftMs;
        setServerRunning(true);
        window.DojangBGM?.play?.('race');
        render();
        tickTimer = setInterval(() => {
          if (disposed || !host.isConnected || status !== 'running') { if (!host.isConnected) instance.cleanup(); else clearTimers(); return; }
          if (timeLimitSec > 0) {
            leftMs = Math.max(0, deadline - Date.now());
            if (leftMs <= 0) {
              finishBattle();
              return;
            }
          } else {
            elapsedMs = Date.now() - startedAt;
          }
          const clockEl = host.querySelector('[data-pb-clock]');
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

    function pauseBattle() {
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
      const sessionCode = ctx.getSessionCode?.() || '';
      const qrUrl = sessionCode ? `${location.origin}/join?code=${encodeURIComponent(sessionCode)}&mode=kick` : '';
      const qrSrc = showQr && qrUrl && typeof window.makeQrDataUrl === 'function' ? window.makeQrDataUrl(qrUrl) : '';
      const locked = status === 'running' || status === 'preparing';

      const pct = lastImpact ? Math.min(100, (lastImpact.power / MAX_POWER) * 100) : 0;
      const curTier = lastImpact?.grade?.tier || 1;
      const totalTeamPower = bluePower + redPower;
      const bluePct = totalTeamPower > 0 ? Math.max(8, Math.min(92, (bluePower / totalTeamPower) * 100)) : 50;

      host.innerHTML = `
        <section class="pb-room">
          <header class="pb-head">
            <div>
              <span class="pb-kicker">목요일 · QR 파워 측정 대결</span>
              <h2>⚡ 태권도 파워 대결</h2>
            </div>
            <div class="pb-head-controls">
              <span class="pb-conn-pill" data-pb-conn>QR 연결 ${counts.total}팀 (🔵${counts.blue} · 🔴${counts.red})</span>
              <button type="button" class="pb-btn" data-pb-reconnect>🔄 전체 재접속</button>
              <button type="button" class="pb-btn" data-pb-qr>${showQr ? 'QR 숨기기' : '📱 참가 QR 보기'}</button>
            </div>
          </header>

          ${showQr && qrSrc ? `
            <div class="pb-qr-banner">
              <img src="${qrSrc}" alt="파워 대결 휴대폰 참가 QR" width="144" height="144">
              <div>
                <h3>발차기 세기(0~500 파워)로 승부해요!</h3>
                <p>이미 연결된 QR 휴대폰을 그대로 쓸 수 있어요. <b>청·홍 파워 합산전</b>에서는 홀수 팀이 🔵 청팀, 짝수 팀이 🔴 홍팀으로 자동 배정돼요 · 연결 코드 <b>${esc(sessionCode)}</b></p>
              </div>
            </div>
          ` : ''}

          <div class="pb-stage" data-status="${status}" data-tier="${curTier}" data-mode="${mode}">
            <div class="pb-top-bar">
              <span class="pb-status-badge">${status === 'finished' ? '🏆 측정 종료!' : status === 'preparing' ? '⚡ 측정 준비!' : status === 'running' ? '🔥 파워 측정 중!' : '⚡ 시작 대기'}</span>
              <div class="pb-clock-wrap">
                <small>${timeLimitSec > 0 ? '남은 시간' : '경과 시간'}</small>
                <div class="pb-clock ${status === 'running' && timeLimitSec > 0 && leftMs <= 10000 ? 'is-urgent' : ''}" data-pb-clock>${clockDisplayText()}</div>
              </div>
              <div class="pb-record-pill">
                <small>👑 최고 파워</small>
                <strong data-pb-record-num>${recordPower > 0 ? `${recordPower}점` : '대기 중'}</strong>
                <span data-pb-record-holder>${esc(recordHolder || '첫 기록 도전!')}</span>
              </div>
            </div>

            <div class="pb-new-record-banner ${lastImpact?.isNewRecord && mode === 'best' ? 'is-show' : ''}" data-pb-new-record>
              👑 NEW RECORD!! 신기록 경신!!
            </div>

            <div class="pb-meter-hero pb-impact-strip">
              <div class="pb-meter-actor" data-pb-actor>${lastImpact ? `${esc(lastImpact.actor)}의 발차기!` : '강하게 한 방 차 보세요!'}</div>
              <div class="pb-meter-value-row">
                <strong class="pb-meter-num" data-pb-power-num style="color:${lastImpact ? lastImpact.grade.color : '#f8fafc'}">${lastImpact ? lastImpact.power : 0}</strong>
                <span class="pb-meter-max">/ ${MAX_POWER}</span>
              </div>
              <div class="pb-grade-badge" data-pb-grade style="${lastImpact ? `border-color:${lastImpact.grade.color};color:${lastImpact.grade.color}` : ''}">
                ${lastImpact ? `${lastImpact.grade.icon} ${lastImpact.grade.label}` : '⚡ 파워 측정 대기'}
              </div>
              <div class="pb-gauge-shell">
                <div class="pb-gauge-fill" data-pb-meter-fill data-tier="${curTier}" style="width:${pct}%"></div>
                <div class="pb-gauge-ticks">
                  <span>0</span><span>100 🔥</span><span>200 ⚡</span><span>300 💥</span><span>400 🐉</span><span>500 👑</span>
                </div>
              </div>
            </div>

            ${mode === 'team' ? `
              <div class="pb-clash-panel">
                <div class="pb-clash-scores">
                  <div class="pb-clash-side is-blue">
                    <span>🔵 청팀 누적 파워</span>
                    <strong data-pb-blue-total>${bluePower.toLocaleString()}</strong>
                    <small data-pb-blue-sub>최고 ${blueBest} · ${blueHits}회</small>
                  </div>
                  <span class="pb-clash-vs">⚡ VS ⚡</span>
                  <div class="pb-clash-side is-red">
                    <span>🔴 홍팀 누적 파워</span>
                    <strong data-pb-red-total>${redPower.toLocaleString()}</strong>
                    <small data-pb-red-sub>최고 ${redBest} · ${redHits}회</small>
                  </div>
                </div>
                <div class="pb-beam-bar">
                  <div class="pb-beam-blue" data-pb-beam-blue style="width:${bluePct}%"></div>
                  <div class="pb-beam-red" data-pb-beam-red style="width:${100 - bluePct}%"></div>
                </div>
              </div>
            ` : ''}

            ${status === 'finished' ? `
              <div class="pb-finish-banner">
                <strong>${esc(winnerText)}</strong>
                <span>${mode === 'best' ? `총 ${Object.keys(teamBest).length}팀 참가` : `최고 단발: 청 ${blueBest} · 홍 ${redBest}`}</span>
              </div>
              <div class="pb-rank-panel pb-final-panel">
                <div class="pb-rank-head">🏆 최종 순위표 (최고 파워 순)</div>
                ${rankingTableHtml()}
              </div>
            ` : `
              <div class="pb-teams-panel">
                <div class="pb-teams-head">
                  <span>📟 팀별 측정 화면</span>
                  <small data-pb-team-count>${slotCount}팀 활성 · 18칸 고정</small>
                </div>
                <div class="pb-team-grid ${teamGridClass()}" data-pb-team-grid>
                  ${teamCardsHtml()}
                </div>
              </div>
            `}

            <div class="pb-log" data-pb-log>
              ${recentLog.length ? recentLog.map(item => `<span class="pb-log-chip is-${item.side} ${item.isNewRecord ? 'is-rec' : ''}">${item.grade.icon} ${esc(item.actor)} <b>${item.power}</b></span>`).join('') : '<span class="pb-log-empty">시작 후 QR 휴대폰을 차면 실시간 파워가 측정돼요!</span>'}
            </div>
          </div>

          <div class="pb-controls">
            <div class="pb-action-row">
              <button type="button" class="pb-btn pb-btn-primary" data-pb-toggle>
                ${status === 'running' ? '⏸ 일시정지' : status === 'preparing' ? '준비 중...' : status === 'finished' ? '🔄 다시 대결' : '⚡ 파워 측정 시작!'}
              </button>
              ${mode === 'best'
                ? `<button type="button" class="pb-btn pb-btn-test" data-pb-test="any" ${status !== 'running' ? 'disabled' : ''}>⚡ 테스트 킥</button>`
                : `<button type="button" class="pb-btn pb-btn-blue" data-pb-test="blue" ${status !== 'running' ? 'disabled' : ''}>🔵 청팀 테스트</button>
                   <button type="button" class="pb-btn pb-btn-red" data-pb-test="red" ${status !== 'running' ? 'disabled' : ''}>🔴 홍팀 테스트</button>`
              }
              <button type="button" class="pb-btn" data-pb-reset>↺ 기록 초기화</button>
            </div>

            <div class="pb-settings-row">
              <div class="pb-setting-group">
                <span>팀 수</span>
                <button type="button" class="pb-chip" data-pb-team-dec ${locked || slotCount <= 1 ? 'disabled' : ''}>− 팀 줄이기</button>
                <strong data-pb-slot-count>${slotCount}팀</strong>
                <button type="button" class="pb-chip" data-pb-team-add ${locked || slotCount >= 18 ? 'disabled' : ''}>+ 팀 추가</button>
              </div>
              <div class="pb-setting-group">
                <span>대결 방식</span>
                <button type="button" class="pb-chip ${mode === 'best' ? 'is-on' : ''}" data-pb-mode="best" ${locked ? 'disabled' : ''}>👑 단발 최고 파워전</button>
                <button type="button" class="pb-chip ${mode === 'team' ? 'is-on' : ''}" data-pb-mode="team" ${locked ? 'disabled' : ''}>⚔️ 청·홍 파워 합산전</button>
              </div>
              <div class="pb-setting-group">
                <span>제한 시간</span>
                ${[0, 30, 60, 90].map(sec => `<button type="button" class="pb-chip ${timeLimitSec === sec ? 'is-on' : ''}" data-pb-time="${sec}" ${locked ? 'disabled' : ''}>${sec === 0 ? '무제한' : `${sec}초`}</button>`).join('')}
                <input type="number" class="pb-num-input" name="pbTimeSec" min="0" max="600" step="5" value="${timeLimitSec}" ${locked ? 'disabled' : ''} aria-label="제한 시간(초)">
                <button type="button" class="pb-chip pb-apply-btn" data-pb-apply ${locked ? 'disabled' : ''}>적용</button>
              </div>
            </div>
          </div>
        </section>
      `;

      host.querySelector('[data-pb-qr]')?.addEventListener('click', () => { showQr = !showQr; render(); });
      host.querySelector('[data-pb-reconnect]')?.addEventListener('click', () => ctx.reconnectKickPhones?.());
      host.querySelector('[data-pb-toggle]')?.addEventListener('click', () => {
        if (status === 'running' || status === 'preparing') pauseBattle();
        else startBattle();
      });
      host.querySelector('[data-pb-reset]')?.addEventListener('click', resetBattle);

      host.querySelectorAll('[data-pb-test]').forEach(btn => {
        btn.addEventListener('click', () => {
          const which = btn.dataset.pbTest;
          const simPower = 110 + Math.floor(Math.random() * 340);
          if (which === 'blue') registerPowerHit(simPower, '🔵 청팀(테스트)', 1);
          else if (which === 'red') registerPowerHit(simPower, '🔴 홍팀(테스트)', 2);
          else {
            const teamNo = 1 + Math.floor(Math.random() * Math.max(1, slotCount));
            registerPowerHit(simPower, `${teamNo}팀(테스트)`, teamNo);
          }
        });
      });

      host.querySelector('[data-pb-team-add]')?.addEventListener('click', () => { if (!locked && slotCount < 18) { slotCount += 1; render(); } });
      host.querySelector('[data-pb-team-dec]')?.addEventListener('click', () => { if (!locked && slotCount > 1) { slotCount -= 1; render(); } });
      host.querySelectorAll('[data-pb-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (locked) return;
          mode = btn.dataset.pbMode === 'team' ? 'team' : 'best';
          resetBattle();
        });
      });

      host.querySelectorAll('[data-pb-time]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (locked) return;
          timeLimitSec = Math.max(0, Math.min(600, Number(btn.dataset.pbTime) || 0));
          resetBattle();
        });
      });

      host.querySelector('[data-pb-apply]')?.addEventListener('click', () => {
        if (locked) return;
        const val = Number(host.querySelector('input[name="pbTimeSec"]')?.value);
        if (Number.isFinite(val)) {
          timeLimitSec = Math.max(0, Math.min(600, Math.round(val)));
          resetBattle();
        }
      });
    }

    render();

    const instance = {
      onKick(person) {
        if (disposed || status !== 'running' || !person) return;
        const teamNum = Number(person.team) || 1;
        const label = person.name || `${teamNum}팀`;
        const power = Number(person.power) || 0;
        registerPowerHit(power, label, teamNum);
      },
      onPeopleChange() {
        if (disposed) return;
        const el = host.querySelector('[data-pb-conn]');
        if (el) {
          const c = getTeamCounts();
          el.textContent = `QR 연결 ${c.total}팀 (🔵${c.blue} · 🔴${c.red})`;
        }
        paintTeamCards();
      },
      isConnected() { return Boolean(!disposed && host.isConnected); },
      cleanup() {
        disposed = true;
        clearTimers();
        if (status === 'running' || status === 'preparing') setServerRunning(false);
        window.DojangBGM?.stop?.();
        if (activeInstance === instance) activeInstance = null;
      }
    };

    activeInstance = instance;
    return instance.cleanup;
  }

  window.DojangPowerBattle = {
    mount,
    onKick(person) { activeInstance?.onKick(person); },
    onPeopleChange() { activeInstance?.onPeopleChange(); },
    isActive() { return Boolean(activeInstance && activeInstance.isConnected()); }
  };
})();
