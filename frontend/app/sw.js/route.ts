// The service worker's file, written once when the site is built. See lib/offline.ts.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { API_URL } from '@/lib/api'
import { hindiHref, lessonHref, RECALL_HREF } from '@/lib/addresses'
import { COURSES, LESSONS } from '@/lib/course'
import { hindiOn } from '@/lib/courseLang'
import { PATHS } from '@/lib/nav'
import { OFFLINE_PAGES, offlineOn, workerConfig, workerSource } from '@/lib/offline'
import { HOLD_MS, SHARE_TARGET, SHARED } from '@/lib/shared'

export const dynamic = 'force-static'

const code = (file: string) => readFileSync(path.join(process.cwd(), 'offline', file), 'utf8')

export function GET() {
  const config = workerConfig({
    version: process.env.NEXT_PUBLIC_BUILD ?? '',
    paths: OFFLINE_PAGES.map(p => PATHS[p]),
    // The Hindi ones only once they are public: a page that isn't found would stop the whole copy from being made.
    lessons: [...COURSES.flatMap(c => c.lessons).map(l => lessonHref(l.id)), RECALL_HREF, ...(hindiOn() ? [hindiHref(), ...LESSONS.map(l => hindiHref(l.id))] : [])],
    api: API_URL,
    share: { path: SHARE_TARGET.action, to: SHARED, hold: HOLD_MS },
  })
  return new Response(offlineOn() ? workerSource(config, code('worker.js')) : code('remove.js'), { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } })
}
