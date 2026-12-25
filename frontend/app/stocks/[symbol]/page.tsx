// A company at an address of its own. The interactive page is the same for every company and asks the API from the browser;
// the server adds the name, the words about it and what search engines and shared links read.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import StockSensePage from '@/app/page';
import { JsonLd } from '@/components/JsonLd';
import { CompanyWords } from '@/components/next/words/CompanyWords';
import { companyHref, SYMBOL_RE } from '@/lib/company';
import { companyDescription, companyTitle, enough, type CompanyFacts } from '@/lib/companyWords';
import { PATHS } from '@/lib/nav';
import { byName } from '@/lib/addresses';
import { ownMeta, trail } from '@/lib/seo';
import { company, type Company } from '@/lib/server';

export const revalidate = 21600; // KEEP in lib/server.ts
/** None are drawn when the site is built: each is, the first time somebody asks for it. */
export const generateStaticParams = () => [];

type Props = { params: Promise<{ symbol: string }> };

/** The company an address names. /stocks/infy shows the same page, whose canonical address is /stocks/INFY: a redirect from a page
 *  kept like this one sends its Location twice the first time (Next 16.4.6), and some readers of links then follow neither. */
async function named(params: Props['params']): Promise<Company> {
  const raw = decodeURIComponent((await params).symbol);
  if (!SYMBOL_RE.test(raw)) notFound();
  const c = await company(raw.toUpperCase());
  return c ?? notFound();
}

/** Only what may be put into words. The price, and what is worked out from it, goes no further than this. */
function factsOf({ detail, fin, holders, divs }: Company): CompanyFacts {
  const { stock: s, score } = detail;
  return { symbol: s.symbol, name: s.name, sector: s.sector_label, results: fin, holders, dividends: divs, measures: score.breakdown };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await named(params), facts = factsOf(c);
  return ownMeta({ path: companyHref(facts.symbol), title: companyTitle(facts), description: companyDescription(facts), index: enough(facts) && !c.detail.stock.stale && !c.detail.became });
}

export default async function CompanyRoute({ params }: Props) {
  const c = await named(params), facts = factsOf(c), { stock: s, peers } = c.detail;
  const name = s.name ?? s.symbol;
  return (
    <StockSensePage initialPage="analysis" known={{ name, sub: [`${s.symbol} on NSE`, s.sector_label].filter(Boolean).join(', ') }}>
      <JsonLd data={trail([{ name: 'Stocks', path: PATHS.screener }, { name, path: companyHref(s.symbol) }])} />
      {/* Of a symbol that no longer trades, the page says what became of it and nothing else. */}
      {c.detail.became ? null : <CompanyWords facts={facts} insolvency={s.insolvency ?? null} similar={byName(peers.filter(p => p.symbol !== s.symbol).map(p => ({ symbol: p.symbol, name: p.name })))} />}
    </StockSensePage>
  );
}
