import { fmtRupees } from '@/lib/api';
import { charges } from '@/lib/paperBook';
import { TEXT_DAY } from '@/lib/rules';
import { Disclosure } from '../../ui/Disclosure';
import { Table } from '../../ui/Table';
import { useCourseText } from './language';

const EXAMPLE = 10_000;

/** Lesson 4: what a delivery trade costs, at the rates practice trading uses. `lines` says each rate in words. */
export function ChargesTable({ lines }: { lines: string[] }) {
  const { t } = useCourseText();
  const buy = charges('BUY', EXAMPLE, TEXT_DAY);
  const sell = charges('SELL', EXAMPLE, TEXT_DAY);
  const both = buy.total + sell.total;
  const rows = [
    { name: 'Securities transaction tax (STT)', buy: buy.stt, sell: sell.stt },
    { name: 'Stamp duty', buy: buy.stamp, sell: sell.stamp },
    { name: 'Exchange charge', buy: buy.exchange, sell: sell.exchange },
    { name: 'SEBI fee', buy: buy.sebi, sell: sell.sebi },
    { name: 'GST', buy: buy.gst, sell: sell.gst },
    { name: 'Depository (DP) charge', buy: buy.dp, sell: sell.dp },
    { name: t('Total'), buy: buy.total, sell: sell.total },
  ];
  return (
    <section className="cp-charges" aria-labelledby="cp-charges">
      <ul className="cp-rates">{lines.map(line => <li key={line}>{line}</li>)}</ul>
      <h2 id="cp-charges">{t('What a {amount} trade costs', { amount: fmtRupees(EXAMPLE, 0) })}</h2>
      <p>
        {t('Buying costs {buy} and selling at the same price costs {sell}: {both} in all, about {pct}%. The price has to rise by about that much before the trade makes anything.',
          { buy: fmtRupees(buy.total), sell: fmtRupees(sell.total), both: fmtRupees(both), pct: (100 * both / EXAMPLE).toFixed(2) })}
      </p>
      <Disclosure summary={t('See each charge')}>
        <Table caption={t('Charges on buying and selling {amount} of shares', { amount: fmtRupees(EXAMPLE, 0) })} phone="scroll" rows={rows} rowKey={r => r.name} current={r => r === rows[rows.length - 1]}
          columns={[
            { key: 'name', label: t('Charge'), cell: r => r.name },
            { key: 'buy', label: t('Buy'), num: true, cell: r => fmtRupees(r.buy) },
            { key: 'sell', label: t('Sell'), num: true, cell: r => fmtRupees(r.sell) },
          ]} />
        <p className="cp-broker">{t('Your broker may add brokerage on top. Practice charges exactly these amounts on every order, so you can see them before real money is involved.')}</p>
      </Disclosure>
    </section>
  );
}
