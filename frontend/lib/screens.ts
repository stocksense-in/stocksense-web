// Screener filters as a link, saved screens, and the filters an investment profile implies. Pure
// functions with only type imports, so `npm test` runs them directly (lib/screens.test.ts).
import type { Profile, Query } from './profile';

export type Cap = '' | 'large' | 'mid' | 'small';
export type Sort = 'score' | 'market_cap' | 'change_pct' | 'pe' | 'roe' | 'de' | 'name';
export type Order = 'asc' | 'desc';

/** The screener's filters as the form holds them: strings, '' meaning "any". */
export interface Filters {
  sector: string;
  cap: Cap;
  min_score: string;
  max_pe: string;
  min_roe: string;
  max_de: string;
  insiders: '' | 'buying';
  red_flags: '' | 'none';
  funds: '' | 'buying';
  pledges: '' | 'none' | 'rising';
  watch: '' | 'none';
}

/** Filters plus how the results are sorted: everything a link or a saved screen carries. */
export interface Screen { filters: Filters; sort: Sort; order?: Order }

export interface SavedScreen { name: string; query: string } // query: canonical, from `toQuery`

export const EMPTY: Filters = {
  sector: '', cap: '', min_score: '', max_pe: '', min_roe: '', max_de: '',
  insiders: '', red_flags: '', funds: '', pledges: '', watch: '',
};
export const SORTS: Sort[] = ['score', 'market_cap', 'change_pct', 'pe', 'roe', 'de', 'name'];
export const MAX_SCREENS = 20;
export const MAX_NAME = 40;

const NUMERIC = ['min_score', 'max_pe', 'min_roe', 'max_de'] as const;
const CHOICES: { [K in Exclude<keyof Filters, (typeof NUMERIC)[number] | 'sector'>]: readonly Filters[K][] } = {
  cap: ['large', 'mid', 'small'],
  insiders: ['buying'],
  red_flags: ['none'],
  funds: ['buying'],
  pledges: ['none', 'rising'],
  watch: ['none'],
};
// The order keys appear in a link, so the same screen always gives the same address.
const KEYS: (keyof Filters)[] = ['sector', 'cap', 'min_score', 'max_pe', 'min_roe', 'max_de', 'insiders', 'red_flags', 'funds', 'pledges', 'watch'];

const isNum = (v: string) => v.trim() !== '' && Number.isFinite(Number(v));

/** The address query for a screen ('' for the default screen), without the leading '?'. */
export function toQuery(s: Screen): string {
  const p = new URLSearchParams();
  for (const k of KEYS) {
    const v = s.filters[k].trim();
    if (!(NUMERIC as readonly string[]).includes(k)) { if (v) p.set(k, v); }
    else if (isNum(v)) p.set(k, String(Number(v)));
  }
  if (s.sort !== 'score') p.set('sort', s.sort);
  if (s.order) p.set('order', s.order);
  return p.toString();
}

/** A screen from an address query, keeping only values the screener understands. */
export function fromQuery(q: string | URLSearchParams): Screen {
  const p = typeof q === 'string' ? new URLSearchParams(q.replace(/^\?/, '')) : q;
  const f: Filters = { ...EMPTY };
  const sector = p.get('sector')?.trim() ?? '';
  if (/^[a-z0-9_-]{1,40}$/i.test(sector)) f.sector = sector;
  for (const k of NUMERIC) {
    const v = p.get(k)?.trim() ?? '';
    if (isNum(v)) f[k] = String(Number(v));
  }
  for (const k of Object.keys(CHOICES) as (keyof typeof CHOICES)[]) {
    const v = p.get(k) ?? '';
    if ((CHOICES[k] as readonly string[]).includes(v)) (f as unknown as Record<string, string>)[k] = v;
  }
  const sort = SORTS.find(s => s === p.get('sort')) ?? 'score';
  const o = p.get('order');
  return { filters: f, sort, ...(o === 'asc' || o === 'desc' ? { order: o } : {}) };
}

/** A name as stored: trimmed, inner spaces collapsed, at most MAX_NAME characters. */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME).trim();
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Saved screens from storage: well-formed entries only, names unique, at most MAX_SCREENS. */
export function parseScreens(raw: string | null): SavedScreen[] {
  if (!raw) return [];
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(v)) return [];
  const out: SavedScreen[] = [];
  for (const x of v) {
    if (!x || typeof x !== 'object') continue;
    const { name, query } = x as Record<string, unknown>;
    if (typeof name !== 'string' || typeof query !== 'string') continue;
    const n = cleanName(name);
    if (!n || out.some(s => same(s.name, n))) continue;
    out.push({ name: n, query: toQuery(fromQuery(query)) });
    if (out.length >= MAX_SCREENS) break;
  }
  return out;
}

export type ScreensResult = { ok: true; list: SavedScreen[] } | { ok: false; error: string };

/** Save a screen under a name. Saving under a name already in the list replaces that screen. */
export function addScreen(list: SavedScreen[], name: string, query: string): ScreensResult {
  const n = cleanName(name);
  if (!n) return { ok: false, error: 'Give the screen a name.' };
  const q = toQuery(fromQuery(query));
  const i = list.findIndex(s => same(s.name, n));
  if (i >= 0) return { ok: true, list: list.map((s, j) => (j === i ? { name: n, query: q } : s)) };
  if (list.length >= MAX_SCREENS) return { ok: false, error: `You can keep ${MAX_SCREENS} screens. Delete one to save another.` };
  return { ok: true, list: [...list, { name: n, query: q }] };
}

export function renameScreen(list: SavedScreen[], from: string, to: string): ScreensResult {
  const n = cleanName(to);
  if (!n) return { ok: false, error: 'Give the screen a name.' };
  const i = list.findIndex(s => same(s.name, from));
  if (i < 0) return { ok: false, error: 'That screen is no longer saved.' };
  if (list.some((s, j) => j !== i && same(s.name, n))) return { ok: false, error: `A screen called “${n}” already exists.` };
  return { ok: true, list: list.map((s, j) => (j === i ? { ...s, name: n } : s)) };
}

export function removeScreen(list: SavedScreen[], name: string): SavedScreen[] {
  return list.filter(s => !same(s.name, name));
}

/** The screener filters an investment profile implies, and what the screener can't express.
 *  `qs` is `queries(p)` and `rules` is `RULES[p.risk]` from lib/profile.ts: the same rules the Niche
 *  Stocks page screens with. The screener takes one sector and one size band at a time. */
export function profileFilters(
  p: Profile, qs: Query[], rules: { caps: ('large' | 'mid' | 'small')[]; maxDe: number | null; maxPe?: number | null },
): { filters: Filters; notes: string[] } {
  const q = qs[0];
  const filters: Filters = {
    ...EMPTY,
    sector: q?.sector ?? '',
    cap: rules.caps.length === 1 ? rules.caps[0] : '',
    min_score: q ? String(q.min_score) : '',
    max_pe: rules.maxPe ? String(rules.maxPe) : '',
    max_de: q?.max_de != null ? String(q.max_de) : '',
    red_flags: q?.red_flags ?? '',
    pledges: q?.pledges ?? '',
    watch: q ? 'none' : '',
  };
  const notes: string[] = [];
  if (p.sectors.length > 1) notes.push(`Your profile names ${p.sectors.length} sectors; the screener shows one at a time, starting with the first.`);
  if (rules.caps.length > 1 && rules.caps.length < 3) {
    notes.push(`Your profile takes ${rules.caps.join(' and ')} caps; the screener filters one size band at a time, so every size is shown.`);
  }
  if (rules.maxDe != null && !filters.max_de) {
    notes.push(filters.sector
      ? 'Debt to equity is left open: lenders borrow to lend, so it says nothing about their risk.'
      : `Debt to equity is left open so banks and lenders stay in; your profile keeps others at ${rules.maxDe} or less.`);
  }
  return { filters, notes };
}

// ── the new interface's screener page ────────────────────────────────────────

/** Ready-made ways of looking at companies. Each leaves out red flags, as a filter people can see and remove. */
export const IDEAS: { id: string; label: string; hint: string; screen: Screen }[] = [
  { id: 'quality', label: 'Good returns, little debt', hint: 'ROE 18% or more, debt under half of equity',
    screen: { filters: { ...EMPTY, min_roe: '18', max_de: '0.5', red_flags: 'none', watch: 'none' }, sort: 'score' } },
  { id: 'value', label: 'Lower price for its profits', hint: 'Large companies, P/E 15 or less, ROE 12% or more. Cheap can be cheap for a reason',
    screen: { filters: { ...EMPTY, cap: 'large', max_pe: '15', min_roe: '12', red_flags: 'none', watch: 'none' }, sort: 'score' } },
  { id: 'healthy', label: 'Good on most of six numbers', hint: 'Score 65 or more. One weak number can still hide behind five good ones',
    screen: { filters: { ...EMPTY, min_score: '65', red_flags: 'none', watch: 'none' }, sort: 'score' } },
  { id: 'small', label: 'Small, with good returns and little debt', hint: 'Worth under ₹30,000 crore. Many are hard to sell, so look at how much is traded before anything else',
    screen: { filters: { ...EMPTY, cap: 'small', min_roe: '18', max_de: '0.5', red_flags: 'none', watch: 'none' }, sort: 'score' } },
  { id: 'large', label: 'Large companies', hint: 'Worth over ₹1 lakh crore, largest first',
    screen: { filters: { ...EMPTY, cap: 'large', red_flags: 'none', watch: 'none' }, sort: 'market_cap' } },
  { id: 'owners', label: 'Owners buying their own shares', hint: 'Large companies whose promoters and directors bought more than they sold',
    screen: { filters: { ...EMPTY, cap: 'large', insiders: 'buying', red_flags: 'none', watch: 'none' }, sort: 'score' } },
];

/** What to show for an address. With nothing chosen that is the largest companies: an unfiltered list by
 *  score would read as a tip sheet. An address that names a sort is honoured as it is. */
export function shownScreen(q: string | URLSearchParams): { screen: Screen; chosen: boolean } {
  const p = typeof q === 'string' ? new URLSearchParams(q.replace(/^\?/, '')) : q;
  const screen = fromQuery(p);
  const chosen = filterCount(screen.filters) > 0 || SORTS.some(s => s === p.get('sort')) || screen.order !== undefined;
  return chosen ? { screen, chosen } : { screen: { filters: EMPTY, sort: 'market_cap' }, chosen };
}

export const filterCount = (f: Filters): number => KEYS.filter(k => f[k].trim() !== '').length;

/** Each filter in force, in words, in the order they appear in a link. */
export function filterChips(f: Filters, sectorLabel: (code: string) => string): { key: keyof Filters; label: string }[] {
  const words: Record<keyof Filters, (v: string) => string> = {
    sector: sectorLabel,
    cap: v => ({ large: 'Large companies', mid: 'Mid-sized companies', small: 'Small companies' })[v] ?? v,
    min_score: v => `Score ${v} or more`, max_pe: v => `P/E ${v} or less`, min_roe: v => `ROE ${v}% or more`, max_de: v => `Debt ${v} or less`,
    insiders: () => 'Owners buying', red_flags: () => 'No red flags', watch: () => 'Not under extra watch', funds: () => 'Funds buying',
    pledges: v => (v === 'rising' ? 'Pledges rising' : 'No pledges'),
  };
  return KEYS.filter(k => f[k].trim() !== '').map(key => ({ key, label: words[key](f[key].trim()) }));
}

/** A typed number as a filter holds it: '' for none, null when it isn't a number the filter can use. */
export function typedNumber(text: string, min = -Infinity, max = Infinity): string | null {
  const t = text.replace(/[\s,%×]/g, '');
  if (!t) return '';
  return isNum(t) && Number(t) >= min && Number(t) <= max ? String(Number(t)) : null;
}

/** The order a sort starts in, matching the API: cheapest, least and A to Z first, otherwise highest first. */
export const firstOrder = (s: Sort): Order => (s === 'pe' || s === 'de' || s === 'name' ? 'asc' : 'desc');

/** Pressing a column: sort by it, or turn the order round when it is already the sort. */
export function pressSort(s: Screen, by: Sort): Pick<Screen, 'sort' | 'order'> {
  if (s.sort !== by) return { sort: by };
  const next: Order = (s.order ?? firstOrder(by)) === 'asc' ? 'desc' : 'asc';
  return next === firstOrder(by) ? { sort: by } : { sort: by, order: next };
}

const SORT_WORDS: Record<Sort, { asc: string; desc: string }> = {
  score: { desc: 'Highest score', asc: 'Lowest score' }, market_cap: { desc: 'Largest', asc: 'Smallest' },
  pe: { asc: 'Lowest P/E', desc: 'Highest P/E' }, roe: { desc: 'Highest ROE', asc: 'Lowest ROE' },
  de: { asc: 'Least debt', desc: 'Most debt' }, name: { asc: 'Name, A to Z', desc: 'Name, Z to A' },
  change_pct: { desc: 'Rose most today', asc: 'Fell most today' },
};
/** `day`: which day's prices these are, when they aren't today's. */
export const sortWords = (sort: Sort, order: Order = firstOrder(sort), day = 'today'): string => SORT_WORDS[sort][order].replace('today', day);

/** Large, mid-sized or small, by market value in ₹ crore. The one definition: every page that puts a company in a size
 *  uses this, and `cap` in the API has the same lines. Fund houses go by rank instead (the 100th and 250th largest),
 *  which came to about the same on 25 December 2026: ₹1.12 lakh crore and ₹35,500 crore. */
export function sizeOf(marketCap: number | null | undefined): Exclude<Cap, ''> | null {
  if (marketCap === null || marketCap === undefined) return null;
  return marketCap >= 100_000 ? 'large' : marketCap >= 30_000 ? 'mid' : 'small';
}
export const SIZE_WORDS: Record<Exclude<Cap, ''>, string> = { large: 'Large', mid: 'Mid-sized', small: 'Small' };

/** The figures a row should show: what was filtered or sorted on, or P/E and ROE when neither names one. */
export function rowFigures(s: Screen): ('pe' | 'roe' | 'de')[] {
  const on = (['pe', 'roe', 'de'] as const).filter(k => s.sort === k || s.filters[({ pe: 'max_pe', roe: 'min_roe', de: 'max_de' } as const)[k]].trim() !== '');
  return on.length ? on : ['pe', 'roe'];
}

/** "26–50 of 86" */
export const pageRange = (page: number, size: number, total: number): string =>
  `${((page - 1) * size + 1).toLocaleString('en-IN')}–${Math.min(page * size, total).toLocaleString('en-IN')} of ${total.toLocaleString('en-IN')}`;
