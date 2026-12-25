import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { fundHref } from '@/lib/addresses';
import { siteUrl } from '@/lib/seo';
import { addresses } from '@/lib/server';

/** Every fund old enough to say something about. See app/stocks/sitemap.ts. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  return (await addresses('funds')).funds.filter(f => f.enough).map(f => ({ url: siteUrl() + fundHref(f) }));
}
