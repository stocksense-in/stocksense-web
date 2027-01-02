// Global search: companies by name or symbol, pages by name, and the terminal shortcuts of the classic
// command bar ("INFY FA" opens Infosys's financials). Same codes as components/ui/CommandBar.tsx, which
// stays as it is; lib/commands.test.ts fails if a code there is missing here. Pure.
import type { StockOut } from './api';
import type { CompanyTab } from './company';
import type { LessonName } from './courseOutline';
import type { MetricKey, Page } from './types';

export interface PageCommand { page: Page; codes: string[]; label: string; words: string }

export const PAGE_COMMANDS: PageCommand[] = [
  { page: 'dashboard', codes: ['DASH', 'HOME', 'WL'], label: 'Home', words: 'dashboard market today watchlist indices nifty sensex' },
  { page: 'analysis', codes: ['ANA', 'STOCK'], label: 'Stock analysis', words: 'company share score' },
  { page: 'screener', codes: ['EQS', 'SCR'], label: 'Find stocks by numbers', words: 'screener filter stocks screen explore' },
  { page: 'ipo', codes: ['IPO'], label: 'IPOs open and coming', words: 'analyser new issue listing subscription' },
  { page: 'funds', codes: ['MF', 'FUND'], label: 'Mutual funds', words: 'nav index equity debt hybrid elss' },
  { page: 'etf', codes: ['ETF', 'ETFS'], label: 'ETFs', words: 'exchange traded fund niftybees goldbees gold silver nasdaq bees premium discount nav inav index demat' },
  { page: 'goals', codes: ['GOAL', 'SIP'], label: 'Plan for a goal', words: 'goals planner sip retirement education monthly' },
  { page: 'invest', codes: ['INVEST'], label: 'Invest an amount', words: 'lump sum split allocate money' },
  { page: 'profile', codes: ['PROF'], label: 'My profile', words: 'investment risk horizon capital' },
  { page: 'checkup', codes: ['CHECK'], label: 'What I own', words: 'portfolio check-up checkup holdings diversification' },
  { page: 'premium', codes: ['NICHE'], label: 'Stocks that fit my profile', words: 'niche shortlist premium' },
  { page: 'themes', codes: ['THEME'], label: 'Themes', words: 'niche defence railways solar wind ev battery batteries power grid transformers data centres water cables pharma roads electronics chemicals sugar ethanol hospitals hotels exchanges funds sector small companies' },
  { page: 'work', codes: ['WORK', 'MAKES'], label: 'Find companies by what they do', words: 'who makes makers manufacturers products business work industry niche sells supplies find by work' },
  { page: 'tip', codes: ['TIP'], label: 'Check a tip', words: 'whatsapp telegram message friend scam fraud operator guaranteed multibagger target price video advice sebi' },
  { page: 'changes', codes: ['CHANGED', 'NEW'], label: 'What changed', words: 'news results filings dividends portfolio since last visit updates' },
  { page: 'compare', codes: ['COMPARE', 'VS'], label: 'Compare companies', words: 'side by side versus difference peers' },
  { page: 'paper', codes: ['PT'], label: 'Practice trading', words: 'paper practise portfolio virtual simulator' },
  { page: 'course', codes: ['COURSE', 'START'], label: 'Learn to invest', words: 'course lessons beginner start' },
  { page: 'learn', codes: ['LEARN', 'HELP'], label: 'Learn the metrics', words: 'pe roe debt margin healthy range' },
  { page: 'crash', codes: ['CRASH'], label: 'Live through a crash', words: 'fall panic selling simulator market history hold' },
  { page: 'spot', codes: ['SPOT'], label: 'Could you have seen it coming?', words: 'read results spot trouble warning signs debt interest pledge cash loss insolvency exercise' },
  { page: 'order', codes: ['ORDER'], label: 'Your first real order', words: 'broker buy share market limit delivery intraday demat contract note rehearse' },
  { page: 'sell', codes: ['SELL'], label: 'Before you sell', words: 'sell selling exit redeem redemption withdraw money out profit loss capital gains tax stcg ltcg fifo exit load settlement t+1 dp charge circuit book profit get even' },
  { page: 'sip', codes: ['FIRSTSIP'], label: 'Your first SIP, rehearsed', words: 'sip mutual fund kyc mandate direct regular nav cut-off units statement cas pause stop redeem exit load start buy rehearse' },
  { page: 'geo', codes: ['GEO'], label: 'World news', words: 'geopolitics engine crude oil war rupee' },
  { page: 'rhp', codes: ['RHP'], label: 'Check a prospectus', words: 'scanner drhp rhp red flags upload pdf' },
  { page: 'how', codes: ['HOW'], label: 'How it works', words: 'method sources data score weights tested accuracy trust yahoo amfi nse expense ratio holdings' },
  { page: 'about', codes: ['ABOUT'], label: 'About StockSense', words: 'who money paid adverts sponsored contact' },
];

export const COMPANY_COMMANDS: { tab: CompanyTab; codes: string[]; label: string }[] = [
  { tab: 'score', codes: ['', 'DES', 'SCORE'], label: 'Score breakdown' },
  { tab: 'checklist', codes: ['BUY'], label: 'Before you buy' },
  { tab: 'financials', codes: ['FA'], label: 'Financials' },
  { tab: 'holders', codes: ['HDS'], label: 'Holders' },
  { tab: 'dividends', codes: ['DVD'], label: 'Dividends' },
  { tab: 'events', codes: ['EV', 'EVTS'], label: 'Filings and insider trades' },
  { tab: 'calls', codes: ['CALL', 'CC'], label: 'Earnings call' },
  { tab: 'peers', codes: ['RV', 'PEERS'], label: 'Peers' },
  { tab: 'news', codes: ['N', 'NEWS'], label: 'News' },
];

export interface Parsed {
  text: string;
  /** What to ask the company search for. */
  term: string;
  /** The company page asked for ("INFY FA"), the first word being the company. */
  tabs: { tab: CompanyTab; label: string }[];
}

/** Splits "INFY FA" into a company and a page; "HDFC BANK" stays one name. */
export function parseCommand(text: string): Parsed {
  const clean = text.trim().replace(/\s+/g, ' ');
  const words = clean.toUpperCase().split(' ');
  const last = words[words.length - 1];
  const named = words.length > 1 ? COMPANY_COMMANDS.filter(c => c.codes.some(x => x !== '' && x === last)) : [];
  if (named.length) return { text: clean, term: words.slice(0, -1).join(' '), tabs: named };
  return { text: clean, term: clean.toUpperCase(), tabs: [COMPANY_COMMANDS[0]] };
}

/** Pages whose code or name starts with the text, then those it describes. */
export function matchPages(text: string): PageCommand[] {
  const q = text.trim().toLowerCase();
  if (!q) return PAGE_COMMANDS;
  const starts = (s: string) => s.toLowerCase().split(/[\s-]+/).some(w => w.startsWith(q)) || s.toLowerCase().startsWith(q);
  const strong = PAGE_COMMANDS.filter(p => p.codes.some(c => c.toLowerCase().startsWith(q)) || starts(p.label));
  const weak = q.length < 3 ? [] : PAGE_COMMANDS.filter(p => !strong.includes(p) && starts(p.words));
  return [...strong, ...weak];
}

/** Lessons with every word typed in their title or their search words ("when to sell", "exit load"), titles first. */
export function matchLessons<L extends LessonName>(text: string, lessons: L[]): L[] {
  const asked = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (asked.join('').length < 3) return [];
  const has = (s: string) => { const words = s.toLowerCase().split(/[^a-z0-9]+/); return asked.every(a => words.some(w => w.startsWith(a))); };
  const named = lessons.filter(l => has(l.title));
  return [...named, ...lessons.filter(l => !named.includes(l) && has(`${l.title} ${l.words ?? ''}`))];
}

/** What people type for the metrics with a page of their own. */
const METRIC_WORDS: Record<MetricKey, string> = {
  pe: 'p e pe p/e ratio price to earnings multiple valuation expensive cheap', roe: 'roe return on equity', de: 'd e de debt to equity ratio loans borrowing leverage',
  margin: 'net profit margin', promoter: 'promoter promoters holding stake pledge pledged shareholding', cagr: 'revenue sales growth cagr',
};
/** Metrics with every word typed among theirs: "pe ratio", "what is a good roe". */
export function matchMetrics(text: string): MetricKey[] {
  const small = new Set(['what', 'is', 'a', 'an', 'the', 'good', 'of', 'in', 'india', 'high', 'low', 'meaning']);
  const asked = text.toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !small.has(w));
  if (asked.join('').length < 2) return [];
  return (Object.keys(METRIC_WORDS) as MetricKey[]).filter(k => { const words = METRIC_WORDS[k].split(/[ /]/); return asked.every((a, i) => words.some(w => (i === 0 && a.length < 3 ? w === a : w.startsWith(a)))); });
}

/** Companies with an exact symbol first, otherwise in the API's order. */
export function rankCompanies(found: StockOut[], term: string): StockOut[] {
  const t = term.toUpperCase();
  return [...found].sort((a, b) => Number(b.symbol === t) - Number(a.symbol === t));
}
