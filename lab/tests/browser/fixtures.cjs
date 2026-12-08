const {test:base, expect, chromium} = require('@playwright/test');
const path = require('node:path');
const fs=require('node:fs'),crypto=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../../seed/www/hki-lab-card.js'),'utf8');
const sourceClass=new Function('HTMLElement','customElements',source+'\nreturn HkiLabCard;')(class {},{get:()=>undefined,define:()=>{}});
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const expectedClassHash=hash(sourceClass.toString());
const baseURL = process.env.HKI_BASE_URL || 'http://localhost:8124';
const authDir=process.env.HKI_AUTH_DIR || path.join(require('node:os').tmpdir(),'hki-playwright-auth-r36');
const redact = value => String(value).replace(/([?&](?:token|authSig|access_token)=)[^&\s"<>]+/gi,'$1[REDACTED]');
if (!['localhost','127.0.0.1'].includes(new URL(baseURL).hostname)) throw Error('Collaudo consentito solo sul laboratorio locale.');
const test = base.extend({
  context: async ({viewport,isMobile,hasTouch}, use) => {
    const context = await chromium.launchPersistentContext(authDir, {
      channel: process.env.HKI_BROWSER_CHANNEL || 'chrome', headless: process.env.HKI_HEADED !== '1', viewport, isMobile, hasTouch,
      serviceWorkers:'allow', locale:'it-IT', timezoneId:'Europe/Rome',
    });
    context.setDefaultTimeout(10000);
    context.setDefaultNavigationTimeout(30000);
    // Persistent profiles can cache the old module URL (?v=36) across a hotfix.
    await context.route('**/local/hki-lab-card.js*', async route => {
      const response=await route.fetch({url:baseURL+'/local/hki-lab-card.js?hki-test='+Date.now()});
      await route.fulfill({status:response.status(),contentType:'text/javascript; charset=utf-8',body:await response.text(),headers:{'cache-control':'no-store'}});
    });
    try { await use(context); } finally { await context.close(); }
  },
  page: async ({context}, use, info) => {
    const page = await context.newPage();
    const client=await context.newCDPSession(page);
    await client.send('Network.setCacheDisabled',{cacheDisabled:true});
    await client.send('Network.setBypassServiceWorker',{bypass:true});
    const errors = [], failedRequests = [], httpErrors=[];
    page.on('pageerror', e => errors.push(redact(e.stack || e.message)));
    page.on('console', m => {if(m.type()==='error') errors.push(redact(m.text()));});
    page.on('requestfailed', r => {
      if(!r.failure()?.errorText.includes('ERR_ABORTED')) failedRequests.push({path:new URL(r.url()).pathname,error:r.failure()?.errorText});
    });
    page.on('response', r=>{if(r.status()>=400)httpErrors.push({path:new URL(r.url()).pathname,status:r.status()});});
    await page.goto(baseURL+'/hki-lab/home');
    await expect(page.locator('hki-lab-card')).toBeVisible({timeout:30000});
    await expect.poll(() => page.locator('hki-lab-card').evaluate(c => c._layoutLoaded && !!c._hass?.user)).toBeTruthy();
    expect(hash(await page.locator('hki-lab-card').evaluate(c=>c.constructor.toString())), 'Il browser deve caricare la stessa card presente in lab/seed, senza cache precedente.').toBe(expectedClassHash);
    await expect.poll(() => page.locator('hki-lab-card').evaluate(c => !!c._hass.states['input_boolean.lab_living_room'])).toBeTruthy();
    try { await use(page); expect(errors.filter(e=>e.includes('/local/hki-lab-card.js')||e.includes('start_stream_failed'))).toEqual([]); }
    finally {
      // Only diagnostic messages; no headers, WebSocket frames, auth state or HAR.
      await info.attach('browser-diagnostics', {body:JSON.stringify({errors,failedRequests,httpErrors},null,2),contentType:'application/json'});
      if(info.status !== info.expectedStatus && !page.isClosed()) await page.screenshot({path:info.outputPath('failure.png'),fullPage:true});
      await page.close();
    }
  },
});
const card = page => page.locator('hki-lab-card');
const ws = (page, message) => card(page).evaluate((c,m) => c._hass.callWS(m),message);
const open = (page, method) => card(page).evaluate((c,m) => c[m](),method);
module.exports = {test, expect, card, ws, open, baseURL,authDir};
