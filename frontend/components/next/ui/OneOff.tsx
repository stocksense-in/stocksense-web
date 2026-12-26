import type { StockOut } from '@/lib/api';
import { withoutGain, type OfProfit } from '@/lib/oneOff';
import { InfoTip } from './Tooltip';

/** Beside a figure that a one-off gain lifts: says so, and what it is without. Nothing for every other figure. */
export function OneOffMark({ stock, figure }: { stock: Pick<StockOut, 'one_off_gain'>; figure: OfProfit }) {
  const without = withoutGain(stock, figure);
  if (without === null) return null;
  return <small className="nx-one-off">One-off gain<InfoTip term="One-off gain">{stock.one_off_gain!.text}{without === 'not known' ? '' : ` Without it: ${without}.`}</InfoTip></small>;
}
