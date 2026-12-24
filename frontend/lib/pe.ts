import type { StockOut } from './api';

/**
 * What to say where a P/E would be. A loss, two sources that disagree and a figure nobody has are different things.
 * `pe_from` is missing from an older API, where the usual reason was a loss.
 */
export function noPe(s: Pick<StockOut, 'pe_from'>): string {
  if (s.pe_from === 'unclear') return 'Sources disagree';
  if (s.pe_from === 'undated') return 'Not known for that day'; // only with delayed prices: the one P/E there is can't be dated
  return s.pe_from === null ? 'Not reported' : 'No profit to compare';
}
