import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { etfHref } from '@/lib/links';
import { siteUrl } from '@/lib/seo';
import { addresses } from '@/lib/server';

/** Every ETF with enough to say. See app/stocks/sitemap.ts. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  return (await addresses('etfs')).etfs.filter(e => e.enough).map(e => ({ url: siteUrl() + etfHref(e.symbol) }));
}
