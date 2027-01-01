// The address of each lesson, metric and fund, and where the old addresses with a query went. A company's is companyHref in
// lib/company.ts, a theme's is themeHref in lib/themes.ts. Pure, tested in lib/addresses.test.ts.

import type { MetricKey } from './types';

/** Companies in alphabetical order, for a page the server draws and keeps: the API gives the largest first, and that order moves with prices. */
export const byName = <T extends { symbol: string; name: string | null }>(xs: T[]): T[] =>
  [...xs].sort((a, b) => (a.name ?? a.symbol).localeCompare(b.name ?? b.symbol, 'en'));

export const lessonHref = (id: string): string => `/course/${id}`;
/** One paragraph of a lesson, counted from 1 (LessonView gives each its id). */
export const lessonPartHref = (id: string, part: number): string => lessonHref(id) + (part > 0 ? `#part-${part}` : '');
/** Looking back at finished lessons (lib/recall.ts). No lesson may ever be called "recall". */
export const RECALL_HREF = '/course/recall';
/** The same lesson in Hindi (lib/courseHindi.ts), or without a lesson the Hindi list. No lesson may ever be called "hi". */
export const hindiHref = (id?: string): string => (id ? `/course/hi/${id}` : '/course/hi');
/** The lesson named by an address, in either language. */
export const lessonFromPath = (path: string | null): string | null => /^\/course\/(?:hi\/|(?!hi$))([a-z][a-z0-9-]*)$/.exec(path ?? '')?.[1] ?? null;

/** Each metric's page, by the words people search for. Links to them are out there: add, never rename. */
export const METRIC_SLUGS: Record<MetricKey, string> = {
  pe: 'pe-ratio', roe: 'return-on-equity', de: 'debt-to-equity', margin: 'net-profit-margin', promoter: 'promoter-holding', cagr: 'revenue-growth',
};
export const metricHref = (k: MetricKey): string => `/learn/${METRIC_SLUGS[k]}`;
/** The metric an address names; undefined when it names one we don't have, null when it is /learn itself or another page. */
export function metricFromPath(path: string | null): MetricKey | null | undefined {
  const slug = /^\/learn\/([^/]+)$/.exec(path ?? '')?.[1];
  return slug === undefined ? null : (Object.keys(METRIC_SLUGS) as MetricKey[]).find(k => METRIC_SLUGS[k] === slug);
}

/** A fund's name as it reads in its address: "Parag Parikh Flexi Cap Fund" gives "parag-parikh-flexi-cap". What a fund
 *  used to be called, in brackets, is left out, and a long name is cut between words. */
export function fundSlug(name: string): string {
  const words = name.replace(/\((?:erstwhile|formerly|earlier)[^)]*\)?/gi, ' ').normalize('NFKD').toLowerCase()
    .replace(/&/g, ' and ').replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  if (words.length > 1 && words[words.length - 1] === 'fund') words.pop();
  let slug = '';
  for (const w of words) {
    const longer = slug ? `${slug}-${w}` : w;
    if (longer.length > 60) break;
    slug = longer;
  }
  return slug;
}

/** `list` is the query of the list it was opened from, so the page can lead back there. Without a name the address
 *  still works: the server adds it. */
export function fundHref(f: { code: number; name?: string | null }, list = ''): string {
  const slug = fundSlug(f.name ?? '');
  return `/funds/${f.code}${slug ? `-${slug}` : ''}${list ? `?${list}` : ''}`;
}

/** The address of a view of the funds pages, from its query (toQuery or openQuery in lib/mf.ts). */
export function fundsAddress(query: string, name?: string): string {
  const rest = new URLSearchParams(query);
  const code = Number(rest.get('code'));
  rest.delete('code');
  return code ? fundHref({ code, name }, rest.toString()) : `/funds${rest.size ? `?${rest}` : ''}`;
}

const FUND = /^\/funds\/([1-9]\d{0,6})(?:-[^/]*)?$/;
export const fundFromPath = (path: string | null): number | null => Number(FUND.exec(path ?? '')?.[1] ?? 0) || null;

type Query = { get(name: string): string | null; toString(): string };
const SYMBOL = /^[A-Za-z0-9&_-]{1,20}$/;

/** Where an address from before December 2026 lives now, or null when it hasn't moved. The rest of its query is kept. */
export function movedTo(path: string, query: Query): string | null {
  const to = (name: string, ok: RegExp, address: (v: string) => string) => {
    const v = query.get(name)?.trim() ?? '';
    if (!ok.test(v)) return null;
    const rest = new URLSearchParams(query.toString());
    rest.delete(name);
    return address(v) + (rest.size ? `?${rest}` : '');
  };
  switch (path) {
    case '/analysis': return to('s', SYMBOL, v => `/stocks/${encodeURIComponent(v.toUpperCase())}`);
    case '/themes': return to('t', /^[A-Za-z][A-Za-z0-9-]{1,40}$/, v => `/themes/${v.toLowerCase()}`);
    // ?from=course&lesson=… on another page is the way back to a lesson, not the lesson.
    case '/course': return query.get('from') ? null : to('lesson', /^[a-z][a-z0-9-]*$/, lessonHref);
    // ?compare= puts funds side by side and wins over an open one, as it always did.
    case '/funds': return query.get('compare') !== null ? null : to('code', /^[1-9]\d{0,6}$/, v => `/funds/${v}`);
    default: return null;
  }
}

/** What has a page of its own. A list that isn't known, or is empty because the API lost its data, is left out. */
export interface Listed { companies?: ReadonlySet<string>; funds?: ReadonlyMap<number, string>; themes?: ReadonlySet<string>; /** Every symbol an ETF has or had, and today's. */ etfs?: ReadonlyMap<string, string>; lessons: ReadonlySet<string> }

/** What the server does with an address under /stocks, /funds, /etfs, /themes, /learn or /course before it draws anything:
 *  `go` to the one true address; `draw` the page of another address here; `none`: there is no such page, and this one address stands for all of them. */
export type Settled = { go: string } | { draw: string } | { none: string };

const NAMED = /^\/(stocks|funds|etfs|themes|learn|course\/hi|course)\/([^/]+)(\/opengraph-image[^/]*)?$/;
const THEME = /^[a-z][a-z0-9-]{1,40}$/;

/** Every page and picture is drawn and kept once for each address, so each may have only one. null: this is it, or none of ours.
 *  The addresses in `none` look like the ones they stand for, so that the page the server draws there fits the address the browser shows. */
export function settle(path: string, listed: Listed): Settled | null {
  const [, area, part, picture = ''] = NAMED.exec(path) ?? [];
  if (!area || part === 'sitemap.xml') return null;
  const at = (name: string): Settled | null => (name === part ? null : { go: `/${area}/${name}${picture}` });
  const none = (name: string): Settled | null => (name === part ? null : { none: `/${area}/${name}${picture}` }); // that page finds out itself
  const lower = part.toLowerCase();
  switch (area) {
    case 'stocks': {
      let symbol = '';
      try { symbol = decodeURIComponent(part).toUpperCase(); } catch { /* a stray % */ }
      if (!SYMBOL.test(symbol)) return none('~');
      return listed.companies && !listed.companies.has(symbol) ? none('-') : at(encodeURIComponent(symbol));
    }
    case 'funds': {
      const code = fundFromPath(`/funds/${part}`);
      if (!code) return none('0');
      if (!listed.funds) return part === String(code) ? null : { draw: `/funds/${code}${picture}` };
      const name = listed.funds.get(code);
      return name === undefined ? none('9999999') : at(fundHref({ code, name }).slice('/funds/'.length));
    }
    case 'etfs': {
      const symbol = part.toUpperCase();
      if (!/^[A-Z0-9-]{1,20}$/.test(symbol)) return none('~');
      const now = listed.etfs ? listed.etfs.get(symbol) : symbol;
      return now ? at(now) : none('-');
    }
    case 'themes': return !THEME.test(lower) ? none('0') : listed.themes && !listed.themes.has(lower) ? none('none') : at(lower);
    case 'learn': return Object.values(METRIC_SLUGS).includes(lower) ? at(lower) : none('none');
    default:
      if (area === 'course' && (part === 'hi' || part === RECALL_HREF.slice('/course/'.length))) return null;
      return listed.lessons.has(lower) ? at(lower) : none(/^[a-z][a-z0-9-]*$/.test(part) ? 'none' : '0');
  }
}
