/* Test the deployed script with a small DOM/transport harness, without external services. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto').webcrypto;
const script=fs.readFileSync(require('node:path').join(__dirname,'../public/offertecheck.js'),'utf8');
function harness(lang,saved) {
 const db=new Map(saved?[[ 'rs-offertecheck-request-v1',saved]]:[]), requests=[],responses=[];
 let valid=true; let handler;
 const mk=(name)=>({value:'',readOnly:false,closest:()=>({querySelector:()=>({textContent:name+' *'})}),setCustomValidity(){},reportValidity(){}});
 const elements={name:mk('Name'),postcode:mk('Postcode'),email:mk('Email'),phone:mk('Phone'),wish:mk('Wish')};
 const status={hidden:true,focus(){this.focused=true},dataset:{},textContent:''};
 const button={disabled:false,textContent:'Submit'};
 const form={elements,dataset:{mailSubject:'OfferteCheck — reference',mailBody:'Attach your quotes.\nReference:',mailDetails:'Details:',mailSignoff:'\n\nKind regards',loading:'loading',success:'confirmed',error:'unconfirmed'},hidden:true,
  querySelector:()=>button,addEventListener:(event,fn)=>{if(event==='submit')handler=fn},reportValidity:()=>valid,setAttribute(){},removeAttribute(){}};
 const links=[{href:'',addEventListener(type,fn){this.click=fn}},{href:'',addEventListener(type,fn){this.click=fn}}],ref={textContent:''},refBox={hidden:true};
 const document={documentElement:{lang},querySelector:sel=>({'#oc-proposal':form,'#oc-form-status':status,'#oc-reference':ref,'.oc-reference':refBox}[sel]),querySelectorAll:()=>links};
 const fetch=async (url,options)=>{
   assert.equal(url,'/api/contact'); assert.equal(options.method,'POST');
   assert.equal(options.redirect,'error');
   const body=JSON.parse(options.body);requests.push(body);
   const response=responses.shift()||'success';
   if(response==='reject')throw Error('offline');
   if(response==='partial')return {ok:true,json:async()=>({ok:true,request_id:body.request_id})};
   if(response==='mismatch')return {ok:true,json:async()=>({ok:true,request_id:'different',received:true})};
   if(response==='503')return {ok:false};
   if(response==='hold')return await new Promise(resolve=>{form.release=()=>resolve({ok:true,json:async()=>({ok:true,request_id:body.request_id,received:true})})});
   return {ok:true,json:async()=>({ok:true,request_id:body.request_id,received:true})};
 };
 const context={window:{fetch},crypto,sessionStorage:{getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)},AbortController,setTimeout,clearTimeout,document,fetch};
 vm.runInNewContext(script,context,{filename:'offertecheck.js'});
 return {form,button,status,links,ref,db,requests,responses,elements,submit:()=>handler({preventDefault(){}}),setValid:v=>valid=v};
}
(async()=>{
 for(const lang of ['nl','fr','en']){
  const html=fs.readFileSync(path.join(__dirname,'../public',lang,'check/index.html'),'utf8');
  assert.equal((html.match(/class="oc-topic"/g)||[]).length,6);
  assert.equal((html.match(/class="oc-report-row"/g)||[]).length,6);
  assert(html.includes('noindex,nofollow,noarchive'));
  assert(html.includes('id="oc-proposal"')&&html.includes('href="#voorstel"'));
  assert(!html.includes('type="file"'));
  const h=harness(lang); const id=h.ref.textContent;
  assert.match(id,/^[a-f0-9-]{36}$/);
  assert(!h.form.hidden);
  assert(h.status.hidden);
  assert(h.links[0].href.startsWith('mailto:info@ramenspecialist.com?'));
  assert(decodeURIComponent(h.links[0].href).includes(id));
  h.setValid(false);await h.submit();assert(!h.requests.length);
  h.setValid(true);
  h.elements.name.value='Test Person';
  h.elements.postcode.value='2000';
  h.elements.email.value='test@example.invalid';
  h.elements.wish.value='Fake request';
  h.links[1].click(); assert(decodeURIComponent(h.links[1].href).includes('test@example.invalid'));
  assert(!h.requests.length);
  assert([...h.db.values()].every(s=>!s.includes('test@example.invalid')&&!s.includes('Test Person')));
  for(const mode of ['reject','partial','mismatch','503']){
   h.responses.push(mode); await h.submit();
   assert.equal(h.status.dataset.state,'error');assert.equal(h.button.disabled,false);
   assert.equal(h.status.focused,true);
  }
  h.responses.push('hold');const pending=h.submit();
  assert.equal(h.status.dataset.state,'loading');
  assert.equal(h.button.disabled,true);
  await h.submit(); // repeat while busy
  assert.equal(h.requests.length,5);
  h.form.release();await pending;
  assert.equal(h.status.dataset.state,'success');
  assert.equal(h.button.disabled,true);
  await h.submit();assert.equal(h.requests.length,5);
  assert(h.requests.every(r=>r.request_id===id&&r.kind==='proposal'&&r.language===lang&&r.email==='test@example.invalid'));
  assert.deepEqual(Object.keys(h.requests[4]).sort(),['request_id','kind','language','name','postcode','email','wish'].sort());
  const reload=harness(lang,id);
  assert.equal(reload.ref.textContent,id);
  assert.equal(reload.status.hidden,true);
  console.log(lang,'PASS: empty validation, mail reference, strict confirmation/failure/retry, no contact before submit, no stored PII, same reference after reload, duplicate-submit guard');
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
