import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from '../server.mjs';
import {seed} from './browser-fixture.mjs';

const server=createServer();
await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
const origin='http://127.0.0.1:'+server.address().port;
const exec=process.env.STAGING_CHROMIUM_PATH;
let browser;
try{
 browser=await chromium.launch(exec?{executablePath:exec}:{});
 for(const viewport of [{width:320,height:640},{width:1440,height:900}]){
  for(const days of [[4],[0,2,4],[0,1,2,3,4,5,6]]){
   const context=await browser.newContext({viewport,isMobile:viewport.width<600,hasTouch:viewport.width<600});
   try{
    await context.route(url=>url.origin!==origin,route=>route.abort());
    await context.addInitScript(saved=>{
     if(!localStorage.getItem('ladno-v1'))localStorage.setItem('ladno-v1',JSON.stringify(saved));
    },{...seed,days,plan:seed.plan.filter(p=>days.includes(p.day)),menuDay:99});
    const page=await context.newPage(),errors=[];
    page.setDefaultTimeout(4500);
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{name:days.length===1?'Меню на 1 день':days.length===3?'Меню на 3 дня':'Меню на неделю',exact:true}).waitFor();
    assert.equal(await page.locator('.meal-open').count(),3);
    const buttons=page.locator('.week-day');
    assert.equal(await buttons.count(),days.length===1?0:days.length);
    assert.equal(await page.locator('.week-day:disabled').count(),0);
    if(days.length>1){
     await buttons.last().click();
     const finalDay=String(days[days.length-1]);
     const selected=buttons.and(page.locator('[aria-pressed="true"]'));
     assert.equal(await selected.getAttribute('data-val'),finalDay);
     await page.reload({waitUntil:'domcontentloaded'});
     assert.equal(await selected.getAttribute('data-val'),finalDay);
    }
    await page.locator('.meal-open').first().click();
    await page.locator('.recipe-content').waitFor();
    await page.goBack();
    await page.locator('.plan-page').waitFor();
    await page.getByRole('button',{name:'К списку покупок'}).click();
    await page.getByRole('heading',{name:'Покупки',exact:true}).waitFor();
    const checkbox=page.getByRole('checkbox').first();
    await checkbox.check();
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await checkbox.isChecked(),true);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 }
 console.log('PASS: 1-, 3- and 7-day ready menus, day selection, recipes and purchases on narrow phone and desktop');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
