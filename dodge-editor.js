/* Friday coach editor. Storage and widget replacement belong to the parent.
 * DodgeEditor.mount(container, { mode, cards, weights, onSave, onReset, onCancel })
 * onSave receives NEW cards ({id, name, description, family, rarity}) and weights.
 * DodgeDeck.defaultWeights / validateSettings / odds supply the settings contract.
 * Callbacks may throw/reject; the entire draft stays intact and can be retried.
 * Successful callbacks replace/close the widget; cleanup never removes a replacement.
 */
(function (global) {
  'use strict';

  const mounts = new WeakMap();
  const tiers = ['common', 'rare', 'epic', 'legendary'];
  const labels = { common: '보통', rare: '레어', epic: '에픽', legendary: '전설' };
  let sequence = 0;

  function defaultWeights() {
    const deck = global.DodgeDeck;
    // Keep the panel usable (including reset/cancel) if the engine failed to load.
    return deck && typeof deck.defaultWeights === 'function' ? deck.defaultWeights() :
      { common: 50, rare: 30, epic: 20, legendary: 10 };
  }

  function mount(container, options) {
    if (!container || container.nodeType !== 1) {
      throw new TypeError('DodgeEditor: 편집 패널을 넣을 DOM 요소가 필요합니다.');
    }
    const config = options || {};
    if (config.mode !== 'team' && config.mode !== 'individual') {
      throw new TypeError('DodgeEditor: mode는 team 또는 individual이어야 합니다.');
    }
    if (!Array.isArray(config.cards)) {
      throw new TypeError('DodgeEditor: cards 배열이 필요합니다.');
    }
    ['onSave', 'onReset', 'onCancel'].forEach(function (key) {
      if (typeof config[key] !== 'function') {
        throw new TypeError('DodgeEditor: ' + key + ' 함수가 필요합니다.');
      }
    });

    const previous = mounts.get(container);
    if (previous) previous();
    const document = container.ownerDocument;
    const prefix = 'dodge-editor-' + (++sequence) + '-';
    const modeName = config.mode === 'team' ? '팀 피구' : '개인 피구';
    const draft = config.cards.map(function (card) {
      return {
        id: card.id,
        name: String(card.name == null ? '' : card.name),
        description: String(card.description == null ? '' : card.description),
        family: card.family,
        rarity: card.rarity == null ? '' : card.rarity
      };
    });
    const original = draft.map(function (card) {
      return { name: card.name, description: card.description, rarity: card.rarity };
    });
    const initialWeights = config.weights === undefined ? defaultWeights() : config.weights;
    const draftWeights = {};
    tiers.forEach(function (tier) {
      const value = initialWeights && initialWeights[tier];
      draftWeights[tier] = value == null ? '' : String(value);
    });
    const originalWeights = Object.assign({}, draftWeights);
    let current = 0;
    let busy = false;
    let disposed = false;
    let confirmation = null;
    let issues = [];
    let assessment = null;
    const composing = new Set();
    const removers = [];

    function node(tag, className, text) {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text != null) element.textContent = text;
      return element;
    }
    function listen(element, event, handler) {
      element.addEventListener(event, handler);
      removers.push(function () { element.removeEventListener(event, handler); });
    }
    function copyCards() {
      return draft.map(function (card) {
        return {
          id: card.id, name: card.name.trim(), description: card.description.trim(),
          family: card.family, rarity: card.rarity
        };
      });
    }
    function copyWeights() {
      const weights = {};
      tiers.forEach(function (tier) { weights[tier] = Number(draftWeights[tier]); });
      return weights;
    }
    function cardChanged(card, index) {
      return card.name !== original[index].name || card.description !== original[index].description ||
        card.rarity !== original[index].rarity;
    }
    function dirtyCount() { return draft.filter(cardChanged).length; }
    function weightsChanged() {
      return tiers.some(function (tier) { return draftWeights[tier] !== originalWeights[tier]; });
    }
    function isDirty() { return dirtyCount() > 0 || weightsChanged(); }
    function focus(element) {
      if (!disposed && element && typeof element.focus === 'function') element.focus();
    }

    const root = node('section', 'dodge-editor-panel');
    root.dataset.mode = config.mode;
    root.setAttribute('aria-labelledby', prefix + 'title');
    const header = node('header', 'dodge-editor-header');
    const headingGroup = node('div', 'dodge-editor-heading');
    const eyebrow = node('p', 'dodge-editor-eyebrow', 'FRIDAY / 사범님 전용');
    const title = node('h4', 'dodge-editor-title', '능력 카드 · 등급 · 비율 편집');
    title.id = prefix + 'title';
    const mode = node('span', 'dodge-editor-mode', '현재 모드 · ' + modeName);
    headingGroup.append(eyebrow, title);
    header.append(headingGroup, mode);

    // Mode-wide odds are deliberately at the top, never inside the card navigator.
    const oddsFields = node('fieldset', 'dodge-editor-odds');
    const oddsLegend = node('legend', 'dodge-editor-odds-title', modeName + ' · 등급별 뽑기 비중');
    const oddsToolbar = node('div', 'dodge-editor-odds-toolbar');
    const oddsCaption = node('p', 'dodge-editor-odds-caption', '실제 첫 번째 카드의 등급 확률');
    const weightsResetButton = node('button', 'dodge-editor-button dodge-editor-weights-reset', '기본 비율');
    weightsResetButton.type = 'button';
    weightsResetButton.setAttribute('aria-label', '카드 내용·등급은 유지하고 기본 비율만 복원');
    oddsToolbar.append(oddsCaption, weightsResetButton);
    const oddsHelp = node('p', 'dodge-editor-help dodge-editor-odds-help',
      '숫자는 %가 아닌 상대 비중이에요. 합계가 100일 필요는 없어요. 비중 0·빈 등급은 제외해 첫 장 확률을 계산해요.');
    oddsHelp.id = prefix + 'odds-help';
    const oddsGrid = node('div', 'dodge-editor-odds-grid');
    const weightInputs = {};
    const weightErrors = {};
    const percentages = {};
    const tierCounts = {};
    tiers.forEach(function (tier) {
      const cell = node('div', 'dodge-editor-odds-tier');
      cell.dataset.rarity = tier;
      const label = node('label', 'dodge-editor-label', labels[tier] + ' 비중');
      const input = node('input', 'dodge-editor-input dodge-editor-weight');
      input.id = prefix + 'weight-' + tier;
      input.type = 'number';
      input.min = '0'; input.max = '100'; input.step = '1';
      input.setAttribute('inputmode', 'numeric');
      input.setAttribute('aria-required', 'true');
      input.dataset.oddsWeight = tier;
      input.value = draftWeights[tier];
      // The browser may erase non-numeric initial values; do not silently accept them.
      label.htmlFor = input.id;
      const percent = node('output', 'dodge-editor-odds-percent', '—');
      percent.dataset.oddsPercent = tier;
      percent.setAttribute('aria-label', labels[tier] + ' 첫 장 확률');
      percent.setAttribute('for', input.id);
      const count = node('p', 'dodge-editor-tier-count');
      count.dataset.oddsCount = tier;
      const error = node('p', 'dodge-editor-field-error');
      error.id = prefix + 'weight-error-' + tier;
      error.hidden = true;
      input.setAttribute('aria-describedby', oddsHelp.id + ' ' + error.id);
      cell.append(label, input, percent, count, error);
      oddsGrid.append(cell);
      weightInputs[tier] = input; weightErrors[tier] = error;
      percentages[tier] = percent; tierCounts[tier] = count;
    });
    const oddsSummary = node('p', 'dodge-editor-odds-summary');
    oddsSummary.setAttribute('role', 'status');
    oddsSummary.setAttribute('aria-live', 'polite');
    oddsSummary.setAttribute('aria-atomic', 'true');
    const oddsError = node('p', 'dodge-editor-field-error dodge-editor-odds-error');
    oddsError.id = prefix + 'odds-error';
    oddsError.hidden = true;
    oddsFields.setAttribute('aria-describedby', oddsHelp.id + ' ' + oddsError.id);
    const packHelp = node('p', 'dodge-editor-help dodge-editor-pack-help',
      '한 팩은 중복 없는 3장이에요. 뽑은 등급에 카드가 남으면 비율을 유지해요. 그 등급이 비면 남은 등급끼리 다시 계산해요.');
    const restoreHelp = node('p', 'dodge-editor-help dodge-editor-restore-help',
      '기본 비율은 50:30:20:10이에요. 이 버튼은 비중만 바꾸며, 직접 적은 이름·효과·등급은 그대로예요. 저장해야 적용됩니다.');
    oddsFields.append(oddsLegend, oddsToolbar, oddsHelp, oddsGrid, oddsSummary, oddsError, packHelp, restoreHelp);

    const storage = node('p', 'dodge-editor-storage',
      '저장하면 ' + modeName + ' 카드·등급·비율만 이 태블릿의 현재 브라우저에 함께 저장됩니다. 다른 모드나 다른 기기·브라우저에는 적용되지 않습니다.');
    const instruction = node('p', 'dodge-editor-instruction',
      '번호로 카드를 선택하고 이름·효과·등급을 정하세요. 다른 카드로 이동해도 초안은 유지되며, 아래 저장을 눌러야 모두 함께 적용됩니다.');
    const fieldset = node('fieldset', 'dodge-editor-fields');
    const legend = node('legend', 'dodge-editor-sr-only', modeName + ' 능력 카드 입력');
    const selectorLabel = node('label', 'dodge-editor-label', '편집할 카드 선택');
    selectorLabel.htmlFor = prefix + 'select';
    const navigator = node('div', 'dodge-editor-navigator');
    const previousButton = node('button', 'dodge-editor-button dodge-editor-nav', '← 이전');
    previousButton.type = 'button';
    previousButton.setAttribute('aria-label', '이전 카드 편집');
    const select = node('select', 'dodge-editor-select dodge-editor-card-select');
    select.id = prefix + 'select';
    select.setAttribute('aria-describedby', prefix + 'selection-help');
    const choices = draft.map(function (card, index) {
      const option = node('option');
      option.value = String(index);
      select.append(option);
      return option;
    });
    const nextButton = node('button', 'dodge-editor-button dodge-editor-nav', '다음 →');
    nextButton.type = 'button';
    nextButton.setAttribute('aria-label', '다음 카드 편집');
    navigator.append(previousButton, select, nextButton);
    const selectionHelp = node('p', 'dodge-editor-help', '번호로 바로 이동할 수 있어요. * 표시는 이름·효과·등급을 아직 저장하지 않은 카드입니다.');
    selectionHelp.id = prefix + 'selection-help';
    const cardMeta = node('div', 'dodge-editor-card-meta');
    const position = node('strong', 'dodge-editor-position');
    const family = node('span', 'dodge-editor-family');
    cardMeta.append(position, family);

    const rarityLabel = node('label', 'dodge-editor-label', '이 카드의 등급');
    const raritySelect = node('select', 'dodge-editor-select dodge-editor-rarity-select');
    raritySelect.id = prefix + 'rarity';
    raritySelect.dataset.raritySelect = '';
    raritySelect.setAttribute('aria-required', 'true');
    rarityLabel.htmlFor = raritySelect.id;
    tiers.forEach(function (tier) {
      const option = node('option', '', labels[tier]);
      option.value = tier;
      raritySelect.append(option);
    });
    const rarityError = node('p', 'dodge-editor-field-error');
    rarityError.id = prefix + 'rarity-error'; rarityError.hidden = true;
    raritySelect.setAttribute('aria-describedby', rarityError.id);
    const nameLabel = node('label', 'dodge-editor-label', '능력 이름');
    const name = node('input', 'dodge-editor-input dodge-editor-name');
    name.id = prefix + 'name'; name.type = 'text';
    name.autocomplete = 'off'; name.spellcheck = false;
    name.setAttribute('enterkeyhint', 'next');
    name.setAttribute('aria-required', 'true');
    nameLabel.htmlFor = name.id;
    const nameError = node('p', 'dodge-editor-field-error');
    nameError.id = prefix + 'name-error'; nameError.hidden = true;
    name.setAttribute('aria-describedby', nameError.id);
    const descriptionLabel = node('label', 'dodge-editor-label', '능력 효과 · 설명');
    const description = node('textarea', 'dodge-editor-input dodge-editor-description');
    description.id = prefix + 'description'; description.rows = 4;
    description.setAttribute('aria-required', 'true');
    description.setAttribute('enterkeyhint', 'enter');
    descriptionLabel.htmlFor = description.id;
    const descriptionHelp = node('p', 'dodge-editor-help', '수업에서 읽어 줄 효과를 적어 주세요. 줄바꿈도 사용할 수 있어요.');
    descriptionHelp.id = prefix + 'description-help';
    const descriptionError = node('p', 'dodge-editor-field-error');
    descriptionError.id = prefix + 'description-error'; descriptionError.hidden = true;
    description.setAttribute('aria-describedby', descriptionHelp.id + ' ' + descriptionError.id);
    const cardContent = node('div', 'dodge-editor-card-content');
    const identityFields = node('div', 'dodge-editor-identity-fields');
    const effectFields = node('div', 'dodge-editor-effect-fields');
    identityFields.append(rarityLabel, raritySelect, rarityError, nameLabel, name, nameError);
    effectFields.append(descriptionLabel, description, descriptionHelp, descriptionError);
    cardContent.append(identityFields, effectFields);
    fieldset.append(legend, selectorLabel, navigator, selectionHelp, cardMeta, cardContent);

    const status = node('p', 'dodge-editor-status');
    status.id = prefix + 'status';
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');
    const confirmationBox = node('div', 'dodge-editor-confirm');
    confirmationBox.hidden = true;
    confirmationBox.setAttribute('role', 'alertdialog');
    confirmationBox.setAttribute('aria-labelledby', prefix + 'confirm-title');
    confirmationBox.setAttribute('aria-describedby', prefix + 'confirm-text');
    const confirmationTitle = node('strong', 'dodge-editor-confirm-title');
    confirmationTitle.id = prefix + 'confirm-title';
    const confirmationText = node('p', 'dodge-editor-confirm-text');
    confirmationText.id = prefix + 'confirm-text';
    const confirmationActions = node('div', 'dodge-editor-confirm-actions');
    const keepButton = node('button', 'dodge-editor-button', '계속 편집'); keepButton.type = 'button';
    const confirmButton = node('button', 'dodge-editor-button dodge-editor-danger'); confirmButton.type = 'button';
    confirmationActions.append(keepButton, confirmButton);
    confirmationBox.append(confirmationTitle, confirmationText, confirmationActions);
    const footer = node('footer', 'dodge-editor-footer');
    const unsaved = node('p', 'dodge-editor-unsaved');
    const actions = node('div', 'dodge-editor-actions');
    const resetButton = node('button', 'dodge-editor-button dodge-editor-reset', '카드·등급·비율 전체 복원');
    const cancelButton = node('button', 'dodge-editor-button', '편집 닫기');
    const saveButton = node('button', 'dodge-editor-button dodge-editor-save', modeName + ' 설정 저장');
    [resetButton, cancelButton, saveButton].forEach(function (button) { button.type = 'button'; });
    actions.append(resetButton, cancelButton, saveButton);
    footer.append(unsaved, actions);
    root.append(header, oddsFields, storage, instruction, fieldset, status, confirmationBox, footer);
    container.append(root);

    function setStatus(message, error) {
      status.textContent = message || '';
      status.classList.toggle('is-error', Boolean(error));
    }
    function updateControls() {
      const locked = busy || Boolean(confirmation);
      fieldset.disabled = oddsFields.disabled = locked;
      tiers.forEach(function (tier) { weightInputs[tier].disabled = locked; });
      weightsResetButton.disabled = locked;
      select.disabled = raritySelect.disabled = locked || !draft.length;
      name.disabled = description.disabled = locked || !draft.length;
      previousButton.disabled = locked || current <= 0;
      nextButton.disabled = locked || current >= draft.length - 1;
      resetButton.disabled = cancelButton.disabled = locked;
      saveButton.disabled = locked || !draft.length || composing.size > 0;
      keepButton.disabled = confirmButton.disabled = busy;
      root.setAttribute('aria-busy', String(busy));
      saveButton.textContent = busy && !confirmation ? '저장 중…' : modeName + ' 설정 저장';
      const count = dirtyCount();
      const changes = [];
      if (count) changes.push(count + '개 카드 (이름·효과·등급)');
      if (weightsChanged()) changes.push('뽑기 비율');
      unsaved.textContent = changes.length ? '저장 안 한 변경 · ' + changes.join(' / ') : '아직 저장 안 한 변경이 없어요.';
      unsaved.classList.toggle('has-changes', isDirty());
      cancelButton.textContent = isDirty() ? '변경 취소하고 닫기' : '편집 닫기';
      choices.forEach(function (option, index) {
        option.textContent = String(index + 1).padStart(2, '0') + ' · ' +
          (draft[index].name.trim() || '(이름 미입력)') + ' · ' +
          (labels[draft[index].rarity] || '등급 미선택') + (cardChanged(draft[index], index) ? ' *' : '');
      });
    }
    function fieldError(input, element, message) {
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
      element.textContent = message || ''; element.hidden = !message;
    }
    function showFieldErrors() {
      const problem = issues[current] || {};
      fieldError(name, nameError, problem.name);
      fieldError(description, descriptionError, problem.description);
      fieldError(raritySelect, rarityError, problem.rarity);
    }
    function capture() {
      if (!draft.length) return;
      draft[current].name = name.value;
      draft[current].description = description.value;
      draft[current].rarity = raritySelect.value;
    }
    function showCard(index) {
      if (!draft.length) {
        position.textContent = '편집할 카드가 없어요'; family.hidden = true;
        updateControls(); return;
      }
      current = index; select.value = String(index);
      name.value = draft[index].name; description.value = draft[index].description;
      raritySelect.value = draft[index].rarity;
      position.textContent = '카드 ' + String(index + 1).padStart(2, '0') + ' / ' + draft.length;
      const familyLabels = { guard: '수호', tactic: '작전', magic: '마법' };
      family.textContent = familyLabels[draft[index].family] || String(draft[index].family == null ? '' : draft[index].family);
      family.hidden = !family.textContent;
      showFieldErrors(); updateControls();
    }
    function navigate(index) {
      if (busy || confirmation || !draft.length) return;
      capture(); composing.clear(); refreshPreview();
      showCard(Math.max(0, Math.min(draft.length - 1, index)));
    }

    function inspect() {
      issues = draft.map(function () { return {}; });
      const names = new Map();
      const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };
      draft.forEach(function (card, index) {
        const clean = card.name.trim();
        if (!clean) issues[index].name = '능력 이름을 입력해 주세요.';
        else {
          const key = clean.normalize('NFKC').replace(/\s+/g, ' ').toLocaleLowerCase('ko-KR');
          if (!names.has(key)) names.set(key, []);
          names.get(key).push(index);
        }
        if (!card.description.trim()) issues[index].description = '능력 효과·설명을 입력해 주세요.';
        if (!tiers.includes(card.rarity)) issues[index].rarity = '보통·레어·에픽·전설 중 등급을 선택해 주세요.';
        else counts[card.rarity]++;
      });
      names.forEach(function (indexes) {
        if (indexes.length < 2) return;
        indexes.forEach(function (index) {
          issues[index].name = '중복된 이름입니다. 카드 ' + indexes.map(function (value) {
            return String(value + 1).padStart(2, '0');
          }).join(', ') + '의 이름을 다르게 입력해 주세요.';
        });
      });
      const weightProblems = {};
      const weights = copyWeights();
      tiers.forEach(function (tier) {
        if (!draftWeights[tier].trim() || !Number.isInteger(weights[tier]) || weights[tier] < 0 || weights[tier] > 100) {
          weightProblems[tier] = labels[tier] + ' 비중은 0~100의 정수로 입력해 주세요.';
        }
      });
      const firstWeight = tiers.find(function (tier) { return weightProblems[tier]; });
      const firstCard = issues.findIndex(function (issue) { return issue.name || issue.description || issue.rarity; });
      const eligible = tiers.reduce(function (total, tier) { return total + (weights[tier] > 0 ? counts[tier] : 0); }, 0);
      const sum = firstWeight ? null : tiers.reduce(function (total, tier) { return total + weights[tier]; }, 0);
      const activeSum = firstWeight ? null : tiers.reduce(function (total, tier) {
        return total + (counts[tier] > 0 && weights[tier] > 0 ? weights[tier] : 0);
      }, 0);
      const result = { counts: counts, weights: weights, weightProblems: weightProblems,
        firstWeight: firstWeight, firstCard: firstCard, eligible: eligible, sum: sum, activeSum: activeSum,
        error: '', odds: null };
      if (firstWeight) result.error = '비중의 빈칸·소수·범위를 수정하면 확률이 표시됩니다.';
      else if (firstCard >= 0) result.error = '카드의 이름·효과·등급을 확인하면 확률이 표시됩니다.';
      else if (eligible < 3) result.error = '비중이 0보다 큰 등급에 카드가 최소 3장 필요해요. 카드 등급이나 비중을 바꿔 주세요.';
      else {
        // Never feed incomplete fields to the engine. Engine errors are still caught.
        try {
          const deck = global.DodgeDeck;
          if (!deck || typeof deck.validateSettings !== 'function' || typeof deck.odds !== 'function') {
            throw new Error('확률 계산기를 불러오지 못했어요. 패널을 다시 열어 주세요.');
          }
          deck.validateSettings(copyCards(), copyWeights());
          const odds = deck.odds(copyCards(), copyWeights());
          if (!odds || tiers.some(function (tier) {
            return typeof odds[tier] !== 'number' || !Number.isFinite(odds[tier]) || odds[tier] < 0 || odds[tier] > 100;
          })) throw new Error('확률 계산 결과를 확인할 수 없어요. 다시 시도해 주세요.');
          result.odds = odds;
        } catch (error) {
          result.error = error && typeof error.message === 'string' ? error.message : '카드·등급·비율 설정을 확인해 주세요.';
        }
      }
      return result;
    }
    function refreshPreview() {
      assessment = inspect();
      tiers.forEach(function (tier) {
        fieldError(weightInputs[tier], weightErrors[tier], assessment.weightProblems[tier]);
        percentages[tier].textContent = assessment.odds ? assessment.odds[tier].toFixed(2) + '%' : '—';
        const excluded = assessment.weights[tier] === 0 ? ' · 비중 0, 제외' :
          assessment.counts[tier] === 0 ? ' · 빈 등급, 제외' : '';
        tierCounts[tier].textContent = assessment.counts[tier] + '장' + excluded;
      });
      oddsSummary.textContent = '카드 총 ' + draft.length + '장 · ' +
        (assessment.sum === null ? '비중 합계 — · 입력 확인 필요' :
          '비중 합계 ' + assessment.sum + ' · 추첨 비중 합계 ' + assessment.activeSum + ' · 뽑을 수 있는 카드 ' + assessment.eligible + '장');
      oddsError.textContent = assessment.error;
      oddsError.hidden = !assessment.error;
      oddsFields.classList.toggle('has-error', Boolean(assessment.error));
      showFieldErrors();
    }
    function changed() {
      if (busy || confirmation) return;
      capture(); refreshPreview();
      if (!composing.size) setStatus('');
      updateControls();
    }
    function cleanup(removeRoot) {
      if (disposed) return;
      disposed = true;
      removers.forEach(function (remove) { remove(); });
      if (mounts.get(container) === dispose) mounts.delete(container);
      if (removeRoot !== false && root.parentNode === container) root.remove();
    }
    function dispose() { cleanup(true); }
    function runAction(kind, callback, value) {
      if (busy || disposed) return;
      busy = true; updateControls();
      setStatus(kind === 'save' ? '카드·등급·비율을 함께 저장하고 있어요…' :
        kind === 'reset' ? '기본 카드·등급·비율로 복원하고 있어요…' : '편집을 닫고 있어요…');
      function failed(error) {
        if (disposed || !container.contains(root)) return;
        busy = false;
        const reason = error && typeof error.message === 'string' ? error.message : '';
        setStatus((kind === 'save' ? '저장하지 못했어요.' : kind === 'reset' ? '복원하지 못했어요.' : '편집을 닫지 못했어요.') +
          ' 입력한 내용은 그대로 유지됩니다. ' + (reason ? reason + ' ' : '') + '다시 시도해 주세요.', true);
        updateControls(); focus(confirmation ? confirmButton : kind === 'cancel' ? cancelButton : saveButton);
      }
      try {
        const result = kind === 'save' ? callback(value.cards, value.weights) : callback();
        if (result && typeof result.then === 'function') {
          Promise.resolve(result).then(function () { cleanup(false); }, failed);
        } else cleanup(false);
      } catch (error) { failed(error); }
    }
    function closeConfirmation() {
      if (busy || !confirmation) return;
      const source = confirmation.source;
      confirmation = null; confirmationBox.hidden = true;
      setStatus('입력한 내용을 유지하고 편집을 계속합니다.'); updateControls(); focus(source);
    }
    function ask(kind, source) {
      if (busy || confirmation) return;
      capture(); composing.clear(); refreshPreview();
      confirmation = { kind: kind, source: source };
      confirmationTitle.textContent = kind === 'reset' ? modeName + ' 카드·등급·비율을 기본으로 복원할까요?' : '저장 안 한 변경을 버릴까요?';
      confirmationText.textContent = kind === 'reset' ?
        '이 브라우저에 저장된 ' + modeName + ' 카드와 저장하지 않은 변경을 모두 버리고 기본 30개로 되돌립니다. 직접 적은 이름·효과뿐 아니라 카드 등급과 뽑기 비율(확률)도 기본으로 복원합니다. 다른 모드는 바뀌지 않으며, 되돌릴 수 없습니다.' :
        '저장하지 않은 ' + dirtyCount() + '개 카드의 이름·효과·등급 변경' + (weightsChanged() ? '과 뽑기 비율 변경' : '') +
        '을 버리고 닫습니다. 마지막으로 저장한 카드는 그대로 유지되며, 저장된 등급·비율도 바뀌지 않습니다.';
      confirmButton.textContent = kind === 'reset' ? '카드·등급·비율 전체 복원' : '변경 버리고 닫기';
      confirmationBox.hidden = false; setStatus(''); updateControls(); focus(keepButton);
    }

    listen(select, 'change', function () { navigate(Number(select.value)); });
    listen(previousButton, 'click', function () { navigate(current - 1); });
    listen(nextButton, 'click', function () { navigate(current + 1); });
    listen(raritySelect, 'change', changed);
    tiers.forEach(function (tier) {
      function changeWeight() {
        if (busy || confirmation) return;
        draftWeights[tier] = weightInputs[tier].value;
        changed();
      }
      listen(weightInputs[tier], 'input', changeWeight);
      listen(weightInputs[tier], 'change', changeWeight);
    });
    listen(weightsResetButton, 'click', function () {
      if (busy || confirmation) return;
      try {
        const weights = defaultWeights();
        tiers.forEach(function (tier) {
          draftWeights[tier] = String(weights[tier]);
          weightInputs[tier].value = draftWeights[tier];
        });
        capture(); refreshPreview(); updateControls();
        setStatus('비중만 기본 비율로 바꿨어요. 카드 이름·효과·등급은 그대로입니다. 저장해야 적용됩니다.');
        focus(weightInputs.common);
      } catch (error) {
        setStatus('기본 비율을 불러오지 못했어요. 다시 시도해 주세요.', true); focus(weightsResetButton);
      }
    });
    [name, description].forEach(function (input) {
      listen(input, 'input', changed);
      listen(input, 'compositionstart', function () { composing.add(input); updateControls(); });
      listen(input, 'compositionend', function () { composing.delete(input); changed(); });
    });
    // Not a form: Enter while choosing a Korean IME candidate cannot save.
    listen(name, 'keydown', function (event) {
      if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 || composing.size) return;
      event.preventDefault(); focus(description);
    });
    listen(saveButton, 'click', function () {
      if (busy || confirmation || composing.size || !draft.length) return;
      capture(); refreshPreview();
      if (assessment.firstWeight) {
        setStatus('저장 전 확인이 필요해요. ' + assessment.weightProblems[assessment.firstWeight], true);
        focus(weightInputs[assessment.firstWeight]); return;
      }
      if (assessment.firstCard >= 0) {
        const invalid = assessment.firstCard;
        showCard(invalid);
        const count = issues.filter(function (issue) { return issue.name || issue.description || issue.rarity; }).length;
        setStatus('저장 전 확인이 필요해요. ' + count + '개 카드의 빈칸 또는 중복 이름·등급을 수정해 주세요. 카드 ' +
          String(invalid + 1).padStart(2, '0') + '부터 확인합니다.', true);
        focus(issues[invalid].name ? name : issues[invalid].description ? description : raritySelect); return;
      }
      if (assessment.error) {
        setStatus('저장 전 확인이 필요해요. ' + assessment.error, true);
        focus(assessment.eligible < 3 ? raritySelect : weightInputs.common); return;
      }
      runAction('save', config.onSave, { cards: copyCards(), weights: copyWeights() });
    });
    listen(resetButton, 'click', function () { ask('reset', resetButton); });
    listen(cancelButton, 'click', function () {
      if (busy || confirmation) return;
      capture();
      if (isDirty()) ask('cancel', cancelButton);
      else runAction('cancel', config.onCancel);
    });
    listen(keepButton, 'click', closeConfirmation);
    listen(confirmButton, 'click', function () {
      if (!confirmation || busy) return;
      const kind = confirmation.kind;
      runAction(kind, kind === 'reset' ? config.onReset : config.onCancel);
    });
    listen(confirmationBox, 'keydown', function (event) {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeConfirmation(); }
      if (event.key === 'Tab') {
        event.preventDefault();
        if (!busy) focus(document.activeElement === keepButton ? confirmButton : keepButton);
      }
    });

    mounts.set(container, dispose);
    showCard(0); refreshPreview();
    if (!draft.length) setStatus('카드가 없어 저장할 수 없습니다. 카드·등급·비율 전체 복원하거나 편집을 닫아 주세요.', true);
    return dispose;
  }

  global.DodgeEditor = Object.freeze({ mount: mount });
})(window);
