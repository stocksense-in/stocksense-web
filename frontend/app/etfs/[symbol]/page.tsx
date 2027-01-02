// An ETF at an address of its own, like app/stocks/[symbol].
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import StockSensePage from '@/app/page';
import { JsonLd } from '@/components/JsonLd';
import { EtfWords } from '@/components/next/words/EtfWords';
import type { EtfDetail } from '@/lib/etf';
import { etfDescription, etfTitle, shelfLabel } from '@/lib/etf';
import { etfFromPath, etfHref } from '@/lib/links';
import { PATHS } from '@/lib/nav';
import { ownMeta, trail } from '@/lib/seo';
import { addresses, etf } from '@/lib/server';

export const revalidate = 21600; // KEEP in lib/server.ts
export const generateStaticParams = () => [];

type Props = { params: Promise<{ symbol: string }> };

async function named(params: Props['params']): Promise<EtfDetail> {
  const symbol = etfFromPath(`/etfs/${(await params).symbol}`);
  if (!symbol) notFound();
  return await etf(symbol) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await named(params);
  // The list is kept for hours, so right after a deployment it can be one from before there were ETFs: no reason to fail the page
  const list = await addresses('etfs').catch(() => null);
  const enough = !list || list.etfs.some(x => x.symbol === e.symbol && x.enough);
  return ownMeta({ path: etfHref(e.symbol), title: etfTitle(e), description: etfDescription(e), index: enough });
}

/** What the server draws is kept for hours, so it holds no price, and no value of a unit, which all but gives the price away. */
export default async function EtfRoute({ params }: Props) {
  const e = await named(params);
  return (
    <StockSensePage initialPage="etf" known={{ name: e.name, sub: `${e.symbol}, ${shelfLabel(e).toLowerCase()}` }}>
      <JsonLd data={trail([{ name: 'ETFs', path: PATHS.etf }, { name: e.name, path: etfHref(e.symbol) }])} />
      <EtfWords etf={{ symbol: e.symbol, name: e.name, amc: e.amc, kind: e.kind, group: e.group, follows: e.follows, launched: e.launched, was: e.was }} />
    </StockSensePage>
  );
}
