'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
global.window={};
require('../public/quiz-words.js');
require('../public/quiz-rules.js');
const q=window.adviceQuestions,copy=window.adviceCopy,d=window.adviceDetails,r=global.adviceRules;
const base={items:['windows'],house:['halfopen'],works:['windows'],insulation:['partial'],goals:['none'],material:['pvc'],budget:['balance'],safety:['none'],extras:['none'],finishing:['none']};
for(const [n,change,expect] of [
 ['budget',{budget:['cheap']},70],['standard',{},76],['full',{works:['full'],budget:['cheap']},82],['new',{works:['newbuild']},82],['well insulated',{insulation:['good']},82],['ALU',{material:['aluminium'],insulation:['good']},null],['wood',{material:['wood']},null],['door only',{items:['doors']},null],['sliding only',{items:['sliding']},null],['unknown material',{material:['unknown']},76],
]){
 const a=r.normalize(q,{...base,...change}),out=r.recommend(a);
 assert.equal(out.profile,expect,n);
 if(n==='full'||n==='new'||n==='door only')assert.ok(!r.active(q,a).some(x=>x.id==='insulation'),n);
 for(const k of [...out.options,...out.checks,...out.reasons])assert.ok(d[k],k);
}
// Profile and glazing are independent; insulation, noise and project type are assessed separately.
let budgetCold=r.normalize(q,{...base,budget:['cheap'],goals:['cold','energy'],ventilation:['none']});
assert.equal(r.recommend(budgetCold).profile,70);
assert.equal(r.recommend(budgetCold).glazing,'triple');
assert(r.recommend(budgetCold).checks.includes('ventNone'));
assert(r.recommend(budgetCold).options.includes('seals70'));
assert(!r.active(q,base).some(x=>x.id==='ventilation'));
for(const high of [{works:['newbuild']},{works:['full']},{insulation:['good']}]) {
 const a=r.normalize(q,{...base,...high,ventilation:['mechanical']});
 assert.equal(r.recommend(a).profile,82);
 assert(r.recommend(a).checks.includes('ventMechanical'));
 assert(r.recommend(a).options.includes('sealsCompare'));
}
const combined=r.normalize(q,{...base,items:['windows','doors','sliding'],doorPriority:['secure'],slidingPriority:['threshold']});
assert.deepEqual(r.recommend(combined).doorAdvice,['doorBase','doorSecure']);
assert.deepEqual(r.recommend(combined).slidingAdvice,['slideBase','slideThreshold']);
assert(!r.active(q,base).some(x=>['doorPriority','slidingPriority'].includes(x.id)));
assert(!('doorPriority' in r.normalize(q,{...combined,items:['windows']})));
for(const k of [...r.recommend(combined).doorAdvice,...r.recommend(combined).slidingAdvice])assert(d[k]);
let a=r.normalize(q,{...base,house:['rijwoning'],goals:['noise','heat','condensation','security'],noiseSource:['street'],noiseRooms:['bedroom'],sun:['sunny'],shade:['none'],moisture:['inside'],ventilation:['grilles'],safety:['low','height'],extras:['mesh','roller','screen'],finishing:['inside','outside','reveals']});
let out=r.recommend(a);
assert.equal(r.active(q,a).length,16);
for(const k of ['acoustic','solar','mesh','innerSill','outerSill','reveals','roller','screen','security'])assert.ok(out.options.includes(k),k);
for(const k of ['fallProtection','safetyGlass','ventGrilles','streetAndRear','bedroom'])assert.ok(out.checks.includes(k),k);
const changed=r.normalize(q,{...a,goals:['none']});
assert.ok(!changed.noiseSource&&!changed.ventilation&&!changed.shade);
assert.deepEqual(changed.extras,a.extras);
assert.ok(!r.recommend(changed).options.includes('solar')&&!r.recommend(changed).options.includes('acoustic'));
const between=r.normalize(q,{...base,goals:['condensation'],moisture:['between'],ventilation:['none']});
assert.ok(!between.ventilation);
assert.ok(r.recommend(between).checks.includes('moistureBetween'));
assert.deepEqual(r.choose(['mesh','roller'],'none',q.find(x=>x.id==='extras')),['none']);
assert.deepEqual(r.choose(['unknown'],'mesh',q.find(x=>x.id==='extras')),['mesh']);
for(const x of q){assert.equal(x.title.split('|').length,3);for(const [v,label,img] of x.options){assert.equal(label.split('|').length,3,x.id+v);if(img)assert.ok(fs.existsSync(path.join(__dirname,'../public',img)));}if(x.help)assert.equal(x.help.split('|').length,3)}
for(const [k,v] of Object.entries(d))assert.equal(v.split('|').length,3,k);
for(const [k,v] of Object.entries(copy))for(const field of ['label','why']) assert.equal(v[field].split('|').length,3,k+field);
for(const lg of ['nl','fr','en']){const html=fs.readFileSync(path.join(__dirname,'../public',lg,'advies/index.html'),'utf8');assert.ok(html.includes('advice.css'));for(const page of ['prijs','contact','check','configurator'])assert.ok(fs.existsSync(path.join(__dirname,'../public',lg,page,'index.html')))}
console.log('PASS: 70/76/82; separate alu, wood, doors/sliding; adaptive branches; safety; extras; editing; translations and links.');
