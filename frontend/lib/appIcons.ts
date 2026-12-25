// The home-screen icons and the manifest, drawn from the mark in components/next/shell/Header.tsx: a rule with its brass
// stretch and a needle. app/icons/[file]/route.tsx draws them when the site is built. Pure, tested in lib/appIcons.test.ts.
import type { Page } from './types';

export const INK = '#151B28', BRASS = '#B48A2C', WHITE = '#FFFFFF';

/** `full` fills the square to its edges, for phones that cut icons to a shape of their own. */
export const ICONS = [
  { file: '192.png', size: 192, full: false },
  { file: '512.png', size: 512, full: false },
  { file: 'full-512.png', size: 512, full: true },
] as const;

/** The mark on its 30 by 30 grid. A phone's own shape may cut away all but a circle of 80%, so a full one is drawn smaller. */
export function markSvg(full: boolean): string {
  const mark = `<rect x="6" y="17" width="18" height="5" rx="1.5" fill="${BRASS}"/><path d="M18.5 8v14" stroke="${WHITE}" stroke-width="3" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30"><rect width="30" height="30" rx="${full ? 0 : 7}" fill="${INK}"/>`
    + `${full ? `<g transform="translate(1.5 1.5) scale(.9)">${mark}</g>` : mark}</svg>`;
}

/** Long presses on the icon offer these. The course isn't among them: it is what opens anyway. */
export const SHORTCUTS: { page: Page; name: string }[] = [
  { page: 'dashboard', name: 'Home' },
  { page: 'paper', name: 'Practice' },
  { page: 'analysis', name: 'Look up a company' },
  { page: 'invest', name: 'Plan an amount' },
];
