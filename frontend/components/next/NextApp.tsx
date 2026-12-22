'use client';
// The new interface. A page with no new version yet shows its classic one, recoloured by .nx-legacy.
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Suspense, type ComponentType } from 'react';
import { PAGE_COMMANDS } from '@/lib/commands';
import { NAV_BLURBS, pageHref } from '@/lib/nav';
import type { Page } from '@/lib/types';
import { PageHeader, Shell } from './shell/Shell';

export type OnNav = (page: Page, query?: string) => void;
type PageView = ComponentType<{ onNav: OnNav }>;

/** Pages rebuilt for the new interface. To add one: write components/next/pages/XPage.tsx and name it here. */
const PAGES: Partial<Record<Page, PageView>> = {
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
  geo: dynamic(() => import('./pages/GeoPage').then(m => m.GeoPage)),
};

const CLASSIC: Record<Page, PageView> = {
  dashboard: dynamic(() => import('@/components/sections/DashboardPage').then(m => m.DashboardPage)),
  analysis: dynamic(() => import('@/components/sections/AnalysisPage').then(m => m.AnalysisPage)),
  ipo: dynamic(() => import('@/components/sections/IPOPage').then(m => m.IPOPage)),
  screener: dynamic(() => import('@/components/sections/ScreenerPage').then(m => m.ScreenerPage)),
  geo: dynamic(() => import('@/components/sections/GeoPage').then(m => m.GeoPage)),
  premium: dynamic(() => import('@/components/sections/PremiumPage').then(m => m.PremiumPage)),
  profile: dynamic(() => import('@/components/sections/ProfilePage').then(m => m.ProfilePage)),
  goals: dynamic(() => import('@/components/sections/GoalsPage').then(m => m.GoalsPage)),
  invest: dynamic(() => import('@/components/sections/InvestPage').then(m => m.InvestPage)),
  funds: dynamic(() => import('@/components/sections/FundsPage').then(m => m.FundsPage)),
  paper: dynamic(() => import('@/components/sections/PaperTradingPage').then(m => m.PaperTradingPage)),
  rhp: dynamic(() => import('@/components/sections/RHPPage').then(m => m.RHPPage)),
  learn: dynamic(() => import('@/components/sections/LearnPage').then(m => m.LearnPage)),
  course: dynamic(() => import('@/components/sections/CoursePage').then(m => m.CoursePage)),
  checkup: dynamic(() => import('@/components/sections/CheckupPage').then(m => m.CheckupPage)),
};

export function NextApp({ page }: { page: Page }) {
  const router = useRouter();
  const onNav: OnNav = (p, query = '') => router.push(pageHref(p, query));
  const New = PAGES[page];
  const Old = CLASSIC[page];
  return (
    <Shell page={page}>
      <Suspense fallback={null}>
        {New ? <New onNav={onNav} /> : (
          <>
            <PageHeader title={PAGE_COMMANDS.find(p => p.page === page)?.label} sub={NAV_BLURBS[page]} />
            <div className="nx-legacy"><Old onNav={onNav} /></div>
          </>
        )}
      </Suspense>
    </Shell>
  );
}
