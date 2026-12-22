import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/themes')

export default function ThemesRoute() {
  return <StockSensePage initialPage={'themes' as Page} />
}
