// What a browser remembers about copies of what it keeps, and when to remind someone to make one. Light, because Home loads it.
// Pure, no imports, tested in lib/savedCopy.test.ts. Saved by lib/copyStore.ts.

/** What this browser remembers about copies: when the last was made, that no reminder is wanted, and the one day it was shown. */
export interface CopyNote { v: 1; made?: string; no?: true; shown?: string }
export function parseNote(raw: string | null): CopyNote {
  try {
    const x = JSON.parse(raw ?? 'null') as Record<string, unknown> | null;
    if (x?.v !== 1) return { v: 1 };
    return { v: 1, ...(typeof x.made === 'string' && Number.isFinite(Date.parse(x.made)) && { made: x.made }), ...(x.no === true && { no: true as const }), ...(typeof x.shown === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.shown) && { shown: x.shown }) };
  } catch { return { v: 1 }; }
}

/** Goals and holdings together, from which losing them would hurt. */
export const MUCH = 4;
/** Shown on one day only, and never to someone who made a copy or said no. */
export const remind = (n: CopyNote, goals: number, holdings: number, today: string): boolean => goals + holdings >= MUCH && !n.made && !n.no && (!n.shown || n.shown === today);
