import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../src/staging-demo.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const {days,meals,week,products,dishes,shoppingRows}=new Function(script.split('// Demo UI below')[0]+';return {days,meals,week,products,dishes,shoppingRows}')();

test('the offline example has 21 meals and derives grocery quantities from every recipe',()=>{
 assert.equal(days.length,7);assert.equal(meals.length,3);assert.equal(week.length,7);
 const counts={};
 for(const day of week){
  assert.equal(day.length,3);
  for(const id of day){
   const [name,ingredients,steps]=dishes[id];assert.ok(name&&steps);
   for(const [key,qty] of Object.entries(ingredients)){
    assert.ok(Object.hasOwn(products,key)&&Number.isSafeInteger(qty)&&qty>0);
    counts[key]=(counts[key]||0)+qty;
   }
  }
 }
 const list=shoppingRows();assert.equal(list.length,Object.keys(counts).length);
 for(const row of list){
  assert.equal(row.amount,counts[row.id]);
  assert.ok(row.packs*row.pack>=row.amount);
  assert.ok((row.packs-1)*row.pack<row.amount);
  assert.equal(row.packs*products[row.id][2],row.cost);
 }
 assert.equal(list.find(x=>x.id==='oats').amount,350);
});
test('demo has no network code, profile storage or remote assets',()=>{
 assert.match(html,/без анкеты и ИИ/);
 assert.doesNotMatch(html,/<(?:script|link|img)[^>]+(?:src|href)=|\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|ladno-v1/i);
 assert.match(html,/ladno-staging-demo-checks-v1/);
});
