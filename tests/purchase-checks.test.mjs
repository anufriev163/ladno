import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/menu-engine.js',import.meta.url),'utf8');
const fn=new Function(source.slice(source.indexOf('function reconcilePurchaseChecks('),source.indexOf('function syncPurchaseChecks('))+'\nreturn reconcilePurchaseChecks;')();
const row=(buy,unit='г')=>({k:'rice',buy,unit});
test('legacy purchase migration and subsequent increased pack requirements',()=>{
 const first=fn([row(500)],['rice'],undefined);
 assert.deepEqual(first.checked,['rice']);assert.equal(first.amounts.rice.buy,500);
 assert.deepEqual(fn([row(1000)],first.checked,first.amounts).checked,[]);
 assert.equal(fn([row(400)],first.checked,first.amounts).amounts.rice.buy,500);
 assert.deepEqual(fn([row(500,'мл')],first.checked,first.amounts).checked,[]);
});
test('missing, removed or malformed saved purchase quantities cannot stay checked',()=>{
 assert.deepEqual(fn([row(500)],['rice'],{}).checked,[]);
 assert.deepEqual(fn([],['rice'],{rice:{buy:500,unit:'г'}}).checked,[]);
 assert.deepEqual(fn([row(500)],['rice'],{rice:{buy:'500',unit:'г'}}).checked,[]);
 assert.deepEqual(fn([row(500)],['rice'],null).checked,[]);
});

test('catalog pack changes do not undo a purchase that still covers the recipe',()=>{
 const bought={rice:{buy:500,unit:'г'}};
 assert.deepEqual(fn([{...row(1000),qty:430}],['rice'],bought).checked,['rice']);
 assert.equal(fn([{...row(1000),qty:430}],['rice'],bought).amounts.rice.buy,500);
 assert.deepEqual(fn([{...row(1000),qty:501}],['rice'],bought).checked,[]);
 assert.deepEqual(fn([{...row(1000,'мл'),qty:430}],['rice'],bought).checked,[]);
});
const profileSource=readFileSync(new URL('../src/profile-and-storage.js',import.meta.url),'utf8');
const merge=new Function(profileSource.slice(profileSource.indexOf('function mergePurchaseMarks('),profileSource.indexOf('function save(){'))+'\nreturn mergePurchaseMarks;')();
test('a passive save from another tab does not resurrect unchecked items',()=>{
 const mark={buy:500,unit:'г'};
 const base=new Map([['rice',mark],['oats',mark]]);
 const remote=new Map([['oats',mark],['banana',mark]]);
 assert.deepEqual([...merge(base,new Map(base),remote)],[...remote]);
});
test('local checkbox changes are merged with different purchases made in another tab',()=>{
 const mark={buy:500,unit:'г'},larger={buy:1000,unit:'г'};
 const base=new Map([['rice',mark],['oats',mark]]);
 const local=new Map([['rice',larger],['eggs',mark]]);
 const remote=new Map([['rice',mark],['oats',mark],['banana',mark]]);
 const result=merge(base,local,remote);
 assert.deepEqual(result,new Map([['rice',larger],['banana',mark],['eggs',mark]]));
});

test('tab conflict guard distinguishes meal settings, but not navigation or purchase marks',()=>{
 const keys=profileSource.slice(profileSource.indexOf('const protectedMealSettings='),profileSource.indexOf('// Purchases are merged separately'));
 const signature=profileSource.slice(profileSource.indexOf('function purchaseScope('),profileSource.indexOf('function menuIsCurrent('));
 const stamp=new Function(keys+signature+'\nreturn menuStamp;')();
 const menu={plan:[{id:0,day:1}],budget:4500,allergies:[],extras:[]};
 assert.equal(stamp(menu),stamp({...menu,view:'shopping',checked:['rice'],checkedAmounts:{rice:{buy:500,unit:'г'}}}));
 assert.notEqual(stamp(menu),stamp({...menu,budget:6200}));
 assert.notEqual(stamp(menu),stamp({...menu,allergies:['Молоко']}));
 assert.notEqual(stamp(menu),stamp({...menu,extras:[{id:'one'}]}));
});
