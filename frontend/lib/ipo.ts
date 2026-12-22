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
