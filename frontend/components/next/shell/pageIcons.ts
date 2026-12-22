import type { Destination } from '@/lib/nav';
import type { IconName } from '../ui/Icon';

export const DESTINATION_ICONS: Record<Destination['id'], IconName> = {
  home: 'home', learn: 'lesson', plan: 'target', explore: 'compass', portfolio: 'pie',
};
