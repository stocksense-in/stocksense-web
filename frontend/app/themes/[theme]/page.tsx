// A theme at an address of its own, like app/stocks/[symbol]. The explanation is part of the page itself (ThemeView).
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import StockSensePage from '@/app/page';
import { JsonLd } from '@/components/JsonLd';
import type { ThemeDetail } from '@/lib/api';
import { PATHS } from '@/lib/nav';
import { ownMeta, trail } from '@/lib/seo';
import { theme } from '@/lib/server';
import { themeHref, themeId } from '@/lib/themes';

export const revalidate = 21600; // KEEP in lib/server.ts
export const generateStaticParams = () => [];

type Props = { params: Promise<{ theme: string }> };

async function named(params: Props['params']): Promise<ThemeDetail> {
  const raw = (await params).theme, id = themeId(`/themes/${raw.toLowerCase()}`);
  if (!id) notFound();
  const t = await theme(id);
  if (!t) notFound();
  if (id !== raw) permanentRedirect(themeHref(id));
  return t;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await named(params), n = t.members.length;
  return ownMeta({
    path: themeHref(t.id), title: `${t.name}: what it is and what goes wrong`,
    description: `${t.line} Why money goes there, what usually goes wrong${n ? `, and the ${n} listed companies whose own filings show they work in it` : ''}.`,
  });
}

export default async function ThemeRoute({ params }: Props) {
  const t = await named(params);
  // Names only, in alphabetical order: the figures beside them, and the order by size, come from prices.
  const companies = t.members.map(m => ({ symbol: m.stock.symbol, name: m.stock.name })).sort((a, b) => (a.name ?? a.symbol).localeCompare(b.name ?? b.symbol, 'en'));
  return (
    <StockSensePage initialPage="themes" known={{ name: t.name, sub: t.line, theme: { what: t.what, why: t.why, wrong: t.wrong, companies } }}>
      <JsonLd data={trail([{ name: 'Themes', path: PATHS.themes }, { name: t.name, path: themeHref(t.id) }])} />
    </StockSensePage>
  );
}
