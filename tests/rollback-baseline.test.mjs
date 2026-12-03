import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {rollbackBaseline} from '../scripts/rollback-baseline.mjs';

const id = '182bd5e5-6e1a-4fe4-a799-aa6d9a6ab26e';
const prior = '023e105f-2a42-4f8b-a1c1-73f6a2a30c0f';
const different = 'd3ce2238-b143-489e-822b-bed4a363ad2c';
const one = {id,strategy:'percentage',versions:[{version_id:prior,percentage:100}]};
const response = (...deployments) => ({success:true,result:{deployments}});

test('rollback baseline captures only the current deployment and version IDs', () => {
 assert.deepEqual(rollbackBaseline(response({...one,author_email:'ignored@example.test'},
     {...one,versions:[{version_id:different,percentage:100}]})),{deploymentId:id,versionId:prior});
});
test('unknown, split or malformed active deployment has no safe automatic baseline', () => {
 for (const bad of [null,response(),{...response(one),success:false},
     response({...one,versions:[{version_id:prior,percentage:50},{version_id:different,percentage:50}]},one),
     response({...one,versions:[{version_id:'invalid',percentage:100}]}),
     response({...one,versions:[{version_id:prior,percentage:'100'}]}),
     response({...one,strategy:'unknown'}),response({...one,id:null})]) {
  assert.equal(rollbackBaseline(bad),null);
 }
});
test('production smoke records and re-checks baseline before moving traffic, without automatic rollback', () => {
 const yaml = readFileSync(new URL('../.github/workflows/ai-smoke.yml',import.meta.url),'utf8');
 const snapshot = yaml.indexOf('if ! baseline="$(active_baseline)"');
 const upload = yaml.indexOf('wrangler versions upload');
 const recheck = yaml.indexOf('if ! current="$(active_baseline)"');
 const switchTraffic = yaml.indexOf('wrangler versions deploy');
 assert.ok(snapshot >= 0 && snapshot < upload && upload < recheck && recheck < switchTraffic);
 assert.match(yaml,/status=rollback_baseline_unverified/);
 assert.match(yaml,/status=production_changed/);
 assert.doesNotMatch(yaml,/wrangler rollback/);
});
