import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'

export default function GoalsRoute() {
  return <StockSensePage initialPage={'goals' as Page} />
}
