import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/first-sip')

export default function FirstSipRoute() {
  return <StockSensePage initialPage={'sip' as Page} />
}
