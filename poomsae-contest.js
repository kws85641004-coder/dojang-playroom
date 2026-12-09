/* Integration (classic script, after qrcode.js):
 * <link rel="stylesheet" href="/poomsae-contest.css">
 * <script src="/poomsae-contest.js" defer></script>
 * Wednesday menu: window.PoomsaeContest.mount(document.getElementById('activityRoot'));
 * Call returned .destroy() when leaving the view. The module also stops if host
 * is removed. No changes to other shell state, no school roster calls.
 * Dedicated judge routing: BEFORE booting the existing shell/join logic, detect
 * new URLSearchParams(location.search).has('poomsaeJudge'), hide normal shell,
 * then window.PoomsaeContest.mountJudge(dedicatedHost). QR links use root query
 * ?poomsaeJudge=<id>&slot=<1..10> (standard mode: 1..5)#judge=<opaque slot token>.
 * Explicit mountJudge(host, {id, slot, token}) is supported for an alternate route.
 * Intentionally no auto-mount: parent owns shell routing, so legacy boot cannot
 * concurrently replace the judge screen. Tokens stay out of HTTP URLs/logs.
 */
(function () {
  'use strict';
  const BASE = '/api/poomsae-contest';
  const STORAGE = 'dojang-poomsae-contest-v1';
  const RULES = '도장 운영 규칙 · 경기당 품새 1개. 정확성 4점에서 0.1/0.3 감점(최저 0), 연출성 0~6점(0.1 단위)을 홍·청 각각 입력합니다. 설정한 심판 전원이 제출해야 확정합니다. 1~4명은 총점 전체 평균, 5명은 홍·청 각각 최고·최저 총점 1개씩 제외 후 3명 평균입니다. 소수 셋째 자리 표시, 원점수로 비교. 동점은 사범님 수동 판정. 준결승 패자 공동 3위(부전승 제외), 별도 3위전 없음. 공식 연맹 규정이 아닌 수업용 규칙입니다.';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fixed = (value, digits = 1) => value === null || value === undefined ? '—' : Number(value).toFixed(digits);
  const button = (action, text, attrs = '') => `<button type="button" data-action="${action}" ${attrs}>${text}</button>`;
  function qr(value) {
    if (typeof window.qrcode !== 'function') return '';
    try { const q = window.qrcode(0, 'M'); q.addData(value); q.make(); return q.createDataURL(4, 8); } catch { return ''; }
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
    let state = null, dead = false, busy = false, pollTimer = null, notice = '', failure = false, showQr = true, wake = null, wakePending = false, wakeMessage = '화면 유지 준비 중';
    let queue = Promise.resolve(), generation = 0, controller = null;
    let paintedMatch = null;
    let readPending = false, cancelCue = null, finishCue = null;
    host.classList.add('pc');
    function save() { if (!judge) try { if (credentials) sessionStorage.setItem(STORAGE, JSON.stringify(credentials)); else sessionStorage.removeItem(STORAGE); } catch {} }
    async function request(action, payload) {
      const ctrl = new AbortController(); controller = ctrl;
      const timer = setTimeout(() => ctrl.abort(), 10000);
      const headers = {};
      if (credentials?.token) headers[judge ? 'X-Judge-Token' : 'X-Coach-Token'] = credentials.token;
      if (payload !== undefined) headers['Content-Type'] = 'application/json';
      let response;
      try { response = await fetch(credentials?.id ? `${BASE}/${encodeURIComponent(credentials.id)}${action ? '/' + action : ''}` : BASE, { method: payload === undefined ? 'GET' : 'POST', headers, body: payload === undefined ? undefined : JSON.stringify(payload), signal: ctrl.signal, cache: 'no-store', credentials: 'same-origin', referrerPolicy: 'no-referrer' }); }
      finally { clearTimeout(timer); if (controller === ctrl) controller = null; }
      const value = await response.json();
      if (!response.ok) throw Object.assign(new Error(value.error || '연결에 실패했어요.'), { status: response.status });
      return value;
    }
    function merge(value) {
      if (value.closed) { credentials = null; state = null; save(); return; }
      if (!judge && value.coachToken) credentials = { id: value.id, token: value.coachToken, judgeTokens: value.judgeTokens };
      else if (!judge && value.judgeTokens) credentials.judgeTokens = value.judgeTokens;
      save(); state = value;
    }
    function activeMatch() { return judge ? state?.active : state?.rounds.flat().find(m => m.id === state.activeId); }
    function name(id) { return state?.participants.find(p => p.id === id)?.name || '대기'; }
    function roundName(round) { return round === state.rounds.length ? '결승' : round === state.rounds.length - 1 ? '준결승' : `${round}라운드`; }
    function render() {
      if (dead) return;
      // Preserve unfinished numeric input across live polling / another side update.
      const focus = host.contains(document.activeElement) ? document.activeElement : null;
      const match = activeMatch(), identity = match ? `${match.id}:${match.epoch}` : null;
      const field = paintedMatch === identity ? focus?.dataset.field : null, fieldValue = focus?.value;
      const content = !state ? (judge ? '<section class="pc-panel"><h2>심판 연결</h2><p>대회 QR을 확인하고 연결 중입니다. 이름 입력이나 가입은 필요하지 않아요.</p></section>' : setup()) : judge ? judgeScreen() : coachScreen();
      host.innerHTML = `<header class="pc-heading"><div><span class="pc-eyebrow">수요일 · 품새 대회</span><h2>${judge ? `${state?.mode === 'parallel' ? '코트' : '심판'} ${esc(credentials?.slot || '')}` : state?.mode === 'solo' ? '1인 품새 연습' : '품새 토너먼트'}</h2></div><span class="pc-live">${failure ? '연결 확인 필요' : state ? '2초 간격 실시간 연결' : '대회 준비'}</span></header><p class="pc-notice ${failure ? 'pc-error' : ''}" role="status" aria-live="polite">${esc(notice)}</p>${content}<details class="pc-rules"><summary>채점 · 대진 운영 규칙</summary><p>${esc(state?.mode === 'solo' ? '1인 연습 · 대회와 별개입니다. 정확성 4점에서 감점, 연출성 0~6점. 태블릿에서 한 사람만 채점하며 순위와 QR은 만들지 않습니다.' : RULES)}</p><p>입력 순서 시드 · 부전승 자동 진출. 대회는 생성 후 8시간에 만료되며 서버 재시작 시 사라집니다. 예시 이름만 입력하고 실제 명부는 가져오지 않습니다. QR을 가진 사람은 해당 심판 권한을 갖습니다. 노출 시 QR을 재발급해 주세요.</p></details><footer class="pc-footer"><span data-pc-wake>${esc(wakeMessage)}</span>${button('wake', '화면 켜짐 유지')}</footer>`;
      paintedMatch = identity;
      if (field) { const next = host.querySelector(`[data-field="${field}"]`); if (next && !next.disabled) { next.value = fieldValue; next.focus({ preventScroll: true }); } }
      if (busy) host.querySelectorAll('button:not([data-action="wake"])').forEach(b => b.disabled = true);
    }
    function setup() {
      return `<section class="pc-panel pc-setup"><h3>대회 만들기</h3><p>별칭 사용 권장 · 외부 명단 미연동. 2~32명의 예시 이름이나 별칭으로 대진을 만들어요. 심판 수는 생성 후 변경할 수 없어요.</p><form data-pc-create><label>운영 모드<select name="mode"><option value="standard">기존 대회 · 심판 1~5명</option><option value="parallel">10코트 동시 대회 · 코트당 심판폰 1대</option><option value="solo">1인 연습 · 태블릿만 / 대회 아님</option></select></label><p class="pc-mode-help">10코트: 한 대진표의 실제 경기를 최대 10개씩 진행합니다. 32명 첫 라운드는 10+6경기, 준결승 2코트, 결승 1코트입니다. 20명은 시드 부전승으로 첫 라운드 4경기입니다. 모든 코트 QR은 라운드가 바뀌어도 유지됩니다. 1인 연습은 별칭 한 줄만 입력하세요.</p><label>대회명<input name="title" maxlength="60" value="우리 도장 품새 대회" required></label><label>참가자 별칭 · 한 줄에 한 명<textarea name="names" rows="8" placeholder="예시 홍\n예시 청\n예시 하늘\n예시 바다" required></textarea></label><div class="pc-controls"><label>심판 수<select name="judges">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === 3 ? 'selected' : ''}>${n}명 · 전원 제출</option>`).join('')}</select></label><label class="pc-check"><input name="shuffle" type="checkbox"> 무작위 대진</label></div><button type="submit" class="pc-primary">대회 만들기</button></form></section>`;
    }
    function coachScreen() {
      if (state.mode === 'parallel') return parallelScreen();
      if (state.mode === 'solo') return soloScreen();
      const m = activeMatch(), p = state.podium;
      const judges = qrCards();
      return `<section class="pc-panel"><div class="pc-toolbar"><div><h3>${esc(state.title)}</h3><p>${state.participants.length}명 · 심판 ${state.judgeCount}명 · 새로고침 후 이 탭에서 복구</p></div>${button('qr', showQr ? '심판 QR 숨기기' : '심판 QR 보기', `aria-expanded="${showQr}"`)}</div><div class="pc-judges">${judges}</div></section>${p ? `<section class="pc-panel pc-podium"><h3>대회 결과 · 최종 성적표</h3><div><article><span>1위</span><strong>${esc(name(p.first))}</strong></article><article><span>2위</span><strong>${esc(name(p.second))}</strong></article>${p.third.length ? `<article><span>${p.third.length === 2 ? '공동 ' : ''}3위</span><strong>${p.third.map(id => esc(name(id))).join(' · ')}</strong></article>` : ''}</div></section>` : ''}${m ? coachActive(m) : !p ? '<section class="pc-panel"><h3>경기 시작 대기</h3><p>아래 대진에서 준비된 경기를 시작하세요. 심판 휴대폰에 홍·청 선수가 자동 표시됩니다.</p></section>' : ''}<section class="pc-panel"><h3>대진표</h3><div class="pc-bracket">${state.rounds.map((round, r) => `<section><h4>${roundName(r + 1)}</h4>${round.map(match => `<article class="pc-match ${match.id === state.activeId ? 'pc-current' : ''}"><span>${esc(match.id)} · ${{ waiting: '진출 대기', ready: '경기 준비', active: '채점 중', paused: '채점 일시정지', tie: '동점 판정 대기', bye: '부전승', final: '확정' }[match.status]}</span><p class="pc-red-text">홍 · ${esc(name(match.red))}</p><p class="pc-blue-text">청 · ${esc(name(match.blue))}</p>${match.result ? `<p>홍 ${fixed(match.result.red, 3)} / 청 ${fixed(match.result.blue, 3)}${match.result.manual ? ' · 수동 판정' : ''}</p>` : ''}${match.winner ? `<b>진출 · ${esc(name(match.winner))}</b>` : ''}${match.status === 'ready' && !state.activeId ? button('start', '품새 시작 · 이 경기 시작', `data-match="${match.id}" class="pc-primary"`) : ''}</article>`).join('')}</section>`).join('')}</div></section><p>${button('close', '대회 종료 · 기록 삭제', 'class="pc-danger"')}</p>`;
    }
    function qrCards() {
      return state.judges.map((j, i) => {
        const url = new URL('/', location.origin); url.searchParams.set('poomsaeJudge', state.id); url.searchParams.set('slot', String(j.slot)); url.hash = 'judge=' + (credentials.judgeTokens?.[i] || '');
        const image = showQr && credentials.judgeTokens?.[i] ? qr(url.href) : '';
        return `<article class="pc-judge-card"><h4>${state.mode === 'parallel' ? '코트' : '심판'} ${j.slot} <span>${j.connected ? '연결됨' : '대기 / 오프라인'}</span></h4>${showQr ? image ? `<img src="${image}" alt="${state.mode === 'parallel' ? '코트' : '심판'} ${j.slot} 전용 참가 QR" width="164" height="164">` : '<p>QR 라이브러리가 없어요. 연결 링크를 사용해 주세요.</p>' : ''}${showQr ? `<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${state.mode === 'parallel' ? '코트' : '심판'} ${j.slot} 연결 링크</a>` : ''}${button('rotate', 'QR 재발급', `data-slot="${j.slot}"`)}</article>`;
      }).join('');
    }
    function report() {
      return `<section class="pc-panel pc-report"><h3>성적표${state.podium ? ' · 최종' : ' · 라운드 기록'}</h3><p>확정된 경기의 점수와 진출 결과를 보존합니다. 준결승 패자 공동 3위, 별도 3위전 없음.</p><div class="pc-table-wrap"><table><thead><tr><th>라운드 / 코트</th><th>홍 / 청</th><th>총점</th><th>결과</th></tr></thead><tbody>${state.rounds.flat().filter(m => ['final', 'tie', 'bye'].includes(m.status)).map(m => `<tr><td>${roundName(m.round)} / ${m.court || '—'}</td><td>${esc(name(m.red))}<br>${esc(name(m.blue))}</td><td>${fixed(m.result?.red, 3)} / ${fixed(m.result?.blue, 3)}</td><td>${m.status === 'tie' ? '동점 판정 대기' : m.status === 'bye' ? '부전승' : esc(name(m.winner)) + ' 진출'}${m.result?.manual ? ' · 수동 판정' : ''}</td></tr>`).join('')}</tbody></table></div>${state.podium ? `<p><b>1위 ${esc(name(state.podium.first))} · 2위 ${esc(name(state.podium.second))}</b></p><p>공동 3위 ${state.podium.third.map(id => esc(name(id))).join(' · ') || '없음'}</p>` : ''}</section>`;
    }
    function parallelScreen() {
      const stage = state.stage, matches = state.courts.map(c => state.rounds.flat().find(m => m.id === c.matchId)).filter(Boolean);
      const allSubmitted = matches.length && matches.every(m => m.scores.length && m.scores.every(s => s.submitted));
      const decided = matches.every(m => m.status === 'final');
      const controls = stage.status === 'ready' ? button('startstage', '품새 시작', 'class="pc-primary"') : stage.status === 'active' ? button('endstage', '채점 종료', `class="pc-primary" ${!allSubmitted ? 'disabled' : ''}`) + button('pausestage', '채점 일시정지') : stage.status === 'paused' ? button('resumestage', '채점 재개') : stage.status === 'closed' && !state.podium ? button('nextstage', '다음 라운드', `class="pc-primary" ${!decided ? 'disabled' : ''}`) : '';
      return `<section class="pc-panel"><div class="pc-toolbar"><div><h3>${esc(state.title)}</h3><p>${state.participants.length}명 · 10코트 · 코트당 심판폰 1대 · 사범님 태블릿 공통 운영</p></div>${button('qr', showQr ? '코트 QR 숨기기' : '코트 QR 보기', `aria-expanded="${showQr}"`)}</div><p>QR은 아래 코트별 카드에 있습니다. 같은 코트 QR로 다음 경기까지 연결됩니다. 한 대진표이며 준결승은 2코트, 결승은 1코트만 사용합니다.</p><div class="pc-judges pc-court-qr">${qrCards()}</div></section><section class="pc-panel"><div class="pc-toolbar"><h3>${roundName(Math.min(stage.round, state.rounds.length))} · ${stage.wave}차 묶음 · ${matches.length} / 10코트 사용</h3><span>${{ready:'시작 대기',active:'채점 중',paused:'일시정지',closed:'채점 종료 · 점수 잠금',complete:'완료'}[stage.status]}</span></div><div class="pc-stage-controls">${controls}</div>${stage.status === 'active' && !allSubmitted ? `<p role="status">미제출 코트: ${matches.filter(m => !m.scores.every(s => s.submitted)).map(m => m.court).join(', ')} · 전원 제출 후 채점 종료가 열립니다.</p>` : ''}${stage.status === 'closed' && !decided ? '<p role="status">동점 코트의 승자를 결정해야 다음 라운드로 이동합니다.</p>' : ''}<div class="pc-courts">${state.courts.map(c => {
        const m = matches.find(m => m.id === c.matchId), score = m?.scores[0];
        return `<article class="pc-court" data-court="${c.court}"><h4>코트 ${c.court}</h4>${m ? `<p>${esc(m.id)} · ${ {ready:'경기 준비',active:'채점 중',paused:'일시정지',tie:'동점',final:'확정'}[m.status]}</p><p class="pc-red-text">홍 · ${esc(name(m.red))} <b>${fixed(score?.red.total)}</b></p><p class="pc-blue-text">청 · ${esc(name(m.blue))} <b>${fixed(score?.blue.total)}</b></p><p>${score?.submitted ? '제출 완료 · 잠금' : m.status === 'ready' ? '품새 시작 대기' : '미제출'}</p>${m.status === 'tie' ? `<p>동점 ${fixed(m.result.red,3)} · 현장 판정 후 선택</p>${button('resolve','홍 승리 확정',`data-match="${m.id}" data-epoch="${m.epoch}" data-winner="red"`)}${button('resolve','청 승리 확정',`data-match="${m.id}" data-epoch="${m.epoch}" data-winner="blue"`)}` : ''}${['active','paused'].includes(m.status) ? button('reset','이 코트 재채점',`data-match="${m.id}" data-epoch="${m.epoch}" class="pc-danger"`) : ''}` : '<p>이번 묶음 대기 · 연결 유지</p>'}</article>`;
      }).join('')}</div></section>${report()}<p>${button('close','대회 종료 · 기록 삭제','class="pc-danger"')}</p>`;
    }
    function soloScreen() {
      const m = activeMatch(), done = state.rounds[0][0];
      const scoreUI = m ? judgeScreen({ ...m, redName: name(m.red), score: m.scores[0] }, true) : done.status === 'final' ? `<section class="pc-panel pc-report"><h3>성적표 · 1인 연습</h3><p>${esc(name(done.red))} · 정확성 ${fixed(done.scores[0].red.accuracy)} / 연출성 ${fixed(done.scores[0].red.presentation)} / 총점 <b>${fixed(done.result.red,3)}</b></p>${button('practiceagain','다시 연습')}</section>` : `<section class="pc-panel"><h3>${esc(name(done.red))} · 1인 연습 준비</h3>${button('start','품새 시작',`data-match="${done.id}" class="pc-primary"`)}</section>`;
      return `<section class="pc-panel"><h3>태블릿 1인 연습 · 공식 대회 아님</h3><p>심판폰 연결이나 QR 없이 이 화면에서 한 사람만 채점합니다. 순위를 만들지 않습니다.</p></section>${scoreUI}${m ? `<section class="pc-panel">${m.status === 'active' ? button('finalize','채점 종료',`class="pc-primary" ${!m.scores[0].submitted ? 'disabled' : ''}`) + button('pause','채점 일시정지') : button('resume','채점 재개')}${button('reset','현재 경기 재채점','class="pc-danger"')}</section>` : ''}<p>${button('close','연습 종료 · 기록 삭제','class="pc-danger"')}</p>`;
    }
    function coachActive(m) {
      const submitted = m.scores.filter(s => s.submitted).length;
      const paused = m.status === 'paused';
      const pauseControl = ['active', 'paused'].includes(m.status) ? button(paused ? 'resume' : 'pause', paused ? '채점 재개' : '채점 일시정지') : '';
      return `<section class="pc-panel"><div class="pc-toolbar"><h3>진행 경기 · ${roundName(m.round)}</h3><b>${submitted} / ${state.judgeCount}명 제출</b></div><div class="pc-versus"><strong class="pc-red-text">홍 · ${esc(name(m.red))}</strong><strong class="pc-blue-text">청 · ${esc(name(m.blue))}</strong></div>${paused ? '<p role="status">채점 일시정지 중 · 점수·제출·심판 연결은 유지됩니다. 재개하거나 현재 경기를 재채점하세요.</p>' : ''}<div class="pc-table-wrap"><table><caption>심판별 실시간 점수 · 정확성 / 연출성 / 총점</caption><thead><tr><th>심판</th><th>홍</th><th>청</th><th>상태</th></tr></thead><tbody>${m.scores.map((s, i) => `<tr><th>${i + 1}</th><td>${fixed(s.red.accuracy)} / ${fixed(s.red.presentation)} / <b>${fixed(s.red.total)}</b></td><td>${fixed(s.blue.accuracy)} / ${fixed(s.blue.presentation)} / <b>${fixed(s.blue.total)}</b></td><td>${s.submitted ? '제출 · 잠금' : paused ? '일시정지' : '입력 중'}</td></tr>`).join('')}</tbody></table></div>${m.status === 'tie' ? `<div class="pc-tie"><h4>동점 · 홍 ${fixed(m.result.red, 3)} / 청 ${fixed(m.result.blue, 3)}</h4><p>재시연 등 현장 기준으로 판정 후 승자를 선택해 주세요.</p>${button('resolve', '홍 승리 확정', 'data-winner="red"')}${button('resolve', '청 승리 확정', 'data-winner="blue"')}</div>` : button('finalize', '채점 종료 · 평균 계산 · 경기 확정', `class="pc-primary" ${paused || submitted !== state.judgeCount ? 'disabled' : ''}`)} ${pauseControl} ${button('reset', '현재 경기 재채점', 'class="pc-danger"')}<p class="pc-muted">일시정지는 점수를 유지합니다. 재채점은 모든 심판의 감점·연출성·제출을 초기화하고 채점을 재개합니다. 확정 후 이전 경기는 수정하지 않습니다.</p></section>`;
    }
    function judgeScreen(practiceMatch, solo = false) {
      const m = practiceMatch || state.active;
      if (!m) return `<section class="pc-panel"><h3>${esc(state.title)}</h3><p>${state.complete ? '대회가 끝났어요. 수고하셨습니다.' : '사범님이 경기를 시작하면 채점 화면이 열려요.'}</p><p>${state.mode === 'parallel' ? '코트' : '심판'} ${state.slot} 연결됨 · 이름 입력 없이 참가${state.mode === 'parallel' ? ' · 이번 묶음에 배정된 경기가 없으면 연결을 유지하고 기다리세요.' : ''}</p></section>`;
      const s = m.score, locked = s.submitted || m.status !== 'active';
      return `<section class="pc-panel"><h3>${esc(state.title)} · ${state.mode === 'parallel' ? `코트 ${state.slot} · ` : ''}${m.round}라운드</h3><p role="status">${m.status === 'paused' ? '채점 일시정지 중 · 입력한 점수와 제출은 유지됩니다. 사범님이 재개할 때까지 기다려 주세요.' : locked ? '제출 완료 · 점수 잠금. 사범님 판정을 기다려 주세요.' : solo ? '한 사람의 정확성과 연출성을 입력한 뒤 연습 점수를 제출하세요.' : '홍·청을 각각 채점하고 연출성을 모두 입력한 뒤 제출하세요.'}</p><div class="pc-scorecards ${solo ? 'pc-solo-scorecards' : ''}">${(solo ? ['red'] : ['red', 'blue']).map(side => `<article class="pc-scorecard pc-${side}"><h4>${side === 'red' ? '홍' : '청'} · ${esc(m[side + 'Name'])}</h4><div class="pc-accuracy"><span>정확성</span><strong>${fixed(s[side].accuracy)}</strong><small>감점 ${s[side].deductions.length}회 · 최저 0점</small></div><div class="pc-deductions">${button('deduct', '−0.1', `data-side="${side}" data-amount="1" ${locked ? 'disabled' : ''}`)}${button('deduct', '−0.3', `data-side="${side}" data-amount="3" ${locked ? 'disabled' : ''}`)}</div>${button('undo', '마지막 감점 취소', `data-side="${side}" ${locked || !s[side].deductions.length ? 'disabled' : ''}`)}<label>연출성 · 0~6점<input type="number" inputmode="decimal" min="0" max="6" step="0.1" data-side="${side}" data-field="${side}-presentation" value="${s[side].presentation === null ? '' : fixed(s[side].presentation)}" placeholder="0.0 ~ 6.0" ${locked ? 'disabled' : ''}></label><p class="pc-total">총점 <strong>${fixed(s[side].total)}</strong> / 10</p></article>`).join('')}</div>${button('submit', s.submitted ? '제출 완료 · 잠금' : solo ? '연습 점수 제출' : '홍·청 점수 제출', `class="pc-primary pc-submit" ${locked || s.red.presentation === null || (!solo && s.blue.presentation === null) ? 'disabled' : ''}`)}</section>`;
    }
    function schedule() { clearTimeout(pollTimer); if (!dead && credentials?.id && !failure) pollTimer = setTimeout(refresh, document.visibilityState === 'hidden' ? 5000 : 2000); }
    async function refresh() {
      if (dead || !credentials?.id) return;
      if (busy || readPending) { schedule(); return; }
      readPending = true;
      const gen = generation;
      try {
        const value = await request(); if (dead || gen !== generation || busy) return;
        const old = judge ? JSON.stringify({ active: state?.active, complete: state?.complete, stage: state?.stage }) : state?.version + ':' + JSON.stringify(state?.judges);
        const next = judge ? JSON.stringify({ active: value.active, complete: value.complete, stage: value.stage }) : value.version + ':' + JSON.stringify(value.judges);
        const wasFailure = failure || !!notice; failure = false; notice = '';
        merge(value); if (old !== next || wasFailure || !host.querySelector('.pc-panel')) render();
      } catch (error) { if (!dead && gen === generation) { notice = error.status ? error.message : '연결이 끊겼어요. 자동으로 다시 확인합니다.'; failure = [403, 404].includes(error.status); render(); if (failure) { if (!judge) { credentials = null; state = null; save(); render(); } } } }
      finally { readPending = false; if (!dead && gen === generation) schedule(); }
    }
    function enqueue(work) {
      queue = queue.then(async () => {
        if (dead) return;
        busy = true; generation++; controller?.abort(); clearTimeout(pollTimer);
        host.querySelectorAll('button:not([data-action="wake"])').forEach(b => b.disabled = true);
        try { await work(); if (!dead) { failure = false; notice = ''; } }
        catch (error) { if (!dead) { notice = error.status ? error.message : '연결에 실패했어요. 최신 화면을 확인한 뒤 다시 입력해 주세요.'; failure = [403, 404].includes(error.status); } }
        finally { busy = false; if (!dead) { render(); schedule(); } }
      });
      return queue;
    }
    async function action(actionName, extra = {}) {
      const m = activeMatch();
      const data = { ...extra };
      if (m) { data.matchId = m.id; data.epoch = m.epoch; if (judge || state?.mode === 'solo') data.revision = judge ? m.score.revision : m.scores[0].revision; }
      if (extra.matchId) data.matchId = extra.matchId;
      if (extra.epoch !== undefined) data.epoch = extra.epoch;
      if (state?.stage) data.stageEpoch = state.stage.epoch;
      const value = await request(actionName, data); if (!dead) merge(value);
    }
    function preparation() {
      return new Promise(resolve => {
        finishCue = resolve;
        const finish = () => { cancelCue = null; finishCue = null; resolve(); };
        if (typeof window.clockAudio?.prepare === 'function') {
          cancelCue = window.clockAudio.prepare(null, { gapMs: 1000, onPhase(phase) { const el = host.querySelector('.pc-notice'); if (el) el.textContent = phase === 'ready' ? '준비 음성 · 품새 시작 준비 중' : phase === 'start' ? '시작 음성 · 채점 화면을 여는 중' : '잠시 준비하세요.'; }, onStart: finish });
        } else { window.clockAudio?.start?.(null); finish(); }
      });
    }
    function click(event) {
      const b = event.target.closest('button[data-action]'); if (!b || !host.contains(b) || b.disabled) return;
      const a = b.dataset.action;
      if (a === 'wake') { ensureWake(); return; }
      if (a === 'qr') { showQr = !showQr; render(); return; }
      if (['reset', 'close', 'rotate', 'resolve'].includes(a) && !window.confirm({ reset: '현재 경기의 모든 심판 점수를 지우고 재채점할까요?', close: '대회를 종료하고 모든 기록과 QR 권한을 삭제할까요?', rotate: '이 심판 QR을 재발급할까요? 기존 링크는 즉시 사용할 수 없어요. 점수는 유지됩니다.', resolve: `${b.dataset.winner === 'red' ? '홍' : '청'} 선수를 승자로 확정할까요? 이후 수정할 수 없어요.` }[a])) return;
      // Bind judge edits to the match visible when tapped, never a later match.
      const shown = activeMatch(), identity = shown ? { id: shown.id, epoch: shown.epoch } : null;
      enqueue(async () => {
        if (judge && (!activeMatch() || activeMatch().id !== identity?.id || activeMatch().epoch !== identity?.epoch)) throw new Error('경기가 바뀌었어요. 화면을 확인해 주세요.');
        if (a === 'deduct') await action('score', { operation: 'deduct', side: b.dataset.side, amount: Number(b.dataset.amount) });
        else if (a === 'undo') await action('score', { operation: 'undo', side: b.dataset.side });
        else {
          if (['start','startstage'].includes(a)) await preparation();
          if (dead) return;
          await action(a, { ...(b.dataset.match ? { matchId: b.dataset.match, ...(b.dataset.epoch ? { epoch: Number(b.dataset.epoch) } : {}) } : {}), ...(a === 'rotate' ? { slot: Number(b.dataset.slot) } : {}), ...(a === 'resolve' ? { winner: b.dataset.winner } : {}) });
          if (['endstage','finalize','pause','pausestage','close'].includes(a)) window.clockAudio?.stop?.();
        }
      });
    }
    function change(event) {
      const input = event.target;
      if (!judge && input.matches('[name=mode]')) { const select = host.querySelector('[name=judges]'); if (select) select.disabled = input.value !== 'standard'; return; } if ((!judge && state?.mode !== 'solo') || !input.matches('[data-field]') || input.disabled) return;
      const value = Number(input.value), side = input.dataset.side, shown = activeMatch();
      if (!input.value.trim() || !input.checkValidity()) { notice = '연출성은 0~6점, 0.1점 단위로 입력해 주세요.'; const n = host.querySelector('.pc-notice'); if (n) n.textContent = notice; return; }
      const identity = { id: shown.id, epoch: shown.epoch };
      enqueue(async () => {
        if (!activeMatch() || activeMatch().id !== identity.id || activeMatch().epoch !== identity.epoch) throw new Error('경기가 바뀌었어요. 화면을 확인해 주세요.');
        await action('score', { operation: 'presentation', side, value });
      });
    }
    function submit(event) {
      if (!event.target.matches('[data-pc-create]')) return; event.preventDefault(); if (busy) return;
      const data = new FormData(event.target), names = String(data.get('names')).split(/\r?\n/).map(n => n.trim()).filter(Boolean);
      const mode = String(data.get('mode') || 'standard');
      if (names.length < (mode === 'solo' ? 1 : 2) || names.length > (mode === 'solo' ? 1 : 32)) { notice = mode === 'solo' ? '1인 연습은 별칭 한 줄만 입력하세요.' : '예시 이름 2~32개를 한 줄에 하나씩 입력해 주세요.'; host.querySelector('.pc-notice').textContent = notice; return; }
      enqueue(async () => { const value = await request('', { title: String(data.get('title')), names, mode, judgeCount: mode === 'standard' ? Number(data.get('judges')) : 1, shuffle: data.get('shuffle') === 'on' }); if (!dead) merge(value); });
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
    function visibility() { if (document.visibilityState === 'visible') { ensureWake(); if (!busy) refresh(); } else { const lock = wake; wake = null; lock?.release().catch(() => {}); } }
    function destroy() {
      if (dead) return; dead = true; cancelCue?.(); finishCue?.(); cancelCue = null; finishCue = null; generation++; clearTimeout(pollTimer); controller?.abort();
      host.removeEventListener('click', click); host.removeEventListener('change', change); host.removeEventListener('submit', submit); document.removeEventListener('visibilitychange', visibility);
      const lock = wake; wake = null; lock?.release().catch(() => {}); observer?.disconnect(); host.classList.remove('pc'); if (host.__poomsaeContest === api) delete host.__poomsaeContest;
    }
    const observer = typeof MutationObserver === 'function' ? new MutationObserver(() => { if (!host.isConnected) destroy(); }) : null;
    const api = { destroy, refresh, ready: null }; host.__poomsaeContest = api;
    host.addEventListener('click', click); host.addEventListener('change', change); host.addEventListener('submit', submit); document.addEventListener('visibilitychange', visibility);
    observer?.observe(document.body, { childList: true, subtree: true });
    if (judge && (!credentials.id || !credentials.token || !Number.isInteger(credentials.slot) || credentials.slot < 1 || credentials.slot > 10)) { failure = true; notice = '심판 연결 정보가 없어요. 사범님 화면의 전용 QR을 다시 스캔해 주세요.'; }
    render(); ensureWake(); api.ready = credentials?.id && !failure ? refresh() : Promise.resolve();
    return api;
  }
  window.PoomsaeContest = { mount, mountJudge };
})();
