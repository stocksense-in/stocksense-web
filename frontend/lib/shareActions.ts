// What a split, a bonus, a rights issue or a demerger did to a share, in words. Pure, tested in lib/shareActions.test.ts.
import type { Dividends } from './api';

type Action = Dividends['capital_actions'][number];

const ratio = (subject: string) => subject.match(/\d+\s*:\s*\d+/)?.[0].replace(/\s/g, '') ?? '';
const splitOff = (a: Action) => a.kind === 'restructuring' && /demerger|spin/i.test(a.subject);

/** "Bonus 1:1 and split", never the word the data keeps for it ("Bonus_split 1:1"). */
export function actionLabel(a: Action): string {
  const r = ratio(a.subject);
  if (a.kind === 'bonus') return `Bonus ${r}`.trim();
  if (a.kind === 'bonus_split') return `Bonus ${r}`.trim() + ' and split';
  if (a.kind === 'rights') return `Rights issue ${r}`.trim();
  if (a.kind === 'consolidation') return 'Shares merged into fewer';
  if (a.kind === 'restructuring') return splitOff(a) ? 'Part of it split off' : 'Reorganised';
  return 'Split';
}

/** What each kind shown did to what an owner has: only a split and a bonus leave it as it was. */
export function actionsNote(actions: Action[]): string {
  const has = (...kinds: string[]) => actions.some(a => kinds.includes(a.kind));
  return [
    has('split', 'bonus', 'bonus_split') ? 'A split or a bonus gives more shares, each worth less: the company is worth what it was. Past prices are adjusted for them.' : '',
    has('consolidation') ? 'Merged shares are fewer, each worth more.' : '',
    has('rights') ? 'In a rights issue the company sells new shares to its owners for money. Those who don’t take part own a smaller part afterwards.' : '',
    actions.some(splitOff) ? 'When a part is split off, its value leaves this share, and owners usually get shares of the new company instead.' : '',
  ].filter(Boolean).join(' ');
}
