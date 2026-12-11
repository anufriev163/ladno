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
  const context=await browser.newContext({viewport,isMobile:viewport.width<600,hasTouch:viewport.width<600});
  try{
   await context.route(url=>url.origin!==origin,route=>route.abort());
   await context.addInitScript(saved=>{
    if(!localStorage.getItem('ladno-v1'))localStorage.setItem('ladno-v1',JSON.stringify(saved));
   },{...seed,view:'shopping',days:[4],plan:seed.plan.filter(p=>p.day===4)});
   const page=await context.newPage(),errors=[];
   page.setDefaultTimeout(4500);
   page.on('pageerror',err=>errors.push(err.message));
   await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
   const all=page.getByRole('button',{name:'Все продукты',exact:true});
   const remaining=page.getByRole('button',{name:'Осталось купить',exact:true});
   const show=page.getByRole('button',{name:'Показать купленное',exact:true});
   const boxes=page.locator('.grocery:not([hidden]) input[data-check]');
   await remaining.click();
   assert.equal(await show.isVisible(),false);
   assert.equal(await page.locator('.shopping-progress span').count(),0);
   const count=await boxes.count();
   assert.ok(count>1);
   for(let left=count;left>0;left--){
    const next=boxes.first();await next.focus();await next.press('Space');
    assert.equal(await boxes.count(),left-1);
   }
   await show.waitFor();
   assert.ok(await show.evaluate(el=>document.activeElement===el));
   assert.equal(await page.getByRole('button',{name:'Копировать оставшиеся продукты',exact:true}).isDisabled(),true);
   await page.getByRole('button',{name:'Отменить',exact:true}).click();
   assert.equal(await boxes.count(),1);
   assert.equal(await show.isVisible(),false);
   await boxes.first().check();
   await page.reload({waitUntil:'domcontentloaded'});
   await show.click();
   assert.equal(await all.getAttribute('aria-pressed'),'true');
   assert.ok(await all.evaluate(el=>document.activeElement===el));
   assert.equal(await boxes.count(),count);
   assert.equal(await page.locator('.grocery input[data-check]:checked').count(),count);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('PASS: shopping completion, keyboard focus, undo, reload and reopen bought list on narrow phone and desktop');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
