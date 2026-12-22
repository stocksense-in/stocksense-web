import type { StockOut } from './api';

/**
 * What to say where a P/E would be. A loss, two sources that disagree and a figure nobody has are different things.
 * `pe_from` is missing from an older API, where the usual reason was a loss.
 */
export function noPe(s: Pick<StockOut, 'pe_from'>): string {
  if (s.pe_from === 'unclear') return 'Sources disagree';
  return s.pe_from === null ? 'Not reported' : 'No profit to compare';
}
