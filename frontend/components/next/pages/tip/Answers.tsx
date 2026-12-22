'use client';
// The answers: the message, the share, the target, and what is known at the end. Every word comes from lib/tipCheck.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { practiceHref } from '@/lib/checklist';
import { companyHref } from '@/lib/company';
import { lessonQuery } from '@/lib/course';
import { pageHref } from '@/lib/nav';
import { day, inHundred, PERIODS, placesFor, PLACES, stops, TOPICS, type Ending, type Fact, type Period, type Sign, type Target, type Tip } from '@/lib/tipCheck';
import { Badge } from '../../ui/Badge';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { Stat, StatGrid } from '../../ui/Stat';

const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="nx-text-link">{children}<span className="nx-sr"> (opens in a new tab)</span></a>
);

/** What the message shows by itself. The alert tone is kept for what can cost money whatever the share is. */
export function Message({ tip, list }: { tip: Tip; list: Sign[] }) {
  if (!list.length) return null;
  const loud = stops(tip), places = placesFor(list);
  return (
    <Card tone={loud ? 'alert' : 'default'} aria-labelledby="tip-message">
      <SectionHeader id="tip-message" title={loud ? 'Stop at the message first' : 'What the message tells you'} sub={loud ? 'This is true whatever the share turns out to be.' : 'Before you look at the share at all.'} />
      <ul className="nx-list tp-signs">{list.map(s => <li key={s.id}><h3>{s.title}</h3><p>{s.text}</p></li>)}</ul>
      {places.length ? (
        <div className="tp-places">
          <h3>Where to check or report it</h3>
          <ul>{places.map(p => <li key={p}><Out href={PLACES[p].href}>{PLACES[p].label}</Out><span>{PLACES[p].what}</span></li>)}</ul>
        </div>
      ) : null}
    </Card>
  );
}

export function NotOnNse({ symbol }: { symbol?: string }) {
  return (
    <Card tone="alert" aria-labelledby="tip-unlisted">
      <SectionHeader id="tip-unlisted" title={symbol ? `Nothing here is listed as “${symbol}”` : 'If it isn’t here, we can’t check it'} />
      <div className="nx-prose tp-prose">
        <p>We cover companies on NSE’s main board. Yours may be only on BSE, on NSE’s board for small firms (SME), under a new name, listed only days ago, or not listed anywhere.</p>
        <p>Look for the company on NSE’s or BSE’s own website, typed in yourself and not opened from the message. If it is on neither, there is no public price and no easy way to sell, and the person offering it may be the only one who says what it is worth.</p>
        <p>If it isn’t a share at all, but a scheme, foreign exchange, crypto or a trading plan, nothing on this page applies to it except the warning signs in the message.</p>
      </div>
    </Card>
  );
}

const MARK = { look: { tone: 'brass', icon: 'eye', label: 'Look closer' }, unknown: { tone: 'neutral', icon: 'minus', label: 'Not known' } } as const;

export function Facts({ name, symbol, list, asOf }: { name: string; symbol: string; list: Fact[]; asOf: string | null }) {
  return (
    <Card aria-labelledby="tip-facts">
      <SectionHeader id="tip-facts" title={`What the figures say about ${name}`} sub={asOf ? `Trading figures to ${day(asOf)}. They describe the share and can’t show who sent the tip or why.` : 'They describe the share and can’t show who sent the tip or why.'} />
      {TOPICS.map(t => {
        const mine = list.filter(f => f.topic === t.id);
        return mine.length ? (
          <section key={t.id} className="tp-topic" aria-labelledby={`tip-${t.id}`}>
            <h3 id={`tip-${t.id}`}>{t.title}</h3>
            <ul className="nx-list">
              {mine.map(f => (
                <li key={f.id}>
                  <div>
                    <h4>{f.title}</h4>
                    <p>{f.text}</p>
                    {f.links?.length ? <ul className="tp-links">{f.links.map((l, i) => <li key={i}><Out href={l.href}>{l.label}</Out><span className="nx-note">{l.date}</span></li>)}</ul> : null}
                  </div>
                  {f.tone === 'plain' ? null : <Badge tone={MARK[f.tone].tone} icon={MARK[f.tone].icon}>{MARK[f.tone].label}</Badge>}
                </li>
              ))}
            </ul>
          </section>
        ) : null;
      })}
      <p className="nx-note tp-more"><Link href={companyHref(symbol, 'checklist')} className="nx-text-link">All seven questions to ask before buying</Link>, with debt and the score.</p>
    </Card>
  );
}

export function TargetCard({ t, period, tooNew }: { t: Target; period: Period; tooNew: boolean }) {
  const time = PERIODS.find(p => p.id === period)!.words, o = t.odds;
  return (
    <Card aria-labelledby="tip-target">
      <SectionHeader id="tip-target" title="What the target asks for" />
      <p className="tp-say">{t.words}</p>
      {o ? (
        <>
          <p className="nx-prose tp-gap">This share is among {o.group} now. For every month since {day(o.since).replace(/^\d+ /, '')} we took the shares in that place at the time. How many of them rose {o.gain}% or more in {time}?</p>
          <StatGrid>
            <Stat label="Were that high at the end" value={inHundred(o.closed)} />
            <Stat label="Got there on some day" value={inHundred(o.touched)} note="and may have fallen back" />
            <Stat label="Ended lower than they started" value={inHundred(o.lower)} />
            <Stat label="Lost half or more" value={inHundred(o.halved)} />
          </StatGrid>
          <p className="nx-note tp-gap">From {o.cases.toLocaleString('en-IN')} cases, with companies that stopped trading counted at their last price. {t.rise > o.gain + 0.5 ? `Your target is above ${o.gain}%, so it was reached less often than this. ` : ''}These are counts of the past, not chances for this share.</p>
        </>
      ) : t.rise > 0 ? <p className="nx-note tp-gap">{t.rise < 5 ? 'Shares move that much in ordinary weeks, up and down.' : tooNew ? 'It has traded for too short a time to say which shares it is like, so we don’t count how often such a rise happened.' : 'We have no count of how often shares like it rose that much.'}</p> : null}
    </Card>
  );
}

export function TheEnd({ end, symbol }: { end: Ending; symbol: string | null }) {
  return (
    <Card tone="brass" aria-labelledby="tip-end">
      <SectionHeader id="tip-end" title="Where that leaves you" sub="Knowing what you don’t know is most of it. This page doesn’t say whether to buy." />
      <div className="tp-end">
        {end.known.length ? <section aria-labelledby="tip-known"><h3 id="tip-known">What you know now</h3><ul>{end.known.map(k => <li key={k.text}><Icon name={k.look ? 'eye' : 'check'} size={16} /><span>{k.look ? <span className="nx-sr">Look closer: </span> : null}{k.text}.</span></li>)}</ul></section> : null}
        <section aria-labelledby="tip-open"><h3 id="tip-open">Still unanswered</h3><ul>{end.open.map(k => <li key={k}><Icon name="minus" size={16} /><span>{k}.</span></li>)}</ul></section>
      </div>
      <h3>What you can do next</h3>
      <ul className="tp-next">
        <li><strong>Leave it.</strong> Doing nothing is a full answer, and another share will come along.</li>
        {symbol ? <li><strong>Read about the company.</strong> If you can’t say in two sentences how it earns money, you have a tip and not a reason.</li> : null}
        {symbol ? <li><strong>Practise it with virtual money.</strong> The order asks why you are buying, and shows your answer to you again later.</li> : null}
        <li><strong>Already bought it?</strong> <Link href={pageHref('checkup')} className="nx-text-link">Add it to What I own</Link> and write down what would make you sell.</li>
      </ul>
      <div className="nx-row tp-actions">
        {symbol ? <ButtonLink href={companyHref(symbol)} variant="primary">Open the company’s page</ButtonLink> : null}
        {symbol ? <ButtonLink href={practiceHref(symbol, null)}>Practise it</ButtonLink> : null}
        <ButtonLink href={pageHref('course', lessonQuery('tips'))} variant="quiet">Lesson: is it research, or a tip?</ButtonLink>
      </div>
    </Card>
  );
}
