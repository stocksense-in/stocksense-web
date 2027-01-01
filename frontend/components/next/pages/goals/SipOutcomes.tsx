'use client';
// The fold for Outcomes.tsx. What is inside is fetched once it is opened, and its code when the page has settled.
import { useState } from 'react';
import { Icon } from '../../ui/Icon';
import { laterPanel, useLater } from '../../ui/later';

const load = () => import('./Outcomes');
const Outcomes = laterPanel('past SIP results', () => load().then(m => m.Outcomes), true);

export function SipOutcomes() {
  const [opened, setOpened] = useState(false);
  useLater(load);
  return (
    <details className="nx-more" onToggle={e => { if (e.currentTarget.open) setOpened(true); }}>
      <summary>What SIPs have really returned<Icon name="chevron-down" size={18} /></summary>
      <div className="nx-more-body">{opened ? <Outcomes /> : null}</div>
    </details>
  );
}
