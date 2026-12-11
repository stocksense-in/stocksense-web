import { MetricKey, MetricMeta, Page } from './types';

export const MM: Record<MetricKey, MetricMeta> = {
  pe: {
    name: 'P/E Ratio', unit: '×', il: '10–28×', lo: 'Low', hi: 'High',
    norm: (v, s) => s === 'bank' ? Math.max(0, Math.min(100, 100 - (v - 8) / 30 * 100)) : s === 'newage' ? Math.max(0, Math.min(100, v > 200 ? 4 : v > 80 ? 18 : 38)) : Math.max(0, Math.min(100, 100 - (v - 8) / 42 * 100)),
    iz: (s) => s === 'bank' ? [52, 25] : [50, 28],
    plain: (v, s) => s === 'newage' ? 'Priced for future growth — standard for new-age platforms.' : v < 15 ? 'Cheap vs sector — verify earnings quality.' : v < 28 ? 'Fairly valued within sector norms.' : 'Premium multiple — growth must justify it.',
    verd: (v, s) => s === 'newage' ? 'Future growth priced in' : v < 28 ? 'Fairly valued' : 'High multiple — execution risk',
  },
  roe: {
    name: 'Return on Equity', unit: '%', il: '>15%', lo: 'Weak', hi: 'Excellent',
    norm: (v) => Math.max(0, Math.min(100, v < 0 ? 0 : v / 50 * 100)), iz: () => [32, 35],
    plain: (v) => v >= 25 ? 'Exceptional capital efficiency — top decile in Indian markets.' : v >= 15 ? 'Above the quality threshold.' : 'Below ideal — watch management efficiency trend.',
    verd: (v) => v >= 25 ? 'Excellent efficiency' : v >= 15 ? 'Healthy' : 'Needs monitoring',
  },
  de: {
    name: 'Debt / Equity', unit: '×', il: '<0.8×', lo: 'Safe', hi: 'Leveraged',
    norm: (v, s) => s === 'bank' ? Math.max(0, Math.min(100, 100 - (v - 3) / 12 * 100)) : Math.max(0, Math.min(100, Math.max(0, 100 - (v / 3.5) * 100))),
    iz: (s) => s === 'bank' ? [10, 20] : [65, 22],
    plain: (v, s) => s === 'bank' ? 'Banks carry natural leverage — evaluate NIM and GNPA.' : v < 0.3 ? 'Pristine balance sheet — exceptional safety.' : v < 0.8 ? 'Conservative and manageable.' : 'Elevated — stress-test against revenue scenarios.',
    verd: (v, s) => s === 'bank' ? 'Evaluate NIM & GNPA' : v < 0.8 ? 'Conservative balance sheet' : 'Monitor leverage',
  },
  margin: {
    name: 'Net Profit Margin', unit: '%', il: '>12%', lo: 'Thin', hi: 'Strong',
    norm: (v) => Math.max(0, Math.min(100, v < 0 ? 0 : v / 38 * 100)), iz: () => [35, 28],
    plain: (v, s) => s === 'newage' ? v < 5 ? 'Early-stage profitability — track quarterly trajectory.' : 'Improving — margin expansion in progress.' : v >= 20 ? 'Strong pricing power intact.' : v >= 12 ? 'Solid profitability.' : 'Below ideal — monitor cost structure.',
    verd: (v) => v >= 20 ? 'Strong pricing power' : v >= 12 ? 'Solid' : 'Pressure on margins',
  },
  promoter: {
    name: 'Promoter Holding', unit: '%', il: '40–75%', lo: 'Low', hi: 'High',
    norm: (v) => Math.max(0, Math.min(100, v / 80 * 100)), iz: () => [52, 28],
    plain: (v, s) => s === 'bank' ? 'RBI-regulated ceiling — focus on institutional holding composition.' : s === 'newage' ? 'VC structure — monitor bulk deal exit signals.' : v >= 40 ? 'Strong founder conviction evident.' : 'Lower stake — verify governance structure.',
    verd: (v, s) => s === 'bank' ? 'RBI cap applies' : v >= 40 ? 'Healthy alignment' : 'Review governance',
  },
  cagr: {
    name: 'Revenue CAGR 3yr', unit: '%', il: '>12%', lo: 'Slow', hi: 'Exceptional',
    norm: (v) => Math.max(0, Math.min(100, v < 0 ? 0 : v / 55 * 100)), iz: () => [26, 28],
    plain: (v) => v >= 30 ? 'Exceptional — well above sector growth rate.' : v >= 15 ? 'Strong momentum — outpacing peers.' : v >= 8 ? 'In line with sector average.' : 'Lagging sector — diagnose root cause.',
    verd: (v) => v >= 30 ? 'Exceptional growth' : v >= 15 ? 'Strong momentum' : 'Lagging peers',
  },
};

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
  course: 'Start Here: Learn to Invest',
};

export const NAV_ITEMS: { id: Page; icon: string; label: string; pro?: boolean }[] = [
  { id: 'dashboard', icon: '▦', label: 'Dashboard' },
  { id: 'analysis', icon: '◈', label: 'Stock Analysis' },
  { id: 'ipo', icon: '◆', label: 'IPO Analyser' },
  { id: 'screener', icon: '≡', label: 'Screener' },
  { id: 'geo', icon: '◉', label: 'Geopolitics Engine' },
  { id: 'premium', icon: '★', label: 'Niche Stocks', pro: true },
  { id: 'profile', icon: '⊕', label: 'Investment Profile' },
  { id: 'course', icon: '▶', label: 'Start Here' },
  { id: 'learn', icon: '◇', label: 'Learn the Metrics' },
  { id: 'paper', icon: '◎', label: 'Paper Trading' },
  { id: 'rhp', icon: '▣', label: 'RHP Scanner' },
];

export const C = {
  gold: 'var(--gold)', green: 'var(--green)', red: 'var(--red)',
  ink: 'var(--cream)', ink2: 'var(--cream-dim)', ink3: 'var(--cream-mute)',
};

