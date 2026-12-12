import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/goals')

export default function GoalsRoute() {
  return <StockSensePage initialPage={'goals' as Page} />
}
