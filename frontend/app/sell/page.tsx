import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/sell')

export default function SellRoute() {
  return <StockSensePage initialPage={'sell' as Page} />
}
