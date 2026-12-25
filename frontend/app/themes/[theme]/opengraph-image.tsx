import { notFound } from 'next/navigation';
import { picture, SIZE } from '@/components/share';
import { KEEP, theme } from '@/lib/server';
import { themeId } from '@/lib/themes';

export const alt = 'The theme’s name, what it covers and how many companies’ filings show it';
export const size = SIZE;
export const contentType = 'image/png';
export const revalidate = 21600; // KEEP in lib/server.ts
export const generateStaticParams = () => [];

export default async function Image({ params }: { params: Promise<{ theme: string }> }) {
  const id = themeId(`/themes/${(await params).theme}`), t = id ? await theme(id) : null;
  if (!t) notFound();
  return picture({
    over: 'A corner of the market, explained', title: t.name, line: t.line, keep: KEEP,
    facts: [{ label: 'What goes wrong', value: t.wrong[0]?.title ?? 'Read before you buy' }, { label: 'Filings show it at', value: `${t.members.length} companies` }],
  });
}
