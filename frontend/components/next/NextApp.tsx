'use client';
// The new interface. Its landing and sign-in pages sit outside it: app/page.tsx and app/login/page.tsx.
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Suspense, type ComponentType } from 'react';
import { pageHref } from '@/lib/nav';
import type { Page } from '@/lib/types';
import { Shell } from './shell/Shell';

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
  checkup: dynamic(() => import('./pages/CheckupPage').then(m => m.CheckupPage)),
  compare: dynamic(() => import('./pages/ComparePage').then(m => m.ComparePage)),
  changes: dynamic(() => import('./pages/ChangesPage').then(m => m.ChangesPage)),
  tip: dynamic(() => import('./pages/TipPage').then(m => m.TipPage)),
  themes: dynamic(() => import('./pages/ThemesPage').then(m => m.ThemesPage)),
  crash: dynamic(() => import('./pages/CrashPage').then(m => m.CrashPage)),
  order: dynamic(() => import('./pages/FirstOrderPage').then(m => m.FirstOrderPage)),
  geo: dynamic(() => import('./pages/GeoPage').then(m => m.GeoPage)),
};

export function NextApp({ page }: { page: Page }) {
  const router = useRouter();
  const onNav: OnNav = (p, query = '') => router.push(pageHref(p, query));
  const View = PAGES[page];
  return (
    <Shell page={page}>
      <Suspense fallback={null}>
        <View onNav={onNav} />
      </Suspense>
    </Shell>
  );
}
