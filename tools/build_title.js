/*
 * Briscola Ternana - title logo.
 * Writes assets/art/title.svg (vector, Anton embedded) and rasterizes it with Chrome to
 * assets/art/title.webp + title.png (1080 px wide = 3x of the ~360 css px it is shown at).
 * Usage: node tools/build_title.js [--preview /tmp/title_preview.png]
 */
'use strict';
const fs = require('fs');
const path = require('path');
let chromium;
try { chromium = require('playwright').chromium; } catch (e) { chromium = require('/opt/node22/lib/node_modules/playwright').chromium; }

const ROOT = path.resolve(__dirname, '..');
const ART = path.join(ROOT, 'assets', 'art');
const font = fs.readFileSync(path.join(ROOT, 'assets', 'fonts', 'anton-latin-400-normal.woff2')).toString('base64');

const VX = 16, VY = 44, VW = 1184, VH = 640;  // tight box around the art (design grid is 1200 wide)
// arch of BRISCOLA and the ribbon centre line
const ARCH = 'M 70 392 Q 600 212 1130 392';
const RIB = 'M 236 567 Q 600 523 964 567';  // text baseline along the band

const T = (cls) => `<text class="${cls}"><textPath href="#arch" startOffset="50%" text-anchor="middle">BRISCOLA</textPath></text>`;
let extrude = '';
for (let k = 18; k >= 1; k -= 1) extrude += `<use href="#word" class="ex" transform="translate(${(k * 0.35).toFixed(2)} ${k})" style="fill:${k > 12 ? '#2a0f08' : k > 6 ? '#4a170b' : '#6e2210'};stroke:${k > 12 ? '#2a0f08' : k > 6 ? '#4a170b' : '#6e2210'}"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VX} ${VY} ${VW} ${VH}" width="${VW}" height="${VH}">
<defs>
  <style>
    @font-face { font-family: 'AntonT'; src: url(data:font/woff2;base64,${font}) format('woff2'); }
    text { font-family: 'AntonT', 'Anton', Impact, sans-serif; }
    .w { font-size: 262px; letter-spacing: 6px; }
    .ex { stroke-width: 30px; stroke-linejoin: round; }
    .rt { font-size: 80px; letter-spacing: 20px; }
  </style>
  <path id="arch" d="${ARCH}"/>
  <path id="rib" d="${RIB}"/>
  <!-- ivory face: warm cream with a soft horizon line, like enamel -->
  <linearGradient id="face" x1="0" y1="190" x2="0" y2="420" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#fffdf6"/>
    <stop offset=".46" stop-color="#fbf1da"/>
    <stop offset=".52" stop-color="#f0dcb0"/>
    <stop offset="1" stop-color="#d6ad68"/>
  </linearGradient>
  <linearGradient id="ribFace" x1="0" y1="480" x2="0" y2="640" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#ec5a33"/>
    <stop offset=".35" stop-color="#d23f1c"/>
    <stop offset="1" stop-color="#9c2810"/>
  </linearGradient>
  <linearGradient id="tailL" x1="80" y1="0" x2="300" y2="0" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#b8341a"/><stop offset="1" stop-color="#7d1f0c"/>
  </linearGradient>
  <linearGradient id="tailR" x1="1120" y1="0" x2="900" y2="0" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#b8341a"/><stop offset="1" stop-color="#7d1f0c"/>
  </linearGradient>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="160%">
    <feGaussianBlur stdDeviation="16"/>
  </filter>
  <!-- bevel: light from top-left, kept inside the glyphs -->
  <filter id="bevel" x="-5%" y="-5%" width="110%" height="110%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="5" result="b"/>
    <feSpecularLighting in="b" surfaceScale="9" specularConstant="1.05" specularExponent="16" lighting-color="#ffffff" result="sp">
      <feDistantLight azimuth="235" elevation="38"/>
    </feSpecularLighting>
    <feComposite in="sp" in2="SourceAlpha" operator="in" result="spIn"/>
    <feGaussianBlur in="SourceAlpha" stdDeviation="3.5" result="b2"/>
    <feOffset in="b2" dx="-3" dy="-6" result="o2"/>
    <feComposite in="SourceAlpha" in2="o2" operator="out" result="inner"/>
    <feFlood flood-color="#7a4a18" flood-opacity=".7"/>
    <feComposite in2="inner" operator="in" result="innerSh"/>
    <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="innerSh"/></feMerge>
    <feComposite operator="arithmetic" in2="spIn" k1="0" k2="1" k3=".55" k4="0"/>
  </filter>
  <filter id="ribBevel" x="-5%" y="-10%" width="110%" height="120%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="3" result="b"/>
    <feSpecularLighting in="b" surfaceScale="3" specularConstant=".5" specularExponent="16" lighting-color="#ffd9c8" result="sp">
      <feDistantLight azimuth="235" elevation="45"/>
    </feSpecularLighting>
    <feComposite in="sp" in2="SourceAlpha" operator="in" result="spIn"/>
    <feComposite in="SourceGraphic" in2="spIn" operator="arithmetic" k1="0" k2="1" k3=".35" k4="0"/>
  </filter>
  <g id="word">${T('w')}</g>
</defs>

<!-- soft dark halo: separates the word from the busy card fan behind it -->
<g filter="url(#soft)" opacity=".5" fill="#1a0703" stroke="#1a0703">
  <use href="#word" style="stroke-width:40px;stroke-linejoin:round"/>
</g>
<!-- deep soft drop shadow for the whole lockup -->
<g filter="url(#soft)" opacity=".8" transform="translate(16 34)" fill="#1a0703" stroke="#1a0703">
  <use href="#word" style="stroke-width:34px;stroke-linejoin:round"/>
  <path transform="translate(0 -44)" d="M 236 484 Q 600 440 964 484 L 964 592 Q 600 548 236 592 Z M 70 520 L 296 520 L 296 632 L 70 632 L 118 576 Z M 1130 520 L 904 520 L 904 632 L 1130 632 L 1082 576 Z"/>
</g>

<!-- ============ RIBBON (behind the word's bottom) ============ -->
<g id="ribbon" transform="translate(0 -44)">
  <!-- tails with swallow-tail notches -->
  <g transform="rotate(-7 300 582)">
  <path d="M 300 524 L 86 520 L 138 578 L 86 636 L 300 640 Z" fill="url(#tailL)" stroke="#1b0d07" stroke-width="7" stroke-linejoin="round"/>
  <path d="M 292 538 L 116 535" stroke="#2E7759" stroke-width="7" stroke-linecap="round"/>
  <path d="M 292 626 L 116 622" stroke="#2E7759" stroke-width="7" stroke-linecap="round"/>
  </g>
  <g transform="rotate(7 900 582)">
  <path d="M 900 524 L 1114 520 L 1062 578 L 1114 636 L 900 640 Z" fill="url(#tailR)" stroke="#1b0d07" stroke-width="7" stroke-linejoin="round"/>
  <path d="M 908 538 L 1084 535" stroke="#2E7759" stroke-width="7" stroke-linecap="round"/>
  <path d="M 908 626 L 1084 622" stroke="#2E7759" stroke-width="7" stroke-linecap="round"/>
  </g>
  <!-- folds: the band turns under into the tails -->
  <path d="M 236 592 L 300 640 L 300 592 Z" fill="#4e1407" stroke="#1b0d07" stroke-width="6" stroke-linejoin="round"/>
  <path d="M 964 592 L 900 640 L 900 592 Z" fill="#4e1407" stroke="#1b0d07" stroke-width="6" stroke-linejoin="round"/>
  <!-- main band -->
  <path d="M 236 484 Q 600 440 964 484 L 964 592 Q 600 548 236 592 Z" fill="url(#ribFace)" stroke="#1b0d07" stroke-width="8" stroke-linejoin="round" filter="url(#ribBevel)"/>
  <!-- cream stitching + green piping -->
  <path d="M 252 500 Q 600 456 948 500" fill="none" stroke="#2E7759" stroke-width="7"/>
  <path d="M 252 576 Q 600 532 948 576" fill="none" stroke="#2E7759" stroke-width="7"/>
  <path d="M 256 510 Q 600 466 944 510" fill="none" stroke="#fdfaf3" stroke-opacity=".55" stroke-width="2.6" stroke-dasharray="10 8"/>
  <path d="M 256 566 Q 600 522 944 566" fill="none" stroke="#fdfaf3" stroke-opacity=".55" stroke-width="2.6" stroke-dasharray="10 8"/>
  <!-- TERNANA -->
  <text class="rt" fill="#3d0e05" transform="translate(0 5)"><textPath href="#rib" startOffset="50%" text-anchor="middle" >TERNANA</textPath></text>
  <text class="rt" fill="#fdfaf3"><textPath href="#rib" startOffset="50%" text-anchor="middle" >TERNANA</textPath></text>
</g>

<!-- ============ BRISCOLA ============ -->
<!-- extrusion (3D depth) -->
<g>${extrude}</g>
<!-- thick dark outline -->
<use href="#word" style="fill:#1b0d07;stroke:#1b0d07;stroke-width:30px;stroke-linejoin:round"/>
<!-- thin green inline between outline and face -->
<use href="#word" style="fill:#2E7759;stroke:#2E7759;stroke-width:10px;stroke-linejoin:round"/>
<use href="#word" style="fill:#1b0d07;stroke:#1b0d07;stroke-width:4px;stroke-linejoin:round"/>
<!-- ivory face with bevel -->
<g filter="url(#bevel)"><use href="#word" style="fill:url(#face)"/></g>
<!-- glossy top sheen, clipped to the glyphs -->
<clipPath id="wclip"><use href="#word"/></clipPath>
<g clip-path="url(#wclip)">
  <path d="M 0 0 H 1200 V 268 Q 600 200 0 300 Z" fill="#ffffff" opacity=".22"/>
</g>
</svg>
`;

(async () => {
  fs.writeFileSync(path.join(ART, 'title.svg'), svg);
  const args = process.argv.slice(2);
  const prev = args.includes('--preview') ? args[args.indexOf('--preview') + 1] : null;
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const page = await browser.newPage();
  await page.setContent('<html><body style="margin:0;background:transparent"></body></html>');
  const OUTW = 1080, OUTH = Math.round(OUTW * VH / VW);
  const res = await page.evaluate(async ({ svg, OUTW, OUTH }) => {
    const url = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
    const im = new Image();
    await new Promise((r, j) => { im.onload = r; im.onerror = j; im.src = url; });
    await new Promise((r) => setTimeout(r, 300));
    const cv = document.createElement('canvas'); cv.width = OUTW; cv.height = OUTH;
    const ctx = cv.getContext('2d');
    ctx.drawImage(im, 0, 0, OUTW, OUTH);
    // second draw after the embedded font is surely decoded
    await new Promise((r) => setTimeout(r, 300));
    ctx.clearRect(0, 0, OUTW, OUTH); ctx.drawImage(im, 0, 0, OUTW, OUTH);
    return { png: cv.toDataURL('image/png'), webp: cv.toDataURL('image/webp', 0.9) };
  }, { svg, OUTW, OUTH });
  const b = (d) => Buffer.from(d.split(',')[1], 'base64');
  fs.writeFileSync(path.join(ART, 'title.png'), b(res.png));
  fs.writeFileSync(path.join(ART, 'title.webp'), b(res.webp));
  if (prev) {
    // preview on the actual tablecloth
    const tab = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(ART, 'tavolo.jpg')).toString('base64');
    await page.setViewportSize({ width: 390, height: 320 });
    await page.setContent(`<html><body style="margin:0;width:390px;height:320px;background:url(${tab}) center 8% / 474px auto;display:flex;align-items:center;justify-content:center">
      <img src="data:image/png;base64,${b(res.png).toString('base64')}" style="width:360px"></body></html>`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: prev });
    const sc = await browser.newContext({ deviceScaleFactor: 3, viewport: { width: 390, height: 320 } });
    const p2 = await sc.newPage();
    await p2.setContent(await page.content());
    await p2.waitForTimeout(300);
    await p2.screenshot({ path: prev.replace(/\.png$/, '@3x.png') });
  }
  await browser.close();
  console.log('title written', OUTW + 'x' + OUTH);
})().catch((e) => { console.error(e); process.exit(1); });
