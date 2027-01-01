// What became of a share whose symbol no longer trades: renamed, split up or merged. The facts come from the API
// (backend/stocksense/old_symbols.py), and this puts them into one sentence. Tested in lib/oldSymbol.test.ts.

export interface BecameCompany { symbol: string; name: string; /** Whether it has a page here: one that has only just begun trading doesn't yet. */ page: boolean }
export interface Became {
  symbol: string; what: string; name: string | null; isin: string | null;
  /** The day of the new symbol; for a merger, the last day it traded. */ on: string;
  /** The last day under the old symbol. */ last: string | null;
  /** After a split the first is the old company under its new symbol. Empty when the filings don't name the company it merged into. */ into: BecameCompany[];
}
export interface Was { symbol: string; what: string }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

/** One sentence, in parts so that a page can link the companies in it. */
export function becameParts(b: Became): (string | BecameCompany)[] {
  const who = b.name ?? b.symbol, [first, ...rest] = b.into;
  if (b.what === 'merged') {
    return first ? [`${who} merged into `, first, `, and its own shares last traded on ${day(b.on)}.`]
      : [`${who} merged with another company, and its shares last traded on ${day(b.on)}: the filings we have don’t name the other company.`];
  }
  if (b.what === 'plan') return [`${who}’s shares last traded on ${day(b.on)}: a rescue plan approved in its insolvency case is being carried out. The plan decides what shareholders keep, and that can be nothing.`];
  if (!first) return [`${b.symbol} isn’t used on NSE any more.`];
  if (b.what !== 'split') return [`Its symbol on NSE changed on ${day(b.on)}: `, `${b.symbol} is now `, first, '.'];
  if (!rest.length) return [`${who} split off part of its business, and since ${day(b.on)} it trades as `, first, '.'];
  return [`${who} split up: since ${day(b.on)} it trades as `, first, ', and the part split off trades on its own as ', ...rest.flatMap((c, i) => (i ? [i === rest.length - 1 ? ' and ' : ', ', c] : [c])), '.'];
}

export const becameText = (b: Became): string => becameParts(b).map(p => (typeof p === 'string' ? p : `${p.name} (${p.symbol})`)).join('');

/** What it means for someone who held the shares. How many of the new ones they got isn't in our data. */
export const heldText = (b: Became): string => b.what === 'renamed' ? 'If you held it, the shares are the same ones under a new symbol.'
  : b.what === 'split' ? 'If you held it then, your demat account shows what you hold of each now. We don’t have how many of the new shares were given for each old one.'
  : b.what === 'plan' ? 'If you held it, your demat account shows what you have now.'
  : 'If you held it then, your demat account shows what you got for your shares. We don’t have how many were given for each one.';

/** Beside a company in a list, when an old symbol led to it. */
export const wasText = (w: Was | null | undefined): string | null => (!w ? null : w.what === 'renamed' ? `was ${w.symbol}` : w.what === 'split' ? `from the split of ${w.symbol}` : `${w.symbol} merged into it`);
