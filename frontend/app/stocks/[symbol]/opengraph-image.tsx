import { notFound } from 'next/navigation';
import { picture, SIZE } from '@/components/share';
import { SYMBOL_RE } from '@/lib/company';
import { facts, shortName } from '@/lib/companyWords';
import { company, KEEP } from '@/lib/server';

export const alt = 'The company’s name, and what it earned, what it owes and who owns it';
export const size = SIZE;
export const contentType = 'image/png';
export const revalidate = 21600; // KEEP in lib/server.ts
export const generateStaticParams = () => [];

export default async function Image({ params }: { params: Promise<{ symbol: string }> }) {
  const symbol = decodeURIComponent((await params).symbol);
  const c = SYMBOL_RE.test(symbol) ? await company(symbol.toUpperCase()) : null;
  if (!c) notFound();
  const s = c.detail.stock, shown = facts({ symbol: s.symbol, name: s.name, sector: s.sector_label, results: c.fin, holders: c.holders, dividends: c.divs, measures: [] });
  return picture({
    over: [`${s.symbol} on NSE`, s.sector_label].filter(Boolean).join(', '), title: shortName(s.name, s.symbol), facts: shown, keep: KEEP,
    line: shown.length ? 'Is it profitable, what does it owe, who owns it?' : 'What it has filed, and how to read it',
  });
}
