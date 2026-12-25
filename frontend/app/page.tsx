'use client';
// Picks the interface: the new one (components/next) or the classic one (components/classic).
// The choice is lib/uiVersion.ts. Without a page this is the landing page, which each look has its own of.
import { Fragment } from 'react';
import dynamic from 'next/dynamic';
import { NextApp } from '@/components/next/NextApp';
import { useTurn } from '@/lib/pricesAsOfStore';
import { useUiVersion } from '@/lib/uiStore';
import { ClassicFonts } from '@/components/classic/ClassicFonts';
import type { Known } from '@/components/next/known';
import type { Page } from '@/lib/types';
import type { ReactNode } from 'react';

const ClassicApp = dynamic(() => import('@/components/classic/ClassicApp'));
const LandingPage = dynamic(() => import('@/components/next/pages/LandingPage').then(m => m.LandingPage));

/** `known` and `children` are the server's, for the new look only: see NextApp. */
export default function StockSensePage({ initialPage, known, children }: { initialPage?: Page; known?: Known; children?: ReactNode } = {}) {
  const [ui] = useUiVersion();
  const turn = useTurn(); // changes only when the day of delayed prices does
  if (ui === 'classic') {
    // The classic landing has no data-shell of its own. This box draws nothing; it lets app/next.css hide
    // the landing until it matches the saved choice, as it does for every other page.
    return <Fragment key={turn}><ClassicFonts />{initialPage ? <ClassicApp initialPage={initialPage} /> : <div data-shell="classic" style={{ display: 'contents' }}><ClassicApp /></div>}</Fragment>;
  }
  return <Fragment key={turn}>{initialPage ? <NextApp page={initialPage} known={known}>{children}</NextApp> : <LandingPage />}</Fragment>;
}
