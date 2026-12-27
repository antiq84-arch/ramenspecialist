'use strict';
// All API responses in this test are intercepted/local fixtures. No production requests.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const fsSync=require('node:fs');
const vm=require('node:vm');
let chromium;try{chromium=require('playwright').chromium}catch{}
const chromiumPath=process.env.CHROMIUM_PATH||[chromium?.executablePath(),'/usr/lib/chromium/chromium'].find(p=>p&&fsSync.existsSync(p));
const publicDir=path.resolve(__dirname,'../public');
const modelModule={exports:{}};
new Function('module','exports',fsSync.readFileSync(path.join(publicDir,'prijs-assets/model.js'),'utf8'))(modelModule,modelModule.exports);
const M=modelModule.exports;
const channels=['paid_search','paid_social','social','organic_search','email','referral','direct','other'];
const states={
  nl:{heading:'Welke ramen en deuren hebt u nodig?',retry:'Probeer opnieuw',received:'We hebben uw terugbelverzoek ontvangen.',error:'De richtprijs is tijdelijk niet beschikbaar.'},
  fr:{heading:'Quels châssis et quelles portes vous faut-il ?',retry:'Réessayer',received:'Nous avons reçu votre demande de rappel.',error:'Le prix indicatif est temporairement indisponible.'},
  en:{heading:'Which windows and doors do you need?',retry:'Try again',received:'We have received your callback request.',error:'Your estimate is temporarily unavailable.'}
};

test('price payload is parameter-only; option limits and trusted result parsing',()=>{
  const draft=M.normalise({...M.fresh(),postcode:'2070',products:{fixed:1,tilt_turn:1},screen:true,screenQty:2,ventilation:'glass',ventilationQty:2,shutter:'surface',shutterQty:3});
  assert.deepEqual([draft.screenQty,draft.ventilationQty,draft.shutterQty],[1,2,2]);
  const body=M.payload(draft,'nl','session','request');
  assert.equal(body.schema_version,'snelleprijs-1.2');
  assert.deepEqual(body.products,[{type:'fixed',quantity:1},{type:'tilt_turn',quantity:1}]);
  assert(!/lead|contact|phone|email|utm|referrer|page_url/.test(JSON.stringify(body)));
  assert(!/postcode|phone|email|session|2070/.test(JSON.stringify(M.draft({...draft,phone:'private',email:'private'}))));
  assert.deepEqual(M.readPrice({ok:true,calculation_id:'test',price_low_incl_vat:1500,price_high_incl_vat:1750,currency:'EUR',vat_rate:.06,placement_included:true},'renovation_6'),{low:1500,high:1750,id:'test',review:false});
  assert.throws(()=>M.readPrice({ok:true,calculation_id:'test',price_low_incl_vat:1800,price_high_incl_vat:1750},'renovation_6'));
});

test('comparison range is the real envelope, even when estimates overlap, coincide or reverse',()=>{
  const price=(id,low,high)=>({ok:true,calculation_id:id,currency:'EUR',vat_rate:.06,placement_included:true,
    price_low_incl_vat:low,price_high_incl_vat:high});
  const compare=(a,b)=>M.comparisonResults([price('b',...a),price('o',...b)],'renovation_6');
  for(const [a,b,low,high,relation] of [
    [[4200,4400],[4700,5100],4200,5100,'separate'],
    [[4200,4800],[4500,5100],4200,5100,'overlap'],
    [[4200,4800],[4200,4800],4200,4800,'same'],
    [[4700,5100],[4200,4400],4200,5100,'reverse'],
    [[4200,4200],[4200,4200],4200,4200,'same'],
    [[4200.25,4201.25],[4200.5,4201.99],4200.25,4201.99,'overlap']
  ]){
    const r=compare(a,b);assert.deepEqual([r.low,r.high,r.relation],[low,high,relation]);
    assert.deepEqual([r.budget.low,r.budget.high,r.optimal.low,r.optimal.high],[...a,...b]);
  }
  assert.throws(()=>compare([4200,4400],[4600,4500]));
  assert.throws(()=>M.comparisonResults([price('b',4200,4400)],'renovation_6'));
  assert.throws(()=>M.comparisonResults([price('b',4200,4400),price('b',4600,5100)],'renovation_6'));
  assert.throws(()=>M.comparisonResults([price('b',4200,4400),{...price('o',4600,5100),vat_rate:.21}],'renovation_6'));
});
test('both estimates use identical inputs except profile and request ID',()=>{
  const draft=M.normalise({...M.fresh(),postcode:'2070',products:{tilt_turn:3},glazing:'triple',colour:'both',shutter:'surface',shutterQty:2,screen:true,screenQty:3,ventilation:'glass',ventilationQty:1});
  const [a,b]=M.comparisonPayloads(draft,'nl','session',['a','b']);
  assert.equal(a.options.profile,'budget');assert.equal(b.options.profile,'optimal');
  assert.equal(a.request_id,'a');assert.equal(b.request_id,'b');
  assert.deepEqual({...a,request_id:'x',options:{...a.options,profile:'x'}},{...b,request_id:'x',options:{...b.options,profile:'x'}});
});

test('production transport only sends same-origin allowlisted data and strips metric extras',async()=>{
  const requests=[];
  const window={};
  vm.runInNewContext(await fs.readFile(path.join(publicDir,'prijs-assets/transport.js'),'utf8'),{window,fetch:async(url,params)=>{requests.push({url,params});return {ok:true,json:async()=>({ok:true})}}});
  const transport=window.SPTransport;
  await transport.price(M.payload({...M.fresh(),products:{fixed:1},postcode:'2070'},'nl','s','r'));
  await transport.metric({tool:'snelleprijs',event:'step',channel:'direct',language:'nl',step:2,phone:'private',email:'private',postcode:'2070',page_url:'private'});
  await transport.metric({tool:'snelleprijs',event:'lead_accepted',channel:'direct',language:'nl'});
  await transport.metric({tool:'snelleprijs',event:'step',channel:'direct',language:'nl',step:99});
  await transport.callback({schema_version:'sp-callback-1',event:'callback_requested',request_id:'r1',session_id:'s1',calculation_id:'calc1',language:'nl',contact:{phone:'+1 202 555 0146'},channel:'direct',requested_at:'2026-12-26T00:00:00Z'});
  assert.deepEqual(requests.map(x=>x.url),['/api/price','/api/metric','/api/callback']);
  assert.deepEqual(JSON.parse(requests[1].params.body),{tool:'snelleprijs',event:'step',channel:'direct',language:'nl',step:2});
  assert(requests.every(x=>x.params.credentials==='omit'&&x.params.referrerPolicy==='no-referrer'&&x.params.redirect==='error'));
  assert.equal(transport.available('nl'),true);
  assert.equal(transport.privacy('fr'),'/fr/privacy/');
  assert.equal(transport.available('unknown'),false);
});
test('all pages have localized pre-JS metadata and no test fixture markup',async()=>{
  for(const lang of ['nl','fr','en']){
    const doc=await fs.readFile(path.join(publicDir,lang,'prijs/index.html'),'utf8');
    assert.match(doc,new RegExp('<html lang="'+(lang==='en'?'en':lang+'-BE')+'"'));
    assert(doc.includes(states[lang].heading));
    for(const src of ['model.js','words.js','transport.js','app.js'])assert(doc.includes('/prijs-assets/'+src));
    assert(!/tester|no contacts|samplePrice|preview:\s*true|exampleNote|failPrice/.test(doc));
  }
  const app=await fs.readFile(path.join(publicDir,'prijs-assets/app.js'),'utf8');
  assert(!/demo\?|previewAction|sampleInfo|exampleNote|RS_LEAD_ENDPOINT|lead_progress/.test(app));
});
test('localized calculator, mobile & desktop, error/retry, keyboard, callback duplicate prevention and privacy',{skip:!chromium||!chromiumPath?'Chromium executable unavailable; use local Sites browser QA':false},async()=>{
  const hits=[];
  let failPrice=true, failCallback=true, accepted=false;
  const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      if(req.method==='POST'){
        const chunks=[];
        for await(const c of req)chunks.push(c);
        const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        hits.push({path:url.pathname,body,referer:req.headers.referer,cookie:req.headers.cookie});
        if(url.pathname==='/api/price'){
          if(failPrice){failPrice=false;res.writeHead(503).end();return}
          return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({ok:true,calculation_id:'qa-calculation-id-'+body.options.profile,currency:'EUR',vat_rate:body.project.vat_choice==='standard_21'?.21:.06,price_low_incl_vat:1500,price_high_incl_vat:body.options.profile==='optimal'?1950:1750,placement_included:true,manual_review:false}));
        }
        if(url.pathname==='/api/callback'){
          // Simulate a lost response after saving; second request is idempotent.
          accepted=true;
          if(failCallback){failCallback=false;res.writeHead(503).end();return}
          return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({ok:true,callback_received:true,request_id:body.request_id}));
        }
        if(url.pathname==='/api/metric')return res.writeHead(204).end();
        return res.writeHead(404).end();
      }
      const file=path.join(publicDir,decodeURIComponent(url.pathname),url.pathname.endsWith('/')?'index.html':'');
      const data=await fs.readFile(file);
      res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'}).end(data);
    }catch{res.writeHead(404).end()}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser=await chromium.launch({executablePath:chromiumPath,headless:true,args:['--no-sandbox']});
    const origin='http://127.0.0.1:'+server.address().port;
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
    await page.goto(origin+'/nl/prijs/?utm_source=google&utm_medium=cpc&private=DO-NOT-SEND');
    assert(await page.locator('h1').textContent()===states.nl.heading);
    assert.equal(await page.locator('html').getAttribute('lang'),'nl-BE');
    assert.equal(await page.locator('input[type=email],input[type=tel]').count(),0);
    // Keyboard activation on selected card.
    await page.locator('[data-product=fixed] button').focus();
    await page.keyboard.press('Enter');
    assert(await page.locator('[data-product=fixed] output').textContent()==='1');
    await page.locator('[data-action=next]').click();
    assert.equal(await page.locator('#phone').count(),0);
    assert.equal(await page.locator('[name=profile]').count(),0);
    await page.locator('#glazing_triple').check();
    await page.locator('[data-action=next]').click();
    await page.locator('[data-action=next]').click();
    assert.equal(await page.locator('#postcode').getAttribute('aria-invalid'),'true');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'postcode');
    await page.locator('#postcode').fill('2070');
    await page.locator('[data-action=next]').click();
    await page.locator('[data-action=retry]').waitFor();
    assert(await page.locator('h1').textContent()===states.nl.error);
    assert.equal(await page.locator('.range,#phone').count(),0);
    await page.locator('[data-action=retry]').click();
    await page.locator('.range').waitFor();
    assert.match(await page.locator('.range').textContent(),/1.?500/);
    assert.equal(await page.locator('#phone').count(),0);
    assert(!hits.some(x=>x.path==='/api/callback'));
    assert.equal(hits.filter(x=>x.path==='/api/price').length,4);
    assert.equal(await page.locator('.price-variant').count(),2);
    assert.match(await page.locator('.range-caption').textContent(),/laagste tot de hoogste/);
    assert.match(await page.locator('.comparison-note').textContent(),/overlappen/);
    assert.match(await page.locator('.profile-note').textContent(),/82 mm/);
    assert.match(await page.locator('.range').textContent(),/1.?950/);
    assert.equal(hits.filter(x=>x.path==='/api/price')[0].body.project.postcode,'2070');
    assert.equal(hits.filter(x=>x.path==='/api/price')[0].body.options.glazing,'triple');
    await page.locator('[data-action=open]').click();
    await page.locator('#phone').fill('0123');
    await page.locator('#callback-form button[type=submit]').click();
    assert.equal(await page.locator('#phone').getAttribute('aria-invalid'),'true');
    assert.equal(hits.filter(x=>x.path==='/api/callback').length,0);
    await page.locator('#phone').fill('+1 202 555 0146');
    await page.locator('#callback-form button[type=submit]').click();
    await page.locator('#callError').filter({hasText:'We konden de ontvangst niet bevestigen'}).waitFor();
    assert(accepted);
    assert.equal(hits.filter(x=>x.path==='/api/callback').length,1);
    // Cancel and reopen after a lost response; same idempotency key.
    await page.locator('[data-action=cancel]').click();
    await page.locator('[data-action=open]').click();
    await page.locator('#phone').fill('+1 202 555 0146');
    await page.locator('#callback-form button[type=submit]').click();
    await page.locator('.received').waitFor();
    assert.match(await page.locator('.received').textContent(),/We hebben uw terugbelverzoek ontvangen/);
    const calls=hits.filter(x=>x.path==='/api/callback');
    assert.equal(calls.length,2);
    assert.deepEqual(calls[0].body,calls[1].body);
    assert.deepEqual(Object.keys(calls[0].body.contact),['phone']);
    assert.equal(await page.locator('#phone').count(),0);
    assert(!JSON.stringify(await page.evaluate(()=>history.state)).includes('555'));
    // Switch language while retaining result; navigation paths remain consistent.
    await page.locator('[data-lang=fr]').click();
    assert.equal(await page.locator('html').getAttribute('lang'),'fr-BE');
    assert.match(page.url(),/\/fr\/prijs\//);
    assert.equal(await page.locator('.rsnav a').first().getAttribute('href'),'/fr/');
    assert.equal(await page.locator('.range').count(),1);
    assert.match(await page.locator('.comparison-note').textContent(),/recoupent/);
    assert.match(await page.locator('.profile-note').textContent(),/82 mm/);
    await page.locator('[data-lang=en]').click();
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert.match(await page.locator('.comparison-note').textContent(),/overlap/);
    assert.match(await page.locator('.profile-note').textContent(),/82 mm/);
    assert.equal(await page.locator('.rsnav a').nth(1).getAttribute('href'),'/en/advies/');
    await page.waitForTimeout(100);
    // Width at mobile and desktop. No demo controls or fake price fixtures.
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    const metrics=hits.filter(x=>x.path==='/api/metric').map(x=>x.body);
    for(const ev of ['start','step','result_view','callback_click','callback_success'])assert(metrics.some(x=>x.event===ev),ev);
    for(const m of metrics){
      assert.deepEqual(Object.keys(m).sort(),(m.event==='step'?['tool','event','channel','language','step']:['tool','event','channel','language']).sort());
      assert(channels.includes(m.channel));
      assert(m.channel==='paid_search');
    }
    assert.equal(metrics.filter(x=>x.event==='callback_success').length,1);
    assert(!metrics.some(x=>x.event==='lead_accepted'));
    assert(!/DO-NOT-SEND|2070|555|qa-calculation-id|\+1/.test(JSON.stringify(metrics)));
    assert(hits.every(x=>!x.referer&&!x.cookie));
    assert.deepEqual(errors,[]);
    await context.close();
    for(const lang of ['nl','fr','en']){
      const desktop=await browser.newPage({viewport:{width:1440,height:1000}});
      await desktop.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
      await desktop.goto(origin+'/'+lang+'/prijs/');
      assert.equal(await desktop.locator('h1').textContent(),states[lang].heading);
      assert.equal(await desktop.locator('html').getAttribute('lang'),lang==='en'?'en':lang+'-BE');
      assert(await desktop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      assert.equal(await desktop.locator('#tester,.testbar,.range,#phone').count(),0);
      assert.equal(await desktop.locator('.product').count(),8);
      await desktop.close();
    }
  }finally{
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
  }
});
