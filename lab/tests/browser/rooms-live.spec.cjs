const {test,expect,card,ws,baseURL}=require('./fixtures.cjs');
const {remember,forget}=require('../owned-data.cjs');

test('Stanze reali HA: aree con entità Demo assegnate, generazione UI e ripristino',async({page},info)=>{
  test.setTimeout(120000);
  const before=await ws(page,{type:'hki_lab/layout/get',view:'home'});
  const demo=(await ws(page,{type:'hki_lab/layout/get',view:'demo'})).demo_entities;
  const registry=await ws(page,{type:'config/entity_registry/list'});
  const groups=[['light.bed_light','cover.living_room_window'],['climate.hvac','sensor.outside_humidity']];
  for(const id of groups.flat()){expect(demo).toContain(id);expect(registry.find(e=>e.entity_id===id)?.platform).toBe('demo');}
  const areas=[],createdPages=[];
  try{
    for(const [index,entities]of groups.entries()){
      const name='Collaudo area R36 '+Date.now()+' '+(index?'B':'A');
      const area=await ws(page,{type:'config/area_registry/create',name});
      const saved=entities.map(entity=>{const e=registry.find(e=>e.entity_id===entity);return{entity,area_id:e.area_id||null,name:e.name||null};});
      const own={...area,name,entities:saved};areas.push(own);remember('area',area.area_id,name,{entities:saved});
      // HA 2026.12 requires an explicit entity name for an entity-level area override.
      for(const entity of entities)await ws(page,{type:'config/entity_registry/update',entity_id:entity,name:registry.find(e=>e.entity_id===entity).name||entity,area_id:area.area_id});
    }
    await card(page).evaluate(c=>c.loadLayout(true));
    await card(page).evaluate(c=>c.openAreaGenerator(()=>{}));
    const dlg=card(page).getByRole('dialog',{name:'Genera pagine delle stanze'});
    for(const box of await dlg.getByRole('checkbox').all())if(await box.isEnabled())await box.uncheck();
    for(const area of areas)await dlg.getByLabel(new RegExp('^'+area.name)).check();
    await dlg.getByRole('button',{name:'Crea pagine',exact:true}).click();await expect(dlg).toBeHidden();
    const after=await ws(page,{type:'hki_lab/layout/get',view:'home'});
    createdPages.push(...after.pages.filter(p=>areas.some(a=>a.area_id===p.area_id)));
    expect(createdPages).toHaveLength(2);
    for(const p of createdPages)remember('page',p.id,p.name);
    expect(after.sections).toEqual(before.sections);expect(after.revision).toBe(before.revision);
    expect(after.pages.filter(p=>!createdPages.some(c=>c.id===p.id))).toEqual(before.pages);
    for(const p of createdPages){
      await page.goto(baseURL+'/hki-lab/menu?hki_page='+p.id);
      await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded&&c.layoutKey())).toBe(p.id);
      await expect(card(page).locator('.hki-section')).toHaveCount(2);
      const entityIds=await card(page).evaluate(c=>c._savedSections.flatMap(s=>(s.items||s.entities||[]).map(e=>typeof e==='string'?e:e.entity)));
      expect(entityIds.sort()).toEqual(areas.find(a=>a.area_id===p.area_id).entities.map(e=>e.entity).sort());
    }
    const repeated=await ws(page,{type:'hki_lab/pages/from_areas',areas:areas.map(a=>a.area_id)});
    expect(repeated.pages.filter(p=>areas.some(a=>a.area_id===p.area_id))).toHaveLength(2);
    await info.attach('live-room-generation',{body:JSON.stringify({areas:2,assignedDemoEntities:groups.flat(),pages:2,sharedHomePreserved:true,duplicatePages:false}),contentType:'application/json'});
  }finally{
    for(const p of createdPages){await ws(page,{type:'hki_lab/pages/manage',operation:'delete',page_id:p.id});forget(p.id);}
    // Recover generated pages even if an assertion failed before journaling them.
    const state=await ws(page,{type:'hki_lab/layout/get',view:'home'});
    for(const p of state.pages.filter(p=>areas.some(a=>a.area_id===p.area_id)))await ws(page,{type:'hki_lab/pages/manage',operation:'delete',page_id:p.id});
    for(const area of areas){
      for(const saved of area.entities)await ws(page,{type:'config/entity_registry/update',entity_id:saved.entity,area_id:saved.area_id,name:saved.name});
      await ws(page,{type:'config/area_registry/delete',area_id:area.area_id});forget(area.area_id);
    }
    const end=await ws(page,{type:'hki_lab/layout/get',view:'home'});expect(end.pages).toEqual(before.pages);
  }
});
