'use client';
import { clear, compare, fullDate, SIGN, sum, toggle, type Now, type Read, type Round, type Saved, type SpotDoc } from '@/lib/spot';
import { Badge, type BadgeTone } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import type { IconName } from '../../ui/Icon';
import { Behind, Figures } from './Figures';

const LOOK: Record<Read['state'], { label: string; tone: BadgeTone; icon?: IconName }> = {
  both: { label: 'You marked it', tone: 'ink', icon: 'check' }, missed: { label: 'Also here', tone: 'alert', icon: 'eye' },
  near: { label: 'Close to our line', tone: 'brass', icon: 'eye' }, inside: { label: 'Inside our line', tone: 'neutral' },
};

/** One company without its name: first the reader marks lines, then each sign is explained with its arithmetic. */
export function Reading({ doc, round, now, update, onForward, onHome }: {
  doc: SpotDoc; round: Round; now: Now; update: (change: (s: Saved) => Saved) => void; onForward: () => void; onHome: () => void;
}) {
  const reading = now.step === 'read', n = doc.rounds.findIndex(r => r.id === round.id) + 1, picks = now.picks;
  const c = compare(round, picks);
  return (
    <div className="st-round" data-step={now.step}>
      <Card className="st-figures">
        {reading
          ? <h2 id="spot-at" tabIndex={-1}>Company {n} of {doc.rounds.length}</h2>
          : <h2>The figures again</h2>}
        <p className="st-sub">{round.does}. You are reading on {fullDate(round.date)}; its last results came out on {fullDate(round.filed)}.</p>
        <Figures round={round} picks={picks} onMark={reading ? s => update(x => toggle(x, s)) : undefined} />
        <Behind round={round} />
      </Card>

      <div className="st-side">
        {reading ? (
          <>
            <section>
              <h2>Which lines worry you?</h2>
              <ul className="st-list">
                <li>Read across each line. Is it getting better or worse, and is it large next to the lines around it?</li>
                <li>Press the ones that worry you. It’s fine if none do.</li>
                <li>Next you see what each line can tell you, and then who it was.</li>
              </ul>
            </section>
            <div className="st-act">
              <Button variant="primary" onClick={onForward}>{picks.length ? `Check my ${picks.length === 1 ? 'mark' : `${picks.length} marks`}` : 'Nothing worries me'}</Button>
              {picks.length ? <Button variant="quiet" onClick={() => update(clear)}>Clear</Button> : null}
              <p className="nx-sr" role="status">{picks.length ? `${picks.length} marked` : 'Nothing marked'}</p>
            </div>
          </>
        ) : (
          <Card>
            <h2 id="spot-at" tabIndex={-1}>What the lines say</h2>
            <p className="st-sub">{c.line}</p>
            {c.rows.length ? (
              <ul className="st-signs">
                {c.rows.map(({ sign, state }) => (
                  <li key={sign}>
                    <div className="st-sign-head"><h3>{state === 'both' || state === 'missed' ? SIGN[sign].name : SIGN[sign].short}</h3><Badge tone={LOOK[state].tone} icon={LOOK[state].icon}>{LOOK[state].label}</Badge></div>
                    <p><strong>{sum(sign, round.years)}</strong>{state === 'near' || state === 'inside' ? ` We call it a sign at: ${SIGN[sign].line.toLowerCase()}.` : ''}</p>
                    <p>{SIGN[sign].means}</p>
                  </li>
                ))}
              </ul>
            ) : null}
            {c.quiet.length ? (
              <Disclosure summary={`The ${c.quiet.length === 6 ? 'six signs' : c.quiet.length === 1 ? 'one that isn’t here' : `${c.quiet.length} that aren’t here`}, with the arithmetic`}>
                <dl className="st-quiet">{c.quiet.map(s => <div key={s}><dt>{SIGN[s].short}</dt><dd>{sum(s, round.years)}</dd></div>)}</dl>
              </Disclosure>
            ) : null}
            <p className="nx-note">The lines are ours, and simple on purpose. A figure just inside one isn’t safe, and one just over it isn’t doomed.</p>
            <div className="st-act"><Button variant="primary" onClick={onForward}>See who it was</Button></div>
          </Card>
        )}
        <div className="st-quietly"><Button variant="quiet" onClick={onHome}>Leave it for later</Button></div>
      </div>
    </div>
  );
}
