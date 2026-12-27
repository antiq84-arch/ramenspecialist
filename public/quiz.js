(()=>{
'use strict';
const box=$('#quiz'),questions=window.adviceQuestions,key='RS.advice.5',rules=window.adviceRules,copy=window.adviceCopy,details=window.adviceDetails;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state={a:{},current:'items',editing:false};
const list=()=>rules.active(questions,state.a),missing=()=>list().find(q=>!state.a[q.id]?.length);
try{
 const saved=JSON.parse(sessionStorage.getItem(key)||sessionStorage.getItem('RS.advice.4')||'null');
 if(saved?.a){
  state.a=rules.normalize(questions,saved.a);
  const known=list().some(q=>q.id===saved.current);
  state.current=known?saved.current:saved.current==='result'&&!missing()?'result':missing()?.id||'result';
  state.editing=!!saved.editing&&known;
 }
}catch{}
const store=()=>{try{sessionStorage.setItem(key,JSON.stringify(state))}catch{};window.RSProject?.setAdvice(state.a)};
const back=t('Terug|Retour|Back'),next=t('Volgende|Suivant|Next'),plan=t('Bekijk mijn advies|Voir mon conseil|See my recommendation'),edit=t('Wijzig|Modifier|Edit');
const hint=q=>t(q.multi?'Meerdere antwoorden mogelijk.|Plusieurs réponses possibles.|Select all that apply.':'Kies één antwoord.|Choisissez une réponse.|Choose one answer.');
const msg=t('Kies minstens één antwoord om verder te gaan.|Choisissez au moins une réponse pour continuer.|Choose at least one answer to continue.');
function moveTo(id,focus=true){state.current=id;render(focus)}
function render(focus=false){
 state.a=rules.normalize(questions,state.a);
 let qs=list(),q=qs.find(x=>x.id===state.current),n=qs.indexOf(q);
 if(state.current==='result'&&missing()){q=missing();n=qs.indexOf(q);state.current=q.id;state.editing=false}
 if(!q&&state.current!=='result'){q=missing()||qs[0];n=qs.indexOf(q);state.current=q.id}
 store();
 if(state.current==='result'){result()}else{
  let selected=state.a[q.id]||[];
  const more=state.editing&&!missing()?plan:(n===qs.length-1&&!missing()?plan:next);
  box.innerHTML='<div class="advice-progress"><p>'+t('Vraag|Question|Question')+' '+(n+1)+' / '+qs.length+'</p><progress aria-label="'+esc(t('Voortgang van het advies|Progression du conseil|Advice progress'))+'" value="'+(n+1)+'" max="'+qs.length+'"></progress></div><div class="panel advice-panel" data-question="'+q.id+'"><h1 id="question-title" tabindex="-1">'+esc(t(q.title))+'</h1>'+(q.help?'<p>'+esc(t(q.help))+'</p>':'')+'<p class="advice-hint" id="choice-hint">'+hint(q)+'</p><fieldset class="advice-choices" aria-labelledby="question-title" aria-describedby="choice-hint"><legend class="advice-sr">'+esc(t(q.title))+'</legend>'+q.options.map(([v,label,img])=>'<label class="advice-choice'+(img?' with-image':'')+(selected.includes(v)?' chosen':'')+'"><input class="advice-control" type="'+(q.multi?'checkbox':'radio')+'" name="answer-'+q.id+'" value="'+v+'" data-v="'+v+'" '+(selected.includes(v)?'checked':'')+'>'+(img?'<img src="'+img+'" alt="">':'')+'<span>'+esc(t(label))+'</span></label>').join('')+'</fieldset><p role="alert" class="error" id="advice-error"></p><div class="actions end advice-nav"><button id="prev" class="btn outline" '+(!n&&!state.editing?'disabled':'')+'>'+back+'</button><button id="next" class="btn">'+more+'</button></div></div>';
  for(const input of box.querySelectorAll('[data-v]'))input.addEventListener('change',()=>{
   selected=rules.choose(selected,input.value,q);
   if(selected.length)state.a[q.id]=selected;else delete state.a[q.id];
   state.a=rules.normalize(questions,state.a);store();
   $('#advice-error').textContent='';
   for(const el of box.querySelectorAll('[data-v]')){el.checked=selected.includes(el.value);el.closest('label').classList.toggle('chosen',el.checked)}
   const now=list(),index=now.findIndex(x=>x.id===q.id);
   $('progress').max=now.length;
   $('#next').textContent=(state.editing||index===now.length-1)&&!missing()?plan:next;
  });
  $('#next').onclick=()=>{
   if(!selected.length){$('#advice-error').textContent=msg;box.querySelector('[data-v]').focus();return}
   const latest=list(),index=latest.findIndex(x=>x.id===q.id);
   if(state.editing){state.editing=false;moveTo(missing()?.id||'result')}
   else moveTo(latest[index+1]?.id||missing()?.id||'result');
  };
  $('#prev').onclick=()=>{const latest=list(),ix=latest.findIndex(x=>x.id===q.id);if(state.editing){state.editing=false;moveTo(missing()?.id||'result')}else if(ix>0)moveTo(latest[ix-1].id)};
 }
 if(focus){box.querySelector('h1')?.focus({preventScroll:true});box.scrollIntoView({block:'start'})}
}
const titleFor=r=>r.windows?(r.profile?'PVC '+r.profile+' mm':t(copy[r.material]?.name||copy.special.name)):t(r.doors&&r.sliding?'Buitendeuren en schuiframen|Portes extérieures et baies coulissantes|Exterior doors and sliding doors':r.doors?'Buitendeuren|Portes extérieures|Exterior doors':'Schuiframen|Baies coulissantes|Sliding doors');
function listDetails(keys,title){return keys.length?'<section class="advice-detail"><h2 class="goal-title">'+esc(title)+'</h2><ul class="advice-goals">'+keys.map(k=>'<li>'+esc(t(details[k]))+'</li>').join('')+'</ul></section>':''}
function result(){
 state.editing=false;store();
 const r=rules.recommend(state.a),c=copy[r.profile||(r.windows?r.material:'special')]||copy.special,product=titleFor(r);
 const request=t('Vraag uw persoonlijke offerte aan|Demandez votre devis personnalisé|Request your personal quote');
 const supported=r.profile===70||r.profile===76;
 const price=href('prijs')+'?from=advice'+(supported?'&glazing='+r.glazing:'');
 const glass=r.glazing==='double'?t('dubbel glas|double vitrage|double glazing'):r.glazing==='triple'?t('driedubbel glas|triple vitrage|triple glazing'):'';
 const quote=href('contact')+'?from=advice';
 const selectedMaterial=!r.windows&&!r.provisional?t({pvc:'PVC|PVC|PVC',aluminium:'Aluminium|Aluminium|Aluminium',wood:'Hout|Bois|Timber'}[r.material]||'PVC|PVC|PVC'):'';
 const alt=r.alternative?'<section class="advice-alternative"><h2 class="goal-title">'+t('Ook het vergelijken waard|À comparer également|Also worth comparing')+'</h2><div class="advice-alt-row"><img src="'+copy[r.alternative].image+'" alt=""><div><h3>PVC '+r.alternative+' mm</h3><p>'+esc(t(r.profile===70?'Wilt u meer isolatie en comfort? Laat ook de 76 mm-oplossing berekenen.|Vous souhaitez davantage d’isolation et de confort ? Demandez aussi un calcul en 76 mm.|Want more insulation and comfort? Ask us to price the 76 mm option too.':r.profile===82?'Wilt u de investering beperken? Vergelijk 76 mm, op voorwaarde dat de isolatie-eisen van uw woning worden gehaald.|Pour maîtriser le budget, comparez le 76 mm si les exigences d’isolation de votre logement sont respectées.|To limit the investment, compare 76 mm if it meets the insulation requirements of your home.':'Wilt u minder investeren? Laat ook 70 mm vergelijken voor uw renovatie.|Vous souhaitez investir moins ? Comparez aussi le 70 mm pour votre rénovation.|Want to spend less? Compare 70 mm for your renovation too.'))+'</p></div></div></section>':'';
 const specific=(keys,title,photo)=>keys.length?'<section class="advice-product"><img src="'+photo+'" alt=""><div>'+listDetails(keys,title)+'</div></section>':'';
 const products=specific(r.doorAdvice,t('Uw buitendeur|Votre porte extérieure|Your exterior door'),'/deuren.webp')+specific(r.slidingAdvice,t('Uw schuifraam|Votre baie coulissante|Your sliding door'),'/prijs-assets/sliding.webp');
 const quoteLink='<a class="btn" href="'+quote+'">'+request+'</a>';
 const priceLink='<a class="btn outline" href="'+price+'">'+t(supported?'Bereken uw richtprijs|Calculez votre estimation|Calculate your estimate':'Bekijk richtprijzen voor PVC 70/76|Voir les prix indicatifs PVC 70/76|View indicative PVC 70/76 prices')+'</a>';
 box.innerHTML='<div class="panel advice-panel advice-result" data-profile="'+(r.profile||0)+'"><span class="advice-tag">'+t(c.label)+'</span><h1 tabindex="-1">'+t('Ons advies voor uw woning|Notre conseil pour votre logement|Our recommendation for your home')+'</h1><div class="recommendation"><img src="'+c.image+'" alt="'+esc(product)+'"><div><h2>'+esc(product)+'</h2>'+(glass?'<p class="advice-glass">'+esc(t('Voorgesteld glas: |Vitrage proposé : |Suggested glazing: ')+glass)+'</p>':'')+(selectedMaterial?'<p><b>'+esc(selectedMaterial)+'</b></p>':'')+(r.provisional&&r.windows?'<p class="caption">'+t('PVC als eerste voorstel; uw materiaalkeuze ligt nog open.|Le PVC comme première piste ; le matériau reste à choisir.|PVC as a starting point; your material choice remains open.')+'</p>':'')+'<p>'+esc(t(c.why))+'</p>'+(c.example?'<p class="caption">'+esc(t(c.example))+'</p>':'')+'</div></div>'+listDetails(r.reasons,t('Waarom deze keuze?|Pourquoi ce choix ?|Why this choice?'))+listDetails(r.options,t('Onze voorgestelde opties|Nos options proposées|Our suggested options'))+products+listDetails(r.checks,t('Samen te bekijken bij de opmeting|À vérifier ensemble lors du mesurage|To review together during the survey'))+alt+'<p class="note">'+t('Dit is een eerste advies, geen technische goedkeuring. We bevestigen de glasopbouw, veiligheid, ventilatie, maatvoering en plaatsing bij de opmeting. Accessoires en afwerking worden apart in uw voorstel vermeld.|C’est un premier conseil, pas une validation technique. Nous confirmerons le vitrage, la sécurité, la ventilation, les dimensions et la pose lors du mesurage. Les accessoires et finitions seront indiqués séparément dans votre proposition.|This is initial advice, not technical approval. We confirm glazing, safety, ventilation, dimensions and installation during the survey. Accessories and finishes are itemised separately in your proposal.')+'</p><div class="advice-cta"><h2 class="goal-title">'+t('Wilt u een voorstel voor uw project?|Souhaitez-vous une proposition pour votre projet ?|Would you like a proposal for your project?')+'</h2><p>'+t('Uw antwoorden blijven bewaard in deze sessie. U kunt ze bij uw aanvraag voegen, zonder alles opnieuw in te vullen.|Vos réponses restent enregistrées pendant cette session. Vous pouvez les joindre à votre demande sans tout retaper.|Your answers remain available during this session. You can include them with your request without re-entering everything.')+'</p><div class="actions">'+(quoteLink+priceLink)+'</div>'+(!supported?'<p class="caption">'+t('Snelle Prijs toont voorbeelden voor 70 en 76 mm PVC, niet de prijs voor uw specifieke aanbeveling.|L’estimation rapide montre des exemples de PVC 70 et 76 mm, pas le prix de votre recommandation précise.|Quick estimate shows PVC 70 and 76 mm examples, not the price of your specific recommendation.')+'</p>':'')+(supported&& (r.doors||r.sliding)?'<p class="caption">'+t('De richtprijs is een eerste indicatie voor uw ramen. Laat deuren en schuiframen afzonderlijk bekijken.|L’estimation est une première indication pour vos fenêtres. Faites étudier séparément les portes et baies coulissantes.|The estimate is a starting point for your windows. Have doors and sliding doors assessed separately.')+'</p>':'')+'<div class="actions advice-secondary"><a class="btn outline" href="'+href('check')+'?from=advice">'+t('Laat uw bestaande offerte nakijken|Faites vérifier votre devis existant|Have your existing quote checked')+'</a></div></div><button id="print" class="link">'+t('Bewaar als pdf|Enregistrer en PDF|Save as PDF')+'</button></div><div class="panel advice-panel"><details class="advice-answers"><summary>'+t('Uw antwoorden bekijken of wijzigen|Voir ou modifier vos réponses|Review or edit your answers')+'</summary>'+list().map(q=>'<div class="faq"><b>'+esc(t(q.title))+'</b><p>'+q.options.filter(([v])=>state.a[q.id]?.includes(v)).map(o=>esc(t(o[1]))).join(' · ')+'</p><button class="link" data-edit="'+q.id+'" aria-label="'+esc(edit+' '+t(q.title))+'">'+edit+'</button></div>').join('')+'</details><button id="restart" class="btn outline">'+t('Opnieuw beginnen|Recommencer|Start again')+'</button></div>';
 $('#print').onclick=()=>window.print();for(const b of box.querySelectorAll('[data-edit]'))b.onclick=()=>{state.editing=true;moveTo(b.dataset.edit)};
 $('#restart').onclick=()=>{state={a:{},current:'items',editing:false};moveTo('items')};
}
render()
})();
