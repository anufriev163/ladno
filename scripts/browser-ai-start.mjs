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
 const calls=[];
 await context.route(url=>url.origin!==base,async route=>{
  const url=new URL(route.request().url());calls.push(url.pathname);
  if(url.pathname==='/version')return route.fulfill({json:{ready:true,api:3,capabilities:['generate-recipes','structured-recipe-steps','durable-weekly-jobs'],foodIds:['oats','rice','potato'],turnstileSiteKey:'synthetic-test-key'}});
  if(url.pathname==='/api/jobs/status')return route.fulfill({status:404,json:{code:'JOB_NOT_FOUND'}});
  return route.abort('failed');
 });
 const page=await context.newPage();page.setDefaultTimeout(5000);
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 await page.locator('#budget-amount').fill('6100');
 await page.getByRole('button',{name:'Составить меню',exact:true}).click();
 await page.getByText('Не удалось загрузить проверку безопасности.',{exact:false}).first().waitFor();
 assert.equal(await page.evaluate(()=>localStorage.getItem('ladno-server-job-v1')),null,'The local job must not survive a definite pre-start verification failure');
 assert.equal(await page.locator('#budget-amount').inputValue(),'6100');
 assert.equal(await page.getByRole('button',{name:'Попробовать снова',exact:true}).count(),1);
 assert.equal(calls.filter(path=>path.startsWith('/api/')).length,0);
 console.log('PASS: blocked verification stays on budget with an immediate retry; zero job writes or paid outputs');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
