import tempfile,os,json,threading,uuid,io,http.client,contextlib
from concurrent.futures import ThreadPoolExecutor
from email import policy
from email.parser import BytesParser
from PIL import Image
from pathlib import Path
tmp=tempfile.TemporaryDirectory()
os.environ['OC_DATA']=tmp.name
import server as s
from example import example
os.chdir(tmp.name)
a,b=example(1),example(2)
assert '1.060,00' in s.report([a,b],'')['notes'][0]
assert any('Afvoer' in n for n in s.report([a,b],'')['notes'])
assert s.analyse('p',[('Profiel: X',False)])['cells']['Glas'][0]=='Niet vermeld'
assert b['cells']['Beslag'][0]=='Te controleren'
web=s.ThreadingHTTPServer(('127.0.0.1',0),s.Handler)
threading.Thread(target=web.serve_forever,daemon=True).start()
d=dict(name='Lotte',postcode='2000',email='lotte@example.com',wish='Minder straatlawaai',consent=True,nonce=uuid.uuid4().hex)
def post(path,p,code=200):
    c=http.client.HTTPConnection('127.0.0.1',web.server_port,timeout=45)
    if path=='upload':
        mime='multipart/form-data; boundary=OcTest'
        body=b'--OcTest\r\nContent-Disposition: form-data; name="meta"\r\n\r\n'+json.dumps(d).encode()
        for name,t,data in p:
            body+=f'\r\n--OcTest\r\nContent-Disposition: form-data; name="files"; filename="{name}"\r\nContent-Type: {t}\r\n\r\n'.encode()+data
        body+=b'\r\n--OcTest--\r\n'
    else:body=json.dumps(p).encode();mime='application/json'
    c.request('POST','/'+path,body,{'Content-Type':mime,'X-OC':'1'})
    r=c.getresponse()
    assert r.status==code,(path,r.status)
    return json.loads(r.read())
pdf=(a['name'],'application/pdf',Path(a['name']).read_bytes())
auth=post('upload',[pdf])
assert auth['accepted'] and post('upload',[pdf])==auth
case=auth['id']
post('report',dict(auth,token='invalid'),400)
assert post('report',auth)['report'] is None
post('proposal',{**auth,**d},400)
assert post('review',auth)['created'] and not post('review',auth)['created']
with contextlib.redirect_stdout(io.StringIO()):
    s.dispatch('open',case)
    f=Path(case+'.json')
    draft=json.loads(f.read_text())
    assert draft['quotes']==[a] and Path(case+'-1.pdf').read_bytes()==pdf[2]
    printout=draft['notes']
    draft['notes'].insert(0,'U wilt minder straatlawaai. Vraag de Rw-waarde met Ctr voor het raam inclusief het optionele rooster.')
    f.write_text(json.dumps(draft))
    s.dispatch('approve',case)
msg=BytesParser(policy=policy.default).parsebytes(Path(case+'.eml').read_bytes())
assert msg['To']==d['email'] and '#rapport='+case+'.'+auth['token'] in msg.get_content()
assert post('report',auth)['report']==draft
with ThreadPoolExecutor(3) as pool:
    assert sum(pool.map(lambda _:post('proposal',{**auth,**d,'email':'edit@example.org'})['created'],range(3)))==1
with s.db() as c:
    rows=c.execute('select * from queue').fetchall()
    assert len(rows)==1 and rows[0]['id']==case and rows[0]['kind']=='proposal' and 'edit@example.org' in rows[0]['payload']
for bad in [[],[pdf]*6,[('bad.pdf',pdf[1],b'bad')],[('big.pdf',pdf[1],b'x'*(10*s.MB+1))]]:post('upload',bad,400)
files=[pdf]
for kind in ['JPEG','PNG']:
    buffer=io.BytesIO()
    Image.new('RGB',(160,100),'white').save(buffer,kind)
    files.append(('scan.'+kind.lower(),'image/'+kind.lower(),buffer.getvalue()))
files.extend([(b['name'],pdf[1],Path(b['name']).read_bytes()),pdf])
multi=post('upload',files)
with s.db() as c:
    assert [r[0] for r in c.execute('select name from docs where id=? order by position',(multi['id'],))]==[r[0] for r in files]
web.shutdown()
print('PASS',printout)

