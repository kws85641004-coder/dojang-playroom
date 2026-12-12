/* 아이퍼스트 플레이룸 — 공기계 차량 실시간 GPS 송신기 */
(() => {
  'use strict';

  const STORAGE_KEY = 'ifirst_vehicle_tx_v1';
  const MIN_SEND_INTERVAL_MS = 1000;
  const HEARTBEAT_INTERVAL_MS = 4000;

  const $ = id => document.getElementById(id);
  const el = {
    connPill: $('vgConnPill'),
    colorDot: $('vgColorDot'),
    name: $('vgVehicleName'),
    memo: $('vgVehicleMemo'),
    speed: $('vgSpeed'),
    dist: $('vgDist'),
    acc: $('vgAcc'),
    battery: $('vgBattery'),
    toggleBtn: $('vgToggleBtn'),
    toggleText: $('vgToggleText'),
    tagGrid: $('vgTagGrid'),
    reconnectBtn: $('vgReconnectBtn'),
    errorReconnectBtn: $('vgErrorReconnectBtn'),
    dimBtn: $('vgDimBtn'),
    sendNowBtn: $('vgSendNowBtn'),
    pingCount: $('vgPingCount'),
    lastSent: $('vgLastSent'),
    wakeText: $('vgWakeText'),
    coords: $('vgCoords'),
    hint: $('vgHint'),
    vehicleCard: $('vgVehicleCard'),
    controlCard: $('vgControlCard'),
    errorCard: $('vgErrorCard'),
    errorMsg: $('vgErrorMsg'),
    dimOverlay: $('vgDimOverlay'),
    dimName: $('vgDimName'),
    dimSpeed: $('vgDimSpeed'),
    dimMeta: $('vgDimMeta')
  };

  const state = {
    id: '',
    token: '',
    vehicle: null,
    home: null,
    transmitting: false,
    watchId: null,
    heartbeatTimer: null,
    wakeLock: null,
    statusText: '운행 중',
    battery: null,
    charging: null,
    lastPos: null,
    lastSendAt: 0,
    sending: false,
    pendingPos: null,
    pingCount: 0,
    lastDimTap: 0,
    lastReconnectHandled: 0,
    remoteCheckTimer: null
  };

  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDistance(meters) {
    if (!Number.isFinite(meters)) return '—';
    return meters < 1000 ? `${Math.round(meters)}m` : `${(meters / 1000).toFixed(1)}km`;
  }

  function setConn(kind, text) {
    el.connPill.dataset.state = kind;
    el.connPill.textContent = text;
  }

  function showFatalError(msg) {
    el.errorMsg.textContent = msg;
    el.errorCard.hidden = false;
    el.controlCard.hidden = true;
    setConn('error', '연결 오류');
  }

  function readCredentials() {
    const params = new URLSearchParams(location.search);
    const qId = (params.get('id') || '').trim();
    const qToken = (params.get('token') || '').trim();
    if (qId && qToken) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: qId, token: qToken })); } catch (_) {}
      return { id: qId, token: qToken };
    }
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && saved.id && saved.token) return saved;
    } catch (_) {}
    return { id: '', token: '' };
  }

  async function initBattery() {
    if (typeof navigator.getBattery !== 'function') {
      el.battery.textContent = '미지원';
      return;
    }
    try {
      const bat = await navigator.getBattery();
      const paint = () => {
        state.battery = Math.round(bat.level * 100);
        state.charging = Boolean(bat.charging);
        el.battery.textContent = `${state.battery}%${state.charging ? ' ⚡' : ''}`;
      };
      paint();
      bat.addEventListener('levelchange', paint);
      bat.addEventListener('chargingchange', paint);
    } catch (_) {
      el.battery.textContent = '미지원';
    }
  }

  async function acquireWakeLock() {
    if (!state.transmitting || document.visibilityState !== 'visible') return;
    if (!navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') {
      el.wakeText.textContent = '브라우저 미지원 (기기 설정 확인)';
      return;
    }
    if (state.wakeLock) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!state.transmitting) { await lock.release().catch(() => {}); return; }
      state.wakeLock = lock;
      el.wakeText.textContent = '작동 중 (화면 꺼짐 방지)';
      lock.addEventListener('release', () => {
        if (state.wakeLock === lock) {
          state.wakeLock = null;
          el.wakeText.textContent = state.transmitting ? '재연결 대기 (화면 터치)' : '꺼짐';
        }
      });
    } catch (_) {
      el.wakeText.textContent = '화면을 터치하면 자동 유지돼요';
    }
  }

  function releaseWakeLock() {
    const lock = state.wakeLock;
    state.wakeLock = null;
    if (lock) lock.release().catch(() => {});
    el.wakeText.textContent = '꺼짐';
  }

  function updateLocalPositionUI(pos) {
    const { latitude, longitude, accuracy, speed } = pos.coords;
    const speedKmh = Number.isFinite(speed) && speed >= 0 ? Math.round(speed * 3.6) : null;
    el.speed.textContent = speedKmh !== null ? `${speedKmh} km/h` : '계산 중';
    el.acc.textContent = Number.isFinite(accuracy) ? `±${Math.round(accuracy)}m` : '—';
    el.coords.textContent = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    if (state.home && state.home.configured) {
      el.dist.textContent = formatDistance(haversineMeters(latitude, longitude, state.home.lat, state.home.lng));
    } else {
      el.dist.textContent = '도장 미설정';
    }
    if (el.dimSpeed) {
      el.dimSpeed.textContent = speedKmh !== null ? `${speedKmh} km/h` : '운행 중';
    }
  }

  async function sendPing(pos, force = false) {
    if (!pos || !state.id || !state.token) return;
    const now = Date.now();
    if (!force && (now - state.lastSendAt) < MIN_SEND_INTERVAL_MS) {
      state.pendingPos = pos;
      return;
    }
    if (state.sending) {
      state.pendingPos = pos;
      return;
    }
    state.sending = true;
    state.pendingPos = null;
    const { latitude, longitude, accuracy, speed, heading } = pos.coords;
    try {
      const res = await fetch(`/api/vehicles/${encodeURIComponent(state.id)}/ping`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Vehicle-Token': state.token
        },
        body: JSON.stringify({
          lat: latitude,
          lng: longitude,
          accuracy: Number.isFinite(accuracy) ? accuracy : null,
          speed: Number.isFinite(speed) && speed >= 0 ? speed : null,
          heading: Number.isFinite(heading) && heading >= 0 ? heading : null,
          battery: state.battery,
          charging: state.charging,
          statusText: state.statusText,
          source: 'gps'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `전송 실패 (${res.status})`);
      state.lastSendAt = Date.now();
      state.pingCount += 1;
      el.pingCount.textContent = `${state.pingCount}회`;
      const timeStr = new Date().toLocaleTimeString('ko-KR', { hour12: false });
      el.lastSent.textContent = `${timeStr} 전송 완료`;
      if (data.vehicle?.live?.speedKmh !== undefined) {
        el.speed.textContent = `${data.vehicle.live.speedKmh} km/h`;
        el.dimSpeed.textContent = `${data.vehicle.live.speedKmh} km/h`;
      }
      el.dimMeta.textContent = `${state.statusText} · 마지막 전송 ${timeStr} · 두 번 터치 시 해제`;
      if (data.reconnectRequestedAt && data.reconnectRequestedAt > state.lastReconnectHandled) {
        state.lastReconnectHandled = data.reconnectRequestedAt;
      }
      if (state.transmitting) setConn('live', '실시간 송신 중');
      el.hint.textContent = '도장 장비실 지도에 실시간 위치가 정상 표시되고 있어요.';
    } catch (err) {
      setConn('error', '전송 재시도 중');
      el.hint.textContent = `네트워크 일시 지연: ${err.message || '자동으로 다시 전송해요.'}`;
    } finally {
      state.sending = false;
      if (state.pendingPos && state.transmitting) {
        const queued = state.pendingPos;
        state.pendingPos = null;
        setTimeout(() => { if (state.transmitting) sendPing(queued, false); }, MIN_SEND_INTERVAL_MS);
      }
    }
  }

  function handleGeoError(err) {
    const messages = {
      1: '위치 권한이 거부되었어요. 브라우저 주소창 옆 자물쇠/권한에서 위치 허용을 켜 주세요.',
      2: 'GPS 위성 신호를 잡지 못했어요. 창가나 야외에서 잠시 기다려 주세요.',
      3: 'GPS 응답이 지연되고 있어요. 자동으로 다시 시도합니다.'
    };
    setConn('error', 'GPS 신호 대기');
    el.hint.textContent = messages[err?.code] || 'GPS 수신 상태를 확인해 주세요.';
  }

  function startTransmission() {
    if (!navigator.geolocation) {
      showFatalError('이 브라우저는 GPS 위치 기능을 지원하지 않아요. Chrome 또는 Safari로 열어 주세요.');
      return;
    }
    state.transmitting = true;
    el.toggleBtn.dataset.active = 'true';
    el.toggleText.textContent = '실시간 송신 중 · 누르면 중지';
    el.dimBtn.disabled = false;
    setConn('live', 'GPS 수신 중…');
    acquireWakeLock();

    state.watchId = navigator.geolocation.watchPosition(
      pos => {
        state.lastPos = pos;
        updateLocalPositionUI(pos);
        sendPing(pos, false);
      },
      handleGeoError,
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );

    clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = setInterval(() => {
      if (!state.transmitting) return;
      if (state.lastPos && (Date.now() - state.lastSendAt) >= HEARTBEAT_INTERVAL_MS) {
        sendPing(state.lastPos, true);
      }
    }, 5000);
  }

  function stopTransmission() {
    state.transmitting = false;
    if (state.watchId !== null) {
      navigator.geolocation.clearWatch(state.watchId);
      state.watchId = null;
    }
    clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = null;
    releaseWakeLock();
    el.dimOverlay.hidden = true;
    el.toggleBtn.dataset.active = 'false';
    el.toggleText.textContent = '실시간 위치 송신 시작';
    el.dimBtn.disabled = true;
    setConn('paused', '송신 일시정지');
    el.hint.textContent = '송신이 일시정지되었어요. 출발할 때 위 버튼을 눌러 다시 시작해 주세요.';
  }

  async function reconnectTransmitter(fromTablet = false) {
    if (!state.id || !state.token) {
      const creds = readCredentials();
      state.id = creds.id;
      state.token = creds.token;
    }
    if (!state.id || !state.token) {
      showFatalError('등록된 차량 링크가 없어요. 도장 장비실 → 차량 위치 추적에서 해당 차량의 QR 코드를 스캔해 주세요.');
      return;
    }
    el.errorCard.hidden = true;
    el.vehicleCard.hidden = false;
    el.controlCard.hidden = false;
    setConn('live', '다시 접속 중…');
    el.hint.textContent = fromTablet
      ? '도장 태블릿에서 재접속 신호를 받아 GPS를 다시 연결하고 있어요…'
      : '서버와 GPS 신호를 다시 연결하고 있어요…';
    try {
      const res = await fetch(`/api/vehicles/${encodeURIComponent(state.id)}/transmitter?token=${encodeURIComponent(state.token)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '차량 재접속에 실패했어요.');
      state.vehicle = data.vehicle;
      state.home = data.home;
      if (data.reconnectRequestedAt) state.lastReconnectHandled = data.reconnectRequestedAt;
      el.name.textContent = data.vehicle.name;
      el.dimName.textContent = data.vehicle.name;
      el.memo.textContent = data.vehicle.memo || '아이퍼스트 태권도 차량 실시간 송신기';
      el.toggleBtn.disabled = false;
      el.sendNowBtn.disabled = false;
      stopTransmission();
      startTransmission();
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          pos => { state.lastPos = pos; updateLocalPositionUI(pos); sendPing(pos, true); },
          () => {},
          { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
        );
      }
    } catch (err) {
      setConn('error', '재접속 대기');
      el.hint.textContent = `${err.message || '연결을 확인해 주세요.'} (다시 접속 버튼을 눌러 재시도할 수 있어요)`;
    }
  }

  function startRemoteReconnectWatcher() {
    clearInterval(state.remoteCheckTimer);
    state.remoteCheckTimer = setInterval(async () => {
      if (!state.id || !state.token || state.sending) return;
      try {
        const res = await fetch(`/api/vehicles/${encodeURIComponent(state.id)}/transmitter?token=${encodeURIComponent(state.token)}`);
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (data.reconnectRequestedAt && data.reconnectRequestedAt > state.lastReconnectHandled) {
          state.lastReconnectHandled = data.reconnectRequestedAt;
          reconnectTransmitter(true);
        }
      } catch (_) {}
    }, 8000);
  }

  function bindEvents() {
    el.reconnectBtn?.addEventListener('click', () => reconnectTransmitter(false));
    el.errorReconnectBtn?.addEventListener('click', () => reconnectTransmitter(false));
    el.toggleBtn.addEventListener('click', () => {
      if (state.transmitting) stopTransmission();
      else startTransmission();
    });

    el.tagGrid.addEventListener('click', e => {
      const btn = e.target.closest('[data-vg-tag]');
      if (!btn) return;
      state.statusText = btn.dataset.vgTag;
      el.tagGrid.querySelectorAll('[data-vg-tag]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      if (state.lastPos) sendPing(state.lastPos, true);
    });

    el.sendNowBtn.addEventListener('click', () => {
      if (!navigator.geolocation) return;
      el.hint.textContent = '현재 GPS 위치를 확인하고 있어요…';
      navigator.geolocation.getCurrentPosition(
        pos => {
          state.lastPos = pos;
          updateLocalPositionUI(pos);
          sendPing(pos, true);
        },
        handleGeoError,
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
      );
    });

    el.dimBtn.addEventListener('click', () => {
      if (!state.transmitting) return;
      el.dimOverlay.hidden = false;
    });

    el.dimOverlay.addEventListener('click', () => {
      const now = Date.now();
      if (now - state.lastDimTap < 450) {
        el.dimOverlay.hidden = true;
        state.lastDimTap = 0;
      } else {
        state.lastDimTap = now;
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.transmitting) acquireWakeLock();
    });
    document.addEventListener('pointerdown', () => {
      if (state.transmitting && !state.wakeLock) acquireWakeLock();
    }, { passive: true });
  }

  async function boot() {
    initBattery();
    bindEvents();
    const creds = readCredentials();
    if (!creds.id || !creds.token) {
      showFatalError('등록된 차량 링크가 없어요. 도장 장비실 → 차량 위치 추적에서 해당 차량의 QR 코드를 스캔해 주세요.');
      return;
    }
    state.id = creds.id;
    state.token = creds.token;
    try {
      const res = await fetch(`/api/vehicles/${encodeURIComponent(state.id)}/transmitter?token=${encodeURIComponent(state.token)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '차량 인증에 실패했어요.');
      state.vehicle = data.vehicle;
      state.home = data.home;
      el.name.textContent = data.vehicle.name;
      el.dimName.textContent = data.vehicle.name;
      el.memo.textContent = data.vehicle.memo || '아이퍼스트 태권도 차량 실시간 송신기';
      el.colorDot.style.background = data.vehicle.color || '#38bdf8';
      el.colorDot.style.boxShadow = `0 0 14px ${data.vehicle.color || '#38bdf8'}`;
      el.vehicleCard.style.borderTopColor = data.vehicle.color || '#dc2626';
      el.toggleBtn.disabled = false;
      el.sendNowBtn.disabled = false;
      document.title = `${data.vehicle.name} GPS — 아이퍼스트 플레이룸`;
      if (data.reconnectRequestedAt) state.lastReconnectHandled = data.reconnectRequestedAt;
      startRemoteReconnectWatcher();
      // QR 스캔 즉시 1초 실시간 GPS 자동 연결·송신 시작
      startTransmission();
    } catch (err) {
      showFatalError(err.message || '차량 연결 정보를 확인하지 못했어요. 장비실 QR 코드를 다시 스캔해 주세요.');
    }
  }

  boot();
})();
