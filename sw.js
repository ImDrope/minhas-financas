// Service worker: guarda os arquivos do app para abrir sem internet.
// Ao alterar qualquer arquivo do app, aumente CACHE_VERSION para que os celulares recebam a nova versão.
const CACHE_VERSION = 'v2';
const CACHE = `minhas-financas-${CACHE_VERSION}`;
const FILES = [
  './', './index.html', './styles.css', './tokens.css', './app.js', './manifest.webmanifest',
  './lib/backup.js', './lib/cards-ui.js', './lib/cards.js', './lib/charts.js', './lib/finance.js',
  './lib/recovery.js', './lib/store.js', './lib/ui.js',
  './assets/favicon.svg', './assets/icon-192.png', './assets/icon-512.png', './assets/apple-touch-icon.png',
  './assets/fonts/urbanist-variable.ttf'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith('minhas-financas-') && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

// Rede primeiro (versão mais nova quando online); cache quando offline.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request)
    .then((response) => {
      if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(request, copy)); }
      return response;
    })
    .catch(() => caches.match(request).then((hit) => hit || (request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
