const DEFAULT_DODGE_POWERS = [
  { id: 'p01', name: '반대 손잡이', desc: '모두 약한 손으로 던져요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p02', name: '손이 시려워', desc: '지목된 친구는 공 잡기를 잠시 쉬어요', tier: 'fun', scope: 'random', duration: '즉발', enabled: true },
  { id: 'p03', name: '너도 같이 가자', desc: '아웃될 때 함께 나설 친구 한 명을 골라요', tier: 'strategy', scope: 'random', duration: '즉발', enabled: true },
  { id: 'p04', name: '팅팅탱탱', desc: '바닥에 튕긴 공도 잘 살피며 튕겨내요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p05', name: '왕 vs 왕', desc: '각 팀 대표끼리 정면 대결을 펼쳐요', tier: 'flip', scope: 'random', duration: '즉발', enabled: true },
  { id: 'p06', name: '공이 두 개라고?', desc: '공을 두 개로 늘려 박진감 넘치게 진행해요', tier: 'strategy', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p07', name: '헤딩 장인', desc: '머리로 공을 쳐내며 방어해 봐요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p08', name: '운명의 짝궁', desc: '짝꿍과 함께 움직이며 서로를 지켜요', tier: 'strategy', scope: 'random', duration: '즉발', enabled: true },
  { id: 'p09', name: '잡았다 요놈!', desc: '공을 잡으면 팀 분위기를 단숨에 끌어올려요', tier: 'strategy', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p10', name: '한 번 더!!', desc: '연속으로 한 번 더 기회를 얻어요', tier: 'strategy', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p11', name: '띠용띠용', desc: '탄력 있게 통통 튀며 공을 피해요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p12', name: '티키타카', desc: '짧고 빠른 패스로 호흡을 맞춰요', tier: 'strategy', scope: 'random', duration: '즉발', enabled: true },
  { id: 'p13', name: '목숨부자', desc: '여유 목숨으로 든든하게 버텨요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p14', name: '마음의 눈', desc: '날아오는 공의 흐름을 집중해서 읽어요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p15', name: '황금 몸통', desc: '단단한 몸통 방어로 공을 막아내요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p16', name: '깡총깡총', desc: '가볍게 폴짝폴짝 뛰며 공을 피해요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p17', name: '스파이크', desc: '강하고 빠른 스파이크 공격을 날려요', tier: 'strategy', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p18', name: '코끼리 좀비', desc: '묵직하게 버티며 끝까지 살아남아요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p19', name: '황금 엉덩이', desc: '엉덩이까지 든든하게 방어해요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p20', name: '황금 손바닥', desc: '손바닥 감각으로 공을 안정적으로 막아내요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p21', name: '황금 다리', desc: '빠르고 튼튼한 다리 움직임으로 회피해요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p22', name: '운동좀비', desc: '지치지 않고 끝까지 움직여요', tier: 'strategy', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p23', name: '깽깽이 피구', desc: '한 발 깽깽이로 균형을 잡으며 피해요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p24', name: '쉿! 도서관 피구', desc: '조용하고 차분하게 집중해서 플레이해요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p25', name: '두 손 공손히', desc: '두 손을 공손히 모은 자세로 규칙을 지켜요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p26', name: '축구왕 슛돌이', desc: '발기술과 스텝으로 재치 있게 움직여요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true }
];

const POWER_STORAGE_KEY = 'dojang_arcade_dodge_powers_v2';
function loadDodgePowers(){
  try{
    const raw = localStorage.getItem(POWER_STORAGE_KEY);
    if(raw){
      const parsed = JSON.parse(raw);
      if(Array.isArray(parsed) && parsed.length) return parsed;
    }
  }catch(_){}
  return DEFAULT_DODGE_POWERS.map(item => ({ ...item }));
}
function saveDodgePowers(list){
  try{ localStorage.setItem(POWER_STORAGE_KEY, JSON.stringify(list)); }catch(_){}
}

const TIER_META = {
  fun: { badge: '💚 재미 (자주)', color: '#4ade80', bg: 'rgba(74,222,128,0.14)', border: 'rgba(74,222,128,0.45)' },
  strategy: { badge: '💛 전략 (보통)', color: '#facc15', bg: 'rgba(250,204,21,0.14)', border: 'rgba(250,204,21,0.45)' },
  flip: { badge: '❤️ 판뒤집기 (드물게)', color: '#fb7185', bg: 'rgba(251,113,133,0.14)', border: 'rgba(251,113,133,0.45)' }
};

const state={
  view:'home',
  timer:{left:300,total:300,running:false,mode:'운동',handle:null},
  scores:[0,0],
  dodgePowers: loadDodgePowers(),
  currentPowerId: null,
  dodgeEditorOpen: false,
  editingPowerId: null,
  session:'',events:null,people:{},
  joinCode:'',joined:false,hits:0,best:0,lastPower:0,measured:false,lastHit:0,baseline:0,shakeWindow:[],name:'',scoresPosted:0,
  kickCfg:{threshold:16,cooldown:550,powerScale:1.0,locked:false},
  kickBoard:{teamCount:6,duration:30,left:30,running:false,handle:null,showQr:false,showRank:false,baseHits:{}}
};
state.currentPowerId = state.dodgePowers[0]?.id || null;
state.editingPowerId = state.dodgePowers[0]?.id || null;

const main=document.querySelector('#main'), joinScreen=document.querySelector('#joinScreen');let returnView='home';

/* ===== 스크롤 허용 + 하단 태스크바 여백 확보 ===== */
function applyScrollLayout(){
  if(!document.getElementById('s7plus-scroll-style')){
    const st=document.createElement('style');
    st.id='s7plus-scroll-style';
    st.textContent=`
      body.scroll-ready,
      body.scroll-ready #app,
      body.scroll-ready .app-shell,
      body.scroll-ready #main {
        height: auto !important;
        min-height: 100dvh !important;
        max-height: none !important;
        overflow: visible !important;
        overflow-x: hidden !important;
        overscroll-behavior: auto !important;
        zoom: 1 !important;
      }
      body.scroll-ready #main {
        padding-bottom: 84px !important;
      }
      body.scroll-ready .activity-view,
      body.scroll-ready #activityRoot,
      body.scroll-ready .view-panel {
        height: auto !important;
        max-height: none !important;
        overflow: visible !important;
      }
    `;
    document.head.appendChild(st);
  }
  document.body.classList.add('scroll-ready');
}

/* ===== 타바타 카드/버튼 완전 숨김 및 진입 차단 ===== */
function hideTabataElements(){
  const root=document.querySelector('#main');
  if(!root) return;
  const targets=Array.from(root.querySelectorAll('button,[role="button"],[role="tab"],.card,.program-card,.tool-card,.activity-card,a,div,span'));
  for(const el of targets){
    if(el.closest('#royJumpRecordsHost')||el.closest('#activityRoot')) continue;
    const t=(el.textContent||'').replace(/\s+/g,' ').trim();
    if(t==='타바타'||/^타바타(\s|·|:|-|$)/.test(t)){
      const card=el.closest('button,[role="button"],[role="tab"],.card,.program-card,.tool-card,.activity-card,li,article')||el;
      if(card && card!==root && card.textContent.length<160){
        card.style.setProperty('display','none','important');
      }
    }
  }
}

/* ===== 월·화·수·목·금 요일 화면 배너 전체 삭제 ===== */
function hideAllDayBanners(){
  if(state.view!=='week') return;
  const root=document.querySelector('#main');
  if(!root) return;

  const selectors=[
    '.stage-banner', '.day-banner', '.stage-hero', '.day-hero',
    '.program-banner', '.class-banner', '.stage-header', '.day-header'
  ];
  selectors.forEach(sel=>{
    root.querySelectorAll(sel).forEach(el=>{ el.style.setProperty('display','none','important'); });
  });

  const nodes=Array.from(root.querySelectorAll('*'));
  for(const el of nodes){
    if(el.children.length>0) continue;
    const t=(el.textContent||'').trim();
    if(/STAGE\s*0[1-5]/i.test(t) || /CLASS PROGRAM/i.test(t)){
      let box=el;
      while(box.parentElement && box.parentElement!==root){
        const pTxt=(box.parentElement.textContent||'').trim();
        if(pTxt.length>220) break;
        box=box.parentElement;
      }
      box.style.setProperty('display','none','important');
    }
  }
}

/* ===== 화요일 화면 빈 화면 복구 ===== */
function ensureTuesdayContent(){
  const shell=document.querySelector('#app');
  const root=document.querySelector('#main');
  if(!root||state.view!=='week') return;
  const isTue = shell?.dataset?.stage==='2' || (root.innerText||'').includes('화요일');
  if(!isTue) return;

  root.querySelectorAll('*').forEach(el=>{
    const cs=window.getComputedStyle(el);
    if(cs.opacity==='0' || cs.visibility==='hidden'){
      el.style.opacity='1';
      el.style.visibility='visible';
    }
  });

  const hasVisibleBlock=Array.from(root.children).some(ch=>{
    if(ch.id==='royJumpRecordsHost') return false;
    const cs=window.getComputedStyle(ch);
    return cs.display!=='none' && ch.getBoundingClientRect().height>40;
  });

  if(!hasVisibleBlock){
    const fallback=document.createElement('div');
    fallback.id='tuesdayFallbackBox';
    fallback.style.cssText='max-width:980px;margin:16px auto;padding:20px;border-radius:16px;background:rgba(24,22,42,0.92);border:1px solid rgba(255,255,255,0.14);color:#fff;';
    fallback.innerHTML=`
      <h2 style="margin:0 0 8px;font-size:22px;">화요일 수업</h2>
      <p style="margin:0 0 14px;color:#cbd5e1;font-size:14px;">화요일 활동 도구를 바로 실행할 수 있어요.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" id="tueGoTimerBtn" style="padding:10px 16px;border-radius:10px;border:none;background:#7c3aed;color:#fff;font-weight:800;cursor:pointer;">수업 타이머 열기</button>
        <button type="button" id="tueGoDodgeBtn" style="padding:10px 16px;border-radius:10px;border:none;background:#f59e0b;color:#111;font-weight:800;cursor:pointer;">능력 피구 열기</button>
        <button type="button" id="tueGoKickBtn" style="padding:10px 16px;border-radius:10px;border:none;background:#22c55e;color:#fff;font-weight:800;cursor:pointer;">발차기 챌린지 열기</button>
      </div>
    `;
    root.appendChild(fallback);
    $('#tueGoTimerBtn')?.addEventListener('click',()=>showView('timer'));
    $('#tueGoDodgeBtn')?.addEventListener('click',()=>showView('dodge'));
    $('#tueGoKickBtn')?.addEventListener('click',()=>showView('kick'));
  }
}

/* ===== 셔틀런 음성 제어 (구간/왕복 음성 제거 · 편도 하나·둘 카운트 · 단계 상승 2단계/3단계 안내) ===== */
const KO_ONES=['','하나','둘','셋','넷','다섯','여섯','일곱','여덟','아홉'];
const KO_TENS=['','열','스물','서른','마흔','쉰','예순','일흔','여든','아흔'];
function toKoreanOneWayCount(num){
  const n=Math.max(1,Math.floor(Number(num)||1));
  if(n<10) return KO_ONES[n];
  if(n<100){
    const ten=Math.floor(n/10);
    const one=n%10;
    return `${KO_TENS[ten]}${KO_ONES[one]}`;
  }
  return String(n);
}

function speakShuttleDirect(text){
  if(!text) return;
  try{
    if('speechSynthesis' in window){
      window.speechSynthesis.cancel();
      const u=new SpeechSynthesisUtterance(text);
      u.lang='ko-KR';
      u.rate=1.05;
      window.speechSynthesis.speak(u);
      return;
    }
  }catch(_){}
}

function installShuttleVoiceControl(){
  if(window.__shuttleVoiceControlInstalled) return;
  window.__shuttleVoiceControlInstalled=true;

  let oneWayCount=0;
  let lastStage=1;
  let lastSpokenAt=0;
  let lastSpokenMsg='';

  function say(msg){
    const now=Date.now();
    if(!msg) return;
    if(msg===lastSpokenMsg && now-lastSpokenAt<450) return;
    lastSpokenMsg=msg;
    lastSpokenAt=now;
    speakShuttleDirect(msg);
  }

  // 기존 speechSynthesis나 clockAudio에서 나오는 구간/왕복 음성을 필터링
  if('speechSynthesis' in window && typeof window.speechSynthesis.speak==='function' && !window.__origSpeak){
    window.__origSpeak=window.speechSynthesis.speak.bind(window.speechSynthesis);
    window.speechSynthesis.speak=(utterance)=>{
      const raw=(utterance && utterance.text) ? String(utterance.text).trim() : '';
      const isShuttleScreen=(document.querySelector('#main')?.innerText||'').includes('셔틀런');
      if(isShuttleScreen && raw){
        // 단계 상승 안내만 통과시키고, 구간/왕복/기타 장황한 음성은 차단
        const stageOnly=raw.match(/(\d+)\s*단계/);
        if(/구간|왕복/.test(raw) && !/단계/.test(raw)) return;
        if(stageOnly){
          const stg=Number(stageOnly[1]);
          if(stg>lastStage){
            lastStage=stg;
            const u2=new SpeechSynthesisUtterance(`${stg}단계`);
            u2.lang='ko-KR';
            u2.rate=1.05;
            return window.__origSpeak(u2);
          }
          return;
        }
        // 숫자만 있는 경우 편도 하나·둘로 변환
        const numOnly=raw.match(/^(\d+)\s*(회|번|구간|왕복)?$/);
        if(numOnly){
          oneWayCount=Number(numOnly[1])||oneWayCount+1;
          const u3=new SpeechSynthesisUtterance(toKoreanOneWayCount(oneWayCount));
          u3.lang='ko-KR';
          u3.rate=1.05;
          return window.__origSpeak(u3);
        }
        return;
      }
      return window.__origSpeak(utterance);
    };
  }

  function syncShuttleDom(){
    const root=document.querySelector('#main');
    if(!root) return;
    const text=root.innerText||'';
    if(!text.includes('셔틀런')) return;

    // 화면에서도 '왕복' 문구 제거
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let node;
    while((node=walker.nextNode())){
      if(node.parentElement&&node.parentElement.closest('#royJumpRecordsHost')) continue;
      if(node.nodeValue&&node.nodeValue.includes('왕복')){
        node.nodeValue=node.nodeValue.replace(/왕복/g,'편도');
      }
    }

    // 단계가 올라갔는지 확인 (예: 2단계, 3단계...)
    const stageMatch=text.match(/(\d+)\s*단계/);
    if(stageMatch){
      const stg=Number(stageMatch[1]);
      if(stg>lastStage){
        lastStage=stg;
        say(`${stg}단계`);
      }
    }
  }

  document.addEventListener('click',(e)=>{
    const btn=e.target.closest('button,[role="button"]');
    if(!btn) return;
    const bText=(btn.textContent||'').replace(/\s+/g,' ').trim();

    // 타바타 클릭 시 진입 차단
    if(bText==='타바타' || /^타바타(\s|·|:|-|$)/.test(bText)){
      e.preventDefault();
      e.stopPropagation();
      hideTabataElements();
      return;
    }

    const mainText=document.querySelector('#main')?.innerText||'';
    if(!mainText.includes('셔틀런')) return;

    if(/초기화|리셋/.test(bText)){
      oneWayCount=0;
      lastStage=1;
      lastSpokenMsg='';
      return;
    }
    if(/시작|재시작/.test(bText)){
      oneWayCount=1;
      lastStage=1;
      say(toKoreanOneWayCount(oneWayCount));
      return;
    }
    if(/다음|편도|카운트|성공|\+/.test(bText) && !/왕복/.test(bText)){
      oneWayCount += 1;
      say(toKoreanOneWayCount(oneWayCount));
    }
  },true);

  if(typeof MutationObserver!=='undefined'){
    new MutationObserver(()=>{
      syncShuttleDom();
    }).observe(document.body,{childList:true,subtree:true,characterData:true});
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
  applyScrollLayout();
  installShuttleVoiceControl();
  bind(); decorateHome(); hideTabataElements();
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
  applyScrollLayout();
  window.scrollTo(0,0);
  if(view==='home'){returnView='home';renderHome();hideTabataElements();return}
  if(view==='week'){
    if(typeof renderWeek==='function') renderWeek();
    hideAllDayBanners();
    hideTabataElements();
    ensureTuesdayContent();
    applyScrollLayout();
    return;
  }
  const fromDay=returnView==='week';
  main.innerHTML=`<div class="activity-view"><button class="back-link" data-back>← ${fromDay?chosenDay+' 수업':'수업 홈'}으로</button><div id="activityRoot"></div></div>`;
  main.querySelector('[data-back]').onclick=()=>{const destination=returnView;returnView='home';showView(destination)};
  ({timer:drawTimer,drill:drawDrill,dodge:drawDodge,kick:drawKick,toolbox:renderClassTools})[view]();
  hideTabataElements();
}
function decorateHome(){
  const current=main.querySelector(`[data-open-day="${todayDay}"]`);
  if(current){current.classList.add('is-today');current.querySelector('.stage-state').textContent='오늘';}
  const code=$('#sessionCode');if(code)code.textContent=connectionLabel;
}
function renderHome(){main.innerHTML=homeMarkup;decorateHome();hideTabataElements();}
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
  if(state.view==='week'){
    hideAllDayBanners();
    ensureTuesdayContent();
  }
  hideTabataElements();
  applyScrollLayout();
}).observe(main,{childList:true,subtree:true});
window.addEventListener('beforeunload',()=>pauseClocksForNavigation());
function drawDrill(){window.MondayStudio.mount($('#activityRoot'))}

/* ===== 능력 피구 (새 능력 목록 + 능력 편집기 UI) ===== */
function getEnabledDodgePowers(){
  const enabled = state.dodgePowers.filter(p => p.enabled !== false);
  return enabled.length ? enabled : state.dodgePowers;
}
function getActiveDodgePower(){
  const pool = getEnabledDodgePowers();
  return pool.find(p => p.id === state.currentPowerId) || pool[0] || DEFAULT_DODGE_POWERS[0];
}
function pickRandomDodgePower(){
  const pool = getEnabledDodgePowers();
  if(!pool.length) return;
  if(pool.length === 1){
    state.currentPowerId = pool[0].id;
    return;
  }
  const candidates = pool.filter(p => p.id !== state.currentPowerId);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
  state.currentPowerId = chosen.id;
}

function drawDodgeEditor(r){
  const activeEdit = state.dodgePowers.find(p => p.id === state.editingPowerId) || state.dodgePowers[0];
  if(activeEdit) state.editingPowerId = activeEdit.id;
  const enabledCount = state.dodgePowers.filter(p => p.enabled !== false).length;

  r.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;">
      <div>
        <div style="font-size:12px;color:#facc15;font-weight:800;letter-spacing:0.06em;">증강 피구</div>
        <h1 class="activity-title" style="margin:2px 0 0;">능력 편집기</h1>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" id="resetDefaultPowersBtn" style="padding:9px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:#25223e;color:#fff;font-weight:700;cursor:pointer;">기본 능력으로 되돌리기</button>
        <button type="button" id="backToDodgeReadyBtn" style="padding:9px 16px;border-radius:10px;border:none;background:#facc15;color:#141224;font-weight:900;cursor:pointer;">경기 준비로 돌아가기</button>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;align-items:start;">
      <div style="background:rgba(20,18,36,0.92);border:1px solid rgba(255,255,255,0.14);border-radius:16px;padding:16px;color:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;font-size:13px;">
          <span>등록된 능력 ${state.dodgePowers.length}개 · 사용 중 ${enabledCount}개</span>
          <span style="color:#94a3b8;">체크를 끄면 후보에서 빠져요</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
          ${state.dodgePowers.map(p => {
            const tm = TIER_META[p.tier] || TIER_META.fun;
            const selected = activeEdit && activeEdit.id === p.id;
            return `
              <div data-select-power="${esc(p.id)}" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:${selected?'rgba(250,204,21,0.12)':'rgba(255,255,255,0.04)'};border:1.5px solid ${selected?'#facc15':'rgba(255,255,255,0.08)'};cursor:pointer;">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                  <input type="checkbox" data-toggle-power="${esc(p.id)}" ${p.enabled!==false?'checked':''} style="width:18px;height:18px;accent-color:#facc15;cursor:pointer;">
                  <span style="font-size:13px;font-weight:800;color:${tm.color};flex-shrink:0;">${tm.badge.split(' ')[0]}</span>
                  <strong style="font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.name)}</strong>
                </div>
                <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#cbd5e1;flex-shrink:0;">
                  <span>${p.scope==='random'?'개인·랜덤':'팀 전체'}</span>
                  <span>${esc(p.duration||'즉발')}</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <button type="button" id="addNewPowerBtn" style="width:100%;padding:12px;border-radius:12px;border:1px dashed rgba(250,204,21,0.5);background:rgba(250,204,21,0.08);color:#fde047;font-weight:800;font-size:15px;cursor:pointer;">
          + 새 능력 추가
        </button>
      </div>

      ${activeEdit ? `
        <div style="background:rgba(20,18,36,0.92);border:1px solid rgba(255,255,255,0.14);border-radius:16px;padding:18px;color:#fff;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
            <h2 style="margin:0;font-size:20px;">능력 수정</h2>
            <button type="button" id="deletePowerBtn" style="padding:6px 12px;border-radius:8px;border:1px solid rgba(248,113,113,0.45);background:rgba(248,113,113,0.15);color:#fca5a5;font-weight:700;font-size:12px;cursor:pointer;">삭제</button>
          </div>

          <div style="margin-bottom:14px;">
            <div style="font-size:13px;color:#cbd5e1;margin-bottom:6px;font-weight:700;">① 적용 범위</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <button type="button" data-edit-scope="team" style="padding:10px;border-radius:10px;border:1.5px solid ${activeEdit.scope==='team'?'#facc15':'rgba(255,255,255,0.16)'};background:${activeEdit.scope==='team'?'rgba(250,204,21,0.15)':'#191729'};color:#fff;font-weight:800;cursor:pointer;">팀 전체</button>
              <button type="button" data-edit-scope="random" style="padding:10px;border-radius:10px;border:1.5px solid ${activeEdit.scope==='random'?'#facc15':'rgba(255,255,255,0.16)'};background:${activeEdit.scope==='random'?'rgba(250,204,21,0.15)':'#191729'};color:#fff;font-weight:800;cursor:pointer;">개인 (팀당 1명 랜덤)</button>
            </div>
          </div>

          <div style="margin-bottom:14px;">
            <div style="font-size:13px;color:#cbd5e1;margin-bottom:6px;font-weight:700;">② 지속시간</div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
              ${['즉발','라운드 수만큼','세트 끝까지'].map(dur => `
                <button type="button" data-edit-dur="${dur}" style="padding:9px;border-radius:10px;border:1.5px solid ${(activeEdit.duration||'즉발')===dur?'#facc15':'rgba(255,255,255,0.16)'};background:${(activeEdit.duration||'즉발')===dur?'rgba(250,204,21,0.15)':'#191729'};color:#fff;font-weight:700;font-size:13px;cursor:pointer;">${dur}</button>
              `).join('')}
            </div>
          </div>

          <div style="margin-bottom:14px;">
            <div style="font-size:13px;color:#cbd5e1;margin-bottom:6px;font-weight:700;">③ 등급</div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
              <button type="button" data-edit-tier="fun" style="padding:9px;border-radius:10px;border:1.5px solid ${activeEdit.tier==='fun'?'#4ade80':'rgba(255,255,255,0.16)'};background:${activeEdit.tier==='fun'?'rgba(74,222,128,0.16)':'#191729'};color:#4ade80;font-weight:800;font-size:12px;cursor:pointer;">💚 재미 (자주)</button>
              <button type="button" data-edit-tier="strategy" style="padding:9px;border-radius:10px;border:1.5px solid ${activeEdit.tier==='strategy'?'#facc15':'rgba(255,255,255,0.16)'};background:${activeEdit.tier==='strategy'?'rgba(250,204,21,0.16)':'#191729'};color:#facc15;font-weight:800;font-size:12px;cursor:pointer;">💛 전략 (보통)</button>
              <button type="button" data-edit-tier="flip" style="padding:9px;border-radius:10px;border:1.5px solid ${activeEdit.tier==='flip'?'#fb7185':'rgba(255,255,255,0.16)'};background:${activeEdit.tier==='flip'?'rgba(251,113,133,0.16)':'#191729'};color:#fb7185;font-weight:800;font-size:12px;cursor:pointer;">❤️ 판뒤집기</button>
            </div>
          </div>

          <div style="margin-bottom:12px;">
            <label style="display:block;font-size:13px;color:#cbd5e1;margin-bottom:6px;font-weight:700;">이름</label>
            <input id="editPowerName" type="text" value="${esc(activeEdit.name)}" style="width:100%;padding:10px 12px;border-radius:10px;background:#131122;color:#fff;border:1px solid rgba(255,255,255,0.2);font-size:15px;box-sizing:border-box;">
          </div>

          <div style="margin-bottom:14px;">
            <label style="display:block;font-size:13px;color:#cbd5e1;margin-bottom:6px;font-weight:700;">설명 (화면에 표시)</label>
            <input id="editPowerDesc" type="text" value="${esc(activeEdit.desc)}" style="width:100%;padding:10px 12px;border-radius:10px;background:#131122;color:#fff;border:1px solid rgba(255,255,255,0.2);font-size:14px;box-sizing:border-box;">
          </div>

          <button type="button" id="savePowerDetailBtn" style="width:100%;padding:11px;border-radius:12px;border:none;background:#22c55e;color:#fff;font-weight:800;font-size:15px;cursor:pointer;">변경 내용 저장</button>
        </div>
      ` : ''}
    </div>
  `;

  r.querySelectorAll('[data-select-power]').forEach(el => {
    el.onclick = (e) => {
      if(e.target.matches('[data-toggle-power]')) return;
      state.editingPowerId = el.dataset.selectPower;
      drawDodge();
    };
  });

  r.querySelectorAll('[data-toggle-power]').forEach(chk => {
    chk.onchange = () => {
      const target = state.dodgePowers.find(p => p.id === chk.dataset.togglePower);
      if(target){
        target.enabled = chk.checked;
        saveDodgePowers(state.dodgePowers);
        drawDodge();
      }
    };
  });

  r.querySelectorAll('[data-edit-scope]').forEach(btn => {
    btn.onclick = () => {
      if(!activeEdit) return;
      activeEdit.scope = btn.dataset.editScope;
      saveDodgePowers(state.dodgePowers);
      drawDodge();
    };
  });

  r.querySelectorAll('[data-edit-dur]').forEach(btn => {
    btn.onclick = () => {
      if(!activeEdit) return;
      activeEdit.duration = btn.dataset.editDur;
      saveDodgePowers(state.dodgePowers);
      drawDodge();
    };
  });

  r.querySelectorAll('[data-edit-tier]').forEach(btn => {
    btn.onclick = () => {
      if(!activeEdit) return;
      activeEdit.tier = btn.dataset.editTier;
      saveDodgePowers(state.dodgePowers);
      drawDodge();
    };
  });

  $('#savePowerDetailBtn')?.addEventListener('click', () => {
    if(!activeEdit) return;
    const n = ($('#editPowerName')?.value || '').trim();
    const d = ($('#editPowerDesc')?.value || '').trim();
    if(!n){ toast('능력 이름을 입력해 주세요.'); return; }
    activeEdit.name = n;
    activeEdit.desc = d || '사범님 규칙에 따라 재미있게 적용해요.';
    saveDodgePowers(state.dodgePowers);
    toast('능력을 저장했어요.');
    drawDodge();
  });

  $('#addNewPowerBtn')?.addEventListener('click', () => {
    const newId = 'p_' + Date.now();
    const created = {
      id: newId,
      name: '새 능력',
      desc: '새로운 능력 설명을 입력해 주세요',
      tier: 'fun',
      scope: 'team',
      duration: '즉발',
      enabled: true
    };
    state.dodgePowers.push(created);
    state.editingPowerId = newId;
    state.currentPowerId = newId;
    saveDodgePowers(state.dodgePowers);
    drawDodge();
  });

  $('#deletePowerBtn')?.addEventListener('click', () => {
    if(!activeEdit) return;
    if(state.dodgePowers.length <= 1){
      toast('최소 1개 이상의 능력은 남겨두어야 해요.');
      return;
    }
    state.dodgePowers = state.dodgePowers.filter(p => p.id !== activeEdit.id);
    state.editingPowerId = state.dodgePowers[0]?.id || null;
    if(state.currentPowerId === activeEdit.id){
      state.currentPowerId = state.dodgePowers[0]?.id || null;
    }
    saveDodgePowers(state.dodgePowers);
    toast('능력을 삭제했어요.');
    drawDodge();
  });

  $('#resetDefaultPowersBtn')?.addEventListener('click', () => {
    state.dodgePowers = DEFAULT_DODGE_POWERS.map(item => ({ ...item }));
    state.currentPowerId = state.dodgePowers[0]?.id || null;
    state.editingPowerId = state.dodgePowers[0]?.id || null;
    saveDodgePowers(state.dodgePowers);
    toast('기본 능력 26개로 되돌렸어요.');
    drawDodge();
  });

  $('#backToDodgeReadyBtn')?.addEventListener('click', () => {
    state.dodgeEditorOpen = false;
    drawDodge();
  });
}

function drawDodge(){
  const r=$('#activityRoot');if(!r)return;
  if(state.dodgeEditorOpen){
    drawDodgeEditor(r);
    return;
  }

  const p = getActiveDodgePower();
  const tm = TIER_META[p.tier] || TIER_META.fun;
  const enabledCount = state.dodgePowers.filter(item => item.enabled !== false).length;

  r.innerHTML=`
    <h1 class="activity-title">능력 피구</h1>
    <p class="activity-intro">우리 팀 친구들과 점수를 모으고 특별한 능력을 뽑아봐요.</p>
    <div class="view-panel">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
        <span style="font-size:13px;color:#cbd5e1;font-weight:700;">사용 중 능력 ${enabledCount}개</span>
        <button type="button" id="openPowerEditorBtn" style="padding:8px 14px;border-radius:10px;border:1px solid rgba(250,204,21,0.45);background:rgba(250,204,21,0.14);color:#fde047;font-weight:800;cursor:pointer;">⚙ 능력 편집기</button>
      </div>

      <div class="scoreboard">${['파랑 팀','초록 팀'].map((t,i)=>`<div class="team-card"><div class="team-name">${t}</div><div class="team-score" id="score${i}">${state.scores[i]}</div><div class="score-actions"><button data-score="${i}" data-delta="-1" aria-label="점수 빼기">−</button><button class="add" data-score="${i}" data-delta="1" aria-label="점수 더하기">+</button></div><div class="team-caption">힘을 모아봐요!</div></div>`).join('')}</div>
      <button class="score-reset" id="resetScore">점수 처음으로</button>

      <div class="powerup" style="border:1.5px solid ${tm.border};background:${tm.bg};border-radius:16px;padding:16px;margin-top:12px;">
        <div style="display:flex;align-items:center;gap:12px;flex:1;">
          <div style="font-size:30px;font-weight:900;color:${tm.color};">${tm.badge.split(' ')[0]}</div>
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
              <h3 style="margin:0;font-size:22px;">${esc(p.name)}</h3>
              <span style="font-size:12px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,0.1);color:#e2e8f0;font-weight:700;">${p.scope==='random'?'개인·랜덤':'팀 전체'}</span>
              <span style="font-size:12px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,0.1);color:${tm.color};font-weight:700;">${esc(p.duration||'즉발')}</span>
            </div>
            <p style="margin:0;font-size:15px;">${esc(p.desc)}</p>
          </div>
        </div>
        <button class="power-button" id="newPower">능력 뽑기 ✦</button>
      </div>

      <div style="margin-top:14px;padding:12px;border-radius:14px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);">
        <div style="font-size:13px;font-weight:700;color:#cbd5e1;margin-bottom:8px;">등록된 능력 목록</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;">
          ${state.dodgePowers.map(item => {
            const meta = TIER_META[item.tier] || TIER_META.fun;
            const isPicked = item.id === p.id;
            const off = item.enabled === false;
            return `
              <button type="button" data-pick-id="${esc(item.id)}" style="text-align:left;padding:9px 11px;border-radius:10px;border:1px solid ${isPicked?'#facc15':'rgba(255,255,255,0.12)'};background:${isPicked?'rgba(250,204,21,0.16)':'rgba(255,255,255,0.03)'};color:${off?'#64748b':'#fff'};cursor:pointer;opacity:${off?'0.55':'1'};">
                <div style="font-size:11px;font-weight:800;color:${meta.color};">${meta.badge.split(' ')[0]} · ${item.scope==='random'?'개인·랜덤':'팀 전체'}</div>
                <div style="font-size:14px;font-weight:800;margin-top:2px;">${esc(item.name)}</div>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <p class="helper-note">사범님이 정한 안전 규칙을 먼저 확인하고 놀이를 시작해요.</p>
    </div>
  `;

  r.querySelectorAll('[data-score]').forEach(b=>b.onclick=()=>{const i=+b.dataset.score;state.scores[i]=Math.max(0,state.scores[i]+ +b.dataset.delta);$('#score'+i).textContent=state.scores[i]});
  $('#resetScore').onclick=()=>{state.scores=[0,0];drawDodge()};
  $('#newPower').onclick=()=>{pickRandomDodgePower();drawDodge();};
  $('#openPowerEditorBtn').onclick=()=>{state.dodgeEditorOpen=true;drawDodge();};
  r.querySelectorAll('[data-pick-id]').forEach(btn=>{
    btn.onclick=()=>{
      const target = state.dodgePowers.find(item => item.id === btn.dataset.pickId);
      if(!target) return;
      target.enabled = true;
      state.currentPowerId = target.id;
      saveDodgePowers(state.dodgePowers);
      drawDodge();
    };
  });
}

/* ===== 발차기 챌린지 (스크롤 지원 · 20팀 전광판 · 최종 순위) ===== */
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

  const cardsHtml=Array.from({length:teamCount},(_,i)=>{
    const p=joinedList[i];
    const hits=p?getRoundHits(p):0;
    const power=p?(p.best||0):0;
    const pPct=Math.min(100,Math.max(0,power));
    return `
      <div style="background:${p?'linear-gradient(160deg,#1e1b36,#141226)':'rgba(255,255,255,0.03)'};border:2px solid ${p?'rgba(167,139,250,0.45)':'rgba(255,255,255,0.08)'};border-radius:16px;padding:14px;display:flex;flex-direction:column;justify-content:space-between;min-height:150px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span style="font-size:17px;font-weight:800;color:${p?'#fff':'rgba(255,255,255,0.35)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${p?esc(p.name||`${i+1}팀`):`${i+1}팀 대기`}
          </span>
          <span style="font-size:11px;padding:2px 8px;border-radius:999px;background:${p?'rgba(52,211,153,0.2)':'rgba(255,255,255,0.06)'};color:${p?'#6ee7b7':'#94a3b8'};font-weight:700;flex-shrink:0;">
            ${p?'연결됨':'대기'}
          </span>
        </div>
        <div style="text-align:center;margin:8px 0;">
          <span style="font-size:48px;font-weight:900;line-height:1;color:${p?'#fde047':'rgba(255,255,255,0.18)'};letter-spacing:-1px;">${hits}</span>
          <span style="font-size:18px;font-weight:700;color:#cbd5e1;margin-left:3px;">회</span>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;color:#93c5fd;margin-bottom:4px;">
            <span>파워</span><span>${power}점</span>
          </div>
          <div style="height:9px;border-radius:999px;background:rgba(255,255,255,0.1);overflow:hidden;">
            <div style="height:100%;width:${pPct}%;background:linear-gradient(90deg,#38bdf8,#f472b6,#facc15);transition:width 0.15s;"></div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const ranked=[...joinedList].sort((a,b)=>getRoundHits(b)-getRoundHits(a)||(b.best||0)-(a.best||0));
  const rankModalHtml=kb.showRank?`
    <div style="position:fixed;inset:0;z-index:9999;background:rgba(10,8,20,0.88);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px 16px 84px;">
      <div style="width:100%;max-width:760px;max-height:80dvh;overflow:auto;background:#18152b;border:2px solid rgba(250,204,21,0.5);border-radius:22px;padding:20px;color:#fff;">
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
    <div style="position:fixed;inset:0;z-index:9998;background:rgba(10,8,20,0.82);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:16px 16px 84px;">
      <div style="background:#18162c;border:2px solid rgba(250,204,21,0.45);border-radius:20px;padding:22px;text-align:center;color:#fff;max-width:340px;width:100%;">
        <div style="font-size:19px;font-weight:900;margin-bottom:10px;">휴대폰 QR 참여</div>
        <img alt="QR" src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(baseUrl)}" style="width:175px;height:175px;border-radius:12px;background:#fff;padding:8px;">
        <div style="font-size:14px;color:#cbd5e1;margin:10px 0 14px;">접속 코드: <b style="color:#fde047;font-size:22px;letter-spacing:2px;">${esc(state.session)}</b></div>
        <button id="hideQrBtn" style="width:100%;padding:10px;border-radius:12px;border:none;background:#fde047;color:#111;cursor:pointer;font-weight:900;font-size:15px;">닫기</button>
      </div>
    </div>
  `:'';

  r.innerHTML=`
    <div style="display:flex;flex-direction:column;gap:14px;padding-bottom:84px;">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-radius:14px;background:rgba(20,18,36,0.94);border:1px solid rgba(255,255,255,0.14);">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <div style="font-size:32px;font-weight:900;color:${kb.left<=5&&kb.running?'#fb7185':'#fde047'};min-width:96px;text-align:center;background:rgba(0,0,0,0.4);padding:4px 10px;border-radius:10px;">
            ${fmt(kb.left)}
          </div>
          ${[10,20,30,60].map(sec=>`<button data-ksec="${sec}" style="padding:7px 11px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:${kb.duration===sec?'#7c3aed':'#262342'};color:#fff;font-weight:700;font-size:13px;cursor:pointer;">${sec}초</button>`).join('')}
          <button id="kickStartBtn" style="padding:8px 16px;border-radius:10px;border:none;background:${kb.running?'#ef4444':'#22c55e'};color:#fff;font-weight:900;font-size:14px;cursor:pointer;">
            ${kb.running?'일시정지':'▶ 시작'}
          </button>
          <button id="kickResetBtn" style="padding:8px 11px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:#262342;color:#fff;font-weight:700;font-size:13px;cursor:pointer;">초기화</button>
          <button id="kickRankBtn" style="padding:8px 12px;border-radius:10px;border:none;background:#f59e0b;color:#111;font-weight:900;font-size:13px;cursor:pointer;">🏆 순위</button>
        </div>

        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <select id="kickTeamCountSel" style="padding:7px 10px;border-radius:8px;background:#191729;color:#fff;border:1px solid rgba(255,255,255,0.22);font-weight:700;font-size:13px;">
            ${Array.from({length:20},(_,i)=>i+1).map(n=>`<option value="${n}" ${n===teamCount?'selected':''}>${n}팀</option>`).join('')}
          </select>
          <button id="toggleQrBtn" style="padding:8px 12px;border-radius:8px;border:1px solid rgba(250,204,21,0.45);background:rgba(250,204,21,0.14);color:#fde047;font-weight:800;font-size:13px;cursor:pointer;">
            QR (${esc(state.session)})
          </button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:12px;">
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
