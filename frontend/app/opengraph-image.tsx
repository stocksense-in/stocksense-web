// The picture shown when a link to any page is shared (WhatsApp, X, LinkedIn). Drawn once, at build time.
import { ImageResponse } from 'next/og'
import { SITE_NAME, TAGLINE } from '@/lib/seo'

export const alt = `${SITE_NAME}: ${TAGLINE}`
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function Image() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 90, background: '#ffffff', color: '#1b2130' }}>
      <div style={{ fontSize: 84, fontWeight: 700 }}>{SITE_NAME}</div>
      <div style={{ fontSize: 46, marginTop: 24 }}>{TAGLINE}</div>
      <div style={{ fontSize: 30, marginTop: 56, color: '#5b6375' }}>For learning, not investment advice.</div>
    </div>,
    size,
  )
}
