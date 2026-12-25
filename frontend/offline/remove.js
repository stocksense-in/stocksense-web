// What /sw.js holds when offline use is switched off (NEXT_PUBLIC_OFFLINE=off) and while developing. A browser that has
// the worker fetches this in its place, and it removes itself with everything that was kept.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('stocksense-')) await caches.delete(name);
  await self.registration.unregister();
})()));
