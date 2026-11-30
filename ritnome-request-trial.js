'use strict';
const $=id=>document.getElementById(id);const nodes=[...document.querySelectorAll('[data-en]')];nodes.forEach(n=>n.dataset.es=n.innerHTML);
let lang='es',busy=false;const born=Date.now();
try{lang=sessionStorage.getItem('ritnomeLang')==='en'?'en':'es';}catch{}
const M={es:{institution:'Escribe el nombre de la institución.',municipality:'Escribe el municipio.',contact_name:'Escribe el nombre de la persona contacto.',email:'Escribe un correo electrónico válido.',phone:'Escribe un teléfono válido.',slow:'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',net:'No pudimos enviar la solicitud. Revisa tu conexión e inténtalo de nuevo.',busy:'Enviando…'},
 en:{institution:'Enter the institution name.',municipality:'Enter the municipality.',contact_name:'Enter the contact person.',email:'Enter a valid email address.',phone:'Enter a valid phone number.',slow:'Too many attempts. Wait a few minutes and try again.',net:'We could not send your request. Check your connection and try again.',busy:'Sending…'}};
const FIELDS=['institution','municipality','contact_name','email','phone'];let errs={};let failKey='';
function draw(){document.documentElement.lang=lang==='es'?'es-PR':'en';nodes.forEach(n=>{n.innerHTML=n.dataset[lang];});$('language').textContent=lang==='es'?'English':'Español';document.title=lang==='es'?'Solicitar prueba gratis · RITNOME':'Request a free trial · RITNOME';
 for(const f of FIELDS){$('e-'+f).textContent=errs[f]?M[lang][f]:'';$(f).setAttribute('aria-invalid',errs[f]?'true':'false');}
 $('fail').hidden=!failKey;$('fail').textContent=failKey?M[lang][failKey]:'';if(busy)$('send').textContent=M[lang].busy;}
$('language').onclick=()=>{lang=lang==='es'?'en':'es';try{sessionStorage.setItem('ritnomeLang',lang)}catch{}draw();};
function check(v){const e={};if(v.institution.trim().length<2)e.institution=1;if(v.municipality.trim().length<2)e.municipality=1;if(v.contact_name.trim().length<2)e.contact_name=1;
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v.email.trim()))e.email=1;if(!/^[0-9+()\-.\s]{7,30}$/.test(v.phone.trim())||v.phone.replace(/\D/g,'').length<7)e.phone=1;return e;}
$('form').addEventListener('submit',async ev=>{ev.preventDefault();if(busy)return;failKey='';
 const v={};for(const f of FIELDS)v[f]=$(f).value;errs=check(v);draw();const first=FIELDS.find(f=>errs[f]);if(first){$(first).focus();return;}
 busy=true;$('send').disabled=true;draw();
 try{const r=await fetch('/trial-request',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({...v,language:lang,website:$('website').value,elapsed:Date.now()-born})});
  if(r.ok){$('intro').hidden=true;$('thanks').hidden=false;$('thanks').focus();window.scrollTo(0,0);return;}
  if(r.status===400){const d=await r.json().catch(()=>({}));errs={};for(const f of d.fields||[])errs[f]=1;if(!Object.keys(errs).length)failKey='net';}
  else failKey=r.status===429?'slow':'net';}
 catch{failKey='net';}
 finally{busy=false;$('send').disabled=false;$('send').textContent=lang==='es'?$('send').dataset.es:$('send').dataset.en;draw();}});
draw();
