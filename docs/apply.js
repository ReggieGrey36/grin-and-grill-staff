(function(){
 'use strict';
 const $=s=>document.querySelector(s),E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const token=location.hash.slice(1),config=window.GG_CONFIG||{},storageKey='grin-application-'+token;
 let form=null,pending=null,busy=false,draft={},discordUsername='';
 const messages={INVALID_DISCORD_USERNAME:'Use your Discord username, with 2–32 letters, numbers, underscores or periods. Check the username beneath your display name.',INVALID_DISCORD_ID:'The Discord details in the previous submission were invalid. Enter your Discord username and submit again.',APPLICATION_LINK_INVALID:'Use the full application link provided by management.',APPLICATION_FORM_CLOSED:'Applications are closed at the moment. You can check this same link again later.',APPLICATION_FORM_CHANGED:'The questions changed. Review your answers before submitting again.',INVALID_APPLICATION_ANSWERS:'Check the required questions and answer lengths before submitting.',APPLICATION_RETRY_CONFLICT:'This submission reference has already been used. Keep your reference and contact management.',APPLICATION_RATE_LIMIT:'A lot of applications have arrived just now. Please try again in a few minutes.'};
 function read(){try{return JSON.parse(sessionStorage.getItem(storageKey))||{};}catch{return {};}}
 function save(values){try{sessionStorage.setItem(storageKey,JSON.stringify(values));}catch{}}
 async function rpc(name,body){
  const r=await fetch(config.supabaseUrl+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok){const error=new Error('The application service is unavailable. Please try again.');error.status=r.status;try{const data=await r.json();for(const [code,message] of Object.entries(messages))if(data.message?.includes(code)){error.code=code;error.message=message;}}catch{}throw error;}
  return r.json();
 }
 function answers(){return Object.fromEntries(form.questions.map(q=>[q.id,$('[data-answer="'+q.id+'"]').value]));}
 function username(){const value=$('#discord-username').value.trim().replace(/^@/,'').toLowerCase();return /^[a-z0-9_.]{2,32}$/.test(value)&&!value.includes('..')?value:null;}
 function freeze(frozen){$('#application-form').querySelectorAll('input,select,textarea').forEach(e=>e.disabled=frozen);$('#submit-application').textContent=frozen?'Retry sending application':'Send application';}
 function success(id){save({receipt:id});pending=null;$('#application-form').hidden=true;$('#application-message').hidden=true;$('#application-success').hidden=false;$('#application-reference').textContent=id;
  const invite=form?.discord_invite_url||'',valid=/^https:\/\/(discord\.gg\/|discord\.com\/invite\/)[A-Za-z0-9_-]{1,100}\/?$/.test(invite),button=$('#join-application-discord');
  $('#application-discord-invite').hidden=!valid;if(valid)button.href=invite;else button.removeAttribute('href');
 }
 async function load(){
  form=await rpc('get_application_form',{p_token:token});$('#application-title').textContent=form.title;$('#application-intro').textContent=form.introduction;
  const saved=read();draft=saved.draft||draft;discordUsername=saved.discordUsername||discordUsername;
  if(saved.receipt){success(saved.receipt);return;}
  pending=saved.pending||pending;
  $('#discord-username').value=pending?.p_discord_username||discordUsername;
  if(!form.is_open&&!pending){$('#application-message').textContent=messages.APPLICATION_FORM_CLOSED;$('#application-form').hidden=true;return;}
  // A pending request keeps the exact original questions and answers until confirmed.
  if(pending&&saved.questions)form.questions=saved.questions;
  $('#application-questions').innerHTML=form.questions.map(q=>{
   const required=q.required?'required':'',value=pending?.p_answers[q.id]??draft[q.id]??'',label=E(q.label)+(q.required?' *':'');
   const common=`id="answer-${E(q.id)}" data-answer="${E(q.id)}" ${required}`;
   const field=q.type==='long'?`<textarea ${common} rows="5" maxlength="4000">${E(value)}</textarea>`:['choice','yesno'].includes(q.type)?`<select ${common}><option value="">Choose an answer</option>${(q.type==='yesno'?['Yes','No']:q.options).map(o=>`<option value="${E(o)}" ${value===o?'selected':''}>${E(o)}</option>`).join('')}</select>`:`<input ${common} type="text" maxlength="500" value="${E(value)}">`;
   return `<label for="answer-${E(q.id)}">${label}${field}</label>`;
  }).join('');
  $('#application-form').hidden=false;$('#application-message').hidden=!pending;if(pending)$('#application-message').textContent='Your application is awaiting confirmation. Retry to confirm the same submission safely.';
  freeze(!!pending);
 }
 $('#application-form').addEventListener('input',()=>{if(!pending&&form){draft=answers();discordUsername=$('#discord-username').value.trim();save({draft,discordUsername});}});
 $('#application-form').onsubmit=async e=>{
  e.preventDefault();if(busy||!form)return;
  if($('#application-form [name=website]').value)return;
  if(!pending&&!username()){$('#application-error').textContent='Enter your Discord username using 2–32 letters, numbers, underscores or periods. Use the username beneath your display name.';$('#application-error').hidden=false;$('#discord-username').focus();return;}
  busy=true;$('#submit-application').disabled=true;$('#application-error').hidden=true;
  if(!pending){draft=answers();discordUsername=username();pending={p_token:token,p_id:crypto.randomUUID(),p_revision:form.revision,p_answers:draft,p_discord_username:discordUsername};save({draft,discordUsername,pending,questions:form.questions});}
  freeze(true);
  try{const result=await rpc(Object.hasOwn(pending,'p_discord_username')?'submit_application_username':'submit_application',pending);success(result.id);}
  catch(error){
   const definite=error.status&&error.status<500&&error.status!==429;
   if(definite&&error.code!=='APPLICATION_RETRY_CONFLICT'){pending=null;save({draft,discordUsername});freeze(false);}
   if(error.code==='APPLICATION_FORM_CHANGED'){try{await load();}catch{}}
   $('#application-error').textContent=definite?error.message:'The result is not confirmed yet. Retry sends the same application and cannot create a duplicate.';$('#application-error').hidden=false;
  }finally{busy=false;$('#submit-application').disabled=false;}
 };
 if(!/^[a-f0-9]{64}$/.test(token)){$('#application-message').textContent=messages.APPLICATION_LINK_INVALID;return;}
 load().catch(error=>{$('#application-message').textContent=error.message;});
})();
