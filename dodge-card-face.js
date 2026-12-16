/* Printed ability card faces. Pure markup: no images, storage, listeners, or clock work. */
(function (root) {
  'use strict';

  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
  // The Friday screen and the team draft share this face, not a second game engine.
  function powerCard(c, i, options = {}) {
    const record = c || {};
    const tier = root.DodgeDeck.tierInfo(record.tier);
    const selected = options.selected === true;
    const faceDown = options.faceDown === true;
    const attribute = /^data-[a-z][a-z0-9-]*$/.test(options.choiceAttribute || '')
      ? options.choiceAttribute : 'data-power-choice';
    const value = options.choiceValue == null ? i : options.choiceValue;
    if (faceDown) {
      const backNumber = options.backLabel || `카드 ${i + 1}`;
      return `<button type="button" class="dp-card is-facedown${options.shuffling ? ' is-shuffling' : ''}" style="--dc-i:${i}" ${attribute}="${escape(value)}" aria-pressed="false" aria-label="${escape(backNumber)} 뒤집어서 능력 확인"${options.disabled ? ' disabled' : ''}>
        <span class="dp-card-back-top"><span>아이퍼스트 능력 카드</span></span>
        <span class="dp-card-back-emblem" aria-hidden="true">?</span>
        <strong class="dp-card-back-title">무슨 능력일까?</strong>
        <span class="dp-card-action dp-card-back-cta">터치해서 능력 뒤집기 ✦</span>
      </button>`;
    }
    const action = options.action || (selected ? '선택한 능력' : '이 능력 선택하기 →');
    const scope = options.scopeLabel || root.DodgeDeck.scopeLabel(record.scope);
    // 긴 이름·설명은 단계별로 줄여 잘림·겹침을 막는다.
    const nameLength = [...String(record.name || '').replace(/\s/g, '')].length;
    const descText = record.desc || record.description || '능력 설명을 입력해 주세요.';
    const descLength = [...String(descText).replace(/\s/g, '')].length;
    const titleSize = nameLength <= 5 ? 'dp-title-s' : nameLength <= 7 ? 'dp-title-m' : nameLength <= 9 ? 'dp-title-l' : 'dp-title-xl';
    const descSize = descLength <= 20 ? 'dp-desc-s' : descLength <= 32 ? 'dp-desc-m' : descLength <= 46 ? 'dp-desc-l' : 'dp-desc-xl';
    return `<button type="button" class="dp-card dp-power-${tier.className}${selected ? ' is-selected' : ''}${options.justFlipped ? ' is-just-flipped' : ''}${options.justSelected ? ' is-just-selected' : ''}" style="--dc-i:${i}" ${attribute}="${escape(value)}" aria-pressed="${selected}"${options.disabled ? ' disabled' : ''}>
      <span class="dp-card-cap"><span class="dp-tier-badge">${escape(tier.label)}</span>${options.number == null ? '' : `<span class="dp-card-number">${escape(options.number)}</span>`}</span>
      <strong class="dp-card-title ${titleSize}">${escape(record.name)}</strong>
      <span class="dp-card-description ${descSize}">${escape(descText)}</span>
      <span class="dp-card-tags"><span>${escape(scope)}</span><span>${escape(record.duration || '즉발')}</span>${record.instantWin ? '<strong>즉시 승리 조건</strong>' : ''}</span>
      <span class="dp-card-action">${escape(action)}</span>
    </button>`;
  }

  root.DodgeCardFace = Object.freeze({ powerCard });
})(window);
