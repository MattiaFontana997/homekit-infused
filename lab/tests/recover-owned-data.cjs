const {chromium,expect}=require('@playwright/test');
const {read,forget}=require('./owned-data.cjs');
const path=require('node:path'),os=require('node:os');
(async()=>{
 const records=read();if(!records.length){console.log('Nessun dato temporaneo da recuperare.');return;}
 const context=await chromium.launchPersistentContext(process.env.HKI_AUTH_DIR||path.join(os.tmpdir(),'hki-playwright-auth-r36'),{channel:'chrome',headless:true});
 try{
  const page=await context.newPage();await page.goto('http://localhost:8124/hki-lab/home');const card=page.locator('hki-lab-card');await card.waitFor();
  await expect.poll(()=>card.evaluate(c=>!!c._hass?.user)).toBeTruthy();
  for(const record of records){
   await card.evaluate(async(c,r)=>{
    const data=await c._hass.callWS({type:'hki_lab/layout/get',view:'home'});
    if(r.kind==='page'){
     const page=data.pages.find(p=>p.id===r.id);
     if(page&&page.name===r.name&&/^Collaudo (automatico \d+|area R36 \d+ [AB])$/.test(r.name))await c._hass.callWS({type:'hki_lab/pages/manage',operation:'delete',page_id:r.id});
     else if(page)throw Error('Nome pagina non corrispondente al journal: nessuna rimozione');
    }else if(r.kind==='quick'){
     const action=data.quick_actions.find(a=>a.id===r.id);
     if(action&&action.name===r.name&&/^Collaudo rapido \d+$/.test(r.name))await c._hass.callWS({type:'hki_lab/quick/manage',operation:'delete',action_id:r.id});
     else if(action)throw Error('Nome azione non corrispondente al journal');
    }else if(r.kind==='schedule'){
     const schedules=await c._hass.callWS({type:'hki_lab/schedules/get'});const s=schedules.schedules.find(s=>s.id===r.id);
     if(s&&s.name===r.name&&/^Collaudo scheduler \d+$/.test(r.name))await c._hass.callWS({type:'hki_lab/schedules/manage',operation:'delete',schedule_id:r.id});
     else if(s)throw Error('Nome programma non corrispondente al journal');
    }else if(r.kind==='area'){
     const areas=await c._hass.callWS({type:'config/area_registry/list'}),area=areas.find(a=>a.area_id===r.id);
     if(area&&area.name===r.name&&/^Collaudo area R36 \d+ [AB]$/.test(r.name)){
      const demo=await c._hass.callWS({type:'hki_lab/layout/get',view:'demo'});
      const entries=await c._hass.callWS({type:'config/entity_registry/list'});
      if(entries.some(e=>e.area_id===r.id&&!(r.entities||[]).some(s=>s.entity===e.entity_id)))throw Error('Area di test modificata da altri: recupero fermato');
      for(const saved of r.entities||[]){
       if(!demo.demo_entities.includes(saved.entity))throw Error('Entità non Demo nel journal');
       const entry=entries.find(e=>e.entity_id===saved.entity);
       if(entry?.area_id===r.id)await c._hass.callWS({type:'config/entity_registry/update',entity_id:saved.entity,area_id:saved.area_id,...('name'in saved?{name:saved.name}:{})});
      }
      await c._hass.callWS({type:'config/area_registry/delete',area_id:r.id});
     }else if(area)throw Error('Nome area non corrispondente al journal');
    }else throw Error('Tipo journal non riconosciuto');
   },record);
   forget(record.id);console.log('Ripulito dato di collaudo:',record.kind,record.id);
  }
 }finally{await context.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
