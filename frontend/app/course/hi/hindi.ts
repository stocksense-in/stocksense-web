// What a page of the Hindi course is sent: the lesson's own words, the names of the others, and the lines around them. The only
// place that reads lib/courseHindi.ts for the site, and it runs on the server.
import { hindiHref } from '@/lib/addresses';
import { LESSONS, type Lesson } from '@/lib/course';
import { chargesInHindi, HINDI, WORDS } from '@/lib/courseHindi';
import { hindiChecked, type CourseText } from '@/lib/courseLang';
import { CHARGES } from '@/lib/paper';
import { ownMeta } from '@/lib/seo';
import { languages } from '../languages';

const titles = Object.fromEntries(LESSONS.map(l => [l.id, HINDI[l.id].title]));

export function hindiPage(l?: Lesson): CourseText {
  const checked = hindiChecked();
  if (!l) return { titles, words: WORDS, checked };
  const { title, takeaway, body, tryIt, links, quiz } = HINDI[l.id];
  return { titles, words: WORDS, checked, lesson: { id: l.id, title, takeaway, body, tryIt, links, quiz, ...(l.charges ? { charges: chargesInHindi(CHARGES) } : {}) } };
}

/** The picture is the English page's: the image maker can't join Devanagari letters. */
export function hindiMeta(l?: Lesson) {
  const meta = ownMeta({
    path: hindiHref(l?.id),
    title: l ? titles[l.id] : 'निवेश करना सीखें: नए लोगों के लिए मुफ़्त कोर्स',
    description: l ? `${HINDI[l.id].takeaway} मुफ़्त कोर्स “${WORDS['Your first trade']}” का पाठ ${LESSONS.indexOf(l) + 1}: ${l.minutes} मिनट और तीन सवाल।`
      : `हिन्दी में ${LESSONS.length} छोटे पाठ: निवेश क्यों करें, demat account, order और उसके खर्च, कंपनी को परखना, SIP, आम गलतियाँ और टैक्स। हर पाठ के बाद तीन सवाल।`,
    index: hindiChecked(),
  });
  const image = l ? `/course/${l.id}/opengraph-image` : '/opengraph-image';
  return {
    ...meta,
    alternates: { ...meta.alternates, ...languages(l) },
    openGraph: { ...meta.openGraph, locale: 'hi_IN', images: [image] },
    twitter: { ...meta.twitter, images: [image] },
  };
}
