(function(){
 'use strict';
 const A=GGApi,P=GGPortal,E=P.escape,$=s=>document.querySelector(s);
 const signedIn=()=>!!P.getProfile(),manager=()=>['owner','supervisor'].includes(P.getProfile()?.role),stamp=x=>new Date(x).toLocaleString();
 let epoch=0,detailEpoch=0,countEpoch=0,view='active',offset=0,selected=null,current=null,editor=null,foods=[],archivedFoods=false,busy=false,lastUser=null,lastManager=false;
 const root=()=>$('#orders-view');
 const valid=(v,s)=>v===epoch&&s===P.getSessionVersion()&&signedIn()&&location.hash==='#orders';
 function badge(count){const el=$('#orders-count');if(!el)return;const n=Number(count);el.hidden=!Number.isInteger(n)||n<=0;el.textContent=Number.isInteger(n)?String(n):'';el.setAttribute('aria-label',`${n} active ${n===1?'order':'orders'}`);}
 async function refreshCount(){
  if(!signedIn())return;const version=++countEpoch,session=P.getSessionVersion();
  try{const result=await A.kitchenOrderCounts();if(version===countEpoch&&session===P.getSessionVersion()&&signedIn())badge(result.active_count);}
  catch{if(version===countEpoch&&session===P.getSessionVersion())badge(null);}
 }
 function clear(){epoch++;detailEpoch++;countEpoch++;view='active';offset=0;selected=null;current=null;editor=null;foods=[];archivedFoods=false;busy=false;lastUser=null;lastManager=false;if(root())root().innerHTML='';badge(0);}
 function syncAccess(){
  const user=P.getProfile();if(!user){if(lastUser)clear();return;}
  const changed=lastUser!==user.user_id,demoted=lastManager&&!manager();lastUser=user.user_id;lastManager=manager();
  if(changed)refreshCount();
  if(demoted){epoch++;detailEpoch++;editor=null;busy=false;current=null;if(location.hash==='#orders')render();else if(root())root().innerHTML='';}
 }
 function error(message){const el=$('#kitchen-error');if(el){el.textContent=message;el.hidden=false;el.scrollIntoView({block:'nearest'});}}
 function heading(){
  root().innerHTML=`<div class="page-heading"><div><p class="eyebrow">PREP & FULFILMENT</p><h1>Orders</h1><p class="muted">Open an order to see quantities and cooking recipes. Management checks each order before completing it.</p></div><button class="button secondary" id="refresh-kitchen">Refresh orders</button></div><div class="segmented manage-tabs kitchen-tabs"><button data-kitchen-tab="active" aria-pressed="${view==='active'}">Active orders</button><button data-kitchen-tab="completed" aria-pressed="${view==='completed'}">Completed orders</button><button data-kitchen-tab="foods" aria-pressed="${view==='foods'}">Food items & recipes</button></div><p class="form-message" id="kitchen-error" role="alert" hidden></p><div id="kitchen-body"><p class="muted">Loading…</p></div><div id="kitchen-detail"></div>`;
  $('#refresh-kitchen').onclick=()=>{if(!busy){editor=null;render();refreshCount();}};
  root().querySelectorAll('[data-kitchen-tab]').forEach(b=>b.onclick=()=>{if(busy)return;view=b.dataset.kitchenTab;offset=0;selected=null;current=null;editor=null;render();});
 }
 async function render(){
  if(!signedIn()||busy)return;const version=++epoch,session=P.getSessionVersion();detailEpoch++;heading();
  try{
   if(editor){if(!manager()){editor=null;return render();}if(editor.kind==='previous'){const data=await A.kitchenOrders(editor.completed,editor.offset);if(valid(version,session))drawPreviousOrders(data);return;}if(editor.kind==='order')foods=await A.orderFoods(false);if(valid(version,session))drawEditor();return;}
   if(view==='foods'){
    foods=await A.orderFoods(archivedFoods);if(!valid(version,session))return;drawFoods();return;
   }
   const data=await A.kitchenOrders(view==='completed',offset);if(!valid(version,session))return;countEpoch++;badge(data.active_count);
   if(offset>=data.total&&offset>0){offset=Math.max(0,Math.floor((data.total-1)/50)*50);return render();}
   $('#kitchen-body').innerHTML=`<div class="manage-toolbar"><h2>${view==='active'?'Active':'Completed'} orders <span class="muted">(${data.total})</span></h2>${manager()?'<button class="button primary" id="new-kitchen-order">+ New order</button>':''}</div><div class="kitchen-grid">${data.orders.map(o=>`<button class="panel kitchen-order-card" data-kitchen-order="${E(o.id)}"><span class="kitchen-status">${o.completed_at?'Completed':'To make'}</span><h3>${E(o.title)}</h3><p><strong>${o.quantity}</strong> items · ${o.food_count} ${o.food_count===1?'recipe':'recipes'}</p>${o.notes?`<p class="muted kitchen-note-preview">${E(o.notes)}</p>`:''}<span class="field-hint">${o.completed_at?'Checked by '+E(o.completed_by):'Created by '+E(o.created_by)} · ${E(stamp(o.completed_at||o.created_at))}</span><span class="kitchen-open-label">View order & recipes →</span></button>`).join('')||`<section class="panel kitchen-empty"><h3>${view==='active'?'No active orders':'No completed orders yet'}</h3><p class="muted">${view==='active'?(manager()?'Create food items and recipes, then add them to an order with the quantities you need.':'Management will add orders here for the team to cook.'):'Orders appear here after management checks and completes them.'}</p></section>`}</div><div class="truck-pager"><button class="button secondary compact" id="kitchen-newer" ${offset===0?'disabled':''}>Newer</button><span>${data.total?offset+1:0}–${Math.min(offset+50,data.total)} of ${data.total}</span><button class="button secondary compact" id="kitchen-older" ${offset+50>=data.total?'disabled':''}>Older</button></div>`;
   if($('#new-kitchen-order'))$('#new-kitchen-order').onclick=()=>openOrderEditor();
   if(manager()){const repeat=document.createElement('button');repeat.className='button secondary';repeat.id='repeat-previous-order';repeat.textContent='Repeat previous order';repeat.onclick=openPreviousOrders;$('#new-kitchen-order').before(repeat);}
   root().querySelectorAll('[data-kitchen-order]').forEach(b=>b.onclick=()=>{selected=b.dataset.kitchenOrder;showOrder(selected,true);});
   $('#kitchen-newer').onclick=()=>{offset=Math.max(0,offset-50);selected=null;render();};$('#kitchen-older').onclick=()=>{offset+=50;selected=null;render();};
   if(selected&&!data.orders.some(o=>o.id===selected))selected=null;
   if(selected)await showOrder(selected);
  }catch(e){if(valid(version,session)){$('#kitchen-body').innerHTML='';error(e.message);}}
 }
 async function showOrder(id,scroll=false){
  const version=epoch,session=P.getSessionVersion(),detail=++detailEpoch,el=$('#kitchen-detail');if(!el)return;el.innerHTML='<p class="muted">Loading order…</p>';current=null;
  try{const o=await A.kitchenOrder(id);if(!valid(version,session)||detail!==detailEpoch||selected!==id)return;current=o;
   el.innerHTML=`<section class="panel kitchen-order-detail"><div class="manage-toolbar"><div><p class="eyebrow">${o.completed_at?'COMPLETED ORDER':'TO MAKE'}</p><h2>${E(o.title)}</h2></div><button class="button ghost" id="close-kitchen-order">Close order</button></div>${o.notes?`<p class="kitchen-recipe">${E(o.notes)}</p>`:''}<p class="field-hint">Created by ${E(o.created_by)} · ${E(stamp(o.created_at))}</p>${o.completed_at?`<p class="notice">Checked and completed by ${E(o.completed_by)} · ${E(stamp(o.completed_at))}. These are the recipes saved at completion.</p>`:'<p class="field-hint">Recipes below reflect the saved food items. Each recipe includes the ingredient amounts and cooking instructions entered by management.</p>'}<div class="kitchen-lines">${o.lines.map(l=>`<details class="kitchen-line"><summary><span class="kitchen-quantity">${l.quantity}×</span><span><strong>${E(l.name)}</strong><small>Open recipe</small></span></summary><div class="kitchen-recipe">${E(l.recipe)}</div></details>`).join('')}</div>${manager()?`<div class="kitchen-actions">${o.completed_at?'<button class="button secondary" id="reopen-kitchen-order">Reopen order</button>':'<button class="button secondary" id="edit-kitchen-order">Edit order</button><button class="button primary" id="complete-kitchen-order">Checked & filled — complete order</button>'}</div>`:''}<p class="field-hint">Last updated by ${E(o.updated_by)} · ${E(stamp(o.updated_at))}</p></section>`;
   $('#close-kitchen-order').onclick=()=>{detailEpoch++;selected=null;current=null;el.innerHTML='';};
   if($('#edit-kitchen-order'))$('#edit-kitchen-order').onclick=()=>openOrderEditor(o);
   if(manager()){
    const duplicate=document.createElement('button');duplicate.className='button secondary';duplicate.id='duplicate-kitchen-order';duplicate.type='button';duplicate.textContent='Duplicate order';duplicate.onclick=()=>openOrderEditor(o,true);el.querySelector('.kitchen-actions').prepend(duplicate);
   }
   if($('#complete-kitchen-order'))$('#complete-kitchen-order').onclick=()=>changeStatus(o,true);
   if($('#reopen-kitchen-order'))$('#reopen-kitchen-order').onclick=()=>changeStatus(o,false);
   if(scroll)el.scrollIntoView({behavior:'smooth',block:'start'});
  }catch(e){if(valid(version,session)&&detail===detailEpoch){el.innerHTML='';error(e.message);}}
 }
 function drawFoods(){
  $('#kitchen-body').innerHTML=`<div class="manage-toolbar"><div><h2>Saved food items & recipes</h2><p class="muted">Reuse these foods in new orders with any quantity.</p></div>${manager()?'<button class="button primary" id="new-order-food">+ Add food item</button>':''}</div>${manager()?`<label class="kitchen-check"><input type="checkbox" id="show-archived-foods" ${archivedFoods?'checked':''}>Show archived food items</label>`:''}<div class="kitchen-grid">${foods.map(f=>`<section class="panel kitchen-food-card"><h3>${E(f.name)}</h3>${!f.active?'<span class="kitchen-status">Archived</span>':''}<details><summary>View recipe</summary><div class="kitchen-recipe">${E(f.recipe)}</div></details>${manager()?`<div class="kitchen-actions"><button class="button secondary compact" data-edit-order-food="${E(f.id)}">Edit food & recipe</button><button class="button ghost compact" data-archive-order-food="${E(f.id)}">${f.active?'Archive':'Restore'}</button></div>`:''}</section>`).join('')||`<section class="panel kitchen-empty"><h3>No ${archivedFoods?'archived':'saved'} food items</h3><p class="muted">${manager()?'Add a food item and its recipe to start building repeat orders.':'Management will add food items and recipes here.'}</p></section>`}</div>`;
  if($('#new-order-food'))$('#new-order-food').onclick=()=>{editor={kind:'food',id:crypto.randomUUID(),revision:0,name:'',recipe:'',active:true};render();};
  if($('#show-archived-foods'))$('#show-archived-foods').onchange=e=>{archivedFoods=e.target.checked;render();};
  root().querySelectorAll('[data-edit-order-food]').forEach(b=>b.onclick=()=>{editor={kind:'food',...foods.find(f=>f.id===b.dataset.editOrderFood)};render();});
  root().querySelectorAll('[data-archive-order-food]').forEach(b=>b.onclick=()=>{const f=foods.find(f=>f.id===b.dataset.archiveOrderFood);mutate(()=>A.saveOrderFood({...f,active:!f.active}),()=>{selected=null;},f.active?'Food archived. Existing orders keep their recipe.':'Food restored.');});
 }
 function openOrderEditor(o=null,duplicate=false){
  if(!manager()||busy)return;
  editor={kind:'order',id:duplicate?crypto.randomUUID():o?.id||crypto.randomUUID(),revision:duplicate?0:o?.revision||0,title:o?.title||'',notes:o?.notes||'',lines:o?o.lines.map(l=>({...l})):[],duplicate};selected=null;current=null;render();
 }
 function openPreviousOrders(){
  if(!manager()||busy)return;editor={kind:'previous',completed:true,offset:0,orderId:''};selected=null;current=null;render();
 }
 function drawPreviousOrders(data){
  if(!manager()||editor?.kind!=='previous')return;const d=editor;
  if(d.offset>=data.total&&d.offset>0){d.offset=Math.max(0,Math.floor((data.total-1)/50)*50);render();return;}
  $('#kitchen-body').innerHTML=`<section class="panel manage-form"><h2>Repeat a previous order</h2><p class="muted">Choose a saved order by name and date, then adjust the quantities before saving a new order.</p><label>Show orders<select id="previous-order-status"><option value="completed" ${d.completed?'selected':''}>Completed orders</option><option value="active" ${!d.completed?'selected':''}>Active orders</option></select></label><label>Previous order<select id="previous-order-choice"><option value="">Choose an order</option>${data.orders.map(o=>`<option value="${E(o.id)}" ${o.id===d.orderId?'selected':''}>${E(o.title)} — ${E(stamp(o.created_at))}</option>`).join('')}</select></label>${!data.total?`<p class="notice">No ${d.completed?'completed':'active'} orders yet. You can change the selection above or create a new order.</p>`:''}<div class="truck-pager"><button class="button secondary compact" id="previous-order-newer" ${d.offset===0?'disabled':''}>Newer</button><span>${data.total?d.offset+1:0}–${Math.min(d.offset+50,data.total)} of ${data.total}</span><button class="button secondary compact" id="previous-order-older" ${d.offset+50>=data.total?'disabled':''}>Older</button></div><div class="kitchen-actions"><button class="button primary" id="use-previous-order" ${!d.orderId?'disabled':''}>Use this order</button><button class="button secondary" id="previous-order-new">Start a new order</button><button class="button ghost" id="cancel-previous-order">Cancel</button></div></section>`;
  $('#previous-order-status').onchange=e=>{d.completed=e.target.value==='completed';d.offset=0;d.orderId='';render();};
  $('#previous-order-choice').onchange=e=>{d.orderId=e.target.value;$('#use-previous-order').disabled=!d.orderId;};
  $('#previous-order-newer').onclick=()=>{d.offset=Math.max(0,d.offset-50);d.orderId='';render();};$('#previous-order-older').onclick=()=>{d.offset+=50;d.orderId='';render();};
  $('#previous-order-new').onclick=()=>openOrderEditor();$('#cancel-previous-order').onclick=()=>{editor=null;render();};
  $('#use-previous-order').onclick=async()=>{
   const version=epoch,session=P.getSessionVersion(),id=d.orderId;if(!id||!manager())return;$('#use-previous-order').disabled=true;$('#previous-order-choice').disabled=true;
   try{const order=await A.kitchenOrder(id);if(valid(version,session)&&manager())openOrderEditor(order,true);}
   catch(e){if(valid(version,session)){error(e.message);$('#use-previous-order').disabled=false;$('#previous-order-choice').disabled=false;}}
  };
 }
 function drawEditor(){
  if(!editor||!manager())return;const d=editor;
  if(d.kind==='food'){
   $('#kitchen-body').innerHTML=`<form id="order-food-form" class="panel manage-form"><h2>${d.revision?'Edit food & recipe':'Add food item'}</h2><label>Food name<input id="order-food-name" required maxlength="120" value="${E(d.name)}"></label><label>Recipe & cooking instructions<textarea id="order-food-recipe" required maxlength="12000" rows="10" placeholder="Include ingredient amounts, equipment and any batch size staff should know.">${E(d.recipe)}</textarea></label><p class="field-hint">This item stays saved for repeat orders. Recipe changes apply to active orders; completed orders keep their saved recipes.</p><div class="kitchen-actions"><button class="button primary" id="save-order-food" type="submit">Save food item</button><button class="button secondary" id="cancel-kitchen-editor" type="button">Cancel</button></div></form>`;
   const collect=()=>{d.name=$('#order-food-name').value;d.recipe=$('#order-food-recipe').value;};$('#order-food-form').oninput=collect;
   $('#order-food-form').onsubmit=e=>{e.preventDefault();collect();mutate(()=>A.saveOrderFood(d),()=>{editor=null;archivedFoods=!d.active;view='foods';},'Food item and recipe saved.');};
  }else{
   const options=[...foods];for(const l of d.lines)if(!options.some(f=>f.id===l.food_id))options.push({id:l.food_id,name:l.name||'Archived food',active:false});
   $('#kitchen-body').innerHTML=`<form id="kitchen-order-form" class="panel manage-form"><h2>${d.revision?'Edit order':'New order'}</h2><label>Order name / customer<input id="kitchen-title" required maxlength="160" placeholder="e.g. Smoke on the Water — cookie order" value="${E(d.title)}"></label><label>Notes for staff <span class="field-hint">(optional)</span><textarea id="kitchen-notes" maxlength="4000" rows="3">${E(d.notes)}</textarea></label><h3>Food items & quantities</h3><div id="kitchen-editor-lines">${d.lines.map((l,i)=>`<div class="kitchen-edit-line" data-kitchen-line="${i}"><label>Food item<select data-kitchen-field="food" required><option value="">Choose a saved food item</option>${options.filter(f=>f.active||f.id===l.food_id).map(f=>`<option value="${E(f.id)}" ${f.id===l.food_id?'selected':''}>${E(f.name)}${f.active?'':' (archived)'}</option>`).join('')}</select></label><label>Quantity to make<input data-kitchen-field="quantity" type="number" min="1" max="100000" step="1" required value="${E(l.quantity)}"></label><button class="button ghost" type="button" data-remove-kitchen-line="${i}" aria-label="Remove item ${i+1}">Remove</button></div>`).join('')}</div>${foods.length?`<button class="button secondary" id="add-kitchen-line" type="button" ${d.lines.length>=100?'disabled':''}>+ Add food item</button>`:'<p class="notice">Add a saved food item in Food items & recipes before creating an order.</p>'}<div class="kitchen-actions"><button class="button primary" id="save-kitchen-order" type="submit" ${!d.lines.length?'disabled':''}>Save order</button><button class="button secondary" id="cancel-kitchen-editor" type="button">Cancel</button></div></form>`;
   const collect=()=>{d.title=$('#kitchen-title').value;d.notes=$('#kitchen-notes').value;d.lines=[...root().querySelectorAll('[data-kitchen-line]')].map(row=>{const id=row.querySelector('select').value,f=options.find(f=>f.id===id);return{food_id:id,quantity:row.querySelector('input').value,name:f?.name,active:f?.active};});};
   $('#kitchen-title').parentElement.firstChild.textContent='Order name';
   const hint=document.createElement('p');hint.className='field-hint';hint.textContent='Use a name you will recognise when selecting a previous order, such as a customer or event.';$('#kitchen-title').parentElement.after(hint);
   if(!d.revision&&!d.duplicate){const repeat=document.createElement('button');repeat.type='button';repeat.className='button secondary';repeat.id='choose-previous-order';repeat.textContent='Choose a previous order';repeat.onclick=openPreviousOrders;$('#kitchen-order-form h2').after(repeat);}
   if(d.duplicate){
    $('#kitchen-order-form h2').textContent='Duplicate order';
    const note=document.createElement('p');note.className='notice';note.id='duplicate-order-note';note.textContent='Change the quantities, name or notes, then save as a new active order. This copy uses the current saved recipes.';$('#kitchen-order-form h2').after(note);
    if(d.lines.some(l=>!foods.some(f=>f.id===l.food_id))){const missing=document.createElement('p');missing.className='notice';missing.id='duplicate-order-unavailable';missing.textContent='This order contains archived food items. Replace or remove those rows, or restore the foods in Food items & recipes before saving.';note.after(missing);}
   }
   $('#kitchen-order-form').oninput=collect;$('#kitchen-order-form').onchange=collect;
   if($('#add-kitchen-line'))$('#add-kitchen-line').onclick=()=>{collect();d.lines.push({food_id:'',quantity:1});drawEditor();};
   root().querySelectorAll('[data-remove-kitchen-line]').forEach(b=>b.onclick=()=>{collect();d.lines.splice(Number(b.dataset.removeKitchenLine),1);drawEditor();});
   $('#kitchen-order-form').onsubmit=e=>{e.preventDefault();collect();const lines=d.lines.map(l=>({food_id:l.food_id,quantity:Number(l.quantity)}));if(!lines.length||new Set(lines.map(l=>l.food_id)).size!==lines.length){error('Choose each food item once and set its total quantity.');return;}if(d.duplicate&&lines.some(l=>!foods.some(f=>f.id===l.food_id))){error('Replace or remove archived food items, or restore them in Food items & recipes before duplicating this order.');return;}mutate(()=>A.saveKitchenOrder({...d,lines}),result=>{editor=null;view=result.completed_at?'completed':'active';offset=0;selected=result.id;},'Order saved for the team.');};
  }
  $('#cancel-kitchen-editor').onclick=()=>{editor=null;render();};
 }
 async function mutate(operation,done,message){
  if(busy||!manager())return;busy=true;const version=epoch,session=P.getSessionVersion(),controls=[...root().querySelectorAll('button,input,textarea,select')].map(el=>[el,el.disabled]);controls.forEach(([el])=>el.disabled=true);$('#kitchen-error').hidden=true;
  try{const result=await operation();if(!valid(version,session)||!manager())return;done(result);busy=false;await refreshCount();await render();P.toast(message);}
  catch(e){if(valid(version,session))error(e.status&&e.status<500?e.message:'The result is not confirmed yet. Retry the same save or refresh orders to check whether it saved.');}
  finally{if(session===P.getSessionVersion()){busy=false;controls.forEach(([el,disabled])=>{if(el.isConnected)el.disabled=disabled;});}}
 }
 function changeStatus(o,completed){mutate(()=>A.setKitchenOrderStatus(o.id,o.revision,completed),()=>{selected=null;current=null;},completed?'Order checked and completed.':'Order reopened for the team.');}
 setInterval(()=>{if(!document.hidden)refreshCount();},30000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshCount();});
 window.GGOrders={render,clear,syncAccess,refreshCount};syncAccess();
})();
