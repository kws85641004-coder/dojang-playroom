'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { handleAnnualFitness } = require('../annual-fitness');
const HEADERS = ['ID', '날짜', '부별', '이름', '분류', '종목', '시간', '횟수', '단위', '짝', '메모', '수정일'];
const UUID = '12345678-1234-4234-8234-123456789abc';
function fixture(today = '2027-01-01') {
  const files = new Map([['file2027', [HEADERS.slice()]], ['file2028', [HEADERS.slice()]]]);
  const calls = [];
  const valid = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
  const d = {
    json: (res, status, body) => Object.assign(res, { status, body }),
    readBody: async req => req.body,
    koreanDate: () => today, isValidDateString: valid,
    resolveSpreadsheetId: date => { const id = `file${date.slice(0, 4)}`; if (!files.has(id)) throw new Error(`secret-id:${id}`); return id; },
    listConfiguredSheets: year => [...files.keys()].map(id => ({ id, year: Number(id.slice(4)) })).filter(s => s.year <= year).sort((a,b) => b.year-a.year),
    getSheetMetadata: async id => { calls.push(['metadata', id]); return { sheets: files.get(id) ? [{ properties: { title: '체력측정', sheetId: 17 } }] : [] }; },
    readValues: async (range, id) => { calls.push(['read', id]); assert.ok(id); return files.get(id).map(r => r.slice()); },
    writeValues: async (range, values, id) => { calls.push(['write', id]); const row = Number(range.match(/!A(\d+)/)[1]); files.get(id)[row - 1] = values[0]; },
    appendValues: async (range, values, id) => { calls.push(['append', id]); files.get(id).push(...values); },
    ensureDataTab: async (metadata, tab, headers, id) => { calls.push(['createTab', id]); files.set(id, [headers]); return 17; },
    loadRoster: async (date, id) => { calls.push(['roster', id]); return { names: ['민준'], monthTab: '1월' }; }
  };
  const request = async (method, body, query = '') => { const res = { setHeader() {} }; await handleAnnualFitness({ method, body }, res, new URL(`/api/spec/fitness${query}`, 'http://localhost'), d); return res; };
  return { d, files, calls, request };
}
const record = date => ({ action: 'add', date, name: '민준', group: '미분류', category: '줄넘기', event: '모아뛰기', duration: '30초', value: 25, unit: '회' });
test('2027 add/update/delete use UUID and explicit active-year file, preserving row positions', async () => {
  const f = fixture();
  const added = await f.request('POST', record('2027-01-01'));
  assert.equal(added.status, 200); assert.equal(added.body.ok, true);
  const rec = added.body.record; assert.match(rec.id, /^[0-9a-f-]{36}$/); assert.equal(rec.source, 'annual');
  assert.equal((await f.request('POST', { ...rec, action: 'update', value: 31 })).status, 200);
  assert.equal(f.files.get('file2027')[1][7], 31);
  assert.equal((await f.request('POST', { action: 'delete', id: rec.id, date: rec.date, rowNumber: 999 })).status, 200);
  assert.deepEqual(f.files.get('file2027')[1], Array(12).fill(''));
  assert.ok(f.calls.every(c => c[1] === 'file2027'));
});
test('2028 rollover aggregates configured history without disclosing IDs or writing old years', async () => {
  const f = fixture('2028-01-01');
  f.files.get('file2027').push([UUID,'2027-01-01','미분류','민준','줄넘기','모아뛰기','30초',10,'회']);
  const result = await f.request('GET');
  assert.equal(result.status, 200); assert.equal(result.body.year, 2028);
  assert.equal(result.body.records[0].editable, false);
  assert.ok(!JSON.stringify(result.body).includes('file2027'));
  assert.equal((await f.request('POST', record('2027-01-01'))).status, 400);
  assert.equal((await f.request('POST', { action: 'delete', id: UUID, date: '2027-01-01' })).status, 400);
  assert.equal(f.calls.filter(c => ['write','append','createTab'].includes(c[0])).length, 0);
  assert.equal((await f.request('POST', record('2028-01-01'))).status, 200);
  assert.equal(f.calls.at(-1)[1], 'file2028');
});
test('pre-2027 handler is inert; validation and upstream errors produce no phantom success', async () => {
  const old = fixture('2026-12-31'); assert.equal((await old.request('POST', record('2026-12-31'))).status, 409); assert.equal(old.calls.length, 0);
  const f = fixture();
  for (const body of [{...record('2027-01-01'), action:'evil'}, {...record('2027-01-01'), name:'not in roster'}, {...record('2027-01-01'), value:'25'}, record('2027-02-30'), record('2027-01-02'), {...record('2027-01-01'), event:'evil'}]) assert.equal((await f.request('POST', body)).status,400);
  assert.equal(f.calls.filter(c => c[0] === 'append').length,0);
  f.d.appendValues = async () => { throw new Error('secret-file-id token secret'); };
  const failed = await f.request('POST',record('2027-01-01')); assert.equal(failed.status,503); assert.ok(!failed.body.ok); assert.ok(!JSON.stringify(failed.body).includes('secret'));
  f.d.resolveSpreadsheetId = () => { throw new Error('secret-id'); };
  assert.equal((await f.request('GET')).status,503);
});
test('GET never creates tabs; incompatible existing tabs are never overwritten', async () => {
  const f = fixture();
  f.d.getSheetMetadata = async () => ({ sheets: [] });
  assert.equal((await f.request('GET')).status,200);
  assert.equal(f.calls.filter(c => c[0] === 'createTab').length,0);
  assert.equal((await f.request('POST',record('2027-01-01'))).status,200);
  assert.equal(f.calls.filter(c => c[0] === 'createTab').length,1);
  const bad = fixture(); bad.files.set('file2027',[['unrelated existing data']]);
  assert.equal((await bad.request('POST',record('2027-01-01'))).status,409);
  assert.equal(bad.calls.filter(c => ['write','append','createTab'].includes(c[0])).length,0);
});
test('concurrent appends remain unique and update resolves server rows, not client row numbers', async () => {
  const f = fixture();
  const results = await Promise.all(Array.from({length:5},()=>f.request('POST',record('2027-01-01'))));
  assert.equal(new Set(results.map(r=>r.body.record.id)).size,5);
  const rec = results[2].body.record;
  assert.equal((await f.request('POST',{...rec,action:'update',value:90,rowNumber:999})).status,200);
  assert.equal(f.files.get('file2027').find(r=>r[0]===rec.id)[7],90);
});
function clientFixture(year = 2026) {
  let source = fs.readFileSync(path.join(__dirname, '..', 'monday-records.js'),'utf8');
  source = source.replace('window.MondayRecords = Object.freeze({ mount });','window.MondayRecords = { mount, state, checkMode, syncSheetData, saveRecord, editRecord, removeRecord };');
  const calls = []; const cacheWrites = [];
  let currentYear = year; let failPost = false; let failStatus = false;
  const context = {
    window: {}, console, setTimeout, clearTimeout,
    localStorage: { getItem: key => key.includes('jump_records') ? JSON.stringify([{id:'legacy-row', name:'민준', date:'2026-12-31', event:'모아뛰기',duration:'30초',value:8}]) : '[]', setItem:(k,v)=>cacheWrites.push([k,v]) },
    sessionStorage: { getItem:()=> 'coach-token', setItem(){}, removeItem(){} }, alert(){}, prompt:()=> '45', confirm:()=>true,
    fetch: async (url,options={})=>{
      calls.push({url,options});
      if(url==='/api/spec/status') return {ok:!failStatus,json:async()=>({year:currentYear})};
      if(url==='/api/spec/fitness') {
        if(options.method==='POST') { if(failPost)return {ok:false,status:503,json:async()=>({error:'no_sheet'})}; const body=JSON.parse(options.body); return {ok:true,json:async()=>({ok:true,year:currentYear,record:{...body,id:UUID,source:'annual',editable:true,year:currentYear}})}; }
        return {ok:true,json:async()=>({ok:true,year:currentYear,date:`${currentYear}-01-01`,students:[{name:'민준',group:'미분류'}],records:[]})};
      }
      return {ok:true,json:async()=>({ok:true,students:[{name:'민준',group:'미분류'}],records:[{name:'민준',date:'2026-12-31',event:'모아뛰기',duration:'30초',value:8},{name:'unsafe',date:'2027-01-01',value:999}]})};
    }
  };
  vm.runInNewContext(source,context);
  return { client:context.window.MondayRecords,calls,cacheWrites,rollover:()=>{currentYear++;},failPost:()=>{failPost=true;},failStatus:()=>{failStatus=true;} };
}
test('browser rollover clears legacy cache; annual adds never POST Apps Script or optimistically cache',async()=>{
  const f=clientFixture(); await f.client.syncSheetData(); assert.equal(f.client.state.mode,'legacy');
  f.rollover(); await f.client.syncSheetData(); assert.equal(f.client.state.mode,'annual');
  assert.equal(f.client.state.records.length,1); assert.equal(f.client.state.records[0].source,'legacy'); assert.equal(f.client.state.records[0].editable,false);
  const writes=f.cacheWrites.length;
  Object.assign(f.client.state,{selectedStudent:'민준',selectedGroup:'미분류',selectedDate:'2027-01-01',count:'21'});
  await f.client.saveRecord({preventDefault(){}});
  assert.equal(f.client.state.records.length,2); assert.equal(f.cacheWrites.length,writes);
  const posts=f.calls.filter(c=>c.options.method==='POST'); assert.equal(posts.length,1); assert.equal(posts[0].url,'/api/spec/fitness'); assert.equal(posts[0].options.headers['X-Spec-Session'],'coach-token');
  f.failPost(); await f.client.saveRecord({preventDefault(){}}); assert.equal(f.client.state.records.length,2);
  f.failStatus(); await f.client.saveRecord({preventDefault(){}}); assert.equal(f.calls.filter(c=>c.options.method==='POST').length,2);
});

test('pre-rollover legacy cannot add or edit/delete 2027 measurements',async()=>{
  const f=clientFixture(2026); await f.client.syncSheetData();
  Object.assign(f.client.state,{selectedStudent:'민준',selectedGroup:'미분류',selectedDate:'2027-01-01',count:'21'});
  await f.client.saveRecord({preventDefault(){}});
  const future={id:'future',rowNumber:5,date:'2027-01-01',name:'민준',group:'미분류',value:21,event:'모아뛰기',duration:'30초'};
  await f.client.editRecord(future); await f.client.removeRecord(future);
  assert.equal(f.calls.filter(c=>c.options.method==='POST').length,0);
});
test('open legacy page at midnight switches safely before any mutation',async()=>{
  const f=clientFixture(2026); await f.client.syncSheetData(); f.rollover();
  Object.assign(f.client.state,{selectedStudent:'민준',selectedGroup:'미분류',selectedDate:'2027-01-01',count:'21'});
  await f.client.saveRecord({preventDefault(){}});
  assert.equal(f.client.state.mode,'annual');
  assert.equal(f.calls.filter(c=>c.options.method==='POST').length,0);
  assert.equal(f.client.state.records.length,1,'only verified legacy history remains after transition');
});
test('rich roster groups are retained and validated by server',async()=>{
  const f=fixture(); f.d.loadRoster=async()=>({monthTab:'1월',names:['민준'],students:[{name:'민준',raw:'민준',group:'3시부'}]});
  const read=await f.request('GET'); assert.equal(read.body.students[0].group,'3시부');
  assert.equal((await f.request('POST',{...record('2027-01-01'),group:'미분류'})).status,400);
  const added=await f.request('POST',{...record('2027-01-01'),group:'3시부'}); assert.equal(added.status,200); assert.equal(added.body.record.group,'3시부');
});
