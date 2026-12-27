/* A browser-local, non-contact project draft. No automatic requests.
   The same strict schema is used at the server intake boundary.
   The draft never contains prices, addresses, contact fields or documents. */
(function(root){
 'use strict';
 const KEY='RS.project.v1';
 const supportedLang=['nl','fr','en'];
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const equal=(a,b)=>a===b||(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i])))||(obj(a)&&obj(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k])));
 const validRef=v=>typeof v==='string'&&/^[A-Za-z0-9._-]{1,128}$/.test(v);
 const tr=(s,lang)=>String(s||'').split('|')[supportedLang.indexOf(lang)]||String(s||'').split('|')[0];
 const quiz=()=>root.adviceQuestions||root.window?.adviceQuestions;
 const rules=()=>root.adviceRules;
 const model=()=>root.SPModel;
 const adviceDetails=()=>root.adviceDetails||root.window?.adviceDetails;
 const words=()=>root.SPWords||root.window?.SPWords;
 function advice(answers){
  if(!obj(answers)||!quiz()||!rules())return null;
  const result=rules().normalize(quiz(),answers);
  if(!rules().active(quiz(),result).every(q=>result[q.id]?.length))return null;
  return {answers:result};
 }
 function estimate(draft,references){
  if(!obj(draft)||!model())return null;
  const d=model().draft(draft);
  // Project snapshots deliberately omit postcode, contacts and any monetary amounts.
  if(!Object.values(d.products).length||Object.values(d.products).some(x=>x>100))return null;
  const data={draft:d};
  const a=references?.budget,b=references?.optimal;
  if(a&&b&&validRef(a.id)&&validRef(b.id)&&validRef(a.session)&&a.session===b.session&&a.id!==b.id)data.references={budget:{id:a.id,session:a.session},optimal:{id:b.id,session:b.session}};
  return data;
 }
 function clean(context){
  if(!obj(context)||context.version!==1)return null;
  const a=advice(context.advice?.answers),p=estimate(context.estimate?.draft,context.estimate?.references);
  return a||p?{version:1,...(a?{advice:a}:{}),...(p?{estimate:p}:{})}:null;
 }
 function validate(context){
  const c=clean(context);
  if(!c||!equal(c,context))throw new Error('invalid_project_context');
  return c;
 }
 function read(){try{return clean(JSON.parse(root.sessionStorage.getItem(KEY)||'null'))}catch{return null}}
 function write(context){
  const c=clean(context);
  try{if(c)root.sessionStorage.setItem(KEY,JSON.stringify(c));else root.sessionStorage.removeItem(KEY)}catch{}
  return c;
 }
 function setAdvice(answers){
  const original=read()||{version:1},value=advice(answers);
  if(value)original.advice=value;else delete original.advice;
  return write(original);
 }
 function setEstimate(draft,ref){
  const original=read()||{version:1},value=estimate(draft,ref);
  if(value)original.estimate=value;else delete original.estimate;
  return write(original);
 }
 const labels={
  title:'Uw project|Votre projet|Your project',
  hint:'Uw eerdere keuzes blijven in deze browsersessie. U beslist zelf of u ze met uw aanvraag meestuurt.|Vos choix précédents restent dans cette session de navigation. Vous décidez de les joindre à votre demande.|Your earlier choices stay in this browsing session. You choose whether to include them with your request.',
  attach:'Voeg mijn project toe aan mijn aanvraag (optioneel)|Joindre mon projet à ma demande (facultatif)|Include my project with my request (optional)',
  review:'Bekijk uw keuzes|Consulter vos choix|Review your choices',
  recommendation:'Advies (te bevestigen)|Conseil (à confirmer)|Recommendation (to be confirmed)',
  selections:'Keuzes voor de richtprijs|Choix pour l’estimation|Estimate selections',
  ref:'Referentie van berekening|Référence du calcul|Calculation reference',
  more:'Aandachtspunten bij opmeting|Points à vérifier au mesurage|Points to review at the survey',
  proposed:'Voorgestelde opties|Options proposées|Suggested options'
 };
 function describe(context,lang='nl'){
  const c=clean(context);if(!c)return [];
  const result=[];
  if(c.advice){
   const a=c.advice.answers,r=rules().recommend(a);
   const name=!r.windows?tr(r.doors&&r.sliding?'Buitendeuren en schuiframen|Portes extérieures et baies coulissantes|Exterior doors and sliding doors':r.doors?'Buitendeuren|Portes extérieures|Exterior doors':'Schuiframen|Baies coulissantes|Sliding doors',lang):r.profile?'PVC '+r.profile+' mm':tr(({aluminium:'Aluminium|Aluminium|Aluminium',wood:'Hout|Bois|Timber',pvc:'PVC|PVC|PVC'})[r.material],lang);
   result.push([tr(labels.recommendation,lang),name]);
   for(const q of rules().active(quiz(),a)){
    const value=q.options.filter(([id])=>a[q.id].includes(id)).map(x=>tr(x[1],lang)).join(' · ');
    result.push([tr(q.title,lang),value]);
   }
   for(const [keys,heading] of [[r.options,labels.proposed],[r.doorAdvice,'Buitendeur|Porte extérieure|Exterior door'],[r.slidingAdvice,'Schuifraam|Baie coulissante|Sliding door'],[r.checks,labels.more]]){
    if(keys.length)result.push([tr(heading,lang),keys.map(k=>tr(adviceDetails()?.[k],lang)).filter(Boolean).join(' ')]);
   }
  }
  if(c.estimate){
   const d=c.estimate.draft,w=words()?.[lang]||words()?.nl||{};
   const tx=k=>w[k]||k;
   result.push([tr(labels.selections,lang),model().products.filter(([id])=>d.products[id]).map(([id,size])=>d.products[id]+' × '+tx(id)+' ('+size+' cm)').join(' · ')]);
   result.push([tx('profile'),tx('budget')+' / '+tx('optimal')]);
   for(const k of ['glazing','colour','building','vat'])result.push([tx(k),tx(d[k])]);
   if(d.building==='apartment')result.push([tx('floor'),String(d.floor)+' · '+tx('lift')+': '+tx(d.lift?'yes':'no')]);
   for(const k of model().quantityKeys)if(d[k+'Qty'])result.push([tx(k),d[k+'Qty']+' × '+tx(k==='screen'?k:k+'_'+d[k])]);
   for(const k of ['difficult_access','extra_work'])if(d[k])result.push([tx(k),tx('yes')]);
   if(c.estimate.references)result.push([tr(labels.ref,lang),tx('budget')+': '+c.estimate.references.budget.id+' · '+tx('optimal')+': '+c.estimate.references.optimal.id]);
  }
  return result;
 }
 function mount(container,{checked=false,lang=root.document?.documentElement?.lang?.slice(0,2)||'nl',context=read(),onChange}={}){
  const c=clean(context);
  if(!container||!c)return {value:()=>undefined,lock:()=>{}};
  // Text-only DOM construction, no customer-controlled HTML.
  const doc=container.ownerDocument,el=(tag,txt)=>{const a=doc.createElement(tag);if(txt)a.textContent=txt;return a};
  const section=el('section');section.className='rs-project-summary';
  const heading=el('h2',tr(labels.title,lang));section.append(heading,el('p',tr(labels.hint,lang)));
  const details=el('details'),summary=el('summary',tr(labels.review,lang)),list=el('dl');
  for(const [title,value] of describe(c,lang)){const div=el('div');div.append(el('dt',title),el('dd',value));list.append(div)}
  details.append(summary,list);section.append(details);
  const label=el('label');label.className='rs-project-attach';
  const toggle=el('input');toggle.type='checkbox';toggle.checked=checked;toggle.dataset.projectAttach='true';
  label.append(toggle,el('span',tr(labels.attach,lang)));section.append(label);
  toggle.addEventListener('change',()=>onChange?.(toggle.checked));
  container.replaceChildren(section);
  return {value:()=>toggle.checked?c:undefined,lock:()=>{toggle.disabled=true}};
 }
 root.RSProject=Object.freeze({advice,estimate,clean,validate,read,write,setAdvice,setEstimate,describe,mount});
})(globalThis);
