'use client';
import { useState } from 'react';
import type { CrashEpisode } from '@/lib/api';
import { about, decisions, MAX_AMOUNT, MIN_AMOUNT, result, rupees, upDown, USUAL_AMOUNT, type Game, type Saved } from '@/lib/crash';
import { useSavingWorks } from '@/lib/browserStorage';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { RupeeInput } from '../../ui/Field';
import { Choice } from '../plan/basics';

/** The amount, and which fall. Says what someone would hold and how often they decide, never when it was. */
export function Choose({ episodes, saved, onStart, onSee }: { episodes: CrashEpisode[]; saved: Saved; onStart: (id: string, amount: number) => void; onSee: (g: Game) => void }) {
  const saving = useSavingWorks();
  const played = episodes.filter(e => saved.played[e.id]);
  const [amount, setAmount] = useState<number | null>(played.length ? saved.played[played[played.length - 1].id].amount : USUAL_AMOUNT);
  const [picked, setPicked] = useState(() => (episodes.find(e => !saved.played[e.id]) ?? episodes[0]).id);
  const [tried, setTried] = useState(false);
  const bad = amount === null || amount < MIN_AMOUNT ? `Enter ${rupees(MIN_AMOUNT)} or more.` : amount > MAX_AMOUNT ? 'Enter ₹100 crore or less.' : null;

  return (
    <div className="cr-choose">
      <Card>
        <form className="nx-stack cr-form" noValidate onSubmit={e => { e.preventDefault(); setTried(true); if (!bad) onStart(picked, amount!); }}>
          <h2 id="crash-choose" tabIndex={-1}>Put your money in</h2>
          <RupeeInput label="How much" value={amount} onChange={setAmount} error={tried ? bad : null} hint="It isn’t real money. Pick an amount you would hate to lose." />
          <div className="nx-field">
            <span className="nx-label" id="crash-which">Into what</span>
            <Choice labelledBy="crash-which" value={picked} onChange={setPicked} options={episodes.map(e => ({
              id: e.id,
              label: <span className="cr-option"><b>{about(e.id).title}</b><small>You decide every {e.every}, {decisions(e)} times{saved.played[e.id] ? '. Played' : ''}</small></span>,
            }))} />
          </div>
          <Button type="submit" variant="primary">Start with {amount && !bad ? rupees(amount) : 'this amount'}</Button>
          {saving ? null : <p className="nx-note">Your browser isn’t saving, so leaving the page ends the game.</p>}
        </form>
      </Card>

      <div className="nx-stack cr-how">
        <section>
          <h2>How it goes</h2>
          <ul className="cr-list">
            <li>Your money goes in, and time moves on. You see what it’s worth and what those weeks were like.</li>
            <li>Each time, you hold, sell some or all of it, or put in more. You can add up to the same amount again.</li>
            <li>At the end you find out when it was, and how your choices did next to doing nothing.</li>
          </ul>
        </section>
        {played.length ? (
          <section>
            <h2>How yours ended</h2>
            <ul className="nx-list">
              {played.map(e => {
                const g = saved.played[e.id], r = result(e, g);
                return (
                  <li key={e.id} className="nx-item">
                    <div><p className="nx-item-name">{about(e.id).title}</p><p className="cr-sub">{e.index}, {e.start.slice(0, 4)} to {e.end.slice(0, 4)}. You ended {upDown(r.you.gain)}; holding ended {upDown(r.held.gain)}.</p></div>
                    <Button size="sm" onClick={() => onSee(g)} aria-label={`See how ${about(e.id).title} ended`}>See it</Button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
        <p className="nx-note">Each one is a real index over real dates, using its daily closing prices. They were picked because they contain a big fall; most years don’t. Dividends, interest on cash, charges and tax are left out.</p>
      </div>
    </div>
  );
}
