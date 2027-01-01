'use client';
// Nothing of the course may be imported here. What a lesson's address brings along is taken out of the files it loads later, and the way back to the
// lesson (LessonBar.tsx) would then be one file there and another on the page a lesson leads to, which wouldn't have been kept for reading offline.
import { createContext, useContext, type ReactNode } from 'react';
import type { Lesson } from '@/lib/courseLesson';

/** The lesson at a page's address, in English. The server picks it out, so that a phone isn't sent the other sixteen. */
const Given = createContext<Lesson | null>(null);
export const GivenLesson = ({ lesson, children }: { lesson: Lesson; children: ReactNode }) => <Given.Provider value={lesson}>{children}</Given.Provider>;
export const useGivenLesson = () => useContext(Given);
