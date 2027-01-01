import type { StockOut } from './api';

/**
 * What to say where a P/E would be. A loss, figures that disagree and a figure nobody has are different things.
 * `pe_from` is missing from an older API, where the usual reason was a loss.
 */
export function noPe(s: Pick<StockOut, 'pe_from'> & Partial<Pick<StockOut, 'margin'>>): string {
  if (s.pe_from === 'unclear') return 'Figures disagree';
  if (s.pe_from === 'undated') return 'Not known for that day'; // only with delayed prices: the one P/E there is can't be dated
  return s.pe_from === null && !((s.margin ?? 0) < 0) ? 'Not reported' : 'No profit to compare';
}

/** A net margin as a page shows it. Below −100% the number says how small the sales are, not how the business does (Neclife: −2,55,107.7%). */
export const marginShown = (v: number, format: (v: number) => string): string => (v < -100 ? 'Lost more than it sold' : format(v));
