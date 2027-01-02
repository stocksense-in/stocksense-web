// Where the figure after a sale comes from, in a line: what the price did and what the charges took. A first small sale at an
// unmoved price shows a loss, and without this line it looks like a mistake. Pure, tested in lib/saleSum.test.ts.

export interface SaleSum {
  /** What the price alone made or lost on these shares. */ price: number;
  /** What buying and selling them cost. */ charges: number;
}
const r2 = (v: number) => Math.round(v * 100) / 100;

/** `made` is what the sale made after every charge, and `paid` the average paid for one. */
export function saleSum(qty: number, price: number, paid: number, made: number): SaleSum {
  const move = r2(qty * (price - paid));
  return { price: move, charges: Math.max(0, r2(move - made)) };
}

const rs = (v: number) => `₹${Math.round(Math.abs(v)).toLocaleString('en-IN')}`;

/** `fee`: what it costs to take shares out of a demat account, whatever their number. */
export function saleSumWords(s: SaleSum, fee: number): string {
  const price = Math.abs(s.price) < 0.5 ? 'The price hasn’t moved since you bought' : s.price > 0 ? `The price alone made ${rs(s.price)}` : `The price alone lost ${rs(s.price)}`;
  if (s.charges < 0.5) return `${price}.`;
  const small = s.charges < fee * 1.5 ? ` Nearly all of that is one fee of about ${rs(fee)} for taking shares out of your demat account, the account that holds them. It’s the same however many you sell, so it weighs most on a small sale.` : '';
  return `${price}, and charges for buying and selling took ${rs(s.charges)}.${small}`;
}

/** The gain the tax is counted on, which isn't what reaches the bank less what was paid. The charges are what is left between the other
 *  figures as they are shown, so that a reader who adds them up gets the same. `left`: charges that the law doesn't take off. */
export function taxSumWords(parts: { value: number; cost: number; gain: number }[], left: number): string {
  const sum = (k: 'value' | 'cost' | 'gain') => Math.round(parts.reduce((s, x) => s + x[k], 0));
  const gain = sum('gain'), fees = sum('value') - sum('cost') - gain;
  return `For tax this counts as a ${gain < 0 ? 'loss' : 'gain'} of ${rs(gain)}: the ${rs(sum('value'))} it sells for, less the ${rs(sum('cost'))} you paid${fees >= 1 ? ` and ${rs(fees)} of charges` : ''}.${left >= 0.5 ? ' STT, a small tax on the sale itself, can’t be taken off.' : ''}`;
}
