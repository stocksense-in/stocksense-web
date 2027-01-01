// Looking back on a practice buy: how it was decided, how it turned out, and why those are two questions. The first is
// answered only from what was written and known when buying, the second only from prices, so that neither can stand in
// for the other. Where the first shows a gap, one lesson covers it. Pure, with only type imports, so `npm test` runs it
// (lib/lookBack.test.ts). Nothing here says to buy or sell, and a rise is never called a good decision.
import type { LinkedLesson } from './lessonNames';
import type { BuyNote, SaleWhy, Stood } from './notes';
import type { Spell, Trade } from './paper';

/** Prices over fewer days than this say nothing, so there is nothing to look back on. */
export const LOOK_FROM = 7;
/** % of the starting money in one company: the lesson's upper limit for a beginner. */
export const BIG = 25;
/** Moves and gaps smaller than this, in points, count as none. */
const LEVEL = 1;

/** What the reasons given for buying rested on, by the figures of that day. */
export type Basis =
  | 'true' | 'part' | 'untrue' // reasons a figure could speak to: all so, some so, none so
  | 'tip' | 'rising'           // nothing about the company
  | 'own'                      // the person's own words, or a figure we didn't have
  | 'late'                     // written after buying
  | 'none';

/** `lateDays`: how many days after the first buy the note was written. */
export function basisOf(n: BuyNote | null, lateDays: number): Basis {
  if (!n || (!n.reasons.length && !n.words)) return 'none';
  if (lateDays >= 1) return 'late';
  const stands = n.reasons.flatMap(id => (id === 'tip' || id === 'rising' ? [] : [n.then?.stands[id] ?? 'unsure']));
  const yes = stands.includes('yes'), no = stands.includes('no');
  if (yes || no) return yes && no ? 'part' : yes ? 'true' : 'untrue';
  if (stands.length || n.words) return 'own';
  return n.reasons.includes('tip') ? 'tip' : 'rising';
}

export interface Point { ok: boolean | null; text: string }
export interface Lesson { id: LinkedLesson; ask: string }
export interface Look {
  basis: Basis;
  decision: Point[];
  outcome: string[];
  /** The two put side by side. */
  together: string;
  /** What the sale rested on, for something sold. */
  sale: string | null;
  lesson: Lesson | null;
}

export interface Sale { why: SaleWhy | null; planned: boolean; safety: boolean; stood: Stood | null }
export interface LookInput {
  note: BuyNote | null; lateDays: number; spell: Spell; startCash: number;
  /** How the reasons stand now, for something still held. */ stood: Stood | null;
  sale?: Sale;
}

const num = (v: number, digits = 1) => v.toLocaleString('en-IN', { maximumFractionDigits: digits });
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const small = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][n] ?? String(n);

/** "9 days", "6 weeks", "5 months", "2 years". */
export function spanOf(from: string, to: string): string {
  const d = days(from, to);
  return d < 1 ? 'less than a day' : d < 14 ? plural(d, 'day') : d < 60 ? plural(Math.round(d / 7), 'week') : d < 350 ? plural(Math.round(d / 30.4), 'month') : plural(Math.round(d / 365), 'year');
}

const count = (s: Stood | null, ...states: string[]) => Object.values(s ?? {}).filter(x => states.includes(x as string)).length;

function reasonPoint(basis: Basis, n: BuyNote | null, lateDays: number): Point {
  const stands = n ? n.reasons.flatMap(id => (id === 'tip' || id === 'rising' ? [] : [n.then?.stands[id] ?? 'unsure'])) : [];
  const yes = stands.filter(s => s === 'yes').length;
  switch (basis) {
    case 'true': return { ok: true, text: yes === 1 ? 'You had a reason about the company, and the figures that day backed it.' : `You had ${small(yes)} reasons about the company, and the figures that day backed them.` };
    case 'part': return { ok: false, text: `The figures that day backed ${small(yes)} of your reasons, but not ${stands.filter(s => s === 'no').length === 1 ? 'another' : `${small(stands.filter(s => s === 'no').length)} others`}.` };
    case 'untrue': return { ok: false, text: `The figures that day didn’t back your ${stands.length === 1 ? 'reason' : 'reasons'}.` };
    case 'tip': return { ok: false, text: 'You bought it because someone told you about it. That isn’t about the company, so there was nothing to check.' };
    case 'rising': return { ok: false, text: 'You bought it because it had been going up. That is about its buyers, not the company, so there was nothing to check.' };
    case 'own': return { ok: null, text: 'You wrote down a reason. We have no figure for it, so only you can say if it was true.' };
    case 'late': return { ok: null, text: `You wrote your reasons ${plural(lateDays, 'day')} after you first bought. By then you knew how the price had moved, so they can’t show how you decided.` };
    case 'none': return { ok: false, text: 'You didn’t write down why you bought it.' };
  }
}

export function outcomeOf(s: Spell, sold = false): { lines: string[]; dir: 'up' | 'down' | 'flat' } {
  const g = s.gainPct, m = s.marketPct, dir = g >= LEVEL ? 'up' : g <= -LEVEL ? 'down' : 'flat';
  const paid = s.buys > 1 ? 'what you paid on average' : 'what you paid';
  const at = sold ? 'was' : 'is';
  const first = `After ${spanOf(s.from, s.to)} the price ${at} ${dir === 'flat' ? `about ${paid}` : `${num(Math.abs(g))}% ${dir === 'up' ? 'above' : 'below'} ${paid}`}.`;
  if (m === null) return { lines: [first, 'NIFTY 50 for those days didn’t load, so we can’t say how much of that was the whole market.'], dir };
  if (m === 'soon') return { lines: [first], dir };
  const gap = g - m, same = Math.abs(gap) < LEVEL;
  const moved = Math.abs(m) < 0.05 ? 'didn’t move' : `${m > 0 ? 'rose' : 'fell'} ${num(Math.abs(m))}%`;
  // Most of the move is the market's when it went the same way at least three quarters as far.
  const market = dir !== 'flat' && Math.sign(m) === Math.sign(g) && Math.abs(m) >= LEVEL && Math.abs(m) >= 0.75 * Math.abs(g);
  return {
    dir,
    lines: [first, `NIFTY 50 ${moved} over the same days${s.buys > 1 ? ', with the same money put in when you did' : ''}, so your shares did ${same ? 'about as well as the market' : `${num(Math.abs(gap))} points ${gap > 0 ? 'better' : 'worse'}`}.${market ? ' Most of that was the whole market moving, not this company.' : ''}`],
  };
}

const TOGETHER: Record<Basis, Record<'up' | 'down' | 'flat', string>> = {
  true: {
    up: 'You had a true reason and the price rose. The two don’t always come together, so judge the reason and not the rise.',
    down: 'You had a true reason and the price fell. That happens to careful decisions too, so the fall alone doesn’t make this a mistake. Ask whether the reason still holds.',
    flat: 'You had a true reason, and that doesn’t depend on what the price does next.',
  },
  part: {
    up: 'The price rose, but that doesn’t make the untrue part true.',
    down: 'The price fell, but that doesn’t tell you which part mattered. Look at the reasons, not the price.',
    flat: 'Part of what you believed wasn’t so. That is worth knowing whatever the price does next.',
  },
  untrue: {
    up: 'The price rose, but not for the reason you gave. A rise doesn’t make a reason right.',
    down: 'What you believed about the company wasn’t so. That was worth finding out before buying, and it would have been even if the price had risen.',
    flat: 'What you believed about the company wasn’t so. That is worth knowing whatever the price does next.',
  },
  tip: {
    up: 'The price rose, but that doesn’t make the tip a good reason. The next one can fall just as easily, and you’d have no way to tell them apart.',
    down: 'With no reason of your own, nothing tells you whether this fall matters. That is what a reason is for.',
    flat: 'With no reason of your own, nothing will tell you whether the next rise or fall matters.',
  },
  rising: {
    up: 'The price kept going up, but that doesn’t make it a good reason. The same choice can fall just as easily next time, and you’d have no way to tell the two apart.',
    down: 'It had been going up, and then it wasn’t. With no reason about the company, nothing tells you whether this fall matters.',
    flat: 'It had been going up, and then it wasn’t. With no reason about the company, there is nothing else to go by.',
  },
  own: {
    up: 'The price rose, but that doesn’t show your reason was right. Read what you wrote: was it true, and has it happened?',
    down: 'The price fell, but that doesn’t show your reason was wrong. Read what you wrote: was it true, and is it still?',
    flat: 'Read what you wrote: was it true, and is it still?',
  },
  late: {
    up: 'The price rose, but a rise can’t show whether you chose well. Reasons written before buying can.',
    down: 'The price fell, but a fall can’t show whether you chose badly. Reasons written before buying can.',
    flat: 'Reasons written before buying would show how you chose, whatever the price does.',
  },
  none: {
    up: 'The price rose, but without a reason written down you can’t tell a good choice from a lucky one.',
    down: 'The price fell, and without a reason written down nothing tells you whether that matters.',
    flat: 'Without a reason written down, there is only the price to go by, and it can’t tell a good choice from a lucky one.',
  },
};

function saleLine({ why, planned, safety, stood }: Sale): string | null {
  const holds = count(stood, 'holds'), broken = count(stood, 'changed'), checked = holds + broken + count(stood, 'never');
  const still = holds > 0 && holds === checked ? ` By our figures, ${holds === 1 ? 'the reason we could check' : 'every reason we could check'} still held that day.` : broken ? ` By our figures, ${small(broken)} of your reasons no longer held that day.` : '';
  if (safety) return `The safety sale did what you had set it to do. It only follows the price, so it can’t know whether anything had changed at the company.${still}`;
  if (why === 'worried') return `You sold because the fall worried you, so the price decided and not the company.${still}`;
  if (why === 'gone') return `You sold because a reason had stopped being true.${still}`;
  if (why === 'need') return `You sold because you needed the money. That is about you, not the company.${still}`;
  if (planned) return `You sold for something you had written down beforehand. You decided that on a calm day, and that holds up whatever the price does next.${still}`;
  if (why === 'up') return `You sold because it had risen. A higher price by itself says nothing about whether your reasons still held.${still}`;
  if (why === 'limit') return `You sold because it fell more than you could accept, which you hadn’t written down when you bought.${still}`;
  return still.trim() || null;
}

/** One lesson, for the gap that matters most. */
function lessonFor(basis: Basis, n: BuyNote | null, big: boolean, stood: Stood | null, sale?: Sale): Lesson | null {
  if (sale?.why === 'worried') return { id: 'mistakes', ask: 'On selling because a price fell:' };
  if (basis === 'tip') return { id: 'tips', ask: 'On telling research from a tip:' };
  if (basis === 'rising') return { id: 'mistakes', ask: 'On buying because a price has been rising:' };
  if (big) return { id: 'sizing', ask: 'On spreading your money:' };
  if (basis === 'untrue' || basis === 'part') return { id: 'reading', ask: 'On checking a reason before you buy:' };
  if (basis === 'none' || basis === 'late') return { id: 'selling', ask: 'On what to write down when you buy:' };
  if (!sale && count(stood, 'changed')) return { id: 'selling', ask: 'On what to do when a reason stops being true:' };
  if (!n?.sellIf.length && !n?.sellWords) return { id: 'selling', ask: 'On deciding beforehand when you’d sell:' };
  if (sale?.why === 'up' && !sale.planned) return { id: 'selling', ask: 'On selling because a price has risen:' };
  return null;
}

/** The sales to look back on. Not those of an ETF: nobody is asked why they bought one, and the rest of this is about one company. */
export const toLookBackOn = (trades: Trade[]): Trade[] => trades.filter(t => t.side === 'SELL' && !t.etf);

/** Null while it is too soon to look back. A sale is looked back on however soon it came. */
export function lookBack({ note: n, lateDays, spell, startCash, stood, sale }: LookInput): Look | null {
  if (!sale && days(spell.from, spell.to) < LOOK_FROM) return null;
  const basis = basisOf(n, lateDays), out = outcomeOf(spell, !!sale), changed = sale ? 0 : count(stood, 'changed');
  const ends = !!n && (n.sellIf.length > 0 || !!n.sellWords), share = startCash > 0 ? spell.cost / startCash * 100 : 0, big = share > BIG;
  const decision: Point[] = [reasonPoint(basis, n, lateDays)];
  if (n) decision.push(ends && n.sellAt ? { ok: null, text: 'You added what would make you sell later on, so it wasn’t part of the decision to buy.' } : ends ? { ok: true, text: 'You wrote down what would make you sell.' } : { ok: false, text: 'You didn’t write down what would make you sell.' });
  decision.push(big ? { ok: false, text: `You put about ${num(share, 0)}% of your starting money in this one company. A bad surprise at one company hurts more that way.` }
    : { ok: true, text: `You put ${share < 1 ? 'under 1' : `about ${num(share, 0)}`}% of your starting money in it, so being wrong would cost little.` });
  const span = spanOf(spell.from, spell.to);
  const together = changed ? `Since you bought, ${small(changed)} of your reasons ${changed === 1 ? 'has' : 'have'} stopped being true. That matters more than what the price did.` : TOGETHER[basis][out.dir];
  const short = days(spell.from, spell.to) < 350 && out.dir !== 'flat' ? ` And ${span} is a short time: over days and months a price moves more with news and mood than with the business.` : '';
  return { basis, decision, outcome: out.lines, together: together + short, sale: sale ? saleLine(sale) : null, lesson: lessonFor(basis, n, big, stood, sale) };
}

/** What a saved sale says about its reasons, made safe to use. */
export function readStood(x: unknown): Stood | null {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return null;
  const out = Object.fromEntries(Object.entries(x).filter(([, v]) => v === 'holds' || v === 'changed' || v === 'never' || v === 'unknown')) as Stood;
  return Object.keys(out).length ? out : null;
}
