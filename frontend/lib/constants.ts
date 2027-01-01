import { Page } from './types';

export const PAGE_TITLES: Record<Page, string> = {
  dashboard: 'Dashboard',
  analysis: 'Stock Analysis',
  ipo: 'IPO Analyser',
  screener: 'Screener',
  geo: 'Geopolitics Engine',
  premium: 'Niche Stocks · Premium',
  profile: 'Investment Profile',
  paper: 'Paper Trading Simulator',
  rhp: 'RHP Scanner',
  goals: 'Goals & Mutual Funds',
  funds: 'Mutual Funds',
  learn: 'Learn the Metrics',
  course: 'Learn to Invest',
  invest: 'Invest an Amount',
  checkup: 'Portfolio Check-up',
  compare: 'Compare Companies',
  changes: 'What Changed',
  themes: 'Themes',
  etf: 'ETFs',
  work: 'Find by work',
  tip: 'Check a Tip',
  crash: 'Live Through a Crash',
  spot: 'Could You Have Seen It Coming?',
  order: 'Your First Real Order',
  sip: 'Your First SIP',
  sell: 'Before You Sell',
  how: 'How It Works',
  about: 'About',
};

export type NavSection = 'Core' | 'Plan' | 'Intelligence' | 'Learning';
export const NAV_SECTIONS: NavSection[] = ['Core', 'Plan', 'Intelligence', 'Learning'];

// Each page names its sidebar section, so adding a page never shifts the others.
export const NAV_ITEMS: { id: Page; icon: string; label: string; section: NavSection; pro?: boolean }[] = [
  { id: 'dashboard', icon: '▦', label: 'Dashboard', section: 'Core' },
  { id: 'analysis', icon: '◈', label: 'Stock Analysis', section: 'Core' },
  { id: 'ipo', icon: '◆', label: 'IPO Analyser', section: 'Core' },
  { id: 'screener', icon: '≡', label: 'Screener', section: 'Core' },
  { id: 'goals', icon: '◐', label: 'Goals & Mutual Funds', section: 'Plan' },
  { id: 'invest', icon: '₹', label: 'Invest an Amount', section: 'Plan' },
  { id: 'funds', icon: '◒', label: 'Mutual Funds', section: 'Plan' },
  { id: 'profile', icon: '⊕', label: 'Investment Profile', section: 'Plan' },
  { id: 'checkup', icon: '✓', label: 'Portfolio Check-up', section: 'Plan' },
  { id: 'premium', icon: '★', label: 'Niche Stocks', section: 'Plan', pro: true },
  { id: 'geo', icon: '◉', label: 'Geopolitics Engine', section: 'Intelligence' },
  { id: 'rhp', icon: '▣', label: 'RHP Scanner', section: 'Intelligence' },
  { id: 'course', icon: '▶', label: 'Start Here', section: 'Learning' },
  { id: 'learn', icon: '◇', label: 'Learn the Metrics', section: 'Learning' },
  { id: 'paper', icon: '◎', label: 'Paper Trading', section: 'Learning' },
];

