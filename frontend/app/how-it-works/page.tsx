import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/how-it-works')

export default function HowItWorksRoute() {
  return <StockSensePage initialPage={'how' as Page} />
}
