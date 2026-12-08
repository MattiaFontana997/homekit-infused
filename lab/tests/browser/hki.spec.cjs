const {test,expect,card,ws,open,baseURL} = require('./fixtures.cjs');
const AxeBuilder=require('@axe-core/playwright').default;

async function chooseTheme(page,theme,dark){
  await page.goto(baseURL+'/profile');
  await page.getByRole('button',{name:/^Tema /}).click();
  await page.getByRole('option',{name:theme,exact:true}).click();
  await page.getByRole('radio',{name:dark?'Scuro':'Chiaro',exact:true}).click();
  await page.goto(baseURL+'/hki-lab/demo');
  await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded)).toBeTruthy();
  await expect.poll(()=>card(page).evaluate(c=>c._hass.selectedTheme)).toEqual({theme,dark});
}

test('Temi nativi HA: Air, Obsidian e Glass chiari/scuri, accessibilità e prestazioni', async ({page},info) => {
  test.setTimeout(180000);
  const original=await card(page).evaluate(c=>c._hass.selectedTheme);
  const metrics=[];
  try{
    for(const theme of ['HKI Air','HKI Obsidian','HKI Glass'])for(const dark of [false,true]){
      await chooseTheme(page,theme,dark);
      await expect.poll(()=>card(page).evaluate(c=>(c._nativeTiles||[]).every(t=>!!t.card||t.failed))).toBeTruthy();
      const style=await card(page).evaluate(c=>{
        const s=getComputedStyle(c),n=performance.getEntriesByType('navigation')[0];
        const find=r=>[...r.querySelectorAll('*')].flatMap(e=>[e,...(e.shadowRoot?find(e.shadowRoot):[])]);
        const nativeRadii=[...c.shadowRoot.querySelectorAll('.native-card-host')].filter(h=>h.firstElementChild?.localName!=='bubble-card').flatMap(h=>find(h).filter(e=>e.localName==='ha-card').map(e=>getComputedStyle(e).borderRadius));
        return {text:s.color,radius:s.getPropertyValue('--hki-radius').trim(),nativeRadii,background:s.getPropertyValue('--card-background-color').trim(),loadMs:n.loadEventEnd,domNodes:c.shadowRoot.querySelectorAll('*').length,overflow:c.scrollWidth-c.clientWidth};
      });
      expect(style.radius).toBe({'HKI Air':'30px','HKI Obsidian':'24px','HKI Glass':'32px'}[theme]);
      expect(style.nativeRadii.length).toBeGreaterThan(0);expect(style.nativeRadii.every(r=>r===style.radius)).toBeTruthy();
      expect(style.overflow).toBeLessThanOrEqual(1);
      const all=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
      const scoped=values=>values.map(v=>({...v,nodes:v.nodes.filter(n=>JSON.stringify(n.target).includes('hki-lab-card'))})).filter(v=>v.nodes.length);
      const audit={violations:scoped(all.violations),incomplete:scoped(all.incomplete)};
      const scrub=values=>values.map(v=>({id:v.id,impact:v.impact,description:v.description,help:v.help,helpUrl:v.helpUrl,nodes:v.nodes.map(n=>({target:n.target,failureSummary:n.failureSummary}))}));
      await info.attach(theme+'-'+(dark?'dark':'light')+'-axe',{body:JSON.stringify({violations:scrub(audit.violations),incomplete:scrub(audit.incomplete)},null,2),contentType:'application/json'});
      const own=n=>n.target.every(t=>{const parts=Array.isArray(t)?t:[t],index=parts.findIndex(p=>p==='hki-lab-card');return index>=0&&parts.slice(index+1).length===1;});
      metrics.push({theme,dark,...style,violations:audit.violations.map(v=>({id:v.id,impact:v.impact,count:v.nodes.length,own:v.nodes.filter(own).length}))});
      await page.screenshot({path:info.outputPath(theme.replaceAll(' ','-')+'-'+(dark?'dark':'light')+'.png'),fullPage:true});
    }
  }finally{
    await info.attach('theme-metrics',{body:JSON.stringify(metrics,null,2),contentType:'application/json'});
    await chooseTheme(page,original.theme,original.dark);
  }
  expect(metrics.flatMap(m=>m.violations.filter(v=>['critical','serious'].includes(v.impact)&&v.own))).toEqual([]);
});

test('Accessibilità integrata Demo: nessuna violazione seria o critica nelle dipendenze',async({page},info)=>{
  await page.goto(baseURL+'/hki-lab/demo');await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded&&(c._nativeTiles||[]).every(t=>!!t.card||t.failed))).toBeTruthy();
  const data=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
  const violations=data.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.filter(n=>JSON.stringify(n.target).includes('hki-lab-card')).map(n=>n.target)})).filter(v=>v.targets.length);
  await info.attach('integrated-a11y',{body:JSON.stringify(violations,null,2),contentType:'application/json'});
  expect(violations.filter(v=>['critical','serious'].includes(v.impact)).map(v=>({id:v.id,count:v.targets.length}))).toEqual([]);
});

test('Home, Menu e Demo: navigazione, layout e assenza di overflow', async ({page},info) => {
  for(const view of ['home','menu','demo']) {
    await page.goto(baseURL+'/hki-lab/'+view);
    await expect.poll(() => card(page).evaluate(c => c._layoutLoaded)).toBeTruthy();
    await expect(card(page).locator('h1')).not.toBeEmpty();
    const sizes = await card(page).evaluate(c => ({width:c.clientWidth,scroll:c.scrollWidth,sections:c.shadowRoot.querySelectorAll('.hki-section').length}));
    expect(sizes.scroll).toBeLessThanOrEqual(sizes.width+1);
    await page.screenshot({path:info.outputPath(view+'.png'),fullPage:true});
  }
});

test('Pannelli HKI: apertura, nome accessibile e chiusura da tastiera', async ({page}) => {
  for(const method of ['openSettingsCenter','openPreferences','openDeviceSearch','openHealthCenter','openEnergyCenter','openFavorites','openDependencies','openAdvancedScheduler','openScheduler','openPageManager','openHeaderSettings','openBackup','openFirstSetup']) {
    await open(page,method);
    const dialog = card(page).locator('dialog[open]').last();
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleName(/.+/);
    await page.keyboard.press('Escape');
    await expect(card(page).locator('dialog[open]')).toHaveCount(0);
  }
});

test('Studio: modifica bozza, annulla/ripeti e chiusura senza salvare', async ({page}) => {
  const before = await ws(page,{type:'hki_lab/layout/get',view:'home'});
  await open(page,'openLayoutEditor');
  const editor = card(page).getByRole('dialog',{name:/Dashboard condivisa/});
  await expect(editor).toBeVisible();
  await editor.getByRole('button',{name:'Aggiungi sezione',exact:true}).click();
  const catalog=card(page).getByRole('dialog',{name:'Catalogo sezioni'});
  await catalog.getByRole('button',{name:/Sensori e meteo/}).click();
  await expect(editor.getByRole('status')).toHaveText('Modifiche non salvate');
  await editor.getByRole('button',{name:'Annulla modifica',exact:true}).click();
  await expect(editor.getByRole('status')).toHaveText('Nessuna modifica');
  await editor.getByRole('button',{name:'Ripeti modifica',exact:true}).click();
  await expect(editor.getByRole('status')).toHaveText('Modifiche non salvate');
  await editor.getByRole('button',{name:'Annulla',exact:true}).click();
  const after = await ws(page,{type:'hki_lab/layout/get',view:'home'});
  expect(after.revision).toBe(before.revision); expect(after.sections).toEqual(before.sections);
});
