const CACHE = 'briskula-v121';
const ASSETS = ['./', 'index.html', 'style.css', 'app.js', 'engine.js', 'bot.js', 'treseta.js', 'treseta-bot.js', 'poker.js', 'poker-bot.js', 'turnir.js', 'covjece.js', 'covjece-bot.js', 'sah.js', 'sah-bot.js', 'niz.js', 'niz-bot.js', 'xo.js', 'xo-bot.js', 'ksp.js', 'ksp-bot.js', 'kviz-slike.js', 'kviz-pitanja.js', 'kviz.js', 'kviz-bot.js', 'skok.js', 'galeb.js', 'zmija.js', 'krizaljka.js', 'farma.js', 'farma-svijet.js', 'farma-glazba.js', 'farma-ui.js', 'cards.js', 'avatars.js', 'version.js', 'shop.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// mreža prvo (da se nove verzije odmah vide), cache kad nema interneta
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/ws')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
