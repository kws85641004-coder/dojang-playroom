/* Standalone Monday mini-games. Each mount owns its DOM, events, and timers. */
(() => {
  'use strict';
  let activeClose = null;
  const activities = [
    ['bracket', '왕중왕전', '토너먼트 대진'],
    ['signal', '반응 신호', '순발력 도전'],
    ['bomb', '폭탄 게임', '차례차례 전달'],
    ['fate', '운명의 판', '오늘의 동작 뽑기']
  ];
  const safeDefaults = ['멋진 기합 외치기', '기본 준비 자세 만들기', '친구에게 엄지 척 칭찬하기', '앞차기 천천히 3회', '균형 잡고 한 발 서기', '도장에 씩씩하게 인사하기', '옆차기 자세 따라 하기', '오늘 가장 잘한 점 말하기'];
  const sound = name => { try { window.playGameSound?.(name); } catch (_) {} };
  const shuffled = list => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function mount(host) {
    close();
    let disposed = false, activity = '', timer = null, startedAt = 0, matchups = [], round = [], champion = '', turn = 0, bombRunning = false, bombDuration = 0, playerDraft = '', bombDraft = '', fateDraft = null, fateItems = safeDefaults.slice(), drawing = false;
    const root = document.createElement('section'); root.className = 'mg-root'; root.setAttribute('aria-label', '월요일 미니게임');
    const nav = document.createElement('nav'); nav.className = 'mg-nav'; nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', '게임 선택');
    const panel = document.createElement('div'); panel.className = 'mg-panel';
    root.append(nav, panel); host.replaceChildren(root);
    activities.forEach(([id, title, sub]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'mg-tab'; b.dataset.activity = id; b.setAttribute('aria-pressed', 'false'); const strong = document.createElement('b'); strong.textContent = title; const small = document.createElement('small'); small.textContent = sub; b.append(strong, small); nav.append(b); });
    const listen = (node, event, fn) => node.addEventListener(event, fn);
    function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
    function btn(label, action, cls='mg-button') { const b=el('button',cls,label); b.type='button'; b.dataset.action=action; return b; }
    function heading(title, note) { const h=el('header','mg-heading'); h.append(el('div','mg-kicker','MONDAY · PLAY'),el('h2','',title),el('p','',note)); return h; }
    function stopTimer(){ if(timer!==null){clearInterval(timer);timer=null;} }
    function render() {
      if (disposed) return;
      playerDraft = panel.querySelector('[data-field="players"]')?.value ?? playerDraft;
      bombDraft = panel.querySelector('[data-field="bomb-players"]')?.value ?? bombDraft;
      fateDraft = panel.querySelector('[data-field="fate-items"]')?.value ?? fateDraft;
      panel.replaceChildren();
      nav.querySelectorAll('[data-activity]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.activity===activity)));
      if (!activity) { panel.append(heading('월요일 미니게임','하고 싶은 활동을 골라 오늘의 수련을 시작해요.')); return; }
      if(activity==='bracket') renderBracket(); else if(activity==='signal') renderSignal(); else if(activity==='bomb') renderBomb(); else renderFate();
    }
    function renderBracket(){
      panel.append(heading('왕중왕전','참가자 이름을 한 줄에 하나씩 적고 대진을 시작해요.'));
      const form=el('div','mg-form');const label=el('label','','참가자 목록');const input=el('textarea','mg-input');input.dataset.field='players';input.rows=4;input.value=playerDraft;input.placeholder='예:\n하늘\n보람\n도윤';input.setAttribute('aria-label','참가자 이름을 줄바꿈으로 입력');label.append(input);form.append(label,btn('대진 섞기','make-bracket'));panel.append(form);
      if(matchups.length){const grid=el('div','mg-cards');matchups.forEach((m,i)=>{const card=el('article','mg-card');card.append(el('span','mg-card-label',`대결 ${i+1}`),el('h3','',m.winner?`승자 · ${m.winner}`:`${m.a}  VS  ${m.b}`));if(!m.winner){const choices=el('div','mg-actions');[m.a,m.b].forEach(name=>{const b=btn(`${name} 승리`,'winner');b.dataset.index=i;b.dataset.name=name;choices.append(b);});card.append(choices);}grid.append(card);});panel.append(grid);}
      if(champion){const win=el('div','mg-champion');win.setAttribute('role','status');win.append(el('span','mg-crown','♛'),el('b','',`${champion} 왕중왕!`));panel.append(win);}
    }
    function advanceWinner(index,name){
      const match=matchups[index];if(!match||match.winner)return;match.winner=name;
      if(matchups.every(item=>item.winner)){
        const winners=matchups.map(item=>item.winner);
        if(winners.length===1){champion=winners[0];matchups=[];}
        else{
          const entrants=winners.slice();if(entrants.length%2)entrants.push(null);matchups=[];
          for(let i=0;i<entrants.length;i+=2){const first=entrants[i],second=entrants[i+1];matchups.push({a:first,b:second||'부전승',winner:second?'':first});}
          if(matchups.length===1&&matchups[0].winner){champion=matchups[0].winner;matchups=[];}
        }
      }
      sound('choose');render();
    }
    function renderSignal(){ panel.append(heading('반응 신호','시작을 누르고 기다리세요. 신호가 뜨면 바로 버튼을 눌러요.')); const box=el('div','mg-signal-box'); box.setAttribute('aria-live','assertive'); box.textContent=signalState==='ready'?'준비됐나요?':signalState==='wait'?'초록 신호가 나오면 눌러요!':signalState==='go'?'지금 눌러요!':signalState==='early'?'앗, 너무 빨랐어요. 다시 도전해요!':signalState==='result'?`${signalMs} ms`:'시작을 눌러 도전해요'; panel.append(box); const action=signalState==='wait'||signalState==='go'?btn('반응 버튼','react','mg-button mg-big'):btn(signalState==='early'||signalState==='result'?'다시 도전':'시작','signal-start','mg-button mg-big'); panel.append(action); }
    let signalState='idle', signalMs=0;
    function startSignal(){stopTimer();signalState='wait';render();timer=setTimeout(()=>{timer=null;if(disposed)return;signalState='go';startedAt=performance.now();sound('draw');render();},1500+Math.random()*3500);}
    function reactSignal(){ if(signalState==='wait'){stopTimer();signalState='early';sound('buzzer');}else if(signalState==='go'){signalMs=Math.max(0,Math.round(performance.now()-startedAt));signalState='result';sound('choose');}render(); }
    function renderBomb(){ panel.append(heading('폭탄 게임','이름을 적고 시작해요. 음악이 멈추면 폭탄을 가진 친구가 나와요!')); const form=el('div','mg-form');const label=el('label','','참가자 목록');const input=el('textarea','mg-input');input.dataset.field='bomb-players';input.rows=3;input.value=bombDraft;input.placeholder='예:\n지우\n민준\n서연';input.setAttribute('aria-label','폭탄 게임 참가자 이름을 줄바꿈으로 입력');label.append(input);form.append(label);panel.append(form); const row=el('div','mg-actions');row.append(btn('시작','bomb-start'),btn('정지','bomb-stop','mg-button mg-secondary'),btn('다시하기','bomb-reset','mg-button mg-secondary'));panel.append(row); const progress=el('div','mg-bomb-meter');progress.setAttribute('aria-hidden','true');const fill=el('span','mg-bomb-fill');if(bombRunning&&bombDuration)fill.style.width=`${Math.min(100,((Date.now()-startedAt)/bombDuration)*100)}%`;progress.append(fill);panel.append(progress);const status=el('div','mg-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.textContent=bombResult|| (bombRunning?`현재 차례: ${bombNames[turn%Math.max(1,bombNames.length)]||'친구'}`:'준비되면 시작을 눌러요.');panel.append(status);const pass=btn('다음 친구에게 전달','bomb-pass','mg-button mg-big');pass.disabled=!bombRunning;panel.append(pass); }
    let bombNames=[],bombResult='';
    function startBomb(){
      const ta=panel.querySelector('[data-field="bomb-players"]');
      const names=(ta?.value||'').split(/\n/).map(x=>x.trim()).filter(Boolean);
      if(names.length<2){bombResult='두 명 이상의 이름을 입력해 주세요.';render();return;}
      bombDraft=names.join('\n');bombNames=names;turn=Math.floor(Math.random()*names.length);bombResult='';bombRunning=true;startedAt=Date.now();bombDuration=8000+Math.random()*27000;stopTimer();
      timer=setInterval(()=>{
        if(disposed||!bombRunning)return;
        const fill=panel.querySelector('.mg-bomb-fill');
        if(fill)fill.style.width=`${Math.min(100,((Date.now()-startedAt)/bombDuration)*100)}%`;
        if(Date.now()-startedAt>=bombDuration){stopTimer();bombRunning=false;bombResult=`💥 폭탄이 터졌어요! ${bombNames[turn%bombNames.length]} 친구가 가지고 있었어요.`;sound('buzzer');render();}
      },100);
      sound('tap');render();
    }
    function passBomb(){if(!bombRunning)return;turn++;const fill=panel.querySelector('.mg-bomb-fill');if(fill){fill.style.width=`${Math.min(92,12+((Date.now()-startedAt)%11000)/11000*70)}%`;}bombResult='';sound('tap');render();}
    function renderFate(){panel.append(heading('운명의 판','목록을 직접 바꾸고 섞어서 오늘의 동작을 뽑아요.'));const label=el('label','','동작·칭찬 목록');const textarea=el('textarea','mg-input');textarea.dataset.field='fate-items';textarea.rows=6;textarea.setAttribute('aria-label','운명의 판 항목을 줄바꿈으로 편집');textarea.value=fateDraft ?? fateItems.join('\n');label.append(textarea);panel.append(label);panel.append(el('p','mg-hint','초기 목록은 안전하고 수업에 알맞은 동작과 칭찬으로 구성돼요.'));panel.append(btn(drawing?'섞는 중…':'섞고 뽑기','draw','mg-button mg-big'));const result=el('div','mg-fate-result');result.setAttribute('aria-live','polite');result.textContent=fateResult||'오늘의 행운을 기다리는 중';panel.append(result); }
    let fateResult='';
    function drawFate(){const values=(panel.querySelector('[data-field="fate-items"]')?.value||'').split(/\n/).map(x=>x.trim()).filter(Boolean);if(!values.length){fateResult='항목을 한 개 이상 입력해 주세요.';render();return;}fateItems=values;fateDraft=values.join('\n');drawing=true;render();sound('draw');timer=setTimeout(()=>{timer=null;if(disposed)return;fateResult=shuffled(fateItems)[0];drawing=false;sound('choose');render();},650);}
    function handleClick(event){const target=event.target.closest('button');if(!target||!root.contains(target)||disposed)return;if(target.dataset.activity){stopTimer();if(bombRunning){bombRunning=false;bombResult='화면을 옮겨 게임을 멈췄어요. 다시 시작해요.';}if(signalState==='wait'||signalState==='go'){signalState='idle';signalMs=0;}drawing=false;activity=target.dataset.activity;render();return;}const act=target.dataset.action;if(!act)return;if(act==='make-bracket'){const names=(panel.querySelector('[data-field="players"]')?.value||'').split(/\n/).map(x=>x.trim()).filter(Boolean);champion='';round=[];if(names.length<2){matchups=[];render();panel.prepend(el('p','mg-warning','두 명 이상의 참가자를 입력해 주세요.'));return;}const list=shuffled(names);if(list.length%2)list.push('부전승');matchups=[];for(let i=0;i<list.length;i+=2)matchups.push({a:list[i],b:list[i+1]==='부전승'?'부전승':list[i+1],winner:list[i+1]==='부전승'?list[i]:''});sound('draw');render();}else if(act==='winner')advanceWinner(Number(target.dataset.index),target.dataset.name);else if(act==='signal-start')startSignal();else if(act==='react')reactSignal();else if(act==='bomb-start')startBomb();else if(act==='bomb-stop'){stopTimer();bombRunning=false;bombResult='게임을 멈췄어요. 다시하기를 누르면 초기화돼요.';render();}else if(act==='bomb-reset'){stopTimer();bombRunning=false;bombNames=[];turn=0;bombResult='준비되면 시작을 눌러요.';render();}else if(act==='bomb-pass')passBomb();else if(act==='draw')drawFate();}
    listen(root,'click',handleClick);
    function dispose(){if(disposed)return;disposed=true;stopTimer();root.removeEventListener('click',handleClick);root.remove();if(activeClose===dispose)activeClose=null;}
    activeClose=dispose;render();return dispose;
  }
  function close(){const fn=activeClose;activeClose=null;fn?.();}
  window.MondayGames=Object.freeze({mount,close});
})();
