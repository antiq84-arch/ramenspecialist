import {test} from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/[[path]].js';
const p={schema_version:'snelleprijs-1.2',request_id:'price1',session_id:'session1',language:'nl',project:{building_type:'house',postcode:'2000',municipality:'',vat_choice:'standard_21',floor:0,lift:false},products:[{type:'fixed',quantity:1}],options:{profile:'budget',glazing:'double',colour:'white',shutter:'none',shutter_quantity:0,mosquito_screen:false,mosquito_screen_quantity:0,ventilation:false,ventilation_type:'none',ventilation_quantity:0},manual_review:false};
const call={schema_version:'sp-callback-1',event:'callback_requested',request_id:'callback1',calculation_id:'calc1',session_id:'session1',language:'nl',channel:'direct',contact:{phone:'+32470000000'},requested_at:'2026-12-25T00:00:00Z'};
const contact={request_id:'contact1',language:'fr',kind:'proposal',name:'Test',postcode:'2000',email:'qa@example.invalid',wish:'Test'};
const origin='https://test.ramenspecialist.example', env={RS_INTAKE_URL:'https://ramen-n8n.duckdns.org/webhook/test-intake',RS_METRIC_URL:'https://ramen-n8n.duckdns.org/webhook/test-metrics',RS_INTAKE_TOKEN:'test-only-not-real'};
const api=(route,data,e=env,o=origin)=>onRequest({request:new Request(origin+'/api/'+route,{method:'POST',headers:{'Content-Type':'application/json','Origin':o},body:JSON.stringify(data)}),env:e,params:{path:[route]}});
test('estimate request excludes contacts, accepts only trusted pricing, forwards no private response',async()=>{
 globalThis.fetch=async(_,r)=>{assert.deepEqual(JSON.parse(r.body),p);return Response.json({ok:true,calculation_id:'calc1',session_id:'session1',currency:'EUR',vat_rate:0.21,price_low_incl_vat:100,price_high_incl_vat:200,placement_included:true,_internal:{secret:true}})};
 let r=await api('price',p);assert.equal(r.status,200);assert.equal((await r.json())._internal,undefined);
 assert.equal((await api('price',{...p,contact:{phone:'123'}})).status,400);
 globalThis.fetch=async()=>Response.json({ok:true,calculation_id:'calc1',session_id:'wrong',currency:'EUR',vat_rate:0.21,price_low_incl_vat:100,price_high_incl_vat:200,placement_included:true});
 assert.equal((await api('price',p)).status,503);
});
test('no partial leads, bind callback/contact to real idempotent backend acknowledgement',async()=>{
 globalThis.fetch=async(_,r)=>{const a=JSON.parse(r.body);assert.equal(r.headers.Authorization,'Bearer test-only-not-real');return Response.json({ok:true,request_id:a.request_id,received:true})};
 let r=await api('callback',call);assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,request_id:'callback1',callback_received:true});
 r=await api('contact',contact);assert.equal(r.status,200);assert.equal((await r.json()).received,true);
 assert.equal((await api('callback',call,{})).status,503);
 assert.equal((await api('contact',contact,env,'https://other.invalid')).status,403);
 assert.equal((await api('callback',{...call,contact:{...call.contact,email:'not-needed@example.invalid'}})).status,400);
 globalThis.fetch=async()=>Response.json({ok:true,request_id:'mismatch',received:true});
 assert.equal((await api('contact',contact)).status,503);
});
test('metrics allow only anonymous funnel fields and cannot spoof manager acceptance',async()=>{
 globalThis.fetch=async(_,r)=>{assert.deepEqual(Object.keys(JSON.parse(r.body)).sort(),['channel','event','language','step','tool']);return Response.json({ok:true})};
 const m={tool:'snelleprijs',event:'step',step:2,language:'en',channel:'direct'};
 assert.equal((await api('metric',m)).status,200);
 assert.equal((await api('metric',{...m,postcode:'2000'})).status,400);
 assert.equal((await api('metric',{...m,event:'lead_accepted',step:undefined})).status,400);
});
import {mondayItem,acceptedMetric} from '../n8n/intake-mapping.mjs';
test('CRM mapping sends only confirmed requests, no partner/marketing consent or fake email for callback',()=>{
 const calc={ok:true,session_id:'session1',calculation_id:'calc1',expires_at:'2027-01-02T00:00:00Z'};
 const now=new Date('2026-12-26T00:00:00Z');
 const m=mondayItem({...call,source:'ramenspecialist',route:'callback'},calc,now);
 assert.equal(m.board_id,5107699907);assert.equal(m.columns.email_mm91apdw,undefined);assert.equal(m.columns.boolean_mm9183pp.checked,'false');
 assert.equal(m.columns.text_mm9118s3,'callback1');assert.equal(m.columns.color_mm917s33.label,'New');
 assert.throws(()=>mondayItem({...call,source:'ramenspecialist',route:'callback'},{...calc,session_id:'wrong'},now));
 const q=mondayItem({...contact,source:'ramenspecialist',route:'contact'},null,now);
 assert.deepEqual(q.columns.dropdown_mm91dqdr.labels,['OfferteCheck']);
 assert.throws(()=>acceptedMetric({...call,route:'callback',verifiedByStaff:false}));
 assert.deepEqual(acceptedMetric({...call,route:'callback',verifiedByStaff:true}),{tool:'snelleprijs',event:'lead_accepted',channel:'direct',language:'nl'});
});
