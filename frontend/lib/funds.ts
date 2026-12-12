// Which real funds to show under each kind of fund the goal planner suggests. Transparent rules,
// shown on the page: enough history, then consistency for managed funds, and for index trackers the
// best 3-year return among trackers of the same index (which mostly reflects lower costs).
// Pure, tested in lib/funds.test.ts. Data: /mf/funds (AMFI NAVs, direct plans, growth option).

export interface Fund {
  code: number;
  name: string;
  amc: string;
  category: string;
  tracks: string | null;
  age_years: number | null;
  min_investment: number | null;
  return_1y: number | null;
  return_3y: number | null;
  return_5y: number | null;
  rolling_3y_beat_pct: number | null;
  rolling_3y_periods: number | null;
  volatility: number | null;
  max_drawdown: number | null;
}

export type Style = 'passive' | 'active' | 'debt';

export interface FundQuery { category: string; tracks?: string; style: Style; minAge: number }

/** The planner's kinds of fund (lib/goals.ts categories()) as API queries. */
export const FUND_QUERIES: Record<string, FundQuery> = {
  'Index Fund (NIFTY 50)': { category: 'Index Fund (Equity)', tracks: 'NIFTY 50', style: 'passive', minAge: 3 },
  'Flexi Cap Fund': { category: 'Flexi Cap', style: 'active', minAge: 5 },
  'Mid Cap Fund': { category: 'Mid Cap', style: 'active', minAge: 5 },
  'Small Cap Fund': { category: 'Small Cap', style: 'active', minAge: 5 },
  'Balanced Advantage Fund': { category: 'Balanced Advantage', style: 'active', minAge: 5 },
  'Liquid Fund': { category: 'Liquid', style: 'debt', minAge: 3 },
  'Short Duration Fund': { category: 'Short Term', style: 'debt', minAge: 3 },
  'Arbitrage Fund': { category: 'Arbitrage', style: 'debt', minAge: 3 },
  'Corporate Bond Fund': { category: 'Corporate Bond', style: 'debt', minAge: 3 },
  'Banking and PSU Fund': { category: 'Banking and PSU', style: 'debt', minAge: 3 },
  'Gold ETF / Gold Fund': { category: 'FoF Domestic', tracks: 'Gold', style: 'passive', minAge: 3 },
};

export const MIN_PERIODS = 52; // a year of weekly 3-year windows, so one lucky stretch can't top the list
export const SHOW = 3;

export interface Pick { fund: Fund; reason: string }

const pct = (v: number | null, d = 1) => (v == null ? '—' : `${v.toFixed(d)}%`);

/** Up to `SHOW` funds that pass the checks for this kind of fund, each with why it is listed. */
export function pickFunds(funds: Fund[], q: FundQuery, show = SHOW): Pick[] {
  const old = funds.filter(f => f.age_years != null && f.age_years >= q.minAge && f.return_3y != null);
  if (q.style === 'passive') {
    return old
      .sort((a, b) => (b.return_3y ?? 0) - (a.return_3y ?? 0) || (b.age_years ?? 0) - (a.age_years ?? 0))
      .slice(0, show)
      .map(f => ({ fund: f, reason: `${pct(f.return_3y)} a year over 3 years, among the best of ${old.length} funds tracking ${q.tracks}; trackers differ mainly in cost` }));
  }
  const steady = old.filter(f => f.rolling_3y_beat_pct != null && (f.rolling_3y_periods ?? 0) >= MIN_PERIODS);
  const order = q.style === 'debt'
    ? (a: Fund, b: Fund) => (b.rolling_3y_beat_pct ?? 0) - (a.rolling_3y_beat_pct ?? 0) || (a.volatility ?? 99) - (b.volatility ?? 99)
        || (b.return_3y ?? -99) - (a.return_3y ?? -99)
    : (a: Fund, b: Fund) => (b.rolling_3y_beat_pct ?? 0) - (a.rolling_3y_beat_pct ?? 0) || (b.return_5y ?? -99) - (a.return_5y ?? -99);
  return steady.sort(order).slice(0, show).map(f => ({
    fund: f,
    reason: `Beat the typical ${q.category} fund in ${pct(f.rolling_3y_beat_pct, 0)} of 3-year periods; ${pct(f.return_3y)} a year over 3 years`
      + (q.style === 'debt' ? `, swings ${pct(f.volatility)} a year` : `, worst fall ${pct(f.max_drawdown, 0)}`),
  }));
}

/** The rule in words, for the page. */
export function rule(q: FundQuery): string {
  return q.style === 'passive'
    ? `Funds tracking ${q.tracks} for ${q.minAge}+ years, highest 3-year return first: they hold the same things, so the difference is mostly cost.`
    : `Funds with ${q.minAge}+ years of history, most often ahead of the category's typical fund over rolling 3-year periods first`
      + (q.style === 'debt' ? ', then the steadiest, then the best 3-year return.' : ', then the best 5-year return.');
}
