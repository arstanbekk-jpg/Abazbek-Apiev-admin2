'use strict';

const $ = selector => document.querySelector(selector);
const form = $('#editor');
const modal = $('dialog');
const names = ['Обзор', 'Картины', 'Архив продаж', 'Заказы', 'Заявки', 'Биография', 'Выставки', 'Настройки'];
const paths = [
    'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    'M3 3h18v18H3z M3 17l5-6 4 4 3-3 6 6 M15 7h1v1h-1z',
    'M2 4h20v5H2z M4 9v12h16V9 M9 13h6',
    'M5 4h14v17H5z M9 2h6v5H9z M9 12h6 M9 16h4',
    'M2 5h20v14H2z M2 6l10 8L22 6',
    'M12 3a4 4 0 1 0 .1 0 M4 21v-2a8 6 0 0 1 16 0v2',
    'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4',
    'M3 6h6m4 0h8M3 17h11m4 0h3M9 3h4v6H9zM14 14h4v6h-4z',
    'M12 3v18M3 12h18',
    'M3 12h18M3 5h18M3 19h18',
    'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
    'M19 19l-4-4 M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0',
    'M9 6l6 6-6 6',
    'M4 12l5 5L20 6',
    'M4 7h16M5 7v13h14V7M8 7V4h8v3M10 11v5m4-5v5'
];
function icon(i) {
    return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[i]}" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

const statusNames = {
    unconfirmed:'По запросу', available:'В наличии', reserved:'Бронь', sold:'Продано', draft:'Черновик',
    fresh:'Новая', active:'В работе', done:'Завершено'
};
const categories = {portrait:'Портрет', historical:'Историческая композиция', painting:'Живопись', landscape:'Пейзаж', other:'Другое'};
const initial = {
    art: artworks.map(w => ({
        ...w, ru:w.title.ru, kg:w.title.kg, en:w.title.en,
        medium:'Холст, масло', image:'images/artwork-'+String(w.id).padStart(2,'0')+'.png'
    })),
    orders: [{ru:'Семейный портрет', contact:'Демо · Айдана', note:'Согласован семейный портрет по фотографии.', status:'fresh'}],
    requests: [
        {ru:'Кузнец', contact:'Демо · Данияр', note:'Подскажите, доступна ли работа?', status:'fresh'},
        {ru:'Жамбы атуу', contact:'Демо · Алина', note:'Можно ли посмотреть картину в мастерской?', status:'active'}
    ],
    bio:[{studio:'Abazbek Apiev',ru:'Абазбек Апиев',note:'Художник из Каракола. С 2009 года — член Союза художников Кыргызской Республики.'}],
    events:exhibitions.map(e=>({year:e.year,ru:e.name[0],kg:e.name[1],en:e.name[2],city:e.city[0]})),
    settings:[{...artist}]
};
const keys = ['', 'art','art','orders','requests','bio','events','settings'];
let db, saving=false, page=0, combined=false, timer;
const mobile=matchMedia('(max-width:850px)');
const routes=['overview','art','sales','orders','requests','bio','events','settings'];
const portrait=()=>db.bio[0].image||'images/artist.png';
const studio=()=>db.bio[0].studio||db.bio[0].ru;
const contacts={email:'Электронная почта',phone:'Телефон',instagram:'Instagram',whatsapp:'WhatsApp'};
const badges = key=>db[key].filter(r=>r.status==='fresh').length;
const money=work=>work.priceUSD?'$'+Number(work.priceUSD).toLocaleString('en-US'):'Цена не указана';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const button=(label,p)=>`<button class="link" data-page="${p}">${label} <span aria-hidden="true">→</span></button>`;
const empty='<div class="empty">Здесь пока нет записей</div>';
const inbox=()=>[...db.orders,...db.requests].filter(r=>r.status!=='done').sort((a,b)=>Number(b.status==='fresh')-Number(a.status==='fresh'));
const pill=(item,key)=>`<span class="pill ${esc(item.status)}">${statuses(key)[item.status]}</span>`;

function statuses(key) {
    if(key==='orders') return {fresh:'Новый',active:'В работе',done:'Выполнен'};
    if(key==='requests') return {fresh:'Новая',active:'В работе',done:'Закрыта'};
    const values = {art:['unconfirmed','available','reserved','sold','draft'],orders:['fresh','active','done'],requests:['fresh','active','done']};
    return Object.fromEntries((values[key]||[]).map(k=>[k,statusNames[k]]));
}

function profileCard(){
    const bio=db.bio[0];
    return `<section class="panel detail">
        <div class="identity"><img src="${esc(portrait())}" alt=""><div><h2>${esc(bio.ru)}</h2><small>${esc(studio())}</small></div></div>
        <p>${esc(bio.note||'Биография пока не заполнена.')}</p>
        ${page===7?'<button id="editProfile">Редактировать профиль</button>':''}
    </section>`;
}
function settingsCards(){
    const rows=Object.entries(contacts).map(([key,label])=>
        `<div><dt>${label}</dt><dd>${esc(db.settings[0][key]||'Не указано')}</dd></div>`).join('');
    return `<div class="preferences">${profileCard()}
        <section class="panel detail"><h2>Контакты</h2><dl>${rows}</dl>
        <button id="editContacts">Изменить контакты</button></section></div>`;
}

function artworkCard(item){
    return `<button class="artCard" data-key="art" data-index="${db.art.indexOf(item)}">
        <span class="canvas"><img src="${esc(item.image)}" loading="lazy" alt="">
        ${item.featured?'<span class="star" aria-label="Избранное" title="Избранное">★</span>':''}</span>
        <span class="caption"><b title="${esc(item.ru)}">${esc(item.ru)}</b>
        <small>${esc(item.year)} · ${esc(item.size)} см</small>
        <span class="price">${pill(item,'art')}<strong>${esc(money(item))}</strong></span></span>
    </button>`;
}

function row(item,key){
    const index=db[key].indexOf(item);
    const order=key==='orders', enquiry=order||key==='requests';
    const editAttrs=`data-key="${key}" data-index="${index}"`;
    const details=[item.client,item.contact].filter(Boolean).join(' · ');
    if (enquiry && page!==0) {
        const terms=[item.amount?'$'+Number(item.amount).toLocaleString('en-US'):'',
            item.deadline?'Срок до '+item.deadline.split('-').reverse().join('.'):''].filter(Boolean);
        return `<article class="case">
            <button class="row" ${editAttrs}>
              <span class="grow"><b>${combined?(order?'Заказ · ':'Заявка · '):''}${esc(item.ru)}</b>
              <small>${esc(details||'Контакт не указан')}</small>
              ${item.note?`<span class="message">${esc(item.note)}</span>`:''}
              ${terms.length?`<strong>${esc(terms.join(' · '))}</strong>`:''}</span>
              ${pill(item,key)}
            </button>
            <div class="actions"><button class="link" ${editAttrs}>Изменить</button>
            ${item.status==='done'?`<button data-advance="${key}" data-index="${index}">Вернуть в работу</button>`:`
            <button data-advance="${key}" data-index="${index}">${item.status==='fresh'?'Взять в работу':order?'Завершить заказ':'Закрыть заявку'}</button>
            ${order?'':`<button class="primary" data-transfer="${index}">В заказы</button>`}`}</div>
        </article>`;
    }
    const art=key==='art';
    const subtitle=art?[item.year,categories[item.category],item.size+' см',money(item)].join(' · '):
        enquiry?[order?'Заказ':'Заявка',details].filter(Boolean).join(' · '):item.city;
    return `<button class="row" ${editAttrs}>
        ${art?`<img src="${esc(item.image)}" alt="" loading="lazy">`:enquiry?`<span class="symbol">${icon(order?3:4)}</span>`:`<span class="year">${esc(item.year)}</span>`}
        <span class="grow"><b>${art&&item.featured?'★ ':''}${esc(item.ru)}</b><small>${esc(subtitle)}</small></span>
        ${item.status?pill(item,key):''}${icon(12)}
    </button>`;
}

function dashboard(){
    const stats=[
        ['Всего картин',db.art.length,1,1],
        ['В наличии',db.art.filter(w=>w.status==='available').length,1,13],
        ['Продано',db.art.filter(w=>w.status==='sold').length,2,2],
        ['Новые обращения',badges('orders')+badges('requests'),4,4]
    ];
    const recent=db.art.filter(w=>w.status!=='sold').sort((a,b)=>b.year-a.year).slice(0,4);
    return `<div class="stats">${stats.map(([label,n,p,i],j)=>`
        <button data-stat="${j}" data-page="${p}"><span><small>${label}</small><strong>${n}</strong></span>
        <span class="symbol">${icon(i)}</span></button>`).join('')}</div>
        <section class="collection"><div class="bar"><h2>Последние работы</h2>${button('Все картины',1)}</div>
        ${recent.length?`<div class="gallery">${recent.map(artworkCard).join('')}</div>`:empty}</section>
        <div class="columns">
            <section class="panel">
                <div class="bar"><h2>Обращения</h2><button class="link" data-page="4" data-inbox>Все обращения <span aria-hidden="true">→</span></button></div>
                ${inbox().slice(0,3).map(r=>row(r,db.orders.includes(r)?'orders':'requests')).join('')||empty}
            </section>
            <section class="panel">
                <div class="bar"><h2>Выставки</h2>${button('Все выставки',6)}</div>
                ${db.events.slice(0,3).map(e=>row(e,'events')).join('')||empty}
            </section>
        </div>`;
}

function options(values,current){
    return Object.entries(values).map(([k,label])=>`<option value="${k}" ${k===current?'selected':''}>${label}</option>`).join('');
}

let gridMode=true;
try {gridMode=localStorage.getItem('apiev-layout')!=='list';}catch{}
function listControls(key){
    const cases=[3,4].includes(page);
    return `${cases?'<div id="stages"></div>':''}
        <div class="tools">
        <label class="search">${icon(11)}<input id="search" type="search" placeholder="${cases?'Поиск по теме или клиенту':'Поиск'}" aria-label="Поиск"></label>
        <select aria-label="Статус" id="filter" ${[2,3,4,6].includes(page)?'hidden':''}><option value="">Все статусы</option>${options(statuses(key))}</select>
        ${key==='art'?`<select id="category" aria-label="Категория"><option value="">Все категории</option>${options(categories)}</select>
        <select id="sort" aria-label="Сортировка"><option value="">По умолчанию</option><option value="title">По названию</option><option value="year">Сначала новые</option><option value="low">Сначала дешевле</option><option value="high">Сначала дороже</option></select>
        <div class="switch"><button data-layout="grid" aria-label="Карточки">${icon(0)}</button><button data-layout="list" aria-label="Список">${icon(10)}</button></div>`:''}
        </div>
        <div class="results"><span id="count" role="status"></span>
        ${key==='art'?'<label class="check"><input id="favorites" type="checkbox">Избранное</label>':''}
        <button id="reset" class="link" hidden>Сбросить всё</button></div>
        <section id="rows"></section>`;
}
const normalize=value=>value.toLowerCase().replaceAll('ё','е').trim();
function list(){
    const key=keys[page];
    const query=normalize($('#search').value);
    const status=$('#filter').value;
    const category=$('#category')?.value;
    const source=combined?[...db.orders,...db.requests]:db[key];
    const records=page===2?source.filter(item=>item.status==='sold'):source;
    const found=records.filter(item=>{
        if(category&&item.category!==category) return false;
        if($('#favorites')?.checked&&!item.featured) return false;
        const text=[item.ru,item.kg,item.en,item.year,item.city,item.client,item.contact,item.note,item.medium,item.size,item.priceUSD,item.story,item.meaning,categories[item.category]].join(' ');
        return normalize(text).includes(query);
    });
    if($('#stages')){
        const labels=combined?{fresh:'Новые',active:'В работе',done:'Завершённые'}:statuses(key);
        $('#stages').innerHTML=Object.entries({'':'Все',...labels}).map(([value,label])=>
            `<button data-stage="${value}" aria-pressed="${value===status}">${label} <b>${found.filter(r=>!value||r.status===value).length}</b></button>`).join('');
    }
    const items=found.filter(r=>!status||r.status===status);
    const sort=$('#sort')?.value;
    if(sort==='title') items.sort((a,b)=>a.ru.localeCompare(b.ru,'ru'));
    if(sort==='year') items.sort((a,b)=>b.year-a.year);
    if(sort==='low'||sort==='high') items.sort((a,b)=>{
        if(!a.priceUSD||!b.priceUSD) return Number(!a.priceUSD)-Number(!b.priceUSD);
        return (a.priceUSD-b.priceUSD)*(sort==='low'?1:-1);
    });
    $('#count').textContent='Показано '+items.length+' из '+records.length;
    $('#reset').hidden=!(query||sort||category||status||$('#favorites')?.checked);
    document.querySelectorAll('[data-layout]').forEach(btn=>btn.setAttribute('aria-pressed',(btn.dataset.layout==='grid')===gridMode));
    const cards=key==='art'&&gridMode&&items.length;
    $('#rows').className=cards?'gallery':'panel';
    $('#rows').innerHTML=items.map(item=>cards?artworkCard(item):row(item,combined&&db.orders.includes(item)?'orders':key)).join('') ||
        `<div class="empty">${records.length?'Ничего не найдено. Измените запрос или сбросьте фильтры.':page===2?'Здесь появятся картины со статусом «Продано».':'Здесь пока нет записей'}</div>`;
}

function renderNavigation(){
    $('nav').innerHTML=names.map((name,i)=>{
        const count=[3,4].includes(i)?badges(keys[i]):0;
        const group={1:'Галерея',3:'Обращения',5:'Сайт'}[i];
        return `${group?`<div class="group">${group}</div>`:''}
            <button ${i===page&&!combined?'aria-current="page"':''} data-page="${i}">${icon(i)}${name}
            ${count?`<span class="badge" title="Новые">${count}</span>`:''}</button>`;
    }).join('');
}

function render(filter=''){
    const title=combined?'Обращения':names[page];
    document.title=title+' · '+db.bio[0].ru;
    $('#studio').textContent=studio();
    $('.profile img').src=portrait();
    $('#artist').textContent=db.bio[0].ru;
    showMenu(false);
    renderNavigation();
    const key=keys[page];
    const label=combined?'':['Добавить картину','Добавить картину','','Добавить заказ','Добавить заявку','Редактировать','Добавить выставку',''][page];
    const heading=`<div class="top"><button id="menu" aria-controls="sidebar" aria-label="Меню" aria-expanded="false">${icon(9)}</button>
        <h1>${title}</h1>${label?`<button class="primary" id="add">${page===5?'':icon(8)}${label}</button>`:''}</div>`;
    let content;
    if(page===0) content=dashboard();
    else if(page===5) content=profileCard();
    else if(page===7) content=settingsCards();
    else content=listControls(key);
    const help={
        3:'Подтверждённые заказы на покупку или создание картины.',
        4:combined?'Заявки и заказы в одном списке.':'Когда клиент подтвердит покупку, перенесите заявку в заказы.',
    };
    $('#content').innerHTML=heading+(help[page]?`<p class="hint">${help[page]}</p>`:'')+content;
    $('#menu').onclick=()=>showMenu(true);
    if(page===7){
        $('#editProfile').onclick=()=>edit('bio',0);
        $('#editContacts').onclick=()=>edit('settings',0);
    }
    if($('#rows')){
        $('#filter').value=filter;
        $('#search').oninput=list;
        document.querySelectorAll('.tools select,#favorites').forEach(control=>control.onchange=list);
        $('#reset').onclick=()=>{
            document.querySelectorAll('.tools input,.tools select').forEach(control=>control.value='');
            if($('#favorites')) $('#favorites').checked=false;
            list();
            $('#search').focus();
        };
        list();
    }
    if($('#add')) $('#add').onclick=()=>edit(key||'art',page===5?0:-1);
}

function notify(message){
    $('#notice').textContent=message;
    clearTimeout(timer);
    timer=setTimeout(()=>$('#notice').textContent='',3500);
}

async function commit(next,message='Сохранено'){
    if(saving) return false;
    saving=true;
    form.inert=true;
    try {
        await recordsStore.write(next);
    } catch(err) {
        const error=err.name==='Error'?err.message:'Не удалось сохранить. Проверьте свободное место и доступ браузера к хранилищу.';
        if(modal.open) $('#error').textContent=error;
        else notify(error);
        return false;
    } finally {
        saving=false;
        form.inert=false;
    }
    db=next;
    if(modal.open) modal.close();
    if($('#rows')) {renderNavigation();list();}
    else render();
    notify(message);
    return true;
}

function edit(key,index) {
    const existing=index>=0;
    const item=existing?db[key][index]:{};
    const originalImage=key==='bio'?portrait():item.image;
    let image=originalImage;
    const field=(k,label,type='text',attrs='')=>`<label>${label}<input type="${type}" name="${k}" value="${esc(item[k])}" ${attrs}></label>`;
    const area=(k,label)=>`<label>${label}<textarea name="${k}">${esc(item[k])}</textarea></label>`;
    const select=(k,label,values)=>`<label>${label}<select name="${k}">${options(values,item[k])}</select></label>`;
    const year=field('year','Год','number','required min="1000" max="2200"');
    let fields='';
    if(key==='settings'){
        fields=field('email','Почта','email')+field('phone','Телефон','tel')+field('instagram','Instagram','url')+field('whatsapp','WhatsApp','url');
    } else {
        fields=field('ru',key==='bio'?'Имя художника':key==='orders'||key==='requests'?'Тема':'Название на русском','text','required pattern=".*\\S.*"');
        if(key==='art'||key==='events') fields+='<div class="pair">'+field('kg','Кыргызча')+field('en','English')+'</div>'+year;
        if(key==='bio'){
            fields+=`<img class="photo avatar" src="${esc(portrait())}" alt="Фото профиля">
                <label>Фото профиля · JPG, PNG или WebP до 12 МБ<input id="upload" type="file" accept="image/jpeg,image/png,image/webp"></label>
                ${field('studio','Название мастерской','text','placeholder="'+esc(studio())+'"')}
                <small>Оставьте поле пустым, чтобы использовать имя художника.</small>`;
        }
        if(key==='art'){
            fields+=`<img class="photo" alt="Изображение картины" ${item.image?'src="'+esc(item.image)+'"':'hidden'}>
                <label>Фотография · JPG, PNG или WebP до 12 МБ<input id="upload" type="file" accept="image/jpeg,image/png,image/webp" ${existing?'':'required'}></label>`;
            fields+=field('priceUSD','Цена в долларах США','number','min="1" step="0.01"')+field('size','Размер в см, например 90 × 70','text','required pattern=".*\\S.*"')+field('medium','Материал')+select('category','Категория',categories)+area('story','История картины')+area('meaning','Смысл произведения');
            fields+='<label><input type="checkbox" name="featured" '+(item.featured?'checked':'')+'> В избранное</label>';
        } else if(key==='events') fields+=field('city','Город','text','required pattern=".*\\S.*"');
        else {
            if(['orders','requests'].includes(key)) fields+=field('client','Имя клиента')+field('contact','Телефон, почта или мессенджер');
            if(key==='orders') fields+='<div class="pair">'+field('amount','Сумма заказа, $','number','min="0" step="0.01"')+field('deadline','Срок выполнения','date')+'</div>';
            fields+=area('note',key==='bio'?'Биография':'Сообщение');
        }
        if(Object.keys(statuses(key)).length) fields+=select('status','Статус',statuses(key));
    }
    const title={art:'Картина',orders:'Заказ',requests:'Заявка',bio:'Профиль художника',events:'Выставка',settings:'Контакты'}[key];
    form.innerHTML=`<div class="bar"><h2 id="dialogTitle">${title}</h2><button type="button" id="close" aria-label="Закрыть">✕</button></div>
        <div class="fields">${fields}
        ${key==='requests'&&existing?'<button type="button" id="convert">Перенести в заказы</button>':''}
        </div><footer><div id="error" class="danger" role="alert"></div>
        ${existing&&!['bio','settings'].includes(key)?`<button class="danger" id="remove" type="button" aria-label="Удалить">${icon(14)}<span>Удалить</span></button>`:''}
        <button type="button" id="cancel">Отмена</button><button type="submit" class="primary">Сохранить</button></footer>`;
    if(key==='settings'){
        for(const name of ['instagram','whatsapp']) form.elements[name].pattern='https?://.+';
    }
    if($('#convert')) $('#convert').onclick=()=>{
        if(form.reportValidity()) transfer(index,{...item,...readFields()});
    };
    function readFields(){
        return Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,value.trim()]));
    }
    const snapshot=()=>JSON.stringify([...new FormData(form)]);
    const original=snapshot();
    const dirty=()=>snapshot()!==original||image!==originalImage||upload?.disabled;
    function requestClose(){
        if(!saving && (!dirty()||confirm('Закрыть без сохранения изменений?'))) modal.close();
    }
    function warn(event){
        if(modal.open && dirty()){event.preventDefault();event.returnValue='';}
    }
    window.addEventListener('beforeunload',warn);
    modal.addEventListener('close',()=>window.removeEventListener('beforeunload',warn),{once:true});
    modal.oncancel=event=>{event.preventDefault(); requestClose();};
    $('#close').onclick=$('#cancel').onclick=requestClose;
    if($('#remove')) $('#remove').onclick=()=>{
        if(!confirm('Удалить запись «'+item.ru+'»?')) return;
        const next=structuredClone(db);
        next[key].splice(index,1);
        commit(next,'Запись удалена');
    };
    const upload=$('#upload');

    if(upload) upload.onchange=async()=>{
        const file=upload.files[0];
        const save=form.querySelector('[type=submit]');
        const picture=form.querySelector('img');
        $('#error').textContent='';
        if(!file) return;
        save.disabled=upload.disabled=true;
        try {
            if(file.size>12000000 || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error();
            const reader=new FileReader();
            const result=await new Promise((resolve,reject)=>{
                reader.onload=()=>resolve(reader.result);
                reader.onerror=reject;
                reader.readAsDataURL(file);
            });
            const candidate=new Image();
            candidate.src=result;
            await candidate.decode();
            if(!upload.isConnected) return;
            picture.src=result;
            image=result;
            upload.required=false;
            picture.hidden=false;
        } catch {
            upload.value='';
            upload.required=!image;
            if(upload.isConnected) $('#error').textContent='Выберите исправное фото JPG, PNG или WebP до 12 МБ.';
        } finally {save.disabled=upload.disabled=false;}
    };
    form.onsubmit=event=>{
        event.preventDefault();
        if ($('#upload')?.disabled) return;
        const updated={...item,...readFields()};
        if(key==='bio'){
            updated.image=image;
            updated.studio=updated.studio.trim();
        }

        if(updated.year) updated.year=Number(updated.year);
        if(key==='art'){
            updated.image=image;
            updated.title={ru:updated.ru,kg:updated.kg,en:updated.en};
            updated.priceUSD=Number(updated.priceUSD)||null;
            updated.featured=form.elements.featured.checked;
            updated.id=item.id||db.art.reduce((id,w)=>Math.max(id,w.id),0)+1;
        }
        const next=structuredClone(db);
        if(existing) next[key][index]=updated;
        else next[key].unshift(updated);
        if(key==='events') next.events.sort((a,b)=>b.year-a.year);
        commit(next);
    };
    modal.showModal();
    modal.scrollTop=0;
}

async function transfer(index,updated){
    if(!confirm('Перенести заявку в заказы со статусом «В работе»?')) return;
    const next=structuredClone(db);
    next.requests.splice(index,1);
    next.orders.unshift({...updated,status:'active'});
    if(await commit(next,'Заявка перенесена в заказы')) navigate(3);
}

function showMenu(open){
    const visible=open&&mobile.matches;
    $('aside').classList.toggle('open',visible);
    $('main').inert=visible;
    $('#shade').hidden=!visible;
    document.body.classList.toggle('drawer',visible);
    $('#menu')?.setAttribute('aria-expanded',visible);
    if(visible) $('#closeMenu').focus();
}
function closeMenu(){
    showMenu(false);
    $('#menu')?.focus();
}
$('#closeMenu').onclick=$('#shade').onclick=closeMenu;
mobile.addEventListener('change',()=>showMenu(false));
document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!$('#shade').hidden) closeMenu();
});

function navigate(target,all=false,filter='',push=true){
    page=target;
    combined=all;
    if(push){
        const hash='#'+(all?'inbox':routes[page])+(filter?'/'+filter:'');
        if(location.hash!==hash) history.pushState(null,'',hash);
    }
    render(filter);
    window.scrollTo(0,0);
}
function route(){
    const [slug,status]=location.hash.slice(1).split('/');
    const all=slug==='inbox';
    const selected=all?4:Math.max(0,routes.indexOf(slug));
    const filter=(all&&status==='fresh'||selected===1&&status==='available')?status:'';
    navigate(selected,all,filter,false);
}

document.addEventListener('click',event=>{
    const target=event.target.closest('button');
    if(!target||saving||!db) return;
    const action=target.dataset;
    if(action.layout){
        gridMode=action.layout==='grid';
        try {localStorage.setItem('apiev-layout',action.layout);}catch{}
        list();
    }
    if(action.stage!==undefined){
        $('#filter').value=action.stage;
        list();
        $('#stages [aria-pressed=true]').focus();
    }
    if(action.transfer!==undefined){
        const i=Number(action.transfer);
        transfer(i,db.requests[i]);
    }
    if(action.advance){
        const next=structuredClone(db);
        const record=next[action.advance][action.index];
        record.status=record.status==='active'?'done':'active';
        commit(next,statuses(action.advance)[record.status]);
    }
    if(action.key) edit(action.key,Number(action.index));
    if(action.page!==undefined){
        navigate(Number(action.page),action.stat==='3'||action.inbox!==undefined,
            action.stat==='1'?'available':action.stat==='3'?'fresh':'');
    }
});
async function init(){
    try {
        const saved=await recordsStore.read();
        db=saved?checkedRecords(saved):structuredClone(initial);
        if(db.bio[0].studio===undefined&&db.bio[0].ru===initial.bio[0].ru) db.bio[0].studio=initial.bio[0].studio;
    } catch {
        $('#content').innerHTML='<h1>Не удалось открыть записи</h1><p>Проверьте доступ к данным браузера и обновите страницу. Исходные данные не изменены.</p>';
        return;
    }
    window.addEventListener('hashchange',route);
    route();
}
init();
