let restoringHistory=false,historyReady=false,sheetHistoryId='',sheetHistorySerial=0;
const closedSheets=new Set();
function openExtraSheet(id=''){extraEdit=id;extraForm=true;sheetHistoryId='sheet-'+Date.now()+'-'+(++sheetHistorySerial);render()}
function closeExtraSheet(){const id=sheetHistoryId;if(id)closedSheets.add(id);extraForm=false;extraEdit='';sheetHistoryId='';if(id&&canStepBackInApp()&&history.state.sheetId===id){save();history.back()}else render()}
function canStepBackInApp(){
 return typeof history!=='undefined'&&history.state?.nalegke===true&&history.state.appPrevious===true;
}
function recordRoute(){
 if(typeof history==='undefined'||restoringHistory)return;
 const old=history.state;
 const route={nalegke:true,appPrevious:canStepBackInApp(),view:s.view,step:s.step,weekly:!!s.weeklySetup,skipTaste:!!s.weeklyTasteSkipped,editing:!!s.editingQuiz,detail,menuDay:selectedMenuDay(),extraForm:!!extraForm,sheetId:extraForm?sheetHistoryId:'',extraEdit:extraForm?extraEdit:'',extraBack,...(s.view==='budget'?{budgetReturn}:{})};
 // The first entry may have an unrelated site behind it. Only our pushState
 // can establish an in-app predecessor; replaceState preserves that fact on reload.
 if(!historyReady||!old?.nalegke){history.replaceState(route,'');historyReady=true}
 else if(JSON.stringify(old)!==JSON.stringify(route))history.pushState({...route,appPrevious:true},'');
}
function normalizeRecipeRoute(){if(s.view==='recipe'&&(!Number.isInteger(detail)||detail<0||!s.plan[detail]||!recipes[s.plan[detail].id])){s.view='plan';detail=-1}}
function renderContent(){normalizeRecipeRoute();if(!s.profileComplete&&!['quiz','extras'].includes(s.view)){s.view='quiz';s.weeklySetup=false;s.step=0}if(!save()&&staleMenu){renderMenuConflict();return}recordRoute();if(aiBusy&&['plan','shopping'].includes(s.view)){generationScreen();return}if(generationError&&['plan','shopping'].includes(s.view)){generationFailure();return}if(s.view==='budget'){budgetScreen();return}if(s.view==='profile'){profileScreen();return}if(s.view==='settings'){settingsScreen();return}if(s.view==='extras'){s.view=s.profileComplete?'plan':'quiz';s.weeklySetup=false;s.step=0;renderContent();return}if(s.view==='catalog'){s.view='settings';settingsScreen();return}if(s.view==='plan')plan();else if(s.view==='shopping')shopping();else if(s.view==='recipe'&&s.plan[detail])recipe();else{s.view='quiz';quiz()}}
let renderedRoute='',sheetWasOpen=false,sheetOpener=null;
function focusKey(el){if(!el||!el.dataset)return null;return {id:el.id||'',act:el.dataset.act||'',key:el.dataset.key||'',val:el.dataset.val||'',check:el.dataset.check||'',childAge:el.dataset.childAge,childPortion:el.dataset.childPortion}}
function findFocus(key){if(!key||!app.querySelectorAll)return null;if(key.id)return document.getElementById(key.id);return [...app.querySelectorAll('button,input,select,a')].find(el=>{const p=focusKey(el);return (key.act||key.check||key.childAge!==undefined||key.childPortion!==undefined)&&p.act===key.act&&p.key===key.key&&p.val===key.val&&p.check===key.check&&p.childAge===key.childAge&&p.childPortion===key.childPortion})}
function setFocus(el){if(el?.focus){if(!el.matches?.('button,input,select,a,summary,[tabindex]'))el.setAttribute('tabindex','-1');try{el.focus({preventScroll:true})}catch{el.focus()}}}
function renderMenuConflict(){
 if(app.querySelector('#reload-latest-menu'))return;
 app.innerHTML=head(false)+'<main class="tab-content narrow-page"><section class="storage-warning" aria-labelledby="menu-conflict-title"><h1 id="menu-conflict-title">Данные изменились в другой вкладке</h1><p>Откройте актуальные данные, чтобы не потерять изменения из другой вкладки.</p><button id="reload-latest-menu" type="button" class="primary full">Открыть актуальные данные</button></section></main>';
 const button=app.querySelector('#reload-latest-menu');
 button.addEventListener('click',()=>location.reload());
 setFocus(button);
 window.scrollTo(0,0);
 syncViewport();
}
function render(){if(!menuIsCurrent()){renderMenuConflict();return}syncCustomProducts();syncCustomGuards();normalizeRecipeRoute();const oldFocus=focusKey(document.activeElement),route=s.view+'|'+(s.view==='quiz'?s.step:'')+'|'+(s.view==='recipe'?detail:'')+'|'+(aiBusy?'busy':generationError&&['plan','shopping'].includes(s.view)?'error':'ready');const opening=s.view==='extras'&&extraForm;
 if(opening&&!sheetWasOpen)sheetOpener=oldFocus;renderContent();updateUndoMark();void updateOfflineReadiness();
 if(!app.querySelector)return;
 syncStorageNotice();
 syncConnectionNotice();
 const overlay=app.querySelector('.sheet-backdrop');if(overlay){app.appendChild(overlay);for(const el of app.children){if(el!==overlay){el.inert=true;el.setAttribute('aria-hidden','true')}}document.body.classList.add('sheet-open');if(!sheetWasOpen)setFocus(overlay.querySelector('h2'));else setFocus(findFocus(oldFocus)||overlay.querySelector('h2'))}
 else{document.body.classList.remove('sheet-open');if(sheetWasOpen){setFocus(findFocus(sheetOpener)||app.querySelector('h1'));sheetOpener=null}else if(route!==renderedRoute)setFocus(app.querySelector('h1'));else setFocus(findFocus(oldFocus))}
 sheetWasOpen=!!overlay;renderedRoute=route;syncViewport();
}
function syncConnectionNotice(){
 const main=app.querySelector?.('main');
 if(!main||typeof navigator==='undefined')return;
 let notice=main.querySelector('[data-connection-status]');
 if(navigator.onLine!==false){if(notice)notice.remove();return}
 if(!notice){
  notice=document.createElement('p');notice.className='notice connection-notice';
  notice.setAttribute('data-connection-status','');notice.setAttribute('role','status');
  main.prepend(notice);
 }
 const message=serverJob?.confirmed&&['queued','running','waiting'].includes(serverJob.status)&&['plan','shopping'].includes(s.view)?
  'Нет интернета. Сервер продолжает подбор. Когда связь вернётся, сайт проверит меню.':
  s.plan.length&&['plan','recipe','shopping'].includes(s.view)?
  'Нет интернета. Сохранённое меню и покупки доступны в этой вкладке. Для нового подбора нужна связь.':
  'Нет интернета. Подбор меню требует связи. Не закрывайте вкладку.';
 if(notice.textContent!==message)notice.textContent=message;
}
function checkVisibleSavedMenu(){
 if(aiBusy||!serverJob||serverJob.paused||serverJob.lookupIssue==='missing'||navigator.onLine===false||document.visibilityState==='hidden')return;
 if(['plan','shopping'].includes(s.view)&&['queued','running','waiting','done'].includes(serverJob.status))void generateAI({checkOnly:true});
}
if(window.addEventListener){
 window.addEventListener('pageshow',checkVisibleSavedMenu);
 document.addEventListener('visibilitychange',checkVisibleSavedMenu);
 window.addEventListener('offline',syncConnectionNotice);
 window.addEventListener('online',()=>{syncConnectionNotice();checkVisibleSavedMenu()});
 window.addEventListener('storage',e=>{
  if(e.key!=='ladno-v1'&&e.key!==null)return;
  if(!menuIsCurrent()){renderMenuConflict();return}
  if(applyOtherTabPurchases()&&s.view==='shopping'&&app.querySelector('.shopping-page'))refreshPurchaseChecks();
 });
}
let barObserver=null,observedBar=null;
function resetViewportObserver(){if(barObserver)barObserver.disconnect();barObserver=null;observedBar=null}
function syncViewport(){
 if(!app.querySelector||!document.documentElement)return;
 const root=document.documentElement,bar=app.querySelector('.footer,.tabbar'),vv=window.visualViewport;
 const keyboard=!!vv&&Math.abs(vv.scale-1)<.05&&window.innerHeight-vv.height>120&&!!document.activeElement?.matches?.('input:not([type=checkbox]),textarea,select');
 const set=(key,value)=>{if(root.style.getPropertyValue(key)!==value)root.style.setProperty(key,value)};
 root.classList.toggle('keyboard-open',keyboard);
 set('--vv-top',Math.round(vv?.offsetTop||0)+'px');set('--vv-height',Math.round(vv?.height||window.innerHeight)+'px');
 const measure=()=>{if(bar&&bar!==app.querySelector('.footer,.tabbar'))return;const position=bar&&typeof window.getComputedStyle==='function'?window.getComputedStyle(bar).position:'';set('--bar-height',(bar&&position==='fixed'?Math.ceil(bar.getBoundingClientRect().height):0)+'px')};
 if(observedBar!==bar){resetViewportObserver();observedBar=bar;if(bar&&typeof ResizeObserver!=='undefined'){barObserver=new ResizeObserver(measure);barObserver.observe(bar)}}
 measure();
}
if(window.addEventListener){window.addEventListener('pagehide',resetViewportObserver);window.addEventListener('pageshow',syncViewport)}
let lastLocalMark=null;
function updateUndoMark(){
 const box=app.querySelector?.('.shopping-undo'),m=lastLocalMark,amount=m&&s.checkedAmounts?.[m.key];
 if(!box||!showOnlyUnbought||!m||m.scope!==purchaseScope(s)||!s.checked.includes(m.key)||amount?.buy!==m.buy||amount?.unit!==m.unit){
  lastLocalMark=null;
  if(box)box.hidden=true;
  return;
 }
 box.hidden=false;box.querySelector('[data-mark-label]').textContent='Куплено: '+m.name;
}
// A checkbox change does not alter prices or recipes. Keep the existing DOM and focus.
function refreshPurchaseChecks(){
 const boxes=[...app.querySelectorAll('.grocery-check input[data-check]')],checked=new Set(s.checked);
 const active=document.activeElement,activeIndex=boxes.indexOf(active);
 let done=0;
 for(const box of boxes){
  const on=checked.has(box.dataset.check),row=box.closest('.grocery');box.checked=on;
  if(row){row.classList.toggle('done',on);row.hidden=showOnlyUnbought&&on}
  if(on)done++;
 }
 for(const group of app.querySelectorAll('.grocery-group'))group.hidden=!group.querySelector('.grocery:not([hidden])');
 for(const button of app.querySelectorAll('[data-act="shopping-filter"]'))button.setAttribute('aria-pressed',String((button.dataset.val==='remaining')===showOnlyUnbought));
 const copy=app.querySelector('[data-act="copy"]');
 if(copy){copy.dataset.copyState='';copy.textContent='Копировать';copy.setAttribute('aria-label',shoppingCopyLabel());copy.disabled=!boxes.length||showOnlyUnbought&&done===boxes.length}
 const empty=app.querySelector('.shopping-empty');
 if(empty)empty.hidden=boxes.length>0&&(!showOnlyUnbought||done!==boxes.length);
 if(showOnlyUnbought&&activeIndex>=0&&checked.has(active.dataset.check)){
  const remaining=box=>!checked.has(box.dataset.check);
  const next=boxes.slice(activeIndex+1).find(remaining)||boxes.find(remaining);
  const review=empty?.querySelector('[data-act="shopping-show-bought"]');
  if(!next&&review)review.scrollIntoView({block:'nearest'});
  setFocus(next||review||app.querySelector('[data-act="shopping-filter"][data-val="all"]'));
 }
 const shownCost=shoppingCostView(basket());
 const costLabel=app.querySelector('[data-shopping-cost-label]'),costAmount=app.querySelector('[data-shopping-cost]'),fullCost=app.querySelector('[data-shopping-full-cost]');
 if(costLabel)costLabel.textContent=shownCost.label;
 if(costAmount)costAmount.textContent=shownCost.amount;
 if(fullCost){fullCost.textContent=shownCost.full;fullCost.hidden=!shownCost.full}
 const count=app.querySelector('.check-count'),bar=app.querySelector('.shopping-progress progress');
 if(count)count.textContent=done+' из '+boxes.length+' куплено';
 if(bar){bar.max=Math.max(1,boxes.length);bar.value=done}
 updateUndoMark();
}
function shoppingCopyLabel(){return showOnlyUnbought?'Копировать оставшиеся продукты':'Копировать список'}
async function copyShopping(b){
 const remaining=showOnlyUnbought,checked=new Set(s.checked);
 const rows=basket().filter(x=>!remaining||!checked.has(x.k));
 if(!rows.length)return;
 const {cost,unpriced}=basketSummary(rows);
 const lines=rows.map(x=>(checked.has(x.k)?'✓':'□')+' '+x.name+' — '+qty(x.buy,x.unit)+(x.product?' ('+x.packs+' уп.) '+(x.product.url||''):''));
 const totalLine=unpriced===rows.length?'Стоимость неизвестна: нет цен ни на одну позицию.':
  priceLabel()+' · '+(unpriced?'От ':'≈ ')+money(cost)+(unpriced?' · Без цены: '+unpriced:'');
 const txt=[(remaining?'Осталось купить':'Список покупок')+' · '+storeLabel(),...lines,totalLine].join('\n');
 const state=String((copyShopping.serial=(copyShopping.serial||0)+1));
 b.dataset.copyState=state;
 try{
  await navigator.clipboard.writeText(txt);
  if(b.dataset.copyState===state){b.textContent='Скопировано';b.setAttribute('aria-label','Скопировано')}
 }catch{if(b.dataset.copyState===state)prompt('Скопируйте список:',txt)}
}
function swap(i){const old=s.plan[i];if(!old)return;const wanted=new Set(wishKeys().filter(k=>wishUsed().has(k)));const  candidates=recipes.map((r,id)=>({...r,id})).filter(r=>(s.source==='local'?r.id<builtinCount:r.id>=builtinCount)&&r.type===old.meal&&r.id!==old.id&&allowed(r)).map(r=>{const p=s.plan.map((x,j)=>i===j?{...x,id:r.id}:x);return{p,c:total(p),repeats:p.filter(x=>x.id===r.id).length}}).filter(x=>!auditPlan(x.p)).sort((a,b)=>(a.c>s.budget)-(b.c>s.budget)||[...wanted].filter(k=>!wishUsed(a.p).has(k)).length-[...wanted].filter(k=>!wishUsed(b.p).has(k)).length||a.repeats-b.repeats||a.c-b.c);if(!candidates.length){inlineError('recipe-swap-status',s.source==='local'?'Других блюд для текущих условий не нашлось.':'В этом меню нет другого подходящего блюда того же типа.');return}if(candidates[0].c>s.budget){inlineError('recipe-swap-status','С заменой список покупок превышает бюджет. Меню не изменилось.');return}syncPurchaseChecks();s.plan=candidates[0].p;syncPurchaseChecks();render();window.scrollTo(0,0);setFocus(app.querySelector('h1'))}
async function submitWeek(quick=false){
 if(!s.days.length||!s.meals.length||!readBudget())return;
 if(s.plan.length&&s.checked.length&&!confirm('Составить новое меню? Отметки покупок будут сброшены.'))return;
 if(quick)s.weeklyTasteSkipped=true;
 s.weeklySetup=false;
 s.view=s.weeklyReturn||'plan';
 await generateAI({returnToWeek:true});
}
app.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.id==='budget-amount'&&(s.view==='budget'||s.view==='quiz'&&s.weeklySetup)){e.preventDefault();const act=s.view==='budget'?'budget-save':s.step===3?'week-submit':'next';if(!e.repeat)app.querySelector('[data-act="'+act+'"]')?.click();return}const radio=e.target.closest?.('[role="radio"]');if(radio&&['ArrowDown','ArrowRight','ArrowUp','ArrowLeft','Home','End'].includes(e.key)){const items=[...radio.parentElement.querySelectorAll('[role="radio"]')];if(items.length){e.preventDefault();const i=items.indexOf(radio),j=e.key==='Home'?0:e.key==='End'?items.length-1:(i+(['ArrowDown','ArrowRight'].includes(e.key)?1:items.length-1))%items.length;const key=focusKey(items[j]);items[j].click();setFocus(findFocus(key));}return}const sheet=app.querySelector?.('.edit-sheet');if(!sheet)return;if(e.key==='Escape'){e.preventDefault();extrasAction('extras-cancel');return}if(e.key==='Tab'){const items=[...sheet.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled])')];if(!items.length)return;const first=items[0],last=items[items.length-1];if(e.shiftKey&&(document.activeElement===first||!items.includes(document.activeElement))){e.preventDefault();setFocus(last)}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();setFocus(first)}}});
app.addEventListener('click',async e=>{const b=e.target.closest('[data-act]');if(!b)return;if(!menuIsCurrent()){e.preventDefault();renderMenuConflict();return}const a=b.dataset.act,k=b.dataset.key,v=b.dataset.val;if(a==='storage-retry'){if(save())setFocus(app.querySelector('h1'));return}if(a==='undo-mark'||a==='dismiss-mark'){
 applyOtherTabPurchases();updateUndoMark();
 const m=lastLocalMark;lastLocalMark=null;
 if(m&&a==='undo-mark')markPurchase(m.key,false);
 refreshPurchaseChecks();
 const restored=m&&a==='undo-mark'&&[...app.querySelectorAll('input[data-check]')].find(input=>input.dataset.check===m.key&&!input.checked);
 setFocus(restored||app.querySelector('[data-act="shopping-filter"][data-val="remaining"]'));return;
}if(catalogBusy)return;if(aiBusy){if(a==='cancel-generation'){cancelGeneration();restoreWeekly();render();return}if(a==='view'&&['plan','shopping'].includes(v)){generationTab=v;s.view=v;render()}return}if(a==='extras-dismiss'){if(e.target===b)extrasAction('extras-cancel');return}if(a.startsWith('extras-')){extrasAction(a,v);return}if(a.startsWith('catalog-')){await catalogAction(a,v);return}if(a==='forget-server-job'){const missing=serverJob?.lookupIssue==='missing';const prompt=missing?'Сбросить запись о подборе на этом устройстве? Анкета сохранится. Если задача ещё выполняется на сервере, сброс её не отменит.':'Если задача ещё выполняется, она может продолжаться до окончания или истечения 48 часов. Ключ восстановления будет удалён с этого устройства. Продолжить?';if(confirm(prompt)){clearServerJob();generationError='';if(missing&&s.weeklyBackup){s.weeklySetup=true;s.view='quiz';s.step=LAST_STEP}render()}return}if(a==='cancel-server-job'){const ok=await cancelServerJob();generationError=ok?'':'Не удалось отменить серверную задачу. Проверьте интернет.';render();return}if(a==='remote-food-search'){const pref=currentPref();if(pref&&pref!=='likes')scheduleFoodSearch(pref);return}if(a.startsWith('price-')){priceEditorAction(a);return}if(a==='export-data'){exportLocalData();return}if(a==='delete-data'){deleteLocalData();return}if(a==='budget-edit'){budgetReturn=s.view;s.budgetReturn=budgetReturn;s.view='budget';render();return}if(a==='budget-save'){const previous=s.budget;if(!readBudget())return;if(s.budget!==previous)clearWeeklyResume();generationError='';s.view=budgetReturn;render();return}if(a==='weekly-start'){startWeekly();return}if(a==='resume-week'){await generateAI({checkOnly:!!serverJob});return}if(a==='retry-server-job'){await generateAI({retryRequested:true,checkOnly:true});return}if(a==='old-menu'){const fromWeek=s.view==='quiz'&&s.weeklySetup;restoreWeekly();if(fromWeek)s.view='plan';generationError='';render();window.scrollTo(0,0);return}if(a==='ai-generate'){if(s.plan.length&&s.checked.length&&!confirm('Составить новое меню? Отметки покупок будут сброшены.'))return;await generateAI();return}if(a==='review-allergens'&&s.view==='quiz'&&s.weeklySetup){s.step=9;render();window.scrollTo(0,0);return}if(a==='allergy-add'){addAllergen();return}if(a==='allergy-remove'){s.customAllergies.splice(Number(v),1);render();return}if(a==='food-select'){selectFood(k,v);return}if(a==='pref-add'||a==='pref-remove'){preferenceAction(a,k,v);return}if(a==='pick'){if(Array.isArray(s[k])){let x=k==='days'?Number(v):v;if(k==='allergies'&&x==='none'){s[k]=[];s.customAllergies=[];}else s[k]=s[k].includes(x)?s[k].filter(y=>y!==x):[...s[k],x]}else s[k]=v;if(k==='storeChoices')s.store=s.storeChoices[0]||'';if(k==='likes')s.dislikes=s.dislikes.filter(x=>!s.likes.includes(x));if(k==='dislikes')s.likes=s.likes.filter(x=>!s.dislikes.includes(x));if(k==='weekLikes')s.weekDislikes=s.weekDislikes.filter(x=>!s.weekLikes.includes(x));if(k==='weekDislikes')s.weekLikes=s.weekLikes.filter(x=>!s.weekDislikes.includes(x));if(k==='tasteWant')s.tasteAvoid=s.tasteAvoid.filter(x=>!s.tasteWant.includes(x));if(k==='tasteAvoid')s.tasteWant=s.tasteWant.filter(x=>!s.tasteAvoid.includes(x));if(prefField(k)&&s[k].includes(v)){const opposite=({likes:'dislikes',dislikes:'likes',weekLikes:'weekDislikes',weekDislikes:'weekLikes'})[k];s[prefField(opposite)]=s[prefField(opposite)].filter(n=>wishKey(n)!==v)}render()}if(a==='count'){s[k]=Math.min(20,Math.max(0,s[k]+Number(v)));if(k==='children')syncChildren();render()}if(a==='exit-quiz'){s.view=s.profileComplete?'settings':'quiz';s.weeklySetup=false;s.editingQuiz=false;render();return}if(a==='week-submit'&&s.view==='quiz'&&s.weeklySetup&&s.step===3){await submitWeek(true);return}if(a==='next'){if(s.weeklySetup&&s.step===3){if(!readBudget())return;s.weeklyTasteSkipped=false}if(s.step===4&&!saveBioFields())return;if(s.step===9){const draft=document.querySelector('#custom-allergy');if(draft?.value.trim()){inlineError('allergy-draft-error','Нажмите «Добавить», если это аллергия. Если поле заполнилось случайно, очистите его.');setFocus(draft);return}if(s.weeklySetup){s.step=weeklyRetryStep();generationError='';render();window.scrollTo(0,0);return}}if(s.step===11){const input=document.querySelector('#favorite-text');if(input)saveFavorites(input.value)}if(quizIndex()<quizSteps().length){s.step=nextStep();s.search='';render();window.scrollTo(0,0)}else if(s.weeklySetup){await submitWeek()}else{finishProfile()}}if(a==='profile-save'){saveProfile();return}if(a==='back'){if(s.view==='quiz'&&s.weeklySetup&&s.step===9){s.step=weeklyRetryStep();render();window.scrollTo(0,0);return}if(extraForm){closeExtraSheet();return}if(s.view==='budget'){s.view=budgetReturn;render();return}if(canStepBackInApp()&&['profile','recipe'].includes(s.view)){history.back();return}if(s.view==='profile'){s.view='settings';render();return}if(s.view==='settings'){s.view=s.profileComplete?'plan':'quiz';render();return}if(s.view==='extras'){extrasAction('extras-done');return}if(s.view==='catalog'){s.view='settings'}else if(s.view==='recipe')s.view='plan';else if(s.view==='quiz'){if(s.weeklySetup&&quizIndex()<=1){restoreWeekly();s.view=s.weeklyReturn||'plan'}else if(s.editingQuiz&&quizIndex()<=1){s.view='settings';s.editingQuiz=false}else{if(s.step===4&&!saveBioFields())return;if(s.step===11){const input=document.querySelector('#favorite-text');if(input)saveFavorites(input.value)}s.step=previousStep()}}else s.view='plan';s.search='';render();window.scrollTo(0,0)}if(a==='view'){if(v===s.view)return;if(v==='extras')return;s.view=v;if(v==='quiz'){restoreWeekly();s.weeklySetup=false;s.editingQuiz=s.profileComplete;s.step=s.profileComplete?quizSteps()[0]:0;generationError='';}render();window.scrollTo(0,0)}if(a==='menu-day'){const day=Number(v);if(s.view==='plan'&&s.days.includes(day)){s.menuDay=day;render()}return}if(a==='recipe'){detail=Number(v);if(!s.plan[detail]||!recipes[s.plan[detail].id])return;s.menuDay=s.plan[detail].day;s.view='recipe';render();window.scrollTo(0,0)}if(a==='adjacent-recipe'&&s.view==='recipe'){
 const index=Number(v),links=adjacentRecipes(detail);
 if(index!==links.previous?.index&&index!==links.next?.index)return;
 detail=index;s.menuDay=s.plan[index].day;
 // Changing dishes is still one visit to the recipe screen for the Back button.
 if(typeof history!=='undefined'&&history.state?.nalegke&&history.state.view==='recipe'){
  history.replaceState({...history.state,detail,menuDay:s.menuDay},'');
 }
 render();window.scrollTo(0,0);return;
}if(a==='swap')swap(Number(v));if(a==='regenerate'){await generateAI()}if((a==='shopping-filter'||a==='shopping-show-bought')&&s.view==='shopping'){showOnlyUnbought=a==='shopping-filter'&&v==='remaining';try{sessionStorage.setItem(shoppingFilterKey,showOnlyUnbought?'remaining':'all')}catch{}refreshPurchaseChecks();if(a==='shopping-show-bought')setFocus(app.querySelector('[data-act="shopping-filter"][data-val="all"]'));return}if(a==='clearchecks'){s.checked=[];s.checkedAmounts={};purchaseBaseline=null;render()}if(a==='copy'&&s.view==='shopping')await copyShopping(b)});
app.addEventListener('input',e=>{if(['profile-age','profile-height','profile-weight','profile-activity'].includes(e.target.id))updateNutritionPreview();if(e.target.id==='favorite-text'){saveFavorites(e.target.value);return}if(e.target.id==='search'){s.search=e.target.value;const k=currentPref(),el=document.querySelector('#foodchips');if(el&&k&&k!=='likes')el.innerHTML=foodResults(k);clearTimeout(searchTimer);const hint=document.querySelector('#food-search-status');if(hint)hint.textContent=''}if(['budgetnum','budget-amount'].includes(e.target.id))syncBudgetInput(e.target)});
app.addEventListener('change',e=>{if(e.target.id==='local-price-id'){priceEditorId=e.target.value;priceEditorOpen=true;priceEditorError='';render();return}if(e.target.id==='profile-activity')updateNutritionPreview();if(e.target.dataset.childAge!==undefined){const x=s.childDetails[Number(e.target.dataset.childAge)];if(x){x.age=e.target.value;x.portion=x.age==='до 2 лет'?0:null;render()}return}if(e.target.dataset.childPortion!==undefined){const x=s.childDetails[Number(e.target.dataset.childPortion)];if(x){x.portion=e.target.value?Number(e.target.value):null;render()}return}if(e.target.dataset.check){const k=e.target.dataset.check,checked=e.target.checked;if(!menuIsCurrent()){renderMenuConflict();return}markPurchase(k,checked);
 const amount=s.checkedAmounts?.[k];lastLocalMark=checked&&showOnlyUnbought&&amount?{key:k,name:food[k][0],scope:purchaseScope(s),buy:amount.buy,unit:amount.unit}:null;if(s.view==='shopping'&&app.querySelector?.('.shopping-page'))refreshPurchaseChecks();else render()}});if(typeof window.addEventListener==='function')window.addEventListener('popstate',e=>{const r=e.state;if(!r?.nalegke)return;if(aiBusy){if(serverJob)detachGeneration();else{cancelGeneration();restoreWeekly()}}restoringHistory=true;try{s.view=['quiz','plan','shopping','settings','extras','profile','recipe','budget'].includes(r.view)?r.view:'settings';if(s.weeklySetup&&!r.weekly)restoreWeekly();s.weeklySetup=!!r.weekly&&!!s.weeklyBackup;s.weeklyTasteSkipped=s.weeklySetup&&r.skipTaste===true;if(s.profileComplete&&s.view==='quiz'&&!s.weeklySetup&&!r.editing){s.view='plan';s.step=0}else s.step=quizStep(Math.max(0,Math.min(LAST_STEP,Number(r.step)||0)));s.editingQuiz=!!r.editing;if(s.view==='budget'&&['settings','shopping','plan'].includes(r.budgetReturn)){budgetReturn=r.budgetReturn;s.budgetReturn=budgetReturn}detail=Number.isInteger(r.detail)?r.detail:-1;if(s.days.includes(r.menuDay))s.menuDay=r.menuDay;if(sheetHistoryId)closedSheets.add(sheetHistoryId);extraForm=!!r.extraForm&&!!r.sheetId&&!closedSheets.has(r.sheetId)&&(!r.extraEdit||s.extras.some(x=>x.id===r.extraEdit));sheetHistoryId=extraForm?r.sheetId:'';extraEdit=extraForm?r.extraEdit||'':'';extraBack=r.extraBack||'settings';if(r.extraForm&&!extraForm&&typeof history!=='undefined')history.replaceState({...r,extraForm:false,sheetId:'',extraEdit:''},'');s.search='';render();window.scrollTo(0,0)}finally{restoringHistory=false}});if(window.visualViewport){window.visualViewport.addEventListener('resize',syncViewport);window.visualViewport.addEventListener('scroll',syncViewport)}if(window.addEventListener)window.addEventListener('resize',syncViewport);app.addEventListener('focusin',()=>syncViewport());app.addEventListener('focusout',()=>{setTimeout(syncViewport,0)});render();

app.addEventListener('change',e=>{if(e.target.id==='backup-import'){const file=e.target.files?.[0];e.target.value='';void importLocalData(file)}});

// Only claim readiness after the exact worker controls the page and its cache exists.
function offlineWorkerUrl(){
 if(typeof location==='undefined'||typeof navigator==='undefined'||!navigator.serviceWorker||
  !['anufriev163.github.io','127.0.0.1'].includes(location.hostname)||
  !['/ladno/','/ladno/index.html'].includes(location.pathname))return null;
 return new URL('./offline.js',location.href);
}
async function updateOfflineReadiness(){
 const badge=app.querySelector?.('[data-offline-readiness]'),worker=offlineWorkerUrl();
 if(!badge||!worker||typeof caches==='undefined')return;
 let ready=false;
 if(navigator.serviceWorker.controller?.scriptURL===worker.href){
  try{ready=!!(await caches.match(new URL('./',worker).href,{cacheName:'nalegke-pages-shell-v1'}))}catch{}
 }
 if(!badge.isConnected)return;
 badge.hidden=false;
 const message=ready?'Список доступен без интернета':'Офлайн-копия пока не готова';
 if(badge.textContent!==message)badge.textContent=message;
}
{
 const worker=offlineWorkerUrl();
 if(worker){
  navigator.serviceWorker.addEventListener('controllerchange',updateOfflineReadiness);
  window.addEventListener('pageshow',updateOfflineReadiness);
  window.addEventListener('online',updateOfflineReadiness);
  window.addEventListener('offline',updateOfflineReadiness);
  void navigator.serviceWorker.register(worker.href,{scope:'./'}).then(updateOfflineReadiness,updateOfflineReadiness);
 }
}
