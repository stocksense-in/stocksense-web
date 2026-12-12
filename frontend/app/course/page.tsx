import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/course')

export default function CourseRoute() {
  return <StockSensePage initialPage={'course' as Page} />
}
