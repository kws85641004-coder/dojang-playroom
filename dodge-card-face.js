/* Printed ability card faces. Pure markup: no images, storage, listeners, or clock work. */
(function (root) {
  'use strict';

  const ranks = Object.freeze({
    common: Object.freeze({ name: '보통', step: 'Ⅰ', mark: '—' }),
    rare: Object.freeze({ name: '레어', step: 'Ⅱ', mark: '◇' }),
    epic: Object.freeze({ name: '에픽', step: 'Ⅲ', mark: '◈' }),
    legendary: Object.freeze({ name: '전설', step: 'Ⅳ', mark: '★' })
  });
  const families = Object.freeze({ guard: '수호', tactic: '작전', magic: '마법' });
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const text = value => value == null ? '' : String(value);
  const escape = value => text(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
  const rank = rarity => own(ranks, rarity) ? rarity : 'common';

  function rankName(rarity) {
    return ranks[rank(rarity)].name;
  }

  function badge(rarity) {
    const tier = ranks[rarity];
    return `<span class="dp-rank-badge"><span class="dp-tier-step" aria-hidden="true">${tier.step}</span><strong>${tier.name}</strong><span class="dp-tier-mark" aria-hidden="true">${tier.mark}</span></span>`;
  }

  // chosen is the selected card ID (or null); number is the caller's display string.
  function card(c, i, { chosen = null, opening = false, animate = false, number } = {}) {
    const record = c || {};
    const rarity = rank(record.rarity);
    const family = own(families, record.family) ? families[record.family] : '기타';
    const hasChoice = chosen !== null && chosen !== undefined && chosen !== false && chosen !== '';
    const winner = hasChoice && record.id === chosen;
    const other = hasChoice && !winner;
    const index = Number(i);
    const dealIndex = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
    const displayedNumber = number == null ? String(dealIndex + 1).padStart(2, '0') : text(number);
    const classes = `dp-card dp-rank-${rarity}${animate ? ' dp-deal' : ''}${winner ? ' dp-winner' : ''}${other ? ' dp-other' : ''}`;
    const action = winner ? '✓ 이번 판 내 능력' : other ? '이번에는 선택하지 않은 카드' : '이 능력 선택하기 →';

    return `<button type="button" data-pack-choice="${escape(i)}" class="${classes}" style="--i:${dealIndex}" aria-pressed="${winner}"${hasChoice || opening ? ' disabled' : ''}>
      <span class="dp-card-cap">${badge(rarity)}<small class="dp-card-number">NO. ${escape(displayedNumber)}</small></span>
      <span class="dp-card-category">분류 <span>${escape(family)}</span></span>
      <span class="dp-card-copy"><b>${escape(record.name)}</b><span>${escape(record.description)}</span></span>
      <span class="dp-card-foot">${action}</span>
    </button>`;
  }

  function legend() {
    return `<div class="dp-legend" role="group" aria-label="능력 카드의 네 가지 등급">
      <span class="dp-legend-title">네 가지 카드 등급</span>
      <div class="dp-legend-tiers">
        <span class="dp-legend-tier dp-rank-common">${badge('common')}<small>실버</small></span>
        <span class="dp-legend-tier dp-rank-rare">${badge('rare')}<small>블루 · 각인</small></span>
        <span class="dp-legend-tier dp-rank-epic">${badge('epic')}<small>바이올렛 · 겹선</small></span>
        <span class="dp-legend-tier dp-rank-legendary">${badge('legendary')}<small>골드 · 별</small></span>
      </div>
    </div>`;
  }

  root.DodgeCardFace = Object.freeze({ card, rankName, legend });
})(window);
