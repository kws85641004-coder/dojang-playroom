'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');

const VEHICLE_TAB = '차량관리';
const VEHICLE_HEADERS = ['ID', '이름', '메모', '색상', '송신토큰', '도장위도', '도장경도', '도장명', '수정일'];
const CONFIG_ROW_ID = '__dojang_home__';
const VALID_COLORS = ['#38bdf8', '#fbbf24', '#34d399', '#f472b6', '#a78bfa', '#fb923c', '#f87171', '#2dd4bf'];
const MAX_VEHICLES = 24;
const MAX_TRAIL_POINTS = 150;

// 기본 도장 위치 (서울 시청 기준 — 장비실에서 1클릭으로 실제 도장 위치 설정 가능)
const DEFAULT_HOME = { lat: 37.5665, lng: 126.9780, name: '아이퍼스트 태권도', configured: false };

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeColor(value, fallbackIndex = 0) {
  const raw = String(value || '').trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(raw)) return raw;
  return VALID_COLORS[fallbackIndex % VALID_COLORS.length];
}

function createVehicleId() {
  return 'veh-' + crypto.randomBytes(6).toString('hex');
}

function createVehicleToken() {
  return crypto.randomBytes(20).toString('base64url');
}

function createDefaultVehicles() {
  const now = new Date().toISOString();
  return [
    { id: 'veh-bus-1', name: '1호차', memo: '초등관 주력 차량', color: '#38bdf8', token: createVehicleToken(), updatedAt: now },
    { id: 'veh-bus-2', name: '2호차', memo: '유아관 · 보조 차량', color: '#fbbf24', token: createVehicleToken(), updatedAt: now }
  ];
}

function createVehicleTracker(deps) {
  const {
    json, readBody, isSheetsAvailable, resolveActiveSpreadsheetId,
    getSheetMetadata, ensureDataTab, readValues, writeValues, sheetsRequest, spreadsheetEndpoint
  } = deps;

  let initialized = false;
  let initPromise = null;
  let writeTail = Promise.resolve();
  let persistenceMode = 'memory';
  let lastPersistError = '';

  const vehicles = new Map(); // id -> { id, name, memo, color, token, updatedAt }
  const liveState = new Map(); // id -> { lat, lng, accuracy, speed, speedKmh, heading, battery, charging, statusText, source, updatedAt, trail: [{lat,lng,ts}] }
  let home = { ...DEFAULT_HOME };
  const sseClients = new Set();

  function serializeWrite(fn) {
    const next = writeTail.then(fn);
    writeTail = next.catch(() => {});
    return next;
  }

  function vehicleSnapshot(v) {
    const live = liveState.get(v.id) || null;
    return {
      id: v.id,
      name: v.name,
      memo: v.memo || '',
      color: v.color || VALID_COLORS[0],
      token: v.token,
      updatedAt: v.updatedAt || '',
      live: live ? {
        lat: live.lat,
        lng: live.lng,
        accuracy: live.accuracy,
        speed: live.speed,
        speedKmh: live.speedKmh,
        heading: live.heading,
        battery: live.battery,
        charging: live.charging,
        statusText: live.statusText || '',
        source: live.source || 'gps',
        updatedAt: live.updatedAt
      } : null,
      trail: live ? live.trail : []
    };
  }

  function fullSnapshot(type = 'snapshot') {
    return {
      type,
      serverTime: Date.now(),
      persistence: persistenceMode,
      persistError: lastPersistError || undefined,
      home: { ...home },
      vehicles: [...vehicles.values()].map(vehicleSnapshot)
    };
  }

  function broadcast(payload) {
    const line = `data: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      if (client.destroyed || client.writableEnded) {
        sseClients.delete(client);
        continue;
      }
      try { client.write(line); } catch { sseClients.delete(client); }
    }
  }

  function loadFromLocalFile() {
    const file = String(process.env.VEHICLE_DATA_FILE || '').trim();
    if (!file || !fs.existsSync(file)) return false;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed && Array.isArray(parsed.vehicles)) {
        vehicles.clear();
        for (const item of parsed.vehicles) {
          if (item && item.id && item.name && item.token) {
            vehicles.set(item.id, {
              id: String(item.id),
              name: String(item.name).slice(0, 40),
              memo: String(item.memo || '').slice(0, 80),
              color: normalizeColor(item.color),
              token: String(item.token),
              updatedAt: String(item.updatedAt || '')
            });
          }
        }
        if (parsed.home && Number.isFinite(parsed.home.lat) && Number.isFinite(parsed.home.lng)) {
          home = {
            lat: Number(parsed.home.lat),
            lng: Number(parsed.home.lng),
            name: String(parsed.home.name || DEFAULT_HOME.name).slice(0, 40),
            configured: Boolean(parsed.home.configured)
          };
        }
        persistenceMode = 'file';
        return true;
      }
    } catch (_) {}
    return false;
  }

  function saveToLocalFile() {
    const file = String(process.env.VEHICLE_DATA_FILE || '').trim();
    if (!file) return;
    const payload = { home, vehicles: [...vehicles.values()] };
    fs.writeFileSync(file, JSON.stringify(payload, null, 2), 'utf8');
    persistenceMode = 'file';
  }

  async function loadFromSheets() {
    if (!isSheetsAvailable()) return false;
    const spreadsheetId = resolveActiveSpreadsheetId();
    if (!spreadsheetId) return false;
    const metadata = await getSheetMetadata(spreadsheetId);
    const hasTab = metadata.sheets?.some(s => s.properties?.title === VEHICLE_TAB);
    persistenceMode = 'sheets';
    if (!hasTab) return false;
    const rows = await readValues(`${VEHICLE_TAB}!A2:I`, spreadsheetId);
    if (!rows.length) return false;
    vehicles.clear();
    let foundVehicleOrConfig = false;
    for (const row of rows) {
      const id = String(row?.[0] || '').trim();
      if (!id) continue;
      foundVehicleOrConfig = true;
      if (id === CONFIG_ROW_ID) {
        const lat = Number(row[5]), lng = Number(row[6]);
        if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
          home = {
            lat,
            lng,
            name: String(row[7] || DEFAULT_HOME.name).trim().slice(0, 40) || DEFAULT_HOME.name,
            configured: true
          };
        }
        continue;
      }
      const name = String(row[1] || '').trim().slice(0, 40);
      if (!name) continue;
      vehicles.set(id, {
        id,
        name,
        memo: String(row[2] || '').trim().slice(0, 80),
        color: normalizeColor(row[3], vehicles.size),
        token: String(row[4] || '').trim() || createVehicleToken(),
        updatedAt: String(row[8] || '').trim()
      });
    }
    return foundVehicleOrConfig;
  }

  async function saveToSheets() {
    if (!isSheetsAvailable()) {
      saveToLocalFile();
      return;
    }
    const spreadsheetId = resolveActiveSpreadsheetId();
    if (!spreadsheetId) {
      saveToLocalFile();
      return;
    }
    const metadata = await getSheetMetadata(spreadsheetId);
    const sheetId = await ensureDataTab(metadata, VEHICLE_TAB, VEHICLE_HEADERS, spreadsheetId);
    const rows = [];
    if (home.configured) {
      rows.push([
        CONFIG_ROW_ID, '도장 위치', '', '', '',
        String(home.lat), String(home.lng), home.name, new Date().toISOString()
      ]);
    }
    for (const v of vehicles.values()) {
      rows.push([v.id, v.name, v.memo || '', v.color, v.token, '', '', '', v.updatedAt || new Date().toISOString()]);
    }
    // Clear existing data rows and rewrite cleanly so renames/deletes stay exact.
    await sheetsRequest(`${spreadsheetEndpoint(spreadsheetId)}/values/${encodeURIComponent(`${VEHICLE_TAB}!A2:I500`)}:clear`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    if (rows.length) {
      await writeValues(`${VEHICLE_TAB}!A2:I${rows.length + 1}`, rows, spreadsheetId);
    }
    persistenceMode = 'sheets';
    lastPersistError = '';
    return sheetId;
  }

  async function ensureInitialized() {
    if (initialized) return;
    if (initPromise) return initPromise;
    initPromise = (async () => {
      let loaded = false;
      try {
        loaded = await loadFromSheets();
      } catch (err) {
        lastPersistError = err?.message || 'sheets_load_failed';
        console.error('[vehicle-tracker] sheets load skipped:', lastPersistError);
      }
      if (!loaded) loaded = loadFromLocalFile();
      if (!loaded && vehicles.size === 0) {
        for (const v of createDefaultVehicles()) vehicles.set(v.id, v);
      }
      initialized = true;
    })().finally(() => { initPromise = null; });
    return initPromise;
  }

  async function persistBestEffort() {
    return serializeWrite(async () => {
      try {
        await saveToSheets();
      } catch (err) {
        lastPersistError = err?.message || 'persist_failed';
        console.error('[vehicle-tracker] persist error:', lastPersistError);
      }
    });
  }

  function validateLatLng(latRaw, lngRaw) {
    const lat = Number(latRaw);
    const lng = Number(lngRaw);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return null;
    }
    return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
  }

  function normalizeVehicleInput(body, existing = null) {
    const name = String(body?.name ?? existing?.name ?? '').trim().slice(0, 40);
    if (!name) throw new Error('차량 이름을 입력해 주세요.');
    const memo = String(body?.memo ?? existing?.memo ?? '').trim().slice(0, 80);
    const color = normalizeColor(body?.color ?? existing?.color, vehicles.size);
    return { name, memo, color };
  }

  async function handleRequest(req, res, url) {
    if (!url.pathname.startsWith('/api/vehicles')) return false;
    await ensureInitialized();

    // SSE real-time stream
    if (req.method === 'GET' && url.pathname === '/api/vehicles/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.flushHeaders();
      res.write(`retry: 2000\ndata: ${JSON.stringify(fullSnapshot('snapshot'))}\n\n`);
      sseClients.add(res);
      const ping = setInterval(() => {
        if (!res.destroyed && !res.writableEnded) {
          try { res.write(`event: heartbeat\ndata: ${Date.now()}\n\n`); } catch { sseClients.delete(res); }
        }
      }, 10000);
      res.on('close', () => { clearInterval(ping); sseClients.delete(res); });
      return true;
    }

    // List vehicles
    if (req.method === 'GET' && url.pathname === '/api/vehicles') {
      json(res, 200, fullSnapshot('list'));
      return true;
    }

    // Create vehicle
    if (req.method === 'POST' && url.pathname === '/api/vehicles') {
      if (vehicles.size >= MAX_VEHICLES) {
        json(res, 400, { error: `차량은 최대 ${MAX_VEHICLES}대까지 등록할 수 있어요.` });
        return true;
      }
      const body = await readBody(req);
      let data;
      try { data = normalizeVehicleInput(body); }
      catch (err) { json(res, 400, { error: err.message }); return true; }
      const item = {
        id: createVehicleId(),
        name: data.name,
        memo: data.memo,
        color: data.color,
        token: createVehicleToken(),
        updatedAt: new Date().toISOString()
      };
      vehicles.set(item.id, item);
      await persistBestEffort();
      broadcast(fullSnapshot('vehicles-changed'));
      json(res, 201, { vehicle: vehicleSnapshot(item), persistence: persistenceMode });
      return true;
    }

    // Update Dojang home location
    if (req.method === 'POST' && url.pathname === '/api/vehicles/home') {
      const body = await readBody(req);
      const coords = validateLatLng(body.lat, body.lng);
      if (!coords) {
        json(res, 400, { error: '유효한 도장 위도·경도 좌표를 입력해 주세요.' });
        return true;
      }
      const name = String(body.name || home.name || DEFAULT_HOME.name).trim().slice(0, 40) || DEFAULT_HOME.name;
      home = { lat: coords.lat, lng: coords.lng, name, configured: true };
      await persistBestEffort();
      broadcast(fullSnapshot('home-changed'));
      json(res, 200, { home: { ...home }, persistence: persistenceMode });
      return true;
    }

    // Single vehicle routes: /api/vehicles/:id[/action]
    const match = url.pathname.match(/^\/api\/vehicles\/([A-Za-z0-9_-]{3,40})(?:\/(ping|webhook|request-reconnect|clear-trail|transmitter))?$/);
    if (!match) {
      json(res, 404, { error: 'not_found' });
      return true;
    }
    const id = match[1];
    const action = match[2] || '';
    const vehicle = vehicles.get(id);
    if (!vehicle) {
      json(res, 404, { error: '차량을 찾을 수 없어요.' });
      return true;
    }

    // Verify transmitter link (for /vehicle-gps spare-phone page)
    if (req.method === 'GET' && action === 'transmitter') {
      const token = String(url.searchParams.get('token') || req.headers['x-vehicle-token'] || '');
      if (!safeEqual(token, vehicle.token)) {
        json(res, 403, { error: '송신 토큰이 올바르지 않아요. 장비실 QR 코드를 다시 스캔해 주세요.' });
        return true;
      }
      json(res, 200, {
        vehicle: { id: vehicle.id, name: vehicle.name, memo: vehicle.memo, color: vehicle.color },
        home: { ...home },
        reconnectRequestedAt: vehicle.reconnectRequestedAt || 0
      });
      return true;
    }

    // Receive live GPS ping from spare phone or indoor simulation
    if (req.method === 'POST' && action === 'ping') {
      const body = await readBody(req);
      const token = String(req.headers['x-vehicle-token'] || body.token || '');
      if (!safeEqual(token, vehicle.token)) {
        json(res, 403, { error: '송신 권한이 없어요. 차량 QR 코드를 다시 스캔해 주세요.' });
        return true;
      }
      const coords = validateLatLng(body.lat, body.lng);
      if (!coords) {
        json(res, 400, { error: '올바른 GPS 좌표가 필요해요.' });
        return true;
      }
      const now = Date.now();
      const prev = liveState.get(id);
      const accuracyRaw = Number(body.accuracy);
      const accuracy = Number.isFinite(accuracyRaw) && accuracyRaw >= 0 ? Math.min(5000, Math.round(accuracyRaw)) : null;

      let speedMs = Number(body.speed);
      if (!Number.isFinite(speedMs) || speedMs < 0) {
        // Compute fallback speed from previous ping if device didn't report speed
        if (prev && now > prev.updatedAt && (now - prev.updatedAt) < 120000) {
          const dist = haversineMeters(prev.lat, prev.lng, coords.lat, coords.lng);
          const dt = (now - prev.updatedAt) / 1000;
          speedMs = dist >= 5 && dt >= 1 ? Math.min(45, dist / dt) : 0;
        } else {
          speedMs = 0;
        }
      }
      speedMs = Math.max(0, Math.min(60, speedMs));
      const speedKmh = Math.round(speedMs * 3.6);

      let heading = Number(body.heading);
      if (!Number.isFinite(heading) || heading < 0 || heading > 360) {
        if (prev && haversineMeters(prev.lat, prev.lng, coords.lat, coords.lng) >= 6) {
          const toRad = d => (d * Math.PI) / 180;
          const y = Math.sin(toRad(coords.lng - prev.lng)) * Math.cos(toRad(coords.lat));
          const x = Math.cos(toRad(prev.lat)) * Math.sin(toRad(coords.lat))
            - Math.sin(toRad(prev.lat)) * Math.cos(toRad(coords.lat)) * Math.cos(toRad(coords.lng - prev.lng));
          heading = (Math.round((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
        } else {
          heading = prev?.heading ?? null;
        }
      } else {
        heading = Math.round(heading) % 360;
      }

      const batteryRaw = body.battery === null || body.battery === undefined ? null : Number(body.battery);
      const battery = batteryRaw !== null && Number.isFinite(batteryRaw)
        ? Math.max(0, Math.min(100, Math.round(batteryRaw)))
        : (prev?.battery ?? null);
      const charging = typeof body.charging === 'boolean' ? body.charging : (prev?.charging ?? null);
      const statusText = String(body.statusText ?? prev?.statusText ?? '').trim().slice(0, 30);
      const source = body.source === 'demo' ? 'demo' : 'gps';

      const trail = prev ? prev.trail.slice() : [];
      const lastPoint = trail[trail.length - 1];
      if (!lastPoint || haversineMeters(lastPoint.lat, lastPoint.lng, coords.lat, coords.lng) >= 5 || (now - lastPoint.ts) >= 10000) {
        trail.push({ lat: coords.lat, lng: coords.lng, ts: now });
        if (trail.length > MAX_TRAIL_POINTS) trail.splice(0, trail.length - MAX_TRAIL_POINTS);
      }

      liveState.set(id, {
        lat: coords.lat,
        lng: coords.lng,
        accuracy,
        speed: Number(speedMs.toFixed(2)),
        speedKmh,
        heading,
        battery,
        charging,
        statusText,
        source,
        updatedAt: now,
        trail
      });

      const snap = vehicleSnapshot(vehicle);
      broadcast({ type: 'vehicle-ping', serverTime: now, vehicle: snap });
      json(res, 200, { ok: true, serverTime: now, vehicle: snap, reconnectRequestedAt: vehicle.reconnectRequestedAt || 0 });
      return true;
    }

    // Traccar Client (background GPS app) webhook endpoint
    if ((req.method === 'GET' || req.method === 'POST') && action === 'webhook') {
      const body = req.method === 'POST' ? await readBody(req).catch(() => ({})) : {};
      const token = String(req.headers['x-vehicle-token'] || url.searchParams.get('token') || body.token || '');
      if (!safeEqual(token, vehicle.token)) {
        json(res, 403, { error: '유효하지 않은 차량 연동 토큰이에요.' });
        return true;
      }
      const lat = url.searchParams.get('lat') ?? body.lat ?? body.latitude;
      const lng = url.searchParams.get('lon') ?? url.searchParams.get('lng') ?? body.lon ?? body.lng ?? body.longitude;
      const coords = validateLatLng(lat, lng);
      if (!coords) {
        json(res, 400, { error: 'lat, lon 좌표가 필요해요.' });
        return true;
      }
      const now = Date.now();
      const prev = liveState.get(id);
      const rawSpeed = Number(url.searchParams.get('speed') ?? body.speed ?? 0);
      // Traccar Client OsmAnd protocol sends speed in knots when `id` query param is present
      const isTraccarOsmAnd = url.searchParams.has('id');
      const speedMs = Number.isFinite(rawSpeed) && rawSpeed >= 0
        ? Math.min(60, isTraccarOsmAnd ? rawSpeed * 0.514444 : rawSpeed)
        : 0;
      const headingRaw = Number(url.searchParams.get('bearing') ?? url.searchParams.get('heading') ?? body.heading);
      const heading = Number.isFinite(headingRaw) && headingRaw >= 0 && headingRaw <= 360 ? Math.round(headingRaw) % 360 : (prev?.heading ?? null);
      const batteryRaw = Number(url.searchParams.get('batt') ?? url.searchParams.get('battery') ?? body.battery);
      const battery = Number.isFinite(batteryRaw) && batteryRaw >= 0 && batteryRaw <= 100 ? Math.round(batteryRaw) : (prev?.battery ?? null);
      const accRaw = Number(url.searchParams.get('accuracy') ?? body.accuracy);
      const accuracy = Number.isFinite(accRaw) && accRaw >= 0 ? Math.min(5000, Math.round(accRaw)) : null;
      const trail = prev ? prev.trail.slice() : [];
      const lastPoint = trail[trail.length - 1];
      if (!lastPoint || haversineMeters(lastPoint.lat, lastPoint.lng, coords.lat, coords.lng) >= 5 || (now - lastPoint.ts) >= 10000) {
        trail.push({ lat: coords.lat, lng: coords.lng, ts: now });
        if (trail.length > MAX_TRAIL_POINTS) trail.splice(0, trail.length - MAX_TRAIL_POINTS);
      }
      liveState.set(id, {
        lat: coords.lat,
        lng: coords.lng,
        accuracy,
        speed: Number(speedMs.toFixed(2)),
        speedKmh: Math.round(speedMs * 3.6),
        heading,
        battery,
        charging: prev?.charging ?? null,
        statusText: String(url.searchParams.get('status') || body.statusText || '운행 중').trim().slice(0, 30),
        source: 'gps',
        updatedAt: now,
        trail
      });
      const snap = vehicleSnapshot(vehicle);
      broadcast({ type: 'vehicle-ping', serverTime: now, vehicle: snap });
      json(res, 200, { ok: true, serverTime: now, vehicle: snap });
      return true;
    }

    // Tablet-initiated reconnect signal for an open spare phone transmitter
    if (req.method === 'POST' && action === 'request-reconnect') {
      vehicle.reconnectRequestedAt = Date.now();
      broadcast(fullSnapshot('reconnect-requested'));
      json(res, 200, { ok: true, requestedAt: vehicle.reconnectRequestedAt, vehicle: vehicleSnapshot(vehicle) });
      return true;
    }

    // Clear route trail
    if (req.method === 'POST' && action === 'clear-trail') {
      const prev = liveState.get(id);
      if (prev) {
        prev.trail = [{ lat: prev.lat, lng: prev.lng, ts: prev.updatedAt }];
      }
      broadcast(fullSnapshot('trail-cleared'));
      json(res, 200, { ok: true, vehicle: vehicleSnapshot(vehicle) });
      return true;
    }

    // Rename / update vehicle
    if (req.method === 'PUT' && !action) {
      const body = await readBody(req);
      let data;
      try { data = normalizeVehicleInput(body, vehicle); }
      catch (err) { json(res, 400, { error: err.message }); return true; }
      vehicle.name = data.name;
      vehicle.memo = data.memo;
      vehicle.color = data.color;
      if (body.regenerateToken === true) vehicle.token = createVehicleToken();
      vehicle.updatedAt = new Date().toISOString();
      await persistBestEffort();
      broadcast(fullSnapshot('vehicles-changed'));
      json(res, 200, { vehicle: vehicleSnapshot(vehicle), persistence: persistenceMode });
      return true;
    }

    // Delete vehicle
    if (req.method === 'DELETE' && !action) {
      vehicles.delete(id);
      liveState.delete(id);
      await persistBestEffort();
      broadcast(fullSnapshot('vehicles-changed'));
      json(res, 200, { ok: true, id, persistence: persistenceMode });
      return true;
    }

    json(res, 405, { error: 'method_not_allowed' });
    return true;
  }

  return { handleRequest, fullSnapshot };
}

module.exports = { createVehicleTracker, VEHICLE_TAB, VEHICLE_HEADERS };
