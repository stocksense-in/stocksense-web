'use client';
// The card for a tip on an ETF, fetched only when there is one. In a file of its own, because nothing that is given the message may load anything itself (lib/tipPrivacy.test.ts).
import dynamic from 'next/dynamic';

// `loading` gives it a boundary of its own. Without one the whole page is hidden while the code comes, and the button just pressed loses the focus.
export const EtfCard = dynamic(() => import('./EtfCard').then(m => m.EtfCard, () => function NoCard() { return null; }), { loading: () => null });
