const {test,expect}=require('@playwright/test');
const {session,ws,installBaseURL}=require('../ha-session.cjs');
const AxeBuilder=require('@axe-core/playwright').default;
const {revision,moduleURL:versionedURL,assertRenderedCard,assertInstalledPackage}=require('../package-state.cjs');
const card=page=>page.locator('hki-lab-card');
const api=(page,method,path,data)=>page.evaluate(({method,path,data})=>document.querySelector('home-assistant').hass.callApi(method,path,data),{method,path,data});

test('Installazione isolata: config flow, risorsa, dashboard e configurazione guidata reale',async({},info)=>{
 const {context,page}=await session({info});
 const evidence={instance:installBaseURL,newIntegration:false,newDashboard:false,simulatedEntitiesOnly:true};
 try{
  expect(await page.evaluate(()=>document.querySelector('home-assistant').hass.user.is_admin)).toBe(true);
  const entries=await api(page,'GET','config/config_entries/entry');
  if(!entries.some(e=>e.domain==='hki_lab')){
   await page.goto(installBaseURL+'/config/integrations');
   await page.getByRole('button',{name:'Aggiungi integrazione',exact:true}).click();
   await page.getByPlaceholder('Cerca tutti i marchi e le integrazioni').fill('HKI');
   await page.getByText('HKI Lab Layout',{exact:true}).click();
   await expect(page.getByText('Configura HKI Lab',{exact:true})).toBeVisible();
   await page.getByRole('button',{name:/Invia|Conferma/}).click();
   await expect.poll(()=>api(page,'GET','config/config_entries/entry').then(es=>es.some(e=>e.domain==='hki_lab'&&e.state==='loaded'))).toBeTruthy();
   evidence.newIntegration=true;
   await page.keyboard.press('Escape');
  }else{
   const duplicate=await api(page,'POST','config/config_entries/flow',{handler:'hki_lab',show_advanced_options:false});
   expect(duplicate.type).toBe('abort');expect(duplicate.reason).toBe('already_configured');
   evidence.duplicateIntegrationRejected=true;
  }
  const resources=await ws(page,{type:'lovelace/resources'});
  const moduleURL='/hki_lab/static/hki-lab-card.js';
  const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
  const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
  const response=await page.request.get(installBaseURL+moduleURL);
  expect(response.ok()).toBe(true);
  evidence.packagedFrontendSha256=hash(await response.text());
  expect(evidence.packagedFrontendSha256).toBe(hash(fs.readFileSync(path.join(__dirname,'../../seed/www/hki-lab-card.js'),'utf8')));
  // Production setup must register the module, not the test fixture.
  expect(resources.filter(r=>r.url.split('?')[0]===moduleURL).map(r=>r.url)).toEqual([versionedURL]);
  const inventory=await ws(page,{type:'hki_lab/install/status'});expect(inventory.resource_mode).toBe('storage');expect(Object.keys(inventory.providers)).toHaveLength(6);
  const currentResources=await ws(page,{type:'lovelace/resources'});
  expect(currentResources.filter(r=>r.url.split('?')[0]===moduleURL).map(r=>r.url)).toEqual([versionedURL]);
  evidence.resourceRevision=revision;evidence.installedPackage=assertInstalledPackage();
  // The native dashboard chooser loads Lovelace resources; configuration pages
  // alone do not guarantee that optional dashboard strategies are imported.
  const dashboards=await ws(page,{type:'lovelace/dashboards/list'});
  if(!dashboards.some(d=>d.url_path==='hki-beta-r36')){
   await page.goto(installBaseURL+'/config/lovelace/dashboards');
   await page.getByRole('button',{name:'Aggiungi plancia',exact:true}).click();
   await page.getByText('HKI Lab',{exact:true}).click();
   await page.getByRole('textbox',{name:/Titolo/}).fill('HKI Beta R36');
   await page.getByRole('textbox',{name:/^URL/}).fill('hki-beta-r36');
   await page.getByRole('switch',{name:"Riservato all'amministratore"}).uncheck();
   await page.getByRole('button',{name:'Crea',exact:true}).click();evidence.newDashboard=true;
  }
  await page.goto(installBaseURL+'/hki-beta-r36/home');
  await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded)).toBeTruthy();
  await assertRenderedCard(page);
  expect(await page.evaluate(()=>!!customElements.get('ll-strategy-dashboard-hki-lab'))).toBe(true);
  const registry=await ws(page,{type:'config/entity_registry/list'});
  let areas=await ws(page,{type:'config/area_registry/list'});
  let area=areas.find(a=>a.name==='Collaudo installazione R36');
  if(!area)area=await ws(page,{type:'config/area_registry/create',name:'Collaudo installazione R36'});
  const entities=['light.bed_light','climate.hvac'];
  for(const id of entities){expect(registry.find(e=>e.entity_id===id)?.platform).toBe('demo');await ws(page,{type:'config/entity_registry/update',entity_id:id,name:registry.find(e=>e.entity_id===id).name||id,area_id:area.area_id});}
  const before=await ws(page,{type:'hki_lab/layout/get',view:'home'});
  if(before.sections===null){
   await expect(card(page).getByRole('heading',{name:'Benvenuto in HKI'})).toBeVisible();
   await card(page).getByRole('button',{name:'Configura la casa',exact:true}).click();
  }else await card(page).evaluate(c=>c.openFirstSetup());
  const setup=card(page).getByRole('dialog',{name:'Configura la casa'});
  await expect(setup.getByRole('heading',{name:'Organizza la tua casa'})).toBeVisible();
  for(const box of await setup.getByRole('checkbox').all())if(await box.isEnabled())await box.uncheck();
  if(!(before.pages.some(p=>p.area_id===area.area_id)))await setup.getByLabel(/^Collaudo installazione R36/).check();
  await setup.getByRole('button',{name:'Avanti',exact:true}).click();
  const home=setup.getByLabel('Crea anche la Home se non è già personalizzata');
  if(await home.isEnabled())await home.check();
  if(before.sections!==null&&before.pages.some(p=>p.area_id===area.area_id)){
    await setup.getByRole('button',{name:'Chiudi',exact:true}).click();
  }else{
    await setup.getByRole('button',{name:'Avanti',exact:true}).click();
    await expect(setup.getByRole('heading',{name:'Controlla la tua dashboard'})).toBeVisible();
    expect(await ws(page,{type:'hki_lab/layout/get',view:'home'})).toEqual(before);
    await setup.getByRole('button',{name:'Genera dashboard',exact:true}).click();
    await expect(setup).toBeHidden();
  }
  const after=await ws(page,{type:'hki_lab/layout/get',view:'home'});
  evidence.wizardHomeCreated=before.sections===null;evidence.homeRevision=after.revision;
  expect(after.pages.filter(p=>p.area_id===area.area_id)).toHaveLength(1);
  if(before.sections===null){expect(after.revision).toBe(1);expect(after.sections.length).toBeGreaterThan(1);}else expect(after.sections).toEqual(before.sections);
  const repeat=await ws(page,{type:'hki_lab/setup/create',areas:[area.area_id],create_home:true});expect(repeat.created).toBe(0);expect(repeat.home_created).toBe(false);
  const config=await ws(page,{type:'lovelace/config',url_path:'hki-beta-r36'});expect(config.strategy.type).toBe('custom:hki-lab');
  evidence.wizardHomeCreated=before.sections===null;evidence.homePreservedOnRepeat=true;evidence.area=area.area_id;evidence.entities=entities;evidence.duplicatePages=false;
  await page.reload();await expect(card(page).getByRole('heading',{name:/Illuminazione|Clima/}).first()).toBeVisible();
  await page.screenshot({path:info.outputPath('isolated-wizard.png'),fullPage:true});
 }finally{
  await info.attach('isolated-installation',{body:JSON.stringify(evidence),contentType:'application/json'});
  await info.attach('installation-ui',{body:await page.locator('body').ariaSnapshot(),contentType:'text/plain'});
  await page.screenshot({path:info.outputPath('installation-last.png'),fullPage:true});
  await context.close();
 }
});

test('Tema nativo HA chiaro e scuro: controlli accessibili e compatibilità',async({},info)=>{
 const {context,page}=await session({info});const audits=[];
 const original=await page.evaluate(()=>document.querySelector('home-assistant').hass.selectedTheme);
 try{
  for(const dark of [false,true]){
   await page.goto(installBaseURL+'/profile');
   await page.getByRole('button',{name:/^Tema /}).click();
   await page.getByRole('option',{name:'Home Assistant',exact:true}).click();
   await page.getByRole('radio',{name:dark?'Scuro':'Chiaro',exact:true}).click();
   await page.goto(installBaseURL+'/hki-beta-r36/home');await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded)).toBeTruthy();
   await assertRenderedCard(page);
   expect(await card(page).evaluate(c=>c._hass.selectedTheme.theme)).toBe('default');
   const data=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
   const violations=data.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.filter(n=>JSON.stringify(n.target).includes('hki-lab-card')).map(n=>n.target)})).filter(v=>v.nodes.length);
   audits.push({theme:'default',dark,violations});expect(violations.filter(v=>['serious','critical'].includes(v.impact))).toEqual([]);
  }
 }finally{
  await info.attach('native-theme-a11y',{body:JSON.stringify(audits),contentType:'application/json'});
  await page.evaluate(theme=>document.querySelector('home-assistant').dispatchEvent(new CustomEvent('settheme',{detail:theme,bubbles:true,composed:true})),original);
  await context.close();
 }
});


test('Assistente: preview senza stanze selezionate e annullamento senza modifiche',async({},info)=>{
 const {context,page}=await session({info});
 try{
  await page.goto(installBaseURL+'/hki-beta-r36/home');
  await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded)).toBeTruthy();
  const before=await ws(page,{type:'hki_lab/layout/get',view:'home'});
  const inventory=await ws(page,{type:'hki_lab/setup/inventory'});
  const entities=inventory.entities.filter(id=>id.startsWith('light.')).slice(0,2);
  expect(entities.length).toBeGreaterThan(0);
  const plan=await ws(page,{type:'hki_lab/setup/preview',areas:[],create_home:true,home_entities:entities});
  expect(plan.rooms).toEqual([]);
  expect(plan.home_exists).toBe(before.sections!==null);
  if(before.sections===null)expect(plan.home.length).toBeGreaterThan(1);else expect(plan.home).toBeNull();
  expect(await ws(page,{type:'hki_lab/layout/get',view:'home'})).toEqual(before);
  await card(page).evaluate(c=>c.openFirstSetup());
  const setup=card(page).getByRole('dialog',{name:'Configura la casa',exact:true});
  await expect(setup.getByRole('heading',{name:'Organizza la tua casa'})).toBeVisible();
  for(const checkbox of await setup.getByRole('checkbox').all())if(await checkbox.isEnabled())await checkbox.uncheck();
  await setup.getByRole('button',{name:'Avanti',exact:true}).click();
  await expect(setup.getByRole('heading',{name:'Scegli i dispositivi'})).toBeVisible();
  await setup.getByRole('button',{name:'Indietro',exact:true}).click();
  await expect(setup.getByRole('heading',{name:'Organizza la tua casa'})).toBeVisible();
  await setup.getByRole('button',{name:'Chiudi',exact:true}).click();
  expect(await ws(page,{type:'hki_lab/layout/get',view:'home'})).toEqual(before);
 }finally{await context.close();}
});
