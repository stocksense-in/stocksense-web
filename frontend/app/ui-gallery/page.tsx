import { notFound } from 'next/navigation'
import { Gallery } from '@/components/next/gallery/Gallery'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/ui-gallery')

/** The new interface's building blocks, for people working on the site. Not served in production. */
export default function GalleryRoute() {
  if (process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_UI_GALLERY !== 'on') notFound()
  return <Gallery />
}
