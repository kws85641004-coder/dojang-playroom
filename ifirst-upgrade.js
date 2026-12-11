/* iFirst Taekwondo All-in-One Upgrade Module:
 * 1) 16:10 Fixed Ratio (1280x800) / Responsive Toggle in Settings (QR phone screens excluded)
 * 2) 4-Branch Selector (초등관 / 유아관 / 점프스타 / 플러스) across Sheets-backed modules
 * 3) Friday Ability Dodgeball Card Design, SFX & Lock-in Animation
 * 4) Thursday Kick Combo Auto-Advance & Interval Control
 * 5) Thursday Kick Count Tab (Multi-kick queue, Target reps, Configurable Buzzer Interval)
 */
(() => {
  'use strict';

  const ASPECT_KEY = 'ifirst_aspect_mode_v1';
  const BRANCH_KEY = 'ifirst_branch_v1';
  const KICK_COUNT_KEY = 'ifirst_kick_count_v1';
  const BRANCHES = [
    { id: 'elementary', label: '초등관', connected: true },
    { id: 'toddler', label: '유아관', connected: false },
    { id: 'jumpstar', label: '점프스타', connected: false },
    { id: 'plus', label: '플러스', connected: false }
  ];
  const QUICK_KICKS = ['앞차기', '앞돌려차기', '돌려차기', '옆차기', '뒤차기', '내려차기', '나래차기', '후려차기'];

  /* =========================================================
     공용 오디오 유틸 (전역 음소거 및 효과음 볼륨 준수)
     ========================================================= */
  let fxCtx = null;
  function audioAllowed() {
    const btn = document.getElementById('soundToggle');
    if (btn && btn.getAttribute('aria-pressed') === 'false') return false;
    if (window.dojangAudioSettings?.enabled && !window.dojangAudioSettings.enabled()) return false;
    return true;
  }
  function fxGainScale() {
    const pct = Number(window.dojangAudioSettings?.get?.().effectVolume ?? 100);
    return Math.max(0, Math.min(2.4, (Number.isFinite(pct) ? pct : 100) / 100));
  }
  function getCtx() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!fxCtx || fxCtx.state === 'closed') fxCtx = new Ctx();
      if (fxCtx.state === 'suspended') fxCtx.resume();
      return fxCtx;
    } catch (_) { return null; }
  }
  document.addEventListener('pointerdown', getCtx, { passive: true });

  function tone(ctx, type, freqStart, freqEnd, startAt, dur, vol) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startAt);
    if (freqEnd && freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(freqEnd, startAt + dur);
    g.gain.setValueAtTime(0.0001, startAt);
    g.gain.linearRampToValueAtTime(Math.min(0.95, vol), startAt + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(startAt); osc.stop(startAt + dur + 0.02);
  }

  function playKickBuzzer(force) {
    if (!force && !audioAllowed()) return;
    const ctx = getCtx(); if (!ctx) return;
    const v = 0.45 * Math.max(0.5, fxGainScale());
    const t = ctx.currentTime + 0.005;
    tone(ctx, 'square', 1760, 1720, t, 0.13, v);
    tone(ctx, 'sawtooth', 880, 860, t, 0.13, v * 0.55);
  }

  function playStepCompleteChime() {
    if (!audioAllowed()) return;
    const ctx = getCtx(); if (!ctx) return;
    const v = 0.35 * Math.max(0.5, fxGainScale());
    const t = ctx.currentTime + 0.01;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ctx, 'triangle', f, f, t + i * 0.09, 0.24, v));
  }

  function playDodgeDealSound() {
    if (!audioAllowed()) return;
    const ctx = getCtx(); if (!ctx) return;
    const v = 0.28 * Math.max(0.5, fxGainScale());
    const t = ctx.currentTime + 0.01;
    [0, 0.1, 0.2].forEach((offset, i) => {
      tone(ctx, 'triangle', 360 + i * 110, 740 + i * 140, t + offset, 0.11, v);
    });
  }

  function playDodgePickSound(tier) {
    if (!audioAllowed()) return;
    const ctx = getCtx(); if (!ctx) return;
    const v = 0.34 * Math.max(0.5, fxGainScale());
    const t = ctx.currentTime + 0.005;
    if (tier === 'legend') {
      tone(ctx, 'sawtooth', 140, 70, t, 0.28, v * 0.85);
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(ctx, 'triangle', f, f * 1.01, t + i * 0.055, 0.32, v));
    } else if (tier === 'epic') {
      [440, 554.37, 659.25, 880].forEach((f, i) => tone(ctx, 'triangle', f, f, t + i * 0.05, 0.24, v));
    } else {
      [523.25, 659.25, 783.99].forEach((f, i) => tone(ctx, 'sine', f, f, t + i * 0.045, 0.18, v));
    }
  }

  function playDodgeConfirmSound(tier) {
    if (!audioAllowed()) return;
    const ctx = getCtx(); if (!ctx) return;
    const v = 0.42 * Math.max(0.5, fxGainScale());
    const t = ctx.currentTime + 0.01;
    tone(ctx, 'square', 160, 58, t, 0.34, v * 0.8);
    const notes = tier === 'legend' ? [523.25, 659.25, 783.99, 1046.5, 1567.98] : [440, 554.37, 659.25, 880];
    notes.forEach((f, i) => tone(ctx, 'triangle', f, f, t + 0.05 + i * 0.075, 0.45, v));
  }

  /* =========================================================
     1. 16:10 고정 비율 (1280x800) / 기기 맞춤 설정
     ========================================================= */
  const FIXED_W = 1280, FIXED_H = 800;
  function getAspectMode() {
    try { return localStorage.getItem(ASPECT_KEY) === 'responsive' ? 'responsive' : 'fixed'; }
    catch (_) { return 'fixed'; }
  }
  function setAspectMode(mode) {
    const next = mode === 'responsive' ? 'responsive' : 'fixed';
    try { localStorage.setItem(ASPECT_KEY, next); } catch (_) {}
    applyAspectMode();
    paintAspectSettings();
  }
  function isPhoneJoinRoute() {
    const p = location.pathname;
    const qs = new URLSearchParams(location.search);
    if (p === '/join' || qs.has('poomsaeJudge') || qs.has('code')) return true;
    const join = document.getElementById('joinScreen');
    return !!(join && !join.classList.contains('hidden'));
  }
  function updateViewportMeta(useFixed) {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    const desired = useFixed
      ? 'width=1280, viewport-fit=cover'
      : 'width=device-width, initial-scale=1, viewport-fit=cover';
    if (meta.getAttribute('content') !== desired) meta.setAttribute('content', desired);
  }
  function applyAspectMode() {
    const useFixed = getAspectMode() === 'fixed' && !isPhoneJoinRoute();
    const html = document.documentElement, body = document.body;
    html.classList.toggle('ifirst-fixed-1610', useFixed);
    body.classList.toggle('ifirst-fixed-1610', useFixed);
    updateViewportMeta(useFixed);
    const scaleInput = document.getElementById('textScaleInput');
    if (scaleInput) {
      scaleInput.disabled = useFixed;
      const hint = scaleInput.closest('.settings-group')?.querySelector('p');
      if (hint) {
        if (!hint.dataset.origText) hint.dataset.origText = hint.textContent;
        hint.textContent = useFixed
          ? '16:10 고정 비율 모드에서는 글씨·화면 크기가 100%로 고정됩니다. 기기 맞춤 모드에서 조절할 수 있어요.'
          : hint.dataset.origText;
      }
    }
    if (!useFixed) {
      document.documentElement.style.removeProperty('--ifirst-scale');
      return;
    }
    const vw = window.innerWidth || FIXED_W;
    const vh = window.innerHeight || FIXED_H;
    const scale = Math.max(0.2, Math.min(vw / FIXED_W, vh / FIXED_H));
    document.documentElement.style.setProperty('--ifirst-scale', String(Number(scale.toFixed(4))));
  }
  function paintAspectSettings() {
    const mode = getAspectMode();
    document.querySelectorAll('[data-ifirst-aspect]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.ifirstAspect === mode));
    });
  }
  function initAspectSettings() {
    document.addEventListener('click', e => {
      const btn = e.target?.closest?.('[data-ifirst-aspect]');
      if (!btn) return;
      setAspectMode(btn.dataset.ifirstAspect);
    });
    const refresh = () => { applyAspectMode(); setTimeout(applyAspectMode, 140); };
    window.addEventListener('resize', refresh);
    window.addEventListener('orientationchange', refresh);
    document.addEventListener('fullscreenchange', refresh);
    paintAspectSettings();
    applyAspectMode();
  }

  /* =========================================================
     2. 4개 관 선택 (초등관 · 유아관 · 점프스타 · 플러스)
     ========================================================= */
  function getBranch() {
    try {
      const saved = localStorage.getItem(BRANCH_KEY);
      return BRANCHES.some(b => b.id === saved) ? saved : 'elementary';
    } catch (_) { return 'elementary'; }
  }
  function setBranch(id) {
    if (!BRANCHES.some(b => b.id === id)) return;
    try { localStorage.setItem(BRANCH_KEY, id); } catch (_) {}
    syncBranchUI();
  }
  function branchInfo(id) { return BRANCHES.find(b => b.id === id) || BRANCHES[0]; }

  function findOperationsHost() {
    const spec = document.querySelector('#app .spec-shell');
    if (spec) return { container: spec, anchorBefore: spec.firstElementChild, label: '스펙쌓기' };
    const jump = document.querySelector('#app .jump-record-room');
    if (jump) return { container: jump, anchorBefore: jump.firstElementChild, label: '줄넘기 기록실' };
    const opsNav = document.querySelector('#app .operations-nav');
    const actRoot = document.getElementById('activityRoot');
    if (opsNav && actRoot) {
      const pressed = opsNav.querySelector('[aria-pressed="true"]');
      const txt = pressed?.textContent || '';
      if (/출석|얼굴/.test(txt)) return { container: actRoot, anchorBefore: actRoot.firstElementChild, label: txt.trim() || '출석 관리' };
    }
    return null;
  }

  function syncBranchUI() {
    const host = findOperationsHost();
    if (!host) return;
    const { container, label } = host;
    const current = branchInfo(getBranch());
    let bar = container.querySelector(':scope > .ifirst-branch-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'ifirst-branch-bar';
      bar.dataset.suppressGameSpeech = '';
      bar.innerHTML = `<div class="ifirst-branch-title"><span>관 선택</span><small>아이퍼스트 태권도</small></div><div class="ifirst-branch-buttons">${BRANCHES.map(b =>
        `<button type="button" class="ifirst-branch-btn" data-ifirst-branch="${b.id}" aria-pressed="false"><span>${b.label}</span><span class="ifirst-branch-badge ${b.connected ? '' : 'is-pending'}">${b.connected ? '연결됨' : '준비 중'}</span></button>`
      ).join('')}</div>`;
      container.prepend(bar);
    }
    bar.querySelectorAll('[data-ifirst-branch]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.ifirstBranch === current.id));
    });

    let placeholder = container.querySelector(':scope > .ifirst-branch-placeholder');
    const siblings = Array.from(container.children).filter(el => el !== bar && el !== placeholder);
    if (current.connected) {
      siblings.forEach(el => el.classList.remove('ifirst-branch-hidden'));
      placeholder?.remove();
    } else {
      siblings.forEach(el => el.classList.add('ifirst-branch-hidden'));
      if (!placeholder) {
        placeholder = document.createElement('section');
        placeholder.className = 'ifirst-branch-placeholder';
        bar.after(placeholder);
      }
      placeholder.innerHTML = `<span class="ifirst-bp-tag">아이퍼스트 태권도 · ${current.label}</span><h3>${current.label} ${label} 연결 준비 중</h3><p>현재는 <strong>초등관</strong> 구글 스프레드시트만 연결되어 있어요.<br>${current.label} 스프레드시트를 연결하면 이 화면에서 바로 명단과 기록을 관리할 수 있어요.</p><button type="button" data-ifirst-branch="elementary">초등관으로 전환하기</button>`;
    }
  }

  document.addEventListener('click', e => {
    const btn = e.target?.closest?.('[data-ifirst-branch]');
    if (!btn) return;
    setBranch(btn.dataset.ifirstBranch);
  });

  /* =========================================================
     3. 금요일 능력 피구: 카드 디자인 · 효과음 · 등장/확정 애니메이션
     ========================================================= */
  let lastDodgeSig = '';
  let bypassDodgeConfirm = false;

  function detectTier(el) {
    const raw = ((el.className || '') + ' ' + (el.dataset.tier || '') + ' ' + (el.dataset.rarity || '') + ' ' + (el.textContent || '')).toLowerCase();
    if (/전설|판\s*뒤집기|legend/.test(raw)) return 'legend';
    if (/에픽|전략|epic/.test(raw)) return 'epic';
    if (/레어|rare/.test(raw)) return 'rare';
    return 'common';
  }

  function findDodgeCards() {
    const direct = Array.from(document.querySelectorAll('#app .dodge-card, #app .dp-card, #app .ability-card, #app [data-dodge-card], #app [data-pick-index], #app [data-card-index], #app .dodge-pick-grid > button, #app .dodge-cards > button'));
    const validDirect = direct.filter(el => !el.closest('.dodge-editor, #settingsOverlay, #roomOverlay'));
    if (validDirect.length >= 2 && validDirect.length <= 4) return validDirect;

    const redrawBtn = Array.from(document.querySelectorAll('#app button')).find(b => /3가지|다시\s*뽑기/.test(b.textContent || '') && !b.closest('.dodge-editor'));
    if (!redrawBtn) return [];
    const scope = redrawBtn.closest('section, .view-panel, .activity-view, #activityRoot') || document.getElementById('app');
    const grids = Array.from(scope.querySelectorAll('div, ul, section'));
    for (const g of grids) {
      if (g.closest('.dodge-editor')) continue;
      const kids = Array.from(g.children).filter(c => (c.tagName === 'BUTTON' || c.getAttribute('role') === 'button') && (c.textContent || '').trim().length > 8);
      if (kids.length === 3) return kids;
    }
    return [];
  }

  function enhanceDodgeball() {
    const cards = findDodgeCards();
    if (!cards.length) { lastDodgeSig = ''; return; }
    const sig = cards.map(c => (c.textContent || '').trim().slice(0, 40)).join('|');
    const isFreshDeal = sig && sig !== lastDodgeSig;
    const anySelected = cards.some(c => c.getAttribute('aria-pressed') === 'true' || c.classList.contains('selected') || c.classList.contains('is-selected') || c.classList.contains('active') || c.dataset.selected === 'true');

    cards.forEach((card, idx) => {
      card.classList.add('ifirst-dc-card');
      card.dataset.ifirstTier = detectTier(card);
      card.style.setProperty('--dc-i', String(idx));
      const isSel = card.getAttribute('aria-pressed') === 'true' || card.classList.contains('selected') || card.classList.contains('is-selected') || card.classList.contains('active') || card.dataset.selected === 'true';
      card.classList.toggle('ifirst-dc-selected', isSel);
      card.classList.toggle('ifirst-dc-dimmed', anySelected && !isSel);
      if (isFreshDeal) {
        card.classList.remove('ifirst-dc-deal');
        void card.offsetWidth;
        card.classList.add('ifirst-dc-deal');
      }
    });
    if (isFreshDeal) {
      if (lastDodgeSig !== '') playDodgeDealSound();
      lastDodgeSig = sig;
    }
  }

  function showDodgeConfirmOverlay(card, onDone) {
    const app = document.getElementById('app') || document.body;
    app.querySelector('.ifirst-dc-overlay')?.remove();
    const tier = card.dataset.ifirstTier || detectTier(card);
    const lines = (card.innerText || card.textContent || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
    const title = lines.find(l => !/^(보통|레어|에픽|전설|재미|전략|판 뒤집기|선택 완료|✓)/.test(l)) || lines[0] || '능력 확정!';
    const desc = lines.filter(l => l !== title && !/^(보통|레어|에픽|전설|재미|전략|판 뒤집기|선택 완료|✓)/.test(l)).slice(0, 2).join(' · ');

    const overlay = document.createElement('div');
    overlay.className = 'ifirst-dc-overlay';
    overlay.innerHTML = `<div class="ifirst-dc-burst" data-tier="${tier}"><span class="ifirst-dc-burst-kicker">⚡ 능력 발동! ⚡</span><h2>${title.replace(/[<>&]/g, '')}</h2>${desc ? `<p>${desc.replace(/[<>&]/g, '')}</p>` : ''}<small>화면을 누르면 바로 시작해요</small></div>`;
    app.appendChild(overlay);
    playDodgeConfirmSound(tier);

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      overlay.remove();
      onDone();
    };
    overlay.addEventListener('click', finish, { once: true });
    const timer = setTimeout(finish, 1200);
  }

  document.addEventListener('click', e => {
    const card = e.target?.closest?.('.ifirst-dc-card');
    if (card) {
      playDodgePickSound(card.dataset.ifirstTier || detectTier(card));
      return;
    }
    const btn = e.target?.closest?.('#app button');
    if (!btn || btn.closest('.dodge-editor, #settingsOverlay, #roomOverlay')) return;
    const txt = (btn.textContent || '').trim();
    if (/3가지|다시\s*뽑기/.test(txt) && findDodgeCards().length) {
      lastDodgeSig = 'force-deal-' + Date.now();
      return;
    }
    if (!bypassDodgeConfirm && /피구\s*시작|능력\s*확정|이\s*능력으로/.test(txt)) {
      const selected = findDodgeCards().find(c => c.classList.contains('ifirst-dc-selected') || c.getAttribute('aria-pressed') === 'true');
      if (selected) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        showDodgeConfirmOverlay(selected, () => {
          bypassDodgeConfirm = true;
          try { btn.click(); } finally { bypassDodgeConfirm = false; }
        });
      }
    }
  }, true);

  /* =========================================================
     4. 목요일 발차기 콤보 자동 넘기기
     ========================================================= */
  const comboAuto = { enabled: false, seconds: 4, tickTimer: null, nextAt: 0 };
  function stopComboAuto() {
    clearInterval(comboAuto.tickTimer);
    comboAuto.tickTimer = null;
    comboAuto.enabled = false;
    comboAuto.nextAt = 0;
  }
  function triggerComboDraw(room) {
    const btn = room.querySelector('.sport-heading button') || Array.from(room.querySelectorAll('button')).find(b => /뽑기|새\s*콤보|다음/.test(b.textContent || '') && !b.closest('.ifirst-combo-autobar'));
    if (btn && !btn.disabled) {
      btn.click();
      window.playGameSound?.('count');
    }
  }
  function startComboAuto(room) {
    stopComboAuto();
    comboAuto.enabled = true;
    comboAuto.nextAt = Date.now() + comboAuto.seconds * 1000;
    const hasCards = room.querySelectorAll('.combo-cards article').length > 0;
    if (!hasCards) triggerComboDraw(room);
    comboAuto.tickTimer = setInterval(() => {
      if (!room.isConnected || document.hidden) { stopComboAuto(); return; }
      const now = Date.now();
      const left = Math.max(0, comboAuto.nextAt - now);
      const total = comboAuto.seconds * 1000;
      const fill = room.querySelector('.ifirst-combo-track i');
      const label = room.querySelector('.ifirst-combo-meter span');
      if (fill) fill.style.width = `${Math.min(100, Math.max(0, (1 - left / total) * 100))}%`;
      if (label) label.textContent = `다음 콤보까지 ${(left / 1000).toFixed(1)}초`;
      if (left <= 0) {
        triggerComboDraw(room);
        comboAuto.nextAt = Date.now() + total;
      }
    }, 100);
  }
  function enhanceComboRoom() {
    const room = document.querySelector('#app .combo-room');
    if (!room) { if (comboAuto.enabled) stopComboAuto(); return; }
    if (room.querySelector('.ifirst-combo-autobar')) return;
    const bar = document.createElement('div');
    bar.className = 'ifirst-combo-autobar';
    bar.dataset.suppressGameSpeech = '';
    bar.innerHTML = `<button type="button" data-kc-auto-toggle aria-pressed="${comboAuto.enabled}">${comboAuto.enabled ? '자동 넘기기: 켜짐' : '자동 넘기기: 꺼짐'}</button><label style="display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:800">간격<select data-kc-auto-sec>${[2, 3, 4, 5, 6, 8, 10].map(s => `<option value="${s}" ${s === comboAuto.seconds ? 'selected' : ''}>${s}초</option>`).join('')}</select></label><div class="ifirst-combo-meter"><span>${comboAuto.enabled ? '자동 넘기기 진행 중' : '자동 넘기기를 켜면 설정한 초마다 새 콤보가 나와요.'}</span><div class="ifirst-combo-track"><i></i></div></div>`;
    const cards = room.querySelector('.combo-cards');
    if (cards) room.insertBefore(bar, cards); else room.appendChild(bar);

    const toggleBtn = bar.querySelector('[data-kc-auto-toggle]');
    const secSel = bar.querySelector('[data-kc-auto-sec]');
    toggleBtn.addEventListener('click', () => {
      if (comboAuto.enabled) {
        stopComboAuto();
        toggleBtn.setAttribute('aria-pressed', 'false');
        toggleBtn.textContent = '자동 넘기기: 꺼짐';
        const label = bar.querySelector('.ifirst-combo-meter span');
        const fill = bar.querySelector('.ifirst-combo-track i');
        if (label) label.textContent = '자동 넘기기가 멈췄어요.';
        if (fill) fill.style.width = '0%';
      } else {
        startComboAuto(room);
        toggleBtn.setAttribute('aria-pressed', 'true');
        toggleBtn.textContent = '자동 넘기기: 켜짐';
      }
    });
    secSel.addEventListener('change', () => {
      comboAuto.seconds = Number(secSel.value) || 4;
      if (comboAuto.enabled) startComboAuto(room);
    });
  }

  /* =========================================================
     5. 목요일 「발차기 카운트」 탭 신설
     ========================================================= */
  function loadKickCountConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(KICK_COUNT_KEY) || 'null');
      if (saved && Array.isArray(saved.items) && saved.items.length) {
        return {
          intervalSec: Math.max(0.5, Math.min(10, Number(saved.intervalSec) || 2)),
          restSec: [0, 3, 5, 10].includes(Number(saved.restSec)) ? Number(saved.restSec) : 3,
          items: saved.items.map(it => ({ name: String(it.name || '앞차기').slice(0, 30), target: Math.max(1, Math.min(999, Math.round(Number(it.target) || 100))) }))
        };
      }
    } catch (_) {}
    return {
      intervalSec: 2,
      restSec: 3,
      items: [
        { name: '앞차기', target: 100 },
        { name: '앞돌려차기', target: 100 },
        { name: '뒤차기', target: 100 }
      ]
    };
  }
  function saveKickCountConfig(cfg) {
    try { localStorage.setItem(KICK_COUNT_KEY, JSON.stringify(cfg)); } catch (_) {}
  }

  const kc = {
    open: false,
    cfg: loadKickCountConfig(),
    index: 0,
    count: 0,
    status: 'idle', // idle | preparing | running | resting | paused | finished
    timer: null,
    beatTimer: null,
    cancelPrep: null,
    restLeft: 0,
    host: null
  };

  function stopKickCountTimers() {
    clearTimeout(kc.timer); kc.timer = null;
    clearTimeout(kc.beatTimer); kc.beatTimer = null;
    if (typeof kc.cancelPrep === 'function') kc.cancelPrep();
    kc.cancelPrep = null;
  }

  function closeKickCountPanel() {
    stopKickCountTimers();
    kc.open = false;
    if (kc.status === 'running' || kc.status === 'preparing' || kc.status === 'resting') kc.status = 'paused';
    kc.host?.remove();
    kc.host = null;
  }

  function paintKickCountStage() {
    const root = kc.host;
    if (!root || !root.isConnected) return;
    const item = kc.cfg.items[kc.index] || { name: '발차기를 추가해 주세요', target: 0 };
    const nextItem = kc.cfg.items[kc.index + 1];
    root.querySelector('[data-kc-order]').textContent = kc.cfg.items.length ? `${kc.index + 1} / ${kc.cfg.items.length} 종목` : '종목 없음';
    root.querySelector('[data-kc-next]').textContent = nextItem ? `다음: ${nextItem.name} (${nextItem.target}회)` : '마지막 종목';
    root.querySelector('[data-kc-name]').textContent = item.name;
    root.querySelector('[data-kc-count]').textContent = String(kc.count);
    root.querySelector('[data-kc-target]').textContent = `/ ${item.target}회`;
    const pct = item.target > 0 ? Math.min(100, (kc.count / item.target) * 100) : 0;
    root.querySelector('[data-kc-bar]').style.width = `${pct}%`;

    let phase = `삐! 신호음에 맞춰 힘차게 발차기! (${kc.cfg.intervalSec.toFixed(1)}초 간격)`;
    if (kc.status === 'preparing') phase = '준비… 곧 신호음이 울립니다!';
    else if (kc.status === 'running') phase = `신호음 진행 중 · ${kc.cfg.intervalSec.toFixed(1)}초마다 삐!`;
    else if (kc.status === 'resting') phase = `종목 완료! ${kc.restLeft}초 뒤 다음 발차기 시작`;
    else if (kc.status === 'paused') phase = '일시정지 중이에요. 계속하기를 누르면 이어서 카운트해요.';
    else if (kc.status === 'finished') phase = '🎉 모든 발차기 목표를 완료했어요!';
    root.querySelector('[data-kc-phase]').textContent = phase;

    const toggle = root.querySelector('[data-kc-toggle]');
    toggle.textContent = kc.status === 'running' || kc.status === 'resting' ? '일시정지'
      : kc.status === 'preparing' ? '준비 취소'
      : kc.status === 'paused' ? '계속하기'
      : kc.status === 'finished' ? '다시 시작' : '준비하고 시작';

    root.querySelectorAll('.ifirst-kc-item').forEach((el, i) => el.classList.toggle('is-active', i === kc.index));
  }

  function flashKickBeat() {
    const stage = kc.host?.querySelector('.ifirst-kc-stage');
    if (!stage) return;
    stage.classList.add('is-beat');
    clearTimeout(kc.beatTimer);
    kc.beatTimer = setTimeout(() => stage.classList.remove('is-beat'), 180);
  }

  function doKickBeat() {
    if (!kc.open || kc.status !== 'running') return;
    const item = kc.cfg.items[kc.index];
    if (!item) { kc.status = 'finished'; paintKickCountStage(); return; }
    kc.count += 1;
    playKickBuzzer(false);
    flashKickBeat();
    paintKickCountStage();

    if (kc.count >= item.target) {
      playStepCompleteChime();
      if (kc.index + 1 < kc.cfg.items.length) {
        if (kc.cfg.restSec > 0) {
          kc.status = 'resting';
          kc.restLeft = kc.cfg.restSec;
          paintKickCountStage();
          const restTick = () => {
            if (!kc.open || kc.status !== 'resting') return;
            kc.restLeft -= 1;
            if (kc.restLeft <= 0) {
              kc.index += 1; kc.count = 0; kc.status = 'running';
              paintKickCountStage();
              doKickBeat();
            } else {
              paintKickCountStage();
              kc.timer = setTimeout(restTick, 1000);
            }
          };
          kc.timer = setTimeout(restTick, 1000);
        } else {
          kc.index += 1; kc.count = 0;
          paintKickCountStage();
          kc.timer = setTimeout(doKickBeat, kc.cfg.intervalSec * 1000);
        }
      } else {
        kc.status = 'finished';
        window.clockAudio?.end?.('발차기 완료!');
        paintKickCountStage();
      }
      return;
    }
    kc.timer = setTimeout(doKickBeat, kc.cfg.intervalSec * 1000);
  }

  function startKickCount() {
    if (!kc.cfg.items.length) return;
    stopKickCountTimers();
    if (kc.status === 'finished') { kc.index = 0; kc.count = 0; }
    kc.status = 'preparing';
    paintKickCountStage();
    const begin = () => {
      if (!kc.open || kc.status !== 'preparing') return;
      kc.cancelPrep = null;
      kc.status = 'running';
      paintKickCountStage();
      doKickBeat();
    };
    if (typeof window.clockAudio?.prepare === 'function') {
      kc.cancelPrep = window.clockAudio.prepare(null, { gapMs: 1000, onStart: begin });
    } else {
      kc.timer = setTimeout(begin, 1000);
    }
  }

  function renderKickCountPanel(tabsBar) {
    closeKickCountPanel();
    kc.open = true;
    const parent = tabsBar.parentElement;
    Array.from(parent.children).forEach(el => {
      if (el !== tabsBar) el.classList.add('ifirst-branch-hidden');
    });

    const panel = document.createElement('section');
    panel.className = 'ifirst-kc-room';
    panel.dataset.suppressGameSpeech = '';
    kc.host = panel;

    const rebuild = () => {
      const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      panel.innerHTML = `
        <div class="ifirst-kc-stage">
          <div class="ifirst-kc-top"><span data-kc-order></span><span data-kc-next></span></div>
          <h2 class="ifirst-kc-name" data-kc-name></h2>
          <div class="ifirst-kc-counter"><strong data-kc-count>0</strong><span data-kc-target>/ 100회</span></div>
          <div class="ifirst-kc-progress"><i data-kc-bar></i></div>
          <p class="ifirst-kc-phase" data-kc-phase></p>
          <div class="ifirst-kc-actions">
            <button type="button" class="ifirst-kc-primary" data-kc-toggle>준비하고 시작</button>
            <button type="button" data-kc-plus>+1 수동</button>
            <button type="button" data-kc-skip>다음 발차기</button>
            <button type="button" data-kc-reset>처음부터</button>
          </div>
        </div>
        <div class="ifirst-kc-config">
          <div class="ifirst-kc-box">
            <h3>신호음(부저) 설정</h3>
            <div class="ifirst-kc-interval-row">
              <button type="button" data-kc-step="-0.5">−0.5초</button>
              <input type="number" data-kc-interval min="0.5" max="10" step="0.5" value="${kc.cfg.intervalSec.toFixed(1)}">
              <span>초 간격</span>
              <button type="button" data-kc-step="0.5">+0.5초</button>
            </div>
            <div class="ifirst-kc-presets">
              ${[1, 1.5, 2, 3, 4, 5].map(v => `<button type="button" data-kc-preset="${v}" aria-pressed="${kc.cfg.intervalSec === v}">${v}초</button>`).join('')}
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px">
              <label style="display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:750">종목 전환 휴식
                <select data-kc-rest>${[0, 3, 5, 10].map(s => `<option value="${s}" ${kc.cfg.restSec === s ? 'selected' : ''}>${s === 0 ? '바로 전환' : s + '초 휴식'}</option>`).join('')}</select>
              </label>
              <button type="button" data-kc-test-buzz>🔊 신호음 테스트</button>
            </div>
          </div>
          <div class="ifirst-kc-box">
            <h3>발차기 종목 추가 · 순서</h3>
            <form class="ifirst-kc-add-form" data-kc-add-form>
              <input type="text" name="kickName" maxlength="30" placeholder="발차기 이름 (예: 앞차기)" required>
              <input type="number" name="kickTarget" min="1" max="999" value="100" required>
              <button type="submit" class="primary">+ 발차기 추가</button>
            </form>
            <div class="ifirst-kc-quick-kicks">
              ${QUICK_KICKS.map(k => `<button type="button" data-kc-quick="${k}">+ ${k}</button>`).join('')}
            </div>
            <ul class="ifirst-kc-list">
              ${kc.cfg.items.map((it, idx) => `<li class="ifirst-kc-item" data-kc-idx="${idx}">
                <b>${idx + 1}. ${esc(it.name)}</b>
                <input type="number" min="1" max="999" value="${it.target}" data-kc-edit-target="${idx}" aria-label="${esc(it.name)} 목표 횟수">
                <span>회</span>
                <button type="button" data-kc-move="-1" data-kc-i="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
                <button type="button" data-kc-move="1" data-kc-i="${idx}" ${idx === kc.cfg.items.length - 1 ? 'disabled' : ''}>↓</button>
                <button type="button" data-kc-del="${idx}" ${kc.cfg.items.length <= 1 ? 'disabled' : ''}>×</button>
              </li>`).join('')}
            </ul>
          </div>
        </div>`;

      panel.querySelector('[data-kc-toggle]').onclick = () => {
        if (kc.status === 'running' || kc.status === 'resting') { stopKickCountTimers(); kc.status = 'paused'; paintKickCountStage(); }
        else if (kc.status === 'preparing') { stopKickCountTimers(); kc.status = 'idle'; paintKickCountStage(); }
        else startKickCount();
      };
      panel.querySelector('[data-kc-plus]').onclick = () => {
        const item = kc.cfg.items[kc.index]; if (!item) return;
        kc.count = Math.min(item.target, kc.count + 1);
        playKickBuzzer(false); flashKickBeat(); paintKickCountStage();
      };
      panel.querySelector('[data-kc-skip]').onclick = () => {
        if (kc.index + 1 >= kc.cfg.items.length) return;
        stopKickCountTimers(); kc.index += 1; kc.count = 0;
        if (kc.status !== 'idle') kc.status = 'paused';
        paintKickCountStage();
      };
      panel.querySelector('[data-kc-reset]').onclick = () => {
        stopKickCountTimers(); kc.index = 0; kc.count = 0; kc.status = 'idle'; paintKickCountStage();
      };
      panel.querySelector('[data-kc-test-buzz]').onclick = () => playKickBuzzer(true);

      const applyInterval = val => {
        const next = Math.max(0.5, Math.min(10, Math.round(Number(val) * 2) / 2 || 2));
        kc.cfg.intervalSec = next; saveKickCountConfig(kc.cfg); rebuild();
      };
      panel.querySelector('[data-kc-interval]').onchange = e => applyInterval(e.target.value);
      panel.querySelectorAll('[data-kc-step]').forEach(b => b.onclick = () => applyInterval(kc.cfg.intervalSec + Number(b.dataset.kcStep)));
      panel.querySelectorAll('[data-kc-preset]').forEach(b => b.onclick = () => applyInterval(b.dataset.kcPreset));
      panel.querySelector('[data-kc-rest]').onchange = e => { kc.cfg.restSec = Number(e.target.value) || 0; saveKickCountConfig(kc.cfg); };

      panel.querySelector('[data-kc-add-form]').onsubmit = e => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const name = String(fd.get('kickName') || '').trim();
        const target = Math.max(1, Math.min(999, Math.round(Number(fd.get('kickTarget')) || 100)));
        if (!name) return;
        kc.cfg.items.push({ name, target }); saveKickCountConfig(kc.cfg); rebuild();
      };
      panel.querySelectorAll('[data-kc-quick]').forEach(b => b.onclick = () => {
        const inp = panel.querySelector('[name="kickName"]');
        if (inp) { inp.value = b.dataset.kcQuick; inp.focus(); }
      });
      panel.querySelectorAll('[data-kc-edit-target]').forEach(inp => inp.onchange = e => {
        const i = Number(inp.dataset.kcEditTarget);
        kc.cfg.items[i].target = Math.max(1, Math.min(999, Math.round(Number(e.target.value) || 100)));
        saveKickCountConfig(kc.cfg); paintKickCountStage();
      });
      panel.querySelectorAll('[data-kc-move]').forEach(b => b.onclick = () => {
        const i = Number(b.dataset.kcI), d = Number(b.dataset.kcMove), j = i + d;
        if (j < 0 || j >= kc.cfg.items.length) return;
        [kc.cfg.items[i], kc.cfg.items[j]] = [kc.cfg.items[j], kc.cfg.items[i]];
        saveKickCountConfig(kc.cfg); rebuild();
      });
      panel.querySelectorAll('[data-kc-del]').forEach(b => b.onclick = () => {
        if (kc.cfg.items.length <= 1) return;
        kc.cfg.items.splice(Number(b.dataset.kcDel), 1);
        kc.index = Math.min(kc.index, kc.cfg.items.length - 1); kc.count = 0;
        saveKickCountConfig(kc.cfg); rebuild();
      });
      paintKickCountStage();
    };

    tabsBar.after(panel);
    rebuild();
  }

  function enhanceThursdayTabs() {
    const tabsBar = document.querySelector('#app .sparring-tabs');
    if (!tabsBar) { if (kc.open) closeKickCountPanel(); return; }
    if (tabsBar.querySelector('[data-ifirst-kick-count-tab]')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.ifirstKickCountTab = '1';
    btn.setAttribute('aria-pressed', 'false');
    btn.style.setProperty('--tab', '#ff9158');
    btn.textContent = '발차기 카운트';
    tabsBar.appendChild(btn);

    btn.addEventListener('click', () => {
      tabsBar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      renderKickCountPanel(tabsBar);
    });

    tabsBar.addEventListener('click', e => {
      const other = e.target?.closest?.('button');
      if (!other || other === btn) return;
      btn.setAttribute('aria-pressed', 'false');
      if (kc.open) {
        closeKickCountPanel();
        Array.from(tabsBar.parentElement.children).forEach(el => el.classList.remove('ifirst-branch-hidden'));
      }
    }, true);
  }

  /* =========================================================
     전역 감시자 및 초기화
     ========================================================= */
  let rafQueued = false;
  function runEnhancements() {
    rafQueued = false;
    applyAspectMode();
    syncBranchUI();
    enhanceDodgeball();
    enhanceComboRoom();
    enhanceThursdayTabs();
  }
  function scheduleRun() {
    if (rafQueued) return;
    rafQueued = true;
    requestAnimationFrame(runEnhancements);
  }

  function boot() {
    initAspectSettings();
    runEnhancements();
    const target = document.body;
    if (target) {
      new MutationObserver(scheduleRun).observe(target, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed', 'hidden'] });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (comboAuto.enabled) stopComboAuto();
        if (kc.status === 'running' || kc.status === 'preparing' || kc.status === 'resting') {
          stopKickCountTimers(); kc.status = 'paused'; paintKickCountStage();
        }
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
