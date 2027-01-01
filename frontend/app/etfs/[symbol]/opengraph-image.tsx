import { notFound } from 'next/navigation';
import { picture, SIZE } from '@/components/share';
import { followWords, shelfLabel } from '@/lib/etf';
import { etfFromPath } from '@/lib/links';
import { etf, KEEP } from '@/lib/server';

export const alt = 'The ETF’s name and what it follows';
export const size = SIZE;
export const contentType = 'image/png';
export const revalidate = 21600; // KEEP in lib/server.ts
export const generateStaticParams = () => [];

export default async function Image({ params }: { params: Promise<{ symbol: string }> }) {
  const symbol = etfFromPath(`/etfs/${(await params).symbol}`), e = symbol ? await etf(symbol) : null;
  if (!e) notFound();
  return picture({
    over: 'An ETF on NSE, explained', title: e.name, line: /^.*?[.](?= |$)/.exec(followWords(e))![0], keep: KEEP,
    facts: [{ label: 'Kind', value: shelfLabel(e) }, { label: 'NSE symbol', value: e.symbol }],
  });
}
