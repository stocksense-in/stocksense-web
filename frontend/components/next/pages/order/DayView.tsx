'use client';
import { count, inr, OPENED, play, shares, SOLD_AT, STATUS, statusOf, timeline, type Game, type Stage, type Ticket } from '@/lib/firstOrder';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Rehearsal } from './parts';

/** The order's status after Buy, then at the close. */
export function DayView({ game, ticket: t, onStage }: { game: Game; ticket: Ticket; onStage: (s: Stage) => void }) {
  const o = play(game.base, game.scene, game.day, t);
  const closed = game.stage === 'closed', evening = game.scene === 'evening', sameDay = t.product === 'intraday';
  const got = closed ? count(o.bought) : evening ? 0 : count(o.first);
  const left = t.qty - got;
  const status = statusOf(got, left, closed);
  const price = t.limit === null ? 'at the market price' : `at ${inr(t.limit)} or less`;
  const say = closed
    ? (status === 'cancelled' ? 'The market has closed. Nothing was bought, so nothing is owed.' : sameDay ? `The broker has sold ${got === 1 ? 'your share' : 'your shares'}. Nothing is left in your account.` : left > 0 ? `The market has closed. You bought ${shares(got)}; the rest was cancelled.` : `The market has closed. You bought all ${shares(got)}.`)
    : evening ? `The market opens at ${OPENED}. Until then the order waits, and you can change or cancel it.`
    : status === 'filled' ? 'Bought. A filled order can’t be undone: to go back, you’d have to sell.'
    : status === 'part' ? `${shares(got)} bought so far. The other ${left.toLocaleString('en-IN')} are waiting for a seller at your price.`
    : `Nobody is selling ${t.limit === null ? 'at any price' : 'at your price'} yet. The order waits, and you can change or cancel it.`;
  const bought = count(o.bought) > 0;

  return (
    <div className="fo-day">
      <Card className="nx-stack">
        <div className="fo-head">
          <Rehearsal />
          <h2 id="order-at" tabIndex={-1}>{closed ? 'The day is over' : evening ? 'Your order is waiting' : 'Your order is in'}</h2>
        </div>
        <div className="fo-order">
          <p><strong>{game.name}</strong><span className="nx-note">Buy {shares(t.qty)} {price}, {sameDay ? 'intraday' : 'delivery'}</span></p>
          <Badge tone={status === 'filled' ? 'ink' : 'neutral'} icon={status === 'filled' ? 'check' : status === 'cancelled' ? 'close' : 'clock'}>{STATUS[status]}{status === 'part' ? `, ${got.toLocaleString('en-IN')} of ${t.qty.toLocaleString('en-IN')}` : ''}</Badge>
        </div>
        <p className="fo-say" role="status">{say}</p>
        <ol className="fo-times">
          {timeline(game.scene, t, o, closed).map((r, i) => <li key={i}><span>{r.at}</span><p>{r.text}</p></li>)}
        </ol>
        <div className="fo-next">
          {closed ? <Button variant="primary" onClick={() => onStage('after')}>{bought && !sameDay ? 'Go to the next working day' : 'See what happened, and why'}</Button>
            : <Button variant="primary" onClick={() => onStage('closed')}>{evening ? 'Let the next day play out' : sameDay && status === 'filled' ? `Go to ${SOLD_AT}` : 'Let the day play out'}</Button>}
          {!closed && status !== 'filled' ? <Button onClick={() => onStage('ticket')}>{status === 'part' ? 'Go back and change it' : 'Cancel it and change it'}</Button> : null}
        </div>
      </Card>
    </div>
  );
}
