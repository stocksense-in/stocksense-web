// World news: what sectors did after similar events, in plain words. The study itself comes from
// /geopolitics/analogues. Pure, tested in lib/worldNews.test.ts.
import type { AnalogueCell, AnalogueSummary, Exposure } from './api';

/** Finishes "When …". An event we have no words for yet keeps the study's own label. */
const WHEN: Record<string, string> = {
  crude_spike: 'crude oil jumps',
  crude_crash: 'crude oil plunges',
  rupee_fall: 'the rupee falls sharply',
  rupee_rally: 'the rupee gains sharply',
  global_risk_off: 'US shares fall sharply',
  vix_jump: 'US markets turn nervous',
  us_yield_jump: 'US interest rates jump',
  rbi_cut: 'the RBI cuts its rate',
  rbi_hike: 'the RBI raises its rate',
  gold_spike: 'gold jumps',
  global_conflict: 'war dominates world news',
  india_tension: 'tension rises with Pakistan or China',
  middle_east_conflict: 'conflict flares in the Middle East',
  sanctions: 'countries impose sanctions',
};

export const eventWhen = (e: Pick<AnalogueSummary, 'code' | 'label'>): string => WHEN[e.code] ?? e.label;

/** The study's rule without its shorthand, to follow "What counts:". Thresholds are the study's own, never retyped here. */
export function plainRule(rule: string): string {
  const r = rule
    .replace(/(\d+)σ above its (\d+)-day norm/, 'far above its average for the last $2 days (by $1 standard deviations)')
    .replace(/Dates shown are the trading day before each decision: moves are measured from that close/, 'Moves are measured from the close before each decision')
    .replace(/^Brent\b/, 'The world price of crude oil (Brent)')
    .replace(/^USD\/INR\b/, 'The price of a US dollar in rupees')
    .replace(/^CBOE VIX\b/, 'The VIX, which tracks how big a swing US investors expect,')
    .replace(/^S&P 500\b/, 'The S&P 500, an index of large US companies,')
    .replace(/\.$/, '');
  // Sentence case follows a colon in lower case; initials such as "US" stay as they are.
  return `${/^[A-Z][a-z]/.test(r) ? r[0].toLowerCase() + r.slice(1) : r}.`;
}

/** The event and number of days an address asks for, or the first event and 3 days. */
export function pickView<E extends { code: string }>(events: E[], horizons: number[], event: string | null, days: string | null): { event: E | undefined; days: number } {
  const d = Number(days);
  return {
    event: events.find(e => e.code === event) ?? events[0],
    days: days !== null && horizons.includes(d) ? d : horizons.includes(3) ? 3 : horizons[0],
  };
}

/** Sectors that moved clearly, largest move first, and the rest by name. */
export function splitSectors(cells: AnalogueCell[], days: number): { clear: AnalogueCell[]; unclear: AnalogueCell[] } {
  const at = cells.filter(c => c.horizon_days === days);
  return {
    clear: at.filter(c => c.notable).sort((a, b) => Math.abs(b.mean_excess_pct) - Math.abs(a.mean_excess_pct)),
    unclear: at.filter(c => !c.notable).sort((a, b) => a.sector.localeCompare(b.sector)),
  };
}

/** One scale for every row, the same distance either side of the index, so rows can be compared. */
export function scaleFor(cells: AnalogueCell[]): number {
  const widest = Math.max(0, ...cells.flatMap(c => [Math.abs(c.ci_low_pct), Math.abs(c.ci_high_pct)]));
  return Math.max(1, Math.ceil(widest * 2) / 2);
}

/** "+1.2" or "−0.4": percentages against an index are points. */
export function points(v: number): string {
  const s = Math.abs(v).toFixed(1);
  return s === '0.0' ? '0.0' : `${v > 0 ? '+' : '−'}${s}`;
}

/** "1.2 points behind NIFTY 50 on average". */
export function averageWords(mean: number, benchmark: string): string {
  const s = Math.abs(mean).toFixed(1);
  return s === '0.0' ? `level with ${benchmark} on average` : `${s} points ${mean > 0 ? 'ahead of' : 'behind'} ${benchmark} on average`;
}

/** How often the sector went the way its average did: "behind in 27 of 41 cases". */
export function casesWords(c: Pick<AnalogueCell, 'n' | 'hit_rate' | 'mean_excess_pct'>): string {
  const ahead = Math.round(c.hit_rate * c.n);
  return c.mean_excess_pct >= 0 ? `ahead in ${ahead} of ${c.n} cases` : `behind in ${c.n - ahead} of ${c.n} cases`;
}

export const FEW_CASES = 20;

export const daysWords = (n: number): string => `${n} trading day${n === 1 ? '' : 's'}`;

/** Sectors by how many headlines mention them, most first. The keyword rules' "risk" and "opportunity" stay out. */
export const mentioned = (exposure: Exposure[]): Exposure[] => exposure.filter(e => e.headlines > 0).sort((a, b) => b.headlines - a.headlines);
