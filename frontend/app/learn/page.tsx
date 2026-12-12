import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/learn')

export default function LearnRoute() {
  return <StockSensePage initialPage={'learn' as Page} />
}
