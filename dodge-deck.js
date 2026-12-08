/* 증강 피구 능력 카드 추첨 엔진. 능력 데이터는 app.js의 DodgePowerStore가 소유합니다. */
(function (root) {
  'use strict';

  const tiers = Object.freeze({
    fun: Object.freeze({ label: '재미', icon: '💚', weight: 60, className: 'fun' }),
    strategy: Object.freeze({ label: '전략', icon: '💛', weight: 30, className: 'strategy' }),
    flip: Object.freeze({ label: '판 뒤집기', icon: '❤️', weight: 10, className: 'flip' })
  });
  const scopes = Object.freeze({ team: '팀 전체', random: '개인 · 랜덤' });

  function info(tier) {
    return tiers[tier] || tiers.fun;
  }

  function draw(cards, count) {
    const amount = Number.isInteger(count) && count > 0 ? Math.min(count, 3) : 3;
    const pool = (Array.isArray(cards) ? cards : [])
      .filter(card => card && card.enabled !== false && String(card.name || '').trim());
    if (pool.length < amount) {
      throw new Error('카드팩을 열려면 사용 중인 능력이 ' + amount + '개 이상 필요해요. 편집기에서 능력을 켜 주세요.');
    }

    const available = { fun: [], strategy: [], flip: [] };
    pool.forEach(card => available[tiers[card.tier] ? card.tier : 'fun'].push({ ...card }));
    const hand = [];
    while (hand.length < amount) {
      const eligible = Object.keys(tiers).filter(tier => available[tier].length);
      const total = eligible.reduce((sum, tier) => sum + tiers[tier].weight, 0);
      let point = Math.random() * total;
      let selectedTier = eligible[eligible.length - 1];
      for (const tier of eligible) {
        point -= tiers[tier].weight;
        if (point < 0) { selectedTier = tier; break; }
      }
      const cardsInTier = available[selectedTier];
      const index = Math.min(cardsInTier.length - 1, Math.floor(Math.random() * cardsInTier.length));
      hand.push(cardsInTier.splice(index, 1)[0]);
    }
    return hand;
  }

  root.DodgeDeck = Object.freeze({
    draw,
    tierInfo: info,
    scopeLabel: scope => scopes[scope] || scopes.team,
    enabledCount: cards => (Array.isArray(cards) ? cards : []).filter(card => card && card.enabled !== false).length
  });
})(window);
