import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/geopolitics-engine')

export default function GeoRoute() {
  return <StockSensePage initialPage={'geo' as Page} />
}
