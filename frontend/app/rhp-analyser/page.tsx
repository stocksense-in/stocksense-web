import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/rhp-analyser')

export default function RHPRoute() {
  return <StockSensePage initialPage={'rhp' as Page} />
}
