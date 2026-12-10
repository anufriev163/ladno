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
 const cases=[
  {budget:0,allergies:[],days:[0],text:/При бюджете 0 ₽ нельзя/},
  {budget:0,allergies:[],days:seed.days,text:/При бюджете 0 ₽ нельзя/},
  {budget:6100,allergies:['Молоко'],days:seed.days,text:/Нет продуктов, подходящих под ваши ограничения/}
 ];
 for(const {budget,allergies,days,text} of cases){
  const context=await browser.newContext({...devices['iPhone 12']});
  try{
   await context.addInitScript(saved=>localStorage.setItem('ladno-v1',JSON.stringify(saved)),{...seed,plan:[],view:'quiz',step:14,weeklySetup:true,weeklyBackup:{days,meals:seed.meals,budget},days,budget,allergies});
   const requests=[];
   await context.route(url=>url.origin!==base,async route=>{
    const url=new URL(route.request().url());requests.push(url.pathname);
    if(url.pathname==='/version')return route.fulfill({json:{ready:true,api:3,capabilities:['generate-recipes','structured-recipe-steps','durable-weekly-jobs','zero-budget'],foodIds:['milk']}});
    if(url.pathname==='/api/jobs/start')return route.fulfill({status:400,json:{code:'INVALID_PROFILE'}});
    return route.abort('failed');
   });
   const page=await context.newPage();page.setDefaultTimeout(4000);
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:'Составить меню',exact:true}).click();
   await page.locator('.week-submit-error').waitFor();
   assert.match(await page.locator('.week-submit-error').textContent(),text);
   assert.equal(await page.locator('#budget-amount').inputValue(),String(budget));
   assert.equal(await page.evaluate(()=>localStorage.getItem('ladno-server-job-v1')),null);
   assert.equal(requests.filter(path=>path.startsWith('/api/')).length,0);
   if(budget===0)assert.equal(requests.length,0);
  }finally{await context.close()}
 }
 console.log('PASS: zero budget (one and seven days) and an empty catalog preserve the form without a generation attempt');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
