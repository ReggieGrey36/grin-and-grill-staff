(function(){
 'use strict';
 const A=GGApi,P=GGPortal,E=P.escape,$=s=>document.querySelector(s);
 const owner=()=>P.getProfile()?.role==='owner',manager=()=>['owner','supervisor'].includes(P.getProfile()?.role);
 let epoch=0,offset=0,selected=null,current=null,settings=null,editorRoot=null,voteBusy=false;
 const stamp=v=>new Date(v).toLocaleString();
 function clear(){epoch++;offset=0;selected=null;current=null;settings=null;editorRoot=null;voteBusy=false;const root=$('#management-view');if(root)root.innerHTML='';}
 function error(message){return `<p class="form-message" role="alert">${E(message)}</p>`;}
 function link(){const url=new URL('apply.html',location.href);url.hash=settings.link_token;return url.href;}
 function collectEditor(){
  if(!editorRoot?.isConnected||!settings)return;
  settings.title=editorRoot.querySelector('[name=form_title]').value;
  settings.introduction=editorRoot.querySelector('[name=form_intro]').value;
  settings.is_open=editorRoot.querySelector('[name=form_open]').checked;
  settings.name_question_id=editorRoot.querySelector('[name=name_question]').value||null;
  settings.questions=[...editorRoot.querySelectorAll('[data-question]')].map(card=>({id:card.dataset.question,label:card.querySelector('[data-field=label]').value,type:card.querySelector('[data-field=type]').value,required:card.querySelector('[data-field=required]').checked,options:card.querySelector('[data-field=options]').value.split('\n').map(s=>s.trim()).filter(Boolean)}));
 }
 async function renderOwner(){
  if(!owner())return;const version=++epoch,session=P.getSessionVersion(),root=$('#manage-content');root.innerHTML='<p class="muted">Loading application form…</p>';
  try{const data=await A.applicationFormSettings();if(version!==epoch||session!==P.getSessionVersion()||!owner()||!root.isConnected)return;settings=data;editorRoot=root;drawEditor();}
  catch(e){if(version===epoch&&root.isConnected&&owner())root.innerHTML=error(e.message);}
 }
 function drawEditor(){
  if(!owner()||!editorRoot?.isConnected)return;
  const nameOptions=settings.questions.filter(q=>q.type==='short');if(!nameOptions.some(q=>q.id===settings.name_question_id))settings.name_question_id=null;
  editorRoot.innerHTML=`<div class="application-settings"><section class="panel"><div class="manage-toolbar"><div><h2>Application link</h2><p class="muted">This link does not expire. Share it with applicants; they do not need a staff login. It is not listed on the staff sign-in page.</p></div><button class="button secondary" id="copy-application-link" type="button">Copy link</button></div><a id="open-application-link" class="application-link" href="${E(link())}" target="_blank" rel="noreferrer">Open application form</a><p id="application-link-note" class="field-hint"></p></section>
   <form id="application-settings-form" class="manage-form"><section class="panel manage-form"><label>Form title<input name="form_title" required maxlength="120" value="${E(settings.title)}"></label><label>Introduction<textarea name="form_intro" rows="3" maxlength="2000">${E(settings.introduction)}</textarea></label><label class="application-editor-check"><input name="form_open" type="checkbox" ${settings.is_open?'checked':''}>Accept applications</label><p class="field-hint">Closing applications keeps the same link and all previous submissions.</p><label>Question used as the applicant’s name<select name="name_question"><option value="">Use the application reference</option>${nameOptions.map(q=>`<option value="${E(q.id)}" ${q.id===settings.name_question_id?'selected':''}>${E(q.label||'Untitled question')}</option>`).join('')}</select></label></section>
   <div class="manage-toolbar"><div><h2>Application questions</h2><p class="muted">Add, edit, reorder or remove questions. Past applications keep their original questions and answers.</p></div><button class="button secondary" id="add-application-question" type="button" ${settings.questions.length>=30?'disabled':''}>+ Add question</button></div>
   <div class="application-question-list">${settings.questions.map((q,i)=>`<section class="application-question-card" data-question="${E(q.id)}"><div class="question-actions"><h3>Question ${i+1}</h3><div class="row-actions"><button class="text-button" type="button" data-question-up="${i}" ${i===0?'disabled':''} aria-label="Move question ${i+1} up">Up</button><button class="text-button" type="button" data-question-down="${i}" ${i===settings.questions.length-1?'disabled':''} aria-label="Move question ${i+1} down">Down</button><button class="text-button" type="button" data-question-remove="${i}" ${settings.questions.length===1?'disabled':''}>Remove</button></div></div><div class="manage-form"><label>Question<input data-field="label" required maxlength="250" value="${E(q.label)}"></label><div class="form-grid"><label>Answer type<select data-field="type">${[['short','Short answer'],['long','Long answer'],['choice','Multiple choice'],['yesno','Yes / No']].map(([id,label])=>`<option value="${id}" ${id===q.type?'selected':''}>${label}</option>`).join('')}</select></label><label class="application-editor-check"><input data-field="required" type="checkbox" ${q.required?'checked':''}>Required answer</label></div><label ${q.type==='choice'?'':'hidden'}>Choices — one per line<textarea data-field="options" rows="4" maxlength="3200">${E((q.options||[]).join('\n'))}</textarea><span class="field-hint">Add 2–20 different choices.</span></label></div></section>`).join('')}</div>
   <p id="application-settings-error" class="form-message" role="alert" hidden></p><div><button class="button primary" type="submit" id="save-application-settings">Save application form</button></div></form></div>`;
  $('#copy-application-link').onclick=async()=>{try{await navigator.clipboard.writeText(link());$('#application-link-note').textContent='Application link copied.';}catch{$('#application-link-note').textContent=link();}};
  $('#add-application-question').onclick=()=>{collectEditor();settings.questions.push({id:crypto.randomUUID(),label:'',type:'long',required:false,options:[]});drawEditor();editorRoot.querySelector('[data-question]:last-child input').focus();};
  editorRoot.querySelectorAll('[data-field=type]').forEach(el=>el.onchange=()=>{collectEditor();drawEditor();});
  editorRoot.querySelectorAll('[data-question-up],[data-question-down],[data-question-remove]').forEach(button=>button.onclick=()=>{
   collectEditor();const d=button.dataset;
   if(d.questionRemove!==undefined)settings.questions.splice(Number(d.questionRemove),1);
   else{const at=Number(d.questionUp??d.questionDown),to=at+(d.questionUp!==undefined?-1:1);[settings.questions[at],settings.questions[to]]=[settings.questions[to],settings.questions[at]];}
   drawEditor();
  });
  $('#application-settings-form').onsubmit=async e=>{
   e.preventDefault();if(!owner())return;collectEditor();const form=e.target,root=editorRoot,version=epoch,session=P.getSessionVersion(),msg=root.querySelector('#application-settings-error');msg.hidden=true;
   for(const q of settings.questions)if(q.type==='choice'&&(q.options.length<2||q.options.length>20||new Set(q.options).size!==q.options.length||q.options.some(s=>s.length>150))){msg.textContent='Multiple-choice questions need 2–20 different choices, up to 150 characters each.';msg.hidden=false;return;}
   const payload={title:settings.title,introduction:settings.introduction,is_open:settings.is_open,name_question_id:settings.name_question_id,questions:settings.questions};
   form.querySelectorAll('input,textarea,select,button').forEach(el=>el.disabled=true);
   try{const result=await A.saveApplicationForm(settings.revision,payload);if(version!==epoch||session!==P.getSessionVersion()||!owner()||!root.isConnected)return;settings=result;drawEditor();P.toast('Application form saved. The link stays the same.');}
   catch(e){if(version===epoch&&session===P.getSessionVersion()&&root.isConnected){msg.hidden=false;msg.textContent=e.message;form.querySelectorAll('input,textarea,select,button').forEach(el=>el.disabled=false);}}
  };
 }
 async function render(){
  if(!manager())return;const version=++epoch,session=P.getSessionVersion(),root=$('#management-view');
  root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">TEAM LEADERS</p><h1>Management</h1><p class="muted">Review applications and help choose who gets an interview.</p></div><button class="button secondary" id="refresh-applications">Refresh applications</button></div><div class="segmented manage-tabs"><button type="button" aria-pressed="true">Applications</button></div><div id="application-list"><p class="muted">Loading applications…</p></div><div id="application-review"></div>`;
  $('#refresh-applications').onclick=()=>render();
  try{const data=await A.listApplications(offset);if(version!==epoch||session!==P.getSessionVersion()||!manager())return;
   if(offset>=data.total&&offset>0){offset=Math.max(0,Math.floor((data.total-1)/50)*50);render();return;}
   $('#application-list').innerHTML=`<section class="panel"><div class="manage-toolbar"><h2>Applications</h2><span class="muted">${data.total} submitted</span></div><div class="table-wrap"><table class="manage-table application-list"><thead><tr><th>Applicant</th><th>Received</th><th>Interview: Yes</th><th>No</th><th>Your vote</th><th></th></tr></thead><tbody>${data.applications.map(a=>`<tr><td><strong>${E(a.applicant_name)}</strong></td><td>${E(stamp(a.created_at))}</td><td>${a.yes_votes}</td><td>${a.no_votes}</td><td>${a.my_vote?E(a.my_vote==='yes'?'Yes':'No'):'Not voted'}</td><td><button class="button secondary compact" data-view-application="${E(a.id)}">Review</button></td></tr>`).join('')||'<tr><td colspan="6">No applications yet. Applications submitted through your link will appear here.</td></tr>'}</tbody></table></div><div class="truck-pager"><button class="button secondary compact" id="applications-newer" ${offset===0?'disabled':''}>Newer</button><span>${data.total?offset+1:0}–${Math.min(offset+50,data.total)} of ${data.total}</span><button class="button secondary compact" id="applications-older" ${offset+50>=data.total?'disabled':''}>Older</button></div></section>`;
   $('#applications-newer').onclick=()=>{offset=Math.max(0,offset-50);selected=null;render();};$('#applications-older').onclick=()=>{offset+=50;selected=null;render();};
   root.querySelectorAll('[data-view-application]').forEach(b=>b.onclick=()=>{selected=b.dataset.viewApplication;showDetail(selected,true);});
   if(selected)showDetail(selected);
  }catch(e){if(version===epoch&&session===P.getSessionVersion()&&manager())$('#application-list').innerHTML=error(e.message);}
 }
 async function showDetail(id,scroll=false){
  const version=epoch,session=P.getSessionVersion(),root=$('#application-review');root.innerHTML='<p class="muted">Loading application…</p>';current=null;
  try{const data=await A.applicationDetail(id);if(version!==epoch||session!==P.getSessionVersion()||selected!==id||!manager()||!root.isConnected)return;current=data;drawDetail();if(scroll)root.scrollIntoView({behavior:'smooth',block:'start'});}
  catch(e){if(version===epoch&&selected===id&&manager()&&root.isConnected)root.innerHTML=error(e.message);}
 }
 function drawDetail(){
  const a=current,root=$('#application-review');if(!a||!manager()||!root)return;
  const yes=a.votes.filter(v=>v.vote==='yes').length,no=a.votes.filter(v=>v.vote==='no').length,mine=a.votes.find(v=>v.is_mine)?.vote;
  root.innerHTML=`<section class="panel application-detail"><div class="application-review-header"><div><p class="eyebrow">APPLICATION REVIEW</p><h2>${E(a.applicant_name)}</h2><p class="field-hint">Received ${E(stamp(a.created_at))} · ${E(a.form_title)}</p></div><button class="button ghost" id="close-application-review">Close review</button></div>${a.answers.map(q=>`<h3>${E(q.label)}</h3><p class="application-answer">${E(q.answer||'No answer provided')}</p>`).join('')}<h3>Give them an interview?</h3><p class="muted">One vote per manager. You can change your vote. The totals support the team’s decision; they do not automatically approve or reject anyone.</p><div class="application-votes"><button type="button" class="button secondary" data-application-vote="yes" aria-pressed="${mine==='yes'}">Yes · ${yes}</button><button type="button" class="button secondary" data-application-vote="no" aria-pressed="${mine==='no'}">No · ${no}</button></div><p class="application-status">Your vote: ${mine?(mine==='yes'?'Yes':'No'):'Not voted'}</p><p id="application-vote-error" class="form-message" role="alert" hidden></p><div class="table-wrap"><table class="manage-table"><thead><tr><th>Manager</th><th>Vote</th><th>Updated</th></tr></thead><tbody>${a.votes.map(v=>`<tr><td>${E(v.voter_name)}${v.is_mine?' (you)':''}</td><td>${v.vote==='yes'?'Yes':'No'}</td><td>${E(stamp(v.updated_at))}</td></tr>`).join('')||'<tr><td colspan="3">No votes yet.</td></tr>'}</tbody></table></div><p class="field-hint reference-cell">Application reference: ${E(a.id)}</p></section>`;
  $('#close-application-review').onclick=()=>{selected=null;current=null;root.innerHTML='';};
  root.querySelectorAll('[data-application-vote]').forEach(b=>b.onclick=()=>vote(a.id,b.dataset.applicationVote));
 }
 async function vote(id,choice){
  if(voteBusy||!manager())return;voteBusy=true;const version=epoch,session=P.getSessionVersion(),root=$('#application-review');root.querySelectorAll('[data-application-vote]').forEach(b=>b.disabled=true);
  try{await A.voteApplication(id,choice);if(version!==epoch||session!==P.getSessionVersion()||!manager())return;await render();P.toast('Interview vote saved.');}
  catch(e){if(version===epoch&&session===P.getSessionVersion()&&root.isConnected&&selected===id){const msg=$('#application-vote-error');msg.hidden=false;msg.textContent=e.message;root.querySelectorAll('[data-application-vote]').forEach(b=>b.disabled=false);}}
  finally{if(session===P.getSessionVersion())voteBusy=false;}
 }
 window.GGApplications={render,renderOwner,clear};
})();
