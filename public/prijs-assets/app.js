(() => {
  'use strict';
  const M=window.SPModel, io=window.SPTransport;
  const $=q=>document.querySelector(q);
  const uid=()=>globalThis.crypto?.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('');
  const languages={nl:'nl-BE',fr:'fr-BE',en:'en'}, locales={nl:'nl-BE',fr:'fr-BE',en:'en-BE'};
  const previous=history.state?.sp===2 ? history.state : null;
  const savedProject=window.RSProject?.read();
  const routeLanguage=location.pathname.split('/')[1];
  let lang=['nl','fr','en'].includes(routeLanguage)?routeLanguage:'nl';
  const t=k=>window.SPWords[lang][k];
  const src=M.channel(location.search,document.referrer), seen=new Set();
  let s={...M.fresh(),...M.draft(previous?.draft||savedProject?.estimate?.draft)}, session=uid(), step=1;
  if(!previous){const params=new URLSearchParams(location.search),glass=params.get('glazing');/* profile is always compared, never chosen before the result */if(['double','triple'].includes(glass))s.glazing=glass}
  if(M.count(s)&&[2,3,4].includes(previous?.step)) step=Math.min(3,previous.step);
  let projectWidget=null,projectChecked=true;
  let result=null, mode='', active=null, formOpen=false, busy=false, sent=false, retry=null, problem='', started=false;
  const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const photo=id=>'/prijs-assets/'+id+'.webp';
  const icon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>';
  const callIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M7.5 3H4a1.5 1.5 0 0 0-1.5 1.6A18.2 18.2 0 0 0 19.4 21.5 1.5 1.5 0 0 0 21 20v-3.5l-5-2-2.2 2.2a17 17 0 0 1-6.5-6.5L9.5 8Z"/></svg>';
  function metric(event,n,once='') {
    if(once && seen.has(once))return;
    if(once)seen.add(once);
    const detail=M.metric(event,src,lang,n);
    void io.metric(detail);
  }
  function begin(){
    if(!started){started=true;metric('start');metric('step',1,'step1')}
  }
  function remember(push=false){
    window.RSProject?.setEstimate(s,result?{budget:{id:result.budget.id,session},optimal:{id:result.optimal.id,session}}:null);
    try{history[push?'pushState':'replaceState']({sp:2,draft:M.draft(s),step,language:lang},'')}catch{}
  }
  const action=(id,key,cls='primary')=>`<button type="button" class="${cls}" data-action="${id}">${t(key)}</button>`;
  const count=()=>`${M.count(s)} ${t(M.count(s)===1?'one':'many')}`;
  function header(){
    document.documentElement.lang=languages[lang];
    document.title=t('title')+' | Snelle Prijs';
    document.querySelectorAll('meta[name=description],meta[property="og:description"],meta[name="twitter:description"]').forEach(x=>x.content=t('desc'));
    document.querySelectorAll('meta[property="og:title"],meta[name="twitter:title"]').forEach(x=>x.content=document.title);
    $('#languages').setAttribute('aria-label',t('lang'));
    document.querySelectorAll('[data-lang]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.lang===lang)));
    $('#progress').setAttribute('aria-label',t('progress'));
    $('#progress').innerHTML=[1,2,3,4].map(n=>{
      const tag=n<step&&!busy?'button':'span';
      return `<${tag} class="milestone ${n<=step?'on':''}" ${n<step&&!busy?'data-go="'+n+'"':n===step?'aria-current="step"':''}><b>${n<step?icon:n}</b>${t('s'+n)}</${tag}>`;
    }).join('');
    const labels={
      nl:['← Home','Raamadvies','OfferteCheck','Raamconfigurator'],
      fr:['← Accueil','Conseil fenêtres','OfferteCheck','Configurateur'],
      en:['← Home','Window advice','OfferteCheck','Window planner']
    };
    document.querySelectorAll('.rsnav a').forEach((a,i)=>{
      a.href='/'+lang+['/','/advies/','/check/','/configurator/'][i];
      a.textContent=labels[lang][i];
    });
    document.querySelectorAll('link[rel=canonical],meta[property="og:url"]').forEach(x=>{
      if(x.tagName==='LINK')x.href='https://ramenspecialist.com/'+lang+'/prijs/';
      else x.content='https://ramenspecialist.com/'+lang+'/prijs/';
    });
  }
  function item(id,size,file){
    const q=s.products[id]||0;
    const adjust=(by,label,txt)=>`<button data-id="${id}" data-delta="${by}" aria-label="${t(label)} · ${t(id)}">${txt}</button>`;
    return `<article class="product ${q?'chosen':''}" data-product="${id}">
      <div class="pic"><img src="${photo(file)}" alt="" width="720" height="480">${q?'<span class="tick">'+icon+'</span>':''}</div>
      <div class="productBody"><h2>${t(id)}</h2><p><span class="sr">${t('size')} </span>${size} cm</p></div>
      <div class="adjust ${q?'counter':''}">${q?adjust(-1,'less','−')+`<output aria-label="${t('qty')} · ${t(id)}">${q}</output>`+adjust(1,'more','+'):adjust(1,'add',t('add'))}</div>
    </article>`;
  }
  function introduction(n){
    return `<div class="intro"><p class="eyebrow">Snelle Prijs</p><h1 tabindex="-1">${t('h'+n)}</h1><p>${t(n===1?'intro':'help'+n)}</p></div>`;
  }
  const photoFiles={
    shutter_none:'option-no-shutter-v4',shutter_surface:'option-shutter-surface-v3',shutter_built_in:'option-shutter-built-in-v3',
    ventilation_none:'option-no-vent-v4',ventilation_glass:'option-vent-glass-v2',ventilation_profile:'option-vent-profile-v3'
  };
  const hints={surface:'surfaceHint',built_in:'builtHint',renovation_6:'renovHint',standard_21:'standardHint',difficult_access:'accessHint',extra_work:'extraHint',screen:'screenHint'};
  const optionKey=(k,v)=>['shutter','ventilation'].includes(k)?k+'_'+v:v;
  function qty(k){
    if(!M.enabled(s,k))return '';
    const name=k+'Qty';
    return `<div class="quantity"><label for="${name}">${t(name)}</label><input id="${name}" type="number" inputmode="numeric" min="1" step="1" max="${M.limits(s)[k]}" value="${s[name]}" aria-describedby="${name}Msg" data-qty="${k}"><span class="error" id="${name}Msg" role="alert"></span></div>`;
  }
  function group(k,boxes){
    const vals=boxes||M.choices[k], optional=M.quantityKeys.includes(k), off=optional&&!M.limits(s)[k];
    return `<fieldset><legend>${t(k)}</legend>${off?`<p class="muted">${t(k+'Off')}</p>`:
      `<div class="choices c${vals.length}">${vals.map(val=>{
        const label=optionKey(k,val),file=photoFiles[label], checked=boxes?s[val]:s[k]===val;
        return `<label class="choice ${file?'visual':''}"><input type="${boxes?'checkbox':'radio'}" name="${k}" id="${k}_${val}" value="${val}" ${checked?'checked':''}>
          ${file?`<img width="960" height="640" alt="" src="${photo(file)}">`:''}<span><strong>${t(label)}</strong>${hints[val]?`<small>${t(hints[val])}</small>`:''}</span></label>`;
      }).join('')}</div>${optional?qty(k):''}`}</fieldset>`;
  }
  function options(){
    return `<div class="form">${['glazing','colour','shutter'].map(k=>group(k)).join('')}${group('screen',['screen'])}${group('ventilation')}</div>`;
  }
  function select(k,vals){
    return `<label class="field">${t(k)}<select id="${k}">${vals.map(([id,text])=>`<option ${s[k]===id?'selected':''} value="${id}">${text}</option>`).join('')}</select></label>`;
  }
  function property(){
    return `<div class="form"><div class="field"><label for="postcode">${t('postcode')}</label><input id="postcode" type="text" inputmode="numeric" autocomplete="postal-code" placeholder="2000" aria-describedby="postalError" value="${esc(s.postcode)}" ${problem==='postalError'?'aria-invalid="true"':''}><span id="postalError" class="error" role="alert">${problem==='postalError'?t(problem):''}</span></div>${group('building')}
    ${s.building==='apartment'?`<div class="apartment">${select('floor',[[0,t('ground')],[1,'1'],[2,'2'],[3,t('higher')]])}${select('lift',[[false,t('no')],[true,t('yes')]])}</div>`:''}
      ${group('vat')}${group('work',['difficult_access','extra_work'])}</div>`;
  }
  function summary(){
    const lines=[
      [t('glazing'),t(s.glazing)],[t('colour'),t(s.colour)],
      ...M.quantityKeys.filter(k=>M.enabled(s,k)).map(k=>[t(k),s[k+'Qty']+' × '+t(k==='screen'?k:optionKey(k,s[k]))]),
      [t('s3'),[t(s.building),s.postcode,s.building==='apartment'?(t('floor')+' '+[t('ground'),'1','2',t('higher')][s.floor]+', '+t('lift').toLowerCase()+' '+t(s.lift?'yes':'no').toLowerCase()):''].filter(Boolean).join(' · ')],
      [t('today'),t(s.vat)],...['difficult_access','extra_work'].filter(k=>s[k]).map(k=>[t(k),t('yes')])
    ];
    return `<aside class="review"><div class="row"><h2>${t('selection')}</h2>${action('edit','edit','link')}</div>
    ${M.products.filter(([id])=>s.products[id]).map(([id,size,file])=>`<div class="line"><img src="${photo(file)}" width="72" height="52" alt=""><div><strong>${t(id)}</strong><small>${size} cm</small></div><b>× ${s.products[id]}</b></div>`).join('')}
    <dl>${lines.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></aside>`;
  }
  function callArea(){
    if(!io.available(lang))return `<p>${t('callUnavailable')}</p>`;
    if(sent)return `<p class="received" role="status" tabindex="-1">${icon} ${t('received')}</p>`;
    if(!formOpen)return `<button class="primary callback" data-action="open">${callIcon}${t('callback')}</button>`;
    return `<form id="callback-form" novalidate autocomplete="off">
      <h2>${t('ask')}</h2><p>${t('contactNote')}</p>
      <label for="phone">${t('phone')}</label>
      <input id="phone" type="tel" inputmode="tel" placeholder="+32 …" autocomplete="tel" required maxlength="32" aria-describedby="callError" ${problem==='phoneInvalid'?'aria-invalid="true"':''} ${busy?'readonly':''}>
      <p class="error" id="callError" role="alert">${problem?t(problem):''}</p>
      <div id="price-project-context"></div>
      <a href="${esc(io.privacy(lang))}" target="_blank" rel="noopener noreferrer">${t('privacy')}</a>
      <div class="actions"><button type="submit" class="primary" ${busy?'disabled':''}>${t(busy?'sending':'confirm')}</button> <button type="button" data-action="cancel" class="link" ${busy?'disabled':''}>${t('cancel')}</button></div>
    </form>`;
  }
  function mountProject(){projectWidget=window.RSProject?.mount($('#price-project-context'),{checked:projectChecked,lang,onChange:v=>{projectChecked=v}})}
  function outcome(){
    if(mode==='pending')return `<div class="intro"><h1 tabindex="-1" role="status">${t('counting')}</h1></div>`;
    if(!result){
      return `<div class="results"><section><p class="eyebrow">Snelle Prijs</p><h1 tabindex="-1">${t('serviceError')}</h1><p>${t('saved')}</p>
        <div class="actions">${action('retry','retry')}${action('edit','change','secondary')}</div></section>${summary()}</div>`;
    }
    const format=value=>new Intl.NumberFormat(locales[lang],{style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:2}).format(value);
    const fmt=r=>format(r.low)+(r.low===r.high?'':' – '+format(r.high));
    const range=fmt(result);
    const relationNote=['same','reverse','overlap'].includes(result.relation)?
      '<p class="comparison-note">'+t('range_'+result.relation)+'</p>':'';
    const variantCards=['budget','optimal'].map(k=>`<article class="price-variant"><div><h2>${t(k)}</h2><p>${t(k+'Description')}</p></div><strong>${fmt(result[k])}</strong></article>`).join('');
    return `<div class="results"><section>
      <div class="price"><h1 tabindex="-1">${t('result')}</h1>
        <div class="range">${range}</div><p>${t(s.vat==='renovation_6'?'inc6':'inc21')}</p>
        <p class="range-caption">${t('rangeCaption')}</p>
      </div>
      <div class="explain"><h2>${t('compareTitle')}</h2><p>${t('compareHelp')}</p><div class="price-variants">${variantCards}</div>
      ${relationNote}<p class="profile-note">${t('profileNote')}</p><h2>${t('included')}</h2>
      <p>${t('incA')} ${t('incB')}</p><h2>${t('changeWhy')}</h2><p>${t('changeText')}</p>
      ${result.review||s.difficult_access||s.extra_work?`<p class="manual">${t('manual')}</p>`:''}
      <div id="call">${callArea()}</div><div class="actions"><button type="button" class="secondary" data-action="save">${t('savePrice')}</button>${action('edit','change','link')}</div></div></section>${summary()}</div>`;
  }
  function controls(){
    const box=$('#controls');box.hidden=step===4;
    box.innerHTML=step===4?'':`<div class="wrap bar">${step===1?'':action('back','back','secondary')}<div class="total" role="status"><strong>${M.count(s)?count():t('empty')}</strong><span>${t('benefit')}</span></div>
    <button class="primary" data-action="next" ${M.count(s)?'':'disabled'}>${t(step===3?'calculate':'next')}</button></div>`;
    resize();
  }
  function resize(){
    document.body.style.setProperty('--pad',($('#controls').offsetHeight+18)+'px');
  }
  const focus=(id,keep=false)=>$(id)?.focus({preventScroll:keep});
  function render(jump=false){
    const number=$('#phone')?.value;
    header();
    $('#app').innerHTML=step===4?outcome():introduction(step)+(step===1?
      `<div class="grid">${M.products.map(x=>item(...x)).join('')}</div>`:step===2?options():property());
    if($('#phone')&&number)$('#phone').value=number;
    $('#announce').textContent=$('.range')?.textContent||'';
    controls();mountProject();
    if(jump){window.scrollTo(0,0);focus('h1',true)}
  }
  function clear(){
    active?.abort();active=null;
    result=null;mode='';sent=false;formOpen=false;busy=false;retry=null;problem='';
    if($('#phone'))$('#phone').value='';
  }
  function go(n,push=true){
    if(n===step||busy||n>step+1||n>1&&!M.count(s))return;
    clear();step=n;
    if(started)metric('step',n,'step'+n);
    remember(push);render(true);
  }
  function updateQty(node){
    const k=node.dataset.qty,n=node.valueAsNumber,max=M.limits(s)[k];
    const valid=Number.isInteger(n)&&n>=1&&n<=max;
    $('#'+node.id+'Msg').textContent=valid?'':t('quantityError')+' '+max+'.';
    node.setAttribute('aria-invalid',String(!valid));
    if(valid){s[node.id]=n;remember()}
    return valid;
  }
  function validateQty(){
    const bad=Array.from(document.querySelectorAll('[data-qty]')).find(x=>!updateQty(x));
    if(bad){bad.focus();return false}
    return true;
  }
  async function price(push=true){
    if(busy||mode==='pending'||!M.count(s))return;
    if(!M.postcodeOK(s.postcode)){
      step=3;problem='postalError';render();focus('#postcode');return;
    }
    clear();mode='pending';step=4;remember(push);
    const ctrl=active=new AbortController(), rid=uid(), otherRid=uid();
    const timer=setTimeout(()=>ctrl.abort(),12000);
    render(true);
    try{
      const data=await Promise.all(M.comparisonPayloads(s,lang,session,[rid,otherRid]).map(body=>io.price(body,ctrl.signal)));
      if(active!==ctrl)return;
      result=M.comparisonResults(data,s.vat);
      mode='ready';remember();render(true);
      metric('step',4,'step4');metric('result_view',null,'price:'+rid);

    }catch(err){
      if(active!==ctrl)return;
      ctrl.abort();result=null;mode='error';render(true);
    }finally{
      clearTimeout(timer);if(active===ctrl)active=null;
    }
  }
  async function submit(e){
    e.preventDefault();
    if(!result||!formOpen||busy||sent||step!==4||!io.available(lang))return;
    const field=$('#phone'),phone=field.value.trim();
    if(!M.validPhone(phone)){
      problem='phoneInvalid';$('#callError').textContent=t(problem);
      field.setAttribute('aria-invalid','true');field.focus();return;
    }
    if(!retry||retry.phone!==phone)retry={phone,request_id:uid(),requested_at:new Date().toISOString(),language:lang,context:projectWidget?.value()};
    const body={schema_version:'sp-callback-1',event:'callback_requested',request_id:retry.request_id,
      calculation_id:result.id,comparison_calculation_id:result.optimal.id,session_id:session,language:retry.language,contact:{phone},
      channel:src,requested_at:retry.requested_at};
    if(retry.context)body.project_context=retry.context;
    busy=true;problem='';header();$('#call').innerHTML=callArea();mountProject();$('#phone').value=phone;
    const ctrl=active=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
    try{
      const response=await io.callback(body,ctrl.signal);
      if(active!==ctrl)return;
      if(response?.ok!==true||response?.callback_received!==true||response?.request_id!==body.request_id)throw Error('not confirmed');
      sent=true;formOpen=false;retry=null;busy=false;
      header();$('#phone').value='';$('#call').innerHTML=callArea();mountProject();focus('.received');
      metric('callback_success',null,'received:'+body.request_id);
    }catch{
      if(active!==ctrl)return;
      busy=false;problem='sendError';header();$('#call').innerHTML=callArea();mountProject();$('#phone').value=phone;
      focus('button[type=submit]');
    }finally{
      clearTimeout(timer);if(active===ctrl)active=null;
    }
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    if(b.dataset.lang){
      const code=b.dataset.lang;
      if(code===lang||busy)return;
      const invalid=Array.from(document.querySelectorAll('[data-qty]')).filter(n=>n.getAttribute('aria-invalid')==='true').map(n=>[n.id,n.value]);
      lang=code;
      try{history.replaceState(history.state,'','/'+lang+'/prijs/'+location.search+location.hash)}catch{}
      remember();render();
      for(const [id,value] of invalid){const input=$('#'+id);input.value=value;updateQty(input)}
      return;
    }
    if(busy)return;
    if(b.dataset.go){go(Number(b.dataset.go),false);return}
    if(b.dataset.id){
      begin();
      const id=b.dataset.id,d=Number(b.dataset.delta),q=Math.max(0,(s.products[id]||0)+d);
      s.products[id]=q;M.normalise(s);remember();
      const sel='[data-product="'+id+'"]';
      $(sel).outerHTML=item(...M.products.find(x=>x[0]===id));controls();
      focus(sel+' [data-delta="'+(q?d:1)+'"]',true);
      $('#announce').textContent=t(id)+' · '+q;return;
    }
    const a=b.dataset.action;
    if(!a)return;
    if(a==='next'){
      if(!M.count(s))return;
      if(step===2&&!validateQty())return;
      if(step===3)price();else go(step+1);
    }else if(a==='back')go(step-1,false);
    else if(a==='retry')price(false);
    else if(a==='edit')go(1,false);
    else if(a==='save'&&result)window.print();
    else if(a==='open'&&result&&!sent&&!formOpen){
      formOpen=true;metric('callback_click');$('#call').innerHTML=callArea();mountProject();focus('#phone');
    }else if(a==='cancel'){
      formOpen=false;problem='';$('#phone').value='';$('#call').innerHTML=callArea();mountProject();focus('[data-action=open]');
    }
  });
  document.addEventListener('input',e=>{
    const el=e.target;
    if(el.id==='postcode'){
      s.postcode=el.value.trim();problem='';el.removeAttribute('aria-invalid');$('#postalError').textContent='';
    }else if(el.id==='phone'){
      problem='';el.removeAttribute('aria-invalid');$('#callError').textContent='';
    }else if(el.dataset.qty)updateQty(el);
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.tagName==='SELECT'){
      s[el.id]=el.id==='floor'?Number(el.value):el.value==='true';remember();return;
    }
    if(el.type!=='radio'&&el.type!=='checkbox')return;
    if(!Object.hasOwn(M.choices,el.name)&&!['work','screen'].includes(el.name))return;
    if(el.type==='checkbox')s[el.value]=el.checked;else s[el.name]=el.value;
    M.normalise(s);remember();
    if(['shutter','ventilation','screen','building'].includes(el.name)){
      if(el.name==='building'){render();focus('#'+el.id,true)}
      else{
        const container=el.closest('fieldset');
        container.querySelector('.quantity')?.remove();
        container.insertAdjacentHTML('beforeend',qty(el.name));
      }
    }
  });
  document.addEventListener('submit',submit);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&formOpen&&!busy)$('[data-action=cancel]').click();
    if(e.key==='Enter'&&(e.target.id==='postcode'||e.target.dataset.qty)){
      e.preventDefault();$('[data-action=next]').click();
    }
  });
  window.addEventListener('popstate',e=>{
    if(e.state?.sp!==2)return;
    const n=Math.min(3,e.state.step);
    clear();step=M.count(s)?n:1;remember();render(true);
  });
  window.addEventListener('pagehide',()=>{
    clear();if($('#call'))$('#call').replaceChildren();
  });
  window.addEventListener('pageshow',e=>{if(e.persisted){step=Math.min(step,3);render()}});
  new ResizeObserver(resize).observe($('#controls'));
  if(step>1||M.count(s))begin();remember();render();
})();
