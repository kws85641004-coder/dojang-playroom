'use strict';
/**
 * Integration: const { handleContest } = require('./poomsae-contest-api');
 * Inside the existing async HTTP handler, BEFORE other API/static handlers:
 *   if (await handleContest(req, res, url)) return;
 * Add /poomsae-contest.js + .css to the shell (already-public qrcode.js first).
 * No Sheets/roster access, persistence, outbound calls, or existing session access.
 * House rules (NOT an official federation scoring implementation): one form/match;
 * accuracy starts at 4, deductions 0.1/0.3, floor 0; presentation 0..6 in 0.1 steps.
 * All configured judges (1..5) must submit BOTH sides. With 5 judges only, drop
 * each side's highest and lowest TOTAL, average the remaining three. With 1..4,
 * average all totals. Compare exact integer sums, display to 3 decimals. Equal
 * totals require coach choice; no automatic tie breaker. No bronze playoff;
 * semifinal losers share third (only actual played semifinal losses qualify).
 * Seed order is entered order unless shuffle=true. Balanced seeded byes.
 * Memory-only: 8-hour HARD lifetime, maximum 100 contests, request <=16 KiB,
 * <=400 deductions per side, 12 mutations/sec per credential. Restart loses all.
 * Coach/judge tokens are separate bearer capabilities, NEVER included in GET
 * snapshots. Anyone with a slot QR can act as that judge: rotate compromised QR.
 * Opt-in mode=parallel: ONE seeded bracket, ten stable courts, one judge each.
 * Each stage has waves of <=10 real pairs (32 entrants: 10+6,8,4,2,1).
 * startstage/endstage/nextstage use stageEpoch. endstage validates ALL wave
 * submissions atomically before freezing; ties require coach resolve before next.
 * Court tokens never change with waves. mode=solo uses one name, no judges/QR,
 * coach-only one-side scoring, no podium; practiceagain follows finalization.
 * Coach-only pause/resume preserves scores, submissions and QR capabilities;
 * both transitions advance the match epoch to reject in-flight judge inputs.
 */
const crypto = require('node:crypto');
const contests = new Map();
const TTL = 8 * 60 * 60 * 1000;
const MAX_CONTESTS = 100;
const BASE = '/api/poomsae-contest';
const DEFAULT_POOMSAE_POOL = ['태극 1장', '태극 2장', '태극 3장', '태극 4장', '태극 5장', '태극 6장', '태극 7장', '태극 8장'];
function pickPoomsae(pool, count = 1) {
  const src = Array.isArray(pool) && pool.length ? [...pool] : [...DEFAULT_POOMSAE_POOL];
  const n = Math.max(1, Math.min(2, Number(count) || 1, src.length));
  const out = [];
  for (let i = 0; i < n; i++) {
    const idx = crypto.randomInt(src.length);
    out.push(src.splice(idx, 1)[0]);
  }
  return out;
}
const token = () => crypto.randomBytes(32).toString('base64url');
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
function equalToken(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const aa = Buffer.from(a), bb = Buffer.from(b);
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}
async function body(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) fail(415, 'JSON 요청이 필요해요.');
  let size = 0, chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16384) fail(413, '요청이 너무 커요.');
    chunks.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { fail(400, '요청 내용을 확인해 주세요.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400, '요청 내용을 확인해 주세요.');
  return value;
}
function expire() {
  const now = Date.now();
  for (const [id, c] of contests) if (now >= c.expiresAt) contests.delete(id);
}
const cleanupTimer = setInterval(expire, 60000);
cleanupTimer.unref();
function emptyScore() { return { revision: 0, red: { deductions: [], presentation: null }, blue: { deductions: [], presentation: null }, submitted: false }; }
function accuracy(s) { return Math.max(0, 40 - s.deductions.reduce((a, b) => a + b, 0)); }
function sideSnapshot(s) { return { deductions: [...s.deductions], accuracy: accuracy(s) / 10, presentation: s.presentation === null ? null : s.presentation / 10, total: s.presentation === null ? null : (accuracy(s) + s.presentation) / 10 }; }
function scoreSnapshot(s) { return { revision: s.revision, red: sideSnapshot(s.red), blue: sideSnapshot(s.blue), submitted: s.submitted }; }
function createBracket(participants) {
  const size = 2 ** Math.ceil(Math.log2(participants.length));
  let seeds = [1, 2];
  while (seeds.length < size) { const next = seeds.length * 2 + 1; seeds = seeds.flatMap(s => [s, next - s]); }
  const rounds = [];
  for (let count = size / 2, r = 0; count >= 1; count /= 2, r++) {
    rounds.push(Array.from({ length: count }, (_, i) => ({ id: `r${r + 1}m${i + 1}`, round: r + 1, index: i, red: r === 0 ? (participants[seeds[i * 2] - 1]?.id || null) : null, blue: r === 0 ? (participants[seeds[i * 2 + 1] - 1]?.id || null) : null, status: 'waiting', winner: null, loser: null, result: null, epoch: 0, poomsae: [], scores: [] })));
  }
  return rounds;
}
function advance(c) {
  for (let r = 0; r < c.rounds.length; r++) {
    for (const m of c.rounds[r]) {
      if (m.status !== 'waiting') continue;
      if (r > 0) {
        const a = c.rounds[r - 1][m.index * 2], b = c.rounds[r - 1][m.index * 2 + 1];
        if (![a, b].every(x => ['final', 'bye'].includes(x.status))) continue;
        m.red = a.winner; m.blue = b.winner;
      }
      if (!m.red || !m.blue) { m.status = 'bye'; m.winner = m.red || m.blue; }
      else m.status = 'ready';
    }
  }
}
function podium(c) {
  if (c.mode === 'solo') return null;
  const final = c.rounds.at(-1)[0];
  if (final.status !== 'final') return null;
  return { first: final.winner, second: final.loser, third: c.rounds.length > 1 ? c.rounds.at(-2).filter(m => m.status === 'final').map(m => m.loser).filter(Boolean) : [] };
}
function active(c, slot) { if (c.mode === 'parallel') return c.rounds.flat().find(m => m.id === c.courts[(slot || 1) - 1]?.matchId) || null; return c.rounds.flat().find(m => m.id === c.activeId) || null; }
function view(c, role, slot) {
  const m = active(c, slot);
  if (role === 'judge') return { id: c.id, title: c.title, expiresAt: c.expiresAt, version: c.version, reconnectAt: c.reconnectAt || 0, reconnectSlot: c.reconnectSlot || null, judgeCount: c.judgeCount, mode: c.mode, court: c.mode === 'parallel' ? slot : null, stage: stageView(c), slot, complete: !!podium(c), active: m && m.scores.length ? { id: m.id, round: m.round, epoch: m.epoch, status: m.status, poomsae: m.poomsae || [], redName: c.participants.find(p => p.id === m.red).name, blueName: c.participants.find(p => p.id === m.blue)?.name || '', score: scoreSnapshot(m.scores[c.mode === 'parallel' ? 0 : slot - 1]) } : null };
  return { id: c.id, title: c.title, expiresAt: c.expiresAt, version: c.version, reconnectAt: c.reconnectAt || 0, reconnectSlot: c.reconnectSlot || null, judgeCount: c.judgeCount, mode: c.mode, poomsaePool: c.poomsaePool, poomsaePerMatch: c.poomsaePerMatch, courtCount: c.mode === 'parallel' ? 10 : 0, courts: c.courts || [], stage: stageView(c), participants: c.participants, activeId: c.activeId, judges: c.judges.map((j, i) => ({ slot: i + 1, connected: Date.now() - j.seen < 15000, seen: j.seen || 0 })), rounds: c.rounds.map(round => round.map(m => ({ ...m, scores: m.scores.map(scoreSnapshot) }))), podium: podium(c) };
}
function credentials(c) { return { judgeTokens: c.judges.map(j => j.token) }; }
function stageView(c) { return c.mode === 'parallel' ? { round: c.stage + 1, wave: c.wave, epoch: c.stageEpoch, status: c.stageStatus } : null; }
function assignCourts(c) {
  const ready = c.rounds[c.stage].filter(m => m.status === 'ready').slice(0, 10);
  c.courts = Array.from({ length: 10 }, (_, i) => ({ court: i + 1, slot: i + 1, matchId: ready[i]?.id || null }));
  for (const [i, m] of ready.entries()) m.court = i + 1;
  c.stageStatus = 'ready'; c.stageEpoch++;
}
function courtMatches(c) { return c.courts.map(x => c.rounds.flat().find(m => m.id === x.matchId)).filter(Boolean); }
function newContest(data) {
  const mode = data.mode || 'standard';
  if (!['standard', 'parallel', 'solo'].includes(mode)) fail(400, '대회 모드를 확인해 주세요.');
  if (mode === 'parallel' && data.judgeCount !== 1) fail(400, '10코트는 코트당 심판 1명입니다.');
  if (mode === 'solo' && (!Array.isArray(data.names) || data.names.length !== 1 || data.judgeCount !== 1)) fail(400, '1인 연습은 별칭 1개와 태블릿 채점만 사용해요.');
  if (!Array.isArray(data.names) || data.names.length < (mode === 'solo' ? 1 : 2) || data.names.length > (mode === 'solo' ? 1 : 32) || data.names.some(n => typeof n !== 'string' || !n.trim() || n.trim().length > 40 || /[\x00-\x1f\x7f]/.test(n))) fail(400, '참가 이름 2~32개를 각각 40자 이내로 입력해 주세요.');
  if (!Number.isInteger(data.judgeCount) || data.judgeCount < 1 || data.judgeCount > 5) fail(400, '심판은 1~5명으로 설정해 주세요.');
  if (data.title !== undefined && (typeof data.title !== 'string' || data.title.length > 60 || /[\x00-\x1f\x7f]/.test(data.title))) fail(400, '대회명은 60자 이내로 입력해 주세요.');
  expire();
  if (contests.size >= MAX_CONTESTS) fail(503, '대회 생성 한도에 도달했어요. 진행 중인 대회를 종료해 주세요.');
  const participants = data.names.map((name, i) => ({ id: `p${i + 1}`, name: name.trim() }));
  if (data.shuffle === true) for (let i = participants.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [participants[i], participants[j]] = [participants[j], participants[i]]; }
  const poomsaePool = Array.isArray(data.poomsaePool) && data.poomsaePool.length
    ? data.poomsaePool.map(x => String(x || '').trim().slice(0, 24)).filter(Boolean).slice(0, 16)
    : [...DEFAULT_POOMSAE_POOL];
  const poomsaePerMatch = data.poomsaePerMatch === 2 ? 2 : 1;
  const c = { id: crypto.randomBytes(12).toString('hex'), coachToken: token(), mode, poomsaePool: poomsaePool.length ? poomsaePool : [...DEFAULT_POOMSAE_POOL], poomsaePerMatch, judges: Array.from({ length: mode === 'solo' ? 0 : mode === 'parallel' ? 10 : data.judgeCount }, () => ({ token: token(), seen: 0 })), judgeCount: data.judgeCount, title: data.title?.trim() || '우리 도장 품새 대회', participants, rounds: mode === 'solo' ? [[{ id: 'practice1', round: 1, index: 0, red: 'p1', blue: null, status: 'ready', winner: null, loser: null, result: null, epoch: 0, poomsae: [], scores: [] }]] : createBracket(participants), activeId: null, expiresAt: Date.now() + TTL, version: 1, rates: new Map() };
  if (mode !== 'solo') advance(c);
  if (mode === 'parallel') { c.stage = 0; c.wave = 1; c.stageEpoch = 0; assignCourts(c); }
  contests.set(c.id, c); return c;
}
function authorization(req, c) {
  if (equalToken(req.headers['x-coach-token'], c.coachToken)) return { role: 'coach' };
  const index = c.judges.findIndex(j => equalToken(req.headers['x-judge-token'], j.token));
  if (index < 0) fail(403, '대회 연결 권한이 없어요. 새 QR을 확인해 주세요.');
  c.judges[index].seen = Date.now();
  return { role: 'judge', slot: index + 1 };
}
function rate(c, auth) {
  const key = auth.role === 'coach' ? 'coach' : `judge${auth.slot}`;
  const now = Date.now(), entry = c.rates.get(key);
  if (!entry || now - entry.at >= 1000) c.rates.set(key, { at: now, count: 1 });
  else if (++entry.count > 12) fail(429, '입력이 너무 빨라요. 잠시 후 다시 시도해 주세요.');
}
function matchForMutation(c, data, slot) {
  const m = c.mode === 'parallel' && !slot ? courtMatches(c).find(x => x.id === data.matchId) : active(c, slot);
  if (!m || m.id !== data.matchId || m.epoch !== data.epoch || !['active', 'paused', 'tie'].includes(m.status)) fail(409, '경기가 변경됐어요. 최신 화면을 확인해 주세요.');
  return m;
}
function totals(m, side, judgeCount) {
  let values = m.scores.map(s => accuracy(s[side]) + s[side].presentation).sort((a, b) => a - b);
  if (judgeCount === 5) values = values.slice(1, -1);
  const sum = values.reduce((a, b) => a + b, 0);
  return { sum, count: values.length, average: Number((sum / values.length / 10).toFixed(3)) };
}
function finish(c, m, winner) {
  m.status = 'final'; m.winner = winner; m.loser = winner === m.red ? m.blue : m.red;
  if (c.mode !== 'parallel') c.activeId = null; if (c.mode !== 'solo') advance(c);
}
function mutate(c, auth, action, data) {
  if (c.mode === 'parallel' && auth.role === 'coach' && ['startstage', 'endstage', 'nextstage', 'pausestage', 'resumestage'].includes(action)) {
    if (data.stageEpoch !== c.stageEpoch) fail(409, '라운드가 변경됐어요. 최신 화면을 확인해 주세요.');
    const matches = courtMatches(c);
    if (action === 'startstage') {
      if (c.stageStatus !== 'ready' || !matches.length) fail(409, '시작할 라운드가 아니에요.');
      for (const m of matches) { m.status = 'active'; m.epoch++; if (!m.poomsae?.length) m.poomsae = pickPoomsae(c.poomsaePool, c.poomsaePerMatch); m.scores = [emptyScore()]; }
      c.stageStatus = 'active';
    } else if (action === 'pausestage' || action === 'resumestage') {
      const before = action === 'pausestage' ? 'active' : 'paused';
      if (c.stageStatus !== before || !matches.every(m => m.status === before)) fail(409, '라운드 상태를 확인해 주세요.');
      for (const m of matches) { m.status = before === 'active' ? 'paused' : 'active'; m.epoch++; }
      c.stageStatus = before === 'active' ? 'paused' : 'active';
    } else if (action === 'endstage') {
      if (c.stageStatus !== 'active' || !matches.every(m => m.status === 'active')) fail(409, '채점을 재개하고 모든 코트 상태를 확인해 주세요.');
      const missing = matches.filter(m => !m.scores.every(s => s.submitted));
      if (missing.length) fail(409, `미제출 코트: ${missing.map(m => m.court).join(', ')}. 모든 코트 제출 후 채점 종료하세요.`);
      for (const m of matches) {
        const red = totals(m, 'red', 1), blue = totals(m, 'blue', 1);
        m.result = { red: red.average, blue: blue.average, trimmed: false, manual: false };
        if (red.sum === blue.sum) m.status = 'tie'; else finish(c, m, red.sum > blue.sum ? m.red : m.blue);
      }
      c.stageStatus = 'closed';
    } else {
      if (c.stageStatus !== 'closed' || !matches.every(m => m.status === 'final')) fail(409, '채점 종료와 모든 동점 판정 후 다음 라운드로 이동해 주세요.');
      if (c.rounds[c.stage].some(m => m.status === 'ready')) c.wave++;
      else { if (!c.rounds[c.stage].every(m => ['final', 'bye'].includes(m.status))) fail(409, '현재 라운드의 모든 경기가 결정되어야 해요.'); c.stage++; c.wave = 1; }
      if (c.stage >= c.rounds.length) { c.stageStatus = 'complete'; c.courts.forEach(x => x.matchId = null); }
      else assignCourts(c);
    }
    c.stageEpoch++; c.version++; return view(c, 'coach');
  }
  if (c.mode === 'parallel' && auth.role === 'coach' && ['start', 'finalize', 'pause', 'resume'].includes(action)) fail(409, '10코트는 라운드 공통 운영 버튼을 사용해 주세요.');
  const practiceEdit = c.mode === 'solo' && auth.role === 'coach' && ['score', 'submit'].includes(action);
  if (auth.role === 'judge' || practiceEdit) {
    if (!['score', 'submit'].includes(action)) fail(403, '사범님만 운영할 수 있어요.');
    const m = matchForMutation(c, data, auth.role === 'judge' ? auth.slot : undefined);
    if (m.status === 'paused') fail(409, '채점이 일시정지됐어요. 사범님이 재개하면 이어서 입력해 주세요.');
    if (m.status !== 'active') fail(409, '채점이 종료됐어요.');
    const s = m.scores[c.mode === 'parallel' || practiceEdit ? 0 : auth.slot - 1];
    if (s.submitted) fail(409, '제출한 점수는 잠겼어요. 수정은 사범님께 요청해 주세요.');
    if (s.revision !== data.revision) fail(409, '다른 입력이 반영됐어요. 최신 화면에서 다시 입력해 주세요.');
    if (action === 'submit') {
      if (s.red.presentation === null || (c.mode !== 'solo' && s.blue.presentation === null)) fail(400, '홍·청 연출성 점수를 모두 입력해 주세요.');
      s.submitted = true;
    } else {
      if (!['red', 'blue'].includes(data.side) || (c.mode === 'solo' && data.side !== 'red')) fail(400, '홍·청을 선택해 주세요.');
      const side = s[data.side];
      if (data.operation === 'deduct') {
        if (![1, 3].includes(data.amount)) fail(400, '감점은 0.1 또는 0.3만 가능해요.');
        if (side.deductions.length >= 400) fail(400, '감점 기록 한도에 도달했어요.');
        side.deductions.push(data.amount);
      } else if (data.operation === 'undo') side.deductions.pop();
      else if (data.operation === 'presentation') {
        if (typeof data.value !== 'number' || !Number.isFinite(data.value) || data.value < 0 || data.value > 6 || Math.abs(data.value * 10 - Math.round(data.value * 10)) > 1e-7) fail(400, '연출성은 0~6점, 0.1점 단위로 입력해 주세요.');
        side.presentation = Math.round(data.value * 10);
      } else fail(400, '채점 동작을 확인해 주세요.');
    }
    s.revision++;
  } else if (action === 'start') {
    if (c.activeId) fail(409, '진행 중인 경기를 먼저 확정해 주세요.');
    const m = c.rounds.flat().find(x => x.id === data.matchId);
    if (!m || m.status !== 'ready') fail(409, '시작 가능한 경기가 아니에요.');
    if (Array.isArray(data.poomsae) && data.poomsae.length) {
      m.poomsae = data.poomsae.map(x => String(x || '').trim().slice(0, 24)).filter(Boolean).slice(0, 2);
    } else if (!m.poomsae?.length) {
      m.poomsae = pickPoomsae(c.poomsaePool, c.poomsaePerMatch);
    }
    m.status = 'active'; m.epoch++; m.scores = Array.from({ length: c.judgeCount }, emptyScore); c.activeId = m.id;
  } else if (action === 'draw') {
    const m = c.rounds.flat().find(x => x.id === data.matchId);
    if (!m || !['ready', 'active', 'paused'].includes(m.status)) fail(409, '품새를 추첨할 수 있는 경기가 아니에요.');
    m.poomsae = pickPoomsae(c.poomsaePool, c.poomsaePerMatch);
  } else if (action === 'rotate') {
    if (!Number.isInteger(data.slot) || data.slot < 1 || data.slot > c.judges.length) fail(400, '심판 번호를 확인해 주세요.');
    const j = c.judges[data.slot - 1]; j.token = token(); j.seen = 0;
  } else if (action === 'pause' || action === 'resume') {
    const m = matchForMutation(c, data);
    if (m.status !== (action === 'pause' ? 'active' : 'paused')) fail(409, '채점 상태가 변경됐어요. 최신 화면을 확인해 주세요.');
    m.status = action === 'pause' ? 'paused' : 'active'; m.epoch++;
  } else if (action === 'reset') {
    const m = matchForMutation(c, data);
    if (c.mode === 'parallel' && !['active', 'paused'].includes(c.stageStatus)) fail(409, '채점 종료 후 점수는 수정할 수 없어요.');
    m.status = c.mode === 'parallel' && c.stageStatus === 'paused' ? 'paused' : 'active'; m.result = null; m.epoch++; m.scores = Array.from({ length: c.judgeCount }, emptyScore);
  } else if (action === 'finalize') {
    const m = matchForMutation(c, data);
    if (m.status === 'paused') fail(409, '채점을 재개한 뒤 경기를 확정해 주세요.');
    if (m.status !== 'active') fail(409, '동점 경기는 승자를 직접 선택해 주세요.');
    if (!m.scores.every(s => s.submitted)) fail(409, '설정한 모든 심판의 제출이 필요해요.');
    if (c.mode === 'solo') { m.result = { red: totals(m, 'red', 1).average, blue: null, trimmed: false, manual: false }; finish(c, m, m.red); c.version++; return view(c, 'coach'); }
    const red = totals(m, 'red', c.judgeCount), blue = totals(m, 'blue', c.judgeCount);
    m.result = { red: red.average, blue: blue.average, trimmed: c.judgeCount === 5, manual: false };
    if (red.sum === blue.sum) m.status = 'tie';
    else finish(c, m, red.sum > blue.sum ? m.red : m.blue);
  } else if (action === 'resolve') {
    const m = matchForMutation(c, data);
    if (m.status !== 'tie' || !['red', 'blue'].includes(data.winner)) fail(409, '동점인 경기의 홍·청 승자를 선택해 주세요.');
    m.result.manual = true; finish(c, m, m[data.winner]);
  } else if (action === 'practiceagain') {
    if (c.mode !== 'solo' || c.rounds[0][0].status !== 'final') fail(409, '연습 채점 종료 후 다시 시작해 주세요.');
    const m = c.rounds[0][0];
    m.status = 'ready'; m.epoch++; m.scores = []; m.result = null; m.winner = null; m.loser = null;
  } else if (action === 'reconnectjudges') {
    const slotNum = Number(data?.slot);
    c.reconnectSlot = Number.isInteger(slotNum) && slotNum >= 1 && slotNum <= c.judges.length ? slotNum : null;
    c.reconnectAt = Date.now();
    c.version++;
  } else if (action === 'close') { contests.delete(c.id); return { closed: true }; }
  else fail(404, '없는 대회 요청이에요.');
  c.version++;
  return { ...view(c, auth.role, auth.slot), ...(auth.role === 'coach' && action === 'rotate' ? credentials(c) : {}) };
}
async function handleContest(req, res, url) {
  if (url.pathname !== BASE && !url.pathname.startsWith(BASE + '/')) return false;
  try {
    // Reject cross-origin mutations (bearer auth also required). No CORS enabled.
    if (req.method === 'POST' && req.headers.origin) {
      let origin; try { origin = new URL(req.headers.origin); } catch { fail(403, '잘못된 요청 출처예요.'); }
      if (origin.host !== req.headers.host) fail(403, '다른 사이트의 요청은 허용되지 않아요.');
    }
    if (url.pathname === BASE) {
      if (req.method !== 'POST') fail(405, 'POST 요청이 필요해요.');
      const c = newContest(await body(req));
      json(res, 201, { ...view(c, 'coach'), coachToken: c.coachToken, ...credentials(c) }); return true;
    }
    const match = url.pathname.match(/^\/api\/poomsae-contest\/([a-f0-9]{24})(?:\/([a-z]+))?$/);
    if (!match) fail(404, '없는 대회 요청이에요.');
    expire(); const c = contests.get(match[1]);
    if (!c) fail(404, '대회가 종료되었거나 만료됐어요.');
    const auth = authorization(req, c), action = match[2];
    if (req.method === 'GET' && !action) json(res, 200, view(c, auth.role, auth.slot));
    else if (req.method === 'POST' && action) {
      rate(c, auth); const data = await body(req);
      // A request may finish parsing after a close/expiry; don't mutate orphan state.
      if (contests.get(c.id) !== c || Date.now() >= c.expiresAt) fail(404, '대회가 종료되었거나 만료됐어요.');
      // Recheck token after body parsing, e.g. simultaneous QR rotation.
      const checked = authorization(req, c);
      json(res, 200, mutate(c, checked, action, data));
    } else fail(405, '요청 방식을 확인해 주세요.');
  } catch (error) { if (!res.headersSent) json(res, error.status || 500, { error: error.status ? error.message : '대회 서버 오류가 발생했어요.' }); else res.end(); }
  return true;
}
module.exports = { handleContest };
