"""Loopback-only pilot. Advisor access via local CLI, delivery via private .eml outbox."""
import sqlite3, secrets, hashlib, json, sys, os, re, uuid
from pathlib import Path
from email import policy
from email.parser import BytesParser
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from contextlib import contextmanager
from analyse import analyse,pages,report,RULES
os.umask(0o077)
root=Path(os.environ.get('OC_DATA',Path.home()/'.offertecheck-pilot'))
root.mkdir(mode=0o700,parents=True,exist_ok=True)
site=Path(__file__).with_name('offerte-vergelijker.html')
MB=1024**2
@contextmanager
def db():
    c=sqlite3.connect(root/'local.db',timeout=20)
    c.row_factory=sqlite3.Row
    try:
        with c: yield c
    finally:c.close()
with db() as c:
    c.executescript("""
    create table if not exists cases(id text primary key,nonce text unique,secret text unique,contact text,draft text,final text);
    create table if not exists docs(id text,position integer,name text,raw blob,primary key(id,position));
    create table if not exists queue(id text,kind text,payload text,primary key(id,kind));
    """)
def check(b):
    if not b: raise ValueError()
def contact(x):
    check(isinstance(x,dict))
    d={}
    for k,n in [('name',80),('postcode',4),('email',254),('phone',35),('wish',1500)]:
        v=x.get(k,'')
        check(isinstance(v,str) and len(v)<=n and '\x00' not in v)
        d[k]=v.strip()
    check(d['name'] and re.fullmatch('[1-9][0-9]{3}',d['postcode']) and re.fullmatch(r"[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}",d['email']))
    return d
def accepted(r):
    return dict(id=r['id'],token=r['secret'],accepted=True)
def upload(body,mime):
    check(mime.startswith('multipart/form-data') and '\n' not in mime)
    msg=BytesParser(policy=policy.default).parsebytes(b'Content-Type: '+mime.encode()+b'\r\n\r\n'+body)
    parts=list(msg.iter_parts())
    check(2<=len(parts)<=6 and parts[0].get_param('name',header='content-disposition')=='meta')
    meta=json.loads(parts[0].get_payload(decode=True))
    d=contact(meta)
    check(meta.get('consent') is True)
    nonce=str(uuid.UUID(meta['nonce']))
    def data(p):return p.get_payload(decode=True)
    content=[data(p) for p in parts[1:]]
    check(all(isinstance(x,bytes) and 0<len(x)<=10*MB for x in content))
    digest=hashlib.sha256(nonce.encode()+json.dumps(d).encode()+b''.join(hashlib.sha256(x).digest() for x in content)).hexdigest()
    with db() as c:
        old=c.execute('select * from cases where nonce=?',(digest,)).fetchone()
        if old:return accepted(old)
    items=[]
    for p,raw in zip(parts[1:],content):
        name=Path(p.get_filename()).name
        check(len(name)<=240 and p.get_param('name',header='content-disposition')=='files')
        kind={'.pdf':'pdf','.png':'PNG','.jpg':'JPEG','.jpeg':'JPEG'}[Path(name).suffix.lower()]
        check(p.get_content_type()=={'pdf':'application/pdf','JPEG':'image/jpeg','PNG':'image/png'}[kind])
        items.append(analyse(name,pages(raw,kind)))
    case=secrets.token_hex(8)
    with db() as c:
        c.execute('begin immediate')
        old=c.execute('select * from cases where nonce=?',(digest,)).fetchone()
        if old:return accepted(old)
        c.execute('insert into cases values(?,?,?,?,?,null)',(case,digest,secrets.token_urlsafe(32),json.dumps(d),json.dumps(report(items,d['wish']))))
        c.executemany('insert into docs values(?,?,?,?)',[(case,j+1,q['name'],content[j]) for j,q in enumerate(items)])
        c.execute('insert into queue values(?,?,?)',(case,'controle','{}'))
        return accepted(c.execute('select * from cases where id=?',(case,)).fetchone())
def action(path,x):
    with db() as c:
        r=c.execute('select * from cases where secret=?',(x['token'],)).fetchone()
        check(r and r['id']==x['id'])
        if path=='report':
            return {'id':r['id'],'contact':json.loads(r['contact']),'report':json.loads(r['final']) if r['final'] else None}
        check(path in ('review','proposal'))
        if path=='proposal':
            check(r['final'])
            payload=contact(x)
            if 'companies' in x:
                limit = x['companies']
                check(type(limit) is int and 1 <= limit <= 4)
                payload['companies'] = limit
        else:payload={}
        cur=c.execute('insert or ignore into queue values(?,?,?)',(r['id'],path,json.dumps(payload)))
        return {'id':r['id'],'accepted':True,'created':bool(cur.rowcount)}
class Handler(BaseHTTPRequestHandler):
    def reply(self,status,v):
        self.send_response(status)
        self.send_header('Content-Type','text/html; charset=utf-8' if isinstance(v,bytes) else 'application/json')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Robots-Tag','noindex, nofollow, noarchive')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Frame-Options','DENY')
        self.end_headers()
        self.wfile.write(v if isinstance(v,bytes) else json.dumps(v).encode())
    def do_GET(self):
        if self.path!='/':return self.reply(404,{})
        self.reply(200,site.read_bytes().replace(b'const DEMO=true',b'const DEMO=false').replace(b"connect-src 'none'",b"connect-src 'self'"))
    def do_POST(self):
        try:
            check(self.headers.get('X-OC')=='1' and self.headers['Host']==f'127.0.0.1:{self.server.server_port}')
            n=int(self.headers['Content-Length'])
            check(0<n<=(51*MB if self.path=='/upload' else 24000))
            body=self.rfile.read(n)
            check(n==len(body))
            result=upload(body,self.headers['Content-Type']) if self.path=='/upload' else action(self.path[1:],json.loads(body))
        except Exception:
            return self.reply(400,{'error':'Controleer uw bestanden en gegevens. Probeer opnieuw.'})
        self.reply(200,result)
def dispatch(cmd,case):
    with db() as c:
        r=c.execute('select * from cases where id=?',(case,)).fetchone()
        check(r)
        f=root/(case+'.json')
        if cmd=='open':
            if not f.exists():f.write_text(json.dumps(json.loads(r['draft']),indent=2,ensure_ascii=False))
            for doc in c.execute('select * from docs where id=?',(case,)):
                (root/(case+'-'+str(doc['position'])+Path(doc['name']).suffix.lower())).write_bytes(doc['raw'])
            print(f)
            return
        check(cmd=='approve')
        result=json.loads(f.read_text())
        check(len(result['quotes'])==len(json.loads(r['draft'])['quotes']) and result['notes'] and all(isinstance(n,str) for n in result['notes']))
        for q,original in zip(result['quotes'],json.loads(r['draft'])['quotes']):
            check(q['name']==original['name'] and list(q['cells'])==list(RULES))
            check(all(isinstance(cell,list) and len(cell)==2 and all(isinstance(t,str) for t in cell) for cell in q['cells'].values()))
        if r['final'] and not c.execute("select 1 from queue where id=? and kind='review'",(case,)).fetchone():
            result=json.loads(r['final'])
        c.execute('update cases set final=? where id=?',(json.dumps(result),case))
        c.execute("delete from queue where id=? and kind in ('controle','review')",(case,))

        d=contact(json.loads(r['contact']))
        m=EmailMessage()
        m['To']=d['email']
        m['From']='adviseur@example.invalid'
        m['Subject']='Uw OfferteCheck · '+case
        url='http://127.0.0.1:8765/#rapport='+case+'.'+r['secret']
        m.set_content('Dag '+d['name']+',\n\n'+'\n'.join(result['notes'])+'\n\n'+url+'\n\n'+'\n\n'.join(f"Offerte {i+1}\n"+'\n'.join(k+' — '+' '.join(v) for k,v in q['cells'].items()) for i,q in enumerate(result['quotes'])))
        (root/(case+'.eml')).write_bytes(m.as_bytes())
        print(url)
if __name__=='__main__':
    if len(sys.argv)==1:ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
    elif sys.argv[1]=='queue':
        with db() as c:
            for row in c.execute('select * from queue'):print(*row)
    else:dispatch(*sys.argv[1:])

