import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/seo'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/login' },
    sitemap: ['', '/stocks', '/funds', '/themes'].map(at => `${siteUrl()}${at}/sitemap.xml`),
  }
}
