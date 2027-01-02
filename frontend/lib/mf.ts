// The mutual fund explorer (/funds): how categories group, the view a link carries, how each
// figure reads against the fund's category, the goal planner's checks for one fund, and the NAV
// chart's maths. Pure, so `npm test` runs it (lib/mf.test.ts).
// Data: /mf/categories, /mf/funds, /mf/funds/{code} (backend/stocksense/mf.py).
import { type Fund, type FundQuery, maxFallOf, MIN_PERIODS, type Pick, recordAge } from './funds.ts';
import { rulesOn, TEXT_DAY } from './rules.ts';
import { count } from './rulesWords.ts';

import { fmtDate } from './dates.ts';

export { fmtDate };

// ── API shapes ───────────────────────────────────────────────────────────────

export interface Medians {
  return_1y: number | null;
  return_3y: number | null;
  return_5y: number | null;
  rolling_3y_beat_pct: number | null;
  volatility: number | null;
  max_drawdown: number | null;
}

/** `fall_through_2020`: the middle worst fall of the funds already open before that crash. The plain median also has younger, untried ones.
 *  `mixed`: its funds hold such different things that they have no middle one, and every median is null. */
export interface FundCategory { group: string; category: string; funds: number; mixed?: boolean; median: Medians; fall_through_2020?: number | null }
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
  moved?: Moved | null;
  similar_drawdown?: number | null;    // the middle worst fall of similar funds over the same weeks
}

/** What a fund was called at the house that had it before another took it over, and the first value under its code of today. */
export interface Moved { was: string; amc: string; on: string }

export interface FundList { as_of: string | null; total: number; funds: FundSummary[] }

export interface NavPoint { date: string; nav: number }

/** Money spread evenly over every fund of a kind, closed and merged ones included, in the same weeks as the fund's NAVs. */
export interface AverageFund { by: 'category' | 'tracks' | 'kind'; name: string; funds: number; closed: number; values: (number | null)[] }

export interface FundDetail extends FundSummary {
  average?: AverageFund | null;        // the average fund of its kind; missing in files written before it existed
  nifty?: AverageFund | null;          // for share funds: the average index fund that copies the NIFTY 50
  category_median: Medians | null;     // of its kin where it has one, else of its category
  category_funds: number;
  mixed?: boolean;                     // its category mixes too much to compare within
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
export const minAge = (kind: Kind, q?: FundQuery | null) => q?.minAge ?? (kind === 'equity' || kind === 'other' ? 5 : 3);

/** A return against the middle one of similar funds (the category, or the narrower kind inside a mixed one): within a twentieth of the median (at least 0.2 pts) reads as in line. */
export function readReturn(value: number | null, median: number | null | undefined, years: 1 | 3 | 5): Reading {
  if (value == null) {
    return { tone: null, text: years === 1 ? 'Less than a year old, so no 1-year return yet.' : `Younger than ${years} years, so no ${years}-year return yet.` };
  }
  if (median == null) return { tone: null, text: 'There are too few similar funds with this figure to compare.' };
  const gap = value - median;
  const tol = Math.max(0.2, Math.abs(median) * 0.05);
  if (gap > tol) return { tone: 'good', text: `${pts(gap)} ahead of the typical fund of its kind (${pct(median)}).` };
  if (gap < -tol) return { tone: 'weak', text: `${pts(gap)} behind the typical fund of its kind (${pct(median)}).` };
  return { tone: 'fair', text: `In line with the typical fund of its kind (${pct(median)}).` };
}

export function readConsistency(value: number | null, periods: number | null): Reading {
  if (value == null) {
    return { tone: null, text: 'Not measured yet: it needs about 3½ years of history, and five or more similar funds to compare with each week.' };
  }
  if (periods != null && periods < MIN_PERIODS) return { tone: null, text: `Ahead in ${pct(value, 0)} of only ${periods} 3-year periods, which overlap almost entirely: too early to say.` };
  const over = periods ? ` (${periods.toLocaleString('en-IN')} weekly 3-year periods)` : '';
  if (value >= 60) return { tone: 'good', text: `Ahead of the middle fund of its kind in ${pct(value, 0)} of periods${over}: most of the time.` };
  if (value >= 40) return { tone: 'fair', text: `Ahead in ${pct(value, 0)} of periods${over}: about as often as behind.` };
  return { tone: 'weak', text: `Ahead in only ${pct(value, 0)} of periods${over}: behind the typical fund more often than not.` };
}

/** Volatility against the category: within a tenth of the median reads as typical; lower is steadier. */
export function readVolatility(value: number | null, median: number | null | undefined): Reading {
  if (value == null) return { tone: null, text: 'Needs a year of weekly NAVs.' };
  if (median == null || median <= 0) return { tone: null, text: '' };
  const r = Math.abs(value - median) < 0.25 ? 1 : value / median; // hundredths between two liquid funds are nothing anybody feels
  if (r < 0.9) return { tone: 'good', text: `Steadier than the typical fund of its kind (${pct(median)}).` };
  if (r > 1.1) return { tone: 'weak', text: `Swings more than the typical fund of its kind (${pct(median)}).` };
  return { tone: 'fair', text: `About as bumpy as the typical fund of its kind (${pct(median)}).` };
}

/** As deep as the typical share fund fell in early 2020, or nearly: a young silver or Taiwan fund has been through worse than that. */
export const CRASH = -30;

/** The worst fall against the category's (both negative): a fall a tenth smaller than the median reads as shallower. */
export function readDrawdown(value: number | null, median: number | null | undefined, historyFrom?: string | null, launched?: string | null): Reading {
  if (value == null) return { tone: null, text: 'Not enough history yet.' };
  const late = historyFrom && historyFrom > '2020-04-30'
    ? launched && launched < '2020-01-01' ? ` We hold its values only from ${historyFrom.slice(0, 4)}, so what it did in the 2020 crash isn’t in this.`
      : value <= CRASH ? '' : ' Its record starts after the 2020 crash, so it hasn’t been through a fall that deep.' : '';
  if (median == null || median >= 0) return { tone: null, text: late.trim() };
  if (value > -0.5 && median > -0.5) return { tone: null, text: '' }; // neither falls at all to speak of
  const r = Math.abs(value - median) < 0.5 ? 1 : value / median;
  if (r < 0.9) return { tone: 'good', text: `A shallower fall than the typical fund of its kind (${pct(median, 0)}).${late}` };
  if (r > 1.1) return { tone: 'weak', text: `A deeper fall than the typical fund of its kind (${pct(median, 0)}).${late}` };
  return { tone: 'fair', text: `About as deep as the typical fund of its kind (${pct(median, 0)}).${late}` };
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
 * say which threshold a fund that doesn't pass falls short of. With `minBeat` (that module's MIN_BEAT)
 * they include how often it beat similar funds; without it, a fund that fails only there shows no miss.
 */
export function verdict(fund: Fund, kind: string, q: FundQuery, picks: Pick[], show: number, minPeriods: number, minBeat?: number): Verdict {
  const i = picks.findIndex(p => p.fund.code === fund.code);
  const age = recordAge(fund) ?? 0, most = maxFallOf(q);
  const checks: Check[] = [
    { label: `${fmtAge(recordAge(fund))} of history (needs ${q.minAge}+)`, ok: age >= q.minAge },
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
    if (minBeat != null && fund.rolling_3y_beat_pct != null) {
      checks.push({ label: `Beat similar funds ${pct(fund.rolling_3y_beat_pct, 0)} of the time (needs over ${minBeat}%)`, ok: fund.rolling_3y_beat_pct > minBeat });
    }
  }
  if (most !== null && fund.max_drawdown != null) checks.push({ label: `Worst fall ${pct(Math.abs(fund.max_drawdown))} (needs under ${most}%)`, ok: fund.max_drawdown >= -most });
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

/** The last unit value of each calendar year in the points, newest first, with that year's change in %
 *  (null for the first year held, which may be a part year). The table behind the chart. */
export function yearEnds(points: NavPoint[]): { year: string; date: string; nav: number; change: number | null }[] {
  const last = new Map<string, NavPoint>();
  for (const p of points) last.set(p.date.slice(0, 4), p);
  const ends = [...last.entries()];
  return ends.map(([year, p], i) => {
    const before = ends[i - 1]?.[1].nav;
    return { year, date: p.date, nav: p.nav, change: before != null && before > 0 ? (p.nav / before - 1) * 100 : null };
  }).reverse();
}

// ── the new look's two levels: choose a kind, then compare the funds in it ───

/** A view of the new page: the classic one, plus a kind of fund being browsed, the index its funds
 *  track, the fund to pin on top of the list (`with`), `all` when a link asks for every fund, and `compare` for funds side by side. */
export interface OpenView extends View { kind?: Kind; tracks?: string; with?: number; all?: true; compare?: number[] }

/** Funds that fit side by side. */
export const MAX_SIDES = 3;
/** The funds a link puts side by side: up to three different AMFI codes, junk left out. */
export function parseSides(text: string | null): number[] {
  const codes = (text ?? '').split(',').map(c => c.trim()).filter(c => CODE.test(c) && Number(c) > 0).map(Number);
  return [...new Set(codes)].slice(0, MAX_SIDES);
}
export const sidesHref = (codes: number[]) => `/funds?${openQuery({ ...EMPTY_VIEW, compare: codes })}`;

/** Index trackers hold the same things as each other, so how often one beat the rest says little. */
export const isTracker = (f: { category: string; tracks?: string | null }) => !!f.tracks || /^Index Fund\b/.test(f.category);

/** Categories whose funds hold such different things that ranking them on a return only says what went up lately. */
export const isMixed = (v: { category: string; tracks?: string | null }) => !v.tracks && /^(Index Fund|FoF|Sectoral\/|Retirement|Children)/.test(v.category);

/** What a list opens on when the address names no sort: consistency inside a category, 3-year return among funds that copy one
 *  index, and the longest record first where the funds don't compare. */
export const openingSort = (v: { category: string; tracks?: string }): Sort =>
  !v.category ? DEFAULT_SORT : isMixed(v) ? 'age_years' : isTracker(v) ? DEFAULT_SORT : 'rolling_3y_beat_pct';

/** A view from the new page's address. A sort the address names is kept; without one, see openingSort. */
export function openView(q: string | URLSearchParams): OpenView {
  const p = typeof q === 'string' ? new URLSearchParams(q.replace(/^\?/, '')) : q;
  const v = fromQuery(p);
  const named = SORTS.some(s => s.key === p.get('sort'));
  const tracks = p.get('tracks')?.trim() ?? '';
  const pin = p.get('with')?.trim() ?? '';
  const kind = KINDS.find(k => k === p.get('kind'));
  if (p.has('compare')) return { ...EMPTY_VIEW, compare: parseSides(p.get('compare')) };
  const out: OpenView = { ...v, ...(v.category && CATEGORY.test(tracks) ? { tracks } : {}) };
  if (!named) out.sort = openingSort(out);
  if (v.category && CODE.test(pin) && Number(pin) > 0) out.with = Number(pin);
  if (!v.category && !v.q) {
    if (named || v.order || v.page > 1) out.all = true;
    else if (kind) out.kind = kind;
  }
  return out;
}

/** The address query for a view of the new page. Names the sort whenever it isn't the one the list opens on. */
export function openQuery(v: OpenView): string {
  if (v.compare) return `compare=${v.compare.join(',')}`;
  const p = new URLSearchParams(toQuery(v));
  p.delete('sort');
  p.delete('code');
  const listed = !!v.category || !!p.get('q');
  if (v.category && v.tracks) p.set('tracks', v.tracks);
  if (!listed && !v.all && v.kind) p.set('kind', v.kind);
  if (listed ? v.sort !== openingSort(v) : v.all) p.set('sort', v.sort);
  if (v.category && v.with) p.set('with', String(v.with));
  if (v.code) p.set('code', String(v.code));
  return p.toString();
}

/** Whether a view lists funds. The start and a kind of fund only offer choices: no ranking there. */
export const isList = (v: OpenView) => !!(v.category || v.q || v.all);

/** What each category holds, in one line. SEBI's names, so they match AMFI's lists. */
const CATEGORY_NOTES: Record<string, string> = {
  'Contra': 'Buys companies most investors are avoiding, hoping opinion turns.',
  'Dividend Yield': 'Holds companies that pay out a good part of their profit.',
  'ELSS (Tax Saver)': `Shares of all sizes, locked in for ${count(rulesOn(TEXT_DAY).elssYears)} years, with a tax deduction in the old regime.`,
  'Flexi Cap': 'A manager picks companies of any size.',
  'Focused': 'A manager picks at most 30 companies, so each one counts for more.',
  'Large & Mid Cap': 'A blend of the biggest companies and the next size down.',
  'Large Cap': 'Mostly the 100 biggest companies in India.',
  'Mid Cap': 'Mostly medium-sized companies: more growth in good years, deeper falls in bad ones.',
  'Multi Cap': 'Always holds a fair share of large, medium and small companies.',
  'Sectoral/Thematic': 'Bets on one part of the economy, so it can fall further than the market.',
  'Small Cap': 'Mostly small companies: the widest swings of the broad share funds.',
  'Value': 'Looks for companies priced below what their business seems worth.',
  'Aggressive Hybrid': 'About two-thirds shares or more, the rest bonds.',
  'Arbitrage': 'Earns small, steady gains from price gaps between two share markets. Behaves like a bond fund.',
  'Balanced Advantage': 'Moves between shares and bonds by itself as prices change.',
  'Balanced Hybrid': 'Roughly half shares and half bonds.',
  'Conservative Hybrid': 'Mostly bonds with a small part in shares.',
  'Equity Savings': 'Part shares, part arbitrage, part bonds: calmer than a share fund.',
  'Multi Asset Allocation': 'Holds at least three things, usually shares, bonds and gold.',
  '10-year Constant Maturity Gilt': 'Government bonds of about ten years: safe from default, but it swings with interest rates.',
  'Banking and PSU': 'Bonds of banks and government-owned companies.',
  'Corporate Bond': 'Bonds of companies with the highest credit ratings.',
  'Credit Risk': 'Lends to weaker companies for a higher rate. Some may not pay back.',
  'Dynamic Term': 'A manager moves between short and long bonds as interest rates change.',
  'Floating Rate': 'Bonds whose interest moves with market rates.',
  'Gilt': 'Government bonds: safe from default, but the value swings with interest rates.',
  'Liquid': 'Lends for up to about three months. For money you may need any day.',
  'Long Term': 'Long bonds: the widest swings of the bond funds when interest rates move.',
  'Medium Term': 'Bonds lent for about three to four years.',
  'Medium to Long Term': 'Bonds lent for about four to seven years.',
  'Money Market': 'Lends for up to a year to banks, companies and the government.',
  'Overnight': 'Lends for a single day at a time: the steadiest kind there is.',
  'Sectoral Debt': 'Bonds from one part of the economy.',
  'Short Term': 'Bonds lent for about one to three years.',
  'Ultra Short Term': 'Lends for about three to six months.',
  'Ultra Short to Short Term': 'Lends for about six months to a year.',
  'Index Fund (Debt)': 'Copies a list of bonds, with no manager choosing.',
  'Index Fund (Equity)': 'Copies a list of companies, with no manager choosing. Compare funds that follow the same index.',
  'Index Fund (Hybrid)': 'Copies a fixed mix of two lists, with no manager choosing. Most hold only bonds; a few are mostly shares.',
  'Children\'s': 'Saves for a child, usually locked in for five years or until they turn 18.',
  'Retirement': 'Saves for retirement, usually locked in for five years or until 60.',
  'FoF Domestic': 'Holds other Indian funds, including gold and silver ones.',
  'FoF Overseas': 'Holds funds that invest outside India, so the rupee’s value matters too.',
};

export function categoryNote(category: string): string | null {
  if (/^Life Cycle\b/.test(category)) return 'Starts with more shares and moves to bonds as its end date gets closer.';
  return CATEGORY_NOTES[category] ?? null;
}

/** How long money in a kind of fund is usually left: the length its past is first shown over. */
export const usualYears = (kind: Kind): number => ({ equity: 5, hybrid: 3, debt: 1, other: 3 })[kind];

/** The similar funds in a sentence: "Flexi Cap funds", "NIFTY 50 index funds", "gold funds". */
export function similarName(a: { by: AverageFund['by']; name: string }): string {
  if (a.by === 'kind') return /funds?\b/i.test(a.name) ? a.name[0].toLowerCase() + a.name.slice(1) : `${/^(MNC|ESG)/.test(a.name) ? a.name : a.name.toLowerCase()} funds`;
  if (a.by === 'category') return /funds?$/i.test(a.name) ? a.name : `${a.name} funds`;
  return a.name === 'Gold' || a.name === 'Silver' ? `${a.name.toLowerCase()} funds` : `${a.name} index funds`;
}

/** Months or years money can't be taken out, by what the category itself requires. Null when units can be sold any day. */
export function lockIn(category: string): string | null {
  if (/^ELSS/.test(category)) return `Each payment is locked in for ${count(rulesOn(TEXT_DAY).elssYears)} years, so a SIP’s last payment comes free ${count(rulesOn(TEXT_DAY).elssYears)} years after you make it.`;
  if (/^(Children|Retirement)/.test(category)) return 'Usually locked in for five years, or until the child turns 18 or you turn 60. The scheme document says which.';
  return null;
}

const mid = (values: (number | null | undefined)[]): number | null => {
  const v = values.filter((x): x is number => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  const i = v.length >> 1;
  return v.length % 2 ? v[i] : (v[i - 1] + v[i]) / 2;
};

/** The middle figures of a set of funds: for trackers, whose category mixes different indexes. Needs
 *  five funds, like the server's own medians; null below that. */
export function medianOf(funds: Fund[]): Medians | null {
  if (funds.length < 5) return null;
  const m = (key: keyof Medians) => mid(funds.map(f => f[key]));
  return {
    return_1y: m('return_1y'), return_3y: m('return_3y'), return_5y: m('return_5y'),
    rolling_3y_beat_pct: m('rolling_3y_beat_pct'), volatility: m('volatility'), max_drawdown: m('max_drawdown'),
  };
}

/** What to say beside a return that holds a gain that came once: what it was, and the return without it. Null when there is none. */
export function oneOffNote(f: { one_off?: Fund['one_off']; return_3y: number | null; return_5y: number | null }): string | null {
  const o = f.one_off;
  if (!o) return null;
  const years = o.return_5y !== null ? 5 : 3, without = years === 5 ? o.return_5y : o.return_3y, whole = years === 5 ? f.return_5y : f.return_3y;
  const when = o.count === 1 ? `In one week, to ${fmtDate(o.date)}, its value jumped ${pct(o.pct, 0)}` : `Its value jumped in ${o.count} separate weeks, by ${pct(o.pct, 0)} in the largest, to ${fmtDate(o.date)}`;
  return `${when}, far more than any similar fund. That is usually money coming back from a borrower who had failed to pay, not something it earns year after year.`
    + (without != null && whole != null ? ` Without ${o.count === 1 ? 'it' : 'them'} the return over ${years} years is ${pct(without)} a year, not ${pct(whole)}.` : '');
}

/** Points a year. Liquid and overnight funds differ by hundredths, so one can be ahead 90% of the time and no richer for it. */
const CLOSE = 0.15;

/** A fund's record in one sentence, from the same readings the page shows. Describes, never judges. */
export function headline(f: Fund & { group?: string }, median: Medians | null, need: number): string {
  if (readAge(recordAge(f), need).tone === 'weak') return (f.age_years ?? 0) >= need ? `We hold too little of its record to judge: it needs about ${need} years.` : `Too new to judge: it needs about ${need} years of history.`;
  if (isTracker(f)) {
    return f.tracks === 'Gold' || f.tracks === 'Silver'
      ? `It follows the price of ${f.tracks.toLowerCase()}, so it should move with it, less its cost.`
      : `It copies ${f.tracks ? `the ${f.tracks}` : 'an index'}, so it should move with it, less its cost.`;
  }
  const beat = readConsistency(f.rolling_3y_beat_pct, f.rolling_3y_periods).tone;
  const fall = readDrawdown(f.max_drawdown, median?.max_drawdown).tone;
  if (f.one_off) return `Part of its return came all at once, in ${fmtDate(f.one_off.date).replace(/^\d+ /, '')}, and isn’t likely to come again.`;
  if (f.rolling_3y_beat_pct !== null && (f.rolling_3y_periods ?? 0) < MIN_PERIODS) return 'It hasn’t been measured against similar funds for long enough to say how it compares.';
  if (beat === null && isMixed(f) && !f.kin) return 'Funds listed with it hold very different things, so there is nothing fair to compare it with.';
  const deep = f.max_drawdown != null && f.max_drawdown <= -20 ? ` It fell ${pct(-f.max_drawdown, 0)} at worst.` : '';
  if (beat === null) return 'There isn’t enough to compare it with similar funds yet.';
  if (f.group === 'Debt' && beat !== 'fair' && fall !== 'weak' && f.return_3y != null && median?.return_3y != null && Math.abs(f.return_3y - median.return_3y) < CLOSE) {
    return `${beat === 'good' ? 'Ahead of similar funds most of the time' : 'Behind similar funds more often than not'}, but the gap is small: over the last 3 years it returned about the same as the typical one.${deep}`;
  }
  if (beat === 'good') return `${fall === 'weak' ? 'Often ahead of similar funds, with deeper falls on the way.' : 'Ahead of similar funds most of the time.'}${deep}`;
  return (beat === 'weak' ? 'Behind similar funds more often than not.' : 'Ahead of similar funds about as often as behind.') + deep;
}

export type Measure = 'return_3y' | 'rolling_3y_beat_pct' | 'max_drawdown' | 'volatility';

const SHORT: Record<Measure, Record<Tone, string>> = {
  return_3y: { good: 'Ahead of the typical fund', fair: 'In line with the typical fund', weak: 'Behind the typical fund' },
  rolling_3y_beat_pct: { good: 'Ahead most of the time', fair: 'Ahead about as often as behind', weak: 'Behind more often than not' },
  max_drawdown: { good: 'Shallower than the typical fund', fair: 'About as deep as the typical fund', weak: 'Deeper than the typical fund' },
  volatility: { good: 'Steadier than the typical fund', fair: 'As bumpy as the typical fund', weak: 'Bumpier than the typical fund' },
};
/** A reading's tone in a few words, for beside the figure. The full reading is one tap away. */
export const inShort = (m: Measure, tone: Tone | null): string | null => (tone ? SHORT[m][tone] : null);

/** Where a figure's scale starts and ends, the healthy stretch on it and the typical fund's tick. */
export interface Scale { min: number; max: number; low?: number; high?: number; mid?: number; band?: string }

export function scaleOf(m: Measure, value: number, median: number | null | undefined): Scale {
  if (m === 'rolling_3y_beat_pct') return { min: 0, max: 100, low: 50, high: 100, band: 'Ahead more often than behind', ...(median != null && { mid: median }) };
  const far = Math.max(Math.abs(value), Math.abs(median ?? 0));
  if (m === 'max_drawdown') {
    const min = -niceUp(Math.max(1, far * 1.2));
    return median != null && median < 0 ? { min, max: 0, low: median, high: 0, mid: median, band: 'Shallower than typical' } : { min, max: 0 };
  }
  const max = niceUp(Math.max(1, far * 1.3));
  if (m === 'volatility') return median != null && median > 0 ? { min: 0, max, low: 0, high: median, mid: median, band: 'Steadier than typical' } : { min: 0, max };
  const min = Math.min(value, median ?? 0) < 0 ? -max : 0;
  return median != null ? { min, max, low: median, high: max, mid: median, band: 'Typical or better' } : { min, max };
}

/** The next round number up: 1, 2, 2.5, 5 or 10 times a power of ten. */
function niceUp(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v));
  return (([1, 2, 2.5, 5, 10].find(s => s * p >= v - 1e-9)) ?? 10) * p;
}
