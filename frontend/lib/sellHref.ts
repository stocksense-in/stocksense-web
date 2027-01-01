// Links to /sell, apart from its sums so that a page with only a link doesn't load them. Tested in lib/sell.test.ts.
// What follows # never leaves the browser, so a server can't see that someone is thinking of selling.
export const sellHref = (o: { held?: number; symbol?: string; goal?: number } = {}): string =>
  `/sell${o.held !== undefined ? `#own=${o.held}` : o.symbol ? `#s=${encodeURIComponent(o.symbol.toUpperCase())}` : o.goal !== undefined ? `#goal=${o.goal}` : ''}`;
export function fromHash(hash: string): { held?: number; symbol?: string; goal?: number } {
  const p = new URLSearchParams(hash.replace(/^#/, '')), id = (k: string) => (/^[1-9]\d{0,8}$/.test(p.get(k) ?? '') ? Number(p.get(k)) : undefined), s = p.get('s') ?? '';
  return { ...(id('own') !== undefined && { held: id('own') }), ...(/^[A-Za-z0-9&_-]{1,20}$/.test(s) && { symbol: s.toUpperCase() }), ...(id('goal') !== undefined && { goal: id('goal') }) };
}
