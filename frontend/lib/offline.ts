// What works without a connection, and how the browser is told. offline/worker.js does the keeping; app/sw.js/route.ts
// puts the two together when the site is built. The worker is
// started by a page that works offline: someone who only looks up a company isn't sent the lessons. How updates and the off switch work: docs/launch-checklist.md, step 8.
// Pure, tested in lib/offline.test.ts.
import type { Page } from './types';

/** What the worker needs to take a message shared from another app: lib/shared.ts. */
export interface Share { path: string; to: string; hold: number }

/** Pages that need nothing from today. Addresses under theirs count too, such as one for each lesson. */
export const OFFLINE_PAGES: Page[] = ['course', 'crash', 'order'];

/** Shown in place of any other page when there is no connection. */
export const OFFLINE_FALLBACK = '/offline';

/** The only answers of the API that are ever kept: market history that ended years ago, each figure with its date.
 *  Never add anything holding a current price, score or fund figure: it would be shown later as if it were today's. */
export const KEPT_DATA = ['/learn/crashes'];

/** Every cache of ours starts with this, so that they can be found and removed. */
export const CACHE_PREFIX = 'stocksense-';

/** How long the network has to begin answering before the kept page is shown instead. */
export const WAIT_MS = 2000;

/** Off with NEXT_PUBLIC_OFFLINE=off: /sw.js then removes the worker and what it kept from every browser that has it. */
export const offlineOn = (env = process.env.NEXT_PUBLIC_OFFLINE, mode = process.env.NODE_ENV): boolean => mode === 'production' && env !== 'off';

export interface WorkerConfig { version: string; prefix: string; pages: string[]; keep: string[]; fallback: string; data: string[]; wait: number; share: Share }

/** Whether an address is one of `pages` or under one of them. The worker has the same rule. */
export const under = (pages: string[], path: string): boolean => pages.some(p => path === p || path.startsWith(`${p}/`));

/** `paths` are the offline pages' addresses, `lessons` every lesson's. What follows a "?" doesn't change what is sent. */
export function workerConfig({ version, paths, lessons, api, share }: { version: string; paths: string[]; lessons: string[]; api: string; share: Share }): WorkerConfig {
  const bare = (a: string) => a.split(/[?#]/)[0];
  return {
    version, prefix: CACHE_PREFIX, fallback: OFFLINE_FALLBACK, wait: WAIT_MS,
    pages: paths.map(bare),
    keep: [...new Set([...paths, ...lessons].map(bare))],
    data: KEPT_DATA.map(p => api + p), share,
  };
}

export const workerSource = (config: WorkerConfig, code: string): string => `const CONFIG = ${JSON.stringify(config)};\n${code}`;
