const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const net=require('node:net');
const path=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

test('kick: 20 atomic slots, equal-score retries, stale rounds and three phone-preserving resets',async t=>{
  const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
  const base=`http://127.0.0.1:${port}`;
  const child=spawn(process.execPath,[path.join(__dirname,'..','server.js')],{env:{...process.env,NODE_ENV:'test',PORT:String(port)},stdio:'ignore'});
  t.after(()=>child.kill('SIGTERM'));
  for(let i=0;i<80;i++){try{if((await fetch(base+'/_app/health')).ok)break}catch{}await sleep(50)}
  let joinToken='';
  const post=(url,body={},headers={})=>fetch(base+url,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(url.endsWith('/join')&&!('joinToken' in body)?{joinToken,...body}:body)});
  const session=await (await post('/api/session')).json();joinToken=session.joinToken;const prefix=`/api/session/${session.code}/`;
  const coach=(action,body={})=>post(prefix+action,body,{'X-Coach-Token':session.coachToken});
  assert.equal((await (await coach('kick-sync',{teamCount:999})).json()).kickState.teamCount,20);
  assert.equal((await post(prefix+'join',{id:'invalid',team:21})).status,400);
  const arrivals=await Promise.all(Array.from({length:21},(_,i)=>post(prefix+'join',{id:`phone-${i}`})));
  assert.equal(arrivals.filter(r=>r.status===200).length,20);assert.equal(arrivals.filter(r=>r.status===409).length,1);
  const joined=await Promise.all(arrivals.filter(r=>r.ok).map(r=>r.json()));
  assert.deepEqual(joined.map(x=>x.person.team).sort((a,b)=>a-b),Array.from({length:20},(_,i)=>i+1));
  assert.equal((await (await coach('kick-sync',{teamCount:1})).json()).kickState.teamCount,20);
  assert.equal((await post(prefix+'join',{id:'duplicate',team:20})).status,409);
  const score=(x,data)=>post(prefix+'kick',{id:x.person.id,...data},{'X-Participant-Token':x.participantToken});
  for(let roundId=0;roundId<3;roundId++){
    await coach('kick-sync',{running:true});
    const scored=await Promise.all(joined.map(x=>score(x,{roundId,hits:50+x.person.team,best:900,power:800})));
    assert.ok(scored.every(r=>r.status===200));
    const first=joined[0];
    const equal=await (await score(first,{roundId,hits:50+first.person.team,best:999,power:1})).json();
    assert.equal(equal.person.power,500,'equal hit retry cannot replace latest power');
    const older=await (await score(first,{roundId,hits:2,best:999,power:1})).json();assert.equal(older.person.power,500);
    const cross=await post(prefix+'kick',{id:joined[1].person.id,roundId,hits:999,best:500,power:500},{'X-Participant-Token':first.participantToken});assert.equal(cross.status,403);
    await coach('kick-sync',{running:false});
    // Retain late same-round cumulative deliveries; reset is the hard generation boundary.
    assert.equal((await score(first,{roundId,hits:80,best:500,power:200})).status,200);
    const overlapping=await Promise.all(Array.from({length:20},(_,i)=>score(first,{roundId,hits:100-i,best:500,power:100-i})));
    assert.ok(overlapping.every(r=>r.status===200));
    const newest=await (await score(first,{roundId,hits:100,best:500,power:1})).json();
    assert.equal(newest.person.hits,100);assert.equal(newest.person.power,100,'overlapping older/equal deliveries never regress latest power');
    const reset=await (await coach('kick-reset')).json();assert.equal(reset.kickState.roundId,roundId+1);
    assert.equal(Object.keys(reset.people).length,20);assert.ok(Object.values(reset.people).every(p=>p.hits===0&&p.best===0&&p.power===0));
    assert.equal((await score(first,{roundId,hits:999,best:500,power:500})).status,409);
    assert.equal((await post(prefix+'heartbeat',{id:first.person.id},{'X-Participant-Token':first.participantToken})).status,200);
  }
  const first=joined[0];await post(prefix+'leave',{id:first.person.id},{'X-Participant-Token':first.participantToken});
  const replacement=await (await post(prefix+'join',{id:'replacement'})).json();assert.equal(replacement.person.team,first.person.team);
  await coach('participants-reset');assert.equal((await score(first,{roundId:3,hits:100,best:500,power:500})).status,404);
  assert.equal((await post(prefix+'heartbeat',{id:replacement.person.id},{'X-Participant-Token':replacement.participantToken})).status,403);
});
