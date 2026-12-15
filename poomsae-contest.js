/* Poomsae Contest UI (Coach Tablet + Judge Phone).
 * Preserves all backend API, security, and test contracts.
 */
(function () {
  'use strict';
  const BASE = '/api/poomsae-contest';
  const STORAGE = 'dojang-poomsae-contest-v1';
  const ALL_POOMSAE = ['태극 1장', '태극 2장', '태극 3장', '태극 4장', '태극 5장', '태극 6장', '태극 7장', '태극 8장', '고려', '금강'];
  const DEFAULT_POOL = ALL_POOMSAE.slice(0, 8);
  const PRES_PARTS = [
    { key: 'speed', label: '속도와 힘' },
    { key: 'rhythm', label: '리듬과 조화' },
    { key: 'energy', label: '기의 표현' }
  ];
  const RULES = '도장 운영 규칙 · 경기당 지정 품새 추첨. 정확성 4점에서 0.1/0.3 감점(최저 0), 연출성(속도와 힘·리듬과 조화·기의 표현) 0~6점(0.1 단위)을 홍·청 각각 입력합니다. 설정한 심판 전원이 제출해야 확정합니다. 1~4명은 총점 전체 평균, 5명은 홍·청 각각 최고·최저 총점 1개씩 제외 후 3명 평균입니다. 소수 셋째 자리 표시, 원점수로 비교. 동점은 사범님 수동 판정. 준결승 패자 공동 3위(부전승 제외).';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fixed = (value, digits = 1) => value === null || value === undefined ? '—' : Number(value).toFixed(digits);
  const button = (action, text, attrs = '') => `<button type="button" data-action="${action}" ${attrs}>${text}</button>`;

  function qr(value) {
    if (typeof window.qrcode !== 'function') return '';
    try { const q = window.qrcode(0, 'M'); q.addData(value); q.make(); return q.createDataURL(4, 8); } catch { return ''; }
  }

  function splitPresentation(total) {
    if (total === null || total === undefined || !Number.isFinite(Number(total))) {
      return { speed: 15, rhythm: 15, energy: 15 }; // tenths: 1.5 each -> 4.5 default suggestion
    }
    const tenths = Math.max(0, Math.min(60, Math.round(Number(total) * 10)));
    const base = Math.floor(tenths / 3);
    const rem = tenths - base * 3;
    return {
      speed: Math.min(20, base + (rem >= 1 ? 1 : 0)),
      rhythm: Math.min(20, base + (rem >= 2 ? 1 : 0)),
      energy: Math.min(20, base)
    };
  }

  function mount(host, options) { return create(host, false, options || {}); }
  function mountJudge(host, options) {
    const params = new URLSearchParams(location.search), hash = new URLSearchParams(location.hash.slice(1));
    return create(host, true, options || { id: params.get('poomsaeJudge'), slot: Number(params.get('slot')), token: hash.get('judge') });
  }

  function create(host, judge, options) {
    if (!host || typeof host.querySelector !== 'function') throw new Error('대회 화면을 표시할 요소가 필요해요.');
    host.__poomsaeContest?.destroy();
    let credentials = judge ? { id: options.id, token: options.token, slot: Number(options.slot) } : null;
    if (!judge) { try { credentials = JSON.parse(sessionStorage.getItem(STORAGE) || 'null'); } catch { credentials = null; } }
    let state = null, dead = false, busy = false, pollTimer = null, notice = '', failure = false;
    let qrModalOpen = false;
    let drawModalMatchId = null;
    let drawDraftPoomsae = [];
    let wake = null, wakePending = false, wakeMessage = '화면 유지 준비 중';
    let queue = Promise.resolve(), generation = 0, controller = null;
    let paintedMatch = null;
    let readPending = false, cancelCue = null, finishCue = null;
    // Judge phone local 3-part presentation breakdown per match+side (in tenths 0..20)
    const presLocal = new Map();

    host.classList.add('pc');
    if (judge) host.classList.add('pc-judge-mode');
    else host.classList.add('pc-coach-stage'); // v45: 대회 만들기 시 전체화면 몰입 호스트

    function save() {
      if (!judge) try { if (credentials) sessionStorage.setItem(STORAGE, JSON.stringify(credentials)); else sessionStorage.removeItem(STORAGE); } catch {}
    }

    async function request(action, payload) {
      const ctrl = new AbortController(); controller = ctrl;
      const timer = setTimeout(() => ctrl.abort(), 10000);
      const headers = {};
      if (credentials?.token) headers[judge ? 'X-Judge-Token' : 'X-Coach-Token'] = credentials.token;
      if (payload !== undefined) headers['Content-Type'] = 'application/json';
      let response;
      try {
        response = await fetch(credentials?.id ? `${BASE}/${encodeURIComponent(credentials.id)}${action ? '/' + action : ''}` : BASE, {
          method: payload === undefined ? 'GET' : 'POST',
          headers,
          body: payload === undefined ? undefined : JSON.stringify(payload),
          signal: ctrl.signal,
          cache: 'no-store',
          credentials: 'same-origin',
          referrerPolicy: 'no-referrer'
        });
      } finally {
        clearTimeout(timer);
        if (controller === ctrl) controller = null;
      }
      const value = await response.json();
      if (!response.ok) throw Object.assign(new Error(value.error || '연결에 실패했어요.'), { status: response.status });
      return value;
    }

    function exitFocusStageIfOurs() {
      if (!judge && host.getAttribute?.('data-dojang-focus-host') === 'true') window.DojangFocusStage?.exit();
    }

    function merge(value) {
      if (value.closed) { credentials = null; state = null; qrModalOpen = false; drawModalMatchId = null; save(); exitFocusStageIfOurs(); return; }
      if (!judge && value.coachToken) credentials = { id: value.id, token: value.coachToken, judgeTokens: value.judgeTokens };
      else if (!judge && value.judgeTokens) credentials.judgeTokens = value.judgeTokens;
      save();
      state = value;
    }

    function activeMatch() { return judge ? state?.active : state?.rounds.flat().find(m => m.id === state.activeId); }
    function findMatch(id) { return state?.rounds?.flat().find(m => m.id === id) || null; }
    function name(id) { return state?.participants.find(p => p.id === id)?.name || '대기'; }
    function roundName(round) {
      if (!state?.rounds?.length) return `${round}라운드`;
      if (round === state.rounds.length) return '결승';
      if (round === state.rounds.length - 1) return '준결승';
      const total = state.rounds[round - 1]?.length * 2;
      return total >= 8 ? `${total}강` : `${round}라운드`;
    }

    function localPickPoomsae() {
      const pool = Array.isArray(state?.poomsaePool) && state.poomsaePool.length ? [...state.poomsaePool] : [...DEFAULT_POOL];
      const count = state?.poomsaePerMatch === 2 ? Math.min(2, pool.length) : 1;
      const out = [];
      for (let i = 0; i < count; i++) {
        const idx = Math.floor(Math.random() * pool.length);
        out.push(pool.splice(idx, 1)[0]);
      }
      return out;
    }

    function getPresParts(matchKey, side, serverVal) {
      const key = `${matchKey}:${side}`;
      const existing = presLocal.get(key);
      if (existing) {
        if (serverVal !== null && serverVal !== undefined) {
          const sum = existing.speed + existing.rhythm + existing.energy;
          if (sum !== Math.round(Number(serverVal) * 10)) {
            const next = splitPresentation(serverVal);
            presLocal.set(key, next);
            return next;
          }
        }
        return existing;
      }
      const init = splitPresentation(serverVal);
      presLocal.set(key, init);
      return init;
    }

    function render() {
      if (dead) return;
      const focus = host.contains(document.activeElement) ? document.activeElement : null;
      const match = activeMatch(), identity = match ? `${match.id}:${match.epoch}` : null;
      const field = paintedMatch === identity ? focus?.dataset.field : null, fieldValue = focus?.value;
      const content = !state
        ? (judge ? judgeReconnectBox() : setup())
        : judge ? judgeScreen() : coachScreen();

      const connectedCount = state?.judges ? state.judges.filter(j => j.connected).length : 0;
      const totalJudges = state?.judges?.length || 0;
      const topRight = judge
        ? `<div class="pc-top-actions"><span class="pc-live ${failure ? 'is-err' : 'is-ok'}">${failure ? '연결 끊김' : '실시간 연결'}</span>${judgeConnectionActions('🔄 다시 접속', 'pc-reconnect-btn')}</div>`
        : `<div class="pc-top-actions">
            ${state && state.mode !== 'solo' ? button('qr', `📱 심판 접속 (${connectedCount}/${totalJudges})`, `class="pc-qr-open-btn" aria-expanded="${qrModalOpen}"`) + button('reconnect-judges', '🔄 전체 심판 재접속', 'class="pc-reconnect-btn"') : button('qr-hint', '📱 심판 접속', 'class="pc-qr-open-btn"')}
            ${state ? button('close', '대회 종료', 'class="pc-danger pc-top-close-btn"') : ''}
          </div>`;

      host.innerHTML = `
        <header class="pc-heading">
          <div class="pc-heading-brand">
            <span class="pc-eyebrow">${judge ? '아이퍼스트 · 품새 심판 패드' : '수요일 · 아이퍼스트 품새 대회'}</span>
            <h2>${judge ? `${state?.mode === 'parallel' ? '코트' : '심판'} ${esc(credentials?.slot || '')}` : state ? esc(state.title) : '새 대회 만들기'}</h2>
          </div>
          ${topRight}
        </header>
        ${!judge && state && state.mode !== 'solo' && state.judges?.length ? `<div class="pc-judge-status-strip" aria-label="심판별 연결 상태">${state.judges.map(j => {
          const lbl = state.mode === 'parallel' ? `코트 ${j.slot}` : `심판 ${j.slot}`;
          return `<span class="pc-judge-chip ${j.connected ? 'is-on' : 'is-off'}"><b>${j.connected ? '●' : '⚠'} ${lbl}</b><small>${j.connected ? '연결됨' : '끊김'}</small>${button('reconnect-judge-slot', '🔄', `data-slot="${j.slot}" class="pc-chip-reconnect" title="${lbl}만 재접속"`)}</span>`;
        }).join('')}</div>` : ''}
        <p class="pc-notice ${failure ? 'pc-error' : ''}" role="status" aria-live="polite">${esc(notice)}</p>
        ${content}
        ${!judge && state && state.mode !== 'solo' ? qrModalHtml() : ''}
        ${!judge && state && drawModalMatchId ? drawModalHtml() : ''}
        ${!judge ? `<details class="pc-rules"><summary>채점 · 대진 운영 규칙</summary><p>${esc(state?.mode === 'solo' ? '1인 연습 · 대회와 별개입니다. 정확성 4점에서 감점, 연출성 0~6점.' : RULES)}</p></details>` : ''}
        <footer class="pc-footer"><span data-pc-wake>${esc(wakeMessage)}</span>${button('wake', '화면 켜짐 유지')}${judge ? '<small data-phone-orientation-status role="status"></small>' : ''}</footer>`;

      paintedMatch = identity;
      if (field) {
        const next = host.querySelector(`[data-field="${field}"]`);
        if (next && !next.disabled) { next.value = fieldValue; next.focus({ preventScroll: true }); }
      }
      if (busy) host.querySelectorAll('button:not([data-action="wake"]):not([data-action="reconnect"]):not([data-action="leave"])').forEach(b => b.disabled = true);
      if (judge) window.DojangPhoneOrientation?.paint();
    }

    function judgeConnectionActions(label, classes) {
      return `<div class="pc-phone-actions">${button('reconnect', label, `class="${classes}"`)}${button('leave', '나가기', 'class="pc-danger pc-phone-leave"')}</div>`;
    }

    function judgeReconnectBox() {
      return `<section class="pc-panel pc-judge-wait">
        <div class="pc-wait-badge">${failure ? '연결 확인 필요' : '심판 연결 중'}</div>
        <h3>${failure ? '심판 연결이 끊겼어요' : '심판 화면에 접속 중입니다'}</h3>
        <p>${failure ? '아래 다시 접속 버튼을 누르거나 사범님 태블릿의 심판 접속 QR을 다시 스캔해 주세요.' : '대회 QR을 확인하고 있어요. 이름 입력이나 가입은 필요하지 않아요.'}</p>
        ${judgeConnectionActions('🔄 다시 접속', 'pc-primary pc-reconnect-big')}
      </section>`;
    }

    function setup() {
      return `<section class="pc-panel pc-setup-wide">
        <form data-pc-create class="pc-setup-grid">
          <div class="pc-setup-col">
            <div class="pc-setup-card">
              <h4>1. 대회 기본 정보</h4>
              <label>대회명<input name="title" maxlength="60" value="아이퍼스트 품새 대회" required></label>
              <div class="pc-setup-row2">
                <label>운영 모드
                  <select name="mode">
                    <option value="standard">토너먼트 대회 · 심판 1~5명</option>
                    <option value="parallel">10코트 동시 대회 · 코트당 심판 1명</option>
                    <option value="solo">1인 연습 · 태블릿 채점</option>
                  </select>
                </label>
                <label>심판 수
                  <select name="judges">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === 3 ? 'selected' : ''}>${n}명 · 전원 제출</option>`).join('')}</select>
                </label>
              </div>
              <div class="pc-setup-row2 pc-setup-checks">
                <label>경기당 지정 품새
                  <select name="poomsaePerMatch">
                    <option value="1" selected>1품새 추첨</option>
                    <option value="2">2품새 추첨 (1·2지정품새)</option>
                  </select>
                </label>
                <label class="pc-check pc-check-box"><input name="shuffle" type="checkbox" checked> <span>무작위 대진표 배정</span></label>
              </div>
            </div>
            <div class="pc-setup-card">
              <h4>2. 추첨할 지정 품새 선택</h4>
              <div class="pc-poomsae-pills">
                ${ALL_POOMSAE.map(p => `<label class="pc-poomsae-pill"><input type="checkbox" name="poomsaePool" value="${esc(p)}" ${DEFAULT_POOL.includes(p) ? 'checked' : ''}><span>${esc(p)}</span></label>`).join('')}
              </div>
            </div>
          </div>

          <div class="pc-setup-col pc-setup-col-right">
            <div class="pc-setup-card pc-setup-names-card">
              <div class="pc-names-head">
                <h4>3. 참가자 입력 <small>(한 줄에 한 명 · 2~32명)</small></h4>
                <div class="pc-sample-btns">
                  ${button('sample-names', '4명 예시', 'data-count="4" class="pc-mini-btn"')}
                  ${button('sample-names', '8명 예시', 'data-count="8" class="pc-mini-btn"')}
                </div>
              </div>
              <textarea name="names" rows="10" placeholder="홍길동&#10;김태권&#10;이품새&#10;박겨루" required></textarea>
              <p class="pc-setup-tip">대회를 만들면 상단 <b>📱 심판 접속</b> 버튼에서 심판별 QR을 바로 띄울 수 있어요.</p>
              <button type="submit" class="pc-primary pc-create-submit">🏆 대회 만들기 · 대진표 생성 →</button>
            </div>
          </div>
        </form>
      </section>`;
    }

    function qrCards() {
      return state.judges.map((j, i) => {
        const url = new URL('/', location.origin);
        url.searchParams.set('poomsaeJudge', state.id);
        url.searchParams.set('slot', String(j.slot));
        url.hash = 'judge=' + (credentials.judgeTokens?.[i] || '');
        const image = credentials.judgeTokens?.[i] ? qr(url.href) : '';
        const roleLabel = state.mode === 'parallel' ? `코트 ${j.slot}` : `심판 ${j.slot}`;
        return `<article class="pc-judge-card ${j.connected ? 'is-connected' : ''}">
          <h4>${roleLabel} <span class="${j.connected ? 'is-on' : ''}">${j.connected ? '● 연결됨' : '대기 중'}</span></h4>
          ${image ? `<img src="${image}" alt="${roleLabel} 전용 참가 QR" width="164" height="164">` : '<p>QR 준비 중</p>'}
          <a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${roleLabel} 링크 열기</a>
          <div class="pc-judge-card-btns">
            ${button('reconnect-judge-slot', '🔄 이 심판만 재접속', `data-slot="${j.slot}" class="pc-slot-reconnect-btn"`)}
            ${button('rotate', 'QR 재발급', `data-slot="${j.slot}"`)}
          </div>
        </article>`;
      }).join('');
    }

    function qrModalHtml() {
      return `<div class="pc-modal-overlay" data-pc-modal="qr" ${qrModalOpen ? '' : 'hidden'}>
        <section class="pc-modal-dialog pc-qr-modal-dialog" role="dialog" aria-modal="true" aria-label="품새 심판 접속 QR">
          <header class="pc-modal-head">
            <div>
              <h3>📱 품새 심판 접속 QR</h3>
              <p>심판 휴대폰으로 자기 번호의 QR을 스캔하면 바로 채점 화면에 접속해요 · 심판 ${state.judges.length}명</p>
            </div>
            ${button('qr-close', '닫기 ✕', 'class="pc-modal-close"')}
          </header>
          <div class="pc-judges ${state.mode === 'parallel' ? 'pc-court-qr' : ''}">${qrCards()}</div>
        </section>
      </div>`;
    }

    function drawModalHtml() {
      const m = findMatch(drawModalMatchId);
      if (!m) return '';
      const drawn = drawDraftPoomsae.length ? drawDraftPoomsae : (m.poomsae?.length ? m.poomsae : localPickPoomsae());
      drawDraftPoomsae = drawn;
      return `<div class="pc-modal-overlay" data-pc-modal="draw">
        <section class="pc-modal-dialog pc-draw-dialog" role="dialog" aria-modal="true" aria-label="지정 품새 추첨">
          <header class="pc-modal-head">
            <div>
              <span class="pc-draw-kicker">${roundName(m.round)} · ${esc(m.id)}</span>
              <h3>🎲 지정 품새 추첨 · 출전 준비</h3>
            </div>
            ${button('draw-close', '닫기 ✕', 'class="pc-modal-close"')}
          </header>
          <div class="pc-draw-versus">
            <div class="pc-draw-side is-blue"><span>청 (BLUE)</span><strong>${esc(name(m.blue))}</strong></div>
            <div class="pc-draw-vs">VS</div>
            <div class="pc-draw-side is-red"><span>홍 (RED)</span><strong>${esc(name(m.red))}</strong></div>
          </div>
          <div class="pc-draw-poomsae-box">
            ${drawn.map((p, idx) => `<div class="pc-draw-poomsae-card"><small>${drawn.length > 1 ? `제${idx + 1} 지정품새` : '지정 품새'}</small><strong>${esc(p)}</strong></div>`).join('')}
          </div>
          <div class="pc-draw-actions">
            ${button('draw-reroll', '🎲 품새 다시 뽑기', 'class="pc-draw-reroll-btn"')}
            ${button('draw-start', '▶ 출전 · 전광판 시작!', `data-match="${m.id}" class="pc-primary pc-draw-start-btn"`)}
          </div>
        </section>
      </div>`;
    }

    function coachScreen() {
      if (state.mode === 'parallel') return parallelScreen();
      if (state.mode === 'solo') return soloScreen();
      const m = activeMatch(), p = state.podium;

      // If a match is active/paused/tie, show the BIG full-screen scoreboard stage!
      if (m) {
        return `${coachActive(m)}
        <details class="pc-bracket-drawer">
          <summary>전체 대진표 펼쳐보기 (${state.participants.length}명)</summary>
          ${bracketHtml()}
        </details>`;
      }

      return `${p ? `<section class="pc-panel pc-podium">
        <h3>🏆 대회 결과 · 최종 성적표</h3>
        <div class="pc-podium-grid">
          <article class="pc-medal-1"><span>🥇 1위 우승</span><strong>${esc(name(p.first))}</strong></article>
          <article class="pc-medal-2"><span>🥈 2위 준우승</span><strong>${esc(name(p.second))}</strong></article>
          ${p.third.length ? `<article class="pc-medal-3"><span>🥉 ${p.third.length === 2 ? '공동 ' : ''}3위</span><strong>${p.third.map(id => esc(name(id))).join(' · ')}</strong></article>` : ''}
        </div>
      </section>` : ''}
      <section class="pc-panel pc-bracket-stage">
        <div class="pc-toolbar">
          <div>
            <h3>대진표</h3>
            <p>${state.participants.length}명 토너먼트 · 심판 ${state.judgeCount}명 · 준비된 경기의 <b>출전</b> 버튼을 누르면 품새 추첨 후 전광판이 열려요</p>
          </div>
        </div>
        ${bracketHtml()}
      </section>`;
    }

    function bracketHtml() {
      return `<div class="pc-bracket pc-bracket-big">${state.rounds.map((round, r) => `
        <section class="pc-round-col">
          <h4>${roundName(r + 1)}</h4>
          <div class="pc-round-matches">${round.map(match => `
            <article class="pc-match ${match.id === state.activeId ? 'pc-current' : ''} is-${match.status}">
              <div class="pc-match-top">
                <span>${esc(match.id)}</span>
                <em class="pc-match-status">${{ waiting: '진출 대기', ready: '출전 준비', active: '경기 중', paused: '일시정지', tie: '동점 판정', bye: '부전승', final: '확정' }[match.status]}</em>
              </div>
              <div class="pc-match-players">
                <p class="pc-blue-text ${match.winner && match.winner === match.blue ? 'is-winner' : ''}"><span>청</span><b>${esc(name(match.blue))}</b>${match.result ? `<small>${fixed(match.result.blue, 3)}</small>` : ''}</p>
                <p class="pc-red-text ${match.winner && match.winner === match.red ? 'is-winner' : ''}"><span>홍</span><b>${esc(name(match.red))}</b>${match.result ? `<small>${fixed(match.result.red, 3)}</small>` : ''}</p>
              </div>
              ${match.poomsae?.length ? `<div class="pc-match-poomsae">지정: ${esc(match.poomsae.join(' · '))}</div>` : ''}
              ${match.winner ? `<div class="pc-match-winner">진출 · ${esc(name(match.winner))}${match.result?.manual ? ' (수동)' : ''}</div>` : ''}
              ${match.status === 'ready' && !state.activeId ? `<div class="pc-match-cta">
                ${button('draw-open', '🎲 품새 추첨', `data-match="${match.id}" class="pc-draw-btn"`)}
                ${button('start', '출전 시작', `data-match="${match.id}" class="pc-primary"`)}
              </div>` : ''}
            </article>`).join('')}
          </div>
        </section>`).join('')}
      </div>`;
    }

    function coachActive(m) {
      const submitted = m.scores.filter(s => s.submitted).length;
      const paused = m.status === 'paused';
      const isTie = m.status === 'tie';
      const pauseControl = ['active', 'paused'].includes(m.status) ? button(paused ? 'resume' : 'pause', paused ? '채점 재개' : '채점 일시정지') : '';
      const poomsaeText = m.poomsae?.length ? m.poomsae.join('  /  ') : '지정 품새';

      return `<section class="pc-panel pc-scoreboard-stage">
        <div class="pc-sb-header">
          <div class="pc-sb-round-badge">${roundName(m.round)} · ${esc(m.id)}</div>
          <div class="pc-sb-poomsae"><span>지정 품새</span><strong>${esc(poomsaeText)}</strong></div>
          <div class="pc-sb-sub-count"><b>${submitted} / ${state.judgeCount}명 제출</b></div>
        </div>

        <div class="pc-sb-versus">
          <article class="pc-sb-competitor is-blue">
            <span class="pc-sb-corner">청 (BLUE)</span>
            <strong class="pc-sb-name">${esc(name(m.blue))}</strong>
            <div class="pc-sb-score-box">
              ${isTie ? `<b>${fixed(m.result.blue, 3)}</b><small>동점 최종 점수</small>` : `<em>${submitted === state.judgeCount ? '채점 완료' : '시연 · 채점 중'}</em><small>실시간 점수는 심판 폰에만 표시돼요</small>`}
            </div>
          </article>
          <div class="pc-sb-vs-mid">VS</div>
          <article class="pc-sb-competitor is-red">
            <span class="pc-sb-corner">홍 (RED)</span>
            <strong class="pc-sb-name">${esc(name(m.red))}</strong>
            <div class="pc-sb-score-box">
              ${isTie ? `<b>${fixed(m.result.red, 3)}</b><small>동점 최종 점수</small>` : `<em>${submitted === state.judgeCount ? '채점 완료' : '시연 · 채점 중'}</em><small>실시간 점수는 심판 폰에만 표시돼요</small>`}
            </div>
          </article>
        </div>

        <div class="pc-sb-judge-pills" aria-label="심판 제출 현황">
          ${m.scores.map((s, i) => `<div class="pc-sb-jpill ${s.submitted ? 'is-done' : ''}"><span>심판 ${i + 1}</span><b>${s.submitted ? '✓ 제출 완료' : paused ? '일시정지' : '채점 중…'}</b></div>`).join('')}
        </div>

        ${paused ? '<p class="pc-sb-status-msg" role="status">⏸ 채점 일시정지 중 · 입력한 점수와 연결은 그대로 유지돼요.</p>' : ''}

        <div class="pc-sb-actions">
          ${isTie
            ? `<div class="pc-tie"><h4>동점 · 홍 ${fixed(m.result.red, 3)} / 청 ${fixed(m.result.blue, 3)}</h4><p>현장 판정 후 승자를 선택해 주세요.</p>${button('resolve', '홍 승리 확정', 'data-winner="red" class="pc-btn-red"')}${button('resolve', '청 승리 확정', 'data-winner="blue" class="pc-btn-blue"')}</div>`
            : button('finalize', '🏆 채점 종료 · 결과 발표 및 확정', `class="pc-primary pc-sb-finalize" ${paused || submitted !== state.judgeCount ? 'disabled' : ''}`)}
          <div class="pc-sb-sub-actions">
            ${button('draw-active', '🎲 품새 다시 뽑기', `data-match="${m.id}"`)}
            ${pauseControl}
            ${button('reset', '현재 경기 재채점', 'class="pc-danger"')}
          </div>
        </div>
      </section>`;
    }

    function report() {
      return `<section class="pc-panel pc-report"><h3>성적표${state.podium ? ' · 최종' : ' · 라운드 기록'}</h3><div class="pc-table-wrap"><table><thead><tr><th>라운드 / 코트</th><th>홍 / 청</th><th>총점</th><th>결과</th></tr></thead><tbody>${state.rounds.flat().filter(m => ['final', 'tie', 'bye'].includes(m.status)).map(m => `<tr><td>${roundName(m.round)} / ${m.court || '—'}</td><td>${esc(name(m.red))}<br>${esc(name(m.blue))}</td><td>${fixed(m.result?.red, 3)} / ${fixed(m.result?.blue, 3)}</td><td>${m.status === 'tie' ? '동점 판정 대기' : m.status === 'bye' ? '부전승' : esc(name(m.winner)) + ' 진출'}${m.result?.manual ? ' · 수동 판정' : ''}</td></tr>`).join('')}</tbody></table></div>${state.podium ? `<p><b>1위 ${esc(name(state.podium.first))} · 2위 ${esc(name(state.podium.second))}</b></p><p>공동 3위 ${state.podium.third.map(id => esc(name(id))).join(' · ') || '없음'}</p>` : ''}</section>`;
    }

    function parallelScreen() {
      const stage = state.stage, matches = state.courts.map(c => state.rounds.flat().find(m => m.id === c.matchId)).filter(Boolean);
      const allSubmitted = matches.length && matches.every(m => m.scores.length && m.scores.every(s => s.submitted));
      const decided = matches.every(m => m.status === 'final');
      const controls = stage.status === 'ready' ? button('startstage', '품새 시작', 'class="pc-primary"') : stage.status === 'active' ? button('endstage', '채점 종료', `class="pc-primary" ${!allSubmitted ? 'disabled' : ''}`) + button('pausestage', '채점 일시정지') : stage.status === 'paused' ? button('resumestage', '채점 재개') : stage.status === 'closed' && !state.podium ? button('nextstage', '다음 라운드', `class="pc-primary" ${!decided ? 'disabled' : ''}`) : '';
      return `<section class="pc-panel"><div class="pc-toolbar"><h3>${roundName(Math.min(stage.round, state.rounds.length))} · ${stage.wave}차 묶음 · ${matches.length} / 10코트 사용</h3><span>${{ready:'시작 대기',active:'채점 중',paused:'일시정지',closed:'채점 종료 · 점수 잠금',complete:'완료'}[stage.status]}</span></div><p class="pc-parallel-note">예선·본선 최대 10코트 동시 진행 · 준결승은 2코트, 결승은 1코트로 자동 운영해요.</p><div class="pc-stage-controls">${controls}</div>${stage.status === 'active' && !allSubmitted ? `<p role="status">미제출 코트: ${matches.filter(m => !m.scores.every(s => s.submitted)).map(m => m.court).join(', ')}</p>` : ''}${stage.status === 'closed' && !decided ? '<p role="status">동점 코트의 승자를 결정해야 다음 라운드로 이동합니다.</p>' : ''}<div class="pc-courts">${state.courts.map(c => {
        const m = matches.find(m => m.id === c.matchId), score = m?.scores[0];
        return `<article class="pc-court" data-court="${c.court}"><h4>코트 ${c.court}</h4>${m ? `<p>${esc(m.id)} · ${ {ready:'경기 준비',active:'채점 중',paused:'일시정지',tie:'동점',final:'확정'}[m.status]}</p><p class="pc-blue-text">청 · ${esc(name(m.blue))} ${m.status === 'final' || m.status === 'tie' ? `<b>${fixed(m.result?.blue, 3)}</b>` : ''}</p><p class="pc-red-text">홍 · ${esc(name(m.red))} ${m.status === 'final' || m.status === 'tie' ? `<b>${fixed(m.result?.red, 3)}</b>` : ''}</p><p>${score?.submitted ? '✓ 제출 완료 · 잠금' : m.status === 'ready' ? '품새 시작 대기' : '채점 중'}</p>${m.status === 'tie' ? `<p>동점 ${fixed(m.result.red,3)}</p>${button('resolve','홍 승리 확정',`data-match="${m.id}" data-epoch="${m.epoch}" data-winner="red"`)}${button('resolve','청 승리 확정',`data-match="${m.id}" data-epoch="${m.epoch}" data-winner="blue"`)}` : ''}${['active','paused'].includes(m.status) ? button('reset','이 코트 재채점',`data-match="${m.id}" data-epoch="${m.epoch}" class="pc-danger"`) : ''}` : '<p>이번 묶음 대기 · 연결 유지</p>'}</article>`;
      }).join('')}</div></section>${report()}`;
    }

    function soloScreen() {
      const m = activeMatch(), done = state.rounds[0][0];
      const scoreUI = m ? judgeScreen({ ...m, redName: name(m.red), score: m.scores[0] }, true) : done.status === 'final' ? `<section class="pc-panel pc-report"><h3>성적표 · 1인 연습</h3><p>${esc(name(done.red))} · 정확성 ${fixed(done.scores[0].red.accuracy)} / 연출성 ${fixed(done.scores[0].red.presentation)} / 총점 <b>${fixed(done.result.red,3)}</b></p>${button('practiceagain','다시 연습')}</section>` : `<section class="pc-panel"><h3>${esc(name(done.red))} · 1인 연습 준비</h3>${button('start','품새 시작',`data-match="${done.id}" class="pc-primary"`)}</section>`;
      return `<section class="pc-panel"><h3>태블릿 1인 연습 · 공식 대회 아님</h3><p>심판폰 연결이나 QR 없이 이 화면에서 한 사람만 채점합니다.</p></section>${scoreUI}${m ? `<section class="pc-panel">${m.status === 'active' ? button('finalize','채점 종료',`class="pc-primary" ${!m.scores[0].submitted ? 'disabled' : ''}`) + button('pause','채점 일시정지') : button('resume','채점 재개')}${button('reset','현재 경기 재채점','class="pc-danger"')}</section>` : ''}`;
    }

    function judgeScreen(practiceMatch, solo = false) {
      const m = practiceMatch || state.active;
      if (!m) {
        return `<section class="pc-panel pc-judge-wait">
          <div class="pc-wait-badge">● ${state.mode === 'parallel' ? '코트' : '심판'} ${state.slot} 연결됨</div>
          <h3>${state.complete ? '🏆 대회가 종료되었어요' : '경기 시작 대기 중'}</h3>
          <p class="pc-wait-title">${esc(state.title)}</p>
          <p>${state.complete ? '대회가 끝났어요. 수고하셨습니다!' : '사범님이 경기를 시작하면 자동으로 채점 화면이 열려요.'}</p>
          ${judgeConnectionActions('🔄 다시 접속 · 상태 새로고침', 'pc-primary pc-reconnect-big')}
        </section>`;
      }

      const s = m.score, locked = s.submitted || m.status !== 'active';
      const matchKey = `${m.id}:${m.epoch}`;
      const poomsaeBanner = m.poomsae?.length ? `<span class="pc-j-poomsae">지정 품새 · ${esc(m.poomsae.join(' / '))}</span>` : '';
      const sides = solo ? ['red'] : ['blue', 'red'];

      return `<section class="pc-panel pc-judge-pad">
        <div class="pc-j-top">
          <div>
            <h3>${esc(state.title)} · ${m.round}라운드</h3>
            ${poomsaeBanner}
          </div>
          <span class="pc-j-state ${locked ? 'is-locked' : 'is-open'}">${m.status === 'paused' ? '일시정지' : s.submitted ? '제출 완료 · 잠금' : '채점 진행 중'}</span>
        </div>
        <p class="pc-j-guide" role="status">${m.status === 'paused' ? '채점 일시정지 중 · 입력한 점수는 유지돼요.' : locked ? '제출 완료 · 잠금. 사범님 판정을 기다려 주세요.' : '정확성(−0.1 / −0.3)과 연출성(속도와 힘 · 리듬과 조화 · 기의 표현)을 입력한 뒤 제출하세요.'}</p>

        <div class="pc-scorecards ${solo ? 'pc-solo-scorecards' : ''}">
          ${sides.map(side => {
            const parts = getPresParts(matchKey, side, s[side].presentation);
            const partsSum = (parts.speed + parts.rhythm + parts.energy) / 10;
            const hasServerPres = s[side].presentation !== null && s[side].presentation !== undefined;
            const totalPreview = hasServerPres ? fixed(s[side].total) : fixed(s[side].accuracy + partsSum);
            return `<article class="pc-scorecard pc-${side}">
              <header class="pc-sc-head">
                <span class="pc-sc-badge">${side === 'red' ? '홍 (RED)' : '청 (BLUE)'}</span>
                <h4>${esc(m[side + 'Name'])}</h4>
              </header>

              <div class="pc-accuracy-box">
                <div class="pc-accuracy">
                  <span>정확성 (4.0 만점)</span>
                  <strong>${fixed(s[side].accuracy)}</strong>
                  <small>감점 ${s[side].deductions.length}회 · 최저 0점</small>
                </div>
                <div class="pc-deductions">
                  ${button('deduct', '<b>−0.1</b><small>소감점</small>', `data-side="${side}" data-amount="1" ${locked ? 'disabled' : ''}`)}
                  ${button('deduct', '<b>−0.3</b><small>대감점</small>', `data-side="${side}" data-amount="3" ${locked ? 'disabled' : ''}`)}
                </div>
                ${button('undo', '↶ 마지막 감점 취소', `data-side="${side}" class="pc-undo-btn" ${locked || !s[side].deductions.length ? 'disabled' : ''}`)}
              </div>

              <div class="pc-pres-box">
                <div class="pc-pres-head">
                  <span>연출성 · 표현성 (6.0 만점)</span>
                  <strong>${hasServerPres ? fixed(s[side].presentation) : fixed(partsSum)} / 6.0</strong>
                </div>
                <div class="pc-pres-rows">
                  ${PRES_PARTS.map(part => `<div class="pc-pres-row">
                    <span>${part.label}</span>
                    <div class="pc-pres-stepper">
                      ${button('pres-step', '−', `data-side="${side}" data-part="${part.key}" data-step="-1" ${locked || parts[part.key] <= 0 ? 'disabled' : ''}`)}
                      <b>${fixed(parts[part.key] / 10)}</b>
                      ${button('pres-step', '+', `data-side="${side}" data-part="${part.key}" data-step="1" ${locked || parts[part.key] >= 20 ? 'disabled' : ''}`)}
                    </div>
                  </div>`).join('')}
                </div>
                <div class="pc-pres-direct">
                  <label>연출성 직접 입력 (0~6점)
                    <input type="number" inputmode="decimal" min="0" max="6" step="0.1" data-side="${side}" data-field="${side}-presentation" value="${hasServerPres ? fixed(s[side].presentation) : ''}" placeholder="${fixed(partsSum)}" ${locked ? 'disabled' : ''}>
                  </label>
                  ${button('pres-apply', hasServerPres ? '✓ 표현성 적용됨' : '표현성 반영', `data-side="${side}" class="pc-pres-apply-btn ${hasServerPres ? 'is-applied' : ''}" ${locked ? 'disabled' : ''}`)}
                </div>
              </div>

              <p class="pc-total"><span>총점</span><strong>${totalPreview}</strong><small>/ 10.0</small></p>
            </article>`;
          }).join('')}
        </div>

        ${button('submit', s.submitted ? '제출 완료 · 잠금' : solo ? '연습 점수 제출' : '홍·청 점수 제출', `class="pc-primary pc-submit" ${locked || s.red.presentation === null || (!solo && s.blue.presentation === null) ? 'disabled' : ''}`)}
      </section>`;
    }

    function schedule() {
      clearTimeout(pollTimer);
      if (!dead && credentials?.id && !failure) pollTimer = setTimeout(refresh, document.visibilityState === 'hidden' ? 5000 : 2000);
    }

    async function refresh() {
      if (dead || !credentials?.id) return;
      if (busy || readPending) { schedule(); return; }
      readPending = true;
      const gen = generation;
      try {
        const value = await request();
        if (dead || gen !== generation || busy) return;
        const old = judge ? JSON.stringify({ active: state?.active, complete: state?.complete, stage: state?.stage }) : state?.version + ':' + JSON.stringify(state?.judges);
        const next = judge ? JSON.stringify({ active: value.active, complete: value.complete, stage: value.stage }) : value.version + ':' + JSON.stringify(value.judges);
        const wasFailure = failure || !!notice;
        failure = false;
        notice = '';
        merge(value);
        if (old !== next || wasFailure || !host.querySelector('.pc-panel')) render();
      } catch (error) {
        if (!dead && gen === generation) {
          notice = judge ? '심판 연결을 확인할 수 없어요. 다시 접속하거나 사범님 화면의 QR을 다시 스캔해 주세요.' : error.status ? error.message : '연결이 끊겼어요. 다시 접속 버튼을 눌러 주세요.';
          failure = [403, 404].includes(error.status);
          render();
          if (failure && !judge) { credentials = null; state = null; save(); render(); }
        }
      } finally {
        readPending = false;
        if (!dead && gen === generation) schedule();
      }
    }

    function enqueue(work) {
      queue = queue.then(async () => {
        if (dead) return;
        busy = true; generation++; controller?.abort(); clearTimeout(pollTimer);
        host.querySelectorAll('button:not([data-action="wake"]):not([data-action="reconnect"]):not([data-action="leave"])').forEach(b => b.disabled = true);
        try { await work(); if (!dead) { failure = false; notice = ''; } }
        catch (error) { if (!dead) { notice = error.status ? error.message : '연결에 실패했어요. 다시 접속을 눌러 확인해 주세요.'; failure = [403, 404].includes(error.status); } }
        finally { busy = false; if (!dead) { render(); schedule(); } }
      });
      return queue;
    }

    async function action(actionName, extra = {}) {
      const m = activeMatch();
      const data = { ...extra };
      if (m) {
        data.matchId = m.id; data.epoch = m.epoch;
        if (judge || state?.mode === 'solo') data.revision = judge ? m.score.revision : m.scores[0].revision;
      }
      if (extra.matchId) data.matchId = extra.matchId;
      if (extra.epoch !== undefined) data.epoch = extra.epoch;
      if (state?.stage) data.stageEpoch = state.stage.epoch;
      const value = await request(actionName, data);
      if (!dead) merge(value);
    }

    function preparation() {
      return new Promise(resolve => {
        finishCue = resolve;
        const finish = () => { cancelCue = null; finishCue = null; resolve(); };
        if (typeof window.clockAudio?.prepare === 'function') {
          cancelCue = window.clockAudio.prepare(null, {
            gapMs: 1000,
            onPhase(phase) {
              const el = host.querySelector('.pc-notice');
              if (el) el.textContent = phase === 'ready' ? '준비 음성 · 품새 시작 준비 중' : phase === 'start' ? '시작 음성 · 전광판을 여는 중' : '잠시 준비하세요.';
            },
            onStart: finish
          });
        } else { window.clockAudio?.start?.(null); finish(); }
      });
    }

    function click(event) {
      if (dead) return;
      const overlay = event.target?.dataset?.pcModal;
      if (overlay === 'qr') { qrModalOpen = false; render(); return; }
      if (overlay === 'draw') { drawModalMatchId = null; render(); return; }

      const b = event.target.closest('button[data-action]');
      if (!b || !host.contains(b) || b.disabled) return;
      const a = b.dataset.action;

      if (a === 'leave' && judge) { leaveJudge(); return; }
      if (a === 'wake') { if (judge) window.DojangPhoneOrientation?.enter(); ensureWake(); return; }
      if (a === 'qr') { qrModalOpen = !qrModalOpen; render(); return; }
      if (a === 'qr-close') { qrModalOpen = false; render(); return; }
      if (a === 'qr-hint') { notice = '먼저 아래에서 대회를 만든 뒤 심판 접속 QR을 열 수 있어요.'; render(); return; }
      if (a === 'sample-names') {
        const count = Number(b.dataset.count) || 4;
        const samples = ['김태권', '이품새', '박겨루', '최발차', '정호신', '강도복', '윤태극', '한수련'].slice(0, count);
        const ta = host.querySelector('textarea[name="names"]');
        if (ta) ta.value = samples.join('\n');
        return;
      }
      if (a === 'draw-open') {
        drawModalMatchId = b.dataset.match;
        drawDraftPoomsae = localPickPoomsae();
        window.playGameSound?.('cardFlip');
        render();
        return;
      }
      if (a === 'draw-close') { drawModalMatchId = null; render(); return; }
      if (a === 'draw-reroll') {
        drawDraftPoomsae = localPickPoomsae();
        window.playGameSound?.('cardShuffle');
        render();
        return;
      }
      if (a === 'reconnect-judge-slot' && !judge && state) {
        const slotNum = Number(el.dataset.slot);
        const lbl = state.mode === 'parallel' ? `코트 ${slotNum}` : `심판 ${slotNum}`;
        notice = `${lbl} 휴대폰만 다시 연결 확인 중이에요…`;
        render();
        enqueue(async () => {
          const value = await request('reconnectjudges', { slot: slotNum });
          merge(value);
        });
        queue = queue.then(() => {
          if (!dead && !failure && !notice) {
            notice = `${lbl} 휴대폰에 개별 재접속 신호를 보내고 연결 상태를 새로고침했어요.`;
            render();
          }
        });
        return;
      }
      if (a === 'reconnect-judges' && !judge && state) {
        notice = '심판 휴대폰 연결을 다시 확인하고 있어요…';
        render();
        enqueue(async () => {
          const value = await request('reconnectjudges', {});
          merge(value);
        });
        queue = queue.then(() => {
          if (!dead && !failure && !notice) {
            notice = '심판 휴대폰에 재접속 신호를 보내고 연결 상태를 새로고침했어요.';
            render();
          }
        });
        return;
      }
      if (a === 'reconnect') {
        if (judge && (!credentials?.id || !credentials.token || !Number.isInteger(credentials.slot) || credentials.slot < 1 || credentials.slot > 10)) {
          failure = true; notice = '심판 연결 정보가 없어요. 사범님 화면의 전용 QR을 다시 스캔해 주세요.'; render(); return;
        }
        if (judge) window.DojangPhoneOrientation?.enter();
        failure = false;
        notice = '다시 접속하고 있어요…';
        render();
        refresh();
        return;
      }
      if (a === 'pres-step' || a === 'pres-apply') {
        const shown = activeMatch();
        if (!shown) return;
        const side = b.dataset.side;
        const matchKey = `${shown.id}:${shown.epoch}`;
        const serverVal = (judge ? shown.score : shown.scores[0])[side].presentation;
        const parts = getPresParts(matchKey, side, serverVal);
        if (a === 'pres-step') {
          const partKey = b.dataset.part;
          const step = Number(b.dataset.step) || 0;
          parts[partKey] = Math.max(0, Math.min(20, (parts[partKey] || 0) + step));
          presLocal.set(`${matchKey}:${side}`, parts);
        }
        const totalValue = Number(((parts.speed + parts.rhythm + parts.energy) / 10).toFixed(1));
        const identity = { id: shown.id, epoch: shown.epoch };
        enqueue(async () => {
          if (!activeMatch() || activeMatch().id !== identity.id || activeMatch().epoch !== identity.epoch) throw new Error('경기가 바뀌었어요. 화면을 확인해 주세요.');
          await action('score', { operation: 'presentation', side, value: totalValue });
        });
        return;
      }

      if (['reset', 'close', 'rotate', 'resolve'].includes(a) && !window.confirm({
        reset: '현재 경기의 모든 심판 점수를 지우고 재채점할까요?',
        close: '대회를 종료하고 모든 기록과 QR 권한을 삭제할까요?',
        rotate: '이 심판 QR을 재발급할까요? 기존 링크는 즉시 사용할 수 없어요. 점수는 유지됩니다.',
        resolve: `${b.dataset.winner === 'red' ? '홍' : '청'} 선수를 승자로 확정할까요? 이후 수정할 수 없어요.`
      }[a])) return;

      const shown = activeMatch(), identity = shown ? { id: shown.id, epoch: shown.epoch } : null;
      enqueue(async () => {
        if (judge && (!activeMatch() || activeMatch().id !== identity?.id || activeMatch().epoch !== identity?.epoch)) throw new Error('경기가 바뀌었어요. 화면을 확인해 주세요.');
        if (a === 'deduct') await action('score', { operation: 'deduct', side: b.dataset.side, amount: Number(b.dataset.amount) });
        else if (a === 'undo') await action('score', { operation: 'undo', side: b.dataset.side });
        else if (a === 'draw-active') {
          window.playGameSound?.('cardShuffle');
          await action('draw', { matchId: b.dataset.match });
        } else if (a === 'draw-start') {
          const matchId = b.dataset.match;
          const poomsae = [...drawDraftPoomsae];
          drawModalMatchId = null;
          await preparation();
          if (dead) return;
          await action('start', { matchId, poomsae });
        } else {
          if (['start', 'startstage'].includes(a)) await preparation();
          if (dead) return;
          await action(a, {
            ...(b.dataset.match ? { matchId: b.dataset.match, ...(b.dataset.epoch ? { epoch: Number(b.dataset.epoch) } : {}) } : {}),
            ...(a === 'rotate' ? { slot: Number(b.dataset.slot) } : {}),
            ...(a === 'resolve' ? { winner: b.dataset.winner } : {})
          });
          if (['endstage', 'finalize', 'pause', 'pausestage', 'close'].includes(a)) window.clockAudio?.stop?.();
        }
      });
    }

    function change(event) {
      const input = event.target;
      if (!judge && input.matches('[name=mode]')) {
        const select = host.querySelector('[name=judges]');
        if (select) select.disabled = input.value !== 'standard';
        return;
      }
      if ((!judge && state?.mode !== 'solo') || !input.matches('[data-field]') || input.disabled) return;
      const value = Number(input.value), side = input.dataset.side, shown = activeMatch();
      if (!input.value.trim() || !input.checkValidity()) {
        notice = '연출성은 0~6점, 0.1점 단위로 입력해 주세요.';
        const n = host.querySelector('.pc-notice');
        if (n) n.textContent = notice;
        return;
      }
      const identity = { id: shown.id, epoch: shown.epoch };
      presLocal.set(`${shown.id}:${shown.epoch}:${side}`, splitPresentation(value));
      enqueue(async () => {
        if (!activeMatch() || activeMatch().id !== identity.id || activeMatch().epoch !== identity.epoch) throw new Error('경기가 바뀌었어요. 화면을 확인해 주세요.');
        await action('score', { operation: 'presentation', side, value });
      });
    }

    function submit(event) {
      if (!event.target.matches('[data-pc-create]')) return;
      event.preventDefault();
      if (busy) return;
      const data = new FormData(event.target);
      const names = String(data.get('names')).split(/\r?\n/).map(n => n.trim()).filter(Boolean);
      const mode = String(data.get('mode') || 'standard');
      const poomsaePool = data.getAll('poomsaePool').map(x => String(x).trim()).filter(Boolean);
      const poomsaePerMatch = Number(data.get('poomsaePerMatch')) === 2 ? 2 : 1;
      if (names.length < (mode === 'solo' ? 1 : 2) || names.length > (mode === 'solo' ? 1 : 32)) {
        notice = mode === 'solo' ? '1인 연습은 별칭 한 줄만 입력하세요.' : '참가자 이름 2~32개를 한 줄에 하나씩 입력해 주세요.';
        host.querySelector('.pc-notice').textContent = notice;
        return;
      }
      /* v45: 대회 만들기를 누르면 전체화면 몰입 모드로 들어간다.
         호스트 요소 자체가 몰입 대상이라 생성·재렌더·폴링에도 몰입이 이어진다. */
      window.DojangFocusStage?.enter('#app .pc-coach-stage');
      enqueue(async () => {
        const value = await request('', {
          title: String(data.get('title')),
          names,
          mode,
          judgeCount: mode === 'standard' ? Number(data.get('judges')) : 1,
          shuffle: data.get('shuffle') === 'on',
          poomsaePool: poomsaePool.length ? poomsaePool : DEFAULT_POOL,
          poomsaePerMatch
        });
        if (!dead) merge(value);
      });
    }

    function paintWake() { const el = host.querySelector('[data-pc-wake]'); if (el) el.textContent = wakeMessage; }
    async function ensureWake() {
      if (dead || document.visibilityState === 'hidden' || wake || wakePending) return;
      if (!navigator.wakeLock?.request) { wakeMessage = '화면 유지 미지원 · 기기 자동 잠금을 꺼 주세요.'; paintWake(); return; }
      wakePending = true;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (dead || document.visibilityState === 'hidden') { await lock.release(); return; }
        wake = lock; wakeMessage = '화면 켜짐 유지 중';
        lock.addEventListener('release', () => { if (wake === lock) { wake = null; wakeMessage = '화면 유지 해제됨 · 버튼을 눌러 다시 켜 주세요.'; paintWake(); } });
      } catch { wakeMessage = '화면 유지 허용 안 됨 · 기기 자동 잠금을 꺼 주세요.'; }
      finally { wakePending = false; paintWake(); }
    }

    function visibility() {
      if (dead) return;
      if (document.visibilityState === 'visible') { ensureWake(); if (!busy) refresh(); }
      else { const lock = wake; wake = null; lock?.release().catch(() => {}); }
    }

    function leaveJudge() {
      if (!judge || dead) return;
      destroy(); credentials = null; state = null; presLocal.clear();
      try { window.history?.replaceState(null, '', '/join?left=1'); } catch {}
      host.classList.add('pc', 'pc-judge-mode');
      host.innerHTML = '<section class="pc-panel pc-judge-wait"><h2>나갔어요</h2><p>심판 연결을 종료했어요. 이 탭을 닫아 주세요.</p><a href="/" rel="noreferrer">도장 홈으로</a></section>';
      try { window.close?.(); } catch {}
    }

    function destroy() {
      if (dead) return;
      exitFocusStageIfOurs();
      dead = true; cancelCue?.(); finishCue?.(); cancelCue = null; finishCue = null;
      generation++; clearTimeout(pollTimer); controller?.abort();
      host.removeEventListener('click', click); host.removeEventListener('change', change);
      host.removeEventListener('submit', submit); document.removeEventListener('visibilitychange', visibility);
      const lock = wake; wake = null; lock?.release().catch(() => {});
      observer?.disconnect(); host.classList.remove('pc', 'pc-judge-mode', 'pc-coach-stage');
      if (host.__poomsaeContest === api) delete host.__poomsaeContest;
      if (judge) window.DojangPhoneOrientation?.stop();
    }

    const observer = typeof MutationObserver === 'function' ? new MutationObserver(() => { if (!host.isConnected) destroy(); }) : null;
    const api = { destroy, refresh, leave: leaveJudge, ready: null };
    host.__poomsaeContest = api;
    host.addEventListener('click', click);
    host.addEventListener('change', change);
    host.addEventListener('submit', submit);
    document.addEventListener('visibilitychange', visibility);
    observer?.observe(document.body, { childList: true, subtree: true });

    if (judge && (!credentials.id || !credentials.token || !Number.isInteger(credentials.slot) || credentials.slot < 1 || credentials.slot > 10)) {
      failure = true;
      notice = '심판 연결 정보가 없어요. 사범님 화면의 전용 QR을 다시 스캔해 주세요.';
    }
    render();
    if (judge) window.DojangPhoneOrientation?.start();
    ensureWake();
    api.ready = credentials?.id && !failure ? refresh() : Promise.resolve();
    return api;
  }

  window.PoomsaeContest = { mount, mountJudge };
})();
