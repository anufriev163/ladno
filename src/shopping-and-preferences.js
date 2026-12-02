let catalogURL='',catalogAddress='',catalogBusy=false,catalogError='',catalogResults=[],catalogIngredient='oats';
const inCatalog=()=>false;
const PRICE_BOOK_MAX=120,PRICE_QUOTE_TTL=7*86400000;
function validLocalQuote(k,row,now=Date.now()){
 return Object.hasOwn(food,k)&&row&&typeof row==='object'&&row.unit===(food[k][4]||'г')&&Number.isInteger(row.pack)&&row.pack>=1&&row.pack<=5000&&Number.isSafeInteger(row.cents)&&row.cents>=1&&row.cents<=500000&&row.cents/100*(row.unit==='шт'?1:1000)/row.pack>=0.01&&row.cents/100*(row.unit==='шт'?1:1000)/row.pack<=100000&&typeof row.weighted==='boolean'&&(!row.weighted||row.unit!=='шт')&&Number.isFinite(row.updated)&&row.updated>0&&row.updated<=now;
}
function sanitizePriceBook(raw){
 const book=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
 const store=stores.includes(book.store)?book.store:'',city=typeof book.city==='string'?book.city.trim().slice(0,80):'';
 const rows=store&&city&&book.rows&&typeof book.rows==='object'&&!Array.isArray(book.rows)?Object.fromEntries(Object.entries(book.rows).filter(([id,row])=>validLocalQuote(id,row)).slice(0,PRICE_BOOK_MAX).map(([id,row])=>[id,{unit:row.unit,pack:row.pack,cents:row.cents,weighted:row.weighted,updated:row.updated}])):{};
 return {store,city,rows};
}
s.localPriceBook=sanitizePriceBook(s.localPriceBook);
function activePriceBook(){const b=s.localPriceBook;return b.store&&b.city&&s.storeChoices.includes(b.store)?b:null}
function localQuote(k){const b=activePriceBook(),r=b?.rows[k];return validLocalQuote(k,r)&&Date.now()-r.updated<=PRICE_QUOTE_TTL?r:null}
function localQuoteStatus(k){const r=activePriceBook()?.rows[k];return validLocalQuote(k,r)?Date.now()-r.updated<=PRICE_QUOTE_TTL?'manual':'manual-expired':''}
function priceRow(k){
 const f=food[k],q=localQuote(k),unit=f[4]||'г';
 return {name:f[0],price:q?q.cents/100*(unit==='шт'?1:1000)/q.pack:f[1],package:q?(q.weighted?1:q.pack):f[3],unit};
}
function centsForPurchase(n,row){
 if(row.price===null)return null;
 const buy=Math.ceil(n/row.package)*row.package;
 return Math.round((buy*row.price/(row.unit==='шт'?1:1000)+1e-9)*100);
}
function setLocalPriceScope(store,city){
 city=typeof city==='string'?city.trim():'';
 if(!s.storeChoices.includes(store)||!city||city.length>80)return false;
 const b=s.localPriceBook;
 if(b.store!==store||b.city!==city)s.localPriceBook={store,city,rows:{}};
 return true;
}
function setLocalQuote(id,pack,cents,weighted=false,now=Date.now()){
 const b=activePriceBook(),row={pack,cents,weighted,unit:food[id]?.[4]||'г',updated:now};
 if(!b||!validLocalQuote(id,row)||(!Object.hasOwn(b.rows,id)&&Object.keys(b.rows).length>=PRICE_BOOK_MAX))return false;
 b.rows[id]=row;return true;
}
let priceEditorOpen=false,priceEditorId='',priceEditorError='';
function priceEditorMarkup(basketRows){
 const scope=s.localPriceBook,active=activePriceBook(),ids=[...new Set([...basketRows.map(x=>x.k),...Object.keys(scope.rows)])].filter(k=>Object.hasOwn(food,k));
 if(!ids.length)return '';
 const id=ids.includes(priceEditorId)?priceEditorId:ids[0];priceEditorId=id;
 const row=scope.rows[id],unit=food[id][4]||'г',f=priceRow(id);
 const pack=row?.pack||priceMeta[id]?.pack||f.package,price=row?row.cents/100:'';
 return '<details class="info-details local-price-editor" '+(priceEditorOpen?'open':'')+'><summary>Свои цены магазина</summary><p class="small-note">Свои цены хранятся на устройстве 7 дней, затем используются справочные.</p><label>Магазин<select id="local-price-store" class="extraField">'+s.storeChoices.map(name=>'<option '+(name===(scope.store||s.store)?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label><label>Город или район<input class="extraField" id="local-price-city" maxlength="80" value="'+esc(scope.city)+'" placeholder="Например, Самара"></label><button class="secondary full" data-act="price-scope">Сохранить магазин и город</button>'+(active?'<p class="small-note">Используется: '+esc(active.store)+' · '+esc(active.city)+'</p><label>Продукт<select class="extraField" id="local-price-id">'+ids.map(k=>'<option value="'+esc(k)+'" '+(k===id?'selected':'')+'>'+esc(food[k][0])+(localQuote(k)?' · своя цена':'')+'</option>').join('')+'</select></label><label>Цена, ₽<input class="extraField" id="local-price-value" type="number" inputmode="decimal" min="0.01" max="5000" step="0.01" value="'+price+'" placeholder="Цена упаковки"></label><label>Количество в упаковке, '+esc(unit)+'<input class="extraField" id="local-price-pack" type="number" inputmode="numeric" min="1" max="5000" step="1" value="'+pack+'"></label>'+(unit!=='шт'?'<label class="price-weight"><input type="checkbox" id="local-price-weight" '+(row?.weighted?'checked':'')+'> Весовой товар (цена за указанное количество)</label>':'')+'<button class="secondary full" data-act="price-save">Сохранить цену</button>'+(row?'<button class="link" data-act="price-remove">Удалить свою цену</button>':''):'')+(priceEditorError?'<p role="alert" class="small-note">'+esc(priceEditorError)+'</p>':'')+'</details>';
}
function priceEditorAction(action){
 priceEditorOpen=true;priceEditorError='';
 if(s.plan.length&&!s.weeklySetup&&!s.editingQuiz)syncPurchaseChecks();
 const read=id=>document.querySelector('#'+id);
 if(action==='price-scope'){
  const store=read('local-price-store')?.value,city=read('local-price-city')?.value.trim();
  if(!s.storeChoices.includes(store)||!city||city.length>80){priceEditorError='Выберите магазин и укажите город или район.';render();return}
  if((s.localPriceBook.store!==store||s.localPriceBook.city!==city)&&Object.keys(s.localPriceBook.rows).length&&!confirm('При смене магазина или города прежние свои цены будут удалены. Продолжить?'))return;
  setLocalPriceScope(store,city);
 }else if(action==='price-save'){
  if(read('local-price-store')?.value!==s.localPriceBook.store||read('local-price-city')?.value.trim()!==s.localPriceBook.city){priceEditorError='Сначала сохраните магазин и город.';render();return}
  const id=read('local-price-id')?.value,pack=read('local-price-pack')?.valueAsNumber,price=read('local-price-value')?.valueAsNumber,cents=Math.round(price*100);
  if(!Number.isFinite(price)||Math.abs(price*100-cents)>1e-6||!setLocalQuote(id,pack,cents,!!read('local-price-weight')?.checked)){priceEditorError='Укажите допустимую цену от 0,01 до 5000 ₽ и целое количество от 1 до 5000. Цена за кг/л или штуку должна быть от 0,01 до 100 000 ₽.';render();return}
 }else if(action==='price-remove'){delete s.localPriceBook.rows[priceEditorId]}
 // Never silently cancel a durable job. It retains its original price fingerprint.
 clearWeeklyResume();if(s.plan.length&&!s.weeklySetup&&!s.editingQuiz)syncPurchaseChecks();save();render();
}
const selectedProduct=k=>{let p=inCatalog()?s.priceItems?.[k]:null;return p&&p.store===s.priceStoreId&&Date.now()-p.updated<6*3600000?p:null};
const allCatalogPrices=()=>inCatalog()&&basket().length>0&&basket().every(x=>x.product);
const priceLabel=()=>activePriceBook()?'свои цены и справочные оценки (не кассовая стоимость)':'ориентировочные цены по справочнику Пятёрочки и оценкам';
function safe5ka(url){try{let u=new URL(url);return u.protocol==='https:'&&(u.hostname==='5ka.ru'||u.hostname.endsWith('.5ka.ru'))?u.href:''}catch{return ''}}
async function catalogCall(name,args){
 let u=new URL(catalogURL);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Нужен HTTPS-адрес разрешённого MCP-каталога без ключей.');
 let response=await fetch(u.href,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Error('Каталог недоступен: HTTP '+response.status);
 let raw=await response.text(),rpc;try{rpc=JSON.parse(raw)}catch{for(let line of raw.split('\n'))if(line.startsWith('data:'))try{let item=JSON.parse(line.slice(5));if(item.result||item.error)rpc=item}catch{}}
 if(!rpc||rpc.error||rpc.result?.isError)throw Error('Ошибка каталога.');
 let part=rpc.result?.content?.find(x=>x.type==='text');if(!part)throw Error('Каталог не вернул данные.');
 return JSON.parse(part.text)
}
function catalogPanel(){return s.store==='Пятёрочка'?'<div class="panel"><b>Каталог Пятёрочки</b><p style="font-size:13px;margin:8px 0">'+esc(inCatalog()?Object.keys(food).filter(k=>selectedProduct(k)).length+' подтверждённых товаров · '+s.priceStoreAddress:'Каталог не подключён. Используются ориентировочные цены.')+'</p><button class="secondary" style="width:100%" data-act="catalog-open">Настроить цены магазина</button></div>':''}
function catalogScreen(){
 app.innerHTML=head()+ '<main><div class="eyebrow">Пятёрочка</div><h1>Товары магазина</h1><p>Подключите разрешённый HTTP MCP-сервер каталога. Адрес магазина отправляется на этот сервер. Подтвердите товар и размер упаковки, чтобы рассчитать стоимость.</p><div class="panel"><label><small>HTTPS URL MCP-каталога</small><input id="cat-url" value="'+esc(catalogURL)+'" placeholder="https://…/mcp" style="width:100%;padding:12px;margin:8px 0;border:1px solid var(--line);border-radius:12px"></label><label><small>Город и адрес магазина</small><input id="cat-address" value="'+esc(catalogAddress||s.priceStoreAddress||'')+'" placeholder="Город, улица, дом" style="width:100%;padding:12px;margin:8px 0;border:1px solid var(--line);border-radius:12px"></label><button class="primary" data-act="catalog-store" '+(catalogBusy?'disabled':'')+'>Найти магазин</button><p style="margin:8px 0 0">'+esc(s.priceStoreAddress||'Магазин не выбран')+'</p></div><div class="panel"><b>Выберите ингредиент</b><select id="cat-ingredient" style="width:100%;padding:12px;margin:12px 0">'+Object.entries(food).map(([k,f])=>'<option value="'+k+'" '+(k===catalogIngredient?'selected':'')+'>'+esc(f[0])+(selectedProduct(k)?' ✓':'')+'</option>').join('')+'</select><button class="primary" data-act="catalog-search" '+(catalogBusy?'disabled':'')+'>Поиск в магазине</button>'+catalogResults.map((p,i)=>'<div class="panel"><b>'+esc(p.name)+'</b><p style="margin:6px 0">'+esc(String(p.size||'')+' · '+String(p.unit||'')+' · '+money(Number(p.old_price||p.price)))+'</p><button class="secondary" data-act="catalog-select" data-val="'+i+'">Подтвердить товар</button></div>').join('')+'</div>'+(catalogError?'<div class="error">'+esc(catalogError)+'</div>':'')+(catalogBusy?'<div role="status" class="hint">Запрашиваем каталог…</div>':'')+'<div class="hint">Только цены за упаковку без неподтверждённых скидок. При генерации используются подтверждённые товары и продукты дома. Цена доставки не включена.</div><button class="primary" data-act="catalog-done">Использовать каталог</button><button class="link" data-act="catalog-estimate">Использовать ориентировочные цены</button></main>'
}
async function catalogAction(a,v){
 if(catalogBusy)return;
 if(a==='catalog-open'){s.view='catalog';catalogError='';catalogResults=[];render();return}
 if(a==='catalog-done'){if(!s.priceStoreId||!Object.values(s.priceItems||{}).some(p=>p.store===s.priceStoreId&&Date.now()-p.updated<6*3600000)){catalogError='Сначала выберите хотя бы один товар.';render();return}s.priceMode='catalog';s.view='quiz';s.step=LAST_STEP;render();return}
 if(a==='catalog-estimate'){s.priceMode='estimate';s.view='quiz';s.step=LAST_STEP;render();return}
 catalogURL=document.querySelector('#cat-url')?.value.trim()||catalogURL;catalogAddress=document.querySelector('#cat-address')?.value.trim()||catalogAddress;
 const nextIngredient=document.querySelector('#cat-ingredient')?.value||catalogIngredient;
 catalogError='';
 if(a==='catalog-select'){
  let p=catalogResults[Number(v)],k=catalogIngredient;
  if(nextIngredient!==k){catalogError='Повторите поиск для нового ингредиента.';catalogResults=[];catalogIngredient=nextIngredient;render();return}
  const price=Number(p?.old_price||(!p?.is_promo?p?.price:NaN));
  if(!p||p.is_available!==true||!p.plu||!Number.isFinite(price)||price<=0||!/^(шт\.?|штука|pcs|piece)$/i.test(String(p.unit).trim())){catalogError='Нужен товар с подтверждённой ценой за упаковку и наличием.';render();return}
  const unit=food[k][4]||'г';const pack=Number(prompt('Подтвердите размер ОДНОЙ упаковки в '+unit+': '+p.name+' '+p.size,''));
  if(!Number.isFinite(pack)||pack<=0||pack>50000||unit==='шт'&&!Number.isInteger(pack)){catalogError='Некорректный размер упаковки.';render();return}
  s.priceItems={...(s.priceItems||{}),[k]:{name:String(p.name),plu:String(p.plu),price,pack,url:safe5ka(p.url),store:s.priceStoreId,updated:Date.now()}};s.priceMode='catalog';catalogResults=[];render();return
 }
 catalogIngredient=nextIngredient;catalogBusy=true;catalogResults=[];render();
 try{
  if(a==='catalog-store'){if(!catalogAddress)throw Error('Введите адрес магазина.');let data=await catalogCall('find_store',{address:catalogAddress});if(!data.store?.store_id||!data.store.address)throw Error('Магазин не найден.');let id=String(data.store.store_id);if(id!==s.priceStoreId)s.priceItems={};s.priceStoreId=id;s.priceStoreAddress=String(data.store.address)}
  if(a==='catalog-search'){if(!s.priceStoreId)throw Error('Сначала найдите магазин.');let data=await catalogCall('search_products',{store_id:s.priceStoreId,query:food[catalogIngredient][0],sort:'popularity',limit:20});catalogResults=(data.products||[]).filter(p=>p.is_available===true&&p.plu&&p.name&&Number(p.old_price||(!p.is_promo?p.price:0))>0);if(!catalogResults.length)throw Error('Подтверждённые товары не найдены.')}
 }catch(e){catalogError=e.message||'Каталог недоступен.'}finally{catalogBusy=false;render()}
}
const shopLinks={'Пятёрочка':'https://5ka.ru/','Магнит':'https://magnit.ru/','Чижик':'https://chizhik.club/','Дикси':'https://dixy.ru/','Перекрёсток':'https://www.perekrestok.ru/','Лента':'https://lenta.com/','Ашан':'https://www.auchan.ru/','ВкусВилл':'https://vkusvill.ru/','Светофор':'https://svetofor.market/','Верный':'https://www.verno-info.ru/','Монетка':'https://www.monetka.ru/'};
function orderPanel(){const links=s.storeChoices.filter(n=>shopLinks[n]);if(!links.length)return '';return '<section class="order-area"><h2>купить продукты</h2><div class="store-grid">'+links.map(n=>'<a class="primary store-link" href="'+shopLinks[n]+'">'+esc(n)+'</a>').join('')+'</div><p class="small-note">добавьте товары в корзину магазина вручную</p></section>'}
let extraEdit='',extraError='',extraBack=s.extrasReturn||'quiz';
const extraItems=()=>s.extras.filter(x=>x.enabled!==false);
function extrasCost(){return basket([]).reduce((a,b)=>a+(b.price??0),0)}
function missingPrices(p=s.plan){return basket(p).filter(b=>b.price===null).length}
function priceTotal(p=s.plan){return (missingPrices(p)?'От ':'')+money(total(p))}
let extraForm=false;
let showBaseProducts=false;
function baseProductsPanel(){return '<section class="base-products"><button class="secondary full" data-act="extras-base-show" aria-expanded="'+showBaseProducts+'">'+(showBaseProducts?'скрыть базовые продукты':'базовые продукты · '+baseFoodIds.size)+'</button>'+(showBaseProducts?'<p class="small-note">выключите то, что не нужно использовать в новых меню.</p>'+[...baseFoodIds].map(k=>'<div class="extra-row"><div class="extra-copy"><b>'+esc(food[k][0])+'</b></div><button class="toggle" role="switch" aria-label="Использовать '+esc(food[k][0])+'" aria-checked="'+!productExcluded(k)+'" data-act="extras-base-toggle" data-val="'+k+'"><span></span></button></div>').join(''):'')+'</section>'}
function extrasScreen(){
 const x=s.extras.find(x=>x.id===extraEdit)||{name:''};
 const rows=s.extras.map(e=>{
 return '<div class="extra-row"><div class="extra-copy"><b>'+esc(e.name)+'</b></div><button type="button" class="edit-circle" data-act="extras-edit" data-val="'+e.id+'" aria-label="Изменить '+esc(e.name)+'"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5 4 4M4 20l4-1 12-12-4-4L4 15z"/></svg></button><button class="toggle" role="switch" aria-checked="'+(e.enabled!==false)+'" aria-label="Включить '+esc(e.name)+' в меню" data-act="extras-toggle" data-val="'+e.id+'"><span></span></button></div>'}).join('');
 const form=extraForm?'<div class="sheet-backdrop" data-act="extras-dismiss"><section class="extra-form edit-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><div class="sheet-header"><h2 id="sheet-title" tabindex="-1">'+(extraEdit?'изменить продукт':'новый продукт')+'</h2><button class="sheet-close" data-act="extras-cancel" aria-label="Закрыть окно">×</button></div><label>название<input class="extraField" id="extra-name" maxlength="100" placeholder="например, печенье" value="'+esc(x.name)+'"></label><p id="extra-inline-error" class="inline-error" role="alert" hidden></p><button class="primary" data-act="extras-save">сохранить</button>'+(extraEdit?'<button class="secondary danger-link" data-act="extras-delete" data-val="'+extraEdit+'">удалить продукт</button>':'')+(extraError?'<p class="error">'+esc(extraError)+'</p>':'')+'</section></div>':'<button class="primary" data-act="extras-new">+ добавить продукт</button>';
 app.innerHTML=head(extraBack==='quiz')+'<main class="'+(extraBack==='quiz'?'':'tab-content')+'"><h1>мои продукты</h1>'+ '<p>добавляйте любые продукты, которые хотите видеть в меню. выключайте или удаляйте ненужные.</p>'+(rows?'<section class="extra-list">'+rows+'</section>':'')+form+baseProductsPanel()+(extraBack==='quiz'?'<button class="secondary" style="width:100%;margin-top:12px" data-act="extras-done">готово</button>':'')+'</main>'+(extraBack==='quiz'?'':navigation())
}
function extrasAction(a,v){
 extraError='';
 if(a==='extras-open'){extraBack=s.view;s.extrasReturn=extraBack;s.view='extras';extraEdit='';extraForm=false;render();return}
 if(a==='extras-base-show'){showBaseProducts=!showBaseProducts;render();return}if(a==='extras-base-toggle'){if(!baseFoodIds.has(v))return;const off=productExcluded(v);s.excludedFoods=off?s.excludedFoods.filter(k=>k!==v):[...new Set([...s.excludedFoods,v])];for(const e of s.extras)if(wishKey(e.name)===v)e.enabled=off;render();return}if(a==='extras-new'){openExtraSheet();return}
 if(a==='extras-done'){s.view=extraBack==='extras'?'quiz':extraBack;extraEdit='';extraForm=false;render();return}
 if(a==='extras-edit'){if(s.extras.some(x=>x.id===v))openExtraSheet(v);return}
 if(a==='extras-cancel'){closeExtraSheet();return}
 if(a==='extras-toggle'){const x=s.extras.find(e=>e.id===v);if(x){x.enabled=x.enabled===false;if(x.enabled){const k=wishKey(x.name);s.excludedFoods=s.excludedFoods.filter(y=>y!==k)}}s.checked=s.checked.filter(k=>k!==v);render();return}
 if(a==='extras-delete'){if(!confirm('удалить пожелание?'))return;const old=s.extras.find(e=>e.id===v),key=old&&wishKey(old.name);if(old&&customId(key)){s.customLikes=s.customLikes.filter(n=>norm(n)!==norm(old.name));s.likes=s.likes.filter(k=>k!==key);s.pantry=s.pantry.filter(k=>k!==key)}s.extras=s.extras.filter(e=>e.id!==v);if(s.priceItems)delete s.priceItems[v];s.checked=s.checked.filter(k=>k!==v);s.pantry=s.pantry.filter(k=>k!==v);s.dislikes=s.dislikes.filter(k=>k!==v);syncExtras();closeExtraSheet();return}
 if(a==='extras-save'){
  const name=document.querySelector('#extra-name').value.trim();
  if(!name||name.length>100||!norm(name)){inlineError('extra-inline-error','Укажите название продукта.');return}
  if(s.extras.some(e=>e.id!==extraEdit&&norm(e.name)===norm(name))){inlineError('extra-inline-error','Такой продукт уже есть.');return}
  const old=s.extras.find(e=>e.id===extraEdit),id=old?.id||'extra_'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  if(!old&&s.extras.length>=40){inlineError('extra-inline-error','Можно сохранить до 40 пожеланий.');return}
  const item={id,name,enabled:old?.enabled!==false};if(old&&norm(old.name)!==norm(name)){const k=wishKey(old.name);if(customId(k)){s.customLikes=s.customLikes.filter(n=>norm(n)!==norm(old.name));s.likes=s.likes.filter(y=>y!==k)}}
  s.extras=old?s.extras.map(e=>e.id===id?item:e):[...s.extras,item];s.checked=s.checked.filter(k=>k!==id);syncExtras();closeExtraSheet();return
 }
}

