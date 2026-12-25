// "Could you have seen it coming?" (/spot-the-trouble): real companies' figures as filed by a past day, read without
// their names. The rounds and the counts over all companies come from lib/data/spotTheTrouble.json, written by
// `python -m stocksense spot-export` (backend/stocksense/spot_trouble.py, where the whole rule is).
// Its prices end five years after days in 2013 to 2015, so in June 2020 at the latest, and never move: the switch that
// shows prices 30 days old (decision 47) has nothing to do here. Don't add a newer price to that file.
// Pure functions with only type imports, tested in lib/spot.test.ts.

export type Sign = 'loss' | 'interest' | 'cash' | 'sales' | 'oneoff' | 'pledge';
export type Group = 'seen' | 'unseen' | 'survived' | 'ordinary';

/** Twelve months to `to`, in ₹ crore. `one_off` is null when the filings didn't give it, `pledged` likewise. */
export interface Year { to: string; sales: number; other: number; one_off: number | null; interest: number; depreciation: number; before_tax: number; net: number; pledged: number | null }
export interface SpotEvent { date: string; text: string; source: string; url: string | null }
export interface Money { from: string; to: string; share: number; index: number; path: [string, number, number][] }
export interface Reveal { group: Group; name: string; then: string | null; symbol: string | null; events: SpotEvent[]; after: string; money: Money; years_after: { to: string; sales: number; net: number }[] }
export interface Round { id: string; date: string; does: string; basis: 'group' | 'company'; filed: string; years: Year[]; quarters: { to: string; sales: number; net: number }[]; signs: Sign[]; reveal: Reveal }
export interface Rate { times: number; companies: number; trouble: number; lost: number; doubled: number; middle: number | null }
export interface SignRate { id: Sign; with: Rate; without: Rate; low: number; high: number; goes_with_trouble: boolean }
export interface Rates { all: Rate; signs: SignRate[]; counts: (Rate & { signs: number })[]; no_march_result: { times: number; trouble: number } }
export interface SpotDoc { as_of: string; years: number; amount: number; days: string[]; later_days: string[]; drawn_from: Record<Group, number>; rates: Rates; later: Rates; rounds: Round[] }

export const SIGNS: Sign[] = ['loss', 'interest', 'cash', 'sales', 'oneoff', 'pledge'];
/** The lines, the same as in spot_trouble.py. */
export const COVER = 1.5, SALES_FALL = 0.10, ONE_OFF = 0.5, PLEDGED = 50, FRIGHTENING = 3;

// ── the figures ─────────────────────────────────────────────────────────────

const NUM = (digits: number) => new Intl.NumberFormat('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const plain = (v: number) => { const a = Math.abs(v), t = NUM(a < 10 ? 1 : 0).format(a); return t === '0.0' ? '0' : t; };
/** ₹ crore for a table cell: "18,044", "7.3", "−369", or a dash when it wasn't filed. */
export const cell = (v: number | null): string => (v === null ? '–' : `${v < 0 && plain(v) !== '0' ? '−' : ''}${plain(v)}`);
export const crore = (v: number): string => `₹${plain(v)} crore`;
export const rupees = (v: number): string => `₹${NUM(0).format(Math.round(v))}`;
const share = (v: number): string => `${Number.isInteger(v) || v >= 99.5 ? Math.floor(v) : v.toFixed(v < 10 ? 1 : 0)}%`;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const fullDate = (iso: string): string => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
export const monthYear = (iso: string): string => `${MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3)} ${iso.slice(0, 4)}`;

/** Profit before tax without the one-off items. */
export const ordinary = (y: Year): number => y.before_tax - (y.one_off ?? 0);
/** What it earned before paying interest and tax, one-offs aside. */
export const beforeInterest = (y: Year): number => ordinary(y) + y.interest;
/** A rough stand-in for cash: depreciation was taken off the profit, but nobody was paid it. */
export const cashLeft = (y: Year): number => ordinary(y) + y.depreciation;
export const extras = (y: Year): number => (y.one_off ?? 0) + y.other;

export interface Row { id: string; label: string; note: string; /** What marking this row says you worry about. Rows without one are there to compare with. */ sign: Sign | null; value: (y: Year) => string }
const known = (f: (y: Year) => number) => (y: Year) => (y.one_off === null ? '–' : cell(f(y)));

/** The table the reader sees. Each sign has a row of its own, and can be worked out from the rows shown. */
export const ROWS: Row[] = [
  { id: 'sales', label: 'Sales', note: 'What customers were billed', sign: 'sales', value: y => cell(y.sales) },
  { id: 'earned', label: 'Earned before interest and tax', note: 'Without one-offs', sign: null, value: known(beforeInterest) },
  { id: 'interest', label: 'Interest on its debt', note: 'Owed whether business is good or bad', sign: 'interest', value: y => cell(y.interest) },
  { id: 'cash', label: 'Cash left after interest', note: 'A rough figure, before tax', sign: 'cash', value: known(cashLeft) },
  { id: 'before_tax', label: 'Profit before tax', note: 'Everything counted', sign: null, value: y => cell(y.before_tax) },
  { id: 'oneoff', label: 'One-offs and other income', note: 'The part of that profit from outside its trade', sign: 'oneoff', value: known(extras) },
  { id: 'net', label: 'Net profit', note: 'What is left for the owners', sign: 'loss', value: y => cell(y.net) },
  { id: 'pledged', label: 'Founders’ shares pledged', note: 'Handed to lenders as security', sign: 'pledge', value: y => (y.pledged === null ? '–' : share(y.pledged)) },
];

/** The signs in the last year of a table. `signs()` in spot_trouble.py is the same rule, and a test keeps them equal. */
export function signsIn(years: Year[]): Sign[] {
  const now = years[years.length - 1], before = years[years.length - 2];
  const found: Record<Sign, boolean> = {
    loss: now.net < 0,
    interest: now.interest > 0 && beforeInterest(now) < COVER * now.interest,
    cash: cashLeft(now) < 0,
    sales: before.sales > 0 && now.sales <= (1 - SALES_FALL) * before.sales,
    oneoff: now.before_tax > 0 && extras(now) >= ONE_OFF * now.before_tax,
    pledge: now.pledged !== null && now.pledged >= PLEDGED,
  };
  return SIGNS.filter(s => found[s]);
}

// ── what each sign means ────────────────────────────────────────────────────

export const SIGN: Record<Sign, { name: string; short: string; line: string; means: string }> = {
  loss: { name: 'It lost money', short: 'A loss', line: 'Net profit under zero',
    means: 'One loss can be a bad year. Ask whether it is the first, and what pays the bills until the next profit.' },
  interest: { name: 'Interest takes most of what it earns', short: 'Interest barely covered', line: 'Earned less than 1.5 times its interest',
    means: 'Lenders are paid before owners, in bad years too. The thinner this cover, the smaller the bad year it takes to miss a payment.' },
  cash: { name: 'It ran short of cash', short: 'Short of cash', line: 'Less than nothing left after interest',
    means: 'Profit is an opinion about a year; bills are paid in cash. This is our rough version: the real one is the cash-flow statement in the annual report.' },
  sales: { name: 'Sales are falling', short: 'Falling sales', line: 'Down 10% or more in a year',
    means: 'Rent, wages and interest don’t shrink when sales do. A fall can also be a trade’s usual bad year, so look at others in the same trade.' },
  oneoff: { name: 'The profit came from outside its trade', short: 'One-off profit', line: 'Half or more of the profit before tax',
    means: 'Selling a building makes a profit once. Take one-offs and other income away, and see what the business itself earned.' },
  pledge: { name: 'The founders pledged their shares', short: 'Pledged shares', line: 'Half or more of the promoters’ shares',
    means: 'The promoters (the founders or main owners) borrowed against their own shares. If the price falls, the lenders may sell them, which pushes it down further.' },
};

/** The arithmetic behind a sign, whether or not it crossed the line. */
export function sum(sign: Sign, years: Year[]): string {
  const y = years[years.length - 1], b = years[years.length - 2];
  switch (sign) {
    case 'loss': return y.net < 0 ? `It lost ${crore(y.net)} in the last year${b.net < 0 ? `, after losing ${crore(b.net)} the year before` : `, after making ${crore(b.net)} the year before`}.`
      : `It made ${crore(y.net)} in the last year${b.net < 0 ? `, after losing ${crore(b.net)} the year before` : `, and ${crore(b.net)} the year before`}.`;
    case 'interest': {
      const e = beforeInterest(y);
      if (y.interest <= 0) return 'It paid no interest.';
      return e <= 0 ? `It lost ${crore(e)} before any interest, and owed ${crore(y.interest)} of interest on top.`
        : `It earned ${crore(e)} and owed ${crore(y.interest)} of interest: ${(Math.floor((e / y.interest) * 10) / 10).toFixed(1)} times.`;
    }
    case 'cash': {
      const o = ordinary(y), c = cashLeft(y);
      return `${o < 0 ? 'A loss' : 'A profit'} of ${crore(o)} before tax and one-offs, plus ${crore(y.depreciation)} of wear and tear, which is a cost on paper but paid to nobody: ${c < 0 ? `${crore(c)} short` : `${crore(c)} left`}.`;
    }
    case 'sales': {
      const change = y.sales / b.sales - 1, by = Math.abs(change) * 100;
      return `From ${crore(b.sales)} to ${crore(y.sales)}: ${by < 0.5 ? 'almost no change' : `${change < 0 ? 'down' : 'up'} ${by.toFixed(0)}%`}.`;
    }
    case 'oneoff': {
      const x = extras(y);
      if (y.before_tax <= 0) return `There was no profit before tax for them to make up. They came to ${x < 0 ? '−' : ''}${crore(x)}.`;
      return x <= 0 ? `They took ${crore(x)} off a profit before tax of ${crore(y.before_tax)}.`
        : `${crore(x)} of a profit before tax of ${crore(y.before_tax)}: ${x >= y.before_tax ? 'all of it' : `${Math.floor((x / y.before_tax) * 100)}%`}.`;
    }
    case 'pledge': return y.pledged === null ? 'The filings didn’t say.' : y.pledged === 0 ? 'None were pledged.' : `${share(y.pledged)} of the promoters’ shares were pledged.`;
  }
}

/** A figure just inside our line: a reader who marked it read it well. */
export function near(sign: Sign, years: Year[]): boolean {
  const y = years[years.length - 1], b = years[years.length - 2];
  if (signsIn(years).includes(sign)) return false;
  switch (sign) {
    case 'loss': return y.net < 0.01 * y.sales;
    case 'interest': return y.interest > 0 && beforeInterest(y) < 2 * y.interest;
    case 'cash': return cashLeft(y) < 0.01 * y.sales;
    case 'sales': return y.sales <= 0.95 * b.sales;
    case 'oneoff': return y.before_tax > 0 && extras(y) >= 0.4 * y.before_tax;
    case 'pledge': return y.pledged !== null && y.pledged >= 40;
  }
}

export interface Read { sign: Sign; state: 'both' | 'missed' | 'near' | 'inside' }
/** The reader's marks beside the signs: what both saw, what they passed over, and what they marked that our lines leave out. */
export function compare(round: Round, picks: Sign[]): { rows: Read[]; quiet: Sign[]; line: string } {
  const there = round.signs, both = there.filter(s => picks.includes(s)), extra = picks.filter(s => !there.includes(s));
  const rows: Read[] = [
    ...both.map(sign => ({ sign, state: 'both' as const })),
    ...there.filter(s => !picks.includes(s)).map(sign => ({ sign, state: 'missed' as const })),
    ...SIGNS.filter(s => extra.includes(s)).map(sign => ({ sign, state: near(sign, round.years) ? 'near' as const : 'inside' as const })),
  ];
  const n = there.length;
  const line = !n && !picks.length ? 'You marked nothing, and none of the six signs is here.'
    : !n ? `None of the six signs is here. You marked ${picks.length}; here is the arithmetic for ${picks.length === 1 ? 'it' : 'them'}.`
      : both.length === n ? `${n === 1 ? 'One sign is' : `${n} signs are`} here, and you marked ${n === 1 ? 'it' : 'all of them'}.`
        : `${n === 1 ? 'One sign is' : `${n} signs are`} here. You marked ${both.length || 'none'}${both.length ? ' of them' : ''}.`;
  return { rows, quiet: SIGNS.filter(s => !rows.some(r => r.sign === s)), line };
}

/** The same, looking back once the name is known. */
export function marked(round: Round, picks: Sign[]): string {
  const n = round.signs.length, k = round.signs.filter(s => picks.includes(s)).length;
  if (!n) return `It showed none of the six signs, and you marked ${picks.length ? `${picks.length} ${picks.length === 1 ? 'line' : 'lines'}` : 'nothing'}.`;
  if (n === 1) return `It showed one sign, which you ${k ? 'marked' : 'didn’t mark'}.`;
  return `It showed ${n} signs, and you marked ${k === n ? 'all of them' : k || 'none of them'}.`;
}

// ── the reveal ──────────────────────────────────────────────────────────────

export const ENDING: Record<Group, { title: string; tag: string }> = {
  seen: { title: 'It ended in trouble, and the figures had shown signs', tag: 'Trouble, with signs' },
  unseen: { title: 'It ended in trouble, and you couldn’t have seen it here', tag: 'Trouble, no sign' },
  survived: { title: 'It looked frightening, and came through', tag: 'Signs, came through' },
  ordinary: { title: 'No official trouble followed', tag: 'No trouble' },
};

/** "50 of 212, about 1 in 4". */
export function outOf(part: number, all: number): string {
  if (!all) return 'none';
  const n = all / Math.max(part, 1);
  return part === 0 ? `none of ${NUM(0).format(all)}` : `${NUM(0).format(part)} of ${NUM(0).format(all)}, about ${part / all > 0.5 ? `${Math.round((part / all) * 10)} in 10` : `1 in ${Math.round(n)}`}`;
}

/** All companies that showed as many signs: 0, 1, 2, or 3 and more. */
export const alike = (doc: SpotDoc, round: Round) => doc.rates.counts.find(c => c.signs === Math.min(round.signs.length, FRIGHTENING))!;
const signsText = (n: number) => (n === 0 ? 'none of the six signs' : n >= FRIGHTENING ? 'three signs or more' : n === 1 ? 'one sign' : 'two signs');

/** How usual this ending was, so that one story isn't taken for a rule. */
export function usual(doc: SpotDoc, round: Round): string {
  const a = alike(doc, round), n = round.signs.length;
  const had = `Among all the companies we could read on those three days, ${signsText(n)} came up ${NUM(0).format(a.times)} times. Within five years, ${outOf(a.trouble, a.times)}, ended in official trouble.`;
  const { group } = round.reveal;
  if (group === 'seen') return `${had} Most didn’t. Signs like these are a reason to ask, not an answer.`;
  if (group === 'survived') return `${had} So coming through, as this one did, was the usual end.`;
  if (group === 'unseen') return `${had} This was one of the few, and nothing in the table told it apart from the rest.`;
  return `${had} An uneventful end was the usual one.`;
}

/** What the same money became elsewhere: the difference between reading well and being lucky. */
export function moneyLines(doc: SpotDoc, round: Round): { label: string; value: number }[] {
  const m = round.reveal.money, middle = alike(doc, round).middle;
  return [
    { label: 'In this company', value: m.share },
    { label: 'In the NIFTY 500, which holds 500 companies', value: m.index },
    ...(middle === null ? [] : [{ label: `In the middle company of those with ${signsText(round.signs.length)}`, value: Math.round(middle * doc.amount) }]),
  ];
}

export function luck(doc: SpotDoc, round: Round): string {
  const m = round.reveal.money, middle = (alike(doc, round).middle ?? 0) * doc.amount, { group } = round.reveal;
  if (group === 'survived') return m.share > middle ? 'Someone who bought here did better than most who bought on figures like these. That is a good outcome, not proof of a good decision: nothing in the table said which of them it would be.'
    : 'It came through, but its owners did no better than others who bought on figures like these.';
  if (group === 'ordinary') return m.share > m.index ? `It beat the market, and nothing in the table said it would.${m.share > middle ? ' Most companies with figures like these did less well.' : ''}`
    : 'It had no trouble, and its owners still did worse than the market. Sound figures don’t promise a good price.';
  if (group === 'unseen') return 'Reading better wouldn’t have saved this money. Not having too much of it in one company would have saved the rest.';
  return m.share === 0 ? 'Once trading stops for good, we count what was left as nothing.' : 'What was left could still be sold, at a fraction of the price.';
}

export const ended = (doc: SpotDoc, round: Round): string => `${rupees(doc.amount)} became ${round.reveal.money.share === 0 ? 'nothing' : rupees(round.reveal.money.share)}`;

// ── what the signs were worth over all companies ────────────────────────────

export interface Worth { sign: Sign; name: string; with: string; without: string; tells: boolean }
const per = (r: Rate) => `${Math.round((r.trouble / r.times) * 100)} in 100`;
export const worth = (rates: Rates): Worth[] => rates.signs.map(s => ({ sign: s.id, name: SIGN[s.id].short, with: per(s.with), without: per(s.without), tells: s.goes_with_trouble }));

/** The plain reading of the table, both ways round. */
export function worthText(doc: SpotDoc): string[] {
  const { all, signs, counts } = doc.rates, three = counts.find(c => c.signs === FRIGHTENING)!, none = counts.find(c => c.signs === 0)!;
  const flat = signs.filter(s => !s.goes_with_trouble).map(s => SIGN[s.id].short.toLowerCase());
  const later = doc.later.counts.find(c => c.signs === FRIGHTENING)!, laterNone = doc.later.counts.find(c => c.signs === 0)!;
  const times = (n: number) => NUM(0).format(n);
  return [
    `We read every company we could on 30 June 2013, 2014 and 2015: ${times(all.times)} readings of ${times(all.companies)} companies. ${times(all.trouble)} of the readings, about ${Math.round((all.trouble / all.times) * 100)} in 100, were followed by official trouble within five years.`,
    `With three signs or more it was ${outOf(three.trouble, three.times)}. With none it was ${outOf(none.trouble, none.times)}, so ${none.trouble} times there was nothing to see.`,
    ...(flat.length ? [`${flat.length === 1 ? 'One sign' : 'Some signs'} didn’t tell them apart: ${flat.join(', ')}. It is still worth knowing where a profit came from, but it didn’t warn of trouble.`] : []),
    `Signs of trouble aren’t signs of price. On 30 June 2020 and 2021 we looked again, without pledges, which weren’t in the results any more. The signs went with trouble again, yet the middle company with three or more turned ${rupees(doc.amount)} into ${rupees(later.middle! * doc.amount)} in five years, and the middle one with none into ${rupees(laterNone.middle! * doc.amount)}.`,
  ];
}

// ── what is saved ───────────────────────────────────────────────────────────

export type Step = 'read' | 'signs' | 'reveal';
export interface Now { id: string; picks: Sign[]; step: Step }
export interface Saved { v: 1; now: Now | null; read: Record<string, Sign[]> }
export const emptySaved = (): Saved => ({ v: 1, now: null, read: {} });

const onlySigns = (x: unknown): Sign[] => (Array.isArray(x) ? SIGNS.filter(s => x.includes(s)) : []);
const ID = /^c\d{1,2}$/;
/** What the browser kept, with anything damaged left out. */
export function parseSaved(raw: string): Saved {
  try {
    const x = JSON.parse(raw) as { now?: Partial<Now> | null; read?: Record<string, unknown> } | null;
    if (!x || typeof x !== 'object') return emptySaved();
    const read = Object.fromEntries(Object.entries(x.read && typeof x.read === 'object' ? x.read : {}).filter(([id]) => ID.test(id)).map(([id, p]) => [id, onlySigns(p)]));
    const n = x.now, step = (['read', 'signs', 'reveal'] as Step[]).find(s => s === n?.step);
    return { v: 1, read, now: n && typeof n.id === 'string' && ID.test(n.id) && step ? { id: n.id, picks: onlySigns(n.picks), step } : null };
  } catch { return emptySaved(); }
}

export const open = (s: Saved, id: string): Saved => ({ ...s, now: { id, picks: s.read[id] ?? [], step: s.read[id] ? 'reveal' : 'read' } });
export const toggle = (s: Saved, sign: Sign): Saved => (s.now?.step !== 'read' ? s
  : { ...s, now: { ...s.now, picks: SIGNS.filter(x => (x === sign ? !s.now!.picks.includes(x) : s.now!.picks.includes(x))) } });
export const clear = (s: Saved): Saved => (s.now?.step !== 'read' ? s : { ...s, now: { ...s.now, picks: [] } });
/** Marks are settled before anything is told; the round counts as read once the name is shown. */
export function forward(s: Saved): Saved {
  if (!s.now) return s;
  if (s.now.step === 'read') return { ...s, now: { ...s.now, step: 'signs' } };
  return { ...s, now: { ...s.now, step: 'reveal' }, read: { ...s.read, [s.now.id]: s.now.picks } };
}
export const leave = (s: Saved): Saved => ({ ...s, now: null });
export const nextRound = (doc: SpotDoc, s: Saved): Round | null => doc.rounds.find(r => !s.read[r.id] && r.id !== s.now?.id) ?? null;
export const readRounds = (doc: SpotDoc, s: Saved): Round[] => doc.rounds.filter(r => s.read[r.id]);
