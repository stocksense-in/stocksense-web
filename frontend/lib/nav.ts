// Where each page lives, and how the new interface groups them. The classic sidebar keeps its own list
// (NAV_ITEMS in lib/constants.ts). Page names are in lib/commands.ts.
// Pure, tested in lib/nav.test.ts.
import type { Page } from './types';

export const PATHS: Record<Page, string> = {
  dashboard: '/dashboard', analysis: '/analysis', ipo: '/ipo', paper: '/paper-trading', rhp: '/rhp-analyser',
  geo: '/geopolitics-engine', screener: '/screener', premium: '/premium', profile: '/profile', goals: '/goals',
  funds: '/funds', learn: '/learn', course: '/course', invest: '/invest', checkup: '/checkup', compare: '/compare', crash: '/crash', spot: '/spot-the-trouble', order: '/first-order', sip: '/first-sip', sell: '/sell', changes: '/what-changed', themes: '/themes', etf: '/etfs', work: '/find-by-work', tip: '/tip-check',
  how: '/how-it-works', about: '/about',
};

/** The address of a page; `query` is a ready query string such as "?s=INFY". */
export const pageHref = (page: Page, query = ''): string => PATHS[page] + query;

/** One line on what each page is for: under its title and in search. */
export const NAV_BLURBS: Record<Page, string> = {
  dashboard: 'The market today, your watchlist and your next step',
  analysis: 'A company’s figures, filings and score, explained',
  ipo: 'New issues, with each prospectus read for red flags',
  screener: 'Filter NSE’s main-board companies by their numbers',
  goals: 'What a goal will cost and the monthly SIP to reach it',
  invest: 'How to split a sum you have, step by step',
  funds: 'Every direct-plan fund against its category',
  profile: 'Your amount, time and comfort with risk',
  checkup: 'How the stocks and funds you own hold together',
  premium: 'Stocks that pass the checks your profile sets',
  compare: 'Two or three companies side by side, figure by figure',
  geo: 'World events and what sectors did after similar ones',
  rhp: 'Upload an IPO prospectus and see what to question',
  course: 'Nine lessons to your first trade, eight for after it',
  learn: 'P/E, ROE, debt and more, with healthy ranges',
  crash: 'A real market fall, one decision at a time',
  spot: 'Read a real company’s figures before you’re told its name',
  order: 'A broker’s order screen, rehearsed before it’s real',
  sip: 'A first fund purchase, rehearsed from KYC to selling',
  sell: 'Why, how much, what reaches the bank, and the order itself',
  changes: 'What happened to what you own, practise with or watch',
  themes: 'Defence, water, railways: who really works in them',
  etf: 'Funds bought like a share, and if the price is fair',
  work: 'Pumps, tea, wagons: who makes them, in their own words',
  tip: 'Someone told you to buy a share? Look at this first',
  paper: 'Practise with a virtual ₹1,00,000 at real prices',
  how: 'Where each figure comes from, and what we couldn’t show',
  about: 'What StockSense is for, and what it won’t do',
};

/** A place in the navigation: one address, or two that a switch under the tabs moves between. */
export interface NavTab { label: string; pages: { page: Page; label: string }[]; /** Pages that belong here without a link of their own. */ also?: Page[] }
export interface Destination { id: 'home' | 'learn' | 'plan' | 'explore' | 'portfolio'; label: string; question: string; opens: Page; tabs: NavTab[] }

const one = (label: string, page: Page): NavTab => ({ label, pages: [{ page, label }] });

/** The whole navigation: five questions a beginner arrives with (docs/ui/ia.md). To move a page, move it here. */
export const DESTINATIONS: Destination[] = [
  { id: 'home', label: 'Home', question: 'What should I do next?', opens: 'dashboard', tabs: [one('Home', 'dashboard')] },
  { id: 'learn', label: 'Learn', question: 'How does this work?', opens: 'course', tabs: [
    one('Course', 'course'),
    // A new exercise goes in this list. The four names together fit a phone without scrolling.
    { label: 'Exercises', pages: [{ page: 'sip', label: 'A SIP' }, { page: 'order', label: 'An order' }, { page: 'crash', label: 'A crash' }, { page: 'spot', label: 'A company' }] },
    one('Metrics', 'learn'),
  ] },
  { id: 'plan', label: 'Plan', question: 'What do I do with my money?', opens: 'invest', tabs: [one('My money', 'invest'), one('A goal', 'goals'), one('My profile', 'profile')] },
  { id: 'explore', label: 'Explore', question: 'Is this any good?', opens: 'screener', tabs: [
    { label: 'Stocks', pages: [{ page: 'screener', label: 'Find by numbers' }, { page: 'work', label: 'Find by work' }, { page: 'premium', label: 'Fits my profile' }, { page: 'themes', label: 'Themes' }, { page: 'compare', label: 'Compare' }], also: ['analysis'] },
    { label: 'Funds', pages: [{ page: 'funds', label: 'Mutual funds' }, { page: 'etf', label: 'ETFs' }] },
    { label: 'IPOs', pages: [{ page: 'ipo', label: 'Open and coming' }, { page: 'rhp', label: 'Check a prospectus' }] },
    one('Tip check', 'tip'),
    one('World news', 'geo'),
  ] },
  { id: 'portfolio', label: 'Portfolio', question: 'How am I doing?', opens: 'paper', tabs: [one('Practice', 'paper'), { label: 'What I own', pages: [{ page: 'checkup', label: 'What I own' }], also: ['sell'] }, one('Changes', 'changes')] },
];

/** Pages about the site itself. They answer no beginner's question, so they are in the footer and search, not the tabs. */
export const SITE_PAGES: { page: Page; label: string }[] = [{ page: 'how', label: 'How it works' }, { page: 'about', label: 'About' }];

const holds = (t: NavTab, page: Page): boolean => t.pages.some(p => p.page === page) || (t.also ?? []).includes(page);

/** Where a page sits: its destination, its tab, and the pages that share the tab when it is one of them. */
export function placeOf(page: Page | undefined): { destination: Destination; tab: NavTab; siblings: NavTab['pages'] } | null {
  for (const destination of DESTINATIONS) {
    const tab = destination.tabs.find(t => page !== undefined && holds(t, page));
    if (tab) return { destination, tab, siblings: tab.pages.length > 1 && tab.pages.some(p => p.page === page) ? tab.pages : [] };
  }
  return null;
}
