(function () {
  'use strict';
  const A=GGApi, P=GGPortal, money=GGCore.money, E=P.escape;
  const $=s=>document.querySelector(s);
  let tab='sales', epoch=0, staff=[], report=null, editing=null;
  const owner=()=>P.getProfile()?.role==='owner';
  const localDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  let from=localDate(new Date()),to=from, selectedStaff='';
  function clear(){epoch++;staff=[];report=null;editing=null;document.querySelectorAll('.manage-dialog').forEach(d=>d.remove());}
  function errorBox(message){return `<p class="form-message" role="alert">${E(message)}</p>`;}
  function dialog(title,content){
    $('.manage-dialog')?.remove();
    const d=document.createElement('dialog');d.className='manage-dialog';d.setAttribute('aria-labelledby','manage-dialog-title');
    d.innerHTML=`<button type="button" class="dialog-close" aria-label="Close">×</button><h2 id="manage-dialog-title">${E(title)}</h2>${content}`;
    document.body.append(d);d.querySelector('.dialog-close').onclick=()=>d.close();d.showModal();return d;
  }
  function render(){
    if(!owner())return;
    const root=$('#manage-view');epoch++;
    root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">OWNER’S OFFICE</p><h1>Manage</h1><p class="muted">Your team, your menu, and every completed sale.</p></div><span class="owner-badge">Owner access</span></div><div id="manage-tabs" class="segmented manage-tabs">${[['sales','Sales'],['menu','Menu & recipes'],['discounts','Discounts'],['staff','Staff logins'],['application-form','Application form']].map(([id,name])=>`<button type="button" data-manage-tab="${id}" aria-pressed="${tab===id}">${name}</button>`).join('')}</div><div id="manage-content"></div>`;
    $('#manage-tabs').onclick=e=>{const b=e.target.closest('[data-manage-tab]');if(b){tab=b.dataset.manageTab;render();}};
    if(tab==='menu')renderMenu();if(tab==='staff')renderStaff();if(tab==='sales')renderSales();
    if(tab==='discounts')renderDiscounts();
    if(tab==='application-form')window.GGApplications?.renderOwner();
  }
  async function renderDiscounts(){
    const version=epoch;$('#manage-content').innerHTML='<p class="muted">Loading discounts…</p>';
    try {
      const discounts=await A.listDiscounts();if(version!==epoch||!owner())return;
      $('#manage-content').innerHTML=`<div class="manage-toolbar"><p class="muted">Discount buttons are available to supervisors and you. One discount applies to the whole order.</p><button type="button" class="button primary" id="add-discount">+ Add discount</button></div><div class="table-wrap"><table class="manage-table"><thead><tr><th>Button name</th><th>Discount</th><th>Status</th><th>Actions</th></tr></thead><tbody>${discounts.map(d=>`<tr><td><strong>${E(d.name)}</strong></td><td>${d.kind==='percent'?d.amount+'%':money(d.amount)} off</td><td>${d.active?'Enabled':'Disabled'}</td><td><div class="row-actions"><button class="button ghost compact" data-edit-discount="${E(d.id)}">Edit</button><button class="text-button" data-delete-discount="${E(d.id)}">Delete</button></div></td></tr>`).join('')||'<tr><td colspan="4">No discount buttons yet. Add your first discount above.</td></tr>'}</tbody></table></div><p class="dashboard-note">Percentage discounts round to the nearest dollar. Fixed discounts cannot take an order below $0. Past sales retain the original discount details.</p>`;
      $('#add-discount').onclick=()=>editDiscount();
      $('#manage-content').onclick=e=>{const edit=e.target.closest('[data-edit-discount]'),del=e.target.closest('[data-delete-discount]');if(edit)editDiscount(discounts.find(d=>d.id===edit.dataset.editDiscount));if(del)deleteDiscount(discounts.find(d=>d.id===del.dataset.deleteDiscount));};
    } catch(error){if(version===epoch)$('#manage-content').innerHTML=errorBox(error.message);}
  }
  function editDiscount(existing){
    if(!owner())return;const item=existing||{name:'',kind:'percent',amount:10,active:true};
    const d=dialog(existing?'Edit discount':'Add discount',`<form id="discount-form" class="manage-form"><label>Button name<input name="name" maxlength="80" required value="${E(item.name)}" placeholder="e.g. Staff discount"></label><div class="form-grid"><label>Type<select name="kind"><option value="percent" ${item.kind==='percent'?'selected':''}>Percentage (%)</option><option value="fixed" ${item.kind==='fixed'?'selected':''}>Fixed amount ($)</option></select></label><label>Amount<input name="amount" type="number" min="1" max="${item.kind==='percent'?100:1000000}" step="1" required value="${item.amount}"></label></div><label>Status<select name="active"><option value="true" ${item.active?'selected':''}>Enabled</option><option value="false" ${!item.active?'selected':''}>Disabled</option></select></label><p class="field-hint">Supervisors and the owner can select this button on the register.</p><p id="discount-error" class="form-message" role="alert" hidden></p><button class="button primary full" type="submit">Save discount</button></form>`);
    const form=$('#discount-form');form.elements.kind.onchange=()=>{form.elements.amount.max=form.elements.kind.value==='percent'?'100':'1000000';};
    form.onsubmit=async e=>{
      e.preventDefault();if(!owner())return;const button=form.querySelector('[type=submit]'),message=$('#discount-error');button.disabled=true;message.hidden=true;
      try {
        const values=new FormData(form),discount={id:existing?.id||crypto.randomUUID(),name:String(values.get('name')).trim(),kind:String(values.get('kind')),amount:Number(values.get('amount')),active:values.get('active')==='true'};
        if(!discount.name)throw new Error('Enter a name for the button.');GGCore.discountTotals(100,discount);
        await A.saveDiscount(discount,!!existing);d.close();await P.refresh(false);P.toast('Discount saved. Supervisors can refresh their register to load it.');
      }catch(error){message.textContent=error.message;message.hidden=false;}finally{button.disabled=false;}
    };
  }
  function deleteDiscount(discount){
    if(!discount||!owner())return;
    const d=dialog('Delete '+discount.name+'?',`<p class="dialog-copy muted">This removes the button from the register. Previous sales keep their discount details.</p><p id="discount-delete-error" role="alert"></p><button class="button danger full" id="confirm-discount-delete">Delete discount</button>`);
    $('#confirm-discount-delete').onclick=async e=>{e.target.disabled=true;try{await A.deleteDiscount(discount.id);d.close();await P.refresh(false);P.toast('Discount deleted.');}catch(error){$('#discount-delete-error').textContent=error.message;e.target.disabled=false;}};
  }
  function renderMenu(){
    $('#manage-content').innerHTML=`<div class="manage-toolbar"><p class="muted">Changes update the register and recipe book together.</p><button type="button" class="button primary" id="add-menu-item">+ Add item</button></div><div class="table-wrap"><table class="manage-table"><thead><tr><th>Item</th><th>Type</th><th>Price</th><th>Recipe</th><th>Actions</th></tr></thead><tbody>${P.getItems().map(i=>`<tr><td><strong>${E(i.name)}</strong><small>${E(i.category)}</small></td><td>${i.kind==='food'?'Food':'Drink'}</td><td>${money(i.price)}</td><td>${i.recipe.status==='missing'?'Not added':i.recipe.status==='needs-detail'?'Needs detail':'Ready'}</td><td><div class="row-actions"><button class="button ghost compact" data-edit-item="${E(i.id)}">Edit</button><button class="text-button" data-delete-item="${E(i.id)}">Delete</button></div></td></tr>`).join('')}</tbody></table></div><details class="import-panel"><summary>Import existing pictures and cheat sheets</summary><p class="muted">Select the supplied assets folder once to upload your original images. Saved menu pictures are snapshots; they do not change when you edit prices here.</p><label class="button secondary" for="asset-folder">Choose assets folder</label><input id="asset-folder" type="file" webkitdirectory multiple hidden><p id="asset-progress" role="status"></p></details>`;
    for(const item of P.getItems().filter(i=>i.recipe?.status==='not-needed')) $(`[data-edit-item="${item.id}"]`).closest('tr').children[3].textContent='No recipe needed';
    $('#add-menu-item').onclick=()=>editItem();
    $('#manage-content').onclick=e=>{const edit=e.target.closest('[data-edit-item]'),del=e.target.closest('[data-delete-item]');if(edit)editItem(edit.dataset.editItem);if(del)deleteItem(del.dataset.deleteItem);};
    $('#asset-folder').onchange=importAssets;
  }
  async function importAssets(event){
    if(!owner())return;
    const files=[...event.target.files], output=$('#asset-progress');let done=0;
    event.target.disabled=true;
    try { for(const file of files){
      const relative=file.webkitRelativePath.split('/').slice(1).join('/');
      if(!/^(products|recipes|menus)\/[a-z0-9_-]+\.png$/i.test(relative))continue;
      await A.uploadAsset(file,relative);done++;output.textContent=`Uploaded ${done} pictures…`;
    } output.textContent=`Uploaded ${done} pictures. Refresh the page to display them.`; }
    catch(error){output.textContent=error.message+' Uploaded '+done+' so far. You can safely retry.';}
    finally{event.target.disabled=false;}
  }
  function editItem(id){
    if(!owner())return;
    editing=P.getItems().find(i=>i.id===id)||null;
    const item=editing||{name:'',description:'',kind:'food',category:'',price:0,recipe:{status:'missing',ingredients:[],equipment:[],notes:[]}};
    const recipe=item.recipe||{};
    const d=dialog(editing?'Edit '+item.name:'Add menu item',`<form id="item-form" class="manage-form"><div class="form-grid"><label>Name<input name="name" maxlength="100" required value="${E(item.name)}"></label><label>Price ($)<input name="price" type="number" min="0" max="1000000" step="1" required value="${item.price}"></label><label>Type<select name="kind"><option value="food" ${item.kind==='food'?'selected':''}>Food</option><option value="drink" ${item.kind==='drink'?'selected':''}>Drink</option></select></label><label>Category<input name="category" maxlength="80" required value="${E(item.category)}" list="category-options"><datalist id="category-options">${[...new Set(P.getItems().map(i=>i.category))].map(c=>`<option value="${E(c)}">`).join('')}</datalist></label></div><label>Description<textarea name="description" maxlength="500" rows="2">${E(item.description)}</textarea></label><label>Picture (optional)<input name="picture" type="file" accept="image/png,image/jpeg,image/webp"></label><h3>Recipe</h3><label>Recipe status<select name="status"><option value="ready" ${recipe.status==='ready'?'selected':''}>Ready</option><option value="needs-detail" ${recipe.status==='needs-detail'?'selected':''}>Needs detail</option><option value="missing" ${recipe.status==='missing'?'selected':''}>Not added yet</option></select></label><label>Ingredients<span class="field-hint">One per line: quantity | ingredient. Example: 1x | Bun. Use ? for an unknown quantity.</span><textarea name="ingredients" rows="6" maxlength="8000" placeholder="1x | Bun">${E((recipe.ingredients||[]).map(i=>(i.quantity??'?')+' | '+i.item).join('\n'))}</textarea></label><label>Equipment<span class="field-hint">One item per line.</span><textarea name="equipment" rows="2" maxlength="1000">${E((recipe.equipment||[]).join('\n'))}</textarea></label><label>Recipe notes<textarea name="notes" rows="2" maxlength="3000">${E((recipe.notes||[]).join('\n'))}</textarea></label><p id="item-error" class="form-message" role="alert" hidden></p><button class="button primary full" type="submit">Save item</button></form>`);
    const statusSelect=$('#item-form [name=status]');
    statusSelect.add(new Option('No recipe needed','not-needed',false,recipe.status==='not-needed'));
    const toggleRecipeFields=()=>{for(const name of ['ingredients','equipment']) { const input=$('#item-form [name='+name+']');input.disabled=statusSelect.value==='not-needed';input.closest('label').hidden=statusSelect.value==='not-needed'; }};
    statusSelect.onchange=toggleRecipeFields;toggleRecipeFields();
    $('#item-form').onsubmit=async e=>{
      e.preventDefault();if(!owner())return;const form=e.target,button=form.querySelector('[type=submit]'),msg=$('#item-error');button.disabled=true;msg.hidden=true;
      try{
        const values=new FormData(form),status=values.get('status');
        const lines=String(values.get('ingredients')).split('\n').map(s=>s.trim()).filter(Boolean);
        const ingredients=['missing','not-needed'].includes(status)?[]:lines.map(line=>{const at=line.indexOf('|');if(at<1 || !line.slice(at+1).trim())throw new Error('Each ingredient needs a quantity and name, separated by |.');const quantity=line.slice(0,at).trim();return{quantity:quantity==='?'?null:quantity,item:line.slice(at+1).trim()};});
        if(status==='ready'&&(!ingredients.length||ingredients.some(i=>i.quantity===null)))throw new Error('Add quantities for a ready recipe, or choose Needs detail.');
        const split=name=>String(values.get(name)).split('\n').map(s=>s.trim()).filter(Boolean);
        const recipe={status,ingredients,equipment:['missing','not-needed'].includes(status)?[]:split('equipment'),notes:split('notes')};
        const previous=editing?.recipe;
        if(previous?.sheet && JSON.stringify({...previous,sheet:undefined})===JSON.stringify(recipe))recipe.sheet=previous.sheet;
        const name=String(values.get('name')).trim(),category=String(values.get('category')).trim(),price=Number(values.get('price'));
        if(!name||!category||!Number.isInteger(price)||price<0||price>1000000)throw new Error('Enter a name, category and whole-dollar price.');
        let image=editing?.image||'';const file=values.get('picture');
        if(file?.size){if(file.size>10485760||!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error('Choose a PNG, JPEG or WebP image up to 10 MB.');const extension={ 'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[file.type];image='products/custom-'+crypto.randomUUID()+'.'+extension;await A.uploadAsset(file,image);}
        const item={id:editing?.id||'item-'+crypto.randomUUID(),name,category,price,description:String(values.get('description')).trim(),kind:String(values.get('kind')),image,recipe,active:true,sort_order:editing?.sort_order??Math.max(0,...P.getItems().map(i=>i.sort_order))+1};
        await A.saveItem(item,!!editing);d.close();await P.refresh(false);P.toast('Item saved. Staff can refresh to load the change.');
      }catch(error){msg.textContent=error.message;msg.hidden=false;}finally{button.disabled=false;}
    };
  }
  function deleteItem(id){
    const item=P.getItems().find(i=>i.id===id);if(!item||!owner())return;
    const d=dialog('Delete '+item.name+'?',`<p class="muted dialog-copy">This removes the item from the register and recipe book. Previous sales keep their original item name and price.</p><p id="delete-error" role="alert"></p><button class="button danger full" id="confirm-delete">Delete item</button>`);
    $('#confirm-delete').onclick=async e=>{e.target.disabled=true;try{await A.deleteItem(id);d.close();await P.refresh(false);P.toast('Item deleted.');}catch(error){$('#delete-error').textContent=error.message;e.target.disabled=false;}};
  }
  async function renderStaff(){
    const version=epoch;$('#manage-content').innerHTML='<p class="muted">Loading staff logins…</p>';
    try{const data=await A.manage('list_staff');if(version!==epoch||!owner())return;staff=data.staff;
      $('#manage-content').innerHTML=`<div class="manage-toolbar"><p class="muted">You choose the username. Employees choose their own first password.</p><button class="button primary" id="add-staff">+ Create login</button></div><div class="table-wrap"><table class="manage-table"><thead><tr><th>Name</th><th>Username</th><th>Access</th><th>Actions</th></tr></thead><tbody>${staff.map(s=>`<tr><td><strong>${E(s.display_name)}</strong></td><td>${E(s.username)}</td><td>${s.role==='owner'?'Owner':s.needs_setup?'Awaiting first login':s.active?'Employee':'Revoked'}</td><td>${s.role==='owner'?'<span class="muted">Your account</span>':`<div class="row-actions">${s.needs_setup?`<button class="button ghost compact" data-renew-setup="${E(s.user_id)}">New setup link</button>`:`<button class="button ghost compact" data-reset-staff="${E(s.user_id)}">Reset password</button>`}<button class="text-button" data-delete-staff="${E(s.user_id)}">Delete</button></div>`}</td></tr>`).join('')}</tbody></table></div><p class="dashboard-note">Deleted employees remain in past sales reports. Their account loses access immediately.</p>`;
      $('#add-staff').onclick=()=>staffForm();$('#manage-content').onclick=e=>{const reset=e.target.closest('[data-reset-staff]'),del=e.target.closest('[data-delete-staff]'),renew=e.target.closest('[data-renew-setup]');if(reset)staffForm(reset.dataset.resetStaff);if(del)deleteStaff(del.dataset.deleteStaff);if(renew)renewSetup(renew.dataset.renewSetup,renew);};
      for(const member of staff.filter(s=>s.role!=='owner')) {
        const cell=$(`[data-delete-staff="${member.user_id}"]`).closest('tr').children[2];
        cell.innerHTML=`<select data-staff-role="${E(member.user_id)}" aria-label="Role for ${E(member.display_name)}"><option value="staff" ${member.role==='staff'?'selected':''}>Employee</option><option value="food_truck" ${member.role==='food_truck'?'selected':''}>Food Truck</option><option value="supervisor" ${member.role==='supervisor'?'selected':''}>Supervisor</option></select>${member.needs_setup?'<small>Awaiting first login</small>':!member.active?'<small>Revoked</small>':''}`;
      }
      $('#manage-content').onchange=async e=>{
        const select=e.target.closest('[data-staff-role]');if(!select||!owner())return;
        const member=staff.find(s=>s.user_id===select.dataset.staffRole),previous=member.role;select.disabled=true;
        try{await A.manage('set_role',{user_id:member.user_id,role:select.value});member.role=select.value;P.toast(member.display_name+' is now '+(member.role==='supervisor'?'a supervisor. Refresh to update access.':member.role==='food_truck'?'a food truck driver. Refresh to see Food trucks.':'an employee. Truck and discount access are removed.'));}
        catch(error){select.value=previous;P.toast(error.message);}finally{select.disabled=false;}
      };
    }catch(error){if(version===epoch)$('#manage-content').innerHTML=errorBox(error.message);}
  }
  function staffForm(id){
    const member=staff.find(s=>s.user_id===id);if(!owner())return;
    const d=dialog(member?'Reset password for '+member.display_name:'Create employee login',`<form class="manage-form" id="staff-form">${member?'<label>New password<input name="password" type="password" minlength="12" maxlength="128" required autocomplete="new-password"></label><p class="muted">Use at least 12 characters. Share this replacement password privately.</p>':`<label>Employee name<input name="name" maxlength="80" required autocomplete="off"></label><label>Username<input name="username" type="text" minlength="3" maxlength="24" pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,23}" autocapitalize="none" spellcheck="false" required autocomplete="off"><span class="field-hint">3–24 letters, numbers, dots, dashes or underscores.</span></label><p class="muted">They will choose their own password using the private setup link you receive next.</p>`}<p class="form-message" id="staff-error" role="alert" hidden></p><button class="button primary full" type="submit">${member?'Set password':'Create login & setup link'}</button></form>`);
    $('#staff-form').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('[type=submit]');button.disabled=true;const values=Object.fromEntries(new FormData(e.target));try{const result=await A.manage(member?'reset_password':'create_staff',{...values,...(member?{user_id:id}:{})});e.target.reset();d.close();render();if(member)P.toast('Password updated.');else showSetupLink(result);}catch(error){$('#staff-error').textContent=error.message;$('#staff-error').hidden=false;}finally{button.disabled=false;}};
  }
  async function renewSetup(id,button){
    button.disabled=true;try{showSetupLink(await A.manage('renew_activation',{user_id:id}));}catch(error){P.toast(error.message);}finally{button.disabled=false;}
  }
  function showSetupLink(result){
    const link=new URL('activate.html',location.href);link.hash=new URLSearchParams({username:result.username,code:result.code}).toString();
    const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
    dialog('Ready for their first login',`<div class="manage-form"><p>Username: <strong>${E(result.username)}</strong></p><p class="muted">Send this private link to that employee. They’ll choose their own password. It works once and expires on ${E(new Date(result.expires).toLocaleDateString())}.</p>${local?'<p class="notice">This site is currently running on your computer. Publish it before sharing links with employees. The setup code will also work on the published site.</p>':''}<label>Private setup link<textarea id="employee-setup-link" rows="4" readonly>${E(link.href)}</textarea></label><button class="button primary full" id="copy-setup-link">Copy setup link</button><details><summary>Or share the username and setup code</summary><label>Setup code<textarea rows="3" readonly>${E(result.code)}</textarea></label></details><p class="field-hint">The code is only shown now. If you lose it, choose New setup link in Staff logins.</p></div>`);
    $('#copy-setup-link').onclick=async()=>{try{await navigator.clipboard.writeText(link.href);P.toast('Setup link copied.');}catch{$('#employee-setup-link').focus();$('#employee-setup-link').select();P.toast('Select and copy the setup link.');}};
  }
  function deleteStaff(id){
    const member=staff.find(s=>s.user_id===id);if(!owner()||!member||member.role==='owner')return;
    const d=dialog('Delete '+member.display_name+'’s login?',`<p class="muted dialog-copy">They will lose access to the staff hub. Their completed sales stay in your reports.</p><p id="staff-delete-error" role="alert"></p><button class="button danger full" id="confirm-staff-delete">Delete login</button>`);
    $('#confirm-staff-delete').onclick=async e=>{e.target.disabled=true;try{await A.manage('delete_staff',{user_id:id});d.close();render();P.toast('Employee login deleted.');}catch(error){$('#staff-delete-error').textContent=error.message;e.target.disabled=false;}};
  }
  function renderSales(){
    $('#manage-content').innerHTML=`<form class="sales-filters" id="sales-filters"><label>From<input type="date" name="from" required value="${from}"></label><label>Through<input type="date" name="to" required value="${to}"></label><button class="button secondary" type="submit">Show sales</button></form><p class="field-hint">Dates and times use your device’s local time. Only completed sales are counted.</p><div id="sales-results"></div>`;
    $('#sales-filters').onsubmit=e=>{e.preventDefault();const values=new FormData(e.target);from=String(values.get('from'));to=String(values.get('to'));loadSales();};loadSales();
  }
  async function loadSales(){
    const version=++epoch,output=$('#sales-results');output.innerHTML='<p class="muted">Loading sales…</p>';
    try{const start=new Date(from+'T00:00:00'),end=new Date(to+'T00:00:00');end.setDate(end.getDate()+1);if(!(start<end))throw new Error('Choose an end date on or after the start date.');
      report=await A.salesReport(start.toISOString(),end.toISOString());if(version!==epoch||!owner())return;drawSales();
    }catch(error){if(version===epoch)output.innerHTML=errorBox(error.message);}
  }
  function drawSales(){
    if(!report)return;const current=report.by_staff.find(s=>s.cashier_id===selectedStaff);if(selectedStaff&&!current)selectedStaff='';const summary=current||report;
    const recent=report.recent.filter(s=>!selectedStaff||s.cashier_id===selectedStaff);
    $('#sales-results').innerHTML=`<div class="stats-grid"><div class="stat-card"><div class="stat-top">Total sales</div><div class="stat-value">${money(Number(summary.total))}</div><small>${selectedStaff?E(current.cashier_name):'All employees'}</small></div><div class="stat-card"><div class="stat-top">Completed orders</div><div class="stat-value">${summary.transactions}</div><small>Within the chosen dates</small></div><div class="stat-card"><div class="stat-top">Items sold</div><div class="stat-value">${summary.items}</div><small>Food and drinks</small></div></div><section class="panel"><h2>Sales by employee</h2><div class="table-wrap"><table class="manage-table"><thead><tr><th>Employee</th><th>Orders</th><th>Items</th><th>Sales</th></tr></thead><tbody>${report.by_staff.length?report.by_staff.map(s=>`<tr><td>${E(s.cashier_name)}</td><td>${s.transactions}</td><td>${s.items}</td><td><strong>${money(Number(s.total))}</strong></td></tr>`).join(''):'<tr><td colspan="4">No completed sales in this date range.</td></tr>'}</tbody></table></div></section><section class="panel transaction-panel"><div class="manage-toolbar"><h2>Transaction history</h2><select id="sales-person" aria-label="Filter sales by employee"><option value="">All employees</option>${report.by_staff.map(s=>`<option value="${E(s.cashier_id)}" ${selectedStaff===s.cashier_id?'selected':''}>${E(s.cashier_name)}</option>`).join('')}</select></div><p class="field-hint">Latest 200 transactions in this date range. Totals above include every matching sale.</p><div class="table-wrap"><table class="manage-table"><thead><tr><th>When</th><th>Employee</th><th>Items</th><th>Total</th><th></th></tr></thead><tbody>${recent.map(s=>`<tr><td>${E(new Date(s.created_at).toLocaleString())}</td><td>${E(s.cashier_name)}</td><td>${s.item_count}</td><td>${money(Number(s.total))}</td><td><button class="button ghost compact" data-sale="${E(s.id)}">View order</button></td></tr>`).join('')||'<tr><td colspan="5">No transactions to display.</td></tr>'}</tbody></table></div></section>`;
    const totals=document.createElement('div');totals.className='discount-summary';
    totals.innerHTML=`<span>Before discounts: <strong>${money(Number(summary.subtotal??summary.total))}</strong></span><span>Discounts given: <strong>${money(Number(summary.discounts||0))}</strong></span><span>Total sales shows the amount charged after discounts.</span>`;
    $('#sales-results .stats-grid').after(totals);
    const table=$('#sales-results .manage-table');
    const heading=document.createElement('th');heading.textContent='Discounts';table.tHead.rows[0].append(heading);
    report.by_staff.forEach((s,index)=>{const cell=table.tBodies[0].rows[index].insertCell();cell.textContent=money(Number(s.discounts||0));});
    $('#sales-person').onchange=e=>{selectedStaff=e.target.value;drawSales();};$('#sales-results').onclick=e=>{const b=e.target.closest('[data-sale]');if(b)showSale(b.dataset.sale);};
  }
  async function showSale(id){
    const sale=report.recent.find(s=>s.id===id);if(!sale)return;
    const d=dialog('Completed order','<div id="sale-details"><p class="muted">Loading order…</p></div>');
    try{const lines=await A.saleDetails(id);if(!owner()||!d.isConnected)return;
      $('#sale-details').innerHTML=`<p class="dialog-copy muted">${E(sale.cashier_name)} · ${E(new Date(sale.created_at).toLocaleString())}</p><ul class="ingredient-list">${lines.map(l=>`<li><span>${l.quantity}× ${E(l.item_name)}<small class="field-hint">${money(l.unit_price)} each</small></span><strong>${money(Number(l.line_total))}</strong></li>`).join('')}</ul>${sale.discount_name?`<div class="discount-summary"><span>Subtotal: ${money(Number(sale.subtotal))}</span><span>${E(sale.discount_name)} (${sale.discount_kind==='percent'?sale.discount_value+'%':money(sale.discount_value)} off): <strong>−${money(Number(sale.discount_amount))}</strong></span></div>`:''}<div class="total-row dialog-copy"><span>Total charged</span><strong>${money(Number(sale.total))}</strong></div><p class="field-hint">Sale reference: ${E(sale.id)}</p>`;
    }catch(error){if(d.isConnected)$('#sale-details').innerHTML=errorBox(error.message);}
  }
  window.GGManage={render,clear};
})();
