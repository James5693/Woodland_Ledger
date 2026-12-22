// Keeps the app working offline. Game data is cached by the app itself.
const CACHE = 'woodland-ledger-v8';
const SHELL = ['./', 'index.html', 'app.js', 'config.js', 'demo-data.js', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/alegreya.woff2'];

self.addEventListener('install', event => {
  // Straight from the server, not the browser's own short-term copy, so what's saved for offline is the newest.
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(url => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

// Network first, so updates you push show up straight away; the cached copy is the fallback. Each file is checked
// with the server every time (quick when nothing has changed): otherwise the browser can keep an old config.js or
// app.js for up to 10 minutes, and a change you've just uploaded wouldn't show.
// The copy handed to the page is marked "check before reusing", so the browser asks again next time instead of
// keeping it for the 10 minutes GitHub Pages allows.
function checkFirst(response) {
  if (!response.ok || response.type !== 'basic') return response;
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-cache');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.endsWith('.csv')) return;
  event.respondWith(
    (request.mode === 'navigate' ? fetch(request.url, { cache: 'no-cache' }) : fetch(request, { cache: 'no-cache' }))
      .then(checkFirst)
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true }).then(hit => hit || caches.match('index.html')))
  );
});
