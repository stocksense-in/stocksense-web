// The service worker's file, written once when the site is built. See lib/offline.ts.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { API_URL } from '@/lib/api'
import { lessonHref } from '@/lib/addresses'
import { COURSES } from '@/lib/course'
import { PATHS } from '@/lib/nav'
import { OFFLINE_PAGES, offlineOn, workerConfig, workerSource } from '@/lib/offline'

export const dynamic = 'force-static'

const code = (file: string) => readFileSync(path.join(process.cwd(), 'offline', file), 'utf8')

export function GET() {
  const config = workerConfig({
    version: process.env.NEXT_PUBLIC_BUILD ?? '',
    paths: OFFLINE_PAGES.map(p => PATHS[p]),
    lessons: COURSES.flatMap(c => c.lessons).map(l => lessonHref(l.id)),
    api: API_URL,
  })
  return new Response(offlineOn() ? workerSource(config, code('worker.js')) : code('remove.js'), { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } })
}
