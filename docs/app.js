(function () {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const C = GGCore;
  const A = GGApi;
  let items = [], resources = [], profile = null, cart = {}, previousCart = null, toastTimer = null;
  let registerFilter = { query: '', kind: 'all', category: 'all' }, recipeFilter = { query: '', kind: 'all' };
  let accessCheck = null, loggingOut = false;
  let accessVersion = 0;
  let saleBusy = false, saleAttempt = null;
  let truckState={trucks:[],active_truck_id:null,staff_food_available_at:null}, truckChanging=false, staffFood=false, previousStaffFood=false;
  const canTruck=()=>['owner','supervisor','food_truck'].includes(profile?.role);
  const canManagement=()=>['owner','supervisor'].includes(profile?.role);
  const orderContext=()=>saleAttempt?(saleAttempt.context||{truck_id:null,staff_food:false}):{truck_id:canTruck()?truckState.active_truck_id:null,staff_food:staffFood&&canTruck()&&!!truckState.active_truck_id};
  function syncTruckAccess(){ window.GGOrders?.syncAccess();$('#management-nav').hidden=!canManagement();if(!canManagement()){$('#management-view').innerHTML='';window.GGApplications?.clear();}$('#trucks-nav').hidden=!canTruck();if(!canTruck()){truckState={trucks:[],active_truck_id:null};if(!saleAttempt)staffFood=false;} }
  let discounts = [], selectedDiscount = null, previousDiscount = null;
  const canDiscount = () => ['owner','supervisor'].includes(profile?.role);
  const discountSnapshot = d => d ? {id:d.id,name:d.name,kind:d.kind,amount:d.amount} : null;
  function orderDiscount() { return saleAttempt ? saleAttempt.discount || null : canDiscount() ? discountSnapshot(discounts.find(d=>d.id===selectedDiscount && d.active)) : null; }
  function orderSummary() { const order=C.orderSummary(cart,orderItems()); return {...order,...C.discountTotals(order.total,orderDiscount()),...(orderContext().staff_food?{total:0}:{} )}; }
  const icons = {
    ticket: '<path d="M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4V5Zm12 0v2m0 4v2m0 4v2"/>',
    truck: '<path d="M2 6h12v12H2zM14 10h4l4 4v4h-8M18 10v4h4"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/>',
    settings: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    register: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 12h1m6 0h1m-8 4h1m6 0h1"/>',
    book: '<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Zm0 0v15"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
    bag: '<path d="M5 7h14l1 14H4L5 7Z"/><path d="M8 7V6a4 4 0 0 1 8 0v1"/>',
    menu: '<path d="M7 3h10l3 3v15H4V3h3Zm8 0v5h5M8 12h8m-8 4h8"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>'
  };
  const svg = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.menu}</svg>`;
  function decorate() { $$('[data-icon]').forEach(el => { el.innerHTML = svg(el.dataset.icon); el.removeAttribute('data-icon'); }); }
  function image(item) { return `<span class="product-image"><img ${item.image ? `data-asset="${escape(item.image)}"` : 'src="assets/logo.png"'} alt="" width="88" height="88"></span>`; }
  function loadImages() {
    $$('img[data-asset]').forEach(img => {
      const file = img.dataset.asset;
      img.removeAttribute('data-asset');
      A.asset(file).then(url => { if (profile && img.isConnected) img.src = url; }).catch(() => { if (img.isConnected) { img.hidden = true; img.parentElement.classList.add('image-unavailable'); } });
    });
  }
  function toast(message, undo = false) {
    clearTimeout(toastTimer);
    $('#toast-message').textContent = message;
    $('#undo-clear').hidden = !undo;
    $('#toast').hidden = false;
    toastTimer = setTimeout(() => { $('#toast').hidden = true; previousCart = null; }, undo ? 10000 : 4000);
  }
  function cartKey() { return profile ? 'grin-cart-' + profile.user_id : null; }
  function orderItems() {
    if(!saleAttempt) return items;
    const frozen=saleAttempt.previewItems || saleAttempt.lines.map(l=>({...items.find(i=>i.id===l.id),id:l.id,name:items.find(i=>i.id===l.id)?.name||l.id,price:l.price}));
    return frozen;
  }
  function saveCart() { try { if (cartKey()) { sessionStorage.setItem(cartKey(), JSON.stringify(cart)); sessionStorage.setItem(cartKey()+'-discount',selectedDiscount||'');sessionStorage.setItem(cartKey()+'-staff-food',String(staffFood)); } } catch {} }
  function readCart() { try { cart = C.normalizeCart(JSON.parse(sessionStorage.getItem(cartKey())), items); selectedDiscount=sessionStorage.getItem(cartKey()+'-discount')||null;staffFood=sessionStorage.getItem(cartKey()+'-staff-food')==='true'&&canTruck()&&!!truckState.active_truck_id; } catch { cart = {}; selectedDiscount=null;staffFood=false; } }
  function route() {
    if (!profile) return;
    syncTruckAccess();
    const allowed = ['dashboard','register','recipes','orders','giveaways',...(canTruck()?['trucks']:[]),...(canManagement()?['management']:[]),...(profile.role==='owner'?['manage']:[])];
    const name = allowed.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';
    $$('.page-view').forEach(view => { view.hidden = view.id !== name + '-view'; });
    $$('[data-route]').forEach(link => { if (link.dataset.route === name) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); });
    if (window.matchMedia?.('(max-width: 700px)').matches) $('.main-nav [aria-current="page"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
    $('#page-context').textContent = name[0].toUpperCase() + name.slice(1);
    document.title = $('#page-context').textContent + ' · Grin & Grill';
    if (name === 'dashboard') renderDashboard();
    if (name === 'register') { renderProducts(); renderOrder(); }
    if (name === 'recipes') renderRecipes();
    if (name === 'manage') window.GGManage?.render();
    if (name === 'trucks') window.GGTrucks?.render();
    if (name === 'management') window.GGApplications?.render();
    if (name === 'orders') window.GGOrders?.render();
    if (name === 'giveaways') window.GGGiveaways?.render();
    else window.GGGiveaways?.clear();
    decorate(); loadImages();
  }
  function renderDashboard() {
    const order = orderSummary();
    const supplied = items.filter(item => ['ready','needs-detail'].includes(item.recipe?.status)).length;
    const firstName = (profile.display_name || 'team').split(' ')[0];
    $('#dashboard-view').innerHTML = `<div class="hero"><div><p class="eyebrow">WELCOME TO YOUR STATION</p><h1>Let’s get grinning, ${escape(firstName)}.</h1><p>The menu, the maths, and the recipes. Everything you need for a smooth shift.</p><a class="button primary" href="#register">${svg('register')}Open register</a></div><img src="assets/logo.png" alt=""></div>
      <div class="stats-grid"><div class="stat-card"><div class="stat-top"><span>On the menu</span>${svg('menu')}</div><div class="stat-value">${items.length}</div><small>${items.filter(i => i.kind === 'food').length} food · ${items.filter(i => i.kind === 'drink').length} drinks</small></div><div class="stat-card"><div class="stat-top"><span>Current order</span>${svg('bag')}</div><div class="stat-value">${C.money(order.total)}</div><small>${order.count} ${order.count === 1 ? 'item' : 'items'} in this tab</small></div><div class="stat-card"><div class="stat-top"><span>Recipes on file</span>${svg('book')}</div><div class="stat-value">${supplied}<span class="muted"> / ${items.filter(i=>i.recipe?.status!=='not-needed').length}</span></div><small>${items.filter(i=>i.recipe?.status==='not-needed').length} ${items.filter(i=>i.recipe?.status==='not-needed').length===1?'item needs':'items need'} no recipe</small></div></div>
      <div class="dashboard-grid"><section class="panel"><div class="panel-heading"><h2>Ready when you are</h2></div><div class="quick-links"><a class="quick-link" href="#register"><span>${svg('register')}</span><div><h3>${order.count ? 'Continue this order' : 'Start an order'}</h3><p>Add items, adjust quantities, and see the total.</p></div></a><a class="quick-link" href="#recipes"><span>${svg('book')}</span><div><h3>Find a recipe</h3><p>Ingredients and equipment, a tap away.</p></div></a></div><p class="dashboard-note">Your register is independent of everyone else’s. Clearing an order starts a fresh one in this tab.</p></section>
      <section class="panel"><div class="panel-heading"><h2>Menu reference</h2><span class="muted">PNG</span></div><div class="resources">${resources.map(r => `<button class="resource" data-resource="${escape(r.id)}" type="button">${svg('menu')}<strong>${escape(r.title)}</strong><span>${escape(r.subtitle)} · Download</span></button>`).join('')}</div></section></div>`;
    if(canTruck()) window.GGTrucks?.dashboard();
  }
  function renderProducts() {
    const visible = C.filterItems(items, registerFilter);
    $('#register-result-count').textContent = visible.length + ' items';
    $('#register-grid').innerHTML = visible.length ? visible.map(item => `<button type="button" class="product" data-add="${escape(item.id)}" aria-label="Add ${escape(item.name)}, ${C.money(item.price)}">${cart[item.id] ? `<span class="quantity-badge">${cart[item.id]}</span>` : ''}${image(item)}<span class="product-name">${escape(item.name)}</span><span class="product-bottom"><span class="product-price">${C.money(item.price)}</span><span class="add-symbol" aria-hidden="true">+</span></span></button>`).join('') : '<p class="empty-results">No items found. Try another name or category.</p>';
    loadImages();
  }
  function renderOrder() {
    const order = orderSummary(), discount=orderDiscount();
    const context=orderContext(),truckName=saleAttempt?.truckName||truckState.trucks.find(t=>t.id===context.truck_id)?.name||'Food truck';
    $('#register-truck').hidden=!canTruck();
    $('#register-truck').innerHTML=context.truck_id?`<strong>${escape(truckName)}</strong> · ${context.staff_food?'Staff food · no charge':'Truck stock deducted when saved'}`:'Restaurant mode';
    const mealButton=$('#staff-food');mealButton.hidden=!canTruck()||!context.truck_id;
    const wait=Math.max(0,Math.ceil((Date.parse(truckState.staff_food_available_at||'')-Date.now())/60000))||0;
    mealButton.disabled=saleBusy||!!saleAttempt||truckChanging||(!context.staff_food&&wait>0)||!order.count;
    mealButton.textContent=context.staff_food?'Cancel staff food':wait?`Staff food · ready in ${wait} min`:'Staff food · no charge';
    mealButton.setAttribute('aria-pressed',!!context.staff_food);
    $('#staff-food-note').hidden=!context.staff_food;
    const controls=$('#discount-controls');
    controls.hidden=!canDiscount()||context.staff_food;
    controls.innerHTML=canDiscount()?`<p class="eyebrow">ORDER DISCOUNT</p><div class="discount-buttons"><button type="button" class="discount-button" data-discount="" aria-pressed="${!discount}" ${saleBusy||saleAttempt?'disabled':''}>No discount</button>${discounts.filter(d=>d.active).map(d=>`<button type="button" class="discount-button" data-discount="${escape(d.id)}" aria-pressed="${discount?.id===d.id}" ${saleBusy||saleAttempt||!order.count?'disabled':''}><span>${escape(d.name)}</span><strong>${d.kind==='percent'?d.amount+'%':C.money(d.amount)} off</strong></button>`).join('')}</div><small class="muted">One discount per order. Percentages round to the nearest dollar.</small>`:'';
    $('#discount-breakdown').hidden=!discount;
    $('#discount-breakdown').innerHTML=discount?`<div><span>Subtotal</span><span>${C.money(order.subtotal)}</span></div><div><span>${escape(discount.name)}</span><strong>−${C.money(order.discountAmount)}</strong></div>`:'';
    $('#order-count').textContent = order.count;
    $('#order-total').textContent = C.money(order.total);
    $('#mobile-total').textContent = C.money(order.total);
    $('#clear-order').disabled = !order.count || saleBusy || !!saleAttempt;
    $('#complete-sale').disabled = !order.count || saleBusy || truckChanging;
    $('#complete-sale').textContent = saleBusy ? 'Saving order…' : saleAttempt ? 'Retry saving sale' : context.staff_food?'Record staff food':'Complete sale';
    $('#sale-pending').hidden = !saleAttempt;
    $('#copy-order').disabled = !order.count;
    $('#nav-cart-count').hidden = !order.count;
    $('#nav-cart-count').textContent = order.count;
    $('#order-lines').innerHTML = order.count ? order.lines.map(item => `<div class="order-line" data-line="${escape(item.id)}"><div class="line-main"><strong>${escape(item.name)}</strong><span>${C.money(item.lineTotal)}</span></div><div class="line-meta">${C.money(item.price)} each</div><div class="line-controls"><div class="quantity-controls"><button type="button" data-minus="${escape(item.id)}" aria-label="Decrease ${escape(item.name)}">−</button><span aria-label="Quantity">${item.quantity}</span><button type="button" data-plus="${escape(item.id)}" aria-label="Increase ${escape(item.name)}" ${item.quantity >= C.MAX_QUANTITY ? 'disabled' : ''}>+</button></div><button class="remove-item" type="button" data-remove="${escape(item.id)}" aria-label="Remove ${escape(item.name)}">Remove</button></div></div>`).join('') : `<div class="order-empty"><span class="empty-icon">${svg('bag')}</span><h3>A fresh order.</h3><p>Choose something from the menu to get started.</p></div>`;
  }
  function changeOrder(id, change) {
    if (saleBusy || saleAttempt) { toast('Finish saving this sale before changing the order.'); return; }
    const item = items.find(i => i.id === id);
    if (!item) return;
    if (change > 0 && cart[id] >= C.MAX_QUANTITY) { toast('Maximum 99 of one item per order.'); return; }
    cart = C.changeQuantity(cart, id, change, items);
    if(!Object.keys(cart).length) {selectedDiscount=null;staffFood=false;}
    previousCart = null;
    saveCart(); renderOrder(); renderProducts();
  }
  function recipeState(item) {
    const status = item.recipe?.status || 'missing';
    if(status==='not-needed') return ['No recipe needed',''];
    return status === 'ready' ? ['Recipe ready', ''] : status === 'needs-detail' ? ['Quantity to confirm', 'pending'] : ['Recipe not added', 'missing'];
  }
  function renderRecipes() {
    const visible = C.filterItems(items, recipeFilter);
    $('#recipe-result-count').textContent = visible.length + ' items';
    $('#recipe-grid').innerHTML = visible.length ? visible.map(item => { const [label, cls] = recipeState(item); return `<button class="recipe-card" type="button" data-recipe="${escape(item.id)}" aria-label="View ${escape(item.name)} recipe">${image(item)}<span><h3>${escape(item.name)}</h3><p>${escape(item.category)}</p><span class="status-label ${cls}">${label}</span></span></button>`; }).join('') : '<p class="empty-results">No recipes match your search.</p>';
    loadImages();
  }
  function showRecipe(id) {
    const item = items.find(i => i.id === id);
    if (!item) return;
    const recipe = item.recipe || { status: 'missing' };
    const [label, cls] = recipeState(item);
    if(recipe.status==='not-needed') {
      $('#recipe-detail').innerHTML=`<div class="recipe-detail-header">${image(item)}<div><span class="status-label">No recipe needed</span><h2 id="recipe-dialog-title">${escape(item.name)}</h2><p>${escape(item.description)}</p></div></div><div class="recipe-section"><h3>Ready to sell</h3><p>This item does not need a preparation recipe.</p>${recipe.notes?.length?recipe.notes.map(n=>`<p class="notice">${escape(n)}</p>`).join(''):''}</div>`;
      $('#recipe-dialog').showModal();loadImages();return;
    }
    $('#recipe-detail').innerHTML = `<div class="recipe-detail-header">${image(item)}<div><span class="status-label ${cls}">${label}</span><h2 id="recipe-dialog-title">${escape(item.name)}</h2><p>${escape(item.description)}</p></div></div>` + (recipe.status === 'missing' ? '<div class="recipe-missing"><h3>Recipe not added yet.</h3><p>Preparation details haven’t been supplied for this drink. Check with your manager before preparing it.</p></div>' : `<section class="recipe-section"><h3>INGREDIENTS · ONE SERVING</h3><ul class="ingredient-list">${recipe.ingredients.map(i => `<li><span class="ingredient-quantity ${i.quantity === null ? 'pending' : ''}">${i.quantity === null ? 'To confirm' : escape(i.quantity)}</span><span>${escape(i.item)}</span></li>`).join('')}</ul></section>${recipe.equipment?.length ? `<section class="recipe-section"><h3>EQUIPMENT</h3><div class="equipment-list">${recipe.equipment.map(e => `<span>${escape(e)}</span>`).join('')}</div></section>` : ''}${recipe.notes?.length ? `<div class="recipe-notes">${recipe.notes.map(n => `<p class="notice">${escape(n)}</p>`).join('')}</div>` : ''}${recipe.sheet ? `<div class="recipe-detail-footer"><button class="button secondary" type="button" data-sheet="${escape(item.id)}">${svg('download')}Download original cheat sheet</button></div>` : ''}`);
    $('#recipe-dialog').showModal();
    loadImages();
  }
  async function downloadAsset(file, name) {
    toast('Opening your reference…');
    try { const url = await A.asset(file); if (!profile) return; const link = document.createElement('a'); link.href = url; link.download = name; link.click(); toast('Reference ready.'); }
    catch (error) { toast(error.message); }
  }
  async function copyOrder() {
    const context=orderContext();
    const text = context.staff_food?C.receipt(cart,orderItems()).replace(/TOTAL TO CHARGE: .+$/,'STAFF FOOD — NO CHARGE: $0'):C.receipt(cart, orderItems(), orderDiscount());
    try { await navigator.clipboard.writeText(text); toast('Order copied.'); }
    catch { $('#order-copy-text').value = text; $('#copy-dialog').showModal(); $('#order-copy-text').focus(); $('#order-copy-text').select(); }
  }
  function showLogin(message = '') {
    accessVersion++;
    for (const dialog of $$('dialog[open]')) dialog.close();
    if (profile) { try { sessionStorage.removeItem(cartKey()); sessionStorage.removeItem(cartKey()+'-discount'); } catch {} }
    clearInterval(accessCheck); accessCheck = null;
    profile = null; items = []; resources = []; cart = {}; previousCart = null;
    saleBusy = false; saleAttempt = null;
    truckState={trucks:[],active_truck_id:null};staffFood=false;previousStaffFood=false;truckChanging=false;$('#trucks-nav').hidden=true;$('#trucks-view').innerHTML='';window.GGTrucks?.clear();
    discounts=[]; selectedDiscount=null; previousDiscount=null;
    $('#discount-controls').hidden=true; $('#discount-controls').innerHTML=''; $('#discount-breakdown').hidden=true; $('#discount-breakdown').innerHTML='';
    $('#manage-nav').hidden = true; $('#manage-view').innerHTML = ''; window.GGManage?.clear();
    $('#management-nav').hidden=true;$('#management-view').innerHTML='';window.GGApplications?.clear();
    window.GGOrders?.clear();
    window.GGGiveaways?.clear();
    $('#staff-app').hidden = true; $('#login-view').hidden = false;
    $('#login-error').hidden = !message; $('#login-error').textContent = message;
    $('#password').value = '';
    $('#sign-in').disabled = !A.configured(); $('#preview-login').disabled = false; $('#sign-in').textContent = 'Sign in';
    $('#dashboard-view').innerHTML = ''; $('#register-grid').innerHTML = ''; $('#recipe-grid').innerHTML = ''; $('#recipe-detail').innerHTML = ''; $('#order-lines').innerHTML = '';
    document.title = 'Sign in · Grin & Grill';
  }
  async function enter(staffProfile, version) {
    const data = await A.loadData();
    if (version !== accessVersion) return;
    if (!data.items.length && staffProfile.role !== 'owner') throw new Error('The menu is not ready yet. Please ask your manager.');
    profile = staffProfile; items = data.items; resources = data.resources; discounts=data.discounts;truckState=data.trucks;syncTruckAccess();
    readCart();
    $('#staff-name').textContent = profile.display_name || 'Staff';
    $('#manage-nav').hidden = profile.role !== 'owner';
    try { saleAttempt = JSON.parse(sessionStorage.getItem('grin-pending-'+profile.user_id)); } catch { saleAttempt = null; }
    if (saleAttempt) { cart=Object.fromEntries(saleAttempt.lines.map(l=>[l.id,l.quantity])); saveCart(); }
    $('#register-category').innerHTML = '<option value="all">All categories</option>' + [...new Set(items.map(i => i.category))].map(c => `<option value="${escape(c)}">${escape(c)}</option>`).join('');
    $('#login-view').hidden = true; $('#staff-app').hidden = false; $('#password').value = '';
    renderOrder(); route();
    clearInterval(accessCheck);
    accessCheck = setInterval(() => { if (!document.hidden) checkAccess(); }, 120000);
  }
  async function checkAccess(navigate = false) {
    if (!profile) return;
    const version = accessVersion;
    try {
      const latest=await A.staff();
      if(version!==accessVersion) return;
      profile=latest; $('#manage-nav').hidden=profile.role!=='owner';
      syncTruckAccess();
      if(!canDiscount()) { selectedDiscount=null; saveCart(); }
      renderOrder();
      window.GGGiveaways?.syncAccess();
      if (version === accessVersion && !saleAttempt && !saleBusy && !$('dialog[open]') && !['#manage','#trucks','#management','#orders','#giveaways'].includes(location.hash)) await refreshData(false);
      if (version === accessVersion && navigate) route();
    } catch (error) {
      if (version !== accessVersion) return;
      showLogin(error.message);
      await A.logout();
    }
  }
  async function refreshData(announce = true) {
    const version=accessVersion;
    const [data,latest]=await Promise.all([A.loadData(),A.staff()]);
    if(!profile || version!==accessVersion) return;
    const changed=JSON.stringify(items)!==JSON.stringify(data.items);
    const oldDiscount=JSON.stringify(orderDiscount());
    profile=latest; $('#manage-nav').hidden=profile.role!=='owner';
    items=data.items; resources=data.resources; discounts=data.discounts;
    const previousTruck=truckState.active_truck_id;truckState=data.trucks;syncTruckAccess();
    if(!saleAttempt&&(!truckState.active_truck_id||previousTruck!==truckState.active_truck_id))staffFood=false;
    if(!canDiscount() || !discounts.some(d=>d.id===selectedDiscount && d.active)) selectedDiscount=null;
    const discountChanged=oldDiscount!==JSON.stringify(orderDiscount());
    if(!saleAttempt) { cart=C.normalizeCart(cart,items); saveCart(); }
    const categories=[...new Set(items.map(i=>i.category))];
    if(!categories.includes(registerFilter.category)) registerFilter.category='all';
    $('#register-category').innerHTML='<option value="all">All categories</option>'+categories.map(c=>`<option value="${escape(c)}">${escape(c)}</option>`).join('');
    $('#register-category').value=registerFilter.category;
    renderOrder(); route();
    if(announce || changed || discountChanged) toast(changed||discountChanged?'Menu or discount updated. Check the total before charging.':'Menu, discounts and access are up to date.');
  }
  async function completeSale() {
    if(saleBusy || truckChanging || !profile) return;
    const current=C.orderSummary(cart,items); if(!current.count && !saleAttempt) return;
    const version=accessVersion;
    if(!saleAttempt) saleAttempt={id:crypto.randomUUID(),lines:current.lines.map(l=>({id:l.id,quantity:l.quantity,price:l.price})),previewItems:current.lines.map(l=>({id:l.id,name:l.name,price:l.price})),discount:staffFood?null:orderDiscount(),context:orderContext(),truckName:truckState.trucks.find(t=>t.id===truckState.active_truck_id)?.name};
    const pendingKey='grin-pending-'+profile.user_id;
    try { sessionStorage.setItem(pendingKey,JSON.stringify(saleAttempt)); } catch {}
    saleBusy=true; renderOrder();
    try {
      const sale=await A.completeSale(saleAttempt.id,saleAttempt.lines,saleAttempt.discount||null,saleAttempt.context||null);
      if(version!==accessVersion) return;
      sessionStorage.removeItem(pendingKey); saleAttempt=null; cart={}; previousCart=null; selectedDiscount=null; previousDiscount=null;staffFood=false;previousStaffFood=false;saveCart();
      try{const next=await A.truckOverview();if(version===accessVersion)truckState=next;}catch{}
      if(version!==accessVersion)return;
      toast((sale.order_kind==='staff_food'?'Staff food recorded · no charge':'Sale saved · '+C.money(Number(sale.total)))+' · '+profile.display_name);
    } catch(error) {
      if(version!==accessVersion) return;
      // A definite server rejection can be corrected. Network/5xx outcomes keep the same ID for safe retries.
      if(error.status && error.status<500 && error.status!==429) { saleAttempt=null; sessionStorage.removeItem(pendingKey); }
      if(['DISCOUNT_CHANGED','SUPERVISOR_REQUIRED'].includes(error.code)) { selectedDiscount=null; saveCart(); }
      if(['TRUCK_CONTEXT_CHANGED','TRUCK_ASSIGNMENT_REQUIRED','STAFF_FOOD_COOLDOWN','TRUCK_ACCESS_REQUIRED','INSUFFICIENT_TRUCK_STOCK'].includes(error.code)) {staffFood=false;saveCart();try{await refreshData(false);}catch{}}
      toast(error.message);
    } finally { if(version===accessVersion) { saleBusy=false; renderOrder(); renderProducts(); } }
  }
  async function signIn(username, password) {
    const version = ++accessVersion;
    $('#sign-in').disabled = true; $('#preview-login').disabled = true;
    $('#sign-in').textContent = 'Signing in…'; $('#login-error').hidden = true;
    try { const staffProfile = await A.login(username.trim().toLowerCase(), password); if (version === accessVersion) await enter(staffProfile, version); }
    catch (error) { if (version === accessVersion) { showLogin(error.message); await A.logout(); } }
    finally { if (version === accessVersion) { $('#sign-in').disabled = !A.configured(); $('#preview-login').disabled = false; $('#sign-in').textContent = 'Sign in'; } }
  }
  $('#login-form').addEventListener('submit', event => { event.preventDefault(); signIn($('#username').value, $('#password').value); });
  $('#toggle-password').addEventListener('click', () => { const show = $('#password').type === 'password'; $('#password').type = show ? 'text' : 'password'; $('#toggle-password').textContent = show ? 'Hide' : 'Show'; $('#toggle-password').setAttribute('aria-pressed', show); });
  $('#preview-login').addEventListener('click', () => signIn('preview', 'preview-only'));
  $('#sign-out').addEventListener('click', async () => { loggingOut = true; showLogin(); await A.logout(); loggingOut = false; });
  window.addEventListener('gg:session-ended', () => { if (!loggingOut) showLogin('Your session ended. Please sign in again.'); });
  window.addEventListener('hashchange', () => checkAccess(true));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkAccess(); });
  $('#register-search').addEventListener('input', event => { registerFilter.query = event.target.value; renderProducts(); });
  $('#register-category').addEventListener('change', event => { registerFilter.category = event.target.value; renderProducts(); });
  $('#recipe-search').addEventListener('input', event => { recipeFilter.query = event.target.value; renderRecipes(); });
  for (const [selector, filter, render] of [['#register-kind', registerFilter, renderProducts], ['#recipe-kind', recipeFilter, renderRecipes]]) {
    $(selector).addEventListener('click', event => { const button = event.target.closest('[data-kind]'); if (!button) return; filter.kind = button.dataset.kind; $(selector).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === button)); render(); });
  }
  $('#clear-order').addEventListener('click', () => { if(saleBusy||saleAttempt)return; previousCart = { ...cart }; previousDiscount=selectedDiscount;previousStaffFood=staffFood;staffFood=false;cart = {}; selectedDiscount=null; saveCart(); renderOrder(); renderProducts(); toast('Order cleared. Ready for the next one.', true); });
  $('#undo-clear').addEventListener('click', () => { if (!previousCart||saleBusy||saleAttempt) return; cart = C.normalizeCart(previousCart, items); selectedDiscount=canDiscount()?previousDiscount:null;staffFood=canTruck()&&!!truckState.active_truck_id&&previousStaffFood;previousStaffFood=false;previousCart = null; previousDiscount=null; saveCart(); renderOrder(); renderProducts(); toast('Order restored.'); });
  $('#copy-order').addEventListener('click', copyOrder);
  $('#view-order').addEventListener('click', () => $('#order-panel').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  $('#close-recipe').addEventListener('click', () => $('#recipe-dialog').close());
  $('#close-copy').addEventListener('click', () => $('#copy-dialog').close());
  for (const dialog of $$('dialog')) dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
  document.addEventListener('click', event => {
    if (!profile) return;
    const target = event.target.closest('button'); if (!target) return;
    if (target.dataset.add) changeOrder(target.dataset.add, 1);
    if (target.dataset.plus) changeOrder(target.dataset.plus, 1);
    if (target.dataset.minus) changeOrder(target.dataset.minus, -1);
    if (target.dataset.remove && !saleBusy && !saleAttempt) { delete cart[target.dataset.remove]; if(!Object.keys(cart).length){selectedDiscount=null;staffFood=false;} saveCart(); renderOrder(); renderProducts(); }
    if (target.hasAttribute('data-discount') && canDiscount() && !saleBusy && !saleAttempt) { selectedDiscount=target.dataset.discount||null; previousCart=null; previousDiscount=null; saveCart(); renderOrder(); }
    if (target.dataset.recipe) showRecipe(target.dataset.recipe);
    if (target.dataset.resource) { const r = resources.find(r => r.id === target.dataset.resource); if (r) downloadAsset(r.asset, r.id + '.png'); }
    if (target.dataset.sheet) { const i = items.find(i => i.id === target.dataset.sheet); if (i?.recipe?.sheet) downloadAsset(i.recipe.sheet, i.id + '-cheat-sheet.png'); }
  });
  document.addEventListener('keydown', event => { if (event.key === '/' && profile && !event.ctrlKey && !event.metaKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) && !$('dialog[open]')) { const input = location.hash === '#recipes' ? $('#recipe-search') : location.hash === '#register' ? $('#register-search') : null; if (input) { event.preventDefault(); input.focus(); } } });
  const saleButton=document.createElement('button'); saleButton.id='complete-sale'; saleButton.className='button primary full'; saleButton.type='button'; saleButton.textContent='Complete sale'; saleButton.disabled=true;
  const truckLabel=document.createElement('p');truckLabel.id='register-truck';truckLabel.className='notice truck-register-label';truckLabel.hidden=true;$('#register-view .page-heading').after(truckLabel);
  const mealButton=document.createElement('button');mealButton.id='staff-food';mealButton.type='button';mealButton.className='button secondary full';mealButton.hidden=true;
  const mealNote=document.createElement('p');mealNote.id='staff-food-note';mealNote.className='notice';mealNote.hidden=true;mealNote.textContent='The whole order will be removed from truck stock, logged as staff food and charged at $0. One use per login every 45 minutes.';
  const discountControls=document.createElement('section'); discountControls.id='discount-controls'; discountControls.hidden=true;
  const discountBreakdown=document.createElement('div'); discountBreakdown.id='discount-breakdown'; discountBreakdown.hidden=true;
  $('.order-footer .total-row').before(discountControls,discountBreakdown);
  const pending=document.createElement('p'); pending.id='sale-pending'; pending.className='notice'; pending.hidden=true; pending.textContent='This sale is awaiting confirmation. Retry to check or save it safely; it will only be recorded once.';
  $('#copy-order').before(mealNote,pending,saleButton,mealButton); $('#copy-order').classList.replace('primary','secondary');
  mealButton.addEventListener('click',()=>{if(!canTruck()||!truckState.active_truck_id||saleBusy||saleAttempt||truckChanging)return;staffFood=!staffFood;selectedDiscount=null;previousCart=null;saveCart();renderOrder();});
  setInterval(()=>{if(profile&&canTruck()&&location.hash==='#register'&&!document.hidden)renderOrder();},30000);
  saleButton.addEventListener('click',completeSale);
  $('.order-note').textContent='Complete sale saves it against your login. Clear discards an unfinished order.';
  const refreshButton=document.createElement('button'); refreshButton.id='refresh-menu'; refreshButton.className='button ghost compact'; refreshButton.type='button'; refreshButton.textContent='Refresh'; $('#sign-out').before(refreshButton);
  refreshButton.addEventListener('click',async()=>{refreshButton.disabled=true;try{await refreshData();}catch(error){toast(error.message);}finally{refreshButton.disabled=false;}});
  window.GGPortal={getItems:()=>items,getProfile:()=>profile,getTrucks:()=>truckState,getSessionVersion:()=>accessVersion,orderLocked:()=>saleBusy||!!saleAttempt||truckChanging,setTruckChanging:value=>{truckChanging=value;renderOrder();},refresh:refreshData,escape,toast};
  decorate();
  $('#preview-banner').hidden = !A.localPreview;
  $('#preview-login').hidden = !A.localPreview;
  $('#configuration-note').hidden = A.configured();
  $('#sign-in').disabled = !A.configured();
  (async () => { const version = accessVersion; try { const saved = await A.restore(); if (saved && version === accessVersion) await enter(saved, version); } catch (error) { if (version === accessVersion) showLogin(error.message); } })();
})();
