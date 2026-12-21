'use client';
// Picks the interface: the new one (components/next) or the classic one (components/classic).
// The choice is lib/uiVersion.ts; the landing page is still the classic one in both.
import dynamic from 'next/dynamic';
import { NextApp } from '@/components/next/NextApp';
import { useUiVersion } from '@/lib/uiStore';
import type { Page } from '@/lib/types';

const ClassicApp = dynamic(() => import('@/components/classic/ClassicApp'));

export default function StockSensePage({ initialPage }: { initialPage?: Page } = {}) {
  const [ui] = useUiVersion();
  if (!initialPage || ui === 'classic') return <ClassicApp initialPage={initialPage} />;
  return <NextApp page={initialPage} />;
}
