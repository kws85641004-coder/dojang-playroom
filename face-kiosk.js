import { FaceLandmarker, FilesetResolver } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/vision_bundle.mjs';
import { armShutterSound, captureSnapshot } from './face-capture.js';

const $ = selector => document.querySelector(selector);
const camera = $('#camera');
const statusTitle = $('#statusTitle');
const statusText = $('#statusText');
const connectPanel = $('#connectPanel');
const mainPanel = $('#mainPanel');
const enrollPanel = $('#enrollPanel');
const templatesStore = 'templates';
const DB_NAME = 'dojang-face-kiosk';
const DB_VERSION = 1;
const MODEL_URL = '/models/mobilefacenet.onnx';
const FACE_TASK_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';
const kioskTokenKey = 'dojo-face-kiosk-session';
const MATCH_THRESHOLD = 0.76;
const MATCH_MARGIN = 0.10;
const EMBEDDING_COUNT = 5;
const SAME_STUDENT_COOLDOWN_MS = 8000;
const MATCH_RETRY_MS = 1500;
const MATCH_ABSENCE_MS = 600;
const MATCH_FRESH_MS = 1500;
let stream = null;
let detector = null;
let session = null;
let db = null;
let templates = [];
let loopId = 0;
let isProcessing = false;
let matchPending = '';
let matchLastSeen = 0;
let scanGeneration = 0;
let kioskGeneration = 0;
let receiptVersion = 0;
const recentStudents = new Map();
const arrivalRequests = new Map();
let enrollAllowedUntil = 0;
let activeTab = 'main';
let faceEncryptionKey = null;
let rosterNames = new Set();
let profileRevisions = new Map();
let templatesVerifiedAt = 0;
let captureGeneration = 0;
let captureBusy = false;
let delegatedCapture = null;
let serverFaceStoreUnavailable = false;

async function refreshTemplates() {
  const generation = kioskGeneration;
  let data = null;
  try {
    data = await fetchJson('/api/face/profiles');
    serverFaceStoreUnavailable = false;
  } catch (error) {
    // 서버 얼굴 보관함(FACE_STORE_KEY/FACE_STORE_DIR) 미설정(503) 시 카메라를 끄지 않고 기기 암호화 저장소로 폴백
    if (error?.status !== 503) throw error;
    serverFaceStoreUnavailable = true;
    data = { profiles: [], excludedNames: [] };
  }
  const local = await getAllTemplates();
  if (generation !== kioskGeneration || delegatedCapture) return;
  const excluded = new Set(data.excludedNames || []);
  const merged = new Map(local.filter(item => rosterNames.has(item.studentName) && !excluded.has(item.studentName)).map(item => [item.studentName, item]));
  for (const item of data.profiles || []) merged.set(item.studentName, item);
  profileRevisions = new Map((data.profiles || []).map(item => [item.studentName, item.revision]));
  templates = [...merged.values()].map(item => ({ ...item, vector: normalizeVector(item.vector) }));
  templatesVerifiedAt = Date.now();
  if (matchPending && !merged.has(matchPending)) clearMatch();
}

function showMessage(message, duration = 3500) {
  const el = $('#globalMessage');
  el.textContent = message;
  el.classList.add('show');
  window.clearTimeout(showMessage.timer);
  showMessage.timer = window.setTimeout(() => el.classList.remove('show'), duration);
}

function setStatus(title, text) {
  statusTitle.textContent = title;
  statusText.textContent = text;
}

async function openDatabase() {
  if (db) return db;
  db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const value = request.result;
      if (!value.objectStoreNames.contains(templatesStore)) value.createObjectStore(templatesStore, { keyPath: 'studentName' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('기기 저장소를 열지 못했어요.'));
  });
  return db;
}

async function getAllTemplates() {
  const database = await openDatabase();
  const records = await new Promise((resolve, reject) => {
    const request = database.transaction(templatesStore, 'readonly').objectStore(templatesStore).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
  if (!faceEncryptionKey) return [];
  const result = [];
  for (const record of records) {
    try {
      const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Uint8Array.from(record.iv) }, faceEncryptionKey, Uint8Array.from(record.ciphertext));
      result.push({ studentName: record.studentName, vector: Array.from(new Float32Array(bytes)) });
    } catch (error) { console.warn('Skipping an unreadable encrypted template:', error); }
  }
  return result;
}

async function putTemplate(studentName, vector) {
  if (!faceEncryptionKey) throw new Error('PIN으로 키오스크를 먼저 열어 주세요.');
  const database = await openDatabase();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, faceEncryptionKey, Float32Array.from(vector).buffer));
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(templatesStore, 'readwrite');
    transaction.objectStore(templatesStore).put({ studentName, iv: Array.from(iv), ciphertext: Array.from(ciphertext), updatedAt: new Date().toISOString(), model: 'MobileFaceNet-128' });
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

async function deleteTemplate(studentName) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(templatesStore, 'readwrite');
    transaction.objectStore(templatesStore).delete(studentName);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

async function unlockTemplateEncryption(pin) {
  const saltKey = `${DB_NAME}-salt`;
  const stored = localStorage.getItem(saltKey);
  const salt = stored ? Uint8Array.from(atob(stored), char => char.charCodeAt(0)) : crypto.getRandomValues(new Uint8Array(16));
  if (!stored) localStorage.setItem(saltKey, btoa(String.fromCharCode(...salt)));
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  faceEncryptionKey = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 180000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function loadModels() {
  if (detector && session) return;
  setStatus('인식 기능을 준비하고 있어요', '처음 한 번은 태블릿에 모델을 내려받습니다. 잠시 기다려 주세요.');
  const ort = window.ort;
  if (!ort?.InferenceSession) throw new Error('ONNX Runtime을 불러오지 못했어요. 네트워크 연결을 확인해 주세요.');
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  const [visionFiles, faceSession] = await Promise.all([
    FilesetResolver.forVisionTasks(WASM_URL),
    ort.InferenceSession.create(MODEL_URL, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' })
  ]);
  detector = await FaceLandmarker.createFromOptions(visionFiles, {
    baseOptions: { modelAssetPath: FACE_TASK_URL, delegate: 'CPU' },
    runningMode: 'VIDEO', numFaces: 1,
    minFaceDetectionConfidence: 0.65,
    minFacePresenceConfidence: 0.65,
    minTrackingConfidence: 0.65,
    outputFaceBlendshapes: false,
    outputFacialTransformationMatrixes: false
  });
  session = faceSession;
}

function averagePoints(landmarks, indices, width, height) {
  const points = indices.map(index => landmarks[index]).filter(Boolean);
  if (!points.length) throw new Error('얼굴 위치를 확인할 수 없어요.');
  return points.reduce((sum, point) => ({ x: sum.x + point.x * width / points.length, y: sum.y + point.y * height / points.length }), { x: 0, y: 0 });
}

function alignFace(landmarks) {
  if (landmarks.length < 292) throw new Error('얼굴을 다시 맞춰 주세요.');
  const w = camera.videoWidth;
  const h = camera.videoHeight;
  const src = [
    averagePoints(landmarks, [33, 133, 159, 145], w, h),
    averagePoints(landmarks, [362, 263, 386, 374], w, h),
    { x: landmarks[1].x * w, y: landmarks[1].y * h },
    { x: landmarks[61].x * w, y: landmarks[61].y * h },
    { x: landmarks[291].x * w, y: landmarks[291].y * h }
  ];
  const target = [{ x: 38.3, y: 51.7 }, { x: 73.5, y: 51.5 }, { x: 56, y: 71.7 }, { x: 41.5, y: 92.4 }, { x: 70.7, y: 92.2 }];
  const sourceCenter = src.reduce((sum, p) => ({ x: sum.x + p.x / src.length, y: sum.y + p.y / src.length }), { x: 0, y: 0 });
  const targetCenter = target.reduce((sum, p) => ({ x: sum.x + p.x / target.length, y: sum.y + p.y / target.length }), { x: 0, y: 0 });
  let real = 0, imag = 0, denom = 0;
  for (let i = 0; i < src.length; i++) {
    const x = src[i].x - sourceCenter.x, y = src[i].y - sourceCenter.y;
    const u = target[i].x - targetCenter.x, v = target[i].y - targetCenter.y;
    real += x * u + y * v;
    imag += x * v - y * u;
    denom += x * x + y * y;
  }
  if (denom < 1) throw new Error('얼굴을 더 가까이 보여 주세요.');
  real /= denom;
  imag /= denom;
  const tx = targetCenter.x - real * sourceCenter.x + imag * sourceCenter.y;
  const ty = targetCenter.y - imag * sourceCenter.x - real * sourceCenter.y;
  const canvas = document.createElement('canvas');
  canvas.width = 112;
  canvas.height = 112;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.setTransform(real, imag, -imag, real, tx, ty);
  context.drawImage(camera, 0, 0, w, h);
  context.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}

function normalizeVector(values) {
  let norm = 0;
  for (const value of values) norm += value * value;
  norm = Math.sqrt(norm) || 1;
  return Float32Array.from(values, value => value / norm);
}

async function embeddingFrom(landmarks) {
  const canvas = alignFace(landmarks);
  const pixels = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, 112, 112).data;
  const tensorData = new Float32Array(3 * 112 * 112);
  for (let y = 0; y < 112; y++) {
    for (let x = 0; x < 112; x++) {
      const source = (y * 112 + x) * 4;
      const dest = y * 112 + x;
      tensorData[dest] = pixels[source] / 127.5 - 1;
      tensorData[112 * 112 + dest] = pixels[source + 1] / 127.5 - 1;
      tensorData[2 * 112 * 112 + dest] = pixels[source + 2] / 127.5 - 1;
    }
  }
  const ort = window.ort;
  if (session.inputNames.length !== 2 || session.outputNames.length !== 1) throw new Error('얼굴 인식 모델 입력 구조를 확인할 수 없어요.');
  const input = new ort.Tensor('float32', tensorData, [1, 3, 112, 112]);
  const output = await session.run({ [session.inputNames[0]]: input, [session.inputNames[1]]: input });
  const embeddings = output[session.outputNames[0]];
  if (embeddings.data.length < 128) throw new Error('얼굴 특징값을 만들 수 없어요.');
  return normalizeVector(embeddings.data.slice(0, 128));
}

function cosine(a, b) {
  let value = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) value += a[i] * b[i];
  return value;
}

function averagedEmbedding(vectors) {
  const output = new Float32Array(vectors[0].length);
  for (const vector of vectors) for (let i = 0; i < output.length; i++) output[i] += vector[i] / vectors.length;
  return normalizeVector(output);
}

function setMatch(name) {
  matchPending = name;
  $('#matchName').textContent = `${name} 맞나요?`;
  $('#matchConfirm').hidden = false;
  setStatus('얼굴을 확인해 주세요', '이름이 맞으면 아래 버튼을 눌러 출석 대기 명단에 올려요.');
}

function clearMatch() {
  matchPending = '';
  matchLastSeen = 0;
  $('#matchConfirm').hidden = true;
  $('#matchName').textContent = '';
}

function resetMatchPrompt() {
  clearMatch();
  setStatus('다시 인식할게요', '카메라 앞에 한 명씩 서 주세요.');
}

function renderPendingArrivals() {
  const element = $('#pendingArrivals');
  element.hidden = arrivalRequests.size === 0;
  element.textContent = arrivalRequests.size ? `출석 대기 저장 중 · ${arrivalRequests.size}명` : '';
}

async function scanFrame() {
  if (!stream || !detector || !session || camera.readyState < 2 || isProcessing) return;
  if (activeTab !== 'main' || document.hidden || delegatedCapture) return;
  const generation = scanGeneration;
  isProcessing = true;
  try {
    if (Date.now() - templatesVerifiedAt >= 5000) {
      try { await refreshTemplates(); }
      catch (_) { templates = []; clearMatch(); setStatus('얼굴 등록 상태 확인 필요', '연결을 확인해 주세요. 삭제·복원 상태를 확인한 후 다시 인식해요.'); return; }
    }
    if (generation !== scanGeneration || activeTab !== 'main' || !templates.length) return;
    const seenAt = performance.now();
    const faces = detector.detectForVideo(camera, seenAt).faceLandmarks || [];
    let name = '';
    if (faces.length === 1) {
      const vector = await embeddingFrom(faces[0]);
      let best = -Infinity, second = -1, candidate = '';
      for (const template of templates) {
        const score = cosine(vector, template.vector);
        if (score > best) { second = Math.max(second, best); best = score; candidate = template.studentName; }
        else if (score > second) second = score;
      }
      if (best >= MATCH_THRESHOLD && best - second >= MATCH_MARGIN) name = candidate;
    }
    if (generation !== scanGeneration || activeTab !== 'main' || document.hidden || !stream) return;
    if (matchPending && ((name && name !== matchPending) || (!name && seenAt - matchLastSeen >= MATCH_ABSENCE_MS))) {
      // Never change the student underneath an existing confirmation button.
      resetMatchPrompt();
      return;
    }
    if (!name) return;
    if (!matchPending && !arrivalRequests.has(name) && performance.now() >= (recentStudents.get(name) || 0)) {
      recentStudents.delete(name);
      setMatch(name);
    }
    if (matchPending === name) matchLastSeen = seenAt;
  } catch (error) {
    if (generation === scanGeneration && matchPending && performance.now() - matchLastSeen >= MATCH_ABSENCE_MS) resetMatchPrompt();
    console.warn('Face scan frame skipped:', error);
  } finally {
    isProcessing = false;
  }
}

async function startCamera() {
  if (stream) return;
  try {
    await loadModels();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 800 } }, audio: false });
    camera.srcObject = stream;
    await camera.play();
    $('#cameraPlaceholder').hidden = true;
    $('#cameraBtn').textContent = '카메라 종료';
    if (!delegatedCapture) await refreshTemplates();
    if (serverFaceStoreUnavailable) {
      setStatus('준비됐어요 (기기 저장 모드)', templates.length ? '화면을 보고 카메라 앞에 서 주세요. (이 기기 암호화 저장소 사용 중)' : '등록된 얼굴이 아직 없어요. 등록 모드에서 얼굴을 먼저 등록해 주세요.');
    } else {
      setStatus('준비됐어요', templates.length ? '화면을 보고 카메라 앞에 서 주세요.' : '등록된 얼굴이 아직 없어요. 사범님이 얼굴을 먼저 등록해 주세요.');
    }
    const startedStream = stream;
    const scan = async () => {
      await scanFrame();
      if (stream === startedStream) loopId = requestAnimationFrame(scan);
    };
    loopId = requestAnimationFrame(scan);
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    camera.srcObject = null;
    $('#cameraPlaceholder').hidden = false;
    $('#cameraBtn').textContent = '카메라 시작';
    setStatus('카메라를 시작하지 못했어요', error.message || '카메라 권한과 네트워크를 확인해 주세요.');
  }
}

function stopCamera() {
  cancelAnimationFrame(loopId);
  scanGeneration += 1;
  captureGeneration += 1;
  clearMatch();
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  camera.srcObject = null;
  $('#cameraPlaceholder').hidden = false;
  $('#cameraBtn').textContent = '카메라 시작';
}

async function fetchJson(path, options = {}) {
  const token = delegatedCapture?.token || sessionStorage.getItem(kioskTokenKey) || '';
  const response = await fetch(path, {
    ...options,
    cache: 'no-store',
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), 'x-spec-session': token, ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `요청 실패 (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

async function connectWithPin(pin, target = 'kiosk') {
  const response = await fetch('/api/spec/auth', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin, scope: 'face-kiosk' })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.token) throw new Error(response.status === 429 ? 'PIN 입력이 여러 번 틀렸어요. 잠시 후 다시 시도해 주세요.' : 'PIN을 확인해 주세요.');
  await unlockTemplateEncryption(pin);
  sessionStorage.setItem(kioskTokenKey, data.token);
  if (target === 'kiosk') await enterKiosk();
  else await enterEnrollment();
  return data.token;
}

async function enterKiosk() {
  const roster = await fetchJson(`/api/face/roster?date=${encodeURIComponent(todayIsoDate())}`);
  rosterNames = new Set(roster.names || []);
  connectPanel.hidden = true;
  mainPanel.hidden = false;
  $('#lockBtn').hidden = false;
  $('#pinInput').value = '';
  $('#studentSelect').innerHTML = '<option value="">학생을 선택해 주세요</option>' + (roster.names || []).map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
}

async function enterEnrollment() {
  if (!delegatedCapture) await enterKiosk();
  enrollAllowedUntil = delegatedCapture?.expiresAt || Date.now() + 120000;
  $('#enrollGateForm').hidden = true;
  $('#enrollPinInput').value = '';
  $('#enrollTools').hidden = false;
  await startCamera();
  $('#enrollMessage').textContent = stream ? '학생을 선택하고 동의 확인 후 촬영을 누르세요. 3초 뒤 사진과 얼굴 특징값을 저장해요.' : '카메라 권한을 허용한 뒤 카메라 시작을 눌러 주세요.';
  $('#studentSelect').focus();
}

function todayIsoDate() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

async function handleConfirm() {
  const name = matchPending;
  if (!name || arrivalRequests.has(name)) return;
  if (!stream || activeTab !== 'main' || document.hidden || performance.now() - matchLastSeen > MATCH_FRESH_MS) {
    resetMatchPrompt();
    return;
  }
  const generation = kioskGeneration;
  const receipt = ++receiptVersion;
  const body = JSON.stringify({ studentName: name, date: todayIsoDate() });
  clearMatch();
  arrivalRequests.set(name, receipt);
  setStatus('다음 학생은 카메라를 봐 주세요', '확인한 학생의 출석 대기를 저장하고 있어요.');
  renderPendingArrivals();
  try {
    let result;
    for (let attempt = 0; ; attempt += 1) {
      try {
        result = await fetchJson('/api/face/arrival', { method: 'POST', body, signal: AbortSignal.timeout(12000) });
        break;
      } catch (error) {
        if (attempt || generation !== kioskGeneration || (error.status && ![429, 502, 503, 504].includes(error.status))) throw error;
        await new Promise(resolve => setTimeout(resolve, 500));
        if (generation !== kioskGeneration) return;
      }
    }
    if (generation !== kioskGeneration) return;
    recentStudents.set(name, performance.now() + SAME_STUDENT_COOLDOWN_MS);
    if (activeTab !== 'main' || !stream) return;
    const title = result.status === 'assigned' ? '오늘 출석이 이미 지정됐어요' : result.duplicate ? '이미 대기 명단에 있어요' : '출석 대기 등록 완료';
    if (receipt === receiptVersion && !matchPending) {
      setStatus(title, `${name} · ${result.duplicate ? '중복 등록하지 않았어요.' : '사범님이 반을 정하면 출석부에 기록돼요.'}`);
    }
  } catch (error) {
    if (generation !== kioskGeneration || activeTab !== 'main' || !stream) return;
    const message = error.status === 401 ? '사범님이 키오스크에 다시 연결해 주세요.' : '다시 얼굴을 확인하거나 사범님께 알려 주세요.';
    if (receipt === receiptVersion && !matchPending) setStatus('대기 등록을 확인하지 못했어요', message);
    // A failed earlier save must remain visible even if a different student is confirming.
    showMessage(`${name} · ${message}`, 5000);
    recentStudents.set(name, performance.now() + MATCH_RETRY_MS);
  } finally {
    if (generation === kioskGeneration && arrivalRequests.get(name) === receipt) {
      arrivalRequests.delete(name);
      renderPendingArrivals();
    }
  }
}

function syncEnrollModeUI() {
  const badge = $('#enrollModeBadge');
  const quickBtn = $('#quickEnrollShootBtn');
  const inEnroll = activeTab === 'enroll' && !$('#enrollTools').hidden;
  const selectedName = $('#studentSelect')?.value || '';
  if (badge) {
    badge.hidden = !inEnroll;
    badge.textContent = selectedName ? `📸 등록 모드 · ${selectedName} 촬영 대기` : '📸 등록 모드 · 학생을 선택해 주세요';
  }
  if (quickBtn) {
    quickBtn.hidden = !inEnroll;
    quickBtn.textContent = selectedName ? `📸 ${selectedName} 등록 촬영` : '📸 얼굴 촬영·등록';
  }
}

function openEnrollPanel() {
  scanGeneration += 1;
  captureGeneration += 1;
  clearMatch();
  activeTab = 'enroll';
  enrollAllowedUntil = 0;
  mainPanel.hidden = false;
  enrollPanel.hidden = false;
  $('#enrollTools').hidden = true;
  $('#enrollGateForm').hidden = false;
  $('#enrollConsent').checked = true;
  $('#enrollPinInput').value = '';
  $('#enrollMessage').textContent = 'PIN 확인 후 학생을 선택하고 촬영하면 바로 등록돼요.';
  syncEnrollModeUI();
}

function closeEnrollPanel() {
  captureGeneration += 1;
  activeTab = 'main';
  enrollPanel.hidden = true;
  mainPanel.hidden = false;
  $('#enrollPinInput').value = '';
  enrollAllowedUntil = 0;
  syncEnrollModeUI();
}

async function captureEnrollment() {
  if (captureBusy) return;
  const name = $('#studentSelect').value;
  if (!name) return ($('#enrollMessage').textContent = '먼저 학생을 선택해 주세요.');
  if (Date.now() > enrollAllowedUntil) return ($('#enrollMessage').textContent = 'PIN 확인이 만료됐어요. 다시 확인해 주세요.');
  if (!$('#enrollConsent').checked) return ($('#enrollMessage').textContent = '학생·보호자 동의를 먼저 확인해 주세요.');
  if (!stream) {
    $('#enrollMessage').textContent = '카메라를 자동으로 켜고 있어요…';
    try { await startCamera(); } catch (_) {}
    if (!stream) return ($('#enrollMessage').textContent = '카메라를 켜지 못했어요. 카메라 권한을 확인해 주세요.');
  }
  armShutterSound();
  const generation = ++captureGeneration;
  const valid = () => generation === captureGeneration && activeTab === 'enroll' && Boolean(stream) && Date.now() <= enrollAllowedUntil && $('#studentSelect').value === name;
  const button = $('#captureEnrollBtn');
  const quickBtn = $('#quickEnrollShootBtn');
  captureBusy = true;
  button.disabled = true;
  if (quickBtn) quickBtn.disabled = true;
  $('#studentSelect').disabled = true;
  $('#deleteFaceBtn').disabled = true;
  const samples = [];
  try {
    setStatus('등록 촬영 중', `${name} 학생, 카메라 중앙을 봐 주세요!`);
    const snapshot = await captureSnapshot(camera, $('#captureCountdown'), valid);
    setStatus('얼굴 분석 중', `${name} 얼굴 특징을 저장하고 있어요…`);
    let attempts = 0;
    const maxAttempts = EMBEDDING_COUNT * 4;
    while (samples.length < EMBEDDING_COUNT && attempts < maxAttempts) {
      attempts += 1;
      await new Promise(resolve => setTimeout(resolve, 350));
      if (!valid() || document.hidden) throw new Error('촬영이 취소됐어요. 다시 촬영해 주세요.');
      const result = detector.detectForVideo(camera, performance.now());
      const landmarks = result.faceLandmarks?.[0];
      if (landmarks) samples.push(await embeddingFrom(landmarks));
    }
    if (samples.length < EMBEDDING_COUNT) {
      throw new Error('얼굴이 잘 보이지 않아요. 정면을 보고 다시 촬영해 주세요.');
    }
    if (!valid()) throw new Error('촬영 인증을 다시 확인해 주세요.');
    const vector = averagedEmbedding(samples);
    let savedLocallyOnly = false;
    try {
      const saved = await fetchJson('/api/face/profiles', { method: 'POST', body: JSON.stringify({ studentName: name, vector: Array.from(vector), snapshot, consent: true, revision: profileRevisions.get(name) || 0 }) });
      if (generation !== captureGeneration) return;
      serverFaceStoreUnavailable = false;
      profileRevisions.set(name, saved.profile.revision);
      if (faceEncryptionKey) {
        try { await putTemplate(name, vector); }
        catch (_) { showMessage('서버에 저장했어요. 이 기기의 암호화 저장소는 다시 확인해 주세요.'); }
      }
    } catch (error) {
      if (error?.status !== 503 || delegatedCapture) throw error;
      if (generation !== captureGeneration) return;
      if (!faceEncryptionKey) throw new Error('PIN으로 키오스크를 먼저 열어 주세요.');
      serverFaceStoreUnavailable = true;
      await putTemplate(name, vector);
      savedLocallyOnly = true;
    }
    if (!delegatedCapture) await refreshTemplates();
    if (savedLocallyOnly) {
      setStatus('얼굴 등록 완료 (기기 저장)', `${name}의 얼굴 특징값을 이 기기 암호화 저장소에 저장했어요.`);
      $('#enrollMessage').textContent = `${name} 등록이 완료됐어요 (이 기기 암호화 저장소 저장). 바로 얼굴 출석을 사용할 수 있어요.`;
    } else {
      setStatus('얼굴 등록 완료', `${name}의 등록사진과 얼굴 특징값을 안전하게 저장했어요.`);
      $('#enrollMessage').textContent = `${name} 등록이 완료됐어요. 다음 학생을 등록하거나 닫기를 눌러 주세요.`;
    }
    if (delegatedCapture) window.parent.postMessage({ type: 'dojang-face-enrollment-saved', studentName: name }, location.origin);
  } catch (error) {
    if (generation === captureGeneration) $('#enrollMessage').textContent = error.message || '등록 중 문제가 생겼어요.';
  } finally {
    captureBusy = false;
    button.disabled = false;
    if (quickBtn) quickBtn.disabled = false;
    $('#studentSelect').disabled = Boolean(delegatedCapture);
    $('#deleteFaceBtn').disabled = false;
    syncEnrollModeUI();
  }
}

$('#connectForm').addEventListener('submit', async event => {
  event.preventDefault();
  $('#connectMessage').textContent = '';
  try {
    await connectWithPin($('#pinInput').value.trim());
  } catch (error) { $('#connectMessage').textContent = error.message; }
});
$('#cameraBtn').addEventListener('click', () => stream ? stopCamera() : startCamera());
$('#enrollBtn').addEventListener('click', openEnrollPanel);
$('#closeEnrollBtn').addEventListener('click', closeEnrollPanel);
$('#enrollGateForm').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  if (button) button.disabled = true;
  try {
    await connectWithPin($('#enrollPinInput').value.trim(), 'enroll');
    syncEnrollModeUI();
    if (!stream) startCamera().catch(() => {});
  } catch (error) { $('#enrollMessage').textContent = error.message; }
  finally { if (button) button.disabled = false; }
});
$('#captureEnrollBtn').addEventListener('click', captureEnrollment);
$('#quickEnrollShootBtn')?.addEventListener('click', captureEnrollment);
$('#studentSelect')?.addEventListener('change', syncEnrollModeUI);
$('#deleteFaceBtn').addEventListener('click', async () => {
  const name = $('#studentSelect').value;
  if (!name) return showMessage('먼저 학생을 선택해 주세요.');
  if (Date.now() > enrollAllowedUntil) return showMessage('PIN 확인이 만료됐어요. 다시 확인해 주세요.');
  if (!window.confirm(`${name}의 얼굴 인식을 중지할까요? 등록사진과 특징값은 보관되며 등록사진 보관함에서 복원할 수 있어요.`)) return;
  try {
    if (serverFaceStoreUnavailable) {
      await deleteTemplate(name);
      await refreshTemplates();
      $('#enrollMessage').textContent = `${name}의 이 기기 얼굴 등록을 삭제했어요.`;
      return;
    }
    // Descriptor-only local registrations are archived before their recognition is disabled.
    if (!profileRevisions.has(name)) {
      if (!$('#enrollConsent').checked) return showMessage('기존 얼굴값 보관에 대한 학생·보호자 동의를 확인해 주세요.');
      const local = (await getAllTemplates()).find(item => item.studentName === name);
      if (!local) return showMessage('등록된 얼굴이 없어요.');
      const result = await fetchJson('/api/face/profiles', { method: 'POST', body: JSON.stringify({ studentName: name, vector: local.vector, revision: 0, consent: true }) });
      profileRevisions.set(name, result.profile.revision);
    }
    await fetchJson(`/api/face/profiles/${await faceProfileId(name)}`, { method: 'DELETE', body: JSON.stringify({ studentName: name, revision: profileRevisions.get(name) }) });
    await refreshTemplates();
    $('#enrollMessage').textContent = `${name}의 얼굴 인식을 중지했어요. 등록사진 보관함에서 복원할 수 있어요.`;
  } catch (error) {
    if (error?.status === 503) {
      serverFaceStoreUnavailable = true;
      await deleteTemplate(name);
      await refreshTemplates();
      $('#enrollMessage').textContent = `${name}의 이 기기 얼굴 등록을 삭제했어요.`;
      return;
    }
    $('#enrollMessage').textContent = error.message;
  }
});
$('#confirmMatchBtn').addEventListener('click', handleConfirm);
$('#rejectMatchBtn').addEventListener('click', () => {
  if (!matchPending) return;
  recentStudents.set(matchPending, performance.now() + MATCH_RETRY_MS);
  resetMatchPrompt();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  scanGeneration += 1;
  captureGeneration += 1;
  templatesVerifiedAt = 0;
  if (matchPending) resetMatchPrompt();
});
$('#lockBtn').addEventListener('click', () => {
  kioskGeneration += 1;
  stopCamera();
  recentStudents.clear();
  arrivalRequests.clear();
  renderPendingArrivals();
  closeEnrollPanel();
  setStatus('카메라 대기 중', '카메라를 시작하면 얼굴 출석을 할 수 있어요.');
  sessionStorage.removeItem(kioskTokenKey);
  faceEncryptionKey = null;
  serverFaceStoreUnavailable = false;
  templates = [];
  connectPanel.hidden = false;
  mainPanel.hidden = true;
  $('#lockBtn').hidden = true;
  $('#pinInput').value = '';
  $('#connectMessage').textContent = '키오스크가 잠겼어요.';
});

async function faceProfileId(name) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name)));
  return [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
}

window.addEventListener('message', async event => {
  if (window.parent === window || event.source !== window.parent || event.origin !== location.origin || event.data?.type !== 'dojang-face-capture-session' || delegatedCapture) return;
  const data = event.data;
  if (typeof data.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(data.token) || typeof data.studentName !== 'string' || !Number.isFinite(data.expiresAt) || data.expiresAt <= Date.now()) return;
  delegatedCapture = { token: data.token, expiresAt: data.expiresAt };
  connectPanel.hidden = true;
  mainPanel.hidden = false;
  openEnrollPanel();
  $('#studentSelect').innerHTML = `<option value="${escapeHtml(data.studentName)}">${escapeHtml(data.studentName)}</option>`;
  $('#studentSelect').value = data.studentName;
  $('#studentSelect').disabled = true;
  $('#deleteFaceBtn').hidden = true;
  $('#closeEnrollBtn').hidden = true;
  $('#enrollBtn').hidden = true;
  $('#lockBtn').hidden = true;
  profileRevisions.set(data.studentName, data.revision);
  await enterEnrollment();
});
window.addEventListener('pagehide', stopCamera);

(async function init() {
  $('#lockBtn').hidden = true;
  sessionStorage.removeItem(kioskTokenKey);
  if (!navigator.mediaDevices?.getUserMedia) {
    $('#connectMessage').textContent = '이 브라우저에서 카메라를 사용할 수 없어요. 최신 Android Chrome과 HTTPS를 확인해 주세요.';
    return;
  }
})();
