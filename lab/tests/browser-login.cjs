// Dedicated local browser profile. Never copies tokens into test artifacts.
const {chromium} = require('@playwright/test');
const path = require('node:path');
const fs = require('node:fs');
(async () => {
  const profile = process.env.HKI_AUTH_DIR || path.join(require('node:os').tmpdir(), 'hki-playwright-auth-r36');
  fs.mkdirSync(profile, {recursive: true});
  const context = await chromium.launchPersistentContext(profile, {
    channel: process.env.HKI_BROWSER_CHANNEL || 'chrome', headless: false, viewport: {width: 1440, height: 1000},
  });
  const page = context.pages()[0] || await context.newPage();
  const base=new URL(process.env.HKI_BASE_URL || 'http://localhost:8124');
  if(!['localhost','127.0.0.1'].includes(base.hostname))throw Error('Accesso consentito solo al laboratorio locale.');
  await page.goto(new URL('/hki-lab/home',base).href);
  console.log('Accedere manualmente nella finestra Chrome di Playwright. Nessuna credenziale viene richiesta in chat.');
  await page.locator('hki-lab-card').waitFor({state:'attached', timeout:0});
  await page.waitForFunction(() => {
    const find = r => [...r.querySelectorAll('*')].flatMap(e => [e, ...(e.shadowRoot ? find(e.shadowRoot) : [])]);
    return find(document).some(e => e.localName === 'hki-lab-card' && e._hass?.user);
  }, null, {timeout: 0});
  console.log('LOGIN_OK: profilo locale pronto per il collaudo.');
  await context.close();
})().catch(err => {console.error(err.message); process.exitCode = 1;});
