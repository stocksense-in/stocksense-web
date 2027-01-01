// The course in two languages: what a translation is, the switch that shows it, and the checks that hold it to the English.
// The Hindi itself is in lib/courseHindi.ts. Pure, tested in lib/courseLang.test.ts and lib/courseHindi.test.ts.
import type { CourseLink, Lesson, Question } from './course';

export type CourseLang = 'en' | 'hi';
export const parseLang = (raw: string | null): CourseLang | null => (raw === 'en' || raw === 'hi' ? raw : null);

/** The Hindi is a draft until somebody who grew up with the language has read docs/hindi-review.md and corrected it. Then:
 *  NEXT_PUBLIC_HINDI=checked. next.config.ts refuses to build with that while a lesson no longer matches its English. */
export const hindiChecked = (env: string | undefined = process.env.NEXT_PUBLIC_HINDI): boolean => env === 'checked';

/** Shown while developing, with a note that it is a draft. A public build without the switch answers "not found". */
export const hindiOn = (env: string | undefined = process.env.NEXT_PUBLIC_HINDI, mode: string | undefined = process.env.NODE_ENV): boolean =>
  mode !== 'production' || hindiChecked(env);

/** Everything a lesson says, in either language. */
export interface LessonText {
  title: string;
  takeaway: string;
  body: string[];
  charges?: string[];
  tryIt: string;
  links: string[];
  quiz: Question[];
}

/** A translation, with the hash of the English it was made from. Its charges are worked out from the rates. */
export interface HindiLesson extends Omit<LessonText, 'charges'> { source: string }

/** What the server hands a page of the Hindi course. */
export interface CourseText {
  titles: Record<string, string>;
  words: Record<string, string>;
  lesson?: LessonText & { id: string };
  checked: boolean;
}

/** `task` is tryOf(l), and `charges` the lines of chargesExplained. */
export const englishText = (l: Lesson, task: CourseLink, charges: string[]): LessonText => ({
  title: l.title, takeaway: l.takeaway, body: l.body, tryIt: task.label, quiz: l.quiz, links: (l.links ?? []).map(x => x.label),
  ...(l.charges ? { charges } : {}),
});

/** Puts values where a line has {names}. */
export const fill = (line: string, vars: Record<string, string | number> = {}): string =>
  line.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all));

// ── Holding a translation to its English ──

export interface Part { what: string; text: string; right?: true }

/** A lesson in pieces, in the order it is read. Two languages of one lesson give the same list of names. */
export function partsOf(l: LessonText): Part[] {
  return [
    { what: 'Title', text: l.title },
    { what: 'In short', text: l.takeaway },
    ...l.body.map((text, i) => ({ what: `Paragraph ${i + 1}`, text })),
    ...(l.charges ?? []).map((text, i) => ({ what: `Charge ${i + 1}`, text })),
    { what: 'Try it', text: l.tryIt },
    ...l.links.map((text, i) => ({ what: `Link ${i + 1}`, text })),
    ...l.quiz.flatMap((q, i): Part[] => [
      { what: `Question ${i + 1}`, text: q.q },
      ...q.options.map((o, j): Part => ({ what: `Answer ${i + 1}${'abcdefgh'[j]}`, text: o.text, ...(o.correct ? { right: true as const } : {}) })),
      { what: `Reason ${i + 1}`, text: q.why },
    ]),
  ];
}

const WORDS_FOR: Record<string, number> = {
  half: 0.5, quarter: 0.25, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, thirty: 30,
  'आधा': 0.5, 'आधे': 0.5, 'आधी': 0.5, 'चौथाई': 0.25, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'तीस': 30,
};

/** The figures in a text, sorted, each with its ₹, %, lakh or crore. A number written as a word counts too, except one: "a" and
 *  "एक" are everywhere. So "₹1.25 lakh" and "₹1.25 लाख" agree, and so do "six times" and "छह गुना". */
export function figures(text: string): string[] {
  const digits = [...text.matchAll(/(₹\s?)?(\d[\d,]*(?:\.\d+)?)(?:\s?(%|lakh|लाख|crore|करोड़))?/g)].map(([, rupee, n, unit]) => {
    const u = { lakh: 'L', 'लाख': 'L', crore: 'Cr', 'करोड़': 'Cr' }[unit ?? ''] ?? unit ?? '';
    return `${rupee ? '₹' : ''}${Number(n.replace(/,/g, ''))}${u}`;
  });
  const words = (text.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).filter(w => Object.hasOwn(WORDS_FOR, w)).map(w => String(WORDS_FOR[w]));
  return [...digits, ...words].sort();
}

/** What is wrong with a translation: a missing or extra part, another right answer, or a figure on one side only. */
export function problems(english: LessonText, hindi: LessonText): string[] {
  const en = partsOf(english), hi = partsOf(hindi), out: string[] = [];
  for (const p of en) if (!hi.some(h => h.what === p.what)) out.push(`${p.what} is missing in Hindi`);
  for (const h of hi) if (!en.some(p => p.what === h.what)) out.push(`${h.what} is only in Hindi`);
  for (const p of en) {
    const h = hi.find(x => x.what === p.what);
    if (!h) continue;
    if (!h.text.trim()) out.push(`${p.what} is empty`);
    if (!!h.right !== !!p.right) out.push(`${p.what} is ${p.right ? 'the right answer in English only' : 'marked right in Hindi only'}`);
    const [a, b] = [figures(p.text), figures(h.text)];
    if (a.join(' ') !== b.join(' ')) out.push(`${p.what} has other figures: ${a.join(' ') || 'none'} in English, ${b.join(' ') || 'none'} in Hindi`);
  }
  return out;
}

/** A short hash of a lesson's English. The charges' own figures are left out, since the Hindi takes them from the same rates. */
export function sourceHash(english: LessonText): string {
  const text = partsOf({ ...english, charges: english.charges?.map(c => c.replace(/\d[\d,.]*/g, '0')) })
    .map(p => `${p.what}${p.right ? ' right' : ''}: ${p.text}`).join('\n');
  // cyrb53: enough to notice a change, which is all it is for.
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

export interface Pair { id: string; english: LessonText; /** The English with the tax figures of the day it was translated. */ then: LessonText; hindi?: HindiLesson; /** In Hindi. */ charges?: string[] }

/** The first course and its translation. The rest is passed in, because this file imports only types. `then` is the course with the tax
 *  figures of the day it was translated: both languages take those from lib/rules.ts, so a new rate is no reason to translate again. */
export const pairUp = (lessons: Lesson[], then: Lesson[], hindi: Record<string, HindiLesson>, taskOf: (l: Lesson) => CourseLink, charges: { en: string[]; hi: string[] }): Pair[] =>
  lessons.map((l, i) => ({ id: l.id, english: englishText(l, taskOf(l), charges.en), then: englishText(then[i], taskOf(l), charges.en), hindi: hindi[l.id], ...(l.charges ? { charges: charges.hi } : {}) }));

export const hindiText = ({ hindi, charges }: Pair): LessonText | undefined => (hindi ? { ...hindi, ...(charges ? { charges } : {}) } : undefined);

/** Why the Hindi can't go out as checked, or null when it can. */
export function hindiNotReady(pairs: Pair[]): string | null {
  const wrong = pairs.flatMap(pair => {
    const { id, english, then, hindi } = pair, text = hindiText(pair);
    if (!hindi || !text) return [`${id}: not translated`];
    const list = problems(english, text);
    if (hindi.source !== sourceHash(then)) list.push('the English has changed since it was translated');
    return list.map(p => `${id}: ${p}`);
  });
  return wrong.length ? `The Hindi lessons aren't ready for NEXT_PUBLIC_HINDI=checked (docs/hindi-review.md):\n${wrong.join('\n')}` : null;
}

// ── The review sheet ──

/** docs/hindi-review.md: English and Hindi side by side, for the person who checks it. */
export function reviewSheet(pairs: Pair[], words: Record<string, string>): string {
  const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ').trim();
  const lessons = pairs.map((pair, i) => {
    const { english } = pair, text = hindiText(pair), hi = text ? partsOf(text) : [];
    const rows = partsOf(english).map(p => `| ${p.what}${p.right ? ' (right)' : ''} | ${cell(p.text)} | ${cell(hi.find(h => h.what === p.what)?.text ?? '')} |`);
    return `## Lesson ${i + 1}: ${english.title}\n\n- [ ] Read and corrected by:\n\n| Part | English | हिन्दी |\n|---|---|---|\n${rows.join('\n')}`;
  });
  return `# The Hindi lessons, side by side with the English

**A draft. Nobody who grew up with Hindi has read it yet.** A public build leaves it out until \`NEXT_PUBLIC_HINDI=checked\` is set.
This file is made from \`frontend/lib/courseHindi.ts\` by \`npm run hindi-review\` (in \`frontend\`), so correct the words there, not here.

## How to check it

1. Read the Hindi column aloud, lesson by lesson, before looking at the English. Mark whatever you wouldn't say to a friend.
2. Then compare with the English. Nothing may be added, left out or made milder, warnings above all. Tests already compare the
   figures, the number of answers and the right one; they can't tell whether a sentence means the same.
3. Which word stands for what is in \`docs/hindi-glossary.md\`. If a word is wrong, change it there and in every lesson.
4. Correct \`frontend/lib/courseHindi.ts\`, run \`npm run hindi-review\` and \`npm test\`. To see the pages: \`npm run dev\`, then \`/course/hi\`.
5. When all nine lessons and the words at the end are read, build with \`NEXT_PUBLIC_HINDI=checked\` (\`docs/launch-checklist.md\`).

${lessons.join('\n\n')}

## The words around the lessons

What stands in braces is filled in by the page. A line that begins with a comma or a space follows a link.

- [ ] Read and corrected by:

| English | हिन्दी |
|---|---|
${Object.entries(words).map(([en, hi]) => `| ${cell(en)} | ${cell(hi)} |`).join('\n')}
`;
}
