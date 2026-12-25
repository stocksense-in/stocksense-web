// The icon iPhones use. They round its corners themselves, so it fills the square.
import { ImageResponse } from 'next/og'
import { markSvg } from '@/lib/appIcons'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a picture, not into a page
  return new ImageResponse(<img src={`data:image/svg+xml,${encodeURIComponent(markSvg(true))}`} width={size.width} height={size.height} />, size)
}
