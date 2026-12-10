import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isIP} from 'node:net';
import {Readable} from 'node:stream';
import worker,{MenuJob,MenuQuota} from './worker.mjs';

const loopback=new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);
const safety={'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'};
const assets=new Map([['/',['index.html','text/html']],['/index.html',['index.html','text/html']],['/offline.js',['offline.js','text/javascript']],['/catalog-prices.json',['catalog-prices.json','application/json']]]);
const routes=new Set(['/health','/version','/api/menu','/api/products',...['start','status','cancel','ack','retry'].map(action=>'/api/jobs/'+action)]);
function reply(res,status,data){
 if(!res.destroyed&&!res.writableEnded){res.writeHead(status,{...safety,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
}

function store(db){
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS objects (id TEXT PRIMARY KEY, data TEXT NOT NULL, alarm INTEGER); CREATE INDEX IF NOT EXISTS alarms ON objects(alarm) WHERE alarm IS NOT NULL;');
 const get=db.prepare('SELECT data,alarm FROM objects WHERE id=?');
 const put=db.prepare('INSERT INTO objects(id,data,alarm) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,alarm=excluded.alarm');
 const remove=db.prepare('DELETE FROM objects WHERE id=?');
 const due=db.prepare('SELECT id FROM objects WHERE alarm<=? ORDER BY alarm LIMIT 100');
 const pending=db.prepare(`SELECT count(*) AS n FROM objects WHERE id LIKE 'job:%'
  AND json_extract(data,'$.job.expiresAt')>?
  AND json_extract(data,'$.job.status') IN ('queued','running','waiting')`);
 const active=(job,now)=>job&&job.expiresAt>now&&['queued','running','waiting'].includes(job.status);
 const tails=new Map();
 function transaction(id,fn){
  const task=(tails.get(id)||Promise.resolve()).then(async()=>{
   const row=get.get(id),items=new Map(Object.entries(row?JSON.parse(row.data):{}));
   let alarm=row?.alarm??null,touched=false;
   const result=await fn({
    get:async k=>structuredClone(items.get(k)),
    put:async(k,v)=>{touched=true;items.set(k,structuredClone(v))},
    delete:async k=>{touched=true;items.delete(k)},
    getAlarm:async()=>alarm,
    setAlarm:async at=>{touched=true;alarm=at},
    deleteAlarm:async()=>{touched=true;alarm=null}
   });
   // The state and alarm are written together in a single SQLite statement.
   if(touched){
    const original=row&&JSON.parse(row.data).job,now=Date.now();
    // Bound accepted pending jobs even when the daily provider budget is spent.
    if(id.startsWith('job:')&&active(items.get('job'),now)&&!active(original,now)&&pending.get(now).n>=32){
     throw Object.assign(Error('Menu queue full'),{code:'JOB_QUEUE_FULL'});
    }
    if(!items.size&&alarm===null)remove.run(id);else put.run(id,JSON.stringify(Object.fromEntries(items)),alarm)
   }
   return result;
  });
  const tail=task.catch(()=>{});tails.set(id,tail);
  void tail.then(()=>{if(tails.get(id)===tail)tails.delete(id)});
  return task;
 }
 const forObject=id=>({get:async k=>{const row=get.get(id);return row?JSON.parse(row.data)[k]:undefined},transaction:fn=>transaction(id,fn)});
 return {due:()=>due.all(Date.now()),forObject,transaction};
}

export async function createVps({origin,apiKey='',identityKey,dataDir,trustCaddy=false,dailyLimit=50,maxActive=4,pollMs=250}){
 const base=new URL(origin);
 if(base.origin!==origin||!(base.protocol==='https:'||base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)))throw Error('Use an exact HTTPS VPS origin (loopback HTTP for tests only)');
 if(typeof identityKey!=='string'||identityKey.length<32)throw Error('A stable, random identity key of at least 32 characters is required');
 if(trustCaddy!== (base.protocol==='https:'))throw Error('Use the trusted same-host Caddy proxy for public HTTPS');
 if(!Number.isInteger(dailyLimit)||dailyLimit<1||dailyLimit>200||!Number.isInteger(maxActive)||maxActive<1||maxActive>8)throw Error('Invalid quota configuration');
 await mkdir(dataDir,{recursive:true,mode:0o700});
 const db=new DatabaseSync(join(dataDir,'nalegke.sqlite'));
 const storage=store(db), jobs=new Map(), alarmTasks=new Set();
 const env={VPS_ORIGIN:origin,ANYMODEL_API_KEY:apiKey,SESSION_SIGNING_KEY:identityKey,DAILY_AI_LIMIT:String(dailyLimit),MAX_ACTIVE_AI:String(maxActive)};
 const makeJob=id=>new MenuJob({storage:storage.forObject(id)},env);
 env.MENU_JOB={idFromName:name=>'job:'+name,get:id=>({fetch:(url,init)=>(jobs.get(id)||makeJob(id)).fetch(new Request(url,init))})};
 env.MENU_QUOTA={idFromName:name=>'quota:'+name,get:id=>({fetch:(url,init)=>new MenuQuota({storage:storage.forObject(id)},env).fetch(new Request(url,init))})};
 let timer=null,closed=false;
 function poll(){
  if(!apiKey||closed||alarmTasks.size>=maxActive)return;
  // Each object is active at most once in this process. Leave a persisted
  // lease so a process exit cannot drop a queued or in-flight job.
  for(const {id} of storage.due()){
   if(alarmTasks.size>=maxActive)break;
   if(!id.startsWith('job:')||jobs.has(id))continue;
   const job=makeJob(id);jobs.set(id,job);
   const task=storage.transaction(id,async tx=>{
    const at=await tx.getAlarm();if(at===null||at>Date.now())return false;
    await tx.setAlarm(Date.now()+120000);return true;
   }).then(claimed=>claimed&&job.alarm()).catch(()=>{console.error('Menu alarm failed; it can retry after its lease.');}).finally(()=>{jobs.delete(id);alarmTasks.delete(task)});
   alarmTasks.add(task);
  }
 }

 const server=http.createServer(async(req,res)=>{
  let url;
  try{
   if(typeof req.url!=='string'||!req.url.startsWith('/')||req.url.startsWith('//')||req.headers.host!==base.host){req.resume();return reply(res,400,{code:'INVALID_HOST'})}
   url=new URL(req.url,origin);
   if(url.origin!==origin){req.resume();return reply(res,400,{code:'INVALID_URL'})}
   const file=assets.get(url.pathname);
   if(file){
    if(!['GET','HEAD'].includes(req.method)){req.resume();return reply(res,405,{code:'METHOD_NOT_ALLOWED'})}
    const content=await readFile(new URL('./.vps-build/'+file[0],import.meta.url));
    res.writeHead(200,{...safety,'Content-Type':file[1]+'; charset=utf-8','Content-Length':content.length,'Cache-Control':'no-cache','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
    return res.end(req.method==='HEAD'?undefined:content);
   }
   if(!routes.has(url.pathname)){req.resume();return reply(res,404,{code:'NOT_FOUND'})}
   if(!['GET','OPTIONS','POST'].includes(req.method)){req.resume();return reply(res,405,{code:'METHOD_NOT_ALLOWED'})}
   const peer=req.socket.remoteAddress,remote=trustCaddy?(loopback.has(peer)?req.headers['x-nalegke-client-ip']:null):peer;
   if(typeof remote!=='string'||!isIP(remote)){req.resume();return reply(res,400,{code:'CLIENT_ADDRESS_UNAVAILABLE'})}
   const headers=new Headers();
   for(const key of ['origin','content-type','content-length'])if(typeof req.headers[key]==='string')headers.set(key,req.headers[key]);
   headers.set('CF-Connecting-IP',remote.replace(/^::ffff:/,''));
   const abort=new AbortController();res.once('close',()=>abort.abort());
   const request=new Request(url,{method:req.method,headers,signal:abort.signal,...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})});
   const result=await worker.fetch(request,env);
   if(!res.destroyed){res.writeHead(result.status,{...safety,...Object.fromEntries(result.headers)});res.end(result.body?Buffer.from(await result.arrayBuffer()):undefined)}
  }catch{reply(res,503,{code:'SERVICE_UNAVAILABLE'})}
 });
 server.requestTimeout=15000;
 server.headersTimeout=8000;
 server.keepAliveTimeout=5000;
 server.on('listening',()=>{timer=setInterval(poll,pollMs);timer.unref();poll()});
 async function close(){
  closed=true;clearInterval(timer);
  if(server.listening)await new Promise((ok,no)=>server.close(err=>err?no(err):ok()));
  await Promise.allSettled([...alarmTasks]);db.close();
 }
 return {server,close};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 process.umask(0o077);
 const {VPS_ORIGIN,ANYMODEL_API_KEY,NALEGKE_IDENTITY_KEY,STATE_DIRECTORY,NALEGKE_DATA_DIR,PORT='8080',DAILY_AI_LIMIT='50',MAX_ACTIVE_AI='4'}=process.env;
 if(!ANYMODEL_API_KEY)throw Error('Set ANYMODEL_API_KEY in the VPS environment (never in the frontend)');
 const app=await createVps({origin:VPS_ORIGIN,apiKey:ANYMODEL_API_KEY,identityKey:NALEGKE_IDENTITY_KEY,dataDir:STATE_DIRECTORY||NALEGKE_DATA_DIR||'./data',trustCaddy:VPS_ORIGIN?.startsWith('https:'),dailyLimit:Number(DAILY_AI_LIMIT),maxActive:Number(MAX_ACTIVE_AI)});
 app.server.listen(Number(PORT),'127.0.0.1',()=>console.log('Nalegke is listening behind the configured origin: '+VPS_ORIGIN));
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close().catch(()=>{process.exitCode=1}));
}
