// A short answer for the group a tip came from: what the message leaves out or gets wrong, as facts and questions. It says neither to buy nor
// to sell, and nothing about the person who sent it. It is made from the page's answers and not from the message, so none of the message's own
// words, names or numbers are in it, but for the price it gave. Pure, tested in lib/tipReply.test.ts.
import type { Ask, Claim, Tip } from './tipCheck';

/** Most serious first: these are the ones a short answer has room for. */
const LINES: [Ask | Claim, string][] = [
  ['money', 'It asks for money to be sent. Shares are bought through your own broker, not by paying a person or a group.'],
  ['login', 'It asks for a password or an OTP. Nobody needs those to give advice on shares.'],
  ['sure', 'It promises a sure return. Nobody can know that, and advisers registered with SEBI aren’t allowed to promise it.'],
  ['app', 'It asks us to open a link or install something. A broker’s real app is on the broker’s own website.'],
  ['inside', 'It speaks of news that isn’t public. If that is true, SEBI’s rules don’t allow trading on it. If it isn’t, what is left?'],
  ['news', 'It speaks of an order, a deal or a bonus. Where is the company’s own filing about it?'],
  ['option', 'It is about an option or a future. That can lose all its value by a fixed day, even if the company does well.'],
  ['operator', 'It says big players are buying. How does the sender know, and who buys from them later?'],
  ['fee', 'It asks for a fee. Anyone paid for advice on shares must be registered with SEBI. Under which name and number?'],
  ['sebi', 'It says the sender is registered with SEBI. Has anyone looked that up on SEBI’s own website?'],
  ['target', 'What is the target price based on?'],
  ['gain', 'It names a big gain. What is that based on, and what if it doesn’t happen?'],
  ['hurry', 'It says to hurry. If the company is good, won’t it still be good next week?'],
];
const NO_FILING = 'It speaks of an order, a deal or a bonus. I looked for a filing about one in the past year and found none, though one from today may be missing.';
export const MOST_LINES = 4;

export interface ReplyFacts {
  /** The chosen share. */ name: string | null;
  /** The day it was checked, in words. */ on: string;
  /** From statedPrice(): the price in the message isn't the share's. */ price: string | null;
  /** We have the company's filings and none is about such news. */ noFiling: boolean;
  /** It is an ETF and no company, and how far its price is from what it holds, when that is far. */ etf?: { gap: string | null } | null;
}

export function replyFor(tip: Pick<Tip, 'claims' | 'asks'>, { name, on, price, noFiling, etf }: ReplyFacts): string {
  const has = (id: Ask | Claim) => (tip.claims as string[]).includes(id) || (tip.asks as string[]).includes(id);
  const said = [...(etf?.gap ? [`It is an ETF. ${etf.gap}`] : []), ...(price ? [`${price.replace(/^The message/, 'It')}.`] : []), ...LINES.filter(([id]) => has(id)).map(([id, line]) => (id === 'news' && noFiling ? NO_FILING : line))];
  const open = ['Does whoever wrote it already own the share?', ...(said.length ? [] : [etf ? 'What does this ETF follow, and why now?' : 'How does the company earn its money, and why now?'])];
  return [`I looked at this message${name ? ` about ${name}` : ''} on ${on}. What I noticed:`, ...[...said.slice(0, MOST_LINES), ...open].map(l => `• ${l}`), 'I’m not saying to buy or not to buy. I’d like to know this first.'].join('\n');
}
