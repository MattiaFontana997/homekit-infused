const {expect}=require('@playwright/test');
const {session}=require('./ha-session.cjs');
const AxeBuilder=require('@axe-core/playwright').default;
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const {context,page}=await session({role:'main',baseURL:'http://localhost:8124'});
 const audits=[],card=page.locator('hki-lab-card');
 let completed=false;
 const original=await page.evaluate(()=>document.querySelector('home-assistant').hass.selectedTheme);
 const theme=value=>page.evaluate(value=>document.querySelector('home-assistant').dispatchEvent(new CustomEvent('settheme',{detail:value,bubbles:true,composed:true})),value);
 try{
  for(const p of context.pages())await p.goto('about:blank');
  const response=await context.request.get('http://localhost:8124/local/hki-lab-card.js?hki-test='+Date.now());expect(response.ok()).toBe(true);
  const deployed=await response.text();
  await context.route('**/local/hki-lab-card.js*',r=>r.fulfill({status:200,contentType:'text/javascript',body:deployed,headers:{'cache-control':'no-store'}}));
  const client=await context.newCDPSession(page);await client.send('Network.clearBrowserCache');await client.send('Network.setCacheDisabled',{cacheDisabled:true});await client.send('Network.setBypassServiceWorker',{bypass:true});
  await page.goto('http://localhost:8124/hki-lab/home');await expect.poll(()=>card.evaluate(c=>c._layoutLoaded)).toBeTruthy();
  const source=fs.readFileSync(path.join(__dirname,'../seed/www/hki-lab-card.js'),'utf8');
  const C=new Function('HTMLElement','customElements',source+'\nreturn HkiLabCard;')(class {},{get:()=>undefined,define:()=>{}});
  const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
  expect(hash(deployed),'Byte del modulo servito da HA').toBe(hash(source));
  if(hash(await card.evaluate(c=>c.constructor.toString()))!==hash(C.toString())){await page.reload();await expect.poll(()=>card.evaluate(c=>c._layoutLoaded)).toBeTruthy();}
  expect(hash(await card.evaluate(c=>c.constructor.toString())),'Classe realmente caricata').toBe(hash(C.toString()));
  for(const viewport of [{width:1440,height:1000},{width:820,height:1180},{width:390,height:844}])for(const dark of [false,true]){
   await page.setViewportSize(viewport);await theme({theme:'default',dark});
   await page.goto('http://localhost:8124/hki-lab/demo');
   await expect.poll(()=>card.evaluate(c=>c._layoutLoaded&&(c._nativeTiles||[]).every(t=>!!t.card||t.failed))).toBeTruthy();
   await expect.poll(()=>card.evaluate(c=>c._hass.selectedTheme)).toEqual({theme:'default',dark});
   const data=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
   const violations=data.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.filter(n=>JSON.stringify(n.target).includes('hki-lab-card')).map(n=>n.target)})).filter(v=>v.nodes.length);
   const overflow=await card.evaluate(c=>c.scrollWidth-c.clientWidth);
   const audit={viewport,dark,theme:'default',overflow,violations};audits.push(audit);console.log(JSON.stringify(audit));
   expect(overflow).toBeLessThanOrEqual(1);expect(violations.filter(v=>['serious','critical'].includes(v.impact))).toEqual([]);
   if(viewport.width===1440){
    audit.panels=[];
    for(const method of ['openSettingsCenter','openPreferences','openDeviceSearch','openHealthCenter','openEnergyCenter','openFavorites','openDependencies','openAdvancedScheduler','openScheduler','openPageManager','openHeaderSettings','openBackup','openFirstSetup','openLayoutEditor']){
     await card.evaluate((c,m)=>c[m](),method);
     const panel=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
     const issues=panel.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.filter(n=>JSON.stringify(n.target).includes('hki-lab-card')).map(n=>n.target)})).filter(v=>v.nodes.length);
     audit.panels.push({method,violations:issues});await page.keyboard.press('Escape');
     expect(issues.filter(v=>['serious','critical'].includes(v.impact)),method).toEqual([]);
    }
   }
  }
  completed=true;
 }finally{
  try{await theme(original);}finally{
   try{await context.unrouteAll({behavior:'wait'});await context.close();}finally{
    const diagnostics=context.diagnostics.snapshot();
    const clean=!diagnostics.errors.length&&!diagnostics.httpErrors.length&&!diagnostics.failedRequests.length;
    const out=path.resolve(process.env.HKI_RESULTS_DIR||'test-results','native-theme.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify({audits,completed:completed&&clean,diagnostics},null,2)+'\n');
   }
  }
 }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
