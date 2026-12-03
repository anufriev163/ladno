import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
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

const engineName=process.argv[2]||'chromium';
const engines=new Map([['chromium',chromium],['webkit',webkit]]);
const engine=engines.get(engineName);
assert.ok(engine,'Expected chromium or webkit');

const isolated=process.argv.includes('--isolated');
const paused=process.argv.includes('--paused');
assert.ok(!paused||isolated,'--paused requires --isolated');
const stageConfig=isolated?await readFile(new URL('../wrangler.staging.toml',import.meta.url),'utf8'):'';
const stageOrigin=stageConfig.match(/^STAGING_ORIGIN = "([^"]+)"$/m)?.[1];
if(isolated)assert.ok(stageOrigin,'Build and configure the isolated frontend');
const origin=stageOrigin||'https://anufriev163.github.io';
const diagnosticKey='local-staging-diagnostic-key';
let providerCalls=0,unexpectedCalls=0,verificationCalls=0,catalogCalls=0;
// Wrangler 4.170 bundles Miniflare 5, whose constructor takes structured options.
const mf=new Miniflare(convertV4MiniflareOptions({
 modules:true,scriptPath:fileURLToPath(new URL('../worker.mjs',import.meta.url)),
 compatibilityDate:'2025-09-01',cf:false,
 durableObjects:{MENU_QUOTA:{className:'MenuQuota',useSQLite:true},MENU_JOB:{className:'MenuJob',useSQLite:true}},
 bindings:{...(isolated?{STAGING_ORIGIN:stageOrigin,STAGING_AI_ENABLED:paused?'false':'true'}:{}),REQUIRE_TURNSTILE:'true',TURNSTILE_SITE_KEY:'local-synthetic-site-key',TURNSTILE_SECRET:'local-synthetic-secret',SESSION_SIGNING_KEY:'local-synthetic-signing-key-not-for-production',MENU_TEST_KEY:diagnosticKey,ANYMODEL_API_KEY:'local-synthetic-provider-key',DAILY_AI_LIMIT:'50',DAILY_TEST_AI_LIMIT:'12',MAX_ACTIVE_AI:'4'},
 outboundService:async request=>{
  if(request.url==='https://challenges.cloudflare.com/turnstile/v0/siteverify'&&request.method==='POST'){
   verificationCalls++;return Response.json({success:true,hostname:new URL(origin).hostname,action:'menu'});
  }
  if(isolated&&request.url.startsWith('https://world.openfoodfacts.org/api/v3/taxonomy_suggestions?')&&request.method==='GET'){
   catalogCalls++;assert.equal(new URL(request.url).searchParams.get('string'),'тестовая крупа');return Response.json({suggestions:['Тестовая крупа']});
  }
  if(request.url!=='https://anymodel.org/v1/chat/completions'||request.method!=='POST'){unexpectedCalls++;return new Response('Blocked external request',{status:503})}
  const body=await request.json();assert.equal(body.model,'claude-haiku-5-5');assert.equal(request.headers.get('authorization'),'Bearer local-synthetic-provider-key');
  providerCalls++;await delay(1200);
  return Response.json({choices:[{message:{content:JSON.stringify({recipes:recipes()})}}]});
 }
}));

async function checkBetaFeedback(page){
 const feedback=page.getByRole('region',{name:'Обратная связь о бете'});
 await feedback.waitFor();
 const oldLength=trace.length;
 await page.evaluate(()=>{window.copied=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied.push(text)}}})});
 await feedback.getByRole('button',{name:'Скопировать вопросы'}).click();
 await feedback.getByText('Вопросы скопированы.').waitFor();
 const copied=await page.evaluate(()=>window.copied);
 assert.equal(copied.length,1);assert.match(copied[0],/без подсказок/);
 assert.doesNotMatch(copied[0],/Молоко|4500|Без мяса|тестовая крупа/i);
 await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('clipboard denied')}});
 await feedback.getByRole('button',{name:'Скопировать вопросы'}).click();
 await feedback.getByText('Выделили текст: скопируйте его вручную.').waitFor();
 const field=feedback.getByRole('textbox',{name:'Шаблон отзыва'});
 assert.equal(await field.inputValue(),copied[0]);assert.equal(await field.getAttribute('readonly'),'');
 assert.equal(trace.length,oldLength);
}

const appUrl=origin+(isolated?'/':'/ladno/');
const api=stageOrigin||'https://ladno.anufrievdenis1996-4f6.workers.dev';
const html=await readFile(new URL(isolated?'../.staging-build/index.html':'../index.html',import.meta.url),'utf8');
const catalog=await readFile(new URL(isolated?'../.staging-build/catalog-prices.json':'../catalog-prices.json',import.meta.url),'utf8');
let browser,page,starts=0,acks=0,lostStart=false;const trace=[],errors=[],unexpectedBrowserHosts=[];
try{
 browser=await engine.launch({headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ru-RU',serviceWorkers:'block'});
 // No route.continue(): browser and Worker are isolated from real services.
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),method=request.method();
  if(request.url()===appUrl&&method==='GET')return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});
  if(request.url()===(isolated?origin+'/catalog-prices.json':'https://raw.githubusercontent.com/anufriev163/ladno/main/catalog-prices.json')&&method==='GET')return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:catalog});
  if(url.origin!==api){if(isolated)unexpectedBrowserHosts.push(url.hostname);return route.abort()}
  const headers=await request.allHeaders();
  // Forward only the headers the application API needs. Avoid stale browser
  // content lengths, transfer encoding and host metadata in local dispatch.
  const forward={'CF-Connecting-IP':'203.0.113.1',...(isolated?(headers.origin?{Origin:headers.origin}:{}):{Origin:origin})};
  for(const name of ['content-type','x-menu-session','access-control-request-method','access-control-request-headers'])if(headers[name])forward[name]=headers[name];
  const response=await mf.dispatchFetch((stageOrigin||'https://local.test')+url.pathname+url.search,{method,headers:forward,...(method==='POST'?{body:request.postData()}: {})});
  let code=null;try{const data=await response.clone().json();code=typeof data.code==='string'&&/^[A-Z_]{1,50}$/.test(data.code)?data.code:null}catch{}
  trace.push({method,path:url.pathname,status:response.status,code});
  if(url.pathname==='/api/jobs/start'&&method==='POST'){
   starts++;assert.equal(response.status,202);
   if(!lostStart){lostStart=true;await response.body?.cancel();return route.abort('failed')}
  }
  if(url.pathname==='/api/jobs/ack'&&method==='POST'){assert.equal(response.status,200);acks++}
  const responseHeaders=Object.fromEntries(response.headers);delete responseHeaders['content-length'];delete responseHeaders['content-encoding'];delete responseHeaders['transfer-encoding'];
  return route.fulfill({status:response.status,headers:responseHeaders,body:Buffer.from(await response.arrayBuffer())});
 });
 page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  // Stub only the external widget; the real app still obtains a signed session from Worker.
  window.turnstile={render(host,options){queueMicrotask(()=>options.callback('local-synthetic-turnstile-token'));return 'local-widget'},remove(){}};
 });
 await page.goto(appUrl);
 // Repeat the first-time mobile flow with empty storage, not a pre-completed profile.
 const next=()=>page.locator('[data-act="next"]').click();
 await page.getByRole('button',{name:'Начать',exact:true}).click();
 await page.getByRole('heading',{name:'На сколько человек готовим?'}).waitFor();
 await next();
 await page.locator('[data-key="healthRestriction"][data-val="Нет"]').click();
 await next();
 await page.locator('[data-key="allergies"][data-val="Молоко"]').click();
 await next();
 await page.locator('[data-key="diet"][data-val="Без мяса"]').click();
 await next();
 await page.getByRole('heading',{name:'Какая техника есть дома?'}).waitFor();
 await next();
 await page.locator('[data-key="storeChoices"][data-val="Пятёрочка"]').click();
 await page.getByRole('button',{name:'Сохранить профиль',exact:true}).click();
 await page.getByRole('heading',{name:'На какие дни готовим?'}).waitFor();
 await next();
 if(isolated){
  await page.getByRole('searchbox',{name:'Найти продукт'}).fill('тестовая крупа');
  await page.getByRole('button',{name:'Поискать в Open Food Facts'}).click();
  await page.getByRole('button',{name:'Тестовая крупа',exact:true}).waitFor();
  assert.equal(catalogCalls,1);
 }
 await page.locator('[data-act="skip-week-preferences"]').click();
 await page.locator('#budget-amount').fill('4500');
 await page.locator('[data-act="next"]').click();
 if(paused){
  await page.getByRole('heading',{name:'подбор пока недоступен'}).waitFor();
  await page.getByText('Анкета осталась на этом устройстве.',{exact:false}).waitFor();
  assert.equal(starts,0);assert.equal(providerCalls,0);assert.equal(verificationCalls,0);
  assert.equal(trace.filter(x=>x.method==='POST').length,0);
  await page.getByRole('button',{name:'Открыть настройки'}).click();
  await checkBetaFeedback(page);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).profileComplete),true);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpectedBrowserHosts,[]);
  console.log(JSON.stringify({browser:engineName,paused,profilePreserved:true,feedbackLocal:true,providerCalls},null,2));
 }else{
  await page.locator('#generation-status').waitFor();
  await page.waitForFunction(()=>{try{return JSON.parse(localStorage.getItem('ladno-server-job-v1'))?.confirmed===true}catch{return false}},null,{timeout:30000});
  const recovery=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-server-job-v1')));
  assert.equal(starts,1);assert.equal(lostStart,true);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('[data-act="resume-week"]').click();
  await page.locator('.plan-page .meal-open').first().waitFor({timeout:60000});
  const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')));
  assert.equal(state.source,'ai');assert.equal(state.profileComplete,true);assert.deepEqual(state.allergies,['Молоко']);assert.equal(state.diet,'Без мяса');assert.equal(state.plan.length,21);assert.equal(state.aiRecipes.length,21);
  await page.waitForFunction(()=>!localStorage.getItem('ladno-server-job-v1'));
  assert.equal(starts,1);assert.equal(acks,1);assert.equal(providerCalls,7);assert.equal(verificationCalls,1);assert.equal(unexpectedCalls,0);
  const afterAck=await mf.dispatchFetch((stageOrigin||'https://local.test')+'/api/jobs/status',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.1'},body:JSON.stringify({token:recovery.token})});
  assert.equal(afterAck.status,404);
  for(const day of await page.locator('.week-day:not(:disabled)').all()){
   await day.click();assert.equal(await page.locator('.meal-open').count(),3);
  }
  await page.locator('nav [data-val="shopping"]').click();
  const checkbox=page.locator('input[data-check="oats"]');await checkbox.check();
  await page.reload({waitUntil:'domcontentloaded'});assert.equal(await checkbox.isChecked(),true);
  await page.getByRole('button',{name:'Настройки',exact:true}).click();
  if(isolated)await checkBetaFeedback(page);
  else assert.equal(await page.getByRole('region',{name:'Обратная связь о бете'}).count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpectedBrowserHosts,[]);
  console.log(JSON.stringify({browser:engineName+' mobile viewport',isolated,days:7,slots:21,starts,acks,mockProviderCalls:providerCalls,mockCatalogCalls:catalogCalls,lostStartRecovered:true,reloadResumed:true,purchasePersisted:true,freshOnboarding:true,externalRequests:0},null,2));
 }
}catch(error){
 console.error(JSON.stringify({trace,starts,acks,providerCalls,verificationCalls,unexpectedCalls,unexpectedBrowserHosts,pageErrors:errors,ui:page?await page.locator('main').innerText({timeout:3000}).catch(()=>null):null},null,2));
 throw error;
}finally{await browser?.close();await mf.dispose()}
