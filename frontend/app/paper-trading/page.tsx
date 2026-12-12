import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/paper-trading')

export default function PaperTradingRoute() {
  return <StockSensePage initialPage={'paper' as Page} />
}
