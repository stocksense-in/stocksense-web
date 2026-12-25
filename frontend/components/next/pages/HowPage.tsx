'use client';
// "How it works": the score, the data behind it, what our own tests found, and what the site can't tell anyone.
// The words and numbers are in lib/howItWorks.ts, checked there against the backend and the studies.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, type Health } from '@/lib/api';
import { BANDS, coverage, FINDINGS, GAPS, LEAST_MEASURES, LEAST_PEERS, MEASURES, MISTAKES, PEER_SHARE, runsTo, sourcesFor, studyLink } from '@/lib/howItWorks';
import { PATHS } from '@/lib/nav';
import { LAG_DAYS } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { PageHeader } from '../shell/Shell';
import { Badge, LevelBadge } from '../ui/Badge';
import { BarList } from '../ui/BarList';
import { Button } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { Icon } from '../ui/Icon';
import { Table } from '../ui/Table';
import './site.css';

const PARTS = [
  { id: 'score', label: 'The score' }, { id: 'data', label: 'Where figures come from' },
  { id: 'tested', label: 'What we tested' }, { id: 'missing', label: 'What we can’t show' },
];

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const n = (v: number) => v.toLocaleString('en-IN');

export function HowPage() {
  // undefined while it loads, null when it didn't. The page is complete without it: only today's dates are missing.
  const [health, setHealth] = useState<Health | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const late = useLate();
  useEffect(() => {
    const ctl = new AbortController();
    api.health(ctl.signal).then(h => { if (!ctl.signal.aborted) setHealth(h); });
    return () => ctl.abort();
  }, [attempt]);

  return (
    <div className="st nx-stack">
      <PageHeader title="How it works" sub="What the score is made of, where each figure comes from, and what we couldn’t show." />
      <Card tone="brass" aria-labelledby="how-short">
        <SectionHeader id="how-short" title="The short version" />
        <ul className="st-points">
          <li>The score describes a company’s figures{late ? ' at the prices shown here' : ' today'}. <strong>We tested whether it tells you how a share will do, and couldn’t show that it does.</strong></li>
          <li>Figures come from companies’ own filings, NSE, SEBI{health?.no_yahoo ? ' and AMFI' : ', AMFI and Yahoo Finance'}. None are live, and some are months old.</li>
          <li>We can’t show what a fund charges or which shares it holds, and we cover only NSE’s main board.</li>
          <li>Nobody can pay to be shown here. <Link className="nx-text-link" href={PATHS.about}>More about StockSense</Link></li>
        </ul>
      </Card>
      <nav aria-label="On this page"><ul className="st-jump">{PARTS.map(p => <li key={p.id}><a href={`#${p.id}`}>{p.label}</a></li>)}</ul></nav>
      <Score health={health} />
      <Data health={health} onRetry={() => { setHealth(undefined); setAttempt(a => a + 1); }} />
      <Tested />
      <Missing />
    </div>
  );
}

function Score({ health }: { health: Health | null | undefined }) {
  const c = coverage(health);
  return (
    <Card id="score" className="st-part" aria-labelledby="score-t">
      <SectionHeader id="score-t" large title="What the score is made of" sub="Six figures about a company, added up to one number out of 100." />
      <div className="st-score">
        <BarList max={20} items={MEASURES.map(m => ({ label: m.name, note: `${m.asks}.`, value: m.weight, shown: `${m.weight}%` }))} />
        <div className="nx-stack nx-prose">
          <h3>How a figure becomes points</h3>
          <p>{PEER_SHARE}% of its points come from comparing it with other companies in the same sector. The other {100 - PEER_SHARE}% come from fixed lines, so that the least bad company of a poor sector doesn’t look strong. The word beside each figure goes by the lines alone: it changes when the company does, not when the others do.</p>
          <h3>What the words mean for the score</h3>
          <ul className="st-bands">
            <li><LevelBadge verdict="strong" /> {BANDS.strong} or more</li>
            <li><LevelBadge verdict="fair" /> {BANDS.fair} to {BANDS.strong - 1}</li>
            <li><LevelBadge verdict="weak" /> under {BANDS.fair}</li>
          </ul>
          <p>They describe the figures. They don’t say whether to buy the share, or whether its price is fair.</p>
          {c ? <p>Today {n(c.scored)} of {n(c.companies)} companies have enough figures for a score. The other {n(c.none)} have none.</p> : null}
          <p><Link className="nx-text-link st-out" href={PATHS.learn}>Learn what each figure means</Link></p>
        </div>
      </div>
      <Disclosure summary="The exact rules">
        <div className="nx-stack">
          <Table caption="Each figure, where it comes from and where its words begin" rows={MEASURES} rowKey={m => m.key} columns={[
            { key: 'name', label: 'Figure', cell: m => <strong>{m.name}</strong> },
            { key: 'from', label: 'Comes from', cell: m => m.from },
            { key: 'weak', label: 'Weak', cell: m => m.weak },
            { key: 'strong', label: 'Strong', cell: m => m.strong },
            { key: 'lines', label: 'Why there', cell: m => m.lines },
          ]} />
          <ul className="st-list">
            <li>For the part from the lines, a figure gets 40 points of 100 where weak ends and 70 where strong begins, and more or fewer in step with it.</li>
            <li>A missing figure is left out, and the others count for more. With fewer than {LEAST_MEASURES} of the six, or with neither return on equity nor debt, there is no score.</li>
            <li>{health?.no_yahoo ? 'When filings can’t be used for a figure, it is left out. ' : 'When filings can’t be used for a figure, Yahoo Finance’s stands in if it measures the same thing. '}The Score tab of each company says {health?.no_yahoo ? 'why' : 'which was used'}.</li>
            <li>In a sector where fewer than {LEAST_PEERS} companies have a figure, the comparison is with the whole market.</li>
            <li>A company whose last four quarters add up to a loss gets no points for P/E. A P/E under 4 usually comes from a one-off gain, so it gets half.</li>
            <li>For young internet companies P/E says little, so all of them get the same 40 points of 100 for it.</li>
            <li>Promoter holding isn’t counted for a company that has no promoters, as with many banks.</li>
            <li>A company in insolvency has no score. Its past figures no longer decide what its shares are worth.</li>
          </ul>
        </div>
      </Disclosure>
    </Card>
  );
}

function Data({ health, onRetry }: { health: Health | null | undefined; onRetry: () => void }) {
  const late = useLate();
  return (
    <Card id="data" className="st-part" aria-labelledby="data-t">
      <SectionHeader id="data-t" large title="Where each figure comes from" sub="And how old it can be when you see it." />
      <Table caption="Sources and age of each kind of figure" rows={sourcesFor(!!late, LAG_DAYS, health?.no_yahoo)} rowKey={s => s.what} columns={[
        { key: 'what', label: 'What you see', cell: s => <strong>{s.what}</strong> },
        { key: 'from', label: 'Where it comes from', cell: s => s.from },
        { key: 'age', label: 'How old it can be', cell: s => s.age },
        { key: 'to', label: 'Ours runs to', cell: s => { const d = late && s.files?.includes('charts.json') ? late.day : runsTo(s.files, health); return <span className="nx-num st-nowrap">{d ? day(d) : health === undefined && s.files ? '…' : <><span aria-hidden="true">–</span><span className="nx-sr">Not known here</span></>}</span>; } },
      ]} />
      <div role="status">{health === null ? <p className="nx-note st-retry">We couldn’t load the dates our data runs to. The rest of this page doesn’t need them. <Button size="sm" onClick={onRetry}>Try again</Button></p> : null}</div>
      <h3 className="st-h3">What can still be wrong</h3>
      <ul className="st-list">{MISTAKES.map(m => <li key={m}>{m}</li>)}</ul>
    </Card>
  );
}

function Tested() {
  return (
    <Card id="tested" className="st-part" aria-labelledby="tested-t">
      <SectionHeader id="tested-t" large title="What we tested, and what we found" sub="We wrote down how we would judge the score and insider buying before looking at any result." />
      <ul className="st-tests">
        {FINDINGS.map(f => (
          <li key={f.id}>
            <h3>{f.asked}</h3>
            <p><Badge tone={f.tone === 'no' ? 'neutral' : 'brass'}>{f.found}</Badge></p>
            <p>{f.answer}</p>
            <Disclosure summary={<>How we tested it<span className="nx-sr">: {f.asked}</span></>}>
              <div className="nx-stack nx-prose">
                {f.detail.map(d => <p key={d}>{d}</p>)}
                <p><a className="nx-text-link st-out" href={studyLink(f)} target="_blank" rel="noopener noreferrer">Read the full study on GitHub<Icon name="external" size={16} /><span className="nx-sr"> (opens in a new tab)</span></a></p>
              </div>
            </Disclosure>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Missing() {
  return (
    <Card id="missing" className="st-part" aria-labelledby="missing-t">
      <SectionHeader id="missing-t" large title="What we don’t know or can’t show" />
      <dl className="st-gaps">{GAPS.map(g => <div key={g.what}><dt>{g.what}</dt><dd>{g.why}</dd></div>)}</dl>
    </Card>
  );
}
