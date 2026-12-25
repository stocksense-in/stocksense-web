import { chargesExplained } from '@/lib/course';
import { fmtRupees } from '@/lib/api';
import { CHARGES, charges } from '@/lib/paperBook';
import { Disclosure } from '../../ui/Disclosure';
import { Table } from '../../ui/Table';

const EXAMPLE = 10_000;

/** Lesson 4: what a delivery trade costs, at the rates practice trading uses. */
export function ChargesTable() {
  const buy = charges('BUY', EXAMPLE);
  const sell = charges('SELL', EXAMPLE);
  const both = buy.total + sell.total;
  const rows = [
    { name: 'Securities transaction tax (STT)', buy: buy.stt, sell: sell.stt },
    { name: 'Stamp duty', buy: buy.stamp, sell: sell.stamp },
    { name: 'Exchange charge', buy: buy.exchange, sell: sell.exchange },
    { name: 'SEBI fee', buy: buy.sebi, sell: sell.sebi },
    { name: 'GST', buy: buy.gst, sell: sell.gst },
    { name: 'Depository (DP) charge', buy: buy.dp, sell: sell.dp },
    { name: 'Total', buy: buy.total, sell: sell.total },
  ];
  return (
    <section className="cp-charges" aria-labelledby="cp-charges">
      <ul className="cp-rates">{chargesExplained(CHARGES).map(t => <li key={t}>{t}</li>)}</ul>
      <h2 id="cp-charges">What a {fmtRupees(EXAMPLE, 0)} trade costs</h2>
      <p>
        Buying costs {fmtRupees(buy.total)} and selling at the same price costs {fmtRupees(sell.total)}: {fmtRupees(both)} in all,
        about {(100 * both / EXAMPLE).toFixed(2)}%. The price has to rise by about that much before the trade makes anything.
      </p>
      <Disclosure summary="See each charge">
        <Table caption={`Charges on buying and selling ${fmtRupees(EXAMPLE, 0)} of shares`} phone="scroll" rows={rows} rowKey={r => r.name} current={r => r.name === 'Total'}
          columns={[
            { key: 'name', label: 'Charge', cell: r => r.name },
            { key: 'buy', label: 'Buy', num: true, cell: r => fmtRupees(r.buy) },
            { key: 'sell', label: 'Sell', num: true, cell: r => fmtRupees(r.sell) },
          ]} />
        <p className="cp-broker">Your broker may add brokerage on top. Practice charges exactly these amounts on every order, so you can see them before real money is involved.</p>
      </Disclosure>
    </section>
  );
}
