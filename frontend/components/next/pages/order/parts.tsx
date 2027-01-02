import { type ReactNode } from 'react';
import { inr, type Book, type Level, SHOWN } from '@/lib/firstOrder';
import { Badge } from '../../ui/Badge';
import { Sideways } from '../../ui/Sideways';

/** On every screen that looks like a broker's: none of it is. */
export const Rehearsal = () => <Badge tone="brass">Rehearsal, no real money</Badge>;

const cell = (l: Level | undefined, side: 'buy' | 'sell'): ReactNode[] => {
  const q = <td key="q">{l ? l.qty.toLocaleString('en-IN') : ''}</td>, p = <td key="p" className="fo-depth-price">{l ? inr(l.price) : ''}</td>;
  return side === 'buy' ? [q, p] : [p, q];
};

/** The best five prices on each side, nearest first, as brokers lay them out. */
export function Depth({ book }: { book: Book }) {
  const rows = Array.from({ length: SHOWN }, (_, i) => i);
  return (
    <Sideways label="Shares people want to buy and sell, by price"><table className="fo-depth nx-num">
      <caption className="nx-sr">Shares people want to buy and sell, by price. Made up for this rehearsal.</caption>
      <thead>
        <tr><th scope="colgroup" colSpan={2}>Buyers offer</th><th scope="colgroup" colSpan={2}>Sellers ask</th></tr>
        <tr><th scope="col">Shares</th><th scope="col">Price</th><th scope="col">Price</th><th scope="col">Shares</th></tr>
      </thead>
      <tbody>{rows.map(i => <tr key={i}>{cell(book.bids[i], 'buy')}{cell(book.asks[i], 'sell')}</tr>)}</tbody>
    </table></Sideways>
  );
}
