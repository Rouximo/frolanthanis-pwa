const CACHE = 'fos-shell-v3'; // bump this on every release
const ASSETS = ['./', './index.html', './styles.css', './app.js', './modes.js', './charts.js', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('fos-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(req); }
    catch {
      return (req.mode === 'navigate' && await c.match('./index.html')) ||
        new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    }
  }));
});
