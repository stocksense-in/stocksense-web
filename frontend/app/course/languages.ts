// Tells search engines that a page of the first course is also in the other language. Both pages have to name both addresses.
import { hindiHref, lessonHref } from '@/lib/addresses';
import { LESSONS, type Lesson } from '@/lib/course';
import { hindiChecked } from '@/lib/courseLang';

export const languages = (l?: Lesson) => {
  if (!hindiChecked() || (l && !LESSONS.includes(l))) return {};
  const english = l ? lessonHref(l.id) : '/course';
  return { languages: { 'en-IN': english, 'hi-IN': hindiHref(l?.id), 'x-default': english } };
};
