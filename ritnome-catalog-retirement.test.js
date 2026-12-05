// Catalog (2026-11-29 product direction): exactly the La Isla experiences and LeLoLai Letras are offered (plus the two Naipes Boricuas games, Solitario Boricua and Parejas Boricuas, 2026-12-01); every retired and paused
// definition is kept, so reports and Mi Trayectoria still read their names and categories. No athlete origin is offered or launchable.
'use strict';
const catalog=require('./ritnome-activity-catalog');
let pass=0,fail=0;const ok=(c,n)=>{if(c){pass++;console.log('✔ '+n)}else{fail++;console.log('✘ FAIL '+n)}};
const ACTIVE=['isla-recuerda','isla-repite','isla-reconoce','isla-encadena','lelolai-letras'];
const RETIRED=['conga-party','la-marquesina','solitario-boricua','la-isla','reaction-speed','encadena','swipe-it','reactific','recall','recognition','replay','the-fortress','the-reset'],PAUSED=['zona','zona-roja'];
const on=catalog.activities.filter(a=>a.available).map(a=>a.key);
ok(on.length===12&&ACTIVE.every(k=>on.includes(k))&&on.includes('solitario-naipes')&&on.includes('parejas-boricuas')&&on.includes('mayor-o-menor')&&['cine-lelolai','cine-parejas','cine-focus40','cine-reflex'].every(k=>on.includes(k)),'exactly twelve are available: the four La Isla experiences, LeLoLai Letras, the three Naipes Boricuas games and the four Cinematic Collection games');
ok(['solitario-naipes','parejas-boricuas'].every(k=>catalog.byKey.get(k).category==='naipes')&&catalog.byKey.get('parejas-boricuas').path==='/naipes-parejas.html'&&catalog.byKey.get('parejas-boricuas').mode==='individual','Parejas Boricuas sits beside Solitario Boricua under Naipes Boricuas'); 
ok(on.every(k=>catalog.byKey.get(k).origin==='https://ritnome.com'),'every available experience is a Ritnome page (no athlete origin offered)');
ok(['isla-recuerda','isla-repite','isla-reconoce','isla-encadena'].every(k=>{const a=catalog.byKey.get(k);return a.path==='/isla-juegos.html?modo='+k.slice(5)&&a.category==='art'}),'La Isla experiences launch the shared page in their own mode, category art');
ok(catalog.activities.filter(a=>a.flagship).map(a=>a.key).join()==='isla-recuerda','one flagship: La Isla · Recuerda (Today\'s Session warm-up)');
ok(RETIRED.every(k=>{const a=catalog.byKey.get(k);return a&&a.available===false&&a.retired===true}),'the thirteen retired activities are unavailable and marked retired');
ok(PAUSED.every(k=>{const a=catalog.byKey.get(k);return a&&a.available===false&&!a.retired}),'Zona and Zona Roja stay paused (not retired)');
ok(catalog.activities.length===27&&new Set(catalog.activities.map(a=>a.key)).size===27,'no activity definition was deleted (16 kept, 4 + 1 + 1 + 1 + 4 added)');
ok(['cine-lelolai','cine-parejas','cine-focus40','cine-reflex'].every(k=>catalog.byKey.get(k)&&catalog.byKey.get(k).category==='cine'),'the four Cinematic Collection activities are defined');
{const o=catalog.byKey.get('solitario-boricua'),n=catalog.byKey.get('solitario-naipes');ok(o.retired&&!o.available&&/clásico/.test(o.es)&&/classic/.test(o.en)&&n.available&&!n.retired&&n.es==='Solitario Boricua'&&n.category==='naipes','the original solitaire stays retired under a distinguishable name; the Naipes Boricuas solitaire is a new key (history not merged)');}
ok(RETIRED.concat(PAUSED).every(k=>{const a=catalog.byKey.get(k);return a.es&&a.en&&a.category&&a.origin&&a.path}),'retired and paused definitions keep name, category, origin and path (history stays readable)');
ok(catalog.byKey.get('encadena').es==='Encadena (congas)'&&catalog.byKey.get('isla-encadena').es==='La Isla · Encadena','the original conga Encadena is named apart from the new artwork Encadena in past reports');
ok(Object.keys(catalog.categories).join()==='rhythm,recreation,reaction,memory,art,naipes,cine','report category keys unchanged, art, naipes and cine appended (past reports do not regroup)');
console.log('Catalog retirement: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0);
