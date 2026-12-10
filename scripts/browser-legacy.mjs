import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {createServer} from '../server.mjs';

const server=createServer();
await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch(process.env.STAGING_CHROMIUM_PATH?{executablePath:process.env.STAGING_CHROMIUM_PATH}:{});
 const context=await browser.newContext({...devices['iPhone 12']});
 await context.route(url=>url.origin!==base,route=>route.abort());
 await context.addInitScript(()=>{
  // Simulate missing APIs without claiming to emulate an older Safari engine.
  Object.defineProperty(globalThis,'structuredClone',{value:undefined,configurable:true});
  Object.defineProperty(Object,'hasOwn',{value:undefined,configurable:true});
  Object.defineProperty(Array.prototype,'at',{value:undefined,configurable:true});
 });
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(4000);
 page.on('pageerror',e=>errors.push(e.message));
 const next=()=>page.locator('[data-act="next"]').click();
 const heading=(name)=>page.getByRole('heading',{name,exact:true}).waitFor();
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 assert.deepEqual(errors,[],'The initial app must boot without newer built-ins');
 await page.locator('.welcome h1').waitFor();
 await next();await heading('На сколько человек готовим?');
 await next();await page.locator('[data-key="healthRestriction"][data-val="Нет"]').click();await next();
 const milk=page.locator('[data-key="allergies"][data-val="Молоко"]');
 await milk.click();await page.reload({waitUntil:'domcontentloaded'});
 assert.equal(await milk.getAttribute('aria-pressed'),'true');
 await next();await next();await heading('Какая техника есть дома?');
 await next();await page.locator('[data-key="storeChoices"][data-val="Пятёрочка"]').click();await next();
 await heading('На какие дни готовим?');await next();await next();await next();
 await heading('Сколько хотите потратить?');
 assert.deepEqual(errors,[]);
 console.log('PASS: empty-storage onboarding, reload and budget without three newer JavaScript APIs; no external traffic');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
