import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

function fixture(){
 const catalog={oats:{name:'Овсяные хлопья',price:100,package:500,unit:'г'},rice:{name:'Рис',price:150,package:800,unit:'г'},potato:{name:'Картофель',price:80,package:1000,unit:'г'}};
 const limits={oats:110,rice:120,potato:300},weekly={oats:650,rice:650,potato:2200};
 return {mode:'generate',recipeSteps:true,catalog,profile:{adults:1,children:0,servings:1,budget:4500,days:[0,1,2,3,4,5,6],meals:['Завтрак','Обед','Ужин'],store:'Пятёрочка',goal:'Обычное питание',diet:'Без мяса',style:'Разнообразие',stores:['Пятёрочка'],equipment:['Плита'],allergies:['Молоко'],likes:[],customDislikes:[],dislikes:[],dislikeNames:[],pantry:[],weeklyExtras:[],weeklyExtrasKnownCost:0,weeklyExtrasUnknownPrices:0,quantityLimits:weekly,dailyQuantityLimits:limits,servingQuantityLimits:limits},requestId:'test-request-0001'};
}
function recipes(){
 return [['Завтрак','oats',50],['Обед','rice',50],['Ужин','potato',100]].map(([type,id,n])=>({name:'Блюдо',type,time:20,ingredients:{[id]:n},steps:[{action:'boil',ids:[id,'water']}]}));
}

const origin='https://anufriev163.github.io';
const diagnosticKey='local-staging-diagnostic-key';
let providerCalls=0,unexpectedCalls=0,redirectedCalls=0;
// Wrangler 4.170 bundles Miniflare 5, whose constructor takes structured options.
const mf=new Miniflare(convertV4MiniflareOptions({
 modules:true,scriptPath:fileURLToPath(new URL('../worker.mjs',import.meta.url)),
 compatibilityDate:'2025-09-01',cf:false,
 durableObjects:{MENU_QUOTA:{className:'MenuQuota',useSQLite:true},MENU_JOB:{className:'MenuJob',useSQLite:true}},
 bindings:{REQUIRE_TURNSTILE:'true',TURNSTILE_SITE_KEY:'local-synthetic-site-key',TURNSTILE_SECRET:'local-synthetic-secret',SESSION_SIGNING_KEY:'local-synthetic-signing-key-not-for-production',MENU_TEST_KEY:diagnosticKey,ANYMODEL_API_KEY:'local-synthetic-provider-key',DAILY_AI_LIMIT:'50',DAILY_TEST_AI_LIMIT:'12',MAX_ACTIVE_AI:'4'},
 outboundService:async request=>{
  if(request.url==='https://challenges.cloudflare.com/turnstile/v0/siteverify'||new URL(request.url).hostname==='world.openfoodfacts.org'){
   redirectedCalls++;return new Response(null,{status:307,headers:{Location:'https://redirect-target.invalid/'}});
  }
  if(request.url!=='https://anymodel.org/v1/chat/completions'||request.method!=='POST'){unexpectedCalls++;return new Response('Blocked external request',{status:503})}
  const body=await request.json();assert.equal(body.model,'ds/deepseek-v4.1-flash');assert.equal(request.headers.get('authorization'),'Bearer local-synthetic-provider-key');
  providerCalls++;
  return Response.json({choices:[{message:{content:JSON.stringify({recipes:recipes()})}}]});
 }
}));
const token=randomBytes(32).toString('hex'),other=randomBytes(32).toString('hex');
const call=async(action,body={},key=diagnosticKey)=>{
 const response=await mf.dispatchFetch('https://local.test/api/jobs/'+action,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.1',...(key?{'X-Menu-Test-Key':key}:{})},body:JSON.stringify({token,...body})});
 return {status:response.status,data:await response.json()};
};
try{
 const version=await mf.dispatchFetch('https://local.test/version',{headers:{Origin:origin}});
 const capabilities=await version.json();
 assert.equal(version.status,200);assert.equal(capabilities.ready,true);assert.ok(capabilities.capabilities.includes('durable-weekly-jobs'));
 const redirectedSession=await mf.dispatchFetch('https://local.test/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.1'},body:JSON.stringify({token:'local-synthetic-turnstile-token'})});
 assert.equal(redirectedSession.status,503);assert.equal((await redirectedSession.json()).code,'VERIFY_UNAVAILABLE');
 const redirectedCatalog=await mf.dispatchFetch('https://local.test/api/products?q='+encodeURIComponent('овсянка'),{headers:{Origin:origin,'CF-Connecting-IP':'203.0.113.1'}});
 assert.equal(redirectedCatalog.status,503);assert.equal(redirectedCalls,2);
 assert.equal((await call('start',{payload:fixture()},null)).status,403);
 assert.equal(providerCalls,0);
 assert.equal((await call('start',{payload:fixture()})).status,202);
 assert.equal((await call('start',{payload:fixture()})).status,200);
 assert.equal((await call('status',{token:other})).status,404);
 let previous=0,state;
 for(let i=0;i<45;i++){
  const result=await call('status');assert.equal(result.status,200);
  state=result.data;assert.equal(state.total,7);assert.ok(Number.isInteger(state.done)&&state.done>=previous&&state.done<=7);
  previous=state.done;
  assert.notEqual(state.status,'failed',JSON.stringify(state));
  if(state.status==='done')break;
  await delay(1000);
 }
 assert.equal(state?.status,'done',JSON.stringify(state));assert.equal(state.done,7);assert.equal(state.result.plan.length,21);
 assert.equal(providerCalls,7);assert.equal(unexpectedCalls,0);
 assert.equal((await call('ack')).status,200);
 assert.equal((await call('status')).status,404);
 assert.equal((await call('start',{payload:fixture()})).status,409);
 console.log(JSON.stringify({runtime:'workerd / Miniflare',sqlite:true,days:7,slots:21,mockProviderCalls:providerCalls,duplicateStart:true,unauthorizedStartRejected:true,foreignTokenRejected:true,ackCleanup:true,redirectsRejected:true,externalRequests:0},null,2));
}finally{await mf.dispose()}
