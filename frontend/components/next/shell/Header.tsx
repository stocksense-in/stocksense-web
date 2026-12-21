'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NAV_ITEMS, NAV_SECTIONS } from '@/lib/constants';
import { navGroups, PATHS } from '@/lib/nav';
import type { Page } from '@/lib/types';
import { IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { DisplaySettings } from './Display';
import { PAGE_ICONS } from './pageIcons';
import { useMarketStatus } from './useMarketStatus';

export const GROUPS = navGroups(NAV_ITEMS, NAV_SECTIONS);

/** The mark: a rule with its brass stretch and a needle, the way every figure on the site is read. */
export function Logo() {
  return (
    <Link href={PATHS.dashboard} className="nx-logo" aria-label="StockSense home" translate="no">
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
        <rect width="30" height="30" rx="8" fill="var(--nx-ink)" />
        <rect x="6" y="17" width="18" height="5" rx="1.5" fill="var(--nx-brass-fill)" />
        <path d="M18.5 8v14" stroke="var(--nx-surface)" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span>StockSense</span>
    </Link>
  );
}

/** A button with a panel under it. Closes on Escape, on a press outside, and when focus leaves. */
function Menu({ label, name, current, align, children }: { label: ReactNode; name?: string; current?: boolean; align?: 'end'; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    <div className="nx-menu" ref={root}
      onKeyDown={e => { if (e.key === 'Escape' && open) { setOpen(false); button.current?.focus(); } }}
      onBlur={e => { if (e.relatedTarget && !root.current?.contains(e.relatedTarget)) setOpen(false); }}>
      <button ref={button} type="button" className="nx-navlink" aria-label={name} aria-expanded={open} data-current={current || undefined} onClick={() => setOpen(o => !o)}>{label}<Icon name="chevron-down" size={16} /></button>
      {open ? <div className="nx-pop" data-align={align}>{children(() => setOpen(false))}</div> : null}
    </div>
  );
}

export function MarketStatusLine() {
  const s = useMarketStatus();
  if (!s) return <span className="nx-market" />;
  return <span className="nx-market" data-open={s.open || undefined} title={s.title}><i aria-hidden="true" /><span>{s.label}</span>{s.prices ? <small>{s.prices}</small> : null}</span>;
}

export function Header({ page, onSearch }: { page?: Page; onSearch: () => void }) {
  return (
    <header className="nx-header">
      <div className="nx-header-in">
        <Logo />
        <nav aria-label="Main" className="nx-nav">
          <Link href={PATHS.dashboard} className="nx-navlink" aria-current={page === 'dashboard' ? 'page' : undefined} data-current={page === 'dashboard' || undefined}>Home</Link>
          {GROUPS.map(g => (
            <Menu key={g.section} label={g.label} current={g.items.some(i => i.id === page)}>
              {close => (
                <ul>
                  {g.items.map(i => (
                    <li key={i.id}>
                      <Link href={i.href} className="nx-dest" aria-current={i.id === page ? 'page' : undefined} onClick={close}>
                        <Icon name={PAGE_ICONS[i.id]} /><span><strong>{i.label}</strong><small>{i.blurb}</small></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Menu>
          ))}
        </nav>
        <button type="button" className="nx-searchbtn" onClick={onSearch} aria-keyshortcuts="/ Control+K"><Icon name="search" size={18} /><span>Search stocks and funds</span><kbd aria-hidden="true">/</kbd></button>
        <MarketStatusLine />
        <span className="nx-only-phone"><IconButton icon="search" label="Search" onClick={onSearch} /></span>
        <span className="nx-only-desk"><Menu align="end" name="Display settings" label={<Icon name="settings" />}>{() => <div className="nx-pop-pad"><DisplaySettings /></div>}</Menu></span>
      </div>
    </header>
  );
}
