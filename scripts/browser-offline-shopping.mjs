import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium,devices} from 'playwright';
import {seed} from './browser-fixture.mjs';

const shell=await readFile(new URL('../index.html',import.meta.url));
const sw=await readFile(new URL('../offline.js',import.meta.url));
let shellRequests=0,edition=1;
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(path==='/ladno/'||path==='/ladno/index.html'){
  shellRequests++;
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  return res.end(Buffer.concat([shell,Buffer.from('<!-- offline-test-edition:'+edition+' -->')]));
 }
 if(path==='/ladno/offline.js'){
  res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});
  return res.end(sw);
 }
 res.writeHead(404);
 res.end();
});
await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
let browser;
try{
 browser=await chromium.launch(process.env.STAGING_CHROMIUM_PATH?{executablePath:process.env.STAGING_CHROMIUM_PATH}:{});
 const context=await browser.newContext({...devices['iPhone 12']});
 await context.addInitScript(saved=>{
  if(!localStorage.getItem('ladno-v1'))localStorage.setItem('ladno-v1',JSON.stringify(saved));
 },{...seed,view:'shopping'});
 const base='http://127.0.0.1:'+server.address().port;
 await context.route(url=>url.origin!==base,route=>route.abort());
 const page=await context.newPage(),path=base+'/ladno/';
 const loadShopping=async p=>{
  await p.getByRole('heading',{name:'Покупки',exact:true}).waitFor();
  await p.locator('input[data-check="oats"]').waitFor();
 };
 await page.goto(path);
 await loadShopping(page);
 await page.waitForFunction(()=>navigator.serviceWorker.controller);
 await page.getByText('Список доступен без интернета',{exact:true}).waitFor();
 await page.locator('input[data-check="oats"]').check();
 await page.close();
 await context.setOffline(true);
 const reopened=await context.newPage();
 const response=await reopened.goto(path+'?v=check',{waitUntil:'domcontentloaded'});
 assert.ok(response.fromServiceWorker());
 await loadShopping(reopened);
 await reopened.locator('[data-connection-status]').waitFor();
 await reopened.getByText('Список доступен без интернета',{exact:true}).waitFor();
 assert.equal(await reopened.locator('input[data-check="oats"]').isChecked(),true);
 await reopened.locator('input[data-check="oats"]').uncheck();
 await reopened.reload({waitUntil:'domcontentloaded'});
 assert.equal(await reopened.locator('input[data-check="oats"]').isChecked(),false);
 const keys=await reopened.evaluate(async()=>Promise.all((await caches.keys()).map(async key=>(await (await caches.open(key)).keys()).map(r=>r.url))));
 assert.deepEqual(keys,[[path]]);
 const before=shellRequests;
 edition=2;
 await context.setOffline(false);
 await reopened.reload({waitUntil:'domcontentloaded'});
 assert.equal(shellRequests,before+1);
 await reopened.waitForFunction(async path=>(await (await caches.open('nalegke-pages-shell-v1')).match(path))?.text().then(html=>html.includes('offline-test-edition:2')),path);
 await reopened.evaluate(async()=>{await caches.delete('nalegke-pages-shell-v1');window.dispatchEvent(new Event('pageshow'));});
 await reopened.getByText('Офлайн-копия пока не готова',{exact:true}).waitFor();
 console.log('PASS: closed mobile tab reopens offline, purchase edits survive, online prefers network, cache contains only the public shell');
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
