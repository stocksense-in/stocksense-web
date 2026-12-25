// A metric at an address of its own. Every word on it is in the site (lib/metricPages.ts), and what is usual comes from the API.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import StockSensePage from '@/app/page';
import { JsonLd } from '@/components/JsonLd';
import { metricFromPath, metricHref } from '@/lib/addresses';
import { METRIC_PAGES, metricDescription } from '@/lib/metricPages';
import { PATHS } from '@/lib/nav';
import { ownMeta, trail } from '@/lib/seo';
import { usualFiled } from '@/lib/server';
import type { MetricKey } from '@/lib/types';

export const revalidate = 21600; // KEEP in lib/server.ts
export const generateStaticParams = () => [];

type Props = { params: Promise<{ metric: string }> };

async function named(params: Props['params']): Promise<MetricKey> {
  return metricFromPath(`/learn/${(await params).metric}`) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const k = await named(params);
  return ownMeta({ path: metricHref(k), title: METRIC_PAGES[k].title, description: metricDescription(k, await usualFiled(k)) });
}

export default async function MetricRoute({ params }: Props) {
  const k = await named(params), p = METRIC_PAGES[k];
  return (
    <StockSensePage initialPage="learn" known={{ name: p.name, usual: await usualFiled(k) }}>
      <JsonLd data={trail([{ name: 'Metrics', path: PATHS.learn }, { name: p.name, path: metricHref(k) }])} />
    </StockSensePage>
  );
}
