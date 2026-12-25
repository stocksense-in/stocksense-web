'use client';
import { compare, ended, ENDING, readRounds, SIGN, worth, worthText, type Round, type Saved, type SpotDoc } from '@/lib/spot';
import { lessonQuery } from '@/lib/course';
import { useSavingWorks } from '@/lib/browserStorage';
import { pageHref } from '@/lib/nav';
import { Button, ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Table } from '../../ui/Table';

const QUESTIONS = [
  'Does it make money, or was the last year a loss?',
  'How many times over does it earn the interest it owes?',
  'After paying interest, is there cash left?',
  'Are sales growing, or falling faster than others in its trade?',
  'How much of the profit came from its own business?',
  'Have the founders pledged their shares?',
];

/** Where a reader starts and comes back to: the next company, the ones read, and what the signs were worth over all companies. */
export function Start({ doc, saved, next, onOpen }: { doc: SpotDoc; saved: Saved; next: Round | null; onOpen: (id: string) => void }) {
  const saving = useSavingWorks(), read = readRounds(doc, saved), all = doc.rounds.length;
  return (
    <div className="nx-stack st-home">
      <div className="st-start">
        <Card className="nx-stack st-begin">
          <h2 id="spot-start" tabIndex={-1}>{!read.length ? 'Read your first company' : next ? `You’ve read ${read.length} of ${all}` : `You’ve read all ${all}`}</h2>
          {next ? (
            <>
              <p>{read.length ? 'The next one is a different story. ' : ''}You get eight lines of figures over three years, and take as long as you like.</p>
              <Button variant="primary" onClick={() => onOpen(next.id)}>{read.length ? 'Read the next company' : 'Read the first company'}</Button>
            </>
          ) : <p>Below is what the six signs were worth over every company, and the same questions for one you choose.</p>}
          {saving ? null : <p className="nx-note">Your browser isn’t saving, so leaving the page forgets what you’ve read.</p>}
        </Card>
        <section>
          <h2>How it goes</h2>
          <ul className="st-list">
            <li>Every company is real, and every figure had been filed by the day you read it. Nothing later is mixed in.</li>
            <li>Some ended badly with clear signs, some with none at all. Some looked frightening and came through. Some were ordinary.</li>
            <li>A rule written down first drew them, not a person picking good stories. We chose how many of each kind, so trouble is far more common here than in life.</li>
          </ul>
        </section>
      </div>

      {read.length ? (
        <Card>
          <SectionHeader title="The ones you’ve read" />
          <ul className="nx-list">
            {read.map(r => (
              <li key={r.id} className="nx-item">
                <div><p className="nx-item-name">{r.reveal.name}</p><p className="st-sub">{ENDING[r.reveal.group].tag}. {ended(doc, r)}. {compare(r, saved.read[r.id]).line}</p></div>
                <Button size="sm" onClick={() => onOpen(r.id)} aria-label={`See ${r.reveal.name} again`}>See it</Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {read.length ? <Worth doc={doc} /> : null}

      <Card tone="brass" className="nx-stack st-yours">
        <h2>Now read one you’re curious about</h2>
        <p>The same six questions work on any company. Its page has its results, its debt and who owns it.</p>
        <ol className="st-questions">{QUESTIONS.map(q => <li key={q}>{q}</li>)}</ol>
        <div className="nx-row st-more">
          <ButtonLink href={pageHref('screener')} iconEnd="arrow-right">Find a company</ButtonLink>
          <ButtonLink variant="quiet" href={pageHref('course', lessonQuery('reading'))}>The lesson on reading a company</ButtonLink>
        </div>
      </Card>
    </div>
  );
}

/** How often each sign was followed by trouble over every company we hold, so one vivid case isn't taken for a rule. */
function Worth({ doc }: { doc: SpotDoc }) {
  const rows = doc.rates.signs, said = worth(doc.rates), text = worthText(doc);
  const at = (id: string) => said.find(w => w.sign === id)!;
  return (
    <Card>
      <SectionHeader title="What the signs were worth, over every company" sub="How many ended in official trouble within five years: a tribunal case, or removal by the exchange." />
      <Table caption="How often each sign was followed by trouble" phone="scroll" rows={rows} rowKey={r => r.id} columns={[
        { key: 'sign', label: 'Sign', cell: r => <span className="st-name">{SIGN[r.id].short}{r.goes_with_trouble ? null : <small>Didn’t tell them apart</small>}</span> },
        { key: 'with', label: 'With it', num: true, cell: r => <>{at(r.id).with}<small>{r.with.trouble} of {r.with.times.toLocaleString('en-IN')}</small></> },
        { key: 'without', label: 'Without', num: true, cell: r => <>{at(r.id).without}<small>{r.without.trouble} of {r.without.times.toLocaleString('en-IN')}</small></> },
      ]} />
      <div className="st-worth">{text.map(t => <p key={t}>{t}</p>)}</div>
      <Disclosure summary="How we counted">
        <p>Shares on NSE’s main board that really traded, with eight quarters of readable results by the day. Banks, lenders and insurers are left out, because interest is their trade. So are filings with faults. A company can count on up to three days.</p>
        <p>We call a sign one that goes with trouble when the gap between having it and not is clearly more than chance: when 95 of 100 redraws of the companies leave it above zero. Being short of cash, losing money and thin cover often come together, so the signs don’t add up like separate warnings.</p>
        <p>The {doc.rounds.length} you read were drawn by a fixed rule from {Object.values(doc.drawn_from).reduce((a, b) => a + b, 0).toLocaleString('en-IN')} readings that fitted one of four kinds: clear signs and trouble, no sign and trouble, clear signs and no trouble, and ordinary.</p>
      </Disclosure>
    </Card>
  );
}
