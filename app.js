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
    a[i]={court:i,blueName:`${i}경기장 청색`,redName:`${i}경기장 홍색`,blueScore:0,redScore:0,active:false,seconds:90};
  }
  return a;
}

const state={
  view:'home',
  timer:{left:300,total:300,running:false,mode:'운동',handle:null},
  dodgePowers: loadDodgePowers(),
  currentPowerId: null,
  draftChoiceIds: [],
  dodgeEditorOpen: false,
  editingPowerId: null,
  dodgePlaying: false,
  dodgeTimerSec: 90,
  dodgeTimerLeft: 90,
  dodgeTimerRunning: false,
  dodgeTimerHandle: null,
  session:'',coachToken:'',refereeTokens:{},refereeToken:'',events:null,people:{},arenas:makeEmptyArenas(),
  joinCode:'',joinMode:'kick',joinCourt:1,joined:false,hits:0,best:0,lastPower:0,measured:false,lastHit:0,baseline:0,shakeWindow:[],name:'',scoresPosted:0,
  kickCfg:{threshold:18,cooldown:650,powerScale:1.0,locked:false},
  kickTargetId:'__ALL__',
  kickBoard:{teamCount:1,duration:30,left:30,running:false,preparing:false,handle:null,deadline:0,showQr:false,showRank:false,baseHits:{}},
  showCourtQrs:true,
  thursdayTab:'referee',
  roundTimer:{seconds:90,left:90,running:false,handle:null},
  comboItems:loadComboItems(),
  comboSeq:[],
  comboIdx:0,
  refCourt:1,
  visibleCourtsCount:1,
  drillMode:'wheel'
};
state.currentPowerId = state.dodgePowers[0]?.id || null;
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
  return state.view==='kick' || (state.view==='week' && chosenDay==='목요일' && state.thursdayTab==='kick');
}

function syncKickStateToServer(){
  if(!state.session) return;
  api(`/api/session/${state.session}/kick-sync`, {
    running: Boolean(state.kickBoard.running),
    threshold: Number(state.kickCfg.threshold),
    cooldown: Number(state.kickCfg.cooldown),
    powerScale: Number(state.kickCfg.powerScale)
  }).catch(()=>{});
}

function applyUnifiedAllScreensTheme(){
  let style=document.getElementById('dojangUnifiedMasterStyle');
  if(!style){
    style=document.createElement('style');
    style.id='dojangUnifiedMasterStyle';
    document.head.appendChild(style);
  }
  style.textContent=`
    html, body {
      background: radial-gradient(circle at 85% 6%, rgba(56,189,248,0.12), transparent 36%), #0b0f1c !important;
      color: #f8fafc !important;
      font-family: 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, -apple-system, sans-serif !important;
      -webkit-font-smoothing: antialiased;
      touch-action: manipulation;
    }
    button, a, input, select, textarea {
      touch-action: manipulation;
      font-family: 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, -apple-system, sans-serif !important;
    }
    .topbar, .bar-inner {
      background: #121726 !important;
      border-color: #2a334d !important;
      color: #f8fafc !important;
    }
    .chrome-btn, .back-link {
      background: #182035 !important;
      border: 1px solid #394566 !important;
      border-radius: 12px !important;
      color: #f8fafc !important;
      font-weight: 700 !important;
    }
    .lobby-hero, .stage-section, .quick-section, .view-panel, .dojo-tool-wrap, .timer-screen, .quiz-card, .team-result-card, .mission-item {
      background: #121726 !important;
      border-color: #2a334d !important;
      border-radius: 22px !important;
      color: #f8fafc !important;
    }
    .stage-card, .quick-btn, .tool-tab, .mode-toggle button, .timer-presets button, .timer-controls button, .quiz-option {
      background: #182035 !important;
      border: 1.5px solid #2f3a59 !important;
      border-radius: 16px !important;
      color: #f8fafc !important;
    }
    .stage-card:hover, .quick-btn:hover, .tool-tab:hover {
      border-color: #38bdf8 !important;
    }
    .stage-card.is-today {
      background: #182035 !important;
      border: 2px solid #38bdf8 !important;
      color: #f8fafc !important;
      box-shadow: 0 0 0 1px rgba(56,189,248,0.25), 0 10px 24px rgba(56,189,248,0.12) !important;
    }
    .stage-card.is-today .card-day,
    .stage-card.is-today .stage-bottom,
    .stage-card.is-today .stage-meta {
      color: #f8fafc !important;
    }
    .stage-card.is-today .stage-state {
      background: rgba(56,189,248,0.2) !important;
      color: #7dd3fc !important;
    }
    .tool-tab.selected, .mode-toggle button.selected, .timer-presets button.selected, .timer-controls button.primary {
      background: #38bdf8 !important;
      border-color: #7dd3fc !important;
      color: #0f172a !important;
      font-weight: 800 !important;
    }
    h1, h2, h3, .activity-title {
      font-family: 'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif !important;
      font-weight: 800 !important;
      letter-spacing: -0.02em !important;
      color: #ffffff !important;
    }
    input, select, textarea {
      background: #0d1220 !important;
      color: #f8fafc !important;
      border: 1.5px solid #394566 !important;
      border-radius: 12px !important;
      font-weight: 700 !important;
    }
    #app[data-stage="1"] #main > *:not(#royUnifiedBannerWrap),
    #app[data-stage="2"] #main > *:not(#royUnifiedBannerWrap) {
      max-width: 1240px !important;
      margin-left: auto !important;
      margin-right: auto !important;
      box-sizing: border-box !important;
    }
    #app[data-stage="1"] #main section,
    #app[data-stage="1"] #main article,
    #app[data-stage="1"] #main [class*="panel"],
    #app[data-stage="1"] #main [class*="card"],
    #app[data-stage="1"] #main [class*="box"],
    #app[data-stage="1"] #main [class*="wrap"],
    #app[data-stage="1"] #main [class*="console"],
    #app[data-stage="1"] #main [class*="interval"],
    #app[data-stage="1"] #main [class*="studio"],
    #app[data-stage="1"] #main [class*="shuttle"],
    #app[data-stage="1"] #main [class*="wheel"],
    #app[data-stage="1"] #main [class*="record"] {
      background: #121726 !important;
      background-image: none !important;
      border-color: #2a334d !important;
      border-radius: 20px !important;
      color: #f8fafc !important;
    }
    #app[data-stage="1"] #main p,
    #app[data-stage="1"] #main span,
    #app[data-stage="1"] #main small,
    #app[data-stage="1"] #main label {
      color: #e2e8f0 !important;
      line-height: 1.45 !important;
      letter-spacing: -0.01em !important;
    }
    #app[data-stage="1"] #main button:not([data-switch-day]):not(#topBackHomeBtn),
    #app[data-stage="1"] #main [role="button"]:not([data-switch-day]):not(#topBackHomeBtn) {
      background: #182035 !important;
      background-image: none !important;
      border: 1.5px solid #334155 !important;
      border-radius: 14px !important;
      color: #ffffff !important;
      font-weight: 700 !important;
    }
    #app[data-stage="1"] #main button.is-active:not([data-switch-day]),
    #app[data-stage="1"] #main button.active:not([data-switch-day]),
    #app[data-stage="1"] #main button.selected:not([data-switch-day]),
    #app[data-stage="1"] #main button.primary:not([data-switch-day]),
    #app[data-stage="1"] #main [aria-selected="true"]:not([data-switch-day]),
    #app[data-stage="1"] #main [aria-pressed="true"]:not([data-switch-day]) {
      background: #1e3a5f !important;
      background-image: none !important;
      border: 2px solid #38bdf8 !important;
      color: #ffffff !important;
    }
    #app[data-stage="1"] #main [class*="clock"],
    #app[data-stage="1"] #main [class*="timer"] {
      color: #fde047 !important;
    }
  `;
}

function purgeOldDayBanners(rootEl){
  if(!rootEl) return;
  const dayNames = new Set(['월요일','화요일','수요일','목요일','금요일']);

  rootEl.querySelectorAll('.back-link').forEach(b => {
    if(!b.closest('#royUnifiedDayBanner')) b.remove();
  });

  rootEl.querySelectorAll('h1, h2, .day-title, .week-title').forEach(h => {
    if(h.closest('#royUnifiedDayBanner')) return;
    if(dayNames.has((h.textContent || '').trim())) h.remove();
  });

  rootEl.querySelectorAll('div, nav, section, ul').forEach(box => {
    if(box.id === 'royUnifiedDayBanner' || box.closest('#royUnifiedDayBanner')) return;
    if(box.contains(rootEl.querySelector('#royUnifiedDayBanner'))) return;
    const btns = Array.from(box.children).filter(ch => ch.tagName === 'BUTTON');
    const matched = btns.filter(ch => dayNames.has((ch.textContent || '').trim()));
    if(matched.length >= 3 && matched.length === btns.length){
      box.remove();
    }
  });
}

function schedulePurgeOldDayBanners(){
  purgeOldDayBanners(main);
  [0, 40, 120, 280, 500].forEach(ms => setTimeout(() => purgeOldDayBanners(main), ms));
}

function applyScrollLayout(){
  applyUnifiedAllScreensTheme();
  const fit = window.matchMedia?.('(orientation: landscape) and (min-width: 900px) and (min-height: 600px)').matches;
  document.body.classList.toggle('classroom-fit', !!fit && location.pathname !== '/join');
}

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
  if(!clock.hasStarted)clock.remainingMs=null;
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
function toast(msg){const t=$('#toast');if(!t)return;t.textContent=msg;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2500)}
function makeQrDataUrl(value){
  if(typeof window.qrcode!=='function') return '';
  try{const qr=window.qrcode(0,'M');qr.addData(String(value));qr.make();return qr.createDataURL(4,8);}catch(error){console.error('QR generation failed',error);return '';}
}
async function api(path,body){
  const headers=body?{'Content-Type':'application/json'}:{};
  const match=path.match(/^\/api\/session\/([^/]+)\/([^/?]+)/);
  if(match){
    const code=decodeURIComponent(match[1]).toUpperCase(),action=match[2];
    if(state.session===code&&state.coachToken) headers['X-Coach-Token']=state.coachToken;
    else if(action==='arena-score'&&state.joinMode==='referee'&&state.refereeToken) headers['X-Referee-Token']=state.refereeToken;
    else if((action==='kick'||action==='join')&&state.joinCode===code){
      try{const token=sessionStorage.getItem(`dojang-kick-token:${code}`);if(token)headers['X-Participant-Token']=token;}catch(_){}
    }
  }
  const r=await fetch(path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
  if(!r.ok){const detail=await r.json().catch(()=>({}));throw Object.assign(new Error(detail.error||'서버 연결에 실패했어요.'),{status:r.status});}
  return r.json();
}

const homeMarkup = main.innerHTML;
let connectionLabel = '연결 중';
const stageDays = ['월요일','화요일','수요일','목요일','금요일'];
const todayDay = stageDays[new Date().getDay()-1] || '';

async function boot(){
  applyUnifiedAllScreensTheme();
  if(location.pathname==='/join'){
    joinScreen.classList.remove('hidden'); document.querySelector('.app-shell').classList.add('hidden');
    const params = new URLSearchParams(location.search);
    state.joinCode=(params.get('code')||'').toUpperCase();
    state.joinMode=(params.get('mode')||'kick').toLowerCase();
    state.joinCourt=Math.max(1,Math.min(10,Number(params.get('court')||1)));
    state.refereeToken=params.get('token')||'';
    if(state.joinCode) connectEventsForJoin(state.joinCode);
    drawJoin(); return;
  }
  applyScrollLayout();
  bind(); decorateHome();
  try {
    const x=await api('/api/session',{});
    state.session=x.code;
    state.coachToken=x.coachToken||'';
    state.refereeTokens=x.refereeTokens||{};
    if(x.arenas) state.arenas=x.arenas;
    connectionLabel=x.code;
    connectEvents();
    if(isKickVisible()) drawKick();
    if(state.view==='week' && chosenDay==='목요일' && state.thursdayTab!=='kick') renderThursdayStudio();
  } catch { connectionLabel='오프라인'; toast('휴대폰 연결을 준비하지 못했어요. 요일별 수업은 그대로 사용할 수 있어요.'); }
  const chip=$('#sessionCode'); if(chip) chip.textContent=connectionLabel;
}

function updateJoinKickUiStatus(){
  const el = $('#kickLockStatusText');
  if(!el) return;
  el.textContent = state.kickBoard.running ? '● 측정 중 · 화면 잠금됨' : '⏸ 사범님 시작 대기 중 (잠금됨)';
  el.style.color = state.kickBoard.running ? '#38bdf8' : '#fde047';
}

function connectEventsForJoin(code){
  try{
    if(state.events) state.events.close();
    state.events=new EventSource(`/api/session/${encodeURIComponent(code)}/events`);
    state.events.onmessage=e=>{
      try{
        const d=JSON.parse(e.data);
        if(d.arenas){
          state.arenas=d.arenas;
          if(state.joinMode==='referee') drawRefereePad();
        }
        if(d.kickState){
          state.kickBoard.running = Boolean(d.kickState.running);
          if(typeof d.kickState.threshold === 'number') state.kickCfg.threshold = d.kickState.threshold;
          if(typeof d.kickState.cooldown === 'number') state.kickCfg.cooldown = d.kickState.cooldown;
          if(typeof d.kickState.powerScale === 'number') state.kickCfg.powerScale = d.kickState.powerScale;
          updateJoinKickUiStatus();
        }
        if(d.type === 'kick-reset'){
          state.hits = 0;
          state.lastPower = 0;
          state.best = 0;
          state.kickBoard.running = false;
          if($('#lockHits')) $('#lockHits').textContent = '0';
          if($('#lockPower')) $('#lockPower').textContent = '0';
          if($('#lockBest')) $('#lockBest').textContent = '0';
          updateJoinKickUiStatus();
        }
      }catch{}
    };
  }catch{}
}

function bind(){
  document.querySelector('#app').addEventListener('click',event=>{
    const el=event.target.closest('[data-open-day],[data-go]'); if(!el) return;
    event.preventDefault();
    if(el.dataset.openDay){
      window.playGameSound?.('tap');
      if(!stageDays.includes(el.dataset.openDay)) return;
      chosenDay=el.dataset.openDay;
      if(chosenDay==='목요일'){ thursdaySection='menu'; state.thursdayTab='referee'; }
      if(chosenDay==='수요일') window.DojangPoomsaeStudio?.resetMode?.();
      if(chosenDay==='금요일'){ state.dodgeEditorOpen=false; state.dodgePlaying=false; rollThreeChoices(); }
      returnView='home';
      showView('week');
    } else {returnView='home';showView(el.dataset.go);}
  });
  const full=$('#fullscreenBtn');
  full.addEventListener('click',async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen()}catch{toast('이 브라우저에서는 전체 화면을 사용할 수 없어요.')}});
  document.addEventListener('fullscreenchange',()=>{const on=!!document.fullscreenElement; const label=on?'전체 화면 종료':'전체 화면';full.setAttribute('aria-pressed',String(on));full.setAttribute('aria-label',label);full.title=label;full.querySelector('span').textContent=label});
}

function connectEvents(){
  state.events=new EventSource(`/api/session/${state.session}/events`);
  state.events.onmessage=e=>{
    try{
      const d=JSON.parse(e.data);
      if(d.type==='snapshot'){
        state.people=d.people||{};
        if(d.arenas) state.arenas=d.arenas;
        if(isKickVisible()) drawKick();
        if(state.view==='week' && chosenDay==='목요일' && state.thursdayTab!=='kick') renderThursdayStudio();
      }
      if(d.type==='join'){state.people[d.person.id]=d.person;if(isKickVisible())drawKick()}
      if(d.type==='kick'){state.people[d.person.id]=d.person;if(isKickVisible())drawKick()}
      if(d.type==='kick-reset'){
        state.people = d.people || {};
        state.kickBoard.baseHits = {};
        if(isKickVisible()) drawKick();
      }
      if(d.type==='arena'){
        if(d.arenas) state.arenas=d.arenas;
        if(state.view==='week' && chosenDay==='목요일' && state.thursdayTab==='referee') renderThursdayStudio();
      }
    }catch{}
  };
}

function dayHeaderShell(activeDay, subtitle){
  return `
    <div id="royUnifiedDayBanner" style="width:100%;max-width:1240px;margin:0 auto 18px;box-sizing:border-box;background:radial-gradient(circle at 85% 10%,rgba(56,189,248,0.14),transparent 42%),#121726;border:1px solid #2a334d;border-radius:22px;padding:18px 20px;box-shadow:0 14px 32px rgba(5,9,20,0.45);">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
        <button type="button" id="topBackHomeBtn" style="padding:9px 16px;border-radius:12px;border:1px solid #394566;background:#182035;color:#f8fafc;font-size:15px;font-weight:700;cursor:pointer;">← 수업 홈으로</button>
        <span style="font-size:12px;font-weight:800;letter-spacing:1.2px;color:#38bdf8;">DOJANG ARCADE · ${esc(activeDay)}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-bottom:14px;">
        ${stageDays.map(d => {
          const active = d === activeDay;
          return `
            <button type="button" data-switch-day="${d}" style="padding:14px 8px;border-radius:15px;border:1.5px solid ${active?'#38bdf8':'#2f3a59'};background:${active?'#38bdf8':'#182035'};color:${active?'#0f172a':'#e2e8f0'};font-size:19px;font-weight:800;cursor:pointer;">
              ${d}
            </button>
          `;
        }).join('')}
      </div>
      <h1 style="margin:0;font-size:32px;font-weight:800;color:#fff;">${esc(activeDay)}</h1>
      ${subtitle ? `<p style="margin:4px 0 0;font-size:15px;color:#94a3b8;">${esc(subtitle)}</p>` : ''}
    </div>
  `;
}

function wireDaySwitcher(rootEl){
  rootEl.querySelectorAll('#topBackHomeBtn').forEach(btn => {
    btn.onclick = () => showView('home');
  });
  rootEl.querySelectorAll('[data-switch-day]').forEach(btn => {
    btn.onclick = () => {
      window.playGameSound?.('tap');
      const targetDay = btn.dataset.switchDay;
      chosenDay = targetDay;
      if(targetDay==='목요일'){ thursdaySection='menu'; state.thursdayTab='referee'; }
      if(targetDay==='수요일') window.DojangPoomsaeStudio?.resetMode?.();
      if(targetDay==='금요일'){ state.dodgeEditorOpen=false; state.dodgePlaying=false; rollThreeChoices(); }
      showView('week');
    };
  });
}

function showView(view){
  if(!['home','week','timer','stopwatch','toolbox','drill','dodge','kick'].includes(view)) view='home';
  if(state.view==='drill') window.MondayStudio?.close?.();
  if(state.view==='stopwatch') window.ToolStopwatch?.close?.();
  if(state.view==='week')window.MondayLab?.close?.();
  if(state.view==='dodge'&&typeof leaveDodgeScreen==='function')leaveDodgeScreen();
  if(isKickVisible()) stopKickBoardTimer();
  stopRoundTimer();
  stopDodgeTimer();
  if(state.view!==view){
    if(typeof pauseClocksForNavigation==='function') pauseClocksForNavigation();
    if(state.view==='toolbox'&&typeof stopClassToolSessions==='function')stopClassToolSessions();
  }
  state.view=view; const shell=document.querySelector('#app');shell.dataset.screen=view;
  if(view==='week'||returnView==='week')shell.dataset.stage=String(stageDays.indexOf(chosenDay)+1);else delete shell.dataset.stage;
  applyScrollLayout();
  window.scrollTo(0,0);
  if(view==='home'){returnView='home';renderHome();return}
  if(view==='week'){
    if(chosenDay==='목요일'){
      renderThursdayStudio();
      schedulePurgeOldDayBanners();
      applyScrollLayout();
      return;
    }
    if(chosenDay==='금요일'){
      if(!state.draftChoiceIds.length) rollThreeChoices();
      main.innerHTML=`<div style="width:100%;max-width:1240px;margin:0 auto;padding:18px;box-sizing:border-box;">${dayHeaderShell('금요일','한 판 능력 선택과 대형 타이머')}<div id="activityRoot"></div></div>`;
      wireDaySwitcher(main);
      renderRoyFridayDodge();
      schedulePurgeOldDayBanners();
      applyScrollLayout();
      return;
    }
    if(chosenDay==='수요일'){
      main.innerHTML=`<div style="width:100%;max-width:1240px;margin:0 auto;padding:18px;box-sizing:border-box;">${dayHeaderShell('수요일','품새 퀴즈 · 품새 배우기 · 듣고 맞추기')}<div id="activityRoot"></div></div>`;
      wireDaySwitcher(main);
      window.DojangPoomsaeStudio?.mount(main.querySelector('#activityRoot'));
      schedulePurgeOldDayBanners();
      applyScrollLayout();
      return;
    }
    if(typeof renderWeek==='function'){
      renderWeek();
      purgeOldDayBanners(main);
      const wrap = document.createElement('div');
      wrap.id = 'royUnifiedBannerWrap';
      wrap.style.cssText = 'width:100%;max-width:1240px;margin:0 auto;padding:18px 18px 0;box-sizing:border-box;';
      wrap.innerHTML = dayHeaderShell(chosenDay, '오늘의 수련 활동');
      main.prepend(wrap);
      wireDaySwitcher(main);
      schedulePurgeOldDayBanners();
    }
    applyScrollLayout();
    return;
  }
  const fromDay=returnView==='week';
  const backLabel = returnView==='toolbox' ? '도구함' : fromDay ? chosenDay+' 수업' : '수업 홈';
  main.innerHTML=`<div class="activity-view"><button class="back-link" data-back>← ${backLabel}으로</button><div id="activityRoot"></div></div>`;
  main.querySelector('[data-back]').onclick=()=>{const destination=returnView;returnView='home';showView(destination)};
  if(view==='dodge'){renderRoyFridayDodge();return;}
  if(view==='stopwatch'){window.ToolStopwatch?.mount($('#activityRoot'));return;}
  ({timer:drawTimer,drill:drawDrill,kick:drawKick,toolbox:renderClassTools})[view]();
}

function decorateHome(){
  const current=main.querySelector(`[data-open-day="${todayDay}"]`);
  if(current){current.classList.add('is-today');current.querySelector('.stage-state').textContent='오늘';}
  const code=$('#sessionCode');if(code)code.textContent=connectionLabel;
}
function renderHome(){main.innerHTML=homeMarkup;decorateHome();applyUnifiedAllScreensTheme();}

function drawTimer(){
  const r=$('#activityRoot');if(!r)return;
  if(state.timer.preparing)stopTimer();
  const elapsed=Math.max(0,state.timer.total-state.timer.left),progress=Math.min(100,elapsed/Math.max(1,state.timer.total)*100);
  r.innerHTML=`<h1 class="activity-title">수업 타이머</h1><p class="activity-intro">운동과 휴식 시간을 맞추고 다 같이 시작해요.</p><div class="view-panel"><div class="timer-screen"><div class="mode-toggle"><button data-mode="운동" class="${state.timer.mode==='운동'?'selected':''}">운동 시간</button><button data-mode="휴식" class="${state.timer.mode==='휴식'?'selected':''}">휴식 시간</button></div><div class="timer-mode">${state.timer.mode==='운동'?'힘차게 움직여요!':'물 한 모금, 숨 고르기'}</div><div class="timer-value" id="timerValue" style="color:#fde047;">${fmt(state.timer.left)}</div><div class="timer-progress" id="timerProgressTrack" role="progressbar" aria-label="경과 시간" aria-valuemin="0" aria-valuemax="${state.timer.total}" aria-valuenow="${elapsed}"><span id="timerProgress" style="width:${progress}%;background:#38bdf8;"></span></div><div class="timer-progress-caption"><span id="timerElapsed">경과 ${fmt(elapsed)}</span><span>전체 ${fmt(state.timer.total)}</span></div><div class="timer-controls"><button data-action="minus">− 30초</button><button class="primary" data-action="toggle">${state.timer.running?'일시정지':state.timer.left<=0?'다시 시작':state.timer.left<state.timer.total?'계속하기':'시작하기'}</button><button data-action="reset">다시 설정</button><button data-action="plus">+ 30초</button></div><div class="timer-presets">${[10,30,60,120,180,300].map(s=>`<button data-preset="${s}" class="${state.timer.total===s?'selected':''}">${s<60?s+'초':s/60+'분'}</button>`).join('')}</div></div><p class="helper-note">상단 소리를 켜면 준비·시작, 30초·20초 남은 시간과 마지막 10초부터 1초까지의 카운트를 목소리로 안내해요.</p></div>`;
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
function pauseClocksForNavigation(quiet=false){stopTimer(true);stopKickBoardTimer();stopRoundTimer();stopDodgeTimer();window.pauseDodgeClock?.(true);window.pauseDayClocks?.(true);window.MondayLab?.close?.();if(typeof stopClassToolSessions==='function')stopClassToolSessions();if(!quiet)window.clockAudio?.stop()}
window.pauseClocksForNavigation=pauseClocksForNavigation;

if(typeof MutationObserver!=='undefined')new MutationObserver(()=>{
  if((state.timer.running||state.timer.preparing)&&(state.view!=='timer'||!state.timer.node?.isConnected||$('#timerValue')!==state.timer.node))stopTimer();
  window.cleanupDodgeClock?.();window.cleanupDayClocks?.();window.cleanupClassClocks?.();
  if(state.view==='week' && (chosenDay==='월요일' || chosenDay==='화요일')){
    purgeOldDayBanners(main);
  }
  applyScrollLayout();
}).observe(main,{childList:true,subtree:true});

window.addEventListener('beforeunload',()=>pauseClocksForNavigation());
window.addEventListener('resize',applyScrollLayout,{passive:true});
window.addEventListener('orientationchange',applyScrollLayout,{passive:true});
document.addEventListener('fullscreenchange',applyScrollLayout);
function drawDrill(){const mode=state.drillMode;state.drillMode='wheel';window.MondayStudio.mount($('#activityRoot'),mode)}
window.openToolboxUtility = (kind) => {
  returnView = 'toolbox';
  if (kind === 'dice') { state.drillMode = 'dice'; showView('drill'); }
  else if (kind === 'timer' || kind === 'stopwatch') showView(kind);
};

/* ===== 금요일 능력 피구 ===== */
function stopDodgeTimer(){
  clearInterval(state.dodgeTimerHandle);
  state.dodgeTimerHandle=null;
  state.dodgeTimerRunning=false;
}
function rollThreeChoices(){
  const pool = state.dodgePowers.filter(p => p.enabled !== false);
  const src = pool.length >= 3 ? [...pool] : [...state.dodgePowers];
  for(let i=src.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [src[i],src[j]]=[src[j],src[i]];
  }
  state.draftChoiceIds = src.slice(0,3).map(x=>x.id);
  if(state.draftChoiceIds[0]) state.currentPowerId = state.draftChoiceIds[0];
}
function startDodgeMatch(){
  stopDodgeTimer();
  state.dodgePlaying=true;
  state.dodgeTimerRunning=true;
  window.clockAudio?.start?.(state.dodgeTimerSec);
  state.dodgeTimerLeft=Math.max(1,state.dodgeTimerSec);
  const endAt=Date.now()+state.dodgeTimerLeft*1000;
  renderRoyFridayDodge();
  state.dodgeTimerHandle=setInterval(()=>{
    const left=Math.max(0,Math.ceil((endAt-Date.now())/1000));
    if(left!==state.dodgeTimerLeft){
      state.dodgeTimerLeft=left;
      window.clockAudio?.tick?.(left);
      if(left<=0){
        stopDodgeTimer();
        bell('능력 피구 시간 종료!');
      }
      if((state.view==='week' && chosenDay==='금요일') || state.view==='dodge') renderRoyFridayDodge();
    }
  },150);
}
function getActiveDodgePower(){
  return state.dodgePowers.find(p=>p.id===state.currentPowerId) || state.dodgePowers[0] || DEFAULT_DODGE_POWERS[0];
}

function renderRoyFridayDodgeEditor(r){
  const activeEdit=state.dodgePowers.find(p=>p.id===state.editingPowerId)||state.dodgePowers[0];
  if(activeEdit)state.editingPowerId=activeEdit.id;
  r.innerHTML=`
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:16px;">
      <div><div style="font-size:13px;color:#38bdf8;font-weight:800;">능력 피구</div><h2 style="margin:2px 0 0;font-size:28px;color:#fff;">능력 편집기</h2></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" id="resetDefaultPowersBtn" style="padding:10px 15px;border-radius:12px;border:1px solid #394566;background:#182035;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">기본 능력 되돌리기</button>
        <button type="button" id="backToDodgeReadyBtn" style="padding:10px 18px;border-radius:12px;border:none;background:#38bdf8;color:#0f172a;font-size:16px;font-weight:800;cursor:pointer;">돌아가기</button>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;align-items:start;">
      <div style="background:#121726;border:1px solid #2a334d;border-radius:20px;padding:16px;color:#fff;">
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
          ${state.dodgePowers.map(p=>{
            const tm=TIER_META[p.tier]||TIER_META.fun;
            const selected=activeEdit&&activeEdit.id===p.id;
            return `<div data-select-power="${esc(p.id)}" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;border-radius:14px;background:${selected?'rgba(56,189,248,0.16)':'#182035'};border:1.5px solid ${selected?'#38bdf8':'#2a334d'};cursor:pointer;">
              <div style="display:flex;align-items:center;gap:10px;">
                <input type="checkbox" data-toggle-power="${esc(p.id)}" ${p.enabled!==false?'checked':''} style="width:18px;height:18px;accent-color:#38bdf8;">
                <span style="font-size:14px;font-weight:800;color:${tm.color};">${tm.badge.split(' ')[0]}</span>
                <strong style="font-size:16px;">${esc(p.name)}</strong>
              </div>
            </div>`;
          }).join('')}
        </div>
        <button type="button" id="addNewPowerBtn" style="width:100%;padding:13px;border-radius:14px;border:1px dashed #38bdf8;background:#182035;color:#7dd3fc;font-size:16px;font-weight:800;cursor:pointer;">+ 새 능력 추가</button>
      </div>
      ${activeEdit?`
        <div style="background:#121726;border:1px solid #2a334d;border-radius:20px;padding:20px;color:#fff;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
            <h3 style="margin:0;font-size:22px;">능력 수정</h3>
            <button type="button" id="deletePowerBtn" style="padding:7px 13px;border-radius:9px;border:1px solid rgba(248,113,113,0.45);background:rgba(248,113,113,0.15);color:#fca5a5;font-weight:700;cursor:pointer;">삭제</button>
          </div>
          <div style="margin-bottom:12px;">
            <label style="display:block;font-size:14px;color:#cbd5e1;margin-bottom:6px;">이름</label>
            <input id="editPowerName" type="text" value="${esc(activeEdit.name)}" style="width:100%;padding:11px 13px;border-radius:12px;background:#0d1220;color:#fff;border:1px solid #394566;font-size:16px;box-sizing:border-box;">
          </div>
          <div style="margin-bottom:14px;">
            <label style="display:block;font-size:14px;color:#cbd5e1;margin-bottom:6px;">설명</label>
            <input id="editPowerDesc" type="text" value="${esc(activeEdit.desc)}" style="width:100%;padding:11px 13px;border-radius:12px;background:#0d1220;color:#fff;border:1px solid #394566;font-size:15px;box-sizing:border-box;">
          </div>
          <button type="button" id="savePowerDetailBtn" style="width:100%;padding:12px;border-radius:12px;border:none;background:#38bdf8;color:#0f172a;font-size:17px;font-weight:800;cursor:pointer;">변경 내용 저장</button>
        </div>
      `:''}
    </div>
  `;
  r.querySelectorAll('[data-select-power]').forEach(el=>el.onclick=e=>{if(e.target.matches('[data-toggle-power]'))return;state.editingPowerId=el.dataset.selectPower;renderRoyFridayDodge();});
  r.querySelectorAll('[data-toggle-power]').forEach(chk=>chk.onchange=()=>{const t=state.dodgePowers.find(p=>p.id===chk.dataset.togglePower);if(t){t.enabled=chk.checked;saveDodgePowers(state.dodgePowers);renderRoyFridayDodge();}});
  $('#savePowerDetailBtn')?.addEventListener('click',()=>{if(!activeEdit)return;const n=($('#editPowerName')?.value||'').trim();const d=($('#editPowerDesc')?.value||'').trim();if(!n){toast('능력 이름을 입력해 주세요.');return;}activeEdit.name=n;activeEdit.desc=d;saveDodgePowers(state.dodgePowers);toast('저장했어요.');renderRoyFridayDodge();});
  $('#addNewPowerBtn')?.addEventListener('click',()=>{const id='p_'+Date.now();state.dodgePowers.push({id,name:'새 능력',desc:'능력 설명',tier:'fun',scope:'team',duration:'즉발',enabled:true});state.editingPowerId=id;state.currentPowerId=id;saveDodgePowers(state.dodgePowers);renderRoyFridayDodge();});
  $('#deletePowerBtn')?.addEventListener('click',()=>{if(!activeEdit||state.dodgePowers.length<=1)return;state.dodgePowers=state.dodgePowers.filter(p=>p.id!==activeEdit.id);state.editingPowerId=state.dodgePowers[0]?.id||null;state.currentPowerId=state.dodgePowers[0]?.id||null;saveDodgePowers(state.dodgePowers);renderRoyFridayDodge();});
  $('#resetDefaultPowersBtn')?.addEventListener('click',()=>{state.dodgePowers=DEFAULT_DODGE_POWERS.map(x=>({...x}));state.currentPowerId=state.dodgePowers[0]?.id||null;state.editingPowerId=state.dodgePowers[0]?.id||null;saveDodgePowers(state.dodgePowers);rollThreeChoices();renderRoyFridayDodge();});
  $('#backToDodgeReadyBtn')?.addEventListener('click',()=>{state.dodgeEditorOpen=false;renderRoyFridayDodge();});
}

function renderRoyFridayDodge(){
  const r=$('#activityRoot');if(!r)return;
  if(state.dodgeEditorOpen){renderRoyFridayDodgeEditor(r);return;}
  if(!state.draftChoiceIds.length) rollThreeChoices();

  const p = getActiveDodgePower();
  const tm = TIER_META[p.tier] || TIER_META.fun;
  const threeCards = state.draftChoiceIds
    .map(id => state.dodgePowers.find(item => item.id === id))
    .filter(Boolean);

  if(state.dodgePlaying){
    r.innerHTML=`
      <div style="padding:28px;border-radius:22px;background:radial-gradient(circle at top,rgba(56,189,248,0.18),#121726 70%);border:1.5px solid #38bdf8;color:#fff;text-align:center;">
        <div style="font-size:16px;font-weight:800;color:#38bdf8;">한 판 동안 양팀 모두 적용 중</div>
        <div style="font-size:clamp(108px,22vw,196px);font-weight:900;line-height:1;color:#fde047;margin:12px 0 22px;font-variant-numeric:tabular-nums;">
          ${fmt(state.dodgeTimerLeft)}
        </div>
        <div style="padding:18px 22px;border-radius:18px;background:#182035;border:1.5px solid ${tm.border};max-width:760px;margin:0 auto 22px;">
          <div style="font-size:28px;font-weight:800;color:${tm.color};margin-bottom:6px;">${tm.badge.split(' ')[0]} ${esc(p.name)}</div>
          <div style="font-size:20px;color:#f1f5f9;">${esc(p.desc)}</div>
        </div>
        <button type="button" id="dodgeStopMatchBtn" style="padding:13px 24px;border-radius:14px;border:none;background:#ef4444;color:#fff;font-size:18px;font-weight:800;cursor:pointer;">경기 종료 / 능력 다시 고르기</button>
      </div>
    `;
    $('#dodgeStopMatchBtn').onclick=()=>{stopDodgeTimer();state.dodgePlaying=false;renderRoyFridayDodge();};
    return;
  }

  r.innerHTML=`
    <div style="padding:20px;border-radius:22px;background:#121726;border:1px solid #2a334d;margin-bottom:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px;">
        <div>
          <h2 style="margin:0;font-size:28px;font-weight:800;color:#fff;">능력 피구</h2>
          <p style="margin:4px 0 0;font-size:15px;color:#cbd5e1;">3가지 능력 중 하나를 고르면 이번 한 판 동안 양팀 모두에게 적용됩니다.</p>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button type="button" id="rerollThreeBtn" style="padding:10px 15px;border-radius:12px;border:1px solid #394566;background:#182035;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">3가지 다시 뽑기</button>
          <label style="font-size:15px;font-weight:700;color:#fde047;">경기 시간(초):</label>
          <input id="dodgeSecInput" type="number" min="5" max="999" value="${state.dodgeTimerSec}" style="width:86px;padding:9px;border-radius:12px;border:1px solid #394566;background:#0d1220;color:#fff;font-size:18px;font-weight:800;text-align:center;" />
          <button type="button" id="dodgeStartBtn" style="padding:11px 22px;border-radius:12px;border:none;background:#38bdf8;color:#0f172a;font-size:18px;font-weight:800;cursor:pointer;">▶ 피구 시작</button>
          <button type="button" id="openPowerEditorBtn" style="padding:10px 15px;border-radius:12px;border:1px solid #38bdf8;background:#182035;color:#7dd3fc;font-size:15px;font-weight:700;cursor:pointer;">⚙ 능력 편집기</button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-bottom:16px;">
        ${threeCards.map(item => {
          const meta = TIER_META[item.tier] || TIER_META.fun;
          const isChosen = item.id === p.id;
          return `
            <button type="button" data-pick-draft="${esc(item.id)}" style="text-align:left;padding:20px;border-radius:18px;border:2px solid ${isChosen?'#38bdf8':'#2a334d'};background:${isChosen?'rgba(56,189,248,0.14)':'#182035'};color:#fff;cursor:pointer;display:flex;flex-direction:column;gap:8px;">
              <span style="font-size:13px;font-weight:800;color:${meta.color};">${meta.badge}</span>
              <strong style="font-size:24px;font-weight:800;color:#fff;">${esc(item.name)}</strong>
              <span style="font-size:15px;color:#cbd5e1;line-height:1.45;">${esc(item.desc)}</span>
            </button>
          `;
        }).join('')}
      </div>

      <div style="padding:14px 18px;border-radius:14px;background:#182035;border:1px solid #2a334d;color:#e2e8f0;font-size:16px;">
        선택된 한 판 능력(양팀 공통): <b style="color:#fde047;font-size:20px;">${esc(p.name)}</b> — ${esc(p.desc)}
      </div>
    </div>
  `;

  $('#rerollThreeBtn').onclick=()=>{rollThreeChoices();renderRoyFridayDodge();};
  $('#dodgeSecInput').onchange=e=>{state.dodgeTimerSec=Math.max(5,Math.min(999,Number(e.target.value)||90));};
  $('#dodgeStartBtn').onclick=()=>{state.dodgeTimerSec=Math.max(5,Math.min(999,Number($('#dodgeSecInput')?.value)||state.dodgeTimerSec));startDodgeMatch();};
  $('#openPowerEditorBtn').onclick=()=>{state.dodgeEditorOpen=true;renderRoyFridayDodge();};
  r.querySelectorAll('[data-pick-draft]').forEach(btn=>{
    btn.onclick=()=>{state.currentPowerId=btn.dataset.pickDraft;renderRoyFridayDodge();};
  });
}

/* ===== 타격(발차기) 챌린지 ===== */
function stopKickBoardTimer(){
  const kb=state.kickBoard,active=kb.running||kb.preparing;
  if(kb.running&&kb.deadline)kb.left=Math.max(0,Math.ceil((kb.deadline-Date.now())/1000));
  clearInterval(kb.handle);kb.handle=null;
  cancelClockPreparation(kb);
  kb.running=false;kb.deadline=0;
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
  if(kb.left<=0||kb.left===kb.duration){
    kb.left=kb.duration;
    kb.showRank=false;
    snapshotKickBase();
  }
  beginClockMeasurement(kb,kb.left,{
    isCurrent:()=>isKickVisible(),
    paint:()=>{if(isKickVisible())drawKick()},
    onStart:()=>{
      kb.running=true;syncKickStateToServer();
      const endAt=kb.deadline=Date.now()+kb.left*1000;
      kb.handle=setInterval(()=>{
        const left=Math.max(0,Math.ceil((endAt-Date.now())/1000));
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

function drawKick(){
  const r = $('#thursdayKickMount') || $('#activityRoot');
  if(!r){if(state.view==='home')return;showView('kick');return;}
  const kb=state.kickBoard, cfg=state.kickCfg;
  const baseUrl=location.origin+'/join?code='+encodeURIComponent(state.session)+'&mode=kick';
  const kickQrSrc=makeQrDataUrl(baseUrl);
  const teamCount=Math.max(1,Math.min(20,kb.teamCount));
  const joinedList=Object.values(state.people).slice(0,teamCount);

  const scale = teamCount === 1 ? { cols: 1, minH: '420px', namePx: 40, countPx: 148, unitPx: 38, barH: 24, pad: 32 }
    : teamCount <= 4 ? { cols: 2, minH: '260px', namePx: 28, countPx: 92, unitPx: 26, barH: 18, pad: 22 }
    : teamCount <= 8 ? { cols: 4, minH: '190px', namePx: 19, countPx: 58, unitPx: 18, barH: 13, pad: 16 }
    : { cols: 5, minH: '145px', namePx: 15, countPx: 42, unitPx: 14, barH: 9, pad: 12 };

  const cardsHtml=Array.from({length:teamCount},(_,i)=>{
    const p=joinedList[i];
    const hits=p?getRoundHits(p):0;
    const power=p?(p.best||0):0;
    const pPct=Math.min(100,Math.max(0,power));
    return `
      <div style="background:#182035;border:2px solid ${p?'#38bdf8':'#2a334d'};border-radius:20px;padding:${scale.pad}px;display:flex;flex-direction:column;justify-content:space-between;min-height:${scale.minH};">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span style="font-size:${scale.namePx}px;font-weight:800;color:${p?'#fff':'#64748b'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${p?esc(p.name||`${i+1}팀`):`${i+1}팀 대기`}
          </span>
          <span style="font-size:13px;padding:4px 10px;border-radius:999px;background:#121726;color:${p?'#38bdf8':'#94a3b8'};font-weight:800;">
            ${p?'연결됨':'대기'}
          </span>
        </div>
        <div style="text-align:center;margin:10px 0;">
          <span style="font-size:${scale.countPx}px;font-weight:900;line-height:1;color:${p?'#fde047':'#334155'};">${hits}</span>
          <span style="font-size:${scale.unitPx}px;font-weight:800;color:#cbd5e1;margin-left:6px;">회</span>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:${Math.max(14,scale.namePx-8)}px;font-weight:800;color:#38bdf8;margin-bottom:6px;">
            <span>파워</span><span>${power}점</span>
          </div>
          <div style="height:${scale.barH}px;border-radius:999px;background:#0d1220;overflow:hidden;">
            <div style="height:100%;width:${pPct}%;background:linear-gradient(90deg,#38bdf8,#fde047);transition:width 0.15s;"></div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const ranked=[...joinedList].sort((a,b)=>getRoundHits(b)-getRoundHits(a)||(b.best||0)-(a.best||0));
  const rankModalHtml=kb.showRank?`
    <div style="position:fixed;inset:0;z-index:9999;background:rgba(9,13,26,0.9);display:flex;align-items:center;justify-content:center;padding:16px;">
      <div style="width:100%;max-width:760px;max-height:80dvh;overflow:auto;background:#121726;border:2px solid #fde047;border-radius:22px;padding:20px;color:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h2 style="margin:0;font-size:24px;color:#fde047;">🏆 최종 순위 발표</h2>
          <button id="closeRankBtn" style="padding:8px 16px;border-radius:10px;border:none;background:#182035;color:#fff;font-weight:700;cursor:pointer;">닫기</button>
        </div>
        ${ranked.map((p,idx)=>`
          <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-radius:14px;margin-bottom:8px;background:#182035;border:1px solid #2a334d;">
            <div style="display:flex;align-items:center;gap:12px;">
              <span style="font-size:22px;font-weight:900;color:#fde047;">${idx+1}위</span>
              <span style="font-size:20px;font-weight:800;">${esc(p.name||'도전자')}</span>
            </div>
            <div>
              <span style="font-size:24px;font-weight:900;color:#fde047;">${getRoundHits(p)}회</span>
              <span style="font-size:15px;font-weight:700;color:#38bdf8;margin-left:10px;">파워 ${p.best||0}점</span>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `:'';

  const qrPanelHtml=kb.showQr?`
    <section aria-label="휴대폰 참가 QR" style="display:flex;align-items:center;justify-content:center;gap:18px;flex-wrap:wrap;padding:16px;border:1px solid #fde047;border-radius:18px;background:#121726;color:#fff;">
      <img alt="휴대폰 참가 QR 코드" src="${kickQrSrc}" style="width:160px;height:160px;border-radius:12px;background:#fff;padding:8px;">
      <div><h2 style="margin:0 0 8px;font-size:22px;">휴대폰으로 챌린지 참가</h2><p style="margin:0 0 12px;color:#cbd5e1;">QR을 스캔해 이름을 입력하면 연결됩니다.<br>코드: <b style="color:#fde047;font-size:22px;">${esc(state.session)}</b></p><button type="button" id="hideQrBtn" style="padding:10px 16px;border-radius:12px;border:none;background:#fde047;color:#0f172a;font-size:16px;font-weight:800;cursor:pointer;">QR 숨기기</button></div>
    </section>
  `:'';

  r.innerHTML=`
    <div style="display:flex;flex-direction:column;gap:14px;padding-bottom:40px;">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px;border-radius:22px;background:#121726;border:1px solid #2a334d;">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <div style="font-size:34px;font-weight:900;color:${kb.running?'#38bdf8':'#fde047'};background:#0d1220;padding:4px 12px;border-radius:12px;">${fmt(kb.left)}</div>
          <span style="font-size:13px;font-weight:800;padding:5px 10px;border-radius:999px;background:#182035;color:${kb.running?'#38bdf8':'#fde047'};">
            ${kb.running?'카운트 진행 중':'시작 대기'}
          </span>
          ${[10,20,30,60].map(sec=>`<button data-ksec="${sec}" style="padding:8px 12px;border-radius:10px;border:1px solid #394566;background:${kb.duration===sec?'#38bdf8':'#182035'};color:${kb.duration===sec?'#0f172a':'#fff'};font-weight:800;cursor:pointer;">${sec}초</button>`).join('')}
          <button id="kickStartBtn" style="padding:10px 18px;border-radius:12px;border:none;background:${kb.running||kb.preparing?'#ef4444':'#fde047'};color:${kb.running||kb.preparing?'#fff':'#0f172a'};font-size:17px;font-weight:800;cursor:pointer;">
            ${kb.preparing?`${kb.phase||'준비…'} · 취소`:kb.running?'일시정지':kb.hasStarted?'계속하기':'▶ 시작'}
          </button>
          <button id="kickResetBtn" style="padding:9px 13px;border-radius:10px;border:1px solid #394566;background:#182035;color:#fff;font-weight:700;cursor:pointer;">초기화</button>
          <button id="kickRankBtn" style="padding:9px 13px;border-radius:10px;border:none;background:#38bdf8;color:#0f172a;font-size:15px;font-weight:800;cursor:pointer;">🏆 순위</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <select id="kickTeamCountSel" style="padding:9px 11px;border-radius:10px;background:#0d1220;color:#fff;border:1px solid #394566;font-size:15px;font-weight:800;">
            ${Array.from({length:20},(_,i)=>i+1).map(n=>`<option value="${n}" ${n===teamCount?'selected':''}>${n}팀</option>`).join('')}
          </select>
          <button type="button" id="toggleQrBtn" aria-expanded="${kb.showQr}" style="padding:9px 13px;border-radius:10px;border:1px solid #fde047;background:#182035;color:#fde047;font-weight:800;cursor:pointer;">
            ${kb.showQr?'QR 숨기기':'참가 QR 보기'}
          </button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;padding:14px 16px;border-radius:22px;background:#121726;border:1px solid #2a334d;color:#e2e8f0;font-size:14px;">
        <div>
          <label style="display:block;color:#38bdf8;font-weight:700;margin-bottom:4px;">적용 대상</label>
          <select id="kickTargetSel" style="width:100%;padding:8px;border-radius:10px;background:#182035;color:#fff;border:1px solid #394566;">
            <option value="__ALL__" ${state.kickTargetId==='__ALL__'?'selected':''}>전체 일괄 적용</option>
            ${joinedList.map(p=>`<option value="${esc(p.id)}" ${state.kickTargetId===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}
          </select>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;"><span>감도(높을수록 둔함)</span><b>${cfg.threshold}</b></div>
          <input id="coachRngThreshold" type="range" min="8" max="65" step="1" value="${cfg.threshold}" style="width:100%;accent-color:#38bdf8;">
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;"><span>파워 배율</span><b>${cfg.powerScale.toFixed(1)}x</b></div>
          <input id="coachRngPower" type="range" min="0.4" max="2.0" step="0.1" value="${cfg.powerScale}" style="width:100%;accent-color:#38bdf8;">
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;"><span>노카운트</span><b>${(cfg.cooldown/1000).toFixed(2)}초</b></div>
          <input id="coachRngCooldown" type="range" min="200" max="1600" step="50" value="${cfg.cooldown}" style="width:100%;accent-color:#38bdf8;">
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(${scale.cols},minmax(0,1fr));gap:14px;">
        ${cardsHtml}
      </div>
    </div>
    ${qrPanelHtml}
    ${rankModalHtml}
  `;

  r.querySelectorAll('[data-ksec]').forEach(b=>b.onclick=()=>{stopKickBoardTimer();kb.hasStarted=false;kb.duration=+b.dataset.ksec;kb.left=kb.duration;kb.showRank=false;drawKick();});
  $('#kickStartBtn').onclick=startKickBoardTimer;
  $('#kickResetBtn').onclick=async()=>{
    stopKickBoardTimer();
    kb.hasStarted=false;
    kb.left=kb.duration;
    kb.showRank=false;
    kb.baseHits={};
    for(const p of Object.values(state.people)){
      p.hits = 0;
      p.best = 0;
    }
    drawKick();
    if(state.session){
      await api(`/api/session/${state.session}/kick-reset`, {}).catch(()=>{});
    }
  };
  $('#kickRankBtn').onclick=()=>{stopKickBoardTimer();kb.showRank=true;drawKick();};
  $('#kickTeamCountSel').onchange=e=>{kb.teamCount=+e.target.value;drawKick();};
  $('#toggleQrBtn').onclick=()=>{kb.showQr=!kb.showQr;drawKick();};
  $('#hideQrBtn')?.addEventListener('click',()=>{kb.showQr=false;drawKick();});
  $('#closeRankBtn')?.addEventListener('click',()=>{kb.showRank=false;drawKick();});
  $('#kickTargetSel').onchange=e=>{state.kickTargetId=e.target.value;};
  $('#coachRngThreshold').oninput=e=>{cfg.threshold=+e.target.value;drawKick();syncKickStateToServer();};
  $('#coachRngPower').oninput=e=>{cfg.powerScale=+e.target.value;drawKick();syncKickStateToServer();};
  $('#coachRngCooldown').oninput=e=>{cfg.cooldown=+e.target.value;drawKick();syncKickStateToServer();};
}

/* ===== 목요일 겨루기 스튜디오 ===== */
function stopRoundTimer(){
  const rt=state.roundTimer,active=rt.running||rt.preparing;
  if(rt.running&&rt.deadline)rt.left=Math.max(0,Math.ceil((rt.deadline-Date.now())/1000));
  clearInterval(rt.handle);rt.handle=null;rt.deadline=0;
  cancelClockPreparation(rt);rt.running=false;
  if(active)window.clockAudio?.stop?.();
}
function syncAllVisibleArenas(active){
  const count = Math.max(1, Math.min(10, state.visibleCourtsCount));
  for(let c=1; c<=count; c++){
    if(!state.arenas[c]) state.arenas[c] = makeEmptyArenas()[c];
    state.arenas[c].active = Boolean(active);
    if(state.session){
      api(`/api/session/${state.session}/arena-sync`, { court: c, active: Boolean(active) }).catch(()=>{});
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
  if(rt.left<=0) rt.left=Math.max(1,rt.seconds);
  beginClockMeasurement(rt,rt.left,{
    isCurrent:()=>state.view==='week'&&chosenDay==='목요일'&&state.thursdayTab==='referee'&&!!document.querySelector('#toggleRoundTimerBtn'),
    paint:()=>paintClockButton(document.querySelector('#toggleRoundTimerBtn'),rt,rt.hasStarted?'계속하기':'시작','정지'),
    onStart:()=>{
      rt.running=true;syncAllVisibleArenas(true);
      const endAt=rt.deadline=Date.now()+rt.left*1000;
      renderThursdayStudio();
      rt.handle=setInterval(()=>{
        const left=Math.max(0,Math.ceil((endAt-Date.now())/1000));
        if(left!==rt.left){
          rt.left=left;window.clockAudio?.tick?.(left);
          if(left<=0){stopRoundTimer();rt.hasStarted=false;syncAllVisibleArenas(false);bell('라운드 종료!')}
          if(state.view==='week'&&chosenDay==='목요일'&&state.thursdayTab==='referee')renderThursdayStudio();
        }
      },150);
    }
  });
}

function renderThursdayStudio(){
  const r = document.querySelector('#main') || document.querySelector('#activityRoot');
  if(!r) return;
  const rt = state.roundTimer;
  const visibleCount = Math.max(1, Math.min(10, state.visibleCourtsCount));
  const courtCols = visibleCount === 1 ? 1 : visibleCount <= 2 ? 2 : visibleCount <= 4 ? 2 : 3;
  const courtBig = visibleCount <= 2;

  r.innerHTML = `
    <div style="width:100%;max-width:1240px;margin:0 auto;padding:18px;box-sizing:border-box;color:#f8fafc;">
      ${dayHeaderShell('목요일','실시간 심판 전광판 · 발차기 콤보 · 타격 챌린지')}
      <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-bottom:16px;">
        ${[['referee','📱 실시간 심판 전광판'],['combo','🦶 발차기 콤보'],['kick','🥊 타격 챌린지']].map(([id,label])=>`
          <button type="button" data-thu-tab="${id}" style="padding:12px 18px;border-radius:14px;border:1.5px solid ${state.thursdayTab===id?'#38bdf8':'#2f3a59'};background:${state.thursdayTab===id?'#38bdf8':'#182035'};color:${state.thursdayTab===id?'#0f172a':'#e2e8f0'};font-size:17px;font-weight:800;cursor:pointer;">${label}</button>
        `).join('')}
      </div>

      ${state.thursdayTab === 'kick' ? `
        <div id="thursdayKickMount"></div>
      ` : state.thursdayTab === 'combo' ? `
        <div style="padding:22px;border-radius:22px;background:#121726;border:1px solid #2a334d;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
            <h2 style="margin:0;font-size:28px;color:#fff;">발차기 콤보</h2>
            <button type="button" id="drawComboSeqBtn" style="padding:12px 22px;border-radius:14px;border:none;background:#fde047;color:#0f172a;font-size:18px;font-weight:800;cursor:pointer;">3동작 콤보 뽑기</button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;padding:24px;border-radius:18px;background:#0d1220;border:1.5px solid #38bdf8;min-height:150px;align-items:center;margin-bottom:22px;">
            ${state.comboSeq.length ? state.comboSeq.map((m, i)=>`
              <div style="padding:22px 16px;border-radius:16px;background:#182035;border:1.5px solid #2f3a59;text-align:center;">
                <div style="font-size:15px;font-weight:800;color:#94a3b8;margin-bottom:6px;">${i+1}번째</div>
                <div style="font-size:32px;font-weight:800;color:#fff;">${esc(m)}</div>
              </div>
            `).join('') : '<div style="grid-column:1/-1;text-align:center;font-size:22px;font-weight:700;color:#94a3b8;">3동작 콤보 뽑기 버튼을 눌러 보세요.</div>'}
          </div>

          <div style="padding:16px;border-radius:18px;background:#182035;border:1px solid #2a334d;">
            <div style="font-size:15px;font-weight:800;color:#cbd5e1;margin-bottom:10px;">콤보 항목 관리</div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
              ${state.comboItems.map((item, idx) => `
                <span style="display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border-radius:999px;background:#0d1220;border:1px solid #394566;font-size:16px;font-weight:700;">
                  ${esc(item)}
                  <button type="button" data-del-combo="${idx}" style="border:none;background:transparent;color:#fca5a5;font-size:18px;font-weight:900;cursor:pointer;">×</button>
                </span>
              `).join('')}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input id="newComboMoveInput" placeholder="동작 추가 (예: 뛰어앞차기)" style="padding:10px 14px;border-radius:12px;border:1px solid #394566;background:#0d1220;color:#fff;font-size:16px;min-width:220px;" />
              <button type="button" id="addComboMoveBtn" style="padding:10px 18px;border-radius:12px;border:none;background:#38bdf8;color:#0f172a;font-size:16px;font-weight:800;cursor:pointer;">항목 추가</button>
            </div>
          </div>
        </div>
      ` : `
        <div style="padding:20px;border-radius:22px;background:#121726;border:1px solid #2a334d;">
          <div style="display:grid;grid-template-columns:minmax(0,2.25fr) minmax(215px,0.72fr);gap:16px;margin-bottom:20px;">
            <div style="padding:28px 22px;border-radius:20px;background:#182035;border:1.5px solid #2f3a59;text-align:center;display:flex;flex-direction:column;justify-content:center;">
              <div style="font-size:14px;color:#38bdf8;font-weight:800;letter-spacing:1px;">ROUND TIMER</div>
              <h2 style="margin:6px 0 8px;font-size:32px;color:#fff;">라운드 타이머</h2>
              <div style="font-size:clamp(98px,13vw,156px);font-weight:900;line-height:1.02;color:#fde047;margin:8px 0 18px;font-variant-numeric:tabular-nums;">${fmt(rt.left)}</div>
              <div style="display:flex;justify-content:center;align-items:center;gap:10px;margin-bottom:16px;flex-wrap:wrap;">
                <label style="font-size:18px;font-weight:700;color:#e2e8f0;">초 직접 입력:</label>
                <input id="customRoundSecInput" type="number" min="1" max="999" value="${rt.seconds}" style="width:112px;padding:10px;border-radius:12px;border:1.5px solid #394566;background:#0d1220;color:#fff;font-size:23px;font-weight:800;text-align:center;" />
                <button type="button" id="applyRoundSecBtn" style="padding:11px 18px;border-radius:12px;border:none;background:#38bdf8;color:#0f172a;font-size:17px;font-weight:800;cursor:pointer;">적용</button>
              </div>
              <div style="display:flex;justify-content:center;gap:12px;">
                <button type="button" id="toggleRoundTimerBtn" style="padding:15px 40px;border-radius:14px;border:none;background:${rt.running||rt.preparing?'#ef4444':'#fde047'};color:${rt.running||rt.preparing?'#fff':'#0f172a'};font-size:24px;font-weight:900;cursor:pointer;">${rt.preparing?`${rt.phase||'준비…'} · 취소`:rt.running?'정지':rt.hasStarted?'계속하기':'시작'}</button>
                <button type="button" id="resetRoundTimerBtn" style="padding:15px 24px;border-radius:14px;border:1.5px solid #394566;background:#0d1220;color:#fff;font-size:20px;font-weight:800;cursor:pointer;">초기화</button>
              </div>
            </div>

            <div style="padding:16px;border-radius:20px;background:#182035;border:1.5px solid #2f3a59;display:flex;flex-direction:column;justify-content:center;">
              <div style="font-size:12px;color:#38bdf8;font-weight:800;">WT 득점 기준</div>
              <h2 style="margin:4px 0 10px;font-size:22px;color:#fff;">겨루기 점수</h2>
              <div style="display:grid;gap:8px;font-size:17px;font-weight:700;">
                <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:11px;background:#0d1220;"><span>주먹 몸통</span><b style="color:#38bdf8;font-size:18px;">1점</b></div>
                <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:11px;background:#0d1220;"><span>발 몸통</span><b style="color:#38bdf8;font-size:18px;">2점</b></div>
                <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:11px;background:#0d1220;"><span>발 머리</span><b style="color:#38bdf8;font-size:18px;">3점</b></div>
                <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:11px;background:#0d1220;"><span>몸통 회전</span><b style="color:#fde047;font-size:18px;">4점</b></div>
                <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:11px;background:#0d1220;"><span>머리 회전</span><b style="color:#38bdf8;font-size:18px;">6점</b></div>
                <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;border-radius:11px;background:#0d1220;"><span>상대 감점</span><b style="color:#fb7185;font-size:18px;">1점</b></div>
              </div>
            </div>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
            <div>
              <h2 style="margin:0;font-size:26px;color:#fff;">실시간 심판 전광판 (${visibleCount}개 경기장)</h2>
              <p style="margin:4px 0 0;color:#cbd5e1;font-size:15px;">위 라운드 타이머에서 <b>시작</b>을 누르면 아래 모든 경기장의 심판 스마트폰 점수가 실시간 측정됩니다.</p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              ${visibleCount < 10 ? `<button type="button" id="addCourtBtn" style="padding:10px 16px;border-radius:12px;border:none;background:#38bdf8;color:#0f172a;font-size:16px;font-weight:800;cursor:pointer;">+ 경기장 추가 (${visibleCount+1}경기장)</button>` : ''}
              ${visibleCount > 1 ? `<button type="button" id="removeCourtBtn" style="padding:10px 14px;border-radius:12px;border:1px solid #394566;background:#182035;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">- 축소</button>` : ''}
              <button type="button" id="toggleCourtQrBtn" aria-expanded="${state.showCourtQrs}" style="padding:10px 14px;border:1px solid #fde047;border-radius:12px;background:#182035;color:#fde047;font-size:15px;font-weight:800;cursor:pointer;">${state.showCourtQrs?'심판 QR 숨기기':'심판 QR 보기'}</button>
              <button type="button" id="resetAllArenaScoreBtn" style="padding:10px 14px;border-radius:12px;border:1px solid #394566;background:#0d1220;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">전체 점수 초기화</button>
            </div>
          </div>

          ${state.showCourtQrs?`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;margin-bottom:18px;">
            ${Array.from({length:visibleCount},(_,i)=>i+1).map(c=>{
              const cUrl = `${location.origin}/join?code=${encodeURIComponent(state.session)}&mode=referee&court=${c}&token=${encodeURIComponent(state.refereeTokens[c]||'')}`;
              const courtQrSrc=makeQrDataUrl(cUrl);
              return `
                <div style="padding:14px;border-radius:16px;background:#182035;border:1px solid #2f3a59;text-align:center;">
                  <div style="font-size:17px;font-weight:800;color:#fde047;margin-bottom:8px;">${c}경기장 심판 QR</div>
                  <img alt="${c}경기장 QR" src="${courtQrSrc}" style="width:124px;height:124px;border-radius:10px;background:#fff;padding:6px;">
                  <div style="font-size:13px;color:#94a3b8;margin-top:6px;">코드: <b style="color:#e2e8f0;">${esc(state.session)}</b></div>
                </div>
              `;
            }).join('')}
          </div>`:''}

          <div style="display:grid;grid-template-columns:repeat(${courtCols},minmax(0,1fr));gap:14px;">
            ${Array.from({length:visibleCount},(_,i)=>i+1).map(c=>{
              const item=state.arenas[c]||makeEmptyArenas()[c];
              return `
                <div style="padding:${courtBig?24:14}px;border-radius:20px;background:#182035;border:2px solid ${item.active?'#38bdf8':'#2a334d'};">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                    <b style="font-size:${courtBig?24:18}px;color:#fff;">${c}경기장</b>
                    <span style="font-size:13px;padding:4px 10px;border-radius:999px;background:#0d1220;color:${item.active?'#38bdf8':'#94a3b8'};font-weight:800;">
                      ${item.active?'● 진행 중':'대기'}
                    </span>
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;text-align:center;">
                    <div style="padding:${courtBig?16:10}px;border-radius:14px;background:rgba(37,99,235,0.28);border:1.5px solid #60a5fa;">
                      <div style="font-size:${courtBig?18:14}px;font-weight:800;color:#93c5fd;">청색</div>
                      <div style="font-size:${courtBig?68:34}px;font-weight:900;line-height:1.1;color:#fff;">${item.blueScore}</div>
                    </div>
                    <div style="padding:${courtBig?16:10}px;border-radius:14px;background:rgba(225,29,72,0.28);border:1.5px solid #fb7185;">
                      <div style="font-size:${courtBig?18:14}px;font-weight:800;color:#fda4af;">홍색</div>
                      <div style="font-size:${courtBig?68:34}px;font-weight:900;line-height:1.1;color:#fff;">${item.redScore}</div>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `}
    </div>
  `;

  wireDaySwitcher(r);
  r.querySelectorAll('[data-thu-tab]').forEach(b => b.onclick = () => {
    if(state.thursdayTab === 'kick' && b.dataset.thuTab !== 'kick') stopKickBoardTimer();
    state.thursdayTab = b.dataset.thuTab;
    renderThursdayStudio();
  });

  if(state.thursdayTab === 'kick'){
    drawKick();
    return;
  }

  r.querySelector('#applyRoundSecBtn')?.addEventListener('click', () => {
    const val = Math.max(1, Math.min(999, Number(r.querySelector('#customRoundSecInput')?.value || 90)));
    stopRoundTimer();
    rt.seconds = val;
    rt.left = val;
    rt.hasStarted=false;
    renderThursdayStudio();
  });
  r.querySelector('#toggleRoundTimerBtn')?.addEventListener('click', toggleRoundTimer);
  r.querySelector('#resetRoundTimerBtn')?.addEventListener('click', () => {
    stopRoundTimer();
    rt.left = rt.seconds;
    rt.hasStarted=false;
    syncAllVisibleArenas(false);
    renderThursdayStudio();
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
    renderThursdayStudio();
  });

  r.querySelector('#addCourtBtn')?.addEventListener('click', () => {
    state.visibleCourtsCount = Math.min(10, state.visibleCourtsCount + 1);
    if(state.roundTimer.running) syncAllVisibleArenas(true);
    renderThursdayStudio();
  });
  r.querySelector('#removeCourtBtn')?.addEventListener('click', () => {
    state.visibleCourtsCount = Math.max(1, state.visibleCourtsCount - 1);
    renderThursdayStudio();
  });
  r.querySelector('#toggleCourtQrBtn')?.addEventListener('click', () => {
    state.showCourtQrs = !state.showCourtQrs;
    renderThursdayStudio();
  });
  r.querySelector('#resetAllArenaScoreBtn')?.addEventListener('click', async () => {
    try {
      if (state.session) {
        const responses = await Promise.all(Array.from({ length: visibleCount }, (_, index) =>
          api(`/api/session/${state.session}/arena-sync`, { court: index + 1, blueScore: 0, redScore: 0 })
        ));
        const latest = responses[responses.length - 1]?.arenas;
        if (latest) state.arenas = latest;
      }
      for(let c=1; c<=visibleCount; c++){
        if(!state.arenas[c]) state.arenas[c] = makeEmptyArenas()[c];
        state.arenas[c].blueScore = 0;
        state.arenas[c].redScore = 0;
      }
      renderThursdayStudio();
      toast('보이는 경기장 점수를 초기화했어요.');
    } catch (error) {
      renderThursdayStudio();
      toast(error.message || '점수 초기화를 서버에 저장하지 못했어요. 다시 눌러 주세요.');
    }
  });
}

/* ===== 휴대폰 참가 화면 ===== */
function drawJoin(){
  applyUnifiedAllScreensTheme();
  if(state.joinMode === 'referee'){
    drawRefereePad();
    return;
  }
  const good=!!state.joinCode, cfg=state.kickCfg;
  joinScreen.innerHTML=`
    <div style="min-height:100dvh;display:grid;place-items:center;padding:18px;background:#0b0f1c;">
      <div style="width:100%;max-width:440px;background:#121726;border:1px solid #2a334d;border-radius:22px;padding:24px;color:#fff;">
        <div style="font-size:12px;font-weight:900;letter-spacing:1.4px;color:#38bdf8;margin-bottom:6px;">DOJANG ARCADE · KICK</div>
        <h1 style="margin:0 0 8px;font-size:28px;">타격 챌린지 참가!</h1>
        <p style="margin:0 0 16px;color:#94a3b8;font-size:15px;">${good?'접속 코드가 확인됐어요. 이름을 입력하면 바로 참가 및 잠금됩니다.':'참여 코드가 없어요. 화면의 QR을 다시 스캔해 주세요.'}</p>
        <label for="nickname" style="display:block;font-size:15px;font-weight:800;margin-bottom:6px;">이름 / 팀명</label>
        <input id="nickname" maxlength="12" placeholder="예: 1팀 또는 이름" autocomplete="nickname" style="width:100%;padding:12px;margin-bottom:14px;font-size:17px;box-sizing:border-box;">
        <button id="joinBtn" ${good?'':'disabled'} style="width:100%;padding:13px;border-radius:14px;border:none;background:#fde047;color:#0f172a;font-size:19px;font-weight:800;cursor:pointer;">참가 및 잠금 시작</button>
      </div>
    </div>

    <div id="kickLockOverlay" style="display:${cfg.locked?'flex':'none'};position:fixed;inset:0;z-index:99999;background:#0b0f1c;color:#fff;flex-direction:column;justify-content:space-between;align-items:center;padding:34px 20px;touch-action:none;user-select:none;">
      <div style="text-align:center;">
        <div id="kickLockStatusText" style="font-size:14px;color:${state.kickBoard.running?'#38bdf8':'#fde047'};font-weight:800;">
          ${state.kickBoard.running?'● 측정 중 · 화면 잠금됨':'⏸ 사범님 시작 대기 중 (잠금됨)'}
        </div>
        <div style="font-size:28px;font-weight:900;margin-top:6px;">${esc(state.name||'도전자')}</div>
      </div>
      <div style="text-align:center;">
        <div id="lockHits" style="font-size:110px;font-weight:900;line-height:1;color:#fde047;">${state.hits}</div>
        <div style="font-size:20px;color:#cbd5e1;margin-top:8px;">파워 <b id="lockPower" style="color:#38bdf8;">${state.lastPower}</b>점 · 최고 <b id="lockBest" style="color:#fde047;">${state.best}</b>점</div>
      </div>
      <div style="width:100%;max-width:340px;background:#182035;border:1px solid #2a334d;padding:14px 16px;border-radius:999px;text-align:center;">
        <div style="font-size:13px;color:#e2e8f0;margin-bottom:8px;font-weight:700;">▶ 오른쪽 끝까지 밀어서 잠금해제</div>
        <input id="unlockSlider" type="range" min="0" max="100" value="0" style="width:100%;height:34px;accent-color:#fde047;">
      </div>
    </div>
  `;

  $('#joinBtn')?.addEventListener('click', joinAndLock);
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
}

async function joinAndLock(){
  const n=($('#nickname')?.value||'').trim();
  if(!n){toast('이름을 입력해 주세요.');return;}
  state.name=n.slice(0,12);
  let uid;
  try { uid=sessionStorage.getItem('dojang_kick_uid'); if(!uid){uid=crypto.randomUUID();sessionStorage.setItem('dojang_kick_uid',uid);} }
  catch { uid=crypto.randomUUID(); }
  try{
    if('DeviceMotionEvent' in window && typeof DeviceMotionEvent.requestPermission==='function'){
      const permission=await DeviceMotionEvent.requestPermission();
      if(permission!=='granted'){toast('동작 센서 권한이 필요해요. 브라우저 설정을 확인해 주세요.');return;}
    }
    const x=await api(`/api/session/${state.joinCode}/join`,{name:state.name,id:uid});
    try{sessionStorage.setItem(`dojang-kick-token:${state.joinCode}`,x.participantToken);}catch{}
    state.personId=x.person.id;
    state.joined=true;
    state.hits=Number(x.person.hits)||0;
    state.lastPower=0;
    state.best=Number(x.person.best)||0;
    state.kickCfg.locked=true;
    if(x.kickState){
      state.kickBoard.running = Boolean(x.kickState.running);
      if(typeof x.kickState.threshold === 'number') state.kickCfg.threshold = x.kickState.threshold;
      if(typeof x.kickState.cooldown === 'number') state.kickCfg.cooldown = x.kickState.cooldown;
      if(typeof x.kickState.powerScale === 'number') state.kickCfg.powerScale = x.kickState.powerScale;
    }
    try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();}catch{}
    state.measured=true;state.baseline=0;
    window.addEventListener('devicemotion',onMotion);
    drawJoin();
  }catch(error){toast(error.message||'수업 코드를 확인해 주세요.');}
}

function drawRefereePad(){
  const court = state.joinCourt;
  if(!state.arenas[court]) state.arenas[court] = makeEmptyArenas()[court];
  const arena = state.arenas[court];
  const scoreButtons = [1, 2, 3, 4, 6, -1, -2, -3];

  joinScreen.innerHTML = `
    <div style="position:fixed;inset:0;z-index:99999;background:#0b0f1c;color:#fff;padding:12px;display:flex;flex-direction:column;gap:10px;overflow:hidden;touch-action:manipulation;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#121726;border:1px solid #2a334d;padding:10px 14px;border-radius:16px;">
        <b style="font-size:18px;color:#fde047;">${court}경기장 심판패드</b>
        <button type="button" id="refFullBtn" style="padding:7px 12px;border-radius:10px;border:1px solid #394566;background:#182035;color:#fff;font-size:13px;font-weight:800;cursor:pointer;touch-action:manipulation;">전체화면</button>
      </div>

      <div id="refStatusBanner" style="text-align:center;padding:8px;border-radius:12px;font-size:14px;font-weight:800;background:#182035;border:1px solid ${arena.active?'#38bdf8':'#2a334d'};color:${arena.active?'#38bdf8':'#fde047'};">
        ${arena.active?'● 경기 진행 중 — 점수를 누르세요':'⏸ 사범님 타이머 시작 대기 중'}
      </div>

      <div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:10px;min-height:0;">
        <div style="background:linear-gradient(180deg,#172554,#121726);border:2px solid #3b82f6;border-radius:20px;padding:10px;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="text-align:center;">
            <div style="font-size:16px;font-weight:800;color:#93c5fd;">청색</div>
            <div id="refBlueScoreVal" style="font-size:52px;font-weight:900;line-height:1.05;color:#fff;">${arena.blueScore}</div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
            ${scoreButtons.map(pt=>`
              <button type="button" data-no-button-sound data-side="blue" data-pt="${pt}" style="padding:14px 4px;border-radius:12px;border:none;background:${pt>0?'#2563eb':'#182035'};color:#fff;font-size:19px;font-weight:900;cursor:pointer;touch-action:manipulation;">
                ${pt>0?'+'+pt:pt}
              </button>
            `).join('')}
          </div>
        </div>

        <div style="background:linear-gradient(180deg,#4c0519,#121726);border:2px solid #f43f5e;border-radius:20px;padding:10px;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="text-align:center;">
            <div style="font-size:16px;font-weight:800;color:#fda4af;">홍색</div>
            <div id="refRedScoreVal" style="font-size:52px;font-weight:900;line-height:1.05;color:#fff;">${arena.redScore}</div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
            ${scoreButtons.map(pt=>`
              <button type="button" data-no-button-sound data-side="red" data-pt="${pt}" style="padding:14px 4px;border-radius:12px;border:none;background:${pt>0?'#e11d48':'#182035'};color:#fff;font-size:19px;font-weight:900;cursor:pointer;touch-action:manipulation;">
                ${pt>0?'+'+pt:pt}
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  joinScreen.querySelector('#refFullBtn')?.addEventListener('click', async () => {
    try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen();}catch{}
  });

  joinScreen.querySelectorAll('[data-side]').forEach(btn=>{
    btn.addEventListener('click', async () => {
      if(!arena.active){
        const b = joinScreen.querySelector('#refStatusBanner');
        if(b) b.textContent = '⏸ 사범님이 타이머 시작을 누른 뒤 입력할 수 있어요!';
        return;
      }
      const side = btn.dataset.side;
      const delta = Number(btn.dataset.pt || 0);
      if(side === 'blue') arena.blueScore = Math.max(0, arena.blueScore + delta);
      else arena.redScore = Math.max(0, arena.redScore + delta);
      const bEl = joinScreen.querySelector('#refBlueScoreVal');
      const rEl = joinScreen.querySelector('#refRedScoreVal');
      if(bEl) bEl.textContent = String(arena.blueScore);
      if(rEl) rEl.textContent = String(arena.redScore);
      if(state.joinCode){
        await api(`/api/session/${state.joinCode}/arena-score`, { court, side, delta }).catch(()=>{});
      }
    });
  });
}

function onMotion(e){
  if(!state.kickBoard.running) return;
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
  if(!state.kickBoard.running) return;
  const now=Date.now(), cfg=state.kickCfg;
  if(mag<cfg.threshold||now-state.lastHit<cfg.cooldown) return;
  state.lastHit=now;
  state.hits++;
  const rawScore=Math.round((mag-cfg.threshold+6)*2.2*cfg.powerScale);
  const score=Math.max(1,Math.min(99,rawScore));
  state.lastPower=score;
  state.best=Math.max(state.best,score);
  if($('#lockHits')) $('#lockHits').textContent=state.hits;
  if($('#lockPower')) $('#lockPower').textContent=score;
  if($('#lockBest')) $('#lockBest').textContent=state.best;
  api(`/api/session/${state.joinCode}/kick`,{id:state.personId,hits:state.hits,best:state.best}).catch(()=>toast('수업 화면과 연결이 끊겼어요.'));
}

function stopMotion(){window.removeEventListener('devicemotion',onMotion);state.measured=false;}
boot();
