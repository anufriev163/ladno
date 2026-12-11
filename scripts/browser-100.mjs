import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createServer} from '../server.mjs';
import {seed} from './browser-fixture.mjs';

const screens=[
 ['узкий телефон',320,568,true],['телефон',390,844,true],['телефон горизонтально',568,320,true],
 ['планшет',768,1024,true],['настольный экран',1440,900,false],
];
const quiz=(step,fields={})=>({...seed,view:'quiz',step,weeklySetup:true,weekLikes:[],weekDislikes:[],weeklyBackup:{days:seed.days,meals:seed.meals,budget:seed.budget},...fields});
const baby={children:1,childDetails:[{age:'до 2 лет',portion:0}]};
const state=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')));
const act=(page,action)=>page.locator('[data-act="'+action+'"]');
const tab=(page,name)=>page.locator('nav [data-val="'+name+'"]');
const firstRecipe=page=>page.locator('.meal-open').first().click();
const checkbox=(page,key='oats')=>page.locator('input[data-check="'+key+'"]');
const wants=(page,key)=>page.locator('[data-key="'+key+'"][data-val="Сладкое"]');
const cents=s=>Math.round(Number(s.replace(/[^\d,]/g,'').replace(',','.'))*100);
const amount=async page=>cents(await page.locator('.shopping-total .amount').innerText());
const reload=page=>page.reload({waitUntil:'domcontentloaded'});
const tests=[
 ['01','Первый экран открывается, кнопка ведёт в анкету',null,async p=>{
  await p.locator('.welcome h1').waitFor();await act(p,'next').click();assert.match(await p.locator('h1').textContent(),/сколько человек/i);
 }],
 ['02','Ребёнку нужно выбрать возраст и размер порции',{...seed,view:'quiz',step:2,editingQuiz:true},async p=>{
  await p.locator('[data-act="count"][data-key="children"][data-val="1"]').click();
  assert.ok(await act(p,'next').isDisabled());await p.locator('[data-child-age="0"]').selectOption('6–9 лет');
  assert.ok(await act(p,'next').isDisabled());await p.locator('[data-child-portion="0"]').selectOption('0.5');
  assert.ok(await act(p,'next').isEnabled());
 }],
 ['03','Нельзя незаметно пропустить введённый аллерген',{...seed,view:'quiz',step:9,editingQuiz:true},async p=>{
  await p.locator('#custom-allergy').fill('черника');await act(p,'next').click();
  assert.ok(await p.locator('#allergy-draft-error').isVisible());assert.match(await p.locator('h1').textContent(),/аллергия/i);
 }],
 ['04','Без выбранного дня продолжить нельзя',quiz(3,{days:[0]}),async p=>{
  await p.locator('[data-key="days"][data-val="0"]').click();assert.ok(await act(p,'next').isDisabled());
  await p.locator('[data-key="days"][data-val="1"]').click();assert.ok(await act(p,'next').isEnabled());
 }],
 ['05','Без выбранного приёма пищи продолжить нельзя',quiz(3,{meals:['Завтрак']}),async p=>{
  await p.locator('.meal-options summary').click();
  await p.locator('[data-key="meals"][data-val="Завтрак"]').click();assert.ok(await act(p,'next').isDisabled());
  await p.locator('[data-key="meals"][data-val="Перекусы"]').click();assert.ok(await act(p,'next').isEnabled());
 }],
 ['06','Одно предпочтение не остаётся одновременно в двух списках',quiz(12),async p=>{
  await wants(p,'tasteWant').click();await act(p,'next').click();await wants(p,'tasteAvoid').click();
  const x=await state(p);assert.ok(x.tasteAvoid.includes('Сладкое'));assert.ok(!x.tasteWant.includes('Сладкое'));
 }],
 ['07','Бюджет: границы и шаг 100 ₽',{...seed,view:'budget',budgetReturn:'settings'},async p=>{
  const field=p.locator('#budget-amount');
  for(const n of ['-100','20100','1050']){await field.fill(n);await act(p,'budget-save').click();assert.ok(await p.locator('#budget-error').isVisible());}
  await field.fill('20000');await act(p,'budget-save').click();assert.equal((await state(p)).budget,20000);
  await p.locator('[data-act="budget-edit"]').click();await field.fill('0');await act(p,'budget-save').click();assert.equal((await state(p)).budget,0);
 }],
 ['08','Enter сохраняет введённый бюджет',{...seed,view:'budget',budgetReturn:'settings'},async p=>{
  const field=p.locator('#budget-amount');await field.fill('5200');await field.press('Enter');
  assert.equal((await state(p)).budget,5200,'Enter не сохранил бюджет');assert.equal((await state(p)).view,'settings');
 }],
 ['09','Рецепт на одного не назван семейной порцией',seed,async p=>{
  await firstRecipe(p);assert.equal((await p.locator('.recipe-serving').textContent()).trim(),'1 человек');
 }],
 ['10','Младенец не включён в число едоков на экране бюджета',quiz(14,baby),async p=>{
  assert.match(await p.locator('.budget-summary').textContent(),/^1 человек, 7 дней/);
 }],
 ['11','Выбранный день сохраняется после обновления',seed,async p=>{
  await p.locator('[data-act="menu-day"][data-val="4"]').click();await reload(p);
  assert.equal(await p.locator('[data-act="menu-day"][data-val="4"]').getAttribute('aria-pressed'),'true');
 }],
 ['12','Назад из рецепта возвращает к выбранному дню',seed,async p=>{
  await p.locator('[data-act="menu-day"][data-val="2"]').click();await firstRecipe(p);await act(p,'back').click();
  assert.equal(await p.locator('[data-act="menu-day"][data-val="2"]').getAttribute('aria-pressed'),'true');
 }],
 ['13','Галочка сразу обновляет прогресс покупок',{...seed,view:'shopping'},async p=>{
  await checkbox(p).check();assert.equal(await p.locator('progress').getAttribute('value'),'1');
  await checkbox(p).uncheck();assert.equal(await p.locator('progress').getAttribute('value'),'0');
 }],
 ['14','Из остатка вычитается стоимость купленного',{...seed,view:'shopping'},async p=>{
  const total=await amount(p),cost=cents(await checkbox(p).locator('xpath=../..').locator('.price').innerText());
  await checkbox(p).check();await p.locator('[data-val="remaining"]').click();
  assert.equal(await amount(p),total-cost);assert.ok(!await checkbox(p).isVisible());
 }],
 ['15','Фильтр и галочки переживают обновление',{...seed,view:'shopping'},async p=>{
  await checkbox(p).check();await p.locator('[data-val="remaining"]').click();await reload(p);
  assert.equal(await p.locator('[data-val="remaining"]').getAttribute('aria-pressed'),'true');
  await p.locator('[data-val="all"]').click();assert.ok(await checkbox(p).isChecked());
 }],
 ['16','Копируются только оставшиеся покупки',{...seed,view:'shopping'},async p=>{
  await checkbox(p).check();await p.locator('[data-val="remaining"]').click();await act(p,'copy').click();
  const copied=await p.evaluate(()=>window.auditClipboard);assert.match(copied,/^Осталось купить/);assert.doesNotMatch(copied,/овсяные хлопья/i);
 }],
 ['21','Фильтр доступен после прокрутки списка',{...seed,view:'shopping'},async p=>{
  const filter=p.locator('.shopping-filter');
  const st=await filter.evaluate(el=>({sticky:getComputedStyle(el).position==='sticky',expected:matchMedia('(max-width:599px) and (min-height:500px)').matches}));
  assert.equal(st.sticky,st.expected);
  if(st.sticky){
   await filter.evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top+160));
   await p.waitForFunction(()=>window.scrollY>100);
   const box=await filter.boundingBox();assert.ok(box.y>=0&&box.y<60,JSON.stringify(box));
   await p.locator('[data-val="remaining"]').click();
   assert.equal(await p.locator('[data-val="remaining"]').getAttribute('aria-pressed'),'true');
  }
 }],
 ['22','Список без цен не обещает покупки за ноль',{...seed,view:'shopping'},async p=>{
  await p.evaluate(()=>{basket=()=>[{k:'oats',name:'Овсяные хлопья',buy:500,unit:'г',price:null,cents:null}];});
  await act(p,'copy').click();
  const copied=await p.evaluate(()=>window.auditClipboard);
  assert.match(copied,/Стоимость неизвестна/);assert.doesNotMatch(copied,/0\s*₽/);
 }],
 ['23','Покупку можно отменить без смены фильтра',{...seed,view:'shopping'},async p=>{
  await p.locator('[data-val="remaining"]').click();
  const total=await amount(p);
  await checkbox(p).check();assert.ok(!await checkbox(p).isVisible());
  await act(p,'undo-mark').click();
  assert.ok(await checkbox(p).isVisible());assert.ok(!await checkbox(p).isChecked());
  assert.equal(await amount(p),total);
  assert.equal(await p.locator('[data-val="remaining"]').getAttribute('aria-pressed'),'true');
  await checkbox(p).check();await act(p,'dismiss-mark').click();assert.ok((await state(p)).checked.includes('oats'));
 }],
 ['24','Расписание и бюджет на одном экране, вкусы доступны отдельно',quiz(3),async p=>{
  const budget=p.locator('#budget-amount');
  await budget.fill('101');
  await act(p,'week-submit').click();
  assert.equal(await budget.getAttribute('aria-invalid'),'true');
  await budget.fill('6200');
  await reload(p);
  assert.equal(await budget.inputValue(),'6200');
  await act(p,'next').click();
  await p.getByRole('heading',{name:'Что хочется на этой неделе?',exact:true}).waitFor();
  await act(p,'back').click();
  assert.equal(await budget.inputValue(),'6200');
  await p.evaluate(()=>{generateAI=async({returnToWeek})=>{window.quickResult={budget:s.budget,skipped:s.weeklyTasteSkipped,returnToWeek}}});
  await budget.press('Enter');
  assert.deepEqual(await p.evaluate(()=>window.quickResult),{budget:6200,skipped:true,returnToWeek:true});
 }],
 ['25','Детали меню, покупок и настройки не мешают основному потоку',seed,async p=>{
  const details=p.getByText('Подробнее о меню',{exact:true});
  assert.equal(await p.locator('.daily-nutrition').isVisible(),false);
  await details.click();assert.equal(await p.locator('.daily-nutrition').isVisible(),true);
  await tab(p,'shopping').click();assert.equal(await p.getByText('Источники цен',{exact:true}).isVisible(),false);
  await p.getByText('Магазины и цены',{exact:true}).click();assert.equal(await p.getByText('Источники цен',{exact:true}).isVisible(),true);
  await tab(p,'settings').click();assert.equal(await p.getByText('Проверить ИИ',{exact:false}).isVisible(),false);
  await p.getByText('Дополнительно',{exact:true}).click();assert.equal(await p.getByText('Проверить ИИ',{exact:false}).isVisible(),true);
 }],
 ['26','Блюда листаются в пределах дня, Назад открывает меню',seed,async p=>{
  await p.locator('[data-act="menu-day"][data-val="1"]').click();
  await firstRecipe(p);
  assert.equal(await p.locator('.recipe-pager [data-direction="previous"]').count(),0);
  const pager=p.getByRole('group',{name:'Другие блюда этого дня'});
  await pager.getByRole('button',{name:'Обед',exact:true}).click();
  assert.match(await p.locator('.recipe-kicker').textContent(),/Обед/);
  await p.reload({waitUntil:'domcontentloaded'});
  assert.match(await p.locator('.recipe-kicker').textContent(),/Обед/);
  await pager.getByRole('button',{name:'Ужин',exact:true}).click();
  assert.equal(await p.locator('.recipe-pager [data-direction="next"]').count(),0);
  await pager.getByRole('button',{name:'Обед',exact:true}).click();
  await act(p,'back').click();
  assert.equal(await p.locator('[data-act="menu-day"][data-val="1"]').getAttribute('aria-pressed'),'true');
 }],
 ['17','Недоступный ИИ не удаляет прежнее меню',quiz(14),async p=>{
  await act(p,'next').click();await p.locator('.week-submit-error').waitFor();
  await act(p,'old-menu').click();assert.deepEqual((await state(p)).plan,seed.plan);
 }],
 ['18','В открытой вкладке галочки работают без связи',{...seed,view:'shopping'},async(p,c)=>{
  await c.setOffline(true);await p.locator('[data-connection-status]').waitFor();await checkbox(p).check();
  assert.ok((await state(p)).checked.includes('oats'));
 }],
 ['19','Галочки доходят в соседнюю вкладку того же меню',{...seed,view:'shopping'},async(p,c,base)=>{
  const other=await c.newPage();await other.goto(base+'/');
  await checkbox(other).check();await p.locator('input[data-check="oats"]:checked').waitFor();
  await checkbox(p,'banana').check();await other.locator('input[data-check="banana"]:checked').waitFor();
 }],
 ['20','Старая вкладка не перезаписывает заменённое блюдо',{...seed,days:[0],meals:['Завтрак'],budget:20000,plan:[seed.plan[0]]},async(p,c,base)=>{
  const older=await c.newPage();await older.goto(base+'/');await older.locator('.meal-open').waitFor();
  await firstRecipe(p);await act(p,'swap').click();const latest=(await state(p)).plan;
  assert.notDeepEqual(latest,[seed.plan[0]]);assert.equal(await older.evaluate(()=>save()),false);
  assert.deepEqual((await state(p)).plan,latest);await older.locator('#reload-latest-menu').waitFor();
 }],
];

const server=createServer();
await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...process.env.STAGING_CHROMIUM_PATH?{executablePath:process.env.STAGING_CHROMIUM_PATH}:{}});
const results=[];
try{
 for(const [name,w,h,mobile] of screens){
  for(const [id,title,fixture,exercise] of tests){
   const context=await browser.newContext({locale:'ru-RU',viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile});
   let outcome='PASS',reason='';
   try{
    await context.route(url=>url.origin!==base,route=>route.abort());
    await context.addInitScript(saved=>{
     if(saved&&!localStorage.getItem('ladno-v1'))localStorage.setItem('ladno-v1',JSON.stringify(saved));
     Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.auditClipboard=text}}});
    },fixture);
    const page=await context.newPage(),errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(4500);
    page.on('dialog',d=>d.accept());
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await exercise(page,context,base);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),'горизонтальная прокрутка');
    assert.deepEqual(errors,[]);
   }catch(error){outcome='FAIL';reason=error.message.split('\n').slice(0,6).join(' ').replace(/\x1b\[[0-9;]*m/g,'')}
   finally{await context.close()}
   const result={iteration:results.length+1,case:id,title,screen:name,viewport:w+'×'+h,outcome,reason};
   results.push(result);console.log(JSON.stringify(result));
  }
 }
}finally{await browser.close();await new Promise(ok=>server.close(ok))}
if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify({checks:results.length,passed:results.filter(x=>x.outcome==='PASS').length,failed:results.filter(x=>x.outcome==='FAIL').length,externalRequests:0}));
if(results.some(x=>x.outcome==='FAIL'))process.exitCode=1;
