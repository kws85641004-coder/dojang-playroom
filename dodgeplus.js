const dodgeModeRules={team:'두 팀은 자기 구역 안에서 경기해요. 맞은 사람은 아웃되어 상대 팀 뒤쪽 구역에서 경기를 이어가요. 제한 시간이 끝나면 아웃된 사람이 더 많은 팀이 집니다.',individual:'팀이나 고정 구역은 없어요. 공이 없을 때는 자유롭게 움직이고, 공을 잡으면 그 자리에서 멈춰요. 사범님이 정한 안전 거리를 두고 부드럽게 던져요.'};
let dodgeMode='team';
try{if(localStorage.getItem('dodge-mode')==='individual')dodgeMode='individual'}catch{}
const dodgeTimer={duration:120,left:120,running:false,handle:null};
let dodgeOuts=[0,0], unmountDodgePack=null;
function leaveDodgeScreen(){unmountDodgePack?.();unmountDodgePack=null}
function pauseDodgeClock(quiet=false){
  if(dodgeTimer.running&&dodgeTimer.deadline){dodgeTimer.remainingMs=Math.max(0,dodgeTimer.deadline-Date.now());dodgeTimer.left=Math.ceil(dodgeTimer.remainingMs/1000)}
  cancelClockPreparation(dodgeTimer);
  clearInterval(dodgeTimer.handle);dodgeTimer.handle=null;dodgeTimer.running=false;dodgeTimer.deadline=0;
  paintClockButton(document.querySelector('#dodgeStart'),dodgeTimer,dodgeTimer.hasStarted&&dodgeTimer.left>0?'계속하기':'경기 시작');
  if(!quiet)window.clockAudio?.stop();
}
window.pauseDodgeClock=pauseDodgeClock;
window.cleanupDodgeClock=()=>{if((dodgeTimer.running||dodgeTimer.preparing)&&(state.view!=='dodge'||!dodgeTimer.node?.isConnected||document.querySelector('#dodgeClock')!==dodgeTimer.node))pauseDodgeClock()};
function wireDodgeClock(r){
  const node=r.querySelector('#dodgeClock'),button=r.querySelector('#dodgeStart');dodgeTimer.node=node;
  const update=()=>{if(node.isConnected)node.textContent=fmt(dodgeTimer.left);paintClockButton(button,dodgeTimer,dodgeTimer.hasStarted&&dodgeTimer.left>0?'계속하기':'경기 시작')};
  update();
  r.querySelectorAll('[data-dtime]').forEach(b=>b.onclick=()=>{pauseDodgeClock();dodgeTimer.hasStarted=false;dodgeTimer.duration=dodgeTimer.left=+b.dataset.dtime;update();r.querySelectorAll('[data-dtime]').forEach(x=>x.classList.toggle('selected',x===b));const winner=document.querySelector('#dodgeWinner');if(winner)winner.textContent='시간 종료 시 아웃된 사람이 적은 팀이 이겨요.'});
  r.querySelector('#dodgeStart').onclick=()=>{
    if(dodgeTimer.running||dodgeTimer.preparing){pauseDodgeClock();return}
    if(dodgeTimer.left<=0){dodgeTimer.left=dodgeTimer.duration;dodgeTimer.hasStarted=false;const winner=document.querySelector('#dodgeWinner');if(winner)winner.textContent='시간 종료 시 아웃된 사람이 적은 팀이 이겨요.'}
    beginClockMeasurement(dodgeTimer,dodgeTimer.left,{
      isCurrent:()=>state.view==='dodge'&&node.isConnected&&document.querySelector('#dodgeClock')===node&&document.querySelector('#dodgeStart')===button,
      paint:update,onStart:()=>{
        clearInterval(dodgeTimer.handle);dodgeTimer.running=true;dodgeTimer.deadline=Date.now()+(dodgeTimer.remainingMs??dodgeTimer.left*1000);
        dodgeTimer.handle=setInterval(()=>{
          const clock=document.querySelector('#dodgeClock');if(state.view!=='dodge'||clock!==node||!node.isConnected){pauseDodgeClock();return}
          const left=Math.max(0,Math.ceil((dodgeTimer.deadline-Date.now())/1000));if(left===dodgeTimer.left)return;
          dodgeTimer.left=left;clock.textContent=fmt(left);window.clockAudio?.tick(left);
          if(left<=0){dodgeTimer.hasStarted=false;pauseDodgeClock(true);if(dodgeMode==='team'){const winner=document.querySelector('#dodgeWinner');if(winner)winner.textContent=dodgeOuts[0]===dodgeOuts[1]?'비겼어요! 두 팀 모두 수고했어요!':`${dodgeOuts[0]<dodgeOuts[1]?'파랑 팀':'초록 팀'} 승리! 아웃된 사람이 더 적어요.`}window.clockAudio?.end('경기 종료!');toast('경기 종료! 수고했어요.')}
        },100);
      }
    });
  };
  r.querySelector('#dodgeReset').onclick=()=>{pauseDodgeClock();dodgeTimer.hasStarted=false;dodgeTimer.left=dodgeTimer.duration;update();const winner=document.querySelector('#dodgeWinner');if(winner)winner.textContent='시간 종료 시 아웃된 사람이 적은 팀이 이겨요.'};
}
window.drawDodge=function(){
  const r=$('#activityRoot');if(!r){showView('dodge');return}
  if(dodgeTimer.running||dodgeTimer.preparing)pauseDodgeClock();
  leaveDodgeScreen();state.view='dodge';const isTeam=dodgeMode==='team';
  r.innerHTML=`<div class="dp-room"><header class="dp-title-row"><div><span class="dp-eyeline"><i></i> STAGE 05 <em>/</em> FRIDAY</span><h1 class="activity-title">능력 피구</h1></div>
     <div class="dp-modes" role="group" aria-label="피구 모드"><button type="button" data-dmode="team" aria-pressed="${isTeam}">팀 피구</button><button type="button" data-dmode="individual" aria-pressed="${!isTeam}">개인 피구</button></div></header>
     <p class="dp-safe"><b>안전 약속</b> 무릎과 다리를 바닥에 대지 않기 · 공을 꼬집어 던지지 않기 · 친구를 밀지 않기</p>
     <div id="dodgePack"></div>
     <details class="dp-rules"><summary>${isTeam?'팀':'개인'} 피구 경기 규칙</summary><p>${dodgeModeRules[dodgeMode]}</p><p><b>능력은 한 판에 한 번!</b> 사범님에게 알리고 카드에 적힌 때에 사용해요. 자리를 바꿀 땐 공을 내려놓고 사범님의 재개 신호를 기다려요. 카드가 있어도 안전 거리, 제한 시간, 아웃 규칙은 그대로예요.</p></details>
     <section class="dodge-timer-panel"><div class="dodge-timer-top"><div><b>경기 타이머</b><small>남은 시간은 화면과 소리로 알려줘요.</small></div><strong id="dodgeClock">02:00</strong></div><div class="dodge-time-choices">${[30,60,120,180].map(t=>`<button data-dtime="${t}" class="${dodgeTimer.duration===t?'selected':''}">${t<60?t+'초':t/60+'분'}</button>`).join('')}</div><div class="dodge-timer-actions"><button id="dodgeStart" class="primary">${dodgeTimer.running?'일시정지':'경기 시작'}</button><button id="dodgeReset">초기화</button></div>${isTeam?`<div class="out-counter-grid">${['파랑 팀','초록 팀'].map((n,i)=>`<div class="out-counter"><b>${n} 아웃</b><strong id="out${i}">${dodgeOuts[i]}</strong><button data-out="${i}" data-delta="-1" aria-label="${n} 아웃 한 명 빼기">−</button><button data-out="${i}" data-delta="1" aria-label="${n} 아웃 한 명 추가">+</button></div>`).join('')}</div><p id="dodgeWinner" class="dodge-winner">시간 종료 시 아웃된 사람이 적은 팀이 이겨요.</p>`:'<p class="dodge-winner">개인전은 팀 구역 없이 진행해요. 공을 잡으면 그 자리에 멈추고, 안전 거리를 두고 부드럽게 던져요.</p>'}</section></div>`;
  r.querySelectorAll('[data-dmode]').forEach(b=>b.onclick=()=>{
    if(b.disabled||b.dataset.dmode===dodgeMode)return;
    pauseDodgeClock();dodgeTimer.hasStarted=false;dodgeTimer.left=dodgeTimer.duration;dodgeOuts=[0,0];dodgeMode=b.dataset.dmode;
    try{localStorage.setItem('dodge-mode',dodgeMode)}catch{}drawDodge();
  });
  wireDodgeClock(r);
  r.querySelectorAll('[data-out]').forEach(b=>b.onclick=()=>{const i=+b.dataset.out;dodgeOuts[i]=Math.max(0,dodgeOuts[i]+ +b.dataset.delta);r.querySelector('#out'+i).textContent=dodgeOuts[i]});
  unmountDodgePack=window.DodgePack.mount(r.querySelector('#dodgePack'),dodgeMode);
};
