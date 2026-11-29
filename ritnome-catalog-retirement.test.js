// Catalog retirement (2026-11-29): exactly the seven approved experiences are offered; retired and paused definitions are kept,
// so reports and Mi Trayectoria still read their names and categories. No athlete origin is offered or launchable.
'use strict';
const assert=require('node:assert/strict');
const catalog=require('./ritnome-activity-catalog');
let pass=0,fail=0;const ok=(c,n)=>{if(c){pass++;console.log('✔ '+n)}else{fail++;console.log('✘ FAIL '+n)}};
const SEVEN=['conga-party','lelolai-letras','la-marquesina','solitario-boricua','la-isla','reaction-speed','encadena'];
const RETIRED=['swipe-it','reactific','recall','recognition','replay','the-fortress','the-reset'],PAUSED=['zona','zona-roja'];
const on=catalog.activities.filter(a=>a.available).map(a=>a.key);
ok(on.length===7&&SEVEN.every(k=>on.includes(k)),'exactly the seven approved experiences are available');
ok(on.every(k=>catalog.byKey.get(k).origin==='https://ritnome.com'),'every available experience is a Ritnome page (no athlete origin offered)');
ok(RETIRED.every(k=>{const a=catalog.byKey.get(k);return a&&a.available===false&&a.retired===true}),'the seven retired activities are unavailable and marked retired');
ok(PAUSED.every(k=>{const a=catalog.byKey.get(k);return a&&a.available===false&&!a.retired}),'Zona and Zona Roja stay paused (not retired)');
ok(catalog.activities.length===16&&new Set(catalog.activities.map(a=>a.key)).size===16,'no activity definition was deleted (16 kept)');
ok(RETIRED.concat(PAUSED).every(k=>{const a=catalog.byKey.get(k);return a.es&&a.en&&a.category&&a.origin&&a.path}),'retired and paused definitions keep name, category, origin and path (history stays readable)');
ok(Object.keys(catalog.categories).join()==='rhythm,recreation,reaction,memory','report category keys unchanged (past reports do not regroup)');
console.log('Catalog retirement: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0);
