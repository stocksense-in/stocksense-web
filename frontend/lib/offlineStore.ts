'use client';
// Whether there is a connection, and whether the lessons are on this device (offline/worker.js keeps them).
import { useSyncExternalStore } from 'react';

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
