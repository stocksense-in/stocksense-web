// What the server asks the API for the pages it draws itself (app/stocks, app/funds, app/etfs, app/themes, app/learn, their pictures and sitemaps).
// The browser's own client, lib/api.ts, answers null both for "there is no such thing" and for "it isn't working". Here the two
// must never be mixed up: a page saying that Infosys doesn't exist would be kept for hours, and Google would drop the address.
import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import { API_URL, type Dividends, type Financials, type Holders, type StockDetail, type ThemeDetail, type UsualMetric } from './api';
import { movesWithPrices } from './metricPages';
import type { EtfDetail } from './etf';
import type { FundDetail } from './mf';
import type { MetricKey } from './types';

/** Kept this long, then drawn again behind the next visit. The data is written once an evening. A page's own `revalidate`
 *  has to be this number, written out: Next reads it without running the file. */
export const KEEP = 21_600;
const GIVE_UP_MS = 10_000;
/** Next keeps the API's answers apart from the pages, and a new deployment still finds them. They hold prices, and which similar
 *  companies are the largest. Asked with another header it keeps them separately, so a site built for delayed prices never draws from answers given before. */
const LATE: Record<string, string> = /^(1|true|yes|on)$/i.test(process.env.NEXT_PUBLIC_DELAYED_PRICES ?? '') ? { 'X-Site-Prices': 'delayed' } : {};

/** null only when the API says there is no such thing. Anything else that goes wrong is thrown, so that nothing is kept. */
async function ask<T>(path: string, keep = KEEP): Promise<T | null> {
  const once = () => fetch(`${API_URL}${path}`, { headers: { Accept: 'application/json', ...LATE }, next: { revalidate: keep }, signal: AbortSignal.timeout(GIVE_UP_MS) });
  let res = await once();
  if (res.status === 429) { // a search engine is reading many pages at once, and the API counts them all as ours
    await new Promise(done => setTimeout(done, 1000 * Math.min(5, Number(res.headers.get('retry-after')) || 1)));
    res = await once();
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`The API answered ${res.status} for ${path}`);
  return await res.json() as T;
}

export interface Addresses {
  companies: { symbol: string; enough: boolean }[];
  funds: { code: number; name: string; enough: boolean }[];
  themes: string[];
  etfs: { symbol: string; was: string[]; enough: boolean }[];
}

/** Everything with a page of its own. Throws when a list is empty: then the API is up but has lost its data. */
export const addresses = cache(async (kind: keyof Addresses): Promise<Addresses> => {
  const all = await ask<Addresses>('/addresses');
  if (!all?.[kind]?.length) throw new Error(`The API lists no ${kind}`);
  return all;
});

/** The API says "not found" for everything while its data is missing, so that answer only counts when it can still list the rest. */
async function trulyGone(kind: keyof Addresses, listed: (a: Addresses) => boolean): Promise<null> {
  if (listed(await addresses(kind))) throw new Error('Listed by the API, and not found by it');
  return null;
}

export interface Company { detail: StockDetail; fin: Financials | null; holders: Holders | null; divs: Dividends | null }

export const company = cache(async (symbol: string): Promise<Company | null> => {
  const at = `/stocks/${encodeURIComponent(symbol)}`;
  const detail = await ask<StockDetail>(at);
  if (!detail) return trulyGone('companies', a => a.companies.some(c => c.symbol === symbol));
  const { available } = detail;
  const [fin, holders, divs] = await Promise.all([
    available.financials ? ask<Financials>(`${at}/financials`) : null,
    available.holders ? ask<Holders>(`${at}/holders`) : null,
    available.dividends ? ask<Dividends>(`${at}/dividends`) : null,
  ]);
  return { detail, fin, holders, divs };
});

export const fund = cache(async (code: number): Promise<FundDetail | null> =>
  (await ask<FundDetail>(`/mf/funds/${code}`)) ?? trulyGone('funds', a => a.funds.some(f => f.code === code)));

export const theme = cache(async (id: string): Promise<ThemeDetail | null> =>
  (await ask<ThemeDetail>(`/themes/${id}`)) ?? trulyGone('themes', a => a.themes.includes(id)));

export const etf = cache(async (symbol: string): Promise<EtfDetail | null> =>
  (await ask<EtfDetail>(`/etfs/${encodeURIComponent(symbol)}`)) ?? trulyGone('etfs', a => a.etfs.some(e => e.symbol === symbol)));

const MONTH = 2_592_000;
/** Asks nobody anything: a page that used it is drawn again a minute later. */
const soon = unstable_cache(async () => null, ['soon'], { revalidate: 60 });

/** What is usual for a metric whose figures companies file. Never the P/E: see movesWithPrices. The rest of a metric's page is in
 *  the site, so it is shown whether the API answers or not: with the last figures kept, which say as of when they are, or with
 *  none for a minute, while the browser asks for them itself. */
export const usualFiled = cache(async (k: MetricKey): Promise<UsualMetric | null> => {
  if (movesWithPrices(k)) return null;
  const path = `/learn/metrics/${k}`;
  const found = await ask<UsualMetric>(path).catch(() => ask<UsualMetric>(path, MONTH)).catch(() => null);
  return found?.everyone ? found : soon();
});
