import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const w=readFileSync(new URL('../worker.mjs',import.meta.url),'utf8');
const {purchaseCents,validInput,validateGenerated,ids,expandedCatalog}=new Function(w.slice(0,w.indexOf('const ORIGIN='))+'\nreturn {purchaseCents,validInput,validateGenerated,ids,expandedCatalog};')();
const js=readFileSync(new URL('../index.html',import.meta.url),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const seed={quizV2:true,profileFlowV1:true,profileComplete:true,recipeV4:true,recipeV5:true,wishesV1:true,wishesV2:true,weekFlowV2:true,view:'plan',source:'local',store:'Пятёрочка',storeChoices:['Пятёрочка','Магнит'],adults:1,children:0,budget:4500,days:[0,1],meals:['Завтрак'],equipment:['Плита'],diet:'Без ограничений',allergies:[],dislikes:[],plan:[{day:0,meal:'Завтрак',id:0},{day:1,meal:'Завтрак',id:1}],checked:[]};
const capability={mode:'generate',foodIds:new Set([...ids,...Object.keys(expandedCatalog)]),customProducts:true,recipeSteps:true,zeroBudget:true,weeklyPackageBudget:true};
function client(extra={}){
 const app={innerHTML:'',addEventListener(){}};
 return new Function('document','localStorage','location','window','capability',js+'\nreturn {s,setLocalPriceScope,setLocalQuote,localQuote,localQuoteStatus,priceRow,priceStatus,centsForPurchase,basket,basketSummary,total,qty,applyPriceRows,priceMeta,payload:()=>buildAIRequest("",100000,capability)};')({querySelector:()=>app},{getItem:()=>JSON.stringify({...seed,...extra}),setItem(){}},{hostname:'anufriev163.github.io',origin:'https://anufriev163.github.io'},{scrollTo(){}},capability);
}
test('local price is applied to whole packages and used by generation; city stays local',()=>{
 const c=client();assert.equal(c.setLocalPriceScope('Пятёрочка','Самара'),true);
 assert.equal(c.setLocalQuote('oats',500,12345),true);
 assert.equal(c.basket().find(x=>x.k==='oats').price,123.45);
 assert.equal(c.basket().find(x=>x.k==='oats').buy,500);
 assert.equal(c.priceStatus('oats'),'manual');
 const data=c.payload();assert.ok(validInput(data));
 assert.equal(purchaseCents(140,data.catalog.oats),12345);
 assert.ok(!JSON.stringify(data).includes('Самара'));assert.ok(!JSON.stringify(data).includes('localPriceBook'));
 assert.equal(c.total(),c.basket().reduce((a,b)=>a+(b.cents??0),0)/100);
});
test('quote scope, expiry and malformed local state',()=>{
 const c=client();assert.equal(c.setLocalPriceScope('Лента','Самара'),false);
 assert.equal(c.setLocalPriceScope('Пятёрочка','Самара'),true);
 assert.equal(c.setLocalQuote('oats',500,12345),true);
 assert.equal(c.setLocalQuote('oats',0,12345),false);
 assert.equal(c.setLocalQuote('oats',500,1.5),false);
 assert.equal(c.setLocalQuote('oats',1,500000),false);
 assert.equal(c.setLocalQuote('egg',10,5000,true),false);
 assert.equal(c.setLocalQuote('oats',500,12345,false,Date.now()+10000),false);
 assert.equal(c.setLocalQuote('oats',500,12345,false,Date.now()-8*86400000),true);
 assert.equal(c.localQuote('oats'),null);assert.equal(c.localQuoteStatus('oats'),'manual-expired');
 assert.notEqual(c.priceStatus('oats'),'manual');
 c.setLocalQuote('oats',500,12345);c.s.storeChoices=['Магнит'];assert.equal(c.localQuote('oats'),null);
 c.setLocalPriceScope('Магнит','Москва');assert.equal(Object.keys(c.s.localPriceBook.rows).length,0);
 const bad=client({localPriceBook:{store:'Пятёрочка',city:'Самара',rows:{oats:{pack:0,cents:100,weighted:false,unit:'г',updated:Date.now()}}}});
 assert.equal(Object.keys(bad.s.localPriceBook.rows).length,0);
});
test('client and worker agree on cents for packages, piece goods and weighed goods',()=>{
 const c=client();c.setLocalPriceScope('Пятёрочка','Самара');
 for(const [id,pack,cents,weighted] of [['oats',500,12345,false],['egg',10,11999,false],['apple',1000,8999,true],['milk',900,7499,false]]){
  assert.ok(c.setLocalQuote(id,pack,cents,weighted));
  const row=c.priceRow(id);
  for(const qty of [0,.5,1,1.25,99,140,350.75,500,500.01,1000,1001,5000]){
   assert.equal(c.centsForPurchase(qty,row),purchaseCents(qty,row));
  }
 }
 assert.equal(purchaseCents(333,c.priceRow('apple')),2997);
 assert.equal(purchaseCents(10.01,c.priceRow('egg')),23998);
 assert.equal(purchaseCents(1,{price:null,package:1,unit:'г'}),null);
});
test('catalog freshness uses observed date and rejects invalid calendar dates',()=>{
 const c=client();const old=c.priceMeta.oats;
 const row={...old,price:old.price+1,observed:'2020-02-31',checked:new Date().toISOString().slice(0,10)};
 assert.equal(c.applyPriceRows({oats:row}),0);
 assert.equal(c.applyPriceRows({oats:{...row,observed:'2020-01-01'}}),0);
 assert.equal(c.priceMeta.oats.price,old.price);
});
test('server rejects a one-kopeck budget overrun',()=>{
 const c=client();c.setLocalPriceScope('Пятёрочка','Самара');c.setLocalQuote('oats',500,12345);
 const data=c.payload();data.profile.days=[0];data.profile.budget=123.44;
 const recipe={name:'Овсянка',type:'Завтрак',time:10,ingredients:{oats:70},steps:[{action:'boil',ids:['oats','water']}]};
 const result={recipes:[recipe],plan:[{day:0,meal:'Завтрак',id:0}]};
 assert.equal(validateGenerated(result,data),null);data.profile.budget=123.45;assert.ok(validateGenerated(result,data));
});

test('shopping summary uses a single basket snapshot and exact kopecks',()=>{
 const c=client();
 assert.deepEqual(c.basketSummary([]),{cost:0,unpriced:0});
 assert.deepEqual(c.basketSummary([{cents:10001,price:100.01},{cents:2,price:.02},{cents:null,price:null}]),{cost:100.03,unpriced:1});
 c.setLocalPriceScope('Пятёрочка','Самара');c.setLocalQuote('oats',500,12345);
 assert.equal(c.basketSummary(c.basket()).cost,c.total());
});

test('shopping quantities preserve the grams and milliliters charged for a package',()=>{
 const c=client();c.setLocalPriceScope('Пятёрочка','Самара');
 assert.ok(c.setLocalQuote('oats',1001,12345));
 const oats=c.basket().find(x=>x.k==='oats');
 assert.equal(oats.buy,1001);
 assert.equal(oats.cents,12345);
 assert.equal(c.qty(oats.buy,oats.unit),'1,001 кг');
 assert.equal(c.qty(1004,'мл'),'1,004 л');
 assert.equal(c.qty(1000,'г'),'1 кг');
 assert.equal(c.qty(999,'г'),'999 г');
 assert.equal(c.qty(12,'шт'),'12 шт');
});
