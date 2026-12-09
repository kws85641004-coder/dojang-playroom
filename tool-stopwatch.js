/* Dedicated class stopwatch. Reuses the shared clock audio and navigation lifecycle. */
(() => {
  'use strict';
  let activeClose = null;
  const format = ms => {
    const value = Math.max(0, ms);
    const seconds = Math.floor(value / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.${String(Math.floor(value / 10) % 100).padStart(2, '0')}`;
  };
  const phaseLabel = phase => phase === 'start' ? '시작!' : phase === 'gap' ? '1초 대기' : '준비…';
  function close() { const fn = activeClose; activeClose = null; fn?.(); }
  function mount(host) {
    close();
    let disposed = false, ticker = null, running = false, preparing = false;
    let elapsed = 0, startedAt = 0, laps = [], phase = '', preparationToken = 0;
    let cancelPreparation = null, fallbackTimer = null, resizeObserver = null, detachObserver = null;
    let lastLength = 0, lastVoice = 0;
    const root = document.createElement('section');
    root.className = 'ts-root';
    root.setAttribute('aria-label', '스톱워치');
    root.innerHTML = `<header class="ts-heading"><h2>스톱워치</h2></header>
      <div class="ts-layout">
        <div class="ts-display"><div class="ts-clock" role="timer" aria-live="off"><span class="ts-digits">0:00.00</span></div><p class="ts-phase" role="status" aria-live="polite"></p></div>
        <div class="ts-panel">
          <div class="ts-options"><span class="ts-mode">◷ 기록 재기</span><label class="ts-voice"><input type="checkbox" data-ts-voice checked><span>10초마다 음성</span></label></div>
          <div class="ts-actions"><button type="button" data-ts="toggle" class="ts-primary" data-suppress-game-speech>시작</button><button type="button" data-ts="lap" class="ts-lap" disabled>▦ 기록</button><button type="button" data-ts="reset" class="ts-reset">리셋</button></div>
          <section class="ts-records" aria-label="도착 기록"><h3>▦ 도착 기록 <span>(1등과의 차이)</span></h3><p class="ts-empty">시작한 뒤 한 명씩 도착할 때마다 기록을 눌러요.</p><ol class="ts-laps" aria-label="도착 기록"></ol></section>
          <p class="ts-hint"><kbd>Space</kbd> 시작·정지 <span>·</span> <kbd>L</kbd> 기록 <span>·</span> <kbd>R</kbd> 리셋</p>
        </div>
      </div>`;
    host.replaceChildren(root);
    const clock = root.querySelector('.ts-clock'), digits = root.querySelector('.ts-digits');
    const lapList = root.querySelector('.ts-laps'), empty = root.querySelector('.ts-empty');
    const toggle = root.querySelector('[data-ts="toggle"]'), lapButton = root.querySelector('[data-ts="lap"]');
    const phaseText = root.querySelector('.ts-phase'), voice = root.querySelector('[data-ts-voice]');
    const currentTime = () => running ? elapsed + performance.now() - startedAt : elapsed;
    function fitDigits() {
      if (disposed || !clock.clientWidth) return;
      const available = clock.clientWidth - 4;
      let low = 12, high = Math.min(440, Math.max(90, clock.clientHeight * 1.1));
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
      const text = format(current);
      digits.textContent = text;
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
      toggle.textContent = preparing ? `${phaseLabel(phase)} · 취소` : running ? '일시정지' : elapsed > 0 ? '계속하기' : '시작';
      toggle.setAttribute('aria-label', preparing ? '준비 취소' : toggle.textContent);
      toggle.classList.toggle('clock-preparing', preparing);
      lapButton.disabled = !running;
      phaseText.textContent = preparing ? (phase === 'gap' ? '준비 후 1초, 시작 안내가 끝나면 측정해요.' : phaseLabel(phase)) : running ? '측정 중' : elapsed > 0 ? '일시정지' : '';
      root.dataset.state = preparing ? 'preparing' : running ? 'running' : 'idle';
      paintClock();
    }
    function paintLaps() {
      empty.hidden = laps.length > 0;
      lapList.replaceChildren(...laps.map((lap, index) => {
        const item = document.createElement('li');
        const behindFirst = lap.total - (laps[laps.length - 1]?.total || 0);
        item.innerHTML = `<span>${laps.length - index}등</span><b>${format(lap.total)}</b><small>${behindFirst ? '+' + format(behindFirst) : '기준 기록'}</small>`;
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
      preparing = true; phase = 'ready';
      const token = preparationToken;
      const valid = () => !disposed && root.isConnected && preparing && token === preparationToken;
      const onPhase = next => { if (!valid()) return; phase = next; paintState(); };
      const onStart = () => {
        if (!valid()) return;
        preparing = false; phase = ''; cancelPreparation = null;
        // countUp primes the shared milestone state without replaying the start cue.
        window.clockAudio?.countUp?.(elapsed / 1000);
        lastVoice = Math.floor(elapsed / 10000) * 10;
        running = true; startedAt = performance.now();
        ticker = setInterval(paintClock, 40);
        paintState();
      };
      paintState();
      if (typeof window.clockAudio?.prepare === 'function') {
        const cancel = window.clockAudio.prepare(null, { gapMs: 1000, onPhase, onStart });
        if (valid()) cancelPreparation = cancel;
      } else {
        // Same ready / one-second silence / start staging if the audio module is unavailable.
        fallbackTimer = setTimeout(() => {
          onPhase('gap');
          fallbackTimer = setTimeout(() => {
            onPhase('start');
            fallbackTimer = setTimeout(onStart, 1000);
          }, 1000);
        }, 1000);
      }
    }
    function act(action) {
      if (disposed) return;
      if (action === 'toggle') {
        if (preparing) { cancelReady(); window.clockAudio?.stop?.(); paintState(); }
        else if (running) { elapsed = currentTime(); running = false; stopTicker(); window.clockAudio?.stop?.(); paintState(); }
        else begin();
      } else if (action === 'lap' && running) {
        const total = currentTime(), previous = laps[0]?.total || 0;
        laps.unshift({ total, split: total - previous });
        window.playGameSound?.('count'); paintLaps();
      } else if (action === 'reset') {
        cancelReady(); stopTicker(); window.clockAudio?.stop?.();
        running = false; elapsed = 0; startedAt = 0; laps = []; lastVoice = 0;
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
