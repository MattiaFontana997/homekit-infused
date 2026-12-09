const {test,expect,card,open,baseURL,ws}=require('./fixtures.cjs');
const AxeBuilder=require('@axe-core/playwright').default;

test('Entity Picker: filtri, selezione multipla, applica e annulla',async({page})=>{
  const root=card(page);
  await root.evaluate(c=>{
    c._pickerTestAreas=c._areas;
    c._areas=[{id:'collaudo',name:'Stanza collaudo',entities:['input_boolean.lab_living_room','input_boolean.lab_kitchen']}];
    c._pickerTestSelection=[];
    c.openEntityPicker({title:'Selettore collaudo',ids:['input_boolean.lab_living_room','input_boolean.lab_kitchen','input_number.lab_temperature'],multiple:true,limit:2,apply:values=>{c._pickerTestSelection=values;}});
  });
  try{
    const dlg=root.getByRole('dialog',{name:'Selettore collaudo',exact:true});
    await dlg.getByLabel('Stanza',{exact:true}).selectOption('collaudo');
    await expect(dlg.locator('.picker-row')).toHaveCount(2);
    await dlg.getByRole('button',{name:'Seleziona risultati',exact:true}).click();
    await expect(dlg.getByRole('status')).toContainText('2 selezionate');
    await dlg.getByLabel('Solo selezionate',{exact:true}).check();
    await expect(dlg.locator('.picker-row')).toHaveCount(2);
    await dlg.getByLabel('Cerca entità',{exact:true}).fill('lab_kitchen');
    await expect(dlg.locator('.picker-row')).toHaveCount(1);
    const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
    expect(audit.violations.filter(v=>['serious','critical'].includes(v.impact)&&v.nodes.some(n=>JSON.stringify(n.target).includes('entity-picker')))).toEqual([]);
    await dlg.getByRole('button',{name:'Applica selezione',exact:true}).click();
    expect((await root.evaluate(c=>c._pickerTestSelection)).sort()).toEqual(['input_boolean.lab_kitchen','input_boolean.lab_living_room']);
    await root.evaluate(c=>c.openEntityPicker({title:'Annulla collaudo',ids:['input_boolean.lab_living_room'],multiple:true,apply:()=>{c._pickerTestSelection=[];}}));
    await page.keyboard.press('Escape');
    expect((await root.evaluate(c=>c._pickerTestSelection)).length).toBe(2);
  }finally{await root.evaluate(c=>{c._areas=c._pickerTestAreas;delete c._pickerTestAreas;delete c._pickerTestSelection;});}
});

test('Aggiunta multipla: modifica soltanto la bozza e non duplica card',async({page})=>{
  const root=card(page);
  await root.evaluate(c=>{c._testSection={type:'entities',title:'Collaudo',entities:[{entity:'input_boolean.lab_living_room'}]};c.addCardsBatch(c._testSection,2,()=>{});});
  try{
    const dlg=root.getByRole('dialog',{name:'Aggiungi più card · Collaudo',exact:true});
    await dlg.getByLabel('Cerca entità',{exact:true}).fill('lab_living_room');
    await expect(dlg.locator('.picker-row')).toHaveCount(0);
    await dlg.getByLabel('Cerca entità',{exact:true}).fill('lab_kitchen');
    await dlg.locator('.picker-row input').check();
    await dlg.getByRole('button',{name:'Applica selezione',exact:true}).click();
    expect(await root.evaluate(c=>c._testSection.entities.map(x=>x.entity))).toEqual(['input_boolean.lab_living_room','input_boolean.lab_kitchen']);
  }finally{await root.evaluate(c=>delete c._testSection);}
});

test('Header personale: icona, visibilità, riordino, reload e ripristino',async({page})=>{
  const root=card(page),original=await root.evaluate(c=>localStorage.getItem('hki-header-v1:'+c._hass.user.id));
  try{
    await open(page,'openHeaderPresentation');const dlg=root.getByRole('dialog',{name:'Personalizza header',exact:true});
    await dlg.getByRole('button',{name:'Ripristina impostazioni',exact:true}).click();
    await dlg.getByLabel('Dimensione indicatori',{exact:true}).selectOption('large');
    await dlg.getByLabel('Mostra Ricerca',{exact:true}).uncheck();
    await dlg.getByRole('button',{name:'Sposta Energia prima',exact:true}).click();
    await dlg.getByRole('button',{name:'Cambia icona Energia',exact:true}).click();
    const icons=root.getByRole('dialog',{name:'Scegli icona MDI',exact:true});
    await icons.getByLabel('Cerca icona MDI',{exact:true}).fill('home');
    await icons.getByRole('button',{name:'mdi:home',exact:true}).click();
    await dlg.getByRole('button',{name:'Salva header',exact:true}).click();
    await expect(root.locator('[data-header-key="action:search"]')).toBeHidden();
    await expect(root.locator('[data-header-key="action:energy"] ha-icon')).toHaveAttribute('icon','mdi:home');
    await page.reload();await expect.poll(()=>root.evaluate(c=>c._layoutLoaded)).toBeTruthy();
    await expect(root.locator('[data-header-key="action:search"]')).toBeHidden();
    await expect(root.locator('[data-header-key="profile"]')).toBeVisible();
    expect(await root.evaluate(c=>c.dataset.headerSize)).toBe('large');
    expect(await root.evaluate(c=>c.headerPresentation().order.indexOf('action:energy')<c.headerPresentation().order.indexOf('action:health'))).toBe(true);
  }finally{
    await root.evaluate((c,previous)=>{const key='hki-header-v1:'+c._hass.user.id;if(previous===null)localStorage.removeItem(key);else localStorage.setItem(key,previous);c.applyHeaderPresentation();},original);
  }
});

test('Barre HA: opzioni Kiosk e recupero dei link, senza richiedere il plugin',async({page})=>{
  const root=card(page);
  await open(page,'openChromeSettings');
  await expect(root.getByRole('dialog',{name:'Barre Home Assistant',exact:true})).toBeVisible();
  expect(await root.evaluate(c=>c.chromeMode('?hide_header&hide_sidebar'))).toBe('both');
  expect(await root.evaluate(c=>c.chromeMode('?kiosk&disable_km'))).toBe('restore');
  expect(await root.evaluate(c=>c.chromePath('/hki-lab/menu?hki_page=page_abc','header'))).toContain('hki_page=page_abc&hide_header');
  await page.keyboard.press('Escape');
});


test('Indicatori automatici: anteprima, selezione e annullamento senza salvare',async({page})=>{
  const root=card(page),before=await ws(page,{type:'hki_lab/layout/get',view:'home'});
  const data=await ws(page,{type:'hki_lab/settings/header/suggest'});
  expect(data.Luci.entities.every(id=>id.startsWith('light.'))).toBe(true);
  await open(page,'openHeaderSettings');
  const dlg=root.getByRole('dialog',{name:'Indicatori superiori',exact:true});
  await dlg.getByRole('button',{name:'Configura automaticamente gli indicatori',exact:true}).click();
  const auto=root.getByRole('dialog',{name:'Configurazione automatica indicatori',exact:true});
  await expect(auto.locator('.header-auto-row').first()).toBeVisible();
  const lights=auto.locator('.header-auto-row').filter({has:page.getByText('Luci',{exact:true})});
  if(data.Luci.entities.length){
    const check=lights.getByRole('checkbox');
    await check.check();
    await auto.getByRole('button',{name:'Applica suggerimenti',exact:true}).click();
    expect(await dlg.locator('fieldset').filter({has:page.locator('legend').filter({hasText:/^Luci$/})}).locator('select[multiple]').evaluate(el=>Array.from(el.selectedOptions,o=>o.value))).toEqual(data.Luci.entities);
  }else await auto.getByRole('button',{name:'Annulla',exact:true}).click();
  await dlg.getByRole('button',{name:'Chiudi',exact:true}).click();
  expect((await ws(page,{type:'hki_lab/layout/get',view:'home'})).header).toEqual(before.header);
});


test('Profili card: native e Community senza cambiare layout salvato',async({page})=>{
  const root=card(page),before=await ws(page,{type:'hki_lab/layout/get',view:'home'});
  const previous=await root.evaluate(c=>localStorage.getItem('hki-ui-v1:'+c._hass.user.id));
  try{
    await open(page,'openPreferences');
    const dlg=root.getByRole('dialog',{name:'Aspetto e navigazione',exact:true});
    await dlg.getByLabel('Stile delle card automatiche',{exact:true}).selectOption('native');
    await dlg.getByRole('button',{name:'Salva preferenze',exact:true}).click();
    expect(await root.evaluate(c=>c.resolveCardRenderer('light','auto'))).toBe('native');
    expect(await root.evaluate(c=>c.resolveCardRenderer('light','mushroom'))).toBe('mushroom');
    await page.reload();await expect.poll(()=>root.evaluate(c=>c._layoutLoaded)).toBeTruthy();
    expect(await root.evaluate(c=>c.resolveCardRenderer('light','auto'))).toBe('native');
    await open(page,'openPreferences');
    await dlg.getByLabel('Stile delle card automatiche',{exact:true}).selectOption('community');
    await dlg.getByRole('button',{name:'Salva preferenze',exact:true}).click();
    expect(await root.evaluate(c=>c.resolveCardRenderer('climate','auto'))).toBe('bubble');
    expect(await root.evaluate(c=>c.resolveCardRenderer('energy','auto'))).toBe('apex');
    expect(await ws(page,{type:'hki_lab/layout/get',view:'home'})).toEqual(before);
  }finally{
    await root.evaluate((c,p)=>{const k='hki-ui-v1:'+c._hass.user.id;if(p===null)localStorage.removeItem(k);else localStorage.setItem(k,p);c.applyPreferences();c.renderSections();c.refresh();},previous);
  }
});
