// Service Worker: macht die App offline-fähig.
// App-Dateien und Inhalte: aus dem Cache, im Hintergrund aktualisiert (beim nächsten Start sichtbar).
// news.json: erst Netz, ohne Netz die letzte Kopie.
const CACHE = 'fussball-lernen-v5';
const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/content.js',
  'js/quiz.js',
  'js/srs.js',
  'js/store.js',
  'js/util.js',
  'content/allgemein.json',
  'content/koeln.json',
  'content/bvb.json',
  'content/koepfe/allgemein.json',
  'content/koepfe/koeln.json',
  'content/koepfe/bvb.json',
  'content/koepfe/fotos.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // einzeln laden, damit eine fehlende Datei nicht die ganze Installation verhindert
    await Promise.all(CORE.map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    // Fotos der Köpfe vorab laden, damit „Wer ist das?“ auch offline funktioniert
    try {
      const res = await cache.match('content/koepfe/fotos.json');
      const photos = res ? Object.values((await res.json()).photos || {}) : [];
      await Promise.all(photos.filter(p => p.src).map(p => cache.add(p.src).catch(() => {})));
    } catch { /* ohne Fotos weiter */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (url.pathname.endsWith('/news.json')) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res.ok) cache.put('news.json', res.clone());
        return res;
      } catch {
        return (await cache.match('news.json')) || new Response('{"items":{}}', { headers: { 'Content-Type': 'application/json' } });
      }
    })());
    return;
  }

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = req.mode === 'navigate' ? 'index.html' : req;
    const cached = await cache.match(key, { ignoreSearch: true });
    const update = fetch(req).then(res => {
      if (res.ok && res.type === 'basic') cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (cached) { e.waitUntil(update); return cached; }
    return (await update) || new Response('Offline', { status: 503 });
  })());
});
