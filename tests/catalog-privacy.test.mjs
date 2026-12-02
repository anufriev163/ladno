import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const views=readFileSync(new URL('../src/views.js',import.meta.url),'utf8');
const interaction=readFileSync(new URL('../src/interaction.js',import.meta.url),'utf8');
test('external catalog search requires a deliberate action, not typing',()=>{
 const input=interaction.slice(interaction.indexOf("app.addEventListener('input'"),interaction.indexOf("app.addEventListener('change'"));
 assert.ok(input.includes("clearTimeout(searchTimer)"));
 assert.ok(!input.includes('scheduleFoodSearch('));
 assert.match(interaction,/a==='remote-food-search'/);
 assert.match(views,/data-act="remote-food-search"/);
 assert.match(views,/Только по нажатию название продукта отправляется внешнему каталогу/);
});
