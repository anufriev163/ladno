import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../src/generation.js',import.meta.url),'utf8');
const message=new Function(source.slice(source.indexOf('function jobFailureMessage'),source.indexOf('function recordJobProgress'))+';return jobFailureMessage;')();

test('first-day failure shows the reason without claiming any ready meals',()=>{
 const result=message({code:'GENERATION_FAILED',failureReason:'INGREDIENT_UNAVAILABLE',done:0,canRetry:true});
 assert.match(result,/списке разрешённых/);
 assert.match(result,/повторить попытку/);
 assert.doesNotMatch(result,/сохранены|доготовить/);
});
test('partial failure preserves validated days and names the actual constraint',()=>{
 const result=message({code:'GENERATION_FAILED',failureReason:'BUDGET',done:3,canRetry:true});
 assert.match(result,/выходят за бюджет/);
 assert.match(result,/Готовые дни сохранены/);
 assert.match(result,/доготовить оставшиеся дни/);
});
test('pilot cap does not advise a retry',()=>{
 const result=message({code:'PILOT_CALL_LIMIT',done:0,canRetry:false});
 assert.match(result,/Новый запуск закрыт/);
 assert.doesNotMatch(result,/повторить|сохранены/);
});
