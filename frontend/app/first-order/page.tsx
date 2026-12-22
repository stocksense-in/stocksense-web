import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/first-order')

export default function FirstOrderRoute() {
  return <StockSensePage initialPage={'order' as Page} />
}
