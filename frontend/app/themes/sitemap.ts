import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { siteUrl } from '@/lib/seo';
import { addresses } from '@/lib/server';
import { themeHref } from '@/lib/themes';

/** Every theme. See app/stocks/sitemap.ts. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  return (await addresses('themes')).themes.map(id => ({ url: siteUrl() + themeHref(id) }));
}
