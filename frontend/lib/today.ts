// What the home page says about the day, worked out from the API's figures. Pure, tested in lib/today.test.ts.
import type { Alert, IndexQuote, Overview } from './api';

/** A company score in words, on the API's own bands: Strong 65 and up, Fair 45 to 64, Weak below. */
export function scoreVerdict(score: number | null | undefined): 'Strong' | 'Fair' | 'Weak' | null {
  if (score === null || score === undefined) return null;
  return score >= 65 ? 'Strong' : score >= 45 ? 'Fair' : 'Weak';
}

const moved = (pct: number) => (Math.abs(pct) < 0.005 ? 'was flat' : `${pct > 0 ? 'rose' : 'fell'} ${Math.abs(pct).toFixed(2)}%`);

/** The day in a sentence: "NIFTY 50 fell 0.66%, and more stocks fell than rose." Null until there is something to say. */
export function daySentence(quotes: IndexQuote[] | null, breadth: Overview['breadth'] | undefined): string | null {
  const nifty = quotes?.find(q => q.symbol === 'NIFTY50')?.change_pct ?? null;
  const { advancers: up = 0, decliners: down = 0 } = breadth ?? {};
  const most = up + down === 0 ? null : up === down ? 'as many stocks rose as fell' : up > down ? 'more stocks rose than fell' : 'more stocks fell than rose';
  if (nifty === null) return most && `${most[0].toUpperCase()}${most.slice(1)}.`;
  if (!most) return `NIFTY 50 ${moved(nifty)}.`;
  // An index and the wider market can disagree; that is the thing worth noticing.
  const odd = (nifty > 0.005 && down > up) || (nifty < -0.005 && up > down);
  return `NIFTY 50 ${moved(nifty)}, ${odd ? 'but' : 'and'} ${most}.`;
}

/** Each company's newest alert and how many more it has (alerts arrive newest first). */
export function newestAlerts(alerts: Alert[]): Map<string, { alert: Alert; more: number }> {
  const out = new Map<string, { alert: Alert; more: number }>();
  for (const a of alerts) {
    const seen = out.get(a.symbol);
    if (seen) seen.more++; else out.set(a.symbol, { alert: a, more: 0 });
  }
  return out;
}

export interface BigDeal { symbol: string; investor: string; bought: boolean; crore: number; block: boolean; text: string; /** We have a page about it. */ known: boolean }

/** The largest deals of the latest day that had any. */
export function largestDeals(alerts: Alert[], count: number): { date: string; deals: BigDeal[] } | null {
  if (!alerts.length) return null;
  const date = alerts.reduce((d, a) => (a.date > d ? a.date : d), alerts[0].date);
  const deals = alerts.filter(a => a.date === date)
    .map(a => ({ symbol: a.symbol, investor: a.text.split(/ (?:bought|sold) /)[0], bought: (a.value ?? 0) >= 0, crore: Math.abs(a.value ?? 0), block: / in a block deal/.test(a.text), text: a.text, known: a.known !== false }))
    .sort((a, b) => b.crore - a.crore).slice(0, count);
  return { date, deals };
}

/** The best and worst of a list already sorted best first, without repeating anything. */
export function endsOf<T>(xs: T[], each: number): T[] {
  return xs.length > each * 2 ? [...xs.slice(0, each), ...xs.slice(-each)] : xs;
}
