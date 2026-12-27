(function(root,factory){const rules=factory();if(typeof module==='object'&&module.exports)module.exports=rules;else root.adviceRules=rules})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const one=(a,id)=>a[id]?.[0],has=(a,id,v)=>!!a[id]?.includes(v);
const glazed=a=>has(a,'items','windows')||has(a,'items','sliding');
const wants=(a,v)=>has(a,'goals',v);
const highlyInsulated=a=>['full','newbuild'].includes(one(a,'works'))||one(a,'insulation')==='good';
const conditions={
 insulation:a=>has(a,'items','windows')&&!['full','newbuild'].includes(one(a,'works')),
 noiseSource:a=>glazed(a)&&wants(a,'noise'),
 noiseRooms:a=>glazed(a)&&wants(a,'noise'),
 sun:a=>glazed(a)&&wants(a,'heat'),
 shade:a=>glazed(a)&&wants(a,'heat'),
 moisture:a=>glazed(a)&&wants(a,'condensation'),
 ventilation:a=>glazed(a)&&(highlyInsulated(a)||wants(a,'cold')||wants(a,'energy')||(wants(a,'condensation')&&['inside','unknown'].includes(one(a,'moisture')))),
 doorPriority:a=>has(a,'items','doors'),
 slidingPriority:a=>has(a,'items','sliding'),
 extras:a=>glazed(a),
};
const active=(questions,a)=>questions.filter(q=>!conditions[q.id]||conditions[q.id](a));
function choose(current,value,q){
 if(!q.multi)return [value];
 if(current.includes(value))return current.filter(v=>v!==value);
 const exclusive=q.exclusive||['none','unknown'];
 if(exclusive.includes(value))return [value];
 return [...current.filter(v=>!exclusive.includes(v)),value];
}
function normalize(questions,raw){
 const a={};
 for(const q of questions){
  const values=Array.isArray(raw?.[q.id])?raw[q.id]:[];
  let v=[...new Set(values.filter(x=>q.options.some(o=>o[0]===x)))];
  if(!q.multi)v=v.slice(0,1);
  else if(v.some(x=>(q.exclusive||['none','unknown']).includes(x)))v=v.filter(x=>!(q.exclusive||['none','unknown']).includes(x)).length?v.filter(x=>!(q.exclusive||['none','unknown']).includes(x)):v.slice(0,1);
  if(v.length)a[q.id]=v;
 }
 const valid=new Set(active(questions,a).map(q=>q.id));for(const key of Object.keys(a))if(!valid.has(key))delete a[key];
 return a;
}
function recommend(a){
 const get=k=>one(a,k),is=(k,v)=>has(a,k,v);
 const windows=is('items','windows'),doors=is('items','doors'),sliding=is('items','sliding');
 const material=get('material')||'unknown',high=highlyInsulated(a);
 const profile=!windows||['aluminium','wood'].includes(material)?null:high?82:get('budget')==='cheap'?70:76;
 const glazing=profile?(profile===70&&!wants(a,'cold')&&!wants(a,'energy')?'double':'triple'):null;
 const reasons=[],options=[],checks=[],doorAdvice=[],slidingAdvice=[];
 const add=(arr,...keys)=>keys.forEach(k=>{if(k&&!arr.includes(k))arr.push(k)});
 add(reasons,profile===82?(get('works')==='newbuild'?'newbuild':get('works')==='full'?'full':'wellInsulated'):profile===70?'budget':profile===76?'balance':null);
 if(wants(a,'cold'))add(reasons,'coldReason');
 if(wants(a,'energy'))add(reasons,'energyReason');
 if(wants(a,'noise'))add(reasons,'noiseReason');
 if(get('house')==='apartment')add(checks,'apartment');
 if(get('house')==='rijwoning'&&wants(a,'noise'))add(checks,'streetAndRear');
 if(['halfopen','open'].includes(get('house'))&&(wants(a,'noise')||wants(a,'heat')))add(checks,'exposedFacades');
 if(windows&&(doors||sliding))add(checks,'otherSystems');
 if(get('budget')==='custom'&&material==='unknown')add(checks,'designMaterials');
 if(glazing)add(options,glazing==='double'?'doubleGlass':'tripleGlass');
 if(profile)add(options,profile===70?'seals70':'sealsCompare');
 if(!profile&&glazed(a))add(checks,'glassToConfirm');
 if(wants(a,'cold'))add(checks,'airtight');
 if(wants(a,'energy'))add(checks,'wholeWindow');
 if(wants(a,'noise')){
  if(glazed(a)){
   add(options,'acoustic');
   add(checks,get('noiseSource')==='street'?'noiseStreet':get('noiseSource')==='neighbours'?'noiseSides':get('noiseSource')==='both'?'noiseVarious':'noiseSurvey');
   if(is('noiseRooms','bedroom'))add(checks,'bedroom');
   if(is('noiseRooms','living'))add(checks,'living');
   if(is('noiseRooms','all'))add(checks,'noiseAll');
  }else add(checks,'doorSeals');
 }
 if(wants(a,'heat')&&glazed(a)){
  add(options,'solar');
  add(checks,get('sun')==='sunny'?'sunnyFacade':get('sun')==='several'?'sunSeveral':'sunSurvey');
  add(checks,get('shade')==='exterior'?'keepShade':get('shade')==='interior'?'externalBetter':get('shade')==='none'?'externalShade':'shadeSurvey');
 }else if(wants(a,'heat'))add(checks,'doorSun');
 if(wants(a,'condensation')){
  if(!glazed(a))add(checks,'moistureSurvey');
  else if(get('moisture')==='between')add(checks,'moistureBetween');
  else if(get('moisture')==='outside')add(checks,'moistureOutside');
  else{
   add(checks,'moistureInside');

  }
 }
 if(conditions.ventilation(a))add(checks,{'grilles':'ventGrilles','mechanical':'ventMechanical','none':'ventNone','unknown':'ventUnknown'}[get('ventilation')]);
 if(doors){add(doorAdvice,'doorBase',({secure:'doorSecure',light:'doorLight',design:'doorDesign',unknown:'doorSurvey'})[get('doorPriority')]);}
 if(sliding){add(slidingAdvice,'slideBase',({ease:'slideEase',view:'slideView',threshold:'slideThreshold',unknown:'slideSurvey'})[get('slidingPriority')]);}
 if(wants(a,'security')||is('safety','accessible'))add(options,'security');
 if(is('safety','low'))add(checks,'safetyGlass');
 if(is('safety','height'))add(checks,'fallProtection');
 if(is('safety','unknown'))add(checks,'safetySurvey');
 if(wants(a,'look'))add(checks,'appearance');
 if(is('extras','mesh'))add(options,'mesh');
 if(is('extras','roller'))add(options,'roller');
 if(is('extras','screen'))add(options,'screen');
 if(is('extras','unknown'))add(checks,'extrasReview');
 if(is('finishing','inside'))add(options,'innerSill');
 if(is('finishing','outside'))add(options,'outerSill');
 if(is('finishing','reveals'))add(options,'reveals');
 if(is('finishing','keep'))add(checks,'keepFinish');
 if(is('finishing','unknown'))add(checks,'finishReview');
 const alternative=profile===70?76:profile===76&&get('budget')!=='comfort'&&get('budget')!=='custom'?70:profile===82&&['cheap','balance','unknown'].includes(get('budget'))?76:null;
 return {profile,glazing,material:material==='unknown'?'pvc':material,provisional:material==='unknown',windows,doors,sliding,reasons,options,checks,alternative,doorAdvice,slidingAdvice};
}
return {active,choose,normalize,recommend};
});
