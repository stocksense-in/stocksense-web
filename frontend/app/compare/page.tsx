import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/compare')

export default function CompareRoute() {
  return <StockSensePage initialPage={'compare' as Page} />
}
