import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const seed={quizV2:true,profileFlowV1:true,profileComplete:true,recipeV4:true,recipeV5:true,wishesV1:true,wishesV2:true,weekFlowV2:true,view:'plan',store:'Пятёрочка',storeChoices:['Пятёрочка'],adults:1,children:0,budget:4500,days:[0,1],meals:['Завтрак'],equipment:['Плита'],diet:'Без ограничений',allergies:[],dislikes:[],style:'Разнообразие'};
const app={innerHTML:'',addEventListener(){}};
const {portableBackup}=new Function('document','localStorage','location','window',js+'\nreturn {portableBackup};')({querySelector:()=>app},{getItem:()=>JSON.stringify(seed),setItem(){}},{hostname:'anufriev163.github.io',origin:'https://anufriev163.github.io'},{scrollTo(){}});
const restore=profile=>portableBackup({schema:1,profile:{...seed,...profile}});
test('portable backup preserves settings and price, discards untrusted plan and recovery state',()=>{
 const {profile,dropped}=restore({allergies:['Молоко'],customAllergies:['неизвестный аллерген'],plan:[{day:0,meal:'Завтрак',id:0}],checked:['oats'],aiRecipes:[{verifiedSteps:true}],serverJob:{token:'secret'},weeklyResume:{token:'secret'},localPriceBook:{store:'Пятёрочка',city:'Самара',rows:{oats:{unit:'г',pack:500,cents:12345,weighted:false,updated:Date.now()-1}}},nutritionProfile:{age:30,height:175,weight:70,share:true}});
 assert.equal(dropped,true);assert.deepEqual(profile.allergies,['Молоко']);assert.deepEqual(profile.customAllergies,['неизвестный аллерген']);assert.deepEqual(profile.plan,[]);assert.deepEqual(profile.aiRecipes,[]);assert.deepEqual(profile.checked,[]);assert.equal(profile.localPriceBook.rows.oats.cents,12345);assert.equal(profile.nutritionProfile.share,false);assert.equal(Object.hasOwn(profile,'serverJob'),false);assert.equal(Object.hasOwn(profile,'weeklyResume'),false);
 assert.deepEqual(portableBackup({schema:1,profile}).profile,profile);
});
test('malformed nested and restriction values are rejected',()=>{
 for(const bad of [{allergies:['unknown']},{allergies:[{}]},{customAllergies:[null]},{children:21},{children:1,childDetails:[null]},{children:1,childDetails:[{age:'6–9 лет',portion:9}]},{nutritionProfile:{weight:'70'}},{nutritionProfile:[]},{customLikes:[{}]},{days:[9]},{meals:['unknown']},{diet:'unknown'},{healthRestriction:'unknown'},{equipment:['unknown']},{storeChoices:[{}]},{localPriceBook:{rows:[]}},{customFoods:[{id:'__proto__',name:'test'}]},{profileComplete:'true'},{pantry:[{}]},{plan:{}}])assert.throws(()=>restore(bad),/Повреждённое поле/,JSON.stringify(bad));
});
test('future and noncanonical price rows cannot become active',()=>{
 const {profile}=restore({localPriceBook:{store:'Пятёрочка',city:'Самара',rows:{oats:{unit:'г',pack:500,cents:12345,weighted:false,updated:Date.now()+100000}}}});
 assert.deepEqual(profile.localPriceBook.rows,{});
});
