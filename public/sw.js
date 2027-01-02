// Keeps the app opening instantly, and in gyms with no signal.
const CACHE = 'platemates-v1';
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE), res = await fetch('./', { cache: 'no-cache' }), html = await res.clone().text();
    await cache.put('./', res);
    const files = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
    await Promise.allSettled(files.map((f) => cache.add(f)));
    // the main font is only named inside the stylesheet
    for (const f of files.filter((x) => x.endsWith('.css'))) {
      const css = await cache.match(f), at = new URL(f, location.href), font = (await css?.text())?.match(/url\(["']?([^"')]*latin-wdth[^"')]*)/)?.[1];
      if (font) await cache.add(new URL(font, at)).catch(() => {});
    }
    self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (request.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        // always ask the server, so a new version shows up on the next open and not ten minutes later
        const res = await fetch(url.href, { cache: 'no-cache', signal: AbortSignal.timeout(4000) });
        if (res.ok) cache.put('./', res.clone());
        return res;
      } catch { return (await cache.match('./')) || Response.error(); }
    })());
    return;
  }
  e.respondWith((async () => {
    const hit = await caches.match(request, { ignoreVary: true });
    if (hit) return hit;
    const res = await fetch(request);
    if (res.ok) (await caches.open(CACHE)).put(request, res.clone());
    return res;
  })());
});
// The message itself is written here, so the push service only ever sees a wake-up.
self.addEventListener('push', (e) => e.waitUntil(self.registration.showNotification('Did you take your creatine?', { body: 'It is not checked off yet. Tap to do it now.', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'creatine' })));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window' })).find((c) => c.url.startsWith(self.registration.scope));
    if (open) { await open.focus(); open.postMessage('home'); } else await self.clients.openWindow('./');
  })());
});
