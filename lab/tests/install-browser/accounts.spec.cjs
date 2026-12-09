const {test,expect}=require('@playwright/test');
const {session,ws,installBaseURL}=require('../ha-session.cjs');
const {assertRenderedCard}=require('../package-state.cjs');
const card=page=>page.locator('hki-lab-card');
const load=async page=>{await page.goto(installBaseURL+'/hki-beta-r36/home');await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded)).toBeTruthy();await assertRenderedCard(page);};

test('Due account autenticati: preferiti e layout personali isolati, persistenza e permessi reali',async({},info)=>{
 const owner=await session({info});let member;
 try{
  member=await session({role:'member',info});
  const identities=await Promise.all([owner.page,member.page].map(p=>p.evaluate(()=>{const u=document.querySelector('home-assistant').hass.user;return{id:u.id,is_admin:u.is_admin,name:u.name};})));
  expect(identities[0].is_admin).toBe(true);expect(identities[1].is_admin).toBe(false);expect(identities[1].name).toBe('HKI Collaudo');expect(identities[0].id).not.toBe(identities[1].id);
  await load(owner.page);await load(member.page);
  const get=page=>ws(page,{type:'hki_lab/layout/get',view:'home'});
  const before=await Promise.all([owner.page,member.page].map(get));
  try{
   for(const size of [{width:1440,height:1000},{width:820,height:1180},{width:390,height:844}]){
    await member.page.setViewportSize(size);await load(member.page);
    await card(member.page).evaluate(c=>c.openFavorites());
    const favorites=card(member.page).getByRole('dialog',{name:'Preferiti personali'});
    await favorites.locator('select').selectOption('light.bed_light');await favorites.getByRole('button',{name:'Aggiungi',exact:true}).click();
    await favorites.getByRole('button',{name:'Salva preferiti',exact:true}).click();
    expect((await get(member.page)).favorites).toContain('light.bed_light');expect((await get(owner.page)).favorites).toEqual(before[0].favorites);
    await card(member.page).evaluate(c=>c.openLayoutEditor(true));
    const editor=card(member.page).getByRole('dialog',{name:/Layout personale/});
    await editor.locator('.layout-list .layout-section').first().getByRole('button',{name:'Modifica sezione',exact:true}).click();
    const edit=card(member.page).getByRole('dialog',{name:'Modifica sezione',exact:true});
    const title='Personale HKI Collaudo '+size.width;
    await edit.getByLabel('Titolo',{exact:true}).fill(title);await edit.getByRole('button',{name:'Applica',exact:true}).click();
    await editor.getByRole('button',{name:'Salva dashboard',exact:true}).click();
    await member.page.reload();await expect(card(member.page).getByRole('heading',{name:title,exact:true})).toBeVisible();
    const after=await get(member.page),admin=await get(owner.page);
    expect(after.personal.sections[0].title).toBe(title);expect(after.sections).toEqual(before[1].sections);expect(admin.personal).toEqual(before[0].personal);expect(admin.sections).toEqual(before[0].sections);
    await card(member.page).evaluate(c=>c.openLayoutEditor());
    await expect(card(member.page).getByRole('dialog',{name:/Dashboard condivisa/})).toHaveCount(0);
   }
   const denied=[
    {type:'hki_lab/layout/save',view:'home',revision:before[1].revision,sections:[]},
    {type:'hki_lab/pages/manage',operation:'create',name:'Forbidden'},
    {type:'hki_lab/backup/get'},
    {type:'hki_lab/setup/create',areas:[],create_home:true},
   ];
   for(const message of denied)await expect(ws(member.page,message)).rejects.toThrow(/unauthorized/);
   const current=await get(member.page);
   await expect(ws(member.page,{type:'hki_lab/personal/manage',operation:'save',view:'home',revision:current.personal.revision,sections:[{type:'native',title:'Forbidden',items:[{entity:'light.bed_light',native_type:'tile'}]}]})).rejects.toThrow(/administrator/);
   await info.attach('real-account-isolation',{body:JSON.stringify({authenticated:true,distinctUsers:true,memberAdmin:false,viewports:[1440,820,390],favoritesIsolated:true,personalLayoutPersists:true,sharedLayoutPreserved:true,serverDenials:denied.length+1}),contentType:'application/json'});
  }finally{
   const current=await get(member.page);
   await ws(member.page,{type:'hki_lab/personal/manage',operation:'favorites',favorites:before[1].favorites});
   await ws(member.page,{type:'hki_lab/personal/manage',operation:before[1].personal.sections===null?'reset':'save',view:'home',revision:current.personal.revision,...(before[1].personal.sections===null?{}:{sections:before[1].personal.sections})});
   expect((await get(member.page)).personal.sections).toEqual(before[1].personal.sections);
   expect((await get(owner.page)).personal).toEqual(before[0].personal);
  }
 }finally{if(member)await member.context.close();await owner.context.close();}
});
