import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash,createHmac,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import gate from '../staging-worker.mjs';

const config=readFileSync(new URL('../wrangler.staging.toml',import.meta.url),'utf8');
const host='https://ladno-staging.example.workers.dev';
const invite=randomBytes(18).toString('base64url');
const digest=createHash('sha256').update(invite).digest('hex');
const key=randomBytes(32).toString('base64url');
const settings={STAGING_ORIGIN:host,BETA_INVITE_DIGESTS:digest,BETA_SIGNING_KEY:key};
const stub=()=>{const reads=[];return {reads,env:{...settings,ASSETS:{fetch(request){reads.push(new URL(request.url).pathname);assert.equal(request.headers.get('cookie'),null);return new Response('private asset')}}}}};
const call=(env,path='/',options)=>gate.fetch(new Request(host+path,options),env);
const form=(code=invite,origin=host)=>({method:'POST',headers:{Origin:origin},body:new URLSearchParams({code})});
const getCookie=r=>r.headers.get('set-cookie').split(';')[0];
const withCookie=c=>({headers:{Cookie:c}});
const cookieName='__Host-ladno-beta';

test('staging makes the Worker authenticate all requests before the asset router',()=>{
 assert.match(config,/^main = "staging-worker\.mjs"$/m);
 assert.match(config,/^binding = "ASSETS"$/m);
 assert.match(config,/^run_worker_first = true$/m);
 assert.match(config,/^workers_dev = false$/m);assert.match(config,/^preview_urls = false$/m);
 assert.doesNotMatch(config,/^BETA_(?:SIGNING_KEY|INVITE_DIGESTS)\s*=/m);
 const prod=readFileSync(new URL('../wrangler.toml',import.meta.url),'utf8');
 assert.match(prod,/^main = "worker\.mjs"$/m);assert.doesNotMatch(prod,/staging-worker/);
});

test('missing configuration, wrong host and anonymous paths never get an asset or reach the API',async()=>{
 const {env,reads}=stub();
 for(const bad of [{BETA_INVITE_DIGESTS:'bad'},{BETA_SIGNING_KEY:undefined},{ASSETS:undefined}]){
  assert.equal((await call({...env,...bad},'/')).status,503);
  assert.equal((await call({...env,...bad},'/version')).status,503);
 }
 assert.equal((await call({...env,STAGING_ORIGIN:undefined})).status,404);
 assert.equal((await gate.fetch(new Request('https://preview.ladno-staging.example.workers.dev/'),env)).status,404);
 const page=await call(env);
 assert.match(await page.text(),/Код приглашения/);
 assert.equal(page.headers.get('cache-control'),'private, no-store');assert.equal(page.headers.get('x-robots-tag'),'noindex, nofollow');
 for(const path of ['/index.html','/catalog-prices.json','/demo','/demo.html','/version','/health','/api/products?q=rice','//index.html','/%69ndex.html']){
  const r=await call(env,path);
  assert.equal(r.status,401,path);assert.deepEqual(await r.json(),{code:'BETA_INVITE_REQUIRED'});
 }
 assert.equal((await call(env,'/api/jobs/start',{method:'POST',headers:{Origin:host},body:'{}'})).status,401);
 assert.deepEqual(reads,[]);
});

test('bad codes and cross-site login are rejected without setting a session',async()=>{
 const {env}=stub();
 for(const [req,status] of [[form('z'.repeat(24)),401],[form('x'.repeat(300)),401],[form(invite,'https://other.invalid'),403],[{method:'POST',body:new URLSearchParams({code:invite})},403], [{},405]]){
  const res=await call(env,'/beta/login',req);
  assert.equal(res.status,status);assert.equal(res.headers.get('set-cookie'),null);
 }
});

test('signed sessions cover the page and API, and logout clears the host-only cookie',async()=>{
 const {env,reads}=stub();
 const login=await call(env,'/beta/login',form());
 assert.equal(login.status,303);assert.equal(login.headers.get('location'),'/');
 const setCookie=login.headers.get('set-cookie');
 assert.match(setCookie,/Path=\/; Max-Age=604800; Secure; HttpOnly; SameSite=Strict$/);
 assert.doesNotMatch(setCookie,/Domain=|\bBearer\b/);assert.ok(!setCookie.includes(invite));
 const cookie=getCookie(login);
 const page=await call(env,'/',withCookie(cookie));
 assert.equal(await page.text(),'private asset');
 assert.equal(await (await call(env,'/catalog-prices.json',withCookie(cookie))).text(),'private asset');
 const demo=await call(env,'/demo',withCookie(cookie));
 assert.equal(demo.status,200);assert.match(demo.headers.get('content-security-policy'),/default-src 'none'/);
 assert.match(demo.headers.get('cache-control'),/no-store/);
 assert.equal((await call(env,'/demo.html',withCookie(cookie))).status,404);
 assert.deepEqual(reads,['/index.html','/catalog-prices.json','/demo.html']);
 const version=await call(env,'/version',withCookie(cookie));
 assert.equal(version.status,200);assert.equal((await version.json()).stageStatus,'generation-paused');
 assert.equal(version.headers.get('cache-control'),'private, no-store');
 const logout=await call(env,'/beta/logout',{method:'POST',headers:{Origin:host,Cookie:cookie}});
 assert.equal(logout.status,303);assert.match(logout.headers.get('set-cookie'),/=; Path=\/; Max-Age=0;/);
 assert.equal((await call(env,'/version')).status,401);
});

test('forged, expired, duplicated or revoked sessions fail closed',async()=>{
 const {env,reads}=stub();
 const cookie=getCookie(await call(env,'/beta/login',form()));
 const i=cookie.lastIndexOf('.')+1,forged=cookie.slice(0,i)+(cookie[i]==='A'?'B':'A')+cookie.slice(i+1);
 const expires=Math.floor(Date.now()/1000)-1;
 const expired=cookieName+'='+digest+'.'+expires+'.'+createHmac('sha256',Buffer.from(key,'base64url')).update('ladno-beta-v1|'+host+'|'+digest+'|'+expires).digest('base64url');
 for(const invalid of [forged,expired,cookie+'; '+cookie])assert.equal((await call(env,'/version',withCookie(invalid))).status,401);
 assert.equal((await call({...env,BETA_INVITE_DIGESTS:'a'.repeat(64)},'/version',withCookie(cookie))).status,401);
 assert.deepEqual(reads,[]);
});

test('only the authorized invite can use the live pilot; missing or invalid settings fail closed',async()=>{
 const {env}=stub();
 const secondCode=randomBytes(18).toString('base64url'),secondDigest=createHash('sha256').update(secondCode).digest('hex');
 const pilot={...env,STAGING_AI_ENABLED:'true',STAGING_PILOT_ID:'c'.repeat(32),
  STAGING_PILOT_INVITE_DIGEST:digest,BETA_INVITE_DIGESTS:[digest,secondDigest].join(','),
  ANYMODEL_API_KEY:'synthetic',MENU_QUOTA:{},REQUIRE_TURNSTILE:'true',TURNSTILE_SITE_KEY:'synthetic',TURNSTILE_SECRET:'synthetic',SESSION_SIGNING_KEY:'synthetic'};
 const owner=getCookie(await call(pilot,'/beta/login',form()));
 const other=getCookie(await call(pilot,'/beta/login',form(secondCode)));
 assert.equal((await (await call(pilot,'/version',withCookie(owner))).json()).ready,true);
 for(const [settings,cookie] of [[pilot,other],[{...pilot,STAGING_PILOT_INVITE_DIGEST:undefined},owner]]){
  assert.equal((await (await call(settings,'/version',withCookie(cookie))).json()).stageStatus,'generation-paused');
  for(const path of ['/api/menu','/api/session','/api/jobs/start','/api/jobs/status']){
   const response=await call(settings,path,{method:'POST',headers:{Origin:host,Cookie:cookie}});
   assert.equal(response.status,403);
   assert.equal((await response.json()).code,'PILOT_OWNER_ONLY');
  }
  assert.equal((await call(settings,'/',withCookie(cookie))).status,200);
 }
 const draft={...pilot,STAGING_PILOT_ID:''};
 assert.equal((await (await call(draft,'/version',withCookie(owner))).json()).stageStatus,'generation-paused');
 const response=await call(pilot,'/api/menu',{method:'POST',headers:{Origin:host,Cookie:owner}});
 assert.equal(response.status,403);
 assert.equal((await response.json()).code,'PILOT_WEEK_ONLY');
});


test('continuous staging AI remains owner-only even outside pilot mode',async()=>{
 const {env}=stub();
 const secondCode=randomBytes(18).toString('base64url'),secondDigest=createHash('sha256').update(secondCode).digest('hex');
 const live={...env,STAGING_AI_ENABLED:'true',STAGING_PILOT_ONLY:'false',
  STAGING_PILOT_INVITE_DIGEST:digest,BETA_INVITE_DIGESTS:[digest,secondDigest].join(','),
  ANYMODEL_API_KEY:'synthetic',MENU_QUOTA:{},REQUIRE_TURNSTILE:'true',TURNSTILE_SITE_KEY:'synthetic',TURNSTILE_SECRET:'synthetic',SESSION_SIGNING_KEY:'synthetic'};
 const owner=getCookie(await call(live,'/beta/login',form()));
 const other=getCookie(await call(live,'/beta/login',form(secondCode)));
 assert.equal((await (await call(live,'/version',withCookie(owner))).json()).ready,true);
 for(const [settings,cookie] of [[live,other],[{...live,STAGING_PILOT_INVITE_DIGEST:undefined},owner]]){
  assert.equal((await (await call(settings,'/version',withCookie(cookie))).json()).ready,false);
  for(const path of ['/api/menu','/api/session','/api/jobs/start','/api/jobs/status']){
   const response=await call(settings,path,{method:'POST',headers:{Origin:host,Cookie:cookie}});
   assert.equal(response.status,403);
   assert.equal((await response.json()).code,'STAGING_OWNER_ONLY');
  }
  assert.equal((await call(settings,'/',withCookie(cookie))).status,200);
 }
 const req=await call(live,'/api/menu',{method:'POST',headers:{Origin:host,Cookie:owner}});
 assert.notEqual((await req.json()).code,'PILOT_WEEK_ONLY');
});
