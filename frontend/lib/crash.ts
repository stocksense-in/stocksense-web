// "Live through a crash" (/crash): one amount, a real fall in steps (GET /learn/crashes), and a choice at
// each. A game is only its choices; everything else is worked out from them, so a reload loses nothing.
// Charges, tax, dividends and interest on cash are left out, and the page says so.
// Pure, tested in lib/crash.test.ts.
import type { CrashEpisode, CrashStep } from './api';

export type Choice = { do: 'hold' } | { do: 'sell'; part: number } | { do: 'add'; amount: number };
export interface Game { episode: string; amount: number; choices: Choice[] }
export interface Saved { v: 1; now: Game | null; played: Record<string, Game> }

export const MIN_AMOUNT = 1000, MAX_AMOUNT = 1e9, USUAL_AMOUNT = 100_000;
/** "The first big fall": this far below the highest step so far. */
export const BIG_FALL = 0.1;

// ── What each fall is called before and after its ending is known ──

export interface About { title: string; holds: string }
const ABOUT: Record<string, About> = {
  a: { title: 'Fifty large companies', holds: '50 of India’s largest listed companies' },
  b: { title: 'Fifty large companies, up close', holds: '50 of India’s largest listed companies' },
  c: { title: '250 smaller companies', holds: '250 of India’s smaller listed companies' },
  d: { title: 'Banks the government owns', holds: 'India’s listed government-owned banks' },
};
export const about = (id: string): About => ABOUT[id] ?? { title: 'A group of shares', holds: 'a group of listed companies' };

// ── The account ──

export interface Position { units: number; cash: number; /** Everything put in from outside, the start included. */ paidIn: number }
/** Money that moved at a step: rupees out of shares or into them. */
export interface Move { at: number; do: 'sell' | 'add'; amount: number; all: boolean; /** The part that was new money, not cash from a sale. */ fresh: number }
export interface Point { at: number; close: number; shares: number; cash: number; value: number; paidIn: number }
export interface Play { at: number; done: boolean; points: Point[]; moves: Move[]; position: Position; now: Point; /** New money that can still be put in. */ room: number }

const CENT = 0.005;

/** Steps at which there is something to decide: every one but the first, when the money goes in, and the last. */
export const decisions = (ep: CrashEpisode): number => Math.max(0, ep.steps.length - 2);

const point = (at: number, close: number, p: Position): Point =>
  ({ at, close, shares: p.units * close, cash: p.cash, value: p.units * close + p.cash, paidIn: p.paidIn });

/** One choice at one price. New money is held to what is left of the limit; cash from sales goes in first. */
export function choose(p: Position, c: Choice, close: number, room: number): { position: Position; amount: number; fresh: number } {
  if (c.do === 'sell') {
    const units = p.units * Math.min(1, Math.max(0, c.part));
    const amount = units * close;
    return { position: { ...p, units: c.part >= 1 ? 0 : p.units - units, cash: p.cash + amount }, amount, fresh: 0 };
  }
  if (c.do === 'add') {
    const amount = Math.min(Math.max(0, c.amount), p.cash + room);
    const fresh = Math.max(0, amount - p.cash);
    return { position: { units: p.units + amount / close, cash: p.cash - (amount - fresh), paidIn: p.paidIn + fresh }, amount, fresh };
  }
  return { position: p, amount: 0, fresh: 0 };
}

/** The game so far: the money goes in at the first step, and each choice moves on one. */
export function play(ep: CrashEpisode, game: Pick<Game, 'amount' | 'choices'>): Play {
  const { amount } = game;
  let position: Position = { units: amount / ep.steps[0].close, cash: 0, paidIn: amount };
  const choices = game.choices.slice(0, decisions(ep));
  const points = [point(0, ep.steps[0].close, position)];
  const moves: Move[] = [];
  choices.forEach((c, i) => {
    const at = i + 1, close = ep.steps[at].close;
    points.push(point(at, close, position));  // as seen before choosing; buying and selling at the close doesn't change it
    const had = position.units;
    const r = choose(position, c, close, 2 * amount - position.paidIn);
    position = r.position;
    if (c.do !== 'hold' && r.amount > CENT) moves.push({ at, do: c.do, amount: r.amount, all: c.do === 'sell' && had > 0 && position.units === 0, fresh: r.fresh });
  });
  const at = Math.min(choices.length + 1, ep.steps.length - 1);
  const now = point(at, ep.steps[at].close, position);
  points.push(now);
  return { at, done: choices.length >= decisions(ep), points, moves, position, now, room: Math.max(0, 2 * amount - position.paidIn) };
}

/** The same game with nothing more changed, to its end. */
export const holdToEnd = (ep: CrashEpisode, game: Game): Game =>
  ({ ...game, choices: [...game.choices, ...Array.from({ length: Math.max(0, decisions(ep) - game.choices.length) }, (): Choice => ({ do: 'hold' }))] });

export interface Option { label: string; amount: number; choice: Choice }

export function sellOptions(now: Point): Option[] {
  return [{ label: 'A quarter', part: 0.25 }, { label: 'Half', part: 0.5 }, { label: 'All of it', part: 1 }]
    .map(o => ({ label: o.label, amount: now.shares * o.part, choice: { do: 'sell', part: o.part } }));
}

/** Round shares of the starting amount, then everything in cash, or everything that may still go in. */
export function addOptions(now: Point, room: number, start: number): Option[] {
  const most = now.cash + room;
  const out: Option[] = [];
  const offer = (label: string, amount: number) => {
    if (amount >= 1 && amount <= most + CENT && !out.some(o => Math.abs(o.amount - amount) < 1)) out.push({ label, amount, choice: { do: 'add', amount } });
  };
  if (now.cash >= 1) offer('All your cash', now.cash);
  offer('A tenth more', start * 0.1);
  offer('A quarter more', start * 0.25);
  offer('Half as much again', start * 0.5);
  if (!out.length) offer('All that’s left', most);
  return out;
}

// ── Next to other ways ──

/** What a way of investing made over the same dates. `at` is the step it sold at, when it did. */
export interface Way { value: number; gain: number; at?: number | null }

export function hold(ep: CrashEpisode, amount: number): Way {
  const value = (amount * ep.steps[ep.steps.length - 1].close) / ep.steps[0].close;
  return { value, gain: value - amount };
}

/** The first step 10% or more below the highest step before it, while there is still something to decide. */
export function firstBigFall(ep: CrashEpisode): number | null {
  let high = ep.steps[0].close;
  for (let i = 1; i <= decisions(ep); i++) {
    if (ep.steps[i].close <= high * (1 - BIG_FALL)) return i;
    high = Math.max(high, ep.steps[i].close);
  }
  return null;
}

/** Sold everything at the first big fall and stayed out. */
export function sellAtFirstFall(ep: CrashEpisode, amount: number): Way {
  const at = firstBigFall(ep);
  if (at === null) return { ...hold(ep, amount), at };
  const value = (amount * ep.steps[at].close) / ep.steps[0].close;
  return { value, gain: value - amount, at };
}

/** The same money in equal monthly parts; what hasn't gone in yet waits in cash. */
export function sip(ep: CrashEpisode, amount: number): Way & { parts: number } {
  const parts = ep.monthly.length, end = ep.steps[ep.steps.length - 1].close;
  const value = parts ? ep.monthly.reduce((sum, [, close]) => sum + ((amount / parts) * end) / close, 0) : amount;
  return { value, gain: value - amount, parts };
}

/** What one move made or cost by the end, next to not making it. They add up to the whole difference from holding. */
export const effect = (ep: CrashEpisode, m: Move): number =>
  (m.do === 'add' ? 1 : -1) * m.amount * (ep.steps[ep.steps.length - 1].close / ep.steps[m.at].close - 1);

export interface Result { you: Way; held: Way; sold: Way; sip: Way & { parts: number }; effects: { move: Move; effect: number }[]; /** You less holding. */ ahead: number; /** The least the account showed at a step. */ lowest: Point; paidIn: number }

export function result(ep: CrashEpisode, game: Game): Result {
  const p = play(ep, game), held = hold(ep, game.amount);
  const you = { value: p.now.value, gain: p.now.value - p.now.paidIn };
  return {
    you, held, sold: sellAtFirstFall(ep, game.amount), sip: sip(ep, game.amount),
    effects: p.moves.map(move => ({ move, effect: effect(ep, move) })), ahead: you.gain - held.gain,
    lowest: p.points.reduce((a, b) => (b.value - b.paidIn < a.value - a.paidIn ? b : a)), paidIn: p.now.paidIn,
  };
}

// ── In words ──

export const rupees = (v: number): string => `₹${Math.abs(Math.round(v)).toLocaleString('en-IN')}`;
/** "₹1,200 up", "₹1,200 down" or "level". */
export const upDown = (v: number): string => (Math.round(v) === 0 ? 'level' : `${rupees(v)} ${v > 0 ? 'up' : 'down'}`);
const pct = (v: number) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(v * 100).toFixed(1)}%`;
const fell = (v: number) => `${Math.abs(v * 100).toFixed(1)}%`;
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2020-03-23" → "23 March 2020". */
export function fullDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
/** "2020-03-23" → "Mar 2020". */
export const shortDate = (iso: string): string => `${MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3)} ${iso.slice(0, 4)}`;

/** Whole months as "10 months" or "3 years 11 months". */
export function monthsText(n: number): string {
  if (n < 12) return many(n, 'month');
  return many(Math.floor(n / 12), 'year') + (n % 12 ? ` ${many(n % 12, 'month')}` : '');
}
/** Whole months between two dates. */
export function monthsBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  return (y2 - y1) * 12 + m2 - m1 - (d2 < d1 ? 1 : 0);
}

const every = (ep: CrashEpisode): [n: number, unit: string] => {
  const m = /^(\d+) (week|month)/.exec(ep.every);
  return m ? [Number(m[1]), m[2]] : [1, 'step'];
};
/** How long the money has been in at a step, without a date: "10 weeks", "2 years 4 months". */
export function elapsed(ep: CrashEpisode, at: number): string {
  const [n, unit] = every(ep);
  return unit === 'month' ? monthsText(n * at) : many(n * at, unit);
}

/** What could have been known on the day, from the index alone. No dates and nothing about later. */
export function feel(ep: CrashEpisode, at: number): string[] {
  const s: CrashStep = ep.steps[at];
  const out: string[] = [];
  if (s.days) out.push(`${s.down_days} of ${many(s.days, 'trading day')} ended lower than the day before.`);
  if (s.worst_day != null && s.best_day != null && s.worst_day < 0) {
    out.push(`The worst day was ${pct(s.worst_day)}${s.worst_day_record ? `, worse than any in the ${s.worst_day_record} years of records before it` : ''}. ${s.best_day > 0 ? `The best was ${pct(s.best_day)}.` : 'No day rose.'}`);
  }
  if (at > 0 && s.low_days == null) out.push('In our records, prices had never been this low.');
  else if (s.low_days != null && s.low_days >= 180) out.push(`Prices were last this low ${monthsText(Math.floor(s.low_days / 30.44))} ago.`);
  if (s.vix != null && s.vix_usual != null) out.push(`India VIX, which rises when traders expect big swings, closed at ${Math.round(s.vix)}. Its usual level until then: ${Math.round(s.vix_usual)}.`);
  return out;
}

const moveText = (m: Move) => (m.do === 'sell' ? `sold ${m.all ? 'everything' : 'some'}, ${rupees(m.amount)}` : `put in ${rupees(m.amount)}`);

/** One sentence for a screen reader after each choice. */
export function announce(ep: CrashEpisode, p: Play): string {
  const last = p.moves[p.moves.length - 1];
  const did = last && last.at === p.at - 1 ? `You ${moveText(last)}. ` : '';
  return `${did}${elapsed(ep, p.at)} in. Your money is worth ${rupees(p.now.value)}, ${upDown(p.now.value - p.now.paidIn)}. ${feel(ep, p.at)[0] ?? ''}`.trim();
}

/** "10 weeks in, you sold everything, ₹62,000". */
export const moveLine = (ep: CrashEpisode, m: Move): string => `${elapsed(ep, m.at)} in, you ${moveText(m)}`;

/** What it was, once the ending is known. Every sentence comes from the index's own closes. */
export function story(ep: CrashEpisode): string[] {
  const f = ep.fall;
  const gap = f.back_date ? monthsText(monthsBetween(f.high_date, f.back_date)) : '';
  const change = ep.steps[ep.steps.length - 1].close / ep.steps[0].close - 1;
  const fall = `From its high on ${fullDate(f.high_date)} it fell ${fell(f.pct)}, to its lowest close before your last day, on ${fullDate(f.low_date)}.`;
  const last = `On your last day, ${fullDate(ep.end)}, it stood ${fell(change)} ${change < 0 ? 'below' : 'above'} where you started.`;
  const back = f.back_date ? `It first closed above that high again on ${fullDate(f.back_date)}, ${gap} after it.` : 'It hasn’t closed above that high since.';
  if (f.back_date && f.back_date <= ep.end) return [fall, back, last];
  return [fall, last, ...(ep.path.some(([d, c]) => d > ep.end && c < f.low) ? ['After that it went lower still.'] : []), back];
}

export interface Lesson { title: string; text: string[]; next: 'plan' | 'mistakes' }

/** Close enough to holding that the choices didn't matter: half a percent of the starting amount. */
const SAME = 0.005;

/** One honest thing to take away, which depends on what was done and how it turned out. */
export function takeaway(ep: CrashEpisode, game: Game, r: Result = result(ep, game)): Lesson {
  const sells = r.effects.filter(e => e.move.do === 'sell'), adds = r.effects.filter(e => e.move.do === 'add');
  const span = elapsed(ep, ep.steps.length - 1);
  const low = `At its lowest step your account showed ${upDown(r.lowest.value - r.lowest.paidIn)}.`;

  if (!sells.length && !adds.length) {
    return r.held.gain >= 0
      ? { title: 'Holding worked, because prices came back', next: 'plan',
          text: [`${low} You left it alone and ended ${upDown(r.you.gain)}.`,
            `That took ${span}, and nobody could promise it on the way. Holding is easiest with money you won’t need for years.`] }
      : { title: 'You held on, and it still lost money', next: 'plan',
          text: [`After ${span} you were ${upDown(r.you.gain)}.${r.sold.gain > r.held.gain ? ` Selling at the first big fall would have left you ${upDown(r.sold.gain)}.` : ''}`,
            'Patience only pays when what you hold recovers, and one corner of the market may not. Spreading money across many kinds of company, and outside shares, is what protects you from that.'] };
  }

  if (!sells.length) {
    const first = adds[0].move, after = ep.steps.slice(first.at + 1).reduce((a, s) => Math.min(a, s.close), Infinity) / ep.steps[first.at].close - 1;
    const wait = after < -0.02 ? `After you first put more in, prices still fell another ${fell(after)}.` : 'Prices didn’t fall much further after you first put more in. You couldn’t have known that.';
    return r.ahead >= 0
      ? { title: 'Putting more in paid off here', next: 'plan',
          text: [`The extra money made ${rupees(r.ahead)} by the end. ${wait}`, 'Buying in a fall works only if prices recover and you can leave the money there. Never use money you’ll need soon, and never borrow it.'] }
      : { title: 'Putting more in made the loss bigger', next: 'plan',
          text: [`The extra money lost ${rupees(r.ahead)} by the end. ${wait}`, 'A lower price isn’t the same as a cheap one. Deciding beforehand how much may go into one kind of share limits what it can cost you.'] };
  }

  const total = (es: typeof r.effects) => es.reduce((n, e) => n + e.effect, 0);
  const back = adds.filter(e => e.move.at > sells[0].move.at);
  if (Math.abs(r.ahead) < SAME * game.amount) {
    return { title: 'All that trading changed almost nothing', next: 'mistakes',
      text: [`You ended within ${rupees(SAME * game.amount)} of someone who did nothing.`, 'Real sales also pay charges, and tax on any profit. Those are left out here, so in life you would probably have ended behind.'] };
  }
  if (r.ahead > 0) {
    return { title: 'Selling turned out fine this time', next: 'plan',
      text: [`You finished ${rupees(r.ahead)} better off than by holding. ${total(sells) > 0 ? 'On the whole you sold above where prices ended.' : 'Your sales cost you, but what you put in made up for it.'}`,
        'On the day, nobody could tell this fall from one that recovers. Judge a sale by the reason you had for it, not by how it ended.'] };
  }
  if (total(sells) >= 0) {
    return { title: `Your trades cost you ${rupees(r.ahead)}`, next: 'plan',
      text: ['Selling helped a little. The money you put in lost more than that, because prices ended lower than where you bought.', 'A lower price isn’t the same as a cheap one. Deciding beforehand how much may go into one kind of share limits what it can cost you.'] };
  }
  const avg = (es: typeof r.effects) => { const m = es.reduce((n, e) => n + e.move.amount, 0); return m / es.reduce((n, e) => n + e.move.amount / ep.steps[e.move.at].close, 0); };
  const dearer = back.length > 0 && avg(back) > avg(sells);
  return { title: `Selling cost you ${rupees(r.ahead)}`, next: 'mistakes',
    text: [
      !back.length ? 'You sold, stayed in cash, and prices ended higher than where you sold.'
        : dearer ? 'You sold, then bought at higher prices than you had sold at.' : 'You bought back lower than you sold, but not with enough to make up for what stayed out.',
      'Selling needs two right decisions: when to get out, and when to get back in. The second is made when things still look bad.',
    ] };
}

// ── What this browser keeps ──

export const emptySaved = (): Saved => ({ v: 1, now: null, played: {} });

const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

function choice(v: unknown): Choice | null {
  const c = v as { do?: unknown; part?: unknown; amount?: unknown } | null;
  if (c?.do === 'hold') return { do: 'hold' };
  if (c?.do === 'sell' && num(c.part, 0, 1)) return { do: 'sell', part: c.part };
  if (c?.do === 'add' && num(c.amount, 0, 2 * MAX_AMOUNT)) return { do: 'add', amount: c.amount };
  return null;
}

function game(v: unknown): Game | null {
  const g = v as Partial<Game> | null;
  if (typeof g?.episode !== 'string' || !num(g.amount, MIN_AMOUNT, MAX_AMOUNT) || !Array.isArray(g.choices) || g.choices.length > 200) return null;
  const choices = g.choices.map(choice);
  return choices.every(c => c !== null) ? { episode: g.episode, amount: g.amount, choices } : null;
}

/** Reads what was saved; anything damaged is dropped rather than guessed. */
export function parseSaved(raw: string | null): Saved {
  try {
    const s = JSON.parse(raw ?? 'null') as { now?: unknown; played?: unknown } | null;
    if (!s || typeof s !== 'object') return emptySaved();
    const played = Object.entries((s.played ?? {}) as Record<string, unknown>).map(([id, g]) => [id, game(g)] as const).filter((e): e is [string, Game] => e[1] !== null && e[1].episode === e[0]);
    return { v: 1, now: game(s.now), played: Object.fromEntries(played) };
  } catch {
    return emptySaved();
  }
}

export const start = (s: Saved, episode: string, amount: number): Saved => ({ ...s, now: { episode, amount, choices: [] } });

/** Adds a choice to the game being played, and keeps the game with its ending when that was the last. */
export function record(s: Saved, ep: CrashEpisode, c: Choice): Saved {
  if (!s.now || s.now.episode !== ep.id || s.now.choices.length >= decisions(ep)) return s;
  return finish(s, ep, { ...s.now, choices: [...s.now.choices, c] });
}
export function finish(s: Saved, ep: CrashEpisode, now: Game): Saved {
  return { ...s, now, played: now.choices.length >= decisions(ep) ? { ...s.played, [ep.id]: now } : s.played };
}
