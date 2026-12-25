import type { MetadataRoute } from 'next'
import { hindiHref, lessonHref } from '@/lib/addresses'
import { COURSES, LESSONS } from '@/lib/course'
import { hindiChecked } from '@/lib/courseLang'
import { siteUrl, sitemapEntries } from '@/lib/seo'

/** The site's own pages and the lessons. Companies, funds and themes come from the API, each in a sitemap of their own
 *  (app/stocks/sitemap.ts), so that the site can be built without it. */
export default function sitemap(): MetadataRoute.Sitemap {
  const lessons = COURSES.flatMap(c => c.lessons).map(l => ({ url: siteUrl() + lessonHref(l.id), priority: 0.8 }))
  const hindi = hindiChecked() ? [undefined, ...LESSONS.map(l => l.id)].map(id => ({ url: siteUrl() + hindiHref(id), priority: 0.8 })) : []
  return [...sitemapEntries(), ...lessons, ...hindi]
}
