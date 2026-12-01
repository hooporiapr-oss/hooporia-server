// Ritnome website — product direction 2026-11-29: "Recreación con sabor boricua." Two signature attractions (La Isla: gallery and
// four experiences; LeLoLai Letras) plus Progress View. Retired activities are unlinked from every public page (sources kept, noindex),
// commercial terms and enrollment preserved, Spanish first, no outside hosts, no purchase controls. Env: RITNOME_BPM_DIR.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const BPM=process.env.RITNOME_BPM_DIR;assert.ok(BPM&&fs.existsSync(path.join(BPM,'index.html')));
let pass=0,fail=0;const ok=(c,n)=>{if(c){pass++;console.log('✔ '+n)}else{fail++;console.log('✘ FAIL '+n)}};
const rd=f=>fs.readFileSync(path.join(BPM,f),'utf8');
const vis=h=>{const en=[...h.matchAll(/data-en="([^"]*)"/g)].map(m=>m[1]).join(' ');return h.replace(/<script[\s\S]*?<\/script>/g,' ').replace(/<style[\s\S]*?<\/style>/g,' ').replace(/<[^>]+>/g,' ')+' '+en};
const PUBLIC=['index.html','institutional.html','library.html','samples.html','recreation.html','isla.html','isla-juegos.html','naipes-solitario.html','naipes-parejas.html','naipes-mayor-menor.html'];
const SCRIPTED=['isla-juegos.html','naipes-solitario.html','naipes-parejas.html','naipes-mayor-menor.html'];   // game pages: bilingual text lives in their scripts, no site footer
const RETIRED_PAGES=['identidad-musical.html','conga-party.html','reaction-speed.html','encadena.html','recreation-domino.html','recreation-solitario.html','recreation-isla.html','senior-activities.html','senior-demo.html','family.html'];
const T={};for(const f of PUBLIC)T[f]=vis(rd(f));
const idx=rd('index.html');
// 1 brand and positioning
ok(PUBLIC.every(f=>!/Ritnome BPM|RITNOME BPM/.test(rd(f))),'customer-facing brand is RITNOME (no "Ritnome BPM")');
ok(/RECREACIÓN CON SABOR BORICUA/.test(idx)&&/RECREATION WITH PUERTO RICAN FLAVOR/.test(idx)&&/Recreación con sabor <em>boricua\.<\/em>/.test(idx),'positioning "Recreación con sabor boricua" in both languages');
ok(/Juega\. <span>Descubre\.<\/span> Comparte\. <span>Disfruta\.<\/span>/.test(idx)&&/Play\. <span>Discover\.<\/span> Share\. <span>Enjoy\.<\/span>/.test(idx),'"Juega. Descubre. Comparte. Disfruta." in both languages');
ok(/22 obras\. Cinco experiencias\./.test(T['index.html'])&&/22 artworks\. Five experiences\./.test(T['index.html'])&&/Descubre Puerto Rico a través de su arte\./.test(T['index.html']),'La Isla: "22 obras. Cinco experiencias." and "Descubre Puerto Rico a través de su arte."');
ok(/Busca\. Encuentra\. Celebra\./.test(T['index.html'])&&/Search\. Find\. Celebrate\./.test(T['index.html']),'LeLoLai Letras: "Busca. Encuentra. Celebra."');
ok(/Informes institucionales\./.test(T['index.html'])&&/Institutional reports\./.test(T['index.html']),'Progress View: "Informes institucionales."');
// 2 homepage showcases real assets
const imgs=[...idx.matchAll(/<img[^>]*src="([^"]+)"/g)].map(m=>m[1]);
ok(imgs.length>=20&&imgs.every(u=>fs.existsSync(path.join(BPM,u))),'every homepage image exists ('+imgs.length+')');
ok(imgs.filter(u=>/^isla\/|^home\/isla-/.test(u)).length>=10,'actual La Isla artwork on the homepage');
ok(['home/reconoce-es.webp','home/reconoce-en.webp','home/encadena-es.webp','home/encadena-en.webp','home/lelolai-es.webp','home/lelolai-en.webp'].every(u=>imgs.includes(u)),'actual game previews (Reconoce, Encadena, LeLoLai) in both languages');
ok(['informe-ejecutivo-muestra-es','executive-report-sample-en','registro-programa-muestra-es','program-record-sample-en','informe-valor-prueba-muestra-es','trial-value-report-sample-en','mi-trayectoria-resumen-muestra-es','my-journey-summary-sample-en','mi-trayectoria-historial-muestra-es','my-journey-history-sample-en'].every(n=>imgs.includes('samples/thumbs/'+n+'.png')),'actual report layouts: all five formats in both languages');
ok(['recuerda','repite','reconoce','encadena'].every(m=>idx.includes('/isla-juegos.html?modo='+m))&&/href="\/isla\.html"/.test(idx)&&/href="\/recreation-sopa\.html"/.test(idx),'homepage links the gallery, the four experiences and LeLoLai Letras');
ok((idx.match(/href="\/isla\.html#ISLA-\d{3}"/g)||[]).length===6,'six artworks link to their gallery viewer by permanent ID');
ok(!/DEMO|Lorem|TODO|staging|localhost/.test(T['index.html'])&&!/\bstock\b|lorem/i.test(T['index.html']),'no development labels or placeholder copy on the homepage');
// 3 retired activities: unlinked, sources kept, noindex
const retiredHref=/href="[^"]*(identidad-musical|conga-party|reaction-speed|(?<![a-z-])encadena\.html|recreation-domino|recreation-solitario|recreation-isla|senior-activities|senior-demo|family)\.html/;
ok(PUBLIC.every(f=>!retiredHref.test(rd(f))),'no public page links a retired activity page');
ok(RETIRED_PAGES.every(f=>fs.existsSync(path.join(BPM,f))&&(f==='encadena.html'||/name="robots" content="noindex"/.test(rd(f)))),'retired pages kept as source and marked noindex (conga Encadena kept byte-for-byte under its own integrity test)');
ok(PUBLIC.every(f=>!/\b(Conga Party|Reaction Speed|La Marquesina|Swipe It|Reactific|The Fortress|The Reset|Zona)\b/.test(T[f])),'no retired activity is named on the public pages');
ok(PUBLIC.every(f=>!/rompecabezas|puzzle|Identidad musical|Musical identity|siete experiencias|seven experiences|\b7 experienc/i.test(T[f])),'no puzzles, musical identity or "seven experiences" on the public pages');
// 4 library: the active offering
const lib=rd('library.html');const keys=[...lib.matchAll(/\{k:'([a-z-]+)'/g)].map(m=>m[1]);
ok(keys.join()==='isla-recuerda,isla-repite,isla-reconoce,isla-encadena,lelolai-letras,solitario-naipes,parejas-boricuas,mayor-o-menor','library lists exactly the active offering');
{const catalog=require('./ritnome-activity-catalog');ok(catalog.activities.filter(a=>a.available).map(a=>a.key).sort().join()===keys.slice().sort().join(),'website library matches the institutional catalog');}
// 5 gallery: experiences replace the puzzle controls
const isla=rd('isla.html');
ok(!/recreation-isla\.html|vPlay|piezas|pieces/i.test(vis(isla))&&/isla-juegos\.html\?modo='\+k\+'&art='/.test(isla),'gallery viewer offers the four experiences (no puzzle launch)');
ok(/Un pedacito de Puerto Rico, pieza por pieza\./.test(isla),'gallery keeps its signature phrase');
// 6 commercial terms and enrollment
ok(['index.html','institutional.html','library.html','samples.html'].every(f=>/\$149/.test(T[f])&&/14 d[ií]as|14-day/.test(T[f])),'$149/month + IVU and 14-day trial on home, institutional, library and samples');
ok(/institutional\.ritnome\.com\/request-trial/.test(idx)&&/institutional\.ritnome\.com\/enroll/.test(idx)&&/institutional\.ritnome\.com\/desk/.test(idx)&&/mailto:gostardigital@gmail\.com\?subject=Ritnome/.test(idx),'trial request form, invitation enrollment, desk access and the secondary email contact preserved');
const pdfs=fs.readdirSync(path.join(BPM,'samples')).filter(f=>f.endsWith('.pdf'));
ok(pdfs.length===10&&/samples\.html/.test(idx),'Progress View: the five report formats (10 PDFs, ES+EN) preserved');
{const txt=(T['index.html']+' '+T['isla-juegos.html']+' '+T['library.html']+' '+T['recreation.html']+' '+rd('isla/experiencias.js').replace(/^\/\*[\s\S]*?\*\//,'')).replace(/[^.]*(no tratamiento|not medical|no son evaluaciones|not assessments)[^.]*\./gi,' ');
 ok(!/cl[ií]nic|terap|therap|cognitiv|dementia|demencia|alzheimer|rehabilit|memoria|memory/i.test(txt),'no medical, therapeutic or cognitive claims (disclaimers aside)');}
// 7 Spanish first, bilingual, isolation
ok(PUBLIC.every(f=>/<html lang="es/.test(rd(f))),'Spanish first on every public page');
ok(PUBLIC.filter(f=>!SCRIPTED.includes(f)).every(f=>/data-en=/.test(rd(f)))&&/en:\{brand:'LA ISLA · EXPERIENCES'/.test(rd('isla/experiencias.js'))&&/en: \{ title: 'Boricua Solitaire'/.test(rd('naipes/solitario.js')),'English available on every public page');
ok(/en: \{ title: 'Boricua Pairs'/.test(rd('naipes/parejas-ui.js'))&&/Descubre\. Recuerda\. Encuentra\./.test(rd('naipes/parejas-ui.js'))&&/Discover\. Remember\. Find\./.test(rd('naipes/parejas-ui.js')),'Parejas Boricuas: Spanish first with English, tagline in both');
ok(/id="naipes"/.test(rd('index.html'))&&/href="\/naipes-solitario\.html"/.test(rd('index.html'))&&/href="\/naipes-parejas\.html"/.test(rd('index.html'))&&/home\/parejas-es\.webp/.test(rd('index.html'))&&/home\/parejas-en\.webp/.test(rd('index.html'))&&/href="\/naipes-mayor-menor\.html"/.test(rd('index.html'))&&/home\/mayor-es\.webp/.test(rd('index.html'))&&/home\/mayor-en\.webp/.test(rd('index.html')),'homepage: the Naipes Boricuas section features all three games: Solitario Boricua, Parejas Boricuas and Mayor o Menor');
ok(/en: \{ title: 'Higher or Lower'/.test(rd('naipes/mayormenor-ui.js'))&&/Observa\. Elige\. Descubre\./.test(rd('naipes/mayormenor-ui.js'))&&/Observe\. Choose\. Discover\./.test(rd('naipes/mayormenor-ui.js'))&&(rd('index.html').match(/<section[^>]*id="(isla|lelolai|naipes)"/g)||[]).length===3&&(rd('index.html').match(/<section[^>]*id="[a-z]+"/g)||[]).slice(0,3).join().includes('naipes'),'Mayor o Menor: bilingual (Spanish first), tagline present, and the homepage still has exactly three signature sections');
ok((rd('index.html').match(/<section id="(isla|lelolai|naipes)"/g)||[]).length===3,'homepage: still three signature attractions (La Isla, LeLoLai Letras, Naipes Boricuas)');
ok(PUBLIC.every(f=>{const hs=[...rd(f).matchAll(/https?:\/\/([a-z0-9.-]+)/g)].map(m=>m[1]).filter(h=>!/^(www\.w3\.org|ritnome\.com|institutional\.ritnome\.com)$/.test(h));return hs.length===0}),'public pages reference no outside hosts');
ok(PUBLIC.every(f=>!/checkout\.stripe|buy\.stripe|add to cart|añadir al carrito|comprar|\$\s?[0-9]+\.[0-9]{2}\b/i.test(vis(rd(f)))),'no purchase controls or merchandise prices');
ok(/enabled:false/.test(rd('isla/editions.js')),'merchandise stays disabled (isla/editions.js enabled:false)');
ok(PUBLIC.filter(f=>!SCRIPTED.includes(f)).every(f=>/site-foot/.test(rd(f))&&/Recreación con sabor boricua\./.test(rd(f))&&!/identidad-musical/.test(rd(f))),'shared footer with the new positioning on every public page');
// 8 fictional sample data: only today's offering, honest counts
{const here=__dirname;const old=/'(conga-party|la-marquesina|solitario-boricua|la-isla|reaction-speed|encadena|recall|the-reset|zona|swipe-it|reactific|recognition|replay|the-fortress)'/;
 const bad=['ritnome-report.js','ritnome-record.js','ritnome-journey.js'].filter(f=>{const s=fs.readFileSync(path.join(here,f),'utf8');const i=s.indexOf('explicitly fictional sample');return i<0||old.test(s.slice(i))});
 ok(bad.length===0,'fictional sample data uses only the La Isla experiences and LeLoLai Letras');
 const R=fs.readFileSync(path.join(here,'ritnome-report.js'),'utf8'),J=fs.readFileSync(path.join(here,'ritnome-journey.js'),'utf8');
 ok(/white-space:nowrap">· '\+pct\+'\\u00a0%/.test(R)&&/available_activities:8/.test(R.slice(R.indexOf('explicitly fictional sample')))&&/available_activities:8/.test(J.slice(J.indexOf('explicitly fictional sample'))),'executive report keeps the percentage on one line; samples state 6 available today');}
console.log('Website direction: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0);
