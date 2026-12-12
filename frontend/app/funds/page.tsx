import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/funds')

export default function FundsRoute() {
  return <StockSensePage initialPage={'funds' as Page} />
}
