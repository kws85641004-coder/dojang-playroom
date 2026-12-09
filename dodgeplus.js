/* 증강 피구: 경기 준비 → 팀별 능력 PICK → 라운드 경기. 음성 안내 없이 시각 정보와 짧은 효과음으로 진행합니다. */
const dodgeModeRules = {
  team: '두 팀은 자기 구역 안에서 경기해요. 맞은 사람은 아웃되어 상대 팀 뒤쪽 구역에서 경기를 이어가요. 제한 시간이 끝나면 아웃된 사람이 더 적은 팀이 이겨요.',
  individual: '팀이나 고정 구역 없이 진행해요. 공이 없을 때는 안전하게 움직이고, 공을 잡으면 그 자리에서 멈춰요. 사범님이 정한 안전 거리를 두고 부드럽게 던져요.'
};
let dodgeMode = 'team';
try { if (localStorage.getItem('dodge-mode') === 'individual') dodgeMode = 'individual'; } catch (_) {}
const DODGE_SETTINGS_KEY = 'dojang-dodge-match-v1';
const dodgeSettings = { roundsPerSet: 3, sets: 3, duration: 120, sound: true };
try {
  const saved = JSON.parse(localStorage.getItem(DODGE_SETTINGS_KEY) || '{}');
  if ([1,3,5].includes(Number(saved.roundsPerSet))) dodgeSettings.roundsPerSet = Number(saved.roundsPerSet);
  if ([1,3,5].includes(Number(saved.sets))) dodgeSettings.sets = Number(saved.sets);
  if ([60,90,120,180].includes(Number(saved.duration))) dodgeSettings.duration = Number(saved.duration);
  if (typeof saved.sound === 'boolean') dodgeSettings.sound = saved.sound;
} catch (_) {}
function saveDodgeSettings() {
  try { localStorage.setItem(DODGE_SETTINGS_KEY, JSON.stringify(dodgeSettings)); } catch (_) {}
}
function dodgeSound(kind) { if (dodgeSettings.sound) window.playGameSound?.(kind); }
const dodgeTimer = { duration: dodgeSettings.duration, left: dodgeSettings.duration, running: false, preparing: false, cancelPreparation: null, handle: null, deadline: 0 };
let dodgeOuts = [0, 0];
let dodgeStage = 'setup';
let dodgeSession = null;
let unmountDodgePack = null;
let disposeDodgeEditor = null;

function clearDodgeWidget() {
  if (unmountDodgePack) { unmountDodgePack(); unmountDodgePack = null; }
  if (disposeDodgeEditor) { const dispose = disposeDodgeEditor; disposeDodgeEditor = null; dispose(); }
}
function leaveDodgeScreen() {
  clearDodgeWidget();
  pauseDodgeClock(true);
}
function pauseDodgeClock(quiet = false) {
  if (dodgeTimer.running && dodgeTimer.deadline) {
    dodgeTimer.left = Math.max(0, Math.ceil((dodgeTimer.deadline - Date.now()) / 1000));
  }
  const active = dodgeTimer.running || dodgeTimer.preparing;
  dodgeTimer.cancelPreparation?.();
  dodgeTimer.cancelPreparation = null;
  dodgeTimer.preparing = false;
  clearInterval(dodgeTimer.handle);
  dodgeTimer.handle = null;
  dodgeTimer.running = false;
  dodgeTimer.deadline = 0;
  const node = document.querySelector('#dodgeClock');
  if (node) node.textContent = fmt(dodgeTimer.left);
  const button = document.querySelector('#dodgeStart');
  if (button) button.textContent = dodgeTimer.left === 0 ? '다시 시작' : dodgeTimer.left < dodgeTimer.duration ? '계속하기' : '경기 시작';
  if (active && !quiet) window.clockAudio?.stop?.();
}
window.pauseDodgeClock = pauseDodgeClock;
window.cleanupDodgeClock = () => {
  if ((dodgeTimer.running || dodgeTimer.preparing) && (state.view !== 'dodge' || !document.querySelector('#dodgeClock')?.isConnected)) pauseDodgeClock(true);
};

function setDodgeStage(stage) {
  clearDodgeWidget();
  pauseDodgeClock(true);
  dodgeStage = stage;
  window.drawDodge();
}
function startDodgeDraft() {
  dodgeSession = {
    mode: dodgeMode,
    roundsPerSet: dodgeSettings.roundsPerSet,
    sets: dodgeSettings.sets,
    round: 1,
    set: 1,
    roundWins: [0, 0],
    setWins: [0, 0],
    powers: [],
    pending: false,
    message: ''
  };
  dodgeOuts = [0, 0];
  setDodgeStage('draft');
}
function openDodgeEditor() { setDodgeStage('editor'); }
function wireDodgeEditor(container) {
  if (!window.DodgeEditor || !window.DodgePowerStore) {
    container.textContent = '능력 편집기를 불러오지 못했어요. 화면을 새로고침해 주세요.';
    return;
  }
  disposeDodgeEditor = window.DodgeEditor.mount(container, {
    cards: window.DodgePowerStore.list(),
    onSave: cards => {
      window.DodgePowerStore.save(cards);
      dodgeSound('choose');
      toast('능력 목록을 저장했어요.');
      setDodgeStage('setup');
    },
    onReset: () => {
      window.DodgePowerStore.reset();
      toast('사진의 기본 능력 26개로 복원했어요.');
      setDodgeStage('setup');
    },
    onCancel: () => setDodgeStage('setup')
  });
}
function finishDodgeDraft(powers) {
  if (!dodgeSession) return;
  dodgeSession.powers = powers;
  dodgeTimer.duration = dodgeSettings.duration;
  dodgeTimer.left = dodgeSettings.duration;
  dodgeOuts = [0, 0];
  dodgeSound('start');
  setDodgeStage('match');
}
function updateDodgeTimer() {
  const clock = document.querySelector('#dodgeClock');
  if (clock) clock.textContent = fmt(dodgeTimer.left);
  const button = document.querySelector('#dodgeStart');
  if (button) button.textContent = dodgeTimer.preparing ? '준비 취소' : dodgeTimer.running ? '일시정지' : dodgeTimer.left < dodgeTimer.duration ? '계속하기' : '경기 시작';
}
function wireDodgeClock(root) {
  const node = root.querySelector('#dodgeClock');
  const start = root.querySelector('#dodgeStart');
  const reset = root.querySelector('#dodgeReset');
  const feedback = root.querySelector('#dodgeTimerFeedback');
  if (!node || !start) return;
  node.textContent = fmt(dodgeTimer.left);
  start.onclick = () => {
    if (dodgeTimer.running || dodgeTimer.preparing) { pauseDodgeClock(); return; }
    if (dodgeTimer.left <= 0) dodgeTimer.left = dodgeTimer.duration;
    dodgeTimer.preparing = true;
    updateDodgeTimer();
    const onStart = () => {
      if (state.view !== 'dodge' || !node.isConnected) { pauseDodgeClock(true); return; }
      dodgeTimer.preparing = false; dodgeTimer.cancelPreparation = null;
      dodgeTimer.running = true;
      dodgeTimer.deadline = Date.now() + dodgeTimer.left * 1000;
      updateDodgeTimer();
      clearInterval(dodgeTimer.handle);
      dodgeTimer.handle = setInterval(() => {
        if (state.view !== 'dodge' || !node.isConnected) { pauseDodgeClock(true); return; }
        const next = Math.max(0, Math.ceil((dodgeTimer.deadline - Date.now()) / 1000));
        if (next === dodgeTimer.left) return;
        dodgeTimer.left = next;
        node.textContent = fmt(next);
        if (next <= 0) {
          pauseDodgeClock(true);
          window.clockAudio?.end?.('경기 시간 종료!');
          if (feedback) feedback.textContent = '시간이 끝났어요. 아웃 수를 확인하고 라운드를 마무리해 주세요.';
          toast('경기 시간 종료');
        }
      }, 120);
    };
    const cancel = window.prepareClassClock?.(dodgeTimer.left, { onStart });
    if (dodgeTimer.preparing) dodgeTimer.cancelPreparation = cancel;
    else onStart();
  };
  root.querySelectorAll('[data-match-time]').forEach(button => button.onclick = () => {
    pauseDodgeClock(true);
    dodgeTimer.duration = Number(button.dataset.matchTime);
    dodgeTimer.left = dodgeTimer.duration;
    root.querySelectorAll('[data-match-time]').forEach(item => item.classList.toggle('selected', item === button));
    if (feedback) feedback.textContent = '경기 시간을 ' + formatDodgeDuration(dodgeTimer.duration) + '으로 설정했어요.';
    updateDodgeTimer();
  });
  if (reset) reset.onclick = () => {
    pauseDodgeClock(true);
    dodgeTimer.left = dodgeTimer.duration;
    if (feedback) feedback.textContent = '타이머를 초기화했어요.';
    updateDodgeTimer();
    dodgeSound('tap');
  };
}
function formatDodgeDuration(seconds) { return seconds % 60 === 0 ? (seconds / 60) + '분' : seconds + '초'; }
function finishDodgeRound() {
  if (!dodgeSession || dodgeSession.pending) return;
  pauseDodgeClock(true);
  if (dodgeSession.mode === 'team') {
    const winner = dodgeOuts[0] === dodgeOuts[1] ? -1 : dodgeOuts[0] < dodgeOuts[1] ? 0 : 1;
    if (winner >= 0) dodgeSession.roundWins[winner]++;
    dodgeSession.message = winner < 0 ? '라운드 무승부! 두 팀 모두 잘했어요.' : `${winner === 0 ? '파랑' : '초록'} 팀 라운드 승리! 아웃된 사람이 더 적어요.`;
  } else {
    dodgeSession.message = '라운드가 끝났어요. 사범님이 개인전 결과를 정해 주세요.';
  }
  dodgeSession.pending = true;
  dodgeSound('choose');
  window.drawDodge();
}
function advanceDodgeRound() {
  if (!dodgeSession || !dodgeSession.pending) return;
  dodgeSession.pending = false;
  dodgeSession.message = '';
  if (dodgeSession.round < dodgeSession.roundsPerSet) {
    dodgeSession.round++;
  } else {
    if (dodgeSession.mode === 'team' && dodgeSession.roundWins[0] !== dodgeSession.roundWins[1]) {
      dodgeSession.setWins[dodgeSession.roundWins[0] > dodgeSession.roundWins[1] ? 0 : 1]++;
    }
    if (dodgeSession.set >= dodgeSession.sets) { setDodgeStage('result'); return; }
    dodgeSession.set++;
    dodgeSession.round = 1;
    dodgeSession.roundWins = [0, 0];
  }
  dodgeOuts = [0, 0];
  dodgeTimer.left = dodgeTimer.duration;
  window.drawDodge();
}
function declareInstantWin(index) {
  if (!dodgeSession) return;
  const team = index === 0 ? 'blue' : 'green';
  if (!dodgeSession.powers.some(item => item.team === team && item.power && item.power.instantWin)) return;
  dodgeSession.winner = index;
  dodgeSession.message = `${index === 0 ? '파랑' : '초록'} 팀이 능력 조건을 달성했어요!`;
  dodgeSound('packLock');
  setDodgeStage('result');
}

window.drawDodge = function () {
  const root = $('#activityRoot');
  if (!root) { showView('dodge'); return; }
  clearDodgeWidget();
  state.view = 'dodge';
  root.innerHTML = '';

  if (dodgeStage === 'editor') {
    root.innerHTML = `<div class="dp-room" data-suppress-game-speech="true" data-sfx-off="${!dodgeSettings.sound}"><header class="dp-title-row"><div><span class="dp-eyeline"><i></i> POWER LAB <em>/</em> EDIT</span><h1 class="activity-title">능력 편집기</h1></div><button type="button" class="dp-secondary" data-editor-back>경기 준비로</button></header><div id="dodgeEditorMount"></div></div>`;
    root.querySelector('[data-editor-back]').onclick = () => setDodgeStage('setup');
    wireDodgeEditor(root.querySelector('#dodgeEditorMount'));
    return;
  }

  if (dodgeStage === 'setup') {
    const active = window.DodgePowerStore?.list().filter(item => item.enabled !== false).length || 0;
    root.innerHTML = `<div class="dp-room" data-suppress-game-speech="true" data-sfx-off="${!dodgeSettings.sound}">
      <header class="dp-title-row"><div><span class="dp-eyeline"><i></i> STAGE 05 <em>/</em> FRIDAY</span><h1 class="activity-title">증강 피구</h1></div><div class="dp-ready-status"><span class="dp-status-dot"></span> 경기 준비</div></header>
      <p class="dp-safe"><b>안전 약속</b> 친구를 밀지 않기 · 얼굴을 향해 던지지 않기 · 공을 꼬집지 않기 · 사범님 신호에 맞춰 시작해요</p>
      <section class="dp-setup-panel" aria-labelledby="dodgeReadyTitle">
        <div class="dp-setup-heading"><div><span class="dp-eyeline">MATCH SETUP</span><h2 id="dodgeReadyTitle">경기 준비</h2><p>팀과 라운드를 정하고 능력을 골라 경기를 시작해요.</p></div><button type="button" class="dp-secondary" id="openDodgeEditor">능력 편집 <span aria-hidden="true">⚙</span></button></div>
        <div class="dp-config-grid">
          <fieldset class="dp-config-group"><legend>경기 방식</legend><div class="dp-choice-row">${[['team','팀 대항전'],['individual','개인전']].map(([id,label]) => `<button type="button" class="dp-choice ${dodgeMode===id?'selected':''}" data-setup-mode="${id}" aria-pressed="${dodgeMode===id}">${label}</button>`).join('')}</div></fieldset>
          <fieldset class="dp-config-group"><legend>한 세트 라운드 수</legend><div class="dp-choice-row">${[1,3,5].map(value => `<button type="button" class="dp-choice ${dodgeSettings.roundsPerSet===value?'selected':''}" data-rounds="${value}" aria-pressed="${dodgeSettings.roundsPerSet===value}">${value} 라운드</button>`).join('')}</div></fieldset>
          <fieldset class="dp-config-group"><legend>세트 수</legend><div class="dp-choice-row">${[1,3,5].map(value => `<button type="button" class="dp-choice ${dodgeSettings.sets===value?'selected':''}" data-sets="${value}" aria-pressed="${dodgeSettings.sets===value}">${value} 세트</button>`).join('')}</div></fieldset>
          <fieldset class="dp-config-group"><legend>라운드 시간</legend><div class="dp-choice-row">${[60,90,120,180].map(value => `<button type="button" class="dp-choice ${dodgeSettings.duration===value?'selected':''}" data-ready-time="${value}" aria-pressed="${dodgeSettings.duration===value}">${formatDodgeDuration(value)}</button>`).join('')}</div></fieldset>
          <section class="dp-audio-card"><div><span class="dp-audio-icon" aria-hidden="true">♫</span><div><b>게임 효과음</b><small>카드 선택·시작·라운드 종료음</small></div></div><button type="button" id="dodgeSoundToggle" class="dp-sound-switch ${dodgeSettings.sound?'is-on':''}" aria-pressed="${dodgeSettings.sound}" aria-label="게임 효과음 ${dodgeSettings.sound?'켜짐':'꺼짐'}">${dodgeSettings.sound?'켜짐':'꺼짐'}</button><p>음성 안내는 사용하지 않아요. 화면과 짧은 효과음으로 진행합니다.</p></section>
        </div>
        <footer class="dp-ready-footer"><div class="dp-ready-summary"><b>이번 경기</b><span>${dodgeMode==='team'?'팀 대항전':'개인전'} · ${dodgeSettings.sets}세트 · 세트당 ${dodgeSettings.roundsPerSet}라운드 · 능력 ${active}개 사용 중</span></div><button type="button" id="startDodgeDraft" class="dp-start-match" ${active<3?'disabled':''}>능력 고르기 <span aria-hidden="true">→</span></button></footer>
        ${active<3?'<p class="dp-inline-warning" role="status">카드팩을 열려면 능력 3개 이상을 켜 주세요.</p>':''}
      </section>
      <details class="dp-rules"><summary>경기 규칙 확인</summary><p>${dodgeModeRules[dodgeMode]}</p><p>능력은 사범님이 정한 때에 안전하게 사용해요. 능력 카드가 있어도 안전 약속과 평소 아웃 규칙이 먼저예요.</p></details>
    </div>`;
    root.querySelectorAll('[data-setup-mode]').forEach(button => button.onclick = () => {
      dodgeMode = button.dataset.setupMode;
      try { localStorage.setItem('dodge-mode', dodgeMode); } catch (_) {}
      saveDodgeSettings(); window.drawDodge();
    });
    root.querySelectorAll('[data-rounds]').forEach(button => button.onclick = () => { dodgeSettings.roundsPerSet = Number(button.dataset.rounds); saveDodgeSettings(); window.drawDodge(); });
    root.querySelectorAll('[data-sets]').forEach(button => button.onclick = () => { dodgeSettings.sets = Number(button.dataset.sets); saveDodgeSettings(); window.drawDodge(); });
    root.querySelectorAll('[data-ready-time]').forEach(button => button.onclick = () => { dodgeSettings.duration = Number(button.dataset.readyTime); saveDodgeSettings(); window.drawDodge(); });
    root.querySelector('#dodgeSoundToggle').onclick = () => { dodgeSettings.sound = !dodgeSettings.sound; saveDodgeSettings(); window.drawDodge(); if (dodgeSettings.sound) dodgeSound('tap'); };
    root.querySelector('#openDodgeEditor').onclick = openDodgeEditor;
    root.querySelector('#startDodgeDraft').onclick = startDodgeDraft;
    return;
  }

  if (dodgeStage === 'draft') {
    root.innerHTML = `<div class="dp-room" data-suppress-game-speech="true" data-sfx-off="${!dodgeSettings.sound}"><header class="dp-title-row"><div><span class="dp-eyeline"><i></i> STAGE 05 <em>/</em> ABILITY PICK</span><h1 class="activity-title">능력 선택</h1></div></header><p class="dp-safe"><b>안전 약속</b> 카드를 고른 뒤 사범님 신호를 기다려요. 선택한 능력은 안전 규칙을 바꾸지 않아요.</p><div id="dodgePack"></div></div>`;
    unmountDodgePack = window.DodgePack.mount(root.querySelector('#dodgePack'), {
      mode: dodgeMode,
      cards: window.DodgePowerStore.list(),
      sound: dodgeSound,
      onCancel: () => setDodgeStage('setup'),
      onComplete: finishDodgeDraft
    });
    return;
  }

  if (dodgeStage === 'result') {
    const winner = dodgeSession?.winner;
    const teamResult = dodgeSession?.mode === 'team'
      ? winner === 0 || winner === 1 ? `${winner === 0 ? '파랑' : '초록'} 팀 승리!` : dodgeSession?.setWins?.[0] === dodgeSession?.setWins?.[1] ? '무승부!' : `${dodgeSession?.setWins?.[0] > dodgeSession?.setWins?.[1] ? '파랑' : '초록'} 팀 승리!`
      : '멋진 경기였어요!';
    root.innerHTML = `<div class="dp-room" data-suppress-game-speech="true" data-sfx-off="${!dodgeSettings.sound}"><header class="dp-title-row"><div><span class="dp-eyeline"><i></i> MATCH RESULT <em>/</em> STAGE 05</span><h1 class="activity-title">경기 결과</h1></div></header><section class="dp-result-panel"><div class="dp-result-mark" aria-hidden="true">✦</div><h2>${teamResult}</h2><p>${escapeHtml(dodgeSession?.message || '모두 수고했어요!')}</p><div class="dp-result-score">${dodgeSession?.mode==='team'?`<span>파랑 팀 <b>${dodgeSession?.setWins?.[0]||0}</b></span><i>:</i><span>초록 팀 <b>${dodgeSession?.setWins?.[1]||0}</b></span>`:'안전하고 즐거운 경기 완료'}</div><button type="button" class="dp-start-match" id="dodgeAgain">다시 경기 준비</button></section></div>`;
    root.querySelector('#dodgeAgain').onclick = () => { dodgeSession = null; dodgeOuts=[0,0]; dodgeTimer.left=dodgeSettings.duration; setDodgeStage('setup'); };
    return;
  }

  if (!dodgeSession) { dodgeStage = 'setup'; window.drawDodge(); return; }
  const powerMarkup = (dodgeSession.powers || []).map(item => {
    const power = item.power || {};
    const tier = window.DodgeDeck.tierInfo(power.tier);
    return `<article class="dp-equipped dp-power-${tier.className}"><small>${escapeHtml(item.teamName || item.team)} 능력 · ${tier.icon} ${tier.label}</small><b>${escapeHtml(power.name || '')}</b><p>${escapeHtml(power.desc || power.description || '')}</p>${power.instantWin?'<strong class="dp-instant-tag">즉시 승리 조건</strong>':''}</article>`;
  }).join('');
  const isTeam = dodgeSession.mode === 'team';
  const winButtons = isTeam ? (dodgeSession.powers || []).filter(item => item.power?.instantWin && (item.team === 'blue' || item.team === 'green')).map(item => {
    const index = item.team === 'blue' ? 0 : 1;
    return `<button type="button" class="dp-instant-win" data-instant-win="${index}">사범님 확인 · ${item.teamName} 즉시 승리 조건 달성</button>`;
  }).join('') : '';
  root.innerHTML = `<div class="dp-room" data-suppress-game-speech="true" data-sfx-off="${!dodgeSettings.sound}">
    <header class="dp-title-row"><div><span class="dp-eyeline"><i></i> STAGE 05 <em>/</em> MATCH</span><h1 class="activity-title">능력 피구 경기</h1></div><button type="button" class="dp-secondary" id="leaveDodgeMatch">경기 준비로</button></header>
    <div class="dp-match-progress"><div><small>현재 세트</small><b>${dodgeSession.set} <i>/ ${dodgeSession.sets}</i></b></div><div><small>현재 라운드</small><b>${dodgeSession.round} <i>/ ${dodgeSession.roundsPerSet}</i></b></div>${isTeam?`<div><small>라운드 점수</small><b>${dodgeSession.roundWins[0]} <i>:</i> ${dodgeSession.roundWins[1]}</b></div><div><small>세트 점수</small><b>${dodgeSession.setWins[0]} <i>:</i> ${dodgeSession.setWins[1]}</b></div>`:''}</div>
    <div class="dp-active-powers">${powerMarkup}</div>
    <section class="dp-match-board"><div class="dp-score-row">${isTeam?['파랑 팀','초록 팀'].map((name,index)=>`<article class="dp-score-team dp-turn-${index===0?'blue':'green'}"><small>${name} 아웃</small><strong id="out${index}">${dodgeOuts[index]}</strong><div><button type="button" data-out="${index}" data-delta="-1" aria-label="${name} 아웃 감소">−</button><button type="button" data-out="${index}" data-delta="1" aria-label="${name} 아웃 추가">+</button></div></article>`).join(''):`<article class="dp-score-team dp-solo-team"><small>개인전 진행</small><strong>GO!</strong><p>아웃 판정은 사범님이 확인해 주세요.</p></article>`}</div>
      <section class="dodge-timer-panel"><div class="dodge-timer-top"><div><b>라운드 타이머</b><small>화면과 효과음으로만 알려줘요.</small></div><strong id="dodgeClock">${fmt(dodgeTimer.left)}</strong></div><div class="dodge-time-choices">${[60,90,120,180].map(seconds=>`<button type="button" data-match-time="${seconds}" class="${dodgeTimer.duration===seconds?'selected':''}">${formatDodgeDuration(seconds)}</button>`).join('')}</div><div class="dodge-timer-actions"><button type="button" id="dodgeStart" class="primary">${dodgeTimer.running?'일시정지':'경기 시작'}</button><button type="button" id="dodgeReset">타이머 초기화</button></div><p class="dp-timer-feedback" id="dodgeTimerFeedback" role="status" aria-live="polite">사범님 시작 신호에 맞춰 타이머를 눌러 주세요.</p></section>
      <div class="dp-round-actions">${winButtons}<button type="button" id="endDodgeRound" class="dp-end-round" ${dodgeSession.pending?'disabled':''}>라운드 마무리</button>${dodgeSession.pending?`<p class="dp-round-result" role="status">${escapeHtml(dodgeSession.message)}</p><button type="button" id="nextDodgeRound" class="dp-start-match">${dodgeSession.set===dodgeSession.sets&&dodgeSession.round===dodgeSession.roundsPerSet?'경기 결과 보기':'다음 라운드'}</button>`:''}</div>
    </section>
    <details class="dp-rules"><summary>경기 규칙 확인</summary><p>${dodgeModeRules[dodgeSession.mode]}</p><p>능력은 해당 팀이 선택한 카드 설명대로 사범님 확인 후 사용해요. 안전 규칙과 아웃 판정은 그대로입니다.</p></details>
  </div>`;
  wireDodgeClock(root);
  root.querySelectorAll('[data-out]').forEach(button => button.onclick = () => {
    const index = Number(button.dataset.out);
    dodgeOuts[index] = Math.max(0, dodgeOuts[index] + Number(button.dataset.delta));
    root.querySelector('#out' + index).textContent = String(dodgeOuts[index]);
    dodgeSound('tap');
  });
  root.querySelector('#endDodgeRound').onclick = finishDodgeRound;
  root.querySelector('#nextDodgeRound')?.addEventListener('click', advanceDodgeRound);
  root.querySelectorAll('[data-instant-win]').forEach(button => button.onclick = () => declareInstantWin(Number(button.dataset.instantWin)));
  root.querySelector('#leaveDodgeMatch').onclick = () => { dodgeSession = null; dodgeOuts=[0,0]; dodgeTimer.left=dodgeSettings.duration; setDodgeStage('setup'); };
};

function escapeHtml(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character])); }
