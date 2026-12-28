'use strict';

// Один снимок на транзакцию. Номер версии защищает от перезаписи из другой вкладки.
const recordsStore = (() => {
    const legacyKey = 'apiev-admin-demo-v1';
    let connection, revision = 0;
    let fallback = false, legacy = null;
    function open() {
        return new Promise((resolve,reject)=>{
            const req = indexedDB.open('apiev-workshop',1);
            req.onupgradeneeded = () => req.result.createObjectStore('snapshots');
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }
    function snapshot(next) {
        return new Promise((resolve,reject)=>{
            const transaction = connection.transaction('snapshots',next?'readwrite':'readonly');
            const store = transaction.objectStore('snapshots');
            const req = store.get('current');
            let result, conflict;
            req.onsuccess = () => {
                result = req.result;
                if(!next) return;
                if((result?.revision ?? 0)!==revision) {
                    conflict = new Error('Записи изменены в другой вкладке. Обновите страницу перед сохранением.');
                    transaction.abort();
                    return;
                }
                result = {revision:revision+1,data:next};
                store.put(result,'current');
            };
            transaction.oncomplete = () => {
                revision = result?.revision ?? 0;
                resolve(result?.data);
            };
            transaction.onabort = () => reject(conflict || transaction.error || new Error());
        });
    }
    async function read() {
        try {connection = await open();}
        catch {fallback=true;}
        if(!fallback) {
            const current = await snapshot();
            if(current) return current;
        }
        legacy = localStorage.getItem(legacyKey);
        return legacy ? JSON.parse(legacy) : null;
    }
    async function write(next) {
        if(!fallback) return snapshot(next);
        if(localStorage.getItem(legacyKey)!==legacy) throw new Error('Записи изменились. Обновите страницу.');
        const value=JSON.stringify(next);
        localStorage.setItem(legacyKey,value);
        legacy=value;
    }
    return {read,write};
})();

// Отбираем только поля схемы и локальные изображения. Исключаем внешние адреса ресурсов.
function checkedRecords(source){
    const schema={
        art:'ru en kg year medium size story meaning category priceUSD status image featured id',
        orders:'ru note contact client amount deadline status',
        requests:'ru note contact client status',
        events:'ru kg en city year',
        bio:'ru note image studio',
        settings:'email phone whatsapp instagram'
    };
    // Сохраняем данные прежних разделов при обновлении записей.
    const result={...source};
    function check(ok){if(!ok) throw new Error('Неверный формат данных');}
    for(const [key,fields] of Object.entries(schema)){
        const rows=source?.[key];
        check(Array.isArray(rows));
        if(key==='bio'||key==='settings') check(rows.length===1);
        result[key]=rows.map(row=>{
            check(row && typeof row==='object' && !Array.isArray(row));
            const copy={};
            for(const field of fields.split(' ')){
                const value=row[field];
                if(value==null) continue;
                if(field==='featured') check(typeof value==='boolean');
                else if(['id','year','priceUSD','amount'].includes(field)){
                    check(['string','number'].includes(typeof value) && Number.isFinite(Number(value)) && Number(value)>=0);
                } else check(typeof value==='string');
                copy[field]=value;
            }
            if(key!=='settings') check(copy.ru?.trim());
            if(fields.includes('status')) check(Object.hasOwn(statuses(key),copy.status));
            if(fields.includes('year')) check(Number.isInteger(+copy.year) && +copy.year>=1000 && +copy.year<=2200);
            if(copy.image) check(/^images\/(artist|artwork-0[1-8])\.png$/.test(copy.image) ||
                (/^data:image\/(jpeg|png|webp);base64,/.test(copy.image) && !/[^A-Za-z0-9+/=]/.test(copy.image.split(',').slice(1).join(','))));
            if(key==='art'){
                check(copy.image && Object.hasOwn(categories,copy.category) && Number.isSafeInteger(+copy.id));
                copy.title={ru:copy.ru,kg:copy.kg||'',en:copy.en||''};
            }
            return copy;
        });
    }
    return result;
}
