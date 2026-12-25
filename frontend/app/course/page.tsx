import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'
import { languages } from './languages'

const meta = pageMeta('/course')
export const metadata = { ...meta, alternates: { ...meta.alternates, ...languages() } }

export default function CourseRoute() {
  return <StockSensePage initialPage={'course' as Page} />
}
