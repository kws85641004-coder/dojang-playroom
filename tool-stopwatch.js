/* Dedicated class stopwatch. Reuses the shared clock audio and navigation lifecycle. */
(() => {
  'use strict';
  let activeClose = null;
  const DECIMALS_KEY = 'dojang-playroom.stopwatch-decimals.v1';
  const format = (ms, withDecimals = false) => {
    const value = Math.max(0, ms);
    const seconds = Math.floor(value / 1000);
    const base = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    return withDecimals ? `${base}.${String(Math.floor(value / 10) % 100).padStart(2, '0')}` : base;
  };
  const phaseLabel = phase => phase === 'start' ? '시작!' : phase === 'gap' ? '준비 중' : '준비…';
  function close() { const fn = activeClose; activeClose = null; fn?.(); }
  function mount(host) {
    close();
    let disposed = false, ticker = null, running = false, preparing = false;
    let elapsed = 0, startedAt = 0, laps = [], phase = '', preparationToken = 0;
    let cancelPreparation = null, fallbackTimer = null, resizeObserver = null, detachObserver = null;
    let lastLength = 0, lastVoice = 0;
    let showDecimals = false;
    try { showDecimals = window.localStorage.getItem(DECIMALS_KEY) === '1'; } catch (_) {}
    const root = document.createElement('section');
    root.className = 'ts-root';
    root.setAttribute('aria-label', '스톱워치');
    root.innerHTML = `<header class="ts-heading"><h2>스톱워치</h2></header>
      <div class="ts-layout">
        <div class="ts-display"><div class="ts-clock" role="timer" aria-live="off"><span class="ts-digits">00:00</span></div><p class="ts-phase" role="status" aria-live="polite"></p></div>
        <div class="ts-panel">
          <div class="ts-options"><label class="ts-voice"><input type="checkbox" data-ts-voice checked><span>10초마다 음성</span></label><button type="button" data-ts="decimals" class="ts-decimals" aria-pressed="false">소수점 OFF</button></div>
          <div class="ts-actions"><button type="button" data-ts="toggle" class="ts-primary" data-suppress-game-speech>시작</button><button type="button" data-ts="lap" class="ts-lap" disabled>▦ 기록</button><button type="button" data-ts="finish" class="ts-finish" disabled>종료</button><button type="button" data-ts="reset" class="ts-reset">리셋</button></div>
          <p class="ts-hint"><kbd>Space</kbd> 시작·정지 <span>·</span> <kbd>L</kbd> 기록 <span>·</span> <kbd>R</kbd> 리셋</p>
        </div>
        <section class="ts-records" aria-label="도착 기록"><h3>▦ 도착 기록 <span>(1등과의 차이)</span></h3><p class="ts-empty">시작한 뒤 한 명씩 도착할 때마다 기록을 눌러요.</p><ol class="ts-laps" aria-label="도착 기록"></ol></section>
      </div>`;
    host.replaceChildren(root);
    const clock = root.querySelector('.ts-clock'), digits = root.querySelector('.ts-digits');
    const lapList = root.querySelector('.ts-laps'), empty = root.querySelector('.ts-empty');
    const toggle = root.querySelector('[data-ts="toggle"]'), lapButton = root.querySelector('[data-ts="lap"]'), finishButton = root.querySelector('[data-ts="finish"]'), decButton = root.querySelector('[data-ts="decimals"]');
    const phaseText = root.querySelector('.ts-phase'), voice = root.querySelector('[data-ts-voice]');
    const currentTime = () => running ? elapsed + performance.now() - startedAt : elapsed;
    function fitDigits() {
      if (disposed || !clock.clientWidth) return;
      const available = clock.clientWidth - 4;
      const inFocus = Boolean(root.closest('[data-dojang-focus-host="true"]') && document.body.classList.contains('dojang-focus-mode'));
      let low = 12, high = inFocus ? Math.min(600, Math.max(180, clock.clientHeight * 1.35)) : Math.min(440, Math.max(90, clock.clientHeight * 1.1));
      // Measure the actual loaded font, including longer minute counts, rather than viewport estimates.
      for (let i = 0; i < 10; i++) {
        const size = (low + high) / 2;
        digits.style.fontSize = `${size}px`;
        if (digits.getBoundingClientRect().width <= available) low = size; else high = size;
      }
      digits.style.fontSize = `${Math.floor(low)}px`;
    }
    function paintClock() {
      const current = currentTime();
      const text = format(current, showDecimals);
      digits.textContent = text;
      digits.classList.toggle('is-decimal', showDecimals);
      if (text.length !== lastLength) { lastLength = text.length; fitDigits(); }
      if (running && voice.checked) {
        const milestone = Math.floor(current / 10000) * 10;
        if (milestone >= 10 && milestone > lastVoice) {
          lastVoice = milestone;
          window.clockAudio?.elapsed?.(milestone);
        }
      }
    }
    function paintState() {
      toggle.textContent = preparing || running ? '일시정지' : elapsed > 0 ? '계속하기' : '시작';
      toggle.setAttribute('aria-label', toggle.textContent);
      toggle.classList.toggle('clock-preparing', preparing);
      lapButton.disabled = !running;
      if (finishButton) finishButton.disabled = !running && elapsed <= 0;
      if (decButton) {
        decButton.setAttribute('aria-pressed', String(showDecimals));
        decButton.textContent = showDecimals ? '소수점 ON' : '소수점 OFF';
      }
      phaseText.textContent = preparing ? (phase === 'gap' ? '준비 음성이 끝났어요 · 시작 안내를 기다려요.' : phaseLabel(phase)) : running ? '측정 중' : elapsed > 0 ? '일시정지' : '';
      root.dataset.state = preparing ? 'preparing' : running ? 'running' : 'idle';
      paintClock();
    }
    function paintLaps() {
      empty.hidden = laps.length > 0;
      lapList.replaceChildren(...laps.map((lap, index) => {
        const item = document.createElement('li');
        const behindFirst = lap.total - (laps[laps.length - 1]?.total || 0);
        item.innerHTML = `<span>${laps.length - index}등</span><b>${format(lap.total, showDecimals)}</b><small>${behindFirst ? '+' + format(behindFirst, showDecimals) : '기준 기록'}</small>`;
        return item;
      }));
    }
    function stopTicker() { if (ticker !== null) clearInterval(ticker); ticker = null; }
    function cancelReady() {
      preparationToken++;
      preparing = false; phase = '';
      const cancel = cancelPreparation; cancelPreparation = null;
      cancel?.();
      clearTimeout(fallbackTimer); fallbackTimer = null;
    }
    function begin() {
      cancelReady();
      if (disposed || !root.isConnected) return;
      // Cues run alongside measurement; their duration is not elapsed time.
      running = true; startedAt = performance.now();
      stopTicker(); ticker = setInterval(paintClock, 40);
      paintState();
      window.clockAudio?.countUp?.(elapsed / 1000);
      lastVoice = Math.floor(elapsed / 10000) * 10;
    }
    function prepareStart() {
      if (disposed || preparing || running) return;
      preparing = true; phase = 'ready'; paintState();
      const token = ++preparationToken;
      const onPhase = value => { if (disposed || !preparing || token !== preparationToken) return; phase = value; paintState(); };
      const onStart = () => { if (disposed || !preparing || token !== preparationToken) return; begin(); };
      try {
        if (typeof window.clockAudio?.prepare === 'function') {
          cancelPreparation = window.clockAudio.prepare(null, {gapMs:1000,startText:'시작',startOnSpeechBegin:true,onPhase,onStart});
        } else fallbackTimer = setTimeout(onStart, 3000);
      } catch { fallbackTimer = setTimeout(onStart, 3000); }
    }
    function act(action) {
      if (disposed) return;
      if (action === 'toggle') {
        if (preparing) { cancelReady(); window.clockAudio?.stop?.(); paintState(); }
        else if (running) { elapsed = currentTime(); running = false; stopTicker(); window.clockAudio?.stop?.(); paintState(); }
        else prepareStart();
      } else if (action === 'lap' && running) {
        const total = currentTime(), previous = laps[0]?.total || 0;
        laps.unshift({ total, split: total - previous });
        window.playGameSound?.('count'); paintLaps();
      } else if (action === 'finish') {
        if (running) elapsed = currentTime();
        cancelReady(); stopTicker(); window.clockAudio?.stop?.();
        running = false; paintState();
        const lapsHtml = laps.length
          ? `<ol class="ifirst-popup-rank-list">${laps.slice(0, 8).map((lap, idx) => {
            const behind = lap.total - (laps[laps.length - 1]?.total || 0);
            return `<li><b>${laps.length - idx}등</b><span>${format(lap.total, showDecimals)}</span><small>${behind ? '+' + format(behind, showDecimals) : '기준 기록'}</small></li>`;
          }).join('')}</ol>`
          : '';
        window.showIfirstResultPopup?.(
          root,
          format(elapsed, showDecimals),
          laps.length ? `도착 기록 ${laps.length}명` : '스톱워치 측정 완료',
          '#4285ff',
          () => act('reset'),
          { extraHtml: lapsHtml }
        );
      } else if (action === 'reset') {
        cancelReady(); stopTicker(); window.clockAudio?.stop?.();
        running = false; elapsed = 0; startedAt = 0; laps = []; lastVoice = 0;
        window.hideIfirstResultPopup?.(root);
        paintState(); paintLaps(); window.playGameSound?.('tap');
      } else if (action === 'decimals') {
        showDecimals = !showDecimals;
        try { window.localStorage.setItem(DECIMALS_KEY, showDecimals ? '1' : '0'); } catch (_) {}
        paintState(); paintLaps(); window.playGameSound?.('tap');
      }
    }
    function onClick(event) {
      const button = event.target.closest('[data-ts]');
      if (button && root.contains(button)) act(button.dataset.ts);
    }
    function onKey(event) {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || !root.isConnected) return;
      if (event.target.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;
      const action = event.code === 'Space' ? 'toggle' : event.key.toLowerCase() === 'l' ? 'lap' : event.key.toLowerCase() === 'r' ? 'reset' : null;
      if (action) { event.preventDefault(); act(action); }
    }
    function onVoiceChange() { lastVoice = Math.floor(currentTime() / 10000) * 10; }
    root.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    voice.addEventListener('change', onVoiceChange);
    window.addEventListener('resize', fitDigits);
    function dispose() {
      if (disposed) return;
      disposed = true;
      cancelReady(); stopTicker(); window.clockAudio?.stop?.();
      resizeObserver?.disconnect(); detachObserver?.disconnect();
      root.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
      voice.removeEventListener('change', onVoiceChange);
      window.removeEventListener('resize', fitDigits);
      window.removeEventListener('pagehide', dispose);
      root.remove();
      if (activeClose === dispose) activeClose = null;
    }
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(fitDigits); resizeObserver.observe(clock);
    }
    if (typeof MutationObserver === 'function') {
      detachObserver = new MutationObserver(() => { if (!root.isConnected) dispose(); });
      detachObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
    document.fonts?.ready.then(() => { if (!disposed) fitDigits(); });
    window.addEventListener('pagehide', dispose);
    activeClose = dispose; paintState(); paintLaps(); return dispose;
  }
  window.ToolStopwatch = Object.freeze({ mount, close });
})();
