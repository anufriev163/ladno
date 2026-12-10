import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {createServer} from '../server.mjs';
import {seed} from './browser-fixture.mjs';

const server=createServer();
await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch(process.env.STAGING_CHROMIUM_PATH?{executablePath:process.env.STAGING_CHROMIUM_PATH}:{});
 const context=await browser.newContext({...devices['iPhone 12']});
 await context.addInitScript(saved=>{
  if(!localStorage.getItem('ladno-v1'))localStorage.setItem('ladno-v1',JSON.stringify(saved));
 },{...seed,plan:[],view:'quiz',step:14,weeklySetup:true,weeklyBackup:{days:seed.days,meals:seed.meals,budget:seed.budget}});
 let mode='disconnect',starts=0,writes=0,reads=0,token;
 await context.route(url=>url.origin!==base,async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.pathname==='/version')return route.fulfill({json:{ready:true,api:3,capabilities:['generate-recipes','structured-recipe-steps','durable-weekly-jobs'],foodIds:['oats','rice','potato']}});
  if(url.pathname==='/api/jobs/start'){
   starts++;token=request.postDataJSON().token;
   return route.fulfill({status:202,json:{status:'running',done:0,total:7}});
  }
  if(url.pathname==='/api/jobs/status'){
   reads++;assert.equal(request.postDataJSON().token,token);
   if(mode==='disconnect')return route.abort('failed');
   if(mode==='missing')return route.fulfill({status:404,json:{code:'JOB_NOT_FOUND'}});
   return route.fulfill({json:{status:'waiting',done:0,total:7,code:'BUSY',retryAt:Date.now()+60000}});
  }
  if(url.pathname.startsWith('/api/'))writes++;
  return route.abort('failed');
 });
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('dialog',d=>d.accept());
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 await page.locator('#budget-amount').fill('6100');
 await page.getByRole('button',{name:'Составить меню',exact:true}).click();
 await page.getByText('Связь с сервером прервалась. Подбор сохранён в этом браузере.',{exact:false}).first().waitFor();
 assert.equal(starts,1);assert.equal(reads,3);
 const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ladno-server-job-v1')||'null'));
 assert.equal((await saved()).token,token);
 mode='working';await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ladno-server-job-v1'))?.status==='waiting');
 await page.getByRole('heading',{name:'подбор продолжается'}).waitFor();
 assert.equal(starts,1);assert.equal(reads,4);
 mode='missing';await page.getByRole('button',{name:'Проверить подбор'}).click();
 const reset=page.getByRole('button',{name:'Сбросить сохранённый подбор',exact:true});
 await reset.waitFor();assert.equal((await saved()).token,token);
 await page.reload({waitUntil:'domcontentloaded'});
 await reset.waitFor();assert.equal((await saved()).token,token);
 await reset.click();
 await page.getByRole('heading',{name:'Сколько хотите потратить?',exact:true}).waitFor();
 assert.equal(await page.locator('#budget-amount').inputValue(),'6100');assert.equal(await saved(),null);
 assert.equal(starts,1);assert.equal(writes,0);
 console.log('PASS: reconnect reads the original job, not-found keeps it until reset, draft preserved; no external traffic');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
