// Looking back at finished lessons. It holds nothing without this browser's own progress, so search engines leave it out.
import StockSensePage from '@/app/page';
import { RECALL_HREF } from '@/lib/addresses';
import { ownMeta } from '@/lib/seo';

export const metadata = ownMeta({ path: RECALL_HREF, title: 'A quick look back', description: 'A few questions from the lessons you have finished, some days later.', index: false });

export default function RecallRoute() {
  return <StockSensePage initialPage="course" />;
}
