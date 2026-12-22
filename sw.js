/* Briscola Ternana - offline cache (cache-first, versioned). Bump VERSION when assets change. */
const VERSION = 'bt-v20';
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
  'js/trofei.js',
  'js/online.js',
  'js/installa.js',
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
  'assets/trofei/t01.webp',
  'assets/trofei/t02.webp',
  'assets/trofei/t03.webp',
  'assets/trofei/t04.webp',
  'assets/trofei/t05.webp',
  'assets/trofei/t06.webp',
  'assets/trofei/t07.webp',
  'assets/trofei/t08.webp',
  'assets/trofei/t09.webp',
  'assets/trofei/t10.webp',
  'assets/trofei/t11.webp',
  'assets/trofei/t12.webp',
  'assets/trofei/t13.webp',
  'assets/trofei/t14.webp',
  'assets/trofei/t15.webp',
  'assets/trofei/t16.webp',
  'assets/trofei/t17.webp',
  'assets/trofei/t18.webp',
  'assets/trofei/t19.webp',
  'assets/trofei/t20.webp',
  'assets/trofei/o01.webp',
  'assets/trofei/o02.webp',
  'assets/trofei/o03.webp',
  'assets/trofei/o04.webp',
  'assets/trofei/o05.webp',
  'assets/trofei/o06.webp',
  'assets/trofei/o07.webp',
  'assets/trofei/o08.webp',
  'assets/trofei/o09.webp',
  'assets/trofei/o10.webp',
  'assets/icone/thyrus.webp',
  'assets/icone/pressa.webp',
  'assets/icone/pampepato.webp',
  'assets/icone/cascata.webp',
  'assets/icone/lancia.webp',
  'assets/icone/fontana.webp',
  'assets/icone/ciriole.webp',
  'assets/icone/acciaieria.webp',
  'assets/icone/valentino.webp',
  'assets/icone/api.webp',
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
// cache: 'reload' skips the browser HTTP cache (GitHub Pages sends max-age=600),
// otherwise a new VERSION could be filled with the old files.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
function put(req, res) {
  if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
  return res;
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const isImage = /\.(webp|png|jpe?g|woff2)$/i.test(url.pathname);
  if (isImage) {
    // images: cache first (they change only with a new VERSION)
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit ||
      fetch(e.request, { cache: 'reload' }).then((res) => put(e.request, res))));
    return;
  }
  // page, code, styles: network first, cache when offline
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => put(e.request, res))
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))));
});
