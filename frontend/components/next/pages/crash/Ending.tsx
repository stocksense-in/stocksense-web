'use client';
import type { CrashEpisode } from '@/lib/api';
import { about, BIG_FALL, elapsed, fullDate, moveLine, play, result, rupees, story, takeaway, type Game } from '@/lib/crash';
import { lessonQuery } from '@/lib/course';
import { pageHref } from '@/lib/nav';
import { Button, ButtonLink } from '../../ui/Button';
import { MoveBars } from '../../ui/BarList';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Table } from '../../ui/Table';
import { Gain } from '../practice/money';
import { Timeline } from './Timeline';

/** When it was, how the choices did next to others over the same dates, and one thing to take away. */
export function Ending({ ep, game, onAgain, onOther }: { ep: CrashEpisode; game: Game; onAgain: () => void; onOther: () => void }) {
  const p = play(ep, game), r = result(ep, game), t = takeaway(ep, game, r), told = story(ep);
  const { amount } = game;
  const bar = (label: string, gain: number) => ({ label, pct: (gain / amount) * 100, shown: <Gain value={gain} /> });
  const moved = (at: number) => p.moves.find(m => m.at === at);
  const same = !p.moves.length;

  return (
    <div className="nx-stack cr-end">
      <Card>
        <div className="cr-reveal">
          <h2 id="crash-at" tabIndex={-1}>That was {ep.index}, from {fullDate(ep.start)} to {fullDate(ep.end)}</h2>
          <p className="nx-prose">You held {about(ep.id).holds}. {told.join(' ')}</p>
        </div>
        <Timeline ep={ep} at={ep.steps.length - 1} moves={p.moves} ended summary={`${ep.index} from ${fullDate(ep.start)} to ${fullDate(ep.path[ep.path.length - 1][0])}. ${told.join(' ')}`} />
      </Card>

      <div className="cr-after-cols">
        <Card>
          <SectionHeader title={<>You ended with {rupees(r.you.value)}</>} sub={`You put in ${rupees(r.paidIn)}. What each way made or lost over the same dates:`} />
          <div className="cr-bars">
            <MoveBars items={[
              bar('Your choices', r.you.gain),
              bar('Holding throughout', r.held.gain),
              bar('Selling at the first big fall', r.sold.gain),
              bar('A monthly SIP', r.sip.gain),
            ]} />
          </div>
          <p className="nx-note">
            {r.sold.at != null ? `The first big fall is the first time you’d have seen prices ${BIG_FALL * 100}% or more below their highest: ${elapsed(ep, r.sold.at)} in. That seller never came back. ` : ''}
            The SIP puts the same {rupees(amount)} in as {r.sip.parts} equal monthly parts.{r.paidIn - amount >= 1 ? ` None of the other three had the extra ${rupees(r.paidIn - amount)} you put in.` : ''}
          </p>
          {same ? null : (
            <div className="cr-moves">
              <h3>What each choice made or cost by the end</h3>
              <dl className="nx-facts">
                {r.effects.map(({ move, effect }) => <div key={move.at}><dt>{moveLine(ep, move)}</dt><dd><Gain value={effect} /></dd></div>)}
                <div className="cr-total"><dt>Together, next to holding</dt><dd><Gain value={r.ahead} /></dd></div>
              </dl>
            </div>
          )}
        </Card>

        <div className="nx-stack">
          <Card tone="brass" className="nx-stack cr-lesson">
            <h2>{t.title}</h2>
            {t.text.map(x => <p key={x}>{x}</p>)}
            {t.next === 'plan'
              ? <ButtonLink variant="primary" href={pageHref('invest')}>Plan how to split an amount</ButtonLink>
              : <ButtonLink variant="primary" href={pageHref('course', lessonQuery('mistakes'))}>Read the lesson on mistakes</ButtonLink>}
          </Card>
          <div className="nx-row cr-more">
            <Button onClick={onOther}>Try another fall</Button>
            <Button variant="quiet" onClick={onAgain}>Live this one again</Button>
          </div>
        </div>
      </div>

      <Card>
        <Disclosure summary="Every step, with its date">
          <Table caption="Every step with its date" phone="scroll" rows={p.points} rowKey={x => String(x.at)} columns={[
            { key: 'date', label: 'Date', cell: x => <span className="cr-date">{fullDate(ep.steps[x.at].date)}</span> },
            { key: 'close', label: ep.index, num: true, cell: x => x.close.toLocaleString('en-IN', { maximumFractionDigits: 0 }) },
            { key: 'value', label: 'Your money', num: true, cell: x => rupees(x.value) },
            { key: 'did', label: 'What you did', cell: x => { const m = moved(x.at); return m ? `${m.do === 'sell' ? 'Sold' : 'Put in'} ${rupees(m.amount)}` : x.at === 0 ? `Put in ${rupees(amount)}` : x.at === ep.steps.length - 1 ? 'The end' : 'Nothing'; } },
          ]} />
        </Disclosure>
        <Disclosure summary="What’s left out">
          <p>Dividends{ep.dividend_yield ? `, about ${(ep.dividend_yield * 100).toFixed(1)}% a year here,` : ''} would have added to whatever stayed in shares. Cash would have earned some interest. Every sale would have paid charges, and tax on any profit.</p>
          <p>You can’t buy an index itself. A fund that follows it has its own small costs. This is what happened once; the next fall will have its own shape.</p>
        </Disclosure>
      </Card>
    </div>
  );
}
