(function () {
  'use strict';
  const config = window.GG_CONFIG || {};
  const SESSION_KEY = 'grin-staff-session-v1';
  const localPreview = config.preview === true && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const assets = new Map();
  let session = null;
  let refreshing = null;
  let sessionVersion = 0;
  function assertCurrent(version) {
    if (version !== sessionVersion) throw new Error('Your session changed. Please sign in again.');
  }
  function configured() {
    try {
      const url = new URL(config.supabaseUrl);
      return ((url.protocol === 'https:' && url.hostname.endsWith('.supabase.co')) || (localPreview && url.origin === location.origin)) &&
        !url.username && !url.password && typeof config.publishableKey === 'string' && config.publishableKey.startsWith('sb_publishable_');
    } catch { return false; }
  }
  function clear() {
    sessionVersion++;
    session = null;
    refreshing = null;
    try { sessionStorage.removeItem(SESSION_KEY); } catch {}
    for (const value of assets.values()) value.then(url => URL.revokeObjectURL(url)).catch(() => {});
    assets.clear();
  }
  function remember(value, version) {
    assertCurrent(version);
    if (!value?.access_token || !value?.refresh_token || !value?.user?.id) throw new Error('Sign-in could not be completed.');
    session = { access_token: value.access_token, refresh_token: value.refresh_token, user: { id: value.user.id }, expires_at: value.expires_at || Math.floor(Date.now() / 1000) + Number(value.expires_in || 3600) };
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch {}
  }
  async function raw(route, { method = 'GET', body, token, binary = false, headers = {} } = {}) {
    if (!configured()) throw new Error('Staff sign-in is not connected yet.');
    let response;
    try {
      response = await fetch(config.supabaseUrl.replace(/\/$/, '') + route, { method, cache: 'no-store',
        headers: { apikey: config.publishableKey, ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body !== undefined ? { 'Content-Type': body instanceof Blob ? body.type : 'application/json' } : {}), ...headers },
        body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    } catch { throw new Error('Cannot reach staff sign-in. Check your connection and try again.'); }
    if (!response.ok) {
      const error = new Error(response.status === 429 ? 'Too many attempts. Please wait a moment and try again.' : response.status >= 500 ? 'The staff service is temporarily unavailable. Try again shortly.' : 'The request could not be completed.');
      error.status = response.status;
      try { const details = await response.json(); if(route.startsWith('/functions/v1/staff-admin') && typeof details.error === 'string') error.message = details.error;
        if(details.message?.includes('MENU_CHANGED')) error.message='The menu changed. Refresh it and check the total before completing this sale.';
        if(details.message?.includes('SALE_CONFLICT')) error.message='This order was already saved. Refresh before starting another order.';
        if(details.message?.includes('DISCOUNT_CHANGED')) { error.code='DISCOUNT_CHANGED'; error.message='That discount changed or is no longer available. Refresh, choose a discount and check the total.'; }
        if(details.message?.includes('SUPERVISOR_REQUIRED')) { error.code='SUPERVISOR_REQUIRED'; error.message='Only supervisors and the owner can apply discounts. Refresh to update your access.'; }
        const truckErrors={TRUCK_ACCESS_REQUIRED:'Food Truck, Supervisor or Owner access is required.',TRUCK_MANAGER_REQUIRED:'Only supervisors and the owner can manage trucks.',TRUCK_CONTEXT_CHANGED:'Your active truck changed. Refresh and check the order before saving.',TRUCK_NOT_FOUND:'That truck is no longer available.',INSUFFICIENT_TRUCK_STOCK:'The truck does not have enough stock for this order. Check its stock and adjust the order.',STAFF_FOOD_COOLDOWN:'Staff food is limited to once every 45 minutes per login across all trucks.',STAFF_FOOD_REQUIRES_TRUCK:'Activate your food truck before recording staff food. Discounts cannot be combined with staff food.',STOCK_LIMIT:'A truck can hold at most 1,000,000 of one item.',INVALID_TRUCK_NAME:'Enter a truck name of 1–80 characters.',INVALID_TRUCK_REQUEST:'Check the truck details, quantity and reason.',STOCK_ITEM_NOT_FOUND:'That item has no stock record on this truck.'};
        for(const [code,message] of Object.entries(truckErrors))if(details.message?.includes(code)){error.code=code;error.message=message;}
        const assignments={TRUCK_ASSIGNMENT_REQUIRED:'Management must assign you to this truck. Refresh to see your current assignment.',TRUCK_ASSIGNMENT_CHANGED:'Another manager changed this assignment. Refresh and choose again.',TRUCK_STAFF_REQUIRED:'This account needs Food Truck, Supervisor or Owner access before it can be assigned.'};
        for(const [code,message] of Object.entries(assignments))if(details.message?.includes(code)){error.code=code;error.message=message;}
        if(details.message?.includes('TRUCK_NOT_EMPTY')){error.code='TRUCK_NOT_EMPTY';error.message='Remove the remaining stock before deleting this truck.';}
        const applications={APPLICATION_DM_RECIPIENT_CHANGED:'This application is already linked to a different Discord account. No message was sent.',INVALID_APPLICATION_DISCORD_INVITE:'Use an https://discord.gg/… or https://discord.com/invite/… link, or leave the invite blank.',INVALID_APPLICATION_NOTE:'Keep the applicant note to 1,000 characters.',APPLICATION_DM_BUSY:'A DM is being sent. Wait a moment, then refresh before changing the decision.',APPLICATION_DM_RETRY_LATER:'Wait at least 30 seconds before retrying a DM. After ten failed attempts, contact the applicant another way.',APPLICATION_OWNER_REQUIRED:'Only the owner can edit the application form.',APPLICATION_MANAGER_REQUIRED:'Supervisor or Owner access is required to review applications.',APPLICATION_FORM_CHANGED:'This form was changed in another session. Reopen Application form to load the latest questions before saving.',INVALID_APPLICATION_FORM:'Check the title, question text, answer types and choices. Keep 1–30 questions.',APPLICATION_NOT_FOUND:'That application could not be found.',INVALID_APPLICATION_VOTE:'Choose Yes or No for the interview vote.',APPLICATION_REVIEW_CHANGED:'Another manager updated this application. Refresh applications to see their decision before changing it.',APPLICATION_ARCHIVED:'This application is archived. Restore it before changing its status or votes.',INVALID_APPLICATION_REVIEW:'Choose Awaiting decision, Interview offered or Declined.'};
        for(const [code,message] of Object.entries(applications))if(details.message?.includes(code)){error.code=code;error.message=message;}
        const orders={ORDERS_STAFF_REQUIRED:'Active staff access is required to view orders.',ORDERS_MANAGER_REQUIRED:'Only supervisors and the owner can change orders and recipes.',INVALID_ORDER_FOOD:'Enter a food name and recipe, within the displayed limits.',ORDER_FOOD_CHANGED:'Another manager changed this food item. Refresh and reopen it before editing.',ORDER_FOOD_NAME_EXISTS:'That food name is already saved. Check archived food items too.',INVALID_KITCHEN_ORDER:'Enter an order name and 1–100 different food items, each with a whole quantity from 1 to 100,000.',KITCHEN_ORDER_NOT_FOUND:'That order could not be found.',DUPLICATE_ORDER_FOOD:'Choose each food item once and set its total quantity.',KITCHEN_ORDER_CHANGED:'Another manager changed this order. Refresh and reopen it before editing.',KITCHEN_ORDER_COMPLETE:'This order is completed. Reopen it before editing.',ORDER_FOOD_UNAVAILABLE:'A food item is no longer available for new orders. Refresh and choose a saved food item.'};
        for(const [code,message] of Object.entries(orders))if(details.message?.includes(code)){error.code=code;error.message=message;}
        const giveaways={
          GIVEAWAY_STAFF_REQUIRED:'Sign in with an active staff account.',
          GIVEAWAY_OWNER_REQUIRED:'Only the owner can do that.',
          INVALID_GIVEAWAY:'Check the giveaway name, ticket count, price, cost and per-person limit.',
          GIVEAWAY_CONTACT:'Enter a name and a contact number with 3 to 20 digits.',
          GIVEAWAY_QUANTITY:'Enter a whole number of tickets.',
          GIVEAWAY_NAME_MISMATCH:'That number is already registered to another name. Check both details with the customer.',
          GIVEAWAY_AT_LIMIT:'This customer already has the maximum number of tickets.',
          GIVEAWAY_OVER_LIMIT:'This would exceed the customer’s ticket limit.',
          GIVEAWAY_SHORT:'There are fewer tickets left than requested.',
          GIVEAWAY_CLOSED:'This giveaway has closed. Refresh to see its status.',
          GIVEAWAY_EMPTY:'Sell at least one ticket before drawing a winner.',
          GIVEAWAY_CHANGED:'The giveaway changed. Refresh and review the latest sales before continuing.',
          GIVEAWAY_REQUEST_CHANGED:'This request was already used for different details. Check the sale with the owner.'
        };
        if(Object.hasOwn(giveaways,details.message)){error.code=details.message;error.message=giveaways[details.message];}
      } catch {}
      throw error;
    }
    if (binary) {
      if (!response.headers.get('content-type')?.startsWith('image/')) throw new Error('The image could not be loaded.');
      return response.blob();
    }
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }
  async function refresh() {
    if (refreshing) return refreshing;
    if (!session?.refresh_token) throw new Error('Please sign in again.');
    const version = sessionVersion;
    const refreshToken = session.refresh_token;
    refreshing = (async () => {
      try { remember(await raw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: refreshToken } }), version); }
      catch (error) { if (version === sessionVersion) { clear(); window.dispatchEvent(new CustomEvent('gg:session-ended')); } throw error; }
      finally { if (version === sessionVersion) refreshing = null; }
    })();
    return refreshing;
  }
  async function request(route, options = {}) {
    if (!session) throw new Error('Please sign in again.');
    const version = sessionVersion;
    if (session.expires_at < Date.now() / 1000 + 60) await refresh();
    assertCurrent(version);
    try { const value = await raw(route, { ...options, token: session.access_token }); assertCurrent(version); return value; }
    catch (error) {
      assertCurrent(version);
      if (error.status === 401) {
        await refresh();
        assertCurrent(version);
        try { const value = await raw(route, { ...options, token: session.access_token }); assertCurrent(version); return value; }
        catch (retryError) { if (version === sessionVersion && [401, 403].includes(retryError.status)) { clear(); window.dispatchEvent(new CustomEvent('gg:session-ended')); } throw retryError; }
      }
      if (error.status === 403) { clear(); window.dispatchEvent(new CustomEvent('gg:session-ended')); }
      throw error;
    }
  }
  async function staff() {
    const version = sessionVersion;
    const user = await request('/auth/v1/user');
    assertCurrent(version);
    const profiles = await request('/rest/v1/staff_members?select=user_id,display_name,active,role&user_id=eq.' + encodeURIComponent(user.id));
    assertCurrent(version);
    if (!Array.isArray(profiles) || profiles[0]?.active !== true || profiles[0]?.user_id !== user.id) { clear(); throw new Error('Your account does not have active staff access. Please ask your manager.'); }
    return profiles[0];
  }
  async function login(username, password) {
    clear();
    const version = sessionVersion;
    try { remember(await raw('/functions/v1/staff-admin', { method:'POST',body:{action:'login',username,password} }),version); }
    catch (error) { if ([400, 401, 422].includes(error.status)) throw new Error('Username or password not recognised. Please try again.'); throw error; }
    try { return await staff(); } catch (error) { if (version === sessionVersion) clear(); throw error; }
  }
  async function restore() {
    if (!configured()) return null;
    try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; }
    if (!session?.access_token || !session?.refresh_token || !session?.user?.id) { clear(); return null; }
    const version = sessionVersion;
    try { return await staff(); } catch (error) { if (version === sessionVersion) clear(); throw error; }
  }
  async function logout() {
    const token = session?.access_token;
    clear();
    if (token) { try { await raw('/auth/v1/logout?scope=local', { method: 'POST', token }); } catch {} }
  }
  async function loadData() {
    const [items, resources, discounts, trucks] = await Promise.all([request('/rest/v1/menu_items?select=*&active=eq.true&order=sort_order.asc'), request('/rest/v1/menu_resources?select=*&order=sort_order.asc'), listDiscounts(), truckOverview()]);
    return { items: GGCore.validateItems(items), resources: Array.isArray(resources) ? resources : [], discounts, trucks };
  }
  async function asset(file) {
    if (typeof file !== 'string' || !/^[a-z0-9/_-]+\.(png|jpe?g|webp)$/i.test(file) || file.startsWith('/') || file.includes('..')) throw new Error('Invalid asset.');
    if (!assets.has(file)) {
      const pending = request('/storage/v1/object/authenticated/' + encodeURIComponent(config.storageBucket || 'grin-staff-assets') + '/' + file.split('/').map(encodeURIComponent).join('/'), { binary: true }).then(blob => URL.createObjectURL(blob));
      assets.set(file, pending);
      pending.catch(() => assets.delete(file));
    }
    return assets.get(file);
  }
  const manage = (action, values = {}) => request('/functions/v1/staff-admin', {method:'POST',body:{...values,action}});
  const saveItem = (item, existing) => request('/rest/v1/menu_items' + (existing ? '?id=eq.'+encodeURIComponent(item.id) : ''), {method:existing?'PATCH':'POST',body:item,headers:{Prefer:'return=representation'}});
  const deleteItem = id => request('/rest/v1/menu_items?id=eq.'+encodeURIComponent(id), {method:'DELETE',headers:{Prefer:'return=representation'}});
  const uploadAsset = (file, name) => request('/storage/v1/object/'+encodeURIComponent(config.storageBucket)+'/'+name.split('/').map(encodeURIComponent).join('/'), {method:'POST',body:file,headers:{'x-upsert':'true'}});
  const setupOwner = values => raw('/functions/v1/staff-admin', {method:'POST',body:{...values,action:'setup_owner'}});
  const activateStaff = values => raw('/functions/v1/staff-admin', {method:'POST',body:{...values,action:'activate_staff'}});
  const listDiscounts = () => request('/rest/v1/discounts?select=*&order=name.asc');
  const saveDiscount = (discount, existing) => request('/rest/v1/discounts'+(existing?'?id=eq.'+encodeURIComponent(discount.id):''), {method:existing?'PATCH':'POST',body:discount,headers:{Prefer:'return=representation'}});
  const deleteDiscount = id => request('/rest/v1/discounts?id=eq.'+encodeURIComponent(id), {method:'DELETE',headers:{Prefer:'return=representation'}});
  const completeSale = (id, lines, discount = null, context = null) => request('/rest/v1/rpc/complete_sale', {method:'POST',body:{p_id:id,p_lines:lines,p_discount:discount,p_context:context}});
  const truckOverview = () => request('/rest/v1/rpc/truck_overview',{method:'POST',body:{}});
  const setActiveTruck = (id,expected) => request('/rest/v1/rpc/set_active_truck',{method:'POST',body:{p_truck_id:id,p_expected_truck_id:expected}});
  const assignTruck = (userId,id,expected) => request('/rest/v1/rpc/assign_truck',{method:'POST',body:{p_user_id:userId,p_truck_id:id,p_expected_truck_id:expected}});
  const deleteTruck = id => request('/rest/v1/rpc/delete_truck',{method:'POST',body:{p_truck_id:id}});
  const truckChange = (id,change) => request('/rest/v1/rpc/truck_change',{method:'POST',body:{p_id:id,p_request:change}});
  const truckReport = (id,from,to,salesOffset=0,movesOffset=0) => request('/rest/v1/rpc/truck_report',{method:'POST',body:{p_truck_id:id,p_from:from,p_to:to,p_sales_offset:salesOffset,p_moves_offset:movesOffset}});
  const salesReport = (from,to) => request('/rest/v1/rpc/sales_report', {method:'POST',body:{p_from:from,p_to:to}});
  const saleDetails = id => request('/rest/v1/sale_lines?sale_id=eq.'+encodeURIComponent(id)+'&select=*&order=item_name.asc');
  const applicationFormSettings=()=>request('/rest/v1/rpc/application_form_settings',{method:'POST',body:{}});
  const saveApplicationForm=(revision,form)=>request('/rest/v1/rpc/save_application_form',{method:'POST',body:{p_revision:revision,p_form:form}});
  const listApplications=(offset=0,archived=false)=>request('/rest/v1/rpc/list_applications',{method:'POST',body:{p_offset:offset,p_archived:archived}});
  const applicationDetail=id=>request('/rest/v1/rpc/application_detail',{method:'POST',body:{p_id:id}});
  const voteApplication=(id,vote)=>request('/rest/v1/rpc/vote_application',{method:'POST',body:{p_id:id,p_vote:vote}});
  const updateApplicationReview=(id,status,archived,revision,note='',notify=false)=>request('/functions/v1/application-discord',{method:'POST',body:{action:'save',id,status,archived,revision,note,notify}});
  const retryApplicationDM=id=>request('/functions/v1/application-discord',{method:'POST',body:{action:'retry',id}});
  const applicationBotStatus=()=>request('/functions/v1/application-discord',{method:'POST',body:{action:'status'}});
  const orderFoods=(archived=false)=>request('/rest/v1/rpc/list_order_foods',{method:'POST',body:{p_archived:archived}});
  const saveOrderFood=d=>request('/rest/v1/rpc/save_order_food',{method:'POST',body:{p_id:d.id,p_revision:d.revision,p_name:d.name,p_recipe:d.recipe,p_active:d.active}});
  const kitchenOrderCounts=()=>request('/rest/v1/rpc/kitchen_order_counts',{method:'POST',body:{}});
  const kitchenOrders=(completed=false,offset=0)=>request('/rest/v1/rpc/list_kitchen_orders',{method:'POST',body:{p_completed:completed,p_offset:offset}});
  const kitchenOrder=id=>request('/rest/v1/rpc/get_kitchen_order',{method:'POST',body:{p_id:id}});
  const saveKitchenOrder=d=>request('/rest/v1/rpc/save_kitchen_order',{method:'POST',body:{p_id:d.id,p_revision:d.revision,p_title:d.title,p_notes:d.notes,p_lines:d.lines}});
  const setKitchenOrderStatus=(id,revision,completed)=>request('/rest/v1/rpc/set_kitchen_order_status',{method:'POST',body:{p_id:id,p_revision:revision,p_completed:completed}});
  window.GGApi = { configured, localPreview, login, restore, logout, loadData, staff, asset, clear, manage, saveItem, deleteItem, uploadAsset, setupOwner, activateStaff, listDiscounts, saveDiscount, deleteDiscount, completeSale, salesReport, saleDetails, truckOverview, setActiveTruck, assignTruck, deleteTruck, truckChange, truckReport, applicationFormSettings,saveApplicationForm,listApplications,applicationDetail,voteApplication,updateApplicationReview,retryApplicationDM,applicationBotStatus };
  Object.assign(window.GGApi,{orderFoods,saveOrderFood,kitchenOrderCounts,kitchenOrders,kitchenOrder,saveKitchenOrder,setKitchenOrderStatus});
  const giveawayRPC=(name,body)=>request('/rest/v1/rpc/'+name,{method:'POST',body});
  Object.assign(window.GGApi,{
    giveaways:archived=>giveawayRPC('list_giveaways',{p_archived:archived}),
    createGiveaway:d=>giveawayRPC('create_giveaway',{p_id:d.id,p_title:d.title,p_capacity:d.capacity,p_price:d.price,p_cost:d.cost,p_limit:d.limit}),
    giveawayTickets:(id,buyer,phone,quantity=null,saleId=null)=>giveawayRPC('giveaway_tickets',{p_id:id,p_buyer:buyer,p_phone:phone,p_quantity:quantity,p_sale_id:saleId}),
    closeGiveaway:(g,action)=>giveawayRPC('close_giveaway',{p_id:g.id,p_action:action,p_sold:g.sold,p_drawn:!!g.drawn_at}),
    giveawayHistory:(id,before=null)=>giveawayRPC('giveaway_history',{p_id:id,p_before:before})
  });
})();
