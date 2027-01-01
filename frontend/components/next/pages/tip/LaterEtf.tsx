'use client';
// The card for a tip on an ETF, fetched only when there is one. In a file of its own, because nothing that is given the message may load anything itself (lib/tipPrivacy.test.ts).
import dynamic from 'next/dynamic';

export const EtfCard = dynamic(() => import('./EtfCard').then(m => m.EtfCard, () => function NoCard() { return null; }));
