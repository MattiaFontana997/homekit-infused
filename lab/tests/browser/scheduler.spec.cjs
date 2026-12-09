const {test,expect,card,ws,open,baseURL,authDir}=require('./fixtures.cjs');
const {chromium}=require('@playwright/test');
const path=require('node:path');
const {remember,forget}=require('../owned-data.cjs');
const {monitorContext}=require('../browser-diagnostics.cjs');

test('Azioni rapide: crea, esegui su booleano simulato e rimuovi solo il dato di test',async({page})=>{
  const entity='input_boolean.lab_kitchen',name='Collaudo rapido '+Date.now();
  const original=await card(page).evaluate((c,id)=>c._hass.states[id].state,entity);
  let actionId;
  try{
    await card(page).evaluate(c=>c.editQuickAction(null));const dlg=card(page).getByRole('dialog',{name:'Nuova azione rapida'});
    await dlg.getByLabel('Nome',{exact:true}).fill(name);
    await dlg.getByLabel('Chiedi conferma prima di eseguire',{exact:true}).uncheck();
    await dlg.getByLabel('Dispositivo / scena / script').selectOption(entity);
    await dlg.getByLabel('Azione').selectOption(original==='on'?'turn_off':'turn_on');
    await dlg.getByRole('button',{name:'Salva azione',exact:true}).click();
    await expect(dlg).toBeHidden();
    const data=await ws(page,{type:'hki_lab/layout/get',view:'home'});actionId=data.quick_actions.find(a=>a.name===name)?.id;expect(actionId).toBeTruthy();
    remember('quick',actionId,name);
    await card(page).getByRole('button',{name,exact:true}).click();
    await expect.poll(()=>card(page).evaluate((c,id)=>c._hass.states[id].state,entity)).toBe(original==='on'?'off':'on');
    await expect(card(page).locator('.quick-feedback').filter({hasText:'1 comandi inviati'})).toBeVisible();
  }finally{
    if(actionId){await ws(page,{type:'hki_lab/quick/manage',operation:'delete',action_id:actionId});forget(actionId);}
    await card(page).evaluate((c,{entity,original})=>c._hass.callService('input_boolean',original==='on'?'turn_on':'turn_off',{entity_id:entity}),{entity,original});
  }
});

test('Scheduler avanzato: evento reale a browser chiuso e ripristino',async({page,context},info)=>{
  test.skip(info.project.name!=='desktop','L’evento server reale viene eseguito una volta; UI verificata su tutti i viewport.');
  test.setTimeout(150000);
  const entity='input_boolean.lab_bedroom',name='Collaudo scheduler '+Date.now();
  const original=await card(page).evaluate((c,id)=>c._hass.states[id].state,entity);
  const at=new Date(Math.ceil((Date.now()+15000)/60000)*60000);
  const time=new Intl.DateTimeFormat('it-IT',{timeZone:'Europe/Rome',hour:'2-digit',minute:'2-digit',hour12:false}).format(at);
  let scheduleId,observer,observerContext;
  const reopen=async()=>{
    observerContext=await chromium.launchPersistentContext(authDir,{channel:'chrome',headless:true});
    for(const restored of observerContext.pages())await restored.goto('about:blank');
    monitorContext(observerContext,{info,label:'scheduler-observer'});
    observer=await observerContext.newPage();await observer.goto(baseURL+'/hki-lab/home');
    await expect.poll(()=>card(observer).evaluate(c=>!!c._hass?.user)).toBeTruthy();return observer;
  };
  try{
    await open(page,'openAdvancedScheduler');await card(page).getByRole('button',{name:'Nuovo programma',exact:true}).click();
    const dlg=card(page).getByRole('dialog',{name:'Nuovo programma',exact:true});
    await dlg.getByLabel('Nome',{exact:true}).fill(name);await dlg.getByLabel('Orario (per trigger orario)',{exact:true}).fill(time);
    await dlg.getByLabel('Dispositivo').selectOption(entity);await dlg.getByLabel('Azione').selectOption(original==='on'?'turn_off':'turn_on');
    await dlg.getByRole('button',{name:'Salva programma',exact:true}).click();await expect(dlg).toBeHidden();
    scheduleId=(await ws(page,{type:'hki_lab/schedules/get'})).schedules.find(s=>s.name===name)?.id;expect(scheduleId).toBeTruthy();
    remember('schedule',scheduleId,name);
    await info.attach('scheduled-event',{body:JSON.stringify({time,zone:'Europe/Rome',browserClosed:true}),contentType:'application/json'});
    await context.unrouteAll({behavior:'wait'});await context.close();
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,at.getTime()-Date.now()+4000)));
    await reopen();
    await expect.poll(()=>card(observer).evaluate((c,id)=>c._hass.states[id].state,entity)).toBe(original==='on'?'off':'on');
  }finally{
    if(!observer){if(!page.isClosed())observer=page;else await reopen();}
    if(scheduleId){await ws(observer,{type:'hki_lab/schedules/manage',operation:'delete',schedule_id:scheduleId});forget(scheduleId);}
    await card(observer).evaluate((c,{entity,original})=>c._hass.callService('input_boolean',original==='on'?'turn_on':'turn_off',{entity_id:entity}),{entity,original});
    if(observerContext)await observerContext.close();
  }
});
