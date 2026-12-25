import type { Metadata, Viewport } from 'next'
import { Anek_Latin } from 'next/font/google'
import './globals.css'
import './next.css'
import { OfflineWorker } from '@/components/OfflineWorker'
import { catchScript } from '@/lib/install'
import { PATHS } from '@/lib/nav'
import { OFFLINE_PAGES, offlineOn } from '@/lib/offline'
import { DESCRIPTION, pageMeta, route, SITE_NAME, siteUrl } from '@/lib/seo'
import { bootScript, defaultUi } from '@/lib/uiVersion'

const home = pageMeta('/')

// The new interface's typeface: tabular figures, and the rupee sign (in latin-ext).
const anek = Anek_Latin({ subsets: ['latin', 'latin-ext'], display: 'swap', variable: '--nx-font-face' })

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
    <html lang="en" className={anek.variable} data-ui={defaultUi()} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript(defaultUi()) + ';' + catchScript }} />
      </head>
      <body>
        {children}
        <OfflineWorker on={offlineOn()} build={process.env.NEXT_PUBLIC_BUILD ?? ''} pages={OFFLINE_PAGES.map(p => PATHS[p]).join()} />
      </body>
    </html>
  )
}
