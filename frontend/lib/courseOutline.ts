// The two courses without their texts: the names of the lessons, and the pure logic for progress through them. Home, the front page,
// search and Practice need no more than this; the texts and the quizzes are in lib/course.ts, 28 kB that only a lesson's page needs.
// lib/courseOutline.test.ts keeps the names the same as the lessons' own. Progress is saved in this browser by lib/courseStore.ts.

export type CourseId = 'start' | 'after';
/** `words`: what else search should find it by. */
export interface LessonName { id: string; title: string; minutes: number; words?: string }
/** What progress has to know of a course. */
export interface Outline { id: CourseId; title: string; lessons: LessonName[]; minutes: number }

const outline = (id: CourseId, title: string, lessons: LessonName[]): Outline => ({ id, title, lessons, minutes: lessons.reduce((n, l) => n + l.minutes, 0) });

/** The nine lessons up to a first purchase: "the course", wherever one is counted. */
export const START_OUTLINE = outline('start', 'Your first trade', [
  { id: 'why-invest', title: 'Why invest at all', minutes: 4 },
  { id: 'options', title: 'Your options: FD, funds, stocks, gold', minutes: 5 },
  { id: 'demat', title: 'Opening a demat and trading account', minutes: 4 },
  { id: 'buying', title: 'How buying a share works', minutes: 5 },
  { id: 'reading', title: 'Reading a company before you buy', minutes: 5 },
  { id: 'sizing', title: 'How much to put in one stock', minutes: 4 },
  { id: 'sips', title: 'SIPs and mutual funds for your goals', minutes: 5 },
  { id: 'mistakes', title: 'Common mistakes to avoid', minutes: 4 },
  { id: 'taxes', title: 'Taxes: the basics', minutes: 4 },
]);

export const AFTER_OUTLINE = outline('after', 'After your first buy', [
  { id: 'results', title: 'Reading a quarterly result', minutes: 5, words: 'quarter earnings revenue profit margin year on year financials audit cash flow' },
  { id: 'checking', title: 'Checking on what you own', minutes: 4, words: 'portfolio review rebalance rebalancing how often statement cas mix' },
  { id: 'selling', title: 'When to sell, and when not to', minutes: 5, words: 'sell exit loss profit booking hold tax fall' },
  { id: 'choosing-fund', title: 'Choosing a mutual fund', minutes: 5, words: 'index active direct regular expense ratio cost exit load consistency mf' },
  { id: 'regular-direct', title: 'Regular or direct: which plan do you hold?', minutes: 4, words: 'regular direct plan commission distributor bank agent switch elss exit load mutual fund' },
  { id: 'small-companies', title: 'Smaller companies: the pull and the risk', minutes: 5, words: 'small cap smallcap midcap niche risk liquidity circuit' },
  { id: 'ipos', title: 'IPOs: how they work, and why waiting is fine', minutes: 5, words: 'ipo apply allotment lot upi asba listing gain prospectus drhp rhp sme gmp' },
  { id: 'tips', title: 'Is it research, or a tip?', minutes: 5, words: 'scam fraud tip telegram whatsapp fake app sebi registered guaranteed returns pump dump' },
]);

export const OUTLINES: Outline[] = [START_OUTLINE, AFTER_OUTLINE];

// ── Quiz ──

/** Every lesson asks this many. */
const QUESTIONS = 3;
/** Quiz answers needed out of 3 to complete a lesson. */
export const PASS = 2;
export const passed = (correct: number) => correct >= PASS;

// ── Progress: through the first course unless it is given another ──

export interface Progress {
  version: 1;
  done: string[];                  // lesson ids completed, in course order
  best: Record<string, number>;    // best quiz score per lesson tried, 0–3
  last: string | null;             // the lesson opened most recently
}

export const emptyProgress = (): Progress => ({ version: 1, done: [], best: {}, last: null });

const inCourse = (c: Outline, id: string) => c.lessons.find(l => l.id === id);

const order = (c: Outline, ids: Iterable<string>) => {
  const set = new Set(ids);
  return c.lessons.filter(l => set.has(l.id)).map(l => l.id);
};

/** Progress from what was saved; anything malformed or unknown is dropped, never thrown. */
export function parseProgress(raw: string | null, c: Outline = START_OUTLINE): Progress {
  if (!raw) return emptyProgress();
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return emptyProgress(); }
  if (!v || typeof v !== 'object' || (v as { version?: unknown }).version !== 1) return emptyProgress();
  const o = v as { done?: unknown; best?: unknown; last?: unknown };
  const best: Record<string, number> = {};
  if (o.best && typeof o.best === 'object' && !Array.isArray(o.best)) {
    for (const [id, n] of Object.entries(o.best as Record<string, unknown>)) {
      if (inCourse(c, id) && typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= QUESTIONS) best[id] = n;
    }
  }
  const done = Array.isArray(o.done) ? order(c, o.done.filter((x): x is string => typeof x === 'string')) : [];
  const last = typeof o.last === 'string' && inCourse(c, o.last) ? o.last : null;
  return { version: 1, done, best, last };
}

/** Remember the lesson just opened, for "continue where you left off". */
export function visit(p: Progress, id: string, c: Outline = START_OUTLINE): Progress {
  if (!inCourse(c, id) || p.last === id) return p;
  return { ...p, last: id };
}

/** Record a quiz result: keeps the best score, and completes the lesson once it is passed. */
export function record(p: Progress, id: string, correct: number, c: Outline = START_OUTLINE): Progress {
  if (!inCourse(c, id)) return p;
  const best = Math.max(p.best[id] ?? 0, correct);
  const done = passed(correct) ? order(c, [...p.done, id]) : p.done;
  return { ...p, done, best: { ...p.best, [id]: best }, last: id };
}

/** The lesson to continue with: the one left open if unfinished, else the next unfinished after it. */
export function nextLesson(p: Progress): LessonName | null;
export function nextLesson<L extends { id: string }>(p: Progress, c: { lessons: L[] }): L | null;
export function nextLesson(p: Progress, c: { lessons: { id: string }[] } = START_OUTLINE): { id: string } | null {
  const todo = (l: { id: string }) => !p.done.includes(l.id);
  const at = p.last ? c.lessons.findIndex(l => l.id === p.last) : -1;
  if (at >= 0 && todo(c.lessons[at])) return c.lessons[at];
  return c.lessons.slice(at + 1).find(todo) ?? c.lessons.find(todo) ?? null;
}

/** Where someone who has just practised goes on: the lesson that sent them, whose quiz is still open, or the next one. */
export function goOn(p: Progress): { label: string; href: string } | null {
  const l = nextLesson(p);
  if (!l) return null;
  if (!started(p)) return { label: 'Start the course', href: '/course' };
  return { label: l.id === p.last ? `Back to lesson ${START_OUTLINE.lessons.indexOf(l) + 1}` : 'Next lesson', href: `/course/${l.id}` };
}

/** Whether this browser has opened a lesson or tried a quiz. */
export const started = (p: Progress) => p.last !== null || p.done.length > 0 || Object.keys(p.best).length > 0;

export const percentDone = (p: Progress, c: Outline = START_OUTLINE) => Math.round(100 * p.done.length / c.lessons.length);
export const finished = (p: Progress, c: Outline = START_OUTLINE) => p.done.length === c.lessons.length;
