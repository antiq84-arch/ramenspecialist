/* Local test only: synthetic proposal details, mock API, no documents or mail sent. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const root=path.resolve(__dirname,'../public');
const received=[];
let replies=[], requests=0;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{
  if(req.url==='/api/contact'&&req.method==='POST'){
    let raw='';for await(const chunk of req)raw+=chunk;
    const body=JSON.parse(raw);requests++;received.push(body);
    const mode=replies.shift()||'success';
    await new Promise(r=>setTimeout(r,90));
    res.writeHead(mode==='failed'?503:200,{'Content-Type':'application/json'});
    return res.end(JSON.stringify(mode==='failed'?{ok:false}:mode==='unconfirmed'?{ok:true,request_id:body.request_id}:{ok:true,request_id:body.request_id,received:true}));
  }
  try{
    let pathname=new URL(req.url,'http://localhost').pathname;
    if(pathname.endsWith('/'))pathname+='index.html';
    const name=path.join(root,pathname);
    if(!name.startsWith(root+path.sep))throw Error();
    const data=await fs.readFile(name);
    res.writeHead(200,{'Content-Type':mime[path.extname(name)]||'application/octet-stream'});res.end(data);
  }catch{res.writeHead(404);res.end()}
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  try {
    for(const [lang,w] of [['nl',390],['fr',320],['en',1280]]){
      const ctx=await browser.newContext({viewport:{width:w,height:850}});
      const page=await ctx.newPage();
      const pageErrors=[];
      page.on('pageerror', e=>pageErrors.push(e.message));
      await page.goto(origin+'/'+lang+'/check/');
      await page.locator('#oc-proposal').waitFor();
      assert.equal(await page.locator('.oc-topic').count(),6);
      assert.equal(await page.locator('.oc-report-row').count(),6);
      assert.equal(await page.locator('.oc-report-values').count(),6);
      assert.equal(await page.locator('meta[name=robots]').getAttribute('content'),'noindex,nofollow,noarchive');
      assert.equal(await page.locator('input[type=file]').count(),0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      const ref=await page.locator('#oc-reference').textContent();
      const draft=await page.locator('.oc-email').first().getAttribute('href');
      assert(draft.startsWith('mailto:info@ramenspecialist.com?'));
      assert(decodeURIComponent(draft).includes(ref));
      assert.equal(await page.locator('#oc-form-status').isVisible(),false);
      let before=requests;
      // Anchor leads to an accessible, separately visible proposal form.
      await page.locator('a[href="#voorstel"]').first().click();
      assert(page.url().endsWith('#voorstel'));
      await page.locator('button[type=submit]').click();
      assert.equal(requests,before,'empty form must not submit');
      await page.locator('[name=name]').fill('Test '+lang);
      await page.locator('[name=postcode]').fill('2000');
      await page.locator('[name=email]').fill('test@example.invalid');
      await page.locator('[name=wish]').fill('Test project only');
      // Opening the draft is an explicit user click, no automatic POST.
      const clickedMail=await page.locator('.oc-email').last().evaluate(a=>{
        a.addEventListener('click',e=>e.preventDefault(),{once:true});
        a.click(); return a.href;
      });
      assert(decodeURIComponent(clickedMail).includes('test@example.invalid'));
      assert(decodeURIComponent(clickedMail).includes(ref));
      assert.equal(requests,before);
      replies=['failed','unconfirmed','success'];
      const button=page.locator('button[type=submit]');
      // Keyboard submission, with failed server, then partial/malformed acknowledgement.
      await button.focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(()=>document.querySelector('#oc-form-status').dataset.state==='error');
      assert(await page.locator('#oc-form-status').isVisible());
      assert.equal(await button.isEnabled(),true);
      await button.click();
      await page.waitForFunction(()=>document.querySelector('#oc-form-status').dataset.state==='loading');
      await page.waitForFunction(()=>document.querySelector('#oc-form-status').dataset.state==='error');
      // Retrying keeps idempotency key and does not create duplicates while in flight.
      await button.click();
      await page.waitForFunction(()=>document.querySelector('#oc-form-status').dataset.state==='loading');
      await page.locator('#oc-proposal').evaluate(form=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
      await page.waitForFunction(()=>document.querySelector('#oc-form-status').dataset.state==='success');
      assert.equal(await button.isEnabled(),false);
      assert.equal(requests-before,3);
      assert(received.slice(-3).every(x=>x.request_id===ref&&x.language===lang&&x.kind==='proposal'&&x.email==='test@example.invalid'&&x.postcode==='2000'));
      assert.deepEqual(Object.keys(received.at(-1)).sort(),['request_id','kind','language','name','postcode','email','wish'].sort());
      const storage=await page.evaluate(()=>[...Object.values(localStorage),...Object.values(sessionStorage)]);
      assert(storage.every(x=>!String(x).includes('test@example.invalid')&&!String(x).includes('Test project')));
      await page.reload();
      assert.equal(await page.locator('#oc-reference').textContent(),ref,'retry/reload must preserve request reference');
      assert.equal(await page.locator('#oc-form-status').isVisible(),false,'reload cannot falsely claim receipt');
      assert(!pageErrors.length,pageErrors.join('\n'));
      await ctx.close();
      console.log(lang,w+'px','PASS: 6 report categories, noindex, no uploads, mail draft/ref, validation, failed/malformed/confirmed replies, keyboard/retries, PII storage check');
    }
  }finally{await browser.close()}
})().then(()=>server.close(),e=>{console.error(e);server.close();process.exitCode=1;});
