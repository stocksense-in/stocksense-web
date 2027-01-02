// Themes: niche areas of the market, each company placed there by its own filing (backend/stocksense/themes.py).
// How the page groups companies and words what it knows. Pure functions, tested in lib/themes.test.ts.
import type { QuietAndBusy, ThemeCompany, ThemeOrder, TypicalPe } from './api';

export { themeHref, themeId } from './links.ts';

export type SizeGroup = 'small' | 'mid' | 'large' | 'unknown';
export const GROUP_WORDS: Record<SizeGroup, { title: string; sub: string }> = {
  small: { title: 'Small companies', sub: 'Worth under ₹30,000 crore.' },
  mid: { title: 'Mid-sized companies', sub: 'Worth ₹30,000 crore to ₹1 lakh crore.' },
  large: { title: 'Large companies', sub: 'Worth ₹1 lakh crore or more. This theme is often one part of what they do.' },
  unknown: { title: 'Size not known', sub: 'We have no market value for these today.' },
};

/** Smallest first, by size (`sizeOf` in lib/screens.ts). Empty groups are left out. */
export function sizeGroups<T extends Pick<ThemeCompany, 'stock'>>(members: T[], sizeOf: (cap: number | null) => Exclude<SizeGroup, 'unknown'> | null): { size: SizeGroup; members: T[] }[] {
  const sorted = [...members].sort((a, b) => (a.stock.market_cap ?? Infinity) - (b.stock.market_cap ?? Infinity));
  return (['small', 'mid', 'large', 'unknown'] as const)
    .map(size => ({ size, members: sorted.filter(m => (sizeOf(m.stock.market_cap) ?? 'unknown') === size) }))
    .filter(g => g.members.length > 0);
}

// ── how much of the company the theme is ────────────────────────────────────

/** `most`: it states half its sales or more. `some`: it states less. `near`: not stated, but its industry is close to the
 *  theme. `side`: not stated, and its industry is another one, or it states under a tenth. */
export type Part = 'most' | 'some' | 'near' | 'side';
const PARTS: Part[] = ['most', 'some', 'near', 'side'];
export const HALF = 50, TENTH = 10; // % of sales

export function partOf(m: Pick<ThemeCompany, 'share' | 'near' | 'mixed'>): Part {
  if (m.share !== null && m.mixed) return m.near && m.share >= TENTH ? 'near' : 'side';
  if (m.share !== null) return m.share >= HALF ? 'most' : m.share >= TENTH ? 'some' : 'side';
  return m.near ? 'near' : 'side';
}

/** Companies with more of their business in the theme first, as far as they say; the order within a part is kept.
 *  It says how much a company belongs here, not how good it is. */
export function byPart<T extends Pick<ThemeCompany, 'share' | 'near' | 'mixed'>>(members: T[]): T[] {
  return PARTS.flatMap(p => members.filter(m => partOf(m) === p));
}

export const PART_WORDS: Record<Part, { label: string; short: string }> = {
  most: { label: 'Say it is half their sales or more', short: 'Half or more' },
  some: { label: 'State a figure under half, though more may be listed under other names', short: 'A stated part' },
  near: { label: 'Don’t say how much, but their industry is close to it', short: 'Not stated, close industry' },
  side: { label: 'Mainly in another industry, or say it is under a tenth', short: 'Probably a side business' },
};

/** What a group of companies has in common with the theme, and the sentence that follows from it. */
export function partCounts(members: Pick<ThemeCompany, 'share' | 'near' | 'mixed'>[]): { rows: { part: Part; count: number }[]; text: string } {
  const count = (p: Part) => members.filter(m => partOf(m) === p).length;
  const rows = PARTS.map(part => ({ part, count: count(part) })).filter(r => r.count > 0);
  const all = members.length, side = count('side'), stated = members.filter(m => m.share !== null && !m.mixed).length;
  const say = stated === 0 ? 'None of them states how much of its sales comes from this.' : `Only ${stated} of ${all} ${stated === 1 ? 'states' : 'state'} how much of ${stated === 1 ? 'its' : 'their'} sales comes from this.`;
  if (all === 0) return { rows, text: '' };
  if (stated > all / 2) return { rows, text: `${stated} of ${all} state how much of their sales comes from this.` };
  return { rows, text: side * 3 >= all ? `${say} For ${side} it is probably a side of the business, so good news for the theme may change little for them.` : say };
}

/** "The order of 19 Jun 2026 is worth about 5% of a year’s sales" */
export function orderWords(o: ThemeOrder | null | undefined): string | null {
  if (!o) return null;
  const part = o.of_sales < 1 ? 'less than 1% of' : o.of_sales < 95 ? `about ${Math.round(o.of_sales)}% of` : o.of_sales < 150 ? 'about as much as' : `about ${o.of_sales < 950 ? Number((o.of_sales / 100).toFixed(1)) : Math.round(o.of_sales / 100)} times`;
  return `The order filed on ${filedOn(o.date)} is worth ${part} a year of its sales${o.of_sales >= 50 ? '. Work this large is delivered over years' : ''}`;
}

// ── what has gone wrong with companies like these ───────────────────────────

const inHundred = (p: number) => `${Math.round(p)} in 100`;

/** How many of these companies have lost half their price or more, from a high, in the last five years. Null when we know
 *  the history of fewer than five. */
export function fallWords(members: Pick<ThemeCompany, 'trading'>[]): string | null {
  const falls = members.flatMap(m => (m.trading?.fall ? [m.trading.fall] : []));
  if (falls.length < 5) return null;
  const half = falls.filter(f => f.pct <= -50), still = half.filter(f => !f.back_date).length;
  if (!half.length) return `None of the ${falls.length} small companies here with a price history has fallen by half in the last five years. That doesn’t mean they can’t.`;
  const back = still === 0 ? 'All of those have been back at that price since.' : still === half.length ? 'None of those has been back at that price since.' : `${still} of those ${still === 1 ? 'hasn’t' : 'haven’t'} been back at that price since.`;
  return `${half.length} of the ${falls.length} small companies here with a price history ${half.length === 1 ? 'has' : 'have'} fallen by half or more from a high in the last five years. ${back}`;
}

/** The same question over many years and every share, little traded against most traded. */
export function oddsWords(o: QuietAndBusy | null | undefined): string | null {
  if (!o || o.quiet.cases < 1000 || o.busy.cases < 1000) return null;
  return `Since ${o.since.slice(0, 4)}, of the shares outside the ${(o.quiet.from - 1).toLocaleString('en-IN')} most traded, about ${inHundred(o.quiet.halved)} had lost half their price or more ${o.years === 3 ? 'three' : o.years} years later, and ${inHundred(o.quiet.stopped)} no longer traded (some because they merged). Of the ${o.busy.to} most traded: ${inHundred(o.busy.halved)} and ${inHundred(o.busy.stopped)}.`;
}

// ── how much of someone's own money ─────────────────────────────────────────

export interface OwnMoney {
  /** Everything they are investing, after an emergency fund. */
  amount: number;
  /** inCompanies() in lib/goals.ts: what a whole plan puts in companies they pick, and why when that is nothing. */
  plan: { rupees: number; why: 'soon' | 'time' | 'risk' | 'size' | null };
  /** sizing() in lib/profile.ts over plan.rupees. */
  each: { holdings: number; perStock: number };
  /** RULES in lib/profile.ts for their answer on risk. */
  rules: { caps: readonly string[]; minCap: number };
  /** The least that is worth its charges in one company: MIN_POSITION in lib/profile.ts. */
  least: number;
  /** The amount from which the plan holds any company; null when no amount does. */
  from: number | null;
  /** The small companies on the page, and how many of them are worth less than rules.minCap. */
  small: number; tooSmall: number;
}
export interface MoneyAnswer { head: string; text: string[]; /** Rupees for one small company; null when the answer is none. */ each: number | null }

const rs = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
const near100 = (v: number) => Math.round(v / 100) * 100;
const share = (part: number, whole: number) => `${Math.max(1, Math.round((100 * part) / whole))}%`;

/** How much of this money one small company could be, by the rules the plan and the picks already use. */
export function moneyAnswer(m: OwnMoney): MoneyAnswer {
  const none = (head: string, ...text: string[]): MoneyAnswer => ({ head, text, each: null });
  const { why } = m.plan;
  if (why === 'soon') return none('Nothing in shares at all', 'You may need this within three years. Shares can fall by a third and take years to come back, so a plan here keeps such money out of them.');
  if (why === 'time') return none('Nothing in a single company', 'With under five years, one bad company may not leave you time to recover. The part of the plan in shares stays in funds.');
  if (why === 'risk') return none('Nothing in a single company', 'You said you’d sell to stop a loss. One small company can fall much further than a fund, often for no clear reason, so a plan here uses funds only.');
  if (why === 'size') {
    const one = m.amount <= m.least ? `One company takes about ${rs(m.least)} to be worth the charges. ${m.amount < m.least ? 'That is more than you have.' : 'That is all you have.'}`
      : `One company takes about ${rs(m.least)} to be worth the charges. That is ${share(m.least, m.amount)} of your ${rs(m.amount)}, in one place. If its price halved, you’d be down ${rs(m.least / 2)}.`;
    const from = m.from === null ? '' : ` A plan here starts to hold single companies at about ${rs(m.from)}${m.rules.caps.includes('small') ? '' : ', and then only mid-sized and large ones'}.`;
    return none('Nothing in a single company yet', one, `A fund spreads the same money over 50 companies or more.${from}`);
  }
  const total = near100(m.plan.rupees), each = near100(m.each.perStock), n = m.each.holdings;
  if (!m.rules.caps.includes('small')) {
    return none('Nothing in a small company', `Of ${rs(m.amount)}, a plan here puts up to ${rs(total)} in ${n} companies you pick, about ${rs(each)} each. For someone who’d wait out a fall it keeps to mid-sized and large ones.`,
      'Small companies come in only for someone who’d add more after a fall by a third. That’s no reason to change your answer: it is about what you’d really do.');
  }
  const few = m.tooSmall === 0 ? '' : ` It also leaves out companies worth under ${rs(m.rules.minCap)} crore, which can be hard to sell. That is ${m.tooSmall === m.small ? (m.small === 1 ? 'the only small one' : `all ${m.small} small ones`) : `${m.tooSmall} of the ${m.small} small ones`} here.`;
  return { head: `At most about ${rs(each)}, ${share(each, m.amount)} of your money`, each,
    text: [`Of ${rs(m.amount)}, a plan here puts up to ${rs(total)} in companies you pick, split over ${n}, and the rest in funds. If one of them lost everything, the other ${share(m.amount - each, m.amount)} would still be there.`,
      `That is a limit, not a target, and it counts all ${n}, not ${n} from this theme: companies in one theme tend to fall together.${few}`] };
}

const pct = (n: number) => `${n < 10 ? Number(n.toFixed(1)) : Math.round(n)}%`;

/** How much of the business the theme is: the filing's own figure, or a plain "not stated". */
export function shareWords(m: Pick<ThemeCompany, 'share' | 'near' | 'mixed' | 'evidence'> & { stock: { industry: string | null } }): { main: string; sub: string } {
  if (m.share !== null) {
    const from = m.evidence.find(e => e.kind === 'only' || e.kind === 'sales');
    if (from?.kind === 'only') return m.mixed ? { main: 'Part of the one business it reports', sub: 'Other things are in the same name, and it gives no figure for this alone' }
      : { main: 'The one business it reports', sub: 'It files no split of its sales, so small parts of other work may be in it' };
    if (m.mixed) return { main: `At most ${pct(m.share)} of sales`, sub: 'Other things are in the same line, and it gives no figure for this alone' };
    if (from && !from.source.startsWith('Annual')) return { main: `At least ${pct(m.share)} of sales`, sub: 'From the split of sales filed with its results. More may be under other names' };
    // An annual report lists products line by line, and only lines that are clearly the theme are added up.
    const report = !m.evidence.some(e => e.kind === 'share' && e.source.startsWith('Earnings call'));
    return report
      ? { main: `At least ${pct(m.share)} of sales`, sub: 'Products its annual report names for this. More may be listed under other names' }
      : { main: `About ${pct(m.share)} of sales`, sub: 'Said in an earnings call, for the period it covers' };
  }
  const industry = m.stock.industry;
  if (m.near) return { main: 'Share of sales not stated', sub: industry ? `Its industry is close to this: ${industry}` : '' };
  return { main: 'Share of sales not stated', sub: industry ? `This may be only a part of what it does. Its industry: ${industry}` : 'This may be only a part of what it does' };
}

/** The same for a narrow column. Null when no figure is stated. */
export function shareShort(m: Pick<ThemeCompany, 'share' | 'mixed' | 'evidence'>): { main: string; sub: string } | null {
  if (m.share === null) return null;
  if (m.evidence.some(e => e.kind === 'only')) return m.mixed ? { main: 'Part of it', sub: 'its one reported business' } : { main: 'All', sub: 'its one reported business' };
  const call = m.evidence.some(e => e.kind === 'share' && e.source.startsWith('Earnings call'));
  return { main: `${m.mixed ? 'At most ' : call ? '' : 'At least '}${Math.round(m.share)}%`, sub: 'of its sales' };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "20 Feb 2025" */
export function filedOn(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** A note when the newest filing is over a year old: the company may have moved on. */
export function oldNews(latest: string, today: string): string | null {
  const age = (Date.parse(today) - Date.parse(latest.slice(0, 10))) / 86_400_000;
  return age > 365 ? `The newest filing that shows this is from ${filedOn(latest)}. Check that it still does it` : null;
}

export const KIND_WORDS: Record<string, string> = { order: 'Work it won', making: 'What it made or opened', share: 'Its share of sales', says: 'What it told investors', sales: 'Its split of sales', only: 'The one business it reports', does: 'What it says it does' };

/** What the theme costs today against every company we cover. Null when too few companies have a P/E. */
export function priceWords(theme: TypicalPe, market: TypicalPe): { head: string; text: string } | null {
  if (theme.median === null || !market.median) return null;
  const ratio = theme.median / market.median;
  const out = theme.without ? ` ${theme.without} more ${theme.without === 1 ? 'has' : 'have'} no P/E, usually because of a loss.` : '';
  const from = `This is the middle one of ${theme.counted} companies here, and of ${market.counted.toLocaleString('en-IN')} in the whole market.${out}`;
  if (ratio >= 1.15) {
    return { head: ratio >= 1.8 ? `About ${ratio.toFixed(ratio >= 3 ? 0 : 1)} times the market’s price for a rupee of profit` : 'Dearer than the market',
      text: `Buyers already expect these profits to grow faster than others. If they only grow as fast, the price can fall even when nothing goes wrong. ${from}` };
  }
  if (ratio <= 0.87) return { head: 'Cheaper than the market', text: `That isn’t a bargain by itself. It often means buyers doubt the profits will last. ${from}` };
  return { head: 'Priced about like the market', text: `Buyers aren’t paying extra for the theme as a whole, but single companies differ a lot, so look at each one’s own P/E. ${from}` };
}

/** "24 companies, 21 of them small" */
export function countWords(companies: number, smaller: number): string {
  const all = `${companies} ${companies === 1 ? 'company' : 'companies'}`;
  return smaller === 0 ? all : smaller === companies ? `${all}, all small` : `${all}, ${smaller} of them small`;
}
