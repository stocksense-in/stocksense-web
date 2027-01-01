// Only the tip check uses this. lib/offlineStore.ts is loaded by every page, so it isn't in there.
import { ANSWER_MS, type Parts } from './shared';

/** Takes a message shared from another app out of the worker's memory, where it is gone afterwards. Null when none is there. */
export function takeShared(): Promise<Parts | null> {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return Promise.resolve(null);
  return new Promise(done => {
    const { port1, port2 } = new MessageChannel();
    const late = setTimeout(done, ANSWER_MS, null); // a worker from before this was built says nothing
    port1.onmessage = e => { clearTimeout(late); port1.close(); done(e.data ?? null); };
    worker.postMessage({ take: 'shared' }, [port2]);
  });
}
