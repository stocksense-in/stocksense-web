// The lessons other pages point to, by name only, so that a page with one link doesn't load the text of all of them.
// lib/lessonNames.test.ts keeps them the same as lib/course.ts.
export const LESSON_NAMES = {
  'checking': { title: 'Checking on what you own', minutes: 4 },
  'choosing-fund': { title: 'Choosing a mutual fund', minutes: 5 },
  'ipos': { title: 'IPOs: how they work, and why waiting is fine', minutes: 5 },
  'small-companies': { title: 'Smaller companies: the pull and the risk', minutes: 5 },
  'regular-direct': { title: 'Regular or direct: which plan do you hold?', minutes: 4 },
  'reading': { title: 'Reading a company before you buy', minutes: 5 },
  'results': { title: 'Reading a quarterly result', minutes: 5 },
  'sizing': { title: 'How much to put in one stock', minutes: 4 },
  'mistakes': { title: 'Common mistakes to avoid', minutes: 4 },
  'selling': { title: 'When to sell, and when not to', minutes: 5 },
  'tips': { title: 'Is it research, or a tip?', minutes: 5 },
} as const;

export type LinkedLesson = keyof typeof LESSON_NAMES;

/** Every lesson there is, for the server to know an address of a lesson by (proxy.ts). */
export const LESSON_IDS = [
  'why-invest', 'options', 'demat', 'buying', 'reading', 'sizing', 'sips', 'mistakes', 'taxes', 'results', 'checking', 'selling', 'choosing-fund', 'regular-direct',
  'small-companies', 'ipos', 'tips',
];
