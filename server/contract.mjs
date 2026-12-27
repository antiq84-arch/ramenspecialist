import '../public/quiz-words.js';
import '../public/quiz-rules.js';
import '../public/prijs-assets/model.js';
import '../public/prijs-assets/words.js';
import '../public/project-context.js';
const projectContext=globalThis.RSProject;
const contextFrom=x=>x.project_context===undefined?{}:{project_context:projectContext.validate(x.project_context)};
export const describeProjectContext=(context,lang='nl')=>projectContext.describe(context,lang);
const langs=['nl','fr','en'];
const channels=['paid_search','paid_social','social','organic_search','email','referral','direct','other'];
const types=['fixed','tilt_turn','two_sash','three_sash','panoramic_fixed','sliding','door','garage'];
const id=v=>typeof v==='string'&&/^[A-Za-z0-9._-]{1,128}$/.test(v);
const keys=(obj,arr)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>arr.includes(k));
const one=(v,a)=>a.includes(v);
const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const bool=v=>typeof v==='boolean';
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const email=v=>text(v,254)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const phone=v=>typeof v==='string'&&v.length<=32&&/^(?:0[1-9]\d{7,8}|(?:\+|00)[1-9]\d{7,14})$/.test(v.trim().replace(/[\s().\/-]/g,''));
const postal=v=>typeof v==='string'&&/^[1-9]\d{3}$/.test(v);
const exact=(obj,arr)=>keys(obj,arr)&&arr.every(k=>Object.hasOwn(obj,k));
const assert=v=>{if(!v)throw new Error('invalid_request')};
const optionalText=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
export function validatePrice(x){
 assert(exact(x,['schema_version','request_id','session_id','language','project','products','options','manual_review'])&&x.schema_version==='snelleprijs-1.2'&&id(x.request_id)&&id(x.session_id)&&one(x.language,langs)&&bool(x.manual_review));
 const p=x.project,o=x.options;
 assert(exact(p,['building_type','postcode','municipality','vat_choice','floor','lift'])&&one(p.building_type,['house','apartment'])&&postal(p.postcode)&&p.municipality===''&&one(p.vat_choice,['renovation_6','standard_21'])&&int(p.floor,0,3)&&bool(p.lift));
 assert(Array.isArray(x.products)&&x.products.length>0&&x.products.length<=types.length&&x.products.every(a=>exact(a,['type','quantity'])&&one(a.type,types)&&int(a.quantity,1,100))&&new Set(x.products.map(a=>a.type)).size===x.products.length);
 const qty=type=>x.products.find(a=>a.type===type)?.quantity||0, sum=x.products.reduce((n,a)=>n+a.quantity,0), win=sum-qty('door')-qty('garage');
 assert(exact(o,['profile','glazing','colour','shutter','shutter_quantity','mosquito_screen','mosquito_screen_quantity','ventilation','ventilation_type','ventilation_quantity'])&&one(o.profile,['budget','optimal'])&&one(o.glazing,['double','triple'])&&one(o.colour,['white','outside','both'])&&one(o.shutter,['none','surface','built_in'])&&one(o.ventilation_type,['none','glass','profile'])&&bool(o.mosquito_screen)&&bool(o.ventilation));
 assert(int(o.shutter_quantity,0,win+qty('door'))&&int(o.mosquito_screen_quantity,0,win-qty('fixed')-qty('panoramic_fixed'))&&int(o.ventilation_quantity,0,win));
 assert((o.shutter==='none')===(o.shutter_quantity===0)&&o.mosquito_screen===(o.mosquito_screen_quantity>0)&&o.ventilation===(o.ventilation_quantity>0)&&o.ventilation===(o.ventilation_type!=='none'));
 return x;
}
export function trustedPrice(x,req){
 const lo=Number(x?.price_low_incl_vat),hi=Number(x?.price_high_incl_vat),vat=req.project.vat_choice==='standard_21'?0.21:0.06;
 assert(x?.ok===true&&id(x.calculation_id)&&x.session_id===req.session_id&&x.currency==='EUR'&&Number(x.vat_rate)===vat&&x.placement_included===true&&Number.isFinite(lo)&&lo>0&&Number.isFinite(hi)&&hi>=lo);
 return {ok:true,calculation_id:x.calculation_id,session_id:req.session_id,currency:'EUR',vat_rate:vat,price_low_incl_vat:lo,price_high_incl_vat:hi,placement_included:true,manual_review:x.manual_review===true};
}
export function validateCallback(x){
 assert(keys(x,['schema_version','event','request_id','calculation_id','session_id','language','channel','contact','requested_at','project_context','comparison_calculation_id'])&&x.schema_version==='sp-callback-1'&&x.event==='callback_requested'&&id(x.request_id)&&id(x.calculation_id)&&id(x.session_id)&&one(x.language,langs)&&one(x.channel,channels)&&exact(x.contact,['phone'])&&phone(x.contact.phone)&&typeof x.requested_at==='string'&&Number.isFinite(Date.parse(x.requested_at)));
 assert(x.comparison_calculation_id===undefined||(id(x.comparison_calculation_id)&&x.comparison_calculation_id!==x.calculation_id));
 const context=contextFrom(x),refs=context.project_context?.estimate?.references;
 if(refs)assert(refs.budget.id===x.calculation_id&&refs.optimal.id===x.comparison_calculation_id&&refs.budget.session===x.session_id);
 return {...x, ...context, contact:{phone:x.contact.phone.trim().replace(/[\s().\/-]/g,'').replace(/^00/,'+')}};
}
export function validateContact(x){
 assert(keys(x,['request_id','kind','language','name','postcode','email','phone','wish','project_context'])&&id(x.request_id)&&one(x.kind,['proposal','contact'])&&one(x.language,langs)&&text(x.name,60)&&postal(x.postcode)&&email(x.email)&&(!x.phone||phone(x.phone))&&(x.wish===undefined||optionalText(x.wish,2000)));
 return {request_id:x.request_id,kind:x.kind,language:x.language,name:x.name.trim(),postcode:x.postcode,email:x.email.trim(),phone:x.phone?x.phone.trim():'',wish:x.wish?.trim()||'',...contextFrom(x)};
}
export function validateMetric(x){
 assert(keys(x,['tool','event','channel','language','step'])&&x.tool==='snelleprijs'&&one(x.event,['start','step','result_view','callback_click','callback_success'])&&one(x.language,langs)&&one(x.channel,channels)&&(x.event==='step'?int(x.step,1,4):x.step===undefined));
 return x;
}
