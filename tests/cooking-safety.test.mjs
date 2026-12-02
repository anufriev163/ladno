import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../worker.mjs',import.meta.url),'utf8');
const {renderCookingSteps,safeDefaultSteps}=new Function(source.replaceAll('export class ','class ').replace('export default {','const worker={')+'\nreturn {renderCookingSteps,safeDefaultSteps};')();
const catalog={chicken:{name:'Курица'},tomato:{name:'Помидор'},egg:{name:'Яйцо'},flour:{name:'Мука'}};
const step=(action,...ids)=>({action,ids});
const run=(steps,ingredients={chicken:100,tomato:80})=>renderCookingSteps({steps},catalog,ingredients,['Плита']);
test('raw chicken washing and cross-contamination are rejected',()=>{
 assert.equal(run([step('wash','chicken'),step('boil','chicken'),step('serve','chicken','tomato')]),null);
 assert.equal(run([step('mix','chicken','tomato'),step('boil','chicken'),step('serve','chicken','tomato')]),null);
 assert.equal(run([step('mix','chicken','tomato'),step('boil','chicken'),step('mix','chicken','tomato')]),null);
 assert.ok(run([step('mix','chicken','tomato'),step('stew','chicken','tomato'),step('serve','chicken','tomato')]));
 assert.ok(run([step('boil','chicken'),step('mix','chicken','tomato'),step('serve','chicken','tomato')]));
});
test('raw egg contamination requires subsequent heat treatment',()=>{
 assert.equal(run([step('mix','egg','tomato'),step('boil','egg'),step('serve','egg','tomato')],{egg:1,tomato:80}),null);
 assert.ok(run([step('mix','egg','tomato'),step('fry','egg','tomato')],{egg:1,tomato:80}));
});
test('repaired flour and poultry method does not fry in water',()=>{
 const ingredients={chicken:100,flour:20,tomato:80};
 const steps=safeDefaultSteps(ingredients,['Плита']);
 assert.ok(!steps.some(s=>s.action==='fry'&&s.ids.includes('water')));
 assert.ok(run(steps,ingredients));
});
