import { notFound } from 'next/navigation';
import { picture, SIZE } from '@/components/share';
import { fundFromPath } from '@/lib/addresses';
import { fundFacts, nameNow } from '@/lib/fundWords';
import { fund, KEEP } from '@/lib/server';

export const alt = 'The fund’s name, what kind it is, since when it is open and its worst fall';
export const size = SIZE;
export const contentType = 'image/png';
export const revalidate = 21600; // KEEP in lib/server.ts
export const generateStaticParams = () => [];

export default async function Image({ params }: { params: Promise<{ fund: string }> }) {
  const code = fundFromPath(`/funds/${(await params).fund}`), f = code ? await fund(code) : null;
  if (!f) notFound();
  return picture({ over: 'Mutual fund, direct plan', title: nameNow(f), line: 'How it did beside similar funds, and what to check', facts: fundFacts(f), keep: KEEP });
}
