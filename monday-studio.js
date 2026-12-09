/* Monday training arcade – two instruments share one stage and one navigation lifecycle. */
(() => {
  'use strict';
  let session = null;
  const icons = {
    wheel: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="1.9"/><path d="M12 3.5v6.2m7.4-2-5.3 3.1m5.3 5.5-5.3-3.1M12 14v6.5m-7.4-4.2 5.3-3.1m-5.3-5.5 5.3 3.1"/>',
    dice: '<path d="m12 2.8 8.1 4.8v9L12 21.2l-8.1-4.6v-9zM3.9 7.6l8.1 4.7 8.1-4.7M12 12.3v8.9"/><g fill="currentColor" stroke="none"><circle cx="12" cy="7.5" r="1.2"/><circle cx="6.8" cy="12.3" r=".85"/><circle cx="9.2" cy="16.6" r=".85"/><circle cx="17.5" cy="12.2" r=".85"/><circle cx="16.4" cy="14.5" r=".85"/><circle cx="15.3" cy="16.8" r=".85"/></g>'
  };
  const svg = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icons[name]}</svg>`;
  function close() {
    if(!session) return;
    session.unmount?.();
    session.abort.abort();
    session = null;
  }
  function mount(root, initialMode = 'wheel') {
    close();
    const abort = new AbortController();
    session = { abort, unmount: null, active: null };
    root.innerHTML = `
      <section class="md-studio" aria-labelledby="md-title">
        <header class="md-header">
          <div class="md-lead"><span class="md-stage-tag"><i aria-hidden="true"></i> STAGE 01 <span>/</span> MONDAY</span>
            <h1 id="md-title">오늘의 운동 뽑기</h1>
          </div>
          <div role="tablist" aria-label="운동 추첨 방식" class="md-switch">
            <button type="button" role="tab" id="md-tab-wheel" data-md-tab="wheel" aria-controls="md-mode-panel">${svg('wheel')}<span>룰렛</span></button>
            <button type="button" role="tab" id="md-tab-dice" data-md-tab="dice" aria-controls="md-mode-panel">${svg('dice')}<span>주사위</span></button>
          </div>
        </header>
        <div id="md-mode-panel" class="md-mode-panel" role="tabpanel" tabindex="0"></div>
      </section>`;
    const page = root.querySelector('.md-studio');
    const panel = root.querySelector('#md-mode-panel');
    const tabs = Array.from(root.querySelectorAll('[data-md-tab]'));
    function choose(mode) {
      if(!session || session.active === mode) return;
      session.unmount?.(); session.unmount = null; session.active = mode;
      page.dataset.mode = mode;
      tabs.forEach(tab => {
        const selected = tab.dataset.mdTab === mode;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
      });
      panel.setAttribute('aria-labelledby', `md-tab-${mode}`);
      panel.replaceChildren();
      session.unmount = (mode === 'wheel' ? window.MondayWheel : window.MondayDice).mount(panel);
    }
    tabs.forEach((tab,index) => {
      tab.addEventListener('click', () => choose(tab.dataset.mdTab), {signal:abort.signal});
      tab.addEventListener('keydown', event => {
        let next;
        switch(event.key) {
          case 'ArrowLeft': case 'ArrowRight': next=1-index;break;
          case 'Home': next=0; break;
          case 'End': next=tabs.length-1; break;
          default: return;
        }
        event.preventDefault();tabs[next].focus();choose(tabs[next].dataset.mdTab);
      }, {signal:abort.signal});
    });
    choose(initialMode === 'dice' ? 'dice' : 'wheel');
  }
  window.MondayStudio = Object.freeze({mount,close});
})();
