(function () {
  const STORAGE_KEY = 'dojang_elem_wifi_qr_v1';

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeWifiField(val) {
    return String(val || '').replace(/([\\;,:"])/g, '\\$1');
  }

  function buildWifiPayload(cfg) {
    const auth = cfg.security === 'nopass' ? 'nopass' : (cfg.security === 'WEP' ? 'WEP' : 'WPA');
    const ssid = escapeWifiField(cfg.ssid.trim());
    const pass = auth === 'nopass' ? '' : escapeWifiField(cfg.password || '');
    return `WIFI:T:${auth};S:${ssid};P:${pass};;`;
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ssid: String(parsed.ssid || ''),
          password: String(parsed.password || ''),
          security: ['WPA', 'WEP', 'nopass'].includes(parsed.security) ? parsed.security : 'WPA'
        };
      }
    } catch {}
    return { ssid: '', password: '', security: 'WPA' };
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch {}
  }

  function mount(host) {
    if (!host) return () => {};
    let cfg = loadConfig();
    let showPassword = false;
    let settingsOpen = !cfg.ssid.trim();
    let notice = '';

    function render() {
      const hasSsid = Boolean(cfg.ssid.trim());
      const qrSrc = hasSsid && typeof window.makeQrDataUrl === 'function'
        ? window.makeQrDataUrl(buildWifiPayload(cfg))
        : '';

      host.innerHTML = `
        <section class="wifi-qr-room">
          <header class="wifi-qr-head">
            <div>
              <span class="wifi-qr-kicker">장비실</span>
              <h2>📶 초등관 와이파이 QR</h2>
              <p>휴대폰 기본 카메라로 QR을 비추면 초등관 와이파이에 바로 연결돼요.</p>
            </div>
          </header>

          ${notice ? `<div class="wifi-qr-notice" role="status">${esc(notice)}</div>` : ''}

          <article class="wifi-qr-stage ${hasSsid ? 'is-open' : ''}">
            ${hasSsid ? `
              <div class="wifi-qr-frame">
                <img src="${qrSrc}" alt="초등관 와이파이 연결 QR 코드" width="320" height="320">
              </div>
              <div class="wifi-ssid-pill">
                <span>와이파이</span>
                <strong>${esc(cfg.ssid)}</strong>
              </div>
              <p class="wifi-stage-help">카메라로 QR을 비춘 뒤 화면에 뜨는 <b>“네트워크 연결”</b>을 누르면 바로 접속돼요.</p>
            ` : `
              <div class="wifi-locked-icon" aria-hidden="true">📶</div>
              <h3>초등관 와이파이를 먼저 등록해 주세요</h3>
              <p>아래 설정에서 와이파이 이름과 비밀번호를 한 번만 저장하면 바로 QR 코드가 나타나요.</p>
            `}
          </article>

          <details class="wifi-settings-card" ${settingsOpen ? 'open' : ''}>
            <summary>⚙️ 와이파이 설정</summary>
            <form class="wifi-settings-form" data-wifi-form>
              <label>
                <span>와이파이 이름 (SSID)</span>
                <input type="text" name="ssid" value="${esc(cfg.ssid)}" placeholder="예: 아이퍼스트_초등관" maxlength="64" required>
              </label>
              <label>
                <span>와이파이 비밀번호</span>
                <div class="wifi-pw-row">
                  <input type="${showPassword ? 'text' : 'password'}" name="password" value="${esc(cfg.password)}" placeholder="와이파이 비밀번호" maxlength="64" ${cfg.security === 'nopass' ? 'disabled' : ''}>
                  <button type="button" class="wifi-mini-btn" data-wifi-pw-toggle>${showPassword ? '숨김' : '보기'}</button>
                </div>
              </label>
              <label>
                <span>보안 방식</span>
                <select name="security">
                  <option value="WPA" ${cfg.security === 'WPA' ? 'selected' : ''}>WPA / WPA2 / WPA3 (일반)</option>
                  <option value="nopass" ${cfg.security === 'nopass' ? 'selected' : ''}>비밀번호 없음</option>
                  <option value="WEP" ${cfg.security === 'WEP' ? 'selected' : ''}>WEP</option>
                </select>
              </label>
              <div class="wifi-form-actions">
                <button type="submit" class="wifi-btn is-primary">저장하고 QR 보기</button>
              </div>
            </form>
          </details>
        </section>
      `;

      host.querySelector('[data-wifi-pw-toggle]')?.addEventListener('click', () => {
        showPassword = !showPassword;
        render();
      });
      host.querySelector('.wifi-settings-card')?.addEventListener('toggle', (e) => {
        settingsOpen = e.currentTarget.open;
      });
      host.querySelector('select[name="security"]')?.addEventListener('change', (e) => {
        const pwInput = host.querySelector('input[name="password"]');
        if (pwInput) pwInput.disabled = e.target.value === 'nopass';
      });
      host.querySelector('[data-wifi-form]')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const ssid = String(fd.get('ssid') || '').trim();
        const security = String(fd.get('security') || 'WPA');
        const password = security === 'nopass' ? '' : String(fd.get('password') || '');
        if (!ssid) {
          notice = '와이파이 이름(SSID)을 입력해 주세요.';
          render();
          return;
        }
        cfg = { ssid, password, security };
        saveConfig(cfg);
        settingsOpen = false;
        notice = `초등관 와이파이(${ssid}) QR을 저장했어요.`;
        render();
      });
    }

    render();
    return () => {};
  }

  window.DojangWifiQr = { mount };
})();
