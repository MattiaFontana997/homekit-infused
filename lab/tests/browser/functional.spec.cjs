const {test,expect,card,ws,open,baseURL}=require('./fixtures.cjs');
const {remember,forget}=require('../owned-data.cjs');

async function state(page,id){return card(page).evaluate((c,id)=>c._hass.states[id],id);}
async function setRange(locator,value){
  await expect(locator).toBeEnabled();
  await locator.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},value);
}
async function service(page,domain,action,data){
  if(!Object.values(data).flat().filter(x=>typeof x==='string'&&x.includes('.')).every(x=>/^(input_boolean\.lab_|input_number\.lab_|light\.|cover\.|climate\.|media_player\.|vacuum\.)/.test(x)))throw Error('Target non autorizzato nel test');
  return card(page).evaluate((c,{domain,action,data})=>c._hass.callService(domain,action,data).catch(e=>{throw Error(e.message||JSON.stringify(e));}),{domain,action,data});
}
async function temporaryPage(page,sections,run){
  const before=await ws(page,{type:'hki_lab/layout/get',view:'menu'});
  const result=await ws(page,{type:'hki_lab/pages/manage',operation:'create',name:'Collaudo automatico '+Date.now(),icon:'mdi:test-tube',floor:'Collaudo'});
  const created=result.pages.find(p=>!before.pages.some(old=>old.id===p.id));
  if(!created)throw Error('Nessuna pagina temporanea creata');
  remember('page',created.id,created.name);
  try{
    await ws(page,{type:'hki_lab/layout/save',view:created.id,revision:0,sections});
    await page.goto(baseURL+'/hki-lab/menu?hki_page='+created.id);
    await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded&&c.layoutKey())).toBe(created.id);
    await run(created);
  }finally{
    // Leave the page before deleting it, avoiding a race with HKI's deletion redirect.
    await page.goto(baseURL+'/hki-lab/home');
    await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded)).toBeTruthy();
    await ws(page,{type:'hki_lab/pages/manage',operation:'delete',page_id:created.id});
    forget(created.id);
    const after=await ws(page,{type:'hki_lab/layout/get',view:'menu'});
    expect(after.pages).toEqual(before.pages);
  }
}

test('Controlli simulati: toggle, stato live, slider e popup nativo',async({page})=>{
  const id='input_boolean.lab_living_room',number='input_number.lab_temperature';
  const original=await state(page,id),originalNumber=await state(page,number);
  try{
    await temporaryPage(page,[{type:'entities',title:'Toggle demo',entities:[id]},{type:'slider',title:'Temperatura',renderer:'hki',items:[{entity:number}]},{type:'info',title:'Valore live',items:[{entity:number}]}],async()=>{
      await card(page).locator('.tile .toggle').click();
      await expect.poll(async()=>(await state(page,id)).state).toBe(original.state==='on'?'off':'on');
      const slider=card(page).getByRole('slider',{name:'Temperatura demo',exact:true});
      await setRange(slider,23);
      await expect.poll(async()=>Number((await state(page,number)).state)).toBe(23);
      await expect(card(page).locator('.info-value')).toContainText('23');
      await card(page).locator('.tile .details').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
    });
  }finally{
    await service(page,'input_boolean',original.state==='on'?'turn_on':'turn_off',{entity_id:id});
    await service(page,'input_number','set_value',{entity_id:number,value:Number(originalNumber.state)});
  }
});

test('Card HKI dettagliate: luce, cover, clima, media e aspirapolvere',async({page})=>{
  test.setTimeout(120000);
  await page.goto(baseURL+'/hki-lab/demo');await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded)).toBeTruthy();
  const ids=await card(page).evaluate(c=>({
    light:c._demoIds.find(id=>id.startsWith('light.')&&c.lightCaps(c._hass.states[id].attributes).rgb),
    cover:c._demoIds.find(id=>id.startsWith('cover.')&&(c._hass.states[id].attributes.supported_features&4)),
    climate:c._demoIds.find(id=>id.startsWith('climate.')&&(c._hass.states[id].attributes.supported_features&1)),
    media_player:c._demoIds.find(id=>id.startsWith('media_player.')&&(c._hass.states[id].attributes.supported_features&4)),
    vacuum:c._demoIds.find(id=>id.startsWith('vacuum.')),
  }));
  expect(Object.values(ids).every(Boolean)).toBeTruthy();
  const originals=Object.fromEntries(await Promise.all(Object.entries(ids).map(async([k,id])=>[k,await state(page,id)])));
  const section=kind=>card(page).locator('.hki-section').filter({has:page.getByRole('heading',{name:kind,exact:true})});
  try{
    await temporaryPage(page,Object.entries(ids).map(([type,entity])=>({type,title:type,renderer:'auto',items:[{entity}]})),async()=>{
      await expect(card(page).locator('[data-renderer="accessible"]')).toHaveCount(5);
      const light=section('light');
      if((await state(page,ids.light)).state==='off')await light.getByRole('button',{name:'Accendi',exact:true}).click();
      await setRange(light.getByRole('slider',{name:'Luminosità',exact:true}),55);
      await expect.poll(async()=>(await state(page,ids.light)).attributes.brightness).toBe(140);
      await light.getByLabel('Colore RGB',{exact:true}).fill('#00ff00');await light.getByLabel('Colore RGB',{exact:true}).dispatchEvent('change');
      await expect.poll(async()=>(await state(page,ids.light)).attributes.rgb_color).toEqual([0,255,0]);
      const cover=section('cover');await setRange(cover.getByRole('slider',{name:'Posizione',exact:true}),40);
      await expect.poll(async()=>(await state(page,ids.cover)).attributes.current_position).toBe(40);
      const climate=section('climate');await setRange(climate.getByRole('slider',{name:'Temperatura desiderata',exact:true}),22);
      await expect.poll(async()=>(await state(page,ids.climate)).attributes.temperature).toBe(22);
      const media=section('media_player');const volume=media.getByRole('slider',{name:'Volume',exact:true});await setRange(volume,30);
      await expect.poll(async()=>(await state(page,ids.media_player)).attributes.volume_level).toBeCloseTo(.3);
      const vacuum=section('vacuum');await vacuum.getByRole('button',{name:/Avvia|Pulisci|Pulizia/,exact:false}).first().click();
      await expect.poll(async()=>(await state(page,ids.vacuum)).state).toBe('cleaning');
    });
  }finally{
    const l=originals.light.attributes;const color=l.color_mode==='color_temp'&&Number.isFinite(l.color_temp_kelvin)?{color_temp_kelvin:l.color_temp_kelvin}:Array.isArray(l.rgb_color)?{rgb_color:l.rgb_color}:{};
    if(originals.light.state==='off')await service(page,'light','turn_off',{entity_id:ids.light});
    else await service(page,'light','turn_on',{entity_id:ids.light,...(Number.isFinite(l.brightness)?{brightness:l.brightness}:{}),...color});
    if(Number.isFinite(originals.cover.attributes.current_position))await service(page,'cover','set_cover_position',{entity_id:ids.cover,position:originals.cover.attributes.current_position});
    if(Number.isFinite(originals.climate.attributes.temperature))await service(page,'climate','set_temperature',{entity_id:ids.climate,temperature:originals.climate.attributes.temperature});
    if(Number.isFinite(originals.media_player.attributes.volume_level))await service(page,'media_player','volume_set',{entity_id:ids.media_player,volume_level:originals.media_player.attributes.volume_level});
    await service(page,'vacuum',originals.vacuum.state==='cleaning'?'start':originals.vacuum.state==='paused'?'pause':'return_to_base',{entity_id:ids.vacuum});
  }
});

test('Popup dispositivo e sezione; camera statica senza richieste streaming',async({page})=>{
  const streams=[];page.on('request',r=>{if(/camera\/stream|camera_proxy_stream/.test(r.url()))streams.push(new URL(r.url()).pathname);});
  await temporaryPage(page,[
    {type:'light',title:'Luce popup',items:[{entity:'light.bed_light',popup:true}]},
    {type:'info',title:'Sezione popup',popup:true,items:[{entity:'sensor.hki_lab_power'}]},
    {type:'camera',title:'Camera statica',renderer:'advanced_camera',items:[{entity:'camera.demo_camera_without_stream',popup:true}]},
  ],async()=>{
    await card(page).locator('.device-launch').first().click();
    await expect(card(page).locator('dialog[open] [data-renderer="accessible"]')).toBeVisible();await page.keyboard.press('Escape');
    await card(page).getByRole('button',{name:'Sezione popup',exact:true}).click();
    await expect(card(page).getByRole('dialog',{name:'Sezione popup'}).locator('.info-value')).toContainText('W');await page.keyboard.press('Escape');
    await card(page).locator('.device-launch').last().click();
    const dlg=card(page).locator('dialog[open]');await expect(dlg.locator('hui-picture-entity-card')).toBeVisible();
    await expect(dlg.getByRole('button',{name:'Dettagli Home Assistant'})).toBeHidden();
    await page.keyboard.press('Escape');expect(streams).toEqual([]);
  });
});

test('Preferiti personali: aggiunta, salvataggio, reload e ripristino',async({page})=>{
  const original=(await ws(page,{type:'hki_lab/layout/get',view:'home'})).favorites;
  try{
    await open(page,'openFavorites');const dlg=card(page).getByRole('dialog',{name:'Preferiti personali'});
    await dlg.locator('select').selectOption('light.bed_light');await dlg.getByRole('button',{name:'Aggiungi',exact:true}).click();
    await dlg.getByRole('button',{name:'Salva preferiti',exact:true}).click();await page.reload();
    await expect.poll(()=>ws(page,{type:'hki_lab/layout/get',view:'home'}).then(x=>x.favorites)).toContain('light.bed_light');
    await open(page,'openLayoutEditor');await expect(card(page).getByRole('dialog',{name:/Dashboard condivisa/})).toBeVisible();await page.keyboard.press('Escape');
    await card(page).evaluate(c=>c.openLayoutEditor(true));await expect(card(page).getByRole('dialog',{name:/Layout personale/})).toBeVisible();await page.keyboard.press('Escape');
  }finally{await ws(page,{type:'hki_lab/personal/manage',operation:'favorites',favorites:original});}
});

test('Gestione stanze/pagine, Studio con salvataggio e conflitto revisione',async({page})=>{
  await temporaryPage(page,[{type:'info',title:'Stanza di collaudo',items:[{entity:'sensor.hki_lab_power'}]}],async(created)=>{
    await open(page,'openLayoutEditor');const editor=card(page).getByRole('dialog',{name:/Dashboard condivisa/});
    await editor.locator('.layout-list .layout-section').first().getByRole('button',{name:'Modifica sezione',exact:true}).click();
    const sub=card(page).getByRole('dialog',{name:'Modifica sezione',exact:true});
    await sub.getByLabel('Titolo', {exact:true}).fill('Stanza verificata');await sub.getByRole('button',{name:'Applica',exact:true}).click();
    await editor.getByRole('button',{name:'Salva dashboard',exact:true}).click();await page.reload();
    await expect(card(page).getByRole('heading',{name:'Stanza verificata'})).toBeVisible();
    const current=await ws(page,{type:'hki_lab/layout/get',view:created.id});expect(current.revision).toBe(2);
    await expect(ws(page,{type:'hki_lab/layout/save',view:created.id,revision:1,sections:[]})).rejects.toBeTruthy();
    await ws(page,{type:'hki_lab/pages/manage',operation:'update',page_id:created.id,name:created.name,icon:'mdi:test-tube',floor:'Piano 2'});
    await page.goto(baseURL+'/hki-lab/menu');await expect(card(page).getByRole('heading',{name:'Piano 2',exact:true})).toBeVisible();
  });
});

test('Energia: storico reale, tariffa e validazione contatori distinti',async({page})=>{
  const original=await card(page).evaluate(c=>localStorage.getItem('hki-energy-v1:'+c._hass.user.id));
  try{
    await open(page,'openEnergyCenter');const energy=card(page).getByRole('dialog',{name:'Energia',exact:true});
    await expect(energy.locator('.energy-stat')).toHaveCount(4);
    await expect(energy.locator('.energy-history')).not.toContainText('Caricamento');
    await energy.getByRole('button',{name:'Configura',exact:true}).click();const dlg=card(page).getByRole('dialog',{name:'Configura energia'});
    await dlg.getByLabel('Consumo da inizio giornata').selectOption('sensor.hki_lab_energy_daily');
    await dlg.getByLabel('Consumo da inizio mese').selectOption('sensor.hki_lab_energy_daily');
    await dlg.getByRole('button',{name:'Salva',exact:true}).click();await expect(dlg.locator('.editor-error')).toContainText('distinti');
    await dlg.getByLabel('Consumo da inizio mese').selectOption('sensor.hki_lab_energy_monthly');
    await dlg.getByLabel('Tariffa variabile EUR/kWh',{exact:true}).fill('0.28');await dlg.getByRole('button',{name:'Salva',exact:true}).click();
    await expect(energy).toContainText('0,28');await page.keyboard.press('Escape');
  }finally{
    await card(page).evaluate((c,v)=>{const key='hki-energy-v1:'+c._hass.user.id;if(v===null)localStorage.removeItem(key);else localStorage.setItem(key,v);},original);
  }
});

test('Backup JSON reale e rifiuto importazione invalida senza perdita dati',async({page})=>{
  const before=await ws(page,{type:'hki_lab/backup/get'});
  await open(page,'openBackup');const dlg=card(page).getByRole('dialog',{name:'Backup e ripristino'});
  const download=page.waitForEvent('download');await dlg.getByRole('button',{name:'Esporta JSON',exact:true}).click();
  const fs=require('node:fs');const data=JSON.parse(fs.readFileSync(await(await download).path(),'utf8'));
  expect(data).toEqual(before);expect(Object.keys(data).sort()).toEqual(['version','views']);
  await expect(ws(page,{type:'hki_lab/backup/restore',backup:{version:999,views:{}}})).rejects.toBeTruthy();
  expect(await ws(page,{type:'hki_lab/backup/get'})).toEqual(before);
});

module.exports={temporaryPage,state,service};

test('Demo: anteprime statiche caricate anche dopo lo scorrimento',async({page})=>{
  await page.goto(baseURL+'/hki-lab/demo');await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded&&(c._nativeTiles||[]).every(t=>!!t.card||t.failed))).toBeTruthy();
  const cameras=card(page).locator('hui-picture-entity-card');expect(await cameras.count()).toBeGreaterThanOrEqual(2);
  for(const camera of await cameras.all()){
    await camera.scrollIntoViewIfNeeded();
    await expect.poll(()=>camera.locator('img').evaluateAll(imgs=>imgs.some(img=>img.complete&&img.naturalWidth>0))).toBeTruthy();
  }
});
