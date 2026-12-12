// The mutual fund explorer (/funds): how categories group, the view a link carries, how each
// figure reads against the fund's category, the goal planner's checks for one fund, and the NAV
// chart's maths. Pure, with type imports only, so `npm test` runs it (lib/mf.test.ts).
// Data: /mf/categories, /mf/funds, /mf/funds/{code} (backend/stocksense/mf.py).
import type { Fund, FundQuery, Pick } from './funds';

// ── API shapes ───────────────────────────────────────────────────────────────

export interface Medians {
  return_1y: number | null;
  return_3y: number | null;
  return_5y: number | null;
  rolling_3y_beat_pct: number | null;
  volatility: number | null;
  max_drawdown: number | null;
}

export interface FundCategory { group: string; category: string; funds: number; median: Medians }
export interface FundCategories { as_of: string | null; notes: Record<string, string>; categories: FundCategory[] }

export interface FundSummary extends Fund {
  group: string;
  isin: string | null;
  nav: number;
  nav_date: string;
  launched: string | null;
  history_from: string;
  drawdown_peak: string | null;
  drawdown_trough: string | null;
}

export interface FundList { as_of: string | null; total: number; funds: FundSummary[] }

export interface NavPoint { date: string; nav: number }

export interface FundDetail extends FundSummary {
  category_median: Medians | null;
  category_funds: number;
  weekly: NavPoint[];
}

// ── kinds of fund ────────────────────────────────────────────────────────────

export type Kind = 'equity' | 'debt' | 'hybrid' | 'other';
export const KINDS: Kind[] = ['equity', 'debt', 'hybrid', 'other'];
export const KIND_LABELS: Record<Kind, string> = { equity: 'Equity', debt: 'Debt', hybrid: 'Hybrid', other: 'Other' };
export const KIND_NOTES: Record<Kind, string> = {
  equity: 'Shares of companies: the most growth over long periods, and the deepest falls on the way.',
  debt: 'Bonds and deposits lent to governments, banks and companies: steadier, lower returns.',
  hybrid: 'A mix of shares, bonds and sometimes gold, in proportions each category sets.',
  other: 'Funds that hold other funds (gold, overseas), and retirement, children’s and life-cycle funds.',
};

/** Equity, debt or hybrid by what a fund holds: index funds join the kind they track. */
export function kindOf(c: { group: string; category: string }): Kind {
  const g = c.group.toLowerCase();
  if (g === 'equity' || g === 'debt' || g === 'hybrid') return g;
  if (g === 'index fund') {
    const inner = /\((equity|debt|hybrid)\)/i.exec(c.category)?.[1]?.toLowerCase();
    if (inner === 'equity' || inner === 'debt' || inner === 'hybrid') return inner;
  }
  return 'other';
}

export interface KindGroup { kind: Kind; label: string; note: string; funds: number; categories: FundCategory[] }

/** Categories under equity, debt, hybrid and other, by name with index funds last; empty kinds left out. */
export function groupCategories(cats: FundCategory[]): KindGroup[] {
  return KINDS.map(kind => {
    const mine = cats.filter(c => kindOf(c) === kind).sort((a, b) =>
      Number(a.group === 'Index Fund') - Number(b.group === 'Index Fund') || a.category.localeCompare(b.category));
    return { kind, label: KIND_LABELS[kind], note: KIND_NOTES[kind], funds: mine.reduce((n, c) => n + c.funds, 0), categories: mine };
  }).filter(g => g.categories.length > 0);
}

// ── the view a link carries ──────────────────────────────────────────────────

export type Sort = 'return_1y' | 'return_3y' | 'return_5y' | 'rolling_3y_beat_pct' | 'volatility' | 'max_drawdown' | 'age_years' | 'name';
export type Order = 'asc' | 'desc';

/** Sort choices with the order that puts the most useful first (smallest fall, steadiest, oldest). */
export const SORTS: { key: Sort; label: string; best: Order }[] = [
  { key: 'return_3y', label: '3-year return', best: 'desc' },
  { key: 'return_1y', label: '1-year return', best: 'desc' },
  { key: 'return_5y', label: '5-year return', best: 'desc' },
  { key: 'rolling_3y_beat_pct', label: 'Consistency', best: 'desc' },
  { key: 'volatility', label: 'Volatility', best: 'asc' },
  { key: 'max_drawdown', label: 'Worst fall', best: 'desc' },
  { key: 'age_years', label: 'Age', best: 'desc' },
  { key: 'name', label: 'Name', best: 'asc' },
];
export const DEFAULT_SORT: Sort = 'return_3y';
export const PAGE_SIZE = 25;
export const MAX_Q = 80; // the API's limit on search words

export interface View {
  category: string;   // '' for every category
  q: string;
  sort: Sort;
  order?: Order;      // left out: the sort's best-first order
  page: number;       // from 1
  code?: number;      // the fund open in detail
}

export const EMPTY_VIEW: View = { category: '', q: '', sort: DEFAULT_SORT, page: 1 };

const CATEGORY = /^[\w &()'’/.,+-]{1,60}$/;
const CODE = /^\d{1,7}$/;

export const bestOrder = (s: Sort): Order => SORTS.find(x => x.key === s)?.best ?? 'desc';
export const orderOf = (v: View): Order => v.order ?? bestOrder(v.sort);

/** The address query for a view ('' for the default), keys always in the same order, without '?'. */
export function toQuery(v: View): string {
  const p = new URLSearchParams();
  if (v.category) p.set('category', v.category);
  const q = v.q.trim().replace(/\s+/g, ' ').slice(0, MAX_Q);
  if (q) p.set('q', q);
  if (v.sort !== DEFAULT_SORT) p.set('sort', v.sort);
  if (v.order && v.order !== bestOrder(v.sort)) p.set('order', v.order);
  if (v.page > 1) p.set('page', String(v.page));
  if (v.code) p.set('code', String(v.code));
  return p.toString();
}

/** A view from an address query, keeping only values the explorer understands. */
export function fromQuery(q: string | URLSearchParams): View {
  const p = typeof q === 'string' ? new URLSearchParams(q.replace(/^\?/, '')) : q;
  const category = p.get('category')?.trim() ?? '';
  const sort = SORTS.find(s => s.key === p.get('sort'))?.key ?? DEFAULT_SORT;
  const o = p.get('order');
  const page = Number(p.get('page'));
  const code = p.get('code')?.trim() ?? '';
  return {
    category: CATEGORY.test(category) ? category : '',
    q: (p.get('q') ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_Q),
    sort,
    ...((o === 'asc' || o === 'desc') && o !== bestOrder(sort) ? { order: o } : {}),
    page: Number.isInteger(page) && page > 1 && page <= 1000 ? page : 1,
    ...(CODE.test(code) && Number(code) > 0 ? { code: Number(code) } : {}),
  };
}

/** The /mf/funds query for a view's page, always naming the order (the API's default has changed before). */
export function listQuery(v: View, pageSize = PAGE_SIZE) {
  return {
    category: v.category || undefined, q: v.q || undefined, sort: v.sort, order: orderOf(v),
    limit: pageSize, offset: (v.page - 1) * pageSize,
  };
}

/** Clicking a column: a new sort starts best-first on page 1; the same sort flips its order. */
export function sortBy(v: View, s: Sort): View {
  if (s !== v.sort) return { ...v, sort: s, order: undefined, page: 1 };
  const flip: Order = orderOf(v) === 'asc' ? 'desc' : 'asc';
  return { ...v, order: flip === bestOrder(s) ? undefined : flip, page: 1 };
}

export const pages = (total: number, pageSize = PAGE_SIZE) => Math.max(1, Math.ceil(total / pageSize));

// ── formatting ───────────────────────────────────────────────────────────────

export function pct(v: number | null | undefined, digits = 1, signed = false): string {
  if (v == null || Number.isNaN(v)) return '—';
  return `${signed && v > 0 ? '+' : ''}${v.toFixed(digits)}%`;
}

/** Percentage points between two figures, signed: "+2.3 pts". */
export function pts(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return '—';
  const r = Number(v.toFixed(digits));
  return `${r > 0 ? '+' : ''}${(r === 0 ? 0 : r).toFixed(digits)} pts`;
}

/** "2026-12-11" → "11 Dec 2026". */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function fmtAge(years: number | null | undefined): string {
  if (years == null || Number.isNaN(years)) return '—';
  if (years < 1) return 'under a year';
  const y = Math.floor(years * 10) / 10;
  return `${y % 1 === 0 ? y.toFixed(0) : y.toFixed(1)} year${y === 1 ? '' : 's'}`;
}

// ── each figure against the category ─────────────────────────────────────────

export type Tone = 'good' | 'fair' | 'weak';
export interface Reading { tone: Tone | null; text: string }

/** The record a fund needs before its figures say much, by kind (the planner's own minimum when it has one). */
export const minAge = (kind: Kind, q?: FundQuery | null) => q?.minAge ?? (kind === 'equity' ? 5 : 3);

/** A return against the category's median fund: within a twentieth of the median (at least 0.2 pts) reads as in line. */
export function readReturn(value: number | null, median: number | null | undefined, years: 1 | 3 | 5): Reading {
  if (value == null) {
    return { tone: null, text: years === 1 ? 'Less than a year old, so no 1-year return yet.' : `Younger than ${years} years, so no ${years}-year return yet.` };
  }
  if (median == null) return { tone: null, text: 'Too few funds in the category with this figure to compare.' };
  const gap = value - median;
  const tol = Math.max(0.2, Math.abs(median) * 0.05);
  if (gap > tol) return { tone: 'good', text: `${pts(gap)} ahead of the typical fund in its category (${pct(median)}).` };
  if (gap < -tol) return { tone: 'weak', text: `${pts(gap)} behind the typical fund in its category (${pct(median)}).` };
  return { tone: 'fair', text: `In line with the typical fund in its category (${pct(median)}).` };
}

export function readConsistency(value: number | null, periods: number | null): Reading {
  if (value == null) {
    return { tone: null, text: 'Not measured yet: it needs about 3½ years of history, and five or more funds in the category to compare with each week.' };
  }
  const over = periods ? ` (${periods.toLocaleString('en-IN')} weekly 3-year periods)` : '';
  if (value >= 60) return { tone: 'good', text: `Ahead of the category's middle fund in ${pct(value, 0)} of periods${over}: most of the time.` };
  if (value >= 40) return { tone: 'fair', text: `Ahead in ${pct(value, 0)} of periods${over}: about as often as behind.` };
  return { tone: 'weak', text: `Ahead in only ${pct(value, 0)} of periods${over}: behind the typical fund more often than not.` };
}

/** Volatility against the category: within a tenth of the median reads as typical; lower is steadier. */
export function readVolatility(value: number | null, median: number | null | undefined): Reading {
  if (value == null) return { tone: null, text: 'Needs a year of weekly NAVs.' };
  if (median == null || median <= 0) return { tone: null, text: '' };
  const r = value / median;
  if (r < 0.9) return { tone: 'good', text: `Steadier than the typical fund in its category (${pct(median)}).` };
  if (r > 1.1) return { tone: 'weak', text: `Swings more than the typical fund in its category (${pct(median)}).` };
  return { tone: 'fair', text: `About as bumpy as the typical fund in its category (${pct(median)}).` };
}

/** The worst fall against the category's (both negative): a fall a tenth smaller than the median reads as shallower. */
export function readDrawdown(value: number | null, median: number | null | undefined, historyFrom?: string | null): Reading {
  if (value == null) return { tone: null, text: 'Not enough history yet.' };
  const late = historyFrom && historyFrom > '2020-04-30'
    ? ' Its record starts after the 2020 crash, so it hasn’t been through a fall that deep.' : '';
  if (median == null || median >= 0) return { tone: null, text: late.trim() };
  const r = value / median;
  if (r < 0.9) return { tone: 'good', text: `A shallower fall than the typical fund in its category (${pct(median, 0)}).${late}` };
  if (r > 1.1) return { tone: 'weak', text: `A deeper fall than the typical fund in its category (${pct(median, 0)}).${late}` };
  return { tone: 'fair', text: `About as deep as the typical fund in its category (${pct(median, 0)}).${late}` };
}

export function readAge(years: number | null, need: number): Reading {
  if (years == null) return { tone: null, text: '' };
  return years >= need
    ? { tone: 'good', text: `More than the ${need} years a record of this kind of fund needs to say much.` }
    : { tone: 'weak', text: `Less than ${need} years: too short a record to judge it by.` };
}

/** What a healthy figure looks like, by kind of fund. */
export function healthy(metric: 'return' | 'consistency' | 'volatility' | 'max_drawdown' | 'age' | 'min_investment', kind: Kind, need = 5): string {
  switch (metric) {
    case 'return':
      return 'At or above the category’s middle fund over 3 and 5 years. One strong year proves little: compare funds of the same category only.';
    case 'consistency':
      return 'Above 50% means ahead of the typical fund more often than not; 60% or more is a strong record. Past consistency, not a promise.';
    case 'volatility':
      return kind === 'debt'
        ? 'Lower is steadier. Liquid and overnight funds barely move (under 1%); longer-duration and gilt funds swing more with interest rates.'
        : kind === 'equity'
          ? 'Lower is a smoother ride. Equity funds mostly sit between 12% and 20%; small and mid caps at the top of that range.'
          : 'Lower is a smoother ride. Compare with the category’s typical fund: what it holds sets how much it swings.';
    case 'max_drawdown':
      return kind === 'debt'
        ? 'Near zero for most debt funds; a sudden drop usually means a bond it held defaulted.'
        : 'Shallower than the category’s typical fund. Ask whether you could sit through a fall this deep without selling.';
    case 'age':
      return `${need}+ years for this kind of fund, so its record covers good years and bad.`;
    case 'min_investment':
      return 'Most funds start between ₹100 and ₹5,000 for a lump sum; a SIP can often start lower.';
  }
}

// ── the goal planner's checks ────────────────────────────────────────────────

/** The planner's kind of fund (lib/funds.ts FUND_QUERIES) this fund belongs to, if any. */
export function plannerKind(f: { category: string; tracks: string | null }, queries: Record<string, FundQuery>): { kind: string; q: FundQuery } | null {
  for (const [kind, q] of Object.entries(queries)) {
    if (q.category === f.category && (!q.tracks || q.tracks === f.tracks)) return { kind, q };
  }
  return null;
}

export interface Check { label: string; ok: boolean }
export interface Verdict {
  kind: string;
  passes: boolean;
  rank: number | null;     // place among the funds that pass, by the planner's order
  of: number;              // how many pass
  listed: boolean;         // among the ones the planner shows
  reason: string | null;   // the planner's own words for why it is listed
  checks: Check[];
}

/**
 * Whether a fund passes the planner's checks for its kind. `picks` is lib/funds.ts pickFunds over the
 * fund's peers with no limit, so passing and the order come from the planner itself; the checks only
 * say which threshold a fund that doesn't pass falls short of.
 */
export function verdict(fund: Fund, kind: string, q: FundQuery, picks: Pick[], show: number, minPeriods: number): Verdict {
  const i = picks.findIndex(p => p.fund.code === fund.code);
  const age = fund.age_years ?? 0;
  const checks: Check[] = [
    { label: `${fmtAge(fund.age_years)} of history (needs ${q.minAge}+)`, ok: age >= q.minAge },
    { label: fund.return_3y == null ? 'No 3-year return yet' : `3-year return ${pct(fund.return_3y)}`, ok: fund.return_3y != null },
  ];
  if (q.style !== 'passive') {
    const periods = fund.rolling_3y_periods ?? 0;
    checks.push({
      label: fund.rolling_3y_beat_pct == null
        ? `Consistency not measured yet (needs ${minPeriods}+ rolling 3-year periods)`
        : `Consistency over ${periods.toLocaleString('en-IN')} rolling 3-year periods (needs ${minPeriods}+)`,
      ok: fund.rolling_3y_beat_pct != null && periods >= minPeriods,
    });
  }
  return {
    kind, checks, of: picks.length, passes: i >= 0, rank: i >= 0 ? i + 1 : null, listed: i >= 0 && i < show,
    reason: i >= 0 ? picks[i].reason : null,
  };
}

// ── NAV chart ────────────────────────────────────────────────────────────────

export const RANGES: { key: string; label: string; years: number | null }[] = [
  { key: '1y', label: '1Y', years: 1 }, { key: '3y', label: '3Y', years: 3 }, { key: '5y', label: '5Y', years: 5 }, { key: 'all', label: 'All', years: null },
];

/** "2026-12-11" minus n years, as a date string (29 Feb becomes 28 Feb). */
export function yearsBefore(iso: string, years: number): string {
  const y = Number(iso.slice(0, 4)) - years;
  const md = iso.slice(5, 10) === '02-29' ? '02-28' : iso.slice(5, 10);
  return `${String(y).padStart(4, '0')}-${md}`;
}

/** The points from `years` before the last one (all of them for null), starting with the last on or before that day. */
export function lastYears(points: NavPoint[], years: number | null): NavPoint[] {
  if (years == null || points.length < 2) return points;
  const from = yearsBefore(points[points.length - 1].date, years);
  const i = points.findIndex(p => p.date > from);
  if (i <= 0) return points;
  return points.slice(i - 1);
}

const DAY = 86_400_000;
export const yearsBetween = (a: string, b: string) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY / 365.25;

/** How the NAV moved over the points: total change and, over a year or more, the yearly rate (CAGR), both %. */
export function navChange(points: NavPoint[]): { total: number; yearly: number | null; years: number } | null {
  if (points.length < 2) return null;
  const a = points[0], b = points[points.length - 1];
  if (!(a.nav > 0)) return null;
  const years = yearsBetween(a.date, b.date);
  const ratio = b.nav / a.nav;
  return { total: (ratio - 1) * 100, yearly: years >= 0.99 ? (ratio ** (1 / years) - 1) * 100 : null, years };
}
