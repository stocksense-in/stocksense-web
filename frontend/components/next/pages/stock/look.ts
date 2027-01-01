// How the answer to a question before buying is shown.
import type { Status } from '@/lib/checklist';
import type { BadgeTone } from '../../ui/Badge';
import type { IconName } from '../../ui/Icon';

export const LOOK: Record<Status, { label: string; tone: BadgeTone; icon: IconName }> = {
  pass: { label: 'Passes', tone: 'ink', icon: 'check' }, watch: { label: 'Look closer', tone: 'brass', icon: 'eye' },
  fail: { label: 'Fails', tone: 'alert', icon: 'alert' }, na: { label: 'Doesn’t apply', tone: 'neutral', icon: 'minus' },
};
