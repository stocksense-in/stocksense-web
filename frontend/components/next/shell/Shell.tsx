'use client';
import Link from 'next/link';
import { useCallback, useState, type ReactNode } from 'react';
import { PATHS } from '@/lib/nav';
import { useTheme } from '@/lib/uiStore';
import type { Page } from '@/lib/types';
import { BackToLesson } from '../pages/course/BackToLesson';
import { Icon } from '../ui/Icon';
import { Toaster } from '../ui/Toast';
import { Header } from './Header';
import { LateNotice } from './LateNotice';
import { SearchDialog, useSearchShortcut } from './Search';
import { SiteLinks } from './SiteLinks';
import { SubNav } from './SubNav';
import { TabBar } from './TabBar';

/** The browser’s own bar, matched to the header. */
function ThemeColor() {
  const [theme] = useTheme();
  return (
    <>
      {theme !== 'dark' ? <meta name="theme-color" content="#FFFFFF" media={theme === 'system' ? '(prefers-color-scheme: light)' : undefined} /> : null}
      {theme !== 'light' ? <meta name="theme-color" content="#161B26" media={theme === 'system' ? '(prefers-color-scheme: dark)' : undefined} /> : null}
    </>
  );
}

/** The frame around every page of the new interface. */
export function Shell({ page, children }: { page?: Page; children: ReactNode }) {
  const [search, setSearch] = useState(false);
  const open = useCallback(() => setSearch(true), []);
  const close = useCallback(() => setSearch(false), []);
  useSearchShortcut(open);
  return (
    <div className="nx" data-shell="next">
      <ThemeColor />
      <a href="#content" className="nx-skip">Skip to content</a>
      <Header page={page} onSearch={open} />
      <SubNav page={page} />
      <BackToLesson key={page} />
      <main id="content" tabIndex={-1} className="nx-main"><LateNotice />{children}</main>
      <footer className="nx-foot">
        <p>StockSense teaches; it doesn’t advise. Scores and checks describe companies and funds, they are not recommendations to buy or sell, and StockSense is not a SEBI-registered adviser.</p>
        <SiteLinks />
      </footer>
      <TabBar page={page} />
      <SearchDialog open={search} onClose={close} />
      <Toaster />
    </div>
  );
}

/** A page's title, one line on what it is for, and its main action. Give deeper pages their trail. */
export function PageHeader({ title, sub, crumbs, action }: { title: ReactNode; sub?: ReactNode; crumbs?: { label: string; href?: string }[]; action?: ReactNode }) {
  return (
    <div className="nx-pagehead">
      <div style={{ minWidth: 0 }}>
        {crumbs ? <Breadcrumbs items={crumbs} /> : null}
        <h1>{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="nx-crumbs">
      <ol>
        <li><Link href={PATHS.dashboard}>Home</Link></li>
        {items.map((c, i) => <li key={c.label}><Icon name="chevron-right" size={14} />{c.href ? <Link href={c.href}>{c.label}</Link> : <span aria-current={i === items.length - 1 ? 'page' : undefined}>{c.label}</span>}</li>)}
      </ol>
    </nav>
  );
}
