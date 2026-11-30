'use strict';
// Public free-trial request form and the administrator inbox. The browser never touches the database: every write and read goes through
// service-role-only functions. Requests are not accounts: manual invitation approval, Stripe, auth and facility isolation are untouched.
const crypto=require('node:crypto');
const ORIGIN='https://institutional.ritnome.com';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emailRe=/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
const clean=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
function validate(b){
 const v={institution:clean(b.institution,160),municipality:clean(b.municipality,80),contact_name:clean(b.contact_name,120),email:clean(b.email,254).toLowerCase(),phone:clean(b.phone,30),language:b.language==='en'?'en':'es'};
 const bad=[];
 if(v.institution.length<2)bad.push('institution');
 if(v.municipality.length<2)bad.push('municipality');
 if(v.contact_name.length<2)bad.push('contact_name');
 if(!emailRe.test(v.email)||v.email.length<5)bad.push('email');
 if(!/^[0-9+()\-.\s]{7,30}$/.test(v.phone)||v.phone.replace(/\D/g,'').length<7)bad.push('phone');
 return {v,bad};
}
function createTrialRequests({base,auth,notify,log=console,origin=ORIGIN,salt=crypto.randomBytes(16).toString('hex'),now=()=>Date.now()}){
 const recent=new Map();// in-process burst limiter on top of the database limits
 const clientIp=req=>String(req.headers['cf-connecting-ip']||String(req.headers['x-forwarded-for']||'').split(',').pop().trim()||req.socket?.remoteAddress||'');
 const ipHash=req=>crypto.createHash('sha256').update(salt+new Date(now()).toISOString().slice(0,10)+clientIp(req)).digest('hex').slice(0,32);
 function burst(h){const t=now(),a=(recent.get(h)||[]).filter(x=>t-x<600000);if(a.length>=5){recent.set(h,a);return false;}a.push(t);recent.set(h,a);if(recent.size>5000){for(const [k,x] of recent)if(!x.some(y=>t-y<600000))recent.delete(k);}return true;}
 async function submit(req,res){
  res.set('Cache-Control','no-store');
  const o=req.headers.origin;
  if(o!==undefined&&o!==origin)return res.status(403).json({error:'forbidden'});
  if(!/^application\/json/i.test(req.headers['content-type']||''))return res.status(415).json({error:'unsupported'});
  const b=req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body:null;
  if(!b)return res.status(400).json({error:'invalid'});
  // Bots fill the hidden field or answer in under 2.5 seconds: answer as if it worked, store nothing.
  if((typeof b.website==='string'&&b.website!=='')||!(Number(b.elapsed)>=2500))return res.status(200).json({ok:true});
  const {v,bad}=validate(b);
  if(bad.length)return res.status(400).json({error:'invalid',fields:bad});
  const h=ipHash(req);
  if(!burst(h))return res.status(429).json({error:'slow_down'});
  let r;try{r=await base.rpc('ritnome_trial_request_submit',{p_payload:v,p_ip_hash:h});}catch{return res.status(503).json({error:'unavailable'});}
  if(r.error)return res.status(503).json({error:'unavailable'});
  const s=r.data;
  if(s==='rate_limited')return res.status(429).json({error:'slow_down'});
  if(s==='invalid')return res.status(400).json({error:'invalid'});
  if(s!=='created'&&s!=='duplicate')return res.status(503).json({error:'unavailable'});
  if(s==='created'&&notify){Promise.resolve().then(()=>notify(v)).catch(e=>log.error('trial request notification failed: '+(e&&e.message||'error')));}
  return res.status(200).json({ok:true});// identical answer for a repeat: nothing reveals whether an address was already requested
 }
 async function admin(req){
  const header=req.headers.authorization;
  if(typeof header!=='string'||header.length>8192||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(header))throw Object.assign(Error('sign_in'),{status:401});
  const token=header.slice(7),r=await auth.getUser(token);
  if(r.error)throw Object.assign(Error('sign_in'),{status:[400,401,403].includes(r.error.status)?401:503});
  const user=r.data?.user;let c;try{c=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));}catch{throw Object.assign(Error('sign_in'),{status:401});}
  if(!user||!uuid.test(user.id)||user.role!=='authenticated'||user.is_anonymous||c.sub!==user.id||!uuid.test(c.session_id||'')||!Number.isFinite(c.exp)||c.exp<=Date.now()/1000)throw Object.assign(Error('sign_in'),{status:401});
  return {user:user.id,session:c.session_id};
 }
 const wrap=fn=>async(req,res)=>{res.set('Cache-Control','no-store');try{await fn(req,res);}catch(e){const s=[401,403,404,409,400].includes(e?.status)?e.status:503;res.status(s).json({error:s===503?'unavailable':e.message});}};
 const inbox=wrap(async(req,res)=>{
  const a=await admin(req);const r=await base.rpc('ritnome_trial_inbox',{p_user:a.user,p_session:a.session});
  if(r.error)throw Object.assign(Error('unavailable'),{status:503});
  if(r.data===null||r.data===undefined)throw Object.assign(Error('forbidden'),{status:403});// signed in but not a platform administrator
  res.status(200).json(r.data);
 });
 const update=wrap(async(req,res)=>{
  const a=await admin(req);const b=req.body||{};
  if(!uuid.test(b.id||'')||!['new','contacted','invited','closed'].includes(b.status))throw Object.assign(Error('invalid'),{status:400});
  const note=b.note==null||b.note===''?null:clean(b.note,1000);
  const r=await base.rpc('ritnome_trial_request_update',{p_user:a.user,p_session:a.session,p_id:b.id,p_status:b.status,p_note:note});
  if(r.error)throw Object.assign(Error('unavailable'),{status:503});
  if(r.data==='denied')throw Object.assign(Error('forbidden'),{status:403});
  if(r.data==='not_found')throw Object.assign(Error('not_found'),{status:404});
  if(r.data==='conflict')throw Object.assign(Error('conflict'),{status:409});
  if(r.data!=='ok')throw Object.assign(Error('invalid'),{status:400});
  res.status(200).json({ok:true});
 });
 return {submit,inbox,update,validate};
}
// Optional email notification through Resend, only when the three variables are set on the service. Never blocks or fails a request.
function createNotifier(env=process.env,fetchImpl=globalThis.fetch){
 const key=env.RITNOME_NOTIFY_RESEND_KEY,to=env.RITNOME_NOTIFY_TO,from=env.RITNOME_NOTIFY_FROM;
 if(!key||!to||!from||typeof fetchImpl!=='function')return null;
 return async v=>{
  const text=['Nueva solicitud de prueba gratis / New free-trial request','','Institución / Facility: '+v.institution,'Municipio: '+v.municipality,'Contacto / Contact: '+v.contact_name,'Correo / Email: '+v.email,'Teléfono / Phone: '+v.phone,'Idioma / Language: '+v.language,'','Ver y gestionar: '+ORIGIN+'/trial-requests'].join('\n');
  const r=await fetchImpl('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({from,to:to.split(',').map(s=>s.trim()).filter(Boolean),subject:'Ritnome: nueva solicitud de prueba — '+v.institution.slice(0,80),text}),signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error('resend '+r.status);
 };
}
module.exports={createTrialRequests,createNotifier,validate};
