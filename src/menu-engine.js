function extraAllergyConflict(x){const n=norm(x.name);const terms={'Молоко':/молок|творог|йогурт|сыр|сливк|кефир/,'Яйца':/яйц|яич/,'Глютен':/пшениц|хлеб|макарон|мук|печенье|печеньк|овсян/,'Рыба':/рыб|минтай|лосос|семг|треск/,'Орехи':/орех|миндал|фундук|кешью|фисташ/,'Арахис':/арахис/,'Соя':/соя|соев/,'Кунжут':/кунжут|тахин/,'Морепродукты':/кревет|мидии|кальмар|краб/};return s.allergies.some(a=>terms[a]?.test(n))}
function allowed(r){if(!r||!r.ingredients||typeof r.ingredients!=='object')return false;const keys=Object.keys(r.ingredients);if(!keys.length||keys.some(k=>!Object.hasOwn(food,k)||k.startsWith('extra_')||productExcluded(k)||customId(k)&&!customAllowed(k)||Object.hasOwn(wishFood,k)&&!wishSafe(k)))return false;if(s.allergies.some(a=>['Орехи','Арахис','Соя','Кунжут','Морепродукты'].includes(a))&&keys.some(k=>['bread','pasta','flour','oats','oil','cheese','yogurt','curd','fish','beans','chickpea','peas','kefir','millet'].includes(k)))return false;if(keys.some(k=>nameBlocked(food[k]?.[0]||k))||nameBlocked(r.name)||nameBlocked(r.method||''))return false;if(keys.some(k=>s.dislikes.includes(k)||customAllergenKeys().includes(k)||s.allergies.some(a=>(allergens[a]||[]).includes(k))))return false;if(s.diet==='Веганское'&&keys.some(k=>['egg','chicken','fish','turkey','pork','milk','curd','yogurt','cheese','kefir'].includes(k)))return false;if(s.diet==='Вегетарианское'&&keys.some(k=>['chicken','fish','turkey','pork'].includes(k)))return false;if(s.diet==='Без мяса'&&keys.some(k=>['chicken','turkey','pork'].includes(k)))return false;if(s.diet==='Низкоуглеводное'&&keys.some(k=>['oats','rice','buck','pasta','potato','flour','bread','banana','apple','millet','chickpea'].includes(k)))return false;if(r.equipment){if(!r.equipment.every(k=>s.equipment.includes(k)))return false}else if(!s.equipment.includes('Плита')&&r.time>5)return false;return true}
function basket(plan=s.plan,list=recipes){const servingCount=portions(),out=Object.create(null);for(const p of plan){const r=list[p.id];if(!r)continue;for(const [k,v] of Object.entries(r.ingredients))out[k]=(out[k]||0)+v*servingCount}return Object.entries(out).filter(([k])=>food[k]).map(([k,qty])=>{const [name,rate,cat,pack,unit='г']=food[k];const product=selectedProduct(k),row=priceRow(k),size=row.package;const packs=Math.ceil(qty/size),buy=packs*size,cents=centsForPurchase(qty,row),price=cents===null?null:cents/100;return{k,name,qty,buy,unit,cat,price,cents,packs,product}})}
// A purchase covers the recipe quantity, even if the shop later changes its pack size.
function reconcilePurchaseChecks(rows,checked,previous){
 const legacy=previous===undefined;
 const amounts=Object.create(null),keys=[],wanted=new Set(Array.isArray(checked)?checked:[]);
 for(const row of rows){
  if(!wanted.has(row.k)||!Number.isFinite(row.buy)||row.buy<=0)continue;
  const old=legacy?{buy:row.buy,unit:row.unit}:previous&&Object.hasOwn(previous,row.k)?previous[row.k]:null;
  const need=Number.isFinite(row.qty)&&row.qty>0?row.qty:row.buy;
  if(!old||old.unit!==row.unit||!Number.isFinite(old.buy)||old.buy+1e-8<need)continue;
  keys.push(row.k);amounts[row.k]={buy:old.buy,unit:old.unit};
 }
 return {checked:keys,amounts};
}
function syncPurchaseChecks(rows=basket()){
 const next=reconcilePurchaseChecks(rows,s.checked,s.checkedAmounts);
 const changed=JSON.stringify(s.checked)!==JSON.stringify(next.checked)||JSON.stringify(s.checkedAmounts)!==JSON.stringify(next.amounts);
 s.checked=next.checked;s.checkedAmounts=next.amounts;
 if(changed)save();
}
function markPurchase(k,checked){
 const rows=basket();syncPurchaseChecks(rows);
 const row=rows.find(x=>x.k===k);if(!row)return;
 if(checked){s.checked=[...new Set([...s.checked,k])];s.checkedAmounts[k]={buy:row.buy,unit:row.unit}}
 else{s.checked=s.checked.filter(x=>x!==k);delete s.checkedAmounts[k]}
 save();
}
function basketSummary(rows){
 let cents=0,unpriced=0;
 for(const row of rows){cents+=row.cents??0;if(row.price===null)unpriced++}
 return {cost:cents/100,unpriced};
}
const total=(p=s.plan)=>basket(p).reduce((a,b)=>a+(b.cents??0),0)/100;

function weekTasteScore(r){
 const keys=Object.keys(r.ingredients), text=norm(r.name+' '+r.method);
 const produce=['carrot','cabbage','tomato','cucumber','broccoli','beet','apple','berries','orange','strawberry','banana'];
 const protein=['chicken','fish','pork','turkey','lentil','beans','egg','curd','chickpea','yogurt'];
 const tastes={
  'Солёное':!/каша|творог|йогурт|смузи/.test(norm(r.name))&&keys.some(k=>['chicken','fish','egg','beans','cheese','pork','turkey','lentil'].includes(k)),
  'Сладкое':keys.some(k=>['apple','banana','orange','berries','strawberry','chocolate','cookie'].includes(k))&&!keys.some(k=>['chicken','fish','pork','turkey'].includes(k)),
  'Острое':/остр|перец чили/.test(text),
  'Жареное':/жар|сковород/.test(text),
  'Запечённое':/запек|запеч|духовк/.test(text),
  'Лёгкое и сбалансированное':keys.some(k=>produce.includes(k))&&keys.some(k=>protein.includes(k))&&!/жар|сковород/.test(text)
 };
 return (s.tasteWant.filter(k=>tastes[k]).length-s.tasteAvoid.filter(k=>tastes[k]).length)*30;
}
function preferenceScore(r){const keys=Object.keys(r.ingredients);let score=keys.filter(k=>s.likes.includes(k)||s.customLikes.some(n=>norm(food[k]?.[0])===norm(n))).length*45+keys.filter(k=>wishKeys().includes(k)).length*100;if(!s.children&&(['Набор мышечной массы','Спортивное питание','Восстановление после тренировок'].includes(s.goal)||s.diet==='Высокобелковое'))score+=keys.filter(k=>['egg','chicken','fish','curd','lentil','beans','yogurt'].includes(k)).length*12;if(s.diet==='Высокоуглеводное')score+=keys.filter(k=>['oats','rice','buck','potato','pasta','lentil','beans','apple','banana','bread'].includes(k)).length*12;if(['Без ограничений','Сбалансированное','Высокобелковое','Высокоуглеводное'].includes(s.diet)&&['Обед','Ужин'].includes(r.type)&&keys.some(k=>['chicken','fish'].includes(k)))score+=75;return score}
// Broad plausibility guardrails: not dietary targets or medical limits.
const dailyGuard={oats:130,rice:130,buck:130,pasta:150,potato:400,carrot:220,onion:110,tomato:320,cucumber:320,cabbage:330,apple:300,banana:260,berries:220,egg:4,chicken:350,fish:350,milk:650,curd:350,yogurt:450,cheese:100,oil:40,flour:120,lentil:150,beans:250,bread:220,mushroom:260,broccoli:330};
const weeklyGuard={oats:650,rice:650,buck:650,pasta:700,potato:2200,carrot:1100,onion:550,tomato:1600,cucumber:1600,cabbage:1500,apple:1400,banana:1200,berries:1000,egg:18,chicken:1600,fish:1400,milk:3500,curd:1600,yogurt:2400,cheese:420,oil:200,flour:500,lentil:550,beans:1000,bread:1200,mushroom:1100,broccoli:1500};
const servingGuard={oats:110,rice:120,buck:120,pasta:130,potato:320,carrot:180,onion:80,tomato:240,cucumber:240,cabbage:280,apple:200,banana:200,berries:180,egg:3,chicken:250,fish:250,milk:350,curd:250,yogurt:300,cheese:75,oil:20,flour:100,lentil:110,beans:200,bread:120,mushroom:200,broccoli:250};
Object.assign(dailyGuard,{cookie:45,chocolate:25,strawberry:200});Object.assign(weeklyGuard,{cookie:120,chocolate:75,strawberry:600});Object.assign(servingGuard,{cookie:30,chocolate:15,strawberry:150});
Object.assign(dailyGuard,{turkey:350,pork:300,chickpea:250,peas:250,kefir:500,beet:300,orange:300,millet:130});
Object.assign(weeklyGuard,{turkey:1400,pork:1100,chickpea:1000,peas:1100,kefir:2400,beet:1400,orange:1400,millet:650});
Object.assign(servingGuard,{turkey:250,pork:220,chickpea:200,peas:200,kefir:350,beet:220,orange:200,millet:110});
// Approximate generic composition, rounded. Per 100 g or 100 ml; egg per piece.
// Dry grains/pasta/lentils, cooked beans/chickpeas, raw edible meat; not verified product labels.
function syncCustomGuards(){for(const x of s.customFoods){servingGuard[x.id]=200;dailyGuard[x.id]=300;weeklyGuard[x.id]=1400}for(const [k,x] of Object.entries(expandedCatalog)){servingGuard[k]=x.limits.serving;dailyGuard[k]=x.limits.daily;weeklyGuard[k]=x.limits.weekly}}
syncCustomGuards();
const nutritionData={"oats":[379,13,6.5,68],"rice":[365,7,0.7,80],"buck":[343,13,3.4,72],"pasta":[371,13,1.5,75],"potato":[77,2,0.1,17],"carrot":[41,0.9,0.2,10],"onion":[40,1.1,0.1,9],"tomato":[18,0.9,0.2,4],"cucumber":[15,0.7,0.1,4],"cabbage":[25,1.3,0.1,6],"apple":[52,0.3,0.2,14],"banana":[89,1.1,0.3,23],"berries":[50,0.7,0.4,12],"egg":[72,6.3,4.8,0.4],"chicken":[120,22.5,2.6,0],"fish":[92,19,1,0],"milk":[52,3.2,2.5,4.7],"curd":[121,17,5,3],"yogurt":[63,3.5,2.5,6],"cheese":[350,25,27,2],"oil":[828,0,92,0],"flour":[364,10,1,76],"lentil":[352,24.6,1.1,63.4],"beans":[127,8.7,0.5,23],"bread":[250,8,3,48],"mushroom":[22,3.1,0.3,3.3],"broccoli":[34,2.8,0.4,7],"cookie":[450,6,15,72],"chocolate":[540,6,32,58],"strawberry":[32,0.7,0.3,8],"turkey":[114,23.7,1.5,0],"pork":[143,21,6,0],"chickpea":[164,8.9,2.6,27],"peas":[81,5.4,0.4,14],"kefir":[53,3,2.5,4.8],"beet":[43,1.6,0.2,10],"orange":[47,0.9,0.1,12],"millet":[378,11,4.2,73],"user_017ukexs":[342,12.29,1.33,75.87],"user_00vnvry0":[368,14.1,6.1,64.2],"user_01jjbohh":[376,12.76,0.64,77.43]}; // USDA FoodData Central, dry bulgur, quinoa and couscous; generic values per 100 g.
function calcNutrition(r){
 const a=[0,0,0,0],ingredients=r?.ingredients;
 if(!ingredients||typeof ingredients!=='object'||Array.isArray(ingredients)||!Object.keys(ingredients).length)return null;
 for(const [k,v] of Object.entries(ingredients)){
  if(!Object.hasOwn(nutritionData,k)||!Number.isFinite(v)||v<=0||v>(servingGuard[k]??300)||k==='egg'&&!Number.isInteger(v))return null;
  const n=nutritionData[k],factor=k==='egg'?v:v/100;
  for(let i=0;i<4;i++)a[i]+=n[i]*factor;
 }
 return a.every(Number.isFinite)?a:null;
}
function dayNutrition(plan,day,list=recipes){
 if(!Array.isArray(plan)||!s.meals.length||!s.days.includes(day))return null;
 const a=[0,0,0,0],entries=plan.filter(x=>x?.day===day);
 if(entries.length!==s.meals.length||new Set(entries.map(x=>x.meal)).size!==s.meals.length||entries.some(x=>!s.meals.includes(x.meal)))return null;
 for(const p of entries){
  if(!Number.isInteger(p.id)||p.id<0||list[p.id]?.type!==p.meal)return null;
  const n=calcNutrition(list[p.id]);if(!n)return null;
  for(let i=0;i<4;i++)a[i]+=n[i];
 }
 return a;
}
const nutritionHint={'Завтрак':450,'Обед':550,'Ужин':550,'Перекусы':180};
function nutritionPenalty(r){const n=calcNutrition(r);if(!n)return 0;const target=nutritionHint[r.type]||0;return Math.max(0,target-n[0])*.65+(r.type==='Перекусы'?0:Math.max(0,15-n[1])*6)}
function planNutritionPenalty(p){return p.reduce((a,x)=>a+nutritionPenalty(recipes[x.id]),0)}
function nutritionLine(n){return n?'≈ '+Math.round(n[0])+' ккал · б '+Math.round(n[1])+' г · ж '+Math.round(n[2])+' г · у '+Math.round(n[3])+' г':''}
function nutritionDetails(n){return '<details class="info-details"><summary>пищевая ценность</summary>'+(n?'<p>на взрослую порцию: '+nutritionLine(n)+'. без учёта всех потерь при готовке.</p>':'<p>нет полного расчёта: отсутствуют данные по ингредиентам или некорректны количества.</p>')+'</details>'}
// Local educational estimate, not a diet prescription. Mifflin et al. 1990: PMID 2305711.
// The sex-specific constants bracket two equation outputs; this is not a confidence interval.
// Activity multipliers are approximate assumptions, not measured energy expenditure.
function energyEstimate(p=s.nutritionProfile){
 if(s.adults!==1||s.children||s.healthRestriction!=='Нет'||!p)return null;
 const {age,height,weight,activity}=p, factor={'малоподвижный':1.2,'умеренно активный':1.375,'активный':1.55,'регулярные тренировки':1.725}[activity];
 if(!Number.isInteger(age)||age<19||age>78||!Number.isFinite(height)||height<100||height>250||!Number.isFinite(weight)||weight<30||weight>350||!factor)return null;
 const bmi=weight/(height/100)**2;if(bmi<18.5||bmi>40)return null;
 const common=10*weight+6.25*height-5*age;
 const low=(common-161)*factor,high=(common+5)*factor;
 if(low<=0||!Number.isFinite(high))return null;
 return {low:Math.floor(low/50)*50,high:Math.ceil(high/50)*50};
}
function estimateMarkup(p=s.nutritionProfile){
 const e=energyEstimate(p);
 if(!e)return '<p class="small-note">ориентир доступен для одного взрослого с заполненными данными, без особых требований к питанию. расчёт не подходит для детей, беременности, грудного вскармливания и лечебных диет.</p>';
 return '<div class="nutrition-estimate"><small>примерный расход энергии</small><b>'+e.low.toLocaleString('ru-RU')+'–'+e.high.toLocaleString('ru-RU')+' ккал/день</b><p class="small-note">диапазон двух вариантов формулы Миффлина — Сан Жеора с приблизительной поправкой на активность. не индивидуальная норма и не назначение дефицита. при беременности и грудном вскармливании не применяется.</p><a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noopener noreferrer" class="nutrition-source">метод расчёта</a></div>';
}
function updateNutritionPreview(){
 const out=document.querySelector('#nutrition-preview');if(!out)return;
 const num=id=>{const v=document.querySelector(id)?.value;return v&&v.trim()?Number(v):null};
 out.innerHTML=estimateMarkup({age:num('#profile-age'),height:num('#profile-height'),weight:num('#profile-weight'),activity:document.querySelector('#profile-activity')?.value});
}
function menuNutrition(plan=s.plan){
 const values=s.days.map(d=>dayNutrition(plan,d)),known=values.filter(Boolean);
 if(!values.length||known.length!==values.length)return {days:values.length,known:known.length,average:null};
 return {days:values.length,known:known.length,average:[0,1,2,3].map(i=>known.reduce((sum,n)=>sum+n[i],0)/known.length)};
}
function menuNutritionMarkup(){
 const n=menuNutrition(),e=energyEstimate();
 return '<details class="info-details menu-nutrition"><summary>средняя пищевая ценность выбранных блюд</summary>'+
 (n.average?'<p>на взрослую условную порцию, в среднем по выбранным дням:</p><div class="nutrition-metrics">'+[['энергия',Math.round(n.average[0]),'ккал'],['белки',Math.round(n.average[1]),'г'],['жиры',Math.round(n.average[2]),'г'],['углеводы',Math.round(n.average[3]),'г']].map(([label,num,unit])=>'<div><small>'+label+'</small><b>≈ '+num+' '+unit+'</b></div>').join('')+'</div>':'<p>полный расчёт есть для '+n.known+' из '+n.days+' дней. среднее значение не рассчитано, поскольку отсутствуют данные по части блюд.</p>')+
 (e?estimateMarkup():'')+'<p class="small-note">учтены только выбранные приёмы пищи, без остальных продуктов и напитков. КБЖУ не оценивает витамины, минералы и полноценность рациона. значения приблизительные; порции и бюджет не меняются автоматически.</p></details>';
}
function quantityLimits(){let n=Math.max(1,s.days.length);return Object.fromEntries(Object.keys(weeklyGuard).map(k=>[k,Math.max(servingGuard[k],Math.ceil(weeklyGuard[k]*n/7))]))}
function portionIssue(r){
 let mass=0;for(const [k,v] of Object.entries(r.ingredients)){if(!Number.isFinite(v)||v<=0||v>(servingGuard[k]??300))return 'Слишком большая порция: '+(food[k]?.[0]||k);mass+=k==='egg'?v*55:v}
 return mass>(r.type==='Перекусы'?450:800)?'Слишком большая порция блюда':''
}
function isAnimalMain(r){return !!r&&Object.keys(r.ingredients).some(k=>['chicken','fish','turkey','pork'].includes(k)||expandedCatalog[k]?.category==='Мясо, рыба и яйца')}
function auditPlan(plan,list=recipes,full=true){
 if(full&&familyIssue())return familyIssue();if(!Array.isArray(plan)||!portions()||!slots())return 'Укажите количество людей, дни и приёмы пищи';
 const totals={},byDay={},seen=new Set(),caps=quantityLimits();
 for(const p of plan){
  const r=p&&list[p.id];if(!r||!s.days.includes(p.day)||!s.meals.includes(p.meal)||r.type!==p.meal)return 'Не найден подходящий рецепт';
  const slot=p.day+'|'+p.meal;if(seen.has(slot))return 'Повтор приёма пищи';seen.add(slot);
  const err=portionIssue(r);if(err)return err;if(!allowed(r))return 'Блюдо не соответствует ограничениям';
  if(p.id>=builtinCount&&s.source!=='local'&&!r.verifiedSteps)return 'Нужно заново проверить шаги приготовления';
  const day=byDay[p.day]||(byDay[p.day]={});
  for(const [k,v] of Object.entries(r.ingredients)){
   totals[k]=(totals[k]||0)+v;day[k]=(day[k]||0)+v;
   if(totals[k]>(caps[k]??Infinity)||day[k]>(dailyGuard[k]??Infinity))return 'Слишком много продукта «'+food[k][0]+'» на человека';
  }
 }
 if(full&&plan.length!==slots())return 'Меню заполнено не полностью';if(full&&['Без ограничений','Сбалансированное','Высокобелковое','Высокоуглеводное'].includes(s.diet)&&s.days.length>=4&&s.meals.some(m=>['Обед','Ужин'].includes(m))&&list.some(r=>allowed(r)&&s.meals.includes(r.type)&&isAnimalMain(r))){const n=plan.filter(p=>isAnimalMain(list[p.id])).length;if(n<Math.ceil(s.days.length/2))return 'Мало разнообразных блюд с мясом или рыбой'}return '';
}
function applyWishes(plan){
 let out=plan.slice();
 for(const k of wishKeys()){
  if(wishUsed(out).has(k)||!wishSafe(k))continue;
  const used=wishUsed(out);
  if(Object.hasOwn(wishPortion,k)){
   const ranked=out.map((p,i)=>({p,i})).filter(({p})=>!Object.keys(recipes[p.id].ingredients).some(x=>Object.hasOwn(wishFood,x))).sort((a,b)=>Number(b.p.meal==='Перекусы')-Number(a.p.meal==='Перекусы')||Number(b.p.meal==='Завтрак')-Number(a.p.meal==='Завтрак'));
   for(const {p,i} of ranked){
    const base=recipes[p.id],n=wishPortion[k],name=food[k][0].toLowerCase();
    const added={...base,name:(base.name+' + '+name).slice(0,100),ingredients:{...base.ingredients,[k]:n},method:base.method+' Подать отдельно '+name+'.'};
    recipes.push(added);const candidate=out.map((x,j)=>j===i?{...x,id:recipes.length-1}:x);
    if(!auditPlan(candidate)&&total(candidate)<=s.budget){out=candidate;break}recipes.pop()
   }
  }else{
   const candidates=[];
   for(let i=0;i<out.length;i++)for(let id=0;id<builtinCount;id++){const r=recipes[id];if(r.type!==out[i].meal||!r.ingredients[k]||!allowed(r))continue;const p=out.map((x,j)=>j===i?{...x,id}:x);if(!auditPlan(p)&&total(p)<=s.budget&&wishKeys().every(w=>!used.has(w)||wishUsed(p).has(w)))candidates.push({p,c:total(p)})}
   if(candidates.length)out=candidates.sort((a,b)=>a.c-b.c)[0].p
  }
 }
 return out
}
function diversityPenalty(plan){
 const names={},keys={};for(const p of plan){const r=recipes[p.id];if(!r)continue;const signature=r.type+'|'+Object.keys(r.ingredients).sort().join(',');names[signature]=(names[signature]||0)+1;for(const k of Object.keys(r.ingredients))keys[k]=(keys[k]||0)+1}
 return Object.values(names).reduce((a,n)=>a+Math.max(0,n-1)**2*140,0)+Object.entries(keys).reduce((a,[k,n])=>a+(k==='oil'||k==='onion'?0:Math.max(0,n-Math.ceil(s.days.length*.7))**2*12),0)
}

function generate(){if(familyIssue())return familyIssue();if(!portions()||!slots()||!s.storeChoices.length)return 'Заполните количество людей, дни, приёмы пищи и магазины.';if(s.budget===0)return 'С бюджетом 0 ₽ не получится собрать список покупок. Укажите сумму на продукты.';const pool=recipes.slice(0,builtinCount).map((r,id)=>({...r,id})).filter(allowed);for(const m of s.meals)if(!pool.some(r=>r.type===m)){return 'Нет подходящих рецептов для «'+m+'». Измените ограничения или набор приёмов пищи.'}let best=null,bestScore=Infinity,lowest=Infinity;
const ordered=[...s.days].sort((a,b)=>a-b).flatMap(day=>s.meals.map(meal=>({day,meal})));
const caps=quantityLimits(),serv=portions(),wanted=wishKeys();
const itemCost=(k,n)=>{if(!n)return 0;return (centsForPurchase(n*serv,priceRow(k))??0)/100};
const groups={};for(const r of pool){if(portionIssue(r))continue;r.entries=Object.entries(r.ingredients);r.direct=r.entries.reduce((sum,[k,v])=>sum+v*food[k][1]/((food[k][4]||'г')==='шт'?1:1000)*serv,0);r.pref=preferenceScore(r)+weekTasteScore(r);r.nutrition=nutritionPenalty(r);r.meat=isAnimalMain(r);r.signature=r.type+'|'+Object.keys(r.ingredients).sort().join(',');(groups[r.type]??=[]).push(r)}
const target=['Без ограничений','Сбалансированное','Высокобелковое','Высокоуглеводное'].includes(s.diet)&&s.days.length>=4?Math.ceil(s.days.length/2):0;
const meatSlots=ordered.filter(p=>(groups[p.meal]||[]).some(r=>r.meat));
const meatTarget=meatSlots.length?Math.min(target,meatSlots.length):0;
for(let attempt=0;attempt<85;attempt++){
 const plan=[],used={},totals={},daily={},signatures={},uses={};let failed=false;
 const preferredSlots=new Set(meatSlots.map(p=>({...p,random:Math.random()})).sort((a,b)=>a.random-b.random).slice(0,meatTarget).map(p=>p.day+'|'+p.meal));
 const economy=attempt%4!==3;
 for(const {day,meal:m} of ordered){const requireMeat=preferredSlots.has(day+'|'+m),today=daily[day]??=( {} );let bestR=null,bestRScore=Infinity;
  for(const r of groups[m]||[]){if(requireMeat&&!r.meat)continue;let inc=0,pen=0,invalid=false;
   for(const [k,v] of r.entries){const n=totals[k]||0;if(n+v>(caps[k]??Infinity)||(today[k]||0)+v>(dailyGuard[k]??Infinity)){invalid=true;break}inc+=itemCost(k,n+v)-itemCost(k,n);if(k!=='oil'&&k!=='onion'){const lim=Math.ceil(s.days.length*.7),u=uses[k]||0;pen+=(Math.max(0,u+1-lim)**2-Math.max(0,u-lim)**2)*12}}
   if(invalid)continue;const sign=signatures[r.signature]||0;pen+=(Math.max(0,sign)**2-Math.max(0,sign-1)**2)*140;
   const cost=inc*.35+r.direct*.65,score=cost*(economy?6:1)+(used[r.id]||0)*(economy?12:100)+pen*(economy?.02:.30)+(s.style==='Быстро и просто'?r.time:0)-r.pref*(economy?.35:1)+r.nutrition*(economy?2:4)+Math.random()*(economy?80:100);
   if(score<bestRScore){bestRScore=score;bestR=r}
  }
  if(!bestR){failed=true;break}
  const r=bestR;plan.push({day,meal:m,id:r.id});used[r.id]=(used[r.id]||0)+1;signatures[r.signature]=(signatures[r.signature]||0)+1;
  for(const [k,v] of r.entries){totals[k]=(totals[k]||0)+v;today[k]=(today[k]||0)+v;uses[k]=(uses[k]||0)+1}
 }
 if(failed||auditPlan(plan))continue;const price=total(plan);lowest=Math.min(lowest,price);if(price>s.budget)continue;const reserve=wanted.filter(k=>Object.hasOwn(wishPortion,k)&&wishSafe(k)&&!totals[k]).reduce((sum,k)=>sum+itemCost(k,wishPortion[k]),0);const score=diversityPenalty(plan)+price*.06+planNutritionPenalty(plan)*2+(price+reserve>s.budget?1200:0)+wanted.filter(k=>!totals[k]&&!Object.hasOwn(wishFood,k)).length*140;
 if(score<bestScore){bestScore=score;best=plan}
}
if(!best)return Number.isFinite(lowest)?'Не удалось уложиться в '+money(s.budget)+'. Самый доступный найденный вариант — '+money(lowest)+'. Увеличьте бюджет или выберите меньше дней или приёмов пищи.':'Из готовых рецептов не получилось собрать полную неделю с этими параметрами. Попробуйте выбрать меньше дней или приёмов пищи.';
renewMenuRevision();recipes.splice(builtinCount);s.plan=applyWishes(best);delete s.weeklyBackup;s.aiRecipes=recipes.slice(builtinCount);s.editingQuiz=false;s.source='local';s.aiNote='';s.checked=[];s.checkedAmounts={};purchaseBaseline=null;s.view=generationTab||'shopping';s.error='';save();if(!aiBusy)render();return null}

