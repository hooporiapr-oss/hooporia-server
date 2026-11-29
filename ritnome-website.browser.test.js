// Ritnome website, Phase 1 (content integrity): brand, portfolio of seven, corrected counts and puzzle sizes, no athletic references,
// Familia/Preescolar/Edad Escolar out of the public pages (sources kept), commercial terms and enrollment preserved, Spanish first,
// no outside hosts, no purchase controls. Env: RITNOME_BPM_DIR.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const BPM=process.env.RITNOME_BPM_DIR;assert.ok(BPM&&fs.existsSync(path.join(BPM,'index.html')));
let pass=0,fail=0;const ok=(c,n)=>{if(c){pass++;console.log('✔ '+n)}else{fail++;console.log('✘ FAIL '+n)}};
const rd=f=>fs.readFileSync(path.join(BPM,f),'utf8');
const vis=h=>{const en=[...h.matchAll(/data-en="([^"]*)"/g)].map(m=>m[1]).join(' ');return h.replace(/<script[\s\S]*?<\/script>/g,' ').replace(/<style[\s\S]*?<\/style>/g,' ').replace(/<[^>]+>/g,' ')+' '+en};
const PUBLIC=['index.html','institutional.html','library.html','samples.html','senior-activities.html','senior-demo.html','recreation.html'];
const T={};for(const f of PUBLIC)T[f]=vis(rd(f));
// 1 brand
ok(PUBLIC.every(f=>!/Ritnome BPM|RITNOME BPM/.test(rd(f)))&&!/Ritnome BPM/.test(rd('conga-party.html')),'customer-facing brand is RITNOME (no "Ritnome BPM")');
ok(/RECREACIÓN CON IDENTIDAD BORICUA/.test(rd('index.html'))&&/RECREATION WITH PUERTO RICAN IDENTITY/.test(rd('index.html')),'positioning "Recreación con identidad boricua" in both languages');
ok(/Cada persona tiene su propio ritmo\./.test(T['index.html'])&&/Everyone has their own rhythm\./.test(T['index.html']),'signature phrase on the home page in both languages');
// 2 market focus
const idx=rd('index.html');
ok(!/id="families"|id="preschool"|id="life-stages"/.test(idx)&&!/#families|#preschool|family\.html/.test(idx),'home has no Familia, Preescolar or Edad Escolar section or link');
ok(PUBLIC.every(f=>!/family\.html/.test(rd(f)))&&fs.existsSync(path.join(BPM,'family.html'))&&/noindex/.test(rd('family.html')),'family.html kept as source, unlinked and noindex');
const arch=fs.readFileSync(path.join(BPM,'archive/home-sections-familias-preescolar-etapas.html'),'utf8');
ok(/id="families"/.test(arch)&&/id="preschool"/.test(arch)&&/id="life-stages"/.test(arch),'removed home sections are archived, not deleted');
ok(!/[Pp]reescolar|[Pp]reschool|[Ee]dad escolar|School age/.test(T['index.html']),'no preschool or school-age promotion on the home page');
// 3 portfolio
const lib=rd('library.html');
const keys=[...lib.matchAll(/\{k:'([a-z-]+)'/g)].map(m=>m[1]);
ok(keys.join()==='reaction-speed,encadena,conga-party,lelolai-letras,la-marquesina,solitario-boricua,la-isla','library lists exactly the seven approved experiences, in two families');
ok(/musical:\{es:'Identidad musical'/.test(lib)&&/boricua:\{es:'Recreación boricua'/.test(lib)&&!/cat:'(rhythm|reaction|memory|recreation)'/.test(lib),'library families: Identidad musical and Recreación boricua');
ok(/Encadena — Memoria y Ritmo/.test(lib)&&/La Isla — Galería de Arte Boricua/.test(lib),'official names Encadena — Memoria y Ritmo and La Isla — Galería de Arte Boricua');
// 4 corrected counts
ok(PUBLIC.every(f=>!/\b16 (actividades|activities)|\b16 experiencias|Dieciséis|Sixteen|Las 16 |All 16 |all 16 /.test(T[f]+rd(f).match(/<meta name="description"[^>]*>/g)?.join(' '))),'no "16 activities" anywhere (text, English text, meta descriptions)');
ok(/7 experiencias/.test(T['institutional.html'])&&/7 experiencias/.test(T['index.html'])&&/7 experiencias/.test(T['samples.html'])&&/7 experiencias/.test(T['senior-demo.html']),'counts say seven experiences on home, institutional, samples and demo');
// 5 puzzle sizes
const sizes=/4, 9, 16 o 25 piezas/,sizesEn=/4, 9, 16 or 25/;
ok(sizes.test(T['recreation.html'])&&sizesEn.test(T['recreation.html'])&&sizes.test(lib)&&sizes.test(T['index.html'])&&sizes.test(rd('senior-activities.html'))&&sizesEn.test(rd('senior-activities.html'))&&sizesEn.test(rd('index.html')),'La Isla sizes 4, 9, 16 and 25 on hub, library, home and guide');
ok(PUBLIC.every(f=>!/6 a 24|6 to 24|(?<!4, )9, 16 o 25|(?<!4, )9, 16 or 25/.test(T[f]+rd(f))),'no outdated puzzle sizes (6 to 24, 9/16/25)');
ok(/22 obras originales|22 original artworks/.test(T['index.html'])&&/22 obras originales/.test(lib),'La Isla presented with its 22 original artworks');
// 6 athletic references
ok(PUBLIC.concat(['family.html','conga-party.html']).every(f=>!/Reaction Velocity|vreaction|Comfort Mode|modo cómodo|hooporia|Cognitivo/i.test(vis(rd(f)))),'no athletic-platform names or comfort-mode references');
const guide=rd('senior-activities.html'),links=[...guide.matchAll(/url:'([^']+)'/g)].map(m=>m[1]);
ok(links.every(u=>['/conga-party.html','/reaction-speed.html','/encadena.html','/recreation-sopa.html','/recreation-domino.html','/recreation-isla.html','/recreation-solitario.html'].includes(u)),'session guide links only to the seven approved experiences');
ok(/encadena:\{title/.test(guide)&&/'encadena',3/.test(guide)&&/'reaction',3/.test(guide),'guide plans include Reaction Speed and Encadena');
ok(PUBLIC.every(f=>!/\b(Swipe It|Reactific|Recall|Recognition|Replay|The Fortress|The Reset|Zona)\b/.test(T[f])),'no unapproved activity is named on the public pages');
// 7 commercial terms and enrollment
ok(['index.html','institutional.html','library.html','samples.html','senior-demo.html'].every(f=>/\$149/.test(T[f])&&/14 d[ií]as|14-day/.test(T[f])),'$149/month + IVU and 14-day trial on home, institutional, library, samples and demo');
ok(PUBLIC.filter(f=>/enroll/.test(rd(f))).length>=4&&/institutional\.ritnome\.com\/enroll/.test(idx)&&/institutional\.ritnome\.com\/desk/.test(idx),'invitation-based enrollment and desk links preserved');
const pdfs=fs.readdirSync(path.join(BPM,'samples')).filter(f=>f.endsWith('.pdf'));
ok(pdfs.length===10&&/Progress View/.test(T['index.html'])&&/samples\.html/.test(idx),'Progress View and the five report formats (10 PDFs, ES+EN) preserved');
// 8 Spanish first and bilingual
ok(PUBLIC.every(f=>/<html lang="es/.test(rd(f))&&/data-en=/.test(rd(f))),'Spanish first with an English toggle on every public page');
// 9 isolation
ok(PUBLIC.every(f=>{const hs=[...rd(f).matchAll(/https?:\/\/([a-z0-9.-]+)/g)].map(m=>m[1]).filter(h=>!/^(www\.w3\.org|ritnome\.com|institutional\.ritnome\.com)$/.test(h));return hs.length===0}),'public pages reference no outside hosts');
ok(PUBLIC.every(f=>!/checkout\.stripe|buy\.stripe|add to cart|añadir al carrito|comprar|\$\s?[0-9]+\.[0-9]{2}\b/i.test(vis(rd(f)))),'no purchase controls or merchandise prices');
const ed=fs.readFileSync(path.join(BPM,'isla/editions.js'),'utf8');
ok(/enabled:false/.test(ed),'merchandise stays disabled (isla/editions.js enabled:false)');
// Phase 2 (visual identity)
const GAMES=['recreation-sopa.html','recreation-domino.html','recreation-solitario.html','recreation-isla.html'];
ok(fs.existsSync(path.join(BPM,'identidad-musical.html')),'Identidad Musical page exists');
if(fs.existsSync(path.join(BPM,'identidad-musical.html'))){const im=rd('identidad-musical.html');
ok(/Reaction Speed/.test(im)&&/Encadena/.test(im)&&/Conga Party/.test(im)&&/data-en=/.test(im)&&/<html lang="es/.test(im),'Identidad Musical names the three foundations and is bilingual');
ok(/BPM personal/.test(im)&&/Tempo de reproducci/.test(im)&&!/cl[ií]nic[oa]s? (?:eficaz|probad)|trata(?:miento)? (?:de|para) (?:demencia|alzheimer)/i.test(im),'Identidad Musical separates personal BPM from playback tempo, no clinical claims');}
ok(PUBLIC.concat(['identidad-musical.html']).every(f=>/ritnome-site\.css/.test(rd(f))),'every public page loads the shared teal-and-gold layer');
ok(fs.existsSync(path.join(BPM,'ritnome-site.css'))&&/#e2b85a|--gold:#e2b85a/.test(fs.readFileSync(path.join(BPM,'ritnome-site.css'),'utf8')),'shared layer defines the gold identity');
ok(GAMES.every(f=>/ritnome-game\.css/.test(rd(f))&&!/fonts\.(googleapis|gstatic)/.test(rd(f))),'game headers use the identity layer and no outside font host');
ok(!/ff686c|7ab7ff|bca0ff/i.test(rd('index.html').replace(/<style>[\s\S]*?<\/style>/,'')),'home page has no rainbow circles');
ok(/site-foot/.test(rd('index.html'))&&/identidad-musical\.html/.test(rd('index.html')),'home page has the shared footer and links the musical identity page');
if(fs.existsSync(path.join(BPM,'identidad-musical.html'))){const im2=rd('identidad-musical.html');ok(/Toca el c[ií]rculo cuando aparezca/.test(im2)&&/Tap the circle when it appears/.test(im2)&&!/Toca con el pulso|Tap along with the beat/.test(im2),'Identidad Musical describes Reaction Speed as a visual-signal response (ES+EN), not beat synchronization');}
if(fs.existsSync(path.join(BPM,'identidad-musical.html'))){const im3=rd('identidad-musical.html');ok(/c[oó]mo respondes a una se[nñ]al visual/.test(im3)&&/how you respond to a visual signal/.test(im3)&&!/respondes al pulso|respond to the beat/.test(im3),'Identidad Musical: responses to a visual signal in both languages');}
{const retired=/recall|the-reset|zona|swipe-it|reactific|recognition|replay|the-fortress/i;const here=path.join(__dirname);const bad=['ritnome-report.js','ritnome-record.js','ritnome-journey.js'].filter(f=>{const s=fs.readFileSync(path.join(here,f),'utf8');const i=s.indexOf('explicitly fictional sample');return i>=0&&retired.test(s.slice(i))});ok(bad.length===0,'fictional sample data in the report, record and journey pages uses only the seven approved experiences');}
{const J=fs.readFileSync(path.join(__dirname,'ritnome-journey.js'),'utf8'),R=fs.readFileSync(path.join(__dirname,'ritnome-report.js'),'utf8');const i=J.indexOf('explicitly fictional sample'),sj=J.slice(i);
ok(/setting:'tap-v2'/.test(sj)&&/setting:'comfort'/.test(sj)&&/encadena-compas-v1/.test(sj),'Mi Trayectoria sample shows Reaction Speed tap-v2 next to a separate legacy comfort series, and Encadena');
ok(/white-space:nowrap">· '\+pct\+'\\u00a0%/.test(R)&&/available_activities:7/.test(R.slice(R.indexOf('explicitly fictional sample'))),'executive report keeps the percentage on one line and the sample states 7 available today');}
// Flagship homepage section: La Isla, LeLoLai Letras, La Marquesina, Progress View with real artwork, game screenshots and report previews
{const ix=rd('index.html');
ok(/id="isla"[^>]*class="fl-isla"|class="fl-isla"/.test(ix)&&(ix.match(/class="fl-art"/g)||[]).length===6&&(ix.match(/href="\/isla\.html#ISLA-\d{3}"/g)||[]).length===6,'home: La Isla flagship with six clickable artworks deep-linked by permanent ID');
ok(/Un pedacito de Puerto Rico, pieza por pieza\./.test(ix)&&/A little piece of Puerto Rico, piece by piece\./.test(ix),'home: signature phrase in both languages');
ok(/href="recreation-sopa\.html"/.test(ix)&&/href="recreation-domino\.html"/.test(ix)&&/LeLoLai Letras/.test(ix)&&/La Marquesina/.test(ix)&&/Progress View/.test(ix),'home: LeLoLai Letras, La Marquesina and Progress View flagship cards');
const imgs=[...ix.matchAll(/<img[^>]*src="([^"]+)"/g)].map(m=>m[1]).filter(u=>/^(home|samples|isla)\//.test(u));
ok(imgs.length===12&&imgs.every(u=>fs.existsSync(path.join(BPM,u))),'home: every flagship image exists ('+imgs.length+')');
ok(/informe-ejecutivo-muestra-es\.png/.test(ix)&&/executive-report-sample-en\.png/.test(ix)&&/datos ficticios/.test(ix)&&/fictional data/.test(ix),'home: institutional report preview in both languages, labelled fictional');
ok(/href="https:\/\/institutional\.ritnome\.com\/(desk|enroll)"/.test(ix)&&/href="#suscripcion"/.test(ix)&&/\$149 USD/.test(ix),'home: institutional links and subscription preserved');}
console.log('Website Phase 1+2: PASS '+pass+' / FAIL '+fail);process.exit(fail?1:0);
