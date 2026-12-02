import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const seed={quizV2:true,profileFlowV1:true,profileComplete:true,recipeV4:true,recipeV5:true,wishesV1:true,wishesV2:true,weekFlowV2:true,view:'plan',store:'Пятёрочка',storeChoices:['Пятёрочка'],adults:1,budget:4500,days:[0,1],meals:['Обед'],equipment:['Плита'],diet:'Без ограничений',allergies:[],dislikes:[],style:'Разнообразие'};
const app={innerHTML:'',addEventListener(){}};
const client=new Function('document','localStorage','location','window',js+'\nreturn {s,calcNutrition,dayNutrition,menuNutritionMarkup};')({querySelector:()=>app},{getItem:()=>JSON.stringify(seed),setItem(){}},{hostname:'anufriev163.github.io',origin:'https://anufriev163.github.io'},{scrollTo(){}});
test('nutrition uses egg count and known ingredient amounts without coercion',()=>{
 assert.deepEqual(client.calcNutrition({ingredients:{egg:2}}),[144,12.6,9.6,.8]);
 assert.deepEqual(client.calcNutrition({ingredients:{rice:100}}),[365,7,.7,80]);
 for(const ingredients of [{rice:0},{rice:-1},{rice:'80'},{rice:Infinity},{rice:NaN},{rice:121},{egg:1.5},{rice:80,unknown:1},{constructor:1},[],{}]){
  assert.equal(client.calcNutrition({ingredients}),null);
 }
});
test('daily totals require all selected meals, known recipes and matching meal types',()=>{
 client.s.days=[0,1];client.s.meals=['Обед','Ужин'];
 const list=[{type:'Обед',ingredients:{rice:100}},{type:'Ужин',ingredients:{egg:2}}];
 const valid=[{day:0,meal:'Обед',id:0},{day:0,meal:'Ужин',id:1}];
 assert.deepEqual(client.dayNutrition(valid,0,list).map(n=>Number(n.toFixed(2))),[509,19.6,10.3,80.8]);
 assert.equal(client.dayNutrition(valid.slice(0,1),0,list),null);
 assert.equal(client.dayNutrition([{...valid[0],id:1},valid[1]],0,list),null);
 assert.equal(client.dayNutrition([{...valid[0],id:'0'},valid[1]],0,list),null);
 assert.equal(client.dayNutrition([valid[0],valid[0]],0,list),null);
 assert.equal(client.dayNutrition(valid,2,list),null);
 client.s.meals=[];assert.equal(client.dayNutrition([],0,list),null);
});
test('summary does not claim whole-day dietary adequacy',()=>{
 assert.match(client.menuNutritionMarkup(),/выбранных блюд/);
 assert.match(client.menuNutritionMarkup(),/не оценивает витамины, минералы и полноценность рациона/);
});
