import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/profile')

export default function ProfileRoute() {
  return <StockSensePage initialPage={'profile' as Page} />
}
