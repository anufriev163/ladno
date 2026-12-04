import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import worker from '../worker.mjs';

const root=new URL('../',import.meta.url),file=p=>readFileSync(new URL(p,root),'utf8');
const config=file('wrangler.staging.toml');
const stage=config.match(/^STAGING_ORIGIN = "([^"]+)"$/m)[1];
const prod='https://anufriev163.github.io';
const prodWorker='https://ladno.anufrievdenis1996-4f6.workers.dev';

function openFrontend(html,origin,fetch){
 const source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const loc=new URL(origin),app={innerHTML:'',addEventListener(){}};
 return new Function('document','localStorage','location','window','fetch',source+'\nreturn {API_BASES,productApi,refreshPublicPrices,serverCapability};')({querySelector:()=>app},{getItem:()=>null,setItem(){}},loc,{scrollTo(){}},fetch);
}

test('staging assets are separate, closed by default, and use only their own origin',async()=>{
 const production=file('index.html');
 execFileSync(process.execPath,['scripts/build-frontend.mjs','--staging'],{cwd:fileURLToPath(root)});
 assert.equal(file('index.html'),production);
 assert.match(config,/^workers_dev = false$/m);assert.match(config,/^preview_urls = false$/m);
 assert.match(config,/^STAGING_AI_ENABLED = "false"$/m);assert.doesNotMatch(config,/^\s*(script_name|routes?)\s*=/m);
 const html=file('.staging-build/index.html');
 assert.doesNotMatch(html,/href="\.\/demo"/);assert.doesNotMatch(production,/href="\.\/demo"/);
 assert.equal(file('.staging-build/demo.html'),file('src/staging-demo.html'));
 assert.doesNotMatch(html,/Налегке · тестовая версия/);
 for(const endpoint of [prodWorker,'ladno-production.up.railway.app','raw.githubusercontent.com/anufriev163/ladno/main/'])assert.ok(!html.includes(endpoint));assert.match(file('.staging-build/_headers'),/X-Robots-Tag: noindex/);
 assert.equal(file('.staging-build/catalog-prices.json'),file('catalog-prices.json'));
 assert.ok(!readdirSync(new URL('.staging-build/',root)).includes('api-check.html'));

 const calls=[];
 const recording=async(url,options)=>{calls.push([url,options.credentials]);return Response.json({ready:false})};
 const onStage=openFrontend(html,stage,recording);
 assert.deepEqual(onStage.API_BASES,[stage]);assert.equal(onStage.productApi,stage);
 await onStage.refreshPublicPrices();await onStage.serverCapability();
 assert.deepEqual(calls,[[stage+'/catalog-prices.json','same-origin'],[stage+'/version','same-origin']]);
 calls.length=0;
 for(const other of [prod,prodWorker,'https://other.invalid']){
  const wrong=openFrontend(html,other,recording);assert.deepEqual(wrong.API_BASES,[]);assert.equal(wrong.productApi,null);
  await wrong.refreshPublicPrices();await wrong.serverCapability();
 }
 assert.deepEqual(calls,[]);
});

test('public frontend probes only the approved menu Worker even when it fails',async()=>{
 const html=file('index.html');
 assert.doesNotMatch(html,/up\.railway\.app/);
 for(const origin of [prod,prodWorker,'https://other.invalid']){
  const calls=[];
  const front=openFrontend(html,origin,async(url,options)=>{
   calls.push([url,options.credentials]);throw Error('Network unavailable');
  });
  assert.deepEqual(front.API_BASES,[prodWorker]);
  assert.equal(front.productApi,prodWorker);
  assert.deepEqual(await front.serverCapability(),{mode:'local'});
  assert.deepEqual(calls,[[prodWorker+'/version','omit']]);
 }
});

test('staging Worker refuses the production host and requests from other origins',async()=>{
 const env={STAGING_ORIGIN:stage,MENU_QUOTA:{},MENU_JOB:{},ANYMODEL_API_KEY:'synthetic',TURNSTILE_SITE_KEY:'synthetic',TURNSTILE_SECRET:'synthetic',SESSION_SIGNING_KEY:'synthetic'};
 const call=(host,origin,opts={})=>worker.fetch(new Request(host+'/version',origin?{headers:{Origin:origin}}:{}),{...env,...opts});
 const paused=await call(stage,null);assert.equal(paused.status,200);
 const pausedInfo=await paused.json();assert.equal(pausedInfo.ready,false);assert.equal(pausedInfo.stageStatus,'generation-paused');
 const enabled=await call(stage,stage,{STAGING_AI_ENABLED:'true'});assert.equal(enabled.headers.get('Access-Control-Allow-Origin'),stage);const enabledInfo=await enabled.json();assert.equal(enabledInfo.ready,true);assert.equal(enabledInfo.stageStatus,undefined);
 const wrong=await call(stage,prod);assert.equal(wrong.status,403);assert.equal(wrong.headers.get('Access-Control-Allow-Origin'),null);
 for(const [host,origin,opts] of [[prodWorker,prod,{}],[stage,stage,{STAGING_ORIGIN:prod}],[stage,stage,{STAGING_ORIGIN:''}]]){
  const r=await call(host,origin,opts);assert.equal(r.status,503);assert.equal((await r.json()).code,'STAGING_ORIGIN_MISMATCH');
 }
 const standard=await call(prodWorker,prod,{STAGING_ORIGIN:undefined});assert.equal(standard.status,200);assert.equal(standard.headers.get('Access-Control-Allow-Origin'),prod);assert.equal((await standard.json()).stageStatus,undefined);
});
