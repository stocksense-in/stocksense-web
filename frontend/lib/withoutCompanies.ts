// Apart from lib/invest.ts, which many pages load: only Money to invest needs this. Tested in lib/invest.test.ts.
import type { Slice } from './invest';

const sum = (xs: Slice[]) => xs.reduce((a, s) => a + s.amount, 0);

/** The same plan for someone who’d rather not pick companies: that part goes to the index fund, and nothing else moves. */
export function withoutCompanies(slices: Slice[]): Slice[] {
  const part = sum(slices.filter(s => s.asset === 'stocks')), core = slices.find(s => s.asset === 'equity');
  return part > 0 && core ? slices.filter(s => s.asset !== 'stocks').map(s => (s === core ? { ...s, amount: s.amount + part } : s)) : slices;
}
