'use client';
// "Your first real order": one order on a broker's screen, rehearsed from choosing a company to the contract note.
// The order book, the day and the words are in lib/firstOrder.ts; what is saved, in lib/firstOrderStore.ts.
import { useEffect } from 'react';
import { move, start, type Game, type Saved } from '@/lib/firstOrder';
import { useFirstOrder } from '@/lib/firstOrderStore';
import { PageHeader } from '../shell/Shell';
import { Card } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { Loading, Skeleton } from '../ui/State';
// The later steps are part of the page and not fetched after it: this page is kept for reading offline with what its HTML names.
import { After } from './order/After';
import { Checks } from './order/Checks';
import { DayView } from './order/DayView';
import { Setup } from './order/Setup';
import { TicketForm } from './order/TicketForm';
import { focusOn } from './plan/basics';
import './checkup.css';
import './plan.css';
import './order.css';

const STEPS = ['Choose', 'Order', 'The day', 'What it cost'];
const stepOf = (g: Game | null) => (!g ? 0 : g.stage === 'ticket' ? 1 : g.stage === 'after' ? 3 : 2);

export function FirstOrderPage() {
  const [saved, update] = useFirstOrder();
  const game = saved?.now ?? null;
  const at = stepOf(game);
  // A link to the list for real money (#before-real) arrives before the list is on the page.
  const loaded = saved !== null;
  useEffect(() => { if (loaded && window.location.hash === '#before-real') document.getElementById('before-real')?.scrollIntoView(); }, [loaded]);
  // Each step starts at its top, for the eye and for screen readers.
  const go = (change: (s: Saved) => Saved) => { update(change); window.scrollTo({ top: 0 }); focusOn('order-at'); };
  const again = () => go(s => ({ ...s, now: null }));
  const checks = saved ? <Checks saved={saved} update={update} /> : null;
  // The list for real money comes after a rehearsal, or when a link or a tick asks for it.
  const soon = saved && !saved.tries && !saved.checks.length && window.location.hash !== '#before-real';

  return (
    <div className="fo" data-doing={game && game.stage !== 'after' ? true : undefined}>
      <PageHeader title="Your first real order" sub="The screen a broker shows you, with nothing at stake. Make the usual mistakes here and see what each one costs." />
      {saved === null ? <Card><Loading what="your rehearsal"><Skeleton w="40%" h={28} /><Skeleton h={220} /></Loading></Card> : (
        <div className="nx-stack fo-stack">
          <ol className="fo-steps" aria-label="Steps">
            {STEPS.map((s, i) => <li key={s} aria-current={i === at ? 'step' : undefined} data-past={i < at || undefined}><span className="nx-num">{i + 1}</span>{s}</li>)}
          </ol>
          {!game ? <><Setup onStart={g => go(s => start(s, g))} />{soon ? <Disclosure summary="For later: the list before real money">{checks}</Disclosure> : checks}</>
            : game.stage === 'ticket' || !game.ticket
              ? <TicketForm game={game} onLeave={again} onBuy={ticket => go(s => (s.now ? move({ ...s, now: { ...s.now, ticket } }, 'placed') : s))} />
            : game.stage !== 'after'
              ? <DayView game={game} ticket={game.ticket} onStage={stage => go(s => move(s, stage))} />
            : <><After game={game} ticket={game.ticket} onAgain={again} onOtherDay={() => go(s => (s.now ? { ...s, now: { ...s.now, day: s.now.day === 'up' ? 'down' : 'up', stage: 'placed' } } : s))} />{checks}</>}
        </div>
      )}
    </div>
  );
}
