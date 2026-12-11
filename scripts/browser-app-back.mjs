import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {createServer} from '../server.mjs';
import {seed} from './browser-fixture.mjs';

const server=createServer();
await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
const home='http://127.0.0.1:'+server.address().port+'/';
const outside='http://outside.test/demo';
const engine=process.argv[2]==='webkit'?webkit:chromium;
let browser;
try{
 browser=await engine.launch(engine===chromium&&process.env.STAGING_CHROMIUM_PATH?{executablePath:process.env.STAGING_CHROMIUM_PATH}:{});
 for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
  const context=await browser.newContext({viewport,isMobile:viewport.width<600,hasTouch:viewport.width<600});
  try{
   await context.route(url=>url.origin!==new URL(home).origin,r=>r.request().url()===outside?r.fulfill({contentType:'text/html',body:'<h1>Another site</h1>'}):r.abort());
   await context.addInitScript(saved=>{
    if(location.hostname==='127.0.0.1'&&!localStorage.getItem('ladno-v1'))localStorage.setItem('ladno-v1',JSON.stringify(saved));
   },{...seed,view:'profile'});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(4500);
   const heading=name=>page.getByRole('heading',{name,exact:true});
   const back=page.getByRole('button',{name:'Назад',exact:true});
   // The tab last visited a different site, but this is the first history entry for the app.
   await page.goto(outside);
   await page.goto(home);
   await heading('профиль питания').waitFor();
   assert.ok(await page.evaluate(()=>history.length>1));
   await back.click();
   await heading('Настройки').or(heading('Another site')).waitFor();
   assert.equal(page.url(),home);
   // Normal in-app history must still work, including after reload.
   await page.getByText('Дополнительно',{exact:true}).click();
   await page.getByRole('button',{name:'Данные для расчёта питания'}).click();
   await heading('профиль питания').waitFor();
   await page.reload({waitUntil:'domcontentloaded'});
   await back.click();
   await heading('Настройки').waitFor();
   assert.equal(page.url(),home);
   await page.locator('nav [data-val="plan"]').click();
   await heading('Меню на неделю').waitFor();
   await page.locator('.meal-open').first().click();
   await heading('Овсянка с бананом').waitFor();
   await page.locator('[data-act="adjacent-recipe"]').first().click();
   await page.waitForFunction(()=>document.querySelector('main h1')?.textContent!=='Овсянка с бананом');
   await back.click();
   await heading('Меню на неделю').waitFor();
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('PASS: app Back stays on the app from a fresh entry, survives reload and returns from recipes');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
