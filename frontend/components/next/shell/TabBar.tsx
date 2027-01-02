'use client';
import { Link } from '../ui/Link';
import { DESTINATIONS, PATHS, placeOf } from '@/lib/nav';
import type { Page } from '@/lib/types';
import { Icon } from '../ui/Icon';
import { DESTINATION_ICONS } from './pageIcons';

/** Phones and tablets: the same five destinations as the top bar. */
export function TabBar({ page }: { page?: Page }) {
  const here = placeOf(page)?.destination;
  return (
    <nav aria-label="Main" className="nx-tabbar">
      {DESTINATIONS.map(d => (
        <Link key={d.id} href={PATHS[d.opens]} aria-current={d === here ? (d.opens === page ? 'page' : 'true') : undefined}><Icon name={DESTINATION_ICONS[d.id]} size={22} />{d.label}</Link>
      ))}
    </nav>
  );
}
