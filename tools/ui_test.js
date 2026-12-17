/*
 * Headless browser test + preview screenshots.
 * Usage: node tools/ui_test.js [outDir] [--port 8765] [--only play|shots]
 * Requires: playwright (global) and Google Chrome at /usr/bin/google-chrome; serves the repo itself.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const http = require('http');
let chromium;
try { chromium = require('playwright').chromium; } catch (e) { chromium = require('/opt/node22/lib/node_modules/playwright').chromium; }

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const OUT = args.find((a) => !a.startsWith('--')) || '/tmp/bt-shots';
const PORT = +(args[args.indexOf('--port') + 1] || 0) || 8765;
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
let bytes = 0;
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\/briscola-ternana/, '');
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  const data = fs.readFileSync(f); bytes += data.length;
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(data);
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(browser, w, h, init) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((s) => { window.__noSW = true; Object.assign(window, s); }, init || {});
  await page.goto(`http://127.0.0.1:${PORT}/briscola-ternana/`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__bt && window.__bt.screen === 'home', null, { timeout: 20000 });
  await sleep(1300);
  return { ctx, page, errors };
}

async function playFull(browser, level) {
  const { ctx, page, errors } = await newPage(browser, 390, 844, { __speed: 0.12, __autoplay: true });
  const t0 = Date.now();
  // live scoreboard: every time it's the player's turn, it must be visible and in sync on
  // Facile/Normale, hidden on Inguastito
  await page.evaluate(() => {
    window.__sbLog = [];
    const pill = document.querySelector('#turn-pill');
    new MutationObserver(() => {
      if (!pill.classList.contains('show')) return;
      const el = document.querySelector('#scoreboard'), st = window.__bt.G.state;
      window.__sbLog.push({ vis: getComputedStyle(el).visibility === 'visible', ok: +document.querySelector('#sb-me').textContent === st.points[0] && +document.querySelector('#sb-opp').textContent === st.points[1] });
    }).observe(pill, { attributes: true, attributeFilter: ['class'] });
  });
  await page.evaluate((lv) => window.__bt.start(lv), level);
  await page.waitForFunction(() => window.__bt.screen === 'result', null, { timeout: 180000 });
  const sb = await page.evaluate(() => ({ checks: window.__sbLog.length, visible: window.__sbLog.filter((x) => x.vis).length, inSync: window.__sbLog.filter((x) => x.ok).length }));
  const r = await page.evaluate(() => ({ result: window.__bt.G.result, title: document.querySelector('#res-title').textContent, pts: window.__bt.G.state.points }));
  // rematch then quit, to exercise those paths
  await page.click('#btn-rematch');
  await sleep(1500);
  const scr = await page.evaluate(() => window.__bt.screen);
  await page.evaluate(() => { document.querySelector('#btn-menu').click(); });
  await sleep(300);
  await page.click('#m-quit');
  await sleep(500);
  const scr2 = await page.evaluate(() => window.__bt.screen);
  await ctx.close();
  return { level, ms: Date.now() - t0, ...r, scoreboard: sb, afterRematch: scr, afterQuit: scr2, errors };
}

async function shots(browser) {
  const out = {};
  // 01 home
  {
    const { ctx, page, errors } = await newPage(browser, 390, 844);
    await sleep(800);
    await page.screenshot({ path: path.join(OUT, '01_home_v2.png') });
    await page.click('#btn-rules'); await sleep(600);
    await page.screenshot({ path: path.join(OUT, 'x_rules.png') });
    out.home = errors; await ctx.close();
  }
  // 360x780 home
  {
    const { ctx, page, errors } = await newPage(browser, 360, 780);
    await sleep(800);
    await page.screenshot({ path: path.join(OUT, 'x_home_360.png') });
    out.home360 = errors; await ctx.close();
  }
  // 02 game: opponent led, player has 3 cards, deck+trump visible, bubble
  for (const [w, h, name] of [[390, 844, '02_game_v2.png'], [360, 780, 'x_game_360.png'], [412, 732, 'x_game_412x732.png']]) {
    const { ctx, page, errors } = await newPage(browser, w, h, { __speed: 0.25, __autoplay: true });
    await page.evaluate(() => {
      window.__pauseWhen = (s) => s.turn === 0 && s.table.length === 1 && s.hands[0].length === 3 && s.deck.length > 0 && s.deck.length < 30 && s.captured[0].length + s.captured[1].length >= 4;
      window.__bt.start('normale');
    });
    await page.waitForFunction(() => { const G = window.__bt.G; return G && window.__pauseWhen(G.state) && document.querySelector('#turn-pill').classList.contains('show'); }, null, { timeout: 120000 });
    await page.evaluate(() => { window.__speed = 1; });
    await sleep(900);
    await page.evaluate(() => window.__bt.say('[battuta: prende un carico]'));
    await sleep(700);
    await page.screenshot({ path: path.join(OUT, name) });
    out[name] = errors; await ctx.close();
  }
  // 03 result + 04 share
  {
    const { ctx, page, errors } = await newPage(browser, 390, 844, { __speed: 0.1, __autoplay: true });
    // find a seed where the player wins, for a celebratory preview
    await page.evaluate(() => { window.__bt.start('normale'); });
    await page.waitForFunction(() => window.__bt.screen === 'game' && document.querySelector('#count-layer').classList.contains('show'), null, { timeout: 120000, polling: 30 });
    await page.evaluate(() => { window.__speed = 0.6; });
    await sleep(1200);
    await page.screenshot({ path: path.join(OUT, 'x_count.png') });
    await page.waitForFunction(() => window.__bt.screen === 'result', null, { timeout: 60000 });
    await sleep(1600);
    await page.screenshot({ path: path.join(OUT, '03_result_v2.png') });
    const b64 = await page.evaluate(async () => {
      const blob = await window.__bt.share();
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return btoa(s);
    });
    fs.writeFileSync(path.join(OUT, '04_share_v2.png'), Buffer.from(b64, 'base64'));
    out.result = errors; await ctx.close();
  }
  // desktop
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.addInitScript(() => { window.__noSW = true; });
    await page.goto(`http://127.0.0.1:${PORT}/briscola-ternana/`);
    await page.waitForFunction(() => window.__bt && window.__bt.screen === 'home');
    await sleep(1500);
    await page.screenshot({ path: path.join(OUT, 'x_desktop.png') });
    await ctx.close();
  }
  return out;
}

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    if (ONLY !== 'shots') {
      for (const lv of ['facile', 'normale', 'inguastito']) console.log(JSON.stringify(await playFull(browser, lv)));
    }
    if (ONLY !== 'play') console.log(JSON.stringify(await shots(browser)));
    console.log('bytes served (last run):', bytes);
  } finally {
    await browser.close(); server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
