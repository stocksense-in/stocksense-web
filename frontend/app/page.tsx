'use client';
// Picks the interface: the new one (components/next) or the classic one (components/classic).
// The choice is lib/uiVersion.ts. Without a page this is the landing page, which each look has its own of.
import dynamic from 'next/dynamic';
import { NextApp } from '@/components/next/NextApp';
import { useUiVersion } from '@/lib/uiStore';
import { ClassicFonts } from '@/components/classic/ClassicFonts';
import type { Page } from '@/lib/types';

const ClassicApp = dynamic(() => import('@/components/classic/ClassicApp'));
const LandingPage = dynamic(() => import('@/components/next/pages/LandingPage').then(m => m.LandingPage));

export default function StockSensePage({ initialPage }: { initialPage?: Page } = {}) {
  const [ui] = useUiVersion();
  if (ui === 'classic') {
    // The classic landing has no data-shell of its own. This box draws nothing; it lets app/next.css hide
    // the landing until it matches the saved choice, as it does for every other page.
    return <><ClassicFonts />{initialPage ? <ClassicApp initialPage={initialPage} /> : <div data-shell="classic" style={{ display: 'contents' }}><ClassicApp /></div>}</>;
  }
  return initialPage ? <NextApp page={initialPage} /> : <LandingPage />;
}
