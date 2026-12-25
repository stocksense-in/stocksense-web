// The home-screen icons, drawn once when the site is built (lib/appIcons.ts).
import { ImageResponse } from 'next/og'
import { ICONS, markSvg } from '@/lib/appIcons'

export const dynamic = 'force-static'
export const dynamicParams = false
export const generateStaticParams = () => ICONS.map(({ file }) => ({ file }))

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params
  const icon = ICONS.find(i => i.file === file)
  if (!icon) return new Response(null, { status: 404 })
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a picture, not into a page
  return new ImageResponse(<img src={`data:image/svg+xml,${encodeURIComponent(markSvg(icon.full))}`} width={icon.size} height={icon.size} />, { width: icon.size, height: icon.size })
}
