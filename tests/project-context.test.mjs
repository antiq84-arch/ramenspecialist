import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateCallback,validateContact,validateMetric,validatePrice,describeProjectContext} from '../server/contract.mjs';
import {mondayItem} from '../n8n/intake-mapping.mjs';
const R=globalThis.RSProject,M=globalThis.SPModel;
const answers={items:['windows'],house:['halfopen'],works:['windows'],insulation:['partial'],goals:['none'],material:['pvc'],budget:['balance'],safety:['none'],extras:['none'],finishing:['none']};
const refs={budget:{id:'calc1',session:'s1'},optimal:{id:'calc2',session:'s1'}};
const draft={...M.fresh(),products:{tilt_turn:3},glazing:'triple',postcode:'2070',phone:'test',email:'test@example.invalid'};
const context={version:1,advice:R.advice(answers),estimate:R.estimate(draft,refs)};
const contact={request_id:'contact1',language:'nl',kind:'contact',name:'Test',postcode:'2000',email:'qa@example.invalid',project_context:context};
const callback={schema_version:'sp-callback-1',event:'callback_requested',request_id:'callback1',calculation_id:'calc1',comparison_calculation_id:'calc2',session_id:'s1',language:'nl',channel:'direct',contact:{phone:'+12025550146'},requested_at:'2026-12-27T00:00:00Z',project_context:context};
test('localized complete advice and exact allowlisted price snapshot, no contact or postcode',()=>{
 assert.deepEqual(R.validate(context),context);
 assert(!JSON.stringify(context).includes('2070'));
 assert(!JSON.stringify(context).includes('example.invalid'));
 assert.equal(R.advice({items:['windows']}),null);
 assert.throws(()=>R.validate({...context,email:'test@example.invalid'}));
 assert.throws(()=>R.validate({...context,estimate:{...context.estimate,price:200}}));
 assert.throws(()=>R.validate({...context,advice:{answers:{...answers,unknown:['test']}}}));
 for(const lang of ['nl','fr','en']){const rows=describeProjectContext(context,lang);assert(rows.length>14);assert(rows.some(([,v])=>v.includes('76 mm')));assert(rows.some(([,v])=>v.includes('calc1')&&v.includes('calc2')));}
 let memory=new Map();globalThis.sessionStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
 R.setAdvice(answers);R.setEstimate(draft,refs);assert.deepEqual(R.read(),context);
});
test('both estimates use unchanged parameters and require distinct results',()=>{
 const [a,b]=M.comparisonPayloads(draft,'nl','s1',['r1','r2']);validatePrice(a);validatePrice(b);
 assert.equal(a.options.profile,'budget');assert.equal(b.options.profile,'optimal');
 assert.deepEqual({...a,request_id:b.request_id,options:{...a.options,profile:'optimal'}},b);
 const response={ok:true,price_low_incl_vat:100,price_high_incl_vat:120,vat_rate:.06,currency:'EUR',placement_included:true};
 assert.equal(M.comparisonResults([{...response,calculation_id:'calc1'},{...response,calculation_id:'calc2',price_high_incl_vat:150}],'renovation_6').high,150);
 assert.throws(()=>M.comparisonResults([{...response,calculation_id:'calc1'},{...response,calculation_id:'calc1'}],'renovation_6'));
 assert.throws(()=>validatePrice({...a,project_context:context}));
 assert.throws(()=>validateMetric({tool:'snelleprijs',event:'start',language:'nl',channel:'direct',project_context:context}));
});
test('explicit lead context, verified pair of server refs and no partner consent',()=>{
 assert.deepEqual(validateContact(contact).project_context,context);
 assert.deepEqual(validateCallback(callback).project_context,context);
 assert.throws(()=>validateCallback({...callback,comparison_calculation_id:'wrong'}));
 const now=new Date('2026-12-27T00:00:00Z'),calc={ok:true,calculation_id:'calc1',session_id:'s1',expires_at:'2027-01-02T00:00:00Z'};
 const cb={...callback,route:'callback',source:'ramenspecialist'};
 assert.throws(()=>mondayItem(cb,calc,now));
 const item=mondayItem(cb,calc,now,{...calc,calculation_id:'calc2'});
 assert.equal(item.columns.boolean_mm9183pp.checked,'false');
 assert(item.columns.long_text_mm91rbsq.text.includes('76 mm'));
 assert(item.columns.long_text_mm91rbsq.text.includes('calc2'));
});
