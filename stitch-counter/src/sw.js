const cachePrefix = 'fernandanauata.stitchcounter.shell.';
const cacheName = cachePrefix + '__SHELL_VERSION__';
const scope = self.registration.scope;
const shell = new URL('index.html', scope).href;
const resources = new Set(__SHELL_FILES__.map((file) => new URL(file, scope).href));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll([...resources].map((url) => new Request(url, { cache: 'reload' }))),
  ).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  url.search = '';
  const key = request.mode === 'navigate' && (url.href === scope || url.href === shell)
    ? shell
    : request.url;
  if (!resources.has(key)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(key)) ?? fetch(request);
  })());
});
