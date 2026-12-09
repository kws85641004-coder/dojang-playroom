const weekdayLessons={
'월요일':{tag:'체조 · 민첩성 · 체력',intro:'시간과 횟수를 또렷하게. 사범님이 정하는 오늘의 체력 수업.',activities:['낙법 기초 연습','앞구르기와 체조','민첩성 달리기','줄넘기 도전','달리기·근력·유연성 운동 룰렛']},
'화요일':{tag:'도구 수업',intro:'오늘은 도구 수업! 필요한 시간은 타이머와 스톱워치로 재어봐요.',activities:['수업 타이머','스톱워치']},
'수요일':{tag:'기본 동작 · 품새',intro:'기본 동작을 익히고 태극 품새 순서를 하나씩 확인해요.',activities:['태권도 기본 동작','태극 1장']},
'목요일':{tag:'겨루기 · 점수 시스템 · 타격 챌린지',intro:'약속과 안전을 먼저 확인하고 겨루기 놀이를 해요.',activities:['겨루기 규칙과 점수','라운드 타이머','타격 챌린지']},
'금요일':{tag:'레크리에이션',intro:'친구들과 함께 움직이는 게임으로 한 주를 즐겁게 마무리해요.',activities:['태권도 동작 빙고','거울 따라 하기','미션 주사위','색깔 콘 달리기','능력 피구']}};
const ilJang=['왼쪽으로 방향 바꾸어 왼 앞서기, 왼 아래막기','오른발 앞으로, 오른 앞서기, 오른 몸통 반대지르기','뒤로 돌아 오른 앞서기, 오른 아래막기','왼발 앞으로, 왼 앞서기, 왼 몸통 반대지르기','왼쪽으로 방향 바꾸어 왼 앞서기, 왼 아래막기','오른 몸통 반대지르기','오른 앞굽이, 오른 몸통 바로지르기','왼 앞굽이, 왼 몸통 바로지르기','오른쪽으로 뒤돌아 오른 앞서기, 오른 아래막기','왼 몸통 반대지르기','왼 앞서기, 왼 아래막기','오른 몸통 반대지르기','오른 앞굽이, 오른 몸통 바로지르기','왼 앞굽이, 왼 몸통 바로지르기','왼쪽으로 돌아 왼 앞서기, 왼 아래막기','오른 몸통 반대지르기','오른 앞서기, 오른 아래막기','왼 몸통 반대지르기'];
let chosenDay=new Intl.DateTimeFormat('ko-KR',{weekday:'long'}).format(new Date());if(!weekdayLessons[chosenDay])chosenDay='월요일';let thursdaySection='menu',watch={on:false,t:0,base:0,interval:null,laps:[]},round={on:false,left:60,total:60,timer:null,deadline:0};
function stopDayWatch(quiet=false){
  if(watch.on)watch.t=performance.now()-watch.base;
  cancelClockPreparation(watch);
  clearInterval(watch.interval);watch.interval=null;watch.on=false;
  paintClockButton(document.querySelector('#swStart'),watch,watch.hasStarted?'계속':'시작');
  if(!quiet)window.clockAudio?.stop();
}
function stopDayRound(quiet=false){
  if(round.on&&round.deadline){round.remainingMs=Math.max(0,round.deadline-Date.now());round.left=Math.ceil(round.remainingMs/1000)}
  cancelClockPreparation(round);
  clearInterval(round.timer);round.timer=null;round.on=false;round.deadline=0;
  paintClockButton(document.querySelector('#roundStart'),round,round.hasStarted&&round.left>0?'계속하기':'라운드 시작');
  if(!quiet)window.clockAudio?.stop();
}
const fridayReaction={on:false,token:0,wait:null,limit:null,board:null};
function stopFridayReaction(quiet=false){
  const active=fridayReaction.on||fridayReaction.preparing;cancelClockPreparation(fridayReaction);fridayReaction.on=false;fridayReaction.token++;fridayReaction.hasStarted=false;
  clearTimeout(fridayReaction.wait);clearTimeout(fridayReaction.limit);fridayReaction.wait=null;fridayReaction.limit=null;
  if(active&&!quiet)window.clockAudio?.stop();
}
function pauseDayClocks(quiet=false){stopDayWatch(true);stopDayRound(true);stopFridayReaction(true);if(!quiet)window.clockAudio?.stop()}
window.pauseDayClocks=pauseDayClocks;
window.cleanupDayClocks=()=>{
  if((watch.on||watch.preparing)&&(state.view!=='week'||chosenDay!=='화요일'||!watch.node?.isConnected||document.querySelector('#dayClock')!==watch.node))stopDayWatch();
  if((round.on||round.preparing)&&(state.view!=='week'||chosenDay!=='목요일'||!round.node?.isConnected||document.querySelector('#roundClock')!==round.node))stopDayRound();
  if((fridayReaction.on||fridayReaction.preparing)&&(state.view!=='week'||chosenDay!=='금요일'||!fridayReaction.board?.isConnected||document.querySelector('#miniGameBoard')!==fridayReaction.board||!fridayReaction.board.querySelector('[data-reaction-live]')))stopFridayReaction();
};
function wireTuesdayClocks(){
  const clock=document.querySelector('#dayClock'),start=document.querySelector('#swStart');
  watch.node=clock;clock.textContent=swfmt(watch.t);paintClockButton(start,watch,watch.hasStarted?'계속':'시작');
  const laps=document.querySelector('#laps');laps.innerHTML=watch.laps.map((t,i)=>`<div>랩 ${watch.laps.length-i}<b>${swfmt(t)}</b></div>`).join('');
  start.onclick=()=>{
    if(watch.on||watch.preparing){stopDayWatch();return}
    beginClockMeasurement(watch,null,{
      isCurrent:()=>state.view==='week'&&chosenDay==='화요일'&&clock.isConnected&&document.querySelector('#dayClock')===clock&&document.querySelector('#swStart')===start,
      paint:()=>paintClockButton(start,watch,watch.hasStarted?'계속':'시작'),
      onStart:()=>{
        clearInterval(watch.interval);watch.on=true;watch.base=performance.now()-watch.t;window.clockAudio?.countUp?.(Math.floor(watch.t/1000));
        watch.interval=setInterval(()=>{const c=document.querySelector('#dayClock');if(state.view!=='week'||chosenDay!=='화요일'||c!==clock||!clock.isConnected){stopDayWatch();return}watch.t=performance.now()-watch.base;c.textContent=swfmt(watch.t);window.clockAudio?.elapsed?.(Math.floor(watch.t/1000))},100);
      }
    });
  };
  document.querySelector('#swLap').onclick=()=>{if(watch.preparing)return;if(watch.on)watch.t=performance.now()-watch.base;if(!watch.t)return;watch.laps.unshift(watch.t);const l=document.querySelector('#laps');if(l)l.insertAdjacentHTML('afterbegin',`<div>랩 ${watch.laps.length}<b>${swfmt(watch.t)}</b></div>`)};
  document.querySelector('#swReset').onclick=()=>{stopDayWatch();watch.hasStarted=false;watch.t=0;watch.laps=[];clock.textContent=swfmt(0);start.textContent='시작';laps.innerHTML=''};
  document.querySelector('#toolTimer').onclick=()=>{returnView='week';showView('timer')};
  document.querySelectorAll('[data-time]').forEach(b=>b.onclick=()=>{stopTimer();state.timer.hasStarted=false;state.timer.total=state.timer.left=+b.dataset.time;returnView='week';showView('timer')});
}
function wireRoundClock(){
  const clock=document.querySelector('#roundClock'),start=document.querySelector('#roundStart');
  round.node=clock;clock.textContent=fmt(round.left);paintClockButton(start,round,round.hasStarted&&round.left>0?'계속하기':'라운드 시작');
  document.querySelectorAll('[data-round]').forEach(b=>{b.classList.toggle('selected',+b.dataset.round===round.total);b.onclick=()=>{stopDayRound();round.hasStarted=false;round.total=round.left=+b.dataset.round;wireRoundClock()}});
  start.onclick=()=>{
    if(round.on||round.preparing){stopDayRound();return}
    if(round.left<=0){round.left=round.total;round.hasStarted=false}
    beginClockMeasurement(round,round.left,{
      isCurrent:()=>state.view==='week'&&chosenDay==='목요일'&&clock.isConnected&&document.querySelector('#roundClock')===clock&&document.querySelector('#roundStart')===start,
      paint:()=>paintClockButton(start,round,round.hasStarted?'계속하기':'라운드 시작'),
      onStart:()=>{
        clearInterval(round.timer);round.on=true;round.deadline=Date.now()+(round.remainingMs??round.left*1000);clock.textContent=fmt(round.left);
        round.timer=setInterval(()=>{
          const c=document.querySelector('#roundClock');if(state.view!=='week'||chosenDay!=='목요일'||c!==clock||!clock.isConnected){stopDayRound();return}
          const left=Math.max(0,Math.ceil((round.deadline-Date.now())/1000));if(left===round.left)return;
          round.left=left;c.textContent=fmt(left);window.clockAudio?.tick(left);
          if(left<=0){round.hasStarted=false;stopDayRound(true);window.clockAudio?.end('라운드 종료!');toast('라운드 종료! 수고했어요.')}
        },100);
      }
    });
  };
  document.querySelector('#roundReset').onclick=()=>{stopDayRound();round.hasStarted=false;round.left=round.total;wireRoundClock()};
}
function renderFridayReaction(board,restart){
  const set=(emoji,title,text,extra='')=>board.innerHTML=`<span class="mini-game-emoji">${emoji}</span><b>${title}</b><p>${text}</p>${extra}`;
  set('🟡','준비…','초록불이 켜지면 화면을 빠르게 눌러요!','<button class="game-action" id="freezeStart">시작</button>');
  board.querySelector('#freezeStart').onclick=()=>{
    stopFridayReaction();fridayReaction.board=board;const token=fridayReaction.token;
    const live=()=>fridayReaction.on&&token===fridayReaction.token&&board.isConnected&&state.view==='week'&&chosenDay==='금요일'&&document.querySelector('#miniGameBoard')===board;
    const finish=(emoji,title,text,message)=>{if(!live()){stopFridayReaction();return}stopFridayReaction(true);window.clockAudio?.end(message);set(emoji,title,text,'<button class="game-action" id="again">한 번 더</button>');board.querySelector('#again').onclick=restart};
    set('🟡','준비…','안내가 끝나면 초록불을 기다려요!','<button class="game-action" id="reactionCancel" data-reaction-live>취소</button>');
    const cancel=board.querySelector('#reactionCancel'),title=board.querySelector('b');cancel.onclick=restart;
    beginClockMeasurement(fridayReaction,null,{
      isCurrent:()=>token===fridayReaction.token&&board.isConnected&&state.view==='week'&&chosenDay==='금요일'&&document.querySelector('#miniGameBoard')===board&&board.querySelector('#reactionCancel')===cancel,
      paint:()=>{if(fridayReaction.preparing){title.textContent=fridayReaction.phase;paintClockButton(cancel,fridayReaction,'취소')}},
      onStart:()=>{
        fridayReaction.on=true;set('🟡','기다려요…','초록불이 될 때까지 기다려요!','<button class="game-action" id="reactionCancel" data-reaction-live>취소</button>');board.querySelector('#reactionCancel').onclick=restart;
        fridayReaction.wait=setTimeout(()=>{
          if(!live()){stopFridayReaction();return}
          const began=performance.now();set('🟢','초록불!','지금 눌러요!','<button class="game-action" id="greenTap" data-reaction-live>멈췄어요!</button>');
          board.querySelector('#greenTap').onclick=()=>finish('🏁',`${Math.round(performance.now()-began)} ms`,'반응 완료! 친구와 번갈아 도전해요.','반응 측정 완료!');
          fridayReaction.limit=setTimeout(()=>finish('⏱️','이번엔 조금 늦었어요!','다시 도전해봐요.','반응 측정 시간이 끝났어요!'),5000);
        },1500+Math.random()*3000);
      }
    });
  };
}
function renderWeek(){
  pauseDayClocks();window.MondayLab?.close();
  const number=stageDays.indexOf(chosenDay)+1;
  document.querySelector('#app').dataset.stage=String(number);
  main.innerHTML=`<div class="activity-view weekday-room"><button class="back-link" id="weekBack">← 수업 홈으로</button><nav class="weekday-tabs" aria-label="요일 바꾸기">${stageDays.map((d,i)=>`<button class="weekday-tab ${d===chosenDay?'selected':''}" data-stage="${i+1}" data-day="${d}" aria-pressed="${d===chosenDay}">${d}</button>`).join('')}</nav><div id="weekdayBody"></div></div>`;
  document.querySelector('#weekBack').onclick=()=>showView('home');
  document.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{
    window.playGameSound?.('tap');
    if(chosenDay===b.dataset.day)return;
    if(typeof pauseDayClocks==='function')pauseDayClocks();
    chosenDay=b.dataset.day;if(chosenDay==='목요일')thursdaySection='menu';renderWeek();
  });renderDay();
}
function renderDay(){const x=weekdayLessons[chosenDay],el=document.querySelector('#weekdayBody');if(!el)return;let extra='';if(chosenDay==='월요일')extra=`<div id="mondayLab"></div>`;
if(chosenDay==='화요일')extra=`<div class="view-panel"><h3 class="day-subtitle">스톱워치 · 경과 시간 측정</h3><p class="helper-note">아래 숫자는 시작 후 흐른 시간이에요. 제한 시간은 수업 타이머로 설정하세요.</p><div class="day-clock" id="dayClock">00:00.0</div><div class="timer-controls day-controls"><button id="swStart" class="primary">시작</button><button id="swLap">랩 기록</button><button id="swReset">초기화</button></div><div id="laps" class="laps"></div><hr class="day-rule"><div class="timer-presets">${[10,30,60,120,180].map(s=>`<button data-time="${s}">${s<60?s+'초':s/60+'분'}</button>`).join('')}</div><button class="draw-button" id="toolTimer">수업 타이머 열기</button></div>`;
if(chosenDay==='수요일')extra=`<div class="view-panel"><h3 class="day-subtitle">품새 배우기</h3><div class="form-tabs"><button class="selected" data-form="basics">기본 동작</button><button data-form="iljang">태극 1장 · 18동작</button></div><div id="formBody"></div><p class="helper-note">품새 세부 방향과 동작 명칭은 도장·교육 과정에서 쓰는 국기원 기준 교재와 사범님의 지도에 맞춰 확인해 주세요.</p></div>`;
	if(chosenDay==='목요일')extra=thursdaySection==='menu'?`<div class="thursday-choice-grid" aria-label="목요일 프로그램 선택"><button class="thursday-choice-card" id="scoreSystemGo"><span aria-hidden="true">🏅</span><b>점수 시스템</b><small>겨루기 점수 안내와 라운드 타이머</small><strong>열기 →</strong></button><button class="thursday-choice-card kick-feature" id="kickGo"><span aria-hidden="true">🥋</span><b>타격 챌린지</b><small>기존 센서 측정 챌린지</small><strong>도전하기 →</strong></button></div>`:`<div class="view-panel"><button class="back-link" id="thursdayMenuBack">← 목요일 선택으로</button><h3 class="day-subtitle">겨루기 규칙과 점수</h3><p class="rule-info">아래 점수는 세계태권도 경기 규칙을 참고한 학습용 안내입니다. 실제 대회·연령별 규정과 도장 안전 규칙이 우선이에요. 대련은 보호구를 착용하고 사범님 감독 아래 진행해요.</p><div class="score-guide"><div><b>+1</b><span>몸통 지르기</span></div><div><b>+2</b><span>몸통 발차기</span></div><div><b>+3</b><span>머리 발차기</span></div><div><b>+4</b><span>몸통 회전 발차기</span></div><div><b>+5</b><span>머리 회전 발차기</span></div></div><div class="round-panel"><div><h3 class="day-subtitle">라운드 타이머</h3><p class="helper-note" style="text-align:left">연습용 시간 설정 · 30초 / 1분 / 2분</p></div><div class="day-clock" id="roundClock">01:00</div></div><div class="timer-presets">${[30,60,120].map(s=>`<button data-round="${s}">${s<60?'30초':s/60+'분'}</button>`).join('')}</div><div class="timer-controls day-controls"><button id="roundStart" class="primary">라운드 시작</button><button id="roundReset">초기화</button></div></div>`;
if(chosenDay==='금요일')extra=`<div class="view-panel"><div class="recreation-head"><h3 class="day-subtitle">금요일 미니 게임</h3><button id="newGame" class="draw-button">랜덤 게임 ✦</button></div><p class="rule-info">몸을 부딪치거나 밀지 말고 주변 공간을 먼저 확인해요. 달리기·점프는 사범님이 허락한 안전한 공간에서만 진행하세요.</p><button class="weekday-feature-card dodge-feature" id="fridayDodge"><span>🏐</span><div><b>능력 피구 한 판</b><small>능력 PICK · 활성 능력 중 세 장 공개, 팀마다 한 장 선택</small></div><strong>열기 →</strong></button><div class="mini-game-menu"><button data-minigame="freeze">🟢 멈춰! 준비!</button><button data-minigame="memory">🧠 동작 기억하기</button><button data-minigame="mission">🎲 미션 주사위</button><button data-minigame="quiz">🥋 태권도 퀴즈</button></div><div id="miniGameBoard" class="mini-game-board"><span class="mini-game-emoji">🎉</span><b>게임을 골라 다 같이 시작해요!</b><p>TV 화면을 보고 사범님 신호에 맞춰 참여하세요.</p></div></div>`;
el.innerHTML=`<h1 class="weekday-title">${chosenDay}</h1>${extra}`;wireDay()}
function wireDay(){if(chosenDay==='월요일'){window.MondayLab.mount(document.querySelector('#mondayLab'));}if(chosenDay==='화요일')wireTuesdayClocks();
if(chosenDay==='수요일'){document.querySelectorAll('[data-form]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-form]').forEach(t=>t.classList.toggle('selected',t===b));const body=document.querySelector('#formBody');body.innerHTML=b.dataset.form==='basics'?`<div class="weekday-cards">${['준비서기','앞서기와 앞굽이','아래막기','몸통막기','얼굴막기','몸통 지르기','앞차기'].map((v,i)=>`<div class="weekday-card"><small>기본 ${i+1}</small><b>${v}</b></div>`).join('')}</div>`:`<ol class="poomsae-list">${ilJang.map((v,i)=>`<li><i>${i+1}</i><span>${v}</span></li>`).join('')}</ol>`});document.querySelector('[data-form="basics"]').click()}
if(chosenDay==='목요일'){document.querySelector('#scoreSystemGo')?.addEventListener('click',()=>{thursdaySection='score';renderDay()});document.querySelector('#thursdayMenuBack')?.addEventListener('click',()=>{thursdaySection='menu';renderDay()});document.querySelector('#kickGo')?.addEventListener('click',()=>{returnView='week';showView('kick')});if(thursdaySection==='score'&&document.querySelector('#roundClock'))wireRoundClock()}
if(chosenDay==='금요일'){document.querySelector('#fridayDodge').onclick=()=>{returnView='week';showView('dodge')};document.querySelectorAll('[data-minigame]').forEach(b=>b.onclick=()=>startFridayGame(b.dataset.minigame));document.querySelector('#newGame').onclick=()=>{const games=['freeze','memory','mission','quiz'];startFridayGame(games[Math.floor(Math.random()*games.length)])}}
function startFridayGame(type){stopFridayReaction();const board=document.querySelector('#miniGameBoard');if(!board)return;const set=(emoji,title,text,extra='')=>board.innerHTML=`<span class="mini-game-emoji">${emoji}</span><b>${title}</b><p>${text}</p>${extra}`;if(type==='freeze'){renderFridayReaction(board,()=>startFridayGame('freeze'))}else if(type==='memory'){const labels=['앞차기','아래막기','몸통지르기','준비서기'];const seq=Array.from({length:3},()=>labels[Math.floor(Math.random()*labels.length)]);set('🧠','동작을 기억해요!',seq.map((v,i)=>`${i+1}. ${v}`).join('　→　'),'<button class="game-action" id="hideSeq">준비됐어요</button>');document.querySelector('#hideSeq').onclick=()=>{set('🥋','순서대로 따라 해요!',`사범님이 동작을 하나씩 불러주세요.`,seq.map(v=>`<button class="game-action" data-move="${v}">${v}</button>`).join(''));let i=0;board.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{if(b.dataset.move===seq[i]){i++;b.disabled=true;if(i===seq.length)set('⭐','성공!','순서를 모두 기억했어요!')}else set('🔁','다시 해봐요','천천히 한 동작씩 따라 해요.','<button class="game-action" id="memoryAgain">다시 도전</button>');document.querySelector('#memoryAgain')?.addEventListener('click',()=>startFridayGame('memory'))})}}else if(type==='mission'){const tasks=['앞차기 5번','제자리 뛰기 10번','한발 균형 5초','아래막기 좌우 3번','준비 자세로 얼음!','친구와 하이파이브'];set('🎲','미션 주사위','버튼을 눌러 오늘의 미션을 뽑아요.','<button class="game-action" id="missionRoll">굴리기</button>');document.querySelector('#missionRoll').onclick=()=>{set('🎯','오늘의 미션!',tasks[Math.floor(Math.random()*tasks.length)],'<button class="game-action" id="missionAgain">한 번 더</button>');document.querySelector('#missionAgain').onclick=()=>startFridayGame('mission')}}else{const questions=[['태권도에서 “태”는 어떤 뜻일까요?',['발','손','마음'],0],['품새는 무엇을 익히는 연습일까요?',['동작의 순서와 기본기','달리기 속도','공 던지기'],0],['도장에 들어갈 때 가장 먼저 지킬 것은?',['예의와 인사','큰 소리로 뛰기','친구 밀기'],0]];const q=questions[Math.floor(Math.random()*questions.length)];set('🥋',q[0],'정답을 골라봐요!',q[1].map((a,i)=>`<button class="game-action" data-answer="${i}">${a}</button>`).join(''));board.querySelectorAll('[data-answer]').forEach(b=>b.onclick=()=>{set(+b.dataset.answer===q[2]?'🎉':'💡',+b.dataset.answer===q[2]?'정답이에요!':'다시 생각해봐요!',+b.dataset.answer===q[2]?'잘했어요, 다음 친구 차례!':'힌트를 생각하고 한 번 더 골라봐요.', '<button class="game-action" id="quizAgain">다음 문제</button>');board.querySelector('#quizAgain').onclick=()=>startFridayGame('quiz')})}}}

function swfmt(ms){const m=Math.floor(ms/60000),s=Math.floor(ms/1000)%60,t=Math.floor(ms/100)%10;return`${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${t}`}
