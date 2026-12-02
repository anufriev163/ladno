import test from 'node:test';
import assert from 'node:assert/strict';
import {MenuQuota} from '../worker.mjs';
function harness(env){
 const db=new Map();let tail=Promise.resolve();
 const storage={transaction(fn){const run=tail.then(()=>fn({get:async k=>structuredClone(db.get(k)),put:async(k,v)=>db.set(k,structuredClone(v))}));tail=run.catch(()=>{});return run}};
 const q=new MenuQuota({storage},env);
 const call=(path,id,ip)=>q.fetch(new Request('https://quota.internal/'+path,{method:'POST',body:JSON.stringify({id,ip})}));
 return {db,call};
}
test('100 simultaneous reserves cannot exceed four active leases',async()=>{
 const {db,call}=harness({DAILY_AI_LIMIT:'50',MAX_ACTIVE_AI:'4'});
 const responses=await Promise.all(Array.from({length:100},(_,i)=>call('reserve','request_'+i,'ip_'+i)));
 assert.equal(responses.filter(r=>r.status===200).length,4);
 assert.equal(responses.filter(r=>r.status===429).length,96);
 assert.equal(db.get('state').used,4);assert.equal(Object.keys(db.get('state').active).length,4);
});
test('UTC rollover preserves active leases, deduplication and rolling IP rate limit',async t=>{
 let now=Date.parse('2026-12-02T23:59:40Z');t.mock.method(Date,'now',()=>now);
 const {db,call}=harness({DAILY_AI_LIMIT:'50',MAX_ACTIVE_AI:'1'});
 for(let i=0;i<9;i++){assert.equal((await call('reserve','old_'+i,'a')).status,200);await call('release','old_'+i,'a')}
 assert.equal((await call('reserve','old_9','a')).status,200);
 now+=30000;
 assert.equal((await call('reserve','old_9','a')).status,409);
 assert.equal((await (await call('reserve','fresh','b')).json()).code,'BUSY');
 await call('release','old_9','a');
 assert.equal((await (await call('reserve','fresh_a','a')).json()).code,'RATE_LIMIT');
 assert.equal((await call('reserve','fresh_b','b')).status,200);
 assert.equal(db.get('state').used,1);
});
test('expired active leases are reclaimed but not refunded',async t=>{
 let now=Date.parse('2026-12-02T12:00:00Z');t.mock.method(Date,'now',()=>now);
 const {db,call}=harness({DAILY_AI_LIMIT:'2',MAX_ACTIVE_AI:'1'});
 assert.equal((await call('reserve','old','a')).status,200);
 now+=120001;assert.equal((await call('reserve','fresh','b')).status,200);
 await call('release','fresh','b');
 assert.equal((await (await call('reserve','third','c')).json()).code,'DAILY_LIMIT');
 assert.equal(db.get('state').used,2);
});
