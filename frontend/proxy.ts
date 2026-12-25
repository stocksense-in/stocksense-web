// Companies, funds, lessons and themes had their addresses in a query until December 2026 (/analysis?s=INFY). Those links
// are out in messages and bookmarks, so they lead to the new ones for good. Nothing else passes through here.
import { NextResponse, type NextRequest } from 'next/server';
import { movedTo } from '@/lib/addresses';

export function proxy(request: NextRequest) {
  const to = movedTo(request.nextUrl.pathname, request.nextUrl.searchParams);
  return to ? NextResponse.redirect(new URL(to, request.nextUrl), 308) : NextResponse.next();
}

export const config = {
  matcher: [
    { source: '/analysis', has: [{ type: 'query', key: 's' }] },
    { source: '/funds', has: [{ type: 'query', key: 'code' }] },
    { source: '/course', has: [{ type: 'query', key: 'lesson' }] },
    { source: '/themes', has: [{ type: 'query', key: 't' }] },
  ],
};
