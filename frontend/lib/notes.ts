// "Why I bought it": the reasons someone gives when they buy a company, each tied to a figure, and what has
// happened to those figures since. Pure functions with only type imports, so `npm test` runs them
// (lib/notes.test.ts). Whether a figure is low, high or stretched is decided by the site's own checks
// (lib/checklist.ts), which the page passes in. Everything here describes; nothing says to buy or sell.
import type { Dividends, Financials, Holders, ScoreDetail, StockOut } from './api';
import type { Check } from './checklist';
import type { Growth } from './compare';
import type { Result, Trade } from './paper';

// ── what is stored ──────────────────────────────────────────────────────────

/** Reasons a figure can speak to. */
export type FigureReason = 'debt' | 'growth' | 'roe' | 'price' | 'dividend' | 'owners';
export type ReasonId = FigureReason | 'tip' | 'rising';
export type SellId = 'gone' | 'limit' | 'up' | 'need';
/** What led to a sale: one of the things written down, the person's own words, or something else. */
export type SaleWhy = SellId | 'words' | 'worried' | 'other';
/** How each reason stood on the day of a sale. */
export type Stood = Partial<Record<ReasonId, LineState>>;
/** By the site's checks: it is so, it isn't, or the figure is too odd to say. */
export type Stand = 'yes' | 'no' | 'unsure';

/** A company's figures on one day. A figure that isn't known is null, never 0. */
export interface Facts {
  day: string;                 // the day they were looked up (IST)
  quarter: string | null;      // the newest results then
  ownersAt: string | null;     // the newest shareholding filing then
  basis: string | null;        // consolidated or standalone accounts
  sector: string | null;
  loss: boolean | null;        // losing money in the last year, or over the last four quarters
  price: number | null;
  de: number | null;
  growth: Growth | null;
  roe: number | null;
  pe: number | null; peMedian: number | null;
  dividend: number | null;     // ₹ a share over the past 12 months
  promoter: number | null; pledged: number | null;
  stands: Partial<Record<FigureReason, Stand>>;
}

/** Saved on a practice position or a check-up holding as `note`. */
export interface BuyNote {
  v: 1;
  at: string;                  // ISO moment it was written
  reasons: ReasonId[];
  words?: string;
  sellIf: SellId[];
  sellWords?: string;
  sellAt?: string;             // when the two above were added, if that was after the reasons
  then: Facts | null;          // null when the figures didn't load that day
  looked?: { at: string; quarter: string | null }; // the last time it was read again
}

export const REASONS: { id: ReasonId; label: string; because: string }[] = [
  { id: 'debt', label: 'It owes little', because: 'it owed little' },
  { id: 'growth', label: 'Sales keep growing', because: 'its sales kept growing' },
  { id: 'roe', label: 'It earns well on its money', because: 'it earned well on its money' },
  { id: 'price', label: 'The price is reasonable for its profits', because: 'the price was reasonable for its profits' },
  { id: 'dividend', label: 'It pays dividends', because: 'it paid dividends' },
  { id: 'owners', label: 'Its owners hold a lot and don’t pledge it', because: 'its owners held a lot and didn’t pledge it' },
  { id: 'tip', label: 'Someone told me about it', because: 'someone told you about it' },
  { id: 'rising', label: 'It has been going up', because: 'it had been going up' },
];
export const SELL_IF: { id: SellId; label: string }[] = [
  { id: 'gone', label: 'A reason above stops being true' },
  { id: 'limit', label: 'It falls more than I can accept' },
  { id: 'up', label: 'It rises as much as I hoped' },
  { id: 'need', label: 'I need the money' },
];
export const MAX_WORDS = 280;
export const REVIEW_DAYS = 90;
/** The first time is sooner, while someone still remembers what they were thinking. */
export const FIRST_REVIEW_DAYS = 30;
/** Closed sales with a note before the record says anything. */
export const RECORD_FROM = 3;
/** The lines `reasons()` in lib/profile.ts uses (GOOD and ODD there); a test keeps them equal. */
export const LINES = { roe: 15, cagr: 10, oddRoe: 60, oddCagr: 100 };

const reason = (id: ReasonId) => REASONS.find(r => r.id === id)!;
const num = (v: number, digits = 1) => v.toLocaleString('en-IN', { maximumFractionDigits: digits });
const rupee = (v: number) => `₹${num(v, 2)}`;
const DAY = 86_400_000;
const IST = 5.5 * 3_600_000;
const dayIST = (at: Date | string) => new Date(new Date(at).getTime() + IST).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: Date | string): number => Math.round((Date.parse(dayIST(to)) - Date.parse(dayIST(from))) / DAY);

// ── reading a saved note ────────────────────────────────────────────────────

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x) && !Number.isNaN(Date.parse(x));
const figure = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const words = (x: unknown) => (typeof x === 'string' ? x.trim().slice(0, MAX_WORDS) : '') || undefined;
const known = <T extends string>(xs: unknown, all: readonly { id: T }[]): T[] => (Array.isArray(xs) ? all.filter(a => xs.includes(a.id)).map(a => a.id) : []);
const text = (x: unknown) => (typeof x === 'string' ? x : null);

function readFacts(x: unknown): Facts | null {
  if (!isObject(x) || !isDay(x.day)) return null;
  const g = x.growth, pct = isObject(g) ? figure(g.pct) : null;
  const stands = Object.fromEntries(Object.entries(isObject(x.stands) ? x.stands : {})
    .filter(([id, s]) => REASONS.some(r => r.id === id) && (s === 'yes' || s === 'no' || s === 'unsure')));
  return {
    day: x.day, quarter: isDay(x.quarter) ? x.quarter : null, ownersAt: isDay(x.ownersAt) ? x.ownersAt : null, basis: text(x.basis), sector: text(x.sector),
    loss: typeof x.loss === 'boolean' ? x.loss : null, price: figure(x.price), de: figure(x.de), roe: figure(x.roe), pe: figure(x.pe), peMedian: figure(x.peMedian),
    growth: isObject(g) && pct !== null ? { pct, from: figure(g.from), to: figure(g.to) } : null,
    dividend: figure(x.dividend), promoter: figure(x.promoter), pledged: figure(x.pledged), stands,
  };
}

/** A saved note made safe to show, or null when it isn't one. A damaged note never costs the holding it sits on. */
export function readNote(x: unknown): BuyNote | null {
  if (!isObject(x) || x.v !== 1 || !isDay(x.at)) return null;
  const own = words(x.words), sell = words(x.sellWords), looked = isObject(x.looked) && isDay(x.looked.at) ? { at: x.looked.at, quarter: isDay(x.looked.quarter) ? x.looked.quarter : null } : null;
  const n: BuyNote = { v: 1, at: x.at, reasons: known(x.reasons, REASONS), sellIf: known(x.sellIf, SELL_IF), then: readFacts(x.then),
    ...(own && { words: own }), ...(sell && { sellWords: sell }), ...(isDay(x.sellAt) && { sellAt: x.sellAt }), ...(looked && { looked }) };
  return n.reasons.length || n.words || n.sellIf.length || n.sellWords ? n : null;
}

export interface NoteDraft { reasons: ReasonId[]; words: string; sellIf: SellId[]; sellWords: string }
export const EMPTY_NOTE: NoteDraft = { reasons: [], words: '', sellIf: [], sellWords: '' };

/** The note to save with these figures, or null when nothing was chosen or written. */
export const makeNote = (d: NoteDraft, then: Facts | null, now: Date): BuyNote | null => readNote({ v: 1, at: now.toISOString(), ...d, then });

/** What would make them sell, added to a note that has none. The reasons and the figures beside them stay as they were. */
export const addSellIf = (n: BuyNote, d: Pick<NoteDraft, 'sellIf' | 'sellWords'>, now: Date): BuyNote | null =>
  d.sellIf.length || d.sellWords.trim() ? readNote({ ...n, sellIf: d.sellIf, sellWords: d.sellWords, sellAt: now.toISOString() }) : null;

export const lookedAgain = (n: BuyNote, quarter: string | null, now: Date): BuyNote =>
  ({ ...n, looked: { at: now.toISOString(), quarter: quarter ?? n.looked?.quarter ?? n.then?.quarter ?? null } });

// ── a company's figures today ───────────────────────────────────────────────

/** `text` is the whole sentence, for before buying; `tail` is only the judgement, to follow figures already given. */
export interface Answer { stand: Stand; text: string; tail: string }
export interface Reading { facts: Facts; answers: Partial<Record<FigureReason, Answer>>; /** Ex-dates that changed what one share is. */ resets: string[] }

export interface ReadingInput {
  stock: Pick<StockOut, 'price' | 'pe' | 'roe' | 'de' | 'sector' | 'sector_label' | 'one_off_gain'>;
  score: Pick<ScoreDetail, 'breakdown'>;
  fin: Financials | null; holders: Holders | null; dividends: Dividends | null;
  growth: Growth | null;       // growthOf() in lib/compare.ts
  checks: { debt: Check; price: Check; promoters: Check }; // lib/checklist.ts
  lender: boolean;
}

const answer = (stand: Stand, says: string, judged: string): Answer => ({ stand, text: `${says}, which is ${judged}.`, tail: `That is ${judged}.` });

function losing(fin: Financials | null): boolean | null {
  const year = (fin?.years ?? []).filter(y => y.net_profit != null).sort((a, b) => b.fiscal_year - a.fiscal_year)[0];
  const quarters = (fin?.quarters ?? []).filter(q => q.net_profit != null).sort((a, b) => b.period_end.localeCompare(a.period_end)).slice(0, 4);
  if (quarters.length === 4) return quarters.reduce((s, q) => s + (q.net_profit as number), 0) < 0;
  return year ? (year.net_profit as number) < 0 : null;
}

/** Today's figures and what each says about its reason. A reason without an answer doesn't fit this company, or its figure isn't known. */
export function reading(i: ReadingInput, now: Date): Reading {
  const { stock: s, fin, holders, dividends: d, checks, lender } = i;
  const median = (metric: string) => i.score.breakdown.find(p => p.metric === metric)?.peers?.median ?? null;
  const owners = (holders?.quarters ?? []).filter(q => q.promoter_pct != null).sort((a, b) => b.quarter_end.localeCompare(a.quarter_end))[0];
  const loss = losing(fin);
  const sales = lender ? 'income' : 'sales';
  const answers: Reading['answers'] = {};
  const gain = s.one_off_gain, least = (id: 'roe' | 'pe') => (gain && id in gain.figures ? gain.figures[id].without?.[0] ?? null : undefined);

  // Below zero the losses have eaten the owners' money, and the ratio means nothing.
  const de = !lender && s.de != null && s.de >= 0 ? s.de : null;
  if (de !== null && checks.debt.status !== 'na') {
    const m = median('de'), says = `Its debt is ${num(de, de < 1 ? 2 : 1)} times its equity`;
    answers.debt = de < 0.05 ? { stand: 'yes', text: 'It has almost no debt.', tail: '' }
      : checks.debt.status === 'pass' ? answer('yes', says, de <= 0.5 ? 'low' : 'no more than is usual in its sector')
      : answer('no', says, m !== null && de > m ? 'high for this kind of company' : de > 2 ? 'high for any company that isn’t a lender' : 'more than we’d call little');
  }
  const g = i.growth;
  if (g) {
    const says = `Its ${sales} ${g.pct < 0 ? 'have shrunk' : 'have grown'} ${num(Math.abs(g.pct))}% a year over three years`.replace('income have', 'income has');
    answers.growth = g.pct >= LINES.oddCagr ? { stand: 'unsure', text: `${says}. Growth this fast usually means a merger or a tiny start, so it says little about what comes next.`, tail: 'Growth this fast usually means a merger or a tiny start, so it says little.' }
      : g.pct < 0 ? { stand: 'no', text: `${says}. Weak demand can do that, and so can selling or splitting off a business.`, tail: 'Weak demand can do that, and so can selling or splitting off a business.' }
      : g.pct >= LINES.cagr ? answer('yes', says, 'a good pace') : answer('no', says, `slower than the ${LINES.cagr}% we’d call growing well`);
  }
  if (s.roe != null && s.roe > 0 && loss !== true) {
    const m = median('roe'), says = `It makes ${rupee(Math.round(s.roe))} a year on each ₹100 of its owners’ money`;
    // Lenders are compared with lenders only (lib/metricContent.ts).
    const line = lender && m !== null && m > 0 ? Math.min(LINES.roe, m) : LINES.roe;
    const own = least('roe'); // without a one-off gain
    answers.roe = own !== undefined && s.roe >= line && (own ?? 0) < line ? { stand: 'unsure', text: `${says}. ${gain!.text}`, tail: gain!.text }
      : s.roe >= LINES.oddRoe ? { stand: 'unsure', text: `${says}. A figure this high can come from the owners having very little money in it, so it says little.`, tail: 'A figure this high can come from the owners having very little money in it.' }
      : s.roe >= line ? answer('yes', says, 'good') : answer('no', says, lender && line < LINES.roe ? 'less than most lenders make' : `less than the ₹${LINES.roe} we’d call good`);
  }
  const peMedian = median('pe');
  if (s.pe != null && s.pe > 0 && peMedian !== null && peMedian > 0 && loss !== true && checks.price.status !== 'na') {
    const says = `The price is ${num(s.pe)} times a year’s profit`, usual = `the ${num(peMedian)} usual in its sector`, r = s.pe / peMedian;
    const low = 'A price this far below its sector’s often means a one-off gain, or that buyers expect trouble, so it doesn’t show the price is reasonable.';
    answers.price = least('pe') !== undefined && checks.price.status !== 'pass' && r <= 1.25 ? { stand: 'unsure', text: `${says}, against ${usual}. ${gain!.text}`, tail: gain!.text }
      : checks.price.status === 'pass' ? answer('yes', says, `${r < 0.9 ? 'less than' : r <= 1.1 ? 'about' : 'a little above'} ${usual}`)
      : r > 1.25 ? answer('no', says, `${r > 2 ? 'more than twice' : 'well above'} ${usual}`)
      : { stand: 'unsure', text: `${says}, against ${usual}. ${low}`, tail: low };
  }
  if (d) {
    const last = d.last_dividend?.ex_date ?? null, late = last !== null && daysBetween(last, now) <= 456;
    answers.dividend = d.ttm_per_share > 0 ? { stand: 'yes', text: `It paid ${rupee(d.ttm_per_share)} a share over the past year.`, tail: '' }
      // Payment days move by a few weeks from year to year, which can leave 12 months without one.
      : late ? { stand: 'unsure', text: 'It paid nothing in the past 12 months, but it did a little before that, and payment days move from year to year.', tail: 'It did pay a little before that, and payment days move from year to year.' }
      : { stand: 'no', text: 'It hasn’t paid a dividend in the past year.', tail: '' };
  }
  const promoter = owners?.promoter_pct ?? null, pledged = holders?.pledge?.pledged_pct_of_promoter ?? owners?.promoter_pledged_pct ?? null;
  if (promoter !== null && promoter >= 1 && checks.promoters.status !== 'na') {
    const ok = checks.promoters.status === 'pass';
    answers.owners = { stand: !ok ? 'no' : pledged === null ? 'unsure' : 'yes', tail: ok ? '' : checks.promoters.reason,
      text: ok ? `Its promoters own ${num(promoter)}%${pledged === null ? ', but we don’t know if any of it is pledged' : pledged === 0 ? ' and have pledged none of it' : `, with ${num(pledged)}% of that pledged`}.` : checks.promoters.reason };
  }
  return {
    answers,
    resets: (d?.capital_actions ?? []).filter(a => a.kind !== 'dividend').map(a => a.ex_date),
    facts: {
      day: dayIST(now), quarter: (fin?.quarters ?? []).map(q => q.period_end).sort().pop() ?? null, ownersAt: owners?.quarter_end ?? null, basis: fin?.basis ?? null,
      sector: s.sector_label ?? s.sector, loss, price: s.price, de, growth: g, roe: s.roe, pe: s.pe != null && s.pe > 0 ? s.pe : null, peMedian,
      dividend: d?.ttm_per_share ?? null, promoter, pledged,
      stands: Object.fromEntries(Object.entries(answers).map(([id, a]) => [id, a.stand])),
    },
  };
}

/** The reasons to offer for this company: the ones its figures can speak to, and the two honest ones. */
export const offered = (r: Reading | null): typeof REASONS => REASONS.filter(x => x.id === 'tip' || x.id === 'rising' || !!r?.answers[x.id]);

/** A useful line for the two reasons no figure stands behind. */
export function honestLine(id: 'tip' | 'rising', r: Reading | null): string {
  if (id === 'tip') return 'Most people start this way. Before you buy, ask what they gain if you do, and find one reason of your own among the others here.';
  const g = r?.answers.growth;
  return `A rising price shows what others have paid, not how the company is doing.${g ? ` ${g.text}` : ''} Check that the business is growing too.`;
}

/** The chosen reasons that the figures don't bear out, for the last look before buying. */
export const notSo = (d: Pick<NoteDraft, 'reasons'>, r: Reading | null): Answer[] =>
  d.reasons.flatMap(id => { const a = id === 'tip' || id === 'rising' ? undefined : r?.answers[id]; return a && a.stand !== 'yes' ? [a] : []; });

/** "it owes little; it pays dividends", inside a sentence. */
export const reasonWords = (ids: ReasonId[]): string => REASONS.filter(r => ids.includes(r.id)).map(r => (r.id === 'tip' ? 'someone told you about it' : r.label[0].toLowerCase() + r.label.slice(1))).join('; ');

// ── then and now ────────────────────────────────────────────────────────────

/** holds: so today. changed: it was so and isn't. never: it wasn't so on the day either. unknown: can't be checked. */
export type LineState = 'holds' | 'changed' | 'never' | 'unknown';
export interface Line { id: ReasonId; state: LineState; text: string }

const both = (then: string | null, now: string) => (then === null || then === now ? null : then);

/** "debt was 0.1 times its equity then, 0.4 times now". With no figure from then, or one that can't be set beside today's, only today's. */
function pair(id: FigureReason, a: Facts | null, b: Facts): string {
  const x = (v: number) => num(v, v < 1 ? 2 : 1);
  const say = (then: number | null | undefined, now: number, f: (v: number) => string, lead: string, past: string, present: string) => {
    if (then == null) return `${lead} ${present} ${f(now)} now`;
    const was = both(f(then), f(now));
    return was === null ? `${lead} ${past} ${f(now)} then, and still ${present === 'has' ? 'has' : present}` : `${lead} ${past} ${was} then, ${f(now)} now`;
  };
  switch (id) {
    case 'debt': return say(a?.de, b.de!, v => `${x(v)} times its equity`, 'debt', 'was', 'is').replace(/ times its equity then, (\S+) times its equity now/, ' times its equity then, $1 now');
    case 'growth': {
      const g = (v: number) => `${v < 0 ? '−' : ''}${num(Math.abs(v))}% a year`;
      return say(a?.growth?.pct, b.growth!.pct, g, 'growth over three years', 'was', 'is');
    }
    case 'roe': return say(a?.roe, b.roe!, v => rupee(Math.round(v)), 'what it makes a year on each ₹100 of its owners’ money', 'was', 'is');
    case 'price': {
      const f = (p: number, m: number | null) => `${num(p)} times a year’s profit${m === null ? '' : ` (its sector: ${num(m)})`}`;
      const now = f(b.pe!, b.peMedian);
      return a?.pe == null ? `the price is ${now} now` : `the price was ${f(a.pe, a.peMedian)} then, ${now.replace(' times a year’s profit', '')} now`;
    }
    case 'dividend': return a?.dividend == null ? `it paid ${rupee(b.dividend!)} a share over the past year`
      : a.dividend === b.dividend ? `it paid ${rupee(b.dividend!)} a share in the year before, and the same in the past year` : `it paid ${rupee(a.dividend)} a share in the year before, ${b.dividend ? rupee(b.dividend) : 'nothing'} in the past year`;
    case 'owners': {
      const f = (p: number, l: number | null) => `${num(p)}%${l === null ? '' : l === 0 ? ' with none pledged' : ` with ${num(l)}% of it pledged`}`;
      return a?.promoter == null ? `they hold ${f(b.promoter!, b.pledged)} now` : `they held ${f(a.promoter, a.pledged)} then, ${f(b.promoter!, b.pledged)} now`;
    }
  }
}

const RESULTS: FigureReason[] = ['debt', 'growth', 'roe'];
const newer = (a: string | null | undefined, b: string | null) => !!a && !!b && b > a;

/** Whether today's figure can be set beside the one saved: the same accounts, counted the same way. */
function alike(id: FigureReason, a: Facts, b: Facts, reset: boolean): boolean {
  if (RESULTS.includes(id) && a.basis && b.basis && a.basis !== b.basis) return false;
  if (id === 'growth') return (a.growth?.from == null) === (b.growth?.from == null);
  if (id === 'price') return !a.sector || !b.sector || a.sector === b.sector;
  if (id === 'dividend') return !reset;
  return true;
}

/** Whether something new has come out that could have moved the figure. Without it, a different figure is a correction, not news. */
function moved(id: FigureReason, a: Facts, b: Facts, reset: boolean): boolean {
  if (id === 'owners') return newer(a.ownersAt, b.ownersAt) || (a.pledged !== null && b.pledged !== null && a.pledged !== b.pledged);
  if (id === 'dividend' || newer(a.quarter, b.quarter)) return id !== 'growth' || a.growth?.to == null || b.growth?.to == null || b.growth.to > a.growth.to;
  // Between results only the price moves a P/E; a rise it doesn't explain came from the profit figure being corrected.
  return id === 'price' && !reset && !!a.pe && !!b.pe && !!a.price && !!b.price && (b.pe / a.pe) / (b.price / a.price) <= 1.2;
}

function lineFor(id: ReasonId, then: Facts | null, today: Reading | null): Line {
  const you = `You bought it because ${reason(id).because}`;
  const line = (state: LineState, t: string): Line => ({ id, state, text: t });
  if (id === 'tip') return line('unknown', 'Someone told you about it. No figure can check that. Is there a reason of your own by now?');
  if (id === 'rising') return line('unknown', 'It had been going up. That is about what others paid, so there is nothing in the company to check it against.');
  if (!today) return line('unknown', `${you}. Today’s figures didn’t load, so we can’t say if it still holds.`);
  const now = today.facts, a = today.answers[id], had = then?.stands[id];
  const reset = !!then && today.resets.some(d => d > then.day);
  if (!a) {
    if ((id === 'roe' || id === 'price') && now.loss && had === 'yes' && then!.loss === false && newer(then!.quarter, now.quarter)) {
      return line('changed', `${you}. It is losing money now, so there is no profit to ${id === 'price' ? 'compare the price with' : 'measure that by'}.`);
    }
    return line('unknown', `${you}. We don’t have that figure today, so we can’t say if it still holds.`);
  }
  const same = !!then && alike(id, then, now, reset);
  const figures = pair(id, same ? then : null, now), tail = a.tail ? ` ${a.tail}` : '';
  const apart = then && !same ? ` The figure from ${had ? 'that day' : 'then'} can’t be set beside it: ${id === 'dividend' ? 'a split or bonus has changed what one share is' : id === 'price' ? 'the company is counted in a different sector now' : 'it is worked out in a different way now'}.` : '';
  if (a.stand === 'unsure') return line('unknown', `${you}: ${figures}.${tail}${apart}`);
  if (a.stand === 'yes') return had === 'no' && same ? line('holds', `By our figures it wasn’t so when you wrote this, and now it is: ${figures}.`) : line('holds', `${you}: ${figures}.${apart}`);
  if (had === 'no') return line('never', `${you}. By our figures it wasn’t so then, and it isn’t now${id === 'owners' ? '' : `: ${figures}`}.${tail}`);
  if (had !== 'yes' || !same) return line('unknown', `${you}: ${figures}.${tail}${apart || ' We have no clear figure from the day you wrote this, so we can’t say what changed.'}`);
  if (!moved(id, then!, now, reset)) return line('unknown', `${you}: ${figures}. Nothing new has been filed since, so the figure was corrected or is worked out differently. That isn’t a change in the company.`);
  return line('changed', `${you}: ${figures}.${tail}`);
}

export interface Review { lines: Line[]; holds: number; changed: number; never: number; unknown: number; /** The price beside the reasons, when both say something. */ price: string | null; /** What has been filed since. */ news: string[] }

/** The note beside today. `gainPct` is the price against what was paid, already right for splits and bonuses. */
export function review(n: BuyNote, today: Reading | null, gainPct: number | null): Review {
  const lines = n.reasons.map(id => lineFor(id, n.then, today));
  const of = (s: LineState) => lines.filter(l => l.state === s).length;
  const r = { holds: of('holds'), changed: of('changed'), never: of('never'), unknown: of('unknown') };
  return { lines, ...r, price: priceLine(r, gainPct), news: n.then && today ? filedSince(n.then, today.facts, n.reasons) : [] };
}

/** New results and a new list of owners, told apart from there being none. */
function filedSince(a: Facts, b: Facts, reasons: ReasonId[]): string[] {
  const out: string[] = [];
  if (a.quarter && b.quarter) {
    out.push(newer(a.quarter, b.quarter) ? 'New results have come out since you wrote this.'
      : `No new results have come out since you wrote this${reasons.some(id => (RESULTS as ReasonId[]).includes(id)) ? ', so the figures from its accounts are the same ones' : ''}.`);
  }
  // With `owners` among the reasons, its own line says this.
  if (!reasons.includes('owners') && newer(a.ownersAt, b.ownersAt) && a.promoter !== null && b.promoter !== null && Math.max(a.promoter, b.promoter) >= 1) {
    out.push(Math.abs(a.promoter - b.promoter) < 0.1 ? 'A newer list of its owners is out, and its promoters hold as much as before.' : `Its promoters held ${num(a.promoter)}% then and hold ${num(b.promoter)}% now.`);
  }
  return out;
}

function priceLine({ holds, changed, never, unknown }: Pick<Review, 'holds' | 'changed' | 'never' | 'unknown'>, gainPct: number | null): string | null {
  if (gainPct === null || Math.abs(gainPct) < 1 || (!holds && !changed)) return null;
  const by = `The price is ${num(Math.abs(gainPct), 0)}% ${gainPct < 0 ? 'below' : 'above'} what you paid`;
  const every = unknown ? 'every reason we can check' : 'every reason you gave';
  const gone = changed === 1 ? 'one of your reasons no longer holds' : `${changed} of your reasons no longer hold`;
  if (changed) return gainPct > 0 ? `${by}, but ${gone}. A higher price doesn’t bring a reason back.` : `${by}, and ${gone}.`;
  if (never) return null; // neither "all is well" nor "something changed"
  return gainPct < 0 ? `${by}, but ${every} still holds. A lower price by itself doesn’t mean a reason was wrong.` : `${by}, and ${every} still holds.`;
}

/** What the row says about a note: the shortest true thing. */
export function noteStatus(r: Review | null): string {
  if (!r) return 'Why I bought it';
  return r.changed ? `${r.changed} ${r.changed === 1 ? 'reason has' : 'reasons have'} changed` : r.holds && !r.never && !r.unknown ? (r.holds === 1 ? 'Your reason still holds' : 'Your reasons still hold') : 'Why I bought it';
}

/** Whether it is time to read a note again, and why: new results first, then a month, then every three months. */
export function due(n: BuyNote, quarter: string | null, now: Date): 'results' | 'first' | 'time' | null {
  if (newer(n.looked?.quarter ?? n.then?.quarter, quarter)) return 'results';
  if (!n.looked) return daysBetween(n.at, now) >= FIRST_REVIEW_DAYS ? 'first' : null;
  return daysBetween(n.looked.at, now) >= REVIEW_DAYS ? 'time' : null;
}
export const DUE_TEXT = { results: 'New results are out, so it’s a good time to read this again.', first: 'It’s been a month or more since you wrote this, so it’s a good time to read it again.', time: 'It’s been about three months, so it’s a good time to read this again.' };

/** "Written on the day you bought", or how long after. */
export function writtenWhen(n: BuyNote, boughtOn: string | null): string {
  const late = boughtOn ? daysBetween(boughtOn, n.at) : 0;
  return late < 1 ? 'when you bought' : `${late} ${late === 1 ? 'day' : 'days'} after you first bought`;
}

// ── selling, and the record ─────────────────────────────────────────────────

/** What to choose from when selling: what was written down first, then the rest. */
export function saleOptions(n: BuyNote | null): { id: SaleWhy; label: string; written: boolean }[] {
  const label = (id: SellId) => (id === 'gone' ? 'A reason I bought it stopped being true' : SELL_IF.find(x => x.id === id)!.label);
  const mine = SELL_IF.filter(x => n?.sellIf.includes(x.id)), rest = SELL_IF.filter(x => !n?.sellIf.includes(x.id) && (n || x.id !== 'gone'));
  return [
    ...(n?.sellWords ? [{ id: 'words' as const, label: 'What I wrote happened', written: true }] : []),
    ...mine.map(x => ({ id: x.id, label: label(x.id), written: true })), ...rest.map(x => ({ id: x.id, label: label(x.id), written: false })),
    { id: 'worried', label: 'The price fell and I got worried', written: false }, { id: 'other', label: 'Something else', written: false },
  ];
}

/** The sale just placed, with what led to it and how each reason stood that day. */
export function withWhy(r: Result, why: SaleWhy | null, stood: Stood | null = null): Result {
  if (!r.ok || (!why && !stood) || r.trade.side !== 'SELL') return r;
  const trade: Trade = { ...r.trade, ...(why && { why }), ...(stood && { stood }) };
  return { ok: true, trade, portfolio: { ...r.portfolio, trades: r.portfolio.trades.map(t => (t.id === trade.id ? trade : t)) } };
}

/** Whether a sale was for something written down beforehand. */
export const plannedSale = (why: SaleWhy | undefined | null, n: BuyNote | null): boolean => !!n && (why === 'words' || (!!why && (n.sellIf as string[]).includes(why)));

export interface Tally { count: number; made: number; total: number }
export interface RecordRow extends Tally { label: string }
export interface OwnRecord extends Tally { sales: RecordRow[]; reasons: RecordRow[]; note: string }

const tallyOf = (ts: Trade[]): Tally => ({ count: ts.length, made: ts.filter(t => (t.pnl as number) > 0).length, total: Math.round(ts.reduce((s, t) => s + (t.pnl as number), 0)) });

/** Someone's own closed sales that had a note: how many, and rupees. Null until there are a few. It never says a reason works. */
export function ownRecord(trades: Trade[]): OwnRecord | null {
  const sold = trades.flatMap(t => { const n = t.side === 'SELL' && typeof t.pnl === 'number' ? readNote(t.note) : null; return n ? [{ t, n }] : []; });
  if (sold.length < RECORD_FROM) return null;
  const row = (label: string, pick: (x: (typeof sold)[number]) => boolean): RecordRow[] => { const ts = sold.filter(pick).map(x => x.t); return ts.length ? [{ label, ...tallyOf(ts) }] : []; };
  const planned = ({ t, n }: (typeof sold)[number]) => plannedSale(t.why, n);
  const order = (x: (typeof sold)[number]) => x.t.reason !== 'stop';
  return {
    ...tallyOf(sold.map(x => x.t)),
    sales: [...row('Sold for something you’d written down', x => order(x) && planned(x)), ...row('Sold for something else', x => order(x) && !!x.t.why && !planned(x)),
      ...row('Sold without saying why', x => order(x) && !x.t.why), ...row('Sold by a safety sale', x => !order(x))],
    reasons: REASONS.flatMap(r => row(r.label, x => x.n.reasons.includes(r.id))),
    note: `That is only ${sold.length} sales. What the whole market did, and luck, count for more than any reason over so few, so this shows what you did, not what works.`,
  };
}
