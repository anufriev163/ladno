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
   const total=page.locator('[data-shopping-full-cost]');
   const amount=page.locator('[data-shopping-cost]');
   const estimate=await amount.textContent();
   assert.equal(await total.isVisible(),false);
   await remaining.click();
   assert.equal(await total.textContent(),'Весь список: '+estimate);
   await page.locator('.grocery:not([hidden]) input[data-check]').first().check();
   assert.notEqual(await amount.textContent(),estimate);
   assert.equal(await total.textContent(),'Весь список: '+estimate);
   await all.click();
   assert.equal(await total.isVisible(),false);
   assert.equal(await amount.textContent(),estimate);

   // Two actual grocery rows, but test an unknown price and a known over-budget row.
   await page.evaluate(()=>{
    const [a,b]=basket();
    basket=()=>[{...a,price:6000,cents:600000},{...b,price:null,cents:null}];
    s.checked=[];s.checkedAmounts={};lastLocalMark=null;
    render();
   });
   assert.match(await amount.textContent(),/^От 6[\s\u00a0]000\u00a0₽$/u);
   assert.match(await page.locator('.budget-note.is-over-budget').textContent(),/По известным ценам выше бюджета на .*Без цены: 1 из 2/u);
   await remaining.click();
   const known=page.locator('.grocery:not([hidden])').first().locator('input');
   await known.check();
   assert.equal(await amount.textContent(),'Неизвестно');
   assert.match(await total.textContent(),/^Весь список: От 6[\s\u00a0]000\u00a0₽$/u);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('PASS: full and remaining sums, unknown prices and over-budget warning on phone and desktop');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
