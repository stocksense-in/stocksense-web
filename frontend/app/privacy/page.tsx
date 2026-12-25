import { LegalPage } from '@/components/next/pages/LegalPage'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/privacy')

/** A draft until NEXT_PUBLIC_LEGAL=approved: not found in public builds. See lib/legal.ts. */
export default function PrivacyRoute() {
  return <LegalPage id="privacy" />
}
