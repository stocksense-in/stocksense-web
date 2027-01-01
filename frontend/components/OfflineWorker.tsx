'use client';
// Starts the service worker (offline/worker.js) once a page has finished, or takes it out when it is switched off.
// Also sees to it that nobody goes on using an old version of the site that is still open.
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { CACHE_PREFIX, under } from '@/lib/offline';

const HOUR = 3_600_000, IDLE = 600_000;
const ours = async () => (await caches.keys()).filter(k => k.startsWith(CACHE_PREFIX));

/** A new worker takes the pages over first and throws the old version out after that. */
const cleared = (w: ServiceWorker | null) => new Promise<void>(done => {
  if (!w || w.state === 'activated') done(); else w.addEventListener('statechange', () => done(), { once: true });
});

/** A browser asks for the worker's file on its own as well; this is for one that has a page open at the time. */
async function remove(sw: ServiceWorkerContainer) {
  const names = await ours();
  if (!names.length) return;
  for (const r of await sw.getRegistrations()) if (r.active?.scriptURL.endsWith('/sw.js')) await r.unregister();
  await Promise.all(names.map(n => caches.delete(n)));
}

/** For someone who deletes everything: the kept pages say nothing about them, but everything means these too. */
export const forgetKept = async () => { if (navigator.serviceWorker && 'caches' in window) await remove(navigator.serviceWorker).catch(() => {}); };

/** `pages`: the addresses that work offline, with commas between them. The first visit to one of them starts the worker, and so does
 *  installing the site or opening it as an app, because a message shared from another app needs the worker (lib/shared.ts). */
export function OfflineWorker({ on, build, pages }: { on: boolean; build: string; pages: string }) {
  const learning = under(pages.split(','), usePathname() ?? '');
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw || !('caches' in window)) return;
    if (!on) { remove(sw).catch(() => {}); return; }
    const ctl = new AbortController(), { signal } = ctl;
    let had = !!sw.controller, old = false, touched = -Infinity, asked = Date.now();

    // What this page loaded after it opened. The worker keeps it when the page is one that works offline.
    const tell = () => sw.controller?.postMessage({ path: window.location.pathname, used: performance.getEntriesByType('resource').map(e => e.name).filter(n => n.includes('/_next/static/')) });
    const told = setTimeout(tell, 4000);

    // A page from before an update is loaded again when nobody is using it. Following a link does it too: Next.js
    // sees that the site was built again and loads the next page afresh.
    const renew = () => { if (old && Date.now() - touched > IDLE) window.location.reload(); };
    for (const e of ['pointerdown', 'keydown', 'scroll'] as const) window.addEventListener(e, () => { touched = Date.now(); }, { passive: true, signal });
    const timer = setInterval(renew, 60_000);
    sw.addEventListener('controllerchange', () => {
      if (!had) { had = true; tell(); return; }
      cleared(sw.controller).then(ours).then(names => { old = !names.includes(CACHE_PREFIX + build); renew(); }).catch(() => {});
    }, { signal });

    // An app left open for days never loads a page, which is when browsers look for an update.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') { tell(); return; }
      renew();
      if (Date.now() - asked < HOUR) return;
      asked = Date.now();
      sw.getRegistration().then(r => r?.update()).catch(() => {});
    }, { signal });
    return () => { ctl.abort(); clearInterval(timer); clearTimeout(told); };
  }, [on, build]);

  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!on || !sw || !('caches' in window)) return;
    const ctl = new AbortController(), { signal } = ctl;
    const start = () => { if (!signal.aborted) sw.register('/sw.js', { updateViaCache: 'none' }).catch(() => {}); };
    const later = () => { if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 5000 }); else setTimeout(start, 2000); };
    if (!learning && !window.matchMedia('(display-mode: standalone)').matches) window.addEventListener('appinstalled', start, { once: true, signal });
    else if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true, signal });
    return () => ctl.abort();
  }, [on, learning]);
  return null;
}
