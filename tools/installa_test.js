/* Invito "Aggiungi alla Home" nei vari browser (user agent e richiesta di installazione simulati).
 * Usage: node tools/installa_test.js [outDir]   (serve playwright) */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = process.argv[2] || '/tmp/bt-installa';
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, req.url.split('?')[0].replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const URL_ = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const open = async (ua, { w = 390, h = 844, init, touch = true } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, userAgent: ua, isMobile: touch, hasTouch: touch, deviceScaleFactor: 2 });
    const page = await ctx.newPage(); page.errors = [];
    page.on('pageerror', (e) => page.errors.push(String(e)));
    await page.addInitScript(() => { window.__noSW = true; });
    if (init) await page.addInitScript(init);
    await page.clock.install();
    await ready(page);
    return page;
  };
  const ready = async (page) => {
    await page.goto(URL_);
    for (let i = 0; i < 100 && !(await page.evaluate(() => window.__bt && window.__bt.screen === 'home')); i++) await page.clock.runFor(200);
  };
  const visible = (page) => page.isVisible('#aggiungi');
  const fire = (page, outcome) => page.evaluate((o) => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; }; e.userChoice = Promise.resolve({ outcome: o });
    window.dispatchEvent(e);
  }, outcome);
  const shot = async (page, n) => { await page.clock.runFor(1500); await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
  const done = async (page, name) => { assert.deepStrictEqual(page.errors, []); await page.context().close(); console.log('ok', name); };

  let p = await open(IPHONE);
  await p.clock.runFor(4500); assert(await visible(p)); assert(await p.evaluate(() => document.querySelector('.home-row').getBoundingClientRect().bottom <= document.querySelector('#aggiungi').getBoundingClientRect().top), 'non copre i pulsanti');
  await shot(p, 'iphone_invito');
  await p.click('#aggiungi-si'); assert.match(await p.innerText('#passi'), /Condividi/); await shot(p, 'iphone_passi');
  await p.click('#passi-close'); await p.clock.runFor(500); await p.waitForTimeout(400);
  await p.click('#aggiungi-no'); assert(!(await visible(p)));
  await ready(p); await p.clock.runFor(6000); assert(!(await visible(p)), 'zitto dopo la X');
  await p.click('#btn-rules'); await p.waitForTimeout(400); await p.locator('#rules-aggiungi').scrollIntoViewIfNeeded(); await shot(p, 'iphone_info');
  await p.click('#rules-aggiungi'); await p.waitForTimeout(400); assert(await p.isVisible('#passi')); assert(!(await p.isVisible('#rules-close')));
  await p.evaluate(() => { const k = 'briscolaTernana.v1', s = JSON.parse(localStorage[k]); s.casa -= 30 * 864e5; localStorage[k] = JSON.stringify(s); });
  await ready(p); await p.clock.runFor(6000); assert(await visible(p), 'torna dopo 30 giorni');
  await done(p, 'iPhone');

  const K = 'briscolaTernana.v1';
  const related = () => { navigator.getInstalledRelatedApps = async () => (localStorage.installed ? [{ platform: 'webapp' }] : []); };
  p = await open(ANDROID, { init: related });
  await p.clock.runFor(4500); assert(await visible(p), 'compare subito, senza la richiesta di Chrome'); await shot(p, 'android_invito');
  await p.click('#aggiungi-si'); assert.match(await p.innerText('#passi'), /menu del browser/); await p.waitForTimeout(400); await p.click('#passi-close'); await p.waitForTimeout(400);
  await fire(p, 'accepted'); await p.click('#aggiungi-si'); await p.waitForTimeout(100);
  assert.strictEqual(await p.evaluate(() => window.__prompted), 1); assert(!(await visible(p)));
  await p.evaluate(() => { localStorage.installed = 1; }); await ready(p); await p.clock.runFor(6000); assert(!(await visible(p)), 'installata: niente invito nel browser');
  await p.evaluate(() => { localStorage.removeItem('installed'); }); await ready(p); await p.clock.runFor(6000); assert(await visible(p), 'tolta dalla Home: torna');
  await p.click('#aggiungi-no'); await ready(p); await p.clock.runFor(6000); assert(!(await visible(p)), 'zitto dopo la X');
  await p.evaluate((k) => { const s = JSON.parse(localStorage[k]); s.casa = Date.now() + 3650 * 864e5; localStorage[k] = JSON.stringify(s); }, K);
  await ready(p); await p.clock.runFor(6000); assert(await visible(p), 'vecchio silenzio di 10 anni annullato');
  await done(p, 'Android, Chrome');

  p = await open(ANDROID, { init: () => { delete Navigator.prototype.getInstalledRelatedApps; } });
  await p.clock.runFor(4500); assert(await visible(p)); await fire(p, 'dismissed'); await p.click('#aggiungi-si'); await p.waitForTimeout(100);
  await ready(p); await p.clock.runFor(6000); assert(!(await visible(p)), 'zitto dopo il rifiuto');
  await done(p, 'Android, altri browser');

  p = await open(ANDROID + ' Instagram 400.0.0.0 Android');
  await p.clock.runFor(4500); assert(await visible(p)); await p.click('#aggiungi-si'); assert.match(await p.innerText('#passi'), /Apri in Chrome/); await shot(p, 'instagram_android_passi');
  await done(p, 'Instagram Android');

  p = await open(IPHONE + ' Instagram 400.0.0.0', { w: 320, h: 568 });
  await p.clock.runFor(4500); assert(await visible(p)); await shot(p, 'piccolo_invito');
  await p.click('#aggiungi-si'); assert.match(await p.innerText('#passi'), /browser esterno/);
  await done(p, 'Instagram iPhone, schermo piccolo');

  p = await open(IPHONE, { init: () => Object.defineProperty(navigator, 'standalone', { value: true }) });
  await p.clock.runFor(6000); assert(!(await visible(p))); assert(await p.evaluate(() => document.querySelector('#rules-aggiungi').hidden));
  await done(p, 'già installata');

  p = await open(ANDROID.replace('Android 15; Pixel 9', 'x86_64').replace(' Mobile', ''), { w: 1280, h: 800, touch: false });
  await fire(p, 'accepted'); await p.clock.runFor(4000); assert(!(await visible(p)), 'niente invito sul computer');
  await done(p, 'computer');

  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
