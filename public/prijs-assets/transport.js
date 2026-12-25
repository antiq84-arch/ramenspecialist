/* Explicit, same-origin production routes. No price fixture, lead-progress
   handler, external tracking script, or marketing request. */
(() => {
  'use strict';
  const post=async(path,body,signal,keepalive=false)=>{
    const response=await fetch(path,{method:'POST',
      headers:{'Content-Type':'application/json'},credentials:'omit',
      cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      body:JSON.stringify(body),signal,keepalive});
    if(!response.ok)throw Error('service');
    if(keepalive)return;
    return response.json();
  };
  const privacy={nl:'/nl/privacy/',fr:'/fr/privacy/',en:'/en/privacy/'};
  const events=new Set(['start','step','result_view','callback_click','callback_success']);
  const channels=new Set(['paid_search','paid_social','social','organic_search','email','referral','direct','other']);
  window.SPTransport=Object.freeze({
    price:(body,signal)=>post('/api/price',body,signal),
    available:lang=>Object.hasOwn(privacy,lang),
    privacy:lang=>privacy[lang],
    callback:(body,signal)=>post('/api/callback',body,signal),
    metric(detail){
      // A second whitelist at the transport boundary: only aggregate funnel
      // dimensions, never send a draft, contact, ID, URL or the raw referrer.
      if(detail?.tool!=='snelleprijs'||!events.has(detail.event)||
         !channels.has(detail.channel)||!Object.hasOwn(privacy,detail.language))return Promise.resolve();
      const body={tool:'snelleprijs',event:detail.event,channel:detail.channel,language:detail.language};
      if(detail.event==='step'){
        if(![1,2,3,4].includes(detail.step))return Promise.resolve();
        body.step=detail.step;
      }
      return post('/api/metric',body,undefined,true).catch(()=>{});
    }
  });
})();
