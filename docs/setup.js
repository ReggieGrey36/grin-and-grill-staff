(function(){
  function readLink(){const code=new URLSearchParams(location.hash.slice(1)).get('setup');if(code){document.querySelector('#setup-token').value=code;history.replaceState(null,'',location.pathname);}}
  readLink();window.addEventListener('hashchange',readLink);
  document.querySelector('#owner-setup').onsubmit=async event=>{
    event.preventDefault();const form=event.target,button=form.querySelector('button'),message=document.querySelector('#setup-error');button.disabled=true;message.hidden=true;
    try{const values=Object.fromEntries(new FormData(form));if(values.password!==values.confirmation)throw new Error('The passwords do not match.');delete values.confirmation;await GGApi.setupOwner(values);form.reset();form.hidden=true;document.querySelector('#setup-success').hidden=false;}
    catch(error){message.textContent=error.message;message.hidden=false;}finally{button.disabled=false;}
  };
})();
