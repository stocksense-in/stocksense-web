'use client';
// One /mf/funds request per kind of fund, shared by every component on the page that shows it.
import { api } from './api';
import type { Fund, FundQuery } from './funds';

const cache = new Map<string, Promise<Fund[] | null>>();

export function loadFunds(q: FundQuery): Promise<Fund[] | null> {
  const key = `${q.category}|${q.tracks ?? ''}`;
  if (!cache.has(key)) {
    const p = api.mfFunds({ category: q.category, tracks: q.tracks, sort: 'return_3y', order: 'desc', limit: 200 })
      .then(r => r?.funds ?? null);
    p.then(r => { if (r === null) cache.delete(key); }); // try again next time if the API was down
    cache.set(key, p);
  }
  return cache.get(key)!;
}
