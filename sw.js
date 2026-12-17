/* Briscola Ternana - offline cache (cache-first, versioned). Bump VERSION when assets change. */
const VERSION = 'bt-v10';
const ASSETS = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/engine.js',
  'js/ai.js',
  'js/audio.js',
  'js/share.js',
  'js/game.js',
  'assets/fonts/anton-latin-400-normal.woff2',
  'assets/fonts/inter-latin-500-normal.woff2',
  'assets/fonts/inter-latin-700-normal.woff2',
  'assets/fonts/inter-latin-800-normal.woff2',
  'icons/apple-touch-icon.png',
  'icons/favicon-64.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'assets/art/tavolo.webp',
  'assets/art/tavolo.jpg',
  'assets/art/tavolo_blur.jpg',
  'assets/art/title.webp',
  'assets/art/logo_white.webp',
  'assets/art/logo_white.png',
  'assets/art/avv_facile.webp',
  'assets/art/avv_normale.webp',
  'assets/art/avv_inguastito.webp',
  'assets/art/avv_facile.jpg',
  'assets/art/avv_normale.jpg',
  'assets/art/avv_inguastito.jpg',
  'assets/cards/webp/332/back.webp',
  'assets/cards/webp/332/bastoni_1.webp',
  'assets/cards/webp/332/bastoni_2.webp',
  'assets/cards/webp/332/bastoni_3.webp',
  'assets/cards/webp/332/bastoni_4.webp',
  'assets/cards/webp/332/bastoni_5.webp',
  'assets/cards/webp/332/bastoni_6.webp',
  'assets/cards/webp/332/bastoni_7.webp',
  'assets/cards/webp/332/bastoni_cavallo.webp',
  'assets/cards/webp/332/bastoni_fante.webp',
  'assets/cards/webp/332/bastoni_re.webp',
  'assets/cards/webp/332/coppe_1.webp',
  'assets/cards/webp/332/coppe_2.webp',
  'assets/cards/webp/332/coppe_3.webp',
  'assets/cards/webp/332/coppe_4.webp',
  'assets/cards/webp/332/coppe_5.webp',
  'assets/cards/webp/332/coppe_6.webp',
  'assets/cards/webp/332/coppe_7.webp',
  'assets/cards/webp/332/coppe_cavallo.webp',
  'assets/cards/webp/332/coppe_fante.webp',
  'assets/cards/webp/332/coppe_re.webp',
  'assets/cards/webp/332/denari_1.webp',
  'assets/cards/webp/332/denari_2.webp',
  'assets/cards/webp/332/denari_3.webp',
  'assets/cards/webp/332/denari_4.webp',
  'assets/cards/webp/332/denari_5.webp',
  'assets/cards/webp/332/denari_6.webp',
  'assets/cards/webp/332/denari_7.webp',
  'assets/cards/webp/332/denari_cavallo.webp',
  'assets/cards/webp/332/denari_fante.webp',
  'assets/cards/webp/332/denari_re.webp',
  'assets/cards/webp/332/spade_1.webp',
  'assets/cards/webp/332/spade_2.webp',
  'assets/cards/webp/332/spade_3.webp',
  'assets/cards/webp/332/spade_4.webp',
  'assets/cards/webp/332/spade_5.webp',
  'assets/cards/webp/332/spade_6.webp',
  'assets/cards/webp/332/spade_7.webp',
  'assets/cards/webp/332/spade_cavallo.webp',
  'assets/cards/webp/332/spade_fante.webp',
  'assets/cards/webp/332/spade_re.webp'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match('index.html'))));
});
