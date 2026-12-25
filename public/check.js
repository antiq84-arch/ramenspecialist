(()=>{
const show=id=>{for(let x of ['start','upload','results'])$('#'+x).hidden=x!==id;let h=$('#'+id+' :is(h1,h2)');h.tabIndex=-1;h.focus({preventScroll:true});scrollTo(0,0)};
$('#sample').onclick=()=>show('results');$('#choose').onclick=()=>show('upload');all('.reset').forEach(b=>b.onclick=()=>show('start'));
let files=[];
function draw(){
 const list=$('#chosen');list.replaceChildren();
 files.forEach((f,i)=>{const b=document.createElement('button');b.className='link';b.textContent=(i+1)+'. '+f.name+' ×';b.setAttribute('aria-label',t('Verwijder |Retirer |Remove ')+f.name);b.onclick=()=>{files.splice(i,1);draw();$('.error').textContent=''};list.append(b,document.createElement('br'))})
}
$('#files').onchange=e=>{
 let bad=false;for(let file of e.target.files){
 if(files.length===5||file.size>10*1024*1024||!file.size||!/\.(pdf|jpg|jpeg|png)$/i.test(file.name)||files.some(f=>f.size===file.size&&f.name===file.name)){bad=true;continue}
 files.push(file)}
 e.target.value='';draw();$('.error').textContent=bad?t('Controleer bestandstype, grootte en dubbele bestanden. Maximaal 5 bestanden.|Vérifiez type, taille et doublons. Maximum 5 fichiers.|Check file type, size and duplicates. Up to 5 files.'):''
};
$('#compare').onsubmit=e=>{e.preventDefault();if(!files.length){$('.error').textContent=t('Kies een testbestand.|Choisissez un fichier test.|Choose a test file.');return}
 for(let k of ['first','post','mail'])$('.local').elements[k].value=e.target.elements[k].value;show('results')};
const tips=['We maken in onze offerte onderscheid tussen standaardplaatsing en de gewenste binnen- en buitenafwerking, zodat u vooraf weet wat de werken omvatten.|Nous distinguons la pose standard et les finitions souhaitées pour que le périmètre soit clair.|We separate standard fitting from the finishing you want so the scope is clear.','We stellen de beglazing en het profiel af op uw woning en vermelden de beschikbare Ug- en Uw-waarden in ons voorstel.|Nous adaptons les châssis et le vitrage à votre habitation et indiquons les valeurs Ug et Uw disponibles.|We tailor the frame and glazing to your home and state the available Ug and Uw values.','We bekijken de samenstelling en de inbegrepen werken om een voorstel binnen uw budget uit te werken.|Nous examinons les caractéristiques et les travaux inclus pour établir une proposition adaptée à votre budget.|We review the specification and included works to prepare a proposal for your budget.','We bekijken welke ramen aan de lawaaizijde liggen en welke akoestische beglazing daar zinvol kan zijn.|Nous vérifions les fenêtres exposées au bruit et le vitrage acoustique qui pourrait convenir.|We look at the windows exposed to noise and suitable acoustic glazing.'];
let previousPriority='';
$('#advice').textContent=t('Kies wat u belangrijk vindt voor ons voorstel.|Choisissez votre priorité pour notre proposition.|Choose a priority for our proposal.');
for(let b of all('[data-topic]')){b.setAttribute('aria-pressed','false');b.onclick=()=>{all('[data-topic]').forEach(x=>{x.classList.toggle('outline',x!==b);x.setAttribute('aria-pressed',x===b)});$('#advice').textContent=t(tips[b.dataset.topic]);const wish=$('.local').elements.wish;if(!wish.value.trim()||wish.value===previousPriority){previousPriority=b.textContent.trim();wish.value=previousPriority}else{previousPriority=''}}}
$('#extra').oninput=e=>{const d=$('#delta'),n=e.target.valueAsNumber,fmt=v=>v.toLocaleString(lg+'-BE',{style:'currency',currency:'EUR'});d.textContent='';if(!e.target.validity.valid){d.textContent=t('Vul een geldig bedrag in.|Saisissez un montant valide.|Enter a valid amount.');return}if(!Number.isFinite(n))return;let cents=Math.round(n*100);d.textContent=t('Offerte 2|Devis 2|Quote 2')+' · '+fmt(11660+cents/100)+' · '+t('Verschil|Écart|Difference')+' '+fmt((cents-106000)/100)};
$('#review').onclick=e=>{e.currentTarget.disabled=true;$('#reviewed').textContent=t('Demo · Er is geen aanvraag verstuurd.|Démo · Aucune demande envoyée.|Demo · No request sent.')};
})();