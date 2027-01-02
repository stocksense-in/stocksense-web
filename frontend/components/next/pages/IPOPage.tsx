'use client';
import { Link } from '../ui/Link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type IpoPipeline, type Listing } from '@/lib/api';
import { companyHref } from '@/lib/company';
import { findEntry, foundIn, ipoEntries, ipoHref, issueFor, shortDay, toRead, whenText, type IpoEntry } from '@/lib/ipo';
import { latest, underWater } from '@/lib/ipoRecord';
import { ist } from '@/lib/market';
import { PATHS } from '@/lib/nav';
import { dated } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { PageHeader } from '../shell/Shell';
import { Badge } from '../ui/Badge';
import { Button, ButtonLink } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { Icon } from '../ui/Icon';
import { Change, Price } from '../ui/Price';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '../ui/State';
import { Table } from '../ui/Table';
import { Segmented } from '../ui/Tabs';
import { PastIpos, SureGain } from './ipo/Record';
import { IpoDetail, priceText, type CheckState } from './ipo/IpoDetail';
import { useLoaded } from './ipo/useLoaded';
import { LessonLink } from './course/LessonLink';
import './ipo.css';

type Board = 'all' | 'mainboard' | 'sme';
const BOARDS: { id: Board; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'mainboard', label: 'Main board' }, { id: 'sme', label: 'SME' }];

export function IPOPage() {
  const id = useSearchParams()?.get('i') ?? null;
  const [board, retryBoard] = useLoaded(api.ipos);
  const [pipeline, retryPipeline] = useLoaded(api.pipeline);
  const [listings, retryListings] = useLoaded(api.listings);
  const [record, retryRecord] = useLoaded(api.ipoRecord);
  const [on, setOn] = useState<Board>('all');
  const today = ist(new Date()).date;

  const entries = useMemo(() => ipoEntries(board ?? null, pipeline ?? null, listings ?? null, today), [board, pipeline, listings, today]);
  const check: CheckState = pipeline === undefined ? 'loading' : pipeline === null ? 'failed' : 'ready';
  const shown = entries.filter(e => on === 'all' || e.sme === (on === 'sme'));
  const of = (stage: IpoEntry['stage']) => shown.filter(e => e.stage === stage);
  // Without the listings there is no telling which filings have already listed, so wait for them.
  const open = of('open'), coming = of('coming'), filed = listings === undefined ? [] : of('filed');
  const loading = board === undefined;
  const asked = findEntry(entries, id);
  const settled = !loading && pipeline !== undefined && listings !== undefined;
  // On wide screens the first one is open beside the list; on phones the list stands alone until one is chosen.
  // A main board one if there is any: most people can't meet an SME issue's minimum.
  const first = (list: IpoEntry[]) => list.find(e => !e.sme) ?? list[0];
  const entry = asked ?? (id ? null : first(open) ?? first(coming) ?? filed[0] ?? null);

  const heading = useRef<HTMLHeadingElement>(null);
  const before = useRef(id);
  useEffect(() => {
    const was = before.current;
    before.current = id;
    if (was === id) return;
    if (id) heading.current?.focus();
    else if (was) document.getElementById(`ipo-${was}`)?.focus();
  }, [id]);

  return (
    <div className="ip" data-one={id ? true : undefined}>
      <PageHeader title="IPOs" sub="Companies selling shares to the public for the first time." action={<Segmented label="Which board" value={on} onChange={setOn} options={BOARDS} />} />
      <div className="nx-stack ip-all">
        <First />
        <LessonLink id="ipos" ask="Thinking of applying?" />
        <SureGain record={record} />
        <div className="ip-split">
          <Card className="ip-list">
            {loading ? <SkeletonRows rows={6} what="IPOs" /> : (
              <>
                {board === null ? <ErrorState title="We couldn’t load today’s IPOs and bids" onRetry={() => { retryBoard(); if (pipeline === null) retryPipeline(); }}>{pipeline ? 'The prospectus check is still here.' : 'Check your connection and try again.'}</ErrorState> : (
                  <>
                    <Group title="Open now" list={open} {...{ today, check, current: entry?.id }} />
                    {!open.length ? <EmptyState h="h2" icon="ticket" title={coming.length ? 'No IPOs are open today' : on === 'sme' ? 'Nothing open or announced on this board' : 'No IPOs are open or have dates yet'}>
                      {coming.length ? `${coming.length} ${coming.length === 1 ? 'is' : 'are'} coming up.` : 'How recent ones did is further down.'}</EmptyState> : null}
                    <Group title="Coming up" list={coming} {...{ today, check, current: entry?.id }} />
                  </>
                )}
                <Group title="Filed with SEBI" list={filed} {...{ today, check, current: entry?.id }}
                  sub={listings ? 'NSE doesn’t list these yet. An issue often opens within weeks of filing.' : 'NSE doesn’t list these yet. Some may have listed already.'} />
                {check === 'failed' && board ? <ErrorState title="The prospectus check didn’t load" onRetry={retryPipeline}>Dates and prices are still here.</ErrorState> : null}
              </>
            )}
          </Card>
          <div className="ip-one">
            {entry ? <IpoDetail key={entry.id} entry={entry} check={check} onRetryCheck={retryPipeline} today={today} heading={heading} />
              : id && settled ? (
                <Card><EmptyState h="h2" icon="search" title="We don’t have that IPO" actions={<ButtonLink href={PATHS.ipo} size="sm">See all IPOs</ButtonLink>}>{board && pipeline ? 'It may have listed and left this page. Its company page has the rest.' : 'Part of the list didn’t load, so it may be back shortly.'}</EmptyState></Card>
              ) : loading || id ? <Card><SkeletonRows rows={5} what="this IPO" /></Card> : null}
          </div>
        </div>
        <PastIpos record={record} retry={retryRecord} />
        <Recent listings={listings} pipeline={pipeline ?? null} on={on} retry={retryListings} />
        <HowItWorks pipeline={pipeline ?? null} />
      </div>
    </div>
  );
}

function Group({ title, sub, list, today, check, current }: { title: string; sub?: string; list: IpoEntry[]; today: string; check: CheckState; current?: string }) {
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  const rows = all ? list : list.slice(0, 10);
  return (
    <section className="ip-group">
      <h2>{title} ({list.length})</h2>
      {sub ? <p className="nx-note">{sub}</p> : null}
      <ul className="nx-list">
        {rows.map(e => {
          const price = e.ipo ? priceText(e.ipo) : null;
          return (
            <li key={e.id}>
              <Link id={`ipo-${e.id}`} href={ipoHref(e.id)} scroll={false} className="ip-row" aria-current={e.id === current ? 'true' : undefined}>
                <span className="ip-name"><span className="ip-two">{e.name}</span>{e.sme ? <Badge>SME</Badge> : null}</span>
                <span className="ip-when">{whenText(e, today)}{price ? `, ${price}` : ''}</span>
                {!e.issue && !e.sme && check === 'loading' ? <Skeleton w={150} h={18} /> : <FoundLine entry={e} failed={check === 'failed'} />}
              </Link>
            </li>
          );
        })}
      </ul>
      {list.length > 10 ? <Button variant="quiet" size="sm" onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : `Show all ${list.length}`}</Button> : null}
    </section>
  );
}

function FoundLine({ entry: e, failed }: { entry: IpoEntry; failed: boolean }) {
  const f = foundIn(e.issue);
  const text = failed && !e.issue && !e.sme ? 'Prospectus check not loaded' : f.text;
  return <span className="ip-check" data-state={f.state}><Icon name={f.state === 'flags' ? 'alert' : f.state === 'clear' ? 'check' : 'minus'} size={16} />{text}</span>;
}

/** What the check found for a listed company: from its own record, or the filing of the same name. */
function flagsOf(l: Listing, pipeline: IpoPipeline | null) {
  if (l.prospectus) return { url: l.prospectus.url, flags: l.prospectus.flags };
  const i = l.board === 'sme' ? null : issueFor(l.name, pipeline?.issues ?? []);
  return i?.pages ? { url: i.url, flags: i.flags } : null;
}

const STEP = 10;

function Recent({ listings, pipeline, on, retry }: { listings: Listing[] | null | undefined; pipeline: IpoPipeline | null; on: Board; retry: () => void }) {
  const late = useLate();
  const [count, setCount] = useState(STEP);
  // Those with a price first, as the rest can't say how they did; then the newest.
  const all = (listings ?? []).filter(l => on === 'all' || l.board === on)
    .sort((a, b) => Number(latest(a) === null) - Number(latest(b) === null) || b.listed.localeCompare(a.listed));
  const { known, below } = underWater(all);
  return (
    <Card className="ip-recent">
      <SectionHeader title="How recent ones did" sub={known ? `${below} of the ${known} listed since ${shortDay(all.reduce((a, l) => (l.listed < a ? l.listed : a), all[0].listed))} ${dated(late, 'are below their issue price now', d => `were below their issue price on ${d}`, 'are below their issue price')}.` : `From the issue price to ${dated(late, 'the latest close', d => `the close of ${d}`, 'a later close')}.`} />
      {listings === undefined ? <SkeletonRows rows={6} what="recent listings" />
        : listings === null ? <ErrorState title="We couldn’t load recent listings" onRetry={retry}>Check your connection and try again.</ErrorState>
        : !all.length ? <EmptyState icon="clock" title="No recent listings on this board" />
        : (
          <>
            <Table caption="Companies that listed recently" flush rows={all.slice(0, count)} rowKey={l => l.symbol + l.listed}
              columns={[
                { key: 'name', label: 'Company', cell: l => {
                  const text = <><strong className="ip-two">{l.name}</strong><small>{l.symbol}, {l.board === 'sme' ? 'SME' : 'main board'}</small></>;
                  return l.price === null ? text : <Link href={companyHref(l.symbol)}>{text}</Link>;
                } },
                { key: 'listed', label: 'Listed', num: true, cell: l => shortDay(l.listed) },
                { key: 'issue', label: 'Issue price', num: true, cell: l => l.issue_price === null ? 'Not known' : <Price value={l.issue_price} /> },
                { key: 'day', label: 'First day', num: true, cell: l => typeof l.day_one_pct === 'number' ? <Change pct={l.day_one_pct} digits={1} /> : '–' },
                { key: 'now', label: dated(late, 'Now', d => d, 'Price'), num: true, cell: l => { const now = latest(l); return now ? <Price value={now.price} /> : <span className="ip-none">{late ? 'No price for that day' : 'Price not tracked'}</span>; } },
                { key: 'change', label: 'Since the issue', num: true, cell: l => { const pct = latest(l)?.pct ?? null; return pct === null ? '–' : <Change pct={pct} digits={1} />; } },
                { key: 'flags', label: 'Prospectus check', cell: l => {
                  const c = flagsOf(l, pipeline);
                  if (!c) return <span className="ip-none">Not checked</span>;
                  const { serious, ownersSold } = toRead(c.flags);
                  const n = serious.length;
                  return (
                    <span className="ip-flagcell nx-alone">
                      <a href={c.url} target="_blank" rel="noopener noreferrer" className="nx-text-link">{n ? `${n} to read closely` : 'Nothing serious found'}<span className="nx-sr"> in the prospectus of {l.name} (opens SEBI’s site)</span></a>
                      {n ? <small>{serious.slice(0, 2).map(f => f.title).join('; ')}{n > 2 ? `; and ${n - 2} more` : ''}</small> : null}
                      {ownersSold ? <small>Owners sold some of the shares</small> : null}
                    </span>
                  );
                } },
              ]} />
            {count < all.length ? <Button variant="quiet" size="sm" onClick={() => setCount(c => c + STEP)}>Show more</Button> : null}
          </>
        )}
    </Card>
  );
}

/** For someone who has never applied: what it is, what it takes, and where to begin. In the open, above the list. */
function First() {
  return (
    <Card className="ip-first">
      <h2>New to IPOs?</h2>
      <div className="nx-stack nx-prose">
        <p>In an IPO a company, or its owners, sells shares to the public for the first time. Afterwards the shares trade on the exchange, where anyone can buy them.</p>
        <p>You apply for at least one lot, which costs ₹10,000 to ₹15,000 on the main board. If too many people apply, a draw decides who gets any. Nobody can promise that the price will rise on the first day.</p>
        <p>Before you apply, open the prospectus and read three parts: “Objects of the Offer” for who gets the money, “Restated Financial Information” for the profit of each year, and “Risk Factors”.</p>
      </div>
    </Card>
  );
}

function HowItWorks({ pipeline }: { pipeline: IpoPipeline | null }) {
  return (
    <div className="ip-how">
      <Disclosure summary={<h2 className="ip-sum">How this works</h2>}>
        <div className="nx-stack nx-prose">
          <p><strong>The prospectus check.</strong> Each main board prospectus filed with SEBI{pipeline ? ` in the last ${pipeline.window_days} days` : ''} is read by a program that looks for a fixed list of warning signs. It can miss things, and a warning sign isn’t a verdict.</p>
          <p><strong>Matching.</strong> Dates and bids come from NSE, prospectuses from SEBI. They are joined only when the company’s name is the same in both. Otherwise the row says “Prospectus not checked”.</p>
          <p><strong>SME board.</strong> Smaller companies with lighter rules. You need over ₹2 lakh to apply today. SEBI agreed in December 2026 to lower that to ₹1 lakh, but the change isn’t in force yet. Prices can swing hard after listing.</p>
        </div>
      </Disclosure>
    </div>
  );
}
