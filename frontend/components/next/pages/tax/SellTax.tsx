import Link from 'next/link';
import type { ReactNode } from 'react';
import { lessonHref } from '@/lib/addresses';
import { fmtDate } from '@/lib/dates';
import { rulesOfYear, todayInIndia } from '@/lib/rules';
import { count } from '@/lib/rulesWords';
import { dayInIndia, practiceSale, type SaleBill } from '@/lib/tax';
import { useSlab } from '@/lib/taxStore';
import type { Portfolio } from '@/lib/paper';
import { useLate } from '@/lib/pricesAsOfStore';
import { Disclosure } from '../../ui/Disclosure';
import { Facts } from '../../ui/Stat';
import { Gain } from '../practice/money';
import { LotTable, LowIncome, Rates, rs, SlabSelect } from './parts';
import '../tax.css';

interface Sale { p: Portfolio; id: string; qty: number; price: number; charges: number; got: number; pnl: number }

const WHY = {
  kind: 'Funds and ETFs of this kind can be taxed in different ways, depending on what they hold, so we can’t work out the tax. The factsheet says how it is taxed.',
  history: 'We can’t work out the tax: some of the trades or share changes behind this holding are no longer saved here.',
};

const useBill = (s: Sale): [SaleBill, number, (v: number) => void] => {
  const [slab, setSlab] = useSlab();
  return [practiceSale(s.p, s.id, s, slab, dayInIndia(new Date())), slab, setSlab];
};

/** What selling would leave after charges and tax, with the tax worked out by purchase. */
export function SellTax({ sale, unit, extra, after }: { sale: Sale; unit: 'shares' | 'units'; extra?: { label: ReactNode; value: ReactNode }[]; after: ReactNode }) {
  const [bill, slab, setSlab] = useBill(sale);
  const items = [
    ...(extra ?? []),
    { label: 'Made or lost, before tax', value: <Gain value={sale.pnl} /> },
    ...(bill.ok ? [{ label: 'Tax this sale would add', value: rs(Math.max(0, bill.sale.tax)) }] : []),
    { label: 'Practice cash after', value: after },
  ];
  if (!bill.ok) return <><p className="tx-keep">You’d get <strong className="nx-num">{rs(sale.got)}</strong> before tax</p><Facts items={items} /><p className="nx-note">{WHY[bill.why]}</p></>;
  const { parts, sale: { tax, keep, waits } } = bill, today = todayInIndia();
  const gain = parts.reduce((s, x) => s + x.gain, 0);
  return (
    <>
      <p className="tx-keep">You’d keep about <strong className="nx-num">{rs(keep)}</strong> after charges and tax</p>
      <Facts items={items} />
      {parts.some(x => x.kind !== 'equity') ? <SlabSelect value={slab} onChange={setSlab} day={today} /> : null}
      <Disclosure summary="How the tax is worked out">
        <div className="nx-stack nx-prose">
          <p>{tax <= -1 ? `This loss would lower the tax on your other gains this year by about ${rs(-tax)}.`
            : gain <= 0 ? `A sale at a loss adds no tax. The loss can be set against other gains, this year or in the next ${count(rulesOfYear(today).carryYears)} if you file your return on time.`
            : tax < 1 ? 'No tax to add: the gain is covered by this year’s free part or by losses.'
            : `The gain for tax is ${rs(gain)}. It differs a little from what you made, because STT doesn’t count as a cost.`}
            {bill.counted ? ' Your other sales this financial year are counted.' : ''}{bill.partial ? ' Some of this year’s other sales couldn’t be counted, so this may be off.' : ''}</p>
          {tax >= 1 && parts.some(x => x.kind === 'equity') ? <LowIncome /> : null}
          <LotTable caption={`Tax by purchase, oldest ${unit} first`} rows={parts.map((x, i) => ({ ...x, key: String(i) }))} />
          <Rates parts={parts} slab={slab} day={today} />
          <p>Practice doesn’t take the tax from your cash. In real life nobody takes it at the sale either: you pay it yourself, so it’s money to set aside. <Link href={lessonHref('taxes')} className="nx-text-link">The lesson on taxes</Link></p>
        </div>
      </Disclosure>
      {waits.length ? <Waiting waits={waits} qty={parts.reduce((s, x) => s + x.qty, 0)} unit={unit} /> : null}
    </>
  );
}

function Waiting({ waits, qty, unit }: { waits: { from: string; qty: number; saving: number; fall: number }[]; qty: number; unit: string }) {
  const first = waits[0], last = waits[waits.length - 1], late = useLate();
  const some = (n: number) => (Math.abs(n - qty) < 0.001 ? (unit === 'shares' && qty === 1 ? 'this share counts' : `all of these ${unit} count`) : `${n.toLocaleString('en-IN', { maximumFractionDigits: 3 })} of these ${unit} ${n === 1 ? 'counts' : 'count'}`);
  const fall = last.fall < 1 ? 'under 1%' : `about ${last.fall.toFixed(last.fall < 10 ? 1 : 0)}%`;
  return (
    <div className="tx-wait">
      <p>From <strong>{fmtDate(first.from)}</strong>, {some(first.qty)} as long-term. {late ? 'At this price' : 'At today’s price'}, selling then would mean about {rs(first.saving)} less tax.
        {last !== first ? <> From {fmtDate(last.from)}, {some(last.qty)}, and it would be about {rs(last.saving)} less.</> : null}</p>
      <p><strong>Waiting has its own risk.</strong> A fall of {fall} in the price would cost you as much as the tax saved, and prices often move more than that. If you have a reason to sell, tax isn’t a reason to stay.</p>
    </div>
  );
}

/** One line for the review step and after the sale. */
export function KeepLine({ sale }: { sale: Sale }) {
  const [bill] = useBill(sale);
  if (!bill.ok) return <p className="nx-prose">Tax isn’t counted here.</p>;
  return <p className="nx-prose">After about {rs(Math.max(0, bill.sale.tax))} of tax, you’d keep about <strong className="nx-num">{rs(bill.sale.keep)}</strong>. The tax isn’t taken from your practice cash.</p>;
}
