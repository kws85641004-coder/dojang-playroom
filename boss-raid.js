(function () {
  const BOSSES = [
    { id: 'golem', name: '바위 골렘', emoji: '🪨', img: '/boss-golem.jpg', sprite: '/boss-golem-char.png', tier: '입문', hp: 3000, sec: 30, accent: '#34d399', desc: '단단한 바위 갑옷을 발차기로 산산조각 내자!' },
    { id: 'tiger', name: '화염 타이거', emoji: '🐯', img: '/boss-tiger.jpg', sprite: '/boss-tiger-char.png', tier: '중급', hp: 6000, sec: 45, accent: '#f97316', desc: '불꽃을 뿜는 호랑이를 모두 힘을 합쳐 제압하자!' },
    { id: 'dragon', name: '강철 드래곤', emoji: '🐉', img: '/boss-dragon.jpg', sprite: '/boss-dragon-char.png', tier: '고급', hp: 10000, sec: 60, accent: '#38bdf8', desc: '하늘의 강철 용을 연속 발차기로 쓰러뜨리자!' },
    { id: 'demon', name: '암흑 대마왕', emoji: '👑', img: '/boss-demon.jpg', sprite: '/boss-demon-char.png', tier: '전설', hp: 18000, sec: 60, accent: '#a855f7', desc: '도장 최강 보스! 전원이 끝까지 힘을 모아야 깰 수 있다!' }
  ];

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const MINIONS = {
    golem: ['🧌','🗿','🦎','🐗','🦂','🕷️','🐺','🦇','🐍','🦖'],
    tiger: ['🦊','🐺','🦁','🐗','🦝','🐻','🦬','🦌','🐆','🦓'],
    dragon: ['🐲','🦎','🐍','🦖','🦕','🦇','🦅','🐢','🦂','🕷️'],
    demon: ['👹','👺','👻','💀','🎃','🦇','🕷️','🐺','🦂','😈']
  };
  const MINION_CRIES = ['으악!','으억!','크악!','으아악!','꽥!'];
  const MINION_COUNT = 10;
  const BOSS_SIDE_MINIONS = 6;

  let activeInstance = null;

  function mount(host, ctx = {}) {
    if (!host) return () => {};
    if (activeInstance) activeInstance.cleanup();

    let bossIdx = 0;
    let raidMode = 'normal'; // 'normal' (연타 협동) | 'power' (파워 방어막)
    let minPower = 180; // 파워 모드 유효 컷라인
    let maxHp = BOSSES[0].hp;
    let hp = maxHp;
    let durationSec = BOSSES[0].sec;
    let leftMs = durationSec * 1000;
    let status = 'idle'; // idle | preparing | running | victory | defeat
    let totalHits = 0;
    let blockedHits = 0;
    let totalDamage = 0;
    let bestShot = { power: 0, actor: '' };
    let contrib = {}; // { teamLabel: { name, hits, dmg } }
    let feed = [];
    let showQr = false;
    let enraged50 = false;
    let prevAliveMinions = MINION_COUNT;
    let prevStage = 'minions';
    let enraged20 = false;
    let tickTimer = null;
    let deadline = 0;
    let cancelPrep = null;
    let disposed = false;

    function currentBoss() { return BOSSES[bossIdx] || BOSSES[0]; }

    // 전체 HP의 앞 30%는 부하 단계, 나머지 70%가 보스 본체 HP다.
    function minionMaxHp() { return Math.round(maxHp * 0.3); }
    function bossMaxHp() { return Math.max(1, maxHp - minionMaxHp()); }
    function stage() { return hp > bossMaxHp() ? 'minions' : 'boss'; }
    function stageHp() { return stage() === 'minions' ? hp - bossMaxHp() : hp; }
    function stageMaxHp() { return stage() === 'minions' ? minionMaxHp() : bossMaxHp(); }
    function stagePct() {
      const m = stageMaxHp();
      return m > 0 ? Math.max(0, Math.min(100, (stageHp() / m) * 100)) : 0;
    }
    function aliveMinions() {
      if (status === 'victory') return 0;
      if (stage() === 'minions') {
        return Math.max(0, Math.min(MINION_COUNT, Math.ceil((stageHp() / Math.max(1, minionMaxHp())) * MINION_COUNT)));
      }
      return Math.max(0, Math.min(BOSS_SIDE_MINIONS, Math.round((stagePct() / 100) * BOSS_SIDE_MINIONS)));
    }

    // 체력 구간별 모습 단계: 멀쩡 → 상처 → 분노 → 빈사 (격파/패배는 상태가 우선)
    function phaseFor(pct) {
      if (status === 'victory') return 'victory';
      if (status === 'defeat') return 'defeat';
      if (stage() === 'minions') return 'minions';
      if (pct <= 20) return 'critical';
      if (pct <= 50) return 'enraged';
      if (pct <= 75) return 'scratched';
      return 'normal';
    }

    function clearTimers() {
      if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
      if (typeof cancelPrep === 'function') { try { cancelPrep(); } catch {} cancelPrep = null; }
    }

    function setServerRunning(running) {
      try { ctx.setKickRunning?.(running); } catch {}
    }

    function resetBattle(keepBoss = true) {
      clearTimers();
      setServerRunning(false);
      window.DojangBGM?.stop?.();
      if (!keepBoss) {
        const b = currentBoss();
        maxHp = b.hp;
        durationSec = b.sec;
      }
      hp = maxHp;
      leftMs = durationSec * 1000;
      status = 'idle';
      totalHits = 0;
      blockedHits = 0;
      totalDamage = 0;
      bestShot = { power: 0, actor: '' };
      contrib = {};
      feed = [];
      enraged50 = false;
      enraged20 = false;
      prevAliveMinions = MINION_COUNT;
      prevStage = 'minions';
      render();
    }

    function selectBoss(idx) {
      if (status === 'running' || status === 'preparing') return;
      bossIdx = idx;
      const b = currentBoss();
      maxHp = b.hp;
      durationSec = b.sec;
      resetBattle(true);
    }

    function spawnFloatingDamage(text, variant) {
      const stage = host.querySelector('.boss-hero-stage');
      if (!stage) return;
      const el = document.createElement('div');
      el.className = 'boss-float-dmg' + (variant ? ` is-${variant}` : '');
      el.textContent = text;
      el.style.left = (28 + Math.random() * 44) + '%';
      el.style.top = (20 + Math.random() * 28) + '%';
      stage.appendChild(el);
      setTimeout(() => el.remove(), 860);

      const avatar = host.querySelector('.boss-avatar');
      if (avatar) {
        avatar.classList.remove('is-hit', 'is-blocked');
        void avatar.offsetWidth;
        avatar.classList.add(variant === 'blocked' ? 'is-blocked' : 'is-hit');
      }
    }

    function paintMinions() {
      const alive = aliveMinions();
      const inBossStage = stage() === 'boss';
      host.querySelectorAll('.boss-minion').forEach((el, i) => {
        const visible = inBossStage ? i < BOSS_SIDE_MINIONS : true;
        el.classList.toggle('is-hidden-slot', !visible);
        el.classList.toggle('is-fallen', visible && i >= alive);
      });
      const arena = host.querySelector('.boss-arena');
      if (arena) arena.dataset.stage = stage();
    }

    function cryMinionFall(count) {
      const layer = host.querySelector('.boss-minions');
      if (layer) {
        for (let i = 0; i < Math.min(count, 3); i += 1) {
          const cry = document.createElement('span');
          cry.className = 'boss-minion-cry';
          cry.textContent = MINION_CRIES[Math.floor(Math.random() * MINION_CRIES.length)];
          cry.style.left = (18 + Math.random() * 60) + '%';
          cry.style.top = (22 + Math.random() * 44) + '%';
          layer.appendChild(cry);
          setTimeout(() => cry.remove(), 950);
        }
      }
      window.playGameSound?.('minionDown');
    }

    // 타격 뒤 부하가 쓰러졌는지 / 보스가 등장했는지 연출한다.
    function afterDamageStageFx() {
      const nowStage = stage();
      const alive = aliveMinions();
      if (prevStage === 'minions' && nowStage === 'boss' && hp > 0) {
        prevStage = 'boss';
        prevAliveMinions = alive;
        render();
        window.playGameSound?.('bombBoom');
        window.triggerGameFx?.('levelup', host.querySelector('.boss-arena'), { label: `👑 ${currentBoss().name} 등장!!`, color: '#a855f7' });
        feed.unshift({ text: `👑 부하 전멸! ${currentBoss().name} 등장!`, superCrit: true });
        if (feed.length > 5) feed.pop();
        paintLiveStats();
        return true;
      }
      if (alive < prevAliveMinions) cryMinionFall(prevAliveMinions - alive);
      prevAliveMinions = alive;
      prevStage = nowStage;
      return false;
    }

    function applyBlockedHit(power, actorName, teamNum) {
      if (disposed || status !== 'running') return;
      blockedHits += 1;
      const key = actorName || (teamNum ? `${teamNum}팀` : '사범님');
      feed.unshift({ text: `🛡️ ${key} 튕겨냄! (${power} < ${minPower})`, blocked: true });
      if (feed.length > 5) feed.pop();
      window.playGameSound?.('wrong');
      paintLiveStats();
      spawnFloatingDamage(`🛡️ 막힘! (${power})`, 'blocked');
    }

    function applyDamage(dmg, actorName, teamNum, meta = {}) {
      if (disposed || status !== 'running') return;
      const amount = Math.max(15, Math.round(dmg));
      const powerVal = Number(meta.power) || 0;
      const isSuper = Boolean(meta.superCrit);
      const isCrit = isSuper || Boolean(meta.crit) || amount >= 180;
      hp = Math.max(0, hp - amount);
      totalHits += 1;
      totalDamage += amount;
      const key = actorName || (teamNum ? `${teamNum}팀` : '사범님');
      if (powerVal > bestShot.power) {
        bestShot = { power: powerVal, actor: key };
      }
      if (!contrib[key]) contrib[key] = { name: key, hits: 0, dmg: 0 };
      contrib[key].hits += 1;
      contrib[key].dmg += amount;

      const labelTag = isSuper
        ? `🐉 필살기!! (파워 ${powerVal})`
        : raidMode === 'power'
          ? `${isCrit ? '💥 강타 크리티컬!' : '⚡ 방어막 관통!'} (파워 ${powerVal})`
          : (isCrit ? '크리티컬!' : '타격!');
      feed.unshift({ text: `${key} ${labelTag} -${amount}`, crit: isCrit, superCrit: isSuper });
      if (feed.length > 5) feed.pop();

      const pct = stagePct();
      if (hp <= 0) {
        clearTimers();
        setServerRunning(false);
        window.DojangBGM?.stop?.();
        status = 'victory';
        render();
        window.playGameSound?.('bombBoom');
        setTimeout(() => window.playGameSound?.('rouletteWin'), 220);
        const arena = host.querySelector('.boss-arena');
        window.triggerGameFx?.('explosion', arena, { label: `🏆 ${currentBoss().name} 격파!!` });
        setTimeout(() => window.triggerGameFx?.('confetti', arena), 350);
        return;
      }

      if (afterDamageStageFx()) return;
      if (stage() === 'boss' && !enraged50 && pct <= 50) {
        enraged50 = true;
        window.DojangBGM?.setTempoBoost?.(1.08);
        window.playGameSound?.('levelUp');
        window.triggerGameFx?.('levelup', host.querySelector('.boss-arena'), { label: '🔥 보스 분노 모드!', color: '#f97316' });
      } else if (stage() === 'boss' && !enraged20 && pct <= 20) {
        enraged20 = true;
        window.DojangBGM?.setTempoBoost?.(1.14);
        window.playGameSound?.('levelUp');
        window.triggerGameFx?.('levelup', host.querySelector('.boss-arena'), { label: '⚡ 최후의 일격!!', color: '#ef4444' });
      } else if (isSuper) {
        window.playGameSound?.('bombBoom');
      } else {
        window.playGameSound?.(isCrit ? 'choose' : 'tap');
      }

      paintLiveStats();
      const floatText = isSuper ? `🐉 필살기 -${amount}` : `${isCrit ? '💥 ' : ''}-${amount}`;
      spawnFloatingDamage(floatText, isSuper ? 'super' : isCrit ? 'crit' : '');
    }

    function handlePowerKick(power, actorName, teamNum) {
      const p = Math.max(0, Math.round(Number(power) || 0));
      if (p < minPower) {
        applyBlockedHit(p, actorName, teamNum);
        return;
      }
      if (p >= 350) {
        applyDamage(Math.round(p * 2.2), actorName, teamNum, { power: p, superCrit: true, crit: true });
      } else if (p >= 260) {
        applyDamage(Math.round(p * 1.5), actorName, teamNum, { power: p, crit: true });
      } else {
        applyDamage(p, actorName, teamNum, { power: p });
      }
    }

    function paintLiveStats() {
      const pct = stagePct();
      paintMinions();
      const arena = host.querySelector('.boss-arena');
      if (arena) {
        arena.dataset.phase = phaseFor(pct);
      }
      const phaseBadgeEl = host.querySelector('[data-boss-phase-badge]');
      if (phaseBadgeEl && status === 'running') {
        phaseBadgeEl.textContent = stage() === 'minions'
          ? `👾 부하들을 먼저 쓰러뜨려라! (남은 부하 ${aliveMinions()}명)`
          : pct <= 20
          ? '🔴 빈사 상태! 최후의 일격!'
          : pct <= 50
            ? '🟠 보스 분노 모드! 전력 질주!'
            : pct <= 75
              ? '🩹 상처 입은 보스! 계속 공격!'
              : raidMode === 'power'
                ? `🛡️ 파워 방어막 (${minPower}+ 관통)`
                : '🟢 협동 공격 개시!';
      }
      const fill = host.querySelector('[data-boss-hp-fill]');
      if (fill) fill.style.width = `${pct.toFixed(1)}%`;
      const track = host.querySelector('.boss-hp-track');
      if (track) { track.setAttribute('aria-valuemax', String(stageMaxHp())); track.setAttribute('aria-valuenow', String(stageHp())); }
      const hpName = host.querySelector('[data-boss-hp-name]');
      if (hpName) hpName.innerHTML = stage() === 'minions'
        ? `👾 ${esc(currentBoss().name)}의 부하들 <small>(남은 부하 ${aliveMinions()}명)</small>`
        : `${currentBoss().emoji} ${esc(currentBoss().name)} <small>(${currentBoss().tier})</small>`;
      const hpTxt = host.querySelector('[data-boss-hp-text]');
      if (hpTxt) hpTxt.textContent = `${stage() === 'minions' ? '부하' : '보스'} HP ${stageHp().toLocaleString()} / ${stageMaxHp().toLocaleString()} (${Math.ceil(pct)}%)`;
      const clock = host.querySelector('[data-boss-clock]');
      if (clock) {
        clock.textContent = (Math.max(0, leftMs) / 1000).toFixed(1) + '초';
        clock.classList.toggle('is-urgent', status === 'running' && leftMs <= 10000);
      }
      const hitsEl = host.querySelector('[data-boss-hits]');
      if (hitsEl) {
        hitsEl.textContent = raidMode === 'power'
          ? `강타 ${totalHits}회 · 막힘 ${blockedHits}회`
          : `${totalHits}회`;
      }
      const bestEl = host.querySelector('[data-boss-best-shot]');
      if (bestEl) {
        bestEl.textContent = bestShot.power > 0 ? `👑 최고 일격 ${bestShot.actor} ${bestShot.power}` : `🛡️ 방어막: 파워 ${minPower}+ 필요`;
      }
      const feedEl = host.querySelector('[data-boss-feed]');
      if (feedEl) {
        feedEl.innerHTML = feed.length
          ? feed.map(f => `<span class="boss-feed-item ${f.superCrit ? 'is-super' : f.crit ? 'is-crit' : f.blocked ? 'is-blocked' : ''}">${esc(f.text)}</span>`).join('')
          : `<span class="boss-feed-empty">${raidMode === 'power' ? `파워 ${minPower} 이상 강타로 보스 방어막을 뚫어 보세요!` : '발차기를 차면 실시간 데미지가 여기에 떠요!'}</span>`;
      }
    }

    function startBattle() {
      if (status === 'running' || status === 'preparing') return;
      if (status === 'victory' || status === 'defeat' || hp <= 0) {
        hp = maxHp;
        leftMs = durationSec * 1000;
        totalHits = 0;
        blockedHits = 0;
        totalDamage = 0;
        bestShot = { power: 0, actor: '' };
        contrib = {};
        feed = [];
        enraged50 = false;
        enraged20 = false;
      }
      status = 'preparing';
      render();
      const begin = () => {
        if (disposed || status !== 'preparing') return;
        cancelPrep = null;
        status = 'running';
        deadline = Date.now() + leftMs;
        setServerRunning(true);
        window.DojangBGM?.play?.('boss');
        render();
        tickTimer = setInterval(() => {
          if (disposed || !host.isConnected || status !== 'running') {
            if (!host.isConnected) instance.cleanup();
            else clearTimers();
            return;
          }
          leftMs = Math.max(0, deadline - Date.now());
          if (leftMs <= 0) {
            clearTimers();
            setServerRunning(false);
            window.DojangBGM?.stop?.();
            status = 'defeat';
            window.playGameSound?.('bossWin');
            setTimeout(() => window.playGameSound?.('buzzer'), 420);
            render();
            return;
          }
          paintLiveStats();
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
      clearTimers();
      setServerRunning(false);
      window.DojangBGM?.stop?.();
      status = 'idle';
      render();
    }

    function getConnectedCount() {
      const people = ctx.getPeople?.() || {};
      return Object.keys(people).length;
    }

    function render() {
      if (disposed) return;
      const b = currentBoss();
      const pct = stagePct();
      const phase = phaseFor(pct);
      const inMinionStage = stage() === 'minions';
      const aliveNow = aliveMinions();
      const minionSet = MINIONS[b.id] || MINIONS.golem;
      const phaseBadge = status === 'victory'
        ? '🏆 보스 격파 대성공!!'
        : status === 'defeat'
          ? '😈 보스의 승리! 다시 도전하자!'
          : status === 'preparing'
            ? '⚡ 곧 전투 시작!'
            : inMinionStage
              ? `👾 부하들을 먼저 쓰러뜨려라! (남은 부하 ${aliveNow}명)`
              : pct <= 20
              ? '🔴 빈사 상태! 최후의 일격!'
              : pct <= 50
                ? '🟠 보스 분노 모드! 전력 질주!'
                : pct <= 75
                  ? '🩹 상처 입은 보스! 계속 공격!'
                  : raidMode === 'power'
                    ? `🛡️ 파워 방어막 (${minPower}+ 관통)`
                    : '🟢 협동 공격 개시!';

      const sessionCode = ctx.getSessionCode?.() || '';
      const qrUrl = sessionCode ? `${location.origin}/join?code=${encodeURIComponent(sessionCode)}&mode=kick` : '';
      const qrSrc = showQr && qrUrl && typeof window.makeQrDataUrl === 'function' ? window.makeQrDataUrl(qrUrl) : '';
      const connectedCount = getConnectedCount();
      const topTeam = Object.values(contrib).sort((a, z) => z.dmg - a.dmg)[0] || null;
      const locked = status === 'running' || status === 'preparing';

      host.innerHTML = `
        <section class="boss-raid-room">
          <header class="boss-raid-head">
            <div>
              <span class="boss-kicker">목요일 · 전원이 힘을 합치는 협동 미션</span>
              <h2>🐉 보스 몬스터 협동 격파 ${raidMode === 'power' ? '<span class="boss-mode-tag">⚡ 파워 모드</span>' : ''}</h2>
            </div>
            <div class="boss-head-controls">
              <span class="boss-conn-pill" data-boss-conn>연결 ${connectedCount} / 18팀</span>
              <button type="button" class="boss-btn" data-boss-reconnect>🔄 전체 재접속</button>
              <button type="button" class="boss-btn" data-boss-qr>${showQr ? 'QR 숨기기' : '📱 참가 QR 보기'}</button>
            </div>
          </header>

          ${showQr && qrSrc ? `
            <div class="boss-qr-banner">
              <img src="${qrSrc}" alt="보스 격파 휴대폰 참가 QR" width="144" height="144">
              <div>
                <h3>타격 챌린지 QR과 그대로 연결돼요!</h3>
                <p>이미 타격 챌린지에 연결된 휴대폰은 다시 찍지 않아도 바로 보스를 공격할 수 있어요 · 연결 코드 <b>${esc(sessionCode)}</b></p>
              </div>
            </div>
          ` : ''}

          <div class="boss-arena ${raidMode === 'power' ? 'is-power-mode' : ''}" data-phase="${phase}" data-stage="${stage()}" data-boss="${b.id}" style="--boss-accent:${b.accent}">
            <div class="boss-top-strip">
              <span class="boss-phase-badge" data-boss-phase-badge>${phaseBadge}</span>
              <div class="boss-clock ${status === 'running' && leftMs <= 10000 ? 'is-urgent' : ''}" data-boss-clock>${(Math.max(0, leftMs) / 1000).toFixed(1)}초</div>
              <span class="boss-hit-pill">${raidMode === 'power' ? '' : '누적 타격 '}<b data-boss-hits>${raidMode === 'power' ? `강타 ${totalHits}회 · 막힘 ${blockedHits}회` : `${totalHits}회`}</b></span>
            </div>

            ${raidMode === 'power' ? `
              <div class="boss-power-strip">
                <span class="boss-shield-pill">🛡️ 방어막 컷라인: <b>파워 ${minPower} 이상</b> (260+ 1.5배 · 350+ 2.2배 필살기!)</span>
                <span class="boss-best-pill" data-boss-best-shot>${bestShot.power > 0 ? `👑 최고 일격 ${esc(bestShot.actor)} ${bestShot.power}` : `🛡️ 방어막: 파워 ${minPower}+ 필요`}</span>
              </div>
            ` : ''}

            <div class="boss-hp-block">
              <div class="boss-hp-head">
                <strong data-boss-hp-name>${inMinionStage ? `👾 ${esc(b.name)}의 부하들 <small>(남은 부하 ${aliveNow}명)</small>` : `${b.emoji} ${esc(b.name)} <small>(${b.tier})</small>`}</strong>
                <span data-boss-hp-text>${inMinionStage ? '부하' : '보스'} HP ${stageHp().toLocaleString()} / ${stageMaxHp().toLocaleString()} (${Math.ceil(pct)}%)</span>
              </div>
              <div class="boss-hp-track" role="progressbar" aria-valuemin="0" aria-valuemax="${stageMaxHp()}" aria-valuenow="${stageHp()}">
                <div class="boss-hp-fill" data-boss-hp-fill style="width:${pct.toFixed(1)}%"></div>
              </div>
            </div>

            <div class="boss-hero-stage">
              <div class="boss-scene" aria-hidden="true">
                <span class="boss-scene-orb"></span>
                <span class="boss-scene-far"></span>
                <span class="boss-scene-near"></span>
                <span class="boss-scene-particles"></span>
                <span class="boss-scene-ground"></span>
              </div>
              <div class="boss-minions ${inMinionStage ? 'is-minion-stage' : 'is-boss-stage'}" aria-hidden="true">
                ${minionSet.map((face, i) => `<span class="boss-minion ${(!inMinionStage && i >= BOSS_SIDE_MINIONS) ? 'is-hidden-slot' : ''} ${i >= aliveNow ? 'is-fallen' : ''}" style="--minion-i:${i}"><i class="boss-minion-face">${face}</i><i class="boss-minion-stars">💫</i></span>`).join('')}
              </div>
              <div class="boss-avatar boss-sprite-wrap ${inMinionStage && status !== 'defeat' ? 'is-waiting' : ''} ${status === 'victory' ? 'is-defeated' : status === 'defeat' ? 'is-gloating' : status === 'running' ? 'is-alive' : ''}">
                <img src="${b.sprite}" alt="${esc(b.name)} 보스 몬스터" class="boss-sprite-img">
                <span class="boss-wounds" aria-hidden="true"><i></i><i></i><i></i></span>
                <span class="boss-sweat" aria-hidden="true">💦</span>
                ${status === 'victory' ? '<span class="boss-ko-stamp">K.O!!</span>' : status === 'defeat' ? '<span class="boss-win-stamp">😈 보스 승리!</span>' : ''}
              </div>
              ${status === 'victory' ? `
                <div class="boss-result-banner is-win">
                  <h3>🏆 ${esc(b.name)} 격파 대성공!!</h3>
                  <p>${raidMode === 'power'
                    ? `유효 강타 <b>${totalHits}회</b> (막힘 ${blockedHits}회) · 총 데미지 <b>${totalDamage.toLocaleString()}</b>${bestShot.power > 0 ? ` · 👑 최강 일격 <b>${esc(bestShot.actor)} (${bestShot.power})</b>` : ''}`
                    : `총 <b>${totalHits}회</b> 협동 발차기 · 총 데미지 <b>${totalDamage.toLocaleString()}</b>${topTeam ? ` · 최다 기여 <b>${esc(topTeam.name)}</b>` : ''}`}</p>
                </div>
              ` : status === 'defeat' ? `
                <div class="boss-result-banner is-lose">
                  <h3>😈 ${esc(b.name)}의 승리! ${inMinionStage ? `부하 HP ${stageHp().toLocaleString()} · 남은 부하 ${aliveNow}명` : `보스 HP ${hp.toLocaleString()} 남음`}</h3>
                  <p>발차기 <b>${totalHits}회</b> · 총 데미지 <b>${totalDamage.toLocaleString()}</b>${raidMode === 'power' ? ` · 튕겨냄 ${blockedHits}회` : ''} · 다시 한 번 힘을 합쳐 격파해 보자!</p>
                </div>
              ` : `<p class="boss-desc">${inMinionStage ? `👾 ${esc(b.name)}의 부하 ${MINION_COUNT}명을 먼저 쓰러뜨리면 보스가 등장해요!` : raidMode === 'power' ? `약한 발차기는 튕겨낸다! 파워 ${minPower} 이상 강타로 보스의 방어막을 깨뜨려라!` : esc(b.desc)}</p>`}
            </div>

            <div class="boss-bottom-row">
              <div class="boss-feed" data-boss-feed>
                ${feed.length
                  ? feed.map(f => `<span class="boss-feed-item ${f.superCrit ? 'is-super' : f.crit ? 'is-crit' : f.blocked ? 'is-blocked' : ''}">${esc(f.text)}</span>`).join('')
                  : `<span class="boss-feed-empty">${raidMode === 'power' ? `파워 ${minPower} 이상 강타로 보스 방어막을 뚫어 보세요!` : '발차기를 차면 실시간 데미지가 여기에 떠요!'}</span>`}
              </div>

              <div class="boss-actions">
                <button type="button" class="boss-btn is-primary" data-boss-start>${status === 'running' || status === 'preparing' ? '일시정지' : status === 'victory' || status === 'defeat' ? '다시 도전!' : '⚔️ 보스전 시작!'}</button>
                <button type="button" class="boss-btn is-hit-btn" data-boss-manual ${status !== 'running' ? 'disabled' : ''}>${raidMode === 'power' ? '⚡ 수동 파워 킥' : '💥 수동 타격 (+150)'}</button>
                <button type="button" class="boss-btn" data-boss-reset>초기화</button>
              </div>
            </div>
          </div>

          <div class="boss-roster-panel">
            <div class="boss-mode-bar">
              <span>전투 방식</span>
              <button type="button" class="boss-mode-chip ${raidMode === 'normal' ? 'is-on' : ''}" data-boss-mode="normal" ${locked ? 'disabled' : ''}>⚔️ 일반 모드 (연타 협동)</button>
              <button type="button" class="boss-mode-chip ${raidMode === 'power' ? 'is-on' : ''}" data-boss-mode="power" ${locked ? 'disabled' : ''}>⚡ 파워 모드 (강타 방어막)</button>
              ${raidMode === 'power' ? `
                <div class="boss-power-presets">
                  <span>방어막 컷라인</span>
                  ${[100, 150, 180, 220, 260].map(v => `<button type="button" class="boss-mode-chip ${minPower === v ? 'is-on' : ''}" data-boss-minpower="${v}" ${locked ? 'disabled' : ''}>${v}+</button>`).join('')}
                </div>
              ` : ''}
            </div>

            <div class="boss-roster-grid">
              ${BOSSES.map((item, i) => `
                <button type="button" class="boss-choice ${i === bossIdx ? 'is-selected' : ''}" data-boss-pick="${i}" ${locked ? 'disabled' : ''}>
                  <img src="${item.sprite}" alt="${esc(item.name)}" class="boss-choice-thumb" width="76" height="76" style="--boss-accent:${item.accent}">
                  <strong>${esc(item.name)}</strong>
                  <small>${item.tier} · HP ${item.hp.toLocaleString()} · ${item.sec}초</small>
                </button>
              `).join('')}
            </div>

            <form class="boss-tune-row" data-boss-tune>
              <label>보스 체력(HP) <input type="number" name="hp" min="500" max="99999" step="500" value="${maxHp}" ${locked ? 'disabled' : ''}></label>
              <label>제한 시간(초) <input type="number" name="sec" min="10" max="300" step="5" value="${durationSec}" ${locked ? 'disabled' : ''}></label>
              ${raidMode === 'power' ? `<label>최소 파워 <input type="number" name="minPower" min="50" max="450" step="10" value="${minPower}" ${locked ? 'disabled' : ''}></label>` : ''}
              <button type="submit" class="boss-btn" ${locked ? 'disabled' : ''}>적용</button>
            </form>
          </div>
        </section>
      `;

      host.querySelector('[data-boss-start]')?.addEventListener('click', () => {
        if (status === 'running' || status === 'preparing') pauseBattle();
        else startBattle();
      });
      host.querySelector('[data-boss-manual]')?.addEventListener('click', () => {
        if (status !== 'running') return;
        if (raidMode === 'power') {
          const simPower = 110 + Math.floor(Math.random() * 290);
          handlePowerKick(simPower, '도장 파워킥', 0);
        } else {
          applyDamage(150 + Math.floor(Math.random() * 60), '도장 협동킥', 0);
        }
      });
      host.querySelector('[data-boss-reset]')?.addEventListener('click', () => resetBattle(true));
      host.querySelector('[data-boss-qr]')?.addEventListener('click', () => { showQr = !showQr; render(); });
      host.querySelector('[data-boss-reconnect]')?.addEventListener('click', () => ctx.reconnectKickPhones?.());
      host.querySelectorAll('[data-boss-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (locked) return;
          raidMode = btn.dataset.bossMode === 'power' ? 'power' : 'normal';
          resetBattle(true);
        });
      });
      host.querySelectorAll('[data-boss-minpower]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (locked) return;
          minPower = Math.max(50, Math.min(450, Number(btn.dataset.bossMinpower) || 180));
          resetBattle(true);
        });
      });
      host.querySelectorAll('[data-boss-pick]').forEach(btn => {
        btn.addEventListener('click', () => selectBoss(Number(btn.dataset.bossPick)));
      });
      host.querySelector('[data-boss-tune]')?.addEventListener('submit', e => {
        e.preventDefault();
        if (locked) return;
        const fd = new FormData(e.currentTarget);
        maxHp = Math.max(500, Math.min(99999, Math.round(Number(fd.get('hp')) || maxHp)));
        durationSec = Math.max(10, Math.min(300, Math.round(Number(fd.get('sec')) || durationSec)));
        if (raidMode === 'power') {
          minPower = Math.max(50, Math.min(450, Math.round(Number(fd.get('minPower')) || minPower)));
        }
        resetBattle(true);
      });
    }

    const instance = {
      isConnected() { return Boolean(!disposed && host.isConnected); },
      onKick(person) {
        if (disposed || !host.isConnected || status !== 'running' || !person) return;
        const actor = person.name || `${person.team}팀`;
        const power = Number(person.power) || 0;
        if (raidMode === 'power') {
          handlePowerKick(power, actor, person.team);
        } else {
          const dmg = Math.max(40, Math.round((power || 180) * 0.65));
          applyDamage(dmg, actor, person.team, { power });
        }
      },
      onPeopleChange() {
        if (disposed) return;
        const el = host.querySelector('[data-boss-conn]');
        if (el) el.textContent = `연결 ${getConnectedCount()} / 18팀`;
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

  window.DojangBossRaid = {
    mount,
    onKick(person) { activeInstance?.onKick(person); },
    onPeopleChange() { activeInstance?.onPeopleChange(); },
    isActive() { return Boolean(activeInstance && activeInstance.isConnected()); }
  };
})();
