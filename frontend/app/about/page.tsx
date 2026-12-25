import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/about')

export default function AboutRoute() {
  return <StockSensePage initialPage={'about' as Page} />
}
