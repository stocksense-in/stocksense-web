import { LegalPage } from '@/components/next/pages/LegalPage'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta('/terms')

/** A draft until NEXT_PUBLIC_LEGAL=approved: not found in public builds. See lib/legal.ts. */
export default function TermsRoute() {
  return <LegalPage id="terms" />
}
