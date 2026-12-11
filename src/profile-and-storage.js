// Older mobile WebKit can load the app without these newer built-ins.
if(typeof Object.hasOwn!=='function'){
 Object.defineProperty(Object,'hasOwn',{value:(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key),writable:true,configurable:true});
}
const stores=['Пятёрочка','Магнит','Чижик','Дикси','Перекрёсток','Лента','Ашан','ВкусВилл','Светофор','Верный','Монетка','Другой'];
const defaults={step:0,store:'',adults:1,children:0,meals:['Завтрак','Обед','Ужин'],days:[0,1,2,3,4,5,6],equipment:['Плита'],diet:'Без ограничений',style:'Разнообразие',calories:'Без подсчётов',allergies:[],dislikes:[],budget:4500,plan:[],checked:[],view:'quiz',search:''};const initialMenuState=storedMenuState();let s={...JSON.parse(JSON.stringify(defaults)),...initialMenuState,search:''};
if(!s.quizV2){s.step=0;s.view='quiz';s.quizV2=true}
s.storeChoices=Array.isArray(s.storeChoices)?s.storeChoices.filter(x=>stores.includes(x)):(stores.includes(s.store)?[s.store]:[]);
s.store=s.storeChoices[0]||'';
delete s.pantry;
if(s.weeklyBackup)delete s.weeklyBackup.pantry;
const weekTasteOptions=['Солёное','Сладкое','Острое','Жареное','Запечённое','Лёгкое и сбалансированное'];
for(const k of ['tasteWant','tasteAvoid'])s[k]=Array.isArray(s[k])?weekTasteOptions.filter(x=>s[k].includes(x)):[];
s.tasteAvoid=s.tasteAvoid.filter(x=>!s.tasteWant.includes(x));
for(const k of ['meals','days','equipment','allergies','dislikes','plan','checked'])if(!Array.isArray(s[k]))s[k]=defaults[k].slice();
s.days=[...new Set(s.days.filter(n=>Number.isInteger(n)&&n>=0&&n<=6))];s.meals=[...new Set(s.meals.filter(m=>['Завтрак','Обед','Ужин','Перекусы'].includes(m)))];s.adults=Math.max(0,Math.min(20,Math.floor(Number(s.adults)||0)));s.children=Math.max(0,Math.min(20,Math.floor(Number(s.children)||0)));s.budget=Math.max(0,Math.min(20000,Math.round(Number.isFinite(Number(s.budget))?Number(s.budget):4500)));s.step=Math.max(0,Math.min(14,Math.floor(Number(s.step)||0)));if(s.view==='extras'&&!['quiz','shopping','plan','settings'].includes(s.extrasReturn))s.extrasReturn=s.plan.length?'shopping':'quiz';// Recipe routes are restored and validated after the recipe catalog has loaded.

s.likes=Array.isArray(s.likes)?s.likes:[];
s.customDislikes=Array.isArray(s.customDislikes)?s.customDislikes:[];
s.customLikes=Array.isArray(s.customLikes)?s.customLikes:[];
s.goal=typeof s.goal==='string'?s.goal:'Обычное питание';
s.nutritionProfile=s.nutritionProfile&&typeof s.nutritionProfile==='object'?s.nutritionProfile:{};s.nutritionProfile.share=false;
const LAST_STEP=14;
if(!s.profileFlowV1){s.profileComplete=!!s.plan.length||s.view!=='quiz';s.weeklySetup=false;if(!s.profileComplete&&s.step)s.step=2;s.profileFlowV1=true}
s.profileComplete=!!s.profileComplete;s.weeklySetup=!!s.weeklySetup;s.healthRestriction=['Нет','Есть рекомендации врача','Не уверен'].includes(s.healthRestriction)?s.healthRestriction:'Нет';
s.preferenceDraft=Object.fromEntries(['likes','dislikes','weekLikes','weekDislikes'].map(k=>[k,typeof s.preferenceDraft?.[k]==='string'?s.preferenceDraft[k].slice(0,70):'']));
s.weeklyTasteSkipped=s.weeklyTasteSkipped===true;
const weeklyRetryStep=()=>s.weeklyTasteSkipped?3:LAST_STEP;
const quizSteps=()=>s.weeklySetup?(s.weeklyTasteSkipped?[3,14]:[3,12,13,14]):s.editingQuiz?[2,7,8,9,6,10,11,5,1]:[2,9,1];
const quizStep=n=>n===0?0:s.weeklySetup&&n===9?9:quizSteps().includes(n)?n:quizSteps()[0];s.step=quizStep(!s.weeklySetup&&!s.editingQuiz&&[5,6,7].includes(s.step)?(s.step===7?9:1):s.step);
const quizIndex=()=>s.weeklySetup&&s.step===9?quizSteps().length:quizSteps().indexOf(s.step)+1;
const nextStep=()=>{const steps=quizSteps();return steps[quizIndex()]??steps[steps.length-1]};
const previousStep=()=>quizSteps()[quizIndex()-2]??0;
const weeklyKeys=['days','meals','budget','tasteWant','tasteAvoid','weekLikes','weekDislikes','weekCustomLikes','weekCustomDislikes'];
function restoreWeekly(){clearWeeklyResume();if(s.weeklyBackup){for(const k of weeklyKeys)if(Object.hasOwn(s.weeklyBackup,k))s[k]=s.weeklyBackup[k];delete s.weeklyBackup}s.weeklySetup=false;s.weeklyTasteSkipped=false;s.preferenceDraft.weekLikes='';s.preferenceDraft.weekDislikes='';syncCustomProducts()}
function startWeekly(){if(!s.profileComplete){s.view='quiz';s.weeklySetup=false;s.step=0;render();return}restoreWeekly();s.weeklyBackup=Object.fromEntries(weeklyKeys.map(k=>[k,JSON.parse(JSON.stringify(s[k]))]));s.weekLikes=[];s.weekDislikes=[];s.weekCustomLikes=[];s.weekCustomDislikes=[];s.tasteWant=[];s.tasteAvoid=[];s.preferenceDraft.weekLikes='';s.preferenceDraft.weekDislikes='';s.weeklySetup=true;s.weeklyReturn=s.view==='shopping'?'shopping':'plan';s.view='quiz';s.step=3;s.search='';generationError='';render();window.scrollTo(0,0)}
function finishProfile(){const editing=s.editingQuiz;s.profileComplete=true;s.weeklySetup=false;s.step=0;s.view=editing?'settings':'plan';s.editingQuiz=false;s.error='';generationError='';if(!editing){startWeekly();return}render();window.scrollTo(0,0)}
function saveBioFields(){const p=s.nutritionProfile,read=(id,min,max)=>{const el=document.querySelector(id),v=el?.value.trim();if(!v)return null;const n=Number(v);if(!Number.isFinite(n)||n<min||n>max||(id==='#profile-age'&&!Number.isInteger(n)))throw Error('проверьте возраст, рост и вес');return n};try{const age=read('#profile-age',18,120);s.nutritionProfile={...p,age,height:read('#profile-height',100,250),weight:read('#profile-weight',30,350),activity:document.querySelector('#profile-activity')?.value||'не указано',body:document.querySelector('#profile-body')?.value||'не указано',share:false};return true}catch(e){inlineError('bio-error',e.message);return false}}
function bioFields(){const p=s.nutritionProfile;const select=(id,vals,v)=>'<select class="extraField" id="'+id+'">'+vals.map(x=>'<option '+(v===x?'selected':'')+'>'+x+'</option>').join('')+'</select>';return '<div class="extra-form"><label>возраст, лет<input class="extraField" id="profile-age" type="number" inputmode="numeric" min="18" max="120" placeholder="например, 30" value="'+esc(p.age??'')+'"></label><label>рост, см<input class="extraField" id="profile-height" type="number" inputmode="numeric" min="100" max="250" placeholder="например, 170" value="'+esc(p.height??'')+'"></label><label>вес, кг<input class="extraField" id="profile-weight" type="number" inputmode="decimal" min="30" max="350" step="0.1" placeholder="например, 70" value="'+esc(p.weight??'')+'"></label><label>активность'+select('profile-activity',['не указано','малоподвижный','умеренно активный','активный','регулярные тренировки'],p.activity)+'</label><label>телосложение (по желанию)'+select('profile-body',['не указано','стройное','среднее','крупное'],p.body)+'</label><p class="inline-error" id="bio-error" role="alert" hidden></p></div><section id="nutrition-preview" class="nutrition-preview" aria-live="polite">'+estimateMarkup(p)+'</section>'}
const childGroups=['до 2 лет','2–5 лет','6–9 лет','10–13 лет','14–17 лет'];
s.childDetails=Array.isArray(s.childDetails)?s.childDetails.slice(0,s.children).map(x=>({age:childGroups.includes(x?.age)?x.age:'',portion:[0,.5,.75,1].includes(x?.portion)?x.portion:null})):[];
function syncChildren(){while(s.childDetails.length<s.children)s.childDetails.push({age:'',portion:null});s.childDetails.length=s.children}
syncChildren();
function childReady(){return s.childDetails.every(x=>childGroups.includes(x.age)&&(x.age==='до 2 лет'?x.portion===0:[.5,.75,1].includes(x.portion)))}
function unverifiedAllergens(){return (s.customAllergies||[]).filter(x=>!baseFoodIds.has(wishKey(x)))}
function familyIssue(){if(s.healthRestriction==='Есть рекомендации врача'||s.healthRestriction==='Не уверен')return 'для специального лечебного питания автоматическое меню не заменяет рекомендации врача. уточните ограничения в профиле перед подбором.';const unverified=unverifiedAllergens();if(unverified.length)return 'Не удалось проверить сохранённые записи об аллергии: '+unverified.slice(0,3).map(x=>'«'+x+'»').join(', ')+(unverified.length>3?' и ещё '+(unverified.length-3):'')+'. Проверьте записи. Подбор не запустится, пока ограничение нельзя учесть.';if(s.children&&!childReady())return 'укажите возраст и примерный размер порции для каждого ребёнка в анкете';if(s.children&&['Низкоуглеводное','Высокобелковое','Высокоуглеводное'].includes(s.diet))return 'для общего семейного меню с детьми выберите обычный тип питания';return ''}
function childFields(){if(!s.children)return '';return '<div class="child-fields">'+s.childDetails.map((x,i)=>'<div class="panel child-panel"><b>ребёнок '+(i+1)+'</b><label>возраст<select class="extraField" data-child-age="'+i+'"><option value="">выберите возраст</option>'+childGroups.map(a=>'<option '+(x.age===a?'selected':'')+' value="'+a+'">'+a+'</option>').join('')+'</select></label>'+(x.age==='до 2 лет'?'<p>питание до 2 лет рассчитывается отдельно и не включается в это меню.</p>':'<label>обычный размер порции<select class="extraField" data-child-portion="'+i+'"><option value="">выберите размер</option>'+[[.5,'половина взрослой порции'],[.75,'¾ взрослой порции'],[1,'как у взрослого']].map(([p,l])=>'<option '+(x.portion===p?'selected':'')+' value="'+p+'">'+l+'</option>').join('')+'</select></label>')+'</div>').join('')+'<p class="small-note">это размер порций, не детские нормы питания.</p></div>'}
const storeLabel=()=>s.storeChoices.join(', ')||'Магазин не выбран';
const hasStore=k=>s.storeChoices.includes(k);
const norm=x=>String(x).toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[^а-яa-z0-9]+/g,' ').trim();
const blockedNames=()=>[...s.customDislikes,...s.weekCustomDislikes].map(norm).filter(Boolean);
function nameBlocked(name){const n=' '+norm(name)+' ';return blockedNames().some(x=>n.includes(' '+x+' ')||x.length>=5&&norm(name).includes(x))}
if(!s.recipeV4){s.recipeV5=true;const oldBase=s.recipeV3?49:s.quantityV1?36:28;if(Array.isArray(s.plan))s.plan=s.plan.map(p=>p.id>=oldBase?{...p,id:p.id+builtinCount-oldBase}:p);s.quantityV1=true;s.recipeV3=true;s.recipeV4=true}
if(!s.recipeV5){if(s.recipeV4&&Array.isArray(s.plan))s.plan=s.plan.map(p=>p&&p.id>=57?{...p,id:p.id+builtinCount-57}:p);s.recipeV5=true}
if(Array.isArray(s.aiRecipes))recipes.push(...s.aiRecipes.filter(r=>r&&typeof r.name==='string'&&r.ingredients));
// Migrate recurring purchases into name-only menu wishes.
s.extras=Array.isArray(s.extras)?s.extras.filter(x=>x&&/^extra_[a-z0-9]+$/.test(x.id)&&typeof x.name==='string'&&norm(x.name)).map(x=>({id:x.id,name:x.name.trim().slice(0,100),enabled:x.enabled!==false})).slice(0,40):[];
s.extras=s.extras.filter((x,i,a)=>a.findIndex(y=>norm(y.name)===norm(x.name))===i);
if(!s.wishesV1){s.checked=s.checked.filter(k=>!k.startsWith('extra_'));s.wishesV1=true}
s.wishesV2=true;
s.customAllergies=Array.isArray(s.customAllergies)?[...new Set(s.customAllergies.filter(x=>typeof x==='string'&&norm(x)).map(x=>x.slice(0,70)))].slice(0,20):[];
function syncExtras(){wishFood.cookie[1]=cookieReference.price/cookieReference.pack*1000;wishFood.cookie[3]=cookieReference.pack;for(const [k,f] of Object.entries(wishFood))food[k]=[...f]}
syncExtras();
const baseFoodIds=new Set(Object.keys(food));
const customId=k=>typeof k==='string'&&/^user_[a-z0-9]{8,24}$/.test(k);
const expandedCatalog=Object.fromEntries(Object.entries(embeddedPriceRows).filter(([k,v])=>customId(k)&&v.ingredient&&v.limits));
for(const [k,v] of Object.entries(expandedCatalog))food[k]=[v.ingredient,null,v.category,1,v.unit];
const weightedPrice=row=>row&&/^(?:цена\s+)?за\s*\d+(?:[.,]\d+)?\s*(?:кг|г|л|мл)$/i.test(String(row.size||'').trim());
const heatRequired=k=>['chicken','fish','turkey','pork','egg','rice','buck','pasta','potato','lentil','flour','millet'].includes(k)||expandedCatalog[k]?.heat===true;
if(!s.weekFlowV2){s.weekLikes=[];s.weekDislikes=[];s.weekCustomLikes=s.extras.filter(x=>x.enabled!==false).map(x=>x.name);s.weekCustomDislikes=s.extras.filter(x=>x.enabled===false).map(x=>x.name);s.dislikes=[...new Set([...s.dislikes,...(Array.isArray(s.excludedFoods)?s.excludedFoods:[])])];s.excludedFoods=[];if(s.view==='extras'){s.view=s.profileComplete?'plan':'quiz';s.weeklySetup=false;s.step=0}s.weekFlowV2=true}
for(const k of ['weekLikes','weekDislikes','weekCustomLikes','weekCustomDislikes'])s[k]=Array.isArray(s[k])?[...new Set(s[k].filter(x=>typeof x==='string'&&x.trim()&&x.length<=100))].slice(0,30):[];
function syncWeekWishes(){const names=[...s.weekLikes.map(k=>food[k]?.[0]),...s.weekCustomLikes].filter(x=>typeof x==='string'&&norm(x));s.extras=[...new Map(names.map(n=>[norm(n),n])).values()].slice(0,40).map((name,i)=>({id:'extra_week'+i.toString(36),name,enabled:true}))}
s.excludedFoods=Array.isArray(s.excludedFoods)?[...new Set(s.excludedFoods.filter(k=>baseFoodIds.has(k)))]:[];
s.customFoods=Array.isArray(s.customFoods)?s.customFoods.filter(x=>x&&customId(x.id)&&typeof x.name==='string'&&norm(x.name)&&x.name.length<=100).slice(-120):[];
let activeCustom=new Set();
function syncCustomProducts(){
 for(const x of s.customFoods)if(!Object.hasOwn(food,x.id))food[x.id]=[x.name,null,'Свои продукты',1,'г'];
 syncWeekWishes();
 for(const name of [...s.extras.map(x=>x.name),...s.customLikes].filter(x=>typeof x==='string'&&norm(x))){if(wishKey(name))continue;if(s.customFoods.length>=120){const keep=new Set([...s.plan.flatMap(p=>Object.keys(recipes[p.id]?.ingredients||{})),...s.extras.map(x=>wishKey(x.name)),...s.customLikes.map(wishKey)]);const drop=s.customFoods.findIndex(x=>!keep.has(x.id));if(drop<0)continue;if(!Object.hasOwn(expandedCatalog,s.customFoods[drop].id)){delete food[s.customFoods[drop].id];delete priceMeta[s.customFoods[drop].id]}s.customFoods.splice(drop,1)}let h=2166136261;for(const ch of norm(name))h=Math.imul(h^ch.charCodeAt(0),16777619);const stem='user_'+(h>>>0).toString(36).padStart(8,'0');let id=stem,n=0;while(Object.hasOwn(food,id))id=stem+(++n).toString(36);const item={id,name:name.trim().slice(0,100)};s.customFoods.push(item);food[id]=[item.name,null,'Свои продукты',1,'г']}
 activeCustom=new Set([...Object.keys(expandedCatalog),...s.extras.filter(x=>x.enabled!==false).map(x=>wishKey(x.name)),...s.customLikes.map(wishKey),...s.likes,...s.weekLikes].filter(customId));
 for(const x of s.extras.filter(x=>x.enabled===false))activeCustom.delete(wishKey(x.name));
}
syncCustomProducts();
function applyPriceRows(rows){let count=0;for(const [k,row] of Object.entries(rows||{})){if(!Object.hasOwn(food,k)||!row||typeof row.price!=='number'||!Number.isFinite(row.price)||row.price<5||row.price>5000||!Number.isInteger(row.pack)||row.pack<1||row.pack>5000||row.unit!==(food[k][4]||'г')||typeof row.url!=='string'||!/^https:\/\/5ka\.ru\/(catalog|tags|product)\//.test(row.url)||typeof row.match!=='string'||!row.match.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(row.observed||''))continue;const date=row.observed;if(!Number.isFinite(Date.parse(date))||new Date(Date.parse(date)).toISOString().slice(0,10)!==date||date>new Date().toISOString().slice(0,10))continue;const previous=priceMeta[k];if(previous&&previous.observed>date)continue;const f=food[k];f[1]=row.price*(row.unit==='шт'?1:1000)/row.pack;f[3]=weightedPrice(row)?1:row.pack;if(Object.hasOwn(wishFood,k))wishFood[k]=[...f];if(k==='cookie')cookieReference={price:row.price,pack:row.pack};priceMeta[k]={price:row.price,pack:row.pack,unit:row.unit,match:row.match,url:row.url,size:row.size,observed:row.observed,checked:row.checked||null,origin:row.origin||'legacy_snapshot'};count++}return count}
applyPriceRows(embeddedPriceRows);applyPriceRows(s.priceReference);s.priceReference={...priceMeta};
function priceStatus(k){if(localQuote(k))return 'manual';const x=priceMeta[k];if(!x)return customId(k)?'unknown':'estimate';const age=(Date.now()-Date.parse(x.observed))/86400000;return age>7?'stale':'reference'}
function wishKey(name){const n=norm(name);if(/^(печенье|печеньки|печенька|печенья|печенек)$/.test(n))return 'cookie';if(/^(шоколад|шоколадка)$/.test(n))return 'chocolate';if(/^(клубника|клубнику|клубники)$/.test(n))return 'strawberry';const aliases={груши:'user_01b55e0v',мандарины:'user_01b0fnlb',лимоны:'user_01ca56fr',сливы:'user_01rqs719',говяжийфарш:'user_010zm8xy',молоко:'milk',яблоко:'apple',яблоки:'apple',банан:'banana',бананы:'banana',курица:'chicken',индейка:'turkey',свинина:'pork',нут:'chickpea',горох:'peas',горошек:'peas',апельсин:'orange',свекла:'beet',куриноефиле:'chicken',яйцо:'egg',яйца:'egg',помидор:'tomato',огурец:'cucumber'};return (Object.hasOwn(aliases,n.replace(/ /g,''))?aliases[n.replace(/ /g,'')]:null)||Object.keys(food).find(k=>norm(food[k][0])===n)||null}
function wishKeys(){return [...new Set(s.extras.filter(x=>x.enabled!==false).map(x=>wishKey(x.name)).filter(Boolean))]}
function productExcluded(k){return s.dislikes.includes(k)||s.weekDislikes.includes(k)||s.weekCustomDislikes.some(n=>wishKey(n)===k)||s.customDislikes.some(n=>wishKey(n)===k)||customId(k)&&!activeCustom.has(k)}
function customAllowed(k){return activeCustom.has(k)&&Object.hasOwn(expandedCatalog,k)&&!s.allergies.length&&!s.customAllergies.length&&['Без ограничений','Сбалансированное'].includes(s.diet)}
function wishSafe(k){if(!k||!food[k]||productExcluded(k)||customAllergenKeys().includes(k))return false;if((s.allergies.length||s.customAllergies.length)&&['cookie','chocolate'].includes(k))return false;if(!['Без ограничений','Сбалансированное'].includes(s.diet)&&['cookie','chocolate'].includes(k))return false;if(s.diet==='Низкоуглеводное'&&k==='strawberry')return false;return !nameBlocked(food[k][0])&&!s.dislikes.includes(k)}
function wishUsed(plan=s.plan,list=recipes){return new Set(plan.flatMap(p=>Object.keys(list[p.id]?.ingredients||{})))}
function omittedWishes(plan=s.plan,list=recipes){const used=wishUsed(plan,list);return s.extras.filter(x=>x.enabled!==false&&!used.has(wishKey(x.name)))}
function wishNotice(){const missing=omittedWishes();return missing.length?'<p class="small-note" role="note">не вошли в меню: '+missing.map(x=>{const k=wishKey(x.name);return esc(x.name)+' ('+(!k?'не удалось добавить':customId(k)&&!Object.hasOwn(expandedCatalog,k)?'продукт пока не проверен в каталоге':!allowed({name:food[k][0],ingredients:{[k]:1},time:0,equipment:[]})?'ограничения питания или исключённый продукт':customId(k)&&s.source==='ai'&&!s.customProductsSupported?'нужно обновление сервера':customId(k)&&s.source==='local'?'доступно только с ИИ':'не удалось включить с учётом бюджета и меню')+')'}).join(', ')+'.</p>':''}
let storageUnsaved=false;
function guardUnsavedStorage(event){if(storageUnsaved){event.preventDefault();event.returnValue=''}}
function setStorageUnsaved(value){
 if(storageUnsaved!==value){
  storageUnsaved=value;
  if(value)window.addEventListener?.('beforeunload',guardUnsavedStorage);
  else window.removeEventListener?.('beforeunload',guardUnsavedStorage);
 }
 syncStorageNotice();
}
function syncStorageNotice(){
 if(!app.querySelector)return;
 const existing=app.querySelector('#storage-warning');
 if(!storageUnsaved){existing?.remove();return}
 if(existing)return;
 const main=app.querySelector('main');if(!main)return;
 const box=document.createElement('section');box.id='storage-warning';box.className='storage-warning';
 box.innerHTML='<p role="alert">Изменения пока не сохранены на устройстве. Не закрывайте страницу. Проверьте доступность хранилища и повторите сохранение.</p><button type="button" class="secondary" data-act="storage-retry">Повторить сохранение</button>';
 main.prepend(box);
}
const app=document.querySelector('#app'), money=n=>Number(n).toLocaleString('ru-RU',{minimumFractionDigits:0,maximumFractionDigits:2})+' ₽', esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),  portions=()=>s.adults+s.childDetails.reduce((n,x)=>n+(Number.isFinite(x.portion)?x.portion:1),0), slots=()=>s.days.length*s.meals.length;
// A passive write from another tab must not roll back saved meal settings.
const protectedMealSettings=[
 'profileComplete','children','days','meals','budget','store','storeChoices','localPriceBook',
 'diet','style','goal','equipment','healthRestriction','allergies','customAllergies','nutritionProfile',
 'likes','dislikes','customLikes','customDislikes','weekLikes','weekDislikes','weekCustomLikes',
 'weekCustomDislikes','tasteWant','tasteAvoid','extras','customFoods','excludedFoods',
];
// Purchases are merged separately so they can sync between tabs without a reload.
let purchaseBaseline=null,observedMenuStamp=menuStamp(initialMenuState),staleMenu=false;
function purchaseScope(state){
 return JSON.stringify([state.menuRevision||'',state.plan,state.aiRecipes||[],state.adults,state.childDetails||[]]);
}
function menuStamp(state){
 return state?JSON.stringify([purchaseScope(state),...protectedMealSettings.map(key=>state[key])]):null;
}
function menuIsCurrent(latest=storedMenuState()){
 if(!staleMenu&&menuStamp(latest)!==observedMenuStamp)staleMenu=true;
 return !staleMenu;
}
function renewMenuRevision(){
 s.menuRevision=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
}
function purchaseMarks(state){
 return new Map((Array.isArray(state.checked)?state.checked:[]).filter(k=>typeof k==='string').map(k=>{
  const mark=state.checkedAmounts&&Object.hasOwn(state.checkedAmounts,k)?state.checkedAmounts[k]:null;
  return [k,mark?{buy:mark.buy,unit:mark.unit}:null];
 }));
}
function storedMenuState(){
 try{return JSON.parse(localStorage.getItem('ladno-v1')||'null')}catch{return null}
}
function setPurchaseMarks(marks){
 s.checked=[...marks.keys()];
 s.checkedAmounts=Object.assign(Object.create(null),Object.fromEntries([...marks].filter(([,mark])=>mark)));
}
function mergePurchaseMarks(base,local,remote){
 const result=new Map(remote);
 for(const key of new Set([...base.keys(),...local.keys()])){
  const before=base.get(key),after=local.get(key);
  if(base.has(key)===local.has(key)&&before?.buy===after?.buy&&before?.unit===after?.unit)continue;
  if(local.has(key))result.set(key,after);else result.delete(key);
 }
 return result;
}
function save(){
 try{
  const latest=storedMenuState();
  if(!menuIsCurrent(latest))return false;
  if(!s.menuRevision)renewMenuRevision();
  const scope=purchaseScope(s);
  if(purchaseBaseline?.scope===scope&&latest?.checkedAmounts&&purchaseScope(latest)===scope){
   setPurchaseMarks(mergePurchaseMarks(purchaseBaseline.marks,purchaseMarks(s),purchaseMarks(latest)));
  }
  localStorage.setItem('ladno-v1',JSON.stringify(s));
  observedMenuStamp=menuStamp(s);
  purchaseBaseline={scope,marks:purchaseMarks(s)};
  setStorageUnsaved(false);return true;
 }catch{setStorageUnsaved(true);return false}
}
function applyOtherTabPurchases(){
 if(storageUnsaved||!purchaseBaseline)return false;
 const latest=storedMenuState(),scope=purchaseScope(s);
 if(!latest?.checkedAmounts||purchaseBaseline.scope!==scope||purchaseScope(latest)!==scope)return false;
 const marks=purchaseMarks(latest);
 setPurchaseMarks(mergePurchaseMarks(purchaseBaseline.marks,purchaseMarks(s),marks));
 purchaseBaseline={scope,marks};return true;
}
const customAllergenKeys=()=>[...new Set(s.customAllergies.flatMap(x=>{const k=wishKey(x);return ['milk','curd','yogurt','cheese','kefir'].includes(k)?['milk','curd','yogurt','cheese','kefir']:k?[k]:[]}))];
const allergens={'Молоко':['milk','curd','yogurt','cheese','kefir'],'Яйца':['egg'],'Глютен':['oats','flour','pasta','bread'],'Рыба':['fish'],'Орехи':[],'Арахис':[],'Соя':[],'Кунжут':[],'Морепродукты':[]};

