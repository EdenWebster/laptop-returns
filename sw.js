// Offline support: keeps the app, the PDF maker and the text reader on the phone after first use.
const VERSION = 'laptop-returns-v20';
// Libraries are pinned to exact versions, so they live in their own cache that app updates
// don't clear. That way the text reader models (about 105 MB) are only ever downloaded once.
const LIB_CACHE = 'laptop-returns-libs-v1';
const SHELL = [
  './', 'index.html', 'styles.css', 'app.js', 'ocr-worker.js', 'manifest.webmanifest',
  'lib/qrcode.js', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];
const LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    // 'reload' skips the browser's own short-term cache, so a new version gets the new files.
    await (await caches.open(VERSION)).addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
    const libs = await caches.open(LIB_CACHE);
    await Promise.all(LIBS.map(async url => {
      try { if (!(await libs.match(url))) { const res = await fetch(url, { mode: 'cors' }); if (res.ok) await libs.put(url, res); } } catch { /* offline install */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== VERSION && key !== LIB_CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;
  const url = new URL(req.url);

  // App pages and files: answer from cache straight away, refresh it in the background.
  if (url.origin === location.origin) {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const key = req.mode === 'navigate' ? 'index.html' : req;
      const cached = await cache.match(key, { ignoreSearch: req.mode === 'navigate' });
      const fresh = fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' }).then(res => { if (res.ok) cache.put(key, res.clone()); return res; }).catch(() => null);
      if (cached) { e.waitUntil(fresh); return cached; }
      return (await fresh) || new Response('Offline', { status: 503 });
    })());
    return;
  }

  // Libraries from CDNs (PDF maker, text reader): cache first, they never change at a fixed version.
  if (/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|huggingface\.co/.test(url.host)) {
    e.respondWith((async () => {
      const cache = await caches.open(LIB_CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    })());
  }
});
