/* Friday Ability PICK. Repainting the pack never replaces the match clock or scoreboard. */
(() => {
  'use strict';
  const snapshots = new Map();
  const kinds = {guard: '수호', tactic: '작전', magic: '마법'};
  const escape = s => String(s).replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
  const pad = n => String(n).padStart(2,'0');

  function mount(host, mode) {
    const deck = window.DodgeDeck, faces = window.DodgeCardFace;
    let pool, weights, fallback = false;
    try { ({cards:pool,weights} = deck.settings(mode)); }
    catch (error) {
      if (!String(error?.code).startsWith('DODGE_STORAGE_')) throw error;
      pool = deck.defaults(mode); weights = deck.defaultWeights(); fallback = true;
    }
    const recoveryNote = '저장된 카드를 읽지 못해 기본 30종과 기본 비율로 진행해요. 기존 자료는 바뀌지 않았어요. 복원하려면 사범님 편집에서 ‘기본 30개로 복원’을 선택하세요.';
    const previous = snapshots.get(mode) || {ids:[], chosen:null};
    let hand = previous.ids.map(id => pool.find(c => id === c.id)).filter(Boolean);
    let chosen = hand.some(c => c.id === previous.chosen) ? previous.chosen : null;
    if (hand.length !== 3) { hand=[]; chosen=null; }
    let opening=false, editing=false, disposed=false, readyTimer=null, unedit=null;
    let tv=null, anchor=null;
    const label = mode === 'team' ? '팀전' : '개인전';
    const modeButtons = () => document.querySelectorAll('[data-dmode]');
    function snapshot() { snapshots.set(mode,{ids:hand.map(c=>c.id),chosen}); }
    function clearReveal() { clearTimeout(readyTimer); readyTimer=null; opening=false; }
    function stopEditor() { unedit?.(); unedit=null; editing=false; modeButtons().forEach(b=>b.disabled=false); }

    function catalogue() {
      return `<details class="dp-catalog"><summary><span>능력 도감 <b>${pool.length}종</b></span><small>목록 보기</small></summary><div class="dp-index">${pool.map((c,i) =>
        `<article class="dp-index-item dp-rank-${c.rarity}"><i>${pad(i+1)}</i><div><small>${faces.rankName(c.rarity)} · ${kinds[c.family]}</small><strong>${escape(c.name)}</strong><p>${escape(c.description)}</p></div></article>`
      ).join('')}</div></details>`;
    }
    function paint(animate=false) {
      if (disposed) return;
      const picked = hand.find(c=>c.id===chosen), empty = !hand.length;
      const header = empty ? '능력 PICK' : picked ? '능력 선택 완료!' : '어떤 능력을 쓸까요?';
      const hint = empty ? `능력 ${pool.length}종 중 세 장을 열고, 이번 판에 쓸 한 장을 골라요.` : picked ? '사범님 신호에 한 번 사용해요. 다음 친구는 새 팩을 열어요.' : '등급과 효과를 읽고 마음에 드는 한 장을 눌러요.';
      host.innerHTML = `<section class="dp-lab" aria-label="${label} 능력 카드팩"><div class="dp-banner${empty?'':' dp-banner-short'}">
        <div class="dp-banner-copy"><span class="dp-eyeline"><i></i> ABILITY PICK <em>/</em> ${label}</span><h2>${header}</h2><p>${hint}</p>
        <button type="button" class="dp-open" id="drawThree" ${opening?'disabled':''}><span aria-hidden="true">✦</span> ${empty?'카드팩 열기':picked?'다음 카드팩 열기':'다시 뽑기'}</button></div>${empty?faces.legend():''}</div>
        ${fallback?`<p class="dp-safe" role="status">${recoveryNote}</p>`:''}
        <div class="dp-hand" ${empty?'hidden':''} aria-label="뽑힌 세 가지 능력" aria-busy="${opening}">${hand.map((c,i)=>faces.card(c,i,{chosen,opening,animate,number:pad(pool.findIndex(item=>item.id===c.id)+1)})).join('')}</div>
        <div class="dp-res" role="status" aria-live="polite" aria-atomic="true">${picked?`<div class="dp-equipped dp-rank-${picked.rarity}"><span aria-hidden="true">★</span><div><small>이번 판 내 능력 · ${faces.rankName(picked.rarity)}</small><b>${escape(picked.name)}</b><p>${escape(picked.description)}</p></div></div>`:''}</div>
        ${tv?'':`<div class="dp-manage"><button type="button" id="editDodge" ${opening?'disabled':''}>사범님 편집</button><button type="button" id="dodgeTvOpen" ${opening?'disabled':''}>TV 카드 보기</button>${catalogue()}</div>`}</section>`;
      host.querySelector('#drawThree').onclick = deal;
      const editButton=host.querySelector('#editDodge'); if (editButton) editButton.onclick=openEditor;
      const tvButton=host.querySelector('#dodgeTvOpen'); if (tvButton) tvButton.onclick=openTV;
      host.querySelectorAll('[data-pack-choice]').forEach(b=>b.onclick=()=>pick(+b.dataset.packChoice));
    }
    function deal() {
      if (opening||editing||disposed) return;
      let candidates;
      try { candidates = deck.draw(pool,weights); }
      catch (error) { toast(error.message || '뽑을 수 있는 능력이 세 장 이상인지 확인해 주세요.'); return; }
      hand=candidates; chosen=null; opening=true; snapshot();
      const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
      paint(!reduced);
      const complete=()=>{
        if (disposed||!host.isConnected) return;
        opening=false; readyTimer=null; const node=host.querySelector('.dp-hand'); if(!node) return;
        node.setAttribute('aria-busy','false');
        host.querySelectorAll('[data-pack-choice],#editDodge,#drawThree,#dodgeTvOpen').forEach(b=>b.disabled=false);
        host.querySelector('.dp-res').textContent='카드 세 장을 열었어요. 한 장을 고르세요.';
        if (!document.activeElement||document.activeElement===document.body||document.activeElement===host.querySelector('#drawThree')) node.querySelector('button')?.focus({preventScroll:true});
      };
      if (reduced) complete(); else readyTimer=setTimeout(complete,780);
    }
    function pick(i) {
      if (opening||editing||disposed||chosen||!hand[i]) return;
      chosen=hand[i].id; snapshot(); paint(); host.querySelector('#drawThree').focus({preventScroll:true});
    }
    function openEditor() {
      if(opening||editing||disposed||tv) return;
      editing=true; modeButtons().forEach(b=>b.disabled=true);
      host.innerHTML=(fallback?`<p class="dp-safe" role="status">${recoveryNote}</p>`:'')+'<div class="dp-editor-slot"></div>';
      const finish=(saved,nextWeights)=>{
        stopEditor();
        if (saved) { pool=saved; weights={...nextWeights}; fallback=false; hand=[]; chosen=null; snapshot(); }
        paint(); host.querySelector('#editDodge')?.focus({preventScroll:true});
      };
      unedit=window.DodgeEditor.mount(host.querySelector('.dp-editor-slot'),{mode,cards:pool.map(c=>({...c})),weights:{...weights},
        onSave:(cards,newWeights)=>{
          if(fallback) throw new Error('기존 카드를 보호하려면 먼저 편집을 닫고 저장소를 확인하거나, 기본 30개로 복원해 주세요.');
          finish(deck.save(mode,cards,newWeights),newWeights); toast(`${label} 카드와 등급 확률을 저장했어요.`);
        },
        onReset:()=>{finish(deck.reset(mode),deck.defaultWeights());toast('기본 능력 30종과 등급 비율을 복원했어요.');},
        onCancel:()=>finish(null)
      });
    }
    function openTV() {
      if (tv||editing||opening||disposed) return;
      anchor=document.createComment('ability-pick-home'); host.before(anchor);
      tv=document.createElement('dialog'); tv.className='dp-room dp-tv';
      tv.setAttribute('aria-label',`${label} 능력 PICK · TV 카드 보기`);
      tv.innerHTML=`<header class="dp-tv-bar"><span>도장 플레이룸 <i>/</i> <b>${label} 능력 PICK</b></span><button type="button" data-tv-exit>TV 보기 닫기</button></header>`;
      document.body.append(tv); tv.append(host); paint();
      tv.querySelector('[data-tv-exit]').onclick=()=>closeTV();
      tv.addEventListener('cancel',event=>{event.preventDefault();closeTV();});
      if (typeof tv.showModal==='function') tv.showModal(); else tv.setAttribute('open','');
      document.body.classList.add('dp-presenting'); host.querySelector('#drawThree')?.focus({preventScroll:true});
    }
    function closeTV() {
      if (!tv) return;
      const dialog=tv; tv=null;
      if (typeof dialog.close==='function'&&dialog.open) dialog.close();
      if (anchor?.parentNode) anchor.replaceWith(host); anchor=null;
      dialog.remove(); document.body.classList.remove('dp-presenting');
      if (!disposed) { clearReveal(); paint(); host.querySelector('#dodgeTvOpen')?.focus({preventScroll:true}); }
    }
    paint();
    return ()=>{ if(disposed)return; disposed=true;clearReveal();if(editing)stopEditor();closeTV();host.replaceChildren(); };
  }
  window.DodgePack=Object.freeze({mount});
})();
