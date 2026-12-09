const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const extract=name=>source.slice(source.indexOf(`function ${name}(`),source.indexOf('\nfunction ',source.indexOf(`function ${name}(`)+1));

test('kick phone ignores delayed heartbeat latest-power regression and old round snapshots',()=>{
 const state={roundId:2,kickBoard:{running:true},kickCfg:{threshold:18,cooldown:450,powerScale:1},phoneSettingsVersion:0,hits:12,best:400,lastPower:220,pendingScore:null};
 const context=vm.createContext({state,KICK_SENSOR_KEYS:['threshold','cooldown','powerScale'],resetMotionPeak(){},paintPhoneScores(){},updateJoinKickUiStatus(){},paintPhoneSensorSettings(){},copyKickSettings:x=>({...x})});
 vm.runInContext(extract('applyPhoneKickState'),context);
 const cfg={roundId:2,running:true,settingsVersion:0};
 context.applyPhoneKickState(cfg,{hits:11,best:350,power:50});assert.equal(state.hits,12);assert.equal(state.best,400);assert.equal(state.lastPower,220);
 context.applyPhoneKickState(cfg,{hits:12,best:400,power:220});assert.equal(state.lastPower,220);
 context.applyPhoneKickState({roundId:3,running:false,settingsVersion:0},{hits:0,best:0,power:0});assert.equal(state.hits,0);assert.equal(state.best,0);assert.equal(state.lastPower,0);
 context.applyPhoneKickState(cfg,{hits:999,best:500,power:500});assert.equal(state.hits,0);assert.equal(state.roundId,3);
});

test('kick score SSE paints only its team card and refreshes open final ranking',()=>{
 let draws=0;const hits={textContent:''},power={textContent:''},bar={style:{}};const queries=[];
 const card={classList:{contains:()=>true},querySelector:q=>({'.kick-hits strong':hits,'.kick-power b':power,'.kick-power-bar i':bar}[q])};
 const context=vm.createContext({state:{kickBoard:{showRank:false}},document:{querySelector:q=>{queries.push(q);return card}},getRoundHits:p=>p.hits,drawKick:()=>draws++});
 vm.runInContext(extract('paintKickTeamScore'),context);context.paintKickTeamScore({team:20,hits:75,best:500});
 assert.equal(queries[0],'.kick-team[data-team="20"]');assert.equal(hits.textContent,'75');assert.equal(power.textContent,'500 / 500점');assert.equal(bar.style.width,'100%');assert.equal(draws,0);
 context.state.kickBoard.showRank=true;context.paintKickTeamScore({team:20,hits:76,best:500});assert.equal(draws,1);
});
