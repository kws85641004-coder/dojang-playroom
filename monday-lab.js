/* Monday measurement console. Each instrument owns and cleans up its timing. */
(() => {
  'use strict';
  let activeClose=null;
  const tools=[
    ['interval','인터벌','운동 · 휴식 시간 설정'],
    ['tabata','타바타','20초 · 10초 · 직접 수정'],
    ['shuttle','셔틀런','단계별 가속 · 왕복 카운트'],
    ['wheel','달리기 룰렛','달리기 운동 무작위 뽑기'],
    ['dice','근력운동 주사위','1·2개 선택 · 운동 뽑기'],
    ['records','줄넘기 기록실','이름별 기록 · 순위']
  ];
  function close(){const fn=activeClose;activeClose=null;fn?.();}
  function mount(host){
    close();let disposed=false,tab=null,cleanup=null;
    host.innerHTML=`<nav class="ml-nav ml-tools" role="group" aria-label="월요일 운동 측정 도구">${tools.map(([id,title,sub],i)=>`<button type="button" data-ml-tab="${id}" aria-pressed="false"><span class="ml-tool-no">0${i+1}</span><b>${title}</b><small>${sub}</small></button>`).join('')}</nav><div class="ml-content" id="mondayLabContent"></div>`;
    const slot=host.querySelector('.ml-content');
    function clear(){const stop=cleanup;cleanup=null;stop?.();slot.replaceChildren();}
    function show(next){
      if(disposed||tab===next)return;
      clear();tab=next;
      host.querySelectorAll('[data-ml-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mlTab===tab)));
      let api;
      if(tab==='records')api=window.MondayRecords.mount(slot);
      else if(tab==='shuttle')api=window.MondayShuttle.mount(slot);
      else if(tab==='wheel')api=window.MondayWheel.mount(slot);
      else if(tab==='dice')api=window.MondayDice.mount(slot);
      else api=window.MondayInterval.mount(slot,{mode:tab});
      cleanup=typeof api==='function'?api:()=>api?.close();
    }
    host.querySelectorAll('[data-ml-tab]').forEach(b=>b.onclick=()=>show(b.dataset.mlTab));
    const dispose=()=>{if(disposed)return;disposed=true;clear();host.replaceChildren();if(activeClose===dispose)activeClose=null;};
    activeClose=dispose;show('interval');return dispose;
  }
  window.MondayLab=Object.freeze({mount,close});
})();
