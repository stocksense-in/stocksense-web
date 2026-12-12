import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/screener')

export default function ScreenerRoute() {
  return <StockSensePage initialPage={'screener' as Page} />
}
