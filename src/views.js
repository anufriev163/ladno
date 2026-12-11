function head(back=true){return `<header>${back?'<button class="back" data-act="back" aria-label="Назад">← Назад</button>':'<span></span>'}<div class="brand">налегке</div><small>${s.view==='quiz'&&s.step&&!(s.weeklySetup&&s.step===3)?`${quizIndex()} из ${quizSteps().length}`:''}</small></header>`}
function footer(label,disabled=false){
 const schedule=s.weeklySetup&&s.step===3,lock=disabled?'disabled':'';
 const actions=schedule?`<button class="primary" data-act="week-submit" ${lock}>${label}</button><button class="secondary week-tastes" data-act="next" ${lock}>Настроить вкусы</button>`:`<button class="primary" data-act="next" ${lock}>${label}</button>`;
 return `<div class="footer${schedule?' week-choices':''}">${disabled?'<p class="footer-help">'+(s.step===2?'Укажите количество людей и данные детей':'Выберите хотя бы один вариант')+'</p>':''}${actions}</div>`;
}
const choice=(key,val,label,icon='',selected=false,desc='')=>{const multi=Array.isArray(s[key]);return `<button class="choice ${multi?'multiple':'single'} ${selected?'on':''}" data-act="pick" data-key="${key}" data-val="${esc(val)}" ${multi?`aria-pressed="${selected}"`:`role="radio" aria-checked="${selected}" tabindex="${selected?0:-1}"`}><span class="option-text">${esc(label)}${desc?`<small>${esc(desc)}</small>`:''}</span></button>`};
const chip=(key,val,label,on)=>`<button class="chip ${on?'on':''}" data-act="pick" data-key="${key}" data-val="${esc(val)}" aria-pressed="${on}">${esc(label)}</button>`;
function options(key,vals,wide=false){if(!Array.isArray(s[key])&&!vals.some(v=>(Array.isArray(v)?v[0]:v)===s[key]))s[key]=Array.isArray(vals[0])?vals[0][0]:vals[0];return `<div class="wide" role="${Array.isArray(s[key])?'group':'radiogroup'}" aria-label="${({diet:'тип питания',style:'предпочтения приготовления',goal:'цель питания',equipment:'кухонная техника',healthRestriction:'особые требования к питанию',meals:'приёмы пищи'})[key]||'варианты'}">${vals.map(v=>{let [label,icon,desc]=Array.isArray(v)?v:[v];return choice(key,label,label,icon,Array.isArray(s[key])?s[key].includes(label):s[key]===label,desc)}).join('')}</div>`}
const plural=new Intl.PluralRules('ru');
const peopleCount=n=>n+' '+(plural.select(n)==='few'?'человека':'человек');
const diners=()=>s.adults+s.childDetails.filter(child=>child.portion>0).length;
const excludesInfants=()=>s.childDetails.some(child=>child.portion===0);
const infantNote=()=>excludesInfants()?'<small>Питание детей до 2 лет не включено.</small>':'';

const dayCount=n=>n+' '+({one:'день',few:'дня',many:'дней',other:'дня'}[plural.select(n)]);
const title=(t,d)=>`<div class="question-heading"><h1>${t}</h1>${d?`<p>${d}</p>`:''}</div>`;
function weeklySubmitError(){return (generationError?'<p class="notice week-submit-error" role="alert" tabindex="-1">'+esc(generationError)+'</p>':'')+(generationError&&unverifiedAllergens().length?'<button class="secondary" data-act="review-allergens">Проверить аллергены</button>':'')+(generationError&&s.plan.length&&(s.weeklyBackup||!auditPlan(s.plan))?'<button class="secondary week-keep-menu" data-act="old-menu">Вернуться к меню</button>':'')}
function quiz(){let content='',disabled=false,label='Продолжить';switch(s.step){
case 0:content=`<div class="welcome"><div class="welcome-copy"><h1>питание налегке</h1><p>Меню и список покупок под ваш бюджет.</p></div><div class="welcome-visual"><svg class="welcome-art" viewBox="0 0 340 320" role="img" aria-label="Тарелка со свежими овощами и зеленью" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="plate-rim" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#eeede8"/></linearGradient><linearGradient id="leaf-ink" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#a6bb81"/><stop offset="1" stop-color="#53754c"/></linearGradient><linearGradient id="tomato-ink" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ef936a"/><stop offset="1" stop-color="#d75d46"/></linearGradient><g id="salad-leaf"><path d="M0 42C-32 29-37 4-23-17C-13-27-4-26 0-38C13-22 34-14 30 9C27 28 13 39 0 42Z" fill="url(#leaf-ink)" stroke="#446346" stroke-width="1.2"/><path d="M0 37C-3 16-1-3 0-28M0 15L-17 0M0 2L15-12M0 28L17 15" fill="none" stroke="#e0e7bd" stroke-width="1.5" stroke-linecap="round"/></g><g id="tomato-slice"><circle r="23" fill="url(#tomato-ink)" stroke="#ba4e3c" stroke-width="1.2"/><circle r="17.8" fill="none" stroke="#f9b59b" stroke-width="1.5"/><path d="M0-13C-15-16-17-1-6 5L0 1L6 5C17-1 15-16 0-13ZM-13 9Q0 4 13 9Q8 18 0 17Q-8 18-13 9Z" fill="#f5b08a" opacity=".86"/><g fill="#fff1ce"><ellipse cx="-9" cy="-5" rx="1.6" ry="3" transform="rotate(-24 -9 -5)"/><ellipse cx="9" cy="-5" rx="1.6" ry="3" transform="rotate(24 9 -5)"/><ellipse cx="0" cy="11" rx="1.5" ry="2.7"/></g></g><g id="cucumber-slice"><circle r="21" fill="#7b9f60" stroke="#567c4b" stroke-width="1.4"/><circle r="17" fill="#dbe7b1"/><circle r="12" fill="#e9edc9"/><g fill="#c0cc8a"><ellipse cx="0" cy="-7" rx="2" ry="4"/><ellipse cx="0" cy="7" rx="2" ry="4"/><ellipse cx="-7" cy="0" rx="4" ry="2"/><ellipse cx="7" cy="0" rx="4" ry="2"/></g></g></defs>
<!-- Tableware -->
<circle cx="170" cy="160" r="128" fill="#f6f5ef"/>
<circle cx="170" cy="156" r="122" fill="url(#plate-rim)" stroke="#e2e1d8" stroke-width="1.2"/>
<circle cx="170" cy="156" r="103" fill="#fff" stroke="#e9e8df" stroke-width="1.3"/>
<circle cx="170" cy="156" r="97" fill="#fafaf6"/>
<!-- Fresh vegetables -->
<g transform="translate(117 118) rotate(-58)"><use href="#salad-leaf"/></g>
<g transform="translate(171 101) rotate(12)"><use href="#salad-leaf"/></g>
<g transform="translate(221 133) rotate(63)"><use href="#salad-leaf"/></g>
<g transform="translate(216 191) rotate(125)"><use href="#salad-leaf"/></g>
<g transform="translate(154 218) rotate(180)"><use href="#salad-leaf"/></g>
<g transform="translate(107 184) rotate(-115)"><use href="#salad-leaf"/></g>
<g transform="translate(130 154) rotate(18)"><use href="#cucumber-slice"/></g>
<g transform="translate(201 160) rotate(-22)"><use href="#cucumber-slice"/></g>
<g transform="translate(172 204) rotate(32)"><use href="#cucumber-slice"/></g>
<g transform="translate(185 119) rotate(20)"><use href="#tomato-slice"/></g>
<g transform="translate(119 195) rotate(-35)"><use href="#tomato-slice"/></g>
<g transform="translate(224 184) rotate(40)"><use href="#tomato-slice"/></g>
<!-- Avocado fan -->
<g transform="translate(167 161) rotate(-26)">
<path d="M-34-21C-62-4-43 34-7 37C20 39 46 22 45-2C43-18 18-33 5-26C-8-20-14 4-4 12C-1 14 6 13 9 9C10 5 6 3 1 5" fill="#c5d49a" stroke="#729653" stroke-width="4" stroke-linejoin="round"/>
<path d="M-34-13Q-49 13-20 28M-26-19Q-35 7-11 25M-17-21Q-25 2-3 24" stroke="#edf0ca" stroke-width="4.4" fill="none" stroke-linecap="round"/>
</g>
<g fill="#e5d2a1" stroke="#c5a976" stroke-width=".7"><rect x="146" y="120" width="12" height="13" rx="2" transform="rotate(20 152 126)"/><rect x="191" y="185" width="13" height="12" rx="2" transform="rotate(-17 197 191)"/><rect x="112" y="162" width="10" height="11" rx="2" transform="rotate(30 117 167)"/><rect x="205" y="102" width="12" height="11" rx="2" transform="rotate(18 211 108)"/><rect x="151" y="231" width="10" height="10" rx="2" transform="rotate(-12 156 236)"/></g>
<!-- Small fresh accents -->
<g fill="#375b40"><path d="M152 85q-13-15-26-8q5 15 26 8Z"/><path d="M243 160q17-12 20 4q-11 12-20-4Z"/><path d="M138 223q-18 0-20-13q17-5 20 13Z"/></g>
<g fill="#b17c47"><circle cx="161" cy="126" r="2.3"/><circle cx="213" cy="145" r="2"/><circle cx="145" cy="189" r="2"/><circle cx="179" cy="235" r="2.3"/><circle cx="104" cy="144" r="2.2"/></g>
<!-- Airy surrounding details -->
<g transform="translate(31 56) rotate(-24)"><path d="M0 31C-12 20-12 4 0-12C12 2 13 20 0 31Z" fill="#a4ba86" stroke="#658354" stroke-width="1.1"/><path d="M0 36V-5" stroke="#658354" stroke-width="1.2" stroke-linecap="round"/></g>
<g transform="translate(298 245) rotate(28)"><path d="M0 0C-7-13-25-10-25 3C-25 16-11 25 0 28C11 25 25 16 25 3C25-10 7-13 0 0Z" fill="#e77e5e" stroke="#c25b44" stroke-width="1.2"/><path d="M0 0Q-7-12-16-9L-4-4L0-14L5-5L15-9L3 1Z" fill="#557c4a"/></g>
<path d="M302 65l0 17m-8.5-8.5h17M31 243v13m-6.5-6.5h13" stroke="#b5b6a6" stroke-width="1.6" stroke-linecap="round"/>
<circle cx="282" cy="45" r="2.2" fill="#d7c1a0"/><circle cx="53" cy="273" r="2.8" fill="#d7c1a0"/>
</svg></div>${s.plan.length?'<button class="secondary" style="width:100%;margin-top:18px" data-act="view" data-val="shopping">Моя корзина</button>':''}</div>`;label='Собрать меню';break;
case 4:content=title('Расскажите о себе','')+bioFields();break;
case 7:content=title('есть ли особые требования к питанию?','если нужна лечебная диета, обычный планировщик не заменит рекомендации врача.')+options('healthRestriction',['Нет','Есть рекомендации врача','Не уверен']);break;
case 1:content=title('Где покупаете продукты?','')+`<div class="wide store-choices">${stores.map(v=>choice('storeChoices',v,v,'',hasStore(v))).join('')}</div>`+(s.editingQuiz?'':`<details class="info-details setup-options" ${document.querySelector('.setup-options')?.open?'open':''}><summary>Питание и техника</summary><h2>Тип питания</h2>`+options('diet',['Без ограничений','Вегетарианское','Веганское','Без мяса','Сбалансированное'])+'<h2>Техника</h2>'+options('equipment',['Плита','Духовка','Микроволновка','Блендер','Мультиварка','Аэрогриль'])+'</details>');disabled=!s.storeChoices.length;label='Сохранить профиль';break;
case 2:content=title('На сколько человек готовим?','')+['adults','children'].map((k,i)=>`<div class="panel row"><div><b>${i?'Дети':'Взрослые'}</b><br><small>${i?'До 18 лет':'18 лет и старше'}</small></div><div class="counter"><button data-act="count" data-key="${k}" data-val="-1" aria-label="Уменьшить количество ${i?'детей':'взрослых'}">−</button><b>${s[k]}</b><button data-act="count" data-key="${k}" data-val="1" aria-label="Увеличить количество ${i?'детей':'взрослых'}">+</button></div></div>`).join('')+childFields();disabled=!portions()||!childReady();break;
case 3:content=title('На какие дни готовим?','')+`<div class="days">${days.map((v,i)=>chip('days',i,v,s.days.includes(i))).join('')}</div><details class="info-details setup-options meal-options" ${document.querySelector('.meal-options')?.open||!s.meals.length?'open':''}><summary>Приёмы пищи <span class="meal-selection">${s.meals.length?esc(s.meals.map(m=>m.toLowerCase()).join(', ')):'не выбраны'}</span></summary>`+options('meals',['Завтрак','Обед','Ужин','Перекусы'])+'</details>'+(s.weeklySetup?budgetControl(true)+infantNote()+weeklySubmitError():'');label=generationError?'Попробовать снова':'Составить меню';disabled=!s.days.length||!s.meals.length;break;
case 5:content=title('Какая техника есть дома?','')+options('equipment',['Плита','Духовка','Микроволновка','Блендер','Мультиварка','Аэрогриль'])+'<h2>Предпочтения</h2>'+options('style',[['Разнообразие','','Меньше повторений'],['Быстро и просто','','Меньше времени на готовку']]);break;
case 6:content=title('Как предпочитаете питаться?','')+options('diet',['Без ограничений','Вегетарианское','Веганское','Без мяса',...(s.children?[]:['Низкоуглеводное','Высокобелковое','Высокоуглеводное']),'Сбалансированное']);break;
case 8:content=title('Какая у вас цель питания?',s.children?'Для детей — семейное меню.':'')+options('goal',s.children?['Обычное питание']:[['Обычное питание','','На каждый день'],['Поддержание веса',''],['Набор мышечной массы','','Больше энергии и белка'],['Спортивное питание','','Энергия для тренировок'],['Снижение веса','','Для взрослых'],['Восстановление после тренировок','']],true);break;
case 9:{const firstRun=!s.weeklySetup&&!s.editingQuiz;const draft=document.querySelector('#custom-allergy')?.value??'';content=title(firstRun?'Что учесть в меню?':'Есть ли аллергия на продукты?','')+(firstRun?'<h2>Аллергия</h2>':'')+'<p class="small-note">Проверяйте состав и следы аллергенов на упаковке.</p>'+`<div class="chips allergy-grid">${chip('allergies','none','Нет аллергий',!s.allergies.length&&!s.customAllergies.length)}${Object.keys(allergens).map(v=>chip('allergies',v,v,s.allergies.includes(v))).join('')}</div><h2>Другой аллерген</h2><div class="row inline-add"><input id="custom-allergy" class="extraField" type="text" autocomplete="off" spellcheck="false" maxlength="70" aria-label="Название аллергена" placeholder="Например, клубника" value="${esc(draft)}" style="margin:0"><button class="secondary" data-act="allergy-add">Добавить</button></div><p id="allergy-draft-error" class="inline-error" role="alert" hidden></p><div class="chips" style="margin-top:12px">${s.customAllergies.map((x,i)=>'<button class="chip on" data-act="allergy-remove" data-val="'+i+'" aria-label="Удалить '+esc(x)+'">'+esc(x)+' ×</button>').join('')}</div>`+(firstRun?'<section class="setup-medical"><h2>Нужна ли лечебная диета?</h2>'+options('healthRestriction',['Нет','Есть рекомендации врача','Не уверен'])+(s.healthRestriction==='Нет'?'':'<p class="small-note">Автоматическое меню не заменяет рекомендации врача.</p>')+'</section>':'');if(s.weeklySetup)label=s.weeklyTasteSkipped?'Вернуться к дням и бюджету':'Вернуться к бюджету';break;}
case 10:content=title('Какие продукты вы не любите?','')+productSearch('dislikes');label='Продолжить';break;
case 11:content=title('Какие продукты вы любите?','По желанию')+favoriteField();label='Продолжить';break;
case 12:case 13:{const want=s.step===12,k=want?'tasteWant':'tasteAvoid';content=title(want?'Что хочется на этой неделе?':'Что не хочется на этой неделе?','Можно выбрать несколько вариантов или пропустить.')+options(k,weekTasteOptions);break}
case 14:content=title('Сколько хотите потратить?','')+budgetControl()+`<div class="budget-summary"><b>${peopleCount(diners())}, ${dayCount(s.days.length)}</b>${infantNote()}</div>`+weeklySubmitError();label=generationError?'Попробовать снова':'Составить меню';break;
}app.innerHTML=(s.step?head(true):'')+(s.step&&!(s.weeklySetup&&s.step===3)?`<div class="progress" role="progressbar" aria-label="Анкета" aria-valuemin="0" aria-valuemax="${quizSteps().length}" aria-valuenow="${quizIndex()}"><i style="width:${quizIndex()/quizSteps().length*100}%"></i></div>`:'')+`<main class="quiz-content${s.step===3?' schedule-step':s.step?'':' welcome-main'}">${s.step?`<p class="quiz-phase">${s.weeklySetup&&s.step===9?'Проверка аллергенов':s.weeklySetup?'Эта неделя':s.editingQuiz?'Изменение профиля':'Профиль · один раз'}</p>`:''}${content}</main>`+footer(label,disabled)}

const SEARCH_NAMES=["Говядина","Телятина","Баранина","Кролик","Утка","Гусь","Перепёлка","Куриные бёдра","Куриные голени","Куриные крылья","Куриная печень","Говяжья печень","Сердце куриное","Фарш куриный","Фарш говяжий","Фарш свиной","Фарш индейки","Бекон","Ветчина","Колбаса","Сосиски","Сардельки","Буженина","Лосось","Сёмга","Форель","Горбуша","Кета","Нерка","Треска","Хек","Судак","Скумбрия","Сельдь","Тунец","Сардины","Килька","Камбала","Палтус","Дорада","Сибас","Окунь","Щука","Карп","Сом","Креветки","Мидии","Кальмар","Осьминог","Краб","Гребешки","Устрицы","Икра","Перепелиные яйца","Сметана","Сливки","Сливочное масло","Топлёное масло","Ряженка","Простокваша","Айран","Тан","Мацони","Моцарелла","Пармезан","Фета","Брынза","Адыгейский сыр","Сулугуни","Чеддер","Гауда","Камамбер","Бри","Рикотта","Маскарпоне","Сыр с плесенью","Плавленый сыр","Козий сыр","Безлактозное молоко","Овсяное молоко","Миндальное молоко","Соевое молоко","Кокосовое молоко","Тофу","Темпе","Киноа","Булгур","Кускус","Перловка","Ячневая крупа","Манная крупа","Кукурузная крупа","Полба","Дикий рис","Бурый рис","Рис басмати","Рис жасмин","Рисовая лапша","Гречневая лапша","Лапша удон","Фунчоза","Спагетти","Пенне","Лазанья","Нутовая мука","Рисовая мука","Гречневая мука","Кукурузная мука","Ржаная мука","Цельнозерновая мука","Крахмал","Овсяные отруби","Мюсли","Гранола","Кукурузные хлопья","Красная фасоль","Белая фасоль","Чёрная фасоль","Маш","Зелёная чечевица","Красная чечевица","Горох колотый","Зелёный горошек","Эдамаме","Спаржа","Баклажан","Кабачок","Цукини","Тыква","Батат","Болгарский перец","Перец чили","Цветная капуста","Брюссельская капуста","Пекинская капуста","Краснокочанная капуста","Савойская капуста","Кольраби","Репа","Редька","Редис","Дайкон","Пастернак","Сельдерей","Корень сельдерея","Лук-порей","Красный лук","Лук-шалот","Чеснок","Имбирь","Кукуруза","Артишок","Фенхель","Авокадо","Шпинат","Щавель","Руккола","Салат айсберг","Салат романо","Кресс-салат","Латук","Петрушка","Укроп","Кинза","Базилик","Мята","Тимьян","Розмарин","Зелёный лук","Каперсы","Оливки","Маслины","Солёные огурцы","Квашеная капуста","Вяленые томаты","Белые грибы","Вешенки","Лисички","Опята","Шиитаке","Груша","Виноград","Киви","Манго","Ананас","Персик","Нектарин","Абрикос","Слива","Вишня","Черешня","Мандарин","Грейпфрут","Помело","Лимон","Лайм","Гранат","Хурма","Инжир","Финики","Дыня","Арбуз","Папайя","Маракуйя","Гуава","Питахайя","Личи","Кокос","Айва","Кумкват","Голубика","Черника","Малина","Ежевика","Смородина","Крыжовник","Клюква","Брусника","Облепиха","Шиповник","Курага","Чернослив","Изюм","Сушёные яблоки","Грецкие орехи","Миндаль","Фундук","Кешью","Фисташки","Пекан","Макадамия","Бразильский орех","Кедровые орехи","Арахис","Семена подсолнечника","Тыквенные семечки","Семена льна","Семена чиа","Кунжут","Мак","Оливковое масло","Подсолнечное масло","Рапсовое масло","Льняное масло","Кунжутное масло","Кокосовое масло","Масло авокадо","Мёд","Сахар","Тростниковый сахар","Кленовый сироп","Варенье","Джем","Шоколадная паста","Арахисовая паста","Тахини","Хумус","Какао","Кофе","Чай","Зелёный чай","Чёрный чай","Цикорий","Томатная паста","Томатный соус","Кетчуп","Горчица","Майонез","Соевый соус","Терияки","Бальзамический уксус","Яблочный уксус","Винный уксус","Песто","Аджика","Ткемали","Корица","Куркума","Карри","Паприка","Чёрный перец","Белый перец","Душистый перец","Кориандр","Зира","Кумин","Кардамон","Гвоздика","Мускатный орех","Лавровый лист","Ваниль","Орегано","Соль","Разрыхлитель","Дрожжи","Желатин","Агар-агар","Бородинский хлеб","Ржаной хлеб","Цельнозерновой хлеб","Багет","Лаваш","Пита","Тортилья","Хлебцы","Сухари","Панировочные сухари","Булочка","Круассан","Блины","Вафли","Пряники","Крекеры","Зефир","Мармелад","Пастила","Халва","Мороженое","Пломбир","Конфеты","Карамель","Кукурузные палочки","Попкорн","Чипсы","Сухофрукты","Пельмени","Вареники","Хинкали","Манты","Равиоли","Крабовые палочки","Рыбные консервы","Тушёнка","Консервированная кукуруза","Консервированный горошек","Консервированная фасоль","Томаты в собственном соку","Минеральная вода","Сок яблочный","Сок апельсиновый","Компот","Морс","Кисель","Квас"];
let remoteNames=[],remoteQuery='',searchTimer=null,searchLast=0;
const remoteCache=new Map();
function selectedNames(k){return [...new Set([...s[k].map(id=>food[id]?.[0]),...s[prefField(k)]].filter(Boolean))]}
function selectedFood(k,name){const id=wishKey(name);return !!(id&&s[k].includes(id)||selectedNames(k).some(n=>norm(n)===norm(name)))}
function selectFood(k,name){
 if(!prefField(k)||typeof name!=='string'||!norm(name)||name.length>100)return;
 const id=wishKey(name),field=prefField(k),opp=({likes:'dislikes',dislikes:'likes',weekLikes:'weekDislikes',weekDislikes:'weekLikes'})[k],op=prefField(opp),isSelected=selectedFood(k,name);
 if(isSelected){s[k]=s[k].filter(x=>x!==id);s[field]=s[field].filter(x=>norm(x)!==norm(name)&&(!id||wishKey(x)!==id))}
 else{if(selectedNames(k).length>=30)return;if(id&&baseFoodIds.has(id))s[k].push(id);else s[field].push(name);s[opp]=s[opp].filter(x=>x!==id);s[op]=s[op].filter(x=>norm(x)!==norm(name)&&(!id||wishKey(x)!==id))}
 render()
}
function foodResults(k){
 const q=norm(s.search),alias=q&&wishKey(q),base=[...baseFoodIds].map(id=>food[id][0]),known=[...base,...Object.values(expandedCatalog).map(x=>x.ingredient),...SEARCH_NAMES,...s.customFoods.map(x=>x.name)],remote=remoteQuery===q?remoteNames:[],all=[...new Map([...known,...remote].map(n=>[norm(n),n])).values()];
 const matches=all.filter(n=>!q||norm(n).includes(q)||alias&&wishKey(n)===alias).sort((a,b)=>Number(norm(b).startsWith(q))-Number(norm(a).startsWith(q))||a.localeCompare(b,'ru'));
 const list=(q?matches.slice(0,30):base.slice(0,12));
 return list.length?list.map(n=>'<button class="search-option '+(selectedFood(k,n)?'selected':'')+'" data-act="food-select" data-key="'+k+'" data-val="'+esc(n)+'" aria-pressed="'+selectedFood(k,n)+'"><span>'+esc(n)+'</span><span aria-hidden="true">'+(selectedFood(k,n)?'−':'+')+'</span></button>').join(''):'<p class="small-note">ничего не найдено. попробуйте другое название.</p>'
}
function selectedFoodTags(k){return selectedNames(k).map(n=>'<button class="chip on" data-act="food-select" data-key="'+k+'" data-val="'+esc(n)+'" aria-label="Удалить '+esc(n)+'">'+esc(n)+' ×</button>').join('')}
function productSearch(k){const selected=selectedFoodTags(k);return '<label class="search-field"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><input type="search" id="search" aria-label="Найти продукт" placeholder="Найти продукт" autocomplete="off" value="'+esc(s.search)+'"></label>'+(selected?'<div class="selected-foods chips" aria-label="Выбранные продукты">'+selected+'</div>':'')+'<div class="food-results" id="foodchips">'+foodResults(k)+'</div><button type="button" class="link" data-act="remote-food-search">Поискать в Open Food Facts</button><p class="small-note">Только по нажатию название продукта отправляется внешнему каталогу. Не вводите личные данные.</p><p class="small-note" id="food-search-status" role="status"></p>'}
function scheduleFoodSearch(k){
 clearTimeout(searchTimer);const q=norm(s.search);remoteQuery=q;remoteNames=remoteCache.get(q)||[];
 const hint=document.querySelector('#food-search-status');
 if(!productApi){if(hint)hint.textContent='расширенный каталог пока недоступен. доступны базовые названия.';return}
 if(q.length<3||q.length>70||!/^[\p{L}\p{N} \-]+$/u.test(q)){if(hint)hint.textContent='Введите название продукта от 3 до 70 символов.';return}
 if(remoteCache.has(q)){const e=document.querySelector('#foodchips');if(e)e.innerHTML=foodResults(k);if(hint)hint.textContent=remoteNames.length?'дополнительные названия: Open Food Facts (ODbL)':'ничего не найдено';return}
 searchTimer=setTimeout(async()=>{if(currentPref()!==k||norm(s.search)!==q)return;searchLast=Date.now();const status=document.querySelector('#food-search-status');if(status)status.textContent='поиск в расширенном каталоге…';try{const r=await timedFetch(productApi+'/api/products?q='+encodeURIComponent(q),{cache:'no-store',credentials:'omit'},8000);if(!r.ok)throw Error('catalog');const d=await r.json(),names=Array.isArray(d.suggestions)?d.suggestions.filter(n=>typeof n==='string'&&n.length<=70&&norm(n)):[];if(remoteCache.size>=100)remoteCache.clear();remoteCache.set(q,names);if(currentPref()===k&&norm(s.search)===q){remoteQuery=q;remoteNames=names;const e=document.querySelector('#foodchips');if(e)e.innerHTML=foodResults(k);if(status)status.textContent=names.length?'дополнительные названия: Open Food Facts (ODbL)':''}}catch{if(currentPref()===k&&norm(s.search)===q&&status)status.textContent='расширенный каталог пока недоступен. доступны базовые названия.'}},Math.max(800,3000-(Date.now()-searchLast)))
}
function favoriteField(){return '<textarea id="favorite-text" class="extraField favorite-text" rows="4" maxlength="1500" aria-label="Любимые продукты" placeholder="Например, авокадо, клубника, лосось">'+esc(selectedNames('likes').join(', '))+'</textarea>'}
function saveFavorites(value){const names=[...new Map(String(value).split(/[,;\n]/).map(n=>n.trim().slice(0,70)).filter(n=>norm(n)).map(n=>[norm(n),n])).values()].slice(0,30);s.likes=[];s.customLikes=[];for(const n of names){const id=wishKey(n);if(id&&baseFoodIds.has(id))s.likes.push(id);else s.customLikes.push(n)}save()}

function foodChips(k){return Object.entries(food).filter(([id,f])=>!id.startsWith('extra_')&&(!customId(id)||activeCustom.has(id))&&f[0].toLowerCase().includes(s.search.toLowerCase())).map(([id,f])=>chip(k,id,f[0],s[k].includes(id))).join('')||'<small>Ничего не найдено</small>'}
const prefField=k=>({likes:'customLikes',dislikes:'customDislikes',weekLikes:'weekCustomLikes',weekDislikes:'weekCustomDislikes'})[k];
const currentPref=()=>({10:'dislikes',11:'likes',12:'weekLikes',13:'weekDislikes'})[s.step];
function customPreference(k){
 const field=prefField(k);
 return '<div style="margin-top:24px"><b>Свой продукт</b><div class="row" style="margin-top:8px"><input id="custom-pref" class="extraField" maxlength="70" style="margin:0;min-width:0" aria-label="Название своего продукта" placeholder="Название продукта" value="'+esc(s.preferenceDraft[k])+'"><button class="secondary" data-act="pref-add" data-key="'+k+'">Добавить</button></div><div class="chips" style="margin-top:12px">'+s[field].map((x,i)=>'<button class="chip on" data-act="pref-remove" data-key="'+k+'" data-val="'+i+'" aria-label="Удалить '+esc(x)+'">'+esc(x)+' ×</button>').join('')+'</div></div>'
}
function addAllergen(){const input=document.querySelector('#custom-allergy'),val=input?.value.trim();if(!val||!norm(val))return;const group=Object.keys(allergens).find(x=>norm(x)===norm(val));if(group){if(!s.allergies.includes(group))s.allergies.push(group)}else if(s.customAllergies.length<20&&!s.customAllergies.some(x=>norm(x)===norm(val)))s.customAllergies.push(val.slice(0,70));input.value='';render()}
function preferenceAction(a,k,v){
 if(!prefField(k))return;
 const field=prefField(k),opp=({likes:'dislikes',dislikes:'likes',weekLikes:'weekDislikes',weekDislikes:'weekLikes'})[k],other=prefField(opp);
 if(a==='pref-remove')s[field].splice(Number(v),1);
 else{
  const val=(document.querySelector('#custom-pref')?.value??s.preferenceDraft[k]).trim();if(!val||!norm(val)||s[field].length>=30)return;
  const match=wishKey(val);
  if(match&&baseFoodIds.has(match)){if(!s[k].includes(match))s[k].push(match);s[opp]=s[opp].filter(x=>x!==match)}
  else if(!s[field].some(x=>norm(x)===norm(val)))s[field].push(val.slice(0,70));
  s[other]=s[other].filter(x=>norm(x)!==norm(val));s.preferenceDraft[k]='';
 }render()
}
const tabIcons={
 shopping:'<path d="M3 5h2l2 11h12l2-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>',
 plan:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18M7 14h2M12 14h2M7 17h2M12 17h2"/>',
 extras:'<path d="M12 7c-2-3-8-3-9 3-1 5 3 11 6 11 1 0 2-1 3-1s2 1 3 1c3 0 7-6 6-11-1-6-7-6-9-3Z"/><path d="M12 7c0-3 2-5 5-5-1 3-2 4-5 4"/>',
 settings:'<path d="M10 3h4l.5 2.5 2 .9 2.2-1.4 2 2-1.4 2.2.9 2L23 12v2l-2.8.7-.9 2 1.4 2.2-2 2-2.2-1.4-2 .9L14 23h-4l-.5-2.6-2-.9-2.2 1.4-2-2 1.4-2.2-.9-2L1 14v-2l2.8-.8.9-2L3.3 7l2-2 2.2 1.4 2-.9Z" transform="translate(1 0) scale(.92)"/><circle cx="12" cy="12" r="3"/>'
};
function navigation(){
 const active=s.view==='recipe'?'plan':s.view==='budget'?budgetReturn:s.view==='profile'||s.view==='quiz'?'settings':s.view;
 return '<nav class="tabbar" aria-label="Основные разделы"><div class="desktop-brand" aria-hidden="true">налегке</div><div class="desktop-nav-label" aria-hidden="true">питание на неделю</div>'+[['shopping','Покупки'],['plan','Меню'],['settings','Настройки']].map(([v,l])=>'<button type="button" class="tab '+(active===v?'selected':'')+'" '+(active===v?'aria-current="page"':'')+' data-act="view" data-val="'+v+'" '+(aiBusy&&['extras','settings'].includes(v)?'disabled aria-disabled="true"':'')+'><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+tabIcons[v]+'</svg><span>'+l+'</span></button>').join('')+'</nav>'
}
function serverPreviewMarkup(){
 const p=serverPreview;
 if(!p||!serverJob||p.token!==serverJob.token||Date.now()-serverJob.createdAt>=weeklyResumeLifetime)return '';
 // Never show a previous plan after changes to allergies, quantities, prices or other inputs.
 if(jobProfileKey(p.capability.base,buildAIRequest('',100000,p.capability))!==p.profileKey)return '';
 const heading='<h2>Готово '+p.days.length+' из '+p.total+' дней</h2>';
 if(s.view==='shopping'){
  const rows=basket(p.plan,recipes.slice(0,baseCount).concat(p.fresh)),{cost,unpriced}=basketSummary(rows);
  return '<section class="notice job-result-preview" aria-label="Покупки по готовым дням">'+heading+'<p>Покупки только на готовые дни. Это не итог на неделю.</p>'+
   (rows.length?'<ul>'+rows.map(x=>'<li>'+esc(x.name)+' · '+esc(qty(x.buy,x.unit))+'</li>').join('')+'</ul><p>Ориентир по известным ценам: '+money(cost)+(unpriced?' · без цены: '+unpriced:'')+'.</p>':'<p>Для этих блюд пока ничего не нужно докупать.</p>')+'</section>';
 }
 return '<section class="notice job-result-preview" aria-label="Готовые дни меню">'+heading+
  p.days.map(day=>'<details class="info-details" data-preview-day="'+esc(day)+'"><summary>'+esc(fullDays[day])+'</summary>'+p.plan.filter(x=>x.day===day).map(x=>{
   const recipe=p.fresh[x.id-baseCount];
   return '<div class="job-preview-recipe"><strong>'+esc(x.meal)+' · '+esc(recipe.name)+'</strong><p>'+Object.entries(recipe.ingredients).map(([id,n])=>esc(food[id][0]+' '+qty(n,food[id][4]||'г'))).join(' · ')+' на порцию</p><p>'+esc(recipe.method)+'</p></div>';
  }).join('')+'</details>').join('')+'</section>';
}
function generationScreen(){const preview=serverPreviewMarkup();app.innerHTML=head(false)+'<main class="tab-content loading"><div class="loading-inner"><div class="spinner" aria-hidden="true"></div><h1>составляем меню</h1><p class="loading-budget">'+money(s.budget)+' · '+s.days.length+' дн.</p><progress class="generation-days" id="generation-days" aria-label="Готовые дни меню" max="'+(generationDays?.total||1)+'" value="'+(generationDays?.done||0)+'" '+(generationDays?'':'hidden')+'></progress><p id="generation-status" role="status" aria-live="polite">'+(generationProgress?esc(generationProgress):Date.now()-generationStartedAt>10000?'Ещё ждём ответа. Пока оставьте вкладку открытой.':'Связываемся с сервером. Пока оставьте вкладку открытой.')+'</p><button class="secondary generation-open-menu" id="generation-open-menu" data-act="view" data-val="plan" '+(s.view!=='shopping'||!preview?'hidden':'')+'>Посмотреть готовые блюда</button><button class="link" data-act="cancel-generation">Отменить подбор</button></div><div class="job-preview" id="generation-preview" data-days="'+(generationDays?.done||0)+'">'+preview+'</div></main>'+navigation()}
function generationFailure(){
 if(serverJob){
  const pending=generationError.includes('Подбор продолжается на сервере');
  const paused=onStaging&&generationError===STAGING_PAUSED_MESSAGE;
  app.innerHTML=head(false)+'<main class="tab-content narrow-page"><h1>'+(paused?'Подбор меню сейчас выключен':pending?'подбор продолжается':'серверный подбор')+'</h1>'+
   (!pending?'<p role="status">'+esc(generationError)+'</p>':'')+resumeNotice()+
   (s.plan.length&&(s.weeklyBackup||!auditPlan(s.plan))?'<button class="secondary" data-act="old-menu">вернуться к меню</button>':'')+
   '</main>'+navigation();return;
 }
 if(onStaging&&generationError===STAGING_LOGIN_MESSAGE){
  app.innerHTML=head(false)+'<main class="tab-content narrow-page error-page"><h1>Войдите на стенд заново</h1><p role="status">'+esc(generationError)+'</p><a class="secondary" href="/">Открыть вход</a></main>';return;
 }
 if(onStaging&&generationError===STAGING_PAUSED_MESSAGE){
  app.innerHTML=head(false)+'<main class="tab-content narrow-page error-page"><h1>Подбор меню сейчас выключен</h1><p role="status">'+esc(STAGING_PAUSED_MESSAGE)+'</p><div class="action-stack">'+(s.plan.length&&(s.weeklyBackup||!auditPlan(s.plan))?'<button class="secondary" data-act="old-menu">Вернуться к сохранённому меню</button>':'')+'<button class="secondary" data-act="view" data-val="settings">Открыть настройки</button></div>'+'</main>'+navigation();return;
 }
 const completed=resumeIsCurrent(weeklyResume)?weeklyResume.next:0,retryLabel=completed?'продолжить подбор':'попробовать снова';const budget=/бюджет|уложиться/i.test(generationError),technical=/AnyModel|Cloudflare|API|HTTP|сервер|JSON|соединени|сетевая|ключ|502|400|422|503|формат ответа/i.test(generationError),message=technical?'Сейчас не удалось получить меню от ИИ. Попробуйте ещё раз.':generationError;app.innerHTML=head(false)+'<main class="tab-content narrow-page error-page"><h1>'+(s.view==='plan'?'меню на неделю':'список покупок')+'</h1><div class="notice" role="alert"><h2>не удалось составить меню</h2><p>'+esc(message)+'</p>'+(completed?'<p class="small-note">проверено '+completed+' из '+s.days.length+' дней. если параметры и цены не изменились, продолжим с оставшихся дней.</p>':'')+'<small>бюджет '+money(s.budget)+'</small></div><div class="action-stack">'+(budget?'<button class="primary" data-act="budget-edit">изменить бюджет</button><button class="secondary" data-act="ai-generate">попробовать снова</button>':'<button class="primary" data-act="ai-generate">'+retryLabel+'</button>')+'<button class="secondary" data-act="view" data-val="quiz">изменить профиль</button>'+(s.plan.length&&(s.weeklyBackup||!auditPlan(s.plan))?'<button class="secondary" data-act="old-menu">вернуться к меню</button>':'')+'</div>'+(technical?'<details class="info-details error-details"><summary>подробнее об ошибке</summary><p>'+esc(generationError)+'</p>' + (STAGING_ORIGIN?'':'<a class="secondary" href="api-check.html">проверить работу ИИ</a>') + '</details>':'')+'</main>'+navigation()}
function resumeNotice(){
 if(serverJob){
  const done=Number(serverJob.done||0),total=Number(serverJob.total||s.days.length);
  const dailyLimit=serverJob.code==='DAILY_LIMIT'||serverJob.pausedAfter==='DAILY_LIMIT';
  const missing=serverJob.lookupIssue==='missing',connection=serverJob.lookupIssue==='connection';
  const hint=missing?'Задача не найдена. Если меняли сеть, попробуйте вернуться к прежней.':connection?'Связь прервалась. Подбор сохранён.':serverJob.paused?'Подбор выключен.'+(dailyLimit?' Перед паузой закончился дневной лимит сервера.':''):serverJob.status==='failed'?(generationError?'':jobFailureMessage(serverJob)):serverJob.status==='waiting'?jobWaitMessage(serverJob.code,serverJob.retryAt):serverJob.status==='done'?'Меню готово.':'Можно закрыть приложение.';
  return '<div class="notice"><p role="status">Готово '+done+' из '+total+' дней. '+esc(hint)+'</p><div class="action-stack">'+
   (!missing&&!connection&&serverJob.status==='failed'&&serverJob.canRetry&&!serverJob.paused?'<button class="primary" data-act="retry-server-job">'+(done?'Доготовить оставшиеся дни':'Повторить попытку')+'</button>':'')+
   '<button class="secondary" data-act="resume-week">Проверить подбор</button>'+(missing?'<button class="link" data-act="forget-server-job">Сбросить сохранённый подбор</button>':'<details class="info-details job-actions"><summary>Управление подбором</summary><button class="link" data-act="cancel-server-job">Отменить подбор</button><button class="link" data-act="forget-server-job">Сбросить запись на устройстве</button></details>')+'</div></div>'+serverPreviewMarkup();
 }
 return resumeIsCurrent(weeklyResume)?'<div class="notice" role="status"><p>проверено '+weeklyResume.next+' из '+s.days.length+' дней.</p><button class="secondary" data-act="resume-week">Продолжить подбор</button></div>':'';
}
function reviewView(t,issue){app.innerHTML=head(false)+'<main class="tab-content narrow-page"><h1>'+t+'</h1>'+resumeNotice()+'<div class="empty-state"><p>'+esc(issue)+'. Обновите меню с учётом текущих параметров.</p><button class="primary" data-act="ai-generate">Составить заново</button></div></main>'+navigation()}
function emptyView(t){
 const shopping=s.view==='shopping';
 const name=shopping?'Список покупок пока пуст':'На эту неделю ещё нет меню';
 const description=shopping?'Составьте меню, и мы соберём все нужные продукты в один список.':'Выберите дни, вкусы и бюджет. Список покупок появится вместе с меню.';
 app.innerHTML=head(false)+'<main class="tab-content narrow-page empty-page"><h1>'+esc(t)+'</h1>'+resumeNotice()+
 '<section class="empty-state" aria-labelledby="empty-title"><div class="empty-copy"><span class="empty-icon-wrap" aria-hidden="true"><svg class="empty-icon" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+tabIcons[shopping?'shopping':'plan']+'</svg></span><h2 id="empty-title">'+name+'</h2><p>'+description+'</p><button class="primary" data-act="weekly-start">Составить меню <span aria-hidden="true">→</span></button></div><div class="empty-visual" aria-hidden="true"><div class="empty-paper"><div class="empty-paper-title">'+(shopping?'Покупки':'Меню недели')+'</div><div class="empty-paper-line"><i></i><b></b></div><div class="empty-paper-line"><i></i><b></b></div><div class="empty-paper-line"><i></i><b></b></div><div class="empty-paper-line"><i></i><b></b></div></div></div></section></main>'+navigation();
}
function menuVariety(plan,list=recipes){
 const counts=new Map();
 for(const slot of plan){
  const r=list[slot.id];if(!r)continue;
  const keys=varietyKeys(r.ingredients);
  const key=slot.meal+'|'+keys.join('+');counts.set(key,(counts.get(key)||0)+1);
 }
 const total=[...counts.values()].reduce((a,b)=>a+b,0);
 return {total,unique:counts.size,repeated:total-counts.size};
}
function menuVarietyMarkup(){
 const v=menuVariety(s.plan);
 if(s.days.length<2||!v.total)return '';
 return '<details class="info-details"><summary>разнообразие меню</summary><p>'+v.unique+' из '+v.total+' приёмов пищи имеют разные сочетания продуктов в рамках своего типа.'+(v.repeated?' Повторных сочетаний: '+v.repeated+'.':'')+' Масло, чеснок и лимон не считаются отдельными сочетаниями. Разнообразие зависит от бюджета и ограничений.</p></details>';
}
function mealCountLabel(n){const last=n%10,teens=n%100>=11&&n%100<=14;return !teens&&last===1?'приём пищи':!teens&&last>=2&&last<=4?'приёма пищи':'приёмов пищи'}
function selectedMenuDay(){const days=[...s.days].sort((a,b)=>a-b);return days.includes(s.menuDay)?s.menuDay:days[0]}
function daySelector(day){
 const short=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
 const chosen=fullDays.map((name,i)=>({name,i})).filter(({i})=>s.days.includes(i));
 if(chosen.length<2)return '';
 return '<div class="week-picker'+(chosen.length<7?' short-week':'')+'" role="group" aria-label="День меню" style="--week-day-count:'+chosen.length+'">'+chosen.map(({name,i})=>
  '<button type="button" class="week-day '+(i===day?'is-selected':'')+'" data-act="menu-day" data-val="'+i+'" aria-label="'+esc(short[i]+' · '+name)+'" aria-pressed="'+(i===day)+'">'+short[i]+'</button>'
 ).join('')+'</div>';
}
function selectedDayNutritionMarkup(day){
 if(s.children)return '<p class="small-note daily-note">Детские нормы питания не рассчитываются.</p>';
 const n=dayNutrition(s.plan,day);
 if(!n)return '<p class="small-note daily-note">Не хватает данных для расчёта пищевой ценности.</p>';
 return '<section class="daily-nutrition" aria-label="Пищевая ценность выбранного дня"><div class="daily-nutrition-heading"><h3>за выбранный день</h3><span>≈ '+Math.round(n[0]).toLocaleString('ru-RU')+' ккал</span></div><div class="daily-macros">'+[['Белки',n[1]],['Жиры',n[2]],['Углеводы',n[3]]].map(([label,value])=>'<div><small>'+label+'</small><b>≈ '+Math.round(value)+' г</b></div>').join('')+'</div><p class="small-note">На взрослую условную порцию · только выбранные приёмы пищи, не полный суточный рацион.</p></section>';
}
const mealOrder=['Завтрак','Обед','Ужин','Перекусы'];
function mealsForDay(day){
 return s.plan.map((p,index)=>({...p,index})).filter(p=>p.day===day)
  .sort((a,b)=>mealOrder.indexOf(a.meal)-mealOrder.indexOf(b.meal));
}
function adjacentRecipes(index){
 const p=s.plan[index];
 if(!p)return {};
 const options=mealsForDay(p.day),position=options.findIndex(x=>x.index===index);
 return {previous:options[position-1],next:options[position+1]};
}
function recipePager(index){
 const {previous,next}=adjacentRecipes(index);
 if(!previous&&!next)return '';
 const link=(p,dir)=>p?'<button type="button" class="secondary" data-act="adjacent-recipe" data-val="'+p.index+'" data-direction="'+dir+'">'+(dir==='previous'?'<span aria-hidden="true">←</span> ':'')+esc(p.meal)+(dir==='next'?' <span aria-hidden="true">→</span>':'')+'</button>':'';
 return '<div class="recipe-pager" role="group" aria-label="Другие блюда этого дня">'+link(previous,'previous')+link(next,'next')+'</div>';
}
function plan(){
 const issue=s.plan.length&&auditPlan(s.plan);if(issue){reviewView('Меню на неделю',issue);return}
 if(!s.plan.length){emptyView('Меню','Составьте меню на неделю.');return}
 const day=selectedMenuDay(),entries=mealsForDay(day);
 const menuTitle=s.days.length===7?'Меню на неделю':'Меню на '+dayCount(s.days.length);
 app.innerHTML=head(false)+
 '<main class="tab-content plan-page"><section class="plan-hero" aria-labelledby="plan-title"><div class="plan-heading"><div><h1 id="plan-title">'+menuTitle+'</h1></div><button class="secondary refresh-pill" data-act="weekly-start" aria-label="Заново: составить меню" title="Составить заново"><svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 8a7.5 7.5 0 0 1 12-2L20 12M4 12l2.5 6a7.5 7.5 0 0 0 12-2"/></svg><span>Заново</span></button></div><p class="plan-summary">'+s.plan.length+' '+mealCountLabel(s.plan.length)+'</p>'+(s.source==='local'?'<p class="small-note">Составлено из готовых рецептов, без ИИ.</p>':'')+'<button type="button" class="plan-shopping-link" data-act="view" data-val="shopping"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h2l2 11h12l2-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></svg><span>К списку покупок</span><span class="plan-shopping-arrow" aria-hidden="true">→</span></button></section>'+resumeNotice()+(total()>s.budget?'<p class="notice" role="status">По известным ценам выше бюджета на '+money(total()-s.budget)+'.</p>':missingPrices()?'<p class="notice" role="status">У '+missingPrices()+' позиций нет цены. Итоговая стоимость может отличаться.</p>':'')+daySelector(day)+'<div class="week-grid single-day"><section class="day-section" aria-label="'+esc(fullDays[day])+'"><div class="day-heading"><h2>'+esc(fullDays[day])+'</h2><span class="day-count">'+entries.length+' '+mealCountLabel(entries.length)+'</span></div><div class="day-meals">'+entries.map(p=>{
 const r=recipes[p.id],n=s.children?null:calcNutrition(r);
 return '<article class="meal"><button class="meal-open" data-act="recipe" data-val="'+p.index+'"><span class="mealinfo"><small>'+esc(p.meal)+' · '+r.time+' мин</small><b>'+esc(r.name)+'</b>'+(n?'<span class="meal-energy">≈ '+Math.round(n[0])+' ккал</span>':'')+'</span><svg class="meal-chevron" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></article>';
 }).join('')+'</div></section></div>'+
 '<details class="info-details plan-insights"><summary>Подробнее о меню</summary>'+selectedDayNutritionMarkup(day)+menuNutritionMarkup()+menuVarietyMarkup()+wishNotice()+'<details class="info-details"><summary>О меню</summary><p>'+(s.source==='local'?'Меню из готовых рецептов, без ИИ. ':'')+'Меню не проверено на индивидуальные нормы, витамины и минералы. Для детей и специальных диет учитывайте возраст и рекомендации специалиста.</p></details></details></main>'+navigation()
}
function priceSources(b){const rows=b.filter(x=>priceMeta[x.k]&&!localQuote(x.k));return rows.length?'<details class="info-details"><summary>товары из каталога</summary>'+rows.map(x=>{const m=priceMeta[x.k];return '<div class="reference-row"><a href="'+esc(m.url)+'">'+esc(m.match)+'</a><small>'+money(m.price)+' / '+qty(m.pack,m.unit)+' · '+esc(m.observed)+'</small></div>'}).join('')+'</details>':''}
const shoppingFilterKey='ladno-shopping-filter';
let showOnlyUnbought=false;
try{showOnlyUnbought=sessionStorage.getItem(shoppingFilterKey)==='remaining'}catch{}
function shoppingCostAmount(rows){
 const {cost,unpriced}=basketSummary(rows);
 return !rows.length?'0 ₽':unpriced===rows.length?'Неизвестно':(unpriced?'От ':'≈ ')+money(cost).replace(/ (?=₽)/g,'\u00a0');
}
function shoppingCostView(rows){
 const visible=showOnlyUnbought?rows.filter(x=>!s.checked.includes(x.k)):rows;
 const full=showOnlyUnbought&&rows.length?'Весь список: '+shoppingCostAmount(rows):'';
 return {label:showOnlyUnbought?'Осталось купить на':'Сумма по списку',amount:shoppingCostAmount(visible),full};
}
function shopping(){
 const issue=s.plan.length&&auditPlan(s.plan);if(issue){reviewView('Покупки',issue);return}
 if(!s.plan.length){emptyView('Покупки','Здесь появится ваш список продуктов.');return}
 const b=basket();syncPurchaseChecks(b);const cats=[...new Set(b.map(x=>x.cat))],done=b.filter(x=>s.checked.includes(x.k)).length;
 const {cost,unpriced}=basketSummary(b),overBudget=cost>s.budget;
 const referenced=b.filter(x=>priceStatus(x.k)==='reference').length,stale=b.filter(x=>priceStatus(x.k)==='stale').length,manual=b.filter(x=>priceStatus(x.k)==='manual').length,expired=b.filter(x=>localQuoteStatus(x.k)==='manual-expired').length;
 const freshValue=b.reduce((n,x)=>n+(priceStatus(x.k)==='reference'?(x.price||0):0),0),coverage=cost>0?Math.min(100,Math.round(freshValue/cost*100)):0;
 const shownCost=shoppingCostView(b);
 const budgetDelta=overBudget?(unpriced?'По известным ценам выше бюджета на ':'Выше бюджета на ')+money(cost-s.budget):unpriced?'':'До лимита: ≈ '+money(s.budget-cost);
 const budgetText=(budgetDelta+(unpriced?(budgetDelta?'. ':'')+'Без цены: '+unpriced+' из '+b.length+'.':'')).replace(/ (?=₽)/g,'\u00a0');
 const sources='<details class="info-details"><summary>Источники цен</summary><p>'+coverage+'% расчётной суммы · '+referenced+' из '+b.length+' позиций имеют ценовой ориентир из каталога пятёрочки за последние 7 дней. '+(stale?stale+' позиций — более старые ориентиры. ':'')+'Свои цены: '+manual+' из '+b.length+'. '+(expired?expired+' своих цен устарели и заменены справочными. ':'')+'Остальные позиции — оценки или неизвестные цены. Регион, наличие и цена на кассе автоматически не проверены.</p></details>';
 app.innerHTML=head(false)+'<main class="tab-content shopping-page"><div class="shopping-heading"><h1>Покупки</h1><p class="offline-readiness small-note" data-offline-readiness role="status" hidden></p></div>'+resumeNotice()+'<div class="shopping-layout"><div class="summary shopping-summary"><div class="shopping-total"><small data-shopping-cost-label>'+shownCost.label+'</small><div class="amount" data-shopping-cost>'+shownCost.amount+'</div></div><button type="button" class="shopping-budget-row" data-act="budget-edit" aria-description="Изменить сумму"><span>Бюджет меню</span><b>'+money(s.budget)+' <span class="budget-chevron" aria-hidden="true">›</span></b></button><p class="budget-note '+(overBudget?'is-over-budget':'')+'">'+budgetText+'</p><p class="shopping-full-cost" data-shopping-full-cost'+(shownCost.full?'':' hidden')+'>'+shownCost.full+'</p>'+'</div><section class="shopping-items" aria-label="Продукты">'+
 ((s.allergies.length||s.customAllergies.length)?'<p class="small-note allergy-shopping-note" role="note">Проверьте состав и следы аллергенов на каждой упаковке.</p>':'')+'<div class="section-heading checklist-heading"><div><h2>Продукты</h2><span class="check-count" role="status">'+done+' из '+b.length+' куплено</span></div><button type="button" class="secondary copy-button" data-act="copy" aria-label="'+shoppingCopyLabel()+'"'+(!b.length||showOnlyUnbought&&done===b.length?' disabled':'')+'>Копировать</button></div><div class="shopping-progress"><progress value="'+done+'" max="'+Math.max(1,b.length)+'" aria-label="Куплено продуктов"></progress></div>'+
 '<div class="shopping-filter" role="group" aria-label="Что показать"><button type="button" class="secondary" data-act="shopping-filter" data-val="all" aria-pressed="'+!showOnlyUnbought+'">Все продукты</button><button type="button" class="secondary" data-act="shopping-filter" data-val="remaining" aria-pressed="'+showOnlyUnbought+'">Осталось купить</button></div>'+
 '<div class="notice shopping-empty"'+(b.length&&(!showOnlyUnbought||done!==b.length)?' hidden':'')+'><p role="status">'+(b.length?'Всё куплено.':'Покупать ничего не нужно.')+'</p>'+(b.length?'<button type="button" class="secondary" data-act="shopping-show-bought">Показать купленное</button>':'')+'</div>'+
 cats.map(cat=>'<section class="grocery-group"'+(showOnlyUnbought&&b.filter(x=>x.cat===cat).every(x=>s.checked.includes(x.k))?' hidden':'')+'><h3>'+esc(cat)+'</h3>'+b.filter(x=>x.cat===cat).map(x=>'<div class="grocery '+(s.checked.includes(x.k)?'done':'')+'"'+(showOnlyUnbought&&s.checked.includes(x.k)?' hidden':'')+'><label class="grocery-check"><input type="checkbox" data-check="'+esc(x.k)+'" '+(s.checked.includes(x.k)?'checked':'')+'><span><b class="itemname">'+esc(x.name)+'</b><small class="quantity">'+qty(x.buy,x.unit)+(x.product?' · '+x.packs+' уп.':'')+'</small>'+(x.buy-x.qty>1e-8?'<small class="purchase-need">По меню: '+qty(x.qty,x.unit)+'</small>':'')+'</span></label><span class="price">'+(x.price===null?'Цена неизвестна':money(x.price))+(priceStatus(x.k)==='manual'?'<small class="price-origin">своя цена</small>':priceStatus(x.k)==='estimate'?'<small class="price-origin">оценка</small>':priceStatus(x.k)==='stale'?'<small class="price-origin">старая цена</small>':'')+'</span>'+(x.product?.url?'<a class="product-link" href="'+esc(x.product.url)+'">Открыть товар →</a>':'')+'</div>').join('')+'</section>').join('')+
 '</section><div class="shopping-undo" hidden><span data-mark-label></span><button type="button" class="link" data-act="undo-mark">Отменить</button><button type="button" class="link" data-act="dismiss-mark" aria-label="Закрыть подсказку">×</button></div><details class="info-details shopping-actions"><summary>Магазины и цены</summary>'+wishNotice()+sources+priceSources(b)+orderPanel()+'</details></div></main>'+navigation()
}
// Preserve whole grams and milliliters when displaying kilograms and liters.
const qty=(n,u)=>n>=1000&&u!=='шт'?`${(n/1000).toLocaleString('ru-RU',{maximumFractionDigits:3})} ${u==='мл'?'л':'кг'}`:`${n} ${u}`;
let detail=typeof history!=='undefined'&&history.state?.nalegke&&history.state.view==='recipe'&&Number.isInteger(history.state.detail)?history.state.detail:-1;function recipe(){const issue=auditPlan(s.plan);if(issue){s.view='plan';renderContent();return}const p=s.plan[detail],r=recipes[p.id];app.innerHTML=head()+`<main class="tab-content recipe-content"><div class="recipe-intro"><div class="recipe-kicker"><span>${esc(p.meal)}</span><span>${r.time} мин</span></div><h1>${esc(r.name)}</h1><p class="recipe-serving">${peopleCount(diners())}${excludesInfants()?' · Питание детей до 2 лет не включено.':''}</p></div><div class="recipe-layout"><section class="recipe-ingredients"><h2>Ингредиенты</h2><div class="ingredients">${Object.entries(r.ingredients).map(([k,v])=>`<div class="row"><span>${esc(food[k][0])}</span><b>${qty(Math.round(v*portions()*10)/10,food[k][4]||'г')}</b></div>`).join('')}</div></section><section class="recipe-method"><h2>Приготовление</h2><ol class="steps">${r.method.split('. ').map(t=>`<li>${esc(t.replace(/\.$/,''))}.</li>`).join('')}</ol></section></div>${recipePager(detail)}${nutritionDetails(calcNutrition(r))}<div class="recipe-tools"><button class="secondary" data-act="swap" data-val="${detail}">Заменить блюдо</button></div><p class="inline-error" id="recipe-swap-status" role="status" hidden></p></main>`+navigation()}
function budgetControl(compact=false){
 const shown=Math.min(20000,Math.max(0,Math.round(s.budget/100)*100));
 const label=compact?'Бюджет на продукты':'Сумма в рублях';
 const draft=compact?document.querySelector('.schedule-budget #budget-amount')?.value:undefined;
 const amount='<label class="budget-amount"><span class="budget-amount-label">'+label+'</span><span class="budget-amount-entry"><input type="number" id="budget-amount" min="0" max="20000" step="100" inputmode="numeric" required value="'+esc(draft??shown)+'" aria-describedby="budget-error"><span aria-hidden="true">₽</span></span></label>';
 const slider=compact?'':'<input type="range" id="budgetnum" min="0" max="20000" step="100" value="'+shown+'" aria-label="Бюджет в рублях" aria-valuetext="'+money(shown)+'"><div class="row budget-ends"><small>0 ₽</small><small>20 000 ₽</small></div>';
 return '<div class="'+(compact?'schedule-budget':'budget-slider')+'">'+amount+slider+'</div><p class="inline-error" id="budget-error" role="alert" hidden></p>';
}
function inlineError(id,msg){const el=document.querySelector('#'+id);if(el){el.hidden=false;el.textContent=msg}else alert(msg)}
function readBudget(){const el=document.querySelector('#budget-amount'),n=el?.valueAsNumber;if(!Number.isInteger(n)||n<0||n>20000||n%100!==0){inlineError('budget-error','Введите сумму от 0 до 20 000 ₽, кратную 100 ₽.');el?.setAttribute('aria-invalid','true');el?.focus();return false}el.removeAttribute('aria-invalid');s.budget=n;save();return true}
function syncBudgetInput(input){const slider=document.querySelector('#budgetnum'),amount=document.querySelector('#budget-amount'),n=input.valueAsNumber;if(!Number.isInteger(n)||n<0||n>20000||n%100!==0)return;if(input===slider)amount.value=n;else if(slider)slider.value=n;slider?.setAttribute('aria-valuetext',money(n));document.querySelector('#budget-error').hidden=true;amount.removeAttribute('aria-invalid');if(s.view==='quiz'){s.budget=n;generationError='';const note=document.querySelector('.week-submit-error');if(note){note.hidden=true;const primary=document.querySelector('.footer .primary');if(primary)primary.textContent='Составить меню'}save()}}
let budgetReturn=['settings','shopping','plan'].includes(s.budgetReturn)?s.budgetReturn:'settings';
function budgetScreen(){app.innerHTML=head(true)+'<main class="tab-content narrow-page"><h1>бюджет на продукты</h1>'+budgetControl()+'<button class="primary full" data-act="budget-save">сохранить</button></main>'+navigation()}
function portableBackup(raw){
 const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
 const fail=k=>{throw Error('Повреждённое поле резервной копии: '+k+'.')};
 if(!record(raw)||raw.schema!==1||!record(raw.profile))throw Error('Неподдерживаемый формат резервной копии.');
 const p=raw.profile,out={};
 const integer=(k,min,max,defaultValue)=>{const v=p[k]===undefined?defaultValue:p[k];if(!Number.isInteger(v)||v<min||v>max)fail(k);out[k]=v};
 const list=(k,max,accept,defaultValue=[])=>{const v=p[k]===undefined?defaultValue:p[k];if(!Array.isArray(v)||v.length>max||v.some(x=>!accept(x)))fail(k);out[k]=[...new Set(v)]};
 const choice=(k,options,defaultValue)=>{const v=p[k]===undefined?defaultValue:p[k];if(!options.includes(v))fail(k);out[k]=v};
 const str=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
 integer('adults',0,20,1);integer('children',0,20,0);integer('budget',0,20000,4500);
 list('days',7,x=>Number.isInteger(x)&&x>=0&&x<=6,[0,1,2,3,4,5,6]);
 list('meals',4,x=>['Завтрак','Обед','Ужин','Перекусы'].includes(x),['Завтрак','Обед','Ужин']);
 list('equipment',6,x=>equipmentList.includes(x),['Плита']);
 list('storeChoices',stores.length,x=>stores.includes(x),stores.includes(p.store)?[p.store]:[]);
 out.store=out.storeChoices[0]||'';
 choice('diet',['Без ограничений','Вегетарианское','Веганское','Без мяса','Низкоуглеводное','Высокобелковое','Высокоуглеводное','Сбалансированное'],'Без ограничений');
 choice('style',['Разнообразие','Быстро и просто'],'Разнообразие');
 choice('goal',['Обычное питание','Поддержание веса','Набор мышечной массы','Спортивное питание','Снижение веса','Восстановление после тренировок'],'Обычное питание');
 choice('healthRestriction',['Нет','Есть рекомендации врача','Не уверен'],'Нет');
 list('allergies',Object.keys(allergens).length,x=>Object.hasOwn(allergens,x));
 list('customAllergies',20,x=>str(x,70)&&!!norm(x));
 const ids=new Set([...baseFoodIds,...Object.keys(expandedCatalog)]);
 const custom=p.customFoods??[];if(!Array.isArray(custom)||custom.length>120||custom.some(x=>!record(x)||!customId(x.id)||!str(x.name,100)||!norm(x.name)))fail('customFoods');
 out.customFoods=[...new Map(custom.filter(x=>!ids.has(x.id)).map(x=>[x.id,{id:x.id,name:x.name}])).values()];
 for(const x of out.customFoods)ids.add(x.id);
 for(const k of ['likes','dislikes','pantry','weekLikes','weekDislikes'])list(k,120,x=>typeof x==='string'&&ids.has(x));
 delete out.pantry;
 for(const k of ['tasteWant','tasteAvoid'])list(k,weekTasteOptions.length,x=>weekTasteOptions.includes(x));
 out.tasteAvoid=out.tasteAvoid.filter(x=>!out.tasteWant.includes(x));
 for(const k of ['customLikes','customDislikes','weekCustomLikes','weekCustomDislikes'])list(k,60,x=>str(x,100)&&!!norm(x));
 const children=p.childDetails??[];if(!Array.isArray(children)||children.length>out.children||children.some(x=>!record(x)||!['',...childGroups].includes(x.age)||![null,0,.5,.75,1].includes(x.portion)))fail('childDetails');
 out.childDetails=children.map(x=>({age:x.age,portion:x.portion}));
 const bio=p.nutritionProfile??{};if(!record(bio))fail('nutritionProfile');
 out.nutritionProfile={share:false};
 for(const [k,min,max] of [['age',18,120],['height',100,250],['weight',30,350]]){const v=bio[k];if(v==null)continue;if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||(k==='age'&&!Number.isInteger(v)))fail(k);out.nutritionProfile[k]=v}
 for(const [k,options] of [['activity',['не указано','малоподвижный','умеренно активный','активный','регулярные тренировки']],['body',['не указано','стройное','среднее','крупное']]]){if(bio[k]!==undefined){if(!options.includes(bio[k]))fail(k);out.nutritionProfile[k]=bio[k]}}
 const book=p.localPriceBook??{};if(!record(book))fail('localPriceBook');
 if(book.store!==undefined&&book.store!==''&&!stores.includes(book.store))fail('localPriceBook.store');
 if(book.city!==undefined&&(typeof book.city!=='string'||book.city.length>80))fail('localPriceBook.city');
 const rows=book.rows??{};if(!record(rows)||Object.keys(rows).length>PRICE_BOOK_MAX)fail('localPriceBook.rows');
 if(Object.keys(rows).some(k=>!ids.has(k)||!record(rows[k])||!Number.isSafeInteger(rows[k].cents)||!Number.isInteger(rows[k].pack)||typeof rows[k].weighted!=='boolean'||!Number.isFinite(rows[k].updated)))fail('localPriceBook.rows');
 out.localPriceBook=sanitizePriceBook(book);
 // Only canonical products are eligible for AI pricing; no imported recipes or recovery capabilities.
 if(p.profileComplete!==undefined&&typeof p.profileComplete!=='boolean')fail('profileComplete');
 if(p.plan!==undefined&&(!Array.isArray(p.plan)||p.plan.length>28))fail('plan');
 const dropped=!!p.plan?.length;
 Object.assign(out,{quizV2:true,profileFlowV1:true,recipeV4:true,recipeV5:true,wishesV1:true,wishesV2:true,weekFlowV2:true,profileComplete:p.profileComplete===true,plan:[],aiRecipes:[],checked:[],source:'',view:p.profileComplete===true?'plan':'quiz',step:0});
 return {profile:out,dropped};
}
async function importLocalData(file){
 if(!file)return;
 if(file.size>1000000){alert('Файл резервной копии слишком большой.');return}
 try{
  const {profile,dropped}=portableBackup(JSON.parse(await file.text()));
  if(!confirm('Заменить анкету и настройки на этом устройстве? '+(dropped?'Меню из копии нужно будет составить заново. ':'')+'Текущее меню и отметки покупок будут удалены.'))return;
  if(aiBusy||serverJob||readServerJob()){alert('Сначала завершите или отмените текущий серверный подбор.');return}
  if(!menuIsCurrent()){renderMenuConflict();return}
  localStorage.setItem('ladno-v1',JSON.stringify(profile));localStorage.removeItem(weeklyResumeKey);location.reload();
 }catch(e){alert('Не удалось восстановить данные. '+String(e.message||'').slice(0,160))}
}
function exportLocalData(){
 try{const data={schema:1,exportedAt:new Date().toISOString(),profile:portableBackup({schema:1,profile:s}).profile};const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='nalegke-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch{alert('Не удалось выгрузить данные.')}
}
async function deleteLocalData(){
 if(!confirm('Удалить анкету, меню и список покупок с этого устройства? Восстановить их в приложении будет нельзя.'))return;
 try{if(serverJob&&!await cancelServerJob()&&!confirm('Не удалось отменить серверную задачу. Данные на устройстве будут удалены, а серверная задача может храниться до 48 часов. Продолжить?'))return;if(!menuIsCurrent()){renderMenuConflict();return}localStorage.removeItem('ladno-v1');localStorage.removeItem(weeklyResumeKey);localStorage.removeItem(serverJobKey);sessionCache=null;location.reload()}catch{alert('Не удалось удалить данные. Проверьте настройки браузера.')}
}
function settingsScreen(){
 const logout=onStaging?'<form method="post" action="/beta/logout"><button type="submit" class="settings-row">Выйти из беты <span aria-hidden="true">›</span></button></form>':'';
 app.innerHTML=head(false)+'<main class="tab-content narrow-page"><h1>Настройки</h1><button class="settings-row" data-act="view" data-val="quiz">Изменить анкету <span aria-hidden="true">›</span></button><button class="settings-row" data-act="budget-edit">Бюджет <span class="settings-value">'+money(s.budget)+' ›</span></button><details class="info-details"><summary>Дополнительно</summary><button class="settings-row optional-setting" data-act="view" data-val="profile">Данные для расчёта питания <span aria-hidden="true">›</span></button>'+(STAGING_ORIGIN?'':'<a class="settings-row" href="api-check.html">Проверить ИИ <span aria-hidden="true">›</span></a>')+'</details>'+
  '<details class="info-details data-help"><summary>Конфиденциальность</summary><p>Ответы, меню и отметки покупок хранятся в этом браузере. Если включён ИИ, он получает число людей, бюджет, вкусы и пищевые ограничения, но не возраст, рост или вес. Сервер хранит задачу до 48 часов, либо до сохранения результата или отмены.</p><button class="settings-row" data-act="export-data">Скачать копию анкеты <span aria-hidden="true">›</span></button><label class="settings-row">Восстановить анкету из файла <input type="file" id="backup-import" accept=".json,application/json" aria-label="Восстановить анкету из файла"></label><button class="settings-row" data-act="delete-data">Удалить анкету, меню и отметки <span aria-hidden="true">›</span></button></details>' +logout+'</main>'+navigation();
}
function profileScreen(){app.innerHTML=head(true)+'<main class="tab-content narrow-page"><h1>профиль питания</h1>'+bioFields()+'<button class="primary full" data-act="profile-save">сохранить</button></main>'+navigation()}
function saveProfile(){if(!saveBioFields())return;s.view='settings';save();render()}
