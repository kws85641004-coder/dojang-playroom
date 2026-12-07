const http=require('node:http');const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');
const root=__dirname,port=Number(process.env.PORT||3000),sessions=new Map();
const types={'.wav':'audio/wav','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.json':'application/json; charset=utf-8'};
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':'*'});res.end(JSON.stringify(data))}
function emit(s,data){const line=`data: ${JSON.stringify(data)}\n\n`;for(const res of s.clients)res.write(line)}
function readBody(req){return new Promise((resolve,reject)=>{let d='';req.on('data',c=>{d+=c;if(d.length>8192)reject(Error('body too large'))});req.on('end',()=>{try{resolve(JSON.parse(d||'{}'))}catch{reject(Error('invalid json'))}});req.on('error',reject)})}
function getSession(code){return sessions.get(code)}
const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost');if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'});return res.end()}
try{
if(req.method==='GET'&&u.pathname==='/_app/health')return json(res,200,{ok:true});
if(req.method==='POST'&&u.pathname==='/api/session'){let body={};try{body=await readBody(req)}catch{}let code=crypto.randomBytes(3).toString('hex').toUpperCase();const s={code,people:{},clients:new Set(),created:Date.now()};sessions.set(code,s);setTimeout(()=>{const v=sessions.get(code);if(v&&Date.now()-v.created>8*60*60*1000){for(const c of v.clients)c.end();sessions.delete(code)}},8*60*60*1000);return json(res,200,{code})}
let m=u.pathname.match(/^\/api\/session\/([A-Z0-9]+)\/(events|join|kick)$/i);if(m){const code=m[1].toUpperCase(),action=m[2],s=getSession(code);if(!s)return json(res,404,{error:'session_not_found'});
if(req.method==='GET'&&action==='events'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','Access-Control-Allow-Origin':'*'});res.write(`data: ${JSON.stringify({type:'snapshot',people:s.people})}\n\n`);s.clients.add(res);const ping=setInterval(()=>res.write(': ping\n\n'),20000);req.on('close',()=>{clearInterval(ping);s.clients.delete(res)});return}
if(req.method==='POST'&&action==='join'){const d=await readBody(req),id=String(d.id||crypto.randomUUID()).slice(0,50),name=String(d.name||'도전자').replace(/[<>]/g,'').slice(0,12)||'도전자';if(!s.people[id])s.people[id]={id,name,hits:0,best:0};emit(s,{type:'join',person:s.people[id]});return json(res,200,{person:s.people[id]})}
if(req.method==='POST'&&action==='kick'){const d=await readBody(req),p=s.people[String(d.id||'')];if(!p)return json(res,404,{error:'participant_not_found'});p.hits=Math.max(0,Math.min(9999,Number(d.hits)||0));p.best=Math.max(p.best,Math.min(99,Number(d.best)||0));emit(s,{type:'kick',person:p});return json(res,200,{ok:true})}
}
if(req.method==='GET'){let file=decodeURIComponent(u.pathname==='/join'?'/index.html':u.pathname);if(file==='/')file='/index.html';if(file==='/manus-routes.json')file='/public/manus-routes.json';const resolved=path.resolve(root,'.'+file);if(!resolved.startsWith(root+path.sep)&&resolved!==root)return json(res,403,{error:'forbidden'});fs.readFile(resolved,(err,b)=>{if(err)return json(res,404,{error:'not_found'});res.writeHead(200,{'Content-Type':types[path.extname(resolved)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(b)});return}
json(res,404,{error:'not_found'});
}catch(e){if(!res.headersSent)json(res,400,{error:'bad_request'});else res.end()}});
server.listen(port,'0.0.0.0',()=>console.log(`Dojang studio listening on ${port}`));
