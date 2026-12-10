const STAGING_ORIGIN='';
const VPS_MODE=false;
const JOB_CONNECTION_MESSAGE='Связь с сервером прервалась. Подбор сохранён в этом браузере.';
function jobConnectionError(){return Object.assign(Error(JOB_CONNECTION_MESSAGE),{code:'JOB_STATUS_UNREACHABLE'})}
const STAGING_PAUSED_MESSAGE='ИИ-подбор на закрытом стенде выключен. Ответы анкеты сохранены.';
const STAGING_LOGIN_MESSAGE='Срок действия входа истёк. Введите код беты снова. Анкета сохранилась.';
function stagingAccessError(code){
 if(code==='BETA_INVITE_REQUIRED')return STAGING_LOGIN_MESSAGE;
 if(code==='STAGING_OWNER_ONLY'||code==='PILOT_OWNER_ONLY')return 'ИИ-подбор доступен только с кодом владельца беты. Анкета сохранилась.';
 return null;
}
const CLOUD_API='https://ladno.anufrievdenis1996-4f6.workers.dev';
const PUBLIC_PRICE_URL='https://raw.githubusercontent.com/anufriev163/ladno/main/catalog-prices.json';
const onStaging=!!STAGING_ORIGIN&&location.origin===STAGING_ORIGIN;
const productApi=VPS_MODE?location.origin:STAGING_ORIGIN?(onStaging?STAGING_ORIGIN:null):CLOUD_API;
// Never fail over from the verified menu Worker to an obsolete or unconfigured origin.
const API_BASES=productApi?[productApi]:[];
const weeklyResumeKey='ladno-weekly-v1',weeklyResumeLifetime=48*60*60*1000;
function resumeIsCurrent(value){return typeof value?.fingerprint==='string'&&Number.isInteger(value.next)&&value.next>0&&value.next<s.days.length&&Number.isFinite(value.checkedAt)&&Date.now()-value.checkedAt>=0&&Date.now()-value.checkedAt<weeklyResumeLifetime&&Array.isArray(value.accepted?.recipes)&&Array.isArray(value.accepted?.plan)}
function readWeeklyResume(){try{const stored=JSON.parse(localStorage.getItem(weeklyResumeKey)||'null');if(resumeIsCurrent(stored))return stored;localStorage.removeItem(weeklyResumeKey)}catch{}return {}}
function storeWeeklyResume(){try{if(resumeIsCurrent(weeklyResume))localStorage.setItem(weeklyResumeKey,JSON.stringify(weeklyResume));else localStorage.removeItem(weeklyResumeKey)}catch{}}
function clearWeeklyResume(){weeklyResume={};storeWeeklyResume()}
const serverJobKey='ladno-server-job-v1';
function readServerJob(){
 try{const x=JSON.parse(localStorage.getItem(serverJobKey)||'null');if(x&&typeof x.base==='string'&&API_BASES.includes(x.base)&&/^[0-9a-f]{64}$/.test(x.token)&&/^[0-9a-f]{64}$/.test(x.fingerprint)&&Number.isFinite(x.createdAt)&&Date.now()-x.createdAt>=0&&Date.now()-x.createdAt<weeklyResumeLifetime)return x;localStorage.removeItem(serverJobKey)}catch{}
 return null;
}
let serverJob=readServerJob(),serverJobCancelPending=null,serverPreview=null;
function storeServerJob(){
 if(!serverJob){localStorage.removeItem(serverJobKey);return}
 localStorage.setItem(serverJobKey,JSON.stringify(serverJob));
}
function clearServerJob(){serverJob=null;serverPreview=null;try{storeServerJob()}catch{}}
let aiBusy=false,aiError='',generationTab='',generationError='',generationToken=0,generationController=null,generationStartedAt=0,generationStatusTimer=null,generationProgress='',generationDays=null,weeklyResume=readWeeklyResume();
function cancelGeneration(){if(serverJob)void cancelServerJob();clearWeeklyResume();detachGeneration()}
function detachGeneration(){clearTimeout(generationStatusTimer);generationToken++;generationController?.abort();generationController=null;aiBusy=false;generationTab='';generationError='';generationProgress='';generationDays=null}
function requestId(){return 'menu_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)+'_'+Math.random().toString(36).slice(2)}
async function timedFetch(url,options,ms,outer){const controller=new AbortController();const abort=()=>controller.abort();if(outer?.aborted)abort();else outer?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,ms);try{const res=await fetch(url,{...options,...(onStaging&&new URL(url,location.origin).origin===STAGING_ORIGIN?{credentials:'same-origin'}:{}),signal:controller.signal});let data=null;try{data=await res.json()}catch{}return {ok:res.ok,status:res.status,json:async()=>data}}finally{clearTimeout(timer);outer?.removeEventListener('abort',abort)}}
const baseCount=builtinCount;
const equipmentList=['Плита','Духовка','Микроволновка','Блендер','Мультиварка','Аэрогриль'];

function cleanAIRecipe(raw){
 if(!raw||typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>100||typeof raw.method!=='string'||!raw.method.trim()||raw.method.length>1600||!s.meals.includes(raw.type)||!Number.isInteger(raw.time)||raw.time<1||raw.time>180||!Array.isArray(raw.equipment)||!raw.equipment.every(k=>equipmentList.includes(k)&&s.equipment.includes(k))||!raw.ingredients||Array.isArray(raw.ingredients)||typeof raw.ingredients!=='object')throw Error('Некорректный рецепт от ИИ.');
 const ingredients=Object.create(null);
 for(const [k,v] of Object.entries(raw.ingredients)){
  if(k.startsWith('extra_')||!Object.hasOwn(food,k)||typeof v!=='number'||!Number.isInteger(v)||v<=0||v>(k==='egg'?4:k==='oil'?30:600))throw Error('Некорректный ингредиент или граммовка от ИИ.');
  ingredients[k]=v;
 }
 if(Object.keys(ingredients).length<1||Object.keys(ingredients).length>12)throw Error('Некорректный состав блюда.');
 if(Object.keys(ingredients).some(heatRequired)&&!raw.equipment.some(k=>['Плита','Духовка','Микроволновка','Мультиварка','Аэрогриль'].includes(k)))throw Error('Для блюда нужна термообработка.');
 const safeText=x=>x.replace(/[<>&]/g,'').trim();
 const rr={name:safeText(raw.name),type:raw.type,icon:({'Завтрак':'🥣','Обед':'🍲','Ужин':'🍽','Перекусы':'🍎'})[raw.type],time:raw.time,ingredients,method:safeText(raw.method),equipment:raw.equipment,verifiedSteps:raw.verifiedSteps===true};
 if(!rr.verifiedSteps)throw Error('Для этого рецепта не удалось проверить шаги приготовления.');
 if(!allowed(rr))throw Error('ИИ предложил блюдо с запрещённым ингредиентом.');
 return rr;
}
function decodeAI(raw,catalog=null,days=s.days,full=true){
 if(!raw||!Array.isArray(raw.recipes)||!Array.isArray(raw.plan)||raw.recipes.length<1||raw.recipes.length>28||raw.plan.length!==days.length*s.meals.length)throw Error('ИИ вернул неполный план.');
 const fresh=raw.recipes.map(cleanAIRecipe);if(catalog&&fresh.some(r=>Object.keys(r.ingredients).some(k=>!Object.hasOwn(catalog,k))))throw Error('ИИ вернул ингредиент вне переданного каталога.');
 const seen=new Set();
 const plan=raw.plan.map(p=>{if(!p||!days.includes(p.day)||!s.meals.includes(p.meal)||!Number.isInteger(p.id)||!fresh[p.id]||fresh[p.id].type!==p.meal)throw Error('ИИ вернул неправильный день или приём пищи.');const slot=p.day+'|'+p.meal;if(seen.has(slot))throw Error('Повтор приёма пищи.');seen.add(slot);return {day:p.day,meal:p.meal,id:p.id+baseCount}});
 const old=recipes.splice(baseCount);recipes.push(...fresh);let cost;
 try{const issue=auditPlan(plan,recipes,full);if(issue)throw Error(issue);cost=total(plan)}finally{recipes.splice(baseCount);recipes.push(...old)}
 return {fresh,plan,cost,note:typeof raw.note==='string'?raw.note.slice(0,700):''};
}
async function refreshPublicPrices(signal){
 if(STAGING_ORIGIN&&!onStaging)return;
 try{const response=await timedFetch(VPS_MODE?location.origin+'/catalog-prices.json':STAGING_ORIGIN?STAGING_ORIGIN+'/catalog-prices.json':PUBLIC_PRICE_URL,{cache:'no-store',credentials:'omit'},onStaging?5000:1000,signal);if(!response.ok)return;const data=await response.json();if(signal?.aborted)return;applyPriceRows(data.rows);s.priceReference={...priceMeta};save()}catch{}
}
const baseLimits=(o,ids=originalFoodIds)=>Object.fromEntries(Object.entries(o).filter(([k])=>ids.has(k)));
async function serverCapability(signal){
 for(const base of API_BASES){
  if(signal?.aborted)return {mode:'local'};
  try{
   const r=await timedFetch(base+'/version',{cache:'no-store',credentials:'omit',redirect:'error'},10000,signal);
   if(onStaging&&r.status===401)return {mode:'staging-login'};
   if(!r.ok)continue;const v=await r.json();
   const paused=onStaging&&v?.stageStatus==='generation-paused';
   if(paused&&!v.jobStatusAvailable)return {mode:'staging-paused'};
   if(v?.ready!==true&&!paused)continue;
   if(v.api>=3&&v.capabilities?.includes('generate-recipes')&&v.capabilities.includes('structured-recipe-steps')&&Array.isArray(v.foodIds)&&v.foodIds.length)return {mode:'generate',paused,foodIds:new Set(v.foodIds),base,customProducts:v.capabilities.includes('custom-products'),zeroBudget:v.capabilities.includes('zero-budget'),weeklyPackageBudget:v.capabilities.includes('weekly-package-budget'),recipeSteps:v.capabilities.includes('structured-recipe-steps'),turnstileSiteKey:typeof v.turnstileSiteKey==='string'?v.turnstileSiteKey:'',durableJobs:v.capabilities.includes('durable-weekly-jobs')};
   // Do not downgrade to a backend without structured recipe validation.
  }catch{}
 }
 return {mode:'local'};
}
function decodeSelection(raw,candidates){
 if(!raw||!Array.isArray(raw.plan)||raw.plan.length!==slots())throw Error('ИИ вернул неполный план.');
 const options=new Map(candidates.map(x=>[x.id,x]));
 const plan=raw.plan.map(p=>{if(!p||!Number.isInteger(p.id)||!options.has(p.id)||!s.days.includes(p.day)||!s.meals.includes(p.meal)||options.get(p.id).type!==p.meal)throw Error('ИИ вернул некорректный рецепт.');return {day:p.day,meal:p.meal,id:p.id}});
 const err=auditPlan(plan);if(err)throw Error(err);
 return {fresh:[],plan,cost:total(plan),note:typeof raw.note==='string'?raw.note.slice(0,700):''};
}
function buildAIRequest(correction='',timeout=100000,capability={mode:'legacy',foodIds:originalFoodIds},{keepPreviousCatalog=false}={}){
 syncCustomProducts();syncCustomGuards();
 const canHeat=keepPreviousCatalog||s.equipment.some(x=>['Плита','Духовка','Микроволновка','Мультиварка','Аэрогриль'].includes(x));
 const preferred=new Set([...s.likes,...s.weekLikes,...s.customLikes.map(wishKey),...wishKeys()]);const available=Object.keys(food).filter(k=>(canHeat||!heatRequired(k))&&(capability.mode==='generate'?(capability.foodIds.has(k)||(capability.customProducts&&customId(k)&&customAllowed(k))):originalFoodIds.has(k))&&allowed({name:food[k][0],ingredients:{[k]:1},time:0,equipment:[]}));available.sort((a,b)=>Number(preferred.has(b))-Number(preferred.has(a))||Number(baseFoodIds.has(b))-Number(baseFoodIds.has(a)));const ids=new Set(available.slice(0,120));
 const catalog=Object.fromEntries(Object.entries(food).filter(([id])=>ids.has(id)&&allowed({name:food[id][0],ingredients:{[id]:1},time:0,equipment:[]})).map(([id,f])=>{return [id,priceRow(id)]}));
 const profile={personal:null,store:s.store,stores:s.storeChoices,goal:s.children?'Обычное питание':s.goal,likes:s.likes.map(k=>food[k]?.[0]).filter(Boolean).concat(s.customLikes,extraItems().map(x=>x.name)).slice(0,60),customDislikes:[...new Set([...s.customDislikes,...s.weekCustomDislikes])].slice(0,60),adults:s.adults,children:s.children,servings:portions(),days:s.days,meals:s.meals,equipment:s.equipment,diet:s.diet,style:s.style,allergies:[...new Set([...s.allergies,...s.customAllergies.map(name=>food[wishKey(name)]?.[0]||name)])],dislikes:[...new Set([...s.dislikes,...s.weekDislikes,...customAllergenKeys(),...s.weekCustomDislikes.map(wishKey),...s.customDislikes.map(wishKey)])].filter(k=>ids.has(k)).slice(0,60),dislikeNames:[...new Set([...s.dislikes,...s.weekDislikes].map(k=>food[k]?.[0]).filter(Boolean).concat(s.customDislikes,s.weekCustomDislikes))].slice(0,60),pantry:[],mealPreferences:s.tasteWant.length||s.tasteAvoid.length?{want:weekTasteOptions.filter(x=>s.tasteWant.includes(x)),avoid:weekTasteOptions.filter(x=>s.tasteAvoid.includes(x))}:undefined,budget:s.budget,weeklyExtras:[],weeklyExtrasKnownCost:0,weeklyExtrasUnknownPrices:0,wishes:extraItems().map(x=>x.name),quantityLimits:baseLimits(quantityLimits(),ids),dailyQuantityLimits:baseLimits(dailyGuard,ids),servingQuantityLimits:baseLimits(servingGuard,ids)};
 const candidates=capability.mode==='select'?recipes.slice(0,builtinCount).map((r,id)=>({r,id})).filter(({r})=>s.meals.includes(r.type)&&allowed(r)&&Object.entries(r.ingredients).every(([k,v])=>Object.hasOwn(catalog,k)&&Number.isInteger(v)&&v<=(servingGuard[k]||0))).map(({r,id})=>({id,name:r.name,type:r.type,time:r.time,ingredients:r.ingredients})):null;
 if(candidates&&s.meals.some(m=>!candidates.some(r=>r.type===m)))throw Error('Нет подходящих рецептов для всех приёмов пищи.');
 return {profile,catalog,correction,requestId:requestId(),timeoutMs:Math.max(1000,Math.min(100000,timeout-2500)),...(capability.mode==='generate'?{mode:'generate',...(capability.recipeSteps?{recipeSteps:true}:{})}:{})};
}
let sessionCache=null,turnstileLoader=null;
function loadTurnstile(){
 if(window.turnstile)return Promise.resolve(window.turnstile);
 if(!turnstileLoader)turnstileLoader=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.defer=true;
  const fail=()=>{clearTimeout(timer);script.remove();turnstileLoader=null;reject(Error('Не удалось загрузить проверку безопасности.'))};
  const timer=setTimeout(fail,15000);
  script.onload=()=>{clearTimeout(timer);if(window.turnstile)resolve(window.turnstile);else fail()};script.onerror=fail;document.head.appendChild(script);
 });
 return turnstileLoader;
}
async function challengeToken(sitekey,signal){
 if(signal?.aborted)throw Error('Генерация отменена.');
 const turnstile=await loadTurnstile();
 if(signal?.aborted)throw Error('Генерация отменена.');
 return new Promise((resolve,reject)=>{
  const dialog=document.createElement('dialog');dialog.className='security-dialog';
  const heading=document.createElement('h2');heading.id='security-heading';heading.textContent='Проверка безопасности';
  const description=document.createElement('p');description.textContent='Подтвердите, что вы человек, чтобы составить меню.';
  const host=document.createElement('div');const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary full';cancel.textContent='Отменить';
  dialog.setAttribute('aria-labelledby',heading.id);dialog.append(heading,description,host,cancel);document.body.appendChild(dialog);
  let widget,settled=false;
  const finish=(error,token)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);if(widget!==undefined)try{turnstile.remove(widget)}catch{};dialog.remove();if(error)reject(error);else resolve(token)};
  const abort=()=>finish(Error('Генерация отменена.'));const timer=setTimeout(()=>finish(Error('Время проверки истекло. Попробуйте снова.')),120000);
  signal?.addEventListener('abort',abort,{once:true});cancel.onclick=abort;dialog.addEventListener('cancel',e=>{e.preventDefault();abort()});
  try{dialog.showModal();widget=turnstile.render(host,{sitekey,action:'menu',size:'flexible',callback:token=>finish(null,token),'error-callback':()=>finish(Error('Проверка безопасности не пройдена.')),'expired-callback':()=>finish(Error('Время проверки истекло. Попробуйте снова.'))});if(settled&&widget!==undefined)try{turnstile.remove(widget)}catch{}}catch(e){finish(Error('Не удалось открыть проверку безопасности.'))}
 });
}
async function menuSession(capability,signal){
 if(!capability.turnstileSiteKey)return '';
 if(sessionCache?.base===capability.base&&sessionCache.expires>Date.now()+120000)return sessionCache.token;
 const token=await challengeToken(capability.turnstileSiteKey,signal);
 const response=await timedFetch(capability.base+'/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'},15000,signal);
 const data=await response.json();if(!response.ok&&stagingAccessError(data?.code))throw Error(stagingAccessError(data.code));if(!response.ok||typeof data?.session!=='string'||!Number.isFinite(data.expiresIn))throw Error('Не удалось подтвердить проверку безопасности. Попробуйте ещё раз.');
 sessionCache={base:capability.base,token:data.session,expires:Date.now()+Math.min(1800,data.expiresIn)*1000};return sessionCache.token;
}
function waitForRetry(ms,signal){return new Promise((resolve,reject)=>{if(signal?.aborted){reject(Error('Генерация отменена.'));return}const abort=()=>{clearTimeout(timer);reject(Error('Генерация отменена.'))};const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve()},ms);signal?.addEventListener('abort',abort,{once:true})})}
async function requestAI(correction='',timeout=100000,signal,capability,prepared=null,rawOnly=false){
 const payload=prepared||buildAIRequest(correction,timeout,capability);if(!Object.keys(payload.catalog).length)throw Error('Нет продуктов, подходящих под ваши ограничения. Проверьте профиль.');let resp;
 let renewed=false,busyRetries=0;
 for(;;){
  const session=await menuSession(capability,signal);
  try{resp=await timedFetch(capability.base+'/api/menu',{method:'POST',headers:{'Content-Type':'application/json',...(session?{'X-Menu-Session':session}:{})},body:JSON.stringify(payload),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'},Math.max(1000,timeout),signal)}
  catch(e){if(signal?.aborted)throw Error('Генерация отменена.');throw Error('Нет ответа от сервера ИИ. Проверьте интернет и попробуйте снова.')}
  if(resp.ok)break;
  const err=await resp.json();
  if(err?.code==='VERIFY_REQUIRED'&&capability.turnstileSiteKey&&!renewed){renewed=true;sessionCache=null;continue}
  if(err?.code==='BUSY'&&busyRetries++<3){await waitForRetry(Math.min(10000,Math.max(1000,(err.retryAfter||5)*1000)),signal);continue}
  break;
 }
 if(!resp.ok){const err=await resp.json();const messages={BUSY:'Сервис занят. Подбор можно продолжить чуть позже.',VERIFY_REQUIRED:'Требуется проверка безопасности.',VERIFY_UNAVAILABLE:'Проверка безопасности временно недоступна.',NOT_CONFIGURED:'Сервер ИИ не настроен (ключ или хранилище лимитов).',QUOTA_UNAVAILABLE:'Сервер не смог проверить лимит запросов (Cloudflare).',PROVIDER_AUTH:'AnyModel отклонил ключ API.',PROVIDER_BALANCE:'Недостаточно средств на балансе AnyModel.',PROVIDER_LIMIT:'AnyModel ограничил число запросов. Попробуйте позже.',MODEL_UNAVAILABLE:'Модель ИИ временно недоступна.',PROVIDER_HTTP:'AnyModel вернул ошибку '+(err?.upstreamStatus||''),TIMEOUT:'ИИ не успел ответить. Попробуйте ещё раз.',PROVIDER_NETWORK:'Cloudflare не смог связаться с AnyModel.',MODEL_EMPTY:'Некорректный пустой ответ ИИ.',MODEL_JSON:'Некорректный формат ответа ИИ.',MODEL_PLAN:'Некорректный план ИИ: не прошла проверка меню.',RATE_LIMIT:'Пауза между запросами. Продолжите подбор примерно через '+Math.max(1,Math.ceil((err?.retryAfter||60)/60))+' мин.',DAILY_LIMIT:'Дневной лимит сервиса исчерпан. Подбор можно повторить завтра.'};const error=new Error(stagingAccessError(err?.code)||messages[err?.code]||(resp.status===400?'Сервер не принял параметры меню (400).':resp.status===422?'Некорректный ответ ИИ: не прошла проверка меню.':resp.status===429?'Лимит запросов к ИИ достигнут.':'Ошибка сервера ИИ ('+resp.status+').'));error.code=err?.code||('HTTP_'+resp.status);error.status=resp.status;error.reason=err?.reason;error.ingredient=typeof err?.ingredient==='string'&&/^[a-z][a-z0-9_]{0,30}$/.test(err.ingredient)?err.ingredient:null;error.max=Number.isSafeInteger(err?.max)?err.max:null;throw error}
 const data=await resp.json();const answer=data?.content;
 if(typeof answer!=='string')throw Error('Не удалось составить меню.');
 let raw;try{raw=JSON.parse(answer.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''))}catch{throw Error('ИИ вернул ответ не в формате JSON.')}
 if(rawOnly)return raw;return payload.mode==='select'?decodeSelection(raw,payload.candidates):decodeAI(raw,payload.catalog);
}
// Every chunk is generated by the live AI; no local recipe fallback.
// Keep the known staple catalog and explicit preferences; rotate the remaining
// ingredients across days to reduce the input without inventing products.
function compactDailyCatalog(base,days,used){
 const p=base.profile,available=Object.keys(base.catalog).filter(id=>(p.quantityLimits[id]||0)>(used[id]||0));
 const preferred=new Set([...p.pantry,...p.likes.map(wishKey),...(p.wishes||[]).map(wishKey)]);
 const essential=available.filter(id=>baseFoodIds.has(id)||preferred.has(id));
 const optional=available.filter(id=>!essential.includes(id));
 const start=optional.length?(days[0]*5)%optional.length:0;
 const rotated=[...optional.slice(start),...optional.slice(0,start)];
 return new Set([...essential,...rotated.slice(0,Math.max(0,42-essential.length))]);
}
// Compare substantive ingredients; a garnish should not make a duplicate appear unique.
function varietyKeys(ingredients,catalog){
 return Object.keys(ingredients).filter(id=>id!=='oil'&&id!=='user_01ne4xnv'&&id!=='user_01ca56fr'&&(!catalog||Object.hasOwn(catalog,id))).sort();
}
function recentCombinations(accepted,catalog,maxChars=190){
 const groups=new Map(),rows=[];
 for(const slot of [...accepted.plan].reverse()){
  const recipe=accepted.recipes[slot.id];if(!recipe)continue;
  const keys=varietyKeys(recipe.ingredients,catalog);if(!keys.length)continue;
  if(!groups.has(slot.meal))groups.set(slot.meal,new Map());
  const group=groups.get(slot.meal),row=slot.meal+': '+keys.join('+');
  group.set(row,(group.get(row)||0)+1);
 }
 // Reserve one recent combination per meal type before filling with frequent repeats.
 const queues=[...groups.values()].map(group=>{
  const entries=[...group.entries()];
  return [entries[0][0],...entries.slice(1).sort((a,b)=>b[1]-a[1]).map(([row])=>row)];
 });
 while(queues.some(q=>q.length)&&rows.length<6){
  for(const queue of queues){
   if(!queue.length)continue;
   const row=queue.shift();
   if([...rows,row].join('; ').length<=maxChars)rows.push(row);
   if(rows.length>=6)break;
  }
 }
 return rows.join('; ');
}
function weeklyPartPayload(base,days,accepted,timeout,weeklyPackageBudget){
 const used=Object.create(null);
 for(const item of accepted.plan)for(const [id,n] of Object.entries(accepted.recipes[item.id].ingredients))used[id]=(used[id]||0)+n;
 const catalog={},quantityLimits={},dailyQuantityLimits={},servingQuantityLimits={},packageRemainders={};
 const p=base.profile,selected=compactDailyCatalog(base,days,used);
 for(const [id,row] of Object.entries(base.catalog)){
  if(!selected.has(id))continue;
  const remaining=(p.quantityLimits[id]||0)-(used[id]||0);
  const limit=customId(id)?Math.max(servingGuard[id],Math.ceil(weeklyGuard[id]*days.length/7)):remaining;
  const n=Math.min(remaining,limit);
  if(n<1)continue;
  catalog[id]=row;quantityLimits[id]=n;
  dailyQuantityLimits[id]=Math.min(n,p.dailyQuantityLimits[id]);
  servingQuantityLimits[id]=Math.min(n,p.servingQuantityLimits[id]);
  if(weeklyPackageBudget&&used[id]&&row.price!==null&&!p.pantry.includes(id)){
   const consumed=used[id]*p.servings,remainingPackage=Math.ceil(consumed/row.package)*row.package-consumed;
   if(remainingPackage>0)packageRemainders[id]=remainingPackage;
  }
 }
 const previousCost=accepted.plan.length?decodeAI(accepted,base.catalog,[...new Set(accepted.plan.map(x=>x.day))],false).cost:0;
 const budgetLeft=Math.max(0,Math.round((p.budget-previousCost)*100)/100);
 const target=Math.floor(budgetLeft*days.length/Math.max(days.length,p.days.length-new Set(accepted.plan.map(x=>x.day)).size));
 const prefix='Только день '+days.join(', ')+'. Ориентир новых покупок '+target+' ₽, доступно всего '+budgetLeft+' ₽. Используй остатки упаковок.';
 const hint=' Избегай повторения сочетаний, если бюджет позволяет: ';
 const history=p.style==='Разнообразие'?recentCombinations(accepted,base.catalog,Math.min(190,Math.max(0,500-prefix.length-hint.length))):'';
 const correction=prefix+(history?hint+history:'');
 return {...base,catalog,correction,requestId:requestId(),timeoutMs:Math.max(1000,Math.min(100000,timeout-2500)),profile:{...p,days,quantityLimits,dailyQuantityLimits,servingQuantityLimits,pantry:p.pantry.filter(id=>Object.hasOwn(catalog,id)),dislikes:p.dislikes.filter(id=>Object.hasOwn(catalog,id)),...(weeklyPackageBudget?{budget:budgetLeft,packageRemainders}:{})}};
}
function combineWeeklyPart(accepted,raw,payload,base){
 decodeAI(raw,payload.catalog,payload.profile.days,false);
 const offset=accepted.recipes.length,usedIds=[...new Set(raw.plan.map(x=>x.id))],idMap=new Map(usedIds.map((id,i)=>[id,offset+i]));
 const combined={recipes:[...accepted.recipes,...usedIds.map(id=>raw.recipes[id])],plan:[...accepted.plan,...raw.plan.map(x=>({...x,id:idMap.get(x.id)}))],note:[accepted.note,typeof raw.note==='string'?raw.note:''].filter(Boolean).join(' ').slice(0,700)};
 const days=[...new Set(combined.plan.map(x=>x.day))];
 const checked=decodeAI(combined,base.catalog,days,days.length===base.profile.days.length);
 if(checked.cost>base.profile.budget+.01)throw Error('Общая стоимость меню выше бюджета.');
 return combined;
}
async function generateWeeklyParts(capability,signal,transport=requestAI,onProgress=()=>{},resume={}){
 const base=buildAIRequest('',100000,capability);
 const days=[...base.profile.days].sort((a,b)=>a-b);
 const groups=days.map(day=>[day]);
 // Persist validated days locally and reuse them only for the same request and backend.
 const input=JSON.stringify([capability.base||'',!!capability.weeklyPackageBudget,!!base.recipeSteps,base.profile,base.catalog]);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input));
 const fingerprint=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 let accepted={recipes:[],plan:[],note:''},next=0,retriesLeft=3;
 if(resumeIsCurrent(resume)&&resume.fingerprint===fingerprint){
  try{
   const previousDays=days.slice(0,resume.next);
   const verified=decodeAI(resume.accepted,base.catalog,previousDays,false);
   if(verified.cost<=base.profile.budget+.01){accepted=resume.accepted;next=resume.next}
  }catch{}
 }
 Object.assign(resume,{fingerprint,accepted,next,checkedAt:Date.now()});
 if(resume===weeklyResume)storeWeeklyResume();
 for(let i=next;i<groups.length;i++){
  if(signal?.aborted)throw Error('Генерация отменена.');
  onProgress(i,groups.length,accepted.plan.length/base.profile.meals.length,days.length);
  const timeout=95000,payload=weeklyPartPayload(base,groups[i],accepted,timeout,capability.weeklyPackageBudget);
  if(!Object.keys(payload.catalog).length)throw Error('Не осталось подходящих продуктов в пределах недельных ограничений.');
  const generatePart=async part=>{
   const raw=await transport(part.correction,timeout,signal,capability,part,true);
   if(signal?.aborted)throw Error('Генерация отменена.');
   try{return combineWeeklyPart(accepted,raw,part,base)}catch(e){e.status=422;throw e}
  };
  let part=payload;
  for(let attempt=0;;attempt++){
   try{accepted=await generatePart(part);break}catch(e){
    if(signal?.aborted||e.status!==422||!retriesLeft||attempt>=2)throw e;
    retriesLeft--;
    const reasons={BUDGET:'Уменьши стоимость новых покупок и используй остатки упаковок.',DAILY_QUANTITY:'Не повторяй ни один ингредиент в разных блюдах дня. Проверь maxPerDay.',PERIOD_QUANTITY:'Соблюдай maxTotal для каждого продукта.',INGREDIENT_UNAVAILABLE:'Используй только ключи из catalog.',INGREDIENT_QUANTITY:'Количество каждого продукта должно быть целым и не выше maxPerMeal.',PLAN_SHAPE:'Верни ровно один рецепт каждого указанного типа.',MISSING_HEAT:'Укажи технику для каждого шага тепловой обработки.',RECIPE_STEPS:'Укажи только существующие ключи ингредиентов, используй каждый и приготовь все продукты, требующие тепловой обработки.'};
    const ingredient=e.ingredient?` Проблемный ключ ${e.ingredient}.`:'',max=e.max?` Максимум ${e.max}.`:'';
    part={...payload,requestId:requestId(),correction:(payload.correction+' '+(reasons[e.reason]||'Проверь комплектность, ограничения и граммовки.')+ingredient+max).slice(0,500)};
   }
  }
  Object.assign(resume,{accepted,next:i+1,checkedAt:Date.now()});
  if(resume===weeklyResume)storeWeeklyResume();
  onProgress(i+1,groups.length,accepted.plan.length/base.profile.meals.length,days.length);
 }
 const result=decodeAI(accepted,base.catalog);
 Object.assign(resume,{fingerprint:'',accepted:null,next:0,checkedAt:0});
 if(resume===weeklyResume)storeWeeklyResume();
 return result;
}
function validJobState(state){
 return !!state&&['queued','running','waiting','done','failed'].includes(state.status)&&Number.isInteger(state.total)&&state.total>=1&&state.total<=7&&Number.isInteger(state.done)&&state.done>=0&&state.done<=state.total&&(state.status!=='done'||state.done===state.total&&!!state.result&&typeof state.result==='object');
}
function transientJobError(e){if(e.code==='JOB_QUEUE_FULL')return false;return e.code==='JOB_BAD_RESPONSE'||(!e.code&&!e.status)||[408,429,500,502,503,504].includes(e.status)}
function checkedJobState(state){
 if(!validJobState(state)){const e=Error('Некорректный ответ серверной задачи.');e.code='JOB_BAD_RESPONSE';throw e}
 return state;
}
async function recoverJobStatus(read,signal,pause=waitForRetry){
 for(let attempt=0;;attempt++){
  if(signal?.aborted)throw Error('Генерация отменена.');
  try{
   const state=await read();
   if(signal?.aborted)throw Error('Генерация отменена.');
   return checkedJobState(state);
  }catch(e){
   if(signal?.aborted)throw Error('Генерация отменена.');
   if(!transientJobError(e)||attempt>=2)throw e;
   await pause(1000*2**attempt,signal);
  }
 }
}
// A failed mutation response may mean the server applied it successfully.
// Never replay a mutation automatically on a transport error; read the same job.
async function recoverJobMutation(write,read,signal,pause=waitForRetry){
 if(signal?.aborted)throw Error('Генерация отменена.');
 try{
  const state=await write();
  if(signal?.aborted)throw Error('Генерация отменена.');
  return checkedJobState(state);
 }catch(e){
  if(signal?.aborted)throw Error('Генерация отменена.');
  if(!transientJobError(e))throw e;
  try{return await recoverJobStatus(read,signal,pause)}catch(statusError){
   if(signal?.aborted)throw statusError;
   if(statusError.code==='JOB_NOT_FOUND')throw e;
   throw statusError;
  }
 }
}
function requireCurrentJob(ref,base,fingerprint,signal){
 if(signal?.aborted)throw Error('Генерация отменена.');
 if(ref&&(ref.base!==base||ref.fingerprint!==fingerprint)){
  const e=Error('Параметры или цены изменились. Серверный подбор сохранён. Чтобы начать новый, сначала явно отмените прежний подбор.');
  e.code='JOB_PROFILE_CHANGED';throw e;
 }
}
async function durableRequest(ref,action,payload,capability,signal){
 let session='';
 if(['start','retry'].includes(action)){
  try{session=await menuSession(capability,signal)}
  catch(e){throw Object.assign(Error(e?.message||'Не удалось пройти проверку безопасности.'),{code:'JOB_VERIFICATION_BEFORE_SEND'})}
 }
 const r=await timedFetch(ref.base+'/api/jobs/'+action,{method:'POST',headers:{'Content-Type':'application/json',...(session?{'X-Menu-Session':session}:{})},body:JSON.stringify({token:ref.token,...(payload?{payload}:{})}),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'},action==='status'?6000:20000,signal);
 const data=await r.json();
 if(!r.ok){const error=Error(stagingAccessError(data?.code)||({JOB_ALREADY_ACTIVE:'На этой сети уже выполняется другой подбор. Продолжите его или отмените перед новым запуском.',JOB_START_LIMIT:'Достигнут лимит новых подборов на сегодня.',PILOT_ALREADY_USED:'Пробный недельный подбор уже запускали. Новый запуск закрыт.',PILOT_WEEK_ONLY:'Для прогона выберите все семь дней, завтраки, обеды и ужины.',PILOT_OWNER_ONLY:'Живой подбор пока открыт только для владельца стенда.',JOB_CANCELLED:'Предыдущий подбор был отменён. Начните новый.',JOB_RETRY_UNAVAILABLE:'Повторный подбор недоступен. Отмените задачу и измените параметры.',VERIFY_REQUIRED:'Требуется повторная проверка безопасности.',JOB_NOT_FOUND:'Серверная задача не найдена. Возможно, изменилось подключение или срок хранения истёк.',JOB_UNAVAILABLE:'Серверная очередь временно недоступна.',JOB_QUEUE_FULL:'Сейчас слишком много подборов. Попробуйте позже.',INVALID_PROFILE:'Сервер не принял параметры меню.'})[data?.code]||'Не удалось получить состояние серверной задачи.');error.code=data?.code||'JOB_HTTP';error.status=r.status;throw error}
 return data;
}
async function cancelServerJob(){
 if(serverJobCancelPending)return serverJobCancelPending;
 const ref=serverJob;if(!ref)return true;
 serverJobCancelPending=(async()=>{
  try{await durableRequest(ref,'cancel');if(serverJob?.token===ref.token)clearServerJob();return true}
  catch(e){if(e.code==='JOB_NOT_FOUND'&&!ref.confirmed){if(serverJob?.token===ref.token)clearServerJob();return true}return false}
  finally{serverJobCancelPending=null}
 })();
 return serverJobCancelPending;
}
async function acknowledgeServerJob(ref){
 try{await durableRequest(ref,'ack');if(serverJob?.token===ref.token)clearServerJob()}catch(e){if(e.code==='JOB_NOT_FOUND'&&serverJob?.token===ref.token)clearServerJob()}
}
const appliedJobKey=ref=>ref.createdAt+':'+ref.fingerprint;
let acknowledgementPending='';
function acknowledgeSavedMenu(ref){
 const saved=storedMenuState(),key=appliedJobKey(ref);
 // Only release the server copy after the same completed menu is on disk.
 if(s.lastAppliedJob!==key||saved?.lastAppliedJob!==key||!saved.plan?.length||!saved.aiRecipes?.length||JSON.stringify(saved.plan)!==JSON.stringify(s.plan)||JSON.stringify(saved.aiRecipes)!==JSON.stringify(s.aiRecipes))return false;
 if(acknowledgementPending===ref.token)return true;
 acknowledgementPending=ref.token;
 void acknowledgeServerJob(ref).then(()=>{
  if(!serverJob&&!aiBusy&&['plan','shopping'].includes(s.view))render();
 }).catch(()=>{}).finally(()=>{if(acknowledgementPending===ref.token)acknowledgementPending=''});
 return true;
}
function jobProfileKey(base,payload){return JSON.stringify([base,payload.profile,payload.catalog])}
function decodeJobPreview(state,payload){
 const raw=state.status==='done'?state.result:state.partial;
 if(!raw||!state.done||familyIssue())return null;
 const days=[...payload.profile.days].sort((a,b)=>a-b).slice(0,state.done);
 if(state.total!==payload.profile.days.length)return null;
 try{
  const result=decodeAI(raw,payload.catalog,days,state.status==='done');
  return result.cost<=payload.profile.budget?{...result,days,total:state.total}:null;
 }catch{return null}
}
function jobFailureMessage(state){
 const reason=state.failureReason||state.code;
 const reasons={
  PLAN_SHAPE:'ИИ вернул не все приёмы пищи.', SLOT_MAPPING:'ИИ перепутал приёмы пищи.', DUPLICATE_SLOT:'ИИ повторил один из приёмов пищи.',
  RECIPE_FIELDS:'ИИ вернул неполные данные рецепта.', INGREDIENT_UNAVAILABLE:'ИИ предложил продукт, которого нет в списке разрешённых.',
  INGREDIENT_QUANTITY:'ИИ указал неподходящее количество продукта.', DAILY_QUANTITY:'Не прошла проверка количества продуктов на день.',
  PERIOD_QUANTITY:'Не прошла проверка количества продуктов на неделю.', UNKNOWN_PRICE:'Не удалось проверить стоимость необходимых продуктов.',
  RECIPE_STEPS:'Не прошла проверка шагов приготовления.', MISSING_HEAT:'Не прошла проверка тепловой обработки.',
  PORTION:'Не прошла проверка размера порций.', RECIPE_COMPOSITION:'Не прошла проверка состава блюда.', DIVERSITY:'Не удалось подобрать подходящее разнообразие блюд.',
  BUDGET:'Предложенные блюда выходят за бюджет.', MODEL_PLAN:'Ответ ИИ не прошёл проверку меню.',
  MODEL_TRUNCATED:'Модель не успела дописать ответ целиком.', MODEL_EMPTY:'Модель вернула пустой ответ.', MODEL_JSON:'Модель вернула ответ не в ожидаемом формате.',
  PROVIDER_NETWORK:'Сервер не смог связаться с AnyModel.', PROVIDER_AUTH:'AnyModel отклонил подключение.', PROVIDER_BALANCE:'AnyModel сообщил о недостаточном балансе.',
  PROVIDER_LIMIT:'AnyModel ограничил число запросов.', PROVIDER_HTTP:'AnyModel вернул ошибку.', PROVIDER_RESPONSE:'Не удалось прочитать ответ AnyModel.',
  TIMEOUT:'Ответ ИИ не пришёл вовремя.', NO_INGREDIENTS:'Не осталось подходящих продуктов в пределах ограничений.'
 };
 const detail=Object.hasOwn(reasons,reason)?reasons[reason]:'';
 let message=state.code==='PILOT_CALL_LIMIT'?'Достигнут лимит запросов пробного подбора. Новый запуск закрыт.':'Подбор остановлен.';
 if(detail)message+=' '+detail;
 if(state.done>0)message+=' Готовые дни сохранены.';
 if(state.canRetry)message+=state.done>0?' Можно доготовить оставшиеся дни.':' Можно повторить попытку.';
 return message;
}
function recordJobProgress(ref,state,capability,payload,profileKey){
 delete ref.lookupIssue;
 Object.assign(ref,{confirmed:true,status:state.status,done:state.done,total:state.total,retryAt:state.retryAt||0,
  canRetry:state.canRetry===true&&!capability.paused,paused:!!capability.paused,code:state.code||'',pausedAfter:state.pausedAfter||'',failureReason:state.failureReason||''});
 try{storeServerJob()}catch{}
 if(state.partial||capability.paused&&state.status==='done'){
  const preview=decodeJobPreview(state,payload);
  serverPreview=preview?{...preview,token:ref.token,profileKey,capability}:null;
 }
}
async function durableWeekly(capability,signal,onProgress,retryRequested=false,checkOnly=false){
 // Older saved jobs must keep their original catalog when comparing the recovery key.
 const payload=buildAIRequest('',100000,capability,{keepPreviousCatalog:!!serverJob&&serverJob.catalogPolicy!=='equipment-v1'});
 if(!Object.keys(payload.catalog).length&&!serverJob)throw Error('Нет продуктов, подходящих под ваши ограничения. Проверьте профиль.');
 const profileKey=jobProfileKey(capability.base,payload);
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(profileKey));
 const fingerprint=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
 if(serverJobCancelPending)await serverJobCancelPending;
 requireCurrentJob(serverJob,capability.base,fingerprint,signal);
 const freshStart=!serverJob;
 if(freshStart){
  if(capability.paused)throw Error(STAGING_PAUSED_MESSAGE);
  if(checkOnly)throw Error('Нет сохранённого подбора.');
  serverJob={base:capability.base,token:Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join(''),fingerprint,catalogPolicy:'equipment-v1',createdAt:Date.now(),confirmed:false,status:'queued',done:0,total:payload.profile.days.length};
  try{storeServerJob()}catch{serverJob=null;throw Error('Не удалось сохранить ключ восстановления. Разрешите локальное хранилище браузера.')}
 }
 const ref=serverJob;let state;
 const readStatus=()=>durableRequest(ref,'status',null,capability,signal);
 const readWithRecovery=async()=>{
  if(navigator.onLine===false)throw jobConnectionError();
  try{return await recoverJobStatus(readStatus,signal)}
  catch(e){if(!signal?.aborted&&transientJobError(e))throw jobConnectionError();throw e}
 };
 const mutate=(action,body)=>recoverJobMutation(()=>durableRequest(ref,action,body,capability,signal),readStatus,signal);
 const start=async()=>{
  if(signal?.aborted)throw Error('Генерация отменена.');
  try{
   try{return await mutate('start',payload)}catch(first){
    if(first.code!=='VERIFY_REQUIRED')throw first;
    sessionCache=null;return await mutate('start',payload);
   }
  }catch(e){
   // These failures prove that the server did not start a job. Keep the token
   // on a lost response: the accepted start may otherwise be charged twice.
   if(!ref.confirmed&&serverJob?.token===ref.token&&['JOB_VERIFICATION_BEFORE_SEND','VERIFY_REQUIRED','JOB_CANCELLED','JOB_ALREADY_ACTIVE','JOB_START_LIMIT','JOB_QUEUE_FULL','INVALID_PROFILE'].includes(e.code))clearServerJob();
   throw e;
  }
 };
 if(freshStart)state=await start();
 else{
  try{state=await readWithRecovery()}catch(e){
   if(e.code!=='JOB_NOT_FOUND'||ref.confirmed||capability.paused||checkOnly)throw e;
   state=await start();
  }
 }
 if(retryRequested&&!capability.paused&&state.status==='failed'&&state.canRetry){try{state=await mutate('retry',null)}catch(e){if(e.code!=='VERIFY_REQUIRED')throw e;sessionCache=null;state=await mutate('retry',null)}}
 const started=Date.now();
 for(;;){
  if(signal?.aborted||serverJob?.token!==ref.token)throw Error('Генерация отменена.');
  if(!validJobState(state))throw Error('Некорректный ответ серверной задачи. Повторите проверку подбора.');
  recordJobProgress(ref,state,capability,payload,profileKey);
  onProgress(state.done,state.total,state.status,state.retryAt,state.code);
  if(capability.paused)throw Error(STAGING_PAUSED_MESSAGE);
  if(state.status==='done'){
   const result=decodeAI(state.result,payload.catalog);
   if(result.cost>payload.profile.budget)throw Error('Меню выше бюджета.');
   return {...result,serverJobRef:ref};
  }
  if(state.status==='failed'){
   if(state.code==='STAGING_PAUSED'&&!state.canRetry)throw Error(STAGING_PAUSED_MESSAGE);
   throw Error(jobFailureMessage(state));
  }
  if(!['queued','running','waiting'].includes(state.status))throw Error('Некорректное состояние серверной задачи.');
  if((state.status==='waiting'&&state.retryAt>Date.now()+30000)||Date.now()-started>240000){
   const error=Error('Подбор продолжается на сервере. Можно закрыть приложение и вернуться позже.');error.code='JOB_PENDING';throw error;
  }
  await waitForRetry(state.status==='waiting'?Math.min(15000,Math.max(3000,(state.retryAt||0)-Date.now())):4000,signal);
  state=await readWithRecovery();
 }
}
function jobWaitMessage(code,retryAt){
 if(!Number.isFinite(retryAt)||retryAt<=Date.now())return 'Ожидаем доступности сервера.';
 const now=new Date(), retry=new Date(retryAt);
 const time=retry.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
 const day=retry.toDateString()===now.toDateString()?'':retry.toLocaleDateString('ru-RU',{day:'numeric',month:'long'})+' ';
 return (code==='DAILY_LIMIT'?'Дневной лимит исчерпан. ':'Сервер занят. ')+'Продолжим не раньше '+day+time+' по вашему времени.';
}
function updateGenerationProgress(done,total,message){
 if(!Number.isInteger(done)||!Number.isInteger(total)||total<1||total>7||done<0||done>total)return;
 generationDays={done,total};generationProgress='Готово '+done+' из '+total+' дней. '+message;
 const status=document.querySelector('#generation-status');
 if(status&&status.textContent!==generationProgress)status.textContent=generationProgress;
 const bar=document.querySelector('#generation-days');
 if(bar){bar.hidden=false;if(bar.max!==total)bar.max=total;if(bar.value!==done)bar.value=done}
 const preview=document.querySelector('#generation-preview');
 if(preview){
  const markup=serverPreviewMarkup();
  if(preview.dataset.days!==String(done)||Boolean(preview.firstElementChild)!==Boolean(markup)){
   const active=document.activeElement?.closest?.('summary');
   const focusedDay=active&&preview.contains(active)?active.parentElement.dataset.previewDay:null;
   const expanded=new Set(Array.from(preview.querySelectorAll('details[data-preview-day][open]'),el=>el.dataset.previewDay));
   preview.innerHTML=markup;
   preview.dataset.days=String(done);
   for(const detail of preview.querySelectorAll('details[data-preview-day]')){
    detail.open=expanded.has(detail.dataset.previewDay);
    if(detail.dataset.previewDay===focusedDay)detail.querySelector('summary')?.focus({preventScroll:true});
   }
  }
  const openMenu=document.querySelector('#generation-open-menu');
  if(openMenu)openMenu.hidden=s.view!=='shopping'||!markup;
 }
}
async function generateAI({retryRequested=false,checkOnly=false,returnToWeek=false}={}){
 if(aiBusy)return;
 if(!menuIsCurrent()){renderMenuConflict();return}
 if(checkOnly&&!serverJob)return;
 if(checkOnly&&!retryRequested&&serverJob?.status==='done'&&acknowledgeSavedMenu(serverJob)){generationError='';render();return}
 const fromQuiz=s.view==='quiz',tab=fromQuiz?'shopping':s.view==='plan'?'plan':'shopping';
 const inputIssue=familyIssue()||(!serverJob&&s.budget===0?'При бюджете 0 ₽ нельзя составить меню: для него нужны покупки. Укажите сумму больше нуля.':'');
 if(inputIssue){
  generationError=inputIssue;
  if(returnToWeek&&!serverJob){s.weeklySetup=true;s.step=LAST_STEP;s.view='quiz'}else s.view=tab;
  render();document.querySelector('.week-submit-error')?.focus();return;
 }if(!portions()||!slots()||!s.storeChoices.length){generationError='заполните количество людей, дни, приёмы пищи и магазины';s.view=tab;render();return}
 generationTab=tab;generationError='';s.error='';
 aiBusy=true;aiError='';const token=++generationToken,startedAt=Date.now(),controller=new AbortController();generationController=controller;s.view=tab;generationStartedAt=Date.now();generationProgress='';generationDays=null;save();render();generationStatusTimer=setTimeout(()=>{if(token===generationToken&&aiBusy){const el=document.querySelector('#generation-status');if(el)el.textContent='Ещё ждём ответа. Пока оставьте вкладку открытой.'}},10000);
 try{
 const [capability]=await Promise.all([serverCapability(controller.signal),serverJob?null:refreshPublicPrices(controller.signal)]);
 if(token!==generationToken)return;
 if(!menuIsCurrent()){renderMenuConflict();return}
 if(capability.mode==='staging-login')throw Error(STAGING_LOGIN_MESSAGE);
 const stagePaused=onStaging&&(capability.mode==='staging-paused'||capability.paused);
 // Clear only a confirmed missing job. Never substitute catalog recipes for AI.
 if(stagePaused&&capability.durableJobs&&serverJob&&!checkOnly&&!retryRequested&&!serverJobCancelPending){
  const previous=serverJob;
  try{await durableRequest(previous,'status',null,capability,controller.signal)}catch(e){
   if(e.code==='JOB_NOT_FOUND'&&serverJob===previous&&token===generationToken)clearServerJob();
  }
  if(token!==generationToken)return;
 }
 if(stagePaused&&!serverJob)throw Error(STAGING_PAUSED_MESSAGE);
 if(capability.mode==='local'){
  if(serverJob)throw jobConnectionError();
  throw Error(onStaging?'Не удалось подключиться к серверу ИИ. Ответы анкеты сохранены.':'Не удалось подключиться к серверу ИИ.');
 }
 if(s.budget===0&&!capability.zeroBudget)throw Error('Для нулевого бюджета требуется обновление сервера.');if((s.allergies.length||s.customAllergies.length)&&!capability.recipeSteps)throw Error('Сервер с проверкой рецептов для вашего профиля пока недоступен.');
 if(serverJob&&!capability.durableJobs)throw Error('Серверная задача пока недоступна. Повторите позже, чтобы не потерять прогресс.');
 if(serverJob&&s.days.length===1)throw Error('Есть сохранённый серверный подбор. Чтобы начать подбор на один день, сначала явно отмените предыдущую задачу.');
 let result,retried=false;const compact=false,remaining=()=>Math.max(1000,205000-(Date.now()-startedAt));
 if(capability.mode==='generate'&&s.days.length>1&&capability.durableJobs){clearTimeout(generationStatusTimer);result=await durableWeekly(capability,controller.signal,(done,all,status,retryAt,code)=>{if(token!==generationToken)return;updateGenerationProgress(done,all,status==='waiting'?jobWaitMessage(code,retryAt):status==='done'?'Проверяем общий бюджет и меню.':status==='failed'?'Подбор остановлен.':'Можно закрыть вкладку и вернуться позже.')},retryRequested,checkOnly);retried=true;}
 else if(capability.mode==='generate'&&s.days.length>1){clearTimeout(generationStatusTimer);result=await generateWeeklyParts(capability,controller.signal,requestAI,(part,count,done,all)=>{if(token!==generationToken)return;updateGenerationProgress(done,all,part===count?'Проверяем общий бюджет и меню.':'Подбираем блюда на следующий день.');},weeklyResume);retried=true;}else{
 try{result=await requestAI('',Math.min(compact?27000:100000,remaining()),controller.signal,capability)}catch(e){
  if(token!==generationToken)return;if(compact||(e.status&&e.status!==422)||(!e.status&&!/Слишком|Мало разнообразных|порци|некоррект|неполный|запрещённый|Повтор|ограничени|Не найден|неправильный|формате JSON/i.test(e.message||''))||remaining()<15000)throw e;
  retried=true;result=await requestAI('Исправь меню: '+e.message+'. Соблюдай бюджет, проверь количества и разнообразие.',Math.min(100000,remaining()),controller.signal,capability)
 }
 if(token!==generationToken)return;if(!compact&&!retried&&result.cost>s.budget&&remaining()>=10000){try{const retry=await requestAI('Собери более экономный вариант строго в пределах '+s.budget+' ₽. Используй доступные ингредиенты, не уменьшай полноценные порции.',Math.min(100000,remaining()),controller.signal,capability);if(retry.cost<result.cost)result=retry}catch{}}
 }
 if(token!==generationToken)return;if(result.cost>s.budget)throw Error('Меню выше бюджета');
 if(!menuIsCurrent()){renderMenuConflict();return}
 renewMenuRevision();
 recipes.splice(baseCount);recipes.push(...result.fresh);s.aiRecipes=result.fresh;s.plan=result.plan;delete s.weeklyBackup;s.customProductsSupported=!!capability.customProducts;s.aiRecipes=recipes.slice(builtinCount);s.editingQuiz=false;s.source='ai';s.aiNote=result.note;s.checked=[];s.checkedAmounts={};purchaseBaseline=null;s.error='';
 if(result.serverJobRef){
  s.lastAppliedJob=appliedJobKey(result.serverJobRef);
  if(save())acknowledgeSavedMenu(result.serverJobRef);
 }else delete s.lastAppliedJob;
 }catch(e){
 if(token!==generationToken)return;
 if(serverJob&&['JOB_STATUS_UNREACHABLE','JOB_NOT_FOUND'].includes(e.code)){
  serverJob.lookupIssue=e.code==='JOB_NOT_FOUND'?'missing':'connection';
  try{storeServerJob()}catch{}
 }
 generationError=e.message||'не удалось составить меню с ИИ. попробуйте ещё раз.';
 }
 finally{if(token===generationToken){clearTimeout(generationStatusTimer);generationController=null;s.lastGenerationSeconds=Math.round((Date.now()-startedAt)/100)/10;aiBusy=false;const backToBudget=returnToWeek&&!!generationError&&!serverJob&&generationError!==STAGING_LOGIN_MESSAGE;if(backToBudget){s.weeklySetup=true;s.step=LAST_STEP;s.view='quiz'}else s.view=generationTab||tab;s.editingQuiz=false;generationTab='';render();window.scrollTo(0,0);if(backToBudget)document.querySelector('.week-submit-error')?.focus()}}
}
