// Positive milestones – Service Worker
// App-Shell offline aus dem Cache, GitHub-API immer übers Netz.
const CACHE = 'milestones-v2.0.0';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.hostname === 'api.github.com') return; // Daten nie cachen
  if (url.origin === location.origin && url.pathname.includes('/widget/')) return; // Widget-Skript immer frisch

  // Seite: Netz zuerst (Updates sofort), nach 3 s bzw. offline aus dem Cache
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const net = fetch(e.request).then(r => { if (r.ok) cache.put('index.html', r.clone()); return r; });
      const timeout = new Promise(res => setTimeout(res, 3000));
      try { const r = await Promise.race([net, timeout]); if (r) return r; } catch { /* offline */ }
      return (await cache.match('index.html')) || net;
    })());
    return;
  }

  // Rest (Icons, Fonts): Cache zuerst, dann Netz
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
    if (r.ok && (url.origin === location.origin || url.hostname.endsWith('gstatic.com') || url.hostname.endsWith('googleapis.com'))) {
      const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy));
    }
    return r;
  })));
});
