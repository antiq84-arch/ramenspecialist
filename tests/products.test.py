from pathlib import Path
from html.parser import HTMLParser
import re
root=Path(__file__).resolve().parents[1]/'public'
class Page(HTMLParser):
 def __init__(self):
  super().__init__(convert_charrefs=True); self.tags=[];self.links=[];self.ids=[];self.cls={};self.bad=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs);self.tags.append((tag,a))
  self.links += [u for k in ('src','href') if (u:=a.get(k)) and u.startswith('/') and not u.startswith('//')]
  self.ids += [a['id']] if 'id' in a else []
  for c in (a.get('class') or '').split():self.cls[c]=self.cls.get(c,0)+1
 def handle_startendtag(self,tag,attrs):self.handle_starttag(tag,attrs)
def read(p):
 q=Page();q.feed(p.read_text());return q
for l in ['nl','fr','en']:
 for p in (root/l).rglob('index.html'):
  q=read(p)
  for url in q.links:
   target=root/url.split('#')[0].split('?')[0].lstrip('/')
   assert target.is_file() or (target/'index.html').is_file(),(str(p),url)
  if '<nav id="menu">' in p.read_text():
   h=re.search(r'<nav id="menu"><details><summary>.*?</summary><div>(.*?)</div></details>',p.read_text(),re.S).group(1)
   assert re.findall('href="([^"]+)"',h)==[f'/{l}/{x}/' for x in ['ramen','schuiframen','deuren','garage','inspiratie']], str(p)
 home=read(root/l/'index.html')
 assert home.cls['pr-link-card']==4
 assert read(root/l/'ramen/index.html').cls['pr-link-card']==3
 assert read(root/l/'schuiframen/index.html').cls['pr-link-card']==2
 assert read(root/l/'pvc/index.html').cls['pr-seal']==2
 assert read(root/l/'aluminium/index.html').cls['pr-brand-group']==3
 q=read(root/l/'deuren/index.html');assert q.cls['pr-door-design']==7 and q.cls['pr-filter-btn']==5
 for b,n in [('pvc',5),('aluminium',6)]:
  q=read(root/l/'schuiframen'/b/'index.html')
  assert q.cls['pr-picture']==n,(l,b,q.cls.get('pr-picture'))
 for route in ['ramen','schuiframen','schuiframen/pvc','schuiframen/aluminium','pvc','aluminium','hout','deuren']:
  q=read(root/l/route/'index.html')
  assert sorted(a['href'] for tag,a in q.tags if tag=='a' and a.get('lang') in ['nl','fr','en'])==sorted(f'/{lg}/{route}/' for lg in ['nl','fr','en']), (l,route)
 print(l,'PASS: product tree, local assets, language switches and all links')
