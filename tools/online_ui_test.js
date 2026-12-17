/*
 * Prova a due giocatori nel browser contro il server locale.
 * 1) cd server && npm run dev      (porta 8787)
 * 2) node tools/online_ui_test.js [outDir]
 */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
try { chromium = require('playwright').chromium; } catch (e) { chromium = require('/opt/node22/lib/node_modules/playwright').chromium; }
const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv.slice(2).find((a) => !a.startsWith('--')) || '/tmp/bt-online';
const LIVE = process.argv.find((a) => a.startsWith('--live='));
const SERVER = LIVE ? LIVE.slice(7) : 'http://127.0.0.1:8787';
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\/briscola-ternana/, '');
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };

async function player(browser, name, query) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { window.__noSW = true; window.__speed = 0.15; window.__netlog = []; });
  await page.goto(`http://127.0.0.1:8765/briscola-ternana/?server=${encodeURIComponent(SERVER)}${query || ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__bt && window.__bt.screen !== 'loading', null, { timeout: 20000 });
  await sleep(800);
  return { ctx, page, errors, name };
}
async function setProfile(p) {
  await p.page.waitForSelector('#profile.open', { timeout: 5000 });
  await p.page.fill('#pf-name', p.name);
  await p.page.click('#pf-ok');
  await sleep(400);
}
const shot = (p, n) => p.page.screenshot({ path: path.join(OUT, n) });

(async () => {
  await new Promise((r) => srv.listen(8765, '127.0.0.1', r));
  const px = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(LIVE && px ? (() => { const u = new URL(px); return { proxy: { server: u.protocol + '//' + u.host, username: decodeURIComponent(u.username), password: decodeURIComponent(u.password), bypass: '127.0.0.1,localhost' } }; })() : {});
  const A = await player(browser, 'Federico');
  await shot(A, '01_home.png');
  await A.page.click('#btn-online');
  await setProfile(A);
  ok(await A.page.evaluate(() => window.__bt.screen === 'online'), 'menu online');
  await shot(A, '02_menu.png');
  await A.page.click('#on-create');
  await A.page.waitForFunction(() => window.__bt.screen === 'room', null, { timeout: 8000 });
  const code = await A.page.evaluate(() => [...document.querySelectorAll('#room-code b')].map((b) => b.textContent).join(''));
  ok(/^[A-Z]{4}$/.test(code), 'tavolo creato: ' + code);
  await sleep(500);
  await shot(A, '03_room.png');

  // B entra col codice scritto a mano
  const B = await player(browser, 'Marco');
  await B.page.click('#btn-online'); await setProfile(B);
  await B.page.click('#on-join'); await sleep(500);
  await B.page.fill('#join-input', code.slice(0, 2).toLowerCase());
  await shot(B, '04_join.png');
  await B.page.fill('#join-input', code.toLowerCase());
  await B.page.click('#join-go');
  await Promise.all([A, B].map((p) => p.page.waitForFunction(() => window.__bt.screen === 'game', null, { timeout: 8000 })));
  ok(true, 'partita iniziata su entrambi');
  ok(await A.page.evaluate(() => document.querySelector('#opp-name').textContent) === 'Marco', 'A vede Marco');
  ok(await B.page.evaluate(() => document.querySelector('#opp-name').textContent) === 'Federico', 'B vede Federico');
  await sleep(2500);
  // battuta
  await A.page.click('#btn-batt'); await sleep(400);
  await shot(A, '05_battute.png');
  await A.page.click('#batt-grid button:nth-child(6)');
  await sleep(500);
  ok(await B.page.evaluate(() => document.querySelector('#bubble-text').textContent) === 'Pozzi arde', 'B vede la battuta di A');
  ok(await A.page.evaluate(() => document.querySelector('#btn-batt').classList.contains('cool')), 'pulsante in ricarica');
  await shot(A, '06_ricarica.png'); await shot(B, '07_battuta_ricevuta.png');
  await sleep(5200);
  ok(await A.page.evaluate(() => !document.querySelector('#btn-batt').classList.contains('cool')), 'ricarica finita dopo 5 s');

  // rientro: A perde la connessione a meta' partita
  await Promise.all([A, B].map((p) => p.page.evaluate(() => { window.__autoplay = true; })));
  await A.page.waitForFunction(() => window.__bt.G && window.__bt.G.state.trickNumber >= 6, null, { timeout: 60000 });
  await A.page.evaluate(() => { window.__autoplay = false; window.__bt.online.conn.ws.close(); });
  await A.page.waitForFunction(() => window.__netlog.slice(-4).includes('sync'), null, { timeout: 10000 });
  await sleep(500);
  const blog = await B.page.evaluate(() => window.__netlog.slice(-6));
  ok(blog.includes('away') && blog.includes('back'), 'B avvisato: scollegato e poi rientrato');
  ok(await B.page.evaluate(() => !document.querySelector('#away.open')), 'avviso chiuso al rientro');
  ok(await A.page.evaluate(() => !document.querySelector('#conn-lost').classList.contains('show')), 'A di nuovo collegato');
  ok(true, 'A rientrato, B torna a giocare');
  await A.page.evaluate(() => { window.__autoplay = true; });

  await Promise.all([A, B].map((p) => p.page.waitForFunction(() => window.__bt.screen === 'result', null, { timeout: 180000 })));
  const ra = await A.page.evaluate(() => [+document.querySelector('#res-me').textContent, +document.querySelector('#res-opp').textContent, document.querySelector('#res-title').textContent]);
  const rb = await B.page.evaluate(() => [+document.querySelector('#res-me').textContent, +document.querySelector('#res-opp').textContent, document.querySelector('#res-title').textContent]);
  ok(ra[0] === rb[1] && ra[1] === rb[0] && ra[0] + ra[1] === 120, `punteggio coerente ${ra[0]}-${ra[1]} / ${rb[0]}-${rb[1]}`);
  await sleep(800);
  await shot(A, '09_risultato_A.png'); await shot(B, '10_risultato_B.png');

  // rivincita
  await Promise.all([A, B].map((p) => p.page.evaluate(() => { window.__autoplay = false; })));
  await A.page.click('#btn-rematch'); await sleep(600);
  ok(await B.page.evaluate(() => document.querySelector('#btn-rematch').classList.contains('wants')), 'B vede la richiesta di rivincita');
  await shot(B, '11_rivincita.png');
  await B.page.click('#btn-rematch', { force: true });
  await Promise.all([A, B].map((p) => p.page.waitForFunction(() => window.__bt.screen === 'game', null, { timeout: 8000 })));
  ok(true, 'rivincita partita');
  await sleep(2000);
  // A abbandona: B vince a tavolino
  await A.page.click('#btn-menu'); await sleep(300); await A.page.click('#m-quit');
  await B.page.waitForFunction(() => window.__bt.screen === 'result', null, { timeout: 8000 });
  ok((await B.page.textContent('#res-sub')).includes('tavolino'), 'B vince a tavolino: ' + await B.page.textContent('#res-sub'));
  await shot(B, '12_tavolino.png');
  await A.ctx.close(); await B.ctx.close();

  // coda pubblica: da solo -> poi un secondo entra
  const C = await player(browser, 'Uno'); const D = await player(browser, 'Due');
  await C.page.click('#btn-online'); await setProfile(C);
  await C.page.click('#on-search'); await sleep(2500);
  await shot(C, '13_cerca.png');
  await D.page.click('#btn-online'); await setProfile(D);
  await D.page.click('#on-search');
  await Promise.all([C, D].map((p) => p.page.waitForFunction(() => window.__bt.screen === 'game', null, { timeout: 10000 })));
  ok(true, 'coda pubblica: abbinati e partita iniziata');
  await C.ctx.close(); await D.ctx.close();

  // nessuno in coda: dopo 60 s "nessun giocatore"
  if (process.argv.includes('--timeout')) {
    const E1 = await player(browser, 'Solo');
    await E1.page.click('#btn-online'); await setProfile(E1); await E1.page.click('#on-search');
    await E1.page.waitForFunction(() => window.__bt.screen === 'notfound', null, { timeout: 70000 });
    ok(true, 'dopo un minuto: nessun giocatore trovato'); await shot(E1, '14_nessuno.png');
    await E1.ctx.close();
  }
  for (const p of [A, B, C, D]) if (p.errors.length) { fails++; console.log('ERRORI ' + p.name, p.errors); }
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FALLITI' : 'Tutto ok');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
