// Where a phone sends a message that is shared with the installed app. The service worker takes it there, inside the phone (offline/worker.js).
// This answers only when there is no worker: on a first start, or once it is switched off. The message has then come to us in the request's
// body, which nothing here opens, keeps or logs; the page says so and asks for the message again.
// It is a route of its own because Next.js reads the body of a form sent to a page, and proxy.ts isn't asked about this address.
import { NOT_SHARED, TIP_PATH } from '@/lib/shared'

export const dynamic = 'force-dynamic'

const to = (place: string) => new Response(null, { status: 303, headers: { Location: place, 'Cache-Control': 'no-store' } })

export function POST() { return to(NOT_SHARED) }
/** Somebody opening the address by hand. */
export function GET() { return to(TIP_PATH) }
