import { pageMeta } from '@/lib/seo'

// The login page is a client component, so its metadata (kept out of search results) lives here.
export const metadata = pageMeta('/login')

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children
}
