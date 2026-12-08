const {test,expect,card,ws,baseURL}=require('./fixtures.cjs');
const {chooseTheme}=require('./theme-helpers.cjs');
const {remember,forget}=require('../owned-data.cjs');
const AxeBuilder=require('@axe-core/playwright').default;

test('Mushroom esplicita: contrasto nei sei temi e audit integrale della compatibilità',async({page},info)=>{
  test.setTimeout(180000);
  const original=await card(page).evaluate(c=>c._hass.selectedTheme);
  await page.goto(baseURL+'/hki-lab/demo');await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded)).toBeTruthy();
  const sections=await card(page).evaluate(c=>c.defaultSections().map(s=>{
    if(!c.accessibleKind(s.type))return s;
    const entries=(s.items||[]).map(e=>({...e,renderer:!e.renderer||e.renderer==='auto'?'mushroom':e.renderer}));
    return {...s,renderer:s.renderer==='bubble'?'bubble':'mushroom',items:s.renderer==='bubble'?s.items:entries};
  }));
  const before=await ws(page,{type:'hki_lab/layout/get',view:'menu'});
  const made=await ws(page,{type:'hki_lab/pages/manage',operation:'create',name:'Collaudo automatico '+Date.now(),icon:'mdi:test-tube'});
  const temp=made.pages.find(p=>!before.pages.some(old=>old.id===p.id));remember('page',temp.id,temp.name);
  const reports=[];
  try{
    await ws(page,{type:'hki_lab/layout/save',view:temp.id,revision:0,sections});
    for(const theme of ['HKI Air','HKI Obsidian','HKI Glass'])for(const dark of [false,true]){
      await chooseTheme(page,theme,dark,'/hki-lab/menu?hki_page='+temp.id);
      await expect.poll(()=>card(page).evaluate(c=>(c._nativeTiles||[]).every(t=>!!t.card||t.failed))).toBeTruthy();
      await expect(card(page).locator('mushroom-climate-card')).toHaveCount(2);
      const data=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
      const violations=data.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.filter(n=>JSON.stringify(n.target).includes('hki-lab-card')).map(n=>({target:n.target,failureSummary:n.failureSummary}))})).filter(v=>v.nodes.length);
      reports.push({theme,dark,conformant:!violations.length,violations});
      await info.attach(theme+'-'+(dark?'dark':'light')+'-mushroom-audit',{body:JSON.stringify(reports.at(-1),null,2),contentType:'application/json'});
      expect(violations.filter(v=>v.id==='color-contrast')).toEqual([]);
      // The untouched optional renderer is audited and its defects remain in evidence.
      // This verifies the contrast fix, not a false WCAG certification of Mushroom.
      const unexpected=violations.filter(v=>v.id!=='button-name'||v.nodes.some(n=>!JSON.stringify(n.target).includes('mushroom-')));
      expect(unexpected).toEqual([]);
    }
  }finally{
    await info.attach('mushroom-compatibility',{body:JSON.stringify(reports,null,2),contentType:'application/json'});
    await ws(page,{type:'hki_lab/pages/manage',operation:'delete',page_id:temp.id});forget(temp.id);
    await chooseTheme(page,original.theme,original.dark);
  }
});

test('Popup accessibile: controlli semantici, tastiera e rilascio riferimenti',async({page})=>{
  const before=await card(page).evaluate(c=>['_advancedTiles','_extraTiles','_specialTiles','_nativeTiles'].map(k=>(c[k]||[]).length));
  for(let i=0;i<5;i++){
    await card(page).evaluate(c=>c.openDevicePopup('light',{entity:'light.bed_light'},'auto',c._profileBtn));
    const dlg=card(page).getByRole('dialog',{name:'Bed Light',exact:true});
    await expect(dlg.locator('[data-renderer="accessible"]')).toBeVisible();
    await expect(dlg.getByRole('slider',{name:'Luminosità',exact:true})).toBeEnabled();
    await page.keyboard.press('Escape');
  }
  await expect.poll(()=>card(page).evaluate(c=>['_advancedTiles','_extraTiles','_specialTiles','_nativeTiles'].map(k=>(c[k]||[]).length))).toEqual(before);
});
