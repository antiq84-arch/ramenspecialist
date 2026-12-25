import {validatePrice,trustedPrice,validateCallback,validateContact,validateMetric} from '../../server/contract.mjs';
const PRICE_URL='https://ramen-n8n.duckdns.org/webhook/pricing-calculator';
const response=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
const fail=(status)=>response({ok:false,error:status===400?'invalid_request':'unavailable'},status);
async function read(req){
 if(!(req.headers.get('Content-Type')||'').toLowerCase().startsWith('application/json'))throw Error('invalid_request');
 const n=Number(req.headers.get('content-length')); if(n>20000)throw Error('invalid_request');
 const reader=req.body.getReader(), chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>20000){await reader.cancel();throw Error('invalid_request')}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(total);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.byteLength}
 return JSON.parse(new TextDecoder().decode(bytes));
}
async function post(url,body,token){
 const u=new URL(url);
 // Only the company's existing n8n instance. Secrets are bound exclusively server-side.
 if(u.protocol!=='https:'||u.host!=='ramen-n8n.duckdns.org'||!u.pathname.startsWith('/webhook/')||u.username||u.password||u.search||u.hash)throw Error('unavailable');
 const r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json',...(token?{Authorization:'Bearer '+token}:{})},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(18000),body:JSON.stringify(body)});
 if(!r.ok)throw Error('unavailable');return r.json();
}
export async function onRequest({request,env,params}){
 if(request.method!=='POST')return fail(405);
 // CSRF / cross-site restrictions. Does not replace bot protection; activate rate limits before release.
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail(403);
 const route=Array.isArray(params.path)?params.path.join('/'):params.path;
 let data;try {
   const input=await read(request);
   if(route==='price')data=validatePrice(input);
   else if(route==='callback')data=validateCallback(input);
   else if(route==='contact')data=validateContact(input);
   else if(route==='metric')data=validateMetric(input);
   else return fail(404);
 }catch{return fail(400)}
 try{
  if(route==='price')return response(trustedPrice(await post(PRICE_URL,data),data));
  if(route==='metric'){
   if(!env.RS_METRIC_URL||!env.RS_INTAKE_TOKEN)return fail(503);
   const ack=await post(env.RS_METRIC_URL,data,env.RS_INTAKE_TOKEN);
   if(ack?.ok!==true)return fail(503);return response({ok:true});
  }
  if(!env.RS_INTAKE_URL||!env.RS_INTAKE_TOKEN)return fail(503);
  // Acknowledgement is meaningful only after the backend has validated the trusted
  // calculation (callback), and committed its unique receipt/outbox (both).
  const ack=await post(env.RS_INTAKE_URL,{...data,source:'ramenspecialist',route},env.RS_INTAKE_TOKEN);
  if(ack?.ok!==true||ack.request_id!==data.request_id||ack.received!==true)return fail(503);
  return response(route==='callback'?{ok:true,request_id:data.request_id,callback_received:true}:{ok:true,request_id:data.request_id,received:true});
 }catch{return fail(503)}
}
