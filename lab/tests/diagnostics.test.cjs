const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {monitorContext,redact}=require('./browser-diagnostics.cjs');
function fixture(){
 const page=new EventEmitter();page.isClosed=()=>false;
 const frame={};page.mainFrame=()=>frame;
 for(const name of ['goto','reload','goBack','goForward','close'])page[name]=async()=>{};
 const context=new EventEmitter();context.pages=()=>[page];context.close=async()=>{};
 return{page,context,diagnostics:monitorContext(context,{assertOnClose:false})};
}
test('Any page error or console error fails, including native HA and external chunks',()=>{
 for(const kind of ['pageerror','console']){
  const {page,diagnostics}=fixture();
  page.emit(kind,kind==='pageerror'?new Error('native chunk failed'):{type:()=> 'error',text:()=> 'external card failed'});
  assert.throws(()=>diagnostics.assertClean(),/Unexpected browser/);
 }
});
test('Every unexpected HTTP error fails, including auth errors and missing assets',()=>{
 for(const status of [401,403,404,429,500,503]){
  const {page,diagnostics}=fixture();
  page.emit('response',{status:()=>status,request:()=>({url:()=> 'http://localhost:8125/asset?token=secret',method:()=> 'GET'})});
  assert.throws(()=>diagnostics.assertClean(),/Unexpected browser/);
  assert.equal(diagnostics.snapshot().httpErrors[0].path,'/asset');
 }
});
test('Unexplained request aborts fail; cancellations belonging to explicit navigation are recorded',async()=>{
 const {page,diagnostics}=fixture();
 const request={url:()=> 'http://localhost/image',resourceType:()=> 'image',failure:()=>({errorText:'net::ERR_ABORTED'})};
 page.emit('request',request);await page.goto('http://localhost/next');page.emit('requestfailed',request);
 diagnostics.assertClean();assert.equal(diagnostics.snapshot().expectedCancellations.length,1);
 page.emit('requestfailed',{...request});assert.throws(()=>diagnostics.assertClean(),/Unexpected browser/);
});
test('Closing a monitored context enforces the gate automatically',async()=>{
 const {context,page}=fixture();
 // A separate context enables the default assert-on-close behavior.
 const c=new EventEmitter();c.pages=()=>[page];c.close=async()=>{};
 const d=monitorContext(c);page.emit('pageerror',new Error('unhandled'));
 await assert.rejects(c.close(),/Unexpected browser/);assert.equal(d.snapshot().errors.length,1);
 await context.close();
});
test('Old-document requests started during navigation may abort; new-document failures still fail',async()=>{
 const page=new EventEmitter(),frame={};page.isClosed=()=>false;page.mainFrame=()=>frame;
 const request=()=>({url:()=> 'http://localhost/chunk.js',resourceType:()=> 'script',isNavigationRequest:()=>false,failure:()=>({errorText:'net::ERR_ABORTED'})});
 let next;
 page.goto=async()=>{const old=request();page.emit('request',old);page.emit('requestfailed',old);page.emit('framenavigated',frame);next=request();page.emit('request',next);};
 for(const name of ['reload','goBack','goForward','close'])page[name]=async()=>{};
 const context=new EventEmitter();context.pages=()=>[page];context.close=async()=>{};
 const d=monitorContext(context,{assertOnClose:false});await page.goto('http://localhost/next');d.assertClean();
 page.emit('requestfailed',next);assert.throws(()=>d.assertClean(),/Unexpected browser/);
 assert.equal(d.snapshot().expectedCancellations.length,1);
});
test('Diagnostic text redacts URL query strings, bearer credentials and JWTs',()=>{
 assert.equal(redact('GET http://localhost/a?token=secret#secret Bearer hidden'),'GET http://localhost/a Bearer [REDACTED]');
});
test('Real Chromium: thrown JavaScript, console errors and HTTP 503 are all rejected',async()=>{
 const http=require('node:http'),{chromium}=require('@playwright/test');
 const server=http.createServer((req,res)=>{if(req.url==='/bad'){res.writeHead(503);res.end('fixture');}else{res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><title>Diagnostic gate fixture</title>');}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({channel:'chrome',headless:true}),context=await browser.newContext();
 const d=monitorContext(context,{assertOnClose:false});
 try{
  const page=await context.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(async()=>{console.error('deliberate console fixture');setTimeout(()=>{throw Error('deliberate JS fixture');},0);await fetch('/bad');});
  await require('@playwright/test').expect.poll(()=>d.snapshot().errors.some(e=>e.startsWith('pageerror:'))).toBeTruthy();
  assert(d.snapshot().errors.some(e=>e.includes('deliberate console fixture')));assert(d.snapshot().httpErrors.some(e=>e.status===503));
  assert.throws(()=>d.assertClean(),/Unexpected browser/);
 }finally{await context.close();await browser.close();await new Promise(resolve=>server.close(resolve));}
});
