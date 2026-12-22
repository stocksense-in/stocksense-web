import StockSensePage from '@/app/page'
import type { Page } from '@/lib/types'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/what-changed')

export default function WhatChangedRoute() {
  return <StockSensePage initialPage={'changes' as Page} />
}
