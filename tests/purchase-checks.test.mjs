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
