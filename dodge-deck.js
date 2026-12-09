/* Ability metadata shared by the single Friday card renderer. */
(function (root) {
  'use strict';
  const tiers = Object.freeze({
    fun: Object.freeze({ label: '재미', className: 'fun' }),
    strategy: Object.freeze({ label: '전략', className: 'strategy' }),
    flip: Object.freeze({ label: '판 뒤집기', className: 'flip' })
  });
  const scopes = Object.freeze({ team: '팀 전체', random: '개인 · 랜덤' });
  root.DodgeDeck = Object.freeze({
    tierInfo: tier => tiers[tier] || tiers.fun,
    scopeLabel: scope => scopes[scope] || scopes.team
  });
})(window);
