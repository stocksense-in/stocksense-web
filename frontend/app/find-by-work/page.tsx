import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/find-by-work')

export default function FindByWorkRoute() {
  return <StockSensePage initialPage={'work' as Page} />
}
