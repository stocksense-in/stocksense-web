// Checking a prospectus: what stops a file before it is sent, what a failure means, and the result in one
// sentence. Pure, with only type imports: tested in lib/prospectus.test.ts.
import type { ScanFinding, ScanResult } from './api';

export const MAX_MB = 60; // the API's own limit

/** Why this file can't be checked, or null when it can be sent. */
export function fileProblem(f: { name: string; type: string; size: number }): string | null {
  if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') return 'That isn’t a PDF. Choose the prospectus as a PDF file.';
  if (f.size > MAX_MB * 1024 * 1024) return `That file is over ${MAX_MB} MB. Upload only the prospectus, not the annexures.`;
  return null;
}

/** An error from scanProspectus in words for the page: `offline` when the checker didn't answer at all. */
export function scanProblem(error: string): { offline: boolean; text: string } {
  if (/^The scanner( at .*)? isn't reachable/.test(error)) return { offline: true, text: 'The checker isn’t available right now.' };
  const scanned = 'Scanned copies often have no readable text. Try the version on SEBI’s site.';
  if (/^The scanner returned an error/.test(error)) return { offline: false, text: `The checker couldn’t finish this file. ${scanned}` };
  return { offline: false, text: /couldn't read/i.test(error) ? `${error} ${scanned}` : error };
}

const RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };
export const LEVEL: Record<string, string> = { high: 'Serious', medium: 'Read closely', low: 'Minor' };

/** Most serious first, keeping the checker's order within a level. The minor ones are apart. */
export function byLevel(findings: ScanFinding[]): { main: ScanFinding[]; minor: ScanFinding[] } {
  const sorted = [...findings].sort((a, b) => (RANK[a.severity] ?? 1) - (RANK[b.severity] ?? 1));
  return { main: sorted.filter(f => f.severity !== 'low'), minor: sorted.filter(f => f.severity === 'low') };
}

/** "4 things to read closely, 2 of them serious. 8 other checks found nothing." */
export function resultSentence(r: ScanResult): string {
  const { main, minor } = byLevel(r.findings);
  const unread = r.unread?.length ?? 0;
  const checks = r.findings.length + r.clear.length;
  const pages = `${r.pages.toLocaleString('en-IN')} ${r.pages === 1 ? 'page' : 'pages'}`;
  const silent = unread ? ` ${unread} ${unread === 1 ? 'check' : 'checks'} couldn’t be made.` : '';
  if (!r.findings.length) return `We found nothing in ${checks} checks of ${pages}.${silent}`;
  const serious = main.filter(f => f.severity === 'high').length;
  const lead = !main.length ? `Nothing serious, and ${minor.length} minor ${minor.length === 1 ? 'point' : 'points'}.`
    : `${main.length} ${main.length === 1 ? 'thing' : 'things'} to read closely${!serious ? '' : main.length === 1 ? ', and it’s serious' : serious === main.length ? ', all of them serious' : `, ${serious} of them serious`}.`;
  const rest = r.clear.length ? ` ${r.clear.length} other ${r.clear.length === 1 ? 'check' : 'checks'} found nothing.` : '';
  return lead + rest + silent;
}

export const QUOTE_MAX = 300;
/** The start of a long quote, cut at a word; null when it is short enough to show whole. */
export function shortQuote(q: string): string | null {
  if (q.length <= QUOTE_MAX) return null;
  const cut = q.slice(0, QUOTE_MAX);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), QUOTE_MAX - 40)).trimEnd()}…`;
}
