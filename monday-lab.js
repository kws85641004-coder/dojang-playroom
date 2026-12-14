/* Monday measurement console. Each instrument owns and cleans up its timing. */
(() => {
  'use strict';
  let activeClose=null;
  const tools=[
    ['interval','인터벌','인터벌 · 서킷 · 운동별 시간 설정'],
    ['shuttle','셔틀런','단계별 가속 · 왕복 카운트'],
    ['exercise','운동 룰렛','달리기 · 근력 · 유연성 뽑기'],
    ['games','왕중왕전','팀 줄넘기 · 라운드 · 최종 순위']
  ];
  const strengthDefaults=[
    '스쿼트 5회','벽 밀기 5회','뒤꿈치 들기 10회','무릎 올리기 10회',
    '팔 펴기 10회','벽 팔굽 5회','의자 일어나기 5회','다리 옆 들기 5회'
  ];
  const flexibilityDefaults=[
    '종아리 좌우 10초','어깨 돌리기 10회','옆구리 좌우 10초','발목 좌우 10회',
    '허벅지 뒤 10초','손목 풀기 10회','나비 자세 10초','목 옆 좌우 5초'
  ];
  function legacyStrengthDefaults(){
    try{
      const saved=JSON.parse(window.localStorage.getItem('dojang-monday-strength-dice-v1')||'null');
      if(saved?.version===1&&Array.isArray(saved.items)&&saved.items.length===12&&saved.items.every(v=>typeof v==='string'&&v.trim()))return saved.items.slice();
    }catch(_){}
    return strengthDefaults;
  }
  function mountExerciseRoulette(slot){
    const choices=[
      ['running','달리기 룰렛','유산소 운동'],
      ['strength','근력 룰렛','근력 운동과 횟수'],
      ['flexibility','유연성 룰렛','늘리기와 준비 운동']
    ];
    const settings={
      running:{title:'달리기 룰렛',storageKey:'dojang-monday-wheel-v1',kicker:'CARDIO · RUNNING',helpText:'운동 이름과 시간·횟수를 자유롭게 수정해요. 주변 공간을 확인하고 편안한 속도로 시작해요.'},
      strength:{title:'근력 룰렛',storageKey:'dojang-monday-strength-wheel-v1',defaults:legacyStrengthDefaults(),kicker:'STRENGTH · ROULETTE',helpText:'운동 이름과 횟수를 목록에서 바꿔요. 편안한 범위에서 실시하고 아프면 멈춰요.'},
      flexibility:{title:'유연성 룰렛',storageKey:'dojang-monday-flexibility-wheel-v1',defaults:flexibilityDefaults,kicker:'FLEXIBILITY · ROULETTE',helpText:'늘릴 부위와 시간·횟수를 함께 수정해요. 반동 없이 천천히 움직이고 통증이 있으면 멈춰요.'}
    };
    slot.innerHTML=`<nav class="ml-wheel-picker" aria-label="운동 룰렛 종류">${choices.map(([id,title,sub])=>`<button type="button" data-wheel-kind="${id}" aria-pressed="false"><b>${title}</b><small>${sub}</small></button>`).join('')}</nav><div class="ml-wheel-content"></div>`;
    const picker=slot.querySelector('.ml-wheel-picker'),content=slot.querySelector('.ml-wheel-content'),buttons=Array.from(slot.querySelectorAll('[data-wheel-kind]'));
    let active=null,disposed=false;
    function show(kind){
      if(disposed)return;
      if(picker&&picker.parentNode)picker.remove();
      active?.();active=null;
      buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.wheelKind===kind)));
      active=window.MondayWheel.mount(content,settings[kind]);
      const mwLayout=content.querySelector('.mw-layout'),mwControls=content.querySelector('.mw-controls');
      if(mwLayout&&mwControls&&picker)mwLayout.insertBefore(picker,mwControls);
      else if(picker&&!picker.parentNode)slot.prepend(picker);
    }
    buttons.forEach(button=>button.addEventListener('click',()=>show(button.dataset.wheelKind)));
    show('running');
    return ()=>{if(disposed)return;disposed=true;active?.();active=null;slot.replaceChildren()};
  }
  function close(){const fn=activeClose;activeClose=null;fn?.();}
  function mount(host,options={}){
    if(!host||typeof host.querySelector!=='function')throw new TypeError('월요일 수업을 표시할 영역이 필요해요.');
    if(typeof options==='string')options={initialTab:options};
    options=options||{};
    close();let disposed=false,tab=null,cleanup=null;
    host.classList.add('ml-lab');
    // 요일 허브의 subbar가 탭 역할을 할 때는 내부 탭 줄을 그리지 않는다.
    host.innerHTML=`${options.hideNav?'':`<nav class="ml-nav ml-tools" role="group" aria-label="월요일 운동 측정 도구">${tools.map(([id,title,sub])=>`<button type="button" data-ml-tab="${id}" aria-pressed="false" title="${sub}"><b>${title}</b></button>`).join('')}</nav>`}<div class="ml-content" id="mondayLabContent"></div>`;
    const slot=host.querySelector('.ml-content');
    function clear(){const stop=cleanup;cleanup=null;stop?.();slot.replaceChildren();}
    function show(next){
      if(disposed||tab===next)return;
      clear();tab=next;
      host.querySelectorAll('[data-ml-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mlTab===tab)));
      let api;
      if(tab==='games')api=window.MondayGames.mount(slot,{...(options.games||{}),mode:'rope'});
      else if(tab==='shuttle')api=window.MondayShuttle.mount(slot);
      else if(tab==='exercise')api=mountExerciseRoulette(slot);
      else api=window.MondayInterval.mount(slot);
      cleanup=typeof api==='function'?api:()=>api?.close();
    }
    host.querySelectorAll('[data-ml-tab]').forEach(b=>b.onclick=()=>show(b.dataset.mlTab));
    const dispose=()=>{if(disposed)return;disposed=true;clear();host.replaceChildren();host.classList.remove('ml-lab');if(activeClose===dispose)activeClose=null;};
    activeClose=dispose;dispose.show=show;show(tools.some(([id])=>id===options.initialTab)?options.initialTab:'interval');return dispose;
  }
  window.MondayLab=Object.freeze({mount,close});
})();
