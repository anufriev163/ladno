import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../worker.mjs',import.meta.url),'utf8');
const {renderCookingSteps,safeDefaultSteps,expandedCatalog}=new Function(source.replaceAll('export class ','class ').replace('export const stagingPilotOnly','const stagingPilotOnly').replace('export default {','const worker={')+'\nreturn {renderCookingSteps,safeDefaultSteps,expandedCatalog};')();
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

test('expanded raw animal ingredients have the same protection',()=>{
 for(const name of ['Говядина','Треска','Тунец','Фарш говяжий']){
  const id=Object.keys(expandedCatalog).find(k=>expandedCatalog[k].name===name);
  assert.ok(id,name);
  const c={...catalog,[id]:{name}};
  const ingredients={[id]:100,tomato:80};
  const r=steps=>renderCookingSteps({steps},c,ingredients,['Плита']);
  assert.equal(r([step('mix',id,'tomato'),step('boil',id),step('serve',id,'tomato')]),null,name);
  assert.ok(r([step('stew',id,'tomato'),step('serve',id,'tomato')]),name);
 }
});

test('combined chopping and uncooked flour propagate contamination',()=>{
 assert.equal(run([step('chop','chicken','tomato'),step('boil','chicken'),step('serve','chicken','tomato')]),null);
 assert.equal(run([step('mix','flour','tomato'),step('boil','flour'),step('serve','flour','tomato')],{flour:20,tomato:80}),null);
 assert.ok(run([step('mix','flour','tomato'),step('stew','flour','tomato')],{flour:20,tomato:80}));
});

test('rejects frying in water and water-only steps',()=>{
 const ingredients={chicken:100,tomato:80};
 assert.equal(run([step('fry','chicken','water'),step('serve','chicken','tomato')],ingredients),null);
 assert.equal(run([step('boil','water'),step('boil','chicken'),step('serve','chicken','tomato')],ingredients),null);
 assert.equal(run([step('boil','chicken'),step('serve','chicken','tomato','water')],ingredients),null);
 assert.ok(run([step('stew','chicken','water'),step('serve','chicken','tomato')],ingredients));
 assert.ok(run([step('fry','chicken'),step('serve','chicken','tomato')],ingredients));
});

test('explicit serving must be final and include the whole dish',()=>{
 assert.equal(run([step('boil','chicken'),step('serve','chicken','tomato'),step('chop','tomato')]),null);
 assert.equal(run([step('boil','chicken'),step('chop','tomato'),step('serve','chicken')]),null);
 assert.ok(run([step('boil','chicken'),step('chop','tomato'),step('serve','chicken','tomato')]));
 assert.ok(run([step('stew','chicken','tomato')]));
});
