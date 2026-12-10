import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import worker,{MenuJob,MenuQuota} from '../worker.mjs';

const origin='https://anufriev163.github.io';
const source=readFileSync(new URL('../worker.mjs',import.meta.url),'utf8');
const {jobInput,jobPart,jobCost,mergeJobPart,validInput}=new Function(source.replaceAll('export class ','class ').replace('export const stagingPilotOnly','const stagingPilotOnly').replace('export default {','const worker={')+'\nreturn {jobInput,jobPart,jobCost,mergeJobPart,validInput};')();
function memory(){
 const map=new Map();let alarm=null;
 let tail=Promise.resolve();
 const storage={get:async k=>structuredClone(map.get(k)),put:async(k,v)=>map.set(k,structuredClone(v)),delete:async k=>map.delete(k),deleteAll:async()=>map.clear(),setAlarm:async at=>{alarm=at},getAlarm:async()=>alarm,deleteAlarm:async()=>{alarm=null},transaction:fn=>{const task=tail.then(()=>fn(storage));tail=task.catch(()=>{});return task}};
 return storage;
}
function fixture(){
 const catalog={oats:{name:'Овсяные хлопья',price:100,package:500,unit:'г'},rice:{name:'Рис',price:150,package:800,unit:'г'},potato:{name:'Картофель',price:80,package:1000,unit:'г'}};
 const limits={oats:110,rice:120,potato:300},weekly={oats:650,rice:650,potato:2200};
 return {mode:'generate',recipeSteps:true,catalog,profile:{adults:1,children:0,servings:1,budget:4500,days:[0,1,2,3,4,5,6],meals:['Завтрак','Обед','Ужин'],store:'Пятёрочка',goal:'Обычное питание',diet:'Без мяса',style:'Разнообразие',stores:['Пятёрочка'],equipment:['Плита'],allergies:['Молоко'],likes:[],customDislikes:[],dislikes:[],dislikeNames:[],pantry:[],weeklyExtras:[],weeklyExtrasKnownCost:0,weeklyExtrasUnknownPrices:0,quantityLimits:weekly,dailyQuantityLimits:limits,servingQuantityLimits:limits},requestId:'test-request-0001'};
}
function recipes(){
 return [['Завтрак','oats',50],['Обед','rice',50],['Ужин','potato',100]].map(([type,id,n])=>({name:'Блюдо',type,time:20,ingredients:{[id]:n},steps:[{action:'boil',ids:[id,'water']}]}));
}
const token='a'.repeat(64),otherToken='b'.repeat(64);
function jobCall(job,action,body={}){return job.fetch(new Request('https://job.internal/'+action,{method:'POST',body:JSON.stringify({token,owner:'owner-hash',...body})}))}
async function tick(job,storage){const j=await storage.get('job');j.retryAt=Date.now()-1;await storage.put('job',j);await storage.deleteAlarm();await job.alarm()}
function provider(t){
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url)=>{
  assert.ok(String(url).includes('anymodel.org'));
  calls++;
  return Response.json({choices:[{message:{content:JSON.stringify({recipes:recipes()})}}]});
 });
 return ()=>calls;
}
function envWithQuota(reserve){
 return {ANYMODEL_API_KEY:'synthetic-provider-key',MENU_QUOTA:{idFromName:()=>null,get:()=>({fetch:async(req,opts)=>String(req).endsWith('/release')?Response.json({ok:true}):reserve?reserve():Response.json({ok:true})})}};
}
test('weekly budget uses whole packages once and rejects over-budget plans',()=>{
 const base=jobInput(fixture()),empty={recipes:[],plan:[],note:''};
 const p0=jobPart(base,empty,0,'request-00000001');assert.ok(validInput(p0.payload));
 const raw={recipes:recipes(),plan:[0,1,2].map((id)=>({day:0,meal:base.profile.meals[id],id}))};
 const first=mergeJobPart(base,empty,raw,p0);
 assert.equal(jobCost(base,first).cost,250);
 const p1=jobPart(base,first,1,'request-00000002');
 assert.equal(p1.payload.profile.budget,4250);
 assert.equal(p1.payload.profile.packageRemainders.oats,450);
 assert.equal(p1.payload.profile.packageRemainders.rice,750);
 assert.equal(p1.payload.profile.packageRemainders.potato,900);
 const second=mergeJobPart(base,first,{...raw,plan:raw.plan.map(x=>({...x,day:1}))},p1);
 assert.equal(jobCost(base,second).cost,250);
 assert.throws(()=>mergeJobPart({...base,profile:{...base.profile,budget:10}},empty,raw,p0),/MODEL_PLAN|BUDGET/);
});
test('job continues after object restart and quota reset; duplicate start does not restart work',async t=>{
 const calls=provider(t),storage=memory();
 let quotaCalls=0;
 const env=envWithQuota(()=>++quotaCalls===4?Response.json({code:'DAILY_LIMIT'},{status:429}):Response.json({ok:true}));
 let job=new MenuJob({storage},env);
 const base=jobInput(fixture());
 assert.equal((await jobCall(job,'start',{payload:base})).status,202);
 assert.equal((await jobCall(job,'start',{payload:base})).status,200);
 assert.equal((await jobCall(job,'start',{token:otherToken,payload:base})).status,409);
 assert.equal((await jobCall(job,'status',{token:otherToken})).status,404);
 for(let i=0;i<3;i++)await tick(job,storage);
 assert.equal(calls(),3);assert.equal((await storage.get('job')).next,3);
 job=new MenuJob({storage},env);
 await tick(job,storage);
 let state=await (await jobCall(job,'status')).json();
 assert.equal(state.status,'waiting');assert.equal(state.code,'DAILY_LIMIT');assert.equal(state.done,3);assert.equal(calls(),3);
 assert.ok(state.retryAt>Date.now());
 job=new MenuJob({storage},env);
 for(let i=3;i<7;i++)await tick(job,storage);
 state=await (await jobCall(job,'status')).json();
 assert.equal(state.status,'done');assert.equal(state.done,7);assert.equal(state.result.plan.length,21);assert.equal(calls(),7);assert.equal((await storage.get('job')).base,null);
 assert.equal(jobCost(base,state.result).cost,250);
 assert.equal((await jobCall(job,'ack')).status,200);
 assert.equal((await jobCall(job,'status')).status,404);
});
test('cancellation prevents further requests, including start/cancel race',async t=>{
 const calls=provider(t),storage=memory(),job=new MenuJob({storage},envWithQuota());
 const base=jobInput(fixture());
 await jobCall(job,'start',{payload:base});await tick(job,storage);
 assert.equal(calls(),1);
 assert.equal((await jobCall(job,'cancel')).status,200);
 await job.alarm();assert.equal(calls(),1);
 // A cancellation before the start is received creates a short tombstone.
 assert.equal((await jobCall(job,'cancel',{token:otherToken})).status,404);
 assert.equal((await jobCall(job,'start',{token:otherToken,payload:base})).status,409);
 assert.equal(calls(),1);
});
test('expired jobs are deleted without calling provider',async t=>{
 const calls=provider(t),storage=memory(),job=new MenuJob({storage},envWithQuota());
 await jobCall(job,'start',{payload:jobInput(fixture())});
 const j=await storage.get('job');j.expiresAt=Date.now()-1;await storage.put('job',j);
 await job.alarm();assert.equal(await storage.get('job'),undefined);assert.ok(await storage.getAlarm()>Date.now());assert.equal((await storage.get('starts')).count,1);assert.equal(calls(),0);
});
test('public job routes require signed session to start and hash the recovery token',async t=>{
 let upstream=0;
 t.mock.method(globalThis,'fetch',async(url)=>{
  if(String(url).includes('/siteverify'))return Response.json({success:true,hostname:'anufriev163.github.io',action:'menu'});
  upstream++;throw Error('unexpected provider call');
 });
 const storage=memory(),env={...envWithQuota(),REQUIRE_TURNSTILE:'true',TURNSTILE_SECRET:'synthetic-secret',TURNSTILE_SITE_KEY:'synthetic-site-key',SESSION_SIGNING_KEY:'synthetic-signing-secret-not-for-production'};
 const jobs=new Map();
 env.MENU_JOB={idFromName:x=>x,get:id=>{if(!jobs.has(id))jobs.set(id,new MenuJob({storage:jobs.size?memory():storage},env));return{fetch:(url,opts)=>jobs.get(id).fetch(new Request(url,opts))}}};
 const request=(path,body,headers={},ip='203.0.113.1')=>worker.fetch(new Request('https://test.example'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':ip,...headers},body:JSON.stringify(body)}),env);
 assert.equal((await request('/api/jobs/start',{token,payload:fixture()})).status,403);
 const login=await request('/api/session',{token:'synthetic'});assert.equal(login.status,200);
 const {session}=await login.json();
 assert.equal((await request('/api/jobs/start',{token,payload:fixture()},{'X-Menu-Session':session})).status,202);
 const stored=await storage.get('job');assert.notEqual(stored.token,token);assert.equal(stored.base.profile.personal,null);assert.notEqual(stored.owner,'203.0.113.1');
 assert.equal((await request('/api/jobs/status',{token})).status,200);
 assert.equal((await request('/api/jobs/status',{token:otherToken})).status,404);
 assert.equal((await request('/api/jobs/status',{token},{},'203.0.113.2')).status,404);
 assert.equal(upstream,0);
});

test('one explicit retry resumes a failed job without regenerating validated days',async t=>{
 const storage=memory(),env=envWithQuota();const attempts=[];let calls=0,fail=true;
 t.mock.method(globalThis,'fetch',async(_url,options)=>{
  const request=JSON.parse(options.body);attempts.push(JSON.parse(request.messages[1].content).profile.days[0]);
  calls++;
  if(fail&&calls>5)return Response.json({}, {status:503});
  return Response.json({choices:[{message:{content:JSON.stringify({recipes:recipes()})}}]});
 });
 const job=new MenuJob({storage},env);
 await jobCall(job,'start',{payload:jobInput(fixture())});
 for(let i=0;i<8;i++)await tick(job,storage);
 let state=await (await jobCall(job,'status')).json();
 assert.equal(state.status,'failed');assert.equal(state.done,5);assert.equal(state.canRetry,true);assert.equal(calls,8);
 const partial=state.partial;
 assert.equal(partial.plan.length,15);assert.equal(state.result,undefined);
 const retried=await jobCall(job,'retry');
 assert.equal(retried.status,202);assert.deepEqual((await retried.json()).partial,partial);
 fail=false;
 for(let i=5;i<7;i++)await tick(job,storage);
 state=await (await jobCall(job,'status')).json();
 assert.equal(state.status,'done');assert.equal(state.done,7);assert.equal(calls,10);
 assert.deepEqual(attempts,[0,1,2,3,4,5,5,5,5,6]);assert.deepEqual(state.result.plan.slice(0,15),partial.plan);assert.equal(state.partial,undefined);
 assert.equal((await jobCall(job,'retry')).status,409);
});
test('diagnostic jobs use a separate namespace and reserve only diagnostic quota',async t=>{
 const storage=memory(),owners=[],quotaNames=[];
 const env={ANYMODEL_API_KEY:'synthetic-provider-key',MENU_TEST_KEY:'synthetic-test-secret',REQUIRE_TURNSTILE:'true',TURNSTILE_SECRET:'synthetic-secret',TURNSTILE_SITE_KEY:'synthetic-site-key',SESSION_SIGNING_KEY:'synthetic-signing-secret-not-for-production',MENU_QUOTA:{idFromName:name=>{quotaNames.push(name);return name},get:()=>({fetch:async()=>Response.json({ok:true})})}};
 provider(t);
 const job=new MenuJob({storage},env);
 env.MENU_JOB={idFromName:id=>{owners.push(id);return id},get:()=>({fetch:(url,opts)=>job.fetch(new Request(url,opts))})};
 const request=(key)=>worker.fetch(new Request('https://test.example/api/jobs/start',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.1','X-Menu-Test-Key':key},body:JSON.stringify({token,payload:fixture()})}),env);
 assert.equal((await request('invalid')).status,403);
 assert.equal((await request(env.MENU_TEST_KEY)).status,202);
 assert.ok(owners[0].startsWith('diagnostic|'));
 await tick(job,storage);assert.deepEqual(quotaNames,['diagnostic']);
 assert.equal((await storage.get('job')).next,1);
});

test('browser reattaches to a durable job after reload without another start',async t=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const base='https://ladno.anufrievdenis1996-4f6.workers.dev';
 const seed={quizV2:true,profileFlowV1:true,profileComplete:true,recipeV4:true,recipeV5:true,wishesV1:true,wishesV2:true,weekFlowV2:true,view:'plan',store:'Пятёрочка',storeChoices:['Пятёрочка'],adults:1,budget:4500,days:[0,1,2,3,4,5,6],meals:['Завтрак','Обед','Ужин'],equipment:['Плита'],diet:'Без мяса',allergies:['Молоко'],dislikes:[],style:'Разнообразие'};
 const keys=new Map([['ladno-v1',JSON.stringify(seed)]]);
 const localStorage={getItem:k=>keys.get(k)||null,setItem:(k,v)=>keys.set(k,v),removeItem:k=>keys.delete(k)};
 const {ids,expandedCatalog}=new Function(source.slice(0,source.indexOf('const ORIGIN='))+'\nreturn {ids,expandedCatalog};')();
 const cap={mode:'generate',base,foodIds:new Set([...ids,...Object.keys(expandedCatalog)]),customProducts:true,zeroBudget:true,weeklyPackageBudget:true,recipeSteps:true,durableJobs:true,turnstileSiteKey:''};
 const open=()=>{
  const app={innerHTML:'',addEventListener(){}};
  return new Function('document','localStorage','location','window','cap',js+'\nreturn {run:()=>durableWeekly(cap,null,()=>{}),ack:acknowledgeServerJob};')({querySelector:()=>app},localStorage,{hostname:'anufriev163.github.io',origin},{scrollTo(){}},cap);
 };
 let started=false,completed=false,starts=0,token,raw;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  const body=JSON.parse(options.body),action=String(url).split('/').pop();
  if(action==='status'){
   if(!started)return Response.json({code:'JOB_NOT_FOUND'},{status:404});
   assert.equal(body.token,token);
   return Response.json(completed?{status:'done',done:7,total:7,result:raw}:{status:'waiting',done:3,total:7,retryAt:Date.now()+60000});
  }
  if(action==='start'){
   starts++;started=true;token=body.token;assert.match(token,/^[0-9a-f]{64}$/);
   const payload=jobInput(body.payload);let accepted={recipes:[],plan:[],note:''};
   for(let i=0;i<7;i++){
    const part=jobPart(payload,accepted,i,'request-'+String(i).padStart(12,'0'));
    const day=payload.profile.days[i],result={recipes:recipes(),plan:[0,1,2].map(id=>({day,meal:payload.profile.meals[id],id}))};
    accepted=mergeJobPart(payload,accepted,result,part);
   }
   raw=accepted;
   return Response.json({status:'waiting',done:3,total:7,retryAt:Date.now()+60000},{status:202});
  }
  if(action==='ack'){assert.equal(body.token,token);return Response.json({status:'acknowledged'})}
  throw Error('unexpected request');
 });
 await assert.rejects(open().run(),e=>e.code==='JOB_PENDING');
 assert.equal(starts,1);const saved=JSON.parse(keys.get('ladno-server-job-v1'));assert.equal(saved.done,3);assert.equal(saved.confirmed,true);
 completed=true;
 const reopened=open(),result=await reopened.run();
 assert.equal(starts,1);assert.equal(result.plan.length,21);assert.ok(result.cost<=4500);
 await reopened.ack(result.serverJobRef);
 assert.equal(keys.has('ladno-server-job-v1'),false);
});

test('concurrent starts allow only one job; cancel cannot reset daily start limit',async()=>{
 const storage=memory(),job=new MenuJob({storage},envWithQuota()),payload=jobInput(fixture());
 const tokens=Array.from({length:20},(_,i)=>(i+1).toString(16).padStart(64,'0'));
 const results=await Promise.all(tokens.map(token=>jobCall(job,'start',{token,payload})));
 assert.equal(results.filter(r=>r.status===202).length,1);assert.equal(results.filter(r=>r.status===409).length,19);
 const winner=tokens[results.findIndex(r=>r.status===202)];
 assert.equal((await jobCall(job,'cancel',{token:winner})).status,200);
 await job.alarm();
 assert.equal((await jobCall(job,'start',{token:winner,payload})).status,409);
 for(const token of tokens.filter(t=>t!==winner).slice(0,4)){
  assert.equal((await jobCall(job,'start',{token,payload})).status,202);
  assert.equal((await jobCall(job,'cancel',{token})).status,200);
  await job.alarm();
 }
 assert.equal((await jobCall(job,'start',{token:tokens.at(-1),payload})).status,429);
});
test('late provider response after cancellation cannot resurrect or overwrite replacement job',async t=>{
 const storage=memory(),job=new MenuJob({storage},envWithQuota()),payload=jobInput(fixture());
 let release,entered;const pending=new Promise(resolve=>{release=resolve}),started=new Promise(resolve=>{entered=resolve});
 t.mock.method(globalThis,'fetch',async()=>{entered();await pending;return Response.json({choices:[{message:{content:JSON.stringify({recipes:recipes()})}}]})});
 await jobCall(job,'start',{payload});
 const running=tick(job,storage);await started;
 assert.equal((await jobCall(job,'cancel')).status,200);
 assert.equal((await jobCall(job,'start',{token:otherToken,payload})).status,202);
 // Simulate the alarm for the replacement firing while the old handler is busy.
 await storage.deleteAlarm();await job.alarm();release();await running;
 const current=await storage.get('job');
 assert.equal(current.token,otherToken);assert.equal(current.next,0);assert.equal(current.status,'queued');assert.ok(await storage.getAlarm()>0);
});

const pilotEnv=()=>({...envWithQuota(),STAGING_ORIGIN:'https://ladno-staging.example.workers.dev',STAGING_AI_ENABLED:'true',STAGING_PILOT_ID:'c'.repeat(32)});
test('pilot permits one weekly job even across cancellation and restart',async t=>{
 const calls=provider(t),storage=memory(),env=pilotEnv();
 let job=new MenuJob({storage},env);
 const base=jobInput(fixture());
 assert.equal((await jobCall(job,'start',{payload:base})).status,202);
 assert.equal((await jobCall(job,'start',{payload:base})).status,200);
 await tick(job,storage);
 assert.equal(calls(),1);
 assert.equal((await jobCall(job,'cancel')).status,200);
 job=new MenuJob({storage},env);
 const rejected=await jobCall(job,'start',{token:otherToken,payload:base});
 assert.equal(rejected.status,409);
 assert.equal((await rejected.json()).code,'PILOT_ALREADY_USED');
 await job.alarm();
 assert.equal(calls(),1);
});

test('pilot counts failed provider requests and stops before attempt 11 even after midnight',async t=>{
 const storage=memory(),env=pilotEnv();
 let now=Date.parse('2026-12-03T23:59:50Z'),calls=0;
 t.mock.method(Date,'now',()=>now);
 t.mock.method(globalThis,'fetch',async()=>{
  calls++;
  if([1,4,7,10].includes(calls))return Response.json({}, {status:503});
  return Response.json({choices:[{message:{content:JSON.stringify({recipes:recipes()})}}]});
 });
 let job=new MenuJob({storage},env);
 assert.equal((await jobCall(job,'start',{payload:jobInput(fixture())})).status,202);
 for(let i=0;i<10;i++){
  if(i===5){now+=20000;job=new MenuJob({storage},env)}
  await tick(job,storage);
 }
 assert.equal(calls,10);
 await job.alarm();
 const state=await (await jobCall(job,'status')).json();
 assert.equal(calls,10);
 assert.equal(state.status,'failed');
 assert.equal(state.code,'PILOT_CALL_LIMIT');
 assert.equal(state.canRetry,false);
 assert.equal((await jobCall(job,'retry')).status,409);
});

test('pausing after the first day stops scheduled pilot requests',async t=>{
 const calls=provider(t),storage=memory(),env=pilotEnv();
 const job=new MenuJob({storage},env);
 await jobCall(job,'start',{payload:jobInput(fixture())});
 await tick(job,storage);
 const paused=new MenuJob({storage}, {...env,STAGING_AI_ENABLED:'false'});
 await tick(paused,storage);
 assert.equal(calls(),1);
 const state=await (await jobCall(paused,'status')).json();
 assert.equal(state.code,'STAGING_PAUSED');
 assert.equal(state.canRetry,false);
});

test('paused owner pilot can read five validated days without arming another provider call',async t=>{
 const calls=provider(t),storage=memory();
 const active=pilotEnv();
 let limited=false;active.MENU_QUOTA=envWithQuota(()=>limited?Response.json({code:'DAILY_LIMIT'},{status:429}):Response.json({ok:true})).MENU_QUOTA;
 const rawToken=token,hashed=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(rawToken))).toString('hex');
 const job=new MenuJob({storage},active);
 await jobCall(job,'start',{token:hashed,payload:jobInput(fixture())});
 for(let i=0;i<5;i++)await tick(job,storage);
 const expected=(await storage.get('job')).accepted;
 limited=true;await tick(job,storage);limited=false;
 const paused={...active,ANYMODEL_API_KEY:undefined,STAGING_AI_ENABLED:'false',STAGING_PILOT_ONLY:'true',REQUIRE_TURNSTILE:'true',
  TURNSTILE_SITE_KEY:'synthetic-site-key',TURNSTILE_SECRET:'synthetic-secret',SESSION_SIGNING_KEY:'synthetic-signing-key-not-for-production'};
 const instance=new MenuJob({storage},paused);
 paused.MENU_JOB={idFromName:name=>{assert.equal(name,'pilot|'+active.STAGING_PILOT_ID);return name},get:()=>({fetch:(url,opts)=>instance.fetch(new Request(url,opts))})};
 const call=(action,body={token:rawToken},overrides={})=>worker.fetch(new Request(active.STAGING_ORIGIN+'/api/jobs/'+action,{method:'POST',headers:{Origin:active.STAGING_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify(body)}),{...paused,...overrides});
 await storage.deleteAlarm();
 const response=await call('status');
 assert.equal(response.status,200);
 const snapshot=await response.json();assert.equal(snapshot.done,5);assert.equal(snapshot.code,'DAILY_LIMIT');assert.deepEqual(snapshot.partial,expected);assert.equal(snapshot.result,undefined);
 assert.equal(await storage.getAlarm(),null);
 assert.equal((await call('status',{token:otherToken})).status,404);
 for(const action of ['start','retry','ack','cancel'])assert.equal((await call(action)).status,503);
 assert.equal((await call('status',{token:rawToken},{STAGING_PILOT_ID:undefined,STAGING_AI_ENABLED:'true'})).status,503);
 await instance.alarm();
 const terminal=await (await call('status')).json();
 assert.equal(terminal.code,'STAGING_PAUSED');assert.equal(terminal.pausedAfter,'DAILY_LIMIT');assert.equal(terminal.canRetry,false);
 assert.deepEqual(terminal.partial,expected);assert.ok((await storage.get('job')).base);
 assert.equal(calls(),5);
 const ready={...active,STAGING_PILOT_RESUME_ID:active.STAGING_PILOT_ID};
 const resumed=new MenuJob({storage},ready);
 const recovery={token:hashed},resetAt=(await storage.get('job')).resumeNotBefore;
 assert.ok(resetAt>Date.now());
 assert.equal((await jobCall(resumed,'retry',recovery)).status,409);
 t.mock.method(Date,'now',()=>resetAt+100);
 const notSelected=new MenuJob({storage},{...active,STAGING_PILOT_RESUME_ID:'f'.repeat(32)});
 assert.equal((await jobCall(notSelected,'retry',recovery)).status,409);
 const reserved=await storage.get('job');
 await storage.put('job',{...reserved,calls:9});
 assert.equal((await jobCall(resumed,'retry',recovery)).status,409);
 await storage.put('job',reserved);
 assert.equal((await jobCall(resumed,'retry',{token:otherToken})).status,404);
 assert.equal((await (await jobCall(resumed,'status',recovery)).json()).canRetry,true);
 assert.equal((await jobCall(resumed,'retry',recovery)).status,202);
 assert.equal((await jobCall(resumed,'retry',recovery)).status,409);
 for(let i=0;i<2;i++)await tick(resumed,storage);
 const complete=await (await jobCall(resumed,'status',recovery)).json();
 assert.equal(complete.status,'done');assert.equal(complete.done,7);assert.equal(calls(),7);
 assert.deepEqual(complete.result.plan.slice(0,15),expected.plan);
 assert.equal((await storage.get('job')).calls,reserved.calls+2);
});

test('weekly job repairs a rejected model response without restarting the week',async t=>{
 const storage=memory(),job=new MenuJob({storage},envWithQuota()),attempts=[];
 t.mock.method(globalThis,'fetch',async(_url,options)=>{
  const req=JSON.parse(options.body),input=JSON.parse(req.messages[1].content);
  attempts.push({day:input.profile.days[0],correction:input.correction});
  const day=recipes();
  if(attempts.length===1)day[0].ingredients={oats:225};
  return Response.json({choices:[{message:{content:JSON.stringify({recipes:day})}}]});
 });
 assert.equal((await jobCall(job,'start',{payload:jobInput(fixture())})).status,202);
 for(let i=0;i<8;i++)await tick(job,storage);
 const state=await (await jobCall(job,'status')).json();
 assert.equal(state.status,'done');
 assert.equal(state.result.plan.length,21);
 assert.deepEqual(attempts.map(x=>x.day),[0,0,1,2,3,4,5,6]);
 assert.match(attempts[1].correction,/maxPerMeal.*Ключ: oats\. Максимум: 110\./);
 assert.doesNotMatch(attempts[2].correction,/Ключ: oats/);
});

test('owner status retains the fixed reason after rejection and does not leak model output',async t=>{
 const storage=memory(),env=envWithQuota(),attempts=[];
 const job=new MenuJob({storage},env);
 t.mock.method(globalThis,'fetch',async(_url,options)=>{
  attempts.push(JSON.parse(JSON.parse(options.body).messages[1].content).correction);
  const day=recipes();day[0].ingredients={not_a_real_food:88};
  return Response.json({choices:[{message:{content:JSON.stringify({recipes:day,note:'PRIVATE_MODEL_TEXT'})}}]});
 });
 await jobCall(job,'start',{payload:jobInput(fixture())});
 for(let i=0;i<3;i++)await tick(job,storage);
 const state=await (await jobCall(new MenuJob({storage},env),'status')).json();
 assert.equal(state.status,'failed');
 assert.equal(state.code,'GENERATION_FAILED');
 assert.equal(state.failureReason,'INGREDIENT_UNAVAILABLE');
 assert.equal(state.done,0);
 assert.equal(state.canRetry,true);
 assert.match(attempts[1],/только ключи из текущего catalog/);
 assert.doesNotMatch(attempts[1]+JSON.stringify(state),/not_a_real_food|PRIVATE_MODEL_TEXT/);
});
test('public quota: keeps day one, waits for midnight UTC, then completes original job',async t=>{
 const start=Date.parse('2026-12-10T20:00:00Z');
 t.mock.timers.enable({apis:['Date'],now:start});
 const calls=provider(t),storage=memory(),qStore=memory(), env={ANYMODEL_API_KEY:'synthetic-provider-key',DAILY_AI_LIMIT:'7'};
 const quota=new MenuQuota({storage:qStore},env);
 env.MENU_QUOTA={idFromName:name=>name,get:name=>{assert.equal(name,'global');return {fetch:(url,opts)=>quota.fetch(new Request(url,opts))}}};
 for(let i=0;i<6;i++){
  const id='unrelated-'+i;
  for(const action of ['reserve','release']) assert.equal((await quota.fetch(new Request('https://quota.internal/'+action,{method:'POST',body:JSON.stringify({id,ip:'other'})}))).status,200);
 }
 const payload=jobInput(fixture());
 let job=new MenuJob({storage},env);
 assert.equal((await jobCall(job,'start',{payload})).status,202);
 await job.alarm();t.mock.timers.tick(1001);await job.alarm();
 let state=await (await jobCall(job,'status')).json();
 assert.equal(state.done,1);assert.equal(state.partial.plan.length,3);assert.equal(state.code,'DAILY_LIMIT');
 assert.equal(state.retryAt,Date.parse('2026-12-11T00:00:01Z'));assert.equal(calls(),1);
 job=new MenuJob({storage},env);
 assert.equal((await jobCall(job,'start',{payload})).status,200);
 t.mock.timers.setTime(state.retryAt-1);await job.alarm();assert.equal(calls(),1);
 t.mock.timers.tick(1);
 for(let i=0;i<6;i++){await job.alarm();t.mock.timers.tick(1001)}
 state=await (await jobCall(job,'status')).json();
 assert.equal(state.status,'done');assert.equal(state.done,7);assert.equal(calls(),7);assert.equal(state.result.plan.length,21);
});
