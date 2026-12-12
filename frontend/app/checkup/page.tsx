import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/checkup')

export default function CheckupRoute() {
  return <StockSensePage initialPage={'checkup' as Page} />
}
