// Looking back at finished lessons: which come back, when, and with which question. A lesson returns after two days, then a week,
// three weeks and two months, and then no more. A question missed returns in two days. The questions are in lib/recallQuestions.ts.
// Pure, tested in lib/recall.test.ts. Saved in this browser by lib/recallStore.ts.
//
// Days are Indian ones ('2026-12-25') whatever the device's time zone, so travelling doesn't move them.

/** Days from finishing a lesson to its first question, and from each right answer to the next one. */
export const GAPS = [2, 7, 21, 60];
/** Questions in a day at most, however many lessons are due. */
export const ROUND = 5;
/** Days from one round to the next. What is due in between waits. */
export const REST = 2;
/** Days that "Not now" lasts: longer each time it is pressed without a round in between. */
export const PUT_OFF = [7, 21, 60];

export interface Memory {
  on: string;        // the day it was finished, or last asked about
  step: number;      // how many of GAPS are behind it: at GAPS.length it doesn't come back
  asked: string[];   // questions already asked, the latest last
  missed?: string;   // the question to ask again
}

export interface Recall {
  version: 1;
  lessons: Record<string, Memory>;
  round: { on: string; n: number } | null;       // the latest day with an answer, and how many it had
  later: { on: string; times: number } | null;   // when "Not now" was last pressed, and how often in a row
}

export const emptyRecall = (): Recall => ({ version: 1, lessons: {}, round: null, later: null });

const DAY_MS = 86_400_000;
export const dayOf = (at: Date): string => new Date(at.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && addDays(v, 0) === v;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** What was saved; anything malformed is dropped, never thrown. */
export function parseRecall(raw: string | null): Recall {
  let v: unknown;
  try { v = JSON.parse(raw ?? ''); } catch { return emptyRecall(); }
  if (!isObject(v) || v.version !== 1) return emptyRecall();
  const lessons: Record<string, Memory> = {};
  for (const [id, m] of Object.entries(isObject(v.lessons) ? v.lessons : {})) {
    if (!isObject(m) || !isDay(m.on) || !isCount(m.step)) continue;
    lessons[id] = {
      on: m.on, step: Math.min(m.step, GAPS.length),
      asked: Array.isArray(m.asked) ? m.asked.filter((x): x is string => typeof x === 'string') : [],
      ...(typeof m.missed === 'string' ? { missed: m.missed } : {}),
    };
  }
  const { round, later } = v;
  return {
    version: 1, lessons,
    round: isObject(round) && isDay(round.on) && isCount(round.n) ? { on: round.on, n: round.n } : null,
    later: isObject(later) && isDay(later.on) && isCount(later.times) && later.times > 0 ? { on: later.on, times: later.times } : null,
  };
}

/**
 * Brings what is saved in line with the lessons finished (`done`, of both courses). A lesson not seen before starts today, also
 * one finished long ago: the course never saved when. One no longer finished, or no longer in the course, is forgotten.
 * A day still to come was saved while the device's clock was ahead. It becomes today, or the lesson might not return for years.
 * Gives back the same object when there is nothing to change.
 */
export function sync(r: Recall, done: string[], today: string): Recall {
  const ids = Object.keys(r.lessons);
  const ahead = (x: { on: string } | null) => x !== null && x.on > today;
  if (ids.length === done.length && done.every(id => r.lessons[id] && !ahead(r.lessons[id])) && !ahead(r.round) && !ahead(r.later)) return r;
  const lessons: Record<string, Memory> = {};
  for (const id of done) {
    const m = r.lessons[id];
    lessons[id] = !m ? { on: today, step: 0, asked: [] } : ahead(m) ? { ...m, on: today } : m;
  }
  return { version: 1, lessons, round: ahead(r.round) ? null : r.round, later: r.later && ahead(r.later) ? { ...r.later, on: today } : r.later };
}

/** The day a lesson comes back, or null when it has been remembered often enough. */
export const backOn = (m: Memory): string | null => (m.step < GAPS.length ? addDays(m.on, GAPS[m.step]) : null);

/** The lessons to ask about today: those missed first, then the ones waiting longest, then in the order of `done`. */
export function due(r: Recall, done: string[], today: string): string[] {
  const { round } = r;
  const room = !round || today >= addDays(round.on, REST) ? ROUND : round.on === today ? Math.max(0, ROUND - round.n) : 0;
  return done
    .flatMap((id, i) => {
      const m = Object.hasOwn(r.lessons, id) ? r.lessons[id] : null;
      const day = m && backOn(m);
      return m && day && day <= today ? [{ id, i, day, missed: m.missed ? 0 : 1 }] : [];
    })
    .sort((a, b) => a.missed - b.missed || (a.day < b.day ? -1 : a.day > b.day ? 1 : a.i - b.i))
    .slice(0, room)
    .map(x => x.id);
}

/** Whether "Not now" still holds. */
export const isPutOff = (r: Recall, today: string): boolean => r.later !== null && today < addDays(r.later.on, putOffDays(r.later.times));
export const putOffDays = (times: number): number => PUT_OFF[Math.min(times, PUT_OFF.length) - 1];

export const putOff = (r: Recall, today: string): Recall => ({ ...r, later: { on: today, times: (r.later?.times ?? 0) + 1 } });

/** Which of a lesson's questions comes next: the one missed, else one not asked yet, else the one asked longest ago. */
export function pick(m: Memory | undefined, ids: string[]): string | undefined {
  if (!m) return ids[0];
  if (m.missed && ids.includes(m.missed)) return m.missed;
  return ids.find(id => !m.asked.includes(id)) ?? m.asked.find(id => ids.includes(id)) ?? ids[0];
}

/** After an answer. It counts at once, so a round left halfway keeps what was done. */
export function answered(r: Recall, lesson: string, question: string, right: boolean, today: string): Recall {
  const m = r.lessons[lesson];
  if (!m) return r;
  return {
    ...r,
    lessons: { ...r.lessons, [lesson]: {
      on: today, step: right ? Math.min(m.step + 1, GAPS.length) : 0,
      asked: [...m.asked.filter(x => x !== question), question], ...(right ? {} : { missed: question }),
    } },
    round: { on: today, n: (r.round?.on === today ? r.round.n : 0) + 1 },
    later: null,
  };
}
