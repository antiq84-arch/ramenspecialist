(() => {
  'use strict';
  const form=document.querySelector('#oc-proposal');
  if(!form || !window.fetch || !globalThis.crypto?.getRandomValues) return;
  const status=document.querySelector('#oc-form-status');
  const button=form.querySelector('button[type=submit]');
  const originalLabel=button.textContent;
  let project;if(window.RSProject){const holder=document.createElement('div');button.before(holder);project=window.RSProject.mount(holder,{checked:new URLSearchParams(window.location?.search||'').get('from')==='advice'})}
  const key='rs-offertecheck-request-v1';
  const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  // Only an opaque request identifier is stored. No contact data or documents.
  const uuid=()=>crypto.randomUUID?.()||'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(Number(c)^crypto.getRandomValues(new Uint8Array(1))[0]&15>>Number(c)/4).toString(16));
  let requestId=uuid();
  try {
    const saved=sessionStorage.getItem(key);
    if(uuidPattern.test(saved||'')) requestId=saved;
    else sessionStorage.setItem(key,requestId);
  } catch{}
  const fields=['name','postcode','email','phone','wish'];
  const collect=()=>Object.fromEntries(fields.map(k=>[k,String(form.elements[k].value||'').trim()]));
  const mailto=(link)=>{
    const data=collect(), labels=(k)=>form.elements[k].closest('label').querySelector('span').textContent.replace(/\s*\*\s*$/,'');
    const details=fields.filter(k=>data[k]).map(k=>labels(k)+': '+data[k]).join('\n');
    const context=project?.value(),contextText=context?window.RSProject.describe(context,document.documentElement.lang.slice(0,2)).map(([k,v])=>k+': '+v).join('\n'):'';
    return 'mailto:info@ramenspecialist.com?subject='+encodeURIComponent(form.dataset.mailSubject+' '+requestId)
      +'&body='+encodeURIComponent(form.dataset.mailBody+' '+requestId+(link?.dataset?.proposal==='true'?'\n\n'+form.dataset.mailProposal:'')+(details?'\n\n'+form.dataset.mailDetails+'\n'+details:'')+(contextText?'\n\n'+contextText:'')+form.dataset.mailSignoff).replace(/%0A/g,'%0D%0A');
  };
  // Prepare an ordinary mailto link with the request reference, not a document upload.
  // The user's unsent form details are included only after they click a mail link themselves.
  document.querySelectorAll('.oc-email').forEach(link=>{
    link.href=mailto(link);
    link.addEventListener('click',()=>{link.href=mailto(link)});
  });
  document.querySelector('#oc-reference').textContent=requestId;
  const shortRef=document.querySelector('#oc-reference-short');if(shortRef)shortRef.textContent=requestId.slice(0,8).toUpperCase();
  document.querySelector('.oc-reference').hidden=false;
  form.hidden=false;
  let busy=false, completed=false;
  function show(state,text){
    status.hidden=false;status.dataset.state=state;status.textContent=text;
    if(state!=='loading') status.focus();
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(busy||completed||!form.reportValidity()) return;
    const input=collect();
    if(!input.name) {form.elements.name.setCustomValidity(' ');form.elements.name.reportValidity();form.elements.name.setCustomValidity('');return}
    const body={request_id:requestId,kind:'proposal',language:document.documentElement.lang.slice(0,2),
      name:input.name,postcode:input.postcode,email:input.email};
    for(const k of ['phone','wish']) if(input[k]) body[k]=input[k];
    const context=project?.value();if(context)body.project_context=context;
    busy=true;form.setAttribute('aria-busy','true');button.disabled=true;button.textContent=form.dataset.loading;
    show('loading',form.dataset.loading);
    const ctrl=new AbortController();
    const timeout=setTimeout(()=>ctrl.abort(),15000);
    try {
      const response=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},
        body:JSON.stringify(body),credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:ctrl.signal});
      if(!response.ok) throw Error('unconfirmed');
      const result=await response.json();
      if(result?.ok!==true||result?.received!==true||result?.request_id!==requestId) throw Error('unconfirmed');
      completed=true;project?.lock();fields.forEach(k=>{form.elements[k].readOnly=true});
      show('success',form.dataset.success);
    } catch {show('error',form.dataset.error)}
    finally {
      clearTimeout(timeout);busy=false;form.removeAttribute('aria-busy');button.disabled=completed;button.textContent=originalLabel;
    }
  });
})();
