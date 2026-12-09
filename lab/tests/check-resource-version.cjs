const {session,ws}=require('./ha-session.cjs');
const {revision,source,hash,assertRenderedCard}=require('./package-state.cjs');
const {expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const results=[];
 for(const [role,baseURL,dashboard,pathname]of [['main','http://localhost:8124','hki-lab','/local/hki-lab-card.js'],['owner','http://localhost:8125','hki-beta-r36','/hki_lab/static/hki-lab-card.js']]){
  const {context,page}=await session({role,baseURL});
  try{
   const resources=await ws(page,{type:'lovelace/resources'}),entry=resources.filter(r=>r.url.split('?')[0]===pathname);
   expect(entry.map(r=>r.url)).toEqual([pathname+'?v='+revision]);
   const response=await page.request.get(baseURL+entry[0].url);expect(response.ok()).toBe(true);expect(hash(await response.text())).toBe(hash(source));
   // No route interception, cache clearing, cache disabling or automatic reload.
   await page.goto(baseURL+'/'+dashboard+'/home');await expect.poll(()=>page.locator('hki-lab-card').evaluate(c=>c._layoutLoaded)).toBeTruthy();
   await assertRenderedCard(page);
   results.push({instance:baseURL,url:entry[0].url,revision,servedBytesMatch:true,renderedClassMatches:true,cacheBypass:false});
  }finally{await context.close();}
 }
 const out=path.resolve(__dirname,'..',process.env.HKI_RESULTS_DIR||'test-results','resource-version.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify({results,completed:true},null,2)+'\n');console.log(JSON.stringify(results));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
