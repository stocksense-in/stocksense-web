import type { MetadataRoute } from 'next'
import { lessonHref } from '@/lib/addresses'
import { COURSES } from '@/lib/course'
import { siteUrl, sitemapEntries } from '@/lib/seo'

/** The site's own pages and the lessons. Companies, funds and themes come from the API, each in a sitemap of their own
 *  (app/stocks/sitemap.ts), so that the site can be built without it. */
export default function sitemap(): MetadataRoute.Sitemap {
  const lessons = COURSES.flatMap(c => c.lessons).map(l => ({ url: siteUrl() + lessonHref(l.id), priority: 0.8 }))
  return [...sitemapEntries(), ...lessons]
}
