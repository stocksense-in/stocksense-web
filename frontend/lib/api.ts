// Typed client for the StockSense REST API (backend/stocksense/api).
// The base URL comes from NEXT_PUBLIC_API_URL; locally the API runs on port 8000.
// Every fetcher returns null when the API is unreachable or has no data, so panels
// can hide themselves instead of breaking the page.

import { sharing } from './flights';
import type { EtfDetail, EtfList } from './etf';
import type { EtfQuote } from './etfHeld';
import type { FundCategories, FundDetail, FundList } from './mf';
import { parseTime } from './market';
import type { Directory } from './bringIn';
import type { Watch } from './extraWatch';
import type { InsolvencyCase } from './insolvency';
import type { Became, Was } from './oldSymbol';
import type { ShareAction } from './paper';
import type { MetricKey } from './types';
import { KEPT_DATA } from './offline';
import { HEADER as PRICES_AS_OF } from './pricesAsOf';
import { heard, howToAsk, otherDay } from './pricesAsOfStore';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');

/** A gain that isn't from the ordinary business, inside the year's profit behind these figures, which stay as filed. */
export interface OneOffGain {
  text: string; // what it is, how much and when
  filed?: boolean; // the company files it apart; false when it is in another line and may come again
  /** By figure (pe, roe, margin), those it changes. `without`: at the least and at the most, 0 for a P/E when the rest is a loss, null when it can't be told. */
  figures: Record<string, { without: number[] | null; word: string | null }>;
}

export interface StockOut {
  symbol: string;
  name: string | null;
  sector: string | null;
  sector_label: string | null;
  industry: string | null;
  market_cap: number | null;
  price: number | null;
  change_pct: number | null;
  week52_high: number | null;
  week52_low: number | null;
  pe: number | null;
  pe_from?: 'filings' | 'continuing' | 'yahoo' | 'loss' | 'unclear' | 'undated' | null; // where it comes from, or why there is none
  pe_to?: string | null; // the last of the four quarters behind it
  pb: number | null;
  roe: number | null;
  de: number | null;
  margin: number | null;
  dividend_yield: number | null;
  promoter: number | null;
  cagr: number | null;
  score: number | null;
  updated_at: string | null; // when its fundamentals were read
  price_at?: string | null; // when `price` was taken
  stale: boolean;
  used_up?: string | null; // losses have used up the owners' money, by the balance sheet of this date: no debt to equity or ROE then
  split_up?: string | null; // the day a part of it became a company of its own, within four years
  one_off_gain?: OneOffGain | null; // only when one makes a figure look better than the ordinary business
  insolvency?: InsolvencyCase | null; // only for companies with a case of their own to mention
  watch?: Watch | null; // NSE's extra-watch lists; missing when we don't know
  was?: Was | null; // only from search: the earlier symbol searched for, which led here
  etf?: EtfQuote; // not from the API: an ETF in a practice portfolio, see lib/practiceQuotes.ts
  idea?: { traded: number | null; fall: Trading['fall']; pledged: number | null } | null; // only with `ideas`: what could go wrong
}

export interface PeerStanding {
  group: string;
  peers: number;
  p25: number | null;
  median: number | null;
  p75: number | null;
  typical_range: string | null;
  better_than_pct: number | null;
  standing: string | null;
  text: string | null;
}

export interface ScorePart {
  metric: string;
  value: number | null;
  score: number | null;
  peer_score: number | null;
  absolute_score: number | null;
  weight: number;
  points: number | null;
  label: string;
  measures: string;
  verdict: string | null;
  healthy_range: string | null;
  yardstick?: string | null; // what that range compares the company with; missing from an older API
  note: string | null;
  peers: PeerStanding | null;
  stage_note: string | null;
  market_note: string | null;
  history_note: string | null;
  guardrail: string | null;
  source_note?: string | null; // the company's own filings or Yahoo Finance
  one_off?: string | null; // what a one-off gain does to this figure and its word; `note` holds it too
  without_one_off?: number[] | null; // as in OneOffGain
  counted?: boolean; // false when such a gain leaves its word open, so the score leaves it out
}

export interface ScoreDetail {
  value: number | null;
  verdict: string | null;
  coverage: number;
  missing: string[];
  coverage_note: string | null;
  /** Why a missing measure has no figure, by its label. Missing from an older API. */
  missing_notes?: Record<string, string>;
  not_applicable?: string[];
  stage: string | null;
  stage_text: string | null;
  breakdown: ScorePart[];
}

export interface StockDetail {
  /** Only for a symbol that no longer trades and whose end our data explains. Missing from an older API. */
  became?: Became | null;
  stock: StockOut;
  score: ScoreDetail;
  pe_note?: string | null; // where the P/E comes from, or why there is none
  peers: StockOut[];
  available: { financials: boolean; holders: boolean; dividends: boolean; events?: boolean; concall?: boolean; trading?: boolean; /** Missing from an older API. */ business?: boolean };
  /** Missing from an older API. */
  themes?: ThemeRef[];
}

export interface ThemeRef { id: string; name: string }
/** The middle P/E of a group: `counted` have one, `without` don't (usually a loss). */
export interface TypicalPe { median: number | null; counted: number; without: number }
export interface ThemeSummary extends ThemeRef { line: string; companies: number; smaller: number; stated: number; pe: TypicalPe }
export interface Themes { generated_at: string | null; since: string | null; source: string; market_pe: TypicalPe; themes: ThemeSummary[]; left_out: { name: string; why: string }[] }
export interface ThemeEvidence { kind: string; date: string; quote: string; source: string; link: string | null }
/** The largest quoted order that states its value, beside the company's sales of the last four quarters (₹ crore; `of_sales` in %). */
export interface ThemeOrder { value_cr: number; date: string; sales_cr: number; of_sales: number }
/** Rupees traded on a typical day, and the deepest fall in five years. */
export interface ThemeTrading { typical: number; fall: Trading['fall'] }
/** What `years` years did to the least and the most traded shares, in % of cases. */
export interface QuietAndBusy { since: string; years: number; quiet: SharesOverYears; busy: SharesOverYears }
export interface SharesOverYears { from: number; to: number | null; cases: number; lower: number; halved: number; stopped: number }
/** A company in a theme. `near`: its industry is close to it, otherwise it may be only a part of what it does. `order` and `trading` are missing from an older API. */
export interface ThemeCompany { stock: StockOut; near: boolean; share: number | null; /** Other things are in the same line, so `share` is the most it can be. */ mixed?: boolean; filings: number; latest: string; red_flags: number; order?: ThemeOrder | null; trading?: ThemeTrading | null; evidence: ThemeEvidence[] }
export interface ThemeDetail extends ThemeSummary {
  what: string; why: string; wrong: { title: string; text: string }[]; counts: string;
  generated_at: string | null; since: string | null; market_pe: TypicalPe; members: ThemeCompany[];
  odds?: QuietAndBusy | null;
}

export interface FinancialQuarter {
  period_end: string;
  revenue: number | null;
  net_profit: number | null;
  eps: number | null;
  margin_pct: number | null;
  /** ₹ crore the company files as exceptional (minus for a cost), inside net_profit; only when it is large. */
  exceptional?: number | null;
}

export interface FinancialYear {
  fiscal_year: number;
  revenue: number | null;
  net_profit: number | null;
  margin_pct: number | null;
  exceptional?: number | null;
}

export interface ResultReaction {
  period_end: string;
  filed: string;
  revenue_yoy_pct: number | null;
  profit_yoy_pct: number | null;
  move_1d_pct: number | null;
  excess_1d_pct: number | null;
  move_5d_pct: number | null;
  excess_5d_pct: number | null;
}

export interface Financials {
  symbol: string;
  source: string;
  unit: string;
  basis: string;
  kind: string;
  revenue_means: string;
  quarters: FinancialQuarter[];
  years: FinancialYear[];
  margin_history: {
    now: number; low: number; median: number; high: number;
    since: string; percentile: number; includes_excise: boolean;
  } | null;
  reactions: ResultReaction[];
  reaction_note: string | null;
  metrics: { as_of: string; net_margin: number | null; revenue_cagr_3yr: number | null; roe: number | null; debt_equity: number | null };
  /** Why a period is missing, and which ones hold an exceptional item. Absent from an API older than the page. */
  notes?: { quarters: string[]; years: string[] };
}

export interface HolderQuarter {
  quarter_end: string;
  promoter_pct: number | null;
  public_pct: number | null;
  employee_trusts_pct: number | null;
  fii_pct: number | null;
  dii_pct: number | null;
  mutual_funds_pct: number | null;
  insurance_pct: number | null;
  small_retail_pct: number | null;
  government_pct: number | null;
  promoter_pledged_pct?: number | null;
  promoter_encumbered_pct?: number | null;
}

export interface EconomySeries {
  series: string;
  label: string;
  unit: string;
  value: number;
  period: string;
  year_ago: number | null;
  released: string;
  source: string;
  note: string;
  why: string;
  history: [string, number][];
}

export interface Economy {
  as_of: string | null;
  series: EconomySeries[];
}

/** One SIP: its first month, its yearly return (XIRR, 0.12 = 12%) and its end value for `amount` a month. */
export interface SipOutcome {
  start: string;
  xirr: number;
  value: number;
}

export interface SipPeriod {
  years: number;
  months: number;
  invested: number;
  count: number;
  median_xirr: number;
  p10_xirr: number;
  p90_xirr: number;
  median_value: number;
  p10_value: number;
  p90_value: number;
  worst: SipOutcome;
  best: SipOutcome;
  beat_fd: number;   // share of start months, 0–1
  lost: number;      // share of start months, 0–1
  fd_value: number;
  windows: SipOutcome[];
}

/** GET /learn/sip-history: what monthly SIPs into NIFTY 50 returned from every start month. */
export interface SipHistory {
  as_of: string | null;
  index: string;
  includes_dividends: boolean;
  dividend_yield: number | null;
  amount: number;
  fd_rate: number;
  first_month: string | null;
  valued_to: string | null;
  periods: SipPeriod[];
}

export interface CrashStep {
  date: string;
  close: number;
  days: number;       // trading days since the step before
  down_days: number;
  worst_day: number | null;
  best_day: number | null;
  worst_day_record: number | null;  // years of records it was worse than all of
  low_days: number | null;          // days since it was last this low; null when it never was
  vix: number | null;
  vix_usual: number | null;
}

/** One real fall from GET /learn/crashes. `path` and `fall` give away the ending. */
export interface CrashEpisode {
  id: string;
  index: string;
  every: string;
  start: string;
  end: string;
  dividend_yield: number | null;
  steps: CrashStep[];
  monthly: [date: string, close: number][];
  fall: { high_date: string; high: number; low_date: string; low: number; pct: number; back_date: string | null };
  path: [date: string, close: number][];
}

export interface CrashReplay { as_of: string | null; includes_dividends: boolean; episodes: CrashEpisode[] }

export interface Announcement {
  at: string;
  group: string;
  category: string;
  title: string;
  link: string | null;
}

export interface InsiderTrade {
  date: string;
  person: string;
  role: string;
  side: 'buy' | 'sell';
  value_cr: number | null;
  pct_after: number | null;
}

export interface CompanyEvents {
  symbol: string;
  source: string;
  since: string | null;
  as_of?: string | null; // the day they were last collected; missing from an older API
  insiders_until: string | null;
  counts: Record<string, number>;
  announcements: Announcement[];
  insiders: { bought_cr: number | null; sold_cr: number | null; buys: number; sells: number; trades: InsiderTrade[] } | null;
  insider_note: string | null;
  deals?: Deal[];
  deals_since?: string | null;
}

/** A bulk deal (over 0.5% of the company in a day) or block deal (₹10 crore+ in the block window). */
export interface Deal {
  date: string;
  kind: 'bulk' | 'block';
  client: string;
  side: 'buy' | 'sell';
  quantity: number;
  price: number;
  value_cr: number;
}

export interface Holders {
  symbol: string;
  source: string;
  quarters: HolderQuarter[];
  pledge: { as_of: string; pledged_pct_of_promoter: number | null; pledged_pct_of_total: number | null; all_pledges_pct_of_total: number | null } | null;
  trend_note: string | null;
  pledge_warning: string | null;
  institutions_note?: string | null;
  pledge_note?: string | null;
}

/** GET /stocks/{symbol}/trading. Rupees a day; `moves` and `fall` in %. */
export interface Trading {
  symbol: string; source: string; as_of: string; last_day: string;
  first_day: string | null; // null when it was on NSE before 2010
  series: string; typical: number; recent: number; sessions: number; days_traded: number; one_price_days: number;
  moves: Partial<Record<'1m' | '3m' | '1y', { pct: number; market_pct: number | null } | null>>;
  fall: { pct: number; high_date: string; low_date: string; back_date: string | null } | null;
  alike: SharesAlike | null;
}
/** GET /stocks/sme/{symbol}: a share on NSE's board for small firms, which has no page and no score. A null is a part we have nothing on. */
export interface SmeShare { symbol: string; name: string | null; /** The last close, of trading.last_day. */ price: number | null; /** Shares in one lot. */ lot: number | null; trading: Trading | null; watch: Watch | null }
/** What shares traded about as much did from every month-end: in % of `cases`, for each rise in `gains`. */
export interface SharesAlike {
  since: string | null; gains: number[]; from: number; to: number | null;
  periods: Record<string, { cases: number; closed: number[]; touched: number[]; lower: number; halved: number; stopped: number }>;
}

export interface FiledSource { source: string; date: string | null; link: string | null }
export interface SalesSplit extends FiledSource {
  by: 'business' | 'region' | 'product' | 'customer'; group: boolean; to: string | null;
  parts: { name: string; share: number }[];
  /** % of the total its parts sold to each other; null when small. */
  internal: number | null;
}
/** What a company does and how it earns, only as its filings say it. A null means no filing gave a reliable answer. */
export interface Business {
  symbol: string;
  source_note: string;
  about: (FiledSource & { quote: string }) | null;
  sales: SalesSplit | null;
  only: (FiledSource & { name: string }) | null;
  /** Lines of its annual report's table of products, when `sales` isn't that table. Missing from an older API. */
  listed?: (FiledSource & { parts: { name: string; share: number }[] }) | null;
  exports: (FiledSource & { share: number }) | null;
  customers: (FiledSource & { quote: string }) | null;
  risks: (FiledSource & { quote: string; topic: string })[];
  report: { years: string; link: string } | null;
}

export interface CallQuote {
  page: number;
  text: string;
  topic?: string | null;
}

export interface Concall {
  symbol: string;
  source_note: string;
  filed: string;
  source: string;
  previous_filed: string | null;
  highlights: CallQuote[];
  guidance: CallQuote[];
  changes: { topic: string; status: 'changed' | 'new' | 'repeated' | 'dropped'; now: CallQuote | null; before: CallQuote | null }[];
  /**
   * The call in 3 to 5 sentences written by a language model. Wherever it is shown, show `note` (it says a
   * computer wrote it), and each sentence's quotes with their pages beside it.
   */
  summary?: {
    note: string;
    written: string;
    model: string;
    sentences: { kind: 'results' | 'guidance' | 'change' | 'risk'; text: string; quotes: { page: number; text: string }[] }[];
  } | null;
}

export interface Dividends {
  symbol: string;
  source: string;
  years: { fiscal_year: number; per_share: number }[];
  ttm_per_share: number;
  paid_years_in_a_row: number;
  streak_since_data_start: boolean;
  data_from_fiscal_year: number | null;
  last_dividend: { ex_date: string; per_share: number } | null;
  capital_actions: { ex_date: string; kind: string; subject: string }[];
  note: string | null;
}

/** [kind, the filing's words, % of sales, index in `sources`, link]. `part`, `only` and `listed` are rows of a table; `about`, `buyers` and `told` are sentences. */
export type WorkLine = ['part' | 'only' | 'listed' | 'about' | 'named' | 'buyers' | 'told' | 'kind', string, number | null, number, string | null];
/** A field the API has nothing for is left out. */
export interface WorkCompany { symbol: string; name: string; /** ₹ crore */ cap?: number | null; /** Rupees traded on a typical day. */ typical?: number | null; /** What one share costs. Missing from an older API. */ price?: number | null; says?: WorkLine[]; watch?: Watch | null; insolvency?: InsolvencyCase | null }
/** GET /stocks/work: what every company says it does, for lib/work.ts to search in the browser. */
export interface Work { generated_at: string | null; watch_as_of: string | null; sources: string[]; companies: WorkCompany[] }

/** Splits, bonuses and dividends by ex-date, for each company asked for. */
/** GET /stocks/names: every covered company as [symbol, name], the largest first; earlier symbols; and [symbol, name] on the SME board. */
export interface ShareNames { names: [string, string][]; was: Record<string, string>; sme: [string, string | null][]; /** Companies that split up or merged. Missing from an older API. */ old?: Became[]; /** Symbol, name and earlier symbols of each ETF. Missing from an older API. */ etfs?: [string, string, string[]][] }
export interface ShareActions { as_of: string; since: string; symbols: Record<string, ShareAction[]> }

export interface History {
  symbol: string;
  range: string;
  points: { t: number; close: number }[];
  /** Dividends of 3% of the price or more, which look like a fall, and the change over the period with them counted. */
  dividends?: { t: number; ex_date: string; per_share: number; pct: number }[];
  with_dividends_pct?: number | null;
  /** The chart starts here, not earlier: a move that day beyond NSE's limit, which nothing on record explains. */
  starts?: string | null;
}

/** What /health says of the data being served: counts of companies, and the day each data file runs to. */
export interface Health { stocks: number; stale: number; scored: number; files: Record<string, string | null>; no_yahoo?: boolean }

export interface IndexQuote { symbol: string; label: string; price: number; change_pct: number | null; updated_at: string | null }

export interface Overview {
  indices: IndexQuote[];
  breadth: { advancers: number; decliners: number; unchanged: number };
  sectors: { sector: string; label: string; change_pct: number; advancers: number; decliners: number }[];
  movers: { gainers: StockOut[]; losers: StockOut[] };
  top_scored: StockOut[];
}

export interface SectorEffect { sector: string; code: string | null; effect: 'risk' | 'opportunity' | 'haven' | 'watch' | string; label: string }

export interface NewsEvent { title: string; link: string; source: string; published: string | null; topics: string[]; sectors: SectorEffect[] }

export interface Exposure { sector: string; code: string | null; sensitivity: number; effect: string; label: string; headlines: number }

export interface Geopolitics { updated_at: string; exposure: Exposure[]; events: NewsEvent[] }

export interface AnalogueSummary { code: string; label: string; rule: string; occurrences: number; first: string | null; last: string | null }

export interface Analogues {
  generated_at: string; data_from: string; data_through: string; benchmark: string;
  horizons_days: number[]; method: string; notable_share: Record<string, number>;
  sector_sources: Record<string, string>; events: AnalogueSummary[];
}

export interface AnalogueCell {
  sector: string; horizon_days: number; n: number; mean_excess_pct: number; median_excess_pct: number;
  hit_rate: number; ci_low_pct: number; ci_high_pct: number; baseline_pct: number; notable: boolean;
}

export interface AnalogueDetail extends AnalogueSummary {
  recent: { date: string; evidence: { actors: string; place: string | null; articles: number; url: string }[] }[];
  sectors: AnalogueCell[];
}

export interface Ipo {
  symbol: string; name: string; board: 'mainboard' | 'sme' | string; status: string;
  opens: string | null; closes: string | null; price_low: number | null; price_high: number | null;
  shares_offered: number | null; size_crore: number | null;
  subscription: { qib: number | null; nii: number | null; retail: number | null; employees: number | null; total: number | null; updated_at: string | null };
  demand: { level: 'strong' | 'moderate' | 'weak' | 'early' | string; summary: string };
  /** Who gets the money: 'company' (new shares), 'owners' (an offer for sale) or 'both'. */
  seller?: string | null;
}

export interface IpoBoard { updated_at: string; open: Ipo[]; upcoming: Ipo[] }

export interface ProspectusFlag { id: string; title: string; severity: 'high' | 'medium' | 'low' | string; summary: string }
/** `prospectus`: the red herring prospectus on SEBI and the checker's medium and high findings (mainboard IPOs), with a smaller sale by the owners as `low`. */
export interface Listing {
  symbol: string; name: string; board: string; listed: string; issue_price: number | null; price: number | null; return_pct: number | null;
  prospectus?: { url: string; flags: ProspectusFlag[] } | null;
  /** From the exchange's daily file, so companies we don't follow have them too. */
  day_one_pct?: number | null; close?: number | null; close_date?: string | null;
}

/** GET /ipos/record: what happened to every IPO on NSE since 2016. Returns are fractions; `bands` counts them between the document's edges. */
export interface IpoSpread { n: number; p10: number; p25: number; p50: number; p75: number; p90: number; mean: number; below: number; bands: number[] }
export interface IpoAgainst extends IpoSpread { index_p50: number; behind: number }
export interface IpoAfter { stopped: number; allotted: IpoAgainst; bought: IpoAgainst }
export interface IpoBoardRecord {
  issues: number; first: string; last: string; gone: number; day_one: IpoSpread; after: Record<string, IpoAfter>;
  years: { year: number; n: number; p50: number; below: number; over40: number }[];
}
export interface IpoRecord { as_of: string | null; index: string; bands: number[]; left_out: Record<string, number>; boards: Record<string, IpoBoardRecord> }

/** RHPs filed with SEBI in recent weeks (newest first), each read by the prospectus checker. */
export interface PipelineFlag extends ProspectusFlag { track_record: string | null }
export interface PipelineIssue {
  company: string; filed: string; url: string; price_band: string | null; price_band_url: string | null;
  /** First and last day to apply, as printed in the prospectus */
  opens?: string | null; closes?: string | null;
  pages: number; flags: PipelineFlag[]; clear: number; low: number;
  /** Which checks those were. Missing from files written before 25 Dec 2026. */
  minor?: { id: string; summary: string }[]; clear_ids?: string[];
  /** Checks that couldn't find the figures they need, and what was read where nothing was wrong, by check. Since 2 Jan 2027. */
  unread_ids?: string[]; notes?: Record<string, string>;
  /** NSE symbol once it has listed and StockSense tracks it */
  symbol?: string | null;
}
export interface IpoPipeline { updated_at: string | null; window_days: number; issues: PipelineIssue[] }

/** `track_record`: how past IPOs with this flag did in the six months after listing (null until studied). */
export interface ScanRule { id: string; title: string; why: string; track_record?: string | null }

export interface ScanFinding {
  id: string; title: string; severity: 'high' | 'medium' | 'low' | string; summary: string; why: string;
  evidence: { page: number; quote: string }[];
  track_record?: string | null;
}

export interface ScanResult { pages: number; findings: ScanFinding[]; clear: ScanCheck[]; /** Checks that couldn't find the figures they need: not the same as nothing found */ unread?: ScanCheck[] }
export interface ScanCheck { id: string; title: string; note?: string | null }

/** Upload a prospectus PDF to the scanner. Returns the result or the API's error message. */
export async function scanProspectus(file: File, signal?: AbortSignal): Promise<{ result: ScanResult } | { error: string }> {
  const body = new FormData();
  body.append('file', file);
  try {
    const res = await fetch(`${API_URL}/prospectus/scan`, { method: 'POST', body, signal });
    if (res.ok) return { result: (await res.json()) as ScanResult };
    let detail = `The scanner returned an error (${res.status}).`;
    try { const j = await res.json(); if (typeof j?.detail === 'string') detail = j.detail; } catch { /* not JSON */ }
    return { error: detail };
  } catch {
    return { error: "The scanner isn't reachable." };
  }
}

export interface Alert {
  date: string; symbol: string;
  kind: 'price_move' | 'unusual_volume' | 'results_filed' | 'large_order' | 'promoter_stake' | 'pledge_change' | 'big_deal' | string;
  value: number | null; text: string;
  known?: boolean; // false when we have no page about it: listed in the last days, or an ETF
}

export interface Alerts { generated_at: string | null; days: string[]; alerts: Alert[] }

export const ALERT_LABEL: Record<string, string> = {
  price_move: 'Big move', unusual_volume: 'Heavy trading', results_filed: 'Results',
  large_order: 'Order win', promoter_stake: 'Promoter stake', pledge_change: 'Pledges', big_deal: 'Big deal',
};

/** `date` is the ex-date for dividends, splits, bonuses and rights; `last_day` the last trading day before it.
 *  `amount` is rupees a share: the dividend, the rights price, or an IPO's top price. `confirmed` is false when
 *  the date is worked out from a filing or a usual timetable. Helpers: lib/calendar.ts. */
export interface CalendarEvent {
  date: string;
  kind: 'results' | 'dividend' | 'split' | 'bonus' | 'rights' | 'ipo_open' | 'ipo_close' | 'ipo_listing' | 'rbi_policy' | 'holiday' | string;
  symbol: string | null; company: string | null; detail: string; amount: number | null;
  last_day: string | null; confirmed: boolean; source_url: string | null;
  known?: boolean; // false when we have no page about the company, as in the days after it lists
}

/** `total` counts every match, before `limit`. `sessions`: weekend days and holidays of the last weeks on which shares traded all the same. */
export interface Calendar { generated_at: string | null; start: string | null; end: string | null; sessions?: string[]; total: number; events: CalendarEvent[] }

export interface CompanyHeadline { title: string; link: string; source: string; published: string | null }

export interface LearnMetric {
  metric: string; label: string; measures: string; higher_is_better: boolean; weight: number;
  healthy_range: string | null; yardstick?: string | null; peers: PeerStanding | null; watch_for: string | null;
}

export interface LearnMetrics { sector: string; sector_label: string; market_note: string | null; stages: Record<string, string>; metrics: LearnMetric[] }

/** GET /learn/metrics/{metric}: what is usual for one metric, in the whole market and in each kind of business. */
export interface Spread { companies: number; p25: number; median: number; p75: number }
export interface SectorSpread extends Spread { sector: string; label: string }
export interface UsualMetric {
  metric: string;
  period: string | null; // the day the accounts behind most of the figures run to
  read_on: string | null;
  everyone: (Spread & { p10: number; p90: number }) | null;
  from_filings: number; // of the figures in `everyone`; the rest are Yahoo Finance's
  below_zero: number; // for P/E: companies without one because of a loss
  groups: SectorSpread[];
}

export interface ScreenPage {
  total: number;
  page: number;
  page_size: number;
  results: StockOut[];
  watch_as_of?: string | null; // the day of the extra-watch lists used; null when none is recent
  left_out?: StockOut[]; // with `ideas`: companies that pass but are under extra watch
}

export interface SectorOption { code: string; label: string; stocks: number }

export interface ScreenQuery {
  sector?: string; cap?: 'large' | 'mid' | 'small'; min_cap?: number; min_score?: number; max_pe?: number; min_roe?: number; max_de?: number;
  sort?: 'score' | 'market_cap' | 'change_pct' | 'pe' | 'roe' | 'de' | 'name'; order?: 'asc' | 'desc'; page?: number; page_size?: number;
  symbols?: string;
  insiders?: 'buying'; red_flags?: 'none'; funds?: 'buying'; pledges?: 'none' | 'rising';
  watch?: 'none'; // leave out shares under extra watch
  ideas?: boolean; // leave out companies nobody new to shares should start with (backend/stocksense/ideas.py)
}

function qs(params: object): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

const GIVE_UP_MS = 25_000; // a page that says it can't reach its data beats one that loads for ever

const get = sharing(async (path, signal) => {
  const ctl = new AbortController(); // AbortSignal.any would be shorter, but phones from before 2024 lack it
  const stop = () => ctl.abort();
  const timer = setTimeout(stop, GIVE_UP_MS);
  signal.addEventListener('abort', stop, { once: true });
  try {
    const ask = (cache: RequestCache) => fetch(`${API_URL}${path}`, { cache, signal: ctl.signal, headers: { Accept: 'application/json' } });
    // An error page from something in between says nothing about prices. Nor does an answer kept for use without a
    // connection (lib/offline.ts): it holds no current price, and would put the day it was kept on newer ones.
    const says = (r: Response) => !KEPT_DATA.includes(path) && (r.ok || r.headers.has(PRICES_AS_OF));
    // Answers may be reused for a while (the API says how long), but not to hide that there is no connection now.
    let res = await ask(navigator.onLine === false ? 'no-cache' : howToAsk());
    if (says(res) && otherDay(res.headers.get(PRICES_AS_OF))) res = await ask('reload'); // the browser's copy may be from another day
    if (says(res)) heard(res.headers.get(PRICES_AS_OF)); // before the figures themselves are shown
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
});

const sym = (s: string) => encodeURIComponent(s.trim().toUpperCase());

export const api = {
  health: (signal?: AbortSignal) => get<Health>('/health', signal),
  indices: (signal?: AbortSignal) => get<IndexQuote[]>('/market/indices', signal),
  overview: (signal?: AbortSignal) => get<Overview>('/market/overview', signal),
  economy: (signal?: AbortSignal) => get<Economy>('/economy', signal),
  news: (q: { topic?: string; sector?: string; limit?: number } = {}, signal?: AbortSignal) => get<NewsEvent[]>(`/news${qs(q)}`, signal),
  learn: (sector = 'general', signal?: AbortSignal) => get<LearnMetrics>(`/learn/metrics?sector=${encodeURIComponent(sector)}`, signal),
  usualMetric: (metric: MetricKey, signal?: AbortSignal) => get<UsualMetric>(`/learn/metrics/${metric}`, signal),
  sipHistory: (signal?: AbortSignal) => get<SipHistory>('/learn/sip-history', signal),
  crashes: (signal?: AbortSignal) => get<CrashReplay>('/learn/crashes', signal),
  prospectusRules: (signal?: AbortSignal) => get<ScanRule[]>('/prospectus/rules', signal),
  ipos: (signal?: AbortSignal) => get<IpoBoard>('/ipos', signal),
  listings: (signal?: AbortSignal) => get<Listing[]>('/ipos/listings', signal),
  ipoRecord: (signal?: AbortSignal) => get<IpoRecord>('/ipos/record', signal),
  pipeline: (signal?: AbortSignal) => get<IpoPipeline>('/ipos/pipeline', signal),
  /** Every company and fund, the same for everybody: a file is looked up in it here, and never sent. */
  directory: (signal?: AbortSignal) => get<Directory>('/directory', signal),
  mfCategories: (signal?: AbortSignal) => get<FundCategories>('/mf/categories', signal),
  mfFunds: (q: { category?: string; group?: string; q?: string; tracks?: string; sort?: string; order?: 'asc' | 'desc'; limit?: number; offset?: number; regular?: boolean }, signal?: AbortSignal) =>
    get<FundList>(`/mf/funds${qs(q)}`, signal),
  mfFund: (code: number, signal?: AbortSignal) => get<FundDetail>(`/mf/funds/${Math.trunc(code)}`, signal),
  analogues: (signal?: AbortSignal) => get<Analogues>('/geopolitics/analogues', signal),
  analogue: (code: string, signal?: AbortSignal) => get<AnalogueDetail>(`/geopolitics/analogues/${encodeURIComponent(code)}`, signal),
  geopolitics: (events = 12, signal?: AbortSignal) => get<Geopolitics>(`/geopolitics?events=${events}`, signal),
  screen: (q: ScreenQuery, signal?: AbortSignal) => get<ScreenPage>(`/stocks${qs(q)}`, signal),
  sectors: (signal?: AbortSignal) => get<SectorOption[]>('/sectors', signal),
  search: (q: string, signal?: AbortSignal) => get<StockOut[]>(`/stocks/search?q=${encodeURIComponent(q.trim())}`, signal),
  stock: (s: string, signal?: AbortSignal) => get<StockDetail>(`/stocks/${sym(s)}`, signal),
  financials: (s: string, signal?: AbortSignal) => get<Financials>(`/stocks/${sym(s)}/financials`, signal),
  holders: (s: string, signal?: AbortSignal) => get<Holders>(`/stocks/${sym(s)}/holders`, signal),
  dividends: (s: string, signal?: AbortSignal) => get<Dividends>(`/stocks/${sym(s)}/dividends`, signal),
  events: (s: string, signal?: AbortSignal) => get<CompanyEvents>(`/stocks/${sym(s)}/events`, signal),
  trading: (s: string, signal?: AbortSignal) => get<Trading>(`/stocks/${sym(s)}/trading`, signal),
  etfs: (signal?: AbortSignal) => get<EtfList>('/etfs', signal),
  etfSearch: (q: string, limit: number, signal?: AbortSignal) => get<EtfList>(`/etfs?q=${encodeURIComponent(q)}&limit=${limit}`, signal),
  /** The ETFs somebody owns. An earlier symbol finds its ETF, and one that has gone is in `closed`. */
  etfsOf: (symbols: string, signal?: AbortSignal) => get<EtfList>(`/etfs?symbols=${encodeURIComponent(symbols)}`, signal),
  etf: (s: string, signal?: AbortSignal) => get<EtfDetail>(`/etfs/${sym(s)}`, signal),
  themes: (signal?: AbortSignal) => get<Themes>('/themes', signal),
  theme: (id: string, signal?: AbortSignal) => get<ThemeDetail>(`/themes/${encodeURIComponent(id)}`, signal),
  business: (s: string, signal?: AbortSignal) => get<Business>(`/stocks/${sym(s)}/business`, signal),
  concall: (s: string, signal?: AbortSignal) => get<Concall>(`/stocks/${sym(s)}/concall`, signal),
  alerts: (q: { symbols?: string; kind?: string; days?: number; limit?: number } = {}, signal?: AbortSignal) => get<Alerts>(`/alerts${qs(q)}`, signal),
  calendar: (q: { symbols?: string; kinds?: string; from?: string; to?: string; limit?: number } = {}, signal?: AbortSignal) => get<Calendar>(`/calendar${qs(q)}`, signal),
  companyNews: (s: string, limit = 20, signal?: AbortSignal) => get<CompanyHeadline[]>(`/stocks/${sym(s)}/news?limit=${limit}`, signal),
  sme: (s: string, signal?: AbortSignal) => get<SmeShare>(`/stocks/sme/${sym(s)}`, signal),
  work: (signal?: AbortSignal) => get<Work>('/stocks/work', signal),
  shareNames: (signal?: AbortSignal) => get<ShareNames>('/stocks/names', signal),
  shareActions: (symbols: string[], since: string, signal?: AbortSignal) => get<ShareActions>(`/stocks/actions?symbols=${encodeURIComponent(symbols.join(','))}&since=${since}`, signal),
  history: (s: string, range = '1y', signal?: AbortSignal) => get<History>(`/stocks/${sym(s)}/history?range=${range}`, signal),
};

// ── formatting ──────────────────────────────────────────────────────────────

export function fmtNum(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return v.toLocaleString('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

export function fmtPct(v: number | null | undefined, digits = 1, signed = false): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  const s = v.toFixed(digits).replace(/^-(?=[0.]*$)/, '').replace('-', '−'); // a real minus sign, and never "−0.0%"
  return `${signed && v > 0 ? '+' : ''}${s}%`;
}

export function fmtRupees(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: Number(v.toFixed(digits)) % 1 === 0 ? 0 : digits });
}

/** ₹ crore figures: 457693 → "₹4.58 L Cr", 38821 → "₹38,821 Cr". */
export function fmtCrore(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (Math.abs(v) >= 100000) return `₹${(v / 100000).toFixed(2)} L Cr`;
  if (v !== 0 && Math.abs(v) < 1) return `₹${(v * 100).toLocaleString('en-IN', { maximumFractionDigits: 1 })} lakh`;
  if (Math.abs(v) < 10) return `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 1 })} Cr`;
  return `₹${Math.round(v).toLocaleString('en-IN')} Cr`;
}

/** "2026-09-30" → "Sep 2026"; fiscal year 2026 → "FY26". */
export function fmtQuarter(isoDate: string): string {
  const d = new Date(isoDate + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleString('en-IN', { month: 'short', year: 'numeric' });
}

export const fmtFY = (y: number) => `FY${String(y).slice(-2)}`;

/** Verdict → the golden UI's pill classes. Descriptive only — never buy/sell language. */
export function verdictPill(verdict: string | null | undefined): string {
  const v = (verdict || '').toLowerCase();
  if (v === 'strong') return 'pill pill-g';
  if (v === 'weak') return 'pill pill-r';
  return 'pill pill-gold';
}

export function verdictColor(verdict: string | null | undefined): string {
  const v = (verdict || '').toLowerCase();
  if (v === 'strong') return 'var(--green)';
  if (v === 'weak') return 'var(--red)';
  return 'var(--gold)';
}

/** Colour for a StockSense company score, on the API's own bands: Strong 65+, Fair 45–64, Weak below. */
export function stockScoreColor(score: number | null | undefined): string {
  if (score === null || score === undefined) return 'var(--cream-mute)';
  return score >= 65 ? 'var(--green)' : score >= 45 ? 'var(--gold)' : 'var(--red)';
}

/** "3h ago" style age for a timestamp; falls back to the date. */
export function timeAgo(iso: string | null | undefined): string {
  const t = parseTime(iso)?.getTime(); // quotes are UTC without a zone, which new Date() would read as local
  if (t === undefined) return '';
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** Geopolitics/news effect → pill class. */
export function effectPill(effect: string): string {
  if (effect === 'opportunity' || effect === 'haven') return 'pill pill-g';
  if (effect === 'risk') return 'pill pill-r';
  return 'pill pill-gold';
}
