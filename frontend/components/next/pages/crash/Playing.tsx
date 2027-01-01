'use client';
import { useState } from 'react';
import type { CrashEpisode } from '@/lib/api';
import { about, addOptions, announce, decisions, elapsed, feel, play, rupees, sellOptions, type Choice, type Game, type Option } from '@/lib/crash';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Gain } from '../practice/money';
import { focusOn } from '../plan/basics';
import { Timeline } from './Timeline';

/** One step: what the money is worth, what the time was like, and what to do. No choice is styled as the right one. */
export function Playing({ ep, game, onChoose, onRest, onLeave }: { ep: CrashEpisode; game: Game; onChoose: (c: Choice) => void; onRest: () => void; onLeave: () => void }) {
  const [open, setOpen] = useState<'sell' | 'add' | null>(null);
  const p = play(ep, game), { now } = p;
  const before = p.points[p.points.length - 2];
  const gain = now.value - now.paidIn;
  const own = now.shares >= 1;
  // Money put in at the last step isn't a rise in value.
  const since = now.value - before.value - (now.paidIn - before.paidIn);
  const adds = addOptions(now, p.room, game.amount);
  const options: Option[] = open === 'sell' ? sellOptions(now) : open === 'add' ? adds : [];

  const pick = (c: Choice) => {
    setOpen(null);
    onChoose(c);
    // Hold stays where it is, so it can be pressed again; the others vanish with their row.
    if (c.do !== 'hold' || p.at === decisions(ep)) focusOn('crash-at');
  };
  const show = (what: 'sell' | 'add') => { setOpen(open === what ? null : what); };

  return (
    <div className="nx-stack cr-play">
      <Card className="cr-now">
        <div className="cr-money">
          <div>
            <h2 id="crash-at" tabIndex={-1}>{elapsed(ep, p.at)} in</h2>
            <p className="cr-value nx-num">{rupees(now.value)}</p>
            <p className="cr-gain"><Gain value={gain} percent={(gain / now.paidIn) * 100} /> <span>on the {rupees(now.paidIn)} you put in</span></p>
          </div>
          <dl className="cr-split">
            <div><dt>In the last {ep.every}</dt><dd><Gain value={since} percent={before.value ? (since / (now.value - since)) * 100 : null} /></dd></div>
            <div><dt>In shares</dt><dd className="nx-num">{rupees(now.shares)}</dd></div>
            <div><dt>In cash</dt><dd className="nx-num">{rupees(now.cash)}</dd></div>
          </dl>
        </div>
        <Timeline ep={ep} at={p.at} moves={p.moves} summary={`Prices so far: what ₹100 put in on day one is worth went to ₹${Math.round((100 * now.close) / ep.steps[0].close)}. The rest of the line is blank.`} />
      </Card>

      <div className="cr-below">
        <section>
          <h2>What the last {ep.every} were like</h2>
          <ul className="cr-list">{feel(ep, p.at).map(t => <li key={t}>{t}</li>)}</ul>
        </section>
        <section className="cr-act" aria-labelledby="crash-do">
          <div className="nx-row nx-row-between"><h2 id="crash-do">What do you do?</h2><span className="cr-count">Decision {p.at} of {decisions(ep)}</span></div>
          <div className="cr-buttons">
            <Button onClick={() => pick({ do: 'hold' })}>{own ? 'Hold' : 'Stay out'}</Button>
            <Button aria-expanded={open === 'sell'} aria-controls="crash-options" disabled={!own} onClick={() => show('sell')}>Sell</Button>
            <Button aria-expanded={open === 'add'} aria-controls="crash-options" disabled={!adds.length} onClick={() => show('add')}>{own ? 'Put in more' : 'Buy back in'}</Button>
          </div>
          <div id="crash-options">
            {options.length ? (
              <ul className="cr-options" data-three={options.length === 3 || undefined} aria-label={open === 'sell' ? 'How much to sell' : 'How much to put in'}>
                {options.map(o => <li key={o.label}><button type="button" onClick={() => pick(o.choice)}><span>{o.label}</span><strong className="nx-num">{rupees(o.amount)}</strong></button></li>)}
              </ul>
            ) : null}
          </div>
          {!adds.length ? <p className="nx-note">You’ve put in all the extra money this game allows.</p> : null}
        </section>
      </div>

      <div className="nx-row cr-quiet">
        <Button variant="quiet" size="sm" onClick={() => { onRest(); window.scrollTo({ top: 0 }); focusOn('crash-at'); }}>Change nothing more and see the end</Button>
        <Button variant="quiet" size="sm" onClick={onLeave}>Leave this one</Button>
      </div>
      <p className="nx-sr" aria-live="polite">{announce(ep, p)}</p>
      <p className="nx-sr">You hold {about(ep.id).holds}.</p>
    </div>
  );
}
