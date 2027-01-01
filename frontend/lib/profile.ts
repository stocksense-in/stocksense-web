// An investment profile and the stocks that fit it. Pure functions with no imports, so the rules
// can be tested with `npm test` (lib/profile.test.ts); the page fetches with the queries made here
// and passes the results back to `pick`.

export type Horizon = '3m' | '1y' | '3y' | '5y';
export type Risk = 'conservative' | 'moderate' | 'aggressive';

export interface Profile {
  version: 1;
  capital: number;
  horizon: Horizon;
  risk: Risk;
  sectors: string[]; // sector codes from /sectors; empty means any
  /** Our starting amount, when a page asked for something else and saved the profile. Counts only while `capital` is still that. */
  assumed?: number;
}

/** The fields of a stock from the API that the rules read. */
export interface Candidate {
  symbol: string;
  name: string | null;
  sector: string | null;
  sector_label: string | null;
  market_cap: number | null; // ₹ crore
  price: number | null;
  pe: number | null;
  roe: number | null;
  de: number | null;
  margin: number | null;
  promoter: number | null;
  cagr: number | null;
  score: number | null;
  insolvency?: { level: string } | null;
  watch?: { level: string } | null;
  one_off_gain?: { text: string; figures: Record<string, unknown> } | null; // lib/api.ts
  week52_high?: number | null;
  week52_low?: number | null;
  idea?: { traded: number | null; fall: { pct: number } | null; pledged: number | null } | null; // on lists that suggest companies
}

export interface Query {
  sector?: string; cap?: 'large' | 'mid' | 'small'; min_cap: number; min_score: number; max_de?: number;
  red_flags: 'none'; pledges?: 'none'; sort: 'score'; page_size: number; ideas: true;
}

export const HORIZONS: { id: Horizon; label: string }[] = [
  { id: '3m', label: '3 months' }, { id: '1y', label: '1 year' }, { id: '3y', label: '3 years' }, { id: '5y', label: '5+ years' },
];
export const RISKS: Risk[] = ['conservative', 'moderate', 'aggressive'];
export const MAX_SECTORS = 5;
export const MIN_POSITION = 10_000; // below this the ₹16 depository charge on a sale is over 0.15%
// Banks and lenders borrow to lend, so debt to equity says nothing about their risk.
export const LENDERS = new Set(['bank', 'finance', 'nbfc']);

export function defaultProfile(): Profile {
  return { version: 1, capital: 100_000, horizon: '3y', risk: 'moderate', sectors: [] };
}

/** A profile saved from one answer about risk: the amount in it is ours until they give one. */
export const fromRisk = (risk: Risk, horizon: Horizon): Profile => ({ ...defaultProfile(), risk, horizon, assumed: defaultProfile().capital });
/** Whether the amount is theirs, so that no page tells them what to do with money they never mentioned. */
export const amountGiven = (p: Profile): boolean => p.assumed !== p.capital;
/** The profile once they have seen the amount and saved it. */
export const confirmed = ({ version, capital, horizon, risk, sectors }: Profile): Profile => ({ version, capital, horizon, risk, sectors });

interface Rules {
  minCap: number; caps: ('large' | 'mid' | 'small')[]; minScore: number; maxDe: number | null; maxPe: number | null;
  noPledges: boolean; holdings: number; label: string; desc: string;
}

export const RULES: Record<Risk, Rules> = {
  conservative: {
    minCap: 100_000, caps: ['large'], minScore: 60, maxDe: 0.5, maxPe: 50, noPledges: true, holdings: 12,
    label: 'Capital first',
    desc: 'Large companies only, with little debt, a strong score, a price of at most 50 times a year’s profit, no pledged promoter shares and no red-flag filings. '
      + 'Spread over more stocks so no single one can hurt much.',
  },
  moderate: {
    minCap: 30_000, caps: ['large', 'mid'], minScore: 55, maxDe: 1, maxPe: 50, noPledges: true, holdings: 10,
    label: 'Balanced growth',
    desc: 'Large and mid-sized companies with a good score, manageable debt, a price of at most 50 times a year’s profit, no pledged promoter shares and no '
      + 'red-flag filings.',
  },
  aggressive: {
    minCap: 5_000, caps: ['large', 'mid', 'small'], minScore: 50, maxDe: null, maxPe: null, noPledges: false, holdings: 7,
    label: 'Growth seeker',
    desc: 'Includes mid-sized and small companies (worth ₹5,000 crore or more, so shares trade easily) with a fair score and no '
      + 'red-flag filings. Fewer, larger positions: bigger swings both ways.',
  },
};

/** The screener requests to make: one per chosen sector, or one per size band when any sector will do. */
export function queries(p: Profile): Query[] {
  const r = RULES[p.risk];
  const base = (sector?: string): Query => ({
    ...(sector ? { sector } : {}),
    min_cap: r.minCap, // asked of the server, so that companies too small to show don’t fill the page
    min_score: r.minScore,
    ...(r.maxDe != null && !(sector && LENDERS.has(sector)) ? { max_de: r.maxDe } : {}),
    red_flags: 'none',
    ...(r.noPledges ? { pledges: 'none' as const } : {}),
    sort: 'score',
    page_size: sector ? 200 : 100,
    ideas: true, // none that backend/stocksense/ideas.py, insolvency or NSE's extra watch keeps off such a list
  });
  if (p.sectors.length) return p.sectors.slice(0, MAX_SECTORS).map(s => base(s));
  // Without a sector the debt rule would drop every bank, so it is checked per stock in `fits` instead.
  return r.caps.map(cap => ({ ...base(), cap, max_de: undefined }));
}

/** The P/E without a one-off gain in the profit, where there is one: the more careful of the two figures. */
export function carefulPe(s: Candidate): number | null {
  const without = (s.one_off_gain?.figures.pe as { without?: number[] | null } | undefined)?.without;
  return without?.length ? Math.max(...without) : s.pe;
}

/** Whether a stock passes the profile's rules (the server already applied most; this is the rest). */
export function fits(s: Candidate, p: Profile): boolean {
  const r = RULES[p.risk];
  if (s.insolvency && s.insolvency.level !== 'note') return false;
  if (s.price == null || s.score == null || s.score < r.minScore) return false;
  if (s.market_cap == null || s.market_cap < r.minCap) return false;
  if (p.sectors.length && (!s.sector || !p.sectors.includes(s.sector))) return false;
  if (r.maxDe != null && !(s.sector && LENDERS.has(s.sector)) && (s.de == null || s.de > r.maxDe)) return false;
  if (r.maxPe != null && (carefulPe(s) ?? 0) > r.maxPe) return false; // one that isn’t known is the server’s to judge
  return true;
}

/** Which of the profile's own checks a company doesn't pass, in words to follow "It doesn’t pass your profile’s checks:".
 *  Empty when `fits` would list it, or when what keeps it off is said elsewhere (no price, insolvency). */
export function misses(s: Candidate, p: Profile): string[] {
  const r = RULES[p.risk], out: string[] = [];
  const crore = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')} crore`;
  if (s.score == null) out.push('it has no score');
  else if (s.score < r.minScore) out.push(`its score is ${s.score}, and yours asks for ${r.minScore} or more`);
  if (s.market_cap == null) out.push('its size isn’t known');
  else if (s.market_cap < r.minCap) out.push(`it is worth ${crore(s.market_cap)}, and yours asks for ${crore(r.minCap)} or more`);
  if (r.maxDe != null && !(s.sector && LENDERS.has(s.sector))) {
    if (s.de == null) out.push('its debt isn’t known');
    else if (s.de > r.maxDe) out.push(`it owes ${s.de.toFixed(2)}× what its owners have in it, and yours allows ${r.maxDe}×`);
  }
  if (r.maxPe != null && (carefulPe(s) ?? 0) > r.maxPe) out.push(`its price is ${Math.round(carefulPe(s)!)} times a year’s profit, and yours allows ${r.maxPe}`);
  if (p.sectors.length && (!s.sector || !p.sectors.includes(s.sector))) out.push('it isn’t in a sector you chose');
  return out;
}

/** Companies that pass every rule but are left out because NSE has them under extra watch, and the day of its lists:
 *  null when any part of the answer came without recent ones. */
export function watchLeftOut<T extends Candidate>(pages: ({ watch_as_of?: string | null; left_out?: T[] } | null)[], p: Profile): { asOf: string | null; stocks: T[] } {
  const got = pages.filter(x => x !== null);
  const seen = new Set<string>();
  const stocks = got.flatMap(x => x.left_out ?? []).filter(s => fits(s, p) && !seen.has(s.symbol) && seen.add(s.symbol));
  return { asOf: got.length && got.every(x => x.watch_as_of) ? got[0].watch_as_of! : null, stocks };
}

/** How many stocks to hold and how much in each, so each position is worth the charges. */
export function sizing(p: Profile): { holdings: number; perStock: number } {
  const holdings = Math.max(1, Math.min(RULES[p.risk].holdings, Math.floor(p.capital / MIN_POSITION)));
  return { holdings, perStock: Math.floor(p.capital / holdings) };
}

/** What the profile puts in one company, or null while it holds no amount of theirs. */
export const eachStock = (p: Profile | null): number | null => (p && amountGiven(p) ? sizing(p).perStock : null);

export interface Match<T extends Candidate> { stock: T; reasons: string[]; shares: number; removal: Removal[] }

/** A check from RULES that would take a listed stock off: its figure now, the line, and how close
 *  (`room`, the distance as a share of the line). Nearest first. */
export interface Removal { check: 'score' | 'market_cap' | 'de' | 'pe'; now: number; threshold: number; room: number; rule: string }

export function removal(s: Candidate, p: Profile): Removal[] {
  const r = RULES[p.risk];
  const crore = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')} crore`;
  const out: Removal[] = [];
  if (s.score != null) {
    out.push({ check: 'score', now: s.score, threshold: r.minScore, room: (s.score - r.minScore) / r.minScore,
      rule: `its score falls below ${r.minScore} (now ${s.score})` });
  }
  if (s.market_cap != null) {
    out.push({ check: 'market_cap', now: s.market_cap, threshold: r.minCap, room: (s.market_cap - r.minCap) / r.minCap,
      rule: `its market value falls below ${crore(r.minCap)} (now ${crore(s.market_cap)})` });
  }
  if (r.maxDe != null && s.de != null && !(s.sector && LENDERS.has(s.sector))) {
    out.push({ check: 'de', now: s.de, threshold: r.maxDe, room: (r.maxDe - s.de) / r.maxDe,
      rule: `its debt rises above ${r.maxDe}× equity (now ${s.de.toFixed(2)}×)` });
  }
  const pe = carefulPe(s);
  if (r.maxPe != null && pe != null && pe > 0) {
    out.push({ check: 'pe', now: pe, threshold: r.maxPe, room: (r.maxPe - pe) / r.maxPe,
      rule: `its price rises above ${r.maxPe} times a year’s profit (now ${pe.toFixed(0)})` });
  }
  return out.sort((a, b) => a.room - b.room);
}

/** Companies the central government runs, or that a bank or company it runs controls, as of 1 January 2027 (docs/course-sources.md).
 *  They share one owner: one change of policy, dividend demand or sale of stakes touches them all. */
const STATE_RUN = new Set(('SBIN CANBK BANKBARODA PNB BANKINDIA INDIANB UNIONBANK MAHABANK UCOBANK CENTRALBK IOB PSB SBICARD SBILIFE SBIFUNDS LICI LICHSGFIN GICRE NIACL PFC RECLTD IRFC IREDA HUDCO IFCI '
  + 'HAL BEL BDL BEML BHEL MAZDOCK COCHINSHIP GRSE MIDHANI NTPC NTPCGREEN NHPC SJVN POWERGRID NLCINDIA COALINDIA CMPDI ONGC OIL IOC BPCL HINDPETRO GAIL MRPL CHENNPETRO '
  + 'SAIL NMDC NSLNISP NATIONALUM HINDCOPPER MOIL KIOCL IRCTC IRCON RVNL RITES RAILTEL CONCOR NBCC ENGINERSIN MMTC MSTC ITDC SCI ITI HMT NFL RCF FACT BALMLAWRIE ANDREWYULE').split(' '));
/** First words that many unrelated companies share. */
const COMMON = new Set('the shri shree sri bank india indian hindustan bharat national central oil power gujarat sun blue supreme general united new first'.split(' '));

/** What stands for a company's owner or group: "state" for the government's, else the first word of its name ("tata", "bajaj").
 *  A group whose companies have different names isn't seen. Its own symbol when the word says nothing. */
export function groupOf(s: { symbol: string; name: string | null }): string {
  if (STATE_RUN.has(s.symbol)) return 'state';
  const word = (s.name ?? '').toLowerCase().split(/[^a-z0-9&]+/)[0];
  return word.length < 3 || COMMON.has(word) ? s.symbol : word;
}

/** Below this a company is small, as in lib/screens.ts. */
export const SMALL_CAP = 30_000;

export interface PickOptions {
  /** Symbols they own already: money for more companies goes into others. */ owned?: ReadonlySet<string>;
  /** Leave out companies whose one share costs more than the part for it. */ affordable?: boolean;
}

/** Scores in the same block of five count as equal and the larger company goes first. A point says nothing about a company, and lists that
 *  turned on one swapped the same two companies back and forth from evening to evening (docs/suggestions-audit-2027-01.md). */
export const SCORE_STEP = 5;
const step = (s: Candidate) => Math.floor((s.score ?? 0) / SCORE_STEP);
const byScore = (a: Candidate, b: Candidate) => step(b) - step(a) || (b.market_cap ?? 0) - (a.market_cap ?? 0);

/** All that pass the profile's rules, by score, none twice. */
function passing<T extends Candidate>(results: T[], p: Profile): T[] {
  const seen = new Set<string>();
  return [...results].sort(byScore)
    .filter(s => fits(s, p) && !(s.watch && s.watch.level !== 'none') && !seen.has(s.symbol) && seen.add(s.symbol)); // NSE's extra watch: passes, but never suggested
}

/** Whether one share costs more than its part. Below MIN_POSITION no part is meant to buy a company, so nothing is left out for it. */
const tooDear = (s: Candidate, perStock: number) => perStock >= MIN_POSITION && (s.price ?? 0) > perStock;

/** The stocks that fit, taking turns across sectors so one sector can't fill the list. At most one of a group and, where larger ones are
 *  allowed too, half of them small; only when nothing else passes does a list go past those two limits. In the order of byScore. */
export function pick<T extends Candidate>(results: T[], p: Profile, limit = 12, { owned, affordable }: PickOptions = {}): Match<T>[] {
  const { perStock } = sizing(p), bySector = new Map<string, T[]>();
  for (const s of passing(results, p)) {
    if (owned?.has(s.symbol) || (affordable && tooDear(s, perStock))) continue;
    const k = s.sector ?? '';
    bySector.set(k, [...(bySector.get(k) ?? []), s]);
  }
  const queues = [...bySector.values()], turns: T[] = [];
  for (let i = 0; queues.some(q => q.length > i); i++) for (const q of queues) if (q[i]) turns.push(q[i]);
  const isSmall = (s: T) => (s.market_cap ?? 0) < SMALL_CAP, groups = new Set<string>(), out: T[] = [];
  for (const s of turns) {
    if (out.length === limit) break;
    if (groups.has(groupOf(s)) || (isSmall(s) && out.filter(isSmall).length >= Math.ceil(limit / 2))) continue;
    groups.add(groupOf(s));
    out.push(s);
  }
  for (const s of turns) if (out.length < limit && !out.includes(s)) out.push(s);
  out.sort(byScore);
  return out.map(stock => ({
    stock, reasons: reasons(stock), shares: stock.price ? Math.floor(perStock / stock.price) : 0, removal: removal(stock, p),
  }));
}

/** Who passes but isn't on the list for a reason of the person's own: they hold it already, or one share costs more than its part. */
export function passedOver<T extends Candidate>(results: T[], p: Profile, owned: ReadonlySet<string>): { owned: T[]; dear: T[] } {
  const all = passing(results, p), { perStock } = sizing(p);
  return { owned: all.filter(s => owned.has(s.symbol)), dear: all.filter(s => !owned.has(s.symbol) && tooDear(s, perStock)) };
}

/** Past these a figure says more about the accounts than the business: lookCloser (lib/matches.ts) warns about it. */
export const ODD = { roe: 60, cagr: 100, margin: 60 };

/** From here a figure is a strength (% return on equity, % sales growth a year). */
export const GOOD = { roe: 15, cagr: 10 };

/** Plain reasons from the numbers, strongest first. Figures too good to take at face value aren't reasons, nor are those a one-off gain lifts. */
export function reasons(s: Candidate): string[] {
  const out: string[] = [], lifted = s.one_off_gain?.figures ?? {};
  if (!('roe' in lifted) && s.roe != null && s.roe >= GOOD.roe && s.roe < ODD.roe) out.push(`Return on equity ${s.roe.toFixed(0)}%`);
  if (s.cagr != null && s.cagr >= GOOD.cagr && s.cagr < ODD.cagr) out.push(`Revenue up ${s.cagr.toFixed(0)}% a year over 3 years`);
  if (s.de != null && s.de <= 0.3 && !(s.sector && LENDERS.has(s.sector))) out.push(s.de < 0.05 ? 'Almost no debt' : `Low debt (D/E ${s.de.toFixed(2)})`);
  // A lender's margin isn't comparable.
  if (!('margin' in lifted) && s.margin != null && s.margin >= 15 && s.margin < ODD.margin && !(s.sector && LENDERS.has(s.sector))) {
    out.push(`Net margin ${s.margin.toFixed(0)}%`);
  }
  if (s.promoter != null && s.promoter >= 50) out.push(`Promoters hold ${s.promoter.toFixed(0)}%`);
  if (!('pe' in lifted) && s.pe != null && s.pe > 0 && s.pe <= 20) out.push(`P/E ${s.pe.toFixed(1)}`);
  return out.slice(0, 3);
}

/** Things worth saying about the profile itself, each with the answer that caused it. */
export function notesByAnswer(p: Profile): { answer: 'capital' | 'horizon'; text: string }[] {
  const out: { answer: 'capital' | 'horizon'; text: string }[] = [];
  const say = (answer: 'capital' | 'horizon', text: string) => out.push({ answer, text });
  if (p.horizon === '3m') {
    say('horizon', 'Three months is short for shares: prices often fall 10–20% and take longer than that to recover. '
      + 'Money needed within a year usually sits better in a deposit or a liquid fund.');
  } else if (p.horizon === '1y' && p.risk === 'aggressive') {
    say('horizon', 'Smaller companies can stay down for more than a year after a fall. With a one-year horizon, '
      + 'a balanced profile is the safer fit.');
  }
  if (p.capital < 50_000) {
    say('capital', `With ${p.capital < MIN_POSITION * 2 ? 'this amount' : 'under ₹50,000'}, a NIFTY 50 index fund or ETF `
      + 'spreads money across 50 companies, which a handful of shares can\'t.');
  }
  return out;
}

export const notes = (p: Profile): string[] => notesByAnswer(p).map(n => n.text);

/** Risk asked as behaviour ("If shares fell by a third, you'd…"), and what each answer lets in. */
export const RISK_ANSWERS: Record<Risk, { answer: string; short: string }> = {
  conservative: { answer: 'Sell to stop the loss', short: 'Large companies with little debt' },
  moderate: { answer: 'Wait it out', short: 'Large and mid-sized companies' },
  aggressive: { answer: 'Add more', short: 'Small companies too, with bigger swings' },
};

/** The checks a company has to pass, one short phrase each, from RULES. */
export function checks(p: Profile): string[] {
  const r = RULES[p.risk];
  const onlyLenders = p.sectors.length > 0 && p.sectors.every(s => LENDERS.has(s));
  const size = r.minCap >= 100_000 ? `₹${r.minCap / 100_000} lakh crore` : `₹${r.minCap.toLocaleString('en-IN')} crore`;
  return [
    `Worth ${size} or more`,
    `Score ${r.minScore} or more`,
    ...(r.maxDe != null && !onlyLenders ? [`Debt ${r.maxDe}× equity or less`] : []),
    ...(r.maxPe != null ? [`Price ${r.maxPe}× a year’s profit or less`] : []),
    ...(r.noPledges ? ['No pledged shares'] : []),
    'No red-flag filings',
  ];
}

/** What the profile means for the money, in one sentence. */
export function spreadSentence(p: Profile): string {
  if (p.capital < MIN_POSITION) return 'Too little to spread across companies. An index fund does it for you.';
  const { holdings, perStock } = sizing(p);
  const each = `₹${perStock.toLocaleString('en-IN')}`;
  return holdings === 1 ? `One company, about ${each}.` : `${holdings} companies, about ${each} in each.`;
}

export function parse(raw: string | null): Profile | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (v?.version !== 1 || !RISKS.includes(v.risk) || !HORIZONS.some(h => h.id === v.horizon)) return null;
    if (!Number.isFinite(v.capital) || v.capital <= 0 || !Array.isArray(v.sectors)) return null;
    return { version: 1, capital: v.capital, horizon: v.horizon, risk: v.risk,
      sectors: v.sectors.filter((s: unknown) => typeof s === 'string').slice(0, MAX_SECTORS), ...(Number.isFinite(v.assumed) && { assumed: v.assumed }) };
  } catch {
    return null;
  }
}
