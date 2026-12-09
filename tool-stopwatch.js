/* Standalone class stopwatch used by the coach toolbox. */
(() => {
  'use strict';
  let activeClose = null;
  const format = ms => {
    const centiseconds = Math.floor(Math.max(0, ms) / 10) % 100;
    const seconds = Math.floor(Math.max(0, ms) / 1000);
    const minutes = Math.floor(seconds / 60);
    return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}.${String(centiseconds).padStart(2, '0')}`;
  };
  function close() { const fn = activeClose; activeClose = null; fn?.(); }
  function mount(host) {
    close();
    let disposed = false, timer = null, running = false, elapsed = 0, startedAt = 0, laps = [];
    const root = document.createElement('section'); root.className = 'ts-root'; root.setAttribute('aria-label', '스톱워치');
    root.innerHTML = `<header class="ts-heading"><span class="ts-kicker">COACH TOOL · STOPWATCH</span><h2>스톱워치</h2><p>시작·정지와 구간 기록을 한 화면에서 확인해요.</p></header><div class="ts-clock" role="timer" aria-live="off">00:00.00</div><div class="ts-actions"><button type="button" data-ts="toggle" class="ts-primary">시작</button><button type="button" data-ts="lap" disabled>구간 기록</button><button type="button" data-ts="reset">초기화</button></div><ol class="ts-laps" aria-label="구간 기록"></ol>`;
    host.replaceChildren(root);
    const clock = root.querySelector('.ts-clock'), lapList = root.querySelector('.ts-laps');
    function paint() {
      const current = running ? elapsed + performance.now() - startedAt : elapsed;
      clock.textContent = format(current);
      root.querySelector('[data-ts="toggle"]').textContent = running ? '일시정지' : '시작';
      root.querySelector('[data-ts="lap"]').disabled = !running;
      lapList.replaceChildren(...laps.map((lap, index) => {
        const item = document.createElement('li'); item.innerHTML = `<span>구간 ${laps.length - index}</span><b>${format(lap.total)}</b><small>+${format(lap.split)}</small>`; return item;
      }));
    }
    function stopTicker() { if (timer !== null) clearInterval(timer); timer = null; }
    function onClick(event) {
      const button = event.target.closest('[data-ts]'); if (!button || !root.contains(button)) return;
      const action = button.dataset.ts;
      if (action === 'toggle') {
        if (running) { elapsed += performance.now() - startedAt; running = false; stopTicker(); }
        else { running = true; startedAt = performance.now(); timer = setInterval(paint, 40); }
        window.playGameSound?.(running ? 'start' : 'tap'); paint();
      } else if (action === 'lap' && running) {
        const total = elapsed + performance.now() - startedAt;
        const previous = laps[0]?.total || 0;
        laps.unshift({ total, split: total - previous });
        window.playGameSound?.('count'); paint();
      } else if (action === 'reset') {
        stopTicker(); running = false; elapsed = 0; startedAt = 0; laps = []; paint(); window.playGameSound?.('tap');
      }
    }
    root.addEventListener('click', onClick);
    function dispose() { if (disposed) return; disposed = true; stopTicker(); root.removeEventListener('click', onClick); root.remove(); if (activeClose === dispose) activeClose = null; }
    activeClose = dispose; paint(); return dispose;
  }
  window.ToolStopwatch = Object.freeze({ mount, close });
})();
