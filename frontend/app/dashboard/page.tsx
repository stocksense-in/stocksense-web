import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/dashboard')

export default function DashboardRoute() {
  return <StockSensePage initialPage={'dashboard' as Page} />
}
