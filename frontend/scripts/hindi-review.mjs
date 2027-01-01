// npm run hindi-review: writes docs/hindi-review.md, the sheet for whoever checks the Hindi lessons.
import { writeFileSync } from 'node:fs';
import { chargesExplained, LESSONS, lessonsOn, tryOf } from '../lib/course.ts';
import { chargesInHindi, HINDI, TRANSLATED_ON, WORDS } from '../lib/courseHindi.ts';
import { pairUp, reviewSheet, sourceHash, hindiNotReady } from '../lib/courseLang.ts';
import { CHARGES } from '../lib/paper.ts';

const pairs = pairUp(LESSONS, lessonsOn(TRANSLATED_ON), HINDI, tryOf, { en: chargesExplained(CHARGES), hi: chargesInHindi(CHARGES) });
writeFileSync(new URL('../../docs/hindi-review.md', import.meta.url), reviewSheet(pairs, WORDS));
const wrong = hindiNotReady(pairs);
if (wrong) {
  console.log(wrong);
  for (const p of pairs) if (p.hindi?.source !== sourceHash(p.then)) console.log(`${p.id}: once the Hindi follows the new English, set source to '${sourceHash(p.then)}'`);
}
