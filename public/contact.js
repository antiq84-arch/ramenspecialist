(() => {
 'use strict';
 const form=document.querySelector('form[data-id="contact"]');if(!form)return;
 const lang=document.documentElement.lang.slice(0,2);
 const words={
 nl:{send:'Versturen…',ok:'Ontvangen — we nemen contact met u op.',err:'Uw aanvraag is nog niet bevestigd. Probeer opnieuw of bel +32 483 69 97 77.'},
 fr:{send:'Envoi…',ok:'Demande reçue — nous prendrons contact avec vous.',err:'Votre demande n’est pas encore confirmée. Réessayez ou appelez le +32 483 69 97 77.'},
 en:{send:'Sending…',ok:'Received — we will contact you.',err:'Your request has not been confirmed. Try again or call +32 483 69 97 77.'}
 }[lang];
 const status=form.querySelector('[role=status]'),btn=form.querySelector('button[type=submit]'),label=btn.textContent;
 const idKey='rs.contact.pending'; let requestId=crypto.randomUUID(),inFlight=false,done=false;
 try{requestId=sessionStorage.getItem(idKey)||requestId;sessionStorage.setItem(idKey,requestId)}catch{}
 const holder=document.createElement('div');btn.before(holder);
 const project=window.RSProject?.mount(holder,{checked:['advice','price'].includes(new URLSearchParams(location.search).get('from'))});
 const text=k=>String(new FormData(form).get(k)||'').trim();
 form.hidden=false;
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(inFlight||done||!form.reportValidity())return;
  inFlight=true;btn.disabled=true;btn.textContent=words.send;status.textContent='';
  const body={request_id:requestId,kind:'contact',language:lang,name:text('first'),postcode:text('post'),email:text('mail'),phone:text('tel'),wish:text('wish')};
  const context=project?.value();if(context)body.project_context=context;
  try{
   const res=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(22000),body:JSON.stringify(body)});
   const ack=await res.json();if(!res.ok||ack?.ok!==true||ack.received!==true||ack.request_id!==requestId)throw Error('not confirmed');
   done=true;project?.lock();try{sessionStorage.removeItem(idKey)}catch{}status.textContent=words.ok;form.reset();for(const el of form.elements)el.disabled=true;
  }catch{status.textContent=words.err}
  finally{inFlight=false;btn.textContent=label;btn.disabled=done}
 });
})();
