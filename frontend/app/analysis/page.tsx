import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/analysis')

export default function AnalysisRoute() {
  return <StockSensePage initialPage={'analysis' as Page} />
}