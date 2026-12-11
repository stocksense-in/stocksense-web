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
  mf: 'Mutual Funds',
  learn: 'Learn the Metrics',
};

export const NAV_ITEMS: { id: Page; icon: string; label: string; pro?: boolean }[] = [
  { id: 'dashboard', icon: '▦', label: 'Dashboard' },
  { id: 'analysis', icon: '◈', label: 'Stock Analysis' },
  { id: 'ipo', icon: '◆', label: 'IPO Analyser' },
  { id: 'screener', icon: '≡', label: 'Screener' },
  { id: 'geo', icon: '◉', label: 'Geopolitics Engine' },
  { id: 'premium', icon: '★', label: 'Niche Stocks', pro: true },
  { id: 'profile', icon: '⊕', label: 'Investment Profile' },
  { id: 'learn', icon: '◇', label: 'Learn the Metrics' },
  { id: 'paper', icon: '◎', label: 'Paper Trading' },
  { id: 'rhp', icon: '▣', label: 'RHP Scanner' },
];

