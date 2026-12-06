(function(){
 function readLink(){
  const params=new URLSearchParams(location.hash.slice(1));
  if(params.has('username'))document.querySelector('#activate-username').value=params.get('username');
  if(params.has('code'))document.querySelector('#activate-code').value=params.get('code');
  if(location.hash){history.replaceState(null,'',location.pathname);document.querySelector('#activation-error').hidden=true;}
 }
 readLink();window.addEventListener('hashchange',readLink);
 document.querySelector('#employee-setup').onsubmit=async event=>{
  event.preventDefault();const form=event.target,button=form.querySelector('button'),message=document.querySelector('#activation-error');button.disabled=true;message.hidden=true;
  try{const values=Object.fromEntries(new FormData(form));if(values.password!==values.confirmation)throw new Error('The passwords do not match.');delete values.confirmation;
   await GGApi.activateStaff(values);
   try{await GGApi.login(values.username,values.password);form.reset();location.href='index.html';}
   catch{form.reset();message.textContent='Your password is set. Use the sign-in link below to open your station.';message.hidden=false;}
  }catch(error){message.textContent=error.message;message.hidden=false;}finally{button.disabled=false;}
 };
})();
