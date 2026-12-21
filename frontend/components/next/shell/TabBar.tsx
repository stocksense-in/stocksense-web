'use client';
import Link from 'next/link';
import { useState } from 'react';
import { PATHS, TAB_PAGES } from '@/lib/nav';
import type { Page } from '@/lib/types';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import { DisplaySettings } from './Display';
import { GROUPS, MarketStatusLine } from './Header';
import { PAGE_ICONS } from './pageIcons';

/** Phones and tablets: the four places people go most, and everything else under More. */
export function TabBar({ page }: { page?: Page }) {
  const [more, setMore] = useState(false);
  const inBar = TAB_PAGES.some(t => t.page === page);
  return (
    <>
      <nav aria-label="Main" className="nx-tabbar">
        {TAB_PAGES.map(t => (
          <Link key={t.page} href={PATHS[t.page]} aria-current={t.page === page ? 'page' : undefined}><Icon name={PAGE_ICONS[t.page]} size={22} />{t.label}</Link>
        ))}
        <button type="button" aria-haspopup="dialog" aria-expanded={more} data-current={(page && !inBar) || undefined} onClick={() => setMore(true)}><Icon name="more" size={22} />More</button>
      </nav>
      <Dialog open={more} onClose={() => setMore(false)} title="All of StockSense" kind="sheet">
        <div className="nx-stack" style={{ '--nx-gap': '20px' } as React.CSSProperties}>
          <MarketStatusLine />
          {GROUPS.map(g => (
            <section key={g.section}>
              <h3 className="nx-more-group">{g.label}</h3>
              <ul className="nx-more-list">
                {g.items.map(i => <li key={i.id}><Link href={i.href} className="nx-dest" aria-current={i.id === page ? 'page' : undefined} onClick={() => setMore(false)}><Icon name={PAGE_ICONS[i.id]} /><span><strong>{i.label}</strong></span></Link></li>)}
              </ul>
            </section>
          ))}
          <DisplaySettings />
        </div>
      </Dialog>
    </>
  );
}
