/* Immagine del link condiviso (WhatsApp, Facebook): node tools/condividi.js -> assets/art/condividi.jpg */
'use strict';
const path = require('path'), fs = require('fs'), { chromium } = require('playwright');
const A = path.resolve(__dirname, '../assets');
const uri = (f, t) => `data:image/${t};base64,` + fs.readFileSync(path.join(A, f)).toString('base64');
const card = (id, x, r) => `<img class="c" style="left:${x}px;transform:rotate(${r}deg)" src="${uri('cards/' + id + '.png', 'png')}">`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.setContent(`<style>body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;background:linear-gradient(rgba(20,8,5,.25),rgba(20,8,5,.5)),url(${uri('art/tavolo.jpg', 'jpeg')}) 50% 55%/cover}
  .c{position:absolute;top:60px;width:285px;border-radius:14px;transform-origin:50% 130%;filter:drop-shadow(6px 10px 14px rgba(0,0,0,.5))}
  .t{position:absolute;left:50%;top:190px;width:800px;transform:translateX(-50%);filter:drop-shadow(0 10px 20px rgba(0,0,0,.5))}</style>
  ${card('bastoni_1', 230, -24)}${card('coppe_1', 380, -8)}${card('denari_1', 535, 8)}${card('spade_1', 685, 24)}<img class="t" src="${uri('art/title.png', 'png')}">`);
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(A, 'art/condividi.jpg'), type: 'jpeg', quality: 84 });
  await b.close();
})();
