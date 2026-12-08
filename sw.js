/* Service worker di Palestra.
 * Aumenta VERSIONE ogni volta che cambiano index.html, app.css, app.js,
 * le icone o una foto già esistente: così la cache vecchia viene svuotata.
 * Per cambiare solo le schede (data/schede.json) non serve.
 */
const VERSIONE = 'palestra-2026-12-08-1';

const DATA_URL = new URL('data/schede.json', self.registration.scope).href;

const SHELL = [
  './',
  'index.html',
  'app.css',
  'app.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'data/schede.json'
];

function imagesIn(data) {
  const out = new Set();
  (function walk(v) {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      if (typeof v.img === 'string' && v.img) out.add(v.img);
      Object.values(v).forEach(walk);
    }
  })(data);
  return [...out];
}

// Salva in cache le foto delle schede che non ci sono ancora.
async function cacheImages(cache, data) {
  await Promise.all(imagesIn(data).map(async src => {
    const url = new URL(src, self.registration.scope).href;
    if (await cache.match(url)) return;
    try {
      const r = await fetch(url);
      if (r.ok) await cache.put(url, r);
    } catch (e) { /* offline: riproverà la prossima volta */ }
  }));
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSIONE);
    await cache.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
    try {
      const r = await cache.match('data/schede.json');
      if (r) await cacheImages(cache, await r.json());
    } catch (e) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSIONE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Schede: prima la rete, poi la copia salvata.
  if (url.href.split('?')[0] === DATA_URL) {
    event.respondWith((async () => {
      const cache = await caches.open(VERSIONE);
      try {
        const r = await fetch(req, { cache: 'no-cache' });
        if (r.ok) {
          await cache.put(DATA_URL, r.clone());
          event.waitUntil(r.clone().json().then(d => cacheImages(cache, d)).catch(() => {}));
        }
        return r;
      } catch (e) {
        const hit = await cache.match(DATA_URL);
        return hit || Response.error();
      }
    })());
    return;
  }

  // Tutto il resto: prima la copia salvata, poi la rete.
  event.respondWith((async () => {
    const cache = await caches.open(VERSIONE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r.ok && r.type === 'basic') await cache.put(req, r.clone());
      return r;
    } catch (e) {
      if (req.mode === 'navigate') {
        const page = await cache.match('./') || await cache.match('index.html');
        if (page) return page;
      }
      return Response.error();
    }
  })());
});
