(() => {
  'use strict';
  // QR participants get straight to scoring/sensors, not an install prompt.
  if (location.pathname !== '/' || new URLSearchParams(location.search).has('poomsaeJudge')) return;
  const standalone = matchMedia('(display-mode: standalone)');
  const dialog = document.getElementById('installHelp');
  let promptEvent = null;
  let installed = standalone.matches || navigator.standalone === true;
  let opening = false;
  function paint() {
    document.querySelectorAll('[data-install-app]').forEach(button => { button.hidden = installed; });
  }
  addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    if (!installed) promptEvent = event;
  });
  addEventListener('appinstalled', () => {
    installed = true;
    promptEvent = null;
    if (dialog?.open) dialog.close();
    paint();
  });
  standalone.addEventListener?.('change', event => {
    if (event.matches) { installed = true; paint(); }
  });
  document.addEventListener('click', async event => {
    const button = event.target.closest?.('[data-install-app]');
    if (!button || installed || opening) return;
    if (!promptEvent) { if (dialog && !dialog.open) dialog.showModal(); return; }
    const pending = promptEvent;
    promptEvent = null;
    opening = true;
    try {
      await pending.prompt();
      const choice = await pending.userChoice;
      if (choice?.outcome === 'accepted') { installed = true; paint(); }
    } catch {
      if (dialog && !dialog.open) dialog.showModal();
    } finally { opening = false; }
  });
  const main = document.getElementById('main');
  if (main) new MutationObserver(paint).observe(main, { childList: true });
  paint();
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
  }
})();
