const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const path=require('node:path');
const listen=server=>new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(server.address().port)));
test('bulk spec writes are atomic, validated, authenticated and idempotent across concurrent retries',async t=>{
  const rows=[];let appends=0;
  const keys=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
  const mock=http.createServer(async(req,res)=>{
    let raw='';for await(const part of req)raw+=part;
    const body=raw.startsWith('{')?JSON.parse(raw):{};const u=new URL(req.url,'http://localhost');
    const send=value=>{res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
    if(u.pathname==='/token')return send({access_token:'test-access',expires_in:3600});
    if(u.pathname==='/v4/spreadsheets/mock')return send({sheets:[{properties:{sheetId:1,title:'스펙쌓기'}}]});
    if(u.pathname.includes('/values/')&&req.method==='GET')return send({values:decodeURIComponent(u.pathname).includes('A2:H')?rows:[['ID','날짜','이름','구분','내용','결과','메모','수정일']]});
    if(u.pathname.endsWith(':append')){appends++;rows.push(...body.values);return send({updates:{updatedRows:body.values.length}});}
    res.writeHead(404);res.end('{}');
  });
  const mockPort=await listen(mock);t.after(()=>mock.close());
  const reserve=http.createServer();const port=await listen(reserve);await new Promise(resolve=>reserve.close(resolve));
  const child=spawn(process.execPath,[path.join(__dirname,'..','server.js')],{cwd:path.join(__dirname,'..'),env:{...process.env,NODE_ENV:'test',DOJANG_TEST_NOW:'2026-12-10T05:00:00Z',PORT:String(port),SPEC_ADMIN_PIN:'batch-test-pin',SPEC_SPREADSHEET_ID:'mock',SHEETS_API_URL:`http://127.0.0.1:${mockPort}/v4/spreadsheets`,GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:'test@example.test',private_key:keys.privateKey.export({type:'pkcs8',format:'pem'}),token_uri:`http://127.0.0.1:${mockPort}/token`})},stdio:'ignore'});
  t.after(()=>child.kill('SIGTERM'));
  const base=`http://127.0.0.1:${port}`;
  for(let i=0;i<80;i++){try{if((await fetch(base+'/_app/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,50));}
  const login=await fetch(base+'/api/spec/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:'batch-test-pin'})});const {token}=await login.json();
  const records=Array.from({length:96},(_,i)=>({date:'2026-12-09',studentName:`학생${i}`,kind:'스펙',title:'공통 항목',result:'완료',memo:'원문 보존'}));
  const payload={batchId:'batch_fixed_123456',records};
  const post=(body,auth=token)=>fetch(base+'/api/spec/records/batch',{method:'POST',headers:{'Content-Type':'application/json',...(auth?{'X-Spec-Session':auth}:{})},body:JSON.stringify(body)});
  assert.equal((await post(payload,'')).status,401);
  assert.equal((await post({...payload,records:[{...records[0],date:'2026-02-30'}]})).status,400);
  assert.equal(rows.length,0,'all inputs validate before writing');
  const [a,b]=await Promise.all([post(payload),post(payload)]);assert.equal(a.status,200);assert.equal(b.status,200);
  const values=await Promise.all([a.json(),b.json()]);assert.equal(values[0].records.length,96);assert.equal(values[0].created+values[1].created,96);
  assert.equal(rows.length,96);assert.equal(appends,1,'96 students use one Sheets append');
  const retry=await (await post(payload)).json();assert.equal(retry.created,0);assert.equal(retry.existing,96);assert.equal(appends,1);
  const subset=await (await post({...payload,records:records.slice(30,50)})).json();assert.equal(subset.created,0,'retrying a subset is safe');
  assert.equal(new Set(rows.map(r=>r[0])).size,96);assert.equal(rows[0][6],'원문 보존');
  assert.equal((await post({...payload,records:[]})).status,400);
  assert.equal((await post({...payload,batchId:'x'})).status,400);
  const fresh=await (await post({...payload,batchId:'new_batch_987654'})).json();assert.equal(fresh.created,96,'an intentional new batch remains possible');
});
