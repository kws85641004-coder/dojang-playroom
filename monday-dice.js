/* Monday dice: independent of the editable roulette. No assets, audio, or dependencies. */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'dojang-monday-dice-count';
  const LABELS_STORAGE_KEY = 'dojang-monday-strength-dice-v1';
  const PERSPECTIVE = 900;
  const CAMERA = Object.freeze({ x: -14, y: -18, z: 0 });
  const FACES = Object.freeze([
    { value: 1, x: 0, y: 0, z: 0, cells: [4] },
    { value: 2, x: 0, y: 90, z: 0, cells: [0, 8] },
    { value: 3, x: 90, y: 0, z: 0, cells: [0, 4, 8] },
    { value: 4, x: -90, y: 0, z: 0, cells: [0, 2, 6, 8] },
    { value: 5, x: 0, y: -90, z: 0, cells: [0, 2, 4, 6, 8] },
    { value: 6, x: 0, y: 180, z: 0, cells: [0, 2, 3, 5, 6, 8] }
  ].map(face => Object.freeze({ ...face, cells: Object.freeze(face.cells) })));
  const FRONT = Object.freeze({
    1: Object.freeze({ x: 0, y: 0, z: 0 }),
    2: Object.freeze({ x: 0, y: -90, z: 0 }),
    3: Object.freeze({ x: -90, y: 0, z: 0 }),
    4: Object.freeze({ x: 90, y: 0, z: 0 }),
    5: Object.freeze({ x: 0, y: 90, z: 0 }),
    6: Object.freeze({ x: 0, y: 180, z: 0 })
  });
  // Immutable defaults for resultFor; mounted editors always use independent copies.
  const EXERCISES = Object.freeze([
    '스쿼트 5회', '벽 밀기 5회', '뒤꿈치 들기 10회', '서서 무릎 올리기 10회',
    '제자리 팔 펴기 10회', '벽 짚고 팔 굽혀 펴기 5회', '의자에서 일어나기 5회', '서서 다리 옆으로 들기 좌우 5회',
    '발끝 들기 10회', '양손 맞대어 밀기 5초씩 3회', '서서 다리 뒤로 들기 좌우 5회', '배에 가볍게 힘주기 5초씩 3회'
  ]);
  const mounts = new WeakMap();
  const labelSessions = new WeakMap();

  function randomDie(cryptoSource, random = Math.random) {
    if (cryptoSource && typeof cryptoSource.getRandomValues === 'function') {
      try {
        const word = new Uint32Array(1);
        // Reject the last four uint32 values; modulo then has NO six-way bias.
        do { cryptoSource.getRandomValues(word); } while (word[0] >= 4294967292);
        return word[0] % 6 + 1;
      } catch (_) { /* Sandboxed/security-restricted crypto: independent fallback. */ }
    }
    return Math.floor(Math.max(0, Math.min(1 - Number.EPSILON, random())) * 6) + 1;
  }

  function drawValues(count, cryptoSource, random = Math.random) {
    return Array.from({ length: count === 2 ? 2 : 1 }, () => randomDie(cryptoSource, random));
  }

  function resultFor(values) {
    const sum = values.reduce((total, value) => total + value, 0);
    return {
      key: sum,
      formula: values.length === 2 ? `${values[0]} + ${values[1]} = ${sum}` : `주사위 ${sum}`,
      exercise: EXERCISES[sum - 1]
    };
  }

  // CSS transforms apply the rightmost rotation first: Rx * Ry * Rz.
  function rotatePoint(point, pose) {
    let [x, y, z] = point;
    const radians = Math.PI / 180;
    let a = pose.z * radians, c = Math.cos(a), s = Math.sin(a);
    [x, y] = [x * c - y * s, x * s + y * c];
    a = pose.y * radians; c = Math.cos(a); s = Math.sin(a);
    [x, z] = [x * c + z * s, -x * s + z * c];
    a = pose.x * radians; c = Math.cos(a); s = Math.sin(a);
    [y, z] = [y * c - z * s, y * s + z * c];
    return [x, y, z];
  }

  function cornersFor(size, pose) {
    const points = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      points.push(rotatePoint(rotatePoint([x * size / 2, y * size / 2, z * size / 2], pose), CAMERA));
    }
    return points;
  }

  function geometryFor(width, height, count) {
    const lane = width / count;
    // Keep the larger classroom dice inside their own perspective lanes at every rotation.
    // The projected bounding sphere also leaves room for the existing bounce paths.
    const room = Math.max(1, lane / 2 - 10);
    const safeRadius = room * (PERSPECTIVE - 28) / Math.sqrt(PERSPECTIVE * PERSPECTIVE + room * room);
    const size = Math.min(count === 2 ? 236 : 272, lane * 0.60, height * 0.58, safeRadius * 2 / Math.sqrt(3));
    const radius = Math.sqrt(3) * size / 2;
    const projectedRadius = radius * PERSPECTIVE / (PERSPECTIVE - 28 - radius);
    return {
      width, height, count, lane, size,
      originY: height * 0.46,
      centerY: height * 0.48,
      amplitude: Math.max(0, Math.min(count === 2 ? 12 : 32, lane * 0.045, lane / 2 - projectedRadius - 5)),
      jump: Math.max(0, Math.min(82, height * 0.57 - projectedRadius - 18))
    };
  }

  function rotationCSS(pose) {
    return `rotateX(${pose.x}deg) rotateY(${pose.y}deg) rotateZ(${pose.z}deg)`;
  }

  function buildRoll(value, index, start, geometry, random = Math.random) {
    const pick = max => Math.min(max - 1, Math.floor(Math.max(0, random()) * max));
    const direction = index === 0 ? 1 : -1;
    const target = FRONT[value];
    const end = {
      x: target.x + 360 * (Math.round((start.x - target.x) / 360) + direction * (2 + pick(2))),
      y: target.y + 360 * (Math.round((start.y - target.y) / 360) - direction * (2 + pick(2))),
      z: 360 * (Math.round(start.z / 360) + direction * (1 + pick(2)))
    };
    const duration = 1550 + index * 170 + pick(160);
    const delay = index === 0 ? 0 : 100 + pick(80);
    const phase = index * 0.9 + random() * 0.65;
    const impacts = index === 0 ? [0, 0.33, 0.56, 0.73, 0.85, 0.94, 1] : [0, 0.36, 0.59, 0.76, 0.87, 0.95, 1];
    const delta = geometry.centerY - geometry.originY;
    const floor = Math.max(...cornersFor(geometry.size, FRONT[1]).map(([, y, z]) => (delta + y) * PERSPECTIVE / (PERSPECTIVE - z)));
    const samples = [];
    const actor = [], rotation = [], shadow = [];
    for (let step = 0; step <= 120; step++) {
      const t = step / 120;
      const progress = 1 - Math.pow(1 - t, 2.5);
      const settle = t > 0.78 ? Math.sin((t - 0.78) / 0.22 * Math.PI * 3) * 5 * (1 - t) / 0.22 : 0;
      const pose = {
        x: start.x + (end.x - start.x) * progress + settle,
        y: start.y + (end.y - start.y) * progress - settle * 0.6,
        z: start.z + (end.z - start.z) * progress
      };
      if (step === 120) Object.assign(pose, end);
      let segment = impacts.length - 2;
      for (let i = 0; i < impacts.length - 1; i++) if (t < impacts[i + 1]) { segment = i; break; }
      const u = (t - impacts[segment]) / (impacts[segment + 1] - impacts[segment]);
      const air = geometry.jump * Math.pow(0.52, segment) * 4 * u * (1 - u);
      const z = step === 120 ? 0 : 28 * Math.sin(Math.PI * t) * (1 - t * 0.55);
      const x = step === 120 ? 0 : direction * geometry.amplitude * Math.sin(Math.PI * t) * Math.sin(t * Math.PI * 1.8 + phase);
      // Ground support follows the rotated geometry, rather than letting the cube sink
      // through the floor at impacts. The parabolic flights have diminishing restitution.
      const y = step === 0 || step === 120 ? 0 : Math.min(...cornersFor(geometry.size, pose).map(([, cy, cz]) =>
        (floor - air) * (1 - (z + cz) / PERSPECTIVE) - delta - cy));
      samples.push({ t, x, y, z, air, pose });
      actor.push({ offset: t, transform: `translate3d(${x.toFixed(4)}px, ${y.toFixed(4)}px, ${z.toFixed(4)}px)` });
      rotation.push({ offset: t, transform: rotationCSS(pose) });
      shadow.push({ offset: t,
        transform: `translate(-50%, -50%) translate(${x.toFixed(4)}px, ${(z * 0.18).toFixed(4)}px) scale(${(1 - air / (geometry.jump || 1) * 0.32).toFixed(4)})`,
        opacity: 0.39 - air / (geometry.jump || 1) * 0.2,
        filter: `blur(${(4 + air * 0.09).toFixed(3)}px)`
      });
    }
    return { value, end, duration, delay, samples, actor, rotation, shadow };
  }

  function faceHTML(face) {
    return `<div class="mdice-face mdice-face-${face.value}" data-face="${face.value}" style="transform:${rotationCSS(face)} translateZ(var(--mdice-half))">${face.cells.map(cell =>
      `<i class="mdice-pip" style="grid-row:${Math.floor(cell / 3) + 1};grid-column:${cell % 3 + 1}"></i>`).join('')}</div>`;
  }

  function mount(container) {
    if (!container || typeof container.appendChild !== 'function') throw new TypeError('MondayDice.mount에는 DOM 컨테이너가 필요합니다.');
    if (mounts.has(container)) mounts.get(container)();
    const doc = container.ownerDocument;
    const win = doc.defaultView || global;
    let storageMessage = '', storageProblem = false, countStorageMessage = '';
    let exercises = EXERCISES.slice();
    const session = labelSessions.get(win);
    try {
      const raw = win.localStorage.getItem(LABELS_STORAGE_KEY);
      if (session?.unsaved) {
        exercises = session.items.slice();
        storageProblem = true;
        storageMessage = '저장하지 못한 결과 목록을 이 화면에서 유지하고 있어요. 새로고침하면 사라질 수 있어요.';
      } else if (raw !== null) {
        const stored = JSON.parse(raw);
        if (!stored || stored.version !== 1 || !Array.isArray(stored.items) || stored.items.length !== 12 ||
          !stored.items.every(value => typeof value === 'string' && value.trim())) throw Error('invalid strength labels');
        exercises = stored.items.slice();
      }
    } catch (_) {
      exercises = session ? session.items.slice() : EXERCISES.slice();
      storageProblem = true;
      storageMessage = '저장 목록을 읽지 못했어요. 지금은 사용할 수 있지만 저장 여부를 확인해 주세요.';
    }
    const root = doc.createElement('section');
    root.className = 'md-layout mdice-layout';
    root.setAttribute('aria-label', '월요일 근력운동 주사위');
    let count = 1;
    try { if (win.localStorage.getItem(STORAGE_KEY) === '2') count = 2; }
    catch (_) { countStorageMessage = '주사위 개수 설정을 읽지 못해 1개로 시작해요.'; }
    let disposed = false, active = null, runId = 0, fallbackTimer = null;
    let geometry = null, dice = [], lastResultKey = null;
    const animations = new Set();
    const removers = [];
    const composing = new Set();
    let resizeObserver = null, detachObserver = null;
    const motion = typeof win.matchMedia === 'function' ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;

    root.innerHTML = `<div class="md-play mdice-play">
      <div class="mdice-displayhead"><h2>운동 주사위</h2></div>
      <div class="mdice-stage" role="img" aria-label="주사위 준비 상태"><div class="mdice-floor" aria-hidden="true"></div><div class="mdice-lanes" aria-hidden="true"></div></div>
      <div class="md-result mdice-result" role="status" aria-live="polite" aria-atomic="true"><div class="mdice-total"><span class="mdice-result-label">눈</span><strong class="mdice-sum">—</strong></div><strong class="mdice-equation">어떤 운동이 나올까요?</strong><p class="mdice-exercise">주사위를 굴려 시작해요.</p></div>
    </div><aside class="mdice-settings"><div class="mdice-console">
      <button id="rollBtn" type="button" class="md-primary mdice-roll"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="8" cy="8" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="16" cy="16" r="1"/></svg><span>주사위 굴리기</span></button>
      <div class="mdice-kind"><span>운동 주사위</span><small data-choice-badge></small></div>
      <div class="md-controls mdice-countpanel"><strong>개수</strong><div class="mdice-countgroup" role="group" aria-label="주사위 개수 선택"><button type="button" class="mdice-count" data-dice-count="1" aria-pressed="false">1개</button><button type="button" class="mdice-count" data-dice-count="2" aria-pressed="false">2개</button></div></div><p class="mdice-count-guide" data-count-guide></p>
      <p class="md-status mdice-status" data-roll-status>개수를 고른 뒤 버튼을 눌러요.</p>
      <details class="mdice-reference"><summary>운동 대응표 · 결과 편집</summary><div class="mdice-reference-body"><div class="md-panelhead mdice-panelhead"><div><span class="md-kicker mdice-kicker">근력운동 대응표</span><h2 data-table-title></h2></div></div><p class="mdice-table-guide" data-table-guide></p><table class="mdice-table"><caption class="mdice-sr" data-table-caption></caption><thead><tr><th scope="col" data-number-label></th><th scope="col">운동</th></tr></thead><tbody></tbody></table><details class="mdice-editor"><summary>결과 12개 편집</summary><p class="mdice-editor-help">1개는 눈 1–6, 2개는 합계 2–12를 사용해요. 운동명과 횟수를 바꾼 뒤 결과 저장을 눌러 적용해요. 굴리는 동안은 수정할 수 없어요.</p><fieldset class="mdice-fields"><legend class="mdice-sr">숫자별 근력운동 결과 12개</legend><div class="mdice-edit-list"></div><button type="button" class="mdice-save">결과 저장</button></fieldset><p class="mdice-edit-status" role="status" aria-live="polite"></p></details><p class="mdice-storage" role="status" aria-live="polite"></p><p class="mdice-independent">주사위 전용 목록이에요. 룰렛 목록을 편집해도 바뀌지 않아요.</p><p class="mdice-safety">점프 없이 편안한 범위에서 천천히 해요. 스쿼트는 깊게 앉지 않아도 돼요. 벽·의자는 흔들리지 않는지 확인하고, 균형이 필요하면 벽을 짚어요. 숨을 참지 말고 아프면 멈춰요. 횟수와 강도는 사범님 지도에 맞춰 조절해요.</p></div></details>
    </div></aside>`;
    container.replaceChildren(root);
    const $ = selector => root.querySelector(selector);
    const stage = $('.mdice-stage'), lanes = $('.mdice-lanes');
    const rollButton = $('#rollBtn'), countButtons = Array.from(root.querySelectorAll('[data-dice-count]'));
    const equation = $('.mdice-equation'), exercise = $('.mdice-exercise'), status = $('[data-roll-status]');
    const editorFieldset = $('.mdice-fields'), saveButton = $('.mdice-save');
    const editStatus = $('.mdice-edit-status'), storageNote = $('.mdice-storage');
    const editorInputs = exercises.map((value, index) => {
      const label = doc.createElement('label');
      label.className = 'mdice-edit-row';
      const number = doc.createElement('span');
      number.textContent = String(index + 1).padStart(2, '0');
      const input = doc.createElement('textarea');
      input.className = 'mdice-edit-input';
      input.rows = 2;
      input.value = value;
      input.setAttribute('aria-label', `${index + 1}번 결과 운동명`);
      input.setAttribute('data-result-index', index);
      input.setAttribute('spellcheck', 'false');
      label.appendChild(number);
      label.appendChild(input);
      $('.mdice-edit-list').appendChild(label);
      return input;
    });

    function listen(target, type, listener) {
      target.addEventListener(type, listener);
      removers.push(() => target.removeEventListener(type, listener));
    }

    function showStorageState() {
      storageNote.textContent = [countStorageMessage, storageMessage || '수정한 뒤 결과 저장을 누르면 이 기기에 저장돼요.'].filter(Boolean).join(' ');
      storageNote.classList.toggle('mdice-storage-warning', storageProblem || !!countStorageMessage);
    }

    function renderMap() {
      const keys = Array.from({ length: count === 1 ? 6 : 11 }, (_, i) => i + (count === 1 ? 1 : 2));
      // Only numeric keys enter HTML. User-controlled labels always use textContent.
      $('tbody').innerHTML = keys.map(key => `<tr data-exercise-key="${key}"><th scope="row"><span class="mdice-number">${key}</span></th><td></td></tr>`).join('');
      root.querySelectorAll('[data-exercise-key]').forEach(row => {
        row.querySelector('td').textContent = exercises[Number(row.dataset.exerciseKey) - 1];
      });
      markResult(lastResultKey);
    }

    function saveLabels() {
      if (disposed || active || composing.size) return;
      const items = editorInputs.map(input => input.value);
      const invalid = items.findIndex(value => !value.trim());
      editorInputs.forEach((input, index) => input.setAttribute('aria-invalid', String(!items[index].trim())));
      if (invalid >= 0) {
        editStatus.textContent = `${invalid + 1}번 결과 운동명을 입력해 주세요. 빈 칸은 저장하거나 적용하지 않아요.`;
        editorInputs[invalid].focus();
        return;
      }
      exercises = items.slice();
      const nextSession = { items: items.slice(), unsaved: true };
      labelSessions.set(win, nextSession);
      try {
        win.localStorage.setItem(LABELS_STORAGE_KEY, JSON.stringify({ version: 1, items }));
        nextSession.unsaved = false;
        storageProblem = false;
        storageMessage = '결과 목록을 이 기기에 저장했어요.';
      } catch (_) {
        storageProblem = true;
        storageMessage = '저장에 실패했어요. 이 화면에는 적용했지만 새로고침하면 변경이 사라질 수 있어요.';
      }
      editStatus.textContent = '운동 대응표와 추첨 결과에 변경한 목록을 적용했어요.';
      renderMap();
      if (lastResultKey !== null) exercise.textContent = exercises[lastResultKey - 1];
      showStorageState();
    }

    function cancelAnimations() {
      animations.forEach(animation => { try { animation.cancel(); } catch (_) {} });
      animations.clear();
      if (fallbackTimer !== null) win.clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }

    function setBusy(busy) {
      root.setAttribute('aria-busy', String(busy));
      rollButton.disabled = busy || composing.size > 0;
      countButtons.forEach(button => { button.disabled = busy; });
      editorFieldset.disabled = busy;
      editorInputs.forEach(input => { input.disabled = busy; });
      saveButton.disabled = busy || composing.size > 0;
      rollButton.querySelector('span').textContent = busy ? '굴리는 중…' : '주사위 굴리기';
      stage.classList.toggle('mdice-is-rolling', busy);
    }

    function markResult(key) {
      root.querySelectorAll('[data-exercise-key]').forEach(row => {
        const selected = Number(row.dataset.exerciseKey) === key;
        row.classList.toggle('mdice-picked', selected);
        if (selected) row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current');
      });
    }

    function measure() {
      if (disposed) return;
      const rect = stage.getBoundingClientRect();
      const width = rect.width || stage.clientWidth || 320;
      const height = rect.height || stage.clientHeight || 330;
      if (geometry && Math.abs(geometry.width - width) < 1 && Math.abs(geometry.height - height) < 1 && geometry.count === count) return;
      // 전체화면 진입/종료처럼 굴리는 도중 무대 크기가 바뀌면 애니메이션을 즉시
      // 끝내지 않는다. 지금 궤적(옛 지오메트리)을 마치고 finish()에서 다시 잰다.
      if (active) return;
      geometry = geometryFor(width, height, count);
      stage.style.setProperty('--mdice-size', `${geometry.size}px`);
      stage.style.setProperty('--mdice-half', `${geometry.size / 2}px`);
    }

    function refreshCount() {
      countButtons.forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.diceCount) === count)));
      $('[data-choice-badge]').textContent = count === 1 ? '6가지 운동' : '11가지 운동';
      $('[data-count-guide]').textContent = count === 1 ? '눈 1–6으로 골라요.' : '두 눈의 합 2–12로 골라요.';
      $('[data-table-title]').textContent = count === 1 ? '눈 하나, 운동 하나' : '두 눈을 더해 골라요';
      $('[data-table-guide]').textContent = count === 1 ? '각 눈은 같은 확률로 나와요.' : '두 주사위는 각각 추첨해요. 가운데 합계가 더 자주 나와요.';
      $('[data-number-label]').textContent = count === 1 ? '눈' : '합계';
      $('[data-table-caption]').textContent = count === 1 ? '주사위 1개: 눈 1부터 6까지의 운동 대응표' : '주사위 2개: 합계 2부터 12까지의 운동 대응표';
      lastResultKey = null;
      renderMap();
      lanes.innerHTML = Array.from({ length: count }, (_, i) => `<div class="mdice-lane"><div class="mdice-shadow"></div><div class="mdice-body"><div class="mdice-camera"><div class="mdice-cube mdice-cube-${i + 1}">${FACES.map(faceHTML).join('')}</div></div></div></div>`).join('');
      lanes.style.gridTemplateColumns = `repeat(${count}, minmax(0, 1fr))`;
      dice = Array.from(lanes.querySelectorAll('.mdice-lane'), lane => ({
        body: lane.querySelector('.mdice-body'), rotor: lane.querySelector('.mdice-cube'),
        shadow: lane.querySelector('.mdice-shadow'), pose: { ...FRONT[1] }
      }));
      dice.forEach(die => { die.rotor.style.transform = rotationCSS(die.pose); });
      stage.setAttribute('aria-label', `주사위 ${count}개, 준비 상태. 아직 추첨하지 않았어요.`);
      equation.textContent = '어떤 운동이 나올까요?';
      $('.mdice-result-label').textContent = count === 2 ? '합계' : '눈';
      $('.mdice-sum').textContent = '—';
      exercise.textContent = '주사위를 굴려 시작해요.';
      status.textContent = '개수를 고른 뒤 버튼을 눌러요.';
      geometry = null;
      measure();
      $('.mdice-result')?.classList.remove('is-popup-open', 'is-winner-pop');
      setBusy(false);
    }

    function resetDiceVisual() {
      if (disposed) return;
      win.hideIfirstResultPopup?.(root);
      lastResultKey = null;
      markResult(null);
      $('.mdice-result')?.classList.remove('is-popup-open', 'is-winner-pop');
      equation.textContent = '어떤 운동이 나올까요?';
      $('.mdice-sum').textContent = '—';
      exercise.textContent = '주사위를 굴려 시작해요.';
      status.textContent = '개수를 고른 뒤 버튼을 눌러요.';
      stage.setAttribute('aria-label', `주사위 ${count}개, 준비 상태. 아직 추첨하지 않았어요.`);
    }

    function finish(run) {
      if (disposed || active !== run) return;
      active = null;
      run.plans.forEach((plan, index) => {
        const die = dice[index];
        die.pose = plan.end;
        die.rotor.style.transform = rotationCSS(plan.end);
        die.body.style.transform = 'translate3d(0px, 0px, 0px)';
        die.shadow.style.transform = 'translate(-50%, -50%)';
      });
      cancelAnimations();
      const result = resultFor(run.values);
      lastResultKey = result.key;
      equation.textContent = result.formula;
      $('.mdice-sum').textContent = String(result.key);
      exercise.textContent = exercises[result.key - 1];
      stage.setAttribute('aria-label', `${run.values.map((value, i) => `${i + 1}번째 주사위 ${value}`).join(', ')}. ${result.formula}.`);
      markResult(result.key);
      status.textContent = '결과가 나왔어요. 준비되면 한 번 더 굴려요.';
      setBusy(false);
      measure(); // 굴리는 동안 바뀐 무대 크기(전체화면 등)를 결과 후 반영
      const resBox = $('.mdice-result');
      if (resBox) {
        resBox.classList.remove('is-winner-pop');
        void resBox.offsetWidth;
        resBox.classList.add('is-winner-pop', 'is-popup-open');
      }
      if (root.getAttribute('data-dojang-focus-host') === 'true') {
        win.showIfirstResultPopup?.(root, exercises[result.key - 1], result.formula, '#2cbe7c', () => resetDiceVisual());
      }
      try { win.playGameSound?.('diceWin'); } catch (_) {}
      try { win.triggerGameFx?.('confetti', stage); } catch (_) {}
      // #rollBtn is intentionally retained for gamefx.js's delegated, muted-aware draw effect.
      // Do not create an AudioContext or duplicate that sound here.
    }

    function roll() {
      win.hideIfirstResultPopup?.(root);
      $('.mdice-result')?.classList.remove('is-popup-open', 'is-winner-pop');
      if (disposed || active || composing.size || doc.hidden) return;
      measure();
      const values = drawValues(count, win.crypto);
      const plans = values.map((value, index) => buildRoll(value, index, dice[index].pose, geometry));
      const run = { id: ++runId, values, plans };
      active = run;
      setBusy(true);
      lastResultKey = null;
      markResult(null);
      $('.mdice-result')?.classList.remove('is-winner-pop');
      try { win.playGameSound?.('diceRoll'); } catch (_) {}
      equation.textContent = '데굴데굴…';
      $('.mdice-sum').textContent = '…';
      exercise.textContent = count === 2 ? '두 눈을 더해 운동을 고르고 있어요.' : '오늘의 운동을 고르고 있어요.';
      status.textContent = '잠깐만요. 멈춘 뒤 개수와 결과 목록을 바꿀 수 있어요.';
      stage.setAttribute('aria-label', `주사위 ${count}개를 굴리는 중`);
      if (motion?.matches || dice.some(die => typeof die.rotor.animate !== 'function')) { finish(run); return; }
      const finished = [];
      try {
        plans.forEach((plan, index) => {
          const die = dice[index];
          const options = { duration: plan.duration, delay: plan.delay, easing: 'linear', fill: 'both' };
          for (const [element, frames] of [[die.body, plan.actor], [die.rotor, plan.rotation], [die.shadow, plan.shadow]]) {
            const animation = element.animate(frames, options);
            animations.add(animation);
            if (animation.finished?.then) finished.push(animation.finished);
          }
        });
        if (finished.length === count * 3) Promise.all(finished).then(() => finish(run)).catch(() => {});
        fallbackTimer = win.setTimeout(() => finish(run), Math.max(...plans.map(plan => plan.duration + plan.delay)) + 140);
      } catch (_) { finish(run); }
    }

    function cleanup() {
      if (disposed) return;
      disposed = true;
      active = null;
      runId++;
      cancelAnimations();
      composing.clear();
      removers.splice(0).forEach(remove => remove());
      resizeObserver?.disconnect();
      detachObserver?.disconnect();
      if (mounts.get(container) === cleanup) mounts.delete(container);
      root.remove();
    }

    listen(rollButton, 'click', roll);
    const resPopup = $('.mdice-result');
    if (resPopup) listen(resPopup, 'click', () => resPopup.classList.remove('is-popup-open'));
    listen(saveButton, 'click', saveLabels);
    editorInputs.forEach(input => {
      const showDraft = () => {
        if (disposed || active) return;
        input.setAttribute('aria-invalid', String(!input.value.trim()));
        editStatus.textContent = '아직 적용하지 않은 수정이에요. 결과 저장을 눌러 적용해요.';
      };
      listen(input, 'input', showDraft);
      listen(input, 'compositionstart', () => {
        if (disposed || active) return;
        composing.add(input);
        setBusy(false);
        editStatus.textContent = '한글 입력을 마친 뒤 저장하거나 굴려 주세요.';
      });
      listen(input, 'compositionend', () => {
        if (disposed || active) return;
        composing.delete(input);
        showDraft();
        setBusy(false);
      });
    });
    countButtons.forEach(button => listen(button, 'click', () => {
      if (disposed || active || button.disabled) return;
      const next = Number(button.dataset.diceCount);
      if (next === count) return;
      count = next;
      try { win.localStorage.setItem(STORAGE_KEY, String(count)); countStorageMessage = ''; }
      catch (_) { countStorageMessage = '주사위 개수를 저장하지 못했어요. 지금은 사용할 수 있지만 다시 열면 달라질 수 있어요.'; }
      showStorageState();
      refreshCount();
    }));
    // Leaving an app tab removes the root; the parent can also call the returned cleanup.
    // Hiding the browser tab cancels motion and settles immediately, so resuming is usable.
    listen(doc, 'visibilitychange', () => { if (doc.hidden && active) finish(active); });
    listen(win, 'pagehide', event => {
      if (event?.persisted) { if (active) finish(active); }
      else cleanup();
    });
    listen(win, 'resize', measure);
    if (motion) {
      const onMotion = () => { if (motion.matches && active) finish(active); };
      if (typeof motion.addEventListener === 'function') listen(motion, 'change', onMotion);
      else if (typeof motion.addListener === 'function') {
        motion.addListener(onMotion);
        removers.push(() => motion.removeListener(onMotion));
      }
    }
    if (typeof win.ResizeObserver === 'function') {
      resizeObserver = new win.ResizeObserver(measure);
      resizeObserver.observe(stage);
    }
    if (typeof win.MutationObserver === 'function') {
      detachObserver = new win.MutationObserver(() => { if (!root.isConnected) cleanup(); });
      detachObserver.observe(doc.documentElement, { childList: true, subtree: true });
    }
    mounts.set(container, cleanup);
    refreshCount();
    showStorageState();
    return cleanup;
  }

  if (global) global.MondayDice = Object.freeze({ mount });
  // Native node:test can verify the same geometry/path functions actually used by the UI.
  if (typeof module !== 'undefined' && module.exports) module.exports = {
    mount, FACES, FRONT, CAMERA, EXERCISES, PERSPECTIVE, STORAGE_KEY, LABELS_STORAGE_KEY,
    randomDie, drawValues, resultFor, rotatePoint, cornersFor, geometryFor, buildRoll, faceHTML
  };
})(typeof window !== 'undefined' ? window : null);
