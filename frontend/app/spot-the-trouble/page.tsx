import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/spot-the-trouble')

export default function SpotTheTroubleRoute() {
  return <StockSensePage initialPage={'spot' as Page} />
}
