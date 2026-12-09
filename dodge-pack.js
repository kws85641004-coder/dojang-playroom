/* 능력 PICK: 매 팀이 세 장 중 한 장을 고릅니다. 음성 안내 없이 효과음만 사용합니다. */
(() => {
  'use strict';
  const escape = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const pad = value => String(value).padStart(2, '0');

  function mount(host, options) {
    if (!host) throw new TypeError('능력 선택 화면을 표시할 곳이 필요합니다.');
    const config = options || {};
    const cards = Array.isArray(config.cards) ? config.cards.map(card => ({ ...card })) : [];
    const mode = config.mode === 'individual' ? 'individual' : 'team';
    const sound = typeof config.sound === 'function' ? config.sound : () => {};
    const onComplete = typeof config.onComplete === 'function' ? config.onComplete : () => {};
    const onCancel = typeof config.onCancel === 'function' ? config.onCancel : () => {};
    const teams = mode === 'team'
      ? [{ id: 'blue', name: '파랑 팀', color: 'blue' }, { id: 'green', name: '초록 팀', color: 'green' }]
      : [{ id: 'solo', name: '개인전', color: 'blue' }];
    let current = 0;
    let hand = [];
    let chosen = [];
    let phase = 'deal';
    let revealTimer = null;
    let disposed = false;

    const tierInfo = tier => window.DodgeDeck.tierInfo(tier);
    const selectedFor = team => chosen.find(item => item.team.id === team.id);
    const cardMarkup = (card, index) => {
      const tier = tierInfo(card.tier);
      return `<button type="button" class="dp-card dp-power-${tier.className}" data-power-choice="${index}" ${phase !== 'pick' ? 'disabled' : ''}>
        <span class="dp-card-cap"><span class="dp-tier-badge">${tier.icon} ${escape(tier.label)}</span><span class="dp-card-number">NO. ${pad(cards.findIndex(item => item.id === card.id) + 1)}</span></span>
        <span class="dp-card-art" aria-hidden="true"><span class="dp-art-orbit"></span><svg class="glyph"><use href="/stage-icons.svg#${tier.className==='strategy'?'helm':tier.className==='flip'?'arcade':'ball'}"></use></svg><i>✦</i><i>✧</i></span>
        <span class="dp-card-title">${escape(card.name)}</span>
        <span class="dp-card-description">${escape(card.desc || card.description || '능력 설명을 입력해 주세요.')}</span>
        <span class="dp-card-tags"><span>${escape(window.DodgeDeck.scopeLabel(card.scope))}</span><span>${escape(card.duration || '즉발')}</span>${card.instantWin ? '<strong>즉시 승리 조건</strong>' : ''}</span>
        <span class="dp-card-action">이 능력 선택하기</span>
      </button>`;
    };

    function paint() {
      if (disposed) return;
      const team = teams[current];
      const done = phase === 'complete';
      const waiting = phase === 'next';
      const title = done ? '능력 선택 완료!' : waiting ? '다음 팀 차례예요' : `${team.name} 능력 선택`;
      const subtitle = done ? '각 팀이 고른 능력을 확인하고 경기를 시작해요.'
        : waiting ? `${teams[current + 1]?.name || '다음 팀'}에게 기기를 건네 주세요.`
        : '세 장의 카드가 열리면 팀에서 이번 경기에 사용할 한 장을 골라요.';
      const track = teams.map((item, index) => {
        const entry = selectedFor(item);
        const status = entry ? `✓ ${escape(entry.card.name)}` : index === current && !done ? '선택 중' : '대기 중';
        return `<div class="dp-turn-chip dp-turn-${item.color}${index === current && !done && !waiting ? ' is-current' : ''}${entry ? ' is-picked' : ''}"><b>${escape(item.name)}</b><span>${status}</span></div>`;
      }).join('');
      host.innerHTML = `<section class="dp-lab" data-suppress-game-speech="true" aria-label="능력 카드 선택">
        <header class="dp-pick-header"><div><span class="dp-eyeline"><i></i> ABILITY PICK <em>/</em> ${mode === 'team' ? 'TEAM DRAFT' : 'SOLO DRAFT'}</span><h2>${title}</h2><p>${subtitle}</p></div><button type="button" class="dp-quiet-button" data-pick-cancel>경기 준비로</button></header>
        <div class="dp-turn-track" aria-label="팀별 선택 순서">${track}</div>
        ${done ? `<div class="dp-picked-summary">${chosen.map(item => `<article class="dp-picked-card dp-turn-${item.team.color}"><small>${escape(item.team.name)} 선택</small><b>${escape(item.card.name)}</b><span>${escape(item.card.desc || item.card.description || '')}</span></article>`).join('')}</div>
          <div class="dp-pick-actions"><button type="button" class="dp-start-match" data-match-start>경기 시작</button></div>`
          : waiting ? `<div class="dp-next-team"><span aria-hidden="true">⇢</span><b>${escape(teams[current + 1]?.name || '다음 팀')} 차례</b><button type="button" class="dp-start-match" data-next-team>다음 팀 능력 고르기</button></div>`
          : `<div class="dp-pick-toolbar"><p>${phase === 'pick' ? '원하는 카드 한 장을 눌러 선택하세요.' : '카드팩을 열면 등급과 효과가 다른 카드 세 장이 나와요.'}</p><button type="button" class="dp-open" data-draw-power ${phase === 'reveal' ? 'disabled' : ''}>✦ ${phase === 'pick' ? '새 카드팩 뽑기' : '카드팩 열기'}</button></div>
            <div class="dp-hand" ${hand.length ? '' : 'hidden'} aria-label="선택할 능력 카드">${hand.map(cardMarkup).join('')}</div>
            <p class="dp-pick-hint" role="status" aria-live="polite">${phase === 'reveal' ? '카드가 열리고 있어요…' : phase === 'pick' ? '카드 한 장을 고르면 다음 순서로 넘어갑니다.' : '능력 카드 3장을 뽑아 보세요.'}</p>`}
      </section>`;

      const drawButton = host.querySelector('[data-draw-power]');
      if (drawButton) drawButton.onclick = deal;
      const cancel = host.querySelector('[data-pick-cancel]');
      if (cancel) cancel.onclick = onCancel;
      const next = host.querySelector('[data-next-team]');
      if (next) next.onclick = () => { current += 1; hand = []; phase = 'deal'; paint(); };
      const start = host.querySelector('[data-match-start]');
      if (start) start.onclick = () => onComplete(chosen.map(item => ({ team: item.team.id, teamName: item.team.name, power: { ...item.card } })));
      host.querySelectorAll('[data-power-choice]').forEach(button => {
        button.onclick = () => choose(Number(button.dataset.powerChoice));
      });
    }

    function deal() {
      if (disposed || phase === 'reveal') return;
      try {
        hand = window.DodgeDeck.draw(cards, 3);
      } catch (error) {
        const hint = host.querySelector('.dp-pick-hint');
        if (hint) hint.textContent = error.message || '사용할 능력을 세 개 이상 켜 주세요.';
        return;
      }
      phase = 'reveal'; sound('packDeal'); paint();
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
      const complete = () => { if (!disposed) { phase = 'pick'; paint(); host.querySelector('[data-power-choice]')?.focus({ preventScroll: true }); } };
      if (reduced) complete(); else revealTimer = setTimeout(complete, 520);
    }

    function choose(index) {
      if (disposed || phase !== 'pick' || !hand[index]) return;
      chosen.push({ team: teams[current], card: hand[index] });
      sound('packLock');
      if (current < teams.length - 1) phase = 'next'; else phase = 'complete';
      paint();
    }

    paint();
    return function dispose() {
      if (disposed) return;
      disposed = true;
      clearTimeout(revealTimer);
      host.replaceChildren();
    };
  }

  window.DodgePack = Object.freeze({ mount });
})();
