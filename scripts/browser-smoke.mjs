// Real browser smoke test; all network except the local static app is blocked.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {createServer} from '../server.mjs';

const server=createServer();
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
const base='http://127.0.0.1:'+server.address().port;
const seed={"quizV2":true,"profileFlowV1":true,"profileComplete":true,"recipeV4":true,"recipeV5":true,"wishesV1":true,"wishesV2":true,"weekFlowV2":true,"view":"plan","source":"local","store":"Пятёрочка","storeChoices":["Пятёрочка"],"adults":1,"children":0,"budget":4500,"days":[0,1,2,3,4,5,6],"meals":["Завтрак","Обед","Ужин"],"equipment":["Плита"],"diet":"Без ограничений","allergies":[],"dislikes":[],"style":"Разнообразие","plan":[{"day":0,"meal":"Завтрак","id":0},{"day":0,"meal":"Обед","id":47},{"day":0,"meal":"Ужин","id":63},{"day":1,"meal":"Завтрак","id":58},{"day":1,"meal":"Обед","id":12},{"day":1,"meal":"Ужин","id":17},{"day":2,"meal":"Завтрак","id":3},{"day":2,"meal":"Обед","id":15},{"day":2,"meal":"Ужин","id":16},{"day":3,"meal":"Завтрак","id":57},{"day":3,"meal":"Обед","id":64},{"day":3,"meal":"Ужин","id":41},{"day":4,"meal":"Завтрак","id":6},{"day":4,"meal":"Обед","id":26},{"day":4,"meal":"Ужин","id":62},{"day":5,"meal":"Завтрак","id":59},{"day":5,"meal":"Обед","id":52},{"day":5,"meal":"Ужин","id":20},{"day":6,"meal":"Завтрак","id":4},{"day":6,"meal":"Обед","id":40},{"day":6,"meal":"Ужин","id":22}],"checked":[]};
const cases=[
 {name:'Chromium desktop',engine:chromium,viewport:{width:1440,height:900}},
 {name:'Chromium mobile viewport',engine:chromium,viewport:{width:390,height:844},mobile:true},
 {name:'WebKit mobile viewport',engine:webkit,viewport:{width:390,height:844},mobile:true}
];
const wanted=process.argv[2]||'';
let count=0;
try{
 for(const item of cases){
  if(wanted&&!item.name.startsWith(wanted))continue;
  const browser=await item.engine.launch({headless:true,...(item.engine===chromium&&process.env.STAGING_CHROMIUM_PATH?{executablePath:process.env.STAGING_CHROMIUM_PATH}:{})});
  try{
   const context=await browser.newContext({viewport:item.viewport,isMobile:!!item.mobile,hasTouch:!!item.mobile,deviceScaleFactor:item.mobile?2:1,locale:'ru-RU'});
   // Do not intercept same-origin navigations; WebKit's reload path is exercised normally.
   await context.route(url=>url.origin!==base,route=>route.abort());
   const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('crash',()=>console.error('BROWSER CRASH: '+item.name));
   await page.addInitScript(s=>{
    if(!sessionStorage.getItem('smoke-seeded')&&!localStorage.getItem('ladno-v1'))localStorage.setItem('ladno-v1',JSON.stringify(s));
    sessionStorage.setItem('smoke-seeded','yes');
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedShoppingList=text}}});
   },seed);
   const heading=async name=>{await page.getByRole('heading',{name,exact:true}).waitFor();};
   const width=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),'horizontal overflow');
   await page.goto(base+'/');
   await heading('Меню на неделю');await width();
   // Synthetic progress UI only; no provider call or real job is started.
   await page.evaluate(()=>{aiBusy=true;generationStartedAt=Date.now();generationDays=null;generationProgress='';render()});
   const generationBar=page.locator('#generation-days');
   assert.equal(await generationBar.isVisible(),false);
   await page.evaluate(()=>updateGenerationProgress(2,7,'Подбираем блюда на следующий день.'));
   assert.equal(await generationBar.isVisible(),true);
   assert.equal(await generationBar.getAttribute('value'),'2');assert.equal(await generationBar.getAttribute('max'),'7');
   await page.locator('nav [data-val="shopping"]').click();
   assert.equal(await generationBar.getAttribute('value'),'2');
   assert.match(await page.locator('#generation-status').innerText(),/Готово 2 из 7 дней/i);
   await page.evaluate(()=>updateGenerationProgress(8,7,'Недопустимый прогресс'));
   assert.equal(await generationBar.getAttribute('value'),'2');
   await page.evaluate(()=>{detachGeneration();s.view='plan';render()});
   await heading('Меню на неделю');
   assert.equal(await page.locator('.meal-open').count(),3);
   assert.equal(await page.locator('.plan-page .day-section').count(),1);
   assert.equal(await page.locator('.plan-page .day-meals').count(),1);
   assert.equal(await page.locator('.week-day:not(:disabled)').count(),7);
   await heading('Понедельник');
   assert.match(await page.locator('.daily-nutrition-heading').innerText(),/1[\s\u00a0]900 ккал/);
   await page.getByRole('button',{name:'Вт · Вторник',exact:true}).click();await heading('Вторник');
   assert.equal(await page.locator('.meal-open').count(),3);
   assert.equal(await page.getByRole('button',{name:'Вт · Вторник',exact:true}).getAttribute('aria-pressed'),'true');
   await page.reload({waitUntil:'domcontentloaded'});await heading('Вторник');
   await page.getByRole('button',{name:'Пн · Понедельник',exact:true}).click();await heading('Понедельник');
   const disclosure=page.locator('.plan-insights summary').first();
   assert.equal(await disclosure.evaluate(el=>getComputedStyle(el).listStyleType),'none');
   await disclosure.focus();await disclosure.press('Enter');
   assert.equal(await disclosure.evaluate(el=>el.parentElement.open),true);
   await disclosure.press('Enter');assert.equal(await disclosure.evaluate(el=>el.parentElement.open),false);
   const screenshots='artifacts/ui/'+item.name.toLowerCase().replaceAll(' ','-');
   await mkdir(screenshots,{recursive:true});await page.screenshot({path:screenshots+'/menu.png',fullPage:true});
   await page.locator('.meal-open').first().click();await heading('Овсянка с бананом');
   await page.getByRole('heading',{name:'Ингредиенты',exact:true}).waitFor();
   await page.getByRole('heading',{name:'Приготовление',exact:true}).waitFor();
   assert.equal(await page.locator('.recipe-kicker span').count(),2);
   assert.ok(await page.locator('.recipe-method .steps li').count()>0);
   await width();await page.screenshot({path:screenshots+'/recipe.png',fullPage:true});
   await page.getByRole('button',{name:'Назад',exact:true}).click();await heading('Меню на неделю');
   const secondMeal=await page.locator('.meal-open').nth(1).locator('b').textContent();
   await page.locator('.meal-open').nth(1).click();await heading(secondMeal);
   await page.reload({waitUntil:'domcontentloaded'});await heading(secondMeal);
   await page.getByRole('button',{name:'Назад',exact:true}).click();await heading('Меню на неделю');
   await page.locator('nav [data-val="shopping"]').click();await heading('Покупки');await width();
   assert.equal(await page.locator('.shopping-subtitle').count(),0);
   assert.match(await page.locator('.shopping-total .amount').innerText(),/^≈ /);
   assert.equal(await page.locator('.shopping-summary .small-note').count(),0);
   assert.equal(await page.locator('nav [data-val="shopping"]').getAttribute('aria-current'),'page');
   assert.equal(await page.locator('nav [data-val="plan"]').isVisible(),true);
   assert.equal(await page.locator('.shopping-budget-row').getAttribute('data-act'),'budget-edit');
   await page.screenshot({path:screenshots+'/shopping.png',fullPage:true});
   const progress=page.locator('.shopping-progress progress');assert.equal(await progress.getAttribute('value'),'0');
   const checkbox=page.locator('input[data-check="oats"]');await checkbox.evaluate(el=>{el.dataset.smokeIdentity='retained'});await checkbox.check();assert.equal(await checkbox.isChecked(),true);
   assert.equal(await checkbox.getAttribute('data-smoke-identity'),'retained');assert.equal(await checkbox.evaluate(el=>el.closest('.grocery').classList.contains('done')),true);
   await checkbox.uncheck();assert.equal(await progress.getAttribute('value'),'0');assert.equal(await checkbox.getAttribute('data-smoke-identity'),'retained');await checkbox.check();
   assert.equal(await progress.getAttribute('value'),'1');

   // A passive save in another tab must not overwrite newly bought items.
   const secondTab=await context.newPage();
   await secondTab.goto(base+'/');
   const banana='input[data-check="banana"]';
   await secondTab.locator(banana).check();
   await page.locator('nav [data-val="settings"]').click();await heading('Настройки');
   await page.locator('nav [data-val="shopping"]').click();await heading('Покупки');
   assert.equal(await page.locator(banana).isChecked(),true);
   assert.equal(await checkbox.isChecked(),true);
   // Observe additions and removals from the other tab without reloading.
   await checkbox.uncheck();
   await secondTab.locator('input[data-check="oats"]:not(:checked)').waitFor();
   await secondTab.locator(banana).uncheck();
   await page.locator(banana+':not(:checked)').waitFor();
   await checkbox.check();
   await secondTab.locator('input[data-check="oats"]:checked').waitFor();
   await secondTab.close();
   assert.equal(await progress.getAttribute('value'),'1');

   // Simulate storage failure, then recover without losing in-memory purchase state.
   await page.evaluate(()=>{window.smokeSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='ladno-v1')throw new DOMException('Storage full','QuotaExceededError');return window.smokeSetItem.call(this,key,value)}});
   await checkbox.uncheck();assert.equal(await checkbox.isChecked(),false);
   const warning=page.locator('#storage-warning');assert.equal(await warning.isVisible(),true);
   await page.locator('[data-act="storage-retry"]').click();assert.equal(await warning.isVisible(),true);
   await checkbox.check();assert.equal(await warning.isVisible(),true);
   await page.evaluate(()=>{Storage.prototype.setItem=window.smokeSetItem;delete window.smokeSetItem});
   await page.locator('[data-act="storage-retry"]').click();assert.equal(await warning.count(),0);
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).checked.includes('oats')),true);
   await page.reload({waitUntil:'domcontentloaded'});await heading('Покупки');assert.equal(await checkbox.isChecked(),true);assert.equal(await progress.getAttribute('value'),'1');
   assert.equal(await page.locator('.local-price-editor').count(),0);
   // Existing saved quotes still affect purchase amounts, but the edit UI is hidden.
   await page.evaluate(()=>{const state=JSON.parse(localStorage.getItem('ladno-v1'));state.localPriceBook={store:'Пятёрочка',city:'Самара',rows:{oats:{unit:'г',pack:1001,cents:12345,weighted:false,updated:Date.now()}}};localStorage.setItem('ladno-v1',JSON.stringify(state));});
   await page.reload({waitUntil:'domcontentloaded'});await heading('Покупки');
   await page.locator('.grocery').filter({has:page.locator('input[data-check="oats"]')}).getByText('своя цена').waitFor();
   const oatsRow=page.locator('.grocery').filter({has:checkbox});
   assert.equal(await oatsRow.locator('.quantity').innerText(),'1,001 кг');
   assert.match(await oatsRow.locator('.purchase-need').innerText(),/^по меню: .+ г$/i);
   assert.match(await oatsRow.locator('.price').innerText(),/^123,45\s*₽/);
   const cents=text=>Math.round(Number(text.replace(/[^\d,]/g,'').replace(',','.'))*100);
   const linePrices=await page.locator('.grocery .price').allInnerTexts();
   assert.ok(linePrices.every(price=>/₽/.test(price)));
   const totalCents=cents(await page.locator('.shopping-total .amount').innerText());
   assert.equal(totalCents,linePrices.reduce((sum,price)=>sum+cents(price),0));
   await page.getByRole('button',{name:'Копировать список'}).click();
   await page.getByRole('button',{name:'Скопировано',exact:true}).waitFor();
   const copied=await page.evaluate(()=>window.copiedShoppingList);
   assert.match(copied,/— 1,001 кг/);
   assert.equal(cents(copied.split('\n').at(-1)),totalCents);

   // In the store, hiding bought products must also show the amount still to spend.
   if(!await checkbox.isChecked())await checkbox.check();
   const remainingButton=page.getByRole('button',{name:'Осталось купить',exact:true});
   const allButton=page.getByRole('button',{name:'Все продукты',exact:true});
   await remainingButton.click();
   assert.equal(await page.locator('.shopping-total small').textContent(),'Осталось купить на');
   assert.equal(await oatsRow.isVisible(),false);
   assert.equal(cents(await page.locator('.shopping-total .amount').innerText()),totalCents-12345);
   await page.getByRole('button',{name:'Копировать оставшиеся продукты'}).click();
   await page.getByRole('button',{name:'Скопировано',exact:true}).waitFor();
   const remainingCopy=await page.evaluate(()=>window.copiedShoppingList);
   assert.doesNotMatch(remainingCopy,/овсяные хлопья/i);
   assert.equal(cents(remainingCopy.split('\n').at(-1)),totalCents-12345);
   const nextBox=page.locator('.grocery:visible input[data-check]').first();
   const nextPrice=cents(await nextBox.locator('xpath=ancestor::div[contains(@class,"grocery")][1]').locator('.price').innerText());
   await nextBox.check();
   assert.equal(cents(await page.locator('.shopping-total .amount').innerText()),totalCents-12345-nextPrice);
   await page.reload({waitUntil:'domcontentloaded'});await heading('Покупки');
   assert.equal(await remainingButton.getAttribute('aria-pressed'),'true');
   assert.equal(cents(await page.locator('.shopping-total .amount').innerText()),totalCents-12345-nextPrice);
   await allButton.click();assert.equal(cents(await page.locator('.shopping-total .amount').innerText()),totalCents);
   assert.equal(await checkbox.isChecked(),true);
   const savedPrice=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).localPriceBook);
   assert.equal(savedPrice.city,'Самара');assert.equal(savedPrice.rows.oats.cents,12345);assert.equal(savedPrice.rows.oats.pack,1001);
   await page.reload({waitUntil:'domcontentloaded'});await heading('Покупки');
   const currentCheck=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).checked.includes('oats'));
   assert.equal(await checkbox.isChecked(),currentCheck);
   await page.locator('.grocery').filter({has:page.locator('input[data-check="oats"]')}).getByText('своя цена').waitFor();
   if(!await checkbox.isChecked())await checkbox.check();
   const bought=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).checkedAmounts.oats.buy);
   assert.ok(bought<5000);
   await page.evaluate(()=>{const state=JSON.parse(localStorage.getItem('ladno-v1'));state.localPriceBook.rows.oats.pack=5000;localStorage.setItem('ladno-v1',JSON.stringify(state));});
   // Bigger packaging alone does not mean the previously bought quantity is insufficient.
   await page.reload({waitUntil:'domcontentloaded'});await heading('Покупки');
   assert.equal(await checkbox.isChecked(),true);
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).checkedAmounts.oats.buy),bought);
   await page.reload({waitUntil:'domcontentloaded'});await heading('Покупки');
   assert.equal(await checkbox.isChecked(),true);
   await width();
   // Each budget entry must remember the screen it was opened from, even through browser history.
   await page.locator('.shopping-budget-row').click();await heading('бюджет на продукты');
   await page.locator('nav [data-val="settings"]').click();await heading('Настройки');
   await page.locator('[data-act="budget-edit"]').click();await heading('бюджет на продукты');
   await page.goBack();await heading('Настройки');
   await page.goBack();await heading('бюджет на продукты');
   await page.reload({waitUntil:'domcontentloaded'});await heading('бюджет на продукты');
   await page.getByRole('button',{name:'Назад',exact:true}).click();await heading('Покупки');
   await page.locator('nav [data-val="settings"]').click();await heading('Настройки');
   await page.locator('[data-act="budget-edit"]').click();await heading('бюджет на продукты');
   await page.locator('#budget-amount').fill('20001');await page.locator('[data-act="budget-save"]').click();
   assert.equal(await page.locator('#budget-amount').getAttribute('aria-invalid'),'true');
   assert.equal(await page.locator('#budget-error').isVisible(),true);
   await page.locator('#budget-amount').fill('3200');assert.equal(await page.locator('#budget-amount').getAttribute('aria-invalid'),null);
   await page.locator('[data-act="budget-save"]').click();await heading('Настройки');
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).budget),3200);
   await page.locator('nav [data-val="plan"]').click();await heading('Меню на неделю');await width();
   await page.locator('summary').filter({hasText:'разнообразие меню'}).click();
   await page.getByText('21 из 21 приёмов пищи', {exact:false}).waitFor();
   await page.locator('nav [data-val="shopping"]').click();await heading('Покупки');
   await checkbox.check();
   await page.locator('nav [data-val="plan"]').click();await heading('Меню на неделю');
   // The app must keep the previous menu and cart when every AI endpoint is offline.
   await page.getByRole('button',{name:'Заново: составить меню'}).click();
   await page.getByRole('button',{name:'Продолжить',exact:true}).click();
   await page.getByRole('button',{name:'Продолжить',exact:true}).click();
   await page.getByRole('button',{name:'Продолжить',exact:true}).click();
   const regenDialog=page.waitForEvent('dialog').then(async d=>{assert.equal(d.type(),'confirm');await d.accept()});
   await page.getByRole('button',{name:'Составить меню',exact:true}).click();
   await regenDialog;
   await heading('Сколько хотите потратить?');
   const retryAlert=page.locator('.week-submit-error');
   await retryAlert.getByText('Меню пока не готово').waitFor();
   assert.match(await retryAlert.innerText(),/Не удалось подключиться к серверу ИИ/i);
   assert.equal(await retryAlert.evaluate(el=>document.activeElement===el),true);
   assert.equal(await page.locator('#budget-amount').inputValue(),'3200');
   assert.equal(await page.getByRole('button',{name:'Попробовать снова'}).isVisible(),true);
   await page.reload({waitUntil:'domcontentloaded'});
   await heading('Сколько хотите потратить?');
   assert.equal(await page.locator('#budget-amount').inputValue(),'3200');
   await page.getByRole('button',{name:'Назад',exact:true}).click();
   await heading('Что не хочется на этой неделе?');
   await page.getByRole('button',{name:'Продолжить',exact:true}).click();
   const repeatDialog=page.waitForEvent('dialog').then(d=>d.accept());
   await page.getByRole('button',{name:'Составить меню',exact:true}).click();
   await repeatDialog;
   await retryAlert.waitFor();
   await page.getByRole('button',{name:'вернуться к меню'}).click();
   await heading('Меню на неделю');
   assert.equal(await page.locator('.meal-open').count(),3);
   await page.locator('nav [data-val="shopping"]').click();await heading('Покупки');
   assert.equal(await checkbox.isChecked(),true);
   assert.equal(await oatsRow.locator('.quantity').innerText(),'5 кг');

   await page.locator('nav [data-val="settings"]').click();await heading('Настройки');
   const oldState=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')));
   await page.getByText('Конфиденциальность',{exact:true}).click();
   const upload=page.locator('#backup-import');
   const uploadBackup=profile=>upload.setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:1,profile}))});
   const invalidDialog=page.waitForEvent('dialog').then(async d=>{assert.equal(d.type(),'alert');assert.match(d.message(),/allergies/);await d.accept()});
   await uploadBackup({...oldState,allergies:['unknown']});await invalidDialog;
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).budget),3200);
   const validDialog=page.waitForEvent('dialog').then(async d=>{assert.equal(d.type(),'confirm');await d.accept()});
   await uploadBackup({...oldState,budget:3100,allergies:['Молоко'],serverJob:{token:'not-a-real-token'}});await validDialog;
   await heading('Меню');await width();
   const restored=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')));
   assert.equal(restored.budget,3100);assert.deepEqual(restored.allergies,['Молоко']);
   assert.deepEqual(restored.plan,[]);assert.deepEqual(restored.checked,[]);
   assert.equal(restored.localPriceBook.rows.oats.cents,12345);
   assert.equal(Object.hasOwn(restored,'serverJob'),false);

   // Single-day menus must not show a dead-end replacement dialog or silently mix sources.
   await page.evaluate(fixture=>{
    const state={...fixture,days:[0],meals:['Завтрак'],budget:20000,plan:[fixture.plan[0]]};
    localStorage.setItem('ladno-v1',JSON.stringify(state));
   },seed);
   await page.reload({waitUntil:'domcontentloaded'});await heading('Меню на неделю');
   await page.locator('.meal-open').click();await heading('Овсянка с бананом');
   await page.getByRole('button',{name:'Заменить блюдо',exact:true}).click();
   const replacement=await page.locator('h1').innerText();assert.notEqual(replacement,'Овсянка с бананом');
   await page.reload({waitUntil:'domcontentloaded'});assert.equal(await page.locator('h1').innerText(),replacement);
   await page.locator('nav [data-val="shopping"]').click();await heading('Покупки');
   assert.ok(await page.locator('.grocery').count()>0);
   await page.evaluate(fixture=>{
    const original={...recipes[0],verifiedSteps:true};
    const state={...fixture,source:'ai',aiRecipes:[original],days:[0],meals:['Завтрак'],budget:20000,plan:[{...fixture.plan[0],id:builtinCount}]};
    localStorage.setItem('ladno-v1',JSON.stringify(state));
   },seed);
   await page.reload({waitUntil:'domcontentloaded'});await heading('Меню на неделю');
   await page.locator('.meal-open').click();await heading('Овсянка с бананом');
   await page.getByRole('button',{name:'Заменить блюдо',exact:true}).click();
   await page.getByText('В этом меню нет другого подходящего блюда того же типа.',{exact:true}).waitFor();
   await heading('Овсянка с бананом');

   // If a second tab replaces a menu, delayed writes from the old view cannot restore it.
   await page.evaluate(fixture=>{
    localStorage.setItem('ladno-v1',JSON.stringify({...fixture,days:[0],meals:['Завтрак'],budget:20000,plan:[fixture.plan[0]]}));
   },seed);
   await page.reload({waitUntil:'domcontentloaded'});await heading('Меню на неделю');
   const stale=await context.newPage();
   stale.on('pageerror',error=>errors.push(error.message));
   await stale.goto(base+'/');
   await stale.getByRole('heading',{name:'Меню на неделю',exact:true}).waitFor();
   await page.locator('.meal-open').click();
   await page.getByRole('button',{name:'Заменить блюдо',exact:true}).click();
   const newPlan=await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).plan);
   assert.notDeepEqual(newPlan,[seed.plan[0]]);
   assert.equal(await stale.evaluate(()=>save()),false);
   assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).plan),newPlan);
   await stale.getByRole('heading',{name:'Данные изменились в другой вкладке'}).waitFor();
   await stale.getByRole('button',{name:'Открыть актуальные данные'}).click();
   await stale.getByRole('heading',{name:'Меню на неделю',exact:true}).waitFor();
   assert.deepEqual(await stale.evaluate(()=>s.plan),newPlan);

   // Removing local data in one tab must not be undone by another open tab.
   await page.locator('nav [data-val="settings"]').click();await heading('Настройки');
   await page.getByText('Конфиденциальность',{exact:true}).click();
   const deleteDialog=page.waitForEvent('dialog').then(d=>d.accept());
   await page.locator('[data-act="delete-data"]').click();
   await deleteDialog;
   await page.locator('.welcome h1').waitFor();
   await stale.getByRole('heading',{name:'Данные изменились в другой вкладке'}).waitFor();
   assert.equal(await stale.evaluate(()=>save()),false);
   assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).plan),[]);
   await stale.close();
   assert.deepEqual(errors,[],'uncaught browser errors');
   await context.close();count++;console.log('PASS '+item.name);
  }finally{await browser.close()}
 }
 assert.ok(count>0,'No matching browser cases');
}finally{await new Promise(resolve=>server.close(resolve))}
