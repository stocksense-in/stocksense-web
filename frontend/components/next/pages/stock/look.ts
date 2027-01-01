// How each answer of the checklist is marked. In a file of its own, so that Compare doesn't load the whole panel for it.
import type { Status } from '@/lib/checklist';
import type { BadgeTone } from '../../ui/Badge';
import type { IconName } from '../../ui/Icon';

export const LOOK: Record<Status, { label: string; tone: BadgeTone; icon: IconName }> = {
  pass: { label: 'Passes', tone: 'ink', icon: 'check' }, watch: { label: 'Look closer', tone: 'brass', icon: 'eye' },
  fail: { label: 'Fails', tone: 'alert', icon: 'alert' }, na: { label: 'Doesn’t apply', tone: 'neutral', icon: 'minus' },
};
