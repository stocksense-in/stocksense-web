// "Your first real order" (/first-order): one order on a broker's screen, rehearsed. The last price is the company's
// real one; the other people's orders and the rest of the day are made up by the rules below, the same every time,
// and the page says what they are. Charges come from lib/paper.ts, passed in. Pure, tested in lib/firstOrder.test.ts.
import type { Charges, CHARGES, Side } from './paper';

export type Scene = 'busy' | 'quiet' | 'evening' | 'limit';
export type Product = 'delivery' | 'intraday';
export type Kind = 'market' | 'limit';
export type Day = 'up' | 'down';
export interface Level { price: number; qty: number }
export interface Book { bids: Level[]; asks: Level[] }
export interface Ticket { product: Product; kind: Kind; qty: number; /** The most to pay for one share; null on a market order. */ limit: number | null }
export interface Fill extends Level { at: string }

/* ── The rules ── */

/** How each side of the book is laid out: the gap between prices, as a part of the last price and never under one tick,
 *  and what the shares at the first price are worth. Each price further away has a fifth more. */
export const BOOKS = { busy: { gap: 0.0002, worth: 200_000 }, quiet: { gap: 0.004, worth: 3_000 } };
export const LEVELS = 20;
/** A broker's screen shows this many. */
export const SHOWN = 5;
/** Where the price is after the order, on a day it rises. A day it falls is the mirror image, so neither is favoured. */
export const PATH: { at: string; move: number }[] = [
  { at: '11:30 am', move: 0.002 }, { at: '1:00 pm', move: -0.005 }, { at: '2:30 pm', move: 0.004 }, { at: '3:15 pm', move: 0.01 },
];
/** The opening price after a night, on a day that rises. */
export const GAP = 0.006;
/** The day's price limits here. NSE's fixed ones are 2%, 5%, 10% and 20%. */
export const BAND = 0.2;
export const PLACED = '10:00 am';
export const OPENED = '9:15 am';
export const SOLD_AT = '3:15 pm';
export const MIN_AMOUNT = 500;
export const MAX_AMOUNT = 100_000;
/** For rehearsing without a connection, when no real price can be had. No symbol on NSE has a space. */
export const MADE_UP = { symbol: 'MADE UP', name: 'A made-up company', price: 500 };

/* ── Prices ── */

const r2 = (x: number) => Math.round(x * 100) / 100;

/** The smallest step a price moves in on NSE, by the share's price. */
export function tickSize(price: number): number {
  if (price < 250) return 0.01;
  if (price <= 1_000) return 0.05;
  if (price <= 5_000) return 0.1;
  if (price <= 10_000) return 0.5;
  return price <= 20_000 ? 1 : 5;
}

/** A price moved onto the tick: the nearest one, or the next up or down. */
export function toTick(price: number, tick: number, way: 'round' | 'ceil' | 'floor' = 'round'): number {
  const t = Math.round(tick * 100);
  return (Math[way](r2(price * 100) / t) * t) / 100;
}
export const onTick = (price: number, tick: number): boolean => Math.abs(toTick(price, tick) - price) < 1e-6;

/** The highest and lowest price anyone may offer that day. */
export function band(last: number): { low: number; high: number } {
  const t = tickSize(last);
  return { low: Math.max(t, toTick(last * (1 - BAND), t, 'ceil')), high: Math.max(t, toTick(last * (1 + BAND), t, 'floor')) };
}

/** Buyers below and sellers above a price. `last` sets the tick, the gap and the day's limits, so they hold all day. */
export function buildBook(mid: number, last: number, kind: 'busy' | 'quiet'): Book {
  const t = tickSize(last), { gap, worth } = BOOKS[kind], { low, high } = band(last);
  const step = Math.max(t, toTick(last * gap, t, 'ceil')), at = toTick(mid, t);
  const side = (sign: 1 | -1) => Array.from({ length: LEVELS }, (_, i) => ({
    price: r2(at + sign * step * (i + 1)), qty: Math.max(1, Math.floor((worth * (1 + i * 0.2)) / last)),
  })).filter(l => l.price >= low && l.price <= high);
  return { bids: side(-1), asks: side(1) };
}

/** Takes from the nearest price outwards until the order is done, a limit stops it, or nothing is left. */
export function sweep(levels: Level[], qty: number, limit: number | null = null): { fills: Level[]; left: number } {
  const fills: Level[] = [];
  let left = qty;
  for (const l of levels) {
    if (left <= 0 || (limit !== null && l.price > limit)) break;
    const take = Math.min(left, l.qty);
    fills.push({ price: l.price, qty: take });
    left -= take;
  }
  return { fills, left };
}

export const count = (fills: Level[]): number => fills.reduce((s, f) => s + f.qty, 0);
export const worth = (fills: Level[]): number => r2(fills.reduce((s, f) => s + f.qty * f.price, 0));
export const average = (fills: Level[]): number | null => (fills.length ? worth(fills) / count(fills) : null);

/* ── What the screen shows, and the order played out ── */

/** The last price on the screen: the real one, or the day's upper limit when the share has hit it. */
export const lastOf = (base: number, scene: Scene): number => (scene === 'limit' ? band(base).high : toTick(base, tickSize(base)));

/** The book on the screen when Buy is pressed. At the upper limit there are only buyers. */
export function screen(base: number, scene: Scene): Book {
  if (scene !== 'limit') return buildBook(base, base, scene === 'quiet' ? 'quiet' : 'busy');
  const { high } = band(base), t = tickSize(base);
  const bids = buildBook(high + Math.max(t, toTick(base * BOOKS.busy.gap, t, 'ceil')), base, 'busy').bids;
  return { bids, asks: [] };
}

/** What is wrong with a ticket, in words, or null. */
export function problem(base: number, t: Ticket, max: number): string | null {
  if (!Number.isInteger(t.qty) || t.qty < 1) return 'Type a whole number of shares, 1 or more.';
  if (t.qty > max) return `Keep the rehearsal to ${max.toLocaleString('en-IN')} share${max === 1 ? '' : 's'} or fewer.`;
  return t.kind === 'limit' ? limitProblem(base, t.limit) : null;
}
export function limitProblem(base: number, limit: number | null): string | null {
  if (limit === null || !(limit > 0)) return 'Type the most you’d pay for one share.';
  const tick = tickSize(base), { low, high } = band(base);
  if (limit > high || limit < low) return `The exchange would refuse this. Today’s prices must be between ${inr(low)} and ${inr(high)}.`;
  return onTick(limit, tick) ? null : `This share’s price moves in steps of ${tick < 1 ? `${Math.round(tick * 100)} paise` : `₹${tick}`}. Try ${inr(toTick(limit, tick))}.`;
}

/** The most shares a rehearsal takes: a first order is small, and one share is always allowed. */
export const maxQty = (last: number): number => Math.max(1, Math.floor(MAX_AMOUNT / last));

export interface Outcome {
  last: number;
  /** Bought the moment the order went in (or at the opening price, for one placed in the evening). */
  first: Fill[];
  bought: Fill[];
  left: number;
  /** Intraday only: what the broker sold before the close. */
  sold: Fill[];
  /** The lowest price any seller asked while the order was open; null when nobody was selling. */
  lowest: number | null;
  close: number;
  /** The opening price, for an order placed in the evening. */
  open: number | null;
}

/** One order from Buy to the close. A waiting order fills at its limit, from sellers who come down to it. */
export function play(base: number, scene: Scene, day: Day, t: Ticket): Outcome {
  const tick = tickSize(base), sign = day === 'up' ? 1 : -1, last = lastOf(base, scene);
  const none = { last, first: [], bought: [], left: t.qty, sold: [], open: null };
  if (scene === 'limit') return { ...none, lowest: null, close: last };
  const kind = scene === 'quiet' ? 'quiet' as const : 'busy' as const;
  const bookAt = (move: number) => buildBook(base * (1 + sign * move), base, kind);
  const limit = t.kind === 'limit' ? t.limit : null;
  const open = scene === 'evening' ? toTick(base * (1 + sign * GAP), tick) : null;

  const now = bookAt(0).asks;
  const start = open === null ? sweep(now, t.qty, limit)
    : limit === null || limit >= open ? { fills: [{ price: open, qty: t.qty }], left: 0 } : { fills: [], left: t.qty };
  const first = start.fills.map(f => ({ ...f, at: open === null ? PLACED : OPENED }));
  const bought = [...first];
  let { left } = start;
  let lowest = open ?? now[0].price;
  for (const p of PATH) {
    if (left <= 0 || (t.product === 'intraday' && p.at === SOLD_AT)) break;
    const { asks } = bookAt(p.move);
    lowest = Math.min(lowest, asks[0].price);
    const take = Math.min(left, count(asks.filter(a => limit === null || a.price <= limit)));
    if (!take) continue;
    bought.push({ at: p.at, price: limit ?? asks[0].price, qty: take });
    left -= take;
  }
  const end = PATH[PATH.length - 1].move;
  const sale = t.product === 'intraday' ? sweep(bookAt(end).bids, count(bought)) : { fills: [], left: 0 };
  // A share worth a rupee or so can run out of prices before it runs out of shares: the rest goes at the day's lowest.
  if (sale.left > 0) sale.fills.push({ price: band(base).low, qty: sale.left });
  const sold = sale.fills.map(f => ({ ...f, at: SOLD_AT }));
  return { last, first, bought, left, sold, lowest, close: toTick(base * (1 + sign * end), tick), open };
}

export type Status = 'open' | 'part' | 'filled' | 'cancelled';
export const statusOf = (bought: number, left: number, closed: boolean): Status => (left <= 0 ? 'filled' : bought > 0 ? 'part' : closed ? 'cancelled' : 'open');
export const STATUS: Record<Status, string> = { open: 'Open', part: 'Part filled', filled: 'Filled', cancelled: 'Cancelled' };

/** What the purchase cost next to the last price on the screen: more when positive. */
export const extra = (o: Outcome): number => r2(worth(o.bought) - count(o.bought) * o.last);

/* ── Charges and breaking even ── */

/** Where a sale on the same day differs from delivery: STT only on the sale, and a lower stamp duty. */
export const SAME_DAY = { stt: 0.00025, stamp: 0.00003 };

export function sameDayCharges(side: Side, value: number, rates: typeof CHARGES): Charges {
  const stt = side === 'SELL' ? value * SAME_DAY.stt : 0, stamp = side === 'BUY' ? value * SAME_DAY.stamp : 0;
  const exchange = value * rates.exchange, sebi = value * rates.sebi, gst = (exchange + sebi) * rates.gst;
  return { stt: r2(stt), exchange: r2(exchange), sebi: r2(sebi), stamp: r2(stamp), gst: r2(gst), dp: 0, total: r2(stt + exchange + sebi + stamp + gst) };
}

/** The lowest price at which selling every share together, on another day, returns all that was paid. */
export function breakEven(qty: number, paid: number, sellCharges: (value: number) => number, tick: number): number {
  const back = (price: number) => qty * price - sellCharges(qty * price);
  let price = toTick(paid / qty, tick, 'ceil');
  while (back(price) < paid) price = r2(price + Math.max(tick, toTick((paid - back(price)) / qty, tick, 'floor')));
  return price;
}

/* ── The same order, placed other ways ── */

export interface Way { id: 'market' | 'last' | 'ask' | 'below' | 'yours'; label: string; /** The order as it was really placed. */ yours: boolean; ticket: Ticket; outcome: Outcome }

export function ways(base: number, scene: Scene, day: Day, t: Ticket): Way[] {
  const last = lastOf(base, scene), ask = screen(base, scene).asks[0]?.price, tick = tickSize(base);
  const list: [Way['id'], string, number | null][] = [['market', 'Market', null]];
  if (ask !== undefined && scene !== 'evening') list.push(['ask', `Limit at the lowest seller’s price, ${inr(ask)}`, ask]);
  list.push(['last', `Limit at the last price, ${inr(last)}`, last]);
  const below = toTick(last * 0.99, tick, 'floor');
  if (below >= band(base).low && below < last) list.push(['below', `Limit 1% below it, ${inr(below)}`, below]);
  if (t.limit !== null && !list.some(x => x[2] === t.limit)) list.push(['yours', `Limit at ${inr(t.limit)}`, t.limit]);
  return list.map(([id, label, limit]) => {
    const ticket: Ticket = { ...t, kind: limit === null ? 'market' : 'limit', limit };
    return { id, label, yours: limit === t.limit, ticket, outcome: play(base, scene, day, ticket) };
  });
}

/* ── Words ── */

export const inr = (v: number): string => `₹${v.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(r2(v)) ? 0 : 2, maximumFractionDigits: 2 })}`;
export const shares = (n: number): string => `${n.toLocaleString('en-IN')} share${n === 1 ? '' : 's'}`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export const SCENES: { id: Scene; label: string; about: string }[] = [
  { id: 'busy', label: 'A busy share', about: 'Many people buying and selling' },
  { id: 'quiet', label: 'A quiet share', about: 'Few shares on offer at each price' },
  { id: 'evening', label: 'In the evening', about: 'The market is closed until morning' },
  { id: 'limit', label: 'At its limit for the day', about: `Already up ${BAND * 100}% today` },
];

export interface Verdict { title: string; text: string[] }

/** What happened and why, from the outcome alone. */
export function verdict(scene: Scene, t: Ticket, o: Outcome): Verdict {
  const n = count(o.bought), more = extra(o), avg = average(o.bought), sameDay = t.product === 'intraday';
  if (scene === 'limit') {
    return { title: 'Nothing was bought, because nobody was selling', text: [
      `The share had already risen ${BAND * 100}%, the most it may in a day here. Nobody may offer a higher price, and at this one there are only buyers, so your order joined the queue behind them.`,
      'At the close it was cancelled and your money was free again. A share that can’t be bought today may open much higher or lower tomorrow, so there’s no need to chase it.',
    ] };
  }
  if (!n) {
    const wouldPay = r2((o.close - (t.limit ?? 0)) * t.qty);
    return { title: 'Your order waited, and bought nothing', text: [
      `You would pay ${inr(t.limit ?? 0)} at most. ${o.lowest === null ? '' : `The lowest any seller asked was ${inr(o.lowest)}. `}So the order stayed open until ${sameDay ? SOLD_AT : 'the close'} and was then cancelled. That costs nothing.`,
      wouldPay > 0 ? `The share ended the day at ${inr(o.close)}. Buying ${shares(t.qty)} there would cost ${inr(wouldPay)} more than at your limit. A low limit can save a little, or miss the purchase.`
        : `The share ended the day at ${inr(o.close)}.`,
    ] };
  }
  const text: string[] = [];
  let title: string;
  const against = more > 0 ? `${inr(more)} more than` : more < 0 ? `${inr(-more)} less than` : 'the same as';
  if (t.kind === 'market') {
    title = more > 0 ? `You paid ${inr(more)} more than the last price` : more < 0 ? `You paid ${inr(-more)} less than the last price` : 'You paid the last price';
    if (o.open !== null) text.push(`Orders placed in the evening wait for the morning. The share opened at ${inr(o.open)}, not last evening’s ${inr(o.last)}, and a market order takes whatever that is.`);
    else if (o.first.length > 1) text.push(`The first seller had only ${shares(o.first[0].qty)}. To get the rest, your order moved on to dearer ones: ${list(o.first.map(f => `${f.qty.toLocaleString('en-IN')} at ${inr(f.price)}`))}. That averages ${inr(r2(avg!))} a share.`);
    else text.push(`The last price is what someone paid before you. To buy now you pay what a seller asks, ${inr(o.first[0].price)}. ${scene === 'busy' ? 'In a busy share the two are close, so a market order costs little extra.' : ''}`.trim());
    if (scene === 'quiet') text.push('Few shares on offer means the price moves as you buy, and would move again when you sell. A limit stops it at a price you choose.');
  } else if (o.left > 0) {
    title = `You got ${n.toLocaleString('en-IN')} of the ${shares(t.qty)} you asked for`;
    text.push(`Only ${shares(n)} were offered at ${inr(t.limit!)} or less while your order was open. The other ${o.left.toLocaleString('en-IN')} were cancelled at ${sameDay ? SOLD_AT : 'the close'}.${sameDay ? '' : ' You own what you got, and can order the rest another day.'}`);
    text.push(`In all it cost ${against} at the last price on the screen.`);
  } else {
    const waited = o.bought.some(f => !o.first.includes(f));
    title = waited ? 'Your order waited, then bought at your price' : 'You bought at your limit or better';
    text.push(waited ? `${o.open !== null ? `The share opened at ${inr(o.open)}, above your ${inr(t.limit!)}, so nothing was bought then.` : `Nobody was selling ${o.first.length ? 'enough ' : ''}at ${inr(t.limit!)} when you pressed Buy.`} By ${o.bought[o.bought.length - 1].at} sellers had come down to it.`
      : `${o.open !== null ? `The share opened at ${inr(o.open)}, inside your limit of ${inr(t.limit!)}, so you paid the opening price.` : `Sellers were asking ${inr(o.first[0].price)}${o.first.length > 1 ? ' and up' : ''}, inside your limit of ${inr(t.limit!)}, so it filled at once.`}`);
    text.push(`In all it cost ${against} at the last price on the screen. ${waited && o.close < t.limit! ? `The share then kept falling, to ${inr(o.close)}: a low limit fills when the price is coming down.` : 'A limit doesn’t promise a purchase, but it does promise the most you’ll pay.'}`);
  }
  return { title, text };
}

/** The day as a broker's order history would list it. Until the day is over, only what is known so far. */
export function timeline(scene: Scene, t: Ticket, o: Outcome, closed: boolean): { at: string; text: string }[] {
  const evening = scene === 'evening', sameDay = t.product === 'intraday';
  const rows = [{ at: evening ? 'The evening before' : PLACED, text: `You asked for ${shares(t.qty)}, ${t.limit === null ? 'at the market price' : `at ${inr(t.limit)} or less`}.` }];
  if (evening && closed) rows.push({ at: OPENED, text: `The market opened at ${inr(o.open!)}.` });
  for (const f of closed ? o.bought : evening ? [] : o.first) rows.push({ at: f.at, text: `Bought ${f.qty.toLocaleString('en-IN')} at ${inr(f.price)}.` });
  if (!closed) return rows;
  if (o.left > 0) rows.push({ at: sameDay ? SOLD_AT : 'The close', text: `${o.bought.length ? `The other ${o.left.toLocaleString('en-IN')}` : 'The order'} ${o.bought.length && o.left > 1 ? 'were' : 'was'} cancelled.` });
  for (const f of o.sold) rows.push({ at: f.at, text: `The broker sold ${f.qty.toLocaleString('en-IN')} at ${inr(f.price)}.` });
  if (scene !== 'limit') rows.push({ at: '3:30 pm', text: `The share ended the day at ${inr(o.close)}.` });
  return rows;
}

/** Intraday: what the broker's sale before the close made or lost, after charges on both sides. */
export function sameDayResult(o: Outcome, rates: typeof CHARGES): { buy: Charges; sell: Charges; before: number; result: number } {
  const paid = worth(o.bought), got = worth(o.sold);
  const buy = sameDayCharges('BUY', paid, rates), sell = sameDayCharges('SELL', got, rates);
  return { buy, sell, before: r2(got - paid), result: r2(got - paid - buy.total - sell.total) };
}

/* ── Before you do it for real ── */

export interface Check { id: string; title: string; how: string; link?: { label: string; url: string } }

/** Sources for each are in docs/course-sources.md. */
export const CHECKS: Check[] = [
  { id: 'broker', title: 'My broker is registered with SEBI', how: 'Look up its name on SEBI’s own list, and match the registration number to the one on the broker’s site. Type the address yourself; don’t follow a link someone sent.', link: { label: 'SEBI’s list of registered firms', url: 'https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognised=yes' } },
  { id: 'nominee', title: 'I’ve named a nominee', how: 'The person your shares pass to if you die. You can name up to three. A new single account needs one, unless you sign that you don’t want to.' },
  { id: 'login', title: 'My login asks for two things', how: 'Such as a password and a code, or a fingerprint and a PIN. Brokers have to ask for both each time you log in, so be suspicious of an app that doesn’t.' },
  { id: 'money', title: 'I add money only from my own bank account', how: 'To the broker’s account shown inside its app, never to a person or in cash. SEBI Check tells you whether a UPI ID or bank account belongs to a registered firm.', link: { label: 'SEBI Check', url: 'https://siportal.sebi.gov.in/intermediary/sebi-check' } },
  { id: 'secret', title: 'Nobody else has my password or OTP', how: 'Not a friend, an adviser or someone from “the broker”. Whoever has them can trade in your name.' },
  { id: 'groups', title: 'I’m not acting on a tip or a promise', how: 'Nobody may promise a fixed or guaranteed return on shares. Leave any group that does.' },
  { id: 'small', title: 'My first order is small', how: 'One or a few shares, with money I won’t need for years. The aim is to see each step work.' },
  { id: 'written', title: 'I’ve written down why I’m buying', how: 'And what would make me sell. It’s much harder to think straight once the price is moving.' },
  { id: 'arrived', title: 'After buying: I’ve checked the shares arrived', how: 'The next working day, log in to CDSL or NSDL, whichever holds your account, and see the shares there, not only in the broker’s app. Match the exchange’s message and the contract note to what you ordered.' },
];

/* ── What this browser keeps ── */

export type Stage = 'ticket' | 'placed' | 'closed' | 'after';
export interface Game { symbol: string; name: string; /** The company's last price when the rehearsal began. */ base: number; amount: number; scene: Scene; day: Day; stage: Stage; ticket: Ticket | null }
export interface Saved { v: 1; now: Game | null; /** Rehearsals taken to the end. */ tries: number; checks: string[]; why: string; sell: string }

export const emptySaved = (): Saved => ({ v: 1, now: null, tries: 0, checks: [], why: '', sell: '' });
export const NOTE_MAX = 300;

const oneOf = <T extends string>(v: unknown, all: readonly T[]): v is T => all.includes(v as T);
const above0 = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

function ticketOf(v: unknown): Ticket | null {
  const t = v as Ticket | null;
  if (!t || typeof t !== 'object' || !oneOf(t.product, ['delivery', 'intraday']) || !oneOf(t.kind, ['market', 'limit'])) return null;
  if (!above0(t.qty) || !Number.isInteger(t.qty) || (t.kind === 'limit' && !above0(t.limit))) return null;
  return { product: t.product, kind: t.kind, qty: t.qty, limit: t.kind === 'limit' ? t.limit : null };
}
function gameOf(v: unknown): Game | null {
  const g = v as Game | null;
  if (!g || typeof g !== 'object' || typeof g.symbol !== 'string' || !g.symbol || typeof g.name !== 'string' || !above0(g.base) || !above0(g.amount)) return null;
  if (!oneOf(g.scene, ['busy', 'quiet', 'evening', 'limit']) || !oneOf(g.day, ['up', 'down']) || !oneOf(g.stage, ['ticket', 'placed', 'closed', 'after'])) return null;
  const ticket = ticketOf(g.ticket);
  const ok = ticket !== null && problem(g.base, ticket, maxQty(lastOf(g.base, g.scene))) === null;
  return { symbol: g.symbol, name: g.name, base: g.base, amount: g.amount, scene: g.scene, day: g.day, stage: ok ? g.stage : 'ticket', ticket: ok ? ticket : null };
}

/** What was saved, keeping every part that still makes sense. */
export function parseSaved(raw: string | null): Saved {
  try {
    const s = JSON.parse(raw ?? 'null') as Record<string, unknown> | null;
    if (!s || typeof s !== 'object') return emptySaved();
    const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, NOTE_MAX) : '');
    return {
      v: 1, now: gameOf(s.now), tries: above0(s.tries) ? Math.floor(s.tries) : 0,
      checks: Array.isArray(s.checks) ? CHECKS.map(c => c.id).filter(id => (s.checks as unknown[]).includes(id)) : [], why: text(s.why), sell: text(s.sell),
    };
  } catch {
    return emptySaved();
  }
}

/** Rising and falling days take turns, so nobody learns that one choice always works. */
export const start = (s: Saved, g: Pick<Game, 'symbol' | 'name' | 'base' | 'amount' | 'scene'>): Saved =>
  ({ ...s, now: { ...g, day: s.tries % 2 ? 'down' : 'up', stage: 'ticket', ticket: null } });

/** Moves a rehearsal on; reaching the end counts it. */
export function move(s: Saved, stage: Stage): Saved {
  if (!s.now || s.now.stage === stage) return s;
  return { ...s, now: { ...s.now, stage }, tries: s.tries + (stage === 'after' ? 1 : 0) };
}
