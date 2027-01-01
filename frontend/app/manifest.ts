import type { MetadataRoute } from 'next'
import { ICONS, SHORTCUTS } from '@/lib/appIcons'
import { PATHS } from '@/lib/nav'
import { offlineOn } from '@/lib/offline'
import { DESCRIPTION, SITE_NAME } from '@/lib/seo'
import { SHARE_TARGET } from '@/lib/shared'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: DESCRIPTION,
    lang: 'en-IN',
    // The course opens with or without a connection; the home page doesn't.
    start_url: PATHS.course,
    scope: '/',
    display: 'standalone',
    // The splash screen and the bar above it. There is one pair for everybody; once a page is up, Shell.tsx sets the bar to the chosen theme.
    background_color: '#F5F7FA',
    theme_color: '#FFFFFF',
    categories: ['education', 'finance'],
    icons: ICONS.map(i => ({ src: `/icons/${i.file}`, sizes: `${i.size}x${i.size}`, type: 'image/png', purpose: i.full ? 'maskable' as const : 'any' as const })),
    shortcuts: SHORTCUTS.map(s => ({ name: s.name, url: PATHS[s.page], icons: [{ src: `/icons/${ICONS[0].file}`, sizes: '192x192', type: 'image/png' }] })),
    // Only the service worker can take a shared message without our server getting it, so without one it isn't offered.
    ...(offlineOn() && { share_target: SHARE_TARGET }),
  }
}
