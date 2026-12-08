const powers=[['🛡️','무적 방패','공을 한 번 막아낼 수 있어요!'],['⚡','번개 스텝','빠르게 두 걸음 이동해요!'],['🌀','빙글 회피','제자리에서 돌아 공을 피해요!'],['💚','친구 부활','아웃된 친구 한 명이 다시 들어와요!'],['🧲','공 끌어오기','가까운 공을 팀 쪽으로 가져와요!'],['⭐','슈퍼 점프','폴짝 뛰어 공을 피해요!'],['🤝','패스 찬스','팀 친구에게 공을 패스해요!'],['👀','예측 방어','공이 오는 방향을 외쳐 알려줘요!']];
const state={
  view:'home',
  timer:{left:300,total:300,running:false,mode:'운동',handle:null},
  scores:[0,0],power:0,session:'',events:null,people:{},
  joinCode:'',joined:false,hits:0,best:0,lastPower:0,measured:false,lastHit:0,baseline:0,shakeWindow:[],name:'',scoresPosted:0,
  kickCfg:{threshold:16,cooldown:550,powerScale:1.0,locked:false},
  kickBoard:{teamCount:6,duration:30,left:30,running:false,handle:null,showQr:false,showRank:false,baseHits:{}}
};
const main=document.querySelector('#main'), joinScreen=document.querySelector('#joinScreen');let returnView='home';

/* ===== 갤럭시 탭 S7+ 화면 비율 맞춤 (화요일 제외 · 하단 독 여유) ===== */
function isTuesdayActive(){
  const shell=document.querySelector('#app');
  const stage=shell?.dataset?.stage;
  if(state.view==='week'&&stage==='2') return true;
  const activeTab=Array.from(document.querySelectorAll('button,[role="tab"],.tab,.day-tab')).find(el=>{
    const t=(el.textContent||'').trim();
    const cls=String(el.className||'');
    const aria=el.getAttribute('aria-selected')||el.getAttribute('aria-pressed')||'';
    return t==='화요일'&&(aria==='true'||/active|selected|current|is-active/i.test(cls));
  });
  return !!activeTab;
}

function applyS7PlusFit(){
  if(!document.getElementById('s7plus-fit-style')){
    const st=document.createElement('style');
    st.id='s7plus-fit-style';
    st.textContent=`
      @media (min-width: 900px) {
        body.s7plus-fit:not(.tuesday-raw) {
          height: 100dvh !important;
          overflow: hidden !important;
          overscroll-behavior: none !important;
        }
        body.s7plus-fit:not(.tuesday-raw) #app,
        body.s7plus-fit:not(.tuesday-raw) .app-shell {
          height: 100dvh !important;
          max-height: 100dvh !important;
          display: flex !important;
          flex-direction: column !important;
          overflow: hidden !important;
          padding-bottom: 72px !important;
          box-sizing: border-box !important;
        }
        body.s7plus-fit:not(.tuesday-raw) header,
        body.s7plus-fit:not(.tuesday-raw) .topbar,
        body.s7plus-fit:not(.tuesday-raw) .app-header {
          flex-shrink: 0 !important;
          padding-top: 6px !important;
          padding-bottom: 6px !important;
        }
        body.s7plus-fit:not(.tuesday-raw) #main {
          flex: 1 1 auto !important;
          min-height: 0 !important;
          overflow-y: auto !important;
          overflow-x: hidden !important;
          padding-top: 4px !important;
          padding-bottom: 18px !important;
          box-sizing: border-box !important;
          zoom: 0.78;
        }
        body.s7plus-fit:not(.tuesday-raw) .activity-view {
          padding-top: 2px !important;
          padding-bottom: 14px !important;
        }
        body.s7plus-fit:not(.tuesday-raw) .activity-view .back-link {
          margin-bottom: 6px !important;
        }
        body.s7plus-fit:not(.tuesday-raw) .activity-title {
          font-size: 22px !important;
          margin: 0 0 4px !important;
        }
        body.s7plus-fit:not(.tuesday-raw) .activity-intro {
          font-size: 13px !important;
          margin: 0 0 8px !important;
        }
        body.s7plus-fit:not(.tuesday-raw) .view-panel {
          padding: 12px 16px !important;
        }
      }
    `;
    document.head.appendChild(st);
  }
  document.body.classList.add('s7plus-fit');
  document.body.classList.toggle('tuesday-raw',isTuesdayActive());
}

/* ===== 월·수·목·금 요일 설명 배너(STAGE 01~05 · CLASS PROGRAM) 숨김 ===== */
function hideDayBanners(){
  if(state.view!=='week'||isTuesdayActive()) return;
  const root=document.querySelector('#main');
  if(!root) return;
  const nodes=Array.from(root.querySelectorAll('*'));
  for(const el of nodes){
    if(el.children.length>0) continue;
    const t=(el.textContent||'').trim();
    if(/STAGE\s*0[1-5]\s*·\s*CLASS PROGRAM/i.test(t)){
      let box=el;
      while(box.parentElement&&box.parentElement!==root){
        const pTxt=(box.parentElement.textContent||'').trim();
        if(pTxt.length>180) break;
        box=box.parentElement;
      }
      box.style.display='none';
    }
  }
}

// Shared audio gate; the silent fallback matches the final bundled ready/start clips.
window.prepareClassClock=function(initialSecs,{onPhase=()=>{},onStart=()=>{}}={}){
  let active=true,timeout=null,nativeCancel=null;
  const phase=value=>{if(active)onPhase(value)};
  const start=()=>{if(!active)return;active=false;clearTimeout(timeout);onStart()};
  if(typeof window.clockAudio?.prepare==='function'){
    nativeCancel=window.clockAudio.prepare(initialSecs,{onPhase:phase,onStart:start});
  }else{
    phase('ready');timeout=setTimeout(()=>{phase('gap');timeout=setTimeout(()=>{phase('start');timeout=setTimeout(start,1010)},1000)},1020);
  }
  return ()=>{if(!active)return;active=false;clearTimeout(timeout);nativeCancel?.()};
};
function clockPreparationLabel(phase){return phase==='start'||phase==='시작!'?'시작!':phase==='gap'||phase==='wait'||phase==='waiting'||phase==='잠시만요…'?'잠시만요…':'준비…'}
function cancelClockPreparation(clock){
  clock.preparationToken=(clock.preparationToken||0)+1;clock.preparing=false;clock.phase='';
  const cancel=clock.cancelPreparation;clock.cancelPreparation=null;cancel?.();
}
function paintClockButton(button,clock,idle,running='일시정지'){
  if(!button)return;button.textContent=clock.preparing?`${clock.phase||'준비…'} · 취소`:clock.running||clock.on?running:idle;
  button.classList.toggle('clock-preparing',!!clock.preparing);
}
function beginClockMeasurement(clock,initialSecs,{isCurrent,paint,onStart}){
  cancelClockPreparation(clock);
  if(!isCurrent())return;
  if(clock.hasStarted){window.clockAudio?.resume?.(initialSecs);onStart();paint();return}
  clock.remainingMs=null;
  const token=clock.preparationToken;clock.preparing=true;clock.phase='준비…';paint();
  const current=()=>token===clock.preparationToken&&clock.preparing;
  const valid=()=>{if(!current())return false;if(isCurrent())return true;cancelClockPreparation(clock);window.clockAudio?.stop?.();return false};
  const cancel=window.prepareClassClock(initialSecs,{
    onPhase:phase=>{if(!valid())return;clock.phase=clockPreparationLabel(phase);paint()},
    onStart:()=>{if(!valid())return;clock.preparing=false;clock.phase='';clock.cancelPreparation=null;clock.hasStarted=true;onStart();paint()}
  });
  if(current())clock.cancelPreparation=cancel;
}
const $=s=>document.querySelector(s); const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2500)}
async function api(path,body){const r=await fetch(path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});if(!r.ok)throw Error('서버 연결에 실패했어요.');return r.json()}
const homeMarkup = main.innerHTML;
let connectionLabel = '연결 중';
const stageDays = ['월요일','화요일','수요일','목요일','금요일'];
const todayDay = stageDays[new Date().getDay()-1] || '';

async function boot(){
  if(location.pathname==='/join'){
    joinScreen.classList.remove('hidden'); document.querySelector('.app-shell').classList.add('hidden');
    state.joinCode=(new URLSearchParams(location.search).get('code')||'').toUpperCase(); drawJoin(); return;
  }
  applyS7PlusFit();
  bind(); decorateHome();
  try {
    const x=await api('/api/session',{}); state.session=x.code; connectionLabel=x.code; connectEvents();
    if(state.view==='kick') drawKick();
  } catch { connectionLabel='오프라인'; toast('휴대폰 연결을 준비하지 못했어요. 요일별 수업은 그대로 사용할 수 있어요.'); }
  const chip=$('#sessionCode'); if(chip) chip.textContent=connectionLabel;
}
function bind(){
  document.querySelector('#app').addEventListener('click',event=>{
    const el=event.target.closest('[data-open-day],[data-go]'); if(!el) return;
    event.preventDefault();
    if(el.dataset.openDay){
      if(!stageDays.includes(el.dataset.openDay)) return;
      chosenDay=el.dataset.openDay; returnView='home'; showView('week');
    } else {returnView='home';showView(el.dataset.go);}
  });
  const full=$('#fullscreenBtn');
  full.addEventListener('click',async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen()}catch{toast('이 브라우저에서는 전체 화면을 사용할 수 없어요.')}});
  document.addEventListener('fullscreenchange',()=>{const on=!!document.fullscreenElement; const label=on?'전체 화면 종료':'전체 화면';full.setAttribute('aria-pressed',String(on));full.setAttribute('aria-label',label);full.title=label;full.querySelector('span').textContent=label});
}
function connectEvents(){state.events=new EventSource(`/api/session/${state.session}/events`);state.events.onmessage=e=>{try{const d=JSON.parse(e.data);if(d.type==='snapshot'){state.people=d.people||{};if(state.view==='kick')drawKick()}if(d.type==='join'){state.people[d.person.id]=d.person;if(state.view==='kick')drawKick()}if(d.type==='kick'){state.people[d.person.id]=d.person;if(state.view==='kick')drawKick()}}catch{}}}
function showView(view){
  if(!['home','week','timer','toolbox','drill','dodge','kick'].includes(view)) view='home';
  if(state.view==='drill') window.MondayStudio.close();
  if(state.view==='week')window.MondayLab?.close();
  if(state.view==='dodge'&&typeof leaveDodgeScreen==='function')leaveDodgeScreen();
  if(state.view==='kick') stopKickBoardTimer();
  if(state.view!==view){
    if(typeof pauseClocksForNavigation==='function') pauseClocksForNavigation();
    if(state.view==='toolbox'&&typeof stopClassToolSessions==='function')stopClassToolSessions();
  }
  state.view=view; const shell=document.querySelector('#app');shell.dataset.screen=view;
  if(view==='week'||returnView==='week')shell.dataset.stage=String(stageDays.indexOf(chosenDay)+1);else delete shell.dataset.stage;
  applyS7PlusFit();
  if(main) main.scrollTop=0;
  window.scrollTo(0,0);
  if(view==='home'){returnView='home';renderHome();return}
  if(view==='week'){renderWeek();hideDayBanners();applyS7PlusFit();return}
  const fromDay=returnView==='week';
  main.innerHTML=`<div class="activity-view"><button class="back-link" data-back>← ${fromDay?chosenDay+' 수업':'수업 홈'}으로</button><div id="activityRoot"></div></div>`;
  main.querySelector('[data-back]').onclick=()=>{const destination=returnView;returnView='home';showView(destination)};
  ({timer:drawTimer,drill:drawDrill,dodge:drawDodge,kick:drawKick,toolbox:renderClassTools})[view]();
}
function decorateHome(){
  const current=main.querySelector(`[data-open-day="${todayDay}"]`);
  if(current){current.classList.add('is-today');current.querySelector('.stage-state').textContent='오늘';}
  const code=$('#sessionCode');if(code)code.textContent=connectionLabel;
}
function renderHome(){main.innerHTML=homeMarkup;decorateHome()}
function drawTimer(){
  const r=$('#activityRoot');if(!r)return;
  if(state.timer.preparing)stopTimer();
  const elapsed=Math.max(0,state.timer.total-state.timer.left),progress=Math.min(100,elapsed/Math.max(1,state.timer.total)*100);
  r.innerHTML=`<h1 class="activity-title">수업 타이머</h1><p class="activity-intro">운동과 휴식 시간을 맞추고 다 같이 시작해요.</p><div class="view-panel"><div class="timer-screen"><div class="mode-toggle"><button data-mode="운동" class="${state.timer.mode==='운동'?'selected':''}">운동 시간</button><button data-mode="휴식" class="${state.timer.mode==='휴식'?'selected':''}">휴식 시간</button></div><div class="timer-mode">${state.timer.mode==='운동'?'힘차게 움직여요!':'물 한 모금, 숨 고르기'}</div><div class="timer-value" id="timerValue">${fmt(state.timer.left)}</div><div class="timer-progress" id="timerProgressTrack" role="progressbar" aria-label="경과 시간" aria-valuemin="0" aria-valuemax="${state.timer.total}" aria-valuenow="${elapsed}"><span id="timerProgress" style="width:${progress}%"></span></div><div class="timer-progress-caption"><span id="timerElapsed">경과 ${fmt(elapsed)}</span><span>전체 ${fmt(state.timer.total)}</span></div><div class="timer-controls"><button data-action="minus">− 30초</button><button class="primary" data-action="toggle">${state.timer.running?'일시정지':state.timer.left<=0?'다시 시작':state.timer.left<state.timer.total?'계속하기':'시작하기'}</button><button data-action="reset">다시 설정</button><button data-action="plus">+ 30초</button></div><div class="timer-presets">${[10,30,60,120,180,300].map(s=>`<button data-preset="${s}" class="${state.timer.total===s?'selected':''}">${s<60?s+'초':s/60+'분'}</button>`).join('')}</div></div><p class="helper-note">상단 소리를 켜면 준비·시작, 30초·20초 남은 시간과 마지막 10초부터 1초까지의 카운트를 목소리로 안내해요.</p></div>`;
  r.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{state.timer.mode=b.dataset.mode;drawTimer()});
  state.timer.node=r.querySelector('#timerValue');
  r.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{stopTimer();state.timer.hasStarted=false;state.timer.total=state.timer.left=+b.dataset.preset;drawTimer()});
  r.querySelector('[data-action="toggle"]').onclick=toggleTimer;
  r.querySelector('[data-action="reset"]').onclick=()=>{stopTimer();state.timer.hasStarted=false;state.timer.left=state.timer.total;drawTimer()};
  r.querySelector('[data-action="plus"]').onclick=()=>{state.timer.remainingMs=null;state.timer.left+=30;state.timer.total+=30;if(state.timer.running){state.timer.deadline=Date.now()+state.timer.left*1000;window.clockAudio?.tick(state.timer.left)}drawTimer()};
  r.querySelector('[data-action="minus"]').onclick=()=>{state.timer.remainingMs=null;state.timer.left=Math.max(5,state.timer.left-30);state.timer.total=state.timer.left;if(state.timer.running){state.timer.deadline=Date.now()+state.timer.left*1000;window.clockAudio?.tick(state.timer.left)}drawTimer()};
}
function fmt(n){n=Math.max(0,Math.floor(Number(n)||0));return `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`}
function stopTimer(quiet=false){cancelClockPreparation(state.timer);if(state.timer.running&&state.timer.deadline){state.timer.remainingMs=Math.max(0,state.timer.deadline-Date.now());state.timer.left=Math.ceil(state.timer.remainingMs/1000)}clearInterval(state.timer.handle);state.timer.handle=null;state.timer.running=false;state.timer.deadline=0;if(!quiet)window.clockAudio?.stop()}
function toggleTimer(){
  const timer=state.timer;
  if(timer.running||timer.preparing){stopTimer();drawTimer();return}
  if(timer.left<=0){timer.left=timer.total;timer.hasStarted=false;drawTimer()}
  const node=$('#timerValue'),button=$('[data-action="toggle"]');
  const paint=()=>paintClockButton(button,timer,timer.hasStarted?'계속하기':'시작하기');
  beginClockMeasurement(timer,timer.left,{
    isCurrent:()=>state.view==='timer'&&node?.isConnected&&$('#timerValue')===node&&$('[data-action="toggle"]')===button,
    paint,onStart:()=>{
      clearInterval(timer.handle);timer.running=true;timer.deadline=Date.now()+(timer.remainingMs??timer.left*1000);node.textContent=fmt(timer.left);
      timer.handle=setInterval(()=>{
        const v=$('#timerValue');if(state.view!=='timer'||!v||v!==timer.node){stopTimer();return}
        const left=Math.max(0,Math.ceil((timer.deadline-Date.now())/1000));if(left===timer.left)return;
        timer.left=left;v.textContent=fmt(left);window.clockAudio?.tick(left);
        const elapsed=Math.max(0,timer.total-left),bar=$('#timerProgress'),track=$('#timerProgressTrack'),label=$('#timerElapsed');
        if(bar)bar.style.width=`${Math.min(100,elapsed/Math.max(1,timer.total)*100)}%`;if(track)track.setAttribute('aria-valuenow',String(elapsed));if(label)label.textContent=`경과 ${fmt(elapsed)}`;
        if(left<=0){stopTimer(true);timer.hasStarted=false;bell();drawTimer();toast('짝짝! 시간이 끝났어요.')}
      },100);
    }
  });
}
function bell(message='시간 종료!'){window.clockAudio?.end(message)}
function pauseClocksForNavigation(quiet=false){stopTimer(true);stopKickBoardTimer();window.pauseDodgeClock?.(true);window.pauseDayClocks?.(true);window.MondayLab?.close();if(typeof stopClassToolSessions==='function')stopClassToolSessions();if(!quiet)window.clockAudio?.stop()}
window.pauseClocksForNavigation=pauseClocksForNavigation;
// Detached clocks must not keep queued announcements alive outside normal navigation.
if(typeof MutationObserver!=='undefined')new MutationObserver(()=>{
  if((state.timer.running||state.timer.preparing)&&(state.view!=='timer'||!state.timer.node?.isConnected||$('#timerValue')!==state.timer.node))stopTimer();
  window.cleanupDodgeClock?.();window.cleanupDayClocks?.();window.cleanupClassClocks?.();
  if(state.view==='week') hideDayBanners();
  applyS7PlusFit();
}).observe(main,{childList:true,subtree:true});
window.addEventListener('beforeunload',()=>pauseClocksForNavigation());
function drawDrill(){window.MondayStudio.mount($('#activityRoot'))}
function drawDodge(){const r=$('#activityRoot'),p=powers[state.power%powers.length];r.innerHTML=`<h1 class="activity-title">피구 한판</h1><p class="activity-intro">우리 팀 친구들과 점수를 모으고 특별한 능력도 뽑아봐요.</p><div class="view-panel"><div class="scoreboard">${['파랑 팀','초록 팀'].map((t,i)=>`<div class="team-card"><div class="team-name">${t}</div><div class="team-score" id="score${i}">${state.scores[i]}</div><div class="score-actions"><button data-score="${i}" data-delta="-1" aria-label="점수 빼기">−</button><button class="add" data-score="${i}" data-delta="1" aria-label="점수 더하기">+</button></div><div class="team-caption">힘을 모아봐요!</div></div>`).join('')}</div><button class="score-reset" id="resetScore">점수 처음으로</button><div class="powerup"><div class="powerup-icon">${p[0]}</div><div><h3>${p[1]}</h3><p>${p[2]}</p></div><button class="power-button" id="newPower">능력 뽑기 ✦</button></div><p class="helper-note">사범님이 정한 안전 규칙을 먼저 확인하고 놀이를 시작해요.</p></div>`;r.querySelectorAll('[data-score]').forEach(b=>b.onclick=()=>{const i=+b.dataset.score;state.scores[i]=Math.max(0,state.scores[i]+ +b.dataset.delta);$('#score'+i).textContent=state.scores[i]});$('#resetScore').onclick=()=>{state.scores=[0,0];drawDodge()};$('#newPower').onclick=()=>{let n;do{n=Math.floor(Math.random()*powers.length)}while(n===state.power&&powers.length>1);state.power=n;drawDodge()}}

/* ===== 발차기 챌린지 (갤럭시 탭 S7+ 하단 독 여유 포함 한 화면 맞춤) ===== */
function stopKickBoardTimer(){
  clearInterval(state.kickBoard.handle);
  state.kickBoard.handle=null;
  state.kickBoard.running=false;
}
function getRoundHits(p){
  const base=state.kickBoard.baseHits[p.id]||0;
  return Math.max(0,(p.hits||0)-base);
}
function snapshotKickBase(){
  const base={};
  Object.values(state.people).forEach(p=>{base[p.id]=p.hits||0;});
  state.kickBoard.baseHits=base;
}
function startKickBoardTimer(){
  const kb=state.kickBoard;
  if(kb.running){stopKickBoardTimer();drawKick();return;}
  if(kb.left<=0||kb.left===kb.duration){
    kb.left=kb.duration;
    kb.showRank=false;
    snapshotKickBase();
  }
  kb.running=true;
  const endAt=Date.now()+kb.left*1000;
  drawKick();
  kb.handle=setInterval(()=>{
    const left=Math.max(0,Math.ceil((endAt-Date.now())/1000));
    if(left!==kb.left){
      kb.left=left;
      window.clockAudio?.tick?.(left);
      if(left<=0){
        stopKickBoardTimer();
        kb.showRank=true;
        bell('발차기 챌린지 종료!');
      }
      if(state.view==='kick') drawKick();
    }
  },120);
}
function drawKick(){
  if(!$('#activityRoot')){if(state.view==='home')return;showView('kick');return;}
  const r=$('#activityRoot'), kb=state.kickBoard;
  const baseUrl=location.origin+'/join?code='+encodeURIComponent(state.session);
  const joinedList=Object.values(state.people).slice(0,20);
  const teamCount=Math.max(1,Math.min(20,kb.teamCount));
  const cols=teamCount<=2?2:teamCount<=4?2:teamCount<=6?3:teamCount<=12?4:5;
  const rows=Math.ceil(teamCount/cols);
  const compact=rows>=4;
  const numSize=rows===1?'clamp(42px,6vw,74px)':rows===2?'clamp(34px,4.5vw,56px)':rows===3?'clamp(26px,3.4vw,42px)':'clamp(20px,2.5vw,30px)';
  const nameSize=compact?'12px':'16px';
  const padCard=compact?'5px 8px':'8px 12px';

  const cardsHtml=Array.from({length:teamCount},(_,i)=>{
    const p=joinedList[i];
    const hits=p?getRoundHits(p):0;
    const power=p?(p.best||0):0;
    const pPct=Math.min(100,Math.max(0,power));
    return `
      <div style="background:${p?'linear-gradient(160deg,#1e1b36,#141226)':'rgba(255,255,255,0.03)'};border:2px solid ${p?'rgba(167,139,250,0.45)':'rgba(255,255,255,0.08)'};border-radius:12px;padding:${padCard};display:flex;flex-direction:column;justify-content:space-between;min-height:0;overflow:hidden;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
          <span style="font-size:${nameSize};font-weight:800;color:${p?'#fff':'rgba(255,255,255,0.35)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${p?esc(p.name||`${i+1}팀`):`${i+1}팀 대기`}
          </span>
          <span style="font-size:10px;padding:2px 6px;border-radius:999px;background:${p?'rgba(52,211,153,0.2)':'rgba(255,255,255,0.06)'};color:${p?'#6ee7b7':'#94a3b8'};font-weight:700;flex-shrink:0;">
            ${p?'연결':'대기'}
          </span>
        </div>
        <div style="text-align:center;line-height:1;">
          <span style="font-size:${numSize};font-weight:900;color:${p?'#fde047':'rgba(255,255,255,0.18)'};letter-spacing:-1px;">${hits}</span>
          <span style="font-size:${compact?'11px':'15px'};font-weight:700;color:#cbd5e1;margin-left:2px;">회</span>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:${compact?'10px':'12px'};font-weight:700;color:#93c5fd;margin-bottom:2px;">
            <span>파워</span><span>${power}점</span>
          </div>
          <div style="height:${compact?'5px':'7px'};border-radius:999px;background:rgba(255,255,255,0.1);overflow:hidden;">
            <div style="height:100%;width:${pPct}%;background:linear-gradient(90deg,#38bdf8,#f472b6,#facc15);transition:width 0.15s;"></div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const ranked=[...joinedList].sort((a,b)=>getRoundHits(b)-getRoundHits(a)||(b.best||0)-(a.best||0));
  const rankModalHtml=kb.showRank?`
    <div style="position:fixed;inset:0;z-index:9999;background:rgba(10,8,20,0.88);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px 16px 76px;">
      <div style="width:100%;max-width:760px;max-height:78dvh;overflow:auto;background:#18152b;border:2px solid rgba(250,204,21,0.5);border-radius:22px;padding:20px;color:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h2 style="margin:0;font-size:24px;color:#fde047;">🏆 최종 순위 발표</h2>
          <button id="closeRankBtn" style="padding:8px 16px;border-radius:10px;border:none;background:#334155;color:#fff;font-weight:700;font-size:14px;cursor:pointer;">닫기</button>
        </div>
        ${ranked.length?ranked.map((p,idx)=>`
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-radius:12px;margin-bottom:8px;background:${idx===0?'rgba(250,204,21,0.18)':idx===1?'rgba(148,163,184,0.18)':idx===2?'rgba(217,119,6,0.18)':'rgba(255,255,255,0.05)'};border:1px solid rgba(255,255,255,0.12);">
            <div style="display:flex;align-items:center;gap:12px;">
              <span style="font-size:20px;font-weight:900;min-width:44px;color:${idx===0?'#fde047':idx===1?'#e2e8f0':idx===2?'#fb923c':'#94a3b8'};">${idx+1}위</span>
              <span style="font-size:19px;font-weight:800;">${esc(p.name||'도전자')}</span>
            </div>
            <div style="text-align:right;">
              <span style="font-size:22px;font-weight:900;color:#fde047;">${getRoundHits(p)}회</span>
              <span style="font-size:14px;font-weight:700;color:#7dd3fc;margin-left:10px;">파워 ${p.best||0}점</span>
            </div>
          </div>
        `).join(''):'<div style="padding:20px;text-align:center;color:#94a3b8;">참가한 팀이 아직 없습니다.</div>'}
      </div>
    </div>
  `:'';

  const qrModalHtml=kb.showQr?`
    <div style="position:fixed;inset:0;z-index:9998;background:rgba(10,8,20,0.82);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:16px 16px 76px;">
      <div style="background:#18162c;border:2px solid rgba(250,204,21,0.45);border-radius:20px;padding:22px;text-align:center;color:#fff;max-width:340px;width:100%;">
        <div style="font-size:19px;font-weight:900;margin-bottom:10px;">휴대폰 QR 참여</div>
        <img alt="QR" src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(baseUrl)}" style="width:175px;height:175px;border-radius:12px;background:#fff;padding:8px;">
        <div style="font-size:14px;color:#cbd5e1;margin:10px 0 14px;">접속 코드: <b style="color:#fde047;font-size:22px;letter-spacing:2px;">${esc(state.session)}</b></div>
        <button id="hideQrBtn" style="width:100%;padding:10px;border-radius:12px;border:none;background:#fde047;color:#111;cursor:pointer;font-weight:900;font-size:15px;">닫기</button>
      </div>
    </div>
  `:'';

  r.innerHTML=`
    <div style="height:calc(100dvh - 185px);display:flex;flex-direction:column;gap:8px;overflow:hidden;">
      <div style="flex-shrink:0;display:flex;flex-wrap:nowrap;align-items:center;justify-content:space-between;gap:8px;padding:6px 12px;border-radius:12px;background:rgba(20,18,36,0.94);border:1px solid rgba(255,255,255,0.14);overflow:hidden;">
        <div style="display:flex;align-items:center;gap:7px;">
          <div style="font-size:26px;font-weight:900;color:${kb.left<=5&&kb.running?'#fb7185':'#fde047'};min-width:84px;text-align:center;background:rgba(0,0,0,0.4);padding:3px 8px;border-radius:9px;">
            ${fmt(kb.left)}
          </div>
          ${[10,20,30,60].map(sec=>`<button data-ksec="${sec}" style="padding:6px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:${kb.duration===sec?'#7c3aed':'#262342'};color:#fff;font-weight:700;font-size:13px;cursor:pointer;">${sec}초</button>`).join('')}
          <button id="kickStartBtn" style="padding:7px 14px;border-radius:9px;border:none;background:${kb.running?'#ef4444':'#22c55e'};color:#fff;font-weight:900;font-size:14px;cursor:pointer;">
            ${kb.running?'일시정지':'▶ 시작'}
          </button>
          <button id="kickResetBtn" style="padding:7px 10px;border-radius:9px;border:1px solid rgba(255,255,255,0.2);background:#262342;color:#fff;font-weight:700;font-size:13px;cursor:pointer;">초기화</button>
          <button id="kickRankBtn" style="padding:7px 11px;border-radius:9px;border:none;background:#f59e0b;color:#111;font-weight:900;font-size:13px;cursor:pointer;">🏆 순위</button>
        </div>

        <div style="display:flex;align-items:center;gap:7px;flex-shrink:0;">
          <select id="kickTeamCountSel" style="padding:6px 8px;border-radius:8px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.22);font-weight:700;font-size:13px;">
            ${Array.from({length:20},(_,i)=>i+1).map(n=>`<option value="${n}" ${n===teamCount?'selected':''}>${n}팀</option>`).join('')}
          </select>
          <button id="toggleQrBtn" style="padding:7px 11px;border-radius:8px;border:1px solid rgba(250,204,21,0.45);background:rgba(250,204,21,0.14);color:#fde047;font-weight:800;font-size:13px;cursor:pointer;">
            QR (${esc(state.session)})
          </button>
        </div>
      </div>

      <div style="flex:1;min-height:0;display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));grid-template-rows:repeat(${rows},minmax(0,1fr));gap:8px;">
        ${cardsHtml}
      </div>
    </div>
    ${qrModalHtml}
    ${rankModalHtml}
  `;

  r.querySelectorAll('[data-ksec]').forEach(b=>b.onclick=()=>{
    stopKickBoardTimer();
    kb.duration=+b.dataset.ksec;
    kb.left=kb.duration;
    kb.showRank=false;
    drawKick();
  });
  $('#kickStartBtn').onclick=startKickBoardTimer;
  $('#kickResetBtn').onclick=()=>{stopKickBoardTimer();kb.left=kb.duration;kb.showRank=false;snapshotKickBase();drawKick();};
  $('#kickRankBtn').onclick=()=>{stopKickBoardTimer();kb.showRank=true;drawKick();};
  $('#kickTeamCountSel').onchange=e=>{kb.teamCount=+e.target.value;drawKick();};
  $('#toggleQrBtn').onclick=()=>{kb.showQr=!kb.showQr;drawKick();};
  const hideQr=$('#hideQrBtn'); if(hideQr) hideQr.onclick=()=>{kb.showQr=false;drawKick();};
  const closeRank=$('#closeRankBtn'); if(closeRank) closeRank.onclick=()=>{kb.showRank=false;drawKick();};
}

/* ===== 휴대폰 참가 화면 (감도/파워/노카운트 + 전체화면 + 밀어서 잠금해제) ===== */
function drawJoin(){
  const good=!!state.joinCode, cfg=state.kickCfg;
  joinScreen.innerHTML=`
    <div class="join-card">
      <div class="join-brand"><span class="brand-mark">도</span><div><strong style="font:18px Jua">도장 플레이룸</strong><small style="display:block;color:#8893a4;font-size:9px;letter-spacing:1px">KICK CHALLENGE</small></div></div>
      <h1>발차기 챌린지 참가!</h1>
      <p>${good?'사범님 화면에 연결했어요. 팀 이름을 입력하고 시작해요.':'참여 코드가 없어요. TV 화면의 QR을 다시 스캔해 주세요.'}</p>
      <label for="nickname">팀 이름 / 별명</label>
      <input id="nickname" maxlength="12" placeholder="예: 1팀 또는 태권용사" autocomplete="nickname">
      <button class="join-primary" id="joinBtn" ${good?'':'disabled'}>참가하기</button>

      <div id="sensorControls" class="${state.joined?'':'hidden'}" style="margin-top:14px;">
        <div class="join-score" style="font-size:20px;margin-bottom:12px;">
          발차기 <b id="myHits">${state.hits}</b>회 · 최고 파워 <b id="myBest">${state.best}</b>점
        </div>

        <div style="text-align:left;background:rgba(255,255,255,0.06);padding:12px;border-radius:12px;margin-bottom:12px;font-size:13px;">
          <div style="margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>감도 (낮을수록 민감)</span><b id="valThreshold">${cfg.threshold}</b></div>
            <input id="rngThreshold" type="range" min="8" max="35" step="1" value="${cfg.threshold}" style="width:100%;">
          </div>
          <div style="margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>파워 배율</span><b id="valPower">${cfg.powerScale.toFixed(1)}x</b></div>
            <input id="rngPower" type="range" min="0.5" max="2.0" step="0.1" value="${cfg.powerScale}" style="width:100%;">
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>노카운트 시간 (흔들림 방지)</span><b id="valCooldown">${(cfg.cooldown/1000).toFixed(2)}초</b></div>
            <input id="rngCooldown" type="range" min="200" max="1500" step="50" value="${cfg.cooldown}" style="width:100%;">
          </div>
        </div>

        <button class="join-primary" id="sensorBtn">센서 측정 시작 (전체화면·잠금)</button>
        <div id="sensorStatus" class="sensor-live" style="margin-top:10px;"><i></i><span>설정 확인 후 측정 시작을 눌러주세요</span></div>
      </div>
    </div>

    <div id="kickLockOverlay" style="display:${cfg.locked?'flex':'none'};position:fixed;inset:0;z-index:99999;background:#0b0a16;color:#fff;flex-direction:column;justify-content:space-between;align-items:center;padding:34px 20px;touch-action:none;user-select:none;">
      <div style="text-align:center;">
        <div style="font-size:14px;color:#6ee7b7;font-weight:700;">● 측정 중 · 화면 잠금됨</div>
        <div style="font-size:28px;font-weight:900;margin-top:6px;">${esc(state.name||'도전자')}</div>
      </div>
      <div style="text-align:center;">
        <div id="lockHits" style="font-size:110px;font-weight:900;line-height:1;color:#fde047;">${state.hits}</div>
        <div style="font-size:20px;color:#cbd5e1;margin-top:8px;">파워 <b id="lockPower" style="color:#38bdf8;">${state.lastPower}</b>점 · 최고 <b id="lockBest" style="color:#f472b6;">${state.best}</b>점</div>
      </div>
      <div style="width:100%;max-width:340px;background:rgba(255,255,255,0.1);padding:14px 16px;border-radius:999px;text-align:center;">
        <div style="font-size:13px;color:#e2e8f0;margin-bottom:8px;font-weight:700;">▶ 오른쪽 끝까지 밀어서 잠금해제</div>
        <input id="unlockSlider" type="range" min="0" max="100" value="0" style="width:100%;height:34px;accent-color:#fde047;">
      </div>
    </div>
  `;

  $('#joinBtn')?.addEventListener('click',join);
  $('#sensorBtn')?.addEventListener('click',startMotion);
  $('#rngThreshold')?.addEventListener('input',e=>{cfg.threshold=+e.target.value;$('#valThreshold').textContent=cfg.threshold;});
  $('#rngPower')?.addEventListener('input',e=>{cfg.powerScale=+e.target.value;$('#valPower').textContent=cfg.powerScale.toFixed(1)+'x';});
  $('#rngCooldown')?.addEventListener('input',e=>{cfg.cooldown=+e.target.value;$('#valCooldown').textContent=(cfg.cooldown/1000).toFixed(2)+'초';});

  const slider=$('#unlockSlider');
  if(slider){
    slider.addEventListener('input',e=>{
      if(+e.target.value>=95){
        cfg.locked=false;
        stopMotion();
        if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});
        drawJoin();
      }
    });
    slider.addEventListener('change',e=>{if(+e.target.value<95) e.target.value=0;});
  }

  if(state.joined){$('#nickname').value=state.name;$('#nickname').disabled=true;}
}
async function join(){const n=$('#nickname').value.trim();if(!n){toast('팀 이름을 입력해 주세요.');return}state.name=n.slice(0,12);try{const x=await api(`/api/session/${state.joinCode}/join`,{name:state.name,id:crypto.randomUUID()});state.personId=x.person.id;state.joined=true;drawJoin();toast('참가했어요! 센서 시작을 눌러주세요.')}catch(e){toast('수업 코드를 확인해 주세요.')}}
function setStatus(s){const el=$('#sensorStatus');if(el)el.innerHTML=`<i></i><span>${esc(s)}</span>`}
async function startMotion(){
  if(!state.joined){toast('먼저 참가하기를 눌러주세요.');return;}
  if(!('DeviceMotionEvent'in window)){setStatus('이 기기에서 움직임 센서를 지원하지 않아요.');return;}
  try{
    if(typeof DeviceMotionEvent.requestPermission==='function'){
      const p=await DeviceMotionEvent.requestPermission();
      if(p!=='granted'){setStatus('권한이 허용되지 않았어요. 브라우저 설정을 확인해 주세요.');return;}
    }
  }catch{setStatus('센서 권한을 요청할 수 없어요. HTTPS 주소로 열어주세요.');return;}
  try{if(!document.fullscreenElement) await document.documentElement.requestFullscreen();}catch{}
  state.measured=true;state.baseline=0;state.shakeWindow=[];state.kickCfg.locked=true;
  window.addEventListener('devicemotion',onMotion);
  drawJoin();
}
function onMotion(e){
  const a=e.acceleration;const g=e.accelerationIncludingGravity;
  if(!a||a.x==null){
    if(!g||g.x==null)return;
    const mag=Math.sqrt(g.x*g.x+g.y*g.y+g.z*g.z);
    state.baseline=state.baseline*.93+mag*.07;
    const dynamic=Math.abs(mag-state.baseline);
    recordPeak(dynamic*9.81);
  }else{
    const mag=Math.sqrt(a.x*a.x+a.y*a.y+a.z*a.z);
    recordPeak(mag);
  }
}
function recordPeak(mag){
  const now=Date.now(), cfg=state.kickCfg;
  if(mag<cfg.threshold||now-state.lastHit<cfg.cooldown) return;
  state.lastHit=now;
  state.hits++;
  const rawScore=Math.round((mag-cfg.threshold+6)*2.2*cfg.powerScale);
  const score=Math.max(1,Math.min(99,rawScore));
  state.lastPower=score;
  state.best=Math.max(state.best,score);
  if($('#myHits')) $('#myHits').textContent=state.hits;
  if($('#myBest')) $('#myBest').textContent=state.best;
  if($('#lockHits')) $('#lockHits').textContent=state.hits;
  if($('#lockPower')) $('#lockPower').textContent=score;
  if($('#lockBest')) $('#lockBest').textContent=state.best;
  api(`/api/session/${state.joinCode}/kick`,{id:state.personId,hits:state.hits,best:state.best}).catch(()=>toast('수업 화면과 연결이 끊겼어요.'));
}
function stopMotion(){window.removeEventListener('devicemotion',onMotion);state.measured=false;}
boot();
