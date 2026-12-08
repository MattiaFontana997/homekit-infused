const {test,expect,card,open,baseURL}=require('./fixtures.cjs');
const AxeBuilder=require('@axe-core/playwright').default;

test('Accessibilità dei pannelli HKI e dei campi di configurazione',async({page},info)=>{
  test.setTimeout(120000);
  const found=[];
  for(const method of ['openSettingsCenter','openPreferences','openDeviceSearch','openHealthCenter','openEnergyCenter','openFavorites','openDependencies','openAdvancedScheduler','openScheduler','openPageManager','openHeaderSettings','openBackup','openFirstSetup']){
    await open(page,method);
    const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
    const violations=audit.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.filter(n=>JSON.stringify(n.target).includes('hki-lab-card')).map(n=>n.target)})).filter(v=>v.targets.length);
    if(violations.length)found.push({method,violations});
    await page.keyboard.press('Escape');
  }
  await info.attach('panel-a11y',{body:JSON.stringify(found,null,2),contentType:'application/json'});
  expect(found.flatMap(p=>p.violations.filter(v=>['critical','serious'].includes(v.impact)).map(v=>({panel:p.method,id:v.id,count:v.targets.length})))).toEqual([]);
});

test('Prestazioni Demo: tempo card pronta, long task, CLS e stabilità del DOM',async({page},info)=>{
  await page.addInitScript(()=>{
    window.__hkiPerf={longTasks:[],cls:0,lcp:0};
    new PerformanceObserver(list=>{for(const e of list.getEntries())window.__hkiPerf.longTasks.push(e.duration);}).observe({type:'longtask',buffered:true});
    new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.__hkiPerf.cls+=e.value;}).observe({type:'layout-shift',buffered:true});
    new PerformanceObserver(list=>{for(const e of list.getEntries())window.__hkiPerf.lcp=e.startTime;}).observe({type:'largest-contentful-paint',buffered:true});
  });
  await page.goto(baseURL+'/hki-lab/demo');
  await expect.poll(()=>card(page).evaluate(c=>c._layoutLoaded&&(c._nativeTiles||[]).every(t=>!!t.card||t.failed))).toBeTruthy();
  const before=await card(page).evaluate(c=>({readyMs:performance.now(),nodes:c.shadowRoot.querySelectorAll('*').length,managed:c._nativeTiles.length}));
  for(let i=0;i<5;i++){await open(page,'openPreferences');await page.keyboard.press('Escape');}
  await expect(card(page).locator('dialog')).toHaveCount(0);
  const after=await card(page).evaluate(c=>({nodes:c.shadowRoot.querySelectorAll('*').length,managed:c._nativeTiles.length,performance:window.__hkiPerf,heap:performance.memory?.usedJSHeapSize}));
  await info.attach('performance-metrics',{body:JSON.stringify({before,after},null,2),contentType:'application/json'});
  expect(after.nodes).toBe(before.nodes);expect(after.managed).toBe(before.managed);
  expect(before.readyMs).toBeLessThan(10000);
  await page.screenshot({path:info.outputPath('demo-viewport.png')});
});
