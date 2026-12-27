/* Business inputs and public result validation only. Pricing stays on the server. */
(function (root) {
  'use strict';
  const products = [
    ['fixed','100 × 150','fixed'], ['tilt_turn','100 × 150','tilt-turn'],
    ['two_sash','170 × 145','double'], ['three_sash','230 × 130','triple'],
    ['panoramic_fixed','140 × 215','panoramic'], ['sliding','320 × 210','sliding'],
    ['door','100 × 215','door'], ['garage','250 × 212','garage']
  ];
  const choices = {
    profile:['budget','optimal'], glazing:['double','triple'], colour:['white','outside','both'],
    shutter:['none','surface','built_in'], ventilation:['none','glass','profile'],
    building:['house','apartment'], vat:['renovation_6','standard_21']
  };
  const quantityKeys = ['shutter','screen','ventilation'];
  function fresh() {
    return {products:{},profile:'budget',glazing:'double',colour:'white',shutter:'none',
      shutterQty:0,screen:false,screenQty:0,ventilation:'none',ventilationQty:0,
      building:'house',vat:'renovation_6',floor:0,lift:false,difficult_access:false,extra_work:false,postcode:''};
  }
  function count(s) {return products.reduce((n,[id])=>n+(s.products[id]||0),0)}
  function limits(s) {
    const windows = count(s)-(s.products.garage||0)-(s.products.door||0);
    return {shutter:windows+(s.products.door||0),screen:windows-(s.products.fixed||0)-(s.products.panoramic_fixed||0),ventilation:windows};
  }
  function enabled(s,k) {return k==='screen'?s.screen:s[k]!=='none'}
  function normalise(s) {
    const max=limits(s);
    for(const k of quantityKeys){
      if(!max[k]) s[k]=k==='screen'?false:'none';
      s[k+'Qty']=enabled(s,k)?Math.max(1,Math.min(max[k],s[k+'Qty']||1)):0;
    }
    return s;
  }
  function draft(s) {
    // Whitelist the non-contact fields saved for Back and refresh. Never persist location.
    const d=fresh();
    for(const [id] of products) {
      const n=s?.products?.[id];
      if(Number.isSafeInteger(n)&&n>0) d.products[id]=n;
    }
    for(const [key,allowed] of Object.entries(choices)) if(allowed.includes(s?.[key])) d[key]=s[key];
    for(const k of ['screen','difficult_access','extra_work','lift']) d[k]=s?.[k]===true;
    for(const k of quantityKeys) if(Number.isSafeInteger(s?.[k+'Qty'])) d[k+'Qty']=s[k+'Qty'];
    if([0,1,2,3].includes(s?.floor)) d.floor=s.floor;
    delete d.postcode;
    return normalise(d);
  }
  const postcodeOK = x => /^[1-9][0-9]{3}$/.test(x);
  function payload(s,lang,session,request) {
    if(!count(s)||!postcodeOK(s.postcode)) throw Error('project');
    const apartment=s.building==='apartment';
    return {schema_version:'snelleprijs-1.2',request_id:request,session_id:session,language:lang,
      project:{building_type:s.building,postcode:s.postcode,municipality:'',vat_choice:s.vat,
        floor:apartment?s.floor:0,lift:apartment?s.lift:false},
      products:products.filter(([id])=>s.products[id]>0).map(([type])=>({type,quantity:s.products[type]})),
      options:{profile:s.profile,glazing:s.glazing,colour:s.colour,shutter:s.shutter,shutter_quantity:s.shutterQty,
        mosquito_screen:s.screen,mosquito_screen_quantity:s.screenQty,ventilation:s.ventilation!=='none',
        ventilation_type:s.ventilation,ventilation_quantity:s.ventilationQty},
      manual_review:s.difficult_access||s.extra_work};
  }
  function comparisonPayloads(s,lang,session,ids){
    return ['budget','optimal'].map((profile,i)=>payload({...s,profile},lang,session,ids[i]));
  }
  function comparisonResults(data,vat){
    if(!Array.isArray(data)||data.length!==2)throw Error('invalid_price');
    const [budget,optimal]=data.map(x=>readPrice(x,vat));
    if(budget.id===optimal.id)throw Error('invalid_price');
    // The range covers both comparable estimates, not an assumed percentage spread.
    // Identical or reversed estimates are valid: profile class is not a price guarantee.
    const relation=budget.low===optimal.low&&budget.high===optimal.high?'same':
      optimal.low<=budget.low&&optimal.high<=budget.high?'reverse':
      budget.high>=optimal.low&&optimal.high>=budget.low?'overlap':'separate';
    return {budget,optimal,id:budget.id,low:Math.min(budget.low,optimal.low),high:Math.max(budget.high,optimal.high),
      relation,review:budget.review||optimal.review};
  }
  function readPrice(data,vat) {
    function amount(v) {
      return (typeof v==='number'||(typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v.trim())))&&
        Number.isFinite(Number(v))&&Number(v)>0?Number(v):NaN;
    }
    const low=amount(data?.price_low_incl_vat),high=amount(data?.price_high_incl_vat);
    const id=typeof data?.calculation_id==='string'?data.calculation_id.trim():'';
    if(data?.ok!==true||!id||!Number.isFinite(low)||!Number.isFinite(high)||high<low||
       (data.currency!==undefined&&data.currency!=='EUR')||
       (data.vat_rate!==undefined&&Number(data.vat_rate)!==(vat==='renovation_6'?0.06:0.21))||
       (data.placement_included!==undefined&&data.placement_included!==true)) throw Error('invalid_price');
    return {low,high,id,review:data.manual_review===true};
  }
  function validPhone(input) {
    const n=String(input||'').trim().replace(/[\s().\/-]/g,'');
    if(/^(?:\+32|0032)/.test(n)) return /^(?:\+32|0032)[1-9]\d{7,8}$/.test(n);
    return /^(?:0[1-9]\d{7,8}|(?:\+|00)[1-9]\d{7,14})$/.test(n);
  }
  function channel(search='',referrer=''){
    const p=new URLSearchParams(search);
    const source=(p.get('utm_source')||'').toLowerCase(), medium=(p.get('utm_medium')||'').toLowerCase();
    if(p.has('gclid')||p.has('msclkid'))return 'paid_search';
    if(['email','newsletter'].includes(medium))return 'email';
    const social=['facebook','instagram','meta','fb','ig','tiktok','linkedin'].includes(source);
    if(['paid_social','paidsocial','social_paid'].includes(medium))return 'paid_social';
    if(['cpc','ppc','paid','paid_search'].includes(medium))return social?'paid_social':'paid_search';
    if(social||medium==='social'||p.has('fbclid'))return 'social';
    if(medium==='organic')return 'organic_search';
    if(source||medium)return 'other';
    try{
      const host=new URL(referrer).hostname;
      if(/(^|\.)(google\.(com|be|fr|nl)|bing\.com|duckduckgo\.com)$/.test(host))return 'organic_search';
      if(/(^|\.)(instagram|facebook|linkedin|tiktok)\.com$/.test(host))return 'social';
      if(!/(^|\.)ramenspecialist\.com$/.test(host))return 'referral';
    }catch{}
    return 'direct';
  }
  const channels=['paid_search','paid_social','social','organic_search','email','referral','direct','other'];
  function metric(event,source,language,step) {
    if(!['start','step','result_view','callback_click','callback_success','lead_accepted'].includes(event)||
       !['nl','fr','en'].includes(language)||!channels.includes(source))throw Error('metric');
    const detail={tool:'snelleprijs',event,channel:source,language};
    if(event==='step'){
      if(![1,2,3,4].includes(step))throw Error('step');
      detail.step=step;
    }
    return Object.freeze(detail);
  }
  const api={products,choices,quantityKeys,fresh,count,limits,enabled,normalise,draft,postcodeOK,payload,readPrice,comparisonPayloads,comparisonResults,validPhone,channel,metric,channels};
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.SPModel=Object.freeze(api);
})(globalThis);
