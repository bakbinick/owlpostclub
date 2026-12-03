// Uygulama kabuğunu önbellekte tutar (telefonda "ana ekrana ekle" için). Sohbet her zaman canlıdır.
const V = 'opc-v1';
const SHELL = ['./', 'index.html', 'room.html', 'sort.html', 'rules.html', 'privacy.html', 'assets/style.css', 'assets/common.js', 'assets/home.js', 'assets/room.js', 'assets/sort.js', 'icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Önce ağ, olmazsa önbellek: güncellemeler hemen gelir, internet yokken sayfa yine açılır
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(V).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
