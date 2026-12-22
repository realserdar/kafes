// Önce ağ, olmazsa önbellek: güncellemeler hemen gelir, internet yokken de oyun açılır.
const C = 'kafes-3', F = ['./', 'style.css', 'engine.js', 'levels.js', 'birds.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png'];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('kafes-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const own = e.request.url.startsWith(self.location.origin);
  e.respondWith((own ? fetch(e.request, { cache: 'no-cache' }) : fetch(e.request)).then(r => {
    if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
