/* iFirst Playroom — Real-Time Vehicle GPS Tracker UI + Zero-Dependency Interactive Map Engine */
(function (global) {
  'use strict';

  const COLORS = ['#38bdf8', '#fbbf24', '#34d399', '#f472b6', '#a78bfa', '#fb923c', '#f87171', '#2dd4bf'];
  const TILE_LAYERS = {
    korean: {
      label: '한글 지도',
      url: (z, x, y) => `https://mt1.google.com/vt/lyrs=m&hl=ko&x=${x}&y=${y}&z=${z}`,
      fallback: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`
    },
    hybrid: {
      label: '한글 위성',
      url: (z, x, y) => `https://mt1.google.com/vt/lyrs=y&hl=ko&x=${x}&y=${y}&z=${z}`,
      fallback: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`
    },
    osm: {
      label: 'OSM 한글',
      url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
      fallback: null
    }
  };

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showToast._tm);
    showToast._tm = setTimeout(() => t.classList.remove('show'), 3400);
  }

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
    if (meters < 1000) return `${Math.round(meters)}m`;
    return `${(meters / 1000).toFixed(1)}km`;
  }

  function formatEta(meters, speedKmh) {
    if (!Number.isFinite(meters)) return '';
    if (meters < 80) return '도장 도착 임박';
    const effectiveSpeed = Math.max(18, Math.min(45, speedKmh > 6 ? speedKmh : 24));
    const minutes = Math.max(1, Math.round((meters / 1000) / effectiveSpeed * 60));
    return `약 ${minutes}분`;
  }

  function formatAge(updatedAt) {
    if (!updatedAt) return '수신 대기';
    const sec = Math.max(0, Math.floor((Date.now() - updatedAt) / 1000));
    if (sec < 5) return '방금 전';
    if (sec < 60) return `${sec}초 전`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}분 전`;
    const hr = Math.floor(min / 60);
    return `${hr}시간 전`;
  }

  function classifyStatus(vehicle) {
    const live = vehicle?.live;
    if (!live || !live.updatedAt) return { key: 'offline', label: '대기 중' };
    const age = Date.now() - live.updatedAt;
    if (age <= 45000) {
      return (live.speedKmh || 0) >= 3
        ? { key: 'live', label: '운행 중' }
        : { key: 'stopped', label: '정차 중' };
    }
    if (age <= 180000) return { key: 'delayed', label: '신호 지연' };
    return { key: 'offline', label: '신호 끊김' };
  }

  function transmitterUrl(vehicle) {
    const url = new URL('/vehicle-gps', global.location.origin);
    url.searchParams.set('id', vehicle.id);
    url.searchParams.set('token', vehicle.token);
    return url.href;
  }

  /* =========================================================
     Zero-Dependency Interactive Web Mercator Slippy Map Engine
     ========================================================= */
  class InteractiveMap {
    constructor(stageEl, options = {}) {
      this.stage = stageEl;
      this.onUserPan = options.onUserPan || (() => {});
      this.onMapClick = options.onMapClick || (() => {});
      this.onSelectVehicle = options.onSelectVehicle || (() => {});
      this.layerKey = options.layerKey || 'voyager';
      this.centerLat = options.lat ?? 37.5665;
      this.centerLng = options.lng ?? 126.9780;
      this.zoom = options.zoom ?? 16;
      this.minZoom = 11;
      this.maxZoom = 18;
      this.tileCache = new Map();
      this.lastHome = null;
      this.lastVehicles = [];
      this.selectedId = null;

      this.stage.innerHTML = `
        <div class="vt-tile-grid-fallback"></div>
        <div class="vt-tile-layer"></div>
        <svg class="vt-svg-layer" aria-hidden="true"></svg>
        <div class="vt-marker-layer"></div>
      `;
      this.tileLayer = this.stage.querySelector('.vt-tile-layer');
      this.svgLayer = this.stage.querySelector('.vt-svg-layer');
      this.markerLayer = this.stage.querySelector('.vt-marker-layer');

      this._bindEvents();
      this.resizeObserver = global.ResizeObserver ? new ResizeObserver(() => this.render()) : null;
      this.resizeObserver?.observe(this.stage);
    }

    _worldSize(z = this.zoom) {
      return 256 * Math.pow(2, z);
    }

    latLngToWorld(lat, lng, z = this.zoom) {
      const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
      const sin = Math.sin((clampedLat * Math.PI) / 180);
      const size = this._worldSize(z);
      const x = ((lng + 180) / 360) * size;
      const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size;
      return { x, y };
    }

    worldToLatLng(x, y, z = this.zoom) {
      const size = this._worldSize(z);
      const lng = (x / size) * 360 - 180;
      const n = Math.PI - (2 * Math.PI * y) / size;
      const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
      return { lat: Math.max(-85, Math.min(85, lat)), lng: ((lng + 540) % 360) - 180 };
    }

    latLngToScreen(lat, lng) {
      const w = this.stage.clientWidth || 1280;
      const h = this.stage.clientHeight || 680;
      const c = this.latLngToWorld(this.centerLat, this.centerLng);
      const p = this.latLngToWorld(lat, lng);
      return { x: w / 2 + (p.x - c.x), y: h / 2 + (p.y - c.y) };
    }

    screenToLatLng(sx, sy) {
      const w = this.stage.clientWidth || 1280;
      const h = this.stage.clientHeight || 680;
      const c = this.latLngToWorld(this.centerLat, this.centerLng);
      return this.worldToLatLng(c.x + (sx - w / 2), c.y + (sy - h / 2));
    }

    metersPerPixel() {
      return (156543.03392 * Math.cos((this.centerLat * Math.PI) / 180)) / Math.pow(2, this.zoom);
    }

    setView(lat, lng, zoom) {
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        this.centerLat = Math.max(-85, Math.min(85, lat));
        this.centerLng = lng;
      }
      if (Number.isFinite(zoom)) {
        this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, Math.round(zoom)));
      }
      this.render();
    }

    setLayer(layerKey) {
      if (!TILE_LAYERS[layerKey]) return;
      this.layerKey = layerKey;
      this.tileLayer.replaceChildren();
      this.tileCache.clear();
      this.render();
    }

    fitPoints(points) {
      const valid = points.filter(p => Number.isFinite(p?.lat) && Number.isFinite(p?.lng));
      if (!valid.length) return;
      if (valid.length === 1) {
        this.setView(valid[0].lat, valid[0].lng, 16);
        return;
      }
      let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
      for (const p of valid) {
        minLat = Math.min(minLat, p.lat);
        maxLat = Math.max(maxLat, p.lat);
        minLng = Math.min(minLng, p.lng);
        maxLng = Math.max(maxLng, p.lng);
      }
      const cLat = (minLat + maxLat) / 2;
      const cLng = (minLng + maxLng) / 2;
      const w = Math.max(320, (this.stage.clientWidth || 1200) - 180);
      const h = Math.max(240, (this.stage.clientHeight || 640) - 180);
      let chosen = 16;
      for (let z = 17; z >= this.minZoom; z--) {
        const p1 = this.latLngToWorld(maxLat, minLng, z);
        const p2 = this.latLngToWorld(minLat, maxLng, z);
        if (Math.abs(p2.x - p1.x) <= w && Math.abs(p2.y - p1.y) <= h) {
          chosen = z;
          break;
        }
        chosen = z;
      }
      this.setView(cLat, cLng, chosen);
    }

    setData(vehicles, home, selectedId) {
      this.lastVehicles = vehicles || [];
      this.lastHome = home || null;
      this.selectedId = selectedId || null;
      this.render();
    }

    _bindEvents() {
      let dragging = false;
      let startX = 0, startY = 0;
      let startWorld = null;
      let moved = false;

      this._onPointerDown = e => {
        if (e.button !== 0 || e.target.closest('button, .vt-map-zoom, .vt-map-dock, .vt-vehicle-marker')) return;
        dragging = true;
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        startWorld = this.latLngToWorld(this.centerLat, this.centerLng);
        this.stage.classList.add('is-dragging');
        try { this.stage.setPointerCapture(e.pointerId); } catch (_) {}
      };

      this._onPointerMove = e => {
        if (!dragging || !startWorld) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.hypot(dx, dy) > 4) moved = true;
        const rect = this.stage.getBoundingClientRect();
        const scaleX = rect.width ? (this.stage.clientWidth / rect.width) : 1;
        const scaleY = rect.height ? (this.stage.clientHeight / rect.height) : 1;
        const next = this.worldToLatLng(startWorld.x - dx * scaleX, startWorld.y - dy * scaleY);
        this.centerLat = next.lat;
        this.centerLng = next.lng;
        if (moved) this.onUserPan();
        this.render();
      };

      this._onPointerUp = e => {
        if (!dragging) return;
        dragging = false;
        this.stage.classList.remove('is-dragging');
        if (!moved) {
          const rect = this.stage.getBoundingClientRect();
          const scaleX = rect.width ? (this.stage.clientWidth / rect.width) : 1;
          const scaleY = rect.height ? (this.stage.clientHeight / rect.height) : 1;
          const coords = this.screenToLatLng((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY);
          this.onMapClick(coords);
        }
      };

      this._onWheel = e => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 1 : -1;
        this.setView(this.centerLat, this.centerLng, this.zoom + delta);
      };

      this.stage.addEventListener('pointerdown', this._onPointerDown);
      this.stage.addEventListener('pointermove', this._onPointerMove);
      this.stage.addEventListener('pointerup', this._onPointerUp);
      this.stage.addEventListener('pointercancel', this._onPointerUp);
      this.stage.addEventListener('wheel', this._onWheel, { passive: false });
    }

    render() {
      const w = this.stage.clientWidth || 1280;
      const h = this.stage.clientHeight || 680;
      const z = this.zoom;
      const centerWorld = this.latLngToWorld(this.centerLat, this.centerLng, z);
      const topLeftX = centerWorld.x - w / 2;
      const topLeftY = centerWorld.y - h / 2;

      // 1. Slippy Tiles
      const maxIndex = Math.pow(2, z);
      const minTX = Math.floor(topLeftX / 256) - 1;
      const maxTX = Math.floor((topLeftX + w) / 256) + 1;
      const minTY = Math.max(0, Math.floor(topLeftY / 256) - 1);
      const maxTY = Math.min(maxIndex - 1, Math.floor((topLeftY + h) / 256) + 1);

      const neededKeys = new Set();
      const layer = TILE_LAYERS[this.layerKey] || TILE_LAYERS.korean;

      for (let ty = minTY; ty <= maxTY; ty++) {
        for (let tx = minTX; tx <= maxTX; tx++) {
          const wrappedX = ((tx % maxIndex) + maxIndex) % maxIndex;
          const key = `${this.layerKey}:${z}:${tx}:${ty}`;
          neededKeys.add(key);
          let img = this.tileCache.get(key);
          if (!img) {
            img = document.createElement('img');
            img.className = 'vt-tile';
            img.alt = '';
            img.draggable = false;
            img.decoding = 'async';
            img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
            img.addEventListener('error', () => {
              if (layer.fallback && !img.dataset.fellBack) {
                img.dataset.fellBack = '1';
                img.src = layer.fallback(z, wrappedX, ty);
              }
            });
            img.src = layer.url(z, wrappedX, ty);
            this.tileCache.set(key, img);
            this.tileLayer.appendChild(img);
          }
          img.style.left = `${Math.round(tx * 256 - topLeftX)}px`;
          img.style.top = `${Math.round(ty * 256 - topLeftY)}px`;
        }
      }

      for (const [key, img] of this.tileCache) {
        if (!neededKeys.has(key)) {
          img.remove();
          this.tileCache.delete(key);
        }
      }

      // 2. SVG Route Trails & GPS Accuracy Circles
      const svgParts = [];
      const mpp = this.metersPerPixel();
      for (const v of this.lastVehicles) {
        const isSelected = !this.selectedId || this.selectedId === v.id;
        if (Array.isArray(v.trail) && v.trail.length >= 2) {
          const pts = v.trail.map(pt => {
            const sp = this.latLngToScreen(pt.lat, pt.lng);
            return `${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
          }).join(' ');
          svgParts.push(
            `<polyline points="${pts}" fill="none" stroke="rgba(0,0,0,0.55)" stroke-width="${isSelected ? 8 : 5}" stroke-linecap="round" stroke-linejoin="round" />`,
            `<polyline points="${pts}" fill="none" stroke="${esc(v.color)}" stroke-width="${isSelected ? 4.5 : 3}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="${isSelected ? 0.92 : 0.55}" />`
          );
        }
        if (v.live && Number.isFinite(v.live.accuracy) && v.live.accuracy > 0 && isSelected) {
          const sp = this.latLngToScreen(v.live.lat, v.live.lng);
          const radius = Math.max(12, Math.min(180, v.live.accuracy / mpp));
          svgParts.push(
            `<circle cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="${radius.toFixed(1)}" fill="${esc(v.color)}" fill-opacity="0.14" stroke="${esc(v.color)}" stroke-opacity="0.55" stroke-width="1.5" stroke-dasharray="5 5" />`
          );
        }
      }
      this.svgLayer.setAttribute('viewBox', `0 0 ${w} ${h}`);
      this.svgLayer.innerHTML = svgParts.join('');

      // 3. Markers (Dojang Home Pin + Vehicles)
      this.markerLayer.replaceChildren();
      if (this.lastHome && Number.isFinite(this.lastHome.lat) && Number.isFinite(this.lastHome.lng)) {
        const hp = this.latLngToScreen(this.lastHome.lat, this.lastHome.lng);
        const hEl = document.createElement('div');
        hEl.className = 'vt-home-marker';
        hEl.style.left = `${hp.x.toFixed(1)}px`;
        hEl.style.top = `${hp.y.toFixed(1)}px`;
        hEl.innerHTML = `<span class="vt-home-pin">🥋 ${esc(this.lastHome.name || '아이퍼스트 태권도')}</span><span class="vt-home-stem"></span>`;
        this.markerLayer.appendChild(hEl);
      }

      for (const v of this.lastVehicles) {
        if (!v.live) continue;
        const vp = this.latLngToScreen(v.live.lat, v.live.lng);
        const st = classifyStatus(v);
        const el = document.createElement('div');
        el.className = `vt-vehicle-marker is-${st.key}`;
        el.style.setProperty('--mk-color', v.color || '#38bdf8');
        el.style.left = `${vp.x.toFixed(1)}px`;
        el.style.top = `${vp.y.toFixed(1)}px`;
        const headingHtml = Number.isFinite(v.live.heading)
          ? `<span class="vt-marker-heading" style="transform:translateX(-50%) rotate(${v.live.heading}deg)"></span>`
          : '';
        const statusSuffix = v.live.statusText ? ` · ${esc(v.live.statusText)}` : '';
        el.innerHTML = `
          <span class="vt-marker-pulse"></span>
          ${headingHtml}
          <span class="vt-marker-core" title="${esc(v.name)}">🚌</span>
          <span class="vt-marker-label">
            <span>${esc(v.name)}</span>
            <small>${st.key === 'live' ? `${v.live.speedKmh}km/h` : st.label}${statusSuffix}</small>
          </span>
        `;
        el.addEventListener('click', e => {
          e.stopPropagation();
          this.onSelectVehicle(v.id);
        });
        this.markerLayer.appendChild(el);
      }

      // Scale readout helper
      if (this.onScaleChange) {
        const rawMeters = mpp * 100;
        const steps = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
        const chosen = steps.find(s => s >= rawMeters * 0.65) || 10000;
        const px = Math.max(40, Math.min(140, Math.round(chosen / mpp)));
        this.onScaleChange(chosen >= 1000 ? `${chosen / 1000}km` : `${chosen}m`, px);
      }
    }

    destroy() {
      this.resizeObserver?.disconnect();
      this.stage.removeEventListener('pointerdown', this._onPointerDown);
      this.stage.removeEventListener('pointermove', this._onPointerMove);
      this.stage.removeEventListener('pointerup', this._onPointerUp);
      this.stage.removeEventListener('pointercancel', this._onPointerUp);
      this.stage.removeEventListener('wheel', this._onWheel);
      this.tileCache.clear();
    }
  }

  /* =========================================================
     Main Vehicle Tracker Controller
     ========================================================= */
  let activeDispose = null;

  function mount(host) {
    if (activeDispose) { activeDispose(); activeDispose = null; }
    if (!host) return () => {};

    let disposed = false;
    let sse = null;
    let sseConnected = false;
    let vehicles = [];
    let home = { lat: 37.5665, lng: 126.9780, name: '아이퍼스트 태권도', configured: false };
    let persistence = 'memory';

    let mapOpen = false;
    let mapMode = 'single'; // 'single' | 'all'
    let activeVehicleId = null;
    let autoFollow = true;
    let pickingHome = false;
    let layerKey = 'korean';

    let mapOverlay = null;
    let mapInstance = null;
    let modalEl = null;
    let tickTimer = null;

    // Indoor virtual driving demo state
    let demoTimer = null;
    let demoVehicleId = null;
    let demoStep = 0;

    const shell = document.createElement('section');
    shell.className = 'vt-shell';
    shell.dataset.suppressGameSpeech = '';
    shell.setAttribute('aria-label', '실시간 차량 위치 추적');
    host.replaceChildren(shell);

    const overlayParent = () => document.getElementById('app') || document.body;

    function getVehicle(id) {
      return vehicles.find(v => v.id === id) || null;
    }

    async function apiFetch(path, options = {}) {
      const res = await fetch(path, {
        ...options,
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
      return data;
    }

    function applySnapshot(data) {
      if (Array.isArray(data.vehicles)) vehicles = data.vehicles;
      if (data.home) home = data.home;
      if (data.persistence) persistence = data.persistence;
      if (activeVehicleId && !getVehicle(activeVehicleId)) {
        activeVehicleId = vehicles[0]?.id || null;
        if (!activeVehicleId && mapOpen) closeMap();
      }
      renderList();
      if (mapOpen) updateMapOverlay();
    }

    function applyPing(vehicleSnap) {
      if (!vehicleSnap?.id) return;
      const idx = vehicles.findIndex(v => v.id === vehicleSnap.id);
      if (idx >= 0) vehicles[idx] = vehicleSnap;
      else vehicles.push(vehicleSnap);
      renderList();
      if (mapOpen) {
        updateMapOverlay();
        if (autoFollow && mapMode === 'single' && activeVehicleId === vehicleSnap.id && vehicleSnap.live) {
          mapInstance?.setView(vehicleSnap.live.lat, vehicleSnap.live.lng);
        }
      }
    }

    function connectStream() {
      if (disposed) return;
      if (sse) { try { sse.close(); } catch (_) {} }
      if (typeof global.EventSource === 'undefined') {
        apiFetch('/api/vehicles').then(applySnapshot).catch(() => {});
        return;
      }
      sse = new EventSource('/api/vehicles/stream');
      sse.onopen = () => {
        sseConnected = true;
        renderList();
      };
      sse.onmessage = event => {
        if (disposed) return;
        sseConnected = true;
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'vehicle-ping' && msg.vehicle) applyPing(msg.vehicle);
          else applySnapshot(msg);
        } catch (_) {}
      };
      sse.onerror = () => {
        sseConnected = false;
        renderList();
      };
    }

    function stopDemo() {
      if (demoTimer) { clearInterval(demoTimer); demoTimer = null; }
      demoVehicleId = null;
      if (mapOpen) updateMapOverlay();
    }

    function startDemo(vehicleId) {
      const target = getVehicle(vehicleId);
      if (!target) return;
      stopDemo();
      demoVehicleId = target.id;
      demoStep = 0;
      const baseLat = home?.lat ?? 37.5665;
      const baseLng = home?.lng ?? 126.9780;
      const statuses = ['등원 운행 중', '등원 운행 중', '정차 승차 중', '하원 운행 중', '도장 복귀 중'];
      const sendTick = async () => {
        if (disposed || demoVehicleId !== target.id) return;
        const fresh = getVehicle(target.id);
        if (!fresh) { stopDemo(); return; }
        const angle = (demoStep * 18) * (Math.PI / 180);
        const radiusLat = 0.0042 + 0.0014 * Math.sin(angle * 2);
        const radiusLng = 0.0052 + 0.0016 * Math.cos(angle * 2);
        const lat = baseLat + Math.sin(angle) * radiusLat;
        const lng = baseLng + Math.cos(angle) * radiusLng;
        const nextAngle = ((demoStep + 1) * 18) * (Math.PI / 180);
        const nLat = baseLat + Math.sin(nextAngle) * (0.0042 + 0.0014 * Math.sin(nextAngle * 2));
        const nLng = baseLng + Math.cos(nextAngle) * (0.0052 + 0.0016 * Math.cos(nextAngle * 2));
        const heading = (Math.round((Math.atan2(nLng - lng, nLat - lat) * 180) / Math.PI) + 360) % 360;
        const stopping = demoStep % 7 === 6;
        const speedMs = stopping ? 0 : (7.5 + (demoStep % 4) * 1.8);
        const statusText = statuses[Math.floor(demoStep / 4) % statuses.length];
        demoStep += 1;
        try {
          await apiFetch(`/api/vehicles/${encodeURIComponent(fresh.id)}/ping`, {
            method: 'POST',
            headers: { 'X-Vehicle-Token': fresh.token },
            body: JSON.stringify({
              lat, lng, accuracy: 9, speed: speedMs, heading,
              battery: Math.max(15, 86 - (demoStep % 20)),
              charging: false,
              statusText,
              source: 'demo'
            })
          });
        } catch (_) {}
      };
      sendTick();
      demoTimer = setInterval(sendTick, 1600);
      showToast(`‘${target.name}’ 실내 가상 주행 테스트를 시작했어요.`);
      if (mapOpen) updateMapOverlay();
    }

    function closeModal() {
      modalEl?.remove();
      modalEl = null;
    }

    function openVehicleModal(existing = null) {
      closeModal();
      const isEdit = Boolean(existing);
      let chosenColor = existing?.color || COLORS[vehicles.length % COLORS.length];
      modalEl = document.createElement('div');
      modalEl.className = 'vt-modal-overlay';
      modalEl.innerHTML = `
        <div class="vt-modal" role="dialog" aria-modal="true" aria-labelledby="vtModalTitle">
          <div class="vt-modal-head">
            <div>
              <h3 id="vtModalTitle">${isEdit ? '차량 이름·정보 변경' : '새 차량 추가'}</h3>
              <p>${isEdit ? '차량 이름, 메모, 지도 핀 색상을 변경해요.' : '도장 차량을 등록하면 전용 공기계 QR 코드가 바로 만들어져요.'}</p>
            </div>
            <button type="button" class="vt-btn vt-btn-sm" data-vt-modal-close>닫기 ×</button>
          </div>
          <form class="vt-form" data-vt-vehicle-form>
            <label class="vt-field">
              <span>차량 이름 (필수)</span>
              <input type="text" name="name" maxlength="40" required value="${esc(existing?.name || '')}" placeholder="예: 1호차, 초등관 스타리아, 유아관 버스">
            </label>
            <label class="vt-field">
              <span>차량 번호 · 메모 (선택)</span>
              <input type="text" name="memo" maxlength="80" value="${esc(existing?.memo || '')}" placeholder="예: 12가 3456 · 오후 하원 노선">
            </label>
            <div class="vt-field">
              <span>지도 표시 색상</span>
              <div class="vt-color-row">
                ${COLORS.map(c => `<button type="button" class="vt-color-swatch" data-vt-color="${c}" aria-pressed="${c === chosenColor}" style="background:${c}" aria-label="색상 ${c}"></button>`).join('')}
              </div>
            </div>
            <div class="vt-modal-actions">
              <button type="button" class="vt-btn" data-vt-modal-close>취소</button>
              <button type="submit" class="vt-btn vt-btn-primary">${isEdit ? '변경 저장' : '차량 등록'}</button>
            </div>
          </form>
        </div>
      `;
      overlayParent().appendChild(modalEl);
      modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
      modalEl.querySelectorAll('[data-vt-modal-close]').forEach(b => b.onclick = closeModal);
      modalEl.querySelectorAll('[data-vt-color]').forEach(b => {
        b.onclick = () => {
          chosenColor = b.dataset.vtColor;
          modalEl.querySelectorAll('[data-vt-color]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.vtColor === chosenColor)));
        };
      });
      const form = modalEl.querySelector('[data-vt-vehicle-form]');
      form.querySelector('input[name="name"]')?.focus();
      form.onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(form);
        const name = String(fd.get('name') || '').trim();
        const memo = String(fd.get('memo') || '').trim();
        if (!name) return;
        const submitBtn = form.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        try {
          if (isEdit) {
            await apiFetch(`/api/vehicles/${encodeURIComponent(existing.id)}`, {
              method: 'PUT',
              body: JSON.stringify({ name, memo, color: chosenColor })
            });
            showToast(`‘${name}’ 차량 정보를 변경했어요.`);
          } else {
            await apiFetch('/api/vehicles', {
              method: 'POST',
              body: JSON.stringify({ name, memo, color: chosenColor })
            });
            showToast(`‘${name}’ 차량을 추가했어요.`);
          }
          closeModal();
        } catch (err) {
          showToast(err.message);
          submitBtn.disabled = false;
        }
      };
    }

    function openQrModal(vehicle) {
      closeModal();
      const webUrl = transmitterUrl(vehicle);
      const traccarUrl = `${location.origin}/api/vehicles/${encodeURIComponent(vehicle.id)}/webhook?token=${encodeURIComponent(vehicle.token)}`;
      let qrMode = 'traccar'; // Default to Traccar app QR (works with screen off / lock screen)

      modalEl = document.createElement('div');
      modalEl.className = 'vt-modal-overlay';
      modalEl.innerHTML = `
        <div class="vt-modal" role="dialog" aria-modal="true" aria-labelledby="vtQrTitle">
          <div class="vt-modal-head">
            <div>
              <h3 id="vtQrTitle">📱 ${esc(vehicle.name)} GPS 연결 QR</h3>
              <p>QR 사진을 저장해 기사님께 카톡으로 보내고, 공기계로 촬영해도 바로 연결돼요.</p>
            </div>
            <button type="button" class="vt-btn vt-btn-sm" data-vt-modal-close>닫기 ×</button>
          </div>
          <div class="vt-qr-wrap">
            <div style="display:flex;gap:8px;justify-content:center;width:100%;flex-wrap:wrap" role="tablist" aria-label="QR 종류 선택">
              <button type="button" class="vt-btn vt-btn-primary" data-vt-qr-mode="traccar" aria-pressed="true">🛰 Traccar 앱용 QR (화면 꺼도 유지)</button>
              <button type="button" class="vt-btn" data-vt-qr-mode="web" aria-pressed="false">📱 공기계 웹 바로접속 QR</button>
            </div>
            <div class="vt-qr-box" data-vt-qr-canvas></div>
            <div class="vt-url-box" data-vt-url-text>${esc(traccarUrl)}</div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;width:100%">
              <button type="button" class="vt-btn vt-btn-primary" data-vt-download-qr>📥 QR 사진 저장 (카톡 전송용)</button>
              <button type="button" class="vt-btn" data-vt-copy-current>📋 주소 복사</button>
              <button type="button" class="vt-btn vt-btn-danger" data-vt-regen-token>보안 링크 재발급</button>
            </div>
            <ol class="vt-qr-steps" data-vt-qr-steps></ol>
          </div>
        </div>
      `;
      overlayParent().appendChild(modalEl);
      modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
      modalEl.querySelectorAll('[data-vt-modal-close]').forEach(b => b.onclick = closeModal);

      const qrBox = modalEl.querySelector('[data-vt-qr-canvas]');
      const urlBox = modalEl.querySelector('[data-vt-url-text]');
      const stepsEl = modalEl.querySelector('[data-vt-qr-steps]');
      const currentUrl = () => (qrMode === 'traccar' ? traccarUrl : webUrl);

      const renderQrView = () => {
        const targetUrl = currentUrl();
        urlBox.textContent = targetUrl;
        qrBox.replaceChildren();
        if (global.QRCode?.toCanvas) {
          const canvas = document.createElement('canvas');
          global.QRCode.toCanvas(canvas, targetUrl, { width: 220, margin: 2 }, () => {});
          qrBox.appendChild(canvas);
        } else if (typeof global.QRCode === 'function') {
          try { new global.QRCode(qrBox, { text: targetUrl, width: 220, height: 220 }); }
          catch (_) { qrBox.textContent = 'QR 생성 모듈을 불러오지 못했어요.'; }
        } else {
          qrBox.textContent = '아래 링크를 공기계에 열어 주세요.';
        }
        modalEl.querySelectorAll('[data-vt-qr-mode]').forEach(btn => {
          const active = btn.dataset.vtQrMode === qrMode;
          btn.classList.toggle('vt-btn-primary', active);
          btn.setAttribute('aria-pressed', String(active));
        });
        stepsEl.innerHTML = qrMode === 'traccar'
          ? `<li><strong>[📥 QR 사진 저장]</strong>으로 이미지를 저장해 기사님께 카톡으로 보내거나, 공기계 카메라로 바로 촬영해 주소를 복사하세요.</li>
             <li>공기계에 설치된 <strong>Traccar Client</strong> 앱의 <strong>서버 URL</strong> 칸에 복사한 주소를 그대로 붙여넣으세요.</li>
             <li><strong>빈도 1~3초 · 위치 항상 허용 · 배터리 제한 없음</strong>으로 두면 화면을 꺼도(잠금화면) 계속 실시간 추적돼요.</li>`
          : `<li><strong>[📥 QR 사진 저장]</strong>으로 이미지를 저장해 기사님께 카톡으로 보내고, 기사님 폰 화면에 띄운 QR을 공기계 카메라로 찍어도 바로 접속돼요.</li>
             <li>알뜰폰 유심이 꽂힌 공기계로 QR을 스캔하면 <strong>1초 실시간 GPS</strong>가 자동 연결됩니다.</li>
             <li>웹 화면은 화면이 꺼지면 GPS가 멈추므로 충전선 연결 후 <strong>절전 화면 켜기</strong>를 유지해 주세요.</li>`;
      };

      const downloadQrCard = () => {
        const targetUrl = currentUrl();
        const modeTitle = qrMode === 'traccar' ? 'Traccar Client 앱 연동 QR' : '공기계 웹 바로 접속 QR';
        const footerNote = qrMode === 'traccar'
          ? '공기계 카메라로 촬영 → 주소 복사 → Traccar 앱 서버 URL 붙여넣기'
          : '기사님 폰에 띄우고 공기계 카메라로 촬영하면 바로 연결됩니다';

        const exportCanvas = (qrSource) => {
          const out = document.createElement('canvas');
          out.width = 640;
          out.height = 780;
          const ctx = out.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, out.width, out.height);

          // Top header
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 34px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${vehicle.name} · 차량 위치 추적`, out.width / 2, 68);

          ctx.fillStyle = '#0284c7';
          ctx.font = 'bold 22px sans-serif';
          ctx.fillText(modeTitle, out.width / 2, 108);

          // Crisp QR code with generous white quiet zone for phone-to-phone scanning
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(qrSource, 80, 140, 480, 480);

          // Bottom caption
          ctx.fillStyle = '#334155';
          ctx.font = 'bold 19px sans-serif';
          ctx.fillText(footerNote, out.width / 2, 676);
          ctx.fillStyle = '#64748b';
          ctx.font = '16px sans-serif';
          ctx.fillText('아이퍼스트 태권도 플레이룸 · 재발급 전까지 계속 사용 가능', out.width / 2, 718);

          const a = document.createElement('a');
          const safeName = String(vehicle.name || '차량').replace(/[\/:*?"<>|\s]+/g, '_');
          a.download = `${safeName}_${qrMode === 'traccar' ? 'Traccar' : '웹접속'}_QR.png`;
          a.href = out.toDataURL('image/png');
          document.body.appendChild(a);
          a.click();
          a.remove();
          showToast('QR 사진을 저장했어요. 카카오톡으로 기사님께 바로 전송해 주세요!');
        };

        if (global.QRCode?.toCanvas) {
          const hiRes = document.createElement('canvas');
          global.QRCode.toCanvas(hiRes, targetUrl, { width: 480, margin: 2 }, err => {
            if (!err) exportCanvas(hiRes);
            else showToast('QR 사진 생성에 실패했어요.');
          });
          return;
        }
        const existingCanvas = qrBox.querySelector('canvas');
        if (existingCanvas) { exportCanvas(existingCanvas); return; }
        const existingImg = qrBox.querySelector('img');
        if (existingImg && existingImg.complete) { exportCanvas(existingImg); return; }
        showToast('QR 이미지를 준비하는 중이에요. 잠시 후 다시 눌러 주세요.');
      };

      modalEl.querySelectorAll('[data-vt-qr-mode]').forEach(btn => {
        btn.onclick = () => { qrMode = btn.dataset.vtQrMode; renderQrView(); };
      });
      modalEl.querySelector('[data-vt-download-qr]').onclick = downloadQrCard;
      modalEl.querySelector('[data-vt-copy-current]').onclick = async () => {
        const targetUrl = currentUrl();
        try {
          await navigator.clipboard.writeText(targetUrl);
          showToast(qrMode === 'traccar'
            ? 'Traccar 앱 서버 URL을 복사했어요. 앱의 서버 URL 칸에 붙여넣어 주세요.'
            : '공기계 웹 바로 접속 링크를 복사했어요.');
        } catch (_) {
          showToast('위 주소 상자를 길게 눌러 복사해 주세요.');
        }
      };
      modalEl.querySelector('[data-vt-regen-token]').onclick = async () => {
        if (!global.confirm(`‘${vehicle.name}’의 기존 연결을 끊고 새 보안 QR을 발급할까요?`)) return;
        try {
          const res = await apiFetch(`/api/vehicles/${encodeURIComponent(vehicle.id)}`, {
            method: 'PUT',
            body: JSON.stringify({ regenerateToken: true })
          });
          showToast('새 보안 QR을 발급했어요.');
          if (res.vehicle) openQrModal(res.vehicle);
        } catch (err) {
          showToast(err.message);
        }
      };

      renderQrView();
    }

    function openHomeModal() {
      closeModal();
      modalEl = document.createElement('div');
      modalEl.className = 'vt-modal-overlay';
      modalEl.innerHTML = `
        <div class="vt-modal" role="dialog" aria-modal="true" aria-labelledby="vtHomeTitle">
          <div class="vt-modal-head">
            <div>
              <h3 id="vtHomeTitle">🥋 도장 기준 위치 설정</h3>
              <p>도장 위치를 지정해 두면 차량까지 거리와 예상 도착 시간이 자동 표시돼요.</p>
            </div>
            <button type="button" class="vt-btn vt-btn-sm" data-vt-modal-close>닫기 ×</button>
          </div>
          <form class="vt-form" data-vt-home-form>
            <label class="vt-field">
              <span>도장 표시 이름</span>
              <input type="text" name="name" maxlength="40" required value="${esc(home.name || '아이퍼스트 태권도')}">
            </label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <label class="vt-field">
                <span>위도 (Latitude)</span>
                <input type="number" step="0.000001" name="lat" required value="${esc(home.lat)}">
              </label>
              <label class="vt-field">
                <span>경도 (Longitude)</span>
                <input type="number" step="0.000001" name="lng" required value="${esc(home.lng)}">
              </label>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              <button type="button" class="vt-btn vt-btn-emerald" data-vt-use-my-gps>📍 현재 기기 GPS로 채우기</button>
              <button type="button" class="vt-btn" data-vt-pick-on-map>🗺 지도에서 직접 찍기</button>
            </div>
            <div class="vt-modal-actions">
              <button type="button" class="vt-btn" data-vt-modal-close>취소</button>
              <button type="submit" class="vt-btn vt-btn-primary">도장 위치 저장</button>
            </div>
          </form>
        </div>
      `;
      overlayParent().appendChild(modalEl);
      modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
      modalEl.querySelectorAll('[data-vt-modal-close]').forEach(b => b.onclick = closeModal);
      const form = modalEl.querySelector('[data-vt-home-form]');
      modalEl.querySelector('[data-vt-use-my-gps]').onclick = () => {
        if (!navigator.geolocation) { showToast('이 기기는 GPS 위치 조회를 지원하지 않아요.'); return; }
        showToast('현재 위치를 불러오는 중이에요…');
        navigator.geolocation.getCurrentPosition(
          pos => {
            form.querySelector('[name="lat"]').value = pos.coords.latitude.toFixed(6);
            form.querySelector('[name="lng"]').value = pos.coords.longitude.toFixed(6);
            showToast('현재 GPS 좌표를 입력했어요. 저장 버튼을 눌러 주세요.');
          },
          () => showToast('위치 권한을 확인해 주세요. 지도에서 직접 찍을 수도 있어요.'),
          { enableHighAccuracy: true, timeout: 10000 }
        );
      };
      modalEl.querySelector('[data-vt-pick-on-map]').onclick = () => {
        closeModal();
        openMap(vehicles[0]?.id || null, 'all', { pickHome: true });
      };
      form.onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(form);
        try {
          await apiFetch('/api/vehicles/home', {
            method: 'POST',
            body: JSON.stringify({
              name: String(fd.get('name') || '').trim(),
              lat: Number(fd.get('lat')),
              lng: Number(fd.get('lng'))
            })
          });
          showToast('도장 기준 위치를 저장했어요.');
          closeModal();
        } catch (err) {
          showToast(err.message);
        }
      };
    }

    async function deleteVehicle(vehicle) {
      if (!global.confirm(`‘${vehicle.name}’ 차량을 삭제할까요?\n연결된 공기계 QR 링크도 함께 해제돼요.`)) return;
      if (demoVehicleId === vehicle.id) stopDemo();
      try {
        await apiFetch(`/api/vehicles/${encodeURIComponent(vehicle.id)}`, { method: 'DELETE' });
        showToast(`‘${vehicle.name}’ 차량을 삭제했어요.`);
      } catch (err) {
        showToast(err.message);
      }
    }

    function closeMap() {
      pickingHome = false;
      mapOpen = false;
      mapInstance?.destroy();
      mapInstance = null;
      mapOverlay?.remove();
      mapOverlay = null;
    }

    function openMap(vehicleId, mode = 'single', opts = {}) {
      closeMap();
      mapMode = mode === 'all' ? 'all' : 'single';
      activeVehicleId = vehicleId || vehicles[0]?.id || null;
      autoFollow = mapMode === 'single';
      pickingHome = Boolean(opts.pickHome);
      mapOpen = true;

      mapOverlay = document.createElement('section');
      mapOverlay.className = 'vt-fullscreen-overlay';
      mapOverlay.dataset.suppressGameSpeech = '';
      mapOverlay.setAttribute('aria-label', '실시간 차량 추적 대형 지도');
      mapOverlay.innerHTML = `
        <header class="vt-map-topbar">
          <div class="vt-map-left">
            <button type="button" class="vt-btn vt-btn-sm" data-vt-map-close>← 차량 선택</button>
            <div class="vt-switcher" data-vt-switcher></div>
          </div>
          <div class="vt-map-telemetry" data-vt-telemetry></div>
        </header>
        <div class="vt-map-stage" data-vt-map-stage></div>
        <div class="vt-map-banner" data-vt-banner hidden></div>
        <div class="vt-map-zoom" role="group" aria-label="지도 확대 및 축소">
          <button type="button" data-vt-zoom-in aria-label="지도 확대" title="지도 확대">+</button>
          <span class="vt-zoom-level" data-vt-zoom-level aria-live="polite">16x</span>
          <button type="button" data-vt-zoom-out aria-label="지도 축소" title="지도 축소">−</button>
        </div>
        <div class="vt-map-dock">
          <div class="vt-map-dock-group">
            <button type="button" class="vt-btn vt-btn-sm" data-vt-follow>🎯 자동 추적</button>
            <button type="button" class="vt-btn vt-btn-sm" data-vt-center-home>🥋 도장 보기</button>
            <button type="button" class="vt-btn vt-btn-sm" data-vt-layer-toggle>🗺 한글 지도</button>
            <button type="button" class="vt-btn vt-btn-sm" data-vt-pick-home>📍 도장 위치 찍기</button>
            <button type="button" class="vt-btn vt-btn-sm" data-vt-clear-trail>🧹 경로 지우기</button>
            <button type="button" class="vt-btn vt-btn-sm" data-vt-demo>🚗 가상 주행 테스트</button>
          </div>
          <div class="vt-scale-bar">
            <span class="vt-scale-line" data-vt-scale-line></span>
            <span data-vt-scale-label>100m</span>
            <span style="opacity:.65">· 한글 지도 · © Google / OSM</span>
          </div>
        </div>
      `;
      overlayParent().appendChild(mapOverlay);

      const stage = mapOverlay.querySelector('[data-vt-map-stage]');
      const target = getVehicle(activeVehicleId);
      const initialLat = target?.live?.lat ?? home.lat;
      const initialLng = target?.live?.lng ?? home.lng;

      mapInstance = new InteractiveMap(stage, {
        lat: initialLat,
        lng: initialLng,
        zoom: 16,
        layerKey,
        onUserPan() {
          if (autoFollow) {
            autoFollow = false;
            updateMapControls();
          }
        },
        async onMapClick(coords) {
          if (!pickingHome) return;
          pickingHome = false;
          stage.classList.remove('is-picking-home');
          try {
            await apiFetch('/api/vehicles/home', {
              method: 'POST',
              body: JSON.stringify({ lat: coords.lat, lng: coords.lng, name: home.name || '아이퍼스트 태권도' })
            });
            showToast('찍은 위치로 도장 기준 핀을 저장했어요.');
          } catch (err) {
            showToast(err.message);
          }
          updateMapOverlay();
        },
        onSelectVehicle(id) {
          mapMode = 'single';
          activeVehicleId = id;
          autoFollow = true;
          const v = getVehicle(id);
          if (v?.live) mapInstance?.setView(v.live.lat, v.live.lng, Math.max(15, mapInstance.zoom));
          updateMapOverlay();
        }
      });

      mapInstance.onScaleChange = (label, px) => {
        const line = mapOverlay?.querySelector('[data-vt-scale-line]');
        const text = mapOverlay?.querySelector('[data-vt-scale-label]');
        if (line) line.style.width = `${px}px`;
        if (text) text.textContent = label;
      };

      mapOverlay.querySelector('[data-vt-map-close]').onclick = closeMap;
      const syncZoomLabel = () => {
        const zEl = mapOverlay?.querySelector('[data-vt-zoom-level]');
        if (zEl && mapInstance) zEl.textContent = `${mapInstance.zoom}x`;
      };
      mapOverlay.querySelector('[data-vt-zoom-in]').onclick = () => { mapInstance.setView(mapInstance.centerLat, mapInstance.centerLng, mapInstance.zoom + 1); syncZoomLabel(); };
      mapOverlay.querySelector('[data-vt-zoom-out]').onclick = () => { mapInstance.setView(mapInstance.centerLat, mapInstance.centerLng, mapInstance.zoom - 1); syncZoomLabel(); };
      syncZoomLabel();
      mapOverlay.querySelector('[data-vt-follow]').onclick = () => {
        autoFollow = !autoFollow;
        if (autoFollow) {
          if (mapMode === 'all') fitAllVehicles();
          else {
            const v = getVehicle(activeVehicleId);
            if (v?.live) mapInstance.setView(v.live.lat, v.live.lng, Math.max(15, mapInstance.zoom));
          }
        }
        updateMapControls();
      };
      mapOverlay.querySelector('[data-vt-center-home]').onclick = () => {
        autoFollow = false;
        mapInstance.setView(home.lat, home.lng, 16);
        updateMapControls();
      };
      mapOverlay.querySelector('[data-vt-layer-toggle]').onclick = () => {
        const keys = Object.keys(TILE_LAYERS);
        layerKey = keys[(keys.indexOf(layerKey) + 1) % keys.length];
        mapInstance.setLayer(layerKey);
        updateMapControls();
      };
      mapOverlay.querySelector('[data-vt-pick-home]').onclick = () => {
        pickingHome = !pickingHome;
        stage.classList.toggle('is-picking-home', pickingHome);
        updateMapOverlay();
      };
      mapOverlay.querySelector('[data-vt-clear-trail]').onclick = async () => {
        const v = getVehicle(activeVehicleId);
        if (!v) return;
        try {
          await apiFetch(`/api/vehicles/${encodeURIComponent(v.id)}/clear-trail`, { method: 'POST', body: '{}' });
          showToast(`‘${v.name}’ 이동 경로를 초기화했어요.`);
        } catch (err) {
          showToast(err.message);
        }
      };
      mapOverlay.querySelector('[data-vt-demo]').onclick = () => {
        const targetId = activeVehicleId || vehicles[0]?.id;
        if (!targetId) { showToast('먼저 차량을 1대 이상 등록해 주세요.'); return; }
        if (demoVehicleId === targetId) {
          stopDemo();
          showToast('가상 주행 테스트를 멈췄어요.');
        } else {
          mapMode = 'single';
          activeVehicleId = targetId;
          autoFollow = true;
          startDemo(targetId);
        }
      };

      if (mapMode === 'all') fitAllVehicles();
      updateMapOverlay();
    }

    function fitAllVehicles() {
      if (!mapInstance) return;
      const pts = [];
      if (home) pts.push({ lat: home.lat, lng: home.lng });
      for (const v of vehicles) if (v.live) pts.push({ lat: v.live.lat, lng: v.live.lng });
      mapInstance.fitPoints(pts);
    }

    function updateMapControls() {
      if (!mapOverlay) return;
      const followBtn = mapOverlay.querySelector('[data-vt-follow]');
      if (followBtn) {
        followBtn.classList.toggle('is-active', autoFollow);
        followBtn.textContent = autoFollow ? '🎯 자동 추적 켜짐' : '🎯 내 차량 보기';
      }
      const layerBtn = mapOverlay.querySelector('[data-vt-layer-toggle]');
      if (layerBtn) layerBtn.textContent = `🗺 ${TILE_LAYERS[layerKey]?.label || '일반 지도'}`;
      const pickBtn = mapOverlay.querySelector('[data-vt-pick-home]');
      if (pickBtn) {
        pickBtn.classList.toggle('is-active', pickingHome);
        pickBtn.textContent = pickingHome ? '📍 지도 클릭 대기 중…' : '📍 도장 위치 찍기';
      }
      const demoBtn = mapOverlay.querySelector('[data-vt-demo]');
      if (demoBtn) {
        const isRunning = Boolean(demoVehicleId && (mapMode === 'all' || demoVehicleId === activeVehicleId));
        demoBtn.classList.toggle('is-demo', isRunning);
        demoBtn.textContent = isRunning ? '⏹ 가상 주행 중지' : '🚗 가상 주행 테스트';
      }
    }

    function updateMapOverlay() {
      if (!mapOverlay || !mapInstance) return;
      const switcher = mapOverlay.querySelector('[data-vt-switcher]');
      switcher.innerHTML = `
        <button type="button" class="vt-switch-pill" data-vt-switch="all" aria-pressed="${mapMode === 'all'}" style="--pill-color:#fbbf24">전체 (${vehicles.length})</button>
        ${vehicles.map(v => {
          const st = classifyStatus(v);
          const pressed = mapMode === 'single' && activeVehicleId === v.id;
          return `<button type="button" class="vt-switch-pill" data-vt-switch="${esc(v.id)}" aria-pressed="${pressed}" style="--pill-color:${esc(v.color)}"><span class="vt-color-dot" style="background:${pressed ? '#160e0a' : esc(v.color)};box-shadow:none;width:9px;height:9px"></span>${esc(v.name)} <small style="opacity:.8">${st.key === 'live' ? `${v.live.speedKmh}km/h` : st.label}</small></button>`;
        }).join('')}
      `;
      switcher.querySelectorAll('[data-vt-switch]').forEach(b => {
        b.onclick = () => {
          const val = b.dataset.vtSwitch;
          if (val === 'all') {
            mapMode = 'all';
            autoFollow = false;
            fitAllVehicles();
          } else {
            mapMode = 'single';
            activeVehicleId = val;
            autoFollow = true;
            const v = getVehicle(val);
            if (v?.live) mapInstance.setView(v.live.lat, v.live.lng, Math.max(15, mapInstance.zoom));
            else mapInstance.setView(home.lat, home.lng, 16);
          }
          updateMapOverlay();
        };
      });

      const tele = mapOverlay.querySelector('[data-vt-telemetry]');
      const active = mapMode === 'single' ? getVehicle(activeVehicleId) : null;
      if (active) {
        const st = classifyStatus(active);
        const dist = active.live ? haversineMeters(active.live.lat, active.live.lng, home.lat, home.lng) : NaN;
        const eta = active.live ? formatEta(dist, active.live.speedKmh) : '';
        const lowBat = active.live && active.live.battery !== null && active.live.battery <= 20 && !active.live.charging;
        tele.innerHTML = `
          <span class="vt-status-pill is-${st.key}">${esc(st.label)}${active.live?.statusText ? ` · ${esc(active.live.statusText)}` : ''}</span>
          <span class="vt-tele-pill">속도 ${active.live ? `${active.live.speedKmh} km/h` : '—'}</span>
          <span class="vt-tele-pill">도장까지 ${active.live ? `${formatDistance(dist)} (${eta})` : '대기 중'}</span>
          ${active.live?.battery !== null && active.live?.battery !== undefined ? `<span class="vt-tele-pill ${lowBat ? 'is-alert' : ''}">${active.live.charging ? '⚡' : '🔋'} ${active.live.battery}%</span>` : ''}
          <span class="vt-tele-pill">${formatAge(active.live?.updatedAt)}</span>
          <button type="button" class="vt-btn vt-btn-sm" data-vt-top-rename>이름 변경</button>
          <button type="button" class="vt-btn vt-btn-sm vt-btn-primary" data-vt-top-qr>📱 공기계 QR</button>
        `;
        tele.querySelector('[data-vt-top-rename]').onclick = () => openVehicleModal(active);
        tele.querySelector('[data-vt-top-qr]').onclick = () => openQrModal(active);
      } else {
        const onlineCount = vehicles.filter(v => ['live', 'stopped'].includes(classifyStatus(v).key)).length;
        tele.innerHTML = `
          <span class="vt-status-pill is-${onlineCount > 0 ? 'live' : 'offline'}">운행·대기 수신 ${onlineCount} / ${vehicles.length}대</span>
          <button type="button" class="vt-btn vt-btn-sm vt-btn-primary" data-vt-top-add>+ 차량 추가</button>
        `;
        tele.querySelector('[data-vt-top-add]').onclick = () => openVehicleModal(null);
      }

      const banner = mapOverlay.querySelector('[data-vt-banner]');
      if (pickingHome) {
        banner.hidden = false;
        banner.textContent = '📍 지도에서 우리 아이퍼스트 태권도장 건물을 클릭해 기준 위치를 지정하세요.';
      } else if (active && !active.live) {
        banner.hidden = false;
        banner.textContent = `📡 ‘${active.name}’ GPS 신호 대기 중 — [공기계 QR]로 차량 폰을 연결하거나 [가상 주행 테스트]를 눌러 보세요.`;
      } else if (active && active.live?.source === 'demo') {
        banner.hidden = false;
        banner.textContent = `🚗 실내 가상 주행 테스트 중 — 실제 공기계 GPS를 켜면 실제 위치가 바로 반영돼요.`;
      } else {
        banner.hidden = true;
      }

      const visibleVehicles = mapMode === 'single' && active ? [active] : vehicles;
      mapInstance.setData(visibleVehicles, home, mapMode === 'single' ? activeVehicleId : null);
      updateMapControls();
    }

    function renderList() {
      if (disposed) return;
      const onlineCount = vehicles.filter(v => ['live', 'stopped'].includes(classifyStatus(v).key)).length;
      shell.innerHTML = `
        <header class="vt-header">
          <div class="vt-header-title">
            <span class="vt-eyebrow">
              <span class="vt-live-dot ${sseConnected ? '' : 'is-offline'}"></span>
              ${sseConnected ? '실시간 GPS 수신 서버 연결됨' : '실시간 서버 연결 확인 중'}
              · ${persistence === 'sheets' ? '구글 시트 자동 저장' : '실시간 메모리 모드'}
            </span>
            <h2>차량 위치 추적</h2>
            <p>추적할 차량 버튼을 누르면 큰 지도 화면에서 실시간 위치와 이동 경로를 바로 확인할 수 있어요. (현재 수신 ${onlineCount}/${vehicles.length}대)</p>
          </div>
          <div class="vt-header-actions">
            <button type="button" class="vt-btn vt-btn-emerald" data-vt-open-all ${vehicles.length ? '' : 'disabled'}>🗺 전체 차량 보기</button>
            <button type="button" class="vt-btn" data-vt-set-home>🥋 도장 위치 설정</button>
            <button type="button" class="vt-btn vt-btn-primary" data-vt-add>+ 차량 추가</button>
          </div>
        </header>

        ${vehicles.length ? `
          <div class="vt-vehicle-grid">
            ${vehicles.map(v => {
              const st = classifyStatus(v);
              const dist = v.live ? haversineMeters(v.live.lat, v.live.lng, home.lat, home.lng) : NaN;
              const eta = v.live ? formatEta(dist, v.live.speedKmh) : '신호 대기';
              const lowBat = v.live && v.live.battery !== null && v.live.battery <= 20 && !v.live.charging;
              const batLabel = v.live && v.live.battery !== null ? `${v.live.charging ? '⚡ ' : ''}${v.live.battery}%` : '—';
              return `
                <article class="vt-card" style="--vt-color:${esc(v.color)}" data-vt-card="${esc(v.id)}">
                  <button type="button" class="vt-card-main" data-vt-select="${esc(v.id)}">
                    <div class="vt-card-top">
                      <span class="vt-bus-badge"><span class="vt-color-dot"></span>차량 위치 추적</span>
                      <span class="vt-status-pill is-${st.key}">${esc(st.label)}</span>
                    </div>
                    <h3 class="vt-card-name">${esc(v.name)}</h3>
                    <p class="vt-card-memo">${esc(v.live?.statusText ? `${v.live.statusText}${v.memo ? ' · ' + v.memo : ''}` : (v.memo || '차량 공기계 QR을 연결하면 실시간 추적돼요.'))}</p>
                    <div class="vt-card-stats">
                      <div class="vt-stat-chip">
                        <span>현재 속도</span>
                        <strong>${v.live ? `${v.live.speedKmh} km/h` : '대기 중'}</strong>
                      </div>
                      <div class="vt-stat-chip">
                        <span>도장까지 거리</span>
                        <strong>${v.live ? `${formatDistance(dist)} · ${eta}` : '—'}</strong>
                      </div>
                      <div class="vt-stat-chip ${lowBat ? 'is-low-battery' : ''}">
                        <span>공기계 배터리</span>
                        <strong>${batLabel}${lowBat ? ' (충전 필요)' : ''}</strong>
                      </div>
                      <div class="vt-stat-chip">
                        <span>마지막 수신</span>
                        <strong>${formatAge(v.live?.updatedAt)}</strong>
                      </div>
                    </div>
                    <div class="vt-card-cta">
                      <span>큰 화면 지도 열기</span>
                      <span aria-hidden="true">→</span>
                    </div>
                  </button>
                  <div class="vt-card-actions">
                    <button type="button" class="vt-btn vt-btn-sm" data-vt-rename="${esc(v.id)}">✏ 이름 변경</button>
                    <button type="button" class="vt-btn vt-btn-sm" data-vt-qr="${esc(v.id)}">📱 공기계 QR</button>
                    <button type="button" class="vt-btn vt-btn-sm vt-btn-danger" data-vt-delete="${esc(v.id)}" aria-label="${esc(v.name)} 삭제">삭제</button>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="vt-empty">
            <h3>등록된 차량이 아직 없어요</h3>
            <p>오른쪽 위의 [+ 차량 추가] 버튼을 눌러 1호차, 2호차 등 도장 차량을 등록해 주세요.</p>
            <button type="button" class="vt-btn vt-btn-primary" data-vt-add>+ 첫 차량 추가하기</button>
          </div>
        `}

        <div class="vt-guide-strip">
          <span><strong>💡 공기계 연결 방법:</strong> 각 차량의 <strong>[📱 공기계 QR]</strong>을 차량 스마트폰 카메라로 스캔하고 <strong>[운행 시작]</strong>만 누르면 실시간 위치가 지도에 표시됩니다.</span>
          <span>도장 기준 위치: <strong>${esc(home.name)}</strong> ${home.configured ? '(설정됨)' : '(기본값 · 설정 권장)'}</span>
        </div>
      `;

      shell.querySelectorAll('[data-vt-add]').forEach(b => b.onclick = () => openVehicleModal(null));
      const openAllBtn = shell.querySelector('[data-vt-open-all]');
      if (openAllBtn) openAllBtn.onclick = () => openMap(vehicles[0]?.id || null, 'all');
      const homeBtn = shell.querySelector('[data-vt-set-home]');
      if (homeBtn) homeBtn.onclick = openHomeModal;

      shell.querySelectorAll('[data-vt-select]').forEach(b => {
        b.onclick = () => openMap(b.dataset.vtSelect, 'single');
      });
      shell.querySelectorAll('[data-vt-rename]').forEach(b => {
        b.onclick = e => {
          e.stopPropagation();
          const v = getVehicle(b.dataset.vtRename);
          if (v) openVehicleModal(v);
        };
      });
      shell.querySelectorAll('[data-vt-qr]').forEach(b => {
        b.onclick = e => {
          e.stopPropagation();
          const v = getVehicle(b.dataset.vtQr);
          if (v) openQrModal(v);
        };
      });
      shell.querySelectorAll('[data-vt-delete]').forEach(b => {
        b.onclick = e => {
          e.stopPropagation();
          const v = getVehicle(b.dataset.vtDelete);
          if (v) deleteVehicle(v);
        };
      });
    }

    const onKeyDown = e => {
      if (e.key === 'Escape') {
        if (modalEl) { e.preventDefault(); closeModal(); }
        else if (mapOpen) { e.preventDefault(); closeMap(); }
      }
    };
    document.addEventListener('keydown', onKeyDown);

    // Refresh relative time labels ("12초 전") every 5 seconds
    tickTimer = setInterval(() => {
      if (disposed) return;
      if (mapOpen) updateMapOverlay();
      else if (vehicles.some(v => v.live)) renderList();
    }, 5000);

    renderList();
    apiFetch('/api/vehicles').then(applySnapshot).catch(() => {});
    connectStream();

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      stopDemo();
      closeModal();
      closeMap();
      clearInterval(tickTimer);
      document.removeEventListener('keydown', onKeyDown);
      if (sse) { try { sse.close(); } catch (_) {} sse = null; }
      shell.remove();
      if (activeDispose === dispose) activeDispose = null;
    };
    activeDispose = dispose;
    return dispose;
  }

  global.DojangVehicleTracker = Object.freeze({ mount, close: () => activeDispose?.() });
})(window);
