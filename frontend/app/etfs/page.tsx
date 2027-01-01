import StockSensePage from '@/app/page'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/etfs')

export default function EtfsRoute() {
  return <StockSensePage initialPage="etf" />
}
