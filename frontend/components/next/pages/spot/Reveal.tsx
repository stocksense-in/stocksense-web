'use client';
import { cell, ended, ENDING, fullDate, luck, marked, moneyLines, monthYear, rupees, usual, type Round, type Sign, type SpotDoc } from '@/lib/spot';
import { companyHref } from '@/lib/company';
import { useLate } from '@/lib/pricesAsOfStore';
import { Badge } from '../../ui/Badge';
import { BarList } from '../../ui/BarList';
import { Button, ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { LineChart } from '../../ui/LineChart';
import { Table } from '../../ui/Table';
import { Behind, Figures } from './Figures';

/** Who it was, what happened with its sources, what the money became, and how usual that was. */
export function RevealView({ doc, round, picks, next, onNext, onHome }: { doc: SpotDoc; round: Round; picks: Sign[]; next: Round | null; onNext: () => void; onHome: () => void }) {
  const { reveal: r } = round, m = r.money, lines = moneyLines(doc, round), late = useLate();
  return (
    <div className="nx-stack st-reveal">
      <Card>
        <div className="st-who">
          <p className="st-sub">On {fullDate(round.date)} you were reading</p>
          <h2 id="spot-at" tabIndex={-1}>{r.name}</h2>
          {r.then ? <p className="st-sub">It was called {r.then} then.</p> : null}
          <p className="st-ending">{ENDING[r.group].title}. <span>{marked(round, picks)}</span></p>
        </div>
        <h3>What happened</h3>
        {r.events.length ? (
          <ol className="st-events">
            {r.events.map(e => (
              <li key={e.date + e.text}>
                <time dateTime={e.date}>{fullDate(e.date)}</time>
                <div><p>{e.text}</p><p className="nx-note">{e.url ? <a className="nx-text-link" href={e.url} target="_blank" rel="noreferrer">{e.source}<span className="nx-sr"> (opens in a new tab)</span></a> : e.source}</p></div>
              </li>
            ))}
          </ol>
        ) : <p className="nx-prose">Nothing official: no insolvency case and no removal from the exchange. Its shares still trade.</p>}
        {r.years_after.length ? (
          <Disclosure summary="What it filed in the years after">
            <Table caption={`Sales and net profit of ${r.name} in later years, in crore rupees`} phone="scroll" rows={r.years_after} rowKey={y => y.to} columns={[
              { key: 'to', label: 'Year to', cell: y => monthYear(y.to) },
              { key: 'sales', label: 'Sales, ₹ crore', num: true, cell: y => cell(y.sales) },
              { key: 'net', label: 'Net profit, ₹ crore', num: true, cell: y => cell(y.net) },
            ]} />
            <p>NSE quarterly results, on the same basis as the table you read. {r.years_after.length < doc.years ? 'Years without all four quarters are left out.' : ''}</p>
          </Disclosure>
        ) : null}
      </Card>

      <div className="st-cols">
        <Card>
          <SectionHeader title={ended(doc, round)} sub={`From ${fullDate(m.from)} to ${fullDate(m.to)}, dividends included. Costs and tax are left out.`} />
          <LineChart height={220} x={m.path.map(p => p[0])} format={rupees} formatX={(d, place) => (place === 'axis' ? monthYear(String(d)) : fullDate(String(d)))} axisLabels={3}
            series={[{ label: r.name, values: m.path.map(p => p[1]) }, { label: 'NIFTY 500', values: m.path.map(p => p[2]) }]}
            summary={`${rupees(doc.amount)} in ${r.name} became ${rupees(m.share)} over ${doc.years} years. In the NIFTY 500 it became ${rupees(m.index)}.`} />
          <div className="st-bars"><BarList max={Math.max(...lines.map(l => l.value))} items={lines.map(l => ({ label: l.label, value: l.value, shown: rupees(l.value) }))} /></div>
          <p>{luck(doc, round)}</p>
        </Card>
        <div className="nx-stack">
          <Card tone="brass" className="nx-stack st-lesson">
            <h2>What this one shows</h2>
            <p>{r.after}</p>
            <h3>How usual was that?</h3>
            <p>{usual(doc, round)}</p>
            <Button variant="primary" onClick={onNext}>{next ? 'Read another company' : 'See what the signs were worth'}</Button>
          </Card>
          <div className="nx-row st-more">
            {next ? <Button variant="quiet" onClick={onHome}>That’s enough for now</Button> : null}
            {r.symbol ? <ButtonLink variant="quiet" href={companyHref(r.symbol)}>{late ? 'See its page here' : 'See its figures today'}</ButtonLink> : null}
          </div>
        </div>
      </div>

      <Card>
        <Disclosure summary={<>The figures you read {round.signs.length ? <Badge>{round.signs.length} {round.signs.length === 1 ? 'sign' : 'signs'}</Badge> : <Badge>No sign</Badge>}</>}>
          <Figures round={round} picks={picks} />
          <Behind round={round} />
        </Disclosure>
      </Card>
    </div>
  );
}
