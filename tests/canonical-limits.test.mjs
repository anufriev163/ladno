import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createServer} from '../server.mjs';
import {MenuQuota} from '../worker.mjs';

const source=readFileSync(new URL('../worker.mjs',import.meta.url),'utf8');
const {validInput,ingredientLimit,ids,expandedCatalog}=new Function(source.slice(0,source.indexOf('const ORIGIN='))+'\nreturn {validInput,ingredientLimit,ids,expandedCatalog};')();
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const cap={mode:'generate',foodIds:new Set([...ids,...Object.keys(expandedCatalog)]),customProducts:true,zeroBudget:true,weeklyPackageBudget:true,recipeSteps:true};
const seed={quizV2:true,profileFlowV1:true,profileComplete:true,recipeV4:true,recipeV5:true,wishesV1:true,wishesV2:true,weekFlowV2:true,view:'plan',store:'Пятёрочка',storeChoices:['Пятёрочка'],adults:1,budget:4500,days:[0,1,2,3,4,5,6],meals:['Завтрак','Обед','Ужин'],equipment:['Плита'],diet:'Без ограничений',allergies:[],dislikes:[],style:'Разнообразие'};
function payload(overrides={},options={}){
 const app={innerHTML:'',addEventListener(){}};
 return new Function('document','localStorage','location','window','cap','requestOptions',js+'\nreturn buildAIRequest("",100000,cap,requestOptions);')({querySelector:()=>app},{getItem:()=>JSON.stringify({...seed,...overrides}),setItem(){}},{hostname:'anufriev163.github.io',origin:'https://anufriev163.github.io'},{scrollTo(){}},cap,options);
}
for(let n=1;n<=7;n++)for(const diet of ['Без ограничений','Веганское','Без мяса','Низкоуглеводное'])for(const allergies of [[],['Молоко']]){
 test('canonical portions / '+n+' days / '+diet+' / '+(allergies[0]||'none'),()=>{
  const data=payload({days:seed.days.slice(0,n),diet,allergies});
  assert.ok(validInput(data));
  for(const id of Object.keys(data.catalog))for(const k of ['servingQuantityLimits','dailyQuantityLimits','quantityLimits']){
   assert.ok(data.profile[k][id]<=ingredientLimit(id,k,n),id+' / '+k);
  }
 });
}
test('rejects forged limits, noninteger packages and personal data',()=>{
 const data=payload();
 for(const kind of ['servingQuantityLimits','dailyQuantityLimits','quantityLimits']){
  const forged=structuredClone(data);forged.profile[kind].rice=ingredientLimit('rice',kind,7)+1;assert.equal(validInput(forged),false);
 }
 const fractional=structuredClone(data);fractional.catalog.rice.package=1.5;assert.equal(validInput(fractional),false);
 const personal=structuredClone(data);personal.profile.personal={age:21,height:180,weight:75,activity:'ordinary',adultOnly:true};assert.equal(validInput(personal),false);
 const fractionalLimit=structuredClone(data);fractionalLimit.profile.servingQuantityLimits.rice=1.5;assert.equal(validInput(fractionalLimit),false);
});
test('retired Railway cannot generate or expose unlisted files',async t=>{
 const server=createServer();
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 const health=await fetch(base+'/version');assert.equal(health.status,200);assert.equal((await health.json()).ready,false);
 for(const path of ['/api/menu','/api/session','/api/jobs/start','/api/jobs/status']){
  const response=await fetch(base+path,{method:'POST',headers:{Origin:'https://anufriev163.github.io','Content-Type':'application/json'},body:'{}'});
  assert.equal(response.status,410);assert.equal((await response.json()).code,'LEGACY_API_DISABLED');
 }
 for(const path of ['/server.mjs','/worker.mjs','/.env','/README.md','/package.json']){
  const response=await fetch(base+path);assert.equal(response.status,404);
 }
 const page=await fetch(base+'/');assert.equal(page.status,200);assert.match(page.headers.get('content-type'),/text\/html/);await page.text();
 const head=await fetch(base+'/',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
 const wrong=await fetch(base+'/',{method:'POST'});assert.equal(wrong.status,405);
});

test('auxiliary limits do not charge generation quota',async()=>{
 const state=new Map();
 const storage={transaction:async fn=>fn({get:async k=>structuredClone(state.get(k)),put:async(k,v)=>state.set(k,structuredClone(v))})};
 const q=new MenuQuota({storage},{DAILY_AI_LIMIT:'1'});
 const ip='a'.repeat(64);
 const aux=kind=>q.fetch(new Request('https://quota.internal/aux',{method:'POST',body:JSON.stringify({kind,ip})}));
 for(let i=0;i<6;i++)assert.equal((await aux('session')).status,200);
 const blocked=await aux('session');assert.equal(blocked.status,429);assert.equal((await blocked.json()).code,'AUX_RATE_LIMIT');
 assert.equal(state.has('state'),false);
 const reserve=()=>q.fetch(new Request('https://quota.internal/reserve',{method:'POST',body:JSON.stringify({id:'job_test_1234',ip})}));
 assert.equal((await reserve()).status,200);
 assert.equal(state.get('state').used,1);
});

test('a kitchen without heating does not offer raw rice or meat to the model',()=>{
 for(const equipment of [[],['Блендер']]){
  const data=payload({equipment});
  assert.ok(validInput(data));
  for(const id of ['rice','chicken','egg','user_001rky2m'])assert.equal(Object.hasOwn(data.catalog,id),false,id);
  assert.ok(Object.hasOwn(data.catalog,'apple'));
 }
 const cooked=payload({equipment:['Микроволновка']});
 assert.ok(validInput(cooked));assert.ok(Object.hasOwn(cooked.catalog,'rice'));
});

test('checking an older saved job can rebuild its previous catalog',()=>{
 const old=payload({equipment:[]},{keepPreviousCatalog:true});
 assert.ok(validInput(old));assert.ok(Object.hasOwn(old.catalog,'rice'));
 assert.ok(!Object.hasOwn(payload({equipment:[]}).catalog,'rice'));
});

test('the 10,000-ruble plan for four people passes the server input contract',()=>{
 const data=payload({adults:4,budget:10000,meals:['Завтрак','Обед','Ужин','Перекусы']});
 assert.ok(validInput(data));
 assert.equal(data.profile.days.length,7);
 assert.equal(data.profile.servings,4);
 assert.equal(data.profile.budget,10000);
});
