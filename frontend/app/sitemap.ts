import type { MetadataRoute } from 'next'
import { hindiHref, lessonHref, metricHref } from '@/lib/addresses'
import { COURSES, LESSONS } from '@/lib/course'
import { hindiChecked } from '@/lib/courseLang'
import { METRIC_KEYS } from '@/lib/metricContent'
import { siteUrl, sitemapEntries } from '@/lib/seo'

/** The site's own pages, the lessons and the metrics. Companies, funds, ETFs and themes come from the API, each in a sitemap of their own
 *  (app/stocks/sitemap.ts), so that the site can be built without it. */
export default function sitemap(): MetadataRoute.Sitemap {
  const lessons = COURSES.flatMap(c => c.lessons).map(l => ({ url: siteUrl() + lessonHref(l.id), priority: 0.8 }))
  const hindi = hindiChecked() ? [undefined, ...LESSONS.map(l => l.id)].map(id => ({ url: siteUrl() + hindiHref(id), priority: 0.8 })) : []
  const metrics = METRIC_KEYS.map(k => ({ url: siteUrl() + metricHref(k), priority: 0.8 }))
  return [...sitemapEntries(), ...lessons, ...hindi, ...metrics]
}
