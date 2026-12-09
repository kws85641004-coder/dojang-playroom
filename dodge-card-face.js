/* Printed ability card faces. Pure markup: no images, storage, listeners, or clock work. */
(function (root) {
  'use strict';

  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
  // The Friday screen and the team draft share this face, not a second game engine.
  function powerCard(c, i, options = {}) {
    const record = c || {};
    const tier = root.DodgeDeck.tierInfo(record.tier);
    const selected = options.selected === true;
    const attribute = /^data-[a-z][a-z0-9-]*$/.test(options.choiceAttribute || '')
      ? options.choiceAttribute : 'data-power-choice';
    const value = options.choiceValue == null ? i : options.choiceValue;
    const action = options.action || (selected ? '선택한 능력' : '이 능력 선택하기 →');
    const scope = options.scopeLabel || root.DodgeDeck.scopeLabel(record.scope);
    const glyph = tier.className === 'strategy' ? 'helm' : tier.className === 'flip' ? 'arcade' : 'ball';
    return `<button type="button" class="dp-card dp-power-${tier.className}${selected ? ' is-selected' : ''}" ${attribute}="${escape(value)}" aria-pressed="${selected}"${options.disabled ? ' disabled' : ''}>
      <span class="dp-card-cap"><span class="dp-tier-badge">${escape(tier.label)}</span>${options.number == null ? '' : `<span class="dp-card-number">${escape(options.number)}</span>`}</span>
      <span class="dp-card-art" aria-hidden="true"><span class="dp-art-orbit"></span><svg class="glyph" focusable="false"><use href="/stage-icons.svg#${glyph}"></use></svg></span>
      <strong class="dp-card-title">${escape(record.name)}</strong>
      <span class="dp-card-description">${escape(record.desc || record.description || '능력 설명을 입력해 주세요.')}</span>
      <span class="dp-card-tags"><span>${escape(scope)}</span><span>${escape(record.duration || '즉발')}</span>${record.instantWin ? '<strong>즉시 승리 조건</strong>' : ''}</span>
      <span class="dp-card-action">${escape(action)}</span>
    </button>`;
  }

  root.DodgeCardFace = Object.freeze({ powerCard });
})(window);
