// What monthly SIPs into NIFTY 50 actually returned (GET /learn/sip-history): scaling the file's
// reference amount to the reader's, a histogram of yearly returns, and the plain-words summary.
// Pure, tested in lib/sipHistory.test.ts.
import type { SipOutcome, SipPeriod } from './api';

export interface Bin {
  lo: number;     // yearly return at the bin's left edge (0.02 = 2%)
  hi: number;
  count: number;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2017-04" → "April 2017". */
export function monthName(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return MONTHS[m - 1] ? `${MONTHS[m - 1]} ${y}` : ym;
}

/** A ₹ value from the file (for `base` a month) at the reader's monthly amount: every instalment scales alike. */
export function scale(value: number, base: number, amount: number): number {
  return base > 0 ? (value * amount) / base : 0;
}

/** Yearly returns grouped into bins `width` wide (2 percentage points by default), edges on multiples of it. */
export function bins(windows: SipOutcome[], width = 0.02): Bin[] {
  if (!windows.length) return [];
  const key = (r: number) => Math.floor(Math.round(r * 1e6) / 1e6 / width);  // ignore float noise at the edges
  const keys = windows.map(w => key(w.xirr));
  const first = Math.min(...keys), last = Math.max(...keys);
  const out: Bin[] = [];
  for (let k = first; k <= last; k++) out.push({ lo: k * width, hi: (k + 1) * width, count: 0 });
  for (const k of keys) out[k - first].count++;
  return out;
}

/** Share (0–1) of start months whose yearly return reached `rate`. */
export function shareAtLeast(windows: SipOutcome[], rate: number): number {
  return windows.length ? windows.filter(w => w.xirr >= rate).length / windows.length : 0;
}

export const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`;
export const share = (v: number) => `${Math.round(v * 100)}%`;

/** "Of 118 start months, 86% beat 7% a year and 2% lost money; the worst 5-year SIP started in April 2015 and returned −5.8% a year." */
export function summary(p: SipPeriod, fdRate: number): string {
  const lost = p.lost === 0 ? 'none lost money' : `${share(p.lost)} lost money`;
  return `Of ${p.count} start months, ${share(p.beat_fd)} beat ${pct(fdRate, 0)} a year and ${lost}; `
    + `the worst ${p.years}-year SIP started in ${monthName(p.worst.start)} and returned ${signed(p.worst.xirr)} a year.`;
}

/** −5.8% with a real minus sign; plus signs are left off. */
export function signed(v: number, digits = 1): string {
  return v < 0 ? `−${pct(-v, digits)}` : pct(v, digits);
}
