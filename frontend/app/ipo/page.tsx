import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/ipo')

export default function IPORoute() {
  return <StockSensePage initialPage={'ipo' as Page} />
}