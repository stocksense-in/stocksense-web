// Where each page lives, and how the new interface groups them. The pages, names and sections come
// from NAV_ITEMS and NAV_SECTIONS in lib/constants.ts; this adds addresses and one plain line each.
// Pure, tested in lib/nav.test.ts.
import type { NavSection } from './constants';
import type { Page } from './types';

export const PATHS: Record<Page, string> = {
  dashboard: '/dashboard', analysis: '/analysis', ipo: '/ipo', paper: '/paper-trading', rhp: '/rhp-analyser',
  geo: '/geopolitics-engine', screener: '/screener', premium: '/premium', profile: '/profile', goals: '/goals',
  funds: '/funds', learn: '/learn', course: '/course', invest: '/invest', checkup: '/checkup',
};

/** The address of a page; `query` is a ready query string such as "?s=INFY". */
export const pageHref = (page: Page, query = ''): string => PATHS[page] + query;

/** One line under each destination in the menus. */
export const NAV_BLURBS: Record<Page, string> = {
  dashboard: 'The market today, your watchlist and your next step',
  analysis: 'Any NSE company, scored and explained from its filings',
  ipo: 'New issues, with each prospectus read for red flags',
  screener: 'Filter every listed stock by the numbers that matter',
  goals: 'What a goal will cost and the monthly SIP to reach it',
  invest: 'How to split a sum you have, step by step',
  funds: 'Every direct-plan fund against its category',
  profile: 'Your amount, time and comfort with risk',
  checkup: 'How the stocks and funds you own hold together',
  premium: 'Stocks that pass the checks your profile sets',
  geo: 'World events and what sectors did after similar ones',
  rhp: 'Upload an IPO prospectus and see what to question',
  course: 'Nine short lessons, from why to your first trade',
  learn: 'P/E, ROE, debt and more, with healthy ranges',
  paper: 'Practise with a virtual ₹1,00,000 at real prices',
};

/** Section names as a visitor would say them. */
export const SECTION_LABELS: Record<NavSection, string> = { Core: 'Markets', Plan: 'Plan', Intelligence: 'Research', Learning: 'Learn' };

export interface NavEntry { id: Page; label: string; section: NavSection; pro?: boolean }
export interface NavGroup { section: NavSection; label: string; items: (NavEntry & { href: string; blurb: string })[] }

/** The menus, in section order. Home is linked on its own, so it is left out of its section. */
export function navGroups(items: NavEntry[], sections: NavSection[], home: Page = 'dashboard'): NavGroup[] {
  return sections.map(section => ({
    section, label: SECTION_LABELS[section],
    items: items.filter(i => i.section === section && i.id !== home).map(i => ({ ...i, href: PATHS[i.id], blurb: NAV_BLURBS[i.id] })),
  })).filter(g => g.items.length > 0);
}

/** The phone tab bar; everything else is one tap away under More. */
export const TAB_PAGES: { page: Page; label: string }[] = [
  { page: 'dashboard', label: 'Home' }, { page: 'analysis', label: 'Stocks' }, { page: 'invest', label: 'Invest' }, { page: 'course', label: 'Learn' },
];
