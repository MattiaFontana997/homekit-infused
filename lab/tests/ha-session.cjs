const {chromium,expect}=require('@playwright/test');
const path=require('node:path'),os=require('node:os');
const {monitorContext}=require('./browser-diagnostics.cjs');
const {assertInstalledPackage}=require('./package-state.cjs');
const installBaseURL=process.env.HKI_FRESH_INSTALL==='1'?'http://localhost:8126':'http://localhost:8125';
const installProfile=role=>(process.env.HKI_FRESH_INSTALL==='1'?'hki-install-fresh-':'hki-install-r36-')+role;
async function session({role='owner',headed=false,baseURL=installBaseURL,info}={}){
 if(!['http://localhost:8124','http://localhost:8125','http://localhost:8126'].includes(baseURL))throw Error('Local test instances only');
 if(baseURL!=='http://localhost:8124')assertInstalledPackage(path.resolve(__dirname,'..',baseURL.endsWith(':8126')?'isolated-fresh':'isolated-r36'));
 const profile=role==='main'?'hki-playwright-auth-r36':(baseURL.endsWith(':8126')?'hki-install-fresh-':'hki-install-r36-')+role;
 const context=await chromium.launchPersistentContext(path.join(os.tmpdir(),profile),{channel:'chrome',headless:!headed,locale:'it-IT',timezoneId:'Europe/Rome',viewport:headed?null:{width:1280,height:720},args:headed?['--window-size=1280,720']:[]});
 context.setDefaultTimeout(15000);context.setDefaultNavigationTimeout(30000);
 try{
  for(const restored of context.pages())await restored.goto('about:blank');
  monitorContext(context,{info,label:role});
  const page=await context.newPage();await page.goto(baseURL+'/');
  await expect.poll(()=>page.evaluate(()=>!!document.querySelector('home-assistant')?.hass?.user),{timeout:30000}).toBeTruthy();
  return{context,page};
 }catch(e){await context.close();throw e;}
}
const ws=(page,message)=>page.evaluate(m=>document.querySelector('home-assistant').hass.callWS(m).catch(e=>{throw Error(JSON.stringify(e));}),message);
module.exports={session,ws,installBaseURL,installProfile};
