// The lessons other pages point to, by name only, so that a page with one link doesn't load the text of all of them.
// lib/lessonNames.test.ts keeps them the same as lib/course.ts.
export const LESSON_NAMES = {
  'checking': { title: 'Checking on what you own', minutes: 4 },
  'choosing-fund': { title: 'Choosing a mutual fund', minutes: 5 },
  'ipos': { title: 'IPOs: how they work, and why waiting is fine', minutes: 5 },
  'small-companies': { title: 'Smaller companies: the pull and the risk', minutes: 5 },
  'regular-direct': { title: 'Regular or direct: which plan do you hold?', minutes: 4 },
} as const;

export type LinkedLesson = keyof typeof LESSON_NAMES;
