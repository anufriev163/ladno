import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../src/generation.js',import.meta.url),'utf8');
const {recoverJobStatus,validJobState,requireCurrentJob}=new Function(src.slice(src.indexOf('function validJobState('),src.indexOf('async function durableRequest('))+'\nreturn {recoverJobStatus,validJobState,requireCurrentJob};')();
const running={status:'running',done:2,total:7};
const error=(status,code)=>Object.assign(Error('test'),{status,code});
test('status polling recovers from transport and gateway failures without starting a job',async()=>{
 let calls=0;const delays=[];
 const result=await recoverJobStatus(async()=>{calls++;if(calls===1)throw Error('network');if(calls===2)throw error(503,'JOB_UNAVAILABLE');return running},null,async ms=>delays.push(ms));
 assert.deepEqual(result,running);assert.equal(calls,3);assert.deepEqual(delays,[1000,2000]);
});
test('polling retries malformed responses but has a strict limit',async()=>{
 let calls=0;await assert.rejects(recoverJobStatus(async()=>{calls++;return null},null,async()=>{}),{code:'JOB_BAD_RESPONSE'});
 assert.equal(calls,3);assert.equal(validJobState({...running,done:8}),false);
 assert.equal(validJobState({status:'done',done:7,total:7}),false);
 assert.equal(validJobState({status:'done',done:7,total:7,result:{}}),true);
});
test('not found and authorization failures are not retried',async()=>{
 for(const [status,code] of [[404,'JOB_NOT_FOUND'],[403,'VERIFY_REQUIRED']]){
  let calls=0;await assert.rejects(recoverJobStatus(async()=>{calls++;throw error(status,code)},null,async()=>{}),{code});assert.equal(calls,1);
 }
});
test('cancelled polling never issues another request',async()=>{
 const controller=new AbortController();let calls=0;
 await assert.rejects(recoverJobStatus(async()=>{calls++;throw Error('network')},controller.signal,async()=>controller.abort()),/отменена/);
 assert.equal(calls,1);
 controller.abort();await assert.rejects(recoverJobStatus(async()=>{calls++},controller.signal,async()=>{}),/отменена/);assert.equal(calls,1);
});
test('changed profile or backend preserves previous recovery reference',()=>{
 const ref={base:'a',fingerprint:'b',done:3};
 assert.throws(()=>requireCurrentJob(ref,'a','c'),{code:'JOB_PROFILE_CHANGED'});
 assert.throws(()=>requireCurrentJob(ref,'c','b'),{code:'JOB_PROFILE_CHANGED'});
 assert.deepEqual(ref,{base:'a',fingerprint:'b',done:3});
 assert.doesNotThrow(()=>requireCurrentJob(ref,'a','b'));
 const c=new AbortController();c.abort();assert.throws(()=>requireCurrentJob(null,'a','b',c.signal),/отменена/);
});

test('detaching local polling aborts only the local controller, not the server job',()=>{
 let calls=0;const controller=new AbortController();
 const harness=new Function('controller','onCancel', 'let generationStatusTimer=null,generationToken=1,generationController=controller,aiBusy=true,generationTab="plan",generationError="",generationProgress="",serverJob={token:"saved"};function cancelServerJob(){onCancel()}function clearWeeklyResume(){}'+src.slice(src.indexOf('function cancelGeneration(){'),src.indexOf('function requestId(){'))+';return {detachGeneration,cancelGeneration,state:()=>({generationToken,aiBusy,serverJob})};')(controller,()=>calls++);
 harness.detachGeneration();assert.equal(controller.signal.aborted,true);assert.equal(calls,0);assert.deepEqual(harness.state(),{generationToken:2,aiBusy:false,serverJob:{token:'saved'}});
 harness.cancelGeneration();assert.equal(calls,1);
});
