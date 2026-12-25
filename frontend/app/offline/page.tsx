import { NeedsConnection } from '@/components/next/shell/NeedsConnection'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/offline')

export default function OfflineRoute() {
  return <NeedsConnection />
}
