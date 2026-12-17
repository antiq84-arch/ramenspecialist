from pathlib import Path
import json
src=Path('offerte-vergelijker.html').read_text()
assert 'const hash=location.hash;' in src
html="""<!doctype html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OfferteCheck · Прев’ю</title>
<style>*{box-sizing:border-box}body{margin:0;background:#dce6e1;font:15px system-ui;height:100dvh;display:flex;flex-direction:column}header{background:#103c32;color:white;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:10px}button{font:inherit;color:white;border:none;background:transparent;border-radius:7px;padding:9px;cursor:pointer}button[aria-pressed=true]{background:#f9f6ec;color:#133c33}main{flex:1;min-height:0;overflow:hidden}iframe{display:block;transform-origin:top center;border:0;background:white;position:relative;left:50%}@media(max-width:700px){b{display:none}header{gap:3px;font-size:13px}}</style>
<header><b>OfferteCheck · Демо</b><div><button data-w="390">Телефон</button><button data-w="1280">Комп’ютер</button></div><div><button data-h="">Початок</button><button data-h="#resultaat">Порівняння</button><button data-h="#formulier">Заповнена форма</button></div></header>
<main><iframe title="MijnRenoPlan" sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"></iframe></main>
<script>
const source=__SOURCE__,f=document.querySelector('iframe'),m=f.parentNode;
let w=innerWidth<700?390:1280;
function size(){
const s=Math.min(1,m.clientWidth/w);
f.style.width=w+'px';f.style.height=Math.floor(m.clientHeight/s)+'px';f.style.transform='translateX(-50%) scale('+s+')';
document.querySelectorAll('[data-w]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.w===w))
}
function view(h){
f.srcdoc=source.replace('const hash=location.hash;', 'const hash='+JSON.stringify(h)+';');
document.querySelectorAll('[data-h]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.h===h))
}
document.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{w=+b.dataset.w;size()});
document.querySelectorAll('[data-h]').forEach(b=>b.onclick=()=>view(b.dataset.h));
onmessage=e=>{if(e.source===f.contentWindow&&e.data==='oc-home')view('')};
onresize=size;size();view('#resultaat')
</script></html>"""
Path('OfferteCheck-Preview.html').write_text(html.replace('__SOURCE__',json.dumps(src,ensure_ascii=False).replace('<',r'\u003c')))

