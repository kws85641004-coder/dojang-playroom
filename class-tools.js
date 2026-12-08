const classTools={tab:'missions',shuttle:{on:false,left:20,period:20,count:0,handle:null},balance:{on:false,start:0,elapsed:0,completed:false,timer:null,best:+localStorage.getItem('dojo-balance-best')||0},combo:[],comboAt:0,noise:{stream:null,ctx:null,raf:0}};
const missionDefaults=['준비 자세 10초 유지','앞차기 좌우 5회씩','친구에게 예의 바르게 인사하기','태극 품새 동작 5개 복습','한 발 균형 10초 도전','안전 약속 한 가지 말하기'];
const sparQuiz=[['겨루기를 시작하기 전에 가장 먼저 할 일은?',['보호구와 공간을 확인하기','바로 달려들기','친구를 밀어보기'],0],['사범님이 “그만”이라고 하면?',['즉시 멈추고 사범님을 보기','계속 움직이기','친구와 부딪쳐 보기'],0],['겨루기 연습은 어떻게 해야 할까요?',['보호구를 착용하고 감독 아래 안전하게','아무 보호구 없이 세게','상대를 잡아당기며'],0],['친구가 불편하거나 아프다고 하면?',['멈추고 사범님께 알리기','더 세게 하기','모른 척하기'],0]];
function missionStorageKey(){const d=new Date();return `dojo-missions-${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function renderClassTools(){const r=$('#activityRoot');if(!r)return;const tabs=[['missions','⭐','오늘의 미션'],['poomsae','🥋','품새 퀴즈'],['teams','🎲','조 편성'],['shuttle','🏃','셔틀런'],['combo','🦶','발차기 콤보'],['balance','⚖️','균형 챌린지'],['noise','🔊','소리 신호등'],['safety','🛡️','겨루기 안전'],['spec','🏅','스펙쌓기']];r.innerHTML=`<h1 class="activity-title">코치 도구함</h1><p class="activity-intro">오늘 수업을 더 재미있고 안전하게 만드는 도구예요.</p><section class="dojo-tool-wrap"><div class="tool-tabs">${tabs.map(([id,icon,label])=>`<button class="tool-tab ${classTools.tab===id?'selected':''}" data-tool-tab="${id}"><span>${icon}</span>${label}</button>`).join('')}</div><div id="toolContent" class="tool-content"></div></section>`;r.querySelectorAll('[data-tool-tab]').forEach(b=>b.onclick=()=>{if(classTools.tab==='noise'&&b.dataset.toolTab!=='noise')stopNoiseMeter();if(classTools.tab==='shuttle'&&b.dataset.toolTab!=='shuttle')stopShuttle();if(classTools.tab==='balance'&&b.dataset.toolTab!=='balance')stopBalance();classTools.tab=b.dataset.toolTab;renderClassTools()});drawClassToolContent()}
function drawClassToolContent(){const el=$('#toolContent');if(!el)return;const s=classTools;switch(s.tab){case'spec':el.innerHTML='<div class="spec-loading">기록실을 준비하고 있어요…</div>';window.SpecRecords?.mount(el);break;case'missions':{let done=[];try{done=JSON.parse(localStorage.getItem(missionStorageKey())||'[]')}catch{}el.innerHTML=`<div class="tool-heading"><div><small>MISSION BOARD</small><h2>오늘의 미션</h2><p>한 가지씩 완수하고 도전 별을 모아요.</p></div><b class="tool-score">⭐ ${done.length}/${missionDefaults.length}</b></div><div class="mission-list">${missionDefaults.map((m,i)=>`<button class="mission-item ${done.includes(i)?'done':''}" data-mission="${i}"><span>${done.includes(i)?'✓':'○'}</span><b>${m}</b><small>${done.includes(i)?'완료':'눌러서 완료'}</small></button>`).join('')}</div><div class="tool-actions"><button class="tool-primary" id="missionReset">오늘 미션 초기화</button></div>`;el.querySelectorAll('[data-mission]').forEach(b=>b.onclick=()=>{let a=[];try{a=JSON.parse(localStorage.getItem(missionStorageKey())||'[]')}catch{}const i=+b.dataset.mission;a=a.includes(i)?a.filter(x=>x!==i):[...a,i];localStorage.setItem(missionStorageKey(),JSON.stringify(a));renderClassTools();if(a.includes(i))playGameSound?.('choose')});$('#missionReset').onclick=()=>{localStorage.removeItem(missionStorageKey());renderClassTools()};break}
case'poomsae':{el.innerHTML=`<div class="tool-heading"><div><small>POOMSAE QUIZ</small><h2>태극 1장 순서 퀴즈</h2><p>동작 순서를 떠올리고 정답을 골라요.</p></div></div><div class="quiz-card"><div class="quiz-question" id="poomQuestion">시작 버튼을 눌러 문제를 뽑아보세요.</div><div class="quiz-options" id="poomOptions"></div><div id="poomResult" class="quiz-result"></div><button class="tool-primary" id="poomNext">문제 뽑기</button></div>`;$('#poomNext').onclick=()=>{const i=Math.floor(Math.random()*ilJang.length),correct=ilJang[i],opts=[correct];while(opts.length<3){const v=ilJang[Math.floor(Math.random()*ilJang.length)];if(!opts.includes(v))opts.push(v)}opts.sort(()=>Math.random()-.5);$('#poomQuestion').textContent=`태극 1장 ${i+1}번 동작은?`;$('#poomResult').textContent='';$('#poomOptions').innerHTML=opts.map(o=>`<button class="quiz-option" data-correct="${o===correct}">${o}</button>`).join('');document.querySelectorAll('.quiz-option').forEach(b=>b.onclick=()=>{if(b.dataset.correct==='true'){b.classList.add('right');$('#poomResult').textContent='정답이에요! 멋져요.';playGameSound?.('choose')}else{b.classList.add('wrong');$('#poomResult').textContent='한 번 더 생각해봐요.'}})};break}
case'teams':el.innerHTML=`<div class="tool-heading"><div><small>FAIR TEAM DRAW</small><h2>공평하게 조 나누기</h2><p>이름이나 별명을 한 줄에 하나씩 입력해 섞어보세요.</p></div></div><label class="tool-label" for="teamNames">참가자</label><textarea id="teamNames" class="tool-textarea" placeholder="예: 태권용사\n별빛 발차기\n...">${Array.from({length:8},(_,i)=>`친구 ${i+1}`).join('\n')}</textarea><div class="team-options"><label>팀 수 <select id="teamCount"><option>2</option><option>3</option><option>4</option></select></label><button class="tool-primary" id="splitTeams">섞어서 팀 나누기</button></div><div id="teamResult" class="team-result"></div>`;$('#splitTeams').onclick=()=>{const names=$('#teamNames').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(names.length<2){toast('두 명 이상 입력해 주세요.');return}const n=+$('#teamCount').value;for(let i=names.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[names[i],names[j]]=[names[j],names[i]]}const groups=Array.from({length:n},()=>[]);names.forEach((x,i)=>groups[i%n].push(x));$('#teamResult').innerHTML=groups.map((g,i)=>`<article class="team-result-card"><b>팀 ${i+1}</b><span>${g.map(esc).join(' · ')}</span></article>`).join('');playGameSound?.('draw')};break;
case'shuttle':el.innerHTML=`<div class="tool-heading"><div><small>SHUTTLE RUN</small><h2>왕복 달리기 신호</h2><p>왕복 구간 길이에 맞춰 신호 간격을 정하세요.</p></div></div><div class="shuttle-screen"><span>왕복 횟수</span><strong id="shuttleCount">${s.shuttle.count}</strong><div class="shuttle-clock" id="shuttleClock">${String(Math.floor(s.shuttle.left/60)).padStart(2,'0')}:${String(s.shuttle.left%60).padStart(2,'0')}</div><div class="shuttle-presets">${[10,15,20,30].map(v=>`<button data-shuttle-period="${v}" class="${s.shuttle.period===v?'selected':''}">${v}초</button>`).join('')}</div><div class="tool-actions"><button class="tool-primary" id="shuttleToggle">${s.shuttle.on?'일시정지':'시작'}</button><button class="tool-secondary" id="shuttleReset">처음부터</button></div></div><p class="tool-disclaimer">사범님 신호와 안전한 이동 공간을 먼저 확인하고 시작하세요.</p>`;wireShuttle();break;
case'combo':el.innerHTML=`<div class="tool-heading"><div><small>KICK COMBO</small><h2>발차기 콤보 따라 하기</h2><p>무리하지 않고 사범님 시범을 보고 천천히 따라 해요.</p></div></div><div class="combo-screen"><div class="combo-sequence">${s.combo.length?s.combo.map((x,i)=>`<span class="combo-step ${i<s.comboAt?'complete':''} ${i===s.comboAt?'current':''}"><small>${i+1}</small><b>${x}</b></span>`).join('<i>→</i>'):'콤보를 뽑아 시작해요!'}</div><div class="tool-actions"><button class="tool-primary" id="comboDraw">새 콤보 뽑기</button>${s.combo.length?`<button class="tool-secondary" id="comboNext">${s.comboAt>=s.combo.length?'다시 하기':'다음 동작'}</button>`:''}</div></div>`;$('#comboDraw').onclick=()=>{const moves=['앞차기','돌려차기','옆차기','내려차기','뒤차기'];s.combo=Array.from({length:3},()=>moves[Math.floor(Math.random()*moves.length)]);s.comboAt=0;renderClassTools();sayGame?.(`준비. ${s.combo.join(', ')}`);playGameSound?.('draw')};$('#comboNext')?.addEventListener('click',()=>{if(s.comboAt>=s.combo.length)s.comboAt=0;else s.comboAt++;renderClassTools();if(s.comboAt===s.combo.length){sayGame?.('콤보 완료! 잘했어요.');playGameSound?.('choose')}else sayGame?.(s.combo[s.comboAt])});break;
case'balance':el.innerHTML=`<div class="tool-heading"><div><small>BALANCE CHALLENGE</small><h2>나만의 균형 챌린지</h2><p>안전한 바닥에서 한 발로 서서 자세를 유지해요.</p></div><b class="tool-score">최고 ${s.balance.best.toFixed(1)}초</b></div><div class="balance-screen"><div class="balance-clock" id="balanceClock">0.0</div><span>초</span><div class="balance-meter"><i id="balanceMeter"></i></div><div class="tool-actions"><button class="tool-primary" id="balanceToggle">${s.balance.on?'멈추기':'도전 시작'}</button><button class="tool-secondary" id="balanceReset">기록 초기화</button></div></div><p class="tool-disclaimer">휘청이거나 불편하면 즉시 두 발로 서서 멈추세요. 친구와 부딪치지 않는 간격을 둡니다.</p>`;wireBalance();break;
case'noise':el.innerHTML=`<div class="tool-heading"><div><small>CLASSROOM SOUND</small><h2>수업 소리 신호등</h2><p>마이크로 주변 소리의 상대적인 크기만 표시합니다.</p></div></div><div class="noise-screen"><span id="noiseEmoji">🔇</span><strong id="noiseLevel">대기 중</strong><div class="noise-meter"><i id="noiseBar"></i></div><p id="noiseHint">버튼을 눌렀을 때만 마이크 권한을 요청합니다.</p><button class="tool-primary" id="noiseToggle">마이크 켜기</button></div><p class="tool-disclaimer">실제 데시벨 측정이 아니며 기기·거리·주변 환경에 따라 달라집니다. 음성은 녹음·저장·전송하지 않고, 다른 도구로 이동하면 마이크를 끕니다.</p>`;$('#noiseToggle').onclick=async()=>{if(s.noise.stream){stopNoiseMeter();$('#noiseToggle').textContent='마이크 켜기';$('#noiseLevel').textContent='측정 종료';$('#noiseEmoji').textContent='🔇';return}try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});s.noise.stream=stream;s.noise.ctx=new AudioContext();const src=s.noise.ctx.createMediaStreamSource(stream),an=s.noise.ctx.createAnalyser();an.fftSize=512;src.connect(an);const data=new Uint8Array(an.fftSize);$('#noiseToggle').textContent='측정 멈추기';const tick=()=>{if(!s.noise.stream)return;an.getByteTimeDomainData(data);let sum=0;for(const v of data){const d=(v-128)/128;sum+=d*d}const level=Math.min(100,Math.round(Math.sqrt(sum/data.length)*430)),bar=$('#noiseBar'),label=$('#noiseLevel'),emoji=$('#noiseEmoji'),hint=$('#noiseHint');if(bar)bar.style.width=`${level}%`;if(label)label.textContent=level<20?'조용해요':level<52?'보통이에요':'신호가 커요';if(emoji)emoji.textContent=level<20?'🤫':level<52?'🙂':'🔔';if(hint)hint.textContent=level<52?'좋아요, 이 정도 목소리로 수업해요.':'목소리를 한 단계 낮춰볼까요?';s.noise.raf=requestAnimationFrame(tick)};tick()}catch{toast('마이크를 켤 수 없어요. 브라우저 권한과 HTTPS 연결을 확인해 주세요.')}};break;
case'safety':el.innerHTML=`<div class="tool-heading"><div><small>SAFE SPARRING</small><h2>겨루기 안전 약속 퀴즈</h2><p>경기 전에 규칙을 함께 확인해요.</p></div></div><div class="quiz-card"><div class="quiz-question" id="safeQuestion">시작 버튼을 눌러 안전 퀴즈를 해봐요.</div><div class="quiz-options" id="safeOptions"></div><div id="safeResult" class="quiz-result"></div><button class="tool-primary" id="safeNext">문제 뽑기</button></div>`;$('#safeNext').onclick=()=>{const q=sparQuiz[Math.floor(Math.random()*sparQuiz.length)];$('#safeQuestion').textContent=q[0];$('#safeResult').textContent='';$('#safeOptions').innerHTML=q[1].map((o,i)=>`<button class="quiz-option" data-safe="${i}" data-right="${i===q[2]}">${o}</button>`).join('');document.querySelectorAll('[data-safe]').forEach(b=>b.onclick=()=>{const ok=b.dataset.right==='true';b.classList.add(ok?'right':'wrong');$('#safeResult').textContent=ok?'맞아요! 안전하게 함께 연습해요.':'다시 생각해봐요. 안전이 먼저예요.';if(ok)playGameSound?.('choose')})};break}}
function stopShuttle(quiet=false){
  const s=classTools.shuttle;if(s.on&&s.deadline){s.remainingMs=Math.max(0,s.deadline-Date.now());s.left=Math.ceil(s.remainingMs/1000)}
  cancelClockPreparation(s);
  clearInterval(s.handle);s.handle=null;s.on=false;s.deadline=0;
  paintClockButton($('#shuttleToggle'),s,s.hasStarted?'계속하기':'시작');
  if(!quiet)window.clockAudio?.stop();
}
function stopBalance(completed=false,quiet=false){
  const b=classTools.balance,active=b.on;
  if(active)b.elapsed=Math.max(0,(performance.now()-b.start)/1000);
  cancelClockPreparation(b);
  clearInterval(b.timer);b.timer=null;b.on=false;if(completed&&active)b.completed=true;
  if(b.elapsed>b.best){b.best=b.elapsed;localStorage.setItem('dojo-balance-best',String(b.best))}
  paintClockButton($('#balanceToggle'),b,b.hasStarted&&!b.completed?'계속 측정':'도전 시작','멈추기');
  if(!quiet){if(completed&&active)window.clockAudio?.end('균형 측정 완료!');else window.clockAudio?.stop()}
}
window.cleanupClassClocks=()=>{
  if((classTools.shuttle.on||classTools.shuttle.preparing)&&(state.view!=='toolbox'||classTools.tab!=='shuttle'||!classTools.shuttle.node?.isConnected||$('#shuttleClock')!==classTools.shuttle.node))stopShuttle();
  if((classTools.balance.on||classTools.balance.preparing)&&(state.view!=='toolbox'||classTools.tab!=='balance'||!classTools.balance.node?.isConnected||$('#balanceClock')!==classTools.balance.node||!$('#balanceMeter')))stopBalance();
};
function wireShuttle(){
  const s=classTools.shuttle,clock=$('#shuttleClock'),count=$('#shuttleCount'),button=$('#shuttleToggle');
  if(s.on||s.preparing)stopShuttle();s.node=clock;
  const paint=()=>paintClockButton(button,s,s.hasStarted?'계속하기':'시작');paint();
  document.querySelectorAll('[data-shuttle-period]').forEach(b=>b.onclick=()=>{stopShuttle();s.hasStarted=false;s.period=+b.dataset.shuttlePeriod;s.left=s.period;renderClassTools()});
  button.onclick=()=>{
    if(s.on||s.preparing){stopShuttle();renderClassTools();return}
    if(s.left<=0){s.left=s.period;s.hasStarted=false}
    beginClockMeasurement(s,s.left,{
      isCurrent:()=>state.view==='toolbox'&&classTools.tab==='shuttle'&&clock.isConnected&&$('#shuttleClock')===clock&&$('#shuttleCount')===count&&$('#shuttleToggle')===button,
      paint,onStart:()=>{
        clearInterval(s.handle);s.on=true;s.deadline=Date.now()+(s.remainingMs??s.left*1000);
        s.handle=setInterval(()=>{
          if(state.view!=='toolbox'||classTools.tab!=='shuttle'||!clock.isConnected||$('#shuttleClock')!==clock||$('#shuttleCount')!==count){stopShuttle();return}
          const left=Math.max(0,Math.ceil((s.deadline-Date.now())/1000));if(left===s.left)return;
          s.left=left;window.clockAudio?.tick(left);
          if(left<=0){s.count++;s.left=s.period;s.deadline=Date.now()+s.period*1000;window.clockAudio?.cycle(s.period)}
          clock.textContent=fmt(s.left);count.textContent=String(s.count);
        },100);
      }
    });
  };
  $('#shuttleReset').onclick=()=>{stopShuttle();s.hasStarted=false;s.count=0;s.left=s.period;renderClassTools()};
}
function wireBalance(){
  const b=classTools.balance,clock=$('#balanceClock'),meter=$('#balanceMeter'),button=$('#balanceToggle');
  if(b.on||b.preparing)stopBalance();b.node=clock;
  const paint=()=>{clock.textContent=b.elapsed.toFixed(1);meter.style.width=`${Math.min(b.elapsed/30*100,100)}%`;paintClockButton(button,b,b.hasStarted&&!b.completed?'계속 측정':'도전 시작','멈추기')};paint();
  button.onclick=()=>{
    if(b.on||b.preparing){stopBalance(b.on);renderClassTools();return}
    if(b.completed){b.elapsed=0;b.completed=false;b.hasStarted=false}
    beginClockMeasurement(b,null,{
      isCurrent:()=>state.view==='toolbox'&&classTools.tab==='balance'&&clock.isConnected&&$('#balanceClock')===clock&&$('#balanceMeter')===meter&&$('#balanceToggle')===button,
      paint,onStart:()=>{
        clearInterval(b.timer);b.on=true;b.start=performance.now()-b.elapsed*1000;
        b.timer=setInterval(()=>{
          if(state.view!=='toolbox'||classTools.tab!=='balance'||!clock.isConnected||$('#balanceClock')!==clock||$('#balanceMeter')!==meter){stopBalance();return}
          b.elapsed=Math.max(0,(performance.now()-b.start)/1000);clock.textContent=b.elapsed.toFixed(1);meter.style.width=`${Math.min(b.elapsed/30*100,100)}%`;
        },100);
      }
    });
  };
  $('#balanceReset').onclick=()=>{stopBalance();b.hasStarted=false;b.elapsed=0;b.completed=false;b.best=0;localStorage.removeItem('dojo-balance-best');renderClassTools()};
}
function stopNoiseMeter(){cancelAnimationFrame(classTools.noise.raf);classTools.noise.stream?.getTracks().forEach(t=>t.stop());classTools.noise.stream=null;classTools.noise.ctx?.close();classTools.noise.ctx=null;classTools.noise.raf=0}
window.addEventListener('beforeunload',()=>{stopShuttle();stopBalance();stopNoiseMeter()});
function stopClassToolSessions(){stopShuttle();stopBalance();stopNoiseMeter()}
