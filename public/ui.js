const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],lg=document.documentElement.lang.slice(0,2),t=s=>s.split('|')[['nl','fr','en'].indexOf(lg)]||s,href=k=>'/'+lg+'/'+k+'/';
function menu(open){$('#menu').classList.toggle('open',open);$('#hamb').setAttribute('aria-expanded',open)}
$('#hamb').onclick=()=>menu(!$('#menu').classList.contains('open'));
document.addEventListener('click',e=>{all('nav details').forEach(el=>{if(!el.contains(e.target))el.open=false});if(!e.target.closest('header'))menu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){let o=$('nav details[open]');if(o){o.open=false;o.querySelector('summary').focus()}else{menu(false);$('#hamb').focus()}}});

const adviceWish=$('form[data-id=contact] textarea[name=wish]'),advice=new URLSearchParams(location.search).get('advice');
if(adviceWish&&!adviceWish.value&&advice&&advice.length<=100)adviceWish.value=t('Raamadvies: graag een voorstel voor |Raamadvies : une proposition pour |Raamadvies: please send a proposal for ')+advice+'.';
