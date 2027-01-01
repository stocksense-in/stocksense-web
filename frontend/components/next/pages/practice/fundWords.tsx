import { rulesOn, TEXT_DAY } from '@/lib/rules';
import { pct } from '@/lib/rulesWords';

const RATES = rulesOn(TEXT_DAY);

/** "12.345 units": statements show three decimals. */
export const units = (n: number) => `${n.toLocaleString('en-IN', { maximumFractionDigits: 3 })} ${n === 1 ? 'unit' : 'units'}`;

/** What practising with funds counts, and what it can't. Said wherever a fund order is reviewed. */
export function FundsLeftOut() {
  return (
    <>
      <p><strong>The value used.</strong> A fund has one value a day (its NAV), published that night. A practice order uses the latest one StockSense has. A real order gets the value of the day your money reaches the fund, which you can’t know beforehand.</p>
      <p><strong>Counted.</strong> Stamp duty of {pct(RATES.stampFund)} on buying. The fund’s yearly cost is already inside its value.</p>
      <p><strong>Shown, not taken.</strong> Tax on gains: the sell screen and “Tax this year” work it out, and your practice cash stays whole.</p>
      <p><strong>Not counted.</strong> The small transaction tax ({pct(RATES.sttFund)}) on selling funds that hold mostly shares, and any exit load: a fee, often about 1%, that many funds take if you sell early. We don’t have each fund’s exit load, so check its page before a real purchase.</p>
    </>
  );
}
