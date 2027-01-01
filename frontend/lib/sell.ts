// "Before you sell" (/sell): for someone about to sell a share or fund they own. What each reason makes worth looking at, how much,
// and what reaches the bank after charges, exit load and an estimate of the tax. The tax itself is lib/tax.ts, the charges lib/paperBook.ts,
// both with their sources in docs/course-sources.md. Pure, tested in lib/sell.test.ts. Nothing here ever says to sell or to keep.
import type { Financials, StockOut, Trading } from './api.ts';
import type { Reading } from './notes.ts';
export { fromHash, sellHref } from './sellHref.ts';
import { deductible, longFrom, partsOf, saleTax, take, termOf, yearOf, yearTax, type Gain, type Lot, type Part, type SaleTax, type TaxKind } from './tax.ts';

// ── what is asked ───────────────────────────────────────────────────────────

export type Why = 'need' | 'gone' | 'big' | 'fell' | 'rose' | 'said';
export type Step = 'what' | 'why' | 'much' | 'bank' | 'try' | 'then';
export const STEPS: { id: Step; label: string }[] = [
  { id: 'what', label: 'What' }, { id: 'why', label: 'Why' }, { id: 'much', label: 'How much' },
  { id: 'bank', label: 'What you’d get' }, { id: 'try', label: 'The order' }, { id: 'then', label: 'The money' },
];

export const WHYS: { id: Why; label: string; about: string }[] = [
  { id: 'need', label: 'I need the money by a date', about: 'A fee, a deposit, something planned' },
  { id: 'gone', label: 'The reason I bought it no longer holds', about: 'Something changed at the company' },
  { id: 'big', label: 'Too much of my money is in it', about: 'It has grown, or I kept adding' },
  { id: 'fell', label: 'It has fallen', about: 'Or I’m waiting to get back what I paid' },
  { id: 'rose', label: 'It has risen', about: 'And I don’t want to lose the gain' },
  { id: 'said', label: 'Someone said I should', about: 'A friend, a group, a video, the news' },
];

/** What to look at for each reason. Questions, never an answer. */
export const LOOK: Record<Why, { title: string; lines: string[] }> = {
  need: { title: 'When you need it matters more than what the price does', lines: [
    'The money isn’t in your bank on the day you sell. The last day that still works is below.',
    'If the date is far off, the price can be higher or lower by then, and nobody knows which. Money needed within about three years usually isn’t kept in shares for that reason.',
    'If you own several things, each gives a different tax bill and a different loss of growth. This is one of them.',
  ] },
  gone: { title: 'Compare what you believed with what is filed', lines: [
    'Your reason was about the company, so its figures are the place to check it, not its price.',
    'One weak quarter and a lasting change look alike at first. Look at whether the same thing shows in more than one figure.',
  ] },
  big: { title: 'The question is how much one bad surprise could cost you', lines: [
    'This is about your whole money, not about whether the company is good. Good companies have bad surprises too.',
    'A share of the whole can also come down without a sale, by putting new money elsewhere. The next step shows both.',
  ] },
  fell: { title: 'Was it the company, or everything?', lines: [
    'A share can fall because the whole market did, because its kind of company did, or because of something at this one. The figures below help tell them apart.',
    'The price you paid is known to you and to nobody else: it has no pull on where the price goes. “I’ll wait until I get even” and “I can’t bear to see it” are both about that price.',
    'A question that leaves it out: if you had this money in hand today and didn’t own it, would your reasons still lead you here?',
  ] },
  rose: { title: 'A higher price isn’t news about the company', lines: [
    'See whether the company grew with its price, or only the price did. The figures below are the company’s side of it.',
    'A rise also makes it a bigger part of your money, and part of the gain is tax. The next two steps show how much.',
  ] },
  said: { title: 'What did they tell you that you can check?', lines: [
    'If it was a fact about the company, it should be in the figures and filings below. If it was only about where the price will go, nobody can know that.',
    'Ask what they gain if you act, and whether they know what you own, what you paid and when you need the money.',
    'Anyone who takes money for advice on shares has to be registered with SEBI. Fear and a deadline are how people are hurried.',
  ] },
};

/** A fund isn't a company: what there is to check is different. */
const LOOK_FUND: Partial<typeof LOOK> = {
  gone: { title: 'Compare the fund with the job you chose it for', lines: [
    'A fund has a job among your money: shares for growth, or bonds for steadiness. Look at whether the fund still does that, and whether you still need it done.',
    'One poor year happens to most funds. Compare it with others of its kind over several years.',
  ] },
  fell: { title: 'Was it the fund, or everything?', lines: [
    'A fund of shares falls when shares fall. If others of its kind fell as far, this is what the kind does now and then, not something about this one.',
    'The value you bought at has no pull on where it goes next. “I’ll wait until I get even” and “I can’t bear to see it” are both about that value.',
    'A question that leaves it out: if you had this money in hand today, for the same purpose and date, would you put it here?',
  ] },
  rose: { title: 'A higher value isn’t a sign by itself', lines: [
    'One unit costs more because what the fund owns is worth more. That makes the fund neither “expensive” nor finished.',
    'A rise does make it a bigger part of your money, and part of the gain is tax. The next two steps show how much.',
  ] },
};
export const lookFor = (why: Why, kind: What['kind']) => (kind === 'fund' ? LOOK_FUND[why] : undefined) ?? LOOK[why];

// ── what they own ───────────────────────────────────────────────────────────

/** `price` is for one share or unit, `symbol` and `code` are missing for one typed by hand. */
export interface What {
  kind: 'stock' | 'fund'; name: string; price: number; tax: TaxKind | null;
  symbol?: string; code?: number; plan?: 'regular'; category?: string;
  /** When the price was taken, as the API gave it. */ at?: string | null;
  /** Its id in What I own, when it came from there. */ held?: number;
}

/** One purchase as typed. `day` may be missing only when it is the only one. */
export interface Buy { day: string | null; qty: number; price: number }

const r2 = (x: number) => Math.round(x * 100) / 100;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const above0 = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;
const DAY_MS = 86_400_000;
const plus = (day: string, n: number) => new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);

export const MAX_BUYS = 120; // ten years of a monthly SIP
/** Before this day an older rule can lower the gain (s. 72); it isn't worked out here. */
export const OLD_RULE = '2018-02-01';

/** The first thing wrong with the purchases, and the field it is about: purchase `i`, or -1 when there is none. Null when all is well. */
export function buysProblemAt(buys: Buy[], kind: What['kind'], today: string): { i: number; field: keyof Buy; says: string } | null {
  if (!buys.length) return { i: -1, field: 'qty', says: 'Add at least one purchase.' };
  for (const [i, b] of buys.entries()) {
    if (!above0(b.qty) || (kind === 'stock' && !Number.isInteger(b.qty))) return { i, field: 'qty', says: kind === 'stock' ? 'Type a whole number of shares for each purchase.' : 'Type the units for each purchase.' };
    if (!(b.price >= 0 && Number.isFinite(b.price))) return { i, field: 'price', says: `Type what you paid for one ${kind === 'stock' ? 'share' : 'unit'} each time.` };
    if (b.day !== null && !isDay(b.day)) return { i, field: 'day', says: 'One of the dates isn’t a real day.' };
    if (b.day !== null && b.day > today) return { i, field: 'day', says: 'A purchase can’t be later than today.' };
  }
  const i = buys.length > 1 ? buys.findIndex(b => b.day === null) : -1;
  return i < 0 ? null : { i, field: 'day', says: 'With more than one purchase, each needs its day: the oldest are sold first.' };
}
export const buysProblem = (buys: Buy[], kind: What['kind'], today: string): string | null => buysProblemAt(buys, kind, today)?.says ?? null;

export const owned = (buys: Buy[]): number => r6(buys.reduce((s, b) => s + b.qty, 0));
export const paidFor = (buys: Buy[]): number => r2(buys.reduce((s, b) => s + b.qty * b.price, 0));

/** One purchase a month from a fund's own past values: `amount` each time, at the first value on or after the day. */
export function sipBuys(navs: { date: string; nav: number }[], o: { from: string; to: string; amount: number; stamp: number }): Buy[] {
  const out: Buy[] = [], [y, m, d] = o.from.split('-').map(Number);
  for (let i = 0; i < MAX_BUYS; i++) {
    const last = new Date(Date.UTC(y, m + i, 0)).getUTCDate(), day = new Date(Date.UTC(y, m - 1 + i, Math.min(d, last))).toISOString().slice(0, 10);
    if (day > o.to) break;
    const at = navs.find(n => n.date >= day && n.date <= o.to);
    if (at && at.nav > 0) out.push({ day: at.date, qty: Math.round(o.amount / (1 + o.stamp) / at.nav * 1000) / 1000, price: r6(at.nav) });
  }
  return out;
}

// ── what reaches the bank ───────────────────────────────────────────────────

/** An exit load: `pct` of the value of units sold within `days` of buying them. */
export interface Load { pct: number; days: number }
/** Securities transaction tax on units of a share fund sold back to the fund, as a part of their value. It can't be taken off the gain. */
export const FUND_STT = 0.00001;
/** SEBI lets a fund charge no more than this (docs/course-sources.md, "Choosing a fund"). */
export const MAX_LOAD = 3;

export interface Ask {
  kind: TaxKind; buys: Buy[]; qty: number; price: number; today: string; slab: number;
  /** The year's other gains and losses, as typed. */ earlier: Gain[];
  /** ₹ of charges on selling this much; 0 for a fund. */ charges: (value: number) => number;
  load: Load | null;
}

export interface Bill {
  value: number; charges: number; load: number; loaded: number; // loaded: how many units the load falls on
  got: number;          // what is paid to you: value less charges and load
  parts: Part[]; gain: number;
  sale: SaleTax;
  tax: number;          // what it adds to the year's tax, never below 0
  keep: number;
  exempt: { used: number; before: number; left: number };
  /** ₹ less tax because of the year's other losses. */ offset: number;
  /** ₹ of this sale's losses that nothing this year uses up. */ carry: number;
}

/** The purchases oldest first, as lots. Ones on the same day stay in the order they were typed. The charges paid when buying aren't asked
 *  for, so the gain is a little higher than it need be, and the tax is never made to look smaller than it is. */
export const lotsOf = (buys: Buy[]): Lot[] => buys.map(b => ({ day: b.day as string, qty: b.qty, cost: b.price, fees: 0 })).sort((a, b) => a.day.localeCompare(b.day));

const daysHeld = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** The whole bill for one sale. Null when more is sold than was bought, or a day is missing. */
export function bill(a: Ask): Bill | null {
  if (a.buys.some(b => b.day === null) || !(a.qty > 0)) return null;
  const cut = take(lotsOf(a.buys), a.qty);
  if (cut.short > 1e-6) return null;
  const value = r2(a.qty * a.price), charges = r2(a.charges(value)), cost = deductible(charges, value);
  const feeFor = charges > 0 ? cost : 0;
  let spent = 0, done = 0, load = 0, loaded = 0;
  const parts = cut.taken.flatMap(l => {
    done = r6(done + l.qty);
    const fee = r2(r2(feeFor * done / a.qty) - spent); // rounded as a running total, so the parts add up to the whole
    spent = r2(spent + fee);
    const late = a.load && daysHeld(l.day, a.today) < a.load.days ? r2(l.qty * a.price * a.load.pct / 100) : 0;
    load = r2(load + late);
    if (late) loaded = r6(loaded + l.qty);
    return partsOf([l], a.price, r2(fee + late), a.today, a.kind);
  });
  const got = r2(value - charges - load);
  const sale = saleTax(parts, got, a.earlier, a.slab, a.today);
  const before = yearTax(a.earlier, a.slab), after = yearTax([...a.earlier, ...parts], a.slab);
  const gains = a.earlier.filter(g => g.gain > 0);
  const offset = Math.max(0, r2((yearTax([...gains, ...parts], a.slab).tax - yearTax(gains, a.slab).tax) - sale.tax));
  const left = (y: typeof after) => y.carry.short + y.carry.long;
  return {
    value, charges, load, loaded, got, parts, gain: r2(parts.reduce((s, x) => s + x.gain, 0)), sale, tax: Math.max(0, sale.tax), keep: sale.keep,
    exempt: { before: before.exemptUsed, used: Math.max(0, r2(after.exemptUsed - before.exemptUsed)), left: after.exemptLeft },
    offset, carry: Math.max(0, r2(left(after) - left(before))),
  };
}

/** The bill when nobody knows the day of the only purchase: once as if held long enough, once as if not. */
export function billEitherWay(a: Ask): { short: Bill; long: Bill } | null {
  const at = (day: string) => bill({ ...a, buys: a.buys.map(b => ({ ...b, day: b.day ?? day })) });
  const short = at(plus(a.today, -1)), long = at(OLD_RULE);
  return short && long ? { short, long } : null;
}

/** The least to sell so that this much is left after charges and tax; null when all of it isn't enough. `step`: 1 share, or 0.001 of a unit. */
export function qtyForCash(need: number, most: number, step: number, keep: (qty: number) => number): number | null {
  const n = Math.floor(most / step + 1e-6), at = (i: number) => r6(i * step);
  if (!(need > 0) || n < 1 || keep(at(n)) < need) return null;
  let lo = 1, hi = n;
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (keep(at(mid)) >= need) hi = mid; else lo = mid + 1; }
  return at(lo);
}

export interface TwoYears { now: number; later: number; from: string; saving: number; /** % drop in the price of what waits that costs as much. */ fall: number }

/** What selling some now and the rest from 1 April would change, at the same price and by this year's rules. Each year has its own
 *  tax-free amount. Null when it changes nothing worth a mention. */
export function acrossYears(a: Ask, step: number): TwoYears | null {
  const whole = bill(a);
  if (!whole || whole.tax < 1) return null;
  const from = plus(yearOf(a.today).end, 1), lots = lotsOf(a.buys);
  const free = yearTax(a.earlier, a.slab).exemptLeft;
  const tries = new Set<number>([0]);
  let n = 0, used = 0;
  for (const l of take(lots, a.qty).taken) {
    const each = a.price - l.cost;
    if (a.kind === 'equity' && each > 0 && termOf(l.day, a.today, 'equity') === 'long' && used < free) {
      const fit = Math.min(l.qty, Math.floor((free - used) / each / step) * step);
      tries.add(r6(n + fit));
      used += each * l.qty;
    }
    n = r6(n + l.qty);
    tries.add(n);
  }
  let best: TwoYears | null = null;
  for (const now of tries) {
    if (now >= a.qty - 1e-9) continue;
    const later = r6(a.qty - now), first = now > 0 ? bill({ ...a, qty: now }) : null;
    const gone = take(lots, now).left.map(l => ({ day: l.day, qty: l.qty, price: l.cost }));
    const second = bill({ ...a, buys: gone, qty: later, today: from, earlier: [] });
    if (!second || (now > 0 && !first)) continue;
    const saving = r2(second.keep + (first?.keep ?? 0) - whole.keep); // charges for a second day of selling are in it
    if (saving >= 100 && (!best || saving > best.saving)) best = { now, later, from, saving, fall: saving / (later * a.price) * 100 };
  }
  return best;
}

// ── the day the money comes ─────────────────────────────────────────────────

type Open = (day: string) => boolean;
/** Working days: not a weekend, and not one of the exchange's holidays, which only the page knows. */
export const openDays = (shut: (day: string) => boolean): Open => d => { const w = new Date(d).getUTCDay(); return w !== 0 && w !== 6 && !shut(d); };
const nextOpen = (day: string, open: Open, n = 1): string => { let d = day; for (let k = 0, i = 0; k < n && i < 60; i++) { d = plus(d, 1); if (open(d)) k++; } return d; };

export interface Money { sold: string; /** In the broker's account (shares only). */ broker: string | null; bank: string }

/** Shares: paid out to the broker on the next working day, and on to you within one more unless you leave it there. Funds: the fund has
 *  three working days, five for those that invest abroad. */
export function moneyDays(day: string, kind: What['kind'], open: Open, abroad = false): Money {
  const sold = open(day) ? day : nextOpen(day, open);
  if (kind === 'fund') return { sold, broker: null, bank: nextOpen(sold, open, abroad ? 5 : 3) };
  const broker = nextOpen(sold, open);
  return { sold, broker, bank: nextOpen(broker, open) };
}

/** The last day to sell for the money to be in the bank by `by`; null when even selling today is too late. */
export function lastDay(by: string, today: string, kind: What['kind'], open: Open, abroad = false): string | null {
  for (let d = by, i = 0; d >= today && i < 400; d = plus(d, -1), i++) if (open(d) && moneyDays(d, kind, open, abroad).bank <= by) return d;
  return null;
}

/** Units of a tax-saving fund can't be sold for three years. How many of these can be today, and when the next ones can. */
export function unlocked(buys: Buy[], today: string): { qty: number; next: string | null } {
  const until = (d: string) => new Date(Date.UTC(Number(d.slice(0, 4)) + 3, Number(d.slice(5, 7)) - 1, Number(d.slice(8)))).toISOString().slice(0, 10);
  const free = buys.filter(b => b.day !== null && until(b.day) <= today), shut = buys.filter(b => b.day !== null && until(b.day) > today).map(b => until(b.day!)).sort();
  return { qty: owned(free), next: shut[0] ?? null };
}

// ── how much of the whole ───────────────────────────────────────────────────

/** From this much in one company, the course says a surprise there hurts the whole. */
export const BIG_SHARE = 0.25;

/** Its part of everything, 0 to 1: now, if the money stays invested in other things, and if it is spent. */
export function partOfAll(value: number, sold: number, total: number): { now: number; moved: number; spent: number } | null {
  if (!(total > 0) || value > total + 0.5 || sold > value + 0.5) return null;
  const left = Math.max(0, value - sold), rest = total - sold;
  return { now: value / total, moved: left / total, spent: rest > 0.5 ? left / rest : 0 };
}

/** The least to sell for it to be at most `part` of the whole, when the money goes into other things; 0 when it already is. */
export function qtyForPart(part: number, value: number, total: number, price: number, step: number): number {
  const over = value - part * total;
  return over <= 0 || !(price > 0) ? 0 : r6(Math.ceil(over / price / step - 1e-9) * step);
}
/** New money put elsewhere that brings it to the same part with no sale. */
export const newMoneyForPart = (part: number, value: number, total: number): number => Math.max(0, Math.ceil(value / part - total));

// ── the company's side ──────────────────────────────────────────────────────

/** NSE's own index for a kind of company, where one fits it closely. Its closes come from the same place as a company's (backend/stocksense/charts.py). */
export const SECTOR_INDEX: Record<string, { symbol: string; name: string }> = {
  it: { symbol: 'NIFTYIT', name: 'NIFTY IT' }, bank: { symbol: 'BANKNIFTY', name: 'NIFTY Bank' },
  nbfc: { symbol: 'NIFTYFINANCIALSERVICES', name: 'NIFTY Financial Services' }, finance: { symbol: 'NIFTYFINANCIALSERVICES', name: 'NIFTY Financial Services' },
  auto: { symbol: 'NIFTYAUTO', name: 'NIFTY Auto' }, pharma: { symbol: 'NIFTYPHARMA', name: 'NIFTY Pharma' }, fmcg: { symbol: 'NIFTYFMCG', name: 'NIFTY FMCG' },
  energy: { symbol: 'NIFTYENERGY', name: 'NIFTY Energy' }, realestate: { symbol: 'NIFTYREALTY', name: 'NIFTY Realty' }, defence: { symbol: 'NIFTYINDIADEFENCE', name: 'NIFTY India Defence' },
};

export interface Close { t: number; close: number }
/** % from the last close on or before `day` to the newest; null when the closes don't reach back that far. */
export function moveSince(points: Close[] | null | undefined, day: string): number | null {
  if (!points?.length) return null;
  const end = Date.parse(`${day}T23:59:59+05:30`) / 1000, before = points.filter(p => p.t <= end), from = before[before.length - 1], to = points[points.length - 1];
  return from && from.close > 0 && to !== from ? (to.close / from.close - 1) * 100 : null;
}

const pct = (v: number) => `${Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;
const went = (v: number) => (Math.abs(v) < 0.5 ? 'hardly moved' : `${v > 0 ? 'rose' : 'fell'} ${pct(v)}`);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthOf = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

export interface Moves { share: number | null; market: number | null; sector: { name: string; pct: number } | null }
/** The price beside the whole market and its own kind of company, over the same days, and what that can and can't say. */
export function movesText(m: Moves, since: string): string[] {
  if (m.share === null) return [];
  const others = [...(m.market === null ? [] : [`NIFTY 50 ${went(m.market)}`]), ...(m.sector ? [`${m.sector.name} ${went(m.sector.pct)}`] : [])];
  const out = [`${since} the price ${went(m.share)}.${others.length ? ` Over the same days ${others.join(' and ')}.` : ''}`];
  const same = (x: number | null | undefined) => x != null && Math.abs(m.share!) >= 3 && Math.sign(x) === Math.sign(m.share!) && Math.abs(x) >= 0.75 * Math.abs(m.share!);
  if (same(m.market)) out.push('The whole market went about as far the same way, so most of this move wasn’t about the company.');
  else if (same(m.sector?.pct)) out.push('Companies of its kind went about as far the same way, more than the market did. Most of this move was about the kind of company.');
  else if (others.length && Math.abs(m.share) >= 3) out.push('The others didn’t go as far the same way, so most of this move was the company’s own. The filings and figures below may say why, or may not.');
  return out;
}

const crore = (v: number) => `₹${Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: Math.abs(v) < 100 ? 1 : 0 })} crore`;
const made = (v: number) => (v < 0 ? `lost ${crore(v)}` : `made ${crore(v)}`);

/** The newest quarter beside the same one a year before. */
export function resultsText(fin: Pick<Financials, 'quarters'> | null | undefined): { text: string; down: boolean } | null {
  const q = [...(fin?.quarters ?? [])].filter(x => x.net_profit != null).sort((a, b) => b.period_end.localeCompare(a.period_end)), now = q[0];
  if (!now) return null;
  const then = q.find(x => x.period_end.slice(0, 7) === `${Number(now.period_end.slice(0, 4)) - 1}${now.period_end.slice(4, 7)}`);
  const sales = (x: typeof now) => (x.revenue != null ? ` on ${crore(x.revenue)} of sales` : '');
  const text = `In the three months to ${monthOf(now.period_end)} it ${made(now.net_profit!)}${sales(now)}.`;
  return then ? { text: `${text} A year before, it ${made(then.net_profit!)}${sales(then)}.`, down: now.net_profit! < then.net_profit! } : { text, down: now.net_profit! < 0 };
}

/** How hard it is to get out: what changes hands on a usual day, and the part of it this sale would be. */
export function tradedText(t: Pick<Trading, 'typical' | 'sessions' | 'days_traded'> | null | undefined, value: number): { text: string; quiet: boolean } | null {
  if (!t || !(t.typical >= 0) || !t.sessions) return null;
  const often = t.days_traded < t.sessions ? ` It traded on ${t.days_traded} of the last ${t.sessions} days.` : '';
  const day = t.typical >= 1e7 ? crore(t.typical / 1e7) : t.typical >= 1e5 ? `₹${(t.typical / 1e5).toLocaleString('en-IN', { maximumFractionDigits: 1 })} lakh` : `₹${Math.round(t.typical).toLocaleString('en-IN')}`;
  const part = t.typical > 0 ? value / t.typical * 100 : 100;
  return { text: `About ${day} of it changes hands on a usual day.${often} ${part < 0.1 ? 'Yours is a tiny part of that.' : `Yours would be about ${part > 100 ? 'more than all' : pct(part)} of that.`}`.replace('about more', 'more'), quiet: part >= 5 || t.typical < 5e6 || t.days_traded < t.sessions };
}

export interface Fact { id: 'results' | 'debt' | 'owners' | 'growth'; title: string; text: string; /** Worth a look, fine as far as it goes, or can't say. */ state: 'look' | 'ok' | 'none' }
/** The same facts whatever the reason; only their order follows it. */
export function companyFacts(r: Reading | null | undefined, fin: Pick<Financials, 'quarters'> | null | undefined): Fact[] {
  const results = resultsText(fin), of = (id: 'debt' | 'owners' | 'growth', title: string): Fact[] => {
    const a = r?.answers[id];
    return a ? [{ id, title, text: a.text, state: a.stand === 'yes' ? 'ok' : a.stand === 'no' ? 'look' : 'none' }] : [];
  };
  return [...(results ? [{ id: 'results' as const, title: 'Latest results', text: results.text, state: results.down ? 'look' as const : 'ok' as const }] : []),
    ...of('growth', 'Sales over three years'), ...of('debt', 'Debt'), ...of('owners', 'Promoters and pledges')];
}

/** The price in what the API gives for a share; null when there is none to start from. */
export const priceOf = (s: Pick<StockOut, 'price'> | null | undefined): number | null => (above0(s?.price) ? s!.price : null);

// ── kept in this browser ────────────────────────────────────────────────────

export interface Saved {
  v: 1; step: Step; what: What | null; buys: Buy[]; why: Why | null;
  by: string | null;       // the day the money is needed
  need: number | null;     // ₹ needed in hand
  qty: number | null;      // null: all of it
  total: number | null;    // ₹ of all their money, when typed
  others: { short: number; long: number }; // this year's other gains on shares and share funds
  load: Load | 'none' | null;              // null: they don't know
  days: number;            // practice days played, so that rising and falling ones take turns
}
export const emptySaved = (): Saved => ({ v: 1, step: 'what', what: null, buys: [], why: null, by: null, need: null, qty: null, total: null, others: { short: 0, long: 0 }, load: null, days: 0 });

const MAX = 1e11;
const oneOf = <T extends string>(v: unknown, all: readonly T[]): v is T => all.includes(v as T);
const num = (v: unknown, lo: number, hi = MAX): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const text = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');

function whatOf(v: unknown): What | null {
  const w = v as What | null;
  if (!w || typeof w !== 'object' || !oneOf(w.kind, ['stock', 'fund'] as const) || !text(w.name, 1) || !num(w.price, 0.0001)) return null;
  return {
    kind: w.kind, name: text(w.name, 120), price: w.price, tax: w.kind === 'stock' ? 'equity' : oneOf(w.tax, ['equity', 'debt', 'other'] as const) ? w.tax : null,
    ...(typeof w.symbol === 'string' && /^[A-Z0-9&_-]{1,20}$/.test(w.symbol) && { symbol: w.symbol }), ...(Number.isInteger(w.code) && w.code! > 0 && { code: w.code }),
    ...(w.plan === 'regular' && { plan: w.plan }), ...(typeof w.category === 'string' && { category: text(w.category, 80) }), ...(typeof w.at === 'string' && { at: text(w.at, 40) }),
    ...(Number.isInteger(w.held) && { held: w.held }),
  };
}

/** What was saved, keeping every part that still makes sense. */
export function parseSaved(raw: string | null): Saved {
  try {
    const s = JSON.parse(raw ?? 'null') as Partial<Saved> | null;
    if (!s || typeof s !== 'object') return emptySaved();
    const what = whatOf(s.what);
    const buys = Array.isArray(s.buys) ? s.buys.slice(0, MAX_BUYS).flatMap(b => (b && num(b.qty, 1e-6) && num(b.price, 0) && (b.day === null || (typeof b.day === 'string' && isDay(b.day))) ? [{ day: b.day, qty: b.qty, price: b.price }] : [])) : [];
    const ready = what !== null && buys.length > 0;
    const load = s.load && typeof s.load === 'object' ? s.load : null;
    return {
      v: 1, what, buys, step: ready && oneOf(s.step, STEPS.map(x => x.id)) ? s.step : 'what', why: oneOf(s.why, WHYS.map(w => w.id)) ? s.why : null,
      by: typeof s.by === 'string' && isDay(s.by) ? s.by : null, need: num(s.need, 1) ? s.need : null,
      qty: num(s.qty, 1e-6) && s.qty < owned(buys) ? s.qty : null, total: num(s.total, 1) ? s.total : null,
      others: { short: num(s.others?.short, -MAX) ? s.others.short : 0, long: num(s.others?.long, -MAX) ? s.others.long : 0 },
      load: s.load === 'none' ? 'none' : load && num(load.pct, 0, MAX_LOAD) && num(load.days, 1, 3650) ? { pct: load.pct, days: load.days } : null,
      days: num(s.days, 0, 1e6) ? Math.floor(s.days) : 0,
    };
  } catch {
    return emptySaved();
  }
}

/** The year's other gains as lib/tax.ts takes them. */
export const earlierOf = (o: Saved['others']): Gain[] => [
  ...(o.short ? [{ kind: 'equity' as const, term: 'short' as const, gain: o.short }] : []), ...(o.long ? [{ kind: 'equity' as const, term: 'long' as const, gain: o.long }] : []),
];

/** When each purchase still held counts as long-term, for the table of purchases. */
export const longFromOf = (b: Buy, kind: TaxKind): string | null => (b.day ? longFrom(b.day, kind) : null);

// ── what can change ─────────────────────────────────────────────────────────

/** The day a Budget that may change these rules is presented, and the day the tax year they were checked for ends. */
export const NEXT_BUDGET = '2027-02-01', RULES_TO = '2027-03-31';
export function rulesNote(today: string): string {
  if (today > RULES_TO) return 'We checked these rules for the tax year that ended on 31 March 2027. A Budget may have changed them since, so check before you rely on the figure.';
  if (today < NEXT_BUDGET) return 'These are the rules for a sale up to 31 March 2027. The government has said it is reviewing tax on gains, and that the Budget on 1 February 2027 will tell. Nothing for later had been decided when we checked.';
  return 'These are the rules for a sale up to 31 March 2027. The Budget of February 2027 may have changed what comes after.';
}

/** A fund beside the average one of its kind and a NIFTY 50 index fund, since a day. Weekly values, so up to a week off. */
export function fundMoves(f: { weekly: { date: string; nav: number }[]; average?: { name: string; values: (number | null)[] } | null; nifty?: { values: (number | null)[] } | null }, day: string): { fund: number; average: number | null; nifty: number | null } | null {
  let i = -1;
  f.weekly.forEach((w, k) => { if (w.date <= day) i = k; });
  const last = f.weekly.length - 1;
  if (i < 0 || i === last || !(f.weekly[i].nav > 0)) return null;
  const of = (v: (number | null)[] | undefined) => { const a = v?.[i], b = v?.[last]; return a != null && b != null && a > 0 ? (b / a - 1) * 100 : null; };
  return { fund: (f.weekly[last].nav / f.weekly[i].nav - 1) * 100, average: of(f.average?.values), nifty: of(f.nifty?.values) };
}
export function fundMovesText(m: { fund: number; average: number | null; nifty: number | null } | null, since: string): string[] {
  if (!m) return [];
  const out = [`${since} the value of one unit ${went(m.fund)}.`];
  if (m.average !== null) out.push(`The average fund of its kind ${went(m.average)} over the same weeks. ${Math.abs(m.fund - m.average) < 2 ? 'So this is mostly what funds of this kind did.' : `So this one did ${pct(m.fund - m.average).replace('%', '')} points ${m.fund > m.average ? 'better' : 'worse'} than its kind.`}`);
  else if (m.nifty !== null) out.push(`A fund that copies the NIFTY 50 ${went(m.nifty)} over the same weeks.`);
  return out;
}

/** What a goal it was for would have, if the money is spent: now and after, out of what it will cost. */
export function goalLine(g: { name: string; has: number; cost: number }, sold: number, money: (v: number) => string): string {
  const pctOf = (v: number) => `${Math.round(Math.max(0, v) / g.cost * 100)}%`;
  return `It belongs to your goal, ${g.name}. By your last update that has ${money(g.has)}, or ${pctOf(g.has)} of what it will cost. If you take ${money(sold)} out of it, it has ${money(Math.max(0, g.has - sold))}, or ${pctOf(g.has - sold)}.`;
}

/** Where what is left would go, each rupee in one place: first what they said they need, then what the emergency fund lacks, as in any plan here. */
export function placeMoney(keep: number, need: number | null, fundLacks: number): { need: number; fund: number; rest: number } {
  const a = Math.min(keep, Math.max(0, need ?? 0)), b = Math.min(r2(keep - a), Math.max(0, fundLacks));
  return { need: r2(a), fund: r2(b), rest: r2(keep - a - b) };
}
