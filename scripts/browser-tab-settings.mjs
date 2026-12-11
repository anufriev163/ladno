import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from '../server.mjs';
import {seed} from './browser-fixture.mjs';

const server=createServer();
await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
const origin='http://127.0.0.1:'+server.address().port+'/';
const bin=process.env.STAGING_CHROMIUM_PATH;
let browser;
try{
 browser=await chromium.launch(bin?{executablePath:bin}:{});
 for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
  const context=await browser.newContext({viewport,isMobile:viewport.width<600,hasTouch:viewport.width<600});
  try{
   await context.route(url=>url.origin!==new URL(origin).origin,r=>r.abort());
   await context.addInitScript(saved=>{
    if(!localStorage.getItem('ladno-v1'))localStorage.setItem('ladno-v1',JSON.stringify(saved));
   },{...seed,view:'shopping'});
   const first=await context.newPage(),second=await context.newPage(),errors=[];
   for(const p of [first,second]){
    p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message));
   }
   for(const p of [first,second]){
    await p.goto(origin,{waitUntil:'domcontentloaded'});
    await p.getByRole('heading',{name:'Покупки',exact:true}).waitFor();
   }
   // Checkbox changes in another tab must still apply without a reload banner.
   await second.locator('.grocery input[data-check]').first().check();
   await first.waitForFunction(()=>document.querySelector('.grocery input[data-check]')?.checked===true);
   await first.locator('nav [data-val="settings"]').click();
   await first.locator('[data-act="budget-edit"]').click();
   await first.locator('#budget-amount').fill('6200');
   await first.locator('[data-act="budget-save"]').click();
   // An open view must not write its old budget back, even if a save bypasses rendering.
   assert.equal(await second.evaluate(()=>save()),false);
   assert.equal(await first.evaluate(()=>JSON.parse(localStorage.getItem('ladno-v1')).budget),6200);
   await second.getByRole('heading',{name:'Данные изменились в другой вкладке'}).waitFor();
   await second.getByRole('button',{name:'Открыть актуальные данные'}).click();
   await second.getByRole('heading',{name:'Настройки',exact:true}).waitFor();
   assert.equal(await second.evaluate(()=>s.budget),6200);
   await second.locator('nav [data-val="shopping"]').click();
   assert.equal(await second.locator('.grocery input[data-check]').first().isChecked(),true);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('PASS: settings cannot be overwritten by a stale tab; purchase ticks still sync');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
