/* global CONFIG */
// The service worker: keeps the lessons, the crash exercise and the order rehearsal for when there is no connection.
// app/sw.js/route.ts puts CONFIG (lib/offline.ts) above this when the site is built, with a version of its own for every
// build, so that browsers see a new file after every update. Each version has its own cache and removes all others.
//
// Three rules, tested in lib/offline.test.ts and scripts/offline-check.mjs:
//   1. The network is asked first. What is kept is shown only when it fails or takes too long.
//   2. No answer of the API is touched, except the finished history in CONFIG.data.
//   3. When something here goes wrong, the browser does what it would have done without us. There is one exception: a message
//      shared from another app is never passed on, because that would send it to our server.
const CACHE = CONFIG.prefix + CONFIG.version;
const FILE = /\/_next\/static\/[^"'\\\s<>()]+?\.(?:js|css|woff2)(?:\?[^"'\\\s<>()&]*)?/g;
const LOOSE = { ignoreVary: true };

const worksOffline = path => CONFIG.pages.some(p => path === p || path.startsWith(`${p}/`));
const kept = key => caches.match(key, { ...LOOSE, cacheName: CACHE }).catch(() => undefined);

/** Ours, for writing. Once a newer worker or the off switch has removed it, this one must not bring it back. */
async function shelf() {
  if (!await caches.has(CACHE)) throw new Error('removed');
  return caches.open(CACHE);
}

/** Keeps a page with every script, style and typeface it names. The page goes in last, so a kept page is a whole one. */
async function keep(path, res) {
  const cache = await shelf(), old = await cache.match(path, LOOSE), tag = res.headers.get('etag');
  if (tag && old?.headers.get('etag') === tag) return;
  await keepFiles((await res.clone().text()).match(FILE));
  await cache.put(path, res);
}

async function keepFiles(names) {
  const cache = await shelf();
  await Promise.all([...new Set(names)].map(async name => {
    if (await cache.match(name, LOOSE)) return;
    const file = await fetch(name);
    if (!file.ok) throw new Error(`${name}: ${file.status}`);
    await cache.put(name, file);
  }));
}

async function keepPage(path) {
  if (await kept(path)) return; // from an earlier try of this same version, cut off half way
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok || res.redirected) throw new Error(`${path}: ${res.status}`);
  await keep(path, res);
}

/** The history the crash exercise plays. Without it everything else still works, so a failure waits for the next visit. */
const keepData = () => Promise.all(CONFIG.data.map(async url => {
  if (await kept(url)) return;
  const res = await fetch(url);
  if (res.ok) await (await shelf()).put(url, res);
})).catch(() => {});

self.addEventListener('install', event => event.waitUntil((async () => {
  // Newer Chromes can look in the cache for a file without waking this worker, which saves a cheap phone some time.
  await event.addRoutes?.({ condition: { urlPattern: { pathname: '/_next/static/*' } }, source: { cacheName: CACHE } }).catch(() => {});
  await caches.open(CACHE);
  // One page, which brings the files that all of them share, and then a few at a time: a slow line isn't filled by us.
  const paths = [...CONFIG.keep, CONFIG.fallback];
  await keepPage(paths.shift());
  await Promise.all([1, 2, 3].map(async () => { while (paths.length) await keepPage(paths.shift()); }));
  await keepData();
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(CONFIG.prefix) && name !== CACHE) await caches.delete(name);
  await self.registration.navigationPreload?.enable(); // asks for the page while this file is still starting
  await self.clients.claim();
})()));

const answered = async net => { const res = await net; if (res.status >= 500) throw new Error(String(res.status)); return res; };

/** The network, or what is kept once that fails or the wait is over. Without anything kept, the network however long. */
async function freshOr(net, old) {
  if (!old) return net;
  let timer;
  const late = new Promise(r => { timer = setTimeout(r, CONFIG.wait, old); });
  return Promise.race([answered(net).catch(() => old), late]).finally(() => clearTimeout(timer));
}

/** Until December 2026 a lesson was at /course?lesson=buying. Our server leads those links on; so do we without it. */
async function moved({ pathname, searchParams }) {
  const to = `${pathname}/${searchParams.get('lesson')}`;
  return !searchParams.has('from') && CONFIG.keep.includes(to) && await kept(to) ? Response.redirect(to, 302) : undefined;
}

async function page(event, url) {
  const path = url.pathname;
  const net = Promise.resolve(event.preloadResponse).then(r => r || fetch(event.request));
  if (worksOffline(path)) {
    event.waitUntil(net.then(res => (res.ok && !res.redirected ? keep(path, res.clone()) : null)).then(keepData).catch(() => {}));
  }
  try {
    return await freshOr(net, await moved(url) ?? await kept(path));
  } catch (error) {
    const note = await kept(CONFIG.fallback);
    if (note) return note;
    throw error;
  }
}

/** Moving between pages without loading them afresh. When that hangs, failing makes Next.js load the page, which we have. */
async function part(request, path) {
  const late = new Promise((_, no) => { setTimeout(no, CONFIG.wait, new Error('slow')); });
  return (await kept(path)) ? Promise.race([fetch(request), late]) : fetch(request);
}

/** A message shared with the installed app (lib/shared.ts). It is held in memory only, not in a cache, until the tip check asks for
 *  it. Waiting keeps this worker alive, and keeps a newer one from taking its place with the message still here. */
let shared = null, handed = () => {};
async function takeShare(request) {
  handed();
  try {
    const form = await request.formData();
    shared = { title: form.get('title'), text: form.get('text'), url: form.get('url') };
  } catch { shared = null; } // the page then says that nothing came
  return Response.redirect(CONFIG.share.to, 303);
}
const held = () => new Promise(done => { handed = done; setTimeout(() => { if (handed === done) shared = null; done(); }, CONFIG.share.hold); });

self.addEventListener('message', event => {
  if (event.data?.take !== 'shared') return;
  event.ports[0]?.postMessage(shared);
  shared = null; handed();
});

// Parts that a page loads after it has opened, such as the search box, aren't named in it. The page says which it used.
self.addEventListener('message', event => {
  if (!Array.isArray(event.data?.used) || !worksOffline(event.data.path)) return;
  event.waitUntil(keepFiles(event.data.used.flatMap(u => u.match(FILE) ?? [])).catch(() => {}));
});

self.addEventListener('fetch', event => {
  const { request } = event, url = new URL(request.url);
  if (request.method === 'POST' && url.origin === self.location.origin && url.pathname === CONFIG.share.path) {
    event.respondWith(takeShare(request));
    event.waitUntil(held());
    return;
  }
  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin) {
    if (CONFIG.data.includes(url.href)) {
      const net = fetch(request);
      event.waitUntil(net.then(res => { const copy = res.clone(); return res.ok ? shelf().then(c => c.put(url.href, copy)) : null; }).catch(() => {}));
      event.respondWith(kept(url.href).then(old => freshOr(net, old)));
    }
    return;
  }
  if (request.mode === 'navigate') event.respondWith(page(event, url));
  else if (url.pathname.startsWith('/_next/static/')) event.respondWith(kept(request).then(r => r || fetch(request)));
  else if (url.searchParams.has('_rsc') && worksOffline(url.pathname)) event.respondWith(part(request, url.pathname));
});
