import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash,randomBytes} from 'node:crypto';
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
const quick=process.argv.includes('--quick');
const desktop=process.argv.includes('--desktop');
const versionOffline=process.argv.includes('--version-offline');
assert.ok(!versionOffline||isolated&&paused,'Version outage simulation requires a paused isolated build');
assert.ok(!desktop||isolated&&paused,'Desktop scenario expects a paused isolated build');
const pilot=process.argv.includes('--pilot');
const recover=process.argv.includes('--recover');
const quotaWait=process.argv.includes('--quota-wait');
assert.ok(!quotaWait||!isolated,'Use --quota-wait with the public frontend');
const tabletPresets=new Map([
 ['ipad-portrait',{width:768,height:1024}],
 ['ipad-landscape',{width:1024,height:768}],
 ['android-portrait',{width:800,height:1280}],
 ['android-landscape',{width:1280,height:800}]
]);
const tabletOption=process.argv.find(arg=>arg.startsWith('--tablet='));
const tablet=tabletOption?.slice('--tablet='.length);
const tabletViewport=tabletPresets.get(tablet);
assert.ok(!tabletOption||isolated&&!paused&&tabletViewport,'Use --tablet=<preset> with an active isolated build');
assert.ok(!recover||isolated&&!pilot&&!paused,'--recover requires a simulated isolated non-pilot');
assert.ok(!pilot||isolated&&!paused,'--pilot requires an active isolated build');
assert.ok(!paused||isolated,'--paused requires --isolated');
const stageConfig=isolated?await readFile(new URL('../wrangler.staging.toml',import.meta.url),'utf8'):'';
const stageOrigin=stageConfig.match(/^STAGING_ORIGIN = "([^"]+)"$/m)?.[1];
if(isolated)assert.ok(stageOrigin,'Build and configure the isolated frontend');
const origin=stageOrigin||'https://anufriev163.github.io';
const diagnosticKey='local-staging-diagnostic-key';
const invite=randomBytes(18).toString('base64url'),inviteDigest=createHash('sha256').update(invite).digest('hex'),inviteKey=randomBytes(32).toString('base64url');
let providerCalls=0,unexpectedCalls=0,verificationCalls=0,catalogCalls=0;
let releaseAck=()=>{}, markAckDropped=()=>{}, ackRequests=0;
const holdAck=recover?new Promise(resolve=>{releaseAck=resolve}):Promise.resolve();
const firstAckDropped=recover?new Promise(resolve=>{markAckDropped=resolve}):Promise.resolve();
const attempts=[];let failSixth=recover;
// Wrangler 4.170 bundles Miniflare 5, whose constructor takes structured options.
const mf=new Miniflare(convertV4MiniflareOptions({
 ...(isolated?{modulesRoot:fileURLToPath(new URL('../',import.meta.url)),modules:['staging-worker.mjs','worker.mjs'].map(file=>({type:'ESModule',path:fileURLToPath(new URL('../'+file,import.meta.url))}))}:{modules:true,scriptPath:fileURLToPath(new URL('../worker.mjs',import.meta.url))}),
 ...(isolated?{assets:{directory:fileURLToPath(new URL('../.staging-build/',import.meta.url)),binding:'ASSETS',routerConfig:{has_user_worker:true},run_worker_first:true,assetConfig:{html_handling:'none'}}}:{}),
 compatibilityDate:'2025-09-01',cf:false,
 durableObjects:{MENU_QUOTA:{className:'MenuQuota',useSQLite:true},MENU_JOB:{className:'MenuJob',useSQLite:true}},
 bindings:{...(isolated?{STAGING_ORIGIN:stageOrigin,STAGING_AI_ENABLED:paused?'false':'true',BETA_INVITE_DIGESTS:inviteDigest,BETA_SIGNING_KEY:inviteKey,STAGING_PILOT_INVITE_DIGEST:inviteDigest,...(pilot?{STAGING_PILOT_ID:'c'.repeat(32)}:{})}:{}),REQUIRE_TURNSTILE:'true',TURNSTILE_SITE_KEY:'local-synthetic-site-key',TURNSTILE_SECRET:'local-synthetic-secret',SESSION_SIGNING_KEY:'local-synthetic-signing-key-not-for-production',MENU_TEST_KEY:diagnosticKey,ANYMODEL_API_KEY:'local-synthetic-provider-key',DAILY_AI_LIMIT:quotaWait?'1':'50',DAILY_TEST_AI_LIMIT:'12',MAX_ACTIVE_AI:'4'},
 outboundService:async request=>{
  if(request.url==='https://challenges.cloudflare.com/turnstile/v0/siteverify'&&request.method==='POST'){
   verificationCalls++;return Response.json({success:true,hostname:new URL(origin).hostname,action:'menu'});
  }
  if(isolated&&request.url.startsWith('https://world.openfoodfacts.org/api/v3/taxonomy_suggestions?')&&request.method==='GET'){
   catalogCalls++;assert.equal(new URL(request.url).searchParams.get('string'),'тестовая крупа');return Response.json({suggestions:['Тестовая крупа']});
  }
  if(request.url!=='https://anymodel.org/v1/chat/completions'||request.method!=='POST'){unexpectedCalls++;return new Response('Blocked external request',{status:503})}
  const body=await request.json();assert.equal(body.model,'am/laguna-xs-2.1');assert.equal(request.headers.get('authorization'),'Bearer local-synthetic-provider-key');
  const sent=JSON.parse(body.messages[1].content).profile;
  if(isolated)assert.deepEqual(sent.mealPreferences,quick?undefined:{want:['Сладкое'],avoid:['Жареное']});
  const day=sent.days[0];
  attempts.push(day);providerCalls++;await delay(isolated?1200:2300);
  if(failSixth&&day===5)return Response.json({}, {status:503});
  return Response.json({choices:[{message:{content:JSON.stringify({recipes:recipes()})}}]});
 }
}));

async function checkSettings(page){
 await page.getByRole('heading',{name:'Настройки',exact:true}).waitFor();
 assert.equal(await page.getByRole('heading',{name:'Анкета и сохранённое меню',exact:true}).count(),0);
 assert.equal(await page.getByText('Свои цены магазина',{exact:false}).count(),0);
 assert.equal(await page.getByRole('region',{name:'Обратная связь о бете'}).count(),0);
 const disclosure=page.getByText('Конфиденциальность',{exact:true});
 const copy=page.getByRole('button',{name:'Скачать копию анкеты',exact:true});
 assert.equal(await copy.isVisible(),false);
 await disclosure.click();
 await copy.waitFor();
}

const appUrl=origin+(isolated?'/':'/ladno/');
const api=stageOrigin||'https://ladno.anufrievdenis1996-4f6.workers.dev';
const html=await readFile(new URL(isolated?'../.staging-build/index.html':'../index.html',import.meta.url),'utf8');
const catalog=await readFile(new URL(isolated?'../.staging-build/catalog-prices.json':'../catalog-prices.json',import.meta.url),'utf8');
let browser,page,lastStart,starts=0,acks=0,lostStart=false;const trace=[],errors=[],unexpectedBrowserHosts=[];
try{
 browser=await engine.launch({headless:true,...(engineName==='chromium'&&process.env.STAGING_CHROMIUM_PATH?{executablePath:process.env.STAGING_CHROMIUM_PATH}:{})});
 // Set the phone or tablet size before navigation; resizing a live mobile context can
 // desynchronize Chromium's visual viewport and pointer coordinates.
 const viewport=desktop?{width:1440,height:900}:tabletViewport??(isolated?{width:390,height:844}:{width:320,height:680});
 const context=await browser.newContext({viewport,isMobile:!desktop,hasTouch:!desktop,locale:'ru-RU',...(quotaWait?{timezoneId:'Asia/Yekaterinburg'}:{}),serviceWorkers:'block'});
 // No route.continue(): browser and Worker are isolated from real services.
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),method=request.method();
  if(!isolated&&request.url()===appUrl&&method==='GET')return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});
  if(!isolated&&request.url()==='https://raw.githubusercontent.com/anufriev163/ladno/main/catalog-prices.json'&&method==='GET')return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:catalog});
  if(url.origin!==api){if(isolated)unexpectedBrowserHosts.push(url.hostname);return route.abort()}
  const headers=await request.allHeaders();
  // Forward only the headers the application API needs. Avoid stale browser
  // content lengths, transfer encoding and host metadata in local dispatch.
  const forward={'CF-Connecting-IP':'203.0.113.1',...(isolated?(headers.origin?{Origin:headers.origin}:{}):{Origin:origin})};
  for(const name of ['content-type','cookie','x-menu-session','access-control-request-method','access-control-request-headers'])if(headers[name])forward[name]=headers[name];
  // Intercepted WebKit requests omit HttpOnly Cookie from the exposed headers.
  // The actual cookie is stored in this isolated same-origin browser context.
  if(isolated&&engineName==='webkit'&&!forward.cookie){
   const session=(await context.cookies(url.origin)).find(c=>c.name==='__Host-ladno-beta');
   if(session)forward.cookie=session.name+'='+session.value;
  }
  if(versionOffline&&url.pathname==='/version'&&method==='GET'){trace.push({method,path:url.pathname,status:503,code:'SIMULATED_OUTAGE'});return route.fulfill({status:503,contentType:'application/json',body:'{}'});}
  if(url.pathname==='/api/jobs/ack'&&method==='POST'){
   ackRequests++;
   if(recover&&ackRequests===1){await holdAck;await route.abort('failed');markAckDropped();return}
  }
  const response=await mf.dispatchFetch((stageOrigin||'https://local.test')+url.pathname+url.search,{method,redirect:'manual',headers:forward,...(method==='POST'?{body:request.postData()}: {})});
  let code=null;try{const data=await response.clone().json();code=typeof data.code==='string'&&/^[A-Z_]{1,50}$/.test(data.code)?data.code:null}catch{}
  trace.push({method,path:url.pathname,status:response.status,code});
  if(url.pathname==='/api/jobs/start'&&method==='POST'){
   starts++;assert.equal(response.status,202);
   lastStart={headers:forward,body:request.postData()};
   if(!lostStart){lostStart=true;await response.body?.cancel();return route.abort('failed')}
  }
  if(url.pathname==='/api/jobs/ack'&&method==='POST'){assert.equal(response.status,200);acks++}
  const responseHeaders=Object.fromEntries(response.headers);delete responseHeaders['content-length'];delete responseHeaders['content-encoding'];delete responseHeaders['transfer-encoding'];
  // Playwright's WebKit route.fulfill cannot provide a 3xx. Keep the Worker
  // status/cookie assertions and let the browser navigate normally from '/'.
  if(isolated&&response.status===303&&['/beta/login','/beta/logout'].includes(url.pathname)){
   assert.equal(responseHeaders.location,'/');
   assert.match(responseHeaders['set-cookie'],/^__Host-ladno-beta=/);
   const fields=responseHeaders['set-cookie'].match(/^([^=]+)=([^;]*); Path=\/; Max-Age=(\d+); Secure; HttpOnly; SameSite=Strict$/);
   assert.ok(fields);
   if(Number(fields[3])===0)await context.clearCookies({name:fields[1]});
   else await context.addCookies([{name:fields[1],value:fields[2],url:url.origin,secure:true,httpOnly:true,sameSite:'Strict',expires:Math.floor(Date.now()/1000)+Number(fields[3])}]);
   delete responseHeaders.location;delete responseHeaders['set-cookie'];
   return route.fulfill({status:200,headers:{...responseHeaders,'content-type':'text/html; charset=utf-8'},body:'<!doctype html><meta http-equiv="refresh" content="0;url=/">'});
  }
  return route.fulfill({status:response.status,headers:responseHeaders,body:Buffer.from(await response.arrayBuffer())});
 });
 page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  // Stub only the external widget; the real app still obtains a signed session from Worker.
  window.turnstile={render(host,options){queueMicrotask(()=>options.callback('local-synthetic-turnstile-token'));return 'local-widget'},remove(){}};
 });
 if(isolated){
  for(const path of ['/index.html','/catalog-prices.json','/health','/version','/api/products?q=rice']){
   const response=await mf.dispatchFetch(origin+path,{headers:{'Sec-Fetch-Mode':'navigate'}});
   assert.equal(response.status,401,path+' '+(response.status!==401?await response.text():''));assert.match(response.headers.get('cache-control'),/no-store/);
  }
  const response=await mf.dispatchFetch(origin+'/api/jobs/start',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
  assert.equal(response.status,401);
 }
 await page.goto(appUrl);
 if(isolated){
  await page.getByRole('heading',{name:'Закрытая бета'}).waitFor();
  const field=page.getByLabel('Код приглашения');
  await field.fill('invalid');
  await page.getByRole('button',{name:'Войти'}).click();
  await page.getByRole('alert').getByText(/Код не подошёл/).waitFor();
  await field.fill(invite);
  await page.getByRole('button',{name:'Войти'}).click();
  await page.getByRole('button',{name:'Собрать меню',exact:true}).waitFor();
  if(paused){
   const before=trace.length;
   await page.waitForFunction(()=>localStorage.getItem('ladno-v1')!==null);
   const mainState=()=>page.evaluate(()=>{
    const {profileComplete,plan,checked,step}=JSON.parse(localStorage.getItem('ladno-v1')||'{}');
    return {profileComplete,plan,checked,step};
   });
   const untouched=await mainState();
   assert.equal(await page.getByRole('link',{name:'Пример меню',exact:true}).count(),0);
   await page.goto(origin+'/demo');
   await page.getByRole('heading',{name:'Пример меню на неделю'}).waitFor();
   const dayButtons=await page.getByRole('navigation',{name:'Дни недели'}).getByRole('button').all();
   assert.equal(dayButtons.length,7);
   for(const button of dayButtons){await button.click();assert.equal(await page.locator('#meals details').count(),3)}
   await page.locator('#meals summary').first().click();
   assert.equal(await page.locator('#meals details[open]').count(),1);
   await page.getByRole('button',{name:'Покупки'}).click();
   const oats=page.getByRole('checkbox',{name:/Овсяные хлопья.*350 г.*1.*500 г/});
   await oats.check();
   await page.reload({waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:'Покупки'}).click();
   assert.ok(await oats.isChecked());
   await oats.uncheck();
   assert.deepEqual(await mainState(),untouched);
   assert.deepEqual(trace.slice(before).filter(x=>x.path.startsWith('/api/')),[]);
   await page.getByRole('link',{name:'К приложению',exact:false}).click();
   await page.getByRole('button',{name:'Собрать меню',exact:true}).waitFor();
   console.log('Offline demo: 21 meals, recipes, package counts, saved checks, no profile/API');
  }
  const session=(await context.cookies(origin)).find(c=>c.name==='__Host-ladno-beta');
  assert.ok(session?.secure&&session.httpOnly);assert.equal(session.sameSite,'Strict');
 }
 // Repeat the first-time mobile flow with empty storage, not a pre-completed profile.
 const next=()=>page.locator('[data-act="next"]').click();
 await page.getByRole('button',{name:'Собрать меню',exact:true}).click();
 await page.getByRole('heading',{name:'На сколько человек готовим?'}).waitFor();
 await page.getByText('Профиль · один раз',{exact:true}).waitFor();
 if(desktop)for(let i=0;i<3;i++)await page.getByRole('button',{name:'Увеличить количество взрослых'}).click();
 await next();
 await page.getByRole('heading',{name:'Что учесть в меню?'}).waitFor();
 assert.equal(await page.locator('[data-key="healthRestriction"][data-val="Нет"]').getAttribute('aria-checked'),'true');
 const milk=page.locator('[data-key="allergies"][data-val="Молоко"]');
 // An accidental or autofilled draft must never become a saved allergy on Continue.
 const draftAllergy=page.locator('#custom-allergy');
 await draftAllergy.fill('случайная подстановка');
 await milk.click();
 assert.equal(await draftAllergy.inputValue(),'случайная подстановка');
 await milk.click();
 await next();
 await page.locator('#allergy-draft-error').getByText(/Нажмите «Добавить»/).waitFor();
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).customAllergies),[]);
 await draftAllergy.fill('');

 await milk.click();
 await page.reload({waitUntil:'domcontentloaded'});
 await milk.waitFor();
 assert.equal(await milk.getAttribute('aria-pressed'),'true');
 assert.equal(starts,0);
 await next();
 await page.getByRole('heading',{name:'Где покупаете продукты?'}).waitFor();
 const diet=page.locator('[data-key="diet"][data-val="Без мяса"]');
 assert.equal(await diet.isVisible(),false);
 await page.getByText('Питание и техника',{exact:true}).click();
 await diet.click();
 assert.equal(await diet.getAttribute('aria-checked'),'true');
 assert.equal(await page.locator('.setup-options').evaluate(el=>el.open),true);
 await page.locator('[data-key="storeChoices"][data-val="Пятёрочка"]').click();
 await page.getByRole('button',{name:'Сохранить профиль',exact:true}).click();
 const scheduleHeading=page.getByRole('heading',{name:'На какие дни готовим?'});
 await scheduleHeading.waitFor();
 await page.reload({waitUntil:'domcontentloaded'});
 await scheduleHeading.waitFor();
 await page.getByText('Эта неделя',{exact:true}).waitFor();
 assert.equal(starts,0);
 const mealsOptions=page.locator('.meal-options');
 const dinner=mealsOptions.locator('[data-val="Ужин"]');
 assert.equal(await dinner.isVisible(),false);
 await mealsOptions.locator('summary').click();
 await dinner.click();
 assert.equal(await dinner.getAttribute('aria-pressed'),'false');
 await dinner.click();
 assert.equal(await dinner.getAttribute('aria-pressed'),'true');
 await mealsOptions.locator('summary').click();
 if(desktop){
  await page.getByRole('button',{name:'Назад',exact:true}).click();
  await page.getByRole('button',{name:'Покупки',exact:true}).click();
  await page.getByRole('heading',{name:'Список покупок пока пуст',exact:true}).waitFor();
  await page.getByRole('button',{name:'Составить меню',exact:true}).click();
  await scheduleHeading.waitFor();
  await mealsOptions.locator('summary').click();
  const gap=await page.evaluate(()=>{
   const meals=[...document.querySelectorAll('main.schedule-step [data-key="meals"]')];
   return document.querySelector('.footer .primary').getBoundingClientRect().top-meals.at(-1).getBoundingClientRect().bottom;
  });
  assert.ok(gap>=24,gap);
 }
 const amount=page.locator('#budget-amount');
 if(quick){
  const submit=page.getByRole('button',{name:'Составить меню',exact:true});
  assert.equal(await amount.inputValue(),'4500');
  await amount.fill('101');
  await submit.click();
  assert.equal(await amount.getAttribute('aria-invalid'),'true');
  assert.equal(starts,0);
  await amount.fill('5100');
  await page.reload({waitUntil:'domcontentloaded'});
  await scheduleHeading.waitFor();
  assert.equal(await amount.inputValue(),'5100');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
  await amount.press('Enter');
 }else{
 await next();
 assert.equal(await page.getByRole('searchbox').count(),0);
 await page.getByRole('heading',{name:'Что хочется на этой неделе?'}).waitFor();
 const sweet=page.getByRole('button',{name:'Сладкое',exact:true});
 await sweet.click();
 assert.equal(await sweet.getAttribute('aria-pressed'),'true');
 await next();
 await page.getByRole('heading',{name:'Что не хочется на этой неделе?'}).waitFor();
 assert.equal(await page.getByRole('searchbox').count(),0);
 await page.getByRole('button',{name:'Жареное',exact:true}).click();
 await next();
 assert.equal(await page.getByText(/как используются данные/i).count(),0);
 await page.getByText(desktop?'4 человека, 7 дней':'1 человек, 7 дней',{exact:true}).waitFor();
 const slider=page.locator('#budgetnum');
 assert.equal(await amount.getAttribute('step'),'100');
 assert.equal(await slider.getAttribute('step'),'100');
 await amount.fill('101');
 await page.locator('[data-act="next"]').click();
 assert.equal(await amount.getAttribute('aria-invalid'),'true');
 await amount.fill(desktop?'10000':'4500');
 assert.equal(await slider.inputValue(),desktop?'10000':'4500');
 if(desktop){
  const box=await page.locator('main.quiz-content').boundingBox();
  assert.ok(Math.abs((box.x+box.width/2)-viewport.width/2)<=2,JSON.stringify(box));
 }
 if(desktop){
  // Legacy state can contain a draft implicitly saved by older builds.
  await page.evaluate(()=>{s.customAllergies=['Пробная запись'];save()});
  await next();
  await page.getByRole('alert').getByText(/«Пробная запись»/).waitFor();
  assert.equal(starts,0);assert.equal(providerCalls,0);
  await page.getByRole('button',{name:'Проверить аллергены',exact:true}).click();
  assert.equal(await milk.getAttribute('aria-pressed'),'true');
  await page.getByRole('button',{name:'Удалить Пробная запись',exact:true}).click();
  await page.getByRole('button',{name:'Вернуться к бюджету',exact:true}).click();
  assert.equal(await amount.inputValue(),'10000');
  const savedAgain=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')));
  assert.deepEqual(savedAgain.customAllergies,[]);assert.deepEqual(savedAgain.allergies,['Молоко']);
 }
 await page.locator('[data-act="next"]').click();
 }
 if(paused){
  const reason=versionOffline?/Не удалось подключиться к серверу ИИ/i:/ИИ-подбор на закрытом стенде выключен/i;
  await page.getByRole('alert').getByText(reason).waitFor();
  const retryHeading=quick?scheduleHeading:page.getByRole('heading',{name:'Сколько хотите потратить?',exact:true});
  await retryHeading.waitFor();
  assert.ok(await page.getByRole('button',{name:'Попробовать снова',exact:true}).isVisible());
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')));
  assert.equal(saved.budget,quick?5100:desktop?10000:4500); assert.equal(saved.adults,desktop?4:1);
  assert.equal(saved.plan.length,0); assert.notEqual(saved.source,'local');
  assert.deepEqual(saved.tasteWant,quick?[]:['Сладкое']);assert.deepEqual(saved.tasteAvoid,quick?[]:['Жареное']);
  assert.equal(starts,0);assert.equal(providerCalls,0);assert.equal(verificationCalls,0);
  if(versionOffline)assert.ok(trace.some(x=>x.path==='/version'&&x.status===503));
  assert.equal(trace.filter(x=>x.method==='POST'&&x.path.startsWith('/api/')).length,0);
  if(quick){
   const alert=page.locator('.week-submit-error');
   assert.ok(await alert.evaluate(el=>document.activeElement===el));
   await amount.fill('5200');
   assert.equal(await alert.isVisible(),false);
   await amount.press('Enter');
   await alert.waitFor();
   assert.equal(await amount.inputValue(),'5200');
   await amount.fill('5100');
  }
  await page.reload({waitUntil:'domcontentloaded'});
  await retryHeading.waitFor();
  assert.equal(await amount.inputValue(),quick?'5100':desktop?'10000':'4500');
  for(let i=0;i<(quick?1:4);i++)await page.getByRole('button',{name:'Назад',exact:true}).click();
  await page.getByRole('button',{name:'Настройки',exact:true}).click();
  await checkSettings(page);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpectedBrowserHosts,[]);
  console.log(JSON.stringify({browser:engineName,viewport,paused,versionOffline,profilePreserved:true,substituteMenu:false,providerCalls},null,2));
 }else{
  await page.locator('#generation-status').waitFor();
  await page.waitForFunction(()=>{try{return JSON.parse(localStorage.getItem('ladno-server-job-v1'))?.confirmed===true}catch{return false}},null,{timeout:30000});
  if(!quotaWait)await page.getByText('Можно закрыть вкладку',{exact:false}).waitFor();
  const recovery=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-server-job-v1')));
  assert.equal(starts,1);assert.equal(lostStart,true);
  if(quotaWait){
   const check=page.getByRole('button',{name:'Проверить подбор'});
   const notice=page.getByRole('status').filter({hasText:/Готово 1 из 7 дней.*Дневной лимит исчерпан.*не раньше.*05:00/});
   await notice.waitFor({timeout:30000});
   const original=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-server-job-v1')).token);
   const preview=page.getByRole('region',{name:'Готовые дни меню'});
   await preview.getByRole('heading',{name:'Готово 1 из 7 дней'}).waitFor();
   assert.equal(await preview.locator('details').count(),1);
   await preview.locator('summary').click();
   await preview.getByText('Завтрак · Овсяные хлопья',{exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:'Отменить подбор',exact:true}).isVisible(),false);
   await page.reload({waitUntil:'domcontentloaded'});
   await check.waitFor();
   await preview.getByRole('heading',{name:'Готово 1 из 7 дней'}).waitFor();
   await check.click();
   await preview.getByRole('heading',{name:'Готово 1 из 7 дней'}).waitFor();
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-server-job-v1')).token),original);
   assert.equal(starts,1);assert.equal(providerCalls,1);assert.equal(unexpectedCalls,0);assert.deepEqual(errors,[]);
   console.log('PASS: public quota exhausted after day 1; ready meals survive reload; local retry time; original job only');
  }else{
  if(!isolated){
   await page.locator('nav [data-val="shopping"]').click();
   const ready=page.getByRole('button',{name:'Посмотреть готовые блюда'});
   await ready.waitFor();
   const completed=Number(await page.locator('#generation-days').getAttribute('value'));
   assert.ok(completed>0&&completed<7);
   await ready.click();
   const day=page.locator('#generation-preview [data-preview-day="0"]');
   await day.locator('summary').click();
   await day.getByText('Завтрак · Овсяные хлопья',{exact:true}).waitFor();
   await page.waitForFunction(count=>Number(document.querySelector('#generation-days')?.value)>count,completed);
   assert.ok(await day.evaluate(el=>el.open&&document.activeElement===el.querySelector('summary')),'The expanded day and keyboard focus survive progress.');
  }
  const resumed=page.waitForRequest(r=>r.method()==='POST'&&new URL(r.url()).pathname==='/api/jobs/status',{timeout:14000});
  await page.reload({waitUntil:'domcontentloaded'});
  await resumed;
  if(recover){
   const retry=page.locator('[data-act="retry-server-job"]');
   await retry.waitFor({timeout:60000});
   await page.getByText(/AnyModel вернул ошибку/).filter({visible:true}).first().waitFor();
   await page.locator('nav [data-val="plan"]').click();
   const preview=page.getByRole('region',{name:'Готовые дни меню'});
   await preview.getByRole('heading',{name:'Готово 5 из 7 дней'}).waitFor();
   assert.equal(await preview.locator('details').count(),5);
   const firstDay=preview.locator('details').first();
   await firstDay.locator('summary').click();
   await firstDay.getByText('Завтрак · Овсяные хлопья',{exact:true}).waitFor();
   await firstDay.getByText(/^овсяные хлопья\s+50\s*г на порцию$/iu).waitFor();
   await page.locator('nav [data-val="shopping"]').click();
   const partialShopping=page.getByRole('region',{name:'Покупки по готовым дням'});
   await partialShopping.getByText('Это не итог на неделю.',{exact:false}).waitFor();
   assert.ok(await partialShopping.locator('li').count()>0);
   assert.deepEqual(attempts,[0,1,2,3,4,5,5,5]);
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).plan.length),0);
   await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('[data-act="resume-week"]').click();
   await retry.waitFor({timeout:20000});
   await partialShopping.waitFor();
   assert.equal(providerCalls,8);
   assert.equal(trace.filter(x=>x.path==='/api/jobs/retry'&&x.method==='POST').length,0);
   await page.locator('nav [data-val="plan"]').click();
   failSixth=false;
   await retry.click();
  }
  await page.locator('.plan-page .meal-open').first().waitFor({timeout:60000});
  const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')));
  assert.equal(state.source,'ai');assert.equal(state.profileComplete,true);assert.deepEqual(state.allergies,['Молоко']);assert.equal(state.diet,'Без мяса');assert.equal(state.plan.length,21);assert.equal(state.aiRecipes.length,21);
  if(quick){assert.equal(state.budget,5100);assert.deepEqual(state.tasteWant,[]);assert.deepEqual(state.tasteAvoid,[]);}
  if(recover){
   assert.equal(acks,0,'The finished menu renders while acknowledgement is still delayed');
   await page.locator('nav [data-val="shopping"]').click();
   const oats=page.locator('input[data-check="oats"]');
   await oats.check();
   releaseAck();await firstAckDropped;
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>!localStorage.getItem('ladno-server-job-v1'));
   assert.equal(ackRequests,2);
   assert.equal(await oats.isChecked(),true,'Reopening the saved menu must not reset bought items');
   await oats.uncheck();
   await page.locator('nav [data-val="plan"]').click();
  }
  await page.waitForFunction(()=>!localStorage.getItem('ladno-server-job-v1'));
  assert.equal(starts,1);assert.equal(acks,1);assert.equal(providerCalls,recover?10:7);
  if(recover){
   assert.deepEqual(attempts,[0,1,2,3,4,5,5,5,5,6]);
   assert.equal(trace.filter(x=>x.path==='/api/jobs/retry'&&x.method==='POST'&&x.status===202).length,1);
  }
  assert.equal(verificationCalls,recover?2:1);assert.equal(unexpectedCalls,0);
  const afterAck=await mf.dispatchFetch((stageOrigin||'https://local.test')+'/api/jobs/status',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.1',...(isolated?{Cookie:(await context.cookies(origin)).map(c=>c.name+'='+c.value).join('; ')}:{})},body:JSON.stringify({token:recovery.token})});
  assert.equal(afterAck.status,404);
  if(pilot){
   assert.ok(lastStart?.headers['x-menu-session']);
   const body=JSON.parse(lastStart.body);body.token=randomBytes(32).toString('hex');
   const startAgain=(headers=lastStart.headers)=>mf.dispatchFetch(origin+'/api/jobs/start',{method:'POST',headers,body:JSON.stringify(body)});
   const short=structuredClone(body.payload);body.payload.profile.meals=['Завтрак','Обед'];
   const daysRejected=await startAgain();assert.equal(daysRejected.status,400);assert.equal((await daysRejected.json()).code,'PILOT_WEEK_ONLY');
   body.payload=short;
   const diagnostic=await startAgain({...lastStart.headers,'X-Menu-Test-Key':diagnosticKey});assert.equal(diagnostic.status,403);
   const second=await startAgain({...lastStart.headers,'CF-Connecting-IP':'203.0.113.1'});assert.equal(second.status,409);
   assert.equal((await second.json()).code,'PILOT_ALREADY_USED');
   assert.equal(providerCalls,7);
  }
  for(const day of await page.locator('.week-day:not(:disabled)').all()){
   const short=await day.textContent();
   assert.ok((await day.getAttribute('aria-label')).startsWith(short+' · '));
   await day.click();assert.equal(await page.locator('.meal-open').count(),3);
  }
  const assertFit=async label=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),label+' fits a '+viewport.width+' px viewport');
  await assertFit('Weekly menu');
  if(tablet){
   assert.equal(await page.evaluate(()=>matchMedia('(pointer:coarse)').matches),true);
   const portrait=viewport.width<viewport.height;
   const nav=page.locator('.tabbar');
   assert.equal(await nav.getByRole('button').count(),3);
   for(const tab of await nav.getByRole('button').all()){
    const rect=await tab.boundingBox();
    assert.ok(rect&&rect.height>=44&&rect.width>=44,'Touch navigation targets are at least 44 px');
   }
   assert.ok(await nav.evaluate((el,isPortrait)=>{
    const rect=el.getBoundingClientRect(), main=document.querySelector('main').getBoundingClientRect();
    return isPortrait?Math.abs(rect.bottom-innerHeight)<=1:rect.right<=main.left+1&&rect.height>innerHeight/2;
   },portrait),portrait?'Portrait navigation is at the bottom':'Landscape navigation is in a separate sidebar');
  }
  const selectedDay=await page.locator('.week-day[aria-pressed="true"]').innerText();
  const mealButton=page.locator('.meal-open').first();
  const visibleMeal=(await mealButton.locator('b').textContent()).trim();
  const namedMeal=page.getByRole('button',{name:visibleMeal}).and(mealButton);
  assert.match(await namedMeal.ariaSnapshot(),/мин/u);
  await namedMeal.click();
  await page.getByRole('heading',{name:'Ингредиенты',exact:true}).waitFor();
  await page.getByRole('heading',{name:'Приготовление',exact:true}).waitFor();
  assert.ok(await page.locator('.recipe-method li').count()>0);
  await assertFit('Recipe');
  if(tablet)assert.ok(await page.evaluate(()=>{
   const ingredients=document.querySelector('.recipe-ingredients').getBoundingClientRect();
   const method=document.querySelector('.recipe-method').getBoundingClientRect();
   return ingredients.right<=method.left&&Math.abs(ingredients.top-method.top)<=1;
  }),'Tablet recipe keeps ingredients and cooking steps side by side');
  await page.getByRole('button',{name:'Назад',exact:true}).click();
  await page.getByRole('heading',{name:'Меню на неделю',exact:true}).waitFor();
  assert.equal(await page.locator('.week-day[aria-pressed="true"]').innerText(),selectedDay);
  const offlineTraceLength=trace.length;
  await context.setOffline(true);
  await page.getByText('Нет интернета.',{exact:false}).waitFor();
  await page.getByRole('button',{name:'К списку покупок',exact:true}).click();
  await assertFit('Shopping list');
  assert.match(await page.locator('.budget-note').textContent(),/\d\u00a0₽/u,'The currency stays with the amount when wrapping');
  assert.equal(await page.getByRole('button',{name:/^Бюджет\s+.+₽$/u}).count(),1);
  assert.equal(await page.getByRole('button',{name:'Копировать список',exact:true}).count(),1);
  const fullShoppingAmount=await page.locator('[data-shopping-cost]').textContent();
  const checkbox=page.locator('input[data-check="oats"]');
  const remaining=page.getByRole('button',{name:'Осталось купить',exact:true});
  const all=page.getByRole('button',{name:'Все продукты',exact:true});
  await remaining.click();
  assert.equal(await remaining.getAttribute('aria-pressed'),'true');
  await checkbox.focus();
  await checkbox.check();
  assert.equal(await checkbox.isVisible(),false);
  assert.notEqual(await page.evaluate(()=>document.activeElement?.dataset.check),'oats');
  assert.match(await page.locator('.check-count').innerText(),/^1 из /);
  assert.equal(await page.locator('[data-shopping-full-cost]').textContent(),'Весь список: '+fullShoppingAmount);
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copiedGroceries=text}}})});
  const firstProduct=await checkbox.locator('xpath=..').locator('.itemname').textContent();
  const remainingProducts=await page.locator('.grocery:not([hidden]) .itemname').allTextContents();
  await page.getByRole('button',{name:'Копировать оставшиеся продукты',exact:true}).click();
  await page.getByRole('button',{name:'Скопировано',exact:true}).waitFor();
  const remainder=await page.evaluate(()=>window.copiedGroceries);
  assert.match(remainder,/^Осталось купить · /);
  assert.ok(!remainder.split('\n').some(line=>line.startsWith('□ '+firstProduct+' — ')));
  assert.deepEqual(remainder.split('\n').slice(1,-1).map(line=>line.split(' — ')[0].slice(2)).sort(),remainingProducts.sort());
  await all.click();
  await page.getByRole('button',{name:'Копировать список',exact:true}).click();
  assert.ok((await page.evaluate(()=>window.copiedGroceries)).includes('✓ '+firstProduct+' — '));
  assert.equal(await checkbox.isVisible(),true);assert.equal(await checkbox.isChecked(),true);
  assert.equal(trace.length,offlineTraceLength);
  await context.setOffline(false);
  await page.locator('[data-connection-status]').waitFor({state:'detached'});
  await page.evaluate(()=>window.scrollTo(0,0));
  assert.ok(await page.evaluate(()=>{
   const first=document.querySelector('.grocery:not([hidden]) .itemname')?.getBoundingClientRect();
   const bar=document.querySelector('.tabbar')?.getBoundingClientRect();
   return first&&bar&&first.top>=0&&first.bottom<=innerHeight&&(first.left>=bar.right||first.bottom<=bar.top);
  }),'A grocery name is visible before scrolling');

  await page.reload({waitUntil:'domcontentloaded'});assert.equal(await checkbox.isChecked(),true);
  await remaining.click();assert.equal(await checkbox.isVisible(),false);
  while(await page.locator('.grocery:not([hidden]) input[data-check]').count()){
   await page.locator('.grocery:not([hidden]) input[data-check]').first().check();
  }
  await page.getByText('Всё куплено.',{exact:false}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Копировать оставшиеся продукты',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:'Показать купленное',exact:true}).click();
  assert.equal(await all.getAttribute('aria-pressed'),'true');
  assert.equal(await checkbox.isVisible(),true);assert.equal(await checkbox.isChecked(),true);
  await page.getByRole('button',{name:'Настройки',exact:true}).click();
  await checkSettings(page);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpectedBrowserHosts,[]);
  console.log(JSON.stringify({browser:engineName+(tablet?' tablet viewport':' mobile viewport'),viewport,tablet,isolated,pilot,recover,days:7,slots:21,starts,acks,mockProviderCalls:providerCalls,mockCatalogCalls:catalogCalls,lostStartRecovered:true,reloadResumed:true,purchasePersisted:true,freshOnboarding:true,externalRequests:0},null,2));
  }
 }
 if(isolated){
  // Both branches already opened Settings.
  await page.getByRole('heading',{name:'Настройки',exact:true}).waitFor();
  await page.getByRole('button',{name:'Выйти из беты'}).click();
  await page.getByRole('heading',{name:'Закрытая бета'}).waitFor();
  assert.ok(!(await context.cookies(origin)).some(c=>c.name==='__Host-ladno-beta'));
  assert.ok(trace.some(x=>x.path==='/beta/logout'&&x.status===303));
  console.log('Invite gate: private assets and API, invalid code rejected, login, reload, logout');
 }
}catch(error){
 console.error(JSON.stringify({trace,starts,acks,providerCalls,verificationCalls,unexpectedCalls,unexpectedBrowserHosts,pageErrors:errors,ui:page?await page.locator('main').innerText({timeout:3000}).catch(()=>null):null},null,2));
 throw error;
}finally{releaseAck();await browser?.close();await mf.dispose()}
