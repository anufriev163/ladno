import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import worker,{MenuQuota} from '../worker.mjs';
const origin='https://anufriev163.github.io';
const source=readFileSync(new URL('../worker.mjs',import.meta.url),'utf8');
const {validInput,validateGenerated,excludedIngredients,ids,expandedCatalog,providerBody}=new Function(source.slice(0,source.indexOf('const ORIGIN='))+'\nreturn {validInput,validateGenerated,excludedIngredients,ids,expandedCatalog,providerBody};')();
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const cap={mode:'generate',base:'https://test.example',foodIds:new Set([...ids,...Object.keys(expandedCatalog)]),customProducts:true,zeroBudget:true,weeklyPackageBudget:true,recipeSteps:true};
const seed={quizV2:true,profileFlowV1:true,profileComplete:true,recipeV4:true,recipeV5:true,wishesV1:true,wishesV2:true,weekFlowV2:true,view:'plan',store:'Пятёрочка',storeChoices:['Пятёрочка'],adults:1,budget:4500,days:[0,1,2,3,4,5,6],meals:['Завтрак','Обед','Ужин'],equipment:['Плита'],diet:'Без ограничений',allergies:[],dislikes:[],style:'Разнообразие'};
function client(overrides={}){
 const app={innerHTML:'',addEventListener(){}};
 const state={...seed,...overrides};
 return new Function('document','localStorage','location','window','cap',js+'\nreturn {payload:()=>buildAIRequest("",100000,cap),familyIssue,run:(transport,resume)=>generateWeeklyParts(cap,null,transport,()=>{},resume)};')({querySelector:()=>app},{getItem:()=>JSON.stringify(state),setItem(){}},{hostname:'anufriev163.github.io',origin},{scrollTo(){}},cap);
}
const diets=['Без ограничений','Сбалансированное','Веганское','Вегетарианское','Без мяса','Низкоуглеводное','Высокобелковое','Высокоуглеводное'];
for(const diet of diets)for(const allergies of [[],['Молоко'],['Глютен'],['Рыба']])for(const budget of [0,4500,20000]){
 test('profile '+diet+' / '+(allergies.join(',')||'none')+' / '+budget,()=>{
  const data=client({diet,allergies,budget,customLikes:['Авокадо','несуществующий продукт']}).payload();
  assert.ok(validInput(data));assert.equal(data.profile.personal,null);
  assert.ok(Object.keys(data.catalog).every(id=>ids.has(id)||Object.hasOwn(expandedCatalog,id)));
  const blocked=excludedIngredients(data.profile,data.catalog);
  assert.ok(Object.keys(data.catalog).every(id=>!blocked.has(id)));
 });
}
test('family profiles and unknown allergens',()=>{
 const family=client({adults:2,children:1,childDetails:[{age:'6–9 лет',portion:.75}]});
 assert.equal(family.familyIssue(),'');assert.equal(family.payload().profile.servings,2.75);
 assert.ok(validInput(family.payload()));
 assert.ok(client({customAllergies:['неизвестный аллерген']}).familyIssue());
 const data=client().payload();data.profile.allergies=['неизвестный аллерген'];assert.equal(validInput(data),false);
});
function fixture(){
 const catalog={rice:{name:'Рис',price:150,package:800,unit:'г'},milk:{name:'Молоко',price:120,package:900,unit:'мл'}};
 const limits={rice:120,milk:200};
 return {mode:'generate',recipeSteps:true,catalog,profile:{adults:1,children:0,servings:1,budget:1500,days:[1],meals:['Обед'],store:'Пятёрочка',goal:'Обычное питание',diet:'Веганское',style:'Разнообразие',stores:['Пятёрочка'],equipment:['Плита'],allergies:[],likes:[],customDislikes:[],dislikes:[],dislikeNames:[],pantry:[],weeklyExtras:[],weeklyExtrasKnownCost:0,weeklyExtrasUnknownPrices:0,quantityLimits:limits,dailyQuantityLimits:limits,servingQuantityLimits:limits},requestId:'test-request-0001'};
}
const recipe={name:'Рис',type:'Обед',time:20,ingredients:{rice:80},steps:[{action:'boil',ids:['rice','water']}]};
const plan={recipes:[recipe],plan:[{day:1,meal:'Обед',id:0}]};
test('server rejects forged ingredient names, diet violations, and over-budget menus',()=>{
 const data=fixture();assert.ok(validInput(data));assert.ok(validateGenerated(plan,data));
 assert.equal(validInput({...data,catalog:{...data.catalog,rice:{...data.catalog.rice,name:'Молоко'}}}),false);
 assert.equal(validateGenerated({...plan,recipes:[{...recipe,ingredients:{milk:80},steps:[{action:'serve',ids:['milk']}]}]},data),null);
 assert.equal(validateGenerated(plan,{...data,profile:{...data.profile,budget:0}}),null);
 const repaired=validateGenerated({...plan,recipes:[{...recipe,steps:[{action:'serve',ids:['rice']},{action:'boil',ids:['rice','water']}]}]},data);
 assert.equal(repaired.recipes[0].steps[0].action,'boil');
});
test('weekly generation resumes after quota failure',async()=>{
 const app=client({diet:'Без мяса',allergies:['Молоко']});
 const resume={},seen=[];
 const transport=async(correction,timeout,signal,capability,part)=>{
  const day=part.profile.days[0];seen.push(day);
  if(day===3&&seen.filter(x=>x===3).length===1)throw Object.assign(Error('DAILY_LIMIT'),{status:429});
  const foods=[['Завтрак','oats',50],['Обед','rice',50],['Ужин','potato',100]];
  const recipes=foods.map(([type,id,n])=>({name:part.catalog[id].name,type,time:20,equipment:['Плита'],ingredients:{[id]:n},method:'Отварите до полной готовности: '+part.catalog[id].name+'.',steps:[{action:'boil',ids:[id,'water']}],verifiedSteps:true}));
  const raw={recipes,plan:recipes.map((r,id)=>({day,meal:r.type,id})),note:''};
  assert.ok(validateGenerated(raw,part));return raw;
 };
 await assert.rejects(app.run(transport,resume),/DAILY_LIMIT/);
 assert.equal(resume.next,3);assert.deepEqual(seen,[0,1,2,3]);
 const result=await app.run(transport,resume);
 assert.deepEqual(seen,[0,1,2,3,3,4,5,6]);assert.equal(result.plan.length,21);assert.ok(result.cost<=4500);assert.equal(resume.next,0);
});
function storage(){
 const data=new Map();
 return {transaction:async fn=>fn({get:async k=>structuredClone(data.get(k)),put:async(k,v)=>data.set(k,structuredClone(v))})};
}
test('quota enforces concurrency, release, duplicate ids and daily limit',async()=>{
 const q=new MenuQuota({storage:storage()},{DAILY_AI_LIMIT:'2',MAX_ACTIVE_AI:'1'});
 const call=(path,id,ip='a')=>q.fetch(new Request('https://quota.internal/'+path,{method:'POST',body:JSON.stringify({id,ip})}));
 assert.equal((await call('reserve','one')).status,200);
 const busy=await call('reserve','two','b');assert.equal(busy.status,429);assert.equal((await busy.json()).code,'BUSY');
 assert.equal((await call('release','one')).status,200);
 assert.equal((await call('reserve','one')).status,409);
 assert.equal((await call('reserve','two','b')).status,200);
 await call('release','two','b');
 const limit=await call('reserve','three');assert.equal(limit.status,429);assert.equal((await limit.json()).code,'DAILY_LIMIT');
});
test('Turnstile verification is required; signed sessions are IP-bound and diagnostics isolated',async t=>{
 let upstream=0;
 t.mock.method(globalThis,'fetch',async(url)=>{
  if(String(url).includes('/siteverify'))return Response.json({success:true,hostname:'anufriev163.github.io',action:'menu'});
  upstream++;return Response.json({choices:[{message:{content:JSON.stringify({recipes:[recipe]})}}]});
 });
 const namespaces=[];
 const env={ANYMODEL_API_KEY:'synthetic-provider-key',REQUIRE_TURNSTILE:'true',TURNSTILE_SECRET:'synthetic-turnstile-secret',TURNSTILE_SITE_KEY:'synthetic-site-key',SESSION_SIGNING_KEY:'synthetic-signing-secret-not-for-production',MENU_TEST_KEY:'synthetic-test-secret',MENU_QUOTA:{idFromName:name=>{namespaces.push(name);return name},get:()=>({fetch:async()=>Response.json({ok:true})})}};
 const request=(path,body,headers={},ip='203.0.113.1')=>worker.fetch(new Request('https://test.example'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':ip,...headers},body:JSON.stringify(body)}),env);
 const data=fixture();
 assert.equal((await request('/api/menu',data)).status,403);assert.equal(upstream,0);
 const login=await request('/api/session',{token:'synthetic-token'});assert.equal(login.status,200);
 const {session}=await login.json();assert.ok(session);
 assert.equal((await request('/api/menu',data,{'X-Menu-Session':session},'203.0.113.2')).status,403);
 assert.equal((await request('/api/menu',data,{'X-Menu-Session':session.slice(0,-1)+(session.endsWith('0')?'1':'0')})).status,403);
 assert.equal((await request('/api/menu',data,{'X-Menu-Session':session})).status,200);
 assert.equal((await request('/api/menu',data,{'X-Menu-Test-Key':'wrong'})).status,403);
 assert.equal((await request('/api/menu',data,{'X-Menu-Test-Key':env.MENU_TEST_KEY})).status,200);
 assert.deepEqual(namespaces,['aux-session','global','diagnostic']);assert.equal(upstream,2);
});

test('DeepSeek Flash on staging and Haiku on production preserve bounded JSON generation',()=>{
 const data=fixture();
 const body=providerBody(data,data.profile,data.catalog,[]);
 assert.equal(body.model,'claude-haiku-5-5');
 const staged=providerBody(data,data.profile,data.catalog,[],{STAGING_ORIGIN:'https://ladno-staging.example.workers.dev'});
 assert.equal(staged.model,'ds/deepseek-v4.1-flash');
 assert.deepEqual({...staged,model:body.model},body);
 assert.deepEqual(body.thinking,{type:'disabled'});
 assert.equal(Object.hasOwn(body,'reasoning_effort'),false);
 assert.deepEqual(body.response_format,{type:'json_object'});
 assert.equal(body.stream,false);
 assert.equal(body.max_tokens,1600);
 const input=JSON.parse(body.messages[1].content);
 assert.equal(input.catalog.rice.maxPerMeal,120);
 assert.equal(input.catalog.rice.maxPerDay,120);
 assert.equal(body.messages[0].role,'system');
 assert.match(body.messages[0].content,/JSON/);
});
