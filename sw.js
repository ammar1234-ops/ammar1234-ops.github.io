// NAVAURIC app service worker. Network first, always: live prices, news and API answers come from the network or not
// at all, and are never served from this cache. Only same-origin app files are cached, so the app shell still opens
// offline and says plainly that it is offline. A redirected answer is never stored, so a retired address (the old
// monitor page now redirects to Home) can't be kept or replayed from this cache; each new build drops older caches.
const CACHE = 'navauric-shell-347f98e3a23a';
const SHELL = ['/', '/index.html', '/terminal.html', '/trade-mobile.html', '/markets.html', '/wallet.html', '/profile.html', '/proof.html', '/developers.html', '/terminal-base.css', '/world.css', '/compact.css', '/apple.css', '/navi-look.css', '/pwa.js', '/navauric-mark.png', '/icon-192.png', '/offline.html'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(r).then((res) => {
    if (res.ok && res.type === 'basic' && !res.redirected) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)); }
    return res;
  }).catch(async () => (await caches.match(r, { ignoreSearch: r.mode === 'navigate' })) || (r.mode === 'navigate' ? caches.match('/offline.html') : Response.error())));
});
