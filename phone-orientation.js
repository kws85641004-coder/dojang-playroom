/* Loaded synchronously in the head: QR phones must not inherit the TV manifest. */
(() => {
  'use strict';
  const phone = location.pathname === '/join'
    || (location.pathname === '/' && new URLSearchParams(location.search).has('poomsaeJudge'));
  const rootManifest = document.querySelector('[data-room-manifest]');
  const phoneManifest = document.querySelector('[data-phone-manifest]');
  const sbManifest = document.querySelector('[data-sb-manifest]');
  // 새 스케치북(?new=1)에서 설치하면 설치 앱이 새 웹앱으로 바로 열리게
  // 스케치북 전용 manifest(start_url /?new=1)를 고른다. 옛 화면은 기존 manifest 유지.
  const sketchbook = !phone && location.pathname === '/'
    && new URLSearchParams(location.search).get('new') === '1';
  if (rootManifest) rootManifest.rel = (phone || sketchbook) ? 'alternate' : 'manifest';
  if (phoneManifest) phoneManifest.rel = phone ? 'manifest' : 'alternate';
  if (sbManifest) sbManifest.rel = sketchbook ? 'manifest' : 'alternate';
  if (!phone) return;

  let active = true, generation = 0, pending = false, message = '';
  const installed = () => {
    try {
      return window.matchMedia('(display-mode: standalone)').matches
        || window.matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
    } catch { return false; }
  };
  const fullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function paint() {
    document.querySelectorAll('[data-phone-orientation-status]').forEach(el => {
      if (el.textContent !== message) el.textContent = message;
    });
  }
  function limitation() {
    // One stable notice, not repeated alerts when the OS rejects a lock.
    message = '기기·브라우저 제한으로 세로 고정이 안 될 수 있어요. 휴대폰을 세로로 들고 기기 회전 잠금을 켜 주세요.';
    paint();
  }
  function unlock() { try { window.screen?.orientation?.unlock?.(); } catch {} }
  async function apply() {
    if (!active || document.visibilityState === 'hidden' || pending) return;
    const orientation = window.screen?.orientation;
    if (!orientation?.lock) { limitation(); return; }
    if (!fullscreen() && !installed()) { limitation(); return; }
    const gen = generation;
    pending = true;
    try {
      await orientation.lock('portrait');
      if (!active || gen !== generation) unlock();
      else { message = ''; paint(); }
    } catch { if (active && gen === generation) limitation(); }
    finally { pending = false; if (active && gen !== generation) apply(); }
  }
  async function enter() {
    if (!active) return;
    const gen = generation;
    const el = document.documentElement;
    const request = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!fullscreen() && request) {
      try { await request.call(el, { navigationUI: 'hide' }); }
      catch { try { if (active && gen === generation) await request.call(el); } catch {} }
    }
    if (!active || gen !== generation) { await exitFullscreen(); unlock(); return; }
    await apply();
  }
  async function exitFullscreen() {
    if (!fullscreen()) return;
    try {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) await exit.call(document);
    } catch {}
  }
  function stop() {
    active = false; generation++; message = ''; paint(); unlock();
    return exitFullscreen();
  }
  function start() { active = true; generation++; return apply(); }
  window.DojangPhoneOrientation = { apply, enter, start, stop, paint, isActive: () => active };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') apply(); });
  document.addEventListener('fullscreenchange', apply);
  document.addEventListener('webkitfullscreenchange', apply);
  document.addEventListener('DOMContentLoaded', apply, { once: true });
  window.addEventListener('pageshow', apply);
})();
