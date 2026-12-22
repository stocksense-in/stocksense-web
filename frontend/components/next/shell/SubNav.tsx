'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { PATHS, placeOf } from '@/lib/nav';
import type { Page } from '@/lib/types';

/** The pages of the current destination, always in view, and the switch between two pages that share a tab. */
export function SubNav({ page }: { page?: Page }) {
  const row = useRef<HTMLUListElement>(null);
  const place = placeOf(page);
  // On a phone the row scrolls: bring the current page into view without moving the document.
  useEffect(() => {
    const box = row.current, el = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && el) box.scrollTo({ left: el.offsetLeft - box.offsetLeft - 40 });
  }, [page]);
  if (!place || place.destination.tabs.length < 2) return null;
  const { destination, tab, siblings } = place;
  return (
    <>
      <nav aria-label={destination.label} className="nx-subnav">
        <ul ref={row} className="nx-tabs">
          {destination.tabs.map(t => {
            const to = t.pages[0].page;
            return <li key={t.label}><Link href={PATHS[to]} aria-current={t === tab ? (to === page ? 'page' : 'true') : undefined}>{t.label}</Link></li>;
          })}
        </ul>
      </nav>
      {siblings.length ? (
        <nav aria-label={tab.label} className="nx-sibnav">
          <ul className="nx-seg">
            {siblings.map(s => <li key={s.page}><Link href={PATHS[s.page]} aria-current={s.page === page ? 'page' : undefined}>{s.label}</Link></li>)}
          </ul>
        </nav>
      ) : null}
    </>
  );
}
