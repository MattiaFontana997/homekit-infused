const {test,expect,card,ws,open,baseURL}=require('./fixtures.cjs');

test('Aspetto: profilo tablet a parete, navigazione e persistenza locale',async({page})=>{
  const original=await card(page).evaluate(c=>localStorage.getItem('hki-ui-v1:'+c._hass.user.id));
  try{
    await open(page,'openPreferences');const dlg=card(page).getByRole('dialog',{name:'Aspetto e navigazione'});
    await dlg.getByLabel('Profilo di questo dispositivo').selectOption('wall');await dlg.getByLabel('Navigazione').selectOption('hidden');
    await dlg.getByLabel('Densità').selectOption('compact');await dlg.getByRole('button',{name:'Salva preferenze',exact:true}).click();
    await page.reload();await expect(card(page)).toHaveAttribute('data-device-profile','wall');
    await expect(card(page).locator('.nav')).toHaveAttribute('data-placement','bottom');
    const box=await card(page).getByRole('button',{name:'Profilo',exact:true}).boundingBox();expect(box.width).toBeGreaterThanOrEqual(44);
  }finally{
    await card(page).evaluate((c,v)=>{const key='hki-ui-v1:'+c._hass.user.id;if(v===null)localStorage.removeItem(key);else localStorage.setItem(key,v);c.applyPreferences();},original);
  }
});

test('Segnalazioni: batteria e offline simulati, ricerca e ritorno focus',async({page})=>{
  const before=await card(page).evaluate(c=>({battery:c._hass.states['input_number.lab_battery'].state,offline:c._hass.states['input_boolean.lab_offline'].state}));
  try{
    await card(page).evaluate(async c=>{
      await c._hass.callService('input_number','set_value',{entity_id:'input_number.lab_battery',value:5});
      await c._hass.callService('input_boolean','turn_on',{entity_id:'input_boolean.lab_offline'});
    });
    await expect.poll(()=>card(page).evaluate(c=>c._hass.states['sensor.hki_lab_connection'].state)).toBe('unavailable');
    const trigger=card(page).getByRole('button',{name:/^Stato della casa/});await trigger.click();
    const dlg=card(page).getByRole('dialog',{name:'Stato della casa',exact:true});
    await expect(dlg).toContainText('HKI Lab Battery');await expect(dlg).toContainText('HKI Lab Connection');
    await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
    await open(page,'openDeviceSearch');const search=card(page).getByRole('dialog',{name:'Cerca dispositivi'});
    await search.locator('input[type=search]').fill('hki_lab_connection');await expect(search).toContainText('HKI Lab Connection');await page.keyboard.press('Escape');
  }finally{
    await card(page).evaluate(async(c,before)=>{
      await c._hass.callService('input_number','set_value',{entity_id:'input_number.lab_battery',value:Number(before.battery)});
      await c._hass.callService('input_boolean',before.offline==='on'?'turn_on':'turn_off',{entity_id:'input_boolean.lab_offline'});
    },before);
  }
});

test('Scheduler precedente: form accessibile e validazione senza salvare',async({page})=>{
  await open(page,'openScheduler');const outer=card(page).getByRole('dialog',{name:'Scheduler',exact:true});
  const add=outer.getByRole('button',{name:'Nuovo',exact:true});
  test.skip(!(await add.isEnabled()),'Tutti gli slot legacy sono occupati: non vengono sovrascritti.');
  await add.click();const dlg=card(page).getByRole('dialog',{name:'Nuovo programma',exact:true});
  await expect(dlg).toHaveAccessibleName('Nuovo programma');await dlg.getByLabel('Nome',{exact:true}).fill('Bozza non salvata');
  await dlg.getByRole('button',{name:'Salva',exact:true}).click();await expect(dlg.getByRole('alert')).toContainText('dispositivi');
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');
});

test('Telecamera Demo con flag STREAM ingannevole: snapshot e fallback sicuro',async({page})=>{
  const data=await ws(page,{type:'hki_lab/layout/get',view:'home'});expect(data.still_cameras).toContain('camera.demo_camera');
  const result=await card(page).evaluate(async c=>{
    const entity=c._hass.states['camera.demo_camera'];
    const old=window.loadCardHelpers;window.loadCardHelpers=async()=>({createCardElement:()=>{throw Error('Simulated load failure');}});
    const dlg=c.dialog('','Regressione camera'),grid=c.el('div');dlg.append(grid);dlg.showModal();
    c.buildManaged(grid,'camera',{entity:entity.entity_id},'advanced_camera');const t=c._nativeTiles.at(-1);
    let details=0;const listener=()=>details++;c.addEventListener('hass-more-info',listener);
    try{
      c.refreshNative();await new Promise(r=>setTimeout(r,50));
      t.button.click();
      return {advertised:entity.attributes.supported_features,stream:c.cameraSupportsStream(entity),failed:t.failed,disabled:t.button.disabled,details};
    }finally{window.loadCardHelpers=old;c.removeEventListener('hass-more-info',listener);c._nativeTiles=c._nativeTiles.filter(x=>x!==t);dlg.close();}
  });
  expect(result.advertised&2).toBe(2);expect(result.stream).toBe(false);expect(result.failed).toBe(true);expect(result.disabled).toBe(true);expect(result.details).toBe(0);
});

test('Renderer energia nativo rispettato anche con ApexCharts installata',async({page})=>{
  await card(page).evaluate(async c=>{
    const dlg=c.dialog('','Regressione renderer'),grid=c.el('div');dlg.append(grid);dlg.showModal();
    c.buildManaged(grid,'energy',{entity:'sensor.hki_lab_power'},'native');c.refreshNative();
  });
  const dlg=card(page).getByRole('dialog',{name:'Regressione renderer'});await expect(dlg.locator('hui-history-graph-card')).toBeVisible();await expect(dlg.locator('apexcharts-card')).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('Errori servizi: messaggio visibile e riabilitazione del controllo',async({page})=>{
  await card(page).evaluate(c=>{c.__testCallService=c._hass.callService;c._hass.callService=async()=>{throw Error('Guasto simulato di collaudo');};});
  try{
    const toggle=card(page).locator('.tile .toggle').first();await toggle.click();
    await expect(card(page).locator('.error')).toContainText('Guasto simulato di collaudo');await expect(toggle).toBeEnabled();
  }finally{await card(page).evaluate(c=>{c._hass.callService=c.__testCallService;delete c.__testCallService;});}
});

test('Permessi frontend non amministratore (iniezione locale, nessuna modifica account)',async({page})=>{
  await card(page).evaluate(c=>{c.__testHass=c._hass;c._hass={...c._hass,user:{...c._hass.user,is_admin:false}};});
  try{
    await open(page,'openSettingsCenter');const dlg=card(page).getByRole('dialog',{name:'Impostazioni HKI'});
    await expect(dlg.getByRole('button',{name:'Dashboard condivisa',exact:true})).toHaveCount(0);
    await expect(dlg.getByRole('button',{name:'Backup e ripristino',exact:true})).toHaveCount(0);
    await expect(dlg.getByRole('button',{name:'Layout personale',exact:true})).toBeVisible();await page.keyboard.press('Escape');
    await card(page).evaluate(c=>c.openCatalog([],()=>{}));await expect(card(page).locator('.catalog-card').filter({hasText:'Card Lovelace'})).toHaveCount(0);await page.keyboard.press('Escape');
  }finally{await card(page).evaluate(c=>{c._hass=c.__testHass;delete c.__testHass;});}
});
