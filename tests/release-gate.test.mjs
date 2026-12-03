import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseFiles,releaseFingerprint,smokeMatchesRelease} from '../scripts/release-gate.mjs';
test('each release input changes the fingerprint; diagnostics are excluded',async()=>{
 const files=Object.fromEntries(releaseFiles.map(p=>[p,'original '+p]));
 const fingerprint=await releaseFingerprint(p=>files[p]);
 assert.match(fingerprint,/^[a-f0-9]{64}$/);
 for(const path of releaseFiles){
  assert.notEqual(await releaseFingerprint(p=>p===path?files[p]+' change':files[p]),fingerprint);
 }
 assert.equal(await releaseFingerprint(p=>files[p]),fingerprint);
 assert.ok(!releaseFiles.some(p=>p.startsWith('diagnostics/')));
});
test('weekly acceptance rejects stale, missing and unsuccessful smoke evidence',async()=>{
 const hash=await releaseFingerprint(p=>'synthetic '+p);
 const version='cloudflare-v17';
 const report={result:'passed',deployment:'deployed',version:{version},expectedVersion:version,generation:{model:'ds/deepseek-v4.1-flash',recipeValid:true,reasoningDisabled:true},releaseFingerprint:hash};
 assert.equal(smokeMatchesRelease(report,version,hash),true);
 for(const invalid of [{...report,releaseFingerprint:undefined},{...report,result:'not_tested'},{...report,deployment:'deploy_failed'},{...report,generation:{...report.generation,model:'claude-haiku-5-5'}},{...report,generation:{...report.generation,recipeValid:false}},{...report,generation:{...report.generation,reasoningDisabled:false}}]){
  assert.equal(smokeMatchesRelease(invalid,version,hash),false);
 }
 assert.equal(smokeMatchesRelease(report,version,'a'.repeat(64)),false);
 assert.equal(smokeMatchesRelease(report,'cloudflare-v16',hash),false);
 assert.equal(smokeMatchesRelease(null,version,hash),false);
});
