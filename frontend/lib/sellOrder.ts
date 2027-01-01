// The selling order on /sell, rehearsed: the mirror image of lib/firstOrder.ts, with the same made-up people and the same day, so that
// what is learned on one screen holds on the other. Here buyers are who you wait for, a limit is the least you'll take, and the day's
// lower limit is where they can all be gone. Pure, tested in lib/sellOrder.test.ts.
import { average, band, BAND, buildBook, count, inr, onTick, PATH, PLACED, shares, sweep, tickSize, toTick, worth, type Book, type Day, type Fill, type Kind } from './firstOrder.ts';

export type Scene = 'busy' | 'quiet' | 'limit';
export interface Ticket { kind: Kind; qty: number; /** The least to take for one share; null on a market order. */ limit: number | null }
export interface Game { scene: Scene; day: Day; stage: 'ticket' | 'placed' | 'closed'; ticket: Ticket | null }

export const SCENES: { id: Scene; label: string; about: string }[] = [
  { id: 'busy', label: 'A busy share', about: 'Many people buying and selling' },
  { id: 'quiet', label: 'A share that’s hard to sell', about: 'Few buyers at each price' },
  { id: 'limit', label: 'At its lower limit for the day', about: `Already down ${BAND * 100}% today` },
];

/** The most a rehearsal takes, in rupees. One share is always allowed. */
export const MAX_AMOUNT = 1_000_000;
export const maxQty = (last: number): number => Math.max(1, Math.floor(MAX_AMOUNT / last));

const r2 = (x: number) => Math.round(x * 100) / 100;

/** The last price on the screen: the real one, or the day's lower limit when the share has hit it. */
export const lastOf = (base: number, scene: Scene): number => (scene === 'limit' ? band(base).low : toTick(base, tickSize(base)));

/** The book when Sell is pressed. At the lower limit there are only sellers, ahead of you in the queue. */
export function screen(base: number, scene: Scene): Book {
  if (scene !== 'limit') return buildBook(base, base, scene);
  const { low } = band(base), t = tickSize(base);
  const asks = buildBook(low, base, 'busy').asks;
  return { bids: [], asks: [{ price: low, qty: (asks[0]?.qty ?? 1) * 40 }, ...asks.filter(a => a.price > low + t / 2)] };
}

export function limitProblem(base: number, limit: number | null): string | null {
  if (limit === null || !(limit > 0)) return 'Type the least you’d take for one share.';
  const tick = tickSize(base), { low, high } = band(base);
  if (limit > high || limit < low) return `The exchange would refuse this. Today’s prices must be between ${inr(low)} and ${inr(high)}.`;
  return onTick(limit, tick) ? null : `This share’s price moves in steps of ${tick < 1 ? `${Math.round(tick * 100)} paise` : `₹${tick}`}. Try ${inr(toTick(limit, tick))}.`;
}
export function problem(base: number, t: Ticket, most: number): string | null {
  if (!Number.isInteger(t.qty) || t.qty < 1) return 'Type a whole number of shares, 1 or more.';
  if (t.qty > most) return `Keep it to ${shares(most)} or fewer here.`;
  return t.kind === 'limit' ? limitProblem(base, t.limit) : null;
}

/** Takes the buyers from the highest price down until the order is done, its limit stops it, or nobody is left. */
function sellInto(bids: Book['bids'], qty: number, limit: number | null) {
  return sweep(limit === null ? bids : bids.filter(b => b.price >= limit), qty);
}

export interface Outcome { last: number; first: Fill[]; sold: Fill[]; left: number; /** The highest any buyer offered while the order was open; null when nobody was buying. */ highest: number | null; close: number }

/** One order from Sell to the close. A waiting order fills at its limit, when buyers come up to it. */
export function play(base: number, scene: Scene, day: Day, t: Ticket): Outcome {
  const tick = tickSize(base), sign = day === 'up' ? 1 : -1, last = lastOf(base, scene);
  if (scene === 'limit') return { last, first: [], sold: [], left: t.qty, highest: null, close: last };
  const bidsAt = (move: number) => buildBook(base * (1 + sign * move), base, scene).bids;
  const limit = t.kind === 'limit' ? t.limit : null;
  const now = bidsAt(0), start = sellInto(now, t.qty, limit), first = start.fills.map(f => ({ ...f, at: PLACED }));
  const sold = [...first];
  let { left } = start, highest = now[0]?.price ?? 0;
  for (const p of PATH) {
    if (left <= 0) break;
    const bids = bidsAt(p.move);
    if (bids[0]) highest = Math.max(highest, bids[0].price);
    const give = Math.min(left, count(bids.filter(b => limit === null || b.price >= limit)));
    if (!give) continue;
    sold.push({ at: p.at, price: limit ?? bids[0].price, qty: give });
    left -= give;
  }
  return { last, first, sold, left, highest: highest || null, close: toTick(base * (1 + sign * PATH[PATH.length - 1].move), tick) };
}

export type Status = 'open' | 'part' | 'filled' | 'cancelled';
export const statusOf = (sold: number, left: number, closed: boolean): Status => (left <= 0 ? 'filled' : sold > 0 ? 'part' : closed ? 'cancelled' : 'open');
/** What the sale brought next to the last price on the screen: less when positive. */
export const given = (o: Outcome): number => r2(count(o.sold) * o.last - worth(o.sold));

export interface Way { id: 'market' | 'bid' | 'last' | 'above' | 'yours'; label: string; yours: boolean; outcome: Outcome }
export function ways(base: number, scene: Scene, day: Day, t: Ticket): Way[] {
  const last = lastOf(base, scene), bid = screen(base, scene).bids[0]?.price, tick = tickSize(base);
  const list: [Way['id'], string, number | null][] = [['market', 'Market', null]];
  if (bid !== undefined) list.push(['bid', `Limit at the highest buyer’s price, ${inr(bid)}`, bid]);
  list.push(['last', `Limit at the last price, ${inr(last)}`, last]);
  const above = toTick(last * 1.01, tick, 'ceil');
  if (above <= band(base).high && above > last) list.push(['above', `Limit 1% above it, ${inr(above)}`, above]);
  if (t.limit !== null && !list.some(x => x[2] === t.limit)) list.push(['yours', `Limit at ${inr(t.limit)}`, t.limit]);
  return list.map(([id, label, limit]) => ({ id, label, yours: limit === t.limit, outcome: play(base, scene, day, { ...t, kind: limit === null ? 'market' : 'limit', limit }) }));
}

export interface Verdict { title: string; text: string[] }
const less = (x: number) => (x > 0 ? `${inr(x)} less than` : x < 0 ? `${inr(-x)} more than` : 'the same as');

export function verdict(scene: Scene, t: Ticket, o: Outcome): Verdict {
  const n = count(o.sold), lost = given(o);
  if (scene === 'limit') return { title: 'Nothing was sold, because nobody was buying', text: [
    `The share had already fallen ${BAND * 100}%, the most it may in a day here. Nobody may offer less, and at this price there are only sellers, so your order joined the queue behind them. A market order waits just the same.`,
    'At the close it was cancelled. The next day the share can open lower still, or recover, and a share can stay like this for days. Some shares are allowed only 2%, 5% or 10% a day, so they get here sooner.',
  ] };
  if (!n) {
    const apart = r2(((t.limit ?? 0) - o.close) * t.qty);
    return { title: 'Your order waited, and sold nothing', text: [
      `You would take ${inr(t.limit ?? 0)} at least. ${o.highest === null ? '' : `The highest any buyer offered was ${inr(o.highest)}. `}So it stayed open until the close and was then cancelled. That costs nothing, and you still own the shares.`,
      apart > 0 ? `The share ended the day at ${inr(o.close)}, so ${shares(t.qty)} were worth ${inr(apart)} less than at your limit. A limit can bring a little more, or no sale at all. That matters if you need the money by a day.` : `The share ended the day at ${inr(o.close)}.`,
    ] };
  }
  const text: string[] = [], avg = r2(average(o.sold)!);
  if (t.limit === null) {
    if (o.first.length > 1) text.push(`The first buyer wanted only ${shares(o.first[0].qty)}. To sell the rest, your order went on to lower offers, down to ${inr(o.first[o.first.length - 1].price)}. That averages ${inr(avg)} a share.`);
    else text.push(`The last price is what somebody paid before you. To sell now you take what a buyer offers, ${inr(o.sold[0].price)}.${scene === 'busy' ? ' In a busy share the two are close, so a market order gives up little.' : ''}`);
    if (o.left > 0) text.push(`Then the buyers ran out: ${o.left.toLocaleString('en-IN')} of your shares weren’t sold by the close, and you still own them.`);
    if (scene === 'quiet') text.push('With few buyers, the more you sell at once the lower the price goes. People often use a limit in such a share, and sell it in parts over several days.');
    return { title: lost > 0 ? `You got ${inr(lost)} less than at the last price` : lost < 0 ? `You got ${inr(-lost)} more than at the last price` : 'You got the last price', text };
  }
  if (o.left > 0) return { title: `You sold ${n.toLocaleString('en-IN')} of the ${shares(t.qty)}`, text: [
    `Buyers at ${inr(t.limit)} or more wanted only ${shares(n)} while your order was open. The other ${o.left.toLocaleString('en-IN')} ${o.left === 1 ? 'was' : 'were'} cancelled at the close, and you still own ${o.left === 1 ? 'it' : 'them'}.`,
    'Selling the rest another day means the fixed charge for taking shares out of your demat account is paid again.',
  ] };
  const waited = o.sold.length > o.first.length;
  return { title: waited ? 'Your order waited, then sold at your price' : 'You sold at your limit or better', text: [
    waited ? `Nobody was offering ${o.first.length ? 'enough ' : ''}at ${inr(t.limit)} when you pressed Sell. By ${o.sold[o.sold.length - 1].at} buyers had come up to it.` : `Buyers were offering ${inr(o.first[0].price)}, no less than your ${inr(t.limit)}, so it filled at once.`,
    `In all it brought ${less(lost)} at the last price on the screen. A limit doesn’t promise a sale, but it does promise the least you’ll take.`,
  ] };
}

/** The day as a broker's order history would list it. */
export function timeline(t: Ticket, o: Outcome, closed: boolean): { at: string; text: string }[] {
  const rows = [{ at: PLACED, text: `You offered ${shares(t.qty)}, ${t.limit === null ? 'at the market price' : `at ${inr(t.limit)} or more`}.` }];
  const fills = closed ? o.sold : o.first;
  for (const at of [...new Set(fills.map(f => f.at))]) {
    const some = fills.filter(f => f.at === at);
    // A large order in a quiet share goes to many buyers at once: one line says it.
    if (some.length > 3) rows.push({ at, text: `Sold ${count(some).toLocaleString('en-IN')} to buyers at ${some.length} prices, from ${inr(some[0].price)} down to ${inr(some[some.length - 1].price)}.` });
    else for (const f of some) rows.push({ at, text: `Sold ${f.qty.toLocaleString('en-IN')} at ${inr(f.price)}.` });
  }
  if (!closed) return rows;
  if (o.left > 0) rows.push({ at: 'The close', text: `${o.sold.length ? `The other ${o.left.toLocaleString('en-IN')}` : 'The order'} ${o.sold.length && o.left > 1 ? 'were' : 'was'} cancelled.` });
  rows.push({ at: '3:30 pm', text: `The share ended the day at ${inr(o.close)}.` });
  return rows;
}

// ── a fund ──────────────────────────────────────────────────────────────────

/** Which day's value a request gets: the same working day's before 3 pm, the next one's after. */
export function navDay(day: string, early: boolean, open: (d: string) => boolean): string {
  const next = (d: string) => new Date(Date.parse(d) + 86_400_000).toISOString().slice(0, 10);
  let d = open(day) && !early ? next(day) : day;
  for (let i = 0; i < 60 && !open(d); i++) d = next(d);
  return d;
}
