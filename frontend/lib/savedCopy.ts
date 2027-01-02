// A copy of what this browser keeps, as a file the person holds: making one, reading one back, and putting it in place. All of it
// happens in the browser. The file may be damaged or made to do harm, so nothing of it is saved as it came: each part is read by the
// same rules as the pages use, built up again from what those rules know, and refused when something in it had to be changed.
// Pure, tested in lib/savedCopy.test.ts. The optional password is lib/copyLock.ts.
import { isLocked, type Locked } from './copyLock.ts';
import { AFTER_OUTLINE, parseProgress, START_OUTLINE, type Progress } from './courseOutline.ts';
import { parseLang } from './courseLang.ts';
import { parseSaved as parseCrash, type Saved as Crash } from './crash.ts';
import { parseSaved as parseOrder, type Saved as Order } from './firstOrder.ts';
import { parseSaved as parseSip, type Saved as Sip } from './firstSip.ts';
import { MAX_GOALS, parse as parseGoals, type Goal, type GoalsState } from './goals.ts';
import { MAX_HOLDINGS, parse as parseHoldings, type Holding, type HoldingsState } from './holdings.ts';
import { readStood } from './lookBack.ts';
import { readNote, SELL_IF } from './notes.ts';
import { parseOwner } from './owner.ts';
import { parse as parsePaper, tradeCount, type Portfolio } from './paperBook.ts';
import { parse as parseProfile } from './profileBook.ts';
import { parseRecall, type Recall } from './recall.ts';
import { MAX_SCREENS, parseScreens, type SavedScreen } from './screens.ts';
import { parseSaved as parseSale, type Saved as Sale } from './sell.ts';
import { parseSaved as parseSpot, type Saved as Spot } from './spot.ts';
import { EVERY_SLAB } from './rules.ts';
import { parseSaved as parseChanges } from './whatChanged.ts';

/** Raise it when a page from before the change would misread the file. Files of every earlier number must go on being read. */
export const FORMAT = 1;
/** Browsers keep about 5 MB for a site, and a password makes the file a third larger. */
export const MAX_BYTES = 10 * 1024 * 1024;
const APP = 'StockSense';
const ABOUT = 'A copy of what you saved on StockSense. To use it, open StockSense, not this file, and choose “Bring a copy in”. It’s on the front page and in Settings. Please don’t change this file: it may not open again.';

/** Kept in the browser, and left out of the copy. */
export const NOT_COPIED: Record<string, string> = {
  'stocksense.check': 'written and removed at once',
  'stocksense.install': 'about this device’s home screen',
  'stocksense.tips': 'only decides whether this device’s home screen is offered',
  'stocksense.ui': 'a copy can only be made in the new look, so the choice says nothing',
  'stocksense.copy': 'about copies made from this browser',
};

// ── each thing that is kept ─────────────────────────────────────────────────

type Json = unknown;
/** `read` gives the value built up from what its page knows, or null. `loose`: an exercise or a habit, where a detail that no longer
 *  fits is no reason to refuse the file. `join` adds the file's to what is here; without it, what is here stays. */
interface Part { read: (v: Json) => Json; loose?: true; join?: (here: never, file: never) => Json }

const text = (v: Json): string => JSON.stringify(v) ?? '';
const drop = <T extends object, K extends keyof T>(o: T, k: K): Omit<T, K> => { const out = { ...o }; delete out[k]; return out; };
const isObject = (v: Json): v is Record<string, Json> => typeof v === 'object' && v !== null && !Array.isArray(v);
const SYMBOL = /^[A-Z0-9&_-]{1,20}$/;
const MAX_WATCHED = 50; // as in lib/watchlist.ts

type Test = (v: Json) => boolean;
const num = (lo: number, hi: number): Test => v => typeof v === 'number' && v >= lo && v <= hi;
const money = num(0, 1e13), anyMoney = num(-1e13, 1e13), id: Test = v => Number.isInteger(v) && num(0, 1e9)(v), count = num(0, 1e12);
const words: Test = v => typeof v === 'string', symbol: Test = v => typeof v === 'string' && SYMBOL.test(v);
const time: Test = v => typeof v === 'string' && Number.isFinite(Date.parse(v));
const or = (...ts: Test[]): Test => v => ts.some(t => t(v));
const nil: Test = v => v === null, is = (...xs: Json[]): Test => v => xs.includes(v);

/** An object with these fields and no others, or null when one is missing or wrong. A field whose name ends in ? may be missing. */
function only(v: Json, fields: Record<string, Test>): Record<string, Json> | null {
  if (!isObject(v)) return null;
  const out: Record<string, Json> = {};
  for (const [name, test] of Object.entries(fields)) {
    const key = name.replace('?', '');
    if (!Object.hasOwn(v, key)) { if (key === name) return null; continue; }
    if (!test(v[key])) return null;
    out[key] = v[key];
  }
  return out;
}

const ETF_TAG = is('equity', 'listedDebt', 'listed', 'unsure');
const POSITION = { symbol, name: or(words, nil), sector: or(words, nil), qty: count, avgCost: money, buyCharges: money, 'stopPct?': or(num(0, 100), nil), openedAt: time, 'etf?': ETF_TAG };
const TRADE = { id, at: time, symbol, side: is('BUY', 'SELL'), qty: count, price: money, charges: money, 'reason?': is('order', 'stop'), 'pnl?': or(anyMoney, nil), 'priceDay?': time, 'sharesDay?': time, 'etf?': ETF_TAG };
const FUND = { code: id, name: words, category: or(words, nil), units: count, cost: money, buyCharges: money, nav: money, navDate: time, 'openedAt?': time };
const FUND_TRADE = { id, at: time, code: id, name: words, side: is('BUY', 'SELL'), units: count, nav: money, 'navDate?': time, amount: money, charges: money, 'pnl?': or(anyMoney, nil), 'category?': or(words, nil) };
const APPLIED = { symbol, 'name?': or(words, nil), exDate: time, before: count, 'shares?': or(count, nil), added: anyMoney, part: count, 'dividend?': or(money, nil), cash: anyMoney, 'bonus?': or(count, nil) };
const SOLD_FOR: unknown[] = [...SELL_IF.map(s => s.id), 'words', 'worried', 'other'];

/** The practice portfolio's own rules let through whatever else is in it, so here it is built up again, field by field. */
function readPaper(v: Json): Json {
  const p = parsePaper(text(v));
  if (!p) return null;
  const all = (xs: object[], fields: Record<string, Test>) => xs.flatMap(x => only(x, fields) ?? []);
  const noted = (xs: { note?: unknown; stood?: unknown; why?: unknown }[], fields: Record<string, Test>) => xs.flatMap(x => {
    const out = only(x, fields), note = readNote(x.note), stood = readStood(x.stood);
    return out ? { ...out, ...(note && { note }), ...(SOLD_FOR.includes(x.why) && { why: x.why }), ...(stood && { stood }) } : [];
  });
  const base = only(p, { version: is(1), startedAt: time, startCash: money, cash: anyMoney, nextId: id });
  return base && {
    ...base, positions: noted(p.positions, POSITION), trades: noted(p.trades, TRADE),
    ...(p.funds && { funds: all(p.funds, FUND) }), ...(p.fundTrades && { fundTrades: all(p.fundTrades, FUND_TRADE) }), ...(p.applied && { applied: all(p.applied, APPLIED) }),
  };
}

function readHoldings(v: Json): Json {
  const s = parseHoldings(text(v));
  return s && { ...s, holdings: s.holdings.map(h => {
    if (h.kind === 'fund' || !h.note) return h;
    const note = readNote(h.note);
    return note ? { ...h, note } : drop(h, 'note');
  }) };
}

const readList = (v: Json): Json => (Array.isArray(v) ? [...new Set(v.filter(symbol))].slice(0, MAX_WATCHED) : null);
const asked = (read: (raw: string) => Json) => (v: Json) => (isObject(v) ? read(text(v)) : null);
const courseOf = (c: typeof START_OUTLINE) => asked(raw => parseProgress(raw, c));

// What a join does is told to the person in the same words everywhere: it adds what isn't here, and what is in both stays as it is here.

/** A goal apart from its number and from which holdings it claims: joining gives those out again. What isn't in the list was said of another list. */
const without = (g: Goal) => canon({ ...drop(drop(drop(g, 'id'), 'holds'), 'away'), track: g.track && { ...g.track, holds: [] } });
/** The same in any order of its fields. */
const canon = (v: Json): string => JSON.stringify(v, (_, x: Json) => (isObject(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

/** The file's goals that aren't here, each with the number it gets here. */
function goalsToAdd(here: GoalsState, file: GoalsState): { goals: Goal[]; from: Map<number, number> } {
  const mine = new Map(here.goals.map(g => [without(g), g.id])), from = new Map<number, number>(), goals: Goal[] = [];
  let next = here.nextId;
  for (const g of file.goals) {
    const same = mine.get(without(g));
    if (same !== undefined) from.set(g.id, same);
    else if (here.goals.length + goals.length < MAX_GOALS) { goals.push({ ...drop(g, 'away'), id: next }); from.set(g.id, next++); }
  }
  return { goals, from };
}

const asksAgain = (here: GoalsState, added: number): boolean => added > 0 && !!here.loose;
function joinGoals(here: GoalsState, file: GoalsState): Json {
  const { goals } = goalsToAdd(here, file);
  // What someone said is in no goal was said of the goals they had then. With more of them it may be in one, so "Your money" asks again.
  const loose = asksAgain(here, goals.length) ? undefined : here.loose ?? (here.goals.length ? undefined : file.loose);
  return parseGoals(text({ ...here, goals: [...here.goals, ...goals], monthlyBudget: here.monthlyBudget ?? file.monthlyBudget, loose })); // read again: a holding belongs to one goal
}

const sameThing = (a: Holding, b: Holding) => (a.kind === 'fund' ? b.kind === 'fund' && a.code === b.code && a.plan === b.plan : b.kind === a.kind && a.symbol === b.symbol);
function joinHoldings(here: HoldingsState, file: HoldingsState): Json {
  let next = here.nextId;
  const more = file.holdings.filter(h => !here.holdings.some(x => sameThing(x, h))).slice(0, MAX_HOLDINGS - here.holdings.length).map(h => ({ ...h, id: next++ }));
  if (!more.length) return here;
  // "This is everything I own" was said of a shorter list.
  return { ...drop(here, 'complete'), holdings: [...here.holdings, ...more], nextId: next };
}

const joinCourse = (c: typeof START_OUTLINE) => (here: Progress, file: Progress): Json => {
  const best = { ...file.best };
  for (const [k, n] of Object.entries(here.best)) best[k] = Math.max(n, best[k] ?? 0);
  return parseProgress(text({ version: 1, done: [...here.done, ...file.done], best, last: here.last ?? file.last }), c);
};
const later = <T extends { on: string }>(a: T | null, b: T | null): T | null => (!a || (b && b.on > a.on) ? b : a);
function joinRecall(here: Recall, file: Recall): Json {
  const lessons = { ...file.lessons };
  for (const [k, m] of Object.entries(here.lessons)) lessons[k] = later(m, lessons[k] ?? null)!;
  return { version: 1, lessons, round: later(here.round, file.round), later: later(here.later, file.later) };
}
const joinList = (here: string[], file: string[]): Json => [...new Set([...here, ...file])].slice(0, MAX_WATCHED);
const joinScreens = (here: SavedScreen[], file: SavedScreen[]): Json => parseScreens(text([...here, ...file])).slice(0, MAX_SCREENS); // the first of a name stays
const joinCrash = (here: Crash, file: Crash): Json => ({ v: 1, now: here.now ?? file.now, played: { ...file.played, ...here.played } });
const joinSpot = (here: Spot, file: Spot): Json => ({ v: 1, now: here.now ?? file.now, read: { ...file.read, ...here.read } });
const joinOrder = (here: Order, file: Order): Json =>
  parseOrder(text({ ...here, now: here.now ?? file.now, tries: Math.max(here.tries, file.tries), checks: [...here.checks, ...file.checks], why: here.why || file.why, sell: here.sell || file.sell }));
const joinSip = (here: Sip, file: Sip): Json => parseSip(text({ ...here, now: here.now ?? file.now, been: here.been || file.been, checks: [...here.checks, ...file.checks] }));

const pickOne = <T>(read: (raw: string) => T | null, ok: readonly Json[]) => (v: Json) => (ok.includes(v) ? read(v as string) : null);

export const PARTS: Record<string, Part> = {
  'stocksense.goals': { read: asked(parseGoals), join: joinGoals },
  'stocksense.holdings': { read: readHoldings, join: joinHoldings },
  'stocksense.paper': { read: readPaper },
  'stocksense.course': { read: courseOf(START_OUTLINE), loose: true, join: joinCourse(START_OUTLINE) },
  'stocksense.course.after': { read: courseOf(AFTER_OUTLINE), loose: true, join: joinCourse(AFTER_OUTLINE) },
  'stocksense.recall': { read: asked(parseRecall), loose: true, join: joinRecall },
  'stocksense.profile': { read: asked(parseProfile) },
  'stocksense.watchlist': { read: readList, join: joinList },
  'stocksense.screens': { read: v => (Array.isArray(v) ? parseScreens(text(v)) : null), loose: true, join: joinScreens },
  'stocksense.crash': { read: asked(parseCrash), loose: true, join: joinCrash },
  'stocksense.spot': { read: asked(parseSpot), loose: true, join: joinSpot },
  'stocksense.firstOrder': { read: asked(parseOrder), loose: true, join: joinOrder },
  'stocksense.firstSip': { read: asked(parseSip), loose: true, join: joinSip },
  // One sale at a time, so the one here stays. Its holding is looked up by number and by company or fund, so a new number only loses the link.
  'stocksense.sell': { read: asked(parseSale), loose: true },
  'stocksense.owner': { read: asked(parseOwner), loose: true },
  // A day in the future is for the page to judge by its own clock, which may be behind the one the copy was made by.
  'stocksense.changes': { read: asked(raw => parseChanges(raw, new Date(8.64e15 - 1e9))), loose: true },
  'stocksense.tax.slab': { read: v => (typeof v === 'number' && EVERY_SLAB.includes(v) ? v : null) },
  'stocksense.theme': { read: pickOne(x => x, ['light', 'dark', 'system']) },
  'stocksense.course.lang': { read: pickOne(parseLang, ['en', 'hi']) },
};
const KEYS = Object.keys(PARTS);
/** Kept as the bare word or number, as their pages always have. */
const BARE = new Set(['stocksense.tax.slab', 'stocksense.theme', 'stocksense.course.lang']);

/** What is in a browser or a file: the value of each thing kept, already read. */
export type Values = Record<string, Json>;

// ── reading one thing ───────────────────────────────────────────────────────

/** Nothing the site saves comes near these. */
const LONGEST = 500, MOST = 5_000, DEEPEST = 12;
function sane(v: Json, depth = 0): boolean {
  if (depth > DEEPEST) return false;
  if (typeof v === 'string') return v.length <= LONGEST;
  if (typeof v === 'number') return Math.abs(v) <= 1e15;
  if (Array.isArray(v)) return v.length <= MOST && v.every(x => sane(x, depth + 1));
  return !isObject(v) || (Object.keys(v).length <= MOST && Object.entries(v).every(([k, x]) => k.length <= LONGEST && sane(x, depth + 1)));
}

const nothing = (v: Json) => v === null || v === undefined || v === false || v === '' || (Array.isArray(v) && !v.length) || (isObject(v) && !Object.keys(v).length);
/** Fields that may be missing, and that their reader leaves out when they are damaged. Any other field that is left out is one this page doesn't know. */
const MAY_MISS = new Set(['split', 'track', 'looked', 'shares', 'toldBad', 'loose', 'from', 'bought', 'note', 'plan', 'cashFrom', 'complete', 'assumed', 'words', 'sellWords', 'sellAt', 'why', 'stood',
  ...[POSITION, TRADE, FUND, FUND_TRADE, APPLIED].flatMap(f => Object.keys(f).filter(k => k.endsWith('?')).map(k => k.slice(0, -1)))]);
type Kept = 'all' | 'most' | 'changed';
const worse = (a: Kept, b: Kept): Kept => (a === 'changed' || b === 'changed' ? 'changed' : a === 'most' || b === 'most' ? 'most' : 'all');
/** Whether reading it kept everything. `most`: a field or a word this page doesn't know was left out. `changed`: a figure or an entry came out otherwise than it went in. */
function compare(raw: Json, read: Json): Kept {
  if (Array.isArray(raw)) {
    if (!Array.isArray(read)) return 'changed';
    if (raw.every(x => typeof x === 'string')) return raw.every(x => read.includes(x)) ? 'all' : 'most';
    return raw.length !== read.length ? 'changed' : raw.reduce<Kept>((k, x, i) => worse(k, compare(x, read[i])), 'all');
  }
  if (isObject(raw)) {
    if (!isObject(read)) return 'changed';
    return Object.keys(raw).reduce<Kept>((k, key) => worse(k, Object.hasOwn(read, key) ? compare(raw[key], read[key]) : nothing(raw[key]) ? 'all' : MAY_MISS.has(key) ? 'changed' : 'most'), 'all');
  }
  return raw === read ? 'all' : 'changed';
}

function readPart(key: string, raw: Json): { value: Json; kept: Kept } {
  const part = PARTS[key];
  try {
    const value = part.read(raw);
    if (value === null || !sane(value)) return { value: null, kept: 'changed' };
    const kept = key === 'stocksense.watchlist' && (value as Json[]).length !== (raw as Json[]).length ? 'changed' : compare(raw, value);
    return { value, kept: part.loose && kept === 'changed' ? 'most' : kept };
  } catch { return { value: null, kept: 'changed' }; }
}

const parsed = (key: string, raw: string): Json => {
  if (BARE.has(key) && key !== 'stocksense.tax.slab') return raw;
  try { return JSON.parse(raw); } catch { return undefined; }
};
const written = (key: string, v: Json): string => (BARE.has(key) ? String(v) : text(v));

export type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** Everything kept here. `raw` is exactly as it is stored; `unread` names what not even its own page can read in full. Throws when the browser refuses. */
export interface Here { raw: Record<string, string | null>; values: Values; unread: string[] }
export function readHere(storage: Pick<Shelf, 'getItem'>): Here {
  const here: Here = { raw: {}, values: {}, unread: [] };
  for (const key of KEYS) {
    const raw = here.raw[key] = storage.getItem(key);
    if (raw === null) continue;
    const { value, kept } = readPart(key, parsed(key, raw));
    if (value !== null) here.values[key] = value;
    if (kept === 'changed') here.unread.push(rowOf(key).label);
  }
  here.unread = [...new Set(here.unread)];
  return here;
}

// ── the file ────────────────────────────────────────────────────────────────

/** What lib/copyLock.ts locks, when there is a password. */
export const contents = (values: Values): string => text(values);
export const fileText = (body: { saved: Values } | { locked: Locked }, made: Date): string => text({ about: ABOUT, app: APP, format: FORMAT, made: made.toISOString(), ...body });
/** .txt and not .json: browsers share only some kinds of file from a page, and plain text is one of them. The date is India's. */
export const fileName = (made: Date): string => `stocksense-copy-${new Date(made.getTime() + 19_800_000).toISOString().slice(0, 10)}.txt`;

export interface Copy { made: string; values: Values; /** What holds something this page doesn't know, and would leave out. */ partly: string[] }
export type Opened = { is: 'no'; why: string } | { is: 'locked'; made: string; locked: Locked } | { is: 'copy'; copy: Copy };

const no = (why: string): Opened => ({ is: 'no', why: `${why} Nothing here was changed.` });
const WHY = {
  empty: 'There is nothing in this file.',
  big: 'This file is far too large to be a StockSense copy.',
  other: 'This isn’t a StockSense copy. Its name starts with “stocksense-copy”.',
  broken: 'This StockSense copy is damaged, or only part of it arrived. Save or send it again from the other device.',
  newer: 'This copy was made by a newer version of StockSense. Load this page again, then try once more.',
  part: (what: string) => `A part of this copy is damaged or was changed: ${what}. So none of it can be used. If you can, make a new copy on the other device.`,
};

export function openCopy(bytes: Uint8Array): Opened {
  if (!bytes.length) return no(WHY.empty);
  if (bytes.length > MAX_BYTES) return no(WHY.big);
  let raw: string;
  try { raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return no(WHY.other); }
  let v: Json;
  try { v = JSON.parse(raw); } catch { return no(raw.slice(0, 600).includes(`"app":"${APP}"`) ? WHY.broken : WHY.other); }
  if (!isObject(v) || v.app !== APP || !Number.isInteger(v.format) || (v.format as number) < 1) return no(WHY.other);
  if ((v.format as number) > FORMAT) return no(WHY.newer);
  if (typeof v.made !== 'string' || !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v.made) || !time(v.made)) return no(WHY.broken);
  if (Object.keys(v).some(k => !['about', 'app', 'format', 'made', 'saved', 'locked'].includes(k)) || Object.hasOwn(v, 'saved') === Object.hasOwn(v, 'locked')) return no(WHY.broken);
  if (Object.hasOwn(v, 'locked')) return isLocked(v.locked) ? { is: 'locked', made: v.made, locked: v.locked } : no(WHY.broken);
  return readSaved(v.saved, v.made);
}

/** What a password opened. */
export function openContents(raw: string, made: string): Opened {
  try { return readSaved(JSON.parse(raw), made); } catch { return no(WHY.broken); }
}

function readSaved(saved: Json, made: string): Opened {
  if (!isObject(saved)) return no(WHY.broken);
  const names = Object.keys(saved), copy: Copy = { made, values: {}, partly: [] };
  if (names.some(k => !/^stocksense\.[\w.]{1,40}$/.test(k) || k in NOT_COPIED)) return no(WHY.broken);
  if (names.some(k => !Object.hasOwn(PARTS, k))) return no(WHY.newer);
  for (const key of names) {
    const { value, kept } = readPart(key, saved[key]), { label } = rowOf(key);
    if (kept === 'changed') return no(WHY.part(label));
    copy.values[key] = value;
    if (kept === 'most' && !copy.partly.includes(label)) copy.partly.push(label);
  }
  return rowsOf(copy.values).length ? { is: 'copy', copy } : no('This copy has nothing in it.');
}

// ── in words ────────────────────────────────────────────────────────────────

const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : more}`;
const list = (xs: (string | false | 0 | undefined)[]) => { const on = xs.filter((x): x is string => !!x); return on.length ? on.join(', ') : null; };
interface Row { label: string; keys: string[]; says: (v: Values) => string | null; /** Their own work, rather than a setting. */ mine: boolean }

const ROWS: Row[] = [
  { label: 'Goals', mine: true, keys: ['stocksense.goals'], says: v => {
    const g = v['stocksense.goals'] as GoalsState | undefined, n = g?.goals.length ?? 0;
    return list([n && many(n, 'goal'), g?.monthlyBudget != null && 'what you put away a month', !!g?.loose && 'money in no goal']);
  } },
  { label: 'What you own', mine: true, keys: ['stocksense.holdings'], says: v => {
    const h = v['stocksense.holdings'] as HoldingsState | undefined, of = (kind: Holding['kind']) => h?.holdings.filter(x => x.kind === kind).length ?? 0, stocks = of('stock'), etfs = of('etf'), funds = of('fund');
    return list([stocks && many(stocks, 'company', 'companies'), etfs && many(etfs, 'ETF'), funds && many(funds, 'fund'), !!h?.cash && 'cash']);
  } },
  { label: 'A sale you’re thinking through', mine: true, keys: ['stocksense.sell'], says: v => (v['stocksense.sell'] as Sale | undefined)?.what?.name ?? null },
  { label: 'Practice portfolio', mine: true, keys: ['stocksense.paper'], says: v => { const p = v['stocksense.paper'] as Portfolio | undefined; return p ? (tradeCount(p) ? many(tradeCount(p), 'practice trade') : 'begun') : null; } },
  { label: 'Lessons', mine: true, keys: ['stocksense.course', 'stocksense.course.after', 'stocksense.recall'], says: v => {
    const ps = [v['stocksense.course'], v['stocksense.course.after']] as (Progress | undefined)[], n = ps.reduce((s, p) => s + (p?.done.length ?? 0), 0);
    return n ? `${n} finished` : ps.some(p => p && Object.keys(p.best).length) ? 'quiz answers' : null;
  } },
  { label: 'Your profile', mine: true, keys: ['stocksense.profile'], says: v => (v['stocksense.profile'] ? 'filled in' : null) },
  { label: 'Watchlist', mine: true, keys: ['stocksense.watchlist'], says: v => { const n = (v['stocksense.watchlist'] as string[] | undefined)?.length; return n ? many(n, 'company', 'companies') : null; } },
  { label: 'Saved filters', mine: true, keys: ['stocksense.screens'], says: v => { const n = (v['stocksense.screens'] as Json[] | undefined)?.length; return n ? many(n, 'filter') : null; } },
  { label: 'Exercises and checklists', mine: true, keys: ['stocksense.crash', 'stocksense.spot', 'stocksense.firstOrder', 'stocksense.firstSip'], says: v => {
    const crash = v['stocksense.crash'] as Crash | undefined, spot = v['stocksense.spot'] as Spot | undefined, order = v['stocksense.firstOrder'] as Order | undefined, sip = v['stocksense.firstSip'] as Sip | undefined;
    const done = Object.keys(crash?.played ?? {}).length + Object.keys(spot?.read ?? {}).length + (order?.tries ?? 0) + (sip?.been ? 1 : 0), ticks = (order?.checks.length ?? 0) + (sip?.checks.length ?? 0);
    return list([done && `${done} done`, ticks && many(ticks, 'tick'), !!(order?.why || order?.sell) && 'your reasons']) ?? (crash?.now || spot?.now || order?.now || sip?.now ? 'one begun' : null);
  } },
  { label: 'Settings', mine: false, keys: ['stocksense.theme', 'stocksense.course.lang', 'stocksense.tax.slab', 'stocksense.owner', 'stocksense.changes'], says: v =>
    list([!!v['stocksense.theme'] && 'theme', !!v['stocksense.course.lang'] && 'lesson language', 'stocksense.tax.slab' in v && 'tax slab', !!(v['stocksense.owner'] || v['stocksense.changes']) && 'which checks and changes you’ve seen']) },
];
const rowOf = (key: string): Row => ROWS.find(r => r.keys.includes(key))!;

/** What there is, a line for each kind. */
export const rowsOf = (v: Values): { label: string; says: string }[] => ROWS.flatMap(r => { const says = r.says(v); return says ? { label: r.label, says } : []; });
/** Whether someone's own work is here, which bringing a copy in could take away. */
export const hasWork = (v: Values): boolean => ROWS.some(r => r.mine && r.says(v));

// ── bringing it in ──────────────────────────────────────────────────────────

export type How = 'replace' | 'both';
export interface PlanRow { label: string; file: string | null; here: string | null; after: string | null; note?: string }
/** `writes` is only what changes: the text to store under each name, or null to remove it. */
export interface Plan { writes: Record<string, string | null>; rows: PlanRow[] }

const STAYS: Record<string, string> = {
  'stocksense.holdings': 'A share, ETF or fund in both keeps the figures it has here, and so does the cash.',
  'stocksense.goals': 'If you changed a goal on one of the two, it will be here twice. Remove the one you don’t want.',
  'stocksense.paper': 'Two practice portfolios can’t be joined. The one here stays.',
  'stocksense.profile': 'The one here stays.',
  'stocksense.sell': 'The one here stays.',
};

export function planOf(here: Here, copy: Copy, how: How): Plan {
  const file = { ...copy.values }, after: Values = {}, writes: Plan['writes'] = {};
  const mine = here.values['stocksense.goals'] as GoalsState | undefined, theirs = file['stocksense.goals'] as GoalsState | undefined, sip = file['stocksense.firstSip'] as Sip | undefined;
  // Goals get new numbers as they join others, and a rehearsal names its goal by number.
  if (how === 'both' && mine && theirs && sip?.now?.goal) file['stocksense.firstSip'] = { ...sip, now: { ...sip.now, goal: goalsToAdd(mine, theirs).from.get(sip.now.goal) ?? null } };
  for (const key of KEYS) {
    const old = here.values[key], got = file[key], { join } = PARTS[key];
    const next = how === 'both' ? (old === undefined ? got : got === undefined || !join ? old : join(old as never, got as never)) : got ?? (rowOf(key).mine ? undefined : old);
    if (next !== undefined) after[key] = next;
    if (next === undefined) { if (how === 'replace' && here.raw[key] !== null && rowOf(key).mine) writes[key] = null; }
    else if (old === undefined || canon(next) !== canon(old)) writes[key] = written(key, next);
  }
  const rows = ROWS.flatMap(r => {
    const row: PlanRow = { label: r.label, file: r.says(copy.values), here: r.says(here.values), after: r.says(after) };
    if (!row.file && !row.here) return [];
    const differs = r.keys.some(k => k in copy.values && k in here.values && canon(copy.values[k]) !== canon(here.values[k]));
    const left = r.label === 'Goals' && mine && theirs ? theirs.goals.length - goalsToAdd(mine, theirs).from.size : r.label === 'What you own' ? missing(after, copy.values) : 0;
    if (how === 'both' && row.file && row.here && differs) row.note = [STAYS[r.keys[0]] ?? '', r.label === 'Goals' && mine && theirs && asksAgain(mine, goalsToAdd(mine, theirs).goals.length) ? '“Your money” will ask again how much is in no goal.' : '', left ? `${left} from the file won’t fit.` : ''].filter(Boolean).join(' ') || undefined;
    return [row];
  });
  return { writes, rows };
}

function missing(after: Values, file: Values): number {
  const all = (after['stocksense.holdings'] as HoldingsState | undefined)?.holdings ?? [];
  return ((file['stocksense.holdings'] as HoldingsState | undefined)?.holdings ?? []).filter(h => !all.some(x => sameThing(x, h))).length;
}

export type Put = { ok: true; before: Record<string, string | null> } | { ok: false; why: 'full' | 'refused' | 'moved' | 'stuck' };
const isFull = (e: unknown) => e instanceof Error && /quota/i.test(`${e.name} ${e.message}`);

/** All of it or none. `seen` is what was here when the plan was made: when another tab has changed it since, nothing is done. */
export function put(storage: Shelf, writes: Plan['writes'], seen: Record<string, string | null>): Put {
  const names = Object.keys(writes), before: Record<string, string | null> = {};
  const set = (to: Record<string, string | null>) => {
    for (const k of names) if (to[k] === null || to[k] !== storage.getItem(k)) storage.removeItem(k); // room first: a full browser may hold one copy but not two
    for (const k of names) { const v = to[k]; if (v !== null && storage.getItem(k) !== v) storage.setItem(k, v); }
    if (names.some(k => storage.getItem(k) !== to[k])) throw new Error('not kept');
  };
  try {
    for (const k of names) before[k] = storage.getItem(k);
  } catch { return { ok: false, why: 'refused' }; }
  if (KEYS.some(k => k in seen && storage.getItem(k) !== seen[k])) return { ok: false, why: 'moved' };
  try { set(writes); return { ok: true, before }; } catch (e) {
    try { set(before); return { ok: false, why: isFull(e) ? 'full' : 'refused' }; } catch { return { ok: false, why: 'stuck' }; }
  }
}
