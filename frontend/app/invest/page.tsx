import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/invest')

export default function InvestRoute() {
  return <StockSensePage initialPage={'invest' as Page} />
}
