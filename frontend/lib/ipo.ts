// Joins the IPO board (NSE: dates, price, bids) with the prospectuses read from SEBI's register, and puts what was
// found into words. Pure, with only type imports: tested in lib/ipo.test.ts.
import type { Ipo, IpoBoard, IpoPipeline, Listing, PipelineIssue } from './api';

/**
 * A company name reduced to what two registers should agree on: case, punctuation, spacing and the legal ending
 * ("Limited", "Ltd", or SEBI's cut-off "Limite") are ignored. Every other word counts, so "Eco Fuel (India) Limited"
 * and "Eco Fuel Limited" stay different companies.
 */
export function companyKey(name: string): string {
  const words = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[’'`.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
  if (words[0] === 'the' && words.length > 1) words.shift();
  if (words.length > 1 && /^(limited|limite|limit|limi|ltd)$/.test(words[words.length - 1])) words.pop();
  if (words.length > 1 && /^(private|pvt)$/.test(words[words.length - 1])) words.pop();
  return words.join('');
}

/** SEBI's register cuts some names short ("… Limite"); this finishes the last word. */
export const fullName = (name: string): string => name.replace(/\blimi(t|te)?$/i, m => (m === m.toUpperCase() ? 'LIMITED' : 'Limited'));

export type Stage = 'open' | 'coming' | 'filed' | 'listed';

/** One company selling shares, from whichever source knows it. */
export interface IpoEntry {
  /** The NSE symbol, or for a filing that has none yet, its name in lower case ("hotelpolotowers"). */
  id: string;
  name: string;
  sme: boolean;
  stage: Stage;
  ipo: Ipo | null;
  issue: PipelineIssue | null;
  listing: Listing | null;
}

const NAMED = 4; // a shorter key is too little to be sure two names are one company

/** The newest filing for a company, or null when no name matches exactly. */
export function issueFor(name: string, issues: PipelineIssue[]): PipelineIssue | null {
  const key = companyKey(name);
  if (key.length < NAMED) return null;
  return issues.filter(i => companyKey(i.company) === key).sort((a, b) => b.filed.localeCompare(a.filed))[0] ?? null;
}

/** Everything the page lists or can open. SME issues are never matched: their prospectuses aren't in the pipeline. */
export function ipoEntries(board: IpoBoard | null, pipeline: IpoPipeline | null, listings: Listing[] | null, today: string): IpoEntry[] {
  const issues = pipeline?.issues ?? [];
  const used = new Set<PipelineIssue>();
  const take = (name: string, sme: boolean) => {
    const issue = sme ? null : issueFor(name, issues);
    if (issue) used.add(issue);
    return issue;
  };
  const onBoard = (stage: Stage) => (ipo: Ipo): IpoEntry => {
    const sme = ipo.board === 'sme';
    return { id: ipo.symbol, name: ipo.name, sme, stage, ipo, issue: take(ipo.name, sme), listing: null };
  };
  const byDate = (pick: (i: Ipo) => string | null) => (a: Ipo, b: Ipo) => (pick(a) ?? '9999').localeCompare(pick(b) ?? '9999');
  const open = [...(board?.open ?? [])].sort(byDate(i => i.closes)).map(onBoard('open'));
  const coming = [...(board?.upcoming ?? [])].sort(byDate(i => i.opens)).map(onBoard('coming'));

  const seen = new Set([...open, ...coming].map(e => companyKey(e.name)));
  const rest: IpoEntry[] = [];
  for (const issue of issues) {
    const key = companyKey(issue.company);
    if (used.has(issue) || seen.has(key)) continue;
    seen.add(key); // an older filing by the same company adds nothing
    const listing = (listings ?? []).find(l => l.board !== 'sme' && companyKey(l.name) === key) ?? null;
    const over = !!listing || !!issue.symbol || (!!issue.closes && issue.closes < today);
    rest.push({ id: key, name: listing?.name ?? fullName(issue.company), sme: false, stage: over ? 'listed' : 'filed', ipo: null, issue, listing });
  }
  return [...open, ...coming, ...rest];
}

/** The entry an address names: /ipo?i=SUPREET, or /ipo?i=hotelpolotowers for one without a symbol. */
export function findEntry(entries: IpoEntry[], id: string | null | undefined): IpoEntry | null {
  if (!id) return null;
  return entries.find(e => e.id === id) ?? entries.find(e => e.ipo && e.id === id.toUpperCase())
    ?? entries.find(e => e.issue && companyKey(e.name) === id) ?? null; // a filing's address, once NSE has given it a symbol
}

export const ipoHref = (id: string): string => `/ipo?i=${encodeURIComponent(id)}`;

export interface Found { state: 'unchecked' | 'flags' | 'clear'; text: string }

/** What the check found, in a few words. An unread prospectus is never reported as clear. */
export function foundIn(issue: Pick<PipelineIssue, 'pages' | 'flags'> | null): Found {
  if (!issue || !issue.pages) return { state: 'unchecked', text: 'Prospectus not checked' };
  const n = issue.flags.length;
  return n ? { state: 'flags', text: `${n} ${n === 1 ? 'thing' : 'things'} to read closely` } : { state: 'clear', text: 'Nothing serious found' };
}

const DAY = 86_400_000;
const at = (d: string) => Date.parse(d + 'T00:00:00Z');
export const shortDay = (d: string): string => new Date(at(d)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const near = (d: string, today: string) => ({ 0: 'today', 1: 'tomorrow' } as Record<number, string>)[Math.round((at(d) - at(today)) / DAY)] ?? shortDay(d);

/** "Closes tomorrow", "Opens 28 Dec". `today` is the date in India, YYYY-MM-DD. */
export function whenText(e: IpoEntry, today: string): string {
  if (e.stage === 'open') return e.ipo?.closes ? (e.ipo.closes < today ? `Closed ${shortDay(e.ipo.closes)}` : `Closes ${near(e.ipo.closes, today)}`) : 'Open now';
  if (e.stage === 'coming') return e.ipo?.opens ? `Opens ${near(e.ipo.opens, today)}` : 'Dates to come';
  if (e.stage === 'listed') return e.listing ? `Listed ${shortDay(e.listing.listed)}` : 'No longer open';
  if (e.issue?.opens && e.issue.opens >= today) return `Opens ${near(e.issue.opens, today)}`;
  return e.issue ? `Filed ${shortDay(e.issue.filed)}` : '';
}

/** "15 times", "0.24 times": how often over the shares on offer have been asked for. */
export function timesText(v: number): string {
  const n = v >= 10 ? Math.round(v) : v >= 1 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100;
  return `${n.toLocaleString('en-IN')} ${n === 1 ? 'time' : 'times'}`;
}

// ── Applying ──

const LOT_LOW = 10_000, LOT_HIGH = 15_000; // SEBI's range for the smallest main board application

/** How many shares the smallest main board application can hold at this price, or null for a price that leaves no whole range. */
export function lotShares(price: number | null): [number, number] | null {
  if (!price || price <= 0) return null;
  const low = Math.ceil(LOT_LOW / price), high = Math.floor(LOT_HIGH / price);
  return low >= 1 && high >= low ? [low, high] : null;
}

/** The days after an issue closes, by SEBI's timetable: shares allotted on the first trading day after, money freed on
 *  the second, trading on the third. `shut` says whether the exchange is closed on a date. */
export function timetable(closes: string, shut: (date: string) => boolean): { allotted: string; freed: string; trades: string } {
  const days: string[] = [];
  for (let t = at(closes) + DAY; days.length < 3; t += DAY) {
    const d = new Date(t), date = d.toISOString().slice(0, 10);
    if (d.getUTCDay() % 6 && !shut(date)) days.push(date);
  }
  return { allotted: days[0], freed: days[1], trades: days[2] };
}

/** What the bids so far say about a small investor's chance. `times` is how often over their share was asked for. */
export function chanceText(times: number | null): string | null {
  if (times === null || times <= 0) return null;
  if (times <= 1) return 'So far small investors have asked for no more than their share, so everyone who applied correctly would get what they asked for.';
  const n = times < 1.5 ? null : Math.round(times);
  return `${n ? `If everyone had asked for one lot, about 1 in ${n.toLocaleString('en-IN')} would get any.` : 'There aren’t enough shares for every bid.'} Many people ask for more than one lot, so the real chance is better than that. In an example in SEBI’s rules, the shares were asked for 9 times over and 7 in 8 people still got a lot.`;
}

// ── What to find out before applying ──

export type QuestionId = 'money' | 'profit' | 'debt' | 'law' | 'accounts';
export interface Question { id: QuestionId; ask: string; why: string; look: string; /** The check's rules that bear on it. */ rules: string[]; /** What to say when none of the rules found anything. */ none: string; /** What we never read. */ gap?: string }

/** Five questions, each with the chapter that answers it. Between them they cover every rule of the prospectus check. */
export const QUESTIONS: Question[] = [
  { id: 'money', ask: 'Who gets the money?', why: 'Money for new shares can build the business. Money for old shares goes to people who are leaving, at least partly.', look: 'Objects of the Offer', rules: ['offer-for-sale', 'general-corporate-purposes'], none: 'Our check saw nothing to warn of in who sells and what the money is for.' },
  { id: 'profit', ask: 'Does it make a profit, and from whom?', why: 'Read three years, not the last one alone. A company often looks its best just before it sells shares.', look: 'Restated Financial Information', rules: ['losses', 'negative-cash-flow', 'customer-concentration', 'supplier-concentration'], none: 'Our check saw no losses, no cash draining away and no heavy reliance on a few customers or suppliers.' },
  { id: 'debt', ask: 'What does it owe?', why: 'Interest is paid before owners get anything. Compare the loans with a year’s profit.', look: 'Financial Indebtedness', rules: ['promoter-pledge'], none: 'Our check saw no shares pledged by the founders.', gap: 'Our check doesn’t add up a company’s loans.' },
  { id: 'law', ask: 'Is it in court, or in trouble with a regulator?', why: 'Every large company has some cases. What matters is their size beside its net worth, and who is accused.', look: 'Outstanding Litigation and Material Developments', rules: ['criminal-proceedings', 'litigation', 'regulatory-action'], none: 'Our check saw no criminal case, large lawsuit or action by a regulator.' },
  { id: 'accounts', ask: 'Can you rely on the accounts?', why: 'Look for an auditor who objected, and for big dealings with firms the owners also control.', look: 'Risk Factors', rules: ['auditor-remarks', 'related-party'], none: 'Our check saw no objection from the auditor and no large dealings with related firms.' },
];

export type Seller = 'company' | 'owners' | 'both';
export const SELLER: Record<Seller, string> = {
  company: 'All of it goes to the company, which is selling new shares.',
  owners: 'All of it goes to owners who are selling their shares. The company gets none.',
  both: 'Some goes to the company for new shares, and some to owners who are selling theirs.',
};

export interface Answer { question: Question; seller: string | null; flags: PipelineIssue['flags']; minor: string[]; /** What the prospectus says where there is nothing to warn of. */ notes: string[]; /** What we couldn't read, so nobody takes our silence for a clean answer. */ unread: string | null; /** Every one of its rules ran and found nothing. */ clear: boolean }

/** What to read closely, apart from a smaller sale by the owners, which is told but is nothing to warn of. */
export function toRead<F extends { id: string; severity: string }>(flags: F[]): { serious: F[]; ownersSold: boolean } {
  return { serious: flags.filter(f => f.severity !== 'low'), ownersSold: flags.some(f => f.id === 'offer-for-sale' && f.severity === 'low') };
}

const UNREAD: Record<string, string> = {
  'offer-for-sale': 'who is selling the shares', losses: 'the profit of each year', 'criminal-proceedings': 'the table of cases', litigation: 'the table of cases',
  'customer-concentration': 'the share of the largest customers', 'supplier-concentration': 'the share of the largest suppliers',
};

/** "We couldn't read the table of cases, so look for it yourself." */
export function unreadText(ids: string[]): string | null {
  const what = [...new Set(ids.map(i => UNREAD[i]).filter(Boolean))];
  return what.length ? `We couldn’t read ${what.length > 1 ? `${what.slice(0, -1).join(', ')} or ${what[what.length - 1]}` : what[0]}, so look yourself.` : null;
}

/** What is known about each question for one issue. An unread prospectus, or an older file without the details, gives no "clear". */
export function answers(issue: PipelineIssue | null, seller: string | null | undefined): Answer[] {
  const read = issue?.pages ? issue : null;
  const ids = new Set(read?.clear_ids ?? []);
  // NSE says owners are selling: the check having missed the amounts isn't a finding.
  const ownersSell = seller === 'owners' || seller === 'both';
  if (ownersSell) ids.delete('offer-for-sale');
  const notes = (rule: string) => (ownersSell || seller === 'company') && rule === 'offer-for-sale' ? [] : read?.notes?.[rule] ? [read.notes[rule]] : []; // NSE's word stands above already
  return QUESTIONS.map(q => ({
    question: q,
    seller: q.id === 'money' && seller && seller in SELLER ? SELLER[seller as Seller] : null,
    flags: (read?.flags ?? []).filter(f => q.rules.includes(f.id)).sort((a, b) => Number(b.severity === 'high') - Number(a.severity === 'high')),
    minor: (read?.minor ?? []).filter(m => q.rules.includes(m.id)).map(m => m.summary),
    notes: q.rules.flatMap(notes),
    unread: unreadText((read?.unread_ids ?? []).filter(r => q.rules.includes(r) && !(r === 'offer-for-sale' && seller))),
    clear: q.rules.every(r => ids.has(r)),
  }));
}
