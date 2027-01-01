'use client';
// The new interface. Its landing and sign-in pages sit outside it: app/page.tsx and app/login/page.tsx.
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Suspense, type ComponentType, type ReactNode } from 'react';
import { pageHref } from '@/lib/nav';
import type { Page } from '@/lib/types';
import { KnownProvider, type Known } from './known';
import { Shell } from './shell/Shell';
import { Card } from './ui/Card';
import { Skeleton, SkeletonRows } from './ui/State';

export type OnNav = (page: Page, query?: string) => void;
type PageView = ComponentType<{ onNav: OnNav }>;

/** Every page. To add one: write components/next/pages/XPage.tsx and name it here. */
const PAGES: Record<Page, PageView> = {
  dashboard: dynamic(() => import('./pages/HomePage').then(m => m.HomePage)),
  analysis: dynamic(() => import('./pages/StockPage').then(m => m.StockPage)),
  paper: dynamic(() => import('./pages/PaperTradingPage').then(m => m.PaperTradingPage)),
  ipo: dynamic(() => import('./pages/IPOPage').then(m => m.IPOPage)),
  rhp: dynamic(() => import('./pages/RHPPage').then(m => m.RHPPage)),
  invest: dynamic(() => import('./pages/InvestPage').then(m => m.InvestPage)),
  goals: dynamic(() => import('./pages/GoalsPage').then(m => m.GoalsPage)),
  screener: dynamic(() => import('./pages/ScreenerPage').then(m => m.ScreenerPage)),
  premium: dynamic(() => import('./pages/PremiumPage').then(m => m.PremiumPage)),
  course: dynamic(() => import('./pages/CoursePage').then(m => m.CoursePage)),
  profile: dynamic(() => import('./pages/ProfilePage').then(m => m.ProfilePage)),
  learn: dynamic(() => import('./pages/LearnPage').then(m => m.LearnPage)),
  funds: dynamic(() => import('./pages/FundsPage').then(m => m.FundsPage)),
  etf: dynamic(() => import('./pages/EtfPage').then(m => m.EtfPage)),
  checkup: dynamic(() => import('./pages/CheckupPage').then(m => m.CheckupPage)),
  compare: dynamic(() => import('./pages/ComparePage').then(m => m.ComparePage)),
  changes: dynamic(() => import('./pages/ChangesPage').then(m => m.ChangesPage)),
  tip: dynamic(() => import('./pages/TipPage').then(m => m.TipPage)),
  themes: dynamic(() => import('./pages/ThemesPage').then(m => m.ThemesPage)),
  work: dynamic(() => import('./pages/WorkPage').then(m => m.WorkPage)),
  crash: dynamic(() => import('./pages/CrashPage').then(m => m.CrashPage)),
  spot: dynamic(() => import('./pages/SpotPage').then(m => m.SpotPage)),
  order: dynamic(() => import('./pages/FirstOrderPage').then(m => m.FirstOrderPage)),
  sip: dynamic(() => import('./pages/FirstSipPage').then(m => m.FirstSipPage)),
  sell: dynamic(() => import('./pages/SellPage').then(m => m.SellPage)),
  geo: dynamic(() => import('./pages/GeoPage').then(m => m.GeoPage)),
  how: dynamic(() => import('./pages/HowPage').then(m => m.HowPage)),
  about: dynamic(() => import('./pages/AboutPage').then(m => m.AboutPage)),
};

/** What a page's HTML holds until its script runs, instead of nothing between the header and the footer. */
function Opening() {
  return (
    <div className="nx-stack">
      <Skeleton w="min(240px, 60%)" h={34} />
      <Skeleton w="min(420px, 90%)" h={20} />
      <Card><SkeletonRows rows={5} what="the page" /></Card>
    </div>
  );
}

/** `known` and `children` come from the server, for a company, fund or theme with an address of its own: its name, and words
 *  about it that stay under the page. */
export function NextApp({ page, known = null, children }: { page: Page; known?: Known | null; children?: ReactNode }) {
  const router = useRouter();
  const onNav: OnNav = (p, query = '') => router.push(pageHref(p, query));
  const View = PAGES[page];
  const view = <View onNav={onNav} />;
  return (
    <Shell page={page}>
      <KnownProvider value={known}>
        {/* With a fallback here React would send that first and the words after it, out of sight. A page the server has written needs none. */}
        {children ? view : <Suspense fallback={<Opening />}>{view}</Suspense>}
      </KnownProvider>
      {children}
    </Shell>
  );
}
