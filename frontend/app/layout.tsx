import type { Metadata } from 'next'
import './globals.css'
import { DESCRIPTION, pageMeta, route, SITE_NAME, siteUrl } from '@/lib/seo'

const home = pageMeta('/')

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: route('/').title, template: `%s · ${SITE_NAME}` },
  description: DESCRIPTION,
  openGraph: home.openGraph,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  )
}