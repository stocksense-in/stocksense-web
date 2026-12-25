// A mutual fund at an address of its own, like app/stocks/[symbol].
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import StockSensePage from '@/app/page';
import { JsonLd } from '@/components/JsonLd';
import { FundWords } from '@/components/next/words/FundWords';
import { fundFromPath, fundHref, fundsAddress } from '@/lib/addresses';
import { enoughFund, fundDescription, fundTitle } from '@/lib/fundWords';
import { categoryNote, type FundDetail } from '@/lib/mf';
import { PATHS } from '@/lib/nav';
import { ownMeta, trail } from '@/lib/seo';
import { fund } from '@/lib/server';

export const revalidate = 21600; // KEEP in lib/server.ts
export const generateStaticParams = () => [];

type Props = { params: Promise<{ fund: string }> };

/** The fund an address names. The number decides; a name that is missing, old or wrong is put right. */
async function named(params: Props['params']): Promise<FundDetail> {
  const path = `/funds/${(await params).fund}`, code = fundFromPath(path);
  if (!code) notFound();
  const f = await fund(code);
  if (!f) notFound();
  if (fundHref(f) !== path) permanentRedirect(fundHref(f));
  return f;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const f = await named(params);
  return ownMeta({ path: fundHref(f), title: fundTitle(f), description: fundDescription(f, categoryNote(f.category)), index: enoughFund(f) });
}

export default async function FundRoute({ params }: Props) {
  const f = await named(params);
  return (
    <StockSensePage initialPage="funds" known={{ name: f.name, sub: `${f.category}, direct plan, growth option` }}>
      <JsonLd data={trail([{ name: 'Funds', path: PATHS.funds }, { name: f.category, path: fundsAddress(new URLSearchParams({ category: f.category }).toString()) }, { name: f.name, path: fundHref(f) }])} />
      <FundWords facts={f} />
    </StockSensePage>
  );
}
