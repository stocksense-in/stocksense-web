// A timer for figures that are asked for again and again. A phone keeps pages open behind others for days: while nobody can see the
// page it asks for nothing, and it catches up once, at once, when somebody comes back to it. Pure, tested in lib/whileSeen.test.ts.

type Page = Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>;

/** Runs `run` every `ms` while the page can be seen. Gives back what stops it. */
export function whileSeen(run: () => void, ms: number, page: Page = document): () => void {
  let missed = false;
  const t = setInterval(() => { if (page.hidden) missed = true; else run(); }, ms);
  const back = () => { if (!page.hidden && missed) { missed = false; run(); } };
  page.addEventListener('visibilitychange', back);
  return () => { clearInterval(t); page.removeEventListener('visibilitychange', back); };
}
