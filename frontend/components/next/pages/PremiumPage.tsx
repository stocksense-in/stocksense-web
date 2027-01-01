'use client';
// "Fits my profile": companies that pass the checks the saved profile sets. The address stays /premium for old links.
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type ScreenPage } from '@/lib/api';
import { inCompanies } from '@/lib/goals';
import { yearsFor } from '@/lib/invest';
import { bySize, checkWords, profileLine, SMALL_RISKS } from '@/lib/matches';
import { pageHref, PATHS } from '@/lib/nav';
import { amountGiven, defaultProfile, fits, HORIZONS, LENDERS, MIN_POSITION, notes, pick, type Profile, passedOver, queries, RULES, sizing, spreadSentence, watchLeftOut } from '@/lib/profile';
import { dated } from '@/lib/pricesAsOf';
import { groupOf } from '@/lib/groups';
import { useOwned } from '@/lib/holdingsStore';
import { useLate } from '@/lib/pricesAsOfStore';
import { useProfile } from '@/lib/profileStore';
import { profileFilters, sizeOf, toQuery } from '@/lib/screens';
import { PageHeader } from '../shell/Shell';
import { Badge } from '../ui/Badge';
import { Button, ButtonLink } from '../ui/Button';
import { Card } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { EmptyState, ErrorState, SkeletonRows } from '../ui/State';
import { LeftOut } from './stock/ExtraWatch';
import { MatchList } from './premium/MatchList';
import { LIST_RULES, PassedOver } from './premium/PassedOver';
import { ProfileSheet } from './profile/ProfileSheet';
import { useSectors, useSlow } from './screener/data';
import { LessonLink } from './course/LessonLink';
import './screener.css';
import './premium.css';

const INDEX_FUNDS = pageHref('funds', '?category=Index+Fund+(Equity)');
const rs = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export function PremiumPage() {
  const { profile } = useProfile();
  const sectors = useSectors();
  const [asking, setAsking] = useState(false);
  const [example, setExample] = useState(false);
  const p = profile ?? (example ? defaultProfile() : null);
  const heading = useRef<HTMLHeadingElement>(null);
  const edit = () => setAsking(true);
  const close = () => {
    setAsking(false);
    // Focus goes back to "Change". The first time, the button that opened the form has gone: go to the list.
    setTimeout(() => { if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true }); });
  };
  const whole = profile && amountGiven(profile) ? wholePlan(profile) : null;
  // Until the sectors' names are here, say how many rather than show their codes.
  const names = !p?.sectors.length ? [] : sectors ? p.sectors.map(c => sectors.find(s => s.code === c)?.label ?? c) : [`${p.sectors.length} ${p.sectors.length === 1 ? 'sector' : 'sectors'}`];
  const line = p && profileLine(p, RULES[p.risk].label, HORIZONS.find(h => h.id === p.horizon)!.label.toLowerCase(), names);

  return (
    <>
      <PageHeader title="Stocks" sub="Companies that pass the checks your profile sets, including ones few people have heard of." />
      <div className="nx-stack pf">
        {!p ? (
          <Card tone="brass" aria-labelledby="pf-start" className="pf-first">
            <h2 id="pf-start">Which companies suit you?</h2>
            <p>Answer three questions and we’ll show the companies that pass checks for someone like you: how much you have, how long you can leave it, and how much risk you can take.</p>
            <div className="nx-row nx-wrap"><Button variant="primary" onClick={() => edit()}>Answer three questions</Button><Button onClick={() => setExample(true)}>See an example</Button></div>
          </Card>
        ) : (
          <>
            <Card aria-label={profile ? 'Your profile' : 'Example profile'} tone={profile ? 'default' : 'brass'}>
              <div className="pf-line">
                <div>
                  <p className="pf-line-main">{profile ? line : `Example: ${line![0].toLowerCase()}${line!.slice(1)}`}</p>
                  <p>{p.capital < MIN_POSITION ? spreadSentence(p) : (({ holdings, perStock }) => (holdings === 1 ? `Enough for one company at ${rs(perStock)}.` : `Spread across ${holdings} companies, that is about ${rs(perStock)} in each.`))(sizing(p))}{!profile ? ' This isn’t about you yet.' : amountGiven(profile) ? '' : ` ${rs(profile.capital)} is our starting figure: change it to yours.`}</p>
                  {whole ? <p className="pf-whole">{whole} <Link className="nx-text-link" href={PATHS.invest}>See that plan</Link></p> : null}
                </div>
                <Button variant={profile ? 'secondary' : 'primary'} onClick={() => edit()}>{profile ? 'Change' : 'Answer three questions'}</Button>
              </div>
            </Card>
            <Matches key={JSON.stringify(p)} p={p} heading={heading} />
          </>
        )}
      </div>
      <ProfileSheet open={asking} onClose={close} sectors />
    </>
  );
}

/** What An amount would do with the same money, so that the two pages don't seem to disagree. */
function wholePlan(p: Profile): string | null {
  if (p.horizon === '3m') return null; // a warning below already says so
  const { rupees, why } = inCompanies(p.capital, yearsFor(p.horizon), p.risk);
  if (why === 'soon') return 'You may need this within three years. A whole plan would keep it out of shares, because they can take years to recover from a fall.';
  return `That is money for companies you pick yourself. If ${rs(p.capital)} is everything you’re investing, a whole plan would put ${rupees > 0 ? `about ${rs(Math.round(rupees / 100) * 100)} of it in companies and the rest in funds` : 'all of it in funds'}.`;
}

function Matches({ p, heading }: { p: Profile; heading: React.RefObject<HTMLHeadingElement | null> }) {
  const today = dated(useLate(), 'today', d => `at the prices of ${d}`, 'now');
  const [pages, setPages] = useState<(ScreenPage | null)[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [opened, setOpened] = useState(p.horizon !== '3m');
  const slow = useSlow(pages === null);
  useEffect(() => {
    const ctl = new AbortController();
    Promise.all(queries(p).map(q => api.screen(q, ctl.signal))).then(r => { if (!ctl.signal.aborted) setPages(r); });
    return () => ctl.abort();
  }, [p, attempt]);

  const r = RULES[p.risk], owned = useOwned();
  const { holdings, perStock } = sizing(p);
  const found = useMemo(() => {
    const all = pages?.flatMap(x => x?.results ?? []) ?? [];
    return {
      matches: pick(all, p, Math.max(holdings, 8), { groupOf, owned, affordable: true }),
      over: passedOver(all, p, owned),
      passing: new Set(all.filter(s => fits(s, p)).map(s => s.symbol)).size,
      more: pages?.some(x => x !== null && x.total > x.results.length) ?? false,
      missed: pages?.filter(x => x === null).length ?? 0,
      left: watchLeftOut(pages ?? [], p),
    };
  }, [pages, p, holdings, owned]);
  const { matches, over, passing, more, missed, left } = found;
  const { rest, title: restTitle, large } = bySize(matches, sizeOf);
  const retry = () => { setPages(null); setAttempt(a => a + 1); };
  const failed = pages !== null && missed === pages.length;
  const count = matches.length;
  const title = pages === null ? 'Checking companies…' : failed ? 'Companies' : `${count} ${count === 1 ? 'company passes' : 'companies pass'}`;
  const small = p.capital < 50_000;
  const warnings = notes(p);

  return (
    <>
      {warnings.map(n => (
        <Card key={n} tone="alert" as="div" className="pf-heed"><p>{n}</p>{/index fund/i.test(n) ? <ButtonLink href={INDEX_FUNDS}>See index funds</ButtonLink> : null}</Card>
      ))}

      <section aria-labelledby="pf-title" className="nx-stack pf-found">
        <div>
          <h2 id="pf-title" ref={heading} tabIndex={-1} aria-live="polite">{title}</h2>
          {passing > count ? <p className="nx-note">Out of {more ? 'more than ' : ''}{passing} that pass {today}. Everyone with these answers sees the same list, except for what they own already.</p> : null}
        </div>
        <ul className="pf-passed" aria-label="What we check">{checkWords(r, p.sectors.length > 0 && p.sectors.every(s => LENDERS.has(s))).map(c => <li key={c}><Badge icon="check">{c}</Badge></li>)}</ul>
        <LessonLink id="small-companies" ask="Before you choose one:" />
      </section>

      {pages === null ? <Card><SkeletonRows rows={6} what="companies that pass" />{slow ? <p className="nx-note" role="status">Still loading…</p> : null}</Card>
        : failed ? <Card><ErrorState title="We couldn’t check the companies" onRetry={retry}>Your profile is safe. Check your connection and try again.</ErrorState></Card>
        : (
          <>
            {missed ? <Card><ErrorState title="Some companies couldn’t be checked" onRetry={retry}>The list below may be missing a few.</ErrorState></Card> : null}
            {!count ? (
              <Card><EmptyState icon="funnel" title={passing ? 'None of those that pass fits this money' : `Nothing passes every check ${today}`} actions={small ? undefined : <ButtonLink size="sm" href={INDEX_FUNDS}>See index funds</ButtonLink>}>{passing ? 'The line below says why. An index fund takes any amount from about ₹100 to ₹1,000.' : 'That happens. Try more sectors, or look at index funds.'}</EmptyState></Card>
            ) : !opened ? (
              <div><Button onClick={() => { setOpened(true); heading.current?.focus({ preventScroll: true }); }}>Show companies anyway</Button></div>
            ) : (
              <>
                {count < holdings ? (
                  <Card as="div" className="pf-heed"><p>Only {count} of the {holdings} companies you’d spread across {count === 1 ? 'passes' : 'pass'} {today}. The rest can wait in an index fund.</p><ButtonLink href={INDEX_FUNDS}>See index funds</ButtonLink></Card>
                ) : null}
                <MatchList title={restTitle} sub="Worth less than ₹1 lakh crore. Often less known, with more room to grow and more that can go wrong." matches={rest} perStock={perStock} noPledges={r.noPledges}>
                  <div className="pf-risks">
                    <h3>Before you look at these</h3>
                    <dl>{SMALL_RISKS.map(x => <div key={x.title}><dt>{x.title}</dt><dd>{x.text}</dd></div>)}</dl>
                    <p>Passing our checks lowers none of these risks to zero. Keep any one of them to a small part of your money.</p>
                  </div>
                </MatchList>
                <MatchList title="Large companies" sub="Worth over ₹1 lakh crore. Steadier as a group, but their prices fall in bad markets too." matches={large} perStock={perStock} noPledges={r.noPledges} />
              </>
            )}
          </>
        )}

      {count && opened && !warnings.some(n => /index fund/i.test(n)) ? <Card as="div" className="pf-heed"><p>Not sure about any of them? You don’t have to choose. An index fund holds 50 large companies at once, and nobody has to pick.</p><ButtonLink href={INDEX_FUNDS}>See index funds</ButtonLink></Card> : null}
      {pages !== null && !failed && opened ? <PassedOver {...over} perStock={perStock} /> : null}
      {pages !== null && !failed ? <LeftOut asOf={left.asOf} stocks={left.stocks} /> : null}
      {count && opened ? <p className="nx-note">These pass our checks. They aren’t recommendations, and passing says nothing about what their shares will do next.</p> : null}
      <Card>
        <Disclosure summary="How this works">
          <div className="nx-stack pf-how">
            <div><h3>What we check</h3><p>{r.desc}{r.maxDe === null ? '' : ' Debt isn’t checked for banks and lenders: borrowing is their business.'}</p></div>
            <div><h3>Why the list changes</h3><p>Scores update every evening. A company leaves when it no longer passes, and that is worth knowing if you own it: read why before you decide anything.</p></div>
            <div><h3>How the list is put together</h3><p>{LIST_RULES}</p></div>
            <div><h3>How your money is divided</h3><p>Equal amounts, each {perStock >= 10_000 ? 'at least ₹10,000 ' : 'as large as it can be '}so charges stay small beside it.</p></div>
            <div className="nx-row nx-wrap">
              <ButtonLink size="sm" href={pageHref('screener', `?${toQuery({ filters: profileFilters(p, queries(p), r).filters, sort: 'score' })}`)}>Change these checks</ButtonLink>
              <ButtonLink size="sm" variant="quiet" href={PATHS.paper}>Practise with virtual money</ButtonLink>
            </div>
          </div>
        </Disclosure>
      </Card>
    </>
  );
}
