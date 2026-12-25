import { notFound } from 'next/navigation';
import { picture, SIZE } from '@/components/share';
import { METRIC_SLUGS, metricFromPath } from '@/lib/addresses';
import { METRIC_PAGES } from '@/lib/metricPages';
import { KEEP } from '@/lib/server';

export const alt = 'The question the page answers, what the number is, and a sum in small round numbers';
export const size = SIZE;
export const contentType = 'image/png';
export const generateStaticParams = () => Object.values(METRIC_SLUGS).map(metric => ({ metric }));

export default async function Image({ params }: { params: Promise<{ metric: string }> }) {
  const k = metricFromPath(`/learn/${(await params).metric}`);
  if (!k) notFound();
  const p = METRIC_PAGES[k], lines = p.sum.lines;
  return picture({
    over: 'One number, explained', title: p.title, line: p.what.split(/[:.] /)[0].replace(/\.$/, ''), keep: KEEP,
    facts: [...(k === 'margin' ? [lines[0], lines[lines.length - 1]] : lines), { label: p.sum.result.label.split(':')[0], value: p.sum.result.value }],
  });
}
