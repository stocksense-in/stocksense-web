import type { StockOut } from '@/lib/api';
import { gainName, withoutGain, withoutLine, type OfProfit } from '@/lib/oneOff';
import { InfoTip } from './Tooltip';

/** Beside a figure that a one-off gain lifts: says so, and what it is without. Nothing for every other figure. */
export function OneOffMark({ stock, figure }: { stock: Pick<StockOut, 'one_off_gain'>; figure: OfProfit }) {
  if (withoutGain(stock, figure) === null) return null;
  const without = withoutLine(stock, figure);
  return <small className="nx-one-off">{gainName(stock)}<InfoTip term={gainName(stock)}>{stock.one_off_gain!.text}{without ? ` ${without}.` : ''}</InfoTip></small>;
}
