// The examples "Find by work" opens with. Apart from the word list (lib/workWords.ts), which is only fetched with the filings.
// Each label is one of that list's, and each has companies that do it: scripts/work-quality.mjs checks.

export const STARTS: { label: string; line: string }[] = [
  { label: 'Railway wagons and coaches', line: 'Who builds what the train pulls' },
  { label: 'Pumps', line: 'For farms, homes and factories' },
  { label: 'Tea', line: 'From the garden to your cup' },
  { label: 'Explosives', line: 'For mines, quarries and defence' },
  { label: 'Condoms', line: 'Hardly any company makes them' },
  { label: 'Jute', line: 'Sacks and bags from a plant' },
  { label: 'Ships and boats', line: 'The yards that build and repair them' },
  { label: 'Space and satellites', line: 'Parts that leave the Earth' },
  { label: 'Bearings', line: 'Inside almost everything that turns' },
  { label: 'Music', line: 'Who earns from old songs' },
];
