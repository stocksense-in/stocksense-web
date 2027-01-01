'use client';
// ETFs on NSE: the list, and one of them. Each has an address of its own.
import { usePathname } from 'next/navigation';
import { etfFromPath } from '@/lib/links';
import { laterPanel, useLater } from '../ui/later';
import { EtfList } from './etfs/EtfList';
import './etfs.css';

const load = () => import('./etfs/EtfView').then(m => m.EtfView);
const EtfView = laterPanel('this ETF', load);

export function EtfPage() {
  const symbol = etfFromPath(usePathname());
  useLater(load); // one opened from the list shouldn't wait for it
  return symbol ? <EtfView key={symbol} symbol={symbol} /> : <EtfList />;
}
