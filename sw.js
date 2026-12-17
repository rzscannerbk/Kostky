// Uloží hru do telefonu, aby šla i bez internetu. Novější verze se stáhne na pozadí.
const SKLAD = 'kostky-v1';
const SOUBORY = ['./', 'icon.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(SKLAD).then(c => c.addAll(SOUBORY))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(n => n.startsWith('kostky-') && n !== SKLAD).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(SKLAD).then(async c => {
    const klic = e.request.mode === 'navigate' ? './' : e.request;
    const ulozene = await c.match(klic);
    const sit = fetch(e.request).then(r => { if (r.ok) c.put(klic, r.clone()); return r; });
    if (ulozene) { e.waitUntil(sit.catch(() => {})); return ulozene; }
    return sit;
  }));
});
