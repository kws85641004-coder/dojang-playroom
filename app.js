const DEFAULT_DODGE_POWERS = [
  { id: 'p01', name: '반대 손잡이', desc: '모두 약한 손으로 던져요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p02', name: '손이 시려워', desc: '공 잡기를 잠시 쉬어요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p03', name: '너도 같이 가자', desc: '아웃될 때 함께 나설 친구 한 명을 골라요', tier: 'strategy', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p04', name: '팅팅탱탱', desc: '바닥에 튕긴 공도 잘 살피며 튕겨내요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p05', name: '왕 vs 왕', desc: '각 팀 대표끼리 정면 대결을 펼쳐요', tier: 'flip', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p06', name: '공이 두 개라고?', desc: '공을 두 개로 늘려 박진감 넘치게 진행해요', tier: 'strategy', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p07', name: '헤딩 장인', desc: '머리로 공을 쳐내며 방어해 봐요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p08', name: '운명의 짝궁', desc: '짝꿍과 함께 움직이며 서로를 지켜요', tier: 'strategy', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p09', name: '잡았다 요놈!', desc: '공을 잡으면 팀 분위기를 단숨에 끌어올려요', tier: 'strategy', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p10', name: '한 번 더!!', desc: '연속으로 한 번 더 기회를 얻어요', tier: 'strategy', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p11', name: '띠용띠용', desc: '탄력 있게 통통 튀며 공을 피해요', tier: 'fun', scope: 'team', duration: '즉발', enabled: true },
  { id: 'p12', name: '티키타카', desc: '짧고 빠른 패스로 호흡을 맞춰요', tier: 'strategy', scope: 'team', duration: '즉발', enabled: true },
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

const POWER_STORAGE_KEY = 'dojang_arcade_dodge_powers_v3';
const COMBO_STORAGE_KEY = 'dojang_thursday_combos_v1';
const DEFAULT_COMBO_ITEMS = ['앞차기', '돌려차기', '옆차기', '내려차기', '뒤차기', '뒤후려차기'];

const KICK_GLOBAL_STORAGE_KEY = 'dojang_kick_global_settings_v1';
const KICK_SENSOR_KEYS = ['threshold','cooldown','powerScale'];
const KICK_MAX_TEAMS = 20;
const KICK_DEFAULT_SETTINGS = {threshold:18,cooldown:450,powerScale:1};
const KICK_SENSOR_BOUNDS = {threshold:[1,150],cooldown:[100,2000],powerScale:[0.01,3]};
function validKickDraftSettings(value){return !!value&&KICK_SENSOR_KEYS.every(key=>typeof value[key]==='number'&&Number.isFinite(value[key])&&value[key]>=KICK_SENSOR_BOUNDS[key][0]&&value[key]<=KICK_SENSOR_BOUNDS[key][1]);}
function copyKickSettings(value){return Object.fromEntries(KICK_SENSOR_KEYS.map(key=>[key,value[key]]));}
function sameKickSettings(a,b){return KICK_SENSOR_KEYS.every(key=>a[key]===b[key]);}
function loadKickGlobalDefaults(){
  try{
    const value=JSON.parse(localStorage.getItem(KICK_GLOBAL_STORAGE_KEY)||'null');
    if(value&&typeof value.threshold==='number'&&Number.isFinite(value.threshold)&&value.threshold>=1&&value.threshold<=150&&typeof value.cooldown==='number'&&Number.isFinite(value.cooldown)&&value.cooldown>=100&&value.cooldown<=2000&&typeof value.powerScale==='number'&&Number.isFinite(value.powerScale)&&value.powerScale>=0.01&&value.powerScale<=3)return copyKickSettings(value);
  }catch(_){}
  return {...KICK_DEFAULT_SETTINGS};
}
function persistKickGlobalDefaults(value){try{localStorage.setItem(KICK_GLOBAL_STORAGE_KEY,JSON.stringify(copyKickSettings(value)));}catch(_){}}
const initialKickDefaults=loadKickGlobalDefaults();

function normalizeDodgePower(item, index){
  const source = item && typeof item === 'object' ? item : {};
  return {
    id: String(source.id || `p${String(index + 1).padStart(2,'0')}`),
    name: String(source.name || '새 능력'),
    desc: String(source.desc ?? source.description ?? ''),
    tier: ['fun','strategy','flip'].includes(source.tier) ? source.tier : 'fun',
    scope: 'team',
    duration: String(source.duration || '즉발'),
    enabled: source.enabled !== false,
    instantWin: source.instantWin === true
  };
}
function loadDodgePowers(){
  try{
    const raw = localStorage.getItem(POWER_STORAGE_KEY);
    if(raw){
      const value = JSON.parse(raw);
      if(Array.isArray(value) && value.length) return value.map(normalizeDodgePower);
    }
  }catch(_){}
  const defaults = DEFAULT_DODGE_POWERS.map(normalizeDodgePower);
  try{ localStorage.setItem(POWER_STORAGE_KEY, JSON.stringify(defaults)); }catch(_){}
  return defaults;
}
function saveDodgePowers(list){ try{ localStorage.setItem(POWER_STORAGE_KEY, JSON.stringify(list)); }catch(_){} }

function loadComboItems(){
  try{
    const raw = JSON.parse(localStorage.getItem(COMBO_STORAGE_KEY) || 'null');
    if(Array.isArray(raw) && raw.length) return raw.map(x => String(x).trim()).filter(Boolean);
  }catch(_){}
  localStorage.setItem(COMBO_STORAGE_KEY, JSON.stringify(DEFAULT_COMBO_ITEMS));
  return [...DEFAULT_COMBO_ITEMS];
}
function saveComboItems(arr){ localStorage.setItem(COMBO_STORAGE_KEY, JSON.stringify(arr)); }

const TIER_META = {
  fun: { badge: '💚 재미 (자주)', color: '#4ade80', bg: 'rgba(74,222,128,0.14)', border: 'rgba(74,222,128,0.45)' },
  strategy: { badge: '💛 전략 (보통)', color: '#facc15', bg: 'rgba(250,204,21,0.14)', border: 'rgba(250,204,21,0.45)' },
  flip: { badge: '❤️ 판뒤집기 (드물게)', color: '#fb7185', bg: 'rgba(251,113,133,0.14)', border: 'rgba(251,113,133,0.45)' }
};

function makeEmptyArenas(){
  const a={};
  for(let i=1;i<=10;i++){
    a[i]={court:i,blueName:`${i}경기장 청색`,redName:`${i}경기장 홍색`,blueScore:0,redScore:0,bluePenalties:0,redPenalties:0,active:false,seconds:90};
  }
  return a;
}

const state={
  view:'home',
  timer:{left:300,total:300,running:false,mode:'운동',handle:null},
  dodgePowers: loadDodgePowers(),
  currentPowerId: null,
  draftChoiceIds: [],
  dodgeRevealedIds: [],
  dodgeJustFlippedId: null,
  dodgeJustSelectedId: null,
  dodgeShuffling: false,
  dodgeEditorOpen: false,
  editingPowerId: null,
  dodgeStage: 'setup',
  dodgePlaying: false,
  dodgeTimerSec: 90,
  dodgeTimerLeft: 90,
  dodgeTimerRunning: false,
  dodgeTimerHandle: null,
  dodgeTimerPreparing: false,
  dodgeTimerGeneration: 0,
  dodgeTimerCancel: null,
  dodgeTimerDeadline: 0,
  dodgeTimerRemainingMs: null,
  dodgeTimerPhase: '',
  dodgeTimerGapLeft: 2,
  fridayActivity: 'hub',
  fridayCleanup: null,
  weekdayActivity: {'월요일':'hub','화요일':'hub','수요일':'hub','목요일':'hub'},
  session:'',coachToken:'',coachJoinToken:'',refereeTokens:{},refereeToken:'',events:null,people:{},arenas:makeEmptyArenas(),
  refereeCredential:'',refereeSeat:0,refereeBusy:false,refereeFeedback:'',
  joinCode:'',joinMode:'kick',joinCourt:1,joinTeam:null,joinToken:'',joined:false,hits:0,best:0,lastPower:0,measured:false,lastHit:0,baseline:0,shakeWindow:[],name:'',scoresPosted:0,
  participantToken:'',roundId:0,streamOnline:false,phoneEnded:false,phoneLeft:false,phoneNoReconnect:false,phoneSessionEpoch:0,pendingScore:null,
  kickCfg:{...initialKickDefaults,locked:false},
  kickGlobalDraft:{...initialKickDefaults},kickGlobalDirty:false,kickPersonDrafts:{},kickSettingsVersion:-1,
  kickTargetId:'',kickGlobalOpen:false,kickIndividualOpen:false,kickSettingsSaving:false,
  kickSelectedIds:[],kickGlobalFeedback:'',kickIndividualFeedback:'',kickSettingsRequest:null,
  phoneSensorOverride:null,phoneSettingsVersion:-1,
  kickBoard:{teamCount:10,duration:60,left:60,running:false,preparing:false,handle:null,deadline:0,showQr:false,showRank:false,baseHits:{}},
  showCourtQrs:false,
  showPenaltyReasons:false,showScoreRules:false,
  thursdayTab:'referee',
  kickMode:'hits',
  roundTimer:{seconds:90,left:90,running:false,handle:null},
  comboItems:loadComboItems(),
  comboSeq:[],
  comboIdx:0,comboTotal:0,
  refCourt:1,
  visibleCourtsCount:10,
  drillMode:'wheel'
};
state.currentPowerId = null;
state.editingPowerId = state.dodgePowers[0]?.id || null;

window.DodgePowerStore = Object.freeze({
  list: () => state.dodgePowers.map(item => ({ ...item })),
  save: list => {
    if(!Array.isArray(list) || list.length < 3) throw new Error('능력은 최소 3개 이상 남겨 주세요.');
    const next = list.map(normalizeDodgePower);
    if(next.filter(item => item.enabled).length < 3) throw new Error('경기 카드팩을 위해 능력 3개 이상을 켜 주세요.');
    const ids = new Set();
    for(const item of next){
      if(ids.has(item.id)) throw new Error('능력 ID가 겹칩니다. 편집기를 다시 열어 주세요.');
      ids.add(item.id);
      if(!item.name.trim() || !item.desc.trim()) throw new Error('능력 이름과 설명을 입력해 주세요.');
    }
    state.dodgePowers = next;
    state.currentPowerId = next[0]?.id || null;
    state.editingPowerId = next[0]?.id || null;
    saveDodgePowers(next);
    return next.map(item => ({ ...item }));
  },
  reset: () => {
    state.dodgePowers = DEFAULT_DODGE_POWERS.map(normalizeDodgePower);
    state.currentPowerId = state.dodgePowers[0]?.id || null;
    state.editingPowerId = state.dodgePowers[0]?.id || null;
    saveDodgePowers(state.dodgePowers);
    return state.dodgePowers.map(item => ({ ...item }));
  }
});

const main=document.querySelector('#main'), joinScreen=document.querySelector('#joinScreen');let returnView='home';

function isKickVisible(){
  return state.view==='kick' || (state.view==='week' && chosenDay==='목요일' && state.thursdayTab==='kick' && state.kickMode==='hits');
}

function syncKickStateToServer(){
  if(!state.session) return;
  api(`/api/session/${state.session}/kick-sync`, {
    running: Boolean(state.kickBoard.running),
    teamCount: Number(state.kickBoard.teamCount)
  }).catch(()=>{});
}

function applyScrollLayout(){
  const fit = window.matchMedia?.('(orientation: landscape) and (min-width: 900px) and (min-height: 600px)').matches;
  document.body.classList.toggle('classroom-fit', !!fit && location.pathname !== '/join');
}

window.prepareClassClock=function(initialSecs,{onPhase=()=>{},onStart=()=>{},gapMs=1000,startText='시작',startOnSpeechBegin=false,startSound=''}={}){
  let active=true,timeout=null,nativeCancel=null;
  const phase=value=>{if(active)onPhase(value)};
  const start=()=>{if(!active)return;active=false;clearTimeout(timeout);onStart()};
  if(typeof window.clockAudio?.prepare==='function'){
    try{nativeCancel=window.clockAudio.prepare(initialSecs,{gapMs,startText,startOnSpeechBegin,startSound,onPhase:phase,onStart:start});}catch{}
  }
  if(typeof nativeCancel!=='function'){
    phase('ready');timeout=setTimeout(()=>{phase('gap');timeout=setTimeout(()=>{phase('start');timeout=setTimeout(start,1010)},gapMs)},1020);
  }
  return ()=>{if(!active)return;active=false;clearTimeout(timeout);nativeCancel?.()};
};
function clockPreparationLabel(phase){return phase==='start'||phase==='시작!'?'시작!':phase==='gap'||phase==='wait'||phase==='waiting'||phase==='잠시만요…'?'잠시만요…':'준비…'}
function cancelClockPreparation(clock){
  clock.preparationToken=(clock.preparationToken||0)+1;clock.preparing=false;clock.phase='';
  const cancel=clock.cancelPreparation;clock.cancelPreparation=null;cancel?.();
}
function paintClockButton(button,clock,idle,running='일시정지'){
  if(!button)return;button.textContent=clock.running||clock.on||clock.preparing?running:idle;
  button.classList.remove('clock-preparing');
}
// Local measurement uses a monotonic deadline; epoch deadlines remain available
// for the referee protocol. Audio completion must never start or extend a timer.
function classClockNow(){return typeof performance!=='undefined'&&typeof performance.now==='function'?performance.now():Date.now()}
function classClockRemaining(clock){return Math.max(0,clock.running&&clock.deadline?(clock.monotonicDeadline!=null?clock.monotonicDeadline-classClockNow():clock.deadline-Date.now()):clock.remainingMs??clock.left*1000)}
function setClassClockDeadline(clock,remainingMs){clock.remainingMs=Math.max(0,remainingMs);clock.deadline=Date.now()+clock.remainingMs;clock.monotonicDeadline=classClockNow()+clock.remainingMs}
function beginClockMeasurement(clock,initialSecs,{isCurrent,paint,onStart,gapMs=1000,startText='시작',startOnSpeechBegin=false,startSound=''}){
  cancelClockPreparation(clock);
  if(!isCurrent())return;
  const resuming=!!clock.hasStarted;
  if(!resuming)clock.remainingMs=null;
  if(resuming){clock.preparing=false;onStart();paint();window.clockAudio?.resume?.(initialSecs);return}
  const token=clock.preparationToken;
  clock.preparing=true;clock.phase='ready';
  const valid=()=>clock.preparationToken===token&&clock.preparing&&isCurrent();
  const cancel=window.prepareClassClock(initialSecs,{
    gapMs,startText,startOnSpeechBegin,startSound,
    onPhase:phase=>{if(!valid())return;clock.phase=phase;paint()},
    onStart:()=>{if(!valid())return;clock.preparing=false;clock.phase='';clock.cancelPreparation=null;clock.hasStarted=true;onStart();paint()}
  });
  clock.cancelPreparation=cancel;paint();
}

const $=s=>document.querySelector(s); const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg){const t=$('#toast');if(!t)return;t.textContent=msg;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2500)}
// Reuse QR images across live scoreboard redraws, bounded to the current tab.
const qrImageCache = new Map();
window.makeQrDataUrl=makeQrDataUrl;
function makeQrDataUrl(value){
  if(typeof window.qrcode!=='function') return '';
  const text=String(value);
  if(qrImageCache.has(text))return qrImageCache.get(text);
  try{
    const qr=window.qrcode(0,'M');qr.addData(text);qr.make();const image=qr.createDataURL(4,8);
    if(qrImageCache.size>=64)qrImageCache.delete(qrImageCache.keys().next().value);
    qrImageCache.set(text,image);return image;
  }catch(error){console.error('QR generation failed',error);return '';}
}
async function api(path,body){
  const headers=body?{'Content-Type':'application/json'}:{};
  const match=path.match(/^\/api\/session\/([^/]+)\/([^/?]+)/);
  if(match){
    const code=decodeURIComponent(match[1]).toUpperCase(),action=match[2];
    if(state.session===code&&state.coachToken) headers['X-Coach-Token']=state.coachToken;
    else if(['arena-score','arena-control','referee-connect','referee-leave','referee-action'].includes(action)&&state.joinMode==='referee'&&(state.refereeCredential||state.refereeToken)) headers['X-Referee-Token']=state.refereeCredential||state.refereeToken;
    else if(['kick','join','leave','heartbeat'].includes(action)&&state.joinCode===code){
      let token=state.participantToken;
      try{token=token||sessionStorage.getItem(`dojang-kick-token:${code}`);}catch(_){}
      if(token)headers['X-Participant-Token']=token;
    }
  }
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  let r;
  try{r=await fetch(path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,signal:controller.signal});}
  finally{clearTimeout(timer);}
  if(!r.ok){const detail=await r.json().catch(()=>({}));throw Object.assign(new Error(detail.error||'서버 연결에 실패했어요.'),{status:r.status,detail});}
  return r.json();
}

const homeMarkup = main.innerHTML;
let connectionLabel = '연결 중';
const stageDays = ['월요일','화요일','수요일','목요일','금요일'];
const todayDay = stageDays[new Date().getDay()-1] || '';

async function boot(){
  if(location.pathname==='/' && new URLSearchParams(location.search).has('poomsaeJudge')){
    document.querySelector('.app-shell').classList.add('hidden');
    joinScreen.classList.remove('hidden');
    joinScreen.setAttribute('data-no-button-sound','');
    const judgeHost=document.createElement('main');
    joinScreen.replaceChildren(judgeHost);
    if(window.PoomsaeContest) window.PoomsaeContest.mountJudge(judgeHost);
    else judgeHost.textContent='품새 심판 화면을 불러오지 못했어요. 새로고침해 주세요.';
    return;
  }
  if(location.pathname==='/join' || (location.pathname==='/' && new URLSearchParams(location.search).has('left'))){
    joinScreen.classList.remove('hidden'); document.querySelector('.app-shell').classList.add('hidden');
    document.documentElement.classList.add('phone-join-boot');
    const params = new URLSearchParams(location.search);
    if(params.has('left')){
      document.documentElement.classList.add('phone-left-boot');
      state.phoneLeft=true;state.phoneEnded=true;
      ensureKickLockGuards();drawJoin();return;
    }
    state.joinCode=(params.get('code')||'').toUpperCase();
    state.joinMode=(params.get('mode')||'kick').toLowerCase();
    state.joinCourt=Math.max(1,Math.min(10,Number(params.get('court')||1)));
    state.joinTeam=params.has('team')?Number(params.get('team')):null;
    // QR join token: participants-reset rotates it server-side, so this phone
    // can only (re)join while it holds the current QR's token.
    state.joinToken=params.get('jt')||'';
    try{
      const key=`dojang-kick-join-token:${state.joinCode}`;
      if(state.joinToken)sessionStorage.setItem(key,state.joinToken);
      else state.joinToken=sessionStorage.getItem(key)||'';
    }catch{}
    if(params.has('jt')){params.delete('jt');try{history.replaceState(null,'',`${location.pathname}?${params}`);}catch{}}
    state.refereeToken=params.get('token')||'';
    if(state.joinMode==='referee'){
      state.refereeInviteToken=state.refereeToken;
      const key=`dojang-referee:${state.joinCode}:${state.joinCourt}`;
      try{state.refereeCredential=sessionStorage.getItem(key)||'';}catch{}
      const epoch=state.phoneSessionEpoch||0;
      drawJoin();
      state.joinBusy=true;
      try{
        let x;
        try{x=await api(`/api/session/${state.joinCode}/referee-connect`,{court:state.joinCourt});}
        catch(error){if(!state.refereeCredential||error.status!==403)throw error;state.refereeCredential='';x=await api(`/api/session/${state.joinCode}/referee-connect`,{court:state.joinCourt});}
        if(state.phoneLeft || epoch!==(state.phoneSessionEpoch||0)){
          releasePhoneConnection(state.joinCode,'referee',{credential:x.refereeCredential,court:state.joinCourt});
          return;
        }
        state.arenas=x.arenas;state.refereeCredential=x.refereeCredential;state.refereeSeat=x.seat;state.refereeGeneration=x.arenas[state.joinCourt].refereeGeneration;state.joined=true;
        try{sessionStorage.setItem(key,x.refereeCredential);}catch{}
        // The QR invitation remains in the coach view, not in a connected phone's address/history.
        params.delete('token');history.replaceState(null,'',`${location.pathname}?${params}`);
      }
      catch(error){if(state.phoneLeft || epoch!==(state.phoneSessionEpoch||0))return;state.phoneEnded=true;state.endMessage=error.message==='referees_full'?'심판석이 모두 연결돼 있어요. 사범님에게 심판 수와 연결 상태를 확인해 주세요.':'심판 연결 정보를 확인할 수 없어요. 경기장 QR을 다시 스캔해 주세요.';}
      finally{state.joinBusy=false;}
    }
    if(state.joinCode) connectEventsForJoin(state.joinCode);
    drawJoin();
    if(state.joinMode==='kick'&&state.joinCode)joinAndLock(false);
    refreshScreenWakeLock();return;
  }
  applyScrollLayout();
  bind(); decorateHome();
  try {
    const x=await api('/api/session',{kickDefaults:copyKickSettings(state.kickCfg)});
    state.session=x.code;
    state.coachToken=x.coachToken||'';
    state.coachJoinToken=x.joinToken||'';
    state.refereeTokens=x.refereeTokens||{};
    if(x.arenas) state.arenas=x.arenas;
    applyCoachKickSnapshot(x);
    state.kickBoard.teamCount=10;
    syncKickStateToServer();
    connectionLabel=x.code;
    connectEvents();
    if(isKickVisible()) drawKick();
    if(state.view==='week' && chosenDay==='목요일' && state.weekdayActivity['목요일']!=='hub' && state.thursdayTab!=='kick') renderThursdayStudio();
  } catch { connectionLabel='오프라인'; toast('휴대폰 연결을 준비하지 못했어요. 요일별 수업은 그대로 사용할 수 있어요.'); }
  const chip=$('#sessionCode'); if(chip) chip.textContent=connectionLabel;
}

const screenWake={lock:null,pending:false,message:'화면 켜짐 유지 준비 중'};
function wantsScreenWakeLock(){
  if(document.visibilityState!=='visible')return false;
  try{if(localStorage.getItem('ifirst_wake_lock_v1')==='off')return false;}catch{}
  if(window.DojangPhoneOrientation && !window.DojangPhoneOrientation.isActive())return false;
  if(location.pathname==='/join')return !state.phoneEnded&&(state.joined||state.joinMode==='solo'&&state.measured);
  return true;
}
function paintWakeStatus(){
  document.querySelectorAll('[data-wake-status]').forEach(el=>{if(el.textContent!==screenWake.message)el.textContent=screenWake.message;});
}
async function refreshScreenWakeLock(){
  if(!wantsScreenWakeLock()){
    const lock=screenWake.lock;screenWake.lock=null;
    if(lock)await lock.release().catch(()=>{});
    return;
  }
  if(!navigator.wakeLock?.request){screenWake.message='화면 켜짐 유지 미지원 · 기기 설정에서 자동 잠금을 꺼 주세요.';paintWakeStatus();return;}
  if(screenWake.lock||screenWake.pending){paintWakeStatus();return;}
  screenWake.pending=true;
  try{
    const lock=await navigator.wakeLock.request('screen');
    if(!wantsScreenWakeLock()){await lock.release();return;}
    screenWake.lock=lock;screenWake.message='화면 켜짐 유지 중';
    lock.addEventListener('release',()=>{if(screenWake.lock===lock){screenWake.lock=null;screenWake.message='화면 유지 해제됨 · 화면을 터치해 다시 켜 주세요.';paintWakeStatus();}});
  }catch{screenWake.message='화면 유지가 허용되지 않았어요 · 기기 자동 잠금을 꺼 주세요.';}
  finally{screenWake.pending=false;paintWakeStatus();}
}
let phoneBrightTimer=0,lastPaintedHits=-1;
function paintPhoneScores(){
  const values={lockHits:state.hits,lockPower:state.lastPower,lockBest:state.best};
  for(const [id,value] of Object.entries(values)){const el=document.getElementById(id);if(el)el.textContent=String(value);}
  // 배터리 절약: 평소 검은 대기 화면, 점수가 바뀔 때만 잠깐 밝아진다.
  const overlay=document.getElementById('kickLockOverlay');
  if(overlay&&state.hits!==lastPaintedHits){
    lastPaintedHits=state.hits;
    overlay.classList.add('is-bright');
    clearTimeout(phoneBrightTimer);
    phoneBrightTimer=setTimeout(()=>overlay.classList.remove('is-bright'),1400);
  }
}
// 배터리 상태(가능한 브라우저에서만): 낮으면 선생님 화면에 표시되도록 하트비트에 실어 보낸다.
const phoneBattery={level:null,charging:false,started:false};
function startPhoneBatteryWatch(){
  if(phoneBattery.started||typeof navigator.getBattery!=='function')return;
  phoneBattery.started=true;
  navigator.getBattery().then(bat=>{
    const sync=()=>{phoneBattery.level=Math.round(bat.level*100);phoneBattery.charging=!!bat.charging;};
    sync();
    bat.addEventListener?.('levelchange',sync);
    bat.addEventListener?.('chargingchange',sync);
  }).catch(()=>{});
}
function phoneBatteryPayload(){
  return phoneBattery.level===null?{}:{battery:phoneBattery.level,batteryCharging:phoneBattery.charging};
}
// 선생님 화면: 배터리 낮은 아이 휴대폰 표시(심판 제외, 연결형 활동 공통)
function paintLowBatteryBanner(){
  if(location.pathname==='/join')return;
  const low=Object.values(state.people||{}).filter(person=>typeof person.battery==='number'&&person.battery<=20&&!person.batteryCharging)
    .sort((a,b)=>a.battery-b.battery);
  let banner=document.getElementById('lowBatteryBanner');
  if(!low.length){banner?.remove();return;}
  if(!banner){
    banner=document.createElement('div');
    banner.id='lowBatteryBanner';
    banner.setAttribute('role','status');
    document.body.appendChild(banner);
  }
  banner.textContent='🪫 배터리 낮음: '+low.map(person=>`${person.name||person.team+'팀'} ${person.battery}%`).join(' · ');
}
function paintPhoneSensorSettings(){
  const label=state.joinMode==='solo'?'측정 설정':`사범님 설정 · ${state.phoneSensorOverride?'개별 적용':'전체 적용'}`;
  for(const el of document.querySelectorAll('[data-phone-sensor-settings]'))el.textContent=`${label}: ${kickSettingsDescription(state.kickCfg)}`;
}
function applyPhoneKickState(kickState,person){
  if(!kickState)return;
  if(Number(kickState.roundId||0)<state.roundId)return;
  const changed=Number(kickState.roundId||0)!==state.roundId;
  if(changed){state.pendingScore=null;state.hits=0;state.best=0;state.lastPower=0;resetMotionPeak();}
  else if(state.kickBoard.running&&!kickState.running&&state.motionPeak)finishMotionPeak();
  state.roundId=Number(kickState.roundId)||0;
  state.kickBoard.running=!!kickState.running;
  const version=Number(kickState.settingsVersion)||0;
  if(version>=state.phoneSettingsVersion){
    if(person&&Object.hasOwn(person,'sensorOverride'))state.phoneSensorOverride=person.sensorOverride?copyKickSettings(person.sensorOverride):null;
    const effective=person?.sensorSettings||state.phoneSensorOverride||kickState;
    const settingsChanged=KICK_SENSOR_KEYS.some(key=>typeof effective[key]==='number'&&state.kickCfg[key]!==effective[key]);
    for(const key of KICK_SENSOR_KEYS)if(typeof effective[key]==='number')state.kickCfg[key]=effective[key];
    state.phoneSettingsVersion=version;
    if(settingsChanged)resetMotionPeak();
    paintPhoneSensorSettings();
  }
  if(!state.kickBoard.running)resetMotionPeak();
  if(person){
    state.hits=changed?person.hits:Math.max(state.hits,person.hits||0);
    state.best=changed?person.best:Math.max(state.best,person.best||0);
    if(!state.pendingScore&&(person.hits||0)>=state.hits)state.lastPower=person.power||0;
  }
  paintPhoneScores();updateJoinKickUiStatus();
}
function updateJoinKickUiStatus(){
  const el=$('#kickLockStatusText');if(!el)return;
  el.textContent=state.joinMode!=='solo'&&!state.streamOnline?'연결 복구 중 · 기록을 보관하고 있어요':state.kickBoard.running?'● 측정 중 · 터치 잠금':'사범님 시작 대기 중 · 터치 잠금';
  el.style.color=state.kickBoard.running?'#38bdf8':'#fde047';
}
function closeSessionEvents(){
  state.events?.close();state.events=null;clearInterval(state.streamWatchdog);state.streamOnline=false;
}
function openSessionEvents(code,onData,onOpen=()=>{}){
  closeSessionEvents();
  if(state.phoneEnded)return;
  let lastSeen=Date.now();
  const stream=new EventSource(`/api/session/${encodeURIComponent(code)}/events`);state.events=stream;
  const markAlive=()=>{lastSeen=Date.now();state.streamOnline=true;updateJoinKickUiStatus();};
  stream.onopen=()=>{markAlive();onOpen();refreshScreenWakeLock();};
  stream.addEventListener('heartbeat',markAlive);
  stream.onmessage=e=>{markAlive();try{onData(JSON.parse(e.data));}catch(error){console.warn('session event',error);}};
  stream.onerror=()=>{state.streamOnline=false;updateJoinKickUiStatus();};
  state.streamWatchdog=setInterval(()=>{
    if(document.visibilityState==='visible'&&Date.now()-lastSeen>35000)openSessionEvents(code,onData,onOpen);
  },5000);
}
function connectEventsForJoin(code){
  openSessionEvents(code,d=>{
    if(state.phoneEnded)return;
    if(d.type==='participants-reset'&&state.joinMode==='kick'&&!state.phoneLeft){endPhoneSession('사범님이 참가를 종료했어요. 새 QR을 스캔해 주세요.',{noReconnect:true});return;}
    if(d.type==='reconnect-request'){
      if(state.joinMode==='referee'&&(d.mode==='all'||d.mode==='referee')){
        if(d.court && Number(d.court)!==Number(state.joinCourt))return;
        if(state.joined){state.refereeFeedback='사범님 태블릿과 다시 연결되었어요.';drawRefereePad();}
        else reconnectPhoneSession();
      } else if(state.joinMode==='kick'&&(d.mode==='all'||d.mode==='kick')){
        if(d.personId && d.personId!==state.personId)return;
        if(d.team && Number(d.team)!==Number(state.team))return;
        if(state.joined){heartbeatParticipant();state.sensorNotice='사범님 태블릿과 다시 연결되었어요.';}
        else reconnectPhoneSession();
      }
    }
    if(d.people&&state.joined&&state.joinMode==='kick'&&state.personId&&!d.people[state.personId]){endPhoneSession('연결이 종료됐어요. 새 QR을 스캔해 주세요.',{noReconnect:true});return;}
    if(d.kickState)applyPhoneKickState(d.kickState,d.people?.[state.personId]||(d.person?.id===state.personId?d.person:undefined));
    if(d.arenas){
      for(const [court,arena] of Object.entries(d.arenas))if(!state.arenas[court]||(arena.revision||0)>=(state.arenas[court].revision||0))state.arenas[court]=arena;
      if(state.joinMode==='referee'){
        if(state.joined&&state.arenas[state.joinCourt].refereeGeneration!==state.refereeGeneration){endPhoneSession('사범님이 심판 연결을 초기화했어요. 경기장 QR로 다시 연결해 주세요.');return;}
        drawRefereePad();
      }
    }
  },()=>{if(state.joined&&state.joinMode==='kick')heartbeatParticipant();});
}
document.addEventListener('visibilitychange',()=>{
  refreshScreenWakeLock();
  if(document.visibilityState==='visible'&&!state.phoneEnded){
    if(location.pathname==='/join'&&state.joinCode){connectEventsForJoin(state.joinCode);if(state.joined&&state.joinMode==='kick')heartbeatParticipant();}
    else if(state.session)connectEvents();
    tryRestorePersistentFullscreen();
  }
});
document.addEventListener('pointerdown',()=>{if(wantsScreenWakeLock()&&!screenWake.lock)refreshScreenWakeLock();},{passive:true});

/* PWA(어플 설치) 상시 전체화면 유지 및 다른 앱 전환 복귀 시 자동 복구 */
const FULLSCREEN_PREF_KEY = 'ifirst_pwa_keep_fullscreen_v1';
function readFullscreenPref(){
  try{ return localStorage.getItem(FULLSCREEN_PREF_KEY); }catch{ return null; }
}
function writeFullscreenPref(val){
  try{
    if(val===null) localStorage.removeItem(FULLSCREEN_PREF_KEY);
    else localStorage.setItem(FULLSCREEN_PREF_KEY, val);
  }catch{}
}
function isInstalledWebApp(){
  try{
    return window.matchMedia('(display-mode: fullscreen)').matches
      || window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true;
  }catch{return false;}
}
const savedFsPref = readFullscreenPref();
const fsGuardState = {
  stickyFullscreen: savedFsPref === 'on',
  userExitedFullscreen: savedFsPref === 'off',
  lastAttemptAt: 0,
  inFlight: false
};
function shouldKeepPersistentFullscreen(){
  if(window.DojangPhoneOrientation && (state.phoneEnded || !window.DojangPhoneOrientation.isActive())) return false;
  if(fsGuardState.userExitedFullscreen) return false;
  return fsGuardState.stickyFullscreen || isInstalledWebApp();
}
async function enterImmersiveFullscreen(){
  if(document.fullscreenElement || document.webkitFullscreenElement) return true;
  const el = document.documentElement;
  const req = el && (el.requestFullscreen || el.webkitRequestFullscreen);
  if(!req) return false;
  if(fsGuardState.inFlight) return false;
  fsGuardState.inFlight = true;
  try{
    try{
      await req.call(el, { navigationUI: 'hide' });
    }catch{
      await req.call(el);
    }
    if(window.DojangPhoneOrientation && !window.DojangPhoneOrientation.isActive()){
      await window.DojangPhoneOrientation.stop();
      return false;
    }
    fsGuardState.lastAttemptAt = Date.now();
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }catch{
    return false;
  }finally{
    fsGuardState.inFlight = false;
  }
}
function tryRestorePersistentFullscreen(){
  if(!shouldKeepPersistentFullscreen()) return false;
  if(document.fullscreenElement || document.webkitFullscreenElement) return true;
  enterImmersiveFullscreen();
  setTimeout(()=>{
    if(document.visibilityState==='visible' && shouldKeepPersistentFullscreen() && !(document.fullscreenElement || document.webkitFullscreenElement)){
      enterImmersiveFullscreen();
    }
  }, 180);
  return true;
}
function handleFullscreenGestureRestore(event){
  if(!shouldKeepPersistentFullscreen()) return;
  if(document.fullscreenElement || document.webkitFullscreenElement) return;
  const target = event?.target;
  if(window.DojangPhoneOrientation && target?.closest?.('#phoneExitBtn, #refExitBtn, #kickConfirmExitBtn, [data-action="leave"]'))return;
  if(target?.closest?.('#fullscreenBtn, input, textarea, select, [contenteditable="true"]')) return;
  if(Date.now() - fsGuardState.lastAttemptAt < 300) return;
  enterImmersiveFullscreen();
}
window.addEventListener('focus', ()=>{ if(document.visibilityState==='visible') tryRestorePersistentFullscreen(); });
window.addEventListener('pageshow', ()=>{ if(document.visibilityState==='visible') tryRestorePersistentFullscreen(); });
document.addEventListener('resume', ()=>{ if(document.visibilityState==='visible') tryRestorePersistentFullscreen(); });
document.addEventListener('pointerup', handleFullscreenGestureRestore, { capture: true, passive: true });
document.addEventListener('touchend', handleFullscreenGestureRestore, { capture: true, passive: true });
document.addEventListener('click', handleFullscreenGestureRestore, { capture: true, passive: true });
document.addEventListener('keydown', handleFullscreenGestureRestore, { capture: true, passive: true });
window.DojangFullscreenGuard = {
  isInstalledWebApp,
  shouldKeepFullscreen: shouldKeepPersistentFullscreen,
  restore: tryRestorePersistentFullscreen,
  enter: enterImmersiveFullscreen,
  readPref: readFullscreenPref,
  writePref: writeFullscreenPref,
  state: fsGuardState
};
if(shouldKeepPersistentFullscreen()){
  setTimeout(()=>{ tryRestorePersistentFullscreen(); }, 120);
}

window.addEventListener('online',()=>{
  if(state.phoneEnded)return;
  if(location.pathname==='/join'&&state.joinCode)connectEventsForJoin(state.joinCode);else if(state.session)connectEvents();
});
if(typeof MutationObserver!=='undefined')new MutationObserver(()=>refreshScreenWakeLock()).observe(main,{childList:true,subtree:true});

function bind(){
  document.querySelector('#app').addEventListener('click',event=>{
    const room=event.target.closest('[data-room]');if(room){event.preventDefault();openRoom(room.dataset.room);return;}
    const equipment=event.target.closest('[data-equipment]');if(equipment){event.preventDefault();closeRoom();window.openToolboxUtility(equipment.dataset.equipment,{context:'equipment'});return;}
    const el=event.target.closest('[data-open-day],[data-go]'); if(!el) return;
    event.preventDefault();
    if(el.dataset.openDay){
      window.playGameSound?.('tap');
      if(!stageDays.includes(el.dataset.openDay)) return;
      chosenDay=el.dataset.openDay;
      resetWeekdayHub(chosenDay);
      if(chosenDay==='금요일'){ state.fridayActivity='hub'; state.dodgeEditorOpen=false; state.dodgePlaying=false; state.dodgeStage='setup'; rollThreeChoices(); }
      returnView='home';
      showView('week');
    } else {returnView='home';showView(el.dataset.go);}
  });
  const full=$('#fullscreenBtn');
  full.addEventListener('click',async()=>{
    try{
      if(!(document.fullscreenElement || document.webkitFullscreenElement)){
        fsGuardState.userExitedFullscreen = false;
        fsGuardState.stickyFullscreen = true;
        writeFullscreenPref('on');
        const ok = await enterImmersiveFullscreen();
        if(!ok) toast('이 브라우저에서는 전체 화면을 사용할 수 없어요.');
      }else{
        fsGuardState.userExitedFullscreen = true;
        fsGuardState.stickyFullscreen = false;
        writeFullscreenPref('off');
        if(document.exitFullscreen) await document.exitFullscreen();
        else if(document.webkitExitFullscreen) await document.webkitExitFullscreen();
      }
    }catch{toast('이 브라우저에서는 전체 화면을 사용할 수 없어요.');}
  });
  const syncFullscreenBtn = ()=>{
    const jsFull = !!(document.fullscreenElement || document.webkitFullscreenElement);
    const osFull = (()=>{ try{ return window.matchMedia('(display-mode: fullscreen)').matches; }catch{ return false; } })();
    const on = jsFull || osFull;
    const label = jsFull ? '전체 화면 종료' : (osFull ? '전체 화면 중' : '전체 화면');
    full.setAttribute('aria-pressed', String(on));
    full.setAttribute('aria-label', label);
    full.title = label;
    full.querySelector('span').textContent = label;
  };
  document.addEventListener('fullscreenchange', syncFullscreenBtn);
  document.addEventListener('webkitfullscreenchange', syncFullscreenBtn);
  syncFullscreenBtn();
}

function connectEvents(){
  openSessionEvents(state.session,d=>{
      if(!applyCoachKickSnapshot(d))return;
      if(d.type==='snapshot'||d.type==='participants-reset'){
        state.people=d.people||{};
        if(d.type==='participants-reset'){state.kickBoard.baseHits={};stopKickBoardTimer();}
        if(d.arenas) state.arenas=d.arenas;
        if(isKickVisible()) drawKick();
        if(window.DojangBossRaid?.isActive?.()) window.DojangBossRaid.onPeopleChange();
        if(window.DojangRelayRace?.isActive?.()) window.DojangRelayRace.onPeopleChange();
        if(window.DojangPowerBattle?.isActive?.()) window.DojangPowerBattle.onPeopleChange();
        if(state.view==='week' && chosenDay==='목요일' && state.weekdayActivity['목요일']!=='hub' && state.thursdayTab!=='kick' && state.thursdayTab!=='boss' && state.thursdayTab!=='relay' && state.thursdayTab!=='power') renderThursdayStudio();
      }
      if(d.type==='join'){state.people[d.person.id]=d.person;if(isKickVisible())drawKick();if(window.DojangBossRaid?.isActive?.())window.DojangBossRaid.onPeopleChange();if(window.DojangRelayRace?.isActive?.())window.DojangRelayRace.onPeopleChange();if(window.DojangPowerBattle?.isActive?.())window.DojangPowerBattle.onPeopleChange();}
      if(d.type==='kick'){
        if(d.roundId!==undefined&&d.roundId<state.roundId)return;
        if(window.DojangBossRaid?.isActive?.()&&d.person) window.DojangBossRaid.onKick(d.person);
        if(window.DojangRelayRace?.isActive?.()&&d.person) window.DojangRelayRace.onKick(d.person);
        if(window.DojangPowerBattle?.isActive?.()&&d.person) window.DojangPowerBattle.onKick(d.person);
        state.people[d.person.id]=d.person;if(isKickVisible())paintKickTeamScore(d.person);
      }
      if(d.type==='kick-reset'){
        state.people = d.people || {};
        state.kickBoard.baseHits = {};
        if(isKickVisible()) drawKick();
      }
      if(d.type==='kick-settings'||d.type==='kick-sync'){if(isKickVisible())drawKick();}
      paintLowBatteryBanner();
      if(d.type==='arena'){
        if(d.arenas) state.arenas=d.arenas;
        applyRoundArenaSnapshot(d.court);
        if(state.view==='week' && chosenDay==='목요일' && state.weekdayActivity['목요일']!=='hub' && state.thursdayTab==='referee') renderThursdayStudio();
      }
  });
}

function dayHeaderShell(activeDay){
  // 장비실 상단 배너와 동일하게 이름만 있는 버튼 한 줄로 맞춘다(부수 제목 없음).
  return `<header id="royUnifiedDayBanner" class="reference-day-banner" data-day="${esc(activeDay)}"><div class="reference-day-heading"><button type="button" id="topBackHomeBtn" class="back-link" aria-label="수업 프로그램 선택">← 프로그램</button></div><nav class="reference-tool-nav reference-day-tabs" aria-label="요일별 수업">${stageDays.map(d=>`<button type="button" data-switch-day="${d}" aria-pressed="${d===activeDay}">${d}</button>`).join('')}</nav></header>`;
}

function wireDaySwitcher(rootEl){
  rootEl.querySelectorAll('#topBackHomeBtn').forEach(btn => {
    btn.onclick = () => openRoom('classroom');
  });
  rootEl.querySelectorAll('[data-switch-day]').forEach(btn => {
    btn.onclick = () => {
      window.playGameSound?.('tap');
      const targetDay = btn.dataset.switchDay;
      chosenDay = targetDay;
      resetWeekdayHub(targetDay);
      if(targetDay==='금요일'){ state.fridayActivity='hub'; state.dodgeEditorOpen=false; state.dodgePlaying=false; state.dodgeStage='setup'; rollThreeChoices(); }
      showView('week');
    };
  });
}

/* ===== 월~목 요일 허브 (금요일 friday-hub 디자인 일반화) =====
   첫 화면은 큰 활동 배너, 배너를 누르면 기존 활동의 설정 화면이 바로 열리고
   상단 subbar(← 활동 선택 + 전환 pills)로 허브 복귀·활동 전환을 한다.
   기존 활동 화면 자체는 재작성하지 않고 기존 탭/도구 진입점을 그대로 연다. */
const WEEKDAY_HUBS = {
  '월요일': {
    kicker: '활동 선택',
    title: '오늘 월요일은 어떤 훈련을 할까요?',
    sub: '원하는 활동 배너를 눌러 바로 설정 화면으로 들어가요.',
    badgePrefix: '',
    legacyAttr: 'data-ml-tab',
    items: [
      {id:'interval', icon:'↻', title:'인터벌', desc:'운동과 휴식을 번갈아, 서킷까지 한 번에 설정해요.', tags:['인터벌 · 서킷','운동별 시간','카운트다운']},
      {id:'shuttle', icon:'🏃', title:'셔틀런', desc:'신호음에 맞춰 왕복하며 체력을 측정해요.', tags:['단계별 가속','왕복 카운트','기록 측정']},
      {id:'exercise', icon:'🎡', title:'운동 룰렛', desc:'룰렛으로 운동을 뽑아 바로 실시해요.', tags:['달리기 룰렛','근력 룰렛','유연성 룰렛']},
      {id:'games', icon:'👑', title:'왕중왕전', desc:'팀 줄넘기로 오늘의 최종 순위를 가려요.', tags:['팀 줄넘기','라운드 대결','최종 순위']}
    ]
  },
  '수요일': {
    kicker: '활동 선택',
    title: '오늘 수요일은 어떤 품새 활동을 할까요?',
    sub: '원하는 활동 배너를 눌러 바로 설정 화면으로 들어가요.',
    badgePrefix: '',
    legacyAttr: 'data-ps-tab',
    items: [
      {id:'basic', icon:'🥋', title:'기본동작', desc:'서기 · 막기 · 지르기 · 차기 기본을 사진으로 익혀요.', tags:['동작 사진','분류별 보기']},
      {id:'learn', icon:'📖', title:'품새 배우기', desc:'태극 1~8장 동작을 한 장씩 따라 배워요.', tags:['태극 1~8장','동작 순서']},
      {id:'quiz', icon:'❓', title:'품새 퀴즈', desc:'사진과 설명을 보고 동작 이름을 맞혀요.', tags:['기출 범위','정답 확인']},
      {id:'listen', icon:'👂', title:'듣고 맞추기', desc:'동작 이름을 듣고 맞는 동작을 골라요.', tags:['음성 안내','연속 도전']},
      {id:'look', icon:'👀', title:'보고 맞추기', desc:'사진을 보고 동작 이름을 빠르게 맞혀요.', tags:['큰 사진','시간 도전']},
      {id:'required', icon:'⭐', title:'유급자 필수 동작', desc:'승급 심사에 꼭 필요한 동작만 모아 연습해요.', tags:['심사 대비','필수 동작']},
      {id:'belt', icon:'🪢', title:'띠 묶는 법', desc:'띠를 바르게 묶는 순서를 단계별로 따라 해요.', tags:['단계별 사진']},
      {id:'dobok', icon:'👕', title:'도복 정리 방법', desc:'도복을 깔끔하게 개고 정리하는 법을 배워요.', tags:['단계별 사진']},
      {id:'contest', icon:'🏆', title:'품새 대회 · QR 채점', desc:'휴대폰 QR로 심판이 채점하는 품새 대회를 열어요.', tags:['QR 심판 접속','실시간 점수'], legacyAttr:'data-poomsae-contest-toggle', legacyBare:true, cta:'품새 대회 열기'}
    ]
  },
  '목요일': {
    kicker: '활동 선택',
    title: '오늘 목요일은 어떤 대결을 할까요?',
    sub: '원하는 활동 배너를 눌러 바로 설정 화면으로 들어가요.',
    badgePrefix: '',
    legacyAttr: 'data-thu-tab',
    items: [
      {id:'referee', icon:'📺', title:'심판 전광판', desc:'10개 경기장 점수를 심판 휴대폰과 실시간으로 연결해요.', tags:['10경기장','QR 심판 접속','라운드 타이머']},
      {id:'combo', icon:'🦶', title:'발차기 콤보', desc:'3동작 콤보를 뽑아 연속 발차기 미션에 도전해요.', tags:['3동작 뽑기','콤보 누적']},
      {id:'kick', icon:'🎯', title:'타격 · 파워 챌린지', desc:'휴대폰 센서로 횟수 챌린지·최고 파워전·청홍 파워전을 한 화면에서 즐겨요.', tags:['횟수 챌린지','최고 파워전','청·홍 파워전']},
      {id:'boss', icon:'🐉', title:'보스 격파', desc:'모두의 발차기를 모아 보스 체력을 깎아 격파해요.', tags:['협동 대결','보스 체력']},
      {id:'relay', icon:'🏃', title:'릴레이 대결', desc:'팀 릴레이 발차기로 먼저 결승선에 닿는 팀이 이겨요.', tags:['팀 릴레이','실시간 경주']},
      {id:'kickcount', icon:'🦵', title:'발차기 카운트', desc:'신호음에 맞춰 발차기 횟수를 세어 목표를 채워요.', tags:['횟수 카운트','목표 설정','프리셋']}
    ]
  }
};
let wednesdayContest = null;
function weekdayHubItems(day){ return WEEKDAY_HUBS[day]?.items || []; }
function resetWeekdayHub(day){
  if(WEEKDAY_HUBS[day] || day === '화요일') state.weekdayActivity[day] = 'hub';
  if(day === '목요일'){ thursdaySection = 'menu'; state.thursdayTab = 'referee'; }
  if(day === '수요일') window.DojangPoomsaeStudio?.resetMode?.();
}
function closeWednesdayActivity(){
  if(wednesdayContest){ wednesdayContest.destroy?.(); wednesdayContest = null; }
  window.DojangPoomsaeStudio?.close?.();
}
function weekdayLegacyAttrHtml(hub, item){
  const attr = item.legacyAttr || hub.legacyAttr;
  if(!attr) return '';
  return item.legacyBare ? ` ${attr}` : ` ${attr}="${esc(item.id)}"`;
}
function weekdayHubHtml(day){
  const hub = WEEKDAY_HUBS[day];
  if(!hub) return '';
  return `<section class="friday-hub weekday-hub" data-weekday-hub="${esc(day)}" data-hub-count="${hub.items.length}" aria-label="${esc(day)} 활동 선택">
    <div class="friday-hub-head weekday-hub-head"><div><h2>${esc(hub.title)}</h2><p>${esc(hub.sub)}</p></div></div>
    <div class="friday-banner-grid weekday-banner-grid">
      ${hub.items.map((item, i) => `<button type="button" class="friday-banner-card weekday-banner-card" data-weekday-choice="${esc(item.id)}"${weekdayLegacyAttrHtml(hub, item)}>
        <div class="friday-banner-top"><span class="friday-banner-icon" aria-hidden="true">${esc(item.icon)}</span></div>
        <div class="friday-banner-body">
          <h3>${esc(item.title)}</h3>
          <p>${esc(item.desc)}</p>
          <div class="friday-banner-tags">${item.tags.map(tag => `<span>${esc(tag)}</span>`).join('')}</div>
        </div>
        <div class="friday-banner-cta"><span>${esc(item.cta || item.title + ' 열기')}</span><i aria-hidden="true">→</i></div>
      </button>`).join('')}
    </div>
  </section>`;
}
function weekdaySubbarHtml(day, active){
  const hub = WEEKDAY_HUBS[day];
  if(!hub) return '';
  return `<div class="friday-subbar weekday-subbar" data-weekday-subbar="${esc(day)}"><button type="button" class="friday-back-btn weekday-back-btn" data-weekday-back>← ${esc(day)} 활동 선택</button><div class="friday-switch-pills weekday-switch-pills" role="tablist" aria-label="${esc(day)} 활동 전환">${hub.items.map(item => `<button type="button" data-weekday-switch="${esc(item.id)}"${weekdayLegacyAttrHtml(hub, item)} aria-pressed="${active === item.id}">${hub.items.length <= 6 ? esc(item.icon) + ' ' : ''}${esc(item.title)}</button>`).join('')}</div></div>`;
}
function wireWeekdayHub(container, day){
  container.querySelectorAll('[data-weekday-choice]').forEach(btn => {
    btn.onclick = () => openWeekdayActivity(day, btn.dataset.weekdayChoice);
  });
}
function wireWeekdaySubbar(container, day){
  container.querySelector('[data-weekday-back]')?.addEventListener('click', () => returnToWeekdayHub(day));
  container.querySelectorAll('[data-weekday-switch]').forEach(btn => {
    btn.addEventListener('click', () => {
      if(btn.dataset.weekdaySwitch === state.weekdayActivity[day]) return;
      openWeekdayActivity(day, btn.dataset.weekdaySwitch);
    });
  });
}
function returnToWeekdayHub(day){
  window.playGameSound?.('tap');
  state.weekdayActivity[day] = 'hub';
  if(day === '월요일'){ window.MondayLab?.close?.(); renderWeekdaySection(day); return; }
  if(day === '수요일'){ closeWednesdayActivity(); renderWeekdaySection(day); return; }
  if(day === '목요일'){ stopKickBoardTimer(); stopRoundTimer(); renderThursdayStudio(); return; }
  if(day === '화요일'){ chosenDay = '화요일'; showView('week'); }
}
function openWeekdayActivity(day, id){
  const item = weekdayHubItems(day).find(entry => entry.id === id);
  if(!item) return;
  window.playGameSound?.('tap');
  state.weekdayActivity[day] = id;
  if(day === '목요일'){
    if(state.thursdayTab === 'kick' && id !== 'kick') stopKickBoardTimer();
    if(id === 'kickcount'){
      // 이미 활동 화면(subbar)이 떠 있으면 pill 클릭 핸들러가 패널을 연다. 여기서 다시 렌더하면 클릭이 반복된다.
      if(document.querySelector('[data-weekday-subbar="목요일"] [data-ifirst-kick-count-tab]')) return;
      state.thursdayTab = 'referee';
      renderThursdayStudio();
      setTimeout(() => document.querySelector('[data-ifirst-kick-count-tab]')?.click(), 60);
      return;
    }
    state.thursdayTab = id;
    renderThursdayStudio();
    return;
  }
  if(day === '수요일' && id !== 'contest' && !wednesdayContest){
    // 스튜디오가 이미 떠 있으면 기존 탭 버튼을 눌러 장·범위 설정을 유지한다.
    const studioTab = document.querySelector(`#activityRoot .ps-nav [data-ps-tab="${id}"]`);
    if(studioTab){
      document.querySelectorAll('#activityRoot [data-weekday-switch]').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.weekdaySwitch === id)));
      studioTab.click();
      return;
    }
  }
  renderWeekdaySection(day);
}
function renderWeekdaySection(day){
  const r = $('#activityRoot');
  if(!r) return;
  if(day === '화요일'){
    // 화요일 수업 미정: 활동 배너 없이 빈 상태 안내만 남긴다.
    state.weekdayActivity[day] = 'hub';
    r.innerHTML = `<section class="tuesday-empty-stage weekday-empty" aria-label="화요일 수업 미정"><div class="weekday-empty-card"><h2>화요일 수업은 아직 미정이에요</h2><p>수업이 정해지면 이 화면에 활동이 표시돼요.</p></div></section>`;
    return;
  }
  if(!WEEKDAY_HUBS[day]) return;
  const activity = state.weekdayActivity[day] || 'hub';
  if(day === '월요일'){
    window.MondayLab?.close?.();
    if(activity === 'hub'){ r.innerHTML = weekdayHubHtml(day); wireWeekdayHub(r, day); return; }
    r.innerHTML = `${weekdaySubbarHtml(day, activity)}<div id="mondayLab" class="weekday-activity"></div>`;
    wireWeekdaySubbar(r, day);
    window.MondayLab?.mount(r.querySelector('#mondayLab'), {initialTab: activity, hideNav: true});
    return;
  }
  if(day === '수요일'){
    if(activity === 'hub'){ closeWednesdayActivity(); r.innerHTML = weekdayHubHtml(day); wireWeekdayHub(r, day); return; }
    if(activity === 'contest'){
      window.DojangPoomsaeStudio?.close?.();
      if(wednesdayContest){ wednesdayContest.destroy?.(); wednesdayContest = null; }
      r.innerHTML = `${weekdaySubbarHtml(day, activity)}<section class="ps-studio ps-contest-shell weekday-activity" aria-label="품새 대회 · QR 채점"><div id="poomsaeContestHost" class="ps-contest-host"></div></section>`;
      wireWeekdaySubbar(r, day);
      if(!window.PoomsaeContest){ toast('품새 대회 화면을 불러오지 못했어요. 새로고침해 주세요.'); return; }
      wednesdayContest = window.PoomsaeContest.mount(r.querySelector('#poomsaeContestHost'));
      return;
    }
    if(wednesdayContest){ wednesdayContest.destroy?.(); wednesdayContest = null; }
    r.innerHTML = `${weekdaySubbarHtml(day, activity)}<div id="wednesdayStudioHost" class="weekday-activity weekday-activity--wednesday"></div>`;
    wireWeekdaySubbar(r, day);
    window.DojangPoomsaeStudio?.mount(r.querySelector('#wednesdayStudioHost'), {tab: activity, onOpenContest: () => openWeekdayActivity('수요일', 'contest')});
    return;
  }
  state.weekdayActivity[day] = 'hub';
  r.innerHTML = weekdayHubHtml(day);
  wireWeekdayHub(r, day);
}
window.renderWeekdaySection = renderWeekdaySection;
window.openWeekdayActivity = openWeekdayActivity;

function showView(view){
  closeRoom();
  if(state.instrumentCleanup){state.instrumentCleanup();state.instrumentCleanup=null;}
  if(state.fridayCleanup){state.fridayCleanup();state.fridayCleanup=null;}
  if(!['home','week','timer','stopwatch','toolbox','drill','dodge','kick','instrument'].includes(view)) view='home';
  if(state.view==='drill') window.MondayDice?.close?.();
  if(state.view==='stopwatch') window.ToolStopwatch?.close?.();
  if(state.view==='week'){window.MondayLab?.close?.();closeWednesdayActivity();}
  if(isKickVisible()) stopKickBoardTimer();
  stopRoundTimer();
  stopDodgeTimer();
  if(state.view!==view){
    if(typeof pauseClocksForNavigation==='function') pauseClocksForNavigation();
    if(state.view==='toolbox'&&typeof stopClassToolSessions==='function')stopClassToolSessions();
  }
  state.view=view; const shell=document.querySelector('#app');shell.dataset.screen=view;
  if(view==='home')state.navigationContext='home';
  else if(view==='week')state.navigationContext='classroom';
  shell.dataset.context=state.navigationContext||'equipment';
  if(view==='week'||returnView==='week')shell.dataset.stage=String(stageDays.indexOf(chosenDay)+1);else delete shell.dataset.stage;
  applyScrollLayout();
  window.scrollTo(0,0);
  main.scrollTop=0;
  main.scrollLeft=0;
  if(view==='home'){returnView='home';renderHome();return}
  if(view==='week'){
    if(chosenDay==='목요일'){
      renderThursdayStudio();
      applyScrollLayout();
      return;
    }
    if(chosenDay==='금요일'){
      if(!state.draftChoiceIds.length) rollThreeChoices();
      main.innerHTML=`<div class="program-view">${dayHeaderShell('금요일')}<div id="activityRoot"></div></div>`;
      wireDaySwitcher(main);
      renderFridaySection();
      applyScrollLayout();
      return;
    }
    // 월·화·수: 허브 배너 또는 선택한 활동 화면(subbar 포함)을 같은 자리에서 그린다.
    main.innerHTML=`<div class="program-view" data-day="${esc(chosenDay)}" aria-label="${esc(chosenDay)} 수업">${dayHeaderShell(chosenDay)}<div id="activityRoot"></div></div>`;
    wireDaySwitcher(main);
    renderWeekdaySection(chosenDay);
    applyScrollLayout();
    return;
  }
  const fromDay=state.navigationContext==='classroom';
  const operations=state.navigationContext==='operations';
  const utility=['timer','stopwatch','drill','instrument','toolbox'].includes(view);
  const currentTool=view==='drill'?'dice':view==='instrument'?state.instrument:view==='toolbox'?(classTools.tab==='teams'?'random':classTools.tab):view;
  const topNav=utility?(operations?operationsNavHtml(currentTool):referenceToolNavHtml(currentTool)):'';
  const tuesdayTool=fromDay&&chosenDay==='화요일'&&utility&&state.weekdayActivity['화요일']!=='hub';
  main.innerHTML=`<div class="activity-view${utility?' utility-view':''}">${fromDay?dayHeaderShell(chosenDay)+(tuesdayTool?weekdaySubbarHtml('화요일',state.weekdayActivity['화요일']):''):`<div class="utility-topline"><button class="back-link" data-back>← ${operations?'출석 기록':'장비실'}</button>${topNav}</div>`}<div id="activityRoot"></div></div>`;
  const back=main.querySelector('[data-back]');
  if(back)back.onclick=()=>openRoom(operations?'operations':'equipment');
  if(fromDay)wireDaySwitcher(main);
  if(tuesdayTool)wireWeekdaySubbar(main,'화요일');
  bindReferenceToolNav(main);
  bindOperationsNav(main);
  if(view==='dodge'){renderRoyFridayDodge();return;}
  if(view==='stopwatch'){window.ToolStopwatch?.mount($('#activityRoot'));return;}
  if(view==='instrument'){
    if(state.instrument==='vehicle'){
      const cleanup=window.DojangVehicleTracker?.mount($('#activityRoot'));
      state.instrumentCleanup=typeof cleanup==='function'?cleanup:()=>cleanup?.close?.();
      return;
    }
    if(state.instrument==='wifi'){
      const cleanup=window.DojangWifiQr?.mount($('#activityRoot'));
      state.instrumentCleanup=typeof cleanup==='function'?cleanup:()=>cleanup?.close?.();
      return;
    }
    if(state.instrument==='timeline'){
      const cleanup=window.DojangAnnualTimeline?.mount($('#activityRoot'));
      state.instrumentCleanup=typeof cleanup==='function'?cleanup:()=>cleanup?.close?.();
      return;
    }
    const records=state.instrument==='records';
    const result=records?window.MondayRecords?.mount($('#activityRoot')):window.MondayGames?.mount($('#activityRoot'),{mode:'equipment',equipment:true,tab:state.instrument});
    state.instrumentCleanup=typeof result==='function'?result:()=>result?.close?.();return;
  }
  if(view==='toolbox')classTools.utility=null;
  ({timer:drawTimer,drill:drawDrill,kick:drawKick,toolbox:renderClassTools})[view]();
}

function decorateHome(){
  const current=main.querySelector(`[data-open-day="${todayDay}"]`);
  if(current){current.classList.add('is-today');}
  const code=$('#sessionCode');if(code)code.textContent=connectionLabel;
}
function renderHome(){main.innerHTML=homeMarkup;decorateHome();}

function drawTimer(){
  const r=$('#activityRoot');if(!r)return;
  if(state.timer.running)state.timer.left=Math.ceil(classClockRemaining(state.timer)/1000);
  const elapsed=Math.max(0,state.timer.total-state.timer.left),progress=Math.min(100,elapsed/Math.max(1,state.timer.total)*100);
  r.innerHTML=`<section class="timer-screen reference-timer" aria-label="수업 타이머"><div class="rt-display"><span class="rt-label">수업 타이머 · 카운트다운</span><div class="timer-mode">${state.timer.mode==='운동'?'운동 시간':'휴식 시간'}</div><div class="timer-value" id="timerValue">${fmt(state.timer.left)}</div><div class="timer-progress" id="timerProgressTrack" role="progressbar" aria-label="경과 시간" aria-valuemin="0" aria-valuemax="${state.timer.total}" aria-valuenow="${elapsed}"><span id="timerProgress" style="width:${progress}%"></span></div><div class="timer-progress-caption"><span id="timerElapsed">경과 ${fmt(elapsed)}</span><span>전체 ${fmt(state.timer.total)}</span></div></div><aside class="rt-settings"><div class="timer-controls"><button class="primary" data-action="toggle">${state.timer.running||state.timer.preparing?'일시정지':state.timer.left<=0?'다시 시작':state.timer.left<state.timer.total?'계속하기':'시작'}</button><button data-action="reset">리셋</button></div><div class="timer-presets">${[10,30,60,90,120,180,300].map(s=>`<button data-preset="${s}" class="${state.timer.total===s?'selected':''}">${s===90?'1분 30초':s<60?s+'초':s/60+'분'}</button>`).join('')}</div><div class="rt-custom"><label>직접 입력 <span><input id="timerMinutes" type="number" min="0" max="99" value="${Math.floor(state.timer.total/60)}" inputmode="numeric" aria-label="타이머 분"> 분 <input id="timerSeconds" type="number" min="0" max="59" value="${state.timer.total%60}" inputmode="numeric" aria-label="타이머 초"> 초</span></label><button id="timerApply">맞추기</button></div><div class="mode-toggle"><button data-mode="운동" class="${state.timer.mode==='운동'?'selected':''}">운동 시간</button><button data-mode="휴식" class="${state.timer.mode==='휴식'?'selected':''}">휴식 시간</button><span class="rt-adjust"><button data-action="minus">− 30초</button><button data-action="plus">+ 30초</button></span></div><p class="rt-audio-note">준비 음성 후 2초 뒤 시작 안내와 함께 측정<br>끝나면 큰 부저음으로 알려요.</p></aside></section>`;
  r.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{state.timer.mode=b.dataset.mode;drawTimer()});
  state.timer.node=r.querySelector('#timerValue');
  r.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{stopTimer();state.timer.hasStarted=false;state.timer.total=state.timer.left=+b.dataset.preset;drawTimer()});
  r.querySelector('[data-action="toggle"]').onclick=toggleTimer;
  r.querySelector('[data-action="reset"]').onclick=()=>{stopTimer();state.timer.hasStarted=false;state.timer.left=state.timer.total;state.timer.remainingMs=state.timer.total*1000;drawTimer()};
  r.querySelector('[data-action="plus"]').onclick=()=>adjustTimer(30);
  r.querySelector('[data-action="minus"]').onclick=()=>adjustTimer(-30);
  r.querySelector('#timerApply').onclick=()=>{const minutes=Number(r.querySelector('#timerMinutes').value),seconds=Number(r.querySelector('#timerSeconds').value);if(!Number.isInteger(minutes)||minutes<0||minutes>99||!Number.isInteger(seconds)||seconds<0||seconds>59||minutes*60+seconds<1){toast('분은 0~99, 초는 0~59로 입력해 주세요.');return;}stopTimer();state.timer.remainingMs=null;state.timer.hasStarted=false;state.timer.total=state.timer.left=minutes*60+seconds;drawTimer();};
}
function fmt(n){n=Math.max(0,Math.floor(Number(n)||0));return `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`}
function adjustTimer(delta){const timer=state.timer,remainingMs=Math.max(5000,classClockRemaining(timer)+delta*1000);timer.remainingMs=remainingMs;timer.left=Math.ceil(remainingMs/1000);timer.total=delta>0?timer.total+delta:timer.left;if(timer.running)setClassClockDeadline(timer,remainingMs);drawTimer()}
function stopTimer(quiet=false){cancelClockPreparation(state.timer);if(state.timer.running){state.timer.remainingMs=classClockRemaining(state.timer);state.timer.left=Math.ceil(state.timer.remainingMs/1000)}clearInterval(state.timer.handle);state.timer.handle=null;state.timer.running=false;state.timer.deadline=0;state.timer.monotonicDeadline=null;window.DojangBGM?.stop?.();if(!quiet)window.clockAudio?.stop()}
function toggleTimer(){
  const timer=state.timer;
  if(timer.running||timer.preparing){stopTimer();drawTimer();return}
  if(timer.left<=0){timer.left=timer.total;timer.hasStarted=false;drawTimer()}
  const node=$('#timerValue'),button=$('[data-action="toggle"]');
  const paint=()=>paintClockButton(button,timer,timer.hasStarted?'계속하기':'시작하기');
  beginClockMeasurement(timer,timer.left,{
    startOnSpeechBegin:true,
    isCurrent:()=>state.view==='timer'&&node?.isConnected&&$('#timerValue')===node&&$('[data-action="toggle"]')===button,
    paint,onStart:()=>{
      clearInterval(timer.handle);timer.running=true;setClassClockDeadline(timer,timer.remainingMs??timer.left*1000);node.textContent=fmt(timer.left);
      timer.handle=setInterval(()=>{
        const v=$('#timerValue');if(state.view!=='timer'||!v||v!==timer.node){stopTimer();return}
        const left=Math.ceil(classClockRemaining(timer)/1000);if(left===timer.left)return;
        timer.left=left;v.textContent=fmt(left);window.clockAudio?.tick(left);
        const elapsed=Math.max(0,timer.total-left),bar=$('#timerProgress'),track=$('#timerProgressTrack'),label=$('#timerElapsed');
        if(bar)bar.style.width=`${Math.min(100,elapsed/Math.max(1,timer.total)*100)}%`;if(track)track.setAttribute('aria-valuenow',String(elapsed));if(label)label.textContent=`경과 ${fmt(elapsed)}`;
        if(left<=0){stopTimer(true);timer.hasStarted=false;bell();drawTimer();toast('짝짝! 시간이 끝났어요.');window.showIfirstResultPopup?.($('.reference-timer .rt-display'),'시간 종료!',timer.mode==='운동'?'운동 시간이 끝났어요!':'휴식 시간이 끝났어요!','#f59e0b',()=>{state.timer.hasStarted=false;state.timer.left=state.timer.total;state.timer.remainingMs=state.timer.total*1000;drawTimer()})}
      },100);
    }
  });
}
function bell(message='시간 종료!'){window.clockAudio?.end(message)}
function pauseClocksForNavigation(quiet=false){stopTimer(true);stopKickBoardTimer();stopRoundTimer();stopDodgeTimer();window.pauseDodgeClock?.(true);window.pauseDayClocks?.(true);window.MondayLab?.close?.();if(typeof stopClassToolSessions==='function')stopClassToolSessions();if(!quiet)window.clockAudio?.stop()}
window.pauseClocksForNavigation=pauseClocksForNavigation;

if(typeof MutationObserver!=='undefined')new MutationObserver(()=>{
  if((state.timer.running||state.timer.preparing)&&(state.view!=='timer'||!state.timer.node?.isConnected||$('#timerValue')!==state.timer.node))stopTimer();
  window.cleanupDayClocks?.();window.cleanupClassClocks?.();
  applyScrollLayout();
}).observe(main,{childList:true,subtree:true});

window.addEventListener('beforeunload',()=>pauseClocksForNavigation());
window.addEventListener('resize',applyScrollLayout,{passive:true});
window.addEventListener('orientationchange',applyScrollLayout,{passive:true});
document.addEventListener('fullscreenchange',applyScrollLayout);
function drawDrill(){
  const result=window.MondayDice.mount($('#activityRoot'));
  state.instrumentCleanup=typeof result==='function'?result:()=>result?.close?.();
}
function referenceToolNavHtml(current){
  return `<nav class="reference-tool-nav" aria-label="장비실"><strong>장비실</strong>${[['timer','타이머'],['stopwatch','스톱워치'],['dice','주사위'],['random','추첨·조편성'],['signal','반응 도전'],['bomb','폭탄 게임'],['vehicle','차량 추적'],['wifi','와이파이 QR']].map(([id,title])=>`<button type="button" data-reference-tool="${id}" aria-pressed="${id===current}">${title}</button>`).join('')}</nav>`;
}
function bindReferenceToolNav(host){host.querySelectorAll('[data-reference-tool]').forEach(button=>button.onclick=()=>window.openToolboxUtility(button.dataset.referenceTool,{context:'equipment'}));}
window.referenceToolNavHtml=referenceToolNavHtml;
window.bindReferenceToolNav=bindReferenceToolNav;
function operationsNavHtml(current){
  return `<nav class="reference-tool-nav operations-nav" aria-label="출석 기록">${[['attendance','출석 체크'],['facequeue','얼굴출석 대기'],['spec','스펙쌓기'],['records','줄넘기 기록실'],['timeline','연간 타임라인'],['kiosk','입구 키오스크']].map(([id,title])=>`<button type="button" data-operation="${id}" aria-pressed="${id===current}">${title}</button>`).join('')}</nav>`;
}
function bindOperationsNav(host){host.querySelectorAll('[data-operation]').forEach(button=>button.onclick=()=>window.openClassTool(button.dataset.operation));}
window.operationsNavHtml=operationsNavHtml;
window.bindOperationsNav=bindOperationsNav;
window.openToolboxUtility=(kind,options={})=>{
  if(kind==='interval')return window.openMondayProgram('interval');
  if(kind==='games')kind='signal';
  if(!['timer','stopwatch','dice','random','signal','bomb','vehicle','wifi'].includes(kind))return;
  state.navigationContext=options.context||(state.navigationContext==='classroom'&&state.view!=='home'?'classroom':'equipment');
  returnView='home';
  if(kind==='dice')showView('drill');
  else if(kind==='timer'||kind==='stopwatch')showView(kind);
  else if(['signal','bomb','vehicle','wifi'].includes(kind)){state.instrument=kind;showView('instrument');}
  else if(kind==='random'){classTools.tab='teams';showView('toolbox');classTools.utility='random';}
};
window.openClassroomDay=(day)=>{
  if(!stageDays.includes(day))return;
  chosenDay=day;returnView='home';
  resetWeekdayHub(day);
  if(day==='금요일'){state.fridayActivity='hub';state.dodgeEditorOpen=false;state.dodgePlaying=false;state.dodgeStage='setup';rollThreeChoices();}
  showView('week');
};
window.openClassTool=(tab)=>{
  if(tab==='teams')return window.openToolboxUtility('random',{context:'equipment'});
  if(tab==='kiosk'){location.href='/face-kiosk';return;}
  if(!['attendance','facequeue','spec','records','timeline'].includes(tab))return;
  state.navigationContext='operations';returnView='home';
  if(tab==='records'||tab==='timeline'){state.instrument=tab;showView('instrument');return;}
  classTools.utility=null;classTools.tab=tab;showView('toolbox');
};
window.openMondayProgram=(tab)=>{
  if(tab==='records')return window.openClassTool('records');
  if(!weekdayHubItems('월요일').some(item=>item.id===tab))tab='interval';
  chosenDay='월요일';returnView='home';
  state.weekdayActivity['월요일']=tab;
  showView('week');
};

/* One folder launcher. Every card opens an existing implementation. */
const roomCatalog={
 equipment:{title:'장비실',subtitle:'필요한 도구를 꺼내 바로 시작해요.',cards:[
  ['타이머','시간을 정하고 수업에 집중해요.','timer','#f7be30','tool:timer'],
  ['스톱워치','시간과 도착 순서를 기록해요.','watch','#4285ff','tool:stopwatch'],
  ['주사위','숫자와 운동을 재미있게 뽑아요.','grid','#2cbe7c','tool:dice'],
  ['추첨·조편성','추첨과 조편성을 한곳에서.','tools','#a871ed','tool:random'],
  ['반응 도전','신호와 미션에 맞춰 빠르게 반응해요.','star','#ffa654','tool:signal'],
  ['폭탄 게임','실물 도구를 옆 친구에게 전달해요. 무작위로 터지면 들고 있는 친구가 미션을 해요.','ball','#f28fb7','tool:bomb'],
  ['차량 위치 추적','등록된 차량을 선택해 큰 지도에서 실시간 위치와 거리를 확인해요.','bus','#34d399','tool:vehicle'],
  ['초등관 와이파이 QR','인터넷 없는 아이들 휴대폰을 QR 수업용 와이파이에 바로 연결해요.','grid','#0ea5e9','tool:wifi']]},
 classroom:{title:'수업 프로그램',subtitle:'오늘의 요일을 고르면 수업이 열려요.',cards:[
  ['월요일','인터벌 · 셔틀런 · 운동 룰렛 · 왕중왕전','shoe','#a871ed','day:월요일'],
  ['화요일','수업 미정','watch','#f7be30','day:화요일'],
  ['수요일','기본 동작 · 품새 배우기 · 듣고 맞추기','gi','#55c9e8','day:수요일'],
  ['목요일','실시간 전광판 · 콤보 · 타격 챌린지','helm','#ff9158','day:목요일'],
  ['금요일','능력 피구 · 몸으로 말해요','ball','#f97316','day:금요일']]},
 operations:{title:'출석 기록',subtitle:'같은 명단으로 출석과 성장을 함께 관리해요.',cards:[
  ['출석 체크','출석부를 불러오고 수업 타임별로 체크해요.','tools','#ff9158','class:attendance'],
  ['얼굴출석 대기','입구에서 도착한 친구들을 수업부에 배정해요.','grid','#55c9e8','class:facequeue'],
  ['스펙쌓기','아이들의 체력과 성장 기록을 모아요.','star','#f7be30','class:spec'],
  ['줄넘기 기록실','측정 · 개인 최고 · 검색과 순위를 한곳에서.','shoe','#2cbe7c','class:records'],
  ['연간 타임라인','월별 프로그램·행사 계획과 참여 인원을 한눈에 기록해요.','star','#38bdf8','class:timeline'],
  ['입구 키오스크','입구 기기에서 얼굴 등록과 출석을 시작해요.','gi','#a871ed','class:kiosk']]}
};
let roomReturnFocus=null;
function closeRoom(){
 const overlay=document.getElementById('roomOverlay');if(!overlay||overlay.hidden)return;
 overlay.hidden=true;overlay.replaceChildren();document.body.classList.remove('room-is-open');roomReturnFocus?.focus?.();roomReturnFocus=null;
}
function openRoom(id){
 const room=roomCatalog[id],overlay=document.getElementById('roomOverlay');if(!room||!overlay)return;
 roomReturnFocus=document.activeElement;
 overlay.innerHTML=`<div class="room-backdrop" data-room-close></div><section class="room-dialog" role="dialog" aria-modal="true" aria-labelledby="roomDialogTitle" tabindex="-1"><header class="room-dialog-heading"><div><span class="room-eyebrow">아이퍼스트 플레이룸</span><h2 id="roomDialogTitle">${esc(room.title)}</h2><p>${esc(room.subtitle)}</p></div><button type="button" class="room-close" data-room-close aria-label="폴더 닫기">닫기 ×</button></header><div class="room-choice-grid">${room.cards.map(([title,desc,icon,color,action])=>`<button type="button" class="folder-card room-choice" data-room-action="${esc(action)}" style="--folder-accent:${color}"><span class="folder-card-head"><span class="folder-icon"><svg class="glyph" aria-hidden="true"><use href="/stage-icons.svg#${icon}"></use></svg></span><span class="folder-open-dot" aria-hidden="true">→</span></span><strong>${esc(title)}</strong><span class="folder-description">${esc(desc)}</span><span class="folder-footer"><span>열기</span><i aria-hidden="true">→</i></span></button>`).join('')}</div></section>`;
 overlay.hidden=false;document.body.classList.add('room-is-open');overlay.querySelector('.room-dialog').focus();
 overlay.querySelectorAll('[data-room-close]').forEach(b=>b.onclick=closeRoom);
 overlay.querySelectorAll('[data-room-action]').forEach(b=>b.onclick=()=>{
  const value=b.dataset.roomAction,index=value.indexOf(':'),kind=value.slice(0,index),target=value.slice(index+1);closeRoom();
  if(kind==='tool')window.openToolboxUtility(target,{context:'equipment'});
  else if(kind==='day')window.openClassroomDay(target);
  else if(kind==='class')window.openClassTool(target);
  else if(kind==='monday')window.openMondayProgram(target);
  else if(kind==='thursday'){chosenDay='목요일';returnView='home';state.weekdayActivity['목요일']=target;state.thursdayTab=target;showView('week');}
  else if(kind==='url')location.href=target;
 });
}
document.addEventListener('keydown',event=>{
 const overlay=document.getElementById('roomOverlay');if(!overlay||overlay.hidden)return;
 if(event.key==='Escape'){event.preventDefault();closeRoom();}
 if(event.key==='Tab'){
  const buttons=[...overlay.querySelectorAll('button')],first=buttons[0],last=buttons[buttons.length-1];
  if(event.shiftKey&&(document.activeElement===first||document.activeElement===overlay.querySelector('.room-dialog'))){event.preventDefault();last?.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
 }
});

/* ===== 금요일 능력 피구 ===== */
/* ===== 금요일 활동 선택 배너 (능력 피구 · 몸으로 말해요) ===== */
function fridaySubbarHtml(active){
  return `<div class="friday-subbar"><button type="button" class="friday-back-btn" data-friday-back>← 금요일 활동 선택</button><div class="friday-switch-pills" role="tablist" aria-label="금요일 게임 전환"><button type="button" data-friday-switch="dodge" aria-pressed="${active==='dodge'}">🏐 능력 피구</button><button type="button" data-friday-switch="charades" aria-pressed="${active==='charades'}">🎭 몸으로 말해요</button></div></div>`;
}
function wireFridaySubbar(container){
  container.querySelector('[data-friday-back]')?.addEventListener('click',()=>{
    stopDodgeTimer();state.dodgePlaying=false;state.dodgeEditorOpen=false;state.dodgeStage='setup';
    state.fridayActivity='hub';renderFridaySection();
  });
  container.querySelectorAll('[data-friday-switch]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const target=btn.dataset.fridaySwitch;
      if(target===state.fridayActivity)return;
      stopDodgeTimer();state.dodgePlaying=false;state.dodgeEditorOpen=false;state.dodgeStage='setup';
      state.fridayActivity=target;renderFridaySection();
    });
  });
}
function renderFridaySection(){
  if(state.fridayCleanup){state.fridayCleanup();state.fridayCleanup=null;}
  const r=$('#activityRoot');if(!r)return;
  if(state.fridayActivity==='dodge'){
    renderRoyFridayDodge();
    return;
  }
  if(state.fridayActivity==='charades'){
    r.innerHTML=`${fridaySubbarHtml('charades')}<div id="fridayCharadesMount"></div>`;
    wireFridaySubbar(r);
    const mountEl=r.querySelector('#fridayCharadesMount');
    if(window.DojangCharades) state.fridayCleanup=window.DojangCharades.mount(mountEl);
    else mountEl.textContent='몸으로 말해요 화면을 불러오지 못했어요. 새로고침해 주세요.';
    return;
  }
  r.innerHTML=`<section class="friday-hub" aria-label="금요일 활동 선택">
    <div class="friday-hub-head"><div><h2>오늘 금요일은 어떤 게임을 할까요?</h2><p>원하는 게임 배너를 눌러 바로 시작해요.</p></div></div>
    <div class="friday-banner-grid">
      <button type="button" class="friday-banner-card" data-friday-choice="dodge">
        <div class="friday-banner-top"><span class="friday-banner-icon" aria-hidden="true">🏐</span></div>
        <div class="friday-banner-body">
          <h3>능력 피구</h3>
          <p>카드 3장 중 오늘의 능력을 골라 겨뤄요.</p>
          <div class="friday-banner-tags"><span>능력 카드 추첨</span><span>대형 경기 타이머</span><span>능력 편집</span></div>
        </div>
        <div class="friday-banner-cta"><span>능력 피구 열기</span><i aria-hidden="true">→</i></div>
      </button>
      <button type="button" class="friday-banner-card" data-friday-choice="charades">
        <div class="friday-banner-top"><span class="friday-banner-icon" aria-hidden="true">🎭</span></div>
        <div class="friday-banner-body">
          <h3>몸으로 말해요</h3>
          <p>온몸으로 설명하고 맞춰요.</p>
          <div class="friday-banner-tags"><span>큰 화면 · 폰 머리 모드</span><span>주제 직접 추가</span><span>정답·패스 연출</span></div>
        </div>
        <div class="friday-banner-cta"><span>몸으로 말해요 열기</span><i aria-hidden="true">→</i></div>
      </button>
    </div>
  </section>`;
  r.querySelectorAll('[data-friday-choice]').forEach(btn=>{
    btn.onclick=()=>{
      window.playGameSound?.('tap');
      state.fridayActivity=btn.dataset.fridayChoice;
      if(state.fridayActivity==='dodge'){state.dodgeEditorOpen=false;state.dodgePlaying=false;state.dodgeStage='setup';rollThreeChoices();}
      renderFridaySection();
    };
  });
}

function stopDodgeTimer(){
  const active=state.dodgeTimerPreparing||state.dodgeTimerRunning;
  state.dodgeTimerGeneration++;
  if(state.dodgeTimerRunning&&state.dodgeTimerDeadline){
    state.dodgeTimerRemainingMs=Math.max(0,state.dodgeTimerDeadline-Date.now());
    state.dodgeTimerLeft=Math.ceil(state.dodgeTimerRemainingMs/1000);
  }
  const cancel=state.dodgeTimerCancel;
  state.dodgeTimerCancel=null;
  state.dodgeTimerPreparing=false;
  state.dodgeTimerPhase='';
  if(typeof cancel==='function')cancel();
  clearInterval(state.dodgeTimerHandle);
  state.dodgeTimerHandle=null;
  state.dodgeTimerRunning=false;
  state.dodgeTimerDeadline=0;
  window.DojangBGM?.stop?.();
  if(active)window.clockAudio?.stop?.();
}
function rollThreeChoices(withShuffleAnim=false){
  const pool = state.dodgePowers.filter(p => p.enabled !== false);
  const src = pool.length >= 3 ? [...pool] : [...state.dodgePowers];
  for(let i=src.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [src[i],src[j]]=[src[j],src[i]];
  }
  state.draftChoiceIds = src.slice(0,3).map(x=>x.id);
  state.dodgeRevealedIds = [];
  state.dodgeJustFlippedId = null;
  state.dodgeJustSelectedId = null;
  state.currentPowerId = null;
  state.dodgeShuffling = Boolean(withShuffleAnim);
}
function timerVoiceToggleButtonHtml(){
  const on = typeof window.isTimerCountVoiceOn === 'function' ? window.isTimerCountVoiceOn() : true;
  return `<button type="button" class="ifirst-timer-voice-btn" data-timer-voice-toggle aria-pressed="${on}">${on ? '🔊 숫자 음성 켜짐' : '🔇 숫자 음성 꺼짐'}</button>`;
}
function startDodgeMatch(resume=false){
  if(state.dodgeTimerRunning||state.dodgeTimerPreparing)return;
  stopDodgeTimer();
  const generation=state.dodgeTimerGeneration;
  if(!resume||state.dodgeTimerLeft<=0){
    state.dodgeTimerLeft=Math.max(1,state.dodgeTimerSec);
    state.dodgeTimerRemainingMs=null;
  }
  state.dodgePlaying=true;
  window.playGameSound?.('levelUp');
  setTimeout(()=>window.triggerGameFx?.('confetti',document.querySelector('.dodge-match')),120);
  state.dodgeTimerPreparing=true;
  state.dodgeTimerPhase='ready';
  state.dodgeTimerGapLeft=2;
  renderRoyFridayDodge();
  const current=()=>state.dodgePlaying&&state.dodgeTimerPreparing&&state.dodgeTimerGeneration===generation;
  const callbacks={
    gapMs:2000,
    onPhase(phase){
      if(!current())return;
      state.dodgeTimerPhase=phase;
      renderRoyFridayDodge();
    },
    onGapTick(left){
      if(!current()||left===state.dodgeTimerGapLeft)return;
      state.dodgeTimerGapLeft=left;
      renderRoyFridayDodge();
    },
    onStart(){
      if(!current())return;
      state.dodgeTimerPreparing=false;
      state.dodgeTimerCancel=null;
      state.dodgeTimerPhase='';
      state.dodgeTimerRunning=true;
      window.DojangBGM?.play?.('dodge');
      const duration=state.dodgeTimerRemainingMs??state.dodgeTimerLeft*1000;
      state.dodgeTimerDeadline=Date.now()+duration;
      renderRoyFridayDodge();
      state.dodgeTimerHandle=setInterval(()=>{
        if(state.dodgeTimerGeneration!==generation||!state.dodgeTimerRunning||!state.dodgePlaying)return;
        const left=Math.max(0,Math.ceil((state.dodgeTimerDeadline-Date.now())/1000));
        if(left===state.dodgeTimerLeft)return;
        state.dodgeTimerLeft=left;
        window.clockAudio?.tick?.(left);
        if(left<=0){stopDodgeTimer();if(typeof window.playDodgeEndBuzzer==='function')window.playDodgeEndBuzzer();else window.playGameSound?.('whistleLong');}
        updateDodgeMatchStage();
      },100);
    }
  };
  let cancel;
  try{
    if(typeof window.clockAudio?.prepare==='function')cancel=window.clockAudio.prepare(state.dodgeTimerLeft,callbacks);
  }catch(_){window.clockAudio?.stop?.();}
  if(typeof cancel!=='function'&&current()){
    // Missing audio still keeps ready -> two seconds of silence -> start staging.
    const timers=[];
    timers.push(setTimeout(()=>{
      if(!current())return;
      callbacks.onPhase('gap');
      timers.push(setTimeout(()=>{if(current())callbacks.onGapTick(1);},1000));
      timers.push(setTimeout(()=>{
        if(!current())return;
        callbacks.onPhase('start');
        timers.push(setTimeout(callbacks.onStart,1010));
      },2000));
    },1020));
    cancel=()=>timers.forEach(clearTimeout);
  }
  if(current())state.dodgeTimerCancel=cancel;
  else if(state.dodgeTimerGeneration!==generation&&typeof cancel==='function')cancel();
}
function dodgeMatchStatus(){
  if(state.dodgeTimerPreparing){
    if(state.dodgeTimerPhase==='gap')return `준비 완료 · ${state.dodgeTimerGapLeft}초 후 시작 안내`;
    return state.dodgeTimerPhase==='start'?'시작! · 안내가 끝나면 경기 시간이 흘러요':'준비 · 양팀 모두 자리를 잡아요';
  }
  return state.dodgeTimerRunning?(state.dodgeTimerLeft<=10?'마지막 10초 · 끝까지 집중!':'경기 진행 중 · 능력을 함께 활용해요'):state.dodgeTimerLeft<=0?'경기 종료 · 멋진 승부였어요!':'일시정지 · 준비되면 계속하기';
}
function updateDodgeMatchStage(){
  const stage=$('#activityRoot')?.querySelector('.dodge-match');
  if(!stage)return;
  stage.dataset.state=state.dodgeTimerPreparing?'preparing':state.dodgeTimerRunning?(state.dodgeTimerLeft<=10?'final':'playing'):state.dodgeTimerLeft<=0?'ended':'paused';
  const clock=stage.querySelector('.dodge-match-clock');
  if(clock)clock.textContent=fmt(state.dodgeTimerLeft);
  const status=stage.querySelector('.dodge-match-status');
  const statusText=dodgeMatchStatus();
  if(status&&status.textContent!==statusText)status.textContent=statusText;
  const progress=stage.querySelector('.dodge-match-progress');
  if(progress){
    progress.style.setProperty('--dodge-progress',`${Math.max(0,Math.min(100,state.dodgeTimerLeft/state.dodgeTimerSec*100))}%`);
    progress.setAttribute('aria-valuenow',String(state.dodgeTimerLeft));
  }
  const toggle=stage.querySelector('#dodgeStartBtn');
  if(toggle)toggle.textContent=state.dodgeTimerRunning||state.dodgeTimerPreparing?'일시정지':state.dodgeTimerLeft<=0?'다시 시작':'계속하기';
}
function resetDodgeMatch(){
  stopDodgeTimer();
  state.dodgeTimerLeft=state.dodgeTimerSec;
  state.dodgeTimerRemainingMs=null;
  if(state.dodgePlaying)renderRoyFridayDodge();
}
function getActiveDodgePower(){
  return state.dodgePowers.find(p=>p.id===state.currentPowerId) || state.dodgePowers[0] || DEFAULT_DODGE_POWERS[0];
}

function renderRoyFridayDodgeEditor(r){
  const showBar=state.view==='week'&&chosenDay==='금요일';
  r.innerHTML=`${showBar?fridaySubbarHtml('dodge'):''}<div id="powerEditorMount"></div>`;
  if(showBar) wireFridaySubbar(r);
  const finish=()=>{state.dodgeEditorOpen=false;state.draftChoiceIds=[];state.dodgeStage='setup';renderRoyFridayDodge();};
  window.DodgeEditor.mount(r.querySelector('#powerEditorMount'),{
    cards:window.DodgePowerStore.list(),
    onSave:cards=>{window.DodgePowerStore.save(cards);toast('능력 목록을 저장했어요.');finish();},
    onReset:()=>{window.DodgePowerStore.reset();toast('기본 능력으로 되돌렸어요.');finish();},
    onCancel:finish
  });
}

// v55: 능력 피구 큰화면에서 나가기(버튼·Esc)를 누르면 카드/경기 화면이 아니라 처음 설정 화면으로 돌아간다.
if(!window.__dodgeExitToSetupBound){
  window.__dodgeExitToSetupBound = true;
  const dodgeExitToSetup = () => {
    if(!document.querySelector('#activityRoot .roy-friday-dodge, #activityRoot .dodge-match')) return;
    if(state.dodgeStage !== 'cards' && !state.dodgePlaying) return;
    stopDodgeTimer(); state.dodgePlaying = false; state.dodgeEditorOpen = false; state.dodgeStage = 'setup';
    renderRoyFridayDodge();
  };
  document.addEventListener('click', e => { if(e.target?.closest?.('#dojangFocusExitBtn')) dodgeExitToSetup(); }, true);
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && document.body.classList.contains('dojang-focus-mode')) dodgeExitToSetup(); }, true);
}
function renderRoyFridayDodge(){
  const r=$('#activityRoot');if(!r)return;
  if(state.dodgeEditorOpen){renderRoyFridayDodgeEditor(r);return;}
  if(!state.draftChoiceIds.length) rollThreeChoices();

  const chosenPower = state.currentPowerId ? state.dodgePowers.find(item => item.id === state.currentPowerId) : null;
  const p = chosenPower || getActiveDodgePower();
  const tm = TIER_META[p.tier] || TIER_META.fun;
  const threeCards = state.draftChoiceIds
    .map(id => state.dodgePowers.find(item => item.id === id))
    .filter(Boolean);

  if(state.dodgePlaying){
    const showBar=state.view==='week'&&chosenDay==='금요일';
    r.innerHTML=`${showBar?fridaySubbarHtml('dodge'):''}<section class="dodge-match dodge-match-arcade ${state.dodgeTimerLeft<=10&&state.dodgeTimerRunning?'is-final-countdown':''}" aria-label="능력 피구 경기장">
      <div class="dodge-arcade-versus" aria-hidden="true"><span class="dodge-vs-blue">🔵 청팀</span><strong class="dodge-vs-emblem">⚡ VS ⚡</strong><span class="dodge-vs-red">🔴 홍팀</span></div>
      <header><span>🔥 DODGE ARENA · SPECIAL ABILITY MATCH</span><h2>능력 피구 배틀!</h2></header>
      <p class="dodge-match-status" role="status">${esc(dodgeMatchStatus())}</p>
      <div class="dodge-match-clock" role="timer" aria-label="남은 경기 시간">${fmt(state.dodgeTimerLeft)}</div>
      <div class="dodge-match-progress" role="progressbar" aria-label="남은 경기 시간" aria-valuemin="0" aria-valuemax="${state.dodgeTimerSec}" aria-valuenow="${state.dodgeTimerLeft}"><span></span></div>
      <article class="dodge-active-power dodge-power-holo" style="--power:${tm.border}"><span class="dodge-power-ribbon">✨ 이번 판 양팀 공통 특수 능력 ✨</span><h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p></article>
      <div class="dodge-match-actions"><button type="button" id="dodgeStartBtn">일시정지</button><button type="button" id="dodgeResetMatchBtn">경기 시간 초기화</button><button type="button" id="dodgeStopMatchBtn">경기 종료 · 설정으로</button>${timerVoiceToggleButtonHtml()}</div>
    </section>`;
    if(showBar) wireFridaySubbar(r);
    window.syncTimerVoiceControls?.();
    updateDodgeMatchStage();
    $('#dodgeStartBtn').onclick=()=>{
      if(state.dodgeTimerRunning||state.dodgeTimerPreparing){stopDodgeTimer();updateDodgeMatchStage();}
      else startDodgeMatch(true);
    };
    $('#dodgeResetMatchBtn').onclick=resetDodgeMatch;
    $('#dodgeStopMatchBtn').onclick=()=>{stopDodgeTimer();state.dodgePlaying=false;state.dodgeStage='setup';window.DojangFocusStage?.exit?.();renderRoyFridayDodge();};
    return;
  }
  const showBar=state.view==='week'&&chosenDay==='금요일';
  // 1단계 설정: 시간 설정 + 능력 편집을 바로 보여 주고, 피구 시작을 누르면
  // 큰화면으로 전환해 카드 3장을 뽑는다. 카드를 고른 뒤 큰화면의 시작을
  // 눌러야 타이머 준비가 시작된다(몸으로 말해요식 흐름).
  if(state.dodgeStage!=='cards'){
    state.dodgeStage='setup';
    r.innerHTML=`${showBar?fridaySubbarHtml('dodge'):''}<section class="roy-friday-dodge dp-lab dodge-setup" aria-label="능력 피구 설정"><header class="dodge-ready-heading"><div><h2 class="roy-power-heading">능력 피구</h2><p class="roy-power-intro">경기 시간을 정하고, 필요하면 능력을 편집해요.</p></div></header>
    <div class="dodge-setup-card">
      <label class="dodge-setup-time" for="dodgeSecInput"><span>경기 시간</span><span class="dodge-setup-time-input"><input id="dodgeSecInput" type="number" min="5" max="999" value="${state.dodgeTimerSec}"> 초</span></label>
      <div class="dodge-setup-row">${timerVoiceToggleButtonHtml()}<button type="button" id="openPowerEditorBtn">능력 편집</button></div>
      <button type="button" id="dodgeBeginBtn" class="dodge-begin-btn">피구 시작 →</button>
    </div></section>`;
    if(showBar) wireFridaySubbar(r);
    window.syncTimerVoiceControls?.();
    $('#dodgeSecInput').onchange=e=>{state.dodgeTimerSec=Math.max(5,Math.min(999,Number(e.target.value)||90));};
    $('#openPowerEditorBtn').onclick=()=>{state.dodgeEditorOpen=true;renderRoyFridayDodge();};
    $('#dodgeBeginBtn').onclick=()=>{
      if(state.dodgeStage!=='setup'||state.dodgePlaying)return;
      state.dodgeTimerSec=Math.max(5,Math.min(999,Number($('#dodgeSecInput')?.value)||state.dodgeTimerSec));
      state.dodgeTimerLeft=state.dodgeTimerSec;
      rollThreeChoices(true);
      state.dodgeStage='cards';
      renderRoyFridayDodge();
      window.DojangFocusStage?.enter?.('#app .roy-friday-dodge');
    };
    return;
  }
  const shuffling = state.dodgeShuffling;
  state.dodgeShuffling = false;
  const justFlippedId = state.dodgeJustFlippedId;
  state.dodgeJustFlippedId = null;
  const justSelectedId = state.dodgeJustSelectedId;
  state.dodgeJustSelectedId = null;
  const hasRevealed = state.dodgeRevealedIds.length > 0;
  r.innerHTML=`${showBar?fridaySubbarHtml('dodge'):''}<section class="roy-friday-dodge dp-lab dodge-card-stage" aria-label="능력 카드 고르기"><header class="dodge-ready-heading"><div><h2 class="roy-power-heading">능력 카드 고르기</h2><p class="roy-power-intro">카드를 뒤집어 확인하고, 원하는 카드를 한 번 더 눌러 골라요.</p></div></header>
    <div class="dp-hand ${shuffling ? 'is-shuffling-hand' : ''} ${chosenPower ? 'has-selected' : ''}">${threeCards.map((item,i)=>{const isRevealed=state.dodgeRevealedIds.includes(item.id);const isSelected=Boolean(chosenPower && item.id===chosenPower.id);return window.DodgeCardFace.powerCard(item,i,{faceDown:!isRevealed,shuffling,justFlipped:justFlippedId===item.id,justSelected:isSelected && justSelectedId===item.id,selected:isSelected,choiceAttribute:'data-pick-draft',choiceValue:item.id,scopeLabel:'양팀 공통',backLabel:`능력 카드 ${i+1}`,number:isSelected?'👑 선택 확정':'능력 카드',action:isSelected?'✦ 이번 판 능력 확정 ✦':'이 능력 선택하기 →'});}).join('')}</div>
    <div class="dodge-card-actions">${timerVoiceToggleButtonHtml()}<button type="button" id="rerollThreeBtn">🃏 3가지 다시 뽑기</button><button type="button" id="dodgeStartBtn" ${chosenPower?'':'disabled'}>시작</button></div></section>`;
  if(showBar) wireFridaySubbar(r);
  window.syncTimerVoiceControls?.();

  $('#rerollThreeBtn').onclick=()=>{
    window.playGameSound?.('cardShuffle');
    rollThreeChoices(true);
    renderRoyFridayDodge();
  };
  $('#dodgeStartBtn').onclick=()=>{
    if(state.dodgePlaying||state.dodgeTimerRunning||state.dodgeTimerPreparing)return;
    if(!state.currentPowerId)return;
    startDodgeMatch();
  };
  r.querySelectorAll('[data-pick-draft]').forEach(btn=>{
    btn.onclick=()=>{
      const pickedId = btn.dataset.pickDraft;
      const wasFaceDown = !state.dodgeRevealedIds.includes(pickedId);
      if(wasFaceDown){
        state.dodgeRevealedIds.push(pickedId);
        state.dodgeJustFlippedId = pickedId;
        window.playGameSound?.('cardFlip');
      } else {
        state.currentPowerId = pickedId;
        state.dodgeJustSelectedId = pickedId;
        window.playGameSound?.('cardJoy');
      }
      renderRoyFridayDodge();
    };
  });
}

/* ===== 타격(발차기) 챌린지 ===== */
function effectivePersonKickSettings(person){return copyKickSettings(person.sensorSettings||person.sensorOverride||state.kickCfg);}
function getKickPersonDraft(id){
  const person=state.people[id];if(!person)return null;
  let draft=state.kickPersonDrafts[id];
  const applied=effectivePersonKickSettings(person);
  if(!draft)draft=state.kickPersonDrafts[id]={values:applied,dirty:false};
  else if(!draft.dirty)draft.values=applied;
  return draft;
}
function applyCoachKickSnapshot(data){
  const incoming=data.kickState;
  if(incoming){
    if(Number(incoming.roundId||0)<state.roundId)return false;
    if(incoming.roundId!==undefined)state.roundId=Number(incoming.roundId)||0;
    const version=Number(incoming.settingsVersion)||0;
    if(version<state.kickSettingsVersion)return false;
    for(const key of KICK_SENSOR_KEYS)if(typeof incoming[key]==='number')state.kickCfg[key]=incoming[key];
    state.kickSettingsVersion=version;
    if(typeof incoming.teamCount==='number'&&incoming.teamCount>=1)state.kickBoard.teamCount=incoming.teamCount;
    if(!state.kickGlobalDirty)state.kickGlobalDraft=copyKickSettings(state.kickCfg);
    state.kickGlobalDirty=!sameKickSettings(state.kickGlobalDraft,state.kickCfg);
  }
  if(data.people)state.people=data.people;
  if(data.type==='participants-reset'){
    state.kickPersonDrafts={};state.kickTargetId='';state.kickSelectedIds=[];state.kickIndividualFeedback='';
  }
  for(const id of Object.keys(state.kickPersonDrafts)){
    const draft=getKickPersonDraft(id);
    if(draft)draft.dirty=!sameKickSettings(draft.values,effectivePersonKickSettings(state.people[id]));
  }
  return true;
}
function kickSettingsDescription(settings){return `감도 ${settings.threshold} · 중복 방지 ${(settings.cooldown/1000).toFixed(2)}초 · 파워 ${settings.powerScale.toFixed(2)}x`;}
function kickDraftFields(scope,values,disabled=false){
  const prefix=scope==='global'?'coach':'person';
  const fields=[['threshold','Threshold','감도 기준',1,150,1,'낮을수록 민감'],['cooldown','Cooldown','중복 방지 (ms)',100,2000,1,'밀리초'],['powerScale','Power','파워 배율',0.01,3,0.01,'배']];
  return `<div class="kick-calibration-fields">${fields.map(([key,suffix,label,min,max,step,hint])=>`<label for="${prefix}Rng${suffix}"><span>${label}</span><small id="${prefix}Hint${suffix}">${min}~${max} · ${hint}</small><input id="${prefix}Rng${suffix}" data-kick-sensor="${key}" data-scope="${scope}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${Number.isFinite(values[key])?values[key]:''}" aria-describedby="${prefix}Hint${suffix}" required ${disabled?'disabled':''}></label>`).join('')}</div>`;
}
function selectedKickParticipantIds(){
  return [...new Set(Array.isArray(state.kickSelectedIds)?state.kickSelectedIds:state.kickTargetId?[state.kickTargetId]:[])];
}
function kickSettingsMarkup(){
  const person=state.people[state.kickTargetId],draft=getKickPersonDraft(state.kickTargetId);
  const selected=selectedKickParticipantIds(),saving=!!state.kickSettingsSaving,authorized=!!(state.session&&state.coachToken);
  const list=Object.values(state.people).sort((a,b)=>a.team-b.team);
  const missing=selected.filter(id=>!Object.hasOwn(state.people,id));
  const blocked=!person||!selected.length||missing.length||!authorized||saving;
  const modal=(scope,title,open,body)=>`<details class="kick-settings-modal" id="kick${scope}Settings" ${open?'open':''}><summary class="kick-settings-launch" aria-haspopup="dialog" aria-controls="kick${scope}Dialog">${title}</summary><div class="kick-settings-overlay" data-kick-backdrop="${scope}"><section id="kick${scope}Dialog" class="kick-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="kick${scope}Title" tabindex="-1"><header><h2 id="kick${scope}Title">${title}</h2><button type="button" data-kick-settings-close="${scope}">닫기</button></header>${body}</section></div></details>`;
  return modal('Global','전체 센서 설정',state.kickGlobalOpen,`
    <p>전체 저장은 현재 모든 참가자에게 적용하고 개별 설정을 해제합니다. 이후 참가자도 이 설정을 사용합니다.</p>
    <p class="kick-settings-applied">적용 중: ${kickSettingsDescription(state.kickCfg)}</p>
    ${kickDraftFields('global',state.kickGlobalDraft,saving)}
    <div class="kick-actions"><button type="button" id="kickGlobalSaveBtn" class="sport-primary" ${!authorized||saving?'disabled':''}>전체 저장</button></div><p id="kickGlobalDraftStatus" role="status" aria-live="polite"></p>
  `)+modal('Individual','팀별 센서 설정',state.kickIndividualOpen,`
    <fieldset class="kick-settings-team-picker"><legend>적용할 팀 · 여러 팀 선택 가능</legend><div class="kick-settings-selection-actions"><button type="button" id="kickSelectAllBtn" ${!list.length||saving?'disabled':''}>연결 팀 모두 선택</button><button type="button" id="kickClearSelectionBtn" ${saving?'disabled':''}>선택 해제</button><strong id="kickSelectedCount">${selected.length}팀 선택</strong></div><div class="kick-settings-team-list">${list.map(p=>`<label><input type="checkbox" data-kick-select="${esc(p.id)}" value="${esc(p.id)}" ${selected.includes(p.id)?'checked':''} ${saving?'disabled':''}><span>${p.team}팀 <small>${p.sensorOverride?'개별 적용':'전체 적용'}</small></span></label>`).join('')||'<p>연결된 팀이 없어요. 휴대폰 참가 후 선택해 주세요.</p>'}${missing.map(id=>`<label class="kick-settings-disconnected"><input type="checkbox" data-kick-select="${esc(id)}" value="${esc(id)}" checked ${saving?'disabled':''}><span>연결 종료 <small>선택 해제 필요</small></span></label>`).join('')}</div></fieldset>
    <label class="kick-settings-source" for="kickParticipantSel">기준 팀 설정 불러오기 <select id="kickParticipantSel" ${saving?'disabled':''}><option value="">팀 선택</option>${list.filter(p=>selected.includes(p.id)).map(p=>`<option value="${esc(p.id)}" ${p.id===state.kickTargetId?'selected':''}>${p.team}팀 · ${p.sensorOverride?'개별 적용':'전체 적용'}</option>`).join('')}</select></label>
    <p class="kick-settings-applied">${person?`${person.team}팀 ${person.sensorOverride?'개별 설정':'전체 설정'} 적용 중: ${kickSettingsDescription(effectivePersonKickSettings(person))}`:'팀을 선택한 뒤 값을 입력해 주세요.'} 입력한 같은 값을 선택 팀 모두에 적용합니다.</p>
    ${kickDraftFields('participant',draft?.values||state.kickCfg,!person||!selected.length||saving)}
    <div class="kick-actions"><button type="button" id="kickIndividualSaveBtn" class="sport-primary" ${blocked?'disabled':''}>선택 팀 저장</button><button type="button" id="kickIndividualRestoreBtn" ${blocked?'disabled':''}>전체 설정으로 복원</button></div><p id="kickIndividualDraftStatus" role="status" aria-live="polite"></p>
  `);
}
function paintKickDraftStatus(){
  const globalStatus=$('#kickGlobalDraftStatus');
  if(globalStatus)globalStatus.textContent=state.kickSettingsSaving==='global'?'저장 중…':state.kickGlobalFeedback||(state.kickGlobalDirty?'저장되지 않은 변경사항 · 전체 저장을 눌러 적용':'저장됨 · 전체 설정 적용 중');
  const draft=getKickPersonDraft(state.kickTargetId),person=state.people[state.kickTargetId],individualStatus=$('#kickIndividualDraftStatus');
  const selected=selectedKickParticipantIds();
  if(individualStatus)individualStatus.textContent=state.kickSettingsSaving&&state.kickSettingsSaving!=='global'?'저장 중…':state.kickIndividualFeedback||(!person||!selected.length?'팀 선택 대기':selected.some(id=>!Object.hasOwn(state.people,id))?'선택한 팀의 연결이 종료됐어요. 선택을 해제해 주세요.':draft.dirty?'저장되지 않은 변경사항 · 선택 팀 저장을 눌러 적용':'같은 입력값을 선택한 팀 모두에 저장합니다.');
  for(const el of document.querySelectorAll('[data-kick-draft-value]')){
    const [scope,key]=el.dataset.kickDraftValue.split(':'),values=scope==='global'?state.kickGlobalDraft:draft?.values||state.kickCfg;
    el.textContent=key==='powerScale'?values[key].toFixed(2)+'x':key==='cooldown'?(values[key]/1000).toFixed(2)+'초':String(values[key]);
  }
}
async function saveCoachKickSettings(scope){
  const feedbackKey=scope==='global'?'kickGlobalFeedback':'kickIndividualFeedback';
  const notify=message=>{state[feedbackKey]=message;paintKickDraftStatus();toast(message);};
  if(state.kickSettingsSaving)return false;
  if(!state.session||!state.coachToken){notify('코치 연결 권한이 필요해요. 다시 연결해 주세요.');return false;}
  if(!['global','participant','restore'].includes(scope))return false;
  const ids=selectedKickParticipantIds(),draft=scope==='global'?state.kickGlobalDraft:getKickPersonDraft(state.kickTargetId)?.values;
  if(scope!=='global'&&(!ids.length||ids.length>KICK_MAX_TEAMS)){notify('연결된 팀을 한 팀 이상 선택해 주세요.');return false;}
  if(scope!=='global'&&ids.some(id=>!Object.hasOwn(state.people,id))){notify('선택한 팀의 연결이 종료됐어요. 선택을 해제한 뒤 다시 저장해 주세요.');return false;}
  if(scope!=='restore'&&!validKickDraftSettings(draft)){notify('감도 1~150, 중복 방지 100~2000, 파워 배율 0.01~3으로 입력해 주세요.');return false;}
  const payload={scope,...(scope==='global'?{}:ids.length===1?{participantId:ids[0]}:{participantIds:ids}),...(scope==='restore'?{}:copyKickSettings(draft))};
  if(state.kickSettingsVersion>=0)payload.expectedSettingsVersion=state.kickSettingsVersion;
  const request={session:state.session,coachToken:state.coachToken};state.kickSettingsRequest=request;state[feedbackKey]='';
  const isCurrent=()=>state.kickSettingsRequest===request&&state.session===request.session&&state.coachToken===request.coachToken;
  state.kickSettingsSaving=scope;if(isKickVisible())drawKick();
  try{
    const result=await api(`/api/session/${request.session}/kick-settings`,payload);
    if(!isCurrent())return false;
    if(!applyCoachKickSnapshot(result)){notify('더 최신 설정이 있어요. 초안은 유지됩니다. 확인 후 다시 저장해 주세요.');return false;}
    if(scope==='global'){
      state.kickGlobalDraft=copyKickSettings(state.kickCfg);state.kickGlobalDirty=false;
      // Persist only a successfully applied GLOBAL save, never drafts or overrides.
      persistKickGlobalDefaults(result.kickState);
    }else{
      for(const id of ids){
        const saved=getKickPersonDraft(id);
        if(saved){saved.values=effectivePersonKickSettings(state.people[id]);saved.dirty=false;}
      }
    }
    notify(scope==='global'?'모두에게 저장했어요. 개별 설정을 해제했어요.':scope==='restore'?`선택한 ${ids.length}팀을 전체 설정으로 복원했어요.`:`선택한 ${ids.length}팀에 같은 설정을 저장했어요.`);
    return true;
  }catch(error){
    if(!isCurrent())return false;
    if(error.message==='settings_changed'&&error.detail?.kickState)applyCoachKickSnapshot(error.detail);
    const message=error.message==='invalid_sensor_settings'?'감도 1~150, 중복 방지 100~2000, 파워 배율 0.01~3으로 입력해 주세요.':error.message==='participant_not_found'?'선택한 팀의 연결이 종료됐어요. 아무 팀에도 저장하지 않았습니다.':error.message==='settings_changed'?'다른 설정이 먼저 저장됐어요. 초안은 유지됩니다. 확인 후 다시 저장해 주세요.':error.message==='coach_token_required'?'코치 권한이 만료됐어요. 다시 연결해 주세요.':'설정을 저장하지 못했어요. 초안은 유지됩니다. 연결 후 다시 저장해 주세요.';
    notify(message);return false;
  }finally{if(state.kickSettingsRequest===request){state.kickSettingsRequest=null;state.kickSettingsSaving=false;if(isKickVisible())drawKick();}}
}
function setKickParticipantSelection(ids){
  if(state.kickSettingsSaving)return;
  const previous=getKickPersonDraft(state.kickTargetId);
  state.kickSelectedIds=[...new Set(ids)];state.kickIndividualFeedback='';
  if(!state.kickSelectedIds.includes(state.kickTargetId)){
    state.kickTargetId=state.kickSelectedIds.find(id=>Object.hasOwn(state.people,id))||'';
    const next=getKickPersonDraft(state.kickTargetId);
    if(next&&previous){next.values=copyKickSettings(previous.values);next.dirty=!sameKickSettings(next.values,effectivePersonKickSettings(state.people[state.kickTargetId]));}
  }
  drawKick();
}
function bindKickSettings(host){
  const preservePanel=(details,key)=>{
    if(!details)return;
    details.ontoggle=e=>{if(e.target.isConnected!==false)state[key]=e.target.open;};
    details.querySelector?.('summary')?.addEventListener('click',e=>{
      e.preventDefault();const open=!details.open;
      for(const [id,panelKey] of [['kickGlobalSettings','kickGlobalOpen'],['kickIndividualSettings','kickIndividualOpen']]){
        const panel=host.querySelector('#'+id);if(panel){panel.open=id===details.id&&open;state[panelKey]=panel.open;}
      }
      if(open)details.querySelector('.kick-settings-dialog')?.focus();
    });
  };
  preservePanel(host.querySelector('#kickGlobalSettings'),'kickGlobalOpen');
  preservePanel(host.querySelector('#kickIndividualSettings'),'kickIndividualOpen');
  const close=scope=>{
    const panel=host.querySelector(`#kick${scope}Settings`);if(!panel)return;
    state[scope==='Global'?'kickGlobalOpen':'kickIndividualOpen']=false;panel.open=false;panel.querySelector?.('summary')?.focus();
  };
  host.querySelectorAll('[data-kick-settings-close]').forEach(btn=>{if(btn.dataset.kickSettingsClose)btn.onclick=()=>close(btn.dataset.kickSettingsClose);});
  host.querySelectorAll('[data-kick-backdrop]').forEach(overlay=>{if(overlay.dataset.kickBackdrop)overlay.onclick=e=>{if(e.target===overlay)close(overlay.dataset.kickBackdrop);};});
  host.querySelectorAll('.kick-settings-dialog').forEach(dialog=>{
    if(!dialog.querySelectorAll)return;
    dialog.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(dialog.id==='kickGlobalDialog'?'Global':'Individual');}
      if(e.key==='Tab'){
        const controls=[...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)')],first=controls[0],last=controls[controls.length-1];
        if(e.shiftKey&&(document.activeElement===first||document.activeElement===dialog)){e.preventDefault();last?.focus();}
        else if(!e.shiftKey&&(document.activeElement===last||document.activeElement===dialog)){e.preventDefault();first?.focus();}
      }
    };
  });
  host.querySelectorAll('[data-kick-select]').forEach(input=>{if(input.dataset.kickSelect)input.onchange=e=>{
    const id=e.target.dataset.kickSelect,selected=selectedKickParticipantIds();
    setKickParticipantSelection(e.target.checked?[...selected,id]:selected.filter(value=>value!==id));
  };});
  const all=host.querySelector('#kickSelectAllBtn'),clear=host.querySelector('#kickClearSelectionBtn');
  if(all)all.onclick=()=>setKickParticipantSelection(Object.keys(state.people));
  if(clear)clear.onclick=()=>setKickParticipantSelection([]);
  host.querySelector('#kickParticipantSel').onchange=e=>{if(state.kickSettingsSaving)return;state.kickTargetId=e.target.value;state.kickIndividualFeedback='';getKickPersonDraft(state.kickTargetId);drawKick();};
  host.querySelectorAll('[data-kick-sensor]').forEach(input=>{
    if(!input.dataset.kickSensor)return;
    const edit=e=>{
      if(state.kickSettingsSaving)return;
      const key=e.target.dataset.kickSensor,global=e.target.dataset.scope==='global';
      const draft=global?null:getKickPersonDraft(state.kickTargetId);if(!global&&!draft)return;
      const values=global?state.kickGlobalDraft:draft.values;values[key]=e.target.value.trim()===''?NaN:Number(e.target.value);
      state[global?'kickGlobalFeedback':'kickIndividualFeedback']='';
      if(global)state.kickGlobalDirty=!sameKickSettings(values,state.kickCfg);
      else draft.dirty=!sameKickSettings(values,effectivePersonKickSettings(state.people[state.kickTargetId]));
      paintKickDraftStatus();
    };
    input.oninput=edit;input.onchange=edit;
  });
  host.querySelector('#kickGlobalSaveBtn').onclick=()=>saveCoachKickSettings('global');
  host.querySelector('#kickIndividualSaveBtn').onclick=()=>saveCoachKickSettings('participant');
  host.querySelector('#kickIndividualRestoreBtn').onclick=()=>saveCoachKickSettings('restore');
  paintKickDraftStatus();
}
function captureKickSettingsFocus(){
  const active=document.activeElement;
  const dialog=active?.closest?.('.kick-settings-dialog');
  return dialog?{id:active.id,team:active.dataset.kickSelect,close:active.dataset.kickSettingsClose,dialogId:dialog.id,value:active.value}:null;
}
function restoreKickSettingsFocus(host,focus){
  if(!focus)return;
  const node=focus.id?host.querySelector('#'+focus.id):focus.close?host.querySelector(`[data-kick-settings-close="${focus.close}"]`):focus.team?[...host.querySelectorAll('[data-kick-select]')].find(input=>input.dataset.kickSelect===focus.team):null;
  if(node&&!node.disabled){if(node.dataset.kickSensor&&focus.value!==undefined)node.value=focus.value;node.focus();}
  else if(focus.dialogId)host.querySelector('#'+focus.dialogId)?.focus();
}

function stopKickBoardTimer(){
  const kb=state.kickBoard,active=kb.running||kb.preparing;
  if(kb.running){kb.remainingMs=classClockRemaining(kb);kb.left=Math.ceil(kb.remainingMs/1000);}
  clearInterval(kb.handle);kb.handle=null;
  cancelClockPreparation(kb);
  kb.running=false;kb.deadline=0;kb.monotonicDeadline=null;
  window.DojangBGM?.stop?.();
  if(active)window.clockAudio?.stop?.();
  syncKickStateToServer();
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
  if(kb.running||kb.preparing){stopKickBoardTimer();drawKick();return;}
  if(kb.left<=0||!kb.hasStarted){
    kb.left=kb.duration;kb.remainingMs=null;kb.hasStarted=false;
    kb.showRank=false;
    snapshotKickBase();
  }
  beginClockMeasurement(kb,kb.left,{
    startOnSpeechBegin:true,
    isCurrent:()=>isKickVisible(),
    paint:()=>{if(isKickVisible())drawKick()},
    onStart:()=>{
      kb.running=true;setClassClockDeadline(kb,kb.remainingMs??kb.left*1000);syncKickStateToServer();window.DojangBGM?.play?.('race');
      clearInterval(kb.handle);
      kb.handle=setInterval(()=>{
        if(!isKickVisible()){stopKickBoardTimer();return;}
        const left=Math.ceil(classClockRemaining(kb)/1000);
        if(left!==kb.left){
          kb.left=left;
          window.clockAudio?.tick?.(left);
          if(left<=0){stopKickBoardTimer();kb.hasStarted=false;kb.showRank=true;bell('타격 챌린지 종료!')}
          if(isKickVisible())drawKick();
        }
      },120);
    }
  });
}

// Score SSE events do not rebuild the QR/settings DOM or disturb coach focus.
function paintKickTeamScore(person){
  const card=document.querySelector(`.kick-team[data-team="${person.team}"]`);
  if(!card||!card.classList.contains('connected')||state.kickBoard.showRank){drawKick();return;}
  card.querySelector('.kick-hits strong').textContent=String(getRoundHits(person));
  const powerEl=card.querySelector('.kick-power b');
  if(powerEl)powerEl.textContent=`${person.best||0} / 500점`;
  const barEl=card.querySelector('.kick-power-bar i');
  if(barEl)barEl.style.width=`${Math.min(100,Math.max(0,(person.best||0)/5))}%`;
}
function kickJoinUrl(){
  return location.origin+'/join?code='+encodeURIComponent(state.session)+'&mode=kick'+(state.coachJoinToken?'&jt='+encodeURIComponent(state.coachJoinToken):'');
}
function kickModeSwitcherHtml(){
  const m = state.kickMode || 'hits';
  return `<div class="kick-mode-switcher" role="tablist" aria-label="타격·파워 모드 선택">
    <button type="button" role="tab" data-kick-mode="hits" aria-selected="${m==='hits'}">🎯 횟수 챌린지</button>
    <button type="button" role="tab" data-kick-mode="best" aria-selected="${m==='best'}">💥 최고 파워전</button>
    <button type="button" role="tab" data-kick-mode="team" aria-selected="${m==='team'}">🔵🔴 청·홍 파워전</button>
  </div>`;
}
function wireKickModeSwitcher(rootEl){
  rootEl.querySelectorAll('[data-kick-mode]').forEach(btn => {
    btn.onclick = () => {
      const next = btn.dataset.kickMode || 'hits';
      if (state.kickMode === next) return;
      stopKickBoardTimer();
      window.DojangPowerBattle?.cleanup?.();
      state.kickMode = next;
      drawKick();
    };
  });
}
function drawKick(){
  const r = $('#thursdayKickMount') || $('#activityRoot');
  if(!r){if(state.view==='home')return;showView('kick');return;}
  const mode = state.kickMode || 'hits';
  if (mode === 'best' || mode === 'team') {
    stopKickBoardTimer();
    r.innerHTML = `<div class="kick-unified-wrap">${kickModeSwitcherHtml()}<div id="thursdayPowerMount"></div></div>`;
    wireKickModeSwitcher(r);
    const mountEl = r.querySelector('#thursdayPowerMount');
    if (mountEl && window.DojangPowerBattle) {
      window.DojangPowerBattle.mount(mountEl, {
        initialMode: mode,
        hideModeButtons: true,
        getPeople: () => state.people,
        getSessionCode: () => state.session,
        getKickJoinUrl: () => kickJoinUrl(),
        reconnectKickPhones: () => reconnectAllKickPhones(),
        setKickRunning: (running) => {
          state.kickBoard.running = !!running;
          syncKickStateToServer();
        }
      });
    }
    return;
  }
  window.DojangPowerBattle?.cleanup?.();
  const kb=state.kickBoard;
  const settingsFocus=captureKickSettingsFocus();
  const FIXED_KICK_TEAMS = 10;
  if(kb.teamCount !== FIXED_KICK_TEAMS){
    kb.teamCount = FIXED_KICK_TEAMS;
    syncKickStateToServer();
  }
  const baseUrl=kickJoinUrl();
  const kickQrSrc=makeQrDataUrl(baseUrl);
  const teamCount=FIXED_KICK_TEAMS;
  const joinedList=Object.values(state.people).filter(person=>person.team<=teamCount);

  const cols=5;
  const nowTs=Date.now();
  const cardsHtml=Array.from({length:teamCount},(_,i)=>{const team=i+1;const person=joinedList.find(person=>person.team===team);const hits=person?getRoundHits(person):0;const power=person?(person.best||0):0;const age=person&&person.lastSeen?Math.max(0,nowTs-person.lastSeen):0;const health=!person?'':age>35000?'is-stale':age>18000?'is-weak':'is-good';const healthText=!person?'대기':age>35000?'⚠ 불안정':age>18000?'● 약함':'● 연결';return `<article class="kick-team ${person?'connected':''} ${health}" data-team="${team}"><header><h3>${team}팀${person?'':' 대기'} <button type="button" class="kick-team-gear-btn" data-kick-gear="${team}" ${person?`data-kick-gear-id="${esc(person.id)}"`:''} title="${team}팀 센서 설정" aria-label="${team}팀 센서 설정">⚙️</button></h3>${person?`<div class="kick-team-btns"><span class="kick-conn-pill ${health}">${healthText}</span><button type="button" class="kick-team-reconnect-btn" data-kick-reconnect="${esc(person.id)}" data-team-num="${team}" title="${team}팀만 재접속" aria-label="${team}팀만 재접속">🔄</button><button type="button" class="kick-team-leave-btn" data-kick-remove="${esc(person.id)}" data-team-num="${team}" aria-label="${team}팀 연결 종료">나가기</button></div>`:'<span>대기</span>'}</header><div class="kick-hits"><strong>${hits}</strong><span>회</span></div><div class="kick-power"><span>최고 파워</span><b>${power} / 500점</b></div></article>`;}).join('');
  const ranked=[...joinedList].sort((a,b)=>getRoundHits(b)-getRoundHits(a)||(b.best||0)-(a.best||0));
  const rankModalHtml=kb.showRank?`<div class="kick-rank-overlay"><section role="dialog" aria-modal="true" aria-label="최종 순위"><header><h2>최종 순위</h2><button type="button" id="closeRankBtn">닫기</button></header>${ranked.map((p,idx)=>`<article><b>${idx+1}위</b><strong>${esc(p.name||'도전자')}</strong><span>${getRoundHits(p)}회 <small>파워 ${p.best||0}점</small></span></article>`).join('')||'<p>아직 연결된 도전자가 없어요.</p>'}</section></div>`:'';
  const qrPanelHtml='';
  r.innerHTML=`${kickModeSwitcherHtml()}<section class="kick-room kick-room-dense kick-room-fixed18"><header class="sport-heading"><div><span>휴대폰 센서로 함께하는</span><h2>타격 챌린지</h2><small data-wake-status>${esc(screenWake.message)}</small></div><div class="kick-join-controls"><span class="kick-connected-count">연결 ${joinedList.length} / ${teamCount}</span><button type="button" id="kickReconnectBtn">🔄 전체 재접속</button><button type="button" id="toggleQrBtn" aria-haspopup="dialog">📱 참가 QR 보기</button></div></header>
  <div class="kick-clock-bar kick-clock-bar-compact">
    <div class="kick-clock-center">
      <span class="kick-phase">${kb.running?'측정 중':kb.preparing?'준비 중':'시작 대기'}</span>
      <div class="kick-clock" role="timer">${fmt(kb.left)}</div>
    </div>
    <div class="kick-clock-controls-inline">
      <div class="kick-presets">${[10,20,30,60].map(sec=>`<button type="button" data-ksec="${sec}" aria-pressed="${kb.duration===sec}">${sec}초</button>`).join('')}${timerVoiceToggleButtonHtml()}</div>
      <div class="kick-actions"><button type="button" id="kickStartBtn" class="sport-primary">${kb.running||kb.preparing?'일시정지':kb.hasStarted?'계속하기':'시작'}</button><button type="button" id="kickResetBtn">초기화</button><button type="button" id="kickParticipantsResetBtn">참가자 초기화</button><button type="button" id="kickRankBtn">순위</button></div>
    </div>
  </div>
  ${qrPanelHtml}<details class="kick-sensor-drawer"><summary>⚙️ 센서 감도 설정 펼치기</summary><div class="kick-sensor-panels">${kickSettingsMarkup()}</div></details>
  <div class="kick-teams kick-many kick-grid-6x3" style="--kick-cols:${cols}">${cardsHtml}</div>${rankModalHtml}</section>`;
  wireKickModeSwitcher(r);
  window.syncTimerVoiceControls?.();

  r.querySelectorAll('[data-ksec]').forEach(b=>b.onclick=()=>{stopKickBoardTimer();kb.hasStarted=false;kb.duration=+b.dataset.ksec;kb.left=kb.duration;kb.showRank=false;drawKick();});
  $('#kickStartBtn').onclick=startKickBoardTimer;
  $('#kickResetBtn').onclick=async()=>{
    stopKickBoardTimer();
    kb.hasStarted=false;
    kb.left=kb.duration;
    kb.showRank=false;
    kb.baseHits={};
    try{const x=await api(`/api/session/${state.session}/kick-reset`,{});state.people=x.people;drawKick();}
    catch{toast('라운드 초기화를 저장하지 못했어요. 다시 눌러 주세요.');}
  };
  $('#kickParticipantsResetBtn').onclick=async()=>{
    if(!confirm('모든 휴대폰 연결과 참가 기록을 지울까요? 초기화하면 기존 QR로는 다시 들어올 수 없고, 새 QR을 보여줘야 다시 참가할 수 있어요. 라운드 초기화는 연결을 유지합니다.'))return;
    stopKickBoardTimer();kb.left=kb.duration;kb.hasStarted=false;kb.showRank=false;kb.baseHits={};
    try{const x=await api(`/api/session/${state.session}/participants-reset`,{});state.people=x.people;if(x.joinToken)state.coachJoinToken=x.joinToken;drawKick();toast('참가자를 초기화했어요. 다시 참가시키려면 새 QR을 보여 주세요.');}
    catch{toast('참가자 초기화에 실패했어요. 연결을 확인해 주세요.');}
  };
  $('#kickRankBtn').onclick=()=>{stopKickBoardTimer();kb.showRank=true;drawKick();};
  $('#kickReconnectBtn')?.addEventListener('click',async()=>{
    const btn=$('#kickReconnectBtn');
    if(btn)btn.disabled=true;
    try{
      if(!state.session)await ensureSession();
      const x=await api(`/api/session/${state.session}/reconnect-phones`,{mode:'kick'});
      if(x.people)state.people=x.people;
      connectEvents();
      drawKick();
      toast('연결된 타격 챌린지 휴대폰에 재접속 신호를 보내고 상태를 새로고침했어요.');
    }catch{toast('재접속에 실패했어요. 인터넷 연결을 확인해 주세요.');}
    finally{const b=$('#kickReconnectBtn');if(b)b.disabled=false;}
  });
  r.querySelectorAll('[data-kick-reconnect]').forEach(btn=>btn.onclick=async()=>{
    const id=btn.dataset.kickReconnect,teamNum=Number(btn.dataset.teamNum);
    btn.disabled=true;
    try{
      if(!state.session)await ensureSession();
      const x=await api(`/api/session/${state.session}/reconnect-phones`,{mode:'kick',personId:id,team:teamNum});
      if(x.people)state.people=x.people;
      drawKick();
      toast(`${teamNum}팀 휴대폰만 재접속 신호를 보냈어요.`);
    }catch{
      btn.disabled=false;
      toast(`${teamNum}팀 재접속에 실패했어요.`);
    }
  });
  r.querySelectorAll('[data-kick-remove]').forEach(btn=>btn.onclick=async()=>{
    const id=btn.dataset.kickRemove,teamNum=btn.dataset.teamNum;
    if(!confirm(`${teamNum}팀 휴대폰 연결을 끊고 측정 화면에서 나가게 할까요?`))return;
    btn.disabled=true;
    try{
      const x=await api(`/api/session/${state.session}/kick-remove`,{id});
      if(x.people)state.people=x.people;
      delete state.kickPersonDrafts[id];
      if(state.kickTargetId===id)state.kickTargetId='';
      toast(`${teamNum}팀 연결을 종료했어요.`);
      drawKick();
    }catch{
      btn.disabled=false;
      toast(`${teamNum}팀 연결 종료에 실패했어요.`);
    }
  });
  $('#toggleQrBtn').onclick=()=>{window.openDojangQrModal?.({title:'📱 타격 챌린지 참가 QR',subtitle:'이 QR을 찍으면 가장 앞의 빈 팀에 자동 배정돼요. 이름 입력 없이 바로 참가할 수 있어요.',qrSrc:kickQrSrc,sessionCode:state.session,extraHtml:'<a class="dojang-qr-link" href="/join?mode=solo" target="_blank" rel="noopener">휴대폰 혼자 측정</a>'});};
  $('#closeRankBtn')?.addEventListener('click',()=>{kb.showRank=false;drawKick();});
  bindKickSettings(r);
  r.querySelectorAll('[data-kick-gear]').forEach(btn=>btn.onclick=()=>{
    const id=btn.dataset.kickGearId;
    if(id&&state.people[id]){state.kickTargetId=id;state.kickSelectedIds=[id];getKickPersonDraft(id);}
    state.kickIndividualOpen=true;state.kickGlobalOpen=false;
    drawKick();
    const drawer=document.querySelector('#app .kick-sensor-drawer');if(drawer)drawer.open=true;
    document.querySelector('#kickIndividualDialog')?.focus();
  });
  restoreKickSettingsFocus(r,settingsFocus);
  refreshScreenWakeLock();
}

/* ===== 목요일 겨루기 스튜디오 ===== */
function stopRoundTimer(){
  const rt=state.roundTimer,active=rt.running||rt.preparing;
  if(rt.running){rt.remainingMs=classClockRemaining(rt);rt.left=Math.ceil(rt.remainingMs/1000);}
  clearInterval(rt.handle);rt.handle=null;rt.deadline=0;rt.monotonicDeadline=null;
  cancelClockPreparation(rt);rt.running=false;
  if(active)window.clockAudio?.stop?.();
}
function runRoundClockTicker(){
  const rt=state.roundTimer;clearInterval(rt.handle);
  rt.handle=setInterval(()=>{
    if(!rt.running)return;
    const left=Math.ceil(classClockRemaining(rt)/1000);
    if(left!==rt.left){rt.left=left;window.clockAudio?.tick?.(left);}
    paintCourtClocks();
    if(left<=0){stopRoundTimer();rt.remainingMs=0;rt.hasStarted=false;bell('라운드 종료!');if(state.view==='week'&&chosenDay==='목요일'&&state.thursdayTab==='referee')renderThursdayStudio();}
  },50);
}
function applyRoundArenaSnapshot(court){
  const arena=state.arenas[1],rt=state.roundTimer;if(!arena)return;
  // Other courts and in-flight coach syncs can contain an older court-1 clock.
  if((court!=null&&Number(court)!==1)||rt.syncPending)return;
  if(arena.active&&arena.deadline){
    if(!rt.running){rt.running=true;rt.hasStarted=true;setClassClockDeadline(rt,arenaTimeMs(arena));rt.left=Math.ceil(rt.remainingMs/1000);window.clockAudio?.resume?.(rt.left);runRoundClockTicker();}
    // Repeated score/SSE snapshots must not move an already live deadline.
  }else if(rt.running){
    const expired=arena.remainingMs===0;stopRoundTimer();rt.remainingMs=arena.remainingMs;rt.left=Math.ceil(rt.remainingMs/1000);
    if(expired){rt.hasStarted=false;bell('라운드 종료!');}
  }else if(!rt.preparing){rt.remainingMs=arena.remainingMs;rt.left=Math.ceil(rt.remainingMs/1000);}
}
function syncAllVisibleArenas(active){
  const count = Math.max(1, Math.min(10, state.visibleCourtsCount));
  const rt=state.roundTimer,remainingMs=classClockRemaining(rt),deadline=Date.now()+remainingMs;
  for(let c=1; c<=count; c++){
    if(!state.arenas[c]) state.arenas[c] = makeEmptyArenas()[c];
    state.arenas[c].active = Boolean(active);
    state.arenas[c].seconds=rt.seconds;state.arenas[c].remainingMs=remainingMs;state.arenas[c].deadline=active?deadline:0;
    if(state.session){
      rt.syncPending=(rt.syncPending||0)+1;
      api(`/api/session/${state.session}/arena-sync`, { court: c, active: Boolean(active),seconds:rt.seconds,remainingMs }).catch(()=>{toast('경기 시간 동기화에 실패했어요. 연결을 확인해 주세요.');}).finally(()=>{rt.syncPending--;});
    }
  }
}
function toggleRoundTimer(){
  const rt=state.roundTimer;
  if(rt.running||rt.preparing){
    stopRoundTimer();
    syncAllVisibleArenas(false);
    renderThursdayStudio();
    return;
  }
  if(rt.left<=0){rt.left=Math.max(1,rt.seconds);rt.remainingMs=null;rt.hasStarted=false;}
  beginClockMeasurement(rt,rt.left,{
    startOnSpeechBegin:true,
    isCurrent:()=>state.view==='week'&&chosenDay==='목요일'&&state.thursdayTab==='referee'&&!!document.querySelector('#toggleRoundTimerBtn'),
    paint:()=>paintClockButton(document.querySelector('#toggleRoundTimerBtn'),rt,rt.hasStarted?'계속하기':'시작'),
    onStart:()=>{
      rt.running=true;setClassClockDeadline(rt,rt.remainingMs??rt.left*1000);syncAllVisibleArenas(true);
      renderThursdayStudio();
      runRoundClockTicker();
    }
  });
}

function renderSparringPenaltyGuide(){
  // 2026 KTA rules, Article 14: short teaching labels, not judging instructions.
  const groups=[
    ['경기 진행',['한계선 밖으로 나가기','넘어지기','경기를 피하거나 지연하기']],
    ['상대 방해',['상대를 잡거나 규정에 어긋나게 밀기','다리로 막거나 상대 공격을 방해하기','허공에 발차기를 반복하거나 허리 아래 방향으로 차거나 가격하기']],
    ['금지된 접촉',['‘갈려’ 뒤에 상대를 공격하기','손으로 머리를 치거나 무릎·이마로 가격하기','넘어진 상대를 공격하기','붙은 상태에서 규정에 어긋나게 몸통·뒤통수 보호대 가격하기']],
    ['경기 예절',['심판 지시를 따르지 않기','부적절한 항의·모욕 등 선수나 지도자의 비신사적 행동']]
  ];
  return `<aside id="sparringPenaltyGuide" class="sparring-penalty-guide" aria-labelledby="sparringPenaltyTitle" ${state.showPenaltyReasons?'':'hidden'}>
    <h3 id="sparringPenaltyTitle">겨루기 감점 사유</h3>
    <p><strong>반칙한 선수의 점수를 빼지 않아요.</strong> 공식 경기에서는 주심이 감점을 선언하며, 기본은 상대에게 +1점이에요. 상대의 반칙으로 밀려나거나 넘어지는 등 예외는 원문을 확인해 주세요.</p>
    <div class="sparring-penalty-grid">${groups.map(([name,reasons])=>`<section><h4>${name}</h4><ul>${reasons.map(reason=>`<li>${reason}</li>`).join('')}</ul></section>`).join('')}</div>
    <p><strong>도장 연습 설정:</strong> 반칙한 선수 쪽 감점을 짧게 누르면 상대 +1점, 길게 누르면 상대 +2점에 투표해요. 첫 입력부터 1초 안에 같은 판정이 과반이면 한 번 반영해요.</p>
    <p class="sparring-penalty-sources"><a href="https://www.koreataekwondo.co.kr/ebook/2026/g_2026.pdf" target="_blank" rel="noopener noreferrer">대한태권도협회 2026 경기규칙 제14조</a> · <a href="https://www.taekwondobond.nl/wp-content/uploads/WT-Competition-Rules-and-Interpretation-November-1-2026.pdf" target="_blank" rel="noopener noreferrer">세계태권도연맹 2026.11 규칙 제14조</a><br>WT 규칙의 +2점 예외는 라운드 마지막 10초의 소극적 행위에 적용돼요. 앱의 길게 누르기·다수결은 도장 연습용이에요.</p>
  </aside>`;
}

function renderCourtScoreboard(c){
  const item=state.arenas[c]||makeEmptyArenas()[c],count=item.refereeCount||1,conn=item.connectedReferees||0;
  const connClass=conn>=count?'is-good':conn>0?'is-partial':'is-empty';
  const connLabel=conn>0?`참가 ${conn}/${count}`:`대기 0/${count}`;
  return `<article class="arena-card arena-card-scoreonly ${connClass}" data-court="${c}"><header><h3>${c}경기장</h3><div class="arena-head-right"><span class="arena-conn-badge ${connClass}">${connLabel}</span><button type="button" class="arena-reconnect-mini" data-arena-reconnect="${c}" title="${c}경기장 심판만 재접속" aria-label="${c}경기장 심판만 재접속">🔄</button></div></header><div class="arena-scores arena-scores-clean"><div class="arena-blue"><span>청</span><b class="arena-player-name">${esc(item.blueName)}</b><strong>${item.blueScore}</strong></div><div class="arena-red"><span>홍</span><b class="arena-player-name">${esc(item.redName)}</b><strong>${item.redScore}</strong></div></div>
  <details class="arena-settings"><summary>선수 · 심판 설정</summary><form data-arena-settings="${c}"><label>청색 선수<input name="blueName" value="${esc(item.blueName)}" maxlength="24" aria-label="${c}경기장 청색 선수"></label><label>홍색 선수<input name="redName" value="${esc(item.redName)}" maxlength="24" aria-label="${c}경기장 홍색 선수"></label><label>심판 수<select name="refereeCount" aria-label="${c}경기장 심판 수">${[1,2,3,4,5].map(n=>`<option value="${n}" ${count===n?'selected':''}>${n}명 · ${(Math.floor(n/2)+1)}명 합의</option>`).join('')}</select></label><label>라운드<input name="round" type="number" min="1" max="99" value="${item.round||1}"></label><div class="arena-settings-actions"><button type="submit">설정 저장</button><button type="button" data-arena-disconnect="${c}">심판 연결 초기화</button></div></form></details></article>`;
}
function bindCourtSettings(root){
  const allDetails=[...root.querySelectorAll('details.arena-settings')];
  allDetails.forEach(det=>det.addEventListener('toggle',()=>{
    if(!det.open)return;
    allDetails.forEach(other=>{ if(other!==det && other.open) other.open=false; });
  }));
  root.querySelectorAll('[data-arena-settings]').forEach(form=>form.onsubmit=async event=>{
    event.preventDefault();const values=new FormData(form),court=Number(form.dataset.arenaSettings);
    const body={court,blueName:values.get('blueName'),redName:values.get('redName'),refereeCount:Number(values.get('refereeCount')),round:Number(values.get('round'))};
    try{const x=await api(`/api/session/${state.session}/arena-sync`,body);state.arenas=x.arenas;renderThursdayStudio();toast('경기장 설정을 저장했어요.');}
    catch(error){toast(error.message==='pause_before_settings'?'경기를 정지한 뒤 심판 설정을 바꿔 주세요.':error.message==='referee_seats_occupied'?'연결된 심판석이 있어요. 먼저 심판 연결을 초기화해 주세요.':'설정을 저장하지 못했어요. 연결과 입력값을 확인해 주세요.');}
  });
  root.querySelectorAll('[data-arena-reconnect]').forEach(btn=>btn.onclick=async()=>{
    const courtNum=Number(btn.dataset.arenaReconnect);
    btn.disabled=true;
    try{
      if(!state.session)await ensureSession();
      const x=await api(`/api/session/${state.session}/reconnect-phones`,{mode:'referee',court:courtNum});
      if(x.arenas)state.arenas=x.arenas;
      renderThursdayStudio();
      toast(`${courtNum}경기장 심판 휴대폰만 재접속 신호를 보냈어요.`);
    }catch{
      btn.disabled=false;
      toast(`${courtNum}경기장 재접속에 실패했어요.`);
    }
  });
  root.querySelectorAll('[data-arena-disconnect]').forEach(btn=>btn.onclick=async()=>{
    if(!confirm('이 경기장 심판 연결을 모두 끊을까요? 심판은 QR로 다시 연결해야 합니다.'))return;
    try{const x=await api(`/api/session/${state.session}/arena-sync`,{court:Number(btn.dataset.arenaDisconnect),resetReferees:true});state.arenas=x.arenas;renderThursdayStudio();}
    catch{toast('경기를 정지한 뒤 심판 연결을 초기화해 주세요.');}
  });
}

function renderThursdayStudio(){
  const r = document.querySelector('#main') || document.querySelector('#activityRoot');
  if(!r) return;
  if(state.weekdayActivity['목요일'] === 'hub'){
    clearInterval(state.courtPaintHandle);
    r.innerHTML = `<div class="program-view" data-day="목요일" aria-label="목요일 수업">${dayHeaderShell('목요일')}<div id="activityRoot"></div></div>`;
    wireDaySwitcher(r);
    const host = r.querySelector('#activityRoot');
    host.innerHTML = weekdayHubHtml('목요일');
    wireWeekdayHub(host, '목요일');
    return;
  }
  if(state.thursdayTab === 'power'){ state.thursdayTab = 'kick'; state.kickMode = 'best'; }
  state.weekdayActivity['목요일'] = state.thursdayTab;
  const rt = state.roundTimer;
  const visibleCount = 10;
  state.visibleCourtsCount = 10;
  const courtCols = 5;

  r.innerHTML = `<div class="sparring-room">
    ${dayHeaderShell('목요일')}
    ${weekdaySubbarHtml('목요일', state.thursdayTab)}
    ${state.thursdayTab==='kick'?'<div id="thursdayKickMount"></div>':state.thursdayTab==='boss'?'<div id="thursdayBossMount"></div>':state.thursdayTab==='relay'?'<div id="thursdayRelayMount"></div>':state.thursdayTab==='combo'?`
    ${(()=>{const total=state.comboTotal||0;const base=Math.max(0,total-state.comboSeq.length);const tier=total>=49?6:total>=37?5:total>=28?4:total>=19?3:total>=10?2:1;const tierLabel=tier===6?'👑 LEGENDARY MASTER!':tier===5?'🔴 SUPER NOVA!':tier===4?'🟠 FIRE COMBO!':tier===3?'🟣 HYPER COMBO!':tier===2?'🔵 SPEED COMBO!':'🟢 WARM-UP COMBO';return `<section class="combo-room combo-tiered" data-combo-tier="${tier}"><header class="sport-heading"><div><h2>발차기 콤보</h2></div><div class="combo-head-actions">${total>0?`<span class="combo-total-pill"><b>🔥 ${total} COMBO</b><small>${tierLabel}</small></span>`:''}<button type="button" id="drawComboSeqBtn" class="sport-primary">3동작 콤보 뽑기</button><button type="button" id="resetComboSeqBtn">초기화</button></div></header>
      <div class="combo-cards combo-arcade-cards">${state.comboSeq.length?state.comboSeq.map((m,i)=>`<article class="combo-arcade-card" style="--combo-i:${i}"><span class="combo-step-badge">${base+i+1}</span><h3>${esc(m)}</h3></article>${i<state.comboSeq.length-1?'<div class="combo-arrow" aria-hidden="true">⚡</div>':''}`).join(''):'<p class="combo-empty-hint">⚡ [3동작 콤보 뽑기]를 누르면 멋진 연속 발차기 미션이 등장해요!</p>'}</div>`;})()}
      <details class="combo-edit"><summary>콤보 항목 관리</summary><div class="combo-items">${state.comboItems.map((item,idx)=>`<span>${esc(item)}<button type="button" data-del-combo="${idx}" aria-label="${esc(item)} 삭제">×</button></span>`).join('')}</div><div class="combo-add"><input id="newComboMoveInput" placeholder="동작 추가 · 예: 뛰어앞차기"><button type="button" id="addComboMoveBtn">항목 추가</button></div></details></section>`:`
    <section class="referee-room">
    <section class="round-console round-console-centered" aria-label="라운드 타이머">
      <div class="round-centered-clock-wrap">
        <span class="round-centered-tag">라운드 타이머</span>
        <div class="round-clock" role="timer">${fmtArenaTime(classClockRemaining(rt))}</div>
      </div>
      <div class="round-centered-controls">
        <button type="button" id="toggleRoundTimerBtn" class="sport-primary">${rt.running?'일시정지':rt.hasStarted?'계속하기':'시작'}</button>
        <button type="button" id="resetRoundTimerBtn">초기화</button>
        ${timerVoiceToggleButtonHtml()}
        <span class="round-custom-inline"><input id="customRoundSecInput" type="number" min="1" max="999" value="${rt.seconds}" aria-label="경기 시간(초)"><span>초</span><button type="button" id="applyRoundSecBtn">적용</button></span>
      </div>
    </section>
    <header class="arena-toolbar"><div><h2>실시간 심판 전광판</h2><p>10개 경기장 고정 (5×2) · 심판 휴대폰과 실시간으로 연결돼요</p></div><div><button type="button" id="refereeFocusBtn" class="sport-primary" aria-label="심판 전광판 큰화면으로 보기">⛶ 큰화면</button><button type="button" id="toggleCourtQrBtn" class="sport-primary" aria-expanded="${state.showCourtQrs}">📱 심판 접속</button><button type="button" id="refereeReconnectBtn">🔄 전체 심판 재접속</button><button type="button" id="toggleScoreRulesBtn" aria-expanded="${Boolean(state.showScoreRules)}">📋 득점 기준</button><button type="button" id="togglePenaltyGuideBtn" aria-expanded="${state.showPenaltyReasons}" aria-controls="sparringPenaltyGuide">${state.showPenaltyReasons?'감점 사유 숨기기':'감점 사유 보기'}</button><button type="button" id="resetAllRefereesBtn" class="arena-danger-btn">전체 심판 초기화</button></div></header>
    ${renderSparringPenaltyGuide()}
    <div class="arena-stage arena-stage-many arena-fixed-10">
      <div class="arena-grid arena-grid-5x2" style="--court-cols:${courtCols}">${Array.from({length:visibleCount},(_,i)=>renderCourtScoreboard(i+1)).join('')}</div>
    </div>
    ${state.showCourtQrs?`<div class="sparring-qr-modal" id="sparringQrModal" role="dialog" aria-modal="true" aria-label="겨루기 심판 접속 QR">
      <div class="sparring-qr-dialog">
        <header class="sparring-qr-head">
          <div><h3>겨루기 심판 접속 QR (1~10경기장)</h3><p>심판 휴대폰 카메라로 해당 경기장 QR을 스캔하면 바로 연결돼요 · 연결 코드 <b>${esc(state.session)}</b></p></div>
          <button type="button" id="closeCourtQrModalBtn" class="sparring-qr-close">닫기 ✕</button>
        </header>
        <div class="sparring-qr-grid-10">${Array.from({length:10},(_,i)=>i+1).map(c=>{const item=state.arenas[c]||makeEmptyArenas()[c];const url=`${location.origin}/join?code=${encodeURIComponent(state.session)}&mode=referee&court=${c}&token=${encodeURIComponent(state.refereeTokens[c]||'')}`;return `<article class="sparring-qr-card"><h4>${c}경기장</h4><img alt="${c}경기장 심판 QR" src="${makeQrDataUrl(url)}"><span class="sparring-qr-conn">${item.connectedReferees||0}/${item.refereeCount||1}명 연결</span></article>`;}).join('')}</div>
      </div>
    </div>`:''}
    ${state.showScoreRules?`<div class="sparring-qr-modal" id="sparringScoreRulesModal" role="dialog" aria-modal="true" aria-label="겨루기 득점 기준">
      <div class="sparring-qr-dialog sparring-rules-dialog">
        <header class="sparring-qr-head">
          <div><h3>📋 겨루기 득점 기준</h3><p>심판 전광판 및 휴대폰 심판 패드에 적용되는 점수 기준이에요.</p></div>
          <button type="button" id="closeScoreRulesModalBtn" class="sparring-qr-close">닫기 ✕</button>
        </header>
        <div class="sparring-rules-grid">
          ${[['주먹 몸통','1점','#38bdf8'],['발 몸통','2점','#34d399'],['발 머리','3점','#facc15'],['몸통 회전','4점','#f97316'],['머리 회전','6점','#ef4444'],['상대 가점(감점)','+1 / +2점','#a855f7']].map(([n,sc,col])=>`<div class="sparring-rule-card" style="--rule-accent:${col}"><span>${n}</span><strong>${sc}</strong></div>`).join('')}
        </div>
      </div>
    </div>`:''}
    </section>`}</div>`;

  wireDaySwitcher(r);
  wireWeekdaySubbar(r, '목요일');
  bindCourtSettings(r);
  window.syncTimerVoiceControls?.();
  r.querySelector('#refereeReconnectBtn')?.addEventListener('click',async()=>{
    const btn=r.querySelector('#refereeReconnectBtn');
    if(btn)btn.disabled=true;
    try{
      if(!state.session)await ensureSession();
      const x=await api(`/api/session/${state.session}/reconnect-phones`,{mode:'referee'});
      if(x.arenas)state.arenas=x.arenas;
      connectEvents();
      renderThursdayStudio();
      toast('연결된 심판 휴대폰에 재접속 신호를 보내고 경기장 상태를 새로고침했어요.');
    }catch{toast('심판 재접속에 실패했어요. 인터넷 연결을 확인해 주세요.');}
    finally{const b=document.querySelector('#refereeReconnectBtn');if(b)b.disabled=false;}
  });
  r.querySelector('#toggleScoreRulesBtn')?.addEventListener('click',()=>{
    state.showScoreRules=!state.showScoreRules;
    renderThursdayStudio();
  });
  r.querySelector('#closeScoreRulesModalBtn')?.addEventListener('click',()=>{
    state.showScoreRules=false;
    renderThursdayStudio();
  });
  r.querySelector('#sparringScoreRulesModal')?.addEventListener('click',e=>{
    if(e.target.id==='sparringScoreRulesModal'){state.showScoreRules=false;renderThursdayStudio();}
  });
  r.querySelector('#togglePenaltyGuideBtn')?.addEventListener('click',event=>{
    const open=state.showPenaltyReasons=!state.showPenaltyReasons;
    r.querySelector('#sparringPenaltyGuide').hidden=!open;
    event.currentTarget.setAttribute('aria-expanded',String(open));
    event.currentTarget.textContent=open?'감점 사유 숨기기':'감점 사유 보기';
  });
  clearInterval(state.courtPaintHandle);
  if(state.thursdayTab==='referee')state.courtPaintHandle=setInterval(()=>{
    if(state.view!=='week'||chosenDay!=='목요일'||state.thursdayTab!=='referee'){clearInterval(state.courtPaintHandle);return;}
    paintCourtClocks();
  },50);
  if(state.thursdayTab==='referee'){
    const toolbar=r.querySelector('.arena-toolbar > div');
    if(toolbar){const status=document.createElement('small');status.setAttribute('data-wake-status','');status.textContent=screenWake.message;toolbar.append(status);}
    refreshScreenWakeLock();
  }

  if(state.thursdayTab === 'kick'){
    drawKick();
    return;
  }
  if(state.thursdayTab === 'boss'){
    const mountEl = $('#thursdayBossMount');
    if(mountEl && window.DojangBossRaid){
      window.DojangBossRaid.mount(mountEl, {
        getPeople: () => state.people,
        getSessionCode: () => state.session,
        getKickJoinUrl: () => kickJoinUrl(),
        setKickRunning: (running) => {
          state.kickBoard.running = Boolean(running);
          syncKickStateToServer();
        },
        reconnectKickPhones: async () => {
          try {
            if (!state.session) await ensureSession();
            const x = await api(`/api/session/${state.session}/reconnect-phones`, { mode: 'kick' });
            if (x.people) state.people = x.people;
            connectEvents();
            window.DojangBossRaid.onPeopleChange();
            toast('연결된 휴대폰에 재접속 신호를 보냈어요.');
          } catch {
            toast('재접속에 실패했어요. 인터넷 연결을 확인해 주세요.');
          }
        }
      });
    }
    return;
  }
  if(state.thursdayTab === 'relay'){
    const mountEl = $('#thursdayRelayMount');
    if(mountEl && window.DojangRelayRace){
      window.DojangRelayRace.mount(mountEl, {
        getPeople: () => state.people,
        getSessionCode: () => state.session,
        getKickJoinUrl: () => kickJoinUrl(),
        setKickRunning: (running) => {
          state.kickBoard.running = Boolean(running);
          syncKickStateToServer();
        },
        reconnectKickPhones: async () => {
          try {
            if (!state.session) await ensureSession();
            const x = await api(`/api/session/${state.session}/reconnect-phones`, { mode: 'kick' });
            if (x.people) state.people = x.people;
            connectEvents();
            window.DojangRelayRace.onPeopleChange();
            toast('연결된 휴대폰에 재접속 신호를 보냈어요.');
          } catch {
            toast('재접속에 실패했어요. 인터넷 연결을 확인해 주세요.');
          }
        }
      });
    }
    return;
  }
  r.querySelector('#applyRoundSecBtn')?.addEventListener('click', () => {
    const val = Math.max(1, Math.min(999, Number(r.querySelector('#customRoundSecInput')?.value || 90)));
    stopRoundTimer();
    rt.seconds = val;
    rt.left = val;
    rt.remainingMs=val*1000;
    rt.hasStarted=false;
    syncAllVisibleArenas(false);
    renderThursdayStudio();
  });
  r.querySelector('#toggleRoundTimerBtn')?.addEventListener('click', toggleRoundTimer);
  /* v45: 라운드 시작 전에도 심판 전광판을 큰화면(전체화면 몰입)으로 본다 */
  r.querySelector('#refereeFocusBtn')?.addEventListener('click', () => window.DojangFocusStage?.enter('#app .referee-room'));
  r.querySelector('#resetRoundTimerBtn')?.addEventListener('click', async () => {
    stopRoundTimer();
    rt.left = rt.seconds;
    rt.remainingMs=rt.seconds*1000;
    rt.hasStarted=false;
    await resetVisibleScores(true);
  });

  r.querySelectorAll('[data-del-combo]').forEach(b => b.onclick = () => {
    state.comboItems.splice(+b.dataset.delCombo, 1);
    saveComboItems(state.comboItems);
    renderThursdayStudio();
  });
  r.querySelector('#addComboMoveBtn')?.addEventListener('click', () => {
    const txt = (r.querySelector('#newComboMoveInput')?.value || '').trim();
    if(!txt) return;
    state.comboItems.push(txt);
    saveComboItems(state.comboItems);
    renderThursdayStudio();
  });
  r.querySelector('#drawComboSeqBtn')?.addEventListener('click', () => {
    if(!state.comboItems.length) return;
    state.comboSeq = Array.from({length:3}, () => state.comboItems[Math.floor(Math.random()*state.comboItems.length)]);
    state.comboIdx = 0;
    state.comboTotal = (state.comboTotal || 0) + state.comboSeq.length;
    renderThursdayStudio();
  });
  r.querySelector('#resetComboSeqBtn')?.addEventListener('click', () => {
    state.comboSeq = [];
    state.comboIdx = 0;
    state.comboTotal = 0;
    renderThursdayStudio();
  });

  r.querySelector('#toggleCourtQrBtn')?.addEventListener('click', () => {
    state.showCourtQrs = !state.showCourtQrs;
    renderThursdayStudio();
  });
  r.querySelector('#closeCourtQrModalBtn')?.addEventListener('click', () => {
    state.showCourtQrs = false;
    renderThursdayStudio();
  });
  r.querySelector('#sparringQrModal')?.addEventListener('click', e => {
    if(e.target?.id === 'sparringQrModal'){
      state.showCourtQrs = false;
      renderThursdayStudio();
    }
  });
  async function resetVisibleScores(stopMatch = false) {
    try {
      if (state.session) {
        const responses = await Promise.all(Array.from({ length: visibleCount }, (_, index) =>
          api(`/api/session/${state.session}/arena-sync`, { court: index + 1, blueScore: 0, redScore: 0, ...(stopMatch ? {active:false,remainingMs:rt.seconds*1000,seconds:rt.seconds} : {}) })
        ));
        const latest = responses[responses.length - 1]?.arenas;
        if (latest) state.arenas = latest;
      }
      for(let c=1; c<=visibleCount; c++){
        if(!state.arenas[c]) state.arenas[c] = makeEmptyArenas()[c];
        state.arenas[c].blueScore = 0;
        state.arenas[c].redScore = 0;
        if(stopMatch)state.arenas[c].active=false;
      }
      if(state.view==='week'&&chosenDay==='목요일')renderThursdayStudio();
      toast(stopMatch?'시간과 보이는 경기장 점수를 초기화했어요.':'보이는 경기장 점수를 초기화했어요.');
    } catch (error) {
      if(state.view==='week'&&chosenDay==='목요일')renderThursdayStudio();
      toast(error.message || '점수 초기화를 서버에 저장하지 못했어요. 다시 눌러 주세요.');
    }
  }
  r.querySelector('#resetAllRefereesBtn')?.addEventListener('click', async () => {
    if(!confirm('1~10경기장 모든 심판 연결을 끊고 심판 휴대폰 화면을 종료할까요?'))return;
    stopRoundTimer();
    try{
      if(state.session){
        const x = await api(`/api/session/${state.session}/referees-reset-all`, {});
        if(x.arenas) state.arenas = x.arenas;
      }
      renderThursdayStudio();
      toast('모든 경기장 심판 연결을 초기화했어요.');
    }catch(error){
      toast(error.message || '전체 심판 초기화에 실패했어요.');
    }
  });
}

/* ===== 휴대폰 참가 화면 ===== */
let kickLockGuardBound = false;
function syncKickPhoneLockClass(){
  const onJoin = location.pathname === '/join';
  const locked = Boolean(onJoin && state.joinMode !== 'referee' && state.kickCfg.locked && !state.phoneEnded);
  document.body.classList.toggle('kick-phone-join', onJoin && state.joinMode !== 'referee');
  document.body.classList.toggle('kick-phone-locked', locked);
  if (locked) {
    try { history.pushState({ kickLock: true }, '', location.href); } catch {}
  }
}
function ensureKickLockGuards(){
  if(kickLockGuardBound) return;
  kickLockGuardBound = true;
  window.addEventListener('popstate', () => {
    if(state.phoneLeft || (state.phoneEnded && location.pathname === '/join')){
      // 원칙: QR 경유로는 플레이룸 홈에 절대 닿지 않는다. 끊김·초기화 뒤 뒤로가기도 종료 안내로 되돌린다.
      try{ history.pushState({ phoneLeft: true }, '', state.phoneLeft ? '/join?left=1' : location.href); }catch{}
      document.documentElement.classList.add('phone-join-boot','phone-left-boot');
      document.querySelector('.app-shell')?.classList.add('hidden');
      joinScreen.classList.remove('hidden');
      drawJoin();
      return;
    }
    if((state.kickCfg.locked || location.pathname === '/join') && !state.phoneEnded){
      try{ history.pushState({ kickLock: true }, '', location.href); }catch{}
    }
  });
  window.addEventListener('beforeunload', e => {
    if(state.kickCfg.locked && !state.phoneEnded){
      e.preventDefault();
      e.returnValue = '';
    }
  });
  // Block any navigation bar / home / back link clicks while locked
  document.addEventListener('click', e => {
    if(!document.body.classList.contains('kick-phone-locked')) return;
    if(e.target?.closest?.('#kickUnlockHoldBtn, #kickUnlockConfirm')) return;
    if(e.target?.closest?.('header, nav, .topbar, .app-nav, .nav, a[href], [data-nav], [data-home]')){
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }, true);
  // Block hardware/keyboard back & home shortcuts while locked
  window.addEventListener('keydown', e => {
    if(!document.body.classList.contains('kick-phone-locked')) return;
    if(e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'GoBack' || e.key === 'Home' || (e.altKey && e.key === 'ArrowLeft')){
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
}
async function requestPhoneFullscreen(){
  if(state.phoneEnded)return;
  if(window.DojangPhoneOrientation){await window.DojangPhoneOrientation.enter();return;}
  try{
    if(!document.fullscreenElement){
      if(document.documentElement.requestFullscreen){
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => document.documentElement.requestFullscreen());
      }
    }
  }catch{}
  try{ await screen.orientation?.lock?.('portrait'); }catch{}
}
async function reconnectPhoneSession(){
  if(state.phoneLeft || state.phoneNoReconnect || state.joinBusy)return;
  const epoch=state.phoneSessionEpoch||0;
  window.DojangPhoneOrientation?.start();
  if(state.joinMode === 'referee'){
    state.phoneEnded = false;
    state.endMessage = '';
    state.refereeFeedback = '다시 접속 중…';
    const key = `dojang-referee:${state.joinCode}:${state.joinCourt}`;
    state.joinBusy=true;
    try{
      if(!state.refereeToken && state.refereeInviteToken) state.refereeToken = state.refereeInviteToken;
      let x;
      try{ x = await api(`/api/session/${state.joinCode}/referee-connect`, { court: state.joinCourt }); }
      catch(err){
        if(!state.refereeCredential || err.status !== 403) throw err;
        state.refereeCredential = '';
        x = await api(`/api/session/${state.joinCode}/referee-connect`, { court: state.joinCourt });
      }
      if(state.phoneLeft || epoch!==(state.phoneSessionEpoch||0)){
        releasePhoneConnection(state.joinCode, 'referee', {credential:x.refereeCredential,court:state.joinCourt});
        return;
      }
      state.arenas = x.arenas;
      state.refereeCredential = x.refereeCredential;
      state.refereeSeat = x.seat;
      state.refereeGeneration = x.arenas[state.joinCourt].refereeGeneration;
      state.joined = true;
      state.refereeFeedback = '다시 연결되었어요.';
      try{ sessionStorage.setItem(key, x.refereeCredential); }catch{}
      if(state.joinCode) connectEventsForJoin(state.joinCode);
      drawRefereePad();
      refreshScreenWakeLock();
    }catch(error){
      if(state.phoneLeft || epoch!==(state.phoneSessionEpoch||0))return;
      state.phoneEnded = true;
      state.endMessage = error.message === 'referees_full' ? '심판석이 모두 연결돼 있어요. 사범님에게 확인해 주세요.' : '다시 접속하지 못했어요. 경기장 QR을 다시 스캔해 주세요.';
      drawJoin();
    }
    finally{state.joinBusy=false;}
    return;
  }
  state.phoneEnded = false;
  state.endMessage = '';
  state.joined = false;
  state.sensorNotice = '다시 접속 중…';
  if(state.joinCode) connectEventsForJoin(state.joinCode);
  drawJoin();
  if(state.joinMode === 'kick' && state.joinCode) await joinAndLock(true);
}
function drawJoin(){
  if(state.phoneLeft){
    ensureKickLockGuards();
    const canReconnect = !state.phoneNoReconnect && !!state.joinCode;
    const msg = state.phoneNoReconnect
      ? '참가가 초기화되어 연결을 종료했어요. 다시 참가하려면 새 QR을 스캔해 주세요.'
      : '연결과 센서를 종료했어요. 창이 자동으로 닫히지 않으면 이 탭을 직접 닫아 주세요.';
    joinScreen.innerHTML=`<div class="phone-ended"><section class="phone-ended-card"><h1>나갔어요</h1><p>${msg}</p><div class="phone-ended-actions">${canReconnect?'<button type="button" id="phoneReconnectBtn" class="phone-reconnect-btn">🔄 다시 접속</button>':''}<button type="button" id="phoneExitBtn" class="phone-leave-btn">나가기</button></div><p id="phoneLeaveStatus" role="status"></p></section></div>`;
    if(canReconnect) $('#phoneReconnectBtn')?.addEventListener('click',()=>{state.phoneLeft=false;reconnectPhoneSession();});
    $('#phoneExitBtn')?.addEventListener('click',exitPhoneToHome);
    return;
  }
  if(state.phoneEnded){
    ensureKickLockGuards();
    joinScreen.innerHTML=`<div class="phone-ended" style="min-height:100dvh;display:grid;place-items:center;padding:24px;background:#0b0f1c;color:white"><section class="phone-ended-card" style="max-width:460px;width:100%"><h1>참가 종료</h1><p>${esc(state.endMessage||'연결을 종료했어요.')}</p><div class="phone-ended-actions">${state.phoneNoReconnect?'':'<button type="button" id="phoneReconnectBtn" class="phone-reconnect-btn">🔄 다시 접속</button>'}<button type="button" id="phoneExitBtn" class="phone-leave-btn">나가기</button></div><p class="phone-ended-hint">다시 연결이 안 되면 사범님 화면의 QR을 다시 스캔해 주세요.</p><p id="phoneLeaveStatus" role="status"></p></section></div>`;
    $('#phoneReconnectBtn')?.addEventListener('click', reconnectPhoneSession);
    $('#phoneExitBtn')?.addEventListener('click',exitPhoneToHome);
    return;
  }
  if(state.joinMode === 'referee'){
    drawRefereePad();
    return;
  }
  const solo=state.joinMode==='solo',good=!!state.joinCode||solo,cfg=state.kickCfg;
  ensureKickLockGuards();
  syncKickPhoneLockClass();
  if(cfg.locked){
    try{ history.pushState({ kickLock: true }, '', location.href); }catch{}
  }
  joinScreen.innerHTML=`
    <div style="min-height:100dvh;display:grid;place-items:center;padding:18px;background:#0b0f1c;">
      <div style="width:100%;max-width:440px;background:#121726;border:1px solid #2a334d;border-radius:22px;padding:24px;color:#fff;">
        <div style="font-size:12px;font-weight:900;letter-spacing:1.4px;color:#38bdf8;margin-bottom:6px;">DOJANG ARCADE · KICK</div>
        <h1 style="margin:0 0 8px;font-size:28px;">${solo?'혼자 타격 측정':state.joined?esc(state.name)+' 연결됨':'타격 챌린지 연결 중'}</h1>
        <p style="margin:0 0 16px;color:#94a3b8;font-size:15px;">${!good?'참여 코드가 없어요. 화면의 QR을 다시 스캔해 주세요.':solo?'휴대폰 센서로 횟수와 0~500점 파워를 측정해요.':state.joined?'이름 입력 없이 팀에 참가했어요. 아래 버튼을 누르면 전체화면 + 미트 강력 터치 잠금이 켜져요.':state.joinTeam?`${state.joinTeam}팀에 자동 연결하고 있어요.`:'가장 앞의 빈 팀에 자동 배정하고 있어요.'}</p>
        <button id="joinBtn" ${good?'':'disabled'} style="width:100%;padding:13px;border-radius:14px;border:none;background:#fde047;color:#0f172a;font-size:19px;font-weight:800;cursor:pointer;">${solo?'센서 켜고 혼자 측정':'센서 켜고 전체화면 터치 잠금'}</button>
        <p data-wake-status>${esc(screenWake.message)}</p><p id="sensorNotice" role="status">${esc(state.sensorNotice||'휴대폰을 미트에 단단히 고정하고 주변 공간을 확인해 주세요.')}</p>
        <p data-phone-sensor-settings style="font-size:13px;color:#cbd5e1"></p>
        <p data-phone-orientation-status role="status"></p>
        <div class="phone-prelock-actions">${good && !solo ? '<button type="button" id="phoneReconnectPreBtn" class="phone-reconnect-btn">🔄 다시 접속</button>' : ''}<button type="button" id="phoneExitBtn" class="phone-leave-btn">나가기</button></div>
      </div>
    </div>

    <div id="kickLockOverlay" class="kick-lock-shield" style="display:${cfg.locked?'flex':'none'};position:fixed;inset:0;z-index:99999;background:#000;color:#fff;flex-direction:column;justify-content:space-between;align-items:center;padding:24px 18px;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;">
      <div style="text-align:center;">
        <div id="kickLockStatusText" style="font-size:14px;color:${state.kickBoard.running?'#38bdf8':'#fde047'};font-weight:800;">
          ${state.kickBoard.running?'● 측정 중 · 강력 터치 잠금':'⏸ 사범님 시작 대기 중 · 강력 터치 잠금'}
        </div>
        <div class="kick-lock-team" style="font-size:20px;font-weight:900;margin-top:6px;">${esc(state.name||'도전자')}</div>
        <p data-wake-status style="font-size:13px">${esc(screenWake.message)}</p>
        <p data-phone-sensor-settings style="font-size:12px;color:#cbd5e1"></p>
        <p data-phone-orientation-status role="status"></p>
      </div>
      <div style="text-align:center;pointer-events:none;">
        <div id="lockHits" style="font-size:64px;font-weight:900;line-height:1;color:#fde047;">${state.hits}</div>
        <div style="font-size:16px;color:#cbd5e1;margin-top:8px;">파워 <b id="lockPower" style="color:#38bdf8;">${state.lastPower}</b>점 · 최고 <b id="lockBest" style="color:#fde047;">${state.best}</b>점 / 500</div>
      </div>
      <div class="kick-lock-bottom" id="kickLockBottom">
        <button type="button" id="kickUnlockHoldBtn" class="kick-hold-unlock-btn" aria-label="한 손가락으로 2.5초 꾹 눌러 잠금 해제">
          <span class="kick-hold-fill" id="kickHoldFill"></span>
          <span class="kick-hold-label" id="kickHoldLabel">🔒 한 손가락으로 2.5초 꾹 눌러 잠금 해제</span>
        </button>
        <div class="kick-unlock-confirm" id="kickUnlockConfirm" hidden>
          <button type="button" id="kickLockReconnectBtn">🔄 다시 접속</button>
          <button type="button" id="kickConfirmExitBtn" class="is-danger">나가기</button>
        </div>
      </div>
    </div>
  `;

  $('#joinBtn')?.addEventListener('click',()=>joinAndLock(true));
  $('#phoneExitBtn')?.addEventListener('click',()=>leavePhoneSession());
  $('#phoneReconnectPreBtn')?.addEventListener('click',reconnectPhoneSession);

  const overlay = $('#kickLockOverlay');
  const holdBtn = $('#kickUnlockHoldBtn');
  const holdFill = $('#kickHoldFill');
  const holdLabel = $('#kickHoldLabel');
  const confirmBox = $('#kickUnlockConfirm');
  if(overlay){
    // Absorb accidental mitt impacts anywhere on the screen.
    const absorbImpact = e => {
      if(e.target?.closest?.('#kickUnlockHoldBtn, #kickUnlockConfirm')) return;
      e.preventDefault();
      e.stopPropagation();
      if(!document.fullscreenElement && state.kickCfg.locked) requestPhoneFullscreen();
    };
    overlay.addEventListener('touchstart', absorbImpact, { passive: false });
    overlay.addEventListener('touchmove', absorbImpact, { passive: false });
    overlay.addEventListener('contextmenu', e => e.preventDefault());
  }
  if(holdBtn && holdFill && holdLabel && confirmBox){
    const HOLD_MS = 2500;
    let activePointer = null;
    let startX = 0, startY = 0, startedAt = 0, rafId = 0;
    const resetHold = () => {
      activePointer = null;
      cancelAnimationFrame(rafId);
      holdFill.style.width = '0%';
      holdBtn.classList.remove('is-holding');
      holdLabel.textContent = '🔒 한 손가락으로 2.5초 꾹 눌러 잠금 해제';
    };
    const tickHold = () => {
      if(activePointer === null) return;
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, (elapsed / HOLD_MS) * 100);
      holdFill.style.width = pct + '%';
      holdLabel.textContent = `잠금 해제 중… ${Math.max(0.1, (HOLD_MS - elapsed) / 1000).toFixed(1)}초`;
      if(elapsed >= HOLD_MS){
        resetHold();
        state.kickCfg.locked = false;
        syncKickPhoneLockClass();
        holdBtn.hidden = true;
        confirmBox.hidden = false;
        return;
      }
      rafId = requestAnimationFrame(tickHold);
    };
    holdBtn.addEventListener('pointerdown', e => {
      e.preventDefault();
      if(activePointer !== null || !e.isPrimary){ resetHold(); return; }
      activePointer = e.pointerId;
      startX = e.clientX; startY = e.clientY; startedAt = Date.now();
      holdBtn.classList.add('is-holding');
      try{ holdBtn.setPointerCapture(e.pointerId); }catch{}
      rafId = requestAnimationFrame(tickHold);
    });
    holdBtn.addEventListener('pointermove', e => {
      if(e.pointerId !== activePointer) return;
      if(Math.hypot(e.clientX - startX, e.clientY - startY) > 14) resetHold();
    });
    holdBtn.addEventListener('pointerup', e => { if(e.pointerId === activePointer) resetHold(); });
    holdBtn.addEventListener('pointercancel', resetHold);
    holdBtn.addEventListener('lostpointercapture', resetHold);
    holdBtn.addEventListener('contextmenu', e => e.preventDefault());
    $('#kickLockReconnectBtn')?.addEventListener('click', reconnectPhoneSession);
    $('#kickConfirmExitBtn')?.addEventListener('click', leavePhoneSession);
  }
  updateJoinKickUiStatus();paintWakeStatus();paintPhoneSensorSettings();
  window.DojangPhoneOrientation?.paint();
}

async function joinAndLock(activateSensors=true){
  if(state.joinBusy||state.phoneEnded)return;
  const epoch=state.phoneSessionEpoch||0;
  state.joinBusy=true;
  try{
    const needsGesture=typeof window.DeviceMotionEvent?.requestPermission==='function';
    if(activateSensors&&needsGesture){
      const permission=await DeviceMotionEvent.requestPermission();
      if(permission!=='granted')throw new Error('동작 센서 권한이 필요해요. 브라우저 설정을 확인해 주세요.');
    }
    if(state.phoneEnded || epoch!==(state.phoneSessionEpoch||0))return;
    if(state.joinMode==='solo'){
      state.joined=true;state.name='혼자 측정';state.kickBoard.running=true;
    }else if(!state.joined){
      let uid;
      try{uid=sessionStorage.getItem(`dojang-kick-id:${state.joinCode}`);if(!uid){uid=crypto.randomUUID();sessionStorage.setItem(`dojang-kick-id:${state.joinCode}`,uid);}}
      catch{uid=crypto.randomUUID();}
      globalThis.startPhoneBatteryWatch?.();
      const x=await api(`/api/session/${state.joinCode}/join`,{id:uid,joinToken:state.joinToken,...(globalThis.phoneBatteryPayload?.()||{}),...(state.joinTeam!==null?{team:state.joinTeam}:{})});
      if(state.phoneEnded || epoch!==(state.phoneSessionEpoch||0)){
        releasePhoneConnection(state.joinCode,'kick',{id:x.person.id,token:x.participantToken});
        return;
      }
      if(Number(x.kickState.roundId||0)<state.roundId){endPhoneSession('참가 정보가 초기화됐어요. 새 QR을 스캔해 주세요.',{noReconnect:true});return;}
      state.participantToken=x.participantToken;
      try{sessionStorage.setItem(`dojang-kick-token:${state.joinCode}`,x.participantToken);}catch{}
      state.personId=x.person.id;state.name=x.person.name;state.joined=true;
      state.hits=x.person.hits;state.best=x.person.best;state.lastPower=x.person.power||0;
      applyPhoneKickState(x.kickState,x.person);
      clearInterval(state.participantHeartbeat);state.participantHeartbeat=setInterval(heartbeatParticipant,10000);
    }
    if(!('DeviceMotionEvent' in window)){state.sensorNotice='이 브라우저는 동작 센서를 지원하지 않아요. 센서가 있는 휴대폰에서 열어 주세요.';drawJoin();return;}
    if(needsGesture&&!activateSensors){drawJoin();return;}
    if(activateSensors)await requestPhoneFullscreen();
    if(state.phoneEnded || epoch!==(state.phoneSessionEpoch||0))return;
    stopMotion();state.kickCfg.locked=true;state.measured=true;resetMotionPeak();
    window.addEventListener('devicemotion',onMotion);drawJoin();
  }catch(error){
    if(state.phoneEnded || epoch!==(state.phoneSessionEpoch||0))return;
    const messages={team_occupied:'해당 팀은 이미 연결돼 있어요. 다른 빈 팀 QR을 스캔해 주세요.',teams_full:'모든 팀이 연결돼 있어요. 사범님이 팀 수를 늘린 뒤 다시 스캔해 주세요.',participant_reconnect_forbidden:'이전 참가 연결이 종료됐어요. QR을 다시 스캔해 주세요.',join_closed:'사범님이 참가를 종료했어요. 새 QR을 스캔해 주세요.',session_not_found:'수업 연결이 만료됐어요. 새 QR을 스캔해 주세요.',invalid_team:'팀 번호를 확인해 주세요. 새 QR을 스캔해 주세요.'};
    if(error.status===403||error.status===404||error.status===409||error.message==='invalid_team'){if(error.message==='join_closed')state.phoneLeft=false;endPhoneSession(messages[error.message]||error.message,{noReconnect:['join_closed','participant_reconnect_forbidden','session_not_found'].includes(error.message)});}
    else{state.sensorNotice=messages[error.message]||error.message;drawJoin();}
  }finally{state.joinBusy=false;refreshScreenWakeLock();}
}

function endPhoneSession(message,opts={}){
  state.phoneEnded=true;state.endMessage=message;state.joined=false;state.kickCfg.locked=false;
  state.phoneNoReconnect=!!opts.noReconnect;
  syncKickPhoneLockClass();
  state.phoneSessionEpoch=(state.phoneSessionEpoch||0)+1;
  clearInterval(state.refereeClockHandle);
  state.pendingScore=null;clearTimeout(state.scoreRetry);clearInterval(state.participantHeartbeat);
  closeSessionEvents();stopMotion();
  state.participantToken='';
  try{sessionStorage.removeItem(`dojang-kick-token:${state.joinCode}`);sessionStorage.removeItem(`dojang-kick-id:${state.joinCode}`);}catch{}
  if(window.DojangPhoneOrientation)window.DojangPhoneOrientation.stop();
  else{try{screen.orientation?.unlock?.();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}catch{}}
  refreshScreenWakeLock();drawJoin();
}
function releasePhoneConnection(code,mode,{id,token,credential,court}={}){
  if(!['kick','referee'].includes(mode) || !code || (mode==='referee'?!credential:!id||!token))return;
  const referee=mode==='referee',path=`/api/session/${encodeURIComponent(code)}/${referee?'referee-leave':'leave'}`;
  const body=JSON.stringify(referee?{court}:{id,participantToken:token});
  return fetch(path,{method:'POST',headers:{'Content-Type':'application/json',[referee?'X-Referee-Token':'X-Participant-Token']:referee?credential:token},body,keepalive:true})
    .then(response=>{if(!response.ok&&response.status!==403&&response.status!==404)throw new Error('leave_failed');})
    .catch(()=>{if(!referee){try{navigator.sendBeacon?.(path,new Blob([body],{type:'application/json'}));}catch{}}const notice=$('#phoneLeaveStatus');if(notice)notice.textContent='기기 연결은 종료했어요. 통신이 끊긴 경우 사범님에게 연결 해제를 확인해 주세요.';});
}
function leavePhoneSession(){
  if(state.phoneLeft)return;
  const code=state.joinCode,mode=state.joinMode,connection={id:state.personId,token:state.participantToken,credential:state.refereeCredential,court:state.joinCourt};
  state.phoneLeft=true;
  endPhoneSession('참가를 종료했어요. 이 탭을 닫아 주세요.',{noReconnect:state.phoneNoReconnect});
  try{sessionStorage.removeItem(`dojang-referee:${code}:${state.joinCourt}`);}catch{}
  state.refereeCredential='';state.refereeToken='';state.refereeInviteToken='';state.personId='';
  releasePhoneConnection(code,mode,connection);
  exitPhoneToHome();
}
function exitPhoneToHome(){
  // QR로 연 탭은 브라우저 정책상 window.close가 막힐 수 있다.
  // 페이지 이동(새로고침)에 기대지 않고, 그 자리에서 잠금 안내 화면으로 확실히 바꾼 뒤 창 닫기를 시도한다.
  state.phoneLeft=true;state.phoneEnded=true;state.joined=false;state.kickCfg.locked=false;
  syncKickPhoneLockClass();
  // 연결·센서 종료는 endPhoneSession/leavePhoneSession이 이미 했다. 여기서는 화면 전환만 한다.
  try{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}catch{}
  document.documentElement.classList.add('phone-join-boot','phone-left-boot');
  document.querySelector('.app-shell')?.classList.add('hidden');
  joinScreen.classList.remove('hidden');
  ensureKickLockGuards();
  try{history.replaceState(null,'','/join?left=1');history.pushState({ phoneLeft: true }, '', '/join?left=1');}catch{}
  drawJoin();
  try{window.close();}catch{}
}
async function heartbeatParticipant(){
  if(!state.joined||state.phoneEnded||state.joinMode!=='kick'||state.heartbeatBusy)return;
  state.heartbeatBusy=true;
  try{
    globalThis.startPhoneBatteryWatch?.();
    const x=await api(`/api/session/${state.joinCode}/heartbeat`,{id:state.personId,...(globalThis.phoneBatteryPayload?.()||{})});
    if(!state.joined)return;
    applyPhoneKickState(x.kickState,x.person);flushPendingScore();refreshScreenWakeLock();
  }catch(error){if(error.status===403||error.status===404)endPhoneSession('참가 연결이 종료됐어요. 다시 참가하려면 QR을 스캔해 주세요.',{noReconnect:true});}
  finally{state.heartbeatBusy=false;}
}
async function flushPendingScore(){
  if(state.scoreBusy||!state.pendingScore||!state.joined||state.phoneEnded||state.joinMode!=='kick')return;
  const pending=state.pendingScore;state.scoreBusy=true;
  try{
    const x=await api(`/api/session/${state.joinCode}/kick`,pending);
    if(state.pendingScore===pending)state.pendingScore=null;
    if(state.joined&&pending.roundId===state.roundId)applyPhoneKickState(x.kickState,x.person);
  }catch(error){
    if(error.status===403||error.status===404)endPhoneSession('참가 연결이 종료됐어요. 다시 참가하려면 QR을 스캔해 주세요.',{noReconnect:true});
    else if(error.message==='round_changed')applyPhoneKickState(error.detail.kickState,error.detail.person);
  }finally{
    state.scoreBusy=false;
    if(state.pendingScore&&state.joined){clearTimeout(state.scoreRetry);state.scoreRetry=setTimeout(flushPendingScore,1000);}
  }
}

function arenaTimeMs(arena){return Math.max(0,arena?.active&&arena.deadline?arena.deadline-Date.now():arena?.remainingMs??(arena?.seconds||0)*1000);}
function fmtArenaTime(ms){return ms<=10000?(Math.max(0,ms)/1000).toFixed(2):fmt(Math.ceil(ms/1000));}
function paintCourtClocks(){
  document.querySelectorAll('[data-arena-clock]').forEach(el=>{el.textContent=fmtArenaTime(arenaTimeMs(state.arenas[el.dataset.arenaClock]));});
  const clock=document.querySelector('.round-clock');if(clock)clock.textContent=fmtArenaTime(classClockRemaining(state.roundTimer));
}
function paintRefereePad(){
  const arena=state.arenas[state.joinCourt];if(!arena)return;
  for(const [side,label] of [['blue','Blue'],['red','Red']]){
    const score=joinScreen.querySelector(`#ref${label}ScoreVal`),name=joinScreen.querySelector(`[data-ref-name="${side}"]`);
    if(score)score.textContent=arena[`${side}Score`];if(name)name.textContent=arena[`${side}Name`];
  }
  const penEl=joinScreen.querySelector('#refPenaltyRatio');
  if(penEl)penEl.textContent=`감점 ${arena.bluePenalties||0}:${arena.redPenalties||0}`;
  const online=state.streamOnline,chief=state.refereeSeat===1;
  const status=joinScreen.querySelector('#refStatusText');
  if(status)status.textContent=!online?'연결 복구 중 · 다시 접속 버튼을 눌러 복구할 수 있어요':`${chief?'주심':'심판 '+state.refereeSeat} · ${arena.connectedReferees||0}/${arena.refereeCount||1}명 연결 · ${arena.active?'진행 중':'정지 (갈려)'} · ${Math.floor((arena.refereeCount||1)/2)+1}명 합의`;
  joinScreen.querySelectorAll('[data-side],[data-ref-penalty]').forEach(btn=>{btn.disabled=!online||!arena.active||state.refereeBusy;});
  const gallyeoBtn=joinScreen.querySelector('#refGallyeoBtn');
  if(gallyeoBtn){
    gallyeoBtn.textContent=arena.active?'⏸ 갈려':'▶ 계속';
    gallyeoBtn.disabled=!online||state.refereeBusy;
  }
  const cancelBtn=joinScreen.querySelector('#refCancelScoreBtn');
  if(cancelBtn)cancelBtn.disabled=!online||state.refereeBusy;
  const clearBtn=joinScreen.querySelector('#refClearCourtBtn');
  if(clearBtn)clearBtn.disabled=!online||state.refereeBusy;
  const feedback=joinScreen.querySelector('#refFeedback');if(feedback)feedback.textContent=state.refereeFeedback||'상단·몸통 0.55초 길게 누르면 회전 득점(+6/+4). 감점은 위반 선수 쪽 탭(상대 +1), 길게(상대 +2).';
  const timer=joinScreen.querySelector('#refClock');if(timer)timer.textContent=`${arena.round||1}라운드 · ${fmtArenaTime(arenaTimeMs(arena))}`;
  paintWakeStatus();
}
async function submitRefereeCommand(command){
  const arena=state.arenas[state.joinCourt];
  if(!arena||state.refereeBusy||state.phoneEnded)return;
  if(command==='reset'&&!confirm(`${state.joinCourt}경기장 점수를 0:0으로 리셋할까요?`))return;
  state.refereeBusy=true;paintRefereePad();
  try{
    const x=await api(`/api/session/${state.joinCode}/referee-action`,{court:state.joinCourt,command,requestId:crypto.randomUUID()});
    if(x.arena&&(!state.arenas[state.joinCourt]||x.arena.revision>=state.arenas[state.joinCourt].revision))state.arenas[state.joinCourt]=x.arena;
    state.refereeFeedback=command==='undo'?'마지막 득점(감점)을 취소했어요.':command==='reset'?'이 경기장 점수를 리셋했어요.':command==='pause'?'경기를 잠시 멈췄어요(갈려).':'경기를 다시 시작했어요.';
  }catch(error){
    state.refereeFeedback=error.status===403?'심판 연결이 끊겼어요. 다시 접속을 눌러 주세요.':'명령을 처리하지 못했어요. 다시 시도해 주세요.';
  }finally{state.refereeBusy=false;paintRefereePad();}
}
async function submitRefereeAction(action,body){
  const arena=state.arenas[state.joinCourt];
  if(action!=='arena-score'||!arena||state.refereeBusy||!state.streamOnline||state.phoneEnded||!arena.active)return;
  state.refereeBusy=true;paintRefereePad();
  try{
    const x=await api(`/api/session/${state.joinCode}/${action}`,{court:state.joinCourt,scoreEpoch:arena.scoreEpoch,...body,requestId:crypto.randomUUID()});
    if(!state.arenas[state.joinCourt]||x.arena.revision>=state.arenas[state.joinCourt].revision)state.arenas[state.joinCourt]=x.arena;
    const label=body.kind==='penalty'?`${body.side==='blue'?'청색':'홍색'} 감점 → 상대 +${body.delta}`:`${body.side==='blue'?'청색':'홍색'} 득점 +${body.delta}`;
    state.refereeFeedback=x.duplicate?'이미 접수된 심판 투표예요.':x.applied?`${label} · 심판 합의로 반영됐어요.`:x.votes>=x.required?`${label} · 이미 심판 합의로 반영됐어요.`:`${label} 투표 접수 · ${x.votes}/${x.required}명 · 첫 투표부터 1초 안에 같은 항목 합의가 필요해요.`;
  }catch(error){state.refereeFeedback=error.status===403?'심판 연결을 확인해 주세요.':error.status===409?'경기가 정지됐거나 설정이 바뀌었어요. 현재 화면을 확인해 주세요.':'투표 접수 여부를 확인할 수 없어요. 전광판 점수를 확인한 뒤 다시 입력해 주세요.';}
  finally{state.refereeBusy=false;paintRefereePad();}
}
function bindRefereeScoreButton(btn){
  let press=null,suppressClick=false;
  const clear=()=>{if(press)clearTimeout(press.timer);press=null;btn.classList.remove('holding');};
  const score=delta=>{if(!btn.disabled)submitRefereeAction('arena-score',btn.hasAttribute('data-ref-penalty')?{side:btn.dataset.refPenalty,delta,kind:'penalty'}:{side:btn.dataset.side,delta});};
  btn.addEventListener('pointerdown',event=>{
    if(btn.disabled||event.button!==0||press)return;
    suppressClick=false;press={id:event.pointerId,long:false};
    try{btn.setPointerCapture(event.pointerId);}catch{}
    if(btn.dataset.longPt){btn.classList.add('holding');press.timer=setTimeout(()=>{if(!press)return;press.long=true;score(Number(btn.dataset.longPt));},550);}
  });
  btn.addEventListener('pointerup',event=>{if(!press||press.id!==event.pointerId)return;const long=press.long;clear();suppressClick=true;if(!long)score(Number(btn.dataset.pt));});
  const cancel=()=>{if(press){clear();suppressClick=true;}};
  btn.addEventListener('pointercancel',cancel);btn.addEventListener('lostpointercapture',cancel);
  btn.addEventListener('contextmenu',event=>event.preventDefault());
  btn.addEventListener('keydown',event=>{if(btn.hasAttribute('data-ref-penalty')&&event.shiftKey&&event.key==='Enter'){event.preventDefault();if(!event.repeat&&!press){suppressClick=false;score(Number(btn.dataset.longPt));}}});
  btn.addEventListener('click',event=>{if(suppressClick&&event.detail!==0){suppressClick=false;return;}suppressClick=false;score(Number(btn.dataset.pt));});
}
function drawRefereePad(){
  if(state.phoneEnded){drawJoin();return;}
  if(joinScreen.querySelector('.referee-pad')){paintRefereePad();return;}
  const court=state.joinCourt;
  joinScreen.innerHTML=`<section class="referee-pad ref-pad-v2" aria-label="${court}경기장 심판 입력">
    <header class="ref-pad-header"><b>${court}경기장 심판</b><span id="refClock" role="timer"></span><button type="button" data-no-button-sound id="refReconnectBtn">다시 접속</button><button type="button" data-no-button-sound id="refExitBtn">나가기</button><button type="button" data-no-button-sound id="refFullBtn">전체화면</button></header>
    <div class="ref-score-strip">
      <div class="ref-strip-side is-blue"><span>청 (BLUE)</span><b data-ref-name="blue"></b><strong id="refBlueScoreVal">0</strong></div>
      <div class="ref-strip-mid"><span id="refPenaltyRatio">감점 0:0</span><small id="refStatusText"></small></div>
      <div class="ref-strip-side is-red"><span>홍 (RED)</span><b data-ref-name="red"></b><strong id="refRedScoreVal">0</strong></div>
    </div>
    <div class="ref-pad-sides ref-pad-sides-v2">${[['blue','Blue','청색'],['red','Red','홍색']].map(([side,id,label])=>`<section class="ref-player ref-player-${side} ref-player-v2" aria-label="${label} 득점">
      <button type="button" class="ref-head" data-no-button-sound data-side="${side}" data-pt="3" data-long-pt="6" aria-label="${label} 상단 머리 3점, 길게 누르면 회전 머리 6점"><b>3</b><span>상단</span><small>길게 회전 6</small></button>
      <button type="button" class="ref-trunk" data-no-button-sound data-side="${side}" data-pt="2" data-long-pt="4" aria-label="${label} 몸통 2점, 길게 누르면 회전 몸통 4점"><b>2</b><span>몸통</span><small>길게 회전 4</small></button>
      <div class="ref-punch-row"><button type="button" class="ref-punch" data-no-button-sound data-side="${side}" data-pt="1" aria-label="${label} 주먹 몸통 1점"><b>1</b> 주먹</button><button type="button" class="ref-penalty" data-no-button-sound data-side="${side}" data-ref-penalty="${side}" data-pt="1" data-long-pt="2" aria-keyshortcuts="Shift+Enter" aria-label="${label} 위반 감점 투표, 탭하면 상대 1점, 0.55초 누르거나 Shift+Enter로 상대 2점">감점<small><span>상대 +1</span> <span>길게 +2</span></small></button></div>
    </section>`).join('')}</div>
    <div class="ref-bottom-controls">
      <button type="button" data-no-button-sound id="refGallyeoBtn" class="ref-ctrl-gallyeo">⏸ 갈려</button>
      <button type="button" data-no-button-sound id="refCancelScoreBtn" class="ref-ctrl-cancel">↶ 마지막 득점 취소</button>
      <button type="button" data-no-button-sound id="refClearCourtBtn" class="ref-ctrl-clear">↻ 리셋</button>
    </div>
    <p id="refFeedback" role="status" aria-live="polite"></p>
    <small data-wake-status class="ref-wake-foot"></small>
    <small data-phone-orientation-status role="status"></small>
  </section>`;
  joinScreen.querySelectorAll('[data-side],[data-ref-penalty]').forEach(bindRefereeScoreButton);
  joinScreen.querySelector('#refReconnectBtn').onclick=reconnectPhoneSession;
  joinScreen.querySelector('#refGallyeoBtn').onclick=()=>{const a=state.arenas[state.joinCourt];submitRefereeCommand(a?.active?'pause':'resume');};
  joinScreen.querySelector('#refCancelScoreBtn').onclick=()=>submitRefereeCommand('undo');
  joinScreen.querySelector('#refClearCourtBtn').onclick=()=>submitRefereeCommand('reset');
  joinScreen.querySelector('#refFullBtn').onclick=async()=>{refreshScreenWakeLock();try{if(!document.fullscreenElement)await requestPhoneFullscreen();else await document.exitFullscreen();}catch{}};
  joinScreen.querySelector('#refExitBtn').onclick=leavePhoneSession;
  clearInterval(state.refereeClockHandle);state.refereeClockHandle=setInterval(paintRefereePad,50);
  paintRefereePad();refreshScreenWakeLock();
  window.DojangPhoneOrientation?.paint();
}

let lastMotionSampleAt=0;
function onMotion(e){
  if(!state.kickBoard.running||!state.joined||!state.measured||document.visibilityState!=='visible')return;
  // 배터리 절약: 약한 움직임 구간은 약 30Hz로만 처리하고, 타격 피크 구간은 전속 처리해 정확도를 유지한다.
  const sampleNow=Date.now();
  const rawMag=e.acceleration&&[e.acceleration.x,e.acceleration.y,e.acceleration.z].every(v=>typeof v==='number'&&Number.isFinite(v))
    ?Math.hypot(e.acceleration.x,e.acceleration.y,e.acceleration.z):null;
  if(!state.motionPeak&&rawMag!==null&&rawMag<state.kickCfg.threshold*0.8&&sampleNow-lastMotionSampleAt<33)return;
  lastMotionSampleAt=sampleNow;
  const a=e.acceleration;const g=e.accelerationIncludingGravity;
  if(!a||![a.x,a.y,a.z].every(value=>typeof value==='number'&&Number.isFinite(value))){
    if(!g||![g.x,g.y,g.z].every(value=>typeof value==='number'&&Number.isFinite(value)))return;
    if(!state.gravity){state.gravity={x:g.x,y:g.y,z:g.z};return;}
    const dt=Math.max(0.008,Math.min(0.1,(Number(e.interval)||16)/1000)),alpha=Math.exp(-dt/0.5);
    let sum=0;
    for(const axis of ['x','y','z']){state.gravity[axis]=alpha*state.gravity[axis]+(1-alpha)*g[axis];sum+=(g[axis]-state.gravity[axis])**2;}
    recordPeak(Math.sqrt(sum));
  }else{
    recordPeak(Math.hypot(a.x,a.y,a.z));
  }
}

function recordPeak(mag){
  if(!state.kickBoard.running||!Number.isFinite(mag)||mag<0)return;
  const now=Date.now(), cfg=state.kickCfg;
  if(mag<cfg.threshold*0.55){
    if(state.motionPeak)finishMotionPeak();
    state.motionBlocked=false;return;
  }
  if(state.motionPeak){state.motionPeak.max=Math.max(state.motionPeak.max,mag);return;}
  if(state.motionBlocked||mag<cfg.threshold||now-state.lastHit<cfg.cooldown)return;
  state.motionPeak={max:mag,startedAt:now,roundId:state.roundId};
  state.motionPeakTimer=setTimeout(finishMotionPeak,160);
}
function finishMotionPeak(){
  const peak=state.motionPeak;state.motionPeak=null;clearTimeout(state.motionPeakTimer);
  if(!peak)return;
  state.motionBlocked=true;
  if(!state.kickBoard.running||!state.joined||peak.roundId!==state.roundId)return;
  const cfg=state.kickCfg;
  state.lastHit=peak.startedAt;
  state.hits++;
  const rawScore=Math.round((peak.max-cfg.threshold+6)*2.2*cfg.powerScale);
  const score=Math.max(1,Math.min(500,rawScore));
  state.lastPower=score;
  state.best=Math.max(state.best,score);
  paintPhoneScores();
  if(state.joinMode==='kick'){
    state.pendingScore={id:state.personId,hits:state.hits,best:state.best,power:score,roundId:state.roundId};
    flushPendingScore();
  }
}
function resetMotionPeak(){clearTimeout(state.motionPeakTimer);state.motionPeak=null;state.motionBlocked=false;state.gravity=null;state.lastHit=0;}
function stopMotion(){window.removeEventListener('devicemotion',onMotion);state.measured=false;resetMotionPeak();}
boot();

/* v46: 전용 결과 화면 공통 헬퍼 ('한 번 더' · '설정으로' 2버튼 + 길이 자동 축소) */
window.showIfirstResultPopup = function showIfirstResultPopup(container, title, subtitle = '', accent = '#2cbe7c', onDismiss = null, opts = null) {
  if (!container) return;
  container.querySelectorAll('.ifirst-result-popup').forEach(el => el.remove());
  const box = document.createElement('div');
  box.className = 'ifirst-result-popup is-winner-pop' + (opts && opts.popupKind ? ' is-' + opts.popupKind : '');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-live', 'assertive');
  box.style.setProperty('--ifirst-popup-accent', accent);

  /* 텍스트 영역(.ifirst-popup-body)과 버튼 영역(.ifirst-popup-actions)을 분리해 글자가 길어도 버튼이 밀리지 않게 한다. */
  const body = document.createElement('div');
  const flatBody = !!(opts && opts.extraHtml && /sf-team-popup-grid/.test(opts.extraHtml));
  body.className = 'ifirst-popup-body' + (flatBody ? ' is-flat' : '');
  box.appendChild(body);

  const titleEl = document.createElement('strong');
  const titleLen = String(title || '').trim().length;
  titleEl.className = 'ifirst-popup-title' + (titleLen > 20 ? ' is-xxlong' : titleLen > 12 ? ' is-xlong' : titleLen > 8 ? ' is-long' : '');
  titleEl.textContent = title;
  body.appendChild(titleEl);

  if (opts && opts.metric) {
    const metricEl = document.createElement('p');
    metricEl.className = 'ifirst-popup-metric';
    metricEl.textContent = opts.metric;
    body.appendChild(metricEl);
  }

  if (subtitle) {
    const subEl = document.createElement('p');
    subEl.className = 'ifirst-popup-sub';
    subEl.textContent = subtitle;
    body.appendChild(subEl);
  }

  if (opts && opts.extraHtml) {
    const extraEl = document.createElement('div');
    extraEl.className = 'ifirst-popup-extra';
    extraEl.innerHTML = opts.extraHtml;
    body.appendChild(extraEl);
  }

  const actionsEl = document.createElement('div');
  actionsEl.className = 'ifirst-popup-actions';

  const againBtn = document.createElement('button');
  againBtn.type = 'button';
  againBtn.className = 'ifirst-popup-btn ifirst-popup-btn-again ifirst-popup-again';
  againBtn.dataset.sfResultAgain = '1';
  againBtn.dataset.suppressGameSpeech = '';
  againBtn.textContent = (opts && opts.againLabel) || '한 번 더';
  againBtn.addEventListener('click', e => {
    e.stopPropagation();
    const fn = (opts && typeof opts.onAgain === 'function') ? opts.onAgain : onDismiss;
    if (typeof fn === 'function') fn();
    box.remove();
  });

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'ifirst-popup-btn ifirst-popup-btn-back ifirst-popup-back';
  backBtn.dataset.sfResultBack = '1';
  backBtn.dataset.suppressGameSpeech = '';
  backBtn.textContent = (opts && opts.backLabel) || '설정으로';
  backBtn.addEventListener('click', e => {
    e.stopPropagation();
    const fn = (opts && typeof opts.onBack === 'function') ? opts.onBack : onDismiss;
    if (typeof fn === 'function') fn();
    box.remove();
    window.DojangFocusStage?.exit?.();
  });

  actionsEl.append(againBtn, backBtn);
  box.appendChild(actionsEl);
  container.appendChild(box);
  if (!flatBody) window.fitIfirstResultPopup(box);
};
/* 텍스트가 텍스트 영역보다 크면 글자 크기를 단계적으로 줄여 버튼 영역 위에 딱 맞춘다. */
window.fitIfirstResultPopup = function fitIfirstResultPopup(box) {
  const body = box && box.querySelector('.ifirst-popup-body');
  if (!body || body.classList.contains('is-flat')) return;
  const targets = Array.from(body.querySelectorAll('.ifirst-popup-title, .ifirst-popup-metric, .ifirst-popup-sub'));
  const run = () => {
    if (!box.isConnected || !body.clientHeight) return;
    targets.forEach(el => el.style.removeProperty('font-size'));
    const base = targets.map(el => parseFloat(getComputedStyle(el).fontSize) || 0);
    let factor = 1;
    for (let i = 0; i < 24; i += 1) {
      const over = body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1;
      if (!over || factor <= 0.2) break;
      factor *= 0.92;
      targets.forEach((el, idx) => { if (base[idx]) el.style.setProperty('font-size', Math.max(12, base[idx] * factor).toFixed(1) + 'px', 'important'); });
    }
  };
  requestAnimationFrame(run);
  if (typeof ResizeObserver === 'function' && !box.__fitObserver) {
    let last = 0;
    box.__fitObserver = new ResizeObserver(() => { const w = body.clientWidth * 10000 + body.clientHeight; if (w !== last) { last = w; run(); } });
    box.__fitObserver.observe(box);
  }
};
window.hideIfirstResultPopup = function hideIfirstResultPopup(container) {
  (container || document).querySelectorAll('.ifirst-result-popup').forEach(el => el.remove());
};

/* 목요일 참가 QR 공통 정중앙 대형 팝업 (심판 접속 팝업창과 동일 디자인) */
window.closeDojangQrModal = function closeDojangQrModal() {
  document.getElementById('dojangQrModal')?.remove();
  if (window.__dojangQrEscHandler) {
    document.removeEventListener('keydown', window.__dojangQrEscHandler);
    window.__dojangQrEscHandler = null;
  }
};
window.openDojangQrModal = function openDojangQrModal(opts = {}) {
  window.closeDojangQrModal();
  const title = String(opts.title || '📱 휴대폰 참가 QR');
  const subtitle = String(opts.subtitle || '스마트폰 카메라로 QR 코드를 스캔하면 바로 참가할 수 있어요.');
  const qrSrc = String(opts.qrSrc || '');
  const sessionCode = String(opts.sessionCode || '');
  const extraHtml = String(opts.extraHtml || '');
  const modal = document.createElement('div');
  modal.id = 'dojangQrModal';
  modal.className = 'sparring-qr-modal dojang-qr-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', title);
  modal.innerHTML = `
    <div class="sparring-qr-dialog dojang-qr-dialog">
      <div class="sparring-qr-head">
        <div>
          <h3>${esc(title)}</h3>
          <p>${esc(subtitle)}</p>
        </div>
        <button type="button" class="sparring-qr-close" id="closeDojangQrModalBtn">✕ 닫기</button>
      </div>
      <div class="kick-qr" aria-label="휴대폰 참가 QR">
        ${qrSrc ? `<img class="dojang-qr-img" src="${qrSrc}" alt="${esc(title)}" width="320" height="320">` : '<p class="dojang-qr-empty">QR 코드를 준비하고 있어요. 잠시 후 다시 눌러 주세요.</p>'}
        ${sessionCode ? `<div class="dojang-qr-code-pill">연결 코드 <b>${esc(sessionCode)}</b></div>` : ''}
        ${extraHtml ? `<div class="dojang-qr-extra">${extraHtml}</div>` : ''}
      </div>
    </div>
  `;
  modal.addEventListener('click', e => { if (e.target === modal) window.closeDojangQrModal(); });
  modal.querySelector('#closeDojangQrModalBtn')?.addEventListener('click', () => window.closeDojangQrModal());
  window.__dojangQrEscHandler = e => { if (e.key === 'Escape') { e.stopPropagation(); window.closeDojangQrModal(); } };
  document.addEventListener('keydown', window.__dojangQrEscHandler);
  document.body.appendChild(modal);
};
