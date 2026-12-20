(function () {
  'use strict';
  const api=GGApi, portal=GGPortal, esc=portal.escape;
  const root=document.querySelector('#giveaways-view');
  const owner=()=>portal.getProfile()?.role==='owner';
  const visible=()=>!!portal.getProfile() && location.hash==='#giveaways' && !root.hidden;
  const number=n=>n.toLocaleString('en-US');
  const money=n=>(n<0?'−':'')+GGCore.money(Math.abs(n));
  const when=t=>new Date(t).toLocaleString([], {day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const range=s=>s.first_ticket===s.last_ticket?`#${s.first_ticket}`:`#${s.first_ticket}–${s.last_ticket}`;
  const label=g=>g.drawn_at?'Drawn':g.archived_at?'Cleared':g.sold===g.capacity?'Sold out':'Open';
  const button=(action,text,style='secondary',disabled=false)=>
    `<button type="button" class="button ${style}" data-give="${action}" ${disabled?'disabled':''}>${text}</button>`;
  let archived=false,selected=null,rows=[],generation=0,asOwner=false,loading=false;
  const current=()=>rows.find(g=>g.id===selected);
  function clear(){
    generation++;
    root.querySelector('dialog')?.close();
    root.replaceChildren();
    rows=[];selected=null;archived=false;asOwner=false;loading=false;
  }
  function syncAccess(){
    if(visible() && owner()!==asOwner){clear();render();}
  }
  function overview(g){
    const left=g.capacity-g.sold;
    return `<section class="give-hero">
      <div class="give-main">
        <div class="give-line"><span class="give-status ${g.drawn_at||!left||archived?'ended':''}">${label(g)}</span>
          <span class="muted">Created ${when(g.created_at)}</span></div>
        <h2>${esc(g.title)}</h2>
        <div class="give-line give-between"><strong>${number(g.sold)} of ${number(g.capacity)} sold</strong>
          <span>${number(left)} left</span></div>
        <progress max="${g.capacity}" value="${g.sold}" aria-label="Tickets sold"></progress>
        <div class="give-limit">${g.person_limit===g.capacity?'No separate per-person limit':`Limit of ${number(g.person_limit)} per person`}</div>
      </div>
      <div class="give-stub"><span>Ticket price</span><strong>${money(g.price)}</strong>
        ${!archived&&!g.drawn_at?button('sell',left?'Sell tickets':'Sold out','primary',!left):'<span>Sales closed</span>'}
      </div></section>
      ${g.drawn_at?`<section class="give-winner">
        <div><p class="eyebrow">WINNING TICKET #${g.winning_ticket}</p><h2>${esc(g.winner)}</h2>
        ${owner()?`<p>Contact number <strong>${esc(g.winner_phone)}</strong></p>`:''}</div>
        <span>Drawn ${when(g.drawn_at)}</span></section>`:''}`;
  }
  function finances(g){
    const metric=(title,amount,note)=>`<div><span>${title}</span><strong>${money(amount)}</strong><small>${note}</small></div>`;
    return `<section class="panel give-finance">
      <div class="give-line give-between"><h2>Giveaway finances</h2><span class="muted">Giveaway cost <b>${money(g.cost)}</b></span></div>
      <div class="give-metrics">
        ${metric('Sold value',g.sold_value,number(g.sold)+' tickets sold')}
        ${metric('Unsold value',g.unsold_value,number(g.capacity-g.sold)+' tickets unsold')}
        ${metric('Net after cost',g.net,'Sold value less cost')}
        ${metric('Net at sellout',g.sellout_net,'If all tickets sold')}
      </div>
      ${archived?'':`<div class="give-line give-admin">
        ${g.drawn_at?'':button('draw','Draw the raffle','secondary',!g.sold)}
        ${button('archive','Clear giveaway','ghost')}</div>`}
    </section>
    <section class="panel give-sales">
      <div class="give-line give-between"><h2>Ticket sales</h2><span class="muted">Owner only</span></div>
      <div id="give-history">${g.sold?'Loading sales…':'No tickets sold yet.'}</div>
    </section>`;
  }
  async function history(g,before=null){
    const box=root.querySelector('#give-history');
    if(!box || !g.sold || !owner())return;
    box.querySelector('button')?.remove();
    try{
      const list=await api.giveawayHistory(g.id,before);
      if(!box.isConnected||!owner()||!visible())return;
      if(!before)box.innerHTML='';
      for(const s of list){
        const qty=s.last_ticket-s.first_ticket+1;
        box.insertAdjacentHTML('beforeend',`<div class="give-row">
          <div><strong>${esc(s.buyer)}</strong><small>${esc(s.phone)} · ${number(s.buyer_total)} held</small></div>
          <div>${range(s)}<small>${number(qty)} × ${money(g.price)}</small></div>
          <div>${esc(s.seller)}<small>${when(s.sold_at)}</small></div>
          <strong>${money(qty*g.price)}</strong></div>`);
      }
      const last=list.at(-1)?.first_ticket;
      if(last>1)more(last,'Show older sales');
    }catch(error){
      if(!box.isConnected || !visible())return;
      if(!before)box.textContent=error.message;
      more(before,'Retry sales');
    }
    function more(cursor,text){
      const next=document.createElement('button');
      next.type='button';next.className='text-button';next.textContent=text;
      next.onclick=()=>history(g,cursor);box.append(next);
    }
  }
  function display(){
    const g=current();
    root.innerHTML=`<div class="page-heading"><div><p class="eyebrow">GRIN &amp; GRILL</p><h1>Giveaways</h1></div>
      <div class="give-line">${owner()?button('switch',archived?'Back to current':'Archive','ghost compact')+
      button('new','New giveaway','primary'):''}</div></div>
      ${rows.length?`<div class="give-picker">
        <label for="give-choice">${archived?'Archived giveaways':'Current giveaways'}</label>
        <select id="give-choice">${rows.map(r=>`<option value="${esc(r.id)}" ${g.id===r.id?'selected':''}>${esc(r.title)} · ${label(r)} · ${when(r.created_at)}</option>`).join('')}</select>
        </div>${overview(g)}${owner()?finances(g):''}`:
      `<div class="panel give-empty"><h2>${archived?'No archived giveaways':'No current giveaways'}</h2>
        <p class="muted">${archived?'Cleared giveaways and their sales records will appear here.':
          owner()?'Choose New giveaway to set up tickets and open sales.':'The owner’s next giveaway will appear here.'}</p></div>`}`;
    if(g && owner())history(g);
  }
  async function render(quiet=false){
    if(!visible()||root.querySelector('dialog[open]'))return;
    const version=++generation;
    asOwner=owner();loading=true;
    if(!quiet)root.innerHTML='<p class="muted" role="status">Loading giveaways…</p>';
    try{
      const result=await api.giveaways(archived);
      if(version!==generation||!visible()||asOwner!==owner()||root.querySelector('dialog[open]'))return;
      if(quiet&&JSON.stringify(result)===JSON.stringify(rows))return;
      rows=result;
      if(!current())selected=rows[0]?.id||null;
      display();
    }catch(error){
      if(version!==generation||!visible())return;
      if(quiet){portal.toast('Giveaways could not refresh. Check the connection.');return;}
      root.innerHTML=`<p class="form-message" role="alert">${esc(error.message)}</p>${button('retry','Retry')}`;
    }finally{if(version===generation)loading=false;}
  }

  function dialog(title,body,submitLabel,onSubmit){
    const el=document.createElement('dialog');
    el.className='give-dialog';el.setAttribute('aria-labelledby','give-dialog-title');
    el.innerHTML=`<h2 id="give-dialog-title">${title}</h2><form autocomplete="off">
      ${body}<p class="form-message" role="alert" hidden></p>
      <div class="give-line give-end"><button type="button" class="button ghost" id="give-cancel">Cancel</button>
      <button type="submit" class="button primary">${submitLabel}</button></div></form>`;
    root.append(el);
    const form=el.querySelector('form'),submit=form.querySelector('[type=submit]'),cancel=form.querySelector('#give-cancel');
    const warning=form.querySelector('[role=alert]');
    const state={el,form,submit,busy:false,valid:()=>el.open&&visible()&&asOwner===owner(),
      warn(text){warning.textContent=text;warning.hidden=!text;},
      close(){el.close();el.remove();}};
    let pending=false;
    cancel.onclick=()=>state.close();
    el.oncancel=e=>{if(state.busy)e.preventDefault();};
    el.onclose=()=>el.remove();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(!state.valid()||state.busy||submit.disabled)return;
      state.busy=true;state.warn('');
      submit.disabled=true;cancel.disabled=true;
      form.querySelectorAll('input').forEach(i=>i.readOnly=true);
      try{
        await onSubmit(state);
      }catch(err){
        if(!state.valid())return;
        pending=!err.status || err.status>=500;
        state.warn(pending?'The result is unconfirmed. Retry here before submitting a new request.':err.message);
        if(pending)submit.textContent='Retry safely';
        if(['GIVEAWAY_CLOSED','GIVEAWAY_CHANGED'].includes(err.code)){
          state.close();portal.toast(err.message);render();
        }
      }finally{
        state.busy=false;
        if(state.valid()){
          cancel.disabled=false;submit.disabled=false;
          form.querySelectorAll('input').forEach(i=>i.readOnly=pending);
          if(!pending)state.recheck?.();
        }
      }
    };
    el.showModal();
    return state;
  }
  const field=(name,title,max,min=1,optional=false)=>`<label>${title}
    <input type="number" name="${name}" min="${min}" max="${max}" inputmode="numeric" step="1" ${optional?'placeholder="No extra limit"':'required'}></label>`;
  function create(){
    const id=crypto.randomUUID();
    const state=dialog('New giveaway',`
      <label>Giveaway name or prize<input name="title" maxlength="120" required placeholder="e.g. Weekend car raffle"></label>
      <div class="give-fields">${field('capacity','Tickets available',1000000)}${field('price','Price per ticket ($)',1000000000)}
        ${field('limit','Per-person limit (optional)',1000000,1,true)}${field('cost','Giveaway cost ($)',1000000000000,0)}</div>
      <p class="give-summary" aria-live="polite"></p>`,'Create giveaway',async s=>{
        const d=Object.fromEntries(new FormData(s.form));
        const created=await api.createGiveaway({id,title:d.title.trim(),capacity:+d.capacity,price:+d.price,cost:+d.cost,limit:+(d.limit||d.capacity)});
        if(!s.valid())return;
        s.close();archived=false;selected=created;render();portal.toast('Giveaway created. Ticket sales are open.');
      });
    const {capacity,price,cost,limit}=state.form.elements;
    state.form.oninput=()=>{
      limit.max=capacity.value||'1000000';
      const revenue=capacity.valueAsNumber*price.valueAsNumber;
      state.form.querySelector('.give-summary').textContent=Number.isSafeInteger(revenue)&&revenue>0 && cost.value!==''
        ?`If all tickets sell, sales will total ${money(revenue)}. Net after costs will be ${money(revenue-cost.valueAsNumber)}.`
        :'Enter whole dollars. Sales open as soon as you create the giveaway.';
    };
    state.form.oninput();
  }
  function sell(g){
    const id=crypto.randomUUID();
    let check=0,timer,status=null;
    const state=dialog('Sell tickets',`<p>${esc(g.title)} · ${money(g.price)} per ticket</p>
      <label>Customer name<input name="buyer" maxlength="100" required></label>
      <label>Contact number<input type="tel" name="phone" maxlength="40" required></label>
      <div><p class="give-summary" role="status"></p><button type="button" id="give-check" class="text-button" hidden>Check again</button></div>
      ${field('quantity','Number of tickets',g.capacity)}
      <div class="give-line give-between"><span>Total to charge</span><strong id="give-total"></strong></div>`,
      'Confirm sale',async s=>{
        const result=await api.giveawayTickets(g.id,buyer.value.trim(),phone.value.trim(),quantity.valueAsNumber,id);
        if(!s.valid())return;
        s.close();
        const receipt=document.createElement('dialog');
        receipt.className='give-dialog';receipt.setAttribute('aria-label','Sale confirmed');
        receipt.innerHTML=`<p class="eyebrow">SALE CONFIRMED</p><h2>${range(result)} · ${money(result.total)}</h2>
          <p>${esc(g.title)}</p><p class="give-summary">${esc(buyer.value.trim())} now holds ${number(result.buyer_total)} of ${number(g.person_limit)} allowed tickets.</p>
          <button class="button primary full" type="button">Done</button>`;
        root.append(receipt);
        receipt.onclose=()=>{receipt.remove();if(visible())render();};
        receipt.querySelector('button').onclick=()=>receipt.close();
        receipt.showModal();
      });
    const {buyer,phone,quantity}=state.form.elements,summary=state.form.querySelector('[role=status]');
    const again=state.form.querySelector('#give-check');
    quantity.value='1';
    function update(){
      const n=quantity.valueAsNumber;
      const valid=Number.isInteger(n)&&n>0&&n<=g.capacity;
      state.form.querySelector('#give-total').textContent=valid&&status&&n<=status.allowed?money(n*g.price):'—';
      state.submit.disabled=state.busy||!status||!valid||n>status.allowed;
      if(!status)return;
      quantity.max=String(status.allowed);
      const over=n>status.allowed;
      summary.classList.toggle('give-alert',!status.allowed||over);
      summary.textContent=status.held>=g.person_limit?`Maximum reached. This customer already holds ${number(status.held)} ${status.held===1?'ticket':'tickets'}.`:
        !status.available?'Sold out. No tickets remain.':
        `${number(status.held)} already held. ${over?'Too many requested. ':''}You can sell up to ${number(status.allowed)} more.`;
    }
    function lookup(){
      const token=++check;
      clearTimeout(timer);status=null;again.hidden=true;update();
      summary.classList.remove('give-alert');
      const name=buyer.value.trim(),contact=phone.value.trim();
      if(!name||!contact){
        summary.textContent='Use the same contact number for repeat purchases.';return;
      }
      if(!/^\+?[0-9 ().-]+$/.test(contact)||!/^[0-9]{3,20}$/.test(contact.replace(/\D/g,''))){
        summary.textContent='Enter a contact number with 3 to 20 digits.';return;
      }
      summary.textContent='Checking previous purchases…';
      timer=setTimeout(async()=>{
        if(!state.valid())return;
        try{
          const result=await api.giveawayTickets(g.id,name,contact);
          if(token!==check||!state.valid())return;
          status=result;update();
        }catch(err){
          if(token!==check||!state.valid())return;
          summary.textContent=err.message;summary.classList.add('give-alert');again.hidden=false;
        }
      },300);
    }
    state.recheck=lookup;
    again.onclick=lookup;
    state.form.oninput=event=>{state.warn('');if(event.target===quantity)update();else lookup();};
    lookup();
  }

  function close(g,action){
    const draw=action==='draw';
    const text=draw?`This closes sales and picks one winner from ${number(g.sold)} sold tickets. Every sold ticket has an equal chance. The result is final.`:
      `This moves the giveaway to your private archive and keeps its records. ${g.drawn_at?'The winning ticket stays on file.':`No winner will be drawn for the ${number(g.sold)} tickets sold. You won’t be able to sell or draw afterwards.`}`;
    dialog(draw?'Draw the raffle?':'Clear giveaway?',`<strong>${esc(g.title)}</strong><p>${text}</p>`,
      draw?'Draw winner':'Move to archive',async s=>{
        const ticket=await api.closeGiveaway(g,action);
        if(!s.valid())return;
        s.close();
        if(!draw)selected=null;
        render();portal.toast(draw?`Winning ticket #${ticket}`:'Giveaway moved to Archive.');
      });
  }
  root.addEventListener('change',event=>{
    if(event.target.id==='give-choice'){selected=event.target.value;display();}
  });
  root.addEventListener('click',event=>{
    const action=event.target.closest('[data-give]')?.dataset.give;
    if(!action||!visible()||root.querySelector('dialog[open]'))return;
    const g=current();
    if(action==='retry')return render();
    if(action==='sell' && g && !archived && !g.drawn_at && g.sold<g.capacity)return sell(g);
    if(!owner())return;
    if(action==='new')create();
    if(action==='switch'){archived=!archived;selected=null;render();}
    if((action==='draw'||action==='archive') && g && !archived)close(g,action);
  });
  setInterval(()=>{
    if(visible()&&!document.hidden&&!loading&&!archived&&document.activeElement?.id!=='give-choice')render(true);
  },30000);
  window.GGGiveaways={render,clear,syncAccess};
})();
