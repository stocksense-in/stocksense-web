'use client';
// Offers a short look back at finished lessons, on Home and over the course. It is there only on a day when something is due, and
// never as the page's main button: the next step stays the next step.
import { RECALL_HREF } from '@/lib/addresses';
import { putOffDays } from '@/lib/recall';
import { saveNotNow, useRecall } from '@/lib/recallStore';
import { Button, ButtonLink } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { toast } from '../../ui/Toast';
import '../recall.css';

const COUNT = ['', 'One question', 'Two questions', 'Three questions', 'Four questions', 'Five questions']; // ROUND is five
const SPAN: Record<number, string> = { 7: 'a week', 21: 'three weeks', 60: 'two months' };

export function RecallCard() {
  const recall = useRecall();
  const n = recall?.lessons.length ?? 0;
  if (!recall || !n || recall.putOff) return null;
  const notNow = () => {
    const { times, undo } = saveNotNow();
    document.getElementById('content')?.focus({ preventScroll: true }); // the button is about to go
    toast(`Put off for ${SPAN[putOffDays(times)]}`, { label: 'Undo', run: undo });
  };
  return (
    <Card className="rc-card" aria-labelledby="rc-title">
      <div>
        <h2 id="rc-title">A quick look back</h2>
        <p>{n === 1 ? 'One question from a lesson you’ve finished. It takes half a minute.' : `${COUNT[n]} from lessons you’ve finished, in about ${n > 2 ? 'two minutes' : 'a minute'}.`}</p>
      </div>
      <div className="rc-do">
        <ButtonLink href={RECALL_HREF} size="sm">Look back</ButtonLink>
        <Button variant="quiet" size="sm" onClick={notNow}>Not now</Button>
      </div>
    </Card>
  );
}
