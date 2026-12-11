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
}

/** Filters plus how the results are sorted: everything a link or a saved screen carries. */
export interface Screen { filters: Filters; sort: Sort; order?: Order }

export interface SavedScreen { name: string; query: string } // query: canonical, from `toQuery`

export const EMPTY: Filters = {
  sector: '', cap: '', min_score: '', max_pe: '', min_roe: '', max_de: '',
  insiders: '', red_flags: '', funds: '', pledges: '',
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
};
// The order keys appear in a link, so the same screen always gives the same address.
const KEYS: (keyof Filters)[] = ['sector', 'cap', 'min_score', 'max_pe', 'min_roe', 'max_de', 'insiders', 'red_flags', 'funds', 'pledges'];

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
  p: Profile, qs: Query[], rules: { caps: ('large' | 'mid' | 'small')[]; maxDe: number | null },
): { filters: Filters; notes: string[] } {
  const q = qs[0];
  const filters: Filters = {
    ...EMPTY,
    sector: q?.sector ?? '',
    cap: rules.caps.length === 1 ? rules.caps[0] : '',
    min_score: q ? String(q.min_score) : '',
    max_de: q?.max_de != null ? String(q.max_de) : '',
    red_flags: q?.red_flags ?? '',
    pledges: q?.pledges ?? '',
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
