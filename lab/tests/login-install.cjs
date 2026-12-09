const {chromium}=require('@playwright/test');
const path=require('node:path'),os=require('node:os');
const {installBaseURL,installProfile}=require('./ha-session.cjs');
(async()=>{
 const name=process.argv[2]||'owner';
 if(!['owner','member'].includes(name))throw Error('Use owner or member');
 const context=await chromium.launchPersistentContext(path.join(os.tmpdir(),installProfile(name)),{channel:'chrome',headless:false,viewport:null,args:['--window-size=1280,720']});
 const page=await context.newPage();await page.goto(installBaseURL+'/');
 console.log('ACCESSO MANUALE: profilo '+name+'. Nessuna credenziale viene richiesta in chat.');
 await page.waitForFunction(()=>!!document.querySelector('home-assistant')?.hass?.user,null,{timeout:0});
 const user=await page.evaluate(()=>{const u=document.querySelector('home-assistant').hass.user;return{name:u.name,is_admin:u.is_admin};});
 console.log('LOGIN_OK',JSON.stringify(user));
 if(name==='owner'){console.log('Creare anche il secondo utente non amministratore, poi chiudere questa finestra.');await context.waitForEvent('close',{timeout:0});}
 else await context.close();
})().catch(e=>{console.error(e.message);process.exitCode=1;});
