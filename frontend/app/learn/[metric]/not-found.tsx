import type { Metadata } from 'next';
import StockSensePage from '@/app/page';

export const metadata: Metadata = { title: 'No such number', robots: { index: false } };

/** Answers 404. The page says so, and shows the six it does explain. */
export default function NoSuch() {
  return <StockSensePage initialPage="learn"><></></StockSensePage>;
}
