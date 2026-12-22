import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/crash')

export default function CrashRoute() {
  return <StockSensePage initialPage={'crash' as Page} />
}
