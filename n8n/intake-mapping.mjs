// Verified against board 5107699907 (Leads), 26 Dec 2026.
// Pure mapping for trusted server-side automation. No external API or credentials.
import {validateCallback,validateContact,describeProjectContext} from '../server/contract.mjs';
export const BOARD_ID=5107699907, GROUP_ID='topics';
const c={language:'dropdown_mm91e9pb',postal:'text_mm91e2t5',email:'email_mm91apdw',phone:'phone_mm91nszr',status:'color_mm917s33',request:'text_mm9118s3',session:'text_mm91qrse',source:'dropdown_mm91dqdr',notes:'long_text_mm91rbsq',partners:'boolean_mm9183pp',marketing:'boolean_mm91vqgm',last:'date_mm91aefd',calculation:'text_mm91hjqx'};
const phoneVal=raw=>{let v=raw.replace(/[\s().\/-]/g,'').replace(/^00/,'+');if(/^0[1-9]/.test(v))v='+32'+v.slice(1);return {phone:v,countryShortName:v.startsWith('+32')?'BE':undefined}};
export function mondayItem(body,calc=null,now=new Date(),comparisonCalc=null){
 const {route,source,...x}=body;
 if(source!=='ramenspecialist')throw Error('wrong_source');
 const callback=route==='callback';
 if(callback){
   validateCallback(x);
   if(!calc||calc.ok!==true||calc.calculation_id!==x.calculation_id||calc.session_id!==x.session_id||!(Date.parse(calc.expires_at)>now.valueOf()))throw Error('calculation_unavailable');
   if(x.comparison_calculation_id&&(!comparisonCalc||comparisonCalc.ok!==true||comparisonCalc.calculation_id!==x.comparison_calculation_id||comparisonCalc.session_id!==x.session_id||!(Date.parse(comparisonCalc.expires_at)>now.valueOf())))throw Error('comparison_unavailable');
 }else if(route==='contact')validateContact(x);else throw Error('route');
 const kind=callback?'Snelle Prijs':x.kind==='proposal'?'OfferteCheck':'Contact';
 const columns={
  [c.language]:{labels:[x.language.toUpperCase()]},
  [c.status]:{label:'New'},[c.request]:x.request_id,
  [c.notes]:{text:['RamenSpecialist.com — '+kind,callback?'Terugbelverzoek; berekening '+x.calculation_id+(x.comparison_calculation_id?' / '+x.comparison_calculation_id:''):'Projectwensen: '+(x.wish||'Niet vermeld'),callback?'Kanaal: '+x.channel:'',!callback&&x.kind==='proposal'?'Documenten komen apart via e-mail met referentie '+x.request_id:'',x.project_context?'Projectgegevens van de klant (te bevestigen, geen bindende specificatie):\n'+describeProjectContext(x.project_context,'nl').map(([k,v])=>k+': '+v).join('\n'):''].filter(Boolean).join('\n')},
  [c.partners]:{checked:'false'},[c.marketing]:{checked:'false'},[c.last]:{date:now.toISOString().slice(0,10)},
  ...(kind!=='Contact'?{[c.source]:{labels:[kind]}}:{}),
  ...(callback?{[c.session]:x.session_id,[c.calculation]:x.calculation_id,[c.phone]:phoneVal(x.contact.phone)}
      :{[c.postal]:x.postcode,[c.email]:{email:x.email,text:x.email},...(x.phone?{[c.phone]:phoneVal(x.phone)}:{})})
 };
 return {board_id:BOARD_ID,group_id:GROUP_ID,item_name:callback?'Terugbelverzoek – '+x.request_id.slice(0,8):x.name,request_id:x.request_id,columns};
}
// Trusted staff acceptance is a one-time event on request status New -> handled.
// Do not forward CRM item ID or request ID to anonymous analytics.
export function acceptedMetric(record){
 if(record?.verifiedByStaff!==true||record?.route!=='callback'||!record?.language||!record?.channel||!record?.request_id)throw Error('unverified');
 return {tool:'snelleprijs',event:'lead_accepted',language:record.language,channel:record.channel};
}
