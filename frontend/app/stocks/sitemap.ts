import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { companyHref } from '@/lib/company';
import { siteUrl } from '@/lib/seo';
import { addresses } from '@/lib/server';

/** Every company whose page has something to say. Asked for when it is read, not when the site is built. Without the API it
 *  answers an error, and a search engine keeps the list it has. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  return (await addresses('companies')).companies.filter(c => c.enough).map(c => ({ url: siteUrl() + companyHref(c.symbol) }));
}
