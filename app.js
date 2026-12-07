const powers=[['🛡️','무적 방패','공을 한 번 막아낼 수 있어요!'],['⚡','번개 스텝','빠르게 두 걸음 이동해요!'],['🌀','빙글 회피','제자리에서 돌아 공을 피해요!'],['💚','친구 부활','아웃된 친구 한 명이 다시 들어와요!'],['🧲','공 끌어오기','가까운 공을 팀 쪽으로 가져와요!'],['⭐','슈퍼 점프','폴짝 뛰어 공을 피해요!'],['🤝','패스 찬스','팀 친구에게 공을 패스해요!'],['👀','예측 방어','공이 오는 방향을 외쳐 알려줘요!']];
const state={view:'home',timer:{left:300,total:300,running:false,mode:'운동',handle:null},scores:[0,0],power:0,session:'',events:null,people:{},joinCode:'',joined:false,hits:0,best:0,measured:false,lastHit:0,baseline:0,shakeWindow:[],name:'',scoresPosted:0};
const main=document.querySelector('#main'), joinScreen=document.querySelector('#joinScreen');let returnView='home';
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
  if(state.view!==view){
    if(typeof pauseClocksForNavigation==='function') pauseClocksForNavigation();
    if(state.view==='toolbox'&&typeof stopClassToolSessions==='function')stopClassToolSessions();
  }
  state.view=view; const shell=document.querySelector('#app');shell.dataset.screen=view;
  if(view==='week'||returnView==='week')shell.dataset.stage=String(stageDays.indexOf(chosenDay)+1);else delete shell.dataset.stage;
  window.scrollTo(0,0);
  if(view==='home'){returnView='home';renderHome();return}
  if(view==='week'){renderWeek();return}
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
function pauseClocksForNavigation(quiet=false){stopTimer(true);window.pauseDodgeClock?.(true);window.pauseDayClocks?.(true);window.MondayLab?.close();if(typeof stopClassToolSessions==='function')stopClassToolSessions();if(!quiet)window.clockAudio?.stop()}
window.pauseClocksForNavigation=pauseClocksForNavigation;
// Detached clocks must not keep queued announcements alive outside normal navigation.
if(typeof MutationObserver!=='undefined')new MutationObserver(()=>{
  if((state.timer.running||state.timer.preparing)&&(state.view!=='timer'||!state.timer.node?.isConnected||$('#timerValue')!==state.timer.node))stopTimer();
  window.cleanupDodgeClock?.();window.cleanupDayClocks?.();window.cleanupClassClocks?.();
}).observe(main,{childList:true,subtree:true});
window.addEventListener('beforeunload',()=>pauseClocksForNavigation());
function drawDrill(){window.MondayStudio.mount($('#activityRoot'))}
function drawDodge(){const r=$('#activityRoot'),p=powers[state.power%powers.length];r.innerHTML=`<h1 class="activity-title">피구 한판</h1><p class="activity-intro">우리 팀 친구들과 점수를 모으고 특별한 능력도 뽑아봐요.</p><div class="view-panel"><div class="scoreboard">${['파랑 팀','초록 팀'].map((t,i)=>`<div class="team-card"><div class="team-name">${t}</div><div class="team-score" id="score${i}">${state.scores[i]}</div><div class="score-actions"><button data-score="${i}" data-delta="-1" aria-label="점수 빼기">−</button><button class="add" data-score="${i}" data-delta="1" aria-label="점수 더하기">+</button></div><div class="team-caption">힘을 모아봐요!</div></div>`).join('')}</div><button class="score-reset" id="resetScore">점수 처음으로</button><div class="powerup"><div class="powerup-icon">${p[0]}</div><div><h3>${p[1]}</h3><p>${p[2]}</p></div><button class="power-button" id="newPower">능력 뽑기 ✦</button></div><p class="helper-note">사범님이 정한 안전 규칙을 먼저 확인하고 놀이를 시작해요.</p></div>`;r.querySelectorAll('[data-score]').forEach(b=>b.onclick=()=>{const i=+b.dataset.score;state.scores[i]=Math.max(0,state.scores[i]+ +b.dataset.delta);$('#score'+i).textContent=state.scores[i]});$('#resetScore').onclick=()=>{state.scores=[0,0];drawDodge()};$('#newPower').onclick=()=>{let n;do{n=Math.floor(Math.random()*powers.length)}while(n===state.power&&powers.length>1);state.power=n;drawDodge()}}
function drawKick(){if(!$('#activityRoot')){if(state.view==='home')return;showView('kick');return}const r=$('#activityRoot'),base=location.origin+'/join?code='+encodeURIComponent(state.session);r.innerHTML=`<h1 class="activity-title">발차기 챌린지</h1><p class="activity-intro">휴대폰을 안전하게 고정하고, 친구들과 함께 도전해요.</p><div class="view-panel"><div class="kick-layout"><div class="qr-box"><h3>휴대폰으로 참여하기</h3><p>QR을 스캔하고 별명을 입력한 뒤<br>휴대폰에서 센서 시작을 눌러주세요.</p><div class="qr-image"><img alt="휴대폰 참여 QR 코드" src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(base)}"></div><div class="join-code">직접 접속 코드 <b>${esc(state.session)}</b></div></div><div class="sensor-board"><h3>오늘의 챌린지</h3><p class="sensor-copy">센서가 감지한 충격 후보 횟수와 상대 점수를 표시해요.</p><div class="sensor-warning">측정값은 실제 발차기 힘이 아니며 휴대폰 기종과 장착 방식에 따라 달라지는 게임용 참고 점수예요. 휴대폰을 단단히 고정하고, 사범님이 안전을 확인한 뒤 시작하세요.</div><div class="sensor-stats"><div class="sensor-stat"><b>${Object.values(state.people).reduce((a,p)=>a+(p.hits||0),0)}</b><small>감지된 전체 발차기</small></div><div class="sensor-stat"><b>${Object.values(state.people).reduce((a,p)=>Math.max(a,p.best||0),0)}</b><small>최고 상대 점수</small></div></div><div class="participant-list">${Object.keys(state.people).length?Object.values(state.people).map(p=>`<div class="participant"><span>${esc(p.name||'도전자')}</span><span>${p.hits||0}회 · <b>${p.best||0}점</b></span></div>`).join(''):'<div class="empty-participants">아직 참여한 친구가 없어요.<br>QR을 스캔해 첫 도전자가 되어봐요!</div>'}</div><div class="tv-hint">한 수업이 끝나면 이 화면을 닫아 세션을 마쳐요.</div></div></div></div>`}
function drawJoin(){const good=!!state.joinCode;joinScreen.innerHTML=`<div class="join-card"><div class="join-brand"><span class="brand-mark">도</span><div><strong style="font:18px Jua">도장 플레이룸</strong><small style="display:block;color:#8893a4;font-size:9px;letter-spacing:1px">KICK CHALLENGE</small></div></div><h1>발차기 챌린지 참가!</h1><p>${good?'사범님 화면에 연결했어요. 별명을 정하고 안전하게 준비해요.':'참여 코드가 없어요. TV 화면의 QR을 다시 스캔해 주세요.'}</p><label for="nickname">내 별명</label><input id="nickname" maxlength="12" placeholder="예: 태권용사" autocomplete="nickname"><button class="join-primary" id="joinBtn" ${good?'':'disabled'}>참가하기</button><div id="sensorControls" class="${state.joined?'':'hidden'}"><div class="join-score">내 발차기 <b id="myHits">${state.hits}</b>회 · 최고 점수 <b id="myBest">${state.best}</b></div><button class="join-primary" id="sensorBtn">센서 측정 시작</button><button class="join-secondary" id="stopBtn">측정 멈추기</button><div id="sensorStatus" class="sensor-live"><i></i><span>센서 시작 버튼을 눌러주세요</span></div></div><p class="helper-note">휴대폰을 충격에 대비해 단단히 고정하고 화면을 눌러주세요. 실명이나 전화번호는 필요하지 않아요.</p></div>`;$('#joinBtn')?.addEventListener('click',join);$('#sensorBtn')?.addEventListener('click',startMotion);$('#stopBtn')?.addEventListener('click',stopMotion);if(state.joined){$('#nickname').value=state.name;$('#nickname').disabled=true}}
async function join(){const n=$('#nickname').value.trim();if(!n){toast('별명을 입력해 주세요.');return}state.name=n.slice(0,12);try{const x=await api(`/api/session/${state.joinCode}/join`,{name:state.name,id:crypto.randomUUID()});state.personId=x.person.id;state.joined=true;drawJoin();toast('참가했어요! 센서 시작을 눌러주세요.')}catch(e){toast('수업 코드를 확인해 주세요.')}}
function setStatus(s){const el=$('#sensorStatus');if(el)el.innerHTML=`<i></i><span>${esc(s)}</span>`}
async function startMotion(){if(!state.joined){toast('먼저 참가하기를 눌러주세요.');return}if(!('DeviceMotionEvent'in window)){setStatus('이 기기에서 움직임 센서를 지원하지 않아요.');return}try{if(typeof DeviceMotionEvent.requestPermission==='function'){const p=await DeviceMotionEvent.requestPermission();if(p!=='granted'){setStatus('권한이 허용되지 않았어요. 브라우저 설정을 확인해 주세요.');return}}}catch{setStatus('센서 권한을 요청할 수 없어요. HTTPS 주소로 열어주세요.');return}state.measured=true;state.hits=0;state.best=0;state.baseline=0;state.shakeWindow=[];window.addEventListener('devicemotion',onMotion);setStatus('센서 측정 중 · 안전하게 고정해 주세요');$('#sensorBtn').textContent='측정 중…';$('#sensorBtn').disabled=true}
function onMotion(e){const a=e.acceleration;const g=e.accelerationIncludingGravity;if(!a||a.x==null){if(!g||g.x==null)return;const mag=Math.sqrt(g.x*g.x+g.y*g.y+g.z*g.z);state.baseline=state.baseline*.93+mag*.07;const dynamic=Math.abs(mag-state.baseline);recordPeak(dynamic*9.81)}else{const mag=Math.sqrt(a.x*a.x+a.y*a.y+a.z*a.z);recordPeak(mag)}}
function recordPeak(mag){const now=Date.now();if(mag<15||now-state.lastHit<550)return;state.lastHit=now;state.hits++;const score=Math.max(1,Math.min(99,Math.round((mag-12)*2.2)));state.best=Math.max(state.best,score);$('#myHits').textContent=state.hits;$('#myBest').textContent=state.best;api(`/api/session/${state.joinCode}/kick`,{id:state.personId,hits:state.hits,best:state.best}).catch(()=>toast('수업 화면과 연결이 끊겼어요.'))}
function stopMotion(){window.removeEventListener('devicemotion',onMotion);state.measured=false;const b=$('#sensorBtn');if(b){b.disabled=false;b.textContent='센서 측정 다시 시작'}setStatus('측정을 멈췄어요')}
boot();
