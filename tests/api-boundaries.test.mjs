import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{MenuQuota} from '../worker.mjs';
function storage(){
 const data=new Map();let tail=Promise.resolve();
 return {data,transaction(fn){const run=tail.then(()=>fn({get:async k=>structuredClone(data.get(k)),put:async(k,v)=>data.set(k,structuredClone(v))}));tail=run.catch(()=>{});return run}};
}
test('job status quota is separate and enforces IP and global caps',async t=>{
 t.mock.method(Date,'now',()=>Date.parse('2026-12-02T12:00:00Z'));
 const db=storage(),q=new MenuQuota({storage:db},{DAILY_AI_LIMIT:'1'});
 const call=ip=>q.fetch(new Request('https://quota.internal/aux',{method:'POST',body:JSON.stringify({kind:'jobs',ip})}));
 const batch=await Promise.all(Array.from({length:80},()=>call('a'.repeat(64))));
 assert.equal(batch.filter(r=>r.status===200).length,60);
 assert.equal(batch.filter(r=>r.status===429).length,20);
 for(let i=1;i<=9;i++)for(let j=0;j<60;j++)assert.equal((await call(i.toString(16).repeat(64))).status,200);
 const blocked=await call('f'.repeat(64));assert.equal(blocked.status,429);assert.equal((await blocked.json()).code,'AUX_RATE_LIMIT');
 assert.equal(db.data.has('state'),false);
});
const origin='https://anufriev163.github.io';
function envWithQuota(status=200){
 const calls=[];
 const env={ANYMODEL_API_KEY:'synthetic-provider',REQUIRE_TURNSTILE:'true',TURNSTILE_SITE_KEY:'synthetic-site',TURNSTILE_SECRET:'synthetic-secret',SESSION_SIGNING_KEY:'synthetic-signing-secret',MENU_TEST_KEY:'synthetic-diagnostic',MENU_QUOTA:{idFromName:n=>n,get:n=>({fetch:async()=>{calls.push(n);return Response.json(status===429?{code:'AUX_RATE_LIMIT',retryAfter:20}:{ok:true},{status})}})},MENU_JOB:{idFromName:n=>n,get:()=>({fetch:async url=>{calls.push(new URL(url).pathname);return Response.json({status:'cancelled'})}})}};
 return {env,calls};
}
function request(path,body,contentType='application/json'){return new Request('https://test.example'+path,{method:'POST',headers:{Origin:origin,'Content-Type':contentType,'CF-Connecting-IP':'203.0.113.1'},body})}
test('status rate limit does not block explicit cancellation or acknowledgement',async()=>{
 const {env,calls}=envWithQuota(429),body=JSON.stringify({token:'a'.repeat(64)});
 const res=await worker.fetch(request('/api/jobs/status',body),env);
 assert.equal(res.status,429);assert.equal((await res.json()).code,'AUX_RATE_LIMIT');
 assert.deepEqual(calls,['aux-jobs']);
 assert.equal((await worker.fetch(request('/api/jobs/cancel',body),env)).status,200);
 assert.equal((await worker.fetch(request('/api/jobs/ack',body),env)).status,200);
 assert.deepEqual(calls,['aux-jobs','/cancel','/ack']);
});
test('session rejects wrong content type, oversize bodies and malformed UTF-8 before upstream calls',async()=>{
 const {env,calls}=envWithQuota();
 assert.equal((await worker.fetch(request('/api/session','{"token":"x"}','text/plain'),env)).status,415);
 assert.equal((await worker.fetch(request('/api/session',JSON.stringify({token:'x'.repeat(49000)})),env)).status,413);
 assert.equal((await worker.fetch(request('/api/session',new Uint8Array([123,34,120,34,58,34,255,34,125])),env)).status,400);
 assert.deepEqual(calls,[]);
});
