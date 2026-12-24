import type { Metadata } from 'next'
import { Stopped } from '@/components/next/shell/Stopped'

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } }

export default function NotFound() {
  return (
    <Stopped title="There is no page at this address">
      The link may be old or mistyped. Anything you saved in this browser, such as a watchlist or a practice portfolio, is still there.
    </Stopped>
  )
}
