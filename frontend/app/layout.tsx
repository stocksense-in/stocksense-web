import type { Metadata, Viewport } from 'next'
import { Anek_Latin } from 'next/font/google'
import localFont from 'next/font/local'
import './globals.css'
import './next.css'
import { aheadScript } from '@/lib/ahead'
import { API_URL } from '@/lib/api'
import { OfflineWorker } from '@/components/OfflineWorker'
import { catchScript } from '@/lib/install'
import { PATHS } from '@/lib/nav'
import { OFFLINE_PAGES, offlineOn } from '@/lib/offline'
import { openingScript } from '@/lib/opening'
import { DESCRIPTION, pageMeta, route, SITE_NAME, siteUrl } from '@/lib/seo'
import { bootScript, defaultUi } from '@/lib/uiVersion'

const home = pageMeta('/')

// The new interface's typeface, with tabular figures. Letters such as ā are in a second file, fetched when a page has one.
const anek = Anek_Latin({ subsets: ['latin'], display: 'swap', variable: '--nx-font-face' })

// The rupee sign is in that second file too, and every page has one: 36 kB for one character. This is Anek Latin's own ₹ in a file
// of 1 kB (`pyftsubset AnekLatin.woff2 --unicodes=U+20B9 --layout-features=*`). SIL Open Font License, © The Anek Project Authors.
const rupee = localFont({ src: './rupee.woff2', weight: '100 800', display: 'swap', variable: '--nx-font-rupee', adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+20B9' }] })

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: route('/').title, template: `%s · ${SITE_NAME}` },
  description: DESCRIPTION,
  appleWebApp: { title: SITE_NAME, statusBarStyle: 'default' }, // the name under the icon on an iPhone
  openGraph: home.openGraph,
  twitter: home.twitter,
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    // The head script sets data-ui and data-theme from this browser's saved choice before anything is painted.
    <html lang="en" className={`${rupee.variable} ${anek.variable}`} data-ui={defaultUi()} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript(defaultUi()) + ';' + openingScript() + ';' + catchScript }} />
        {/* The prices come from another server: greeting it now saves every page's first question the wait. */}
        <link rel="preconnect" href={API_URL} crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: aheadScript(API_URL) }} />
      </head>
      <body>
        {children}
        <OfflineWorker on={offlineOn()} build={process.env.NEXT_PUBLIC_BUILD ?? ''} pages={OFFLINE_PAGES.map(p => PATHS[p]).join()} />
      </body>
    </html>
  )
}
