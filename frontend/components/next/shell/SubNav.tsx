'use client';
import { Link } from '../ui/Link';
import { useEffect, useRef } from 'react';
import { PATHS, placeOf } from '@/lib/nav';
import type { Page } from '@/lib/types';

/** On a phone a row of links scrolls: brings the current page's into view without moving the document. */
function useCurrentInView(page: Page | undefined) {
  const row = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const box = row.current, el = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && el) box.scrollTo({ left: el.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft - 40 });
  }, [page]);
  return row;
}

/** The pages of the current destination, always in view, and the switch between two pages that share a tab. */
export function SubNav({ page }: { page?: Page }) {
  const row = useCurrentInView(page), pair = useCurrentInView(page);
  const place = placeOf(page);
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
          <ul ref={pair} className="nx-seg">
            {siblings.map(s => <li key={s.page}><Link href={PATHS[s.page]} aria-current={s.page === page ? 'page' : undefined}>{s.label}</Link></li>)}
          </ul>
        </nav>
      ) : null}
    </>
  );
}
