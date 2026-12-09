const assert=require('node:assert/strict');
const redact=value=>String(value).replace(/https?:\/\/[^\s"'<>]+/g,url=>{try{const u=new URL(url);return u.origin+u.pathname;}catch{return '[URL]';}}).replace(/Bearer\s+\S+/gi,'Bearer [REDACTED]').replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g,'[REDACTED JWT]');
function monitorContext(context,{info,label='browser',assertOnClose=true}={}){
 if(context.diagnostics)return context.diagnostics;
 const errors=[],failedRequests=[],httpErrors=[],expectedCancellations=[];
 const active=new Map(),navigationCancelled=new WeakSet(),tracked=new WeakSet(),navigating=new Set();
 let disposing=false,closed=false;
 const pathname=request=>{try{return new URL(request.url()).pathname;}catch{return '[non-http]';}};
 const waitForScripts=async page=>{
  const end=Date.now()+15000;
  while(!page.isClosed()&&[...active].some(([r,p])=>p===page&&r.resourceType()==='script')){
   if(Date.now()>end)throw Error('Script requests did not settle before navigation/cleanup');
   await new Promise(resolve=>setTimeout(resolve,25));
  }
 };
 const track=page=>{
  if(tracked.has(page))return;tracked.add(page);
  page.on('pageerror',e=>errors.push('pageerror: '+redact(e.stack||e.message)));
  page.on('console',m=>{if(m.type()==='error')errors.push('console: '+redact(m.text()));});
  page.on('request',r=>{active.set(r,page);if(navigating.has(page)&&!r.isNavigationRequest?.())navigationCancelled.add(r);});
  page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigating.delete(page);});
  page.on('requestfinished',r=>active.delete(r));
  page.on('requestfailed',r=>{
   const error=r.failure()?.errorText||'Unknown network error';
   if(error==='net::ERR_ABORTED'&&(disposing||page.isClosed()||navigationCancelled.has(r)))expectedCancellations.push({path:pathname(r),reason:disposing||page.isClosed()?'cleanup':'explicit navigation'});
   else failedRequests.push({path:pathname(r),error:redact(error)});
   active.delete(r);
  });
  page.on('response',r=>{if(r.status()>=400)httpErrors.push({path:pathname(r.request()),method:r.request().method(),status:r.status()});});
  for(const name of ['goto','reload','goBack','goForward']){
   const original=page[name].bind(page);
   page[name]=async(...args)=>{
    await waitForScripts(page);for(const [r,p]of active)if(p===page)navigationCancelled.add(r);
    // Requests can begin in the old document between sending goto/reload and
    // the browser committing the new document. Only that bounded window counts.
    navigating.add(page);try{return await original(...args);}finally{navigating.delete(page);}
   };
  }
  const close=page.close.bind(page);
  page.close=async(...args)=>{await waitForScripts(page);for(const [r,p]of active)if(p===page)navigationCancelled.add(r);return close(...args);};
 };
 const diagnostics={
  snapshot:()=>({label,errors:[...errors],failedRequests:[...failedRequests],httpErrors:[...httpErrors],expectedCancellations:[...expectedCancellations]}),
  assertClean(){assert.deepEqual({errors,failedRequests,httpErrors},{errors:[],failedRequests:[],httpErrors:[]},'Unexpected browser JavaScript, console, HTTP or network errors');},
  waitForScripts,
 };
 context.diagnostics=diagnostics;context.on('page',track);for(const page of context.pages())track(page);
 const close=context.close.bind(context);
 context.close=async(...args)=>{
  if(closed)return;closed=true;let settlingError;
  try{for(const page of context.pages())await waitForScripts(page);}catch(e){settlingError=e;errors.push('cleanup: '+redact(e.message));}
  disposing=true;
  try{await close(...args);}catch(e){errors.push('context close: '+redact(e.message));throw e;}finally{
   if(info)await info.attach('browser-diagnostics',{body:JSON.stringify(diagnostics.snapshot(),null,2),contentType:'application/json'});
  }
  if(settlingError)throw settlingError;
  if(assertOnClose)diagnostics.assertClean();
 };
 return diagnostics;
}
module.exports={monitorContext,redact};
