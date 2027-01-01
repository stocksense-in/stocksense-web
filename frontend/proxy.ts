// Two things happen here, before anything is drawn. Companies, funds, lessons and themes had their addresses in a query until December
// 2026 (/analysis?s=INFY). Those links are out in messages and bookmarks, so they lead to the new ones for good. And every page has one
// address: whatever else is written for it leads there, and all that name nothing share one "not found" (settle in lib/addresses.ts).
import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { movedTo, settle, type Listed } from '@/lib/addresses';
import { LESSON_IDS } from '@/lib/lessonNames';
import { keeping } from '@/lib/listed';

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, ''); // as in lib/api.ts, without what a browser needs
const MINUTE = 60_000;
const lessons: ReadonlySet<string> = new Set(LESSON_IDS);

/** Companies, funds, ETFs and themes are added once an evening at most. */
const lists = keeping(async (): Promise<Listed> => {
  const res = await fetch(`${API_URL}/addresses`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(3_000) });
  if (!res.ok) throw new Error(`The API answered ${res.status}`);
  const all = await res.json() as { companies: { symbol: string }[]; funds: { code: number; name: string }[]; themes: string[]; etfs?: { symbol: string; was: string[] }[] };
  return {
    lessons, // an empty list means that the API has lost its data, not that nothing exists
    companies: all.companies.length ? new Set(all.companies.map(c => c.symbol)) : undefined,
    funds: all.funds.length ? new Map(all.funds.map(f => [f.code, f.name])) : undefined,
    themes: all.themes.length ? new Set(all.themes) : undefined,
    // an earlier symbol first, so that one which is somebody's today leads to them
    etfs: all.etfs?.length ? new Map([...all.etfs.flatMap(e => e.was.map(w => [w, e.symbol] as const)), ...all.etfs.map(e => [e.symbol, e.symbol] as const)]) : undefined,
  };
}, { fresh: 30 * MINUTE, again: MINUTE });

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname, searchParams } = request.nextUrl;
  const moved = movedTo(pathname, searchParams);
  if (moved) return NextResponse.redirect(new URL(moved, request.nextUrl), 308);

  const asks = /^\/(stocks|funds|etfs|themes)\/./.test(pathname);
  let to = settle(pathname, (asks ? await lists.get(p => event.waitUntil(p)) : null) ?? { lessons });
  if (to && 'none' in to && asks) to = settle(pathname, await lists.newer() ?? { lessons }); // it may be new
  if (!to) return NextResponse.next();

  const url = request.nextUrl.clone();
  if ('go' in to) {
    url.pathname = to.go;
    // For an hour only: a fund can be renamed, and be given its old name back.
    return NextResponse.redirect(url, { status: 308, headers: { 'Cache-Control': 'public, max-age=3600' } });
  }
  if ('none' in to && to.none.includes('/opengraph-image')) return new NextResponse(null, { status: 404 });
  url.pathname = 'none' in to ? to.none : to.draw;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: [
    { source: '/analysis', has: [{ type: 'query', key: 's' }] },
    { source: '/funds', has: [{ type: 'query', key: 'code' }] },
    { source: '/course', has: [{ type: 'query', key: 'lesson' }] },
    { source: '/themes', has: [{ type: 'query', key: 't' }] },
    '/stocks/:path+', '/funds/:path+', '/etfs/:path+', '/themes/:path+', '/learn/:path+', '/course/:path+',
  ],
};
