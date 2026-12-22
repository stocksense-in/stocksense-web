import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/tip-check')

export default function TipCheckRoute() {
  return <StockSensePage initialPage={'tip' as Page} />
}
