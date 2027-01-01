'use client';
// Whether there is a connection, and whether the lessons are on this device (offline/worker.js keeps them).
import { useSyncExternalStore } from 'react';
import { ANSWER_MS, type Parts } from './shared';

const watch = (names: string[], on: () => EventTarget | undefined) => (onChange: () => void) => {
  const target = on();
  for (const n of names) target?.addEventListener(n, onChange);
  return () => { for (const n of names) target?.removeEventListener(n, onChange); };
};

const line = watch(['online', 'offline'], () => window);
const worker = watch(['controllerchange'], () => navigator.serviceWorker);

/** True only when the browser is sure: on a line that is up but dead it still says there is a connection. */
export const useNoConnection = (): boolean => useSyncExternalStore(line, () => !navigator.onLine, () => false);

/** A worker takes over only after it has kept every lesson. */
export const useLessonsKept = (): boolean => useSyncExternalStore(worker, () => !!navigator.serviceWorker?.controller, () => false);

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
