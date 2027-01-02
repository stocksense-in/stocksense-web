'use client';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/dates';
import {
  alikeSaid, apart, EASE, easeOf, type EtfDetail, FOREIGN_HOURS, followed, followWords, fundsAlike, fundSearch, gapLevel, gapSaid, gapWords, notAlike, pastSaid, sellSaid, shelfLabel, shelfOf, signed, size, strayed,
} from '@/lib/etf';
import { rupees } from '@/lib/inr';
import { etfHref, practiceHref } from '@/lib/links';
import { pageHref } from '@/lib/nav';
import { useKnown } from '../../known';
import { PageHeader } from '../../shell/Shell';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { LineChart } from '../../ui/LineChart';
import { Link } from '../../ui/Link';
import { Price } from '../../ui/Price';
import { Facts, Stat, StatGrid } from '../../ui/Stat';
import { EmptyState, ErrorState, SkeletonRows } from '../../ui/State';
import { InfoTip } from '../../ui/Tooltip';
import { EtfTable } from './EtfTable';
import { Gap } from './shared';

const day = (v: string | number, place: 'axis' | 'tip') => (place === 'tip' ? fmtDate(String(v)) : new Date(`${v}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }));
const inUnits = (v: number) => `₹${v.toLocaleString('en-IN', { maximumFractionDigits: v >= 1000 ? 0 : 2 })}`;

export function EtfView({ symbol }: { symbol: string }) {
  const known = useKnown();
  const [data, setData] = useState<EtfDetail | 'missing' | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const retry = () => { setData(undefined); setAttempt(a => a + 1); };
  useEffect(() => {
    const ctl = new AbortController();
    api.etf(symbol, ctl.signal).then(async r => {
      // The same answer means "no such ETF" and "couldn't ask", so check whether the list loads.
      const list = r || ctl.signal.aborted ? null : await api.etfs(ctl.signal);
      if (!ctl.signal.aborted) setData(r ?? (list?.etfs.length && !list.etfs.some(e => e.symbol === symbol) ? 'missing' : null));
    });
    return () => ctl.abort();
  }, [symbol, attempt]);

  if (!data || data === 'missing') {
    return (
      <>
        <PageHeader title={data === 'missing' ? 'No such ETF' : known?.name ?? symbol} sub={data === 'missing' ? undefined : known?.sub} crumbs={[{ label: 'ETFs', href: etfHref() }]} />
        <Card>
          {data === undefined ? <SkeletonRows rows={8} what="this ETF" />
            : data === null ? <ErrorState title="We couldn’t load this ETF" onRetry={retry}>Your saved data is safe. Check your connection and try again.</ErrorState>
            : <EmptyState h="h2" icon="search" title="We don’t have that ETF" actions={<ButtonLink size="sm" href={etfHref()}>See all ETFs</ButtonLink>}>It may have closed, or trade only on BSE. We list the ones on NSE.</EmptyState>}
        </Card>
      </>
    );
  }
  return (
    <>
      <PageHeader title={data.name} sub={`${data.symbol}, ${shelfLabel(data).toLowerCase()}. ${followWords(data)}`} crumbs={[{ label: 'ETFs', href: etfHref() }, { label: data.symbol }]} action={data.price == null ? undefined : <ButtonLink href={practiceHref(data.symbol, null)}>Try it with practice money</ButtonLink>} />
      <div className="nx-stack ef">
        <GapCard e={data} />
        <div className="ef-two"><SellCard e={data} /><FundCard e={data} /></div>
        <PastCard e={data} />
        <AlikeCard e={data} />
        <OrderCard e={data} />
        <AboutCard e={data} />
      </div>
    </>
  );
}

function GapCard({ e }: { e: EtfDetail }) {
  const said = gapSaid(e), g = e.gap, level = g ? gapLevel(g.pct) : 'near';
  const x = useMemo(() => e.gaps.map(p => p[0]), [e.gaps]), series = useMemo(() => [{ label: 'Price against value', values: e.gaps.map(p => p[1]) }], [e.gaps]);
  return (
    <Card tone={level === 'warn' && g!.pct > 0 ? 'alert' : 'default'} aria-labelledby="ef-gap">
      <SectionHeader id="ef-gap" title={said?.title ?? 'We can’t compare its price with what it holds'}
        tip={<InfoTip term="Value, or NAV">What one unit of the ETF holds is worth, worked out by the fund house each evening. The market price is what buyers and sellers agreed on that day.</InfoTip>} />
      {g && said ? (
        <>
          <StatGrid>
            <Stat label={`Closing price, ${fmtDate(g.date)}`} value={<Price value={g.price} />} />
            <Stat label="What a unit holds, same day" value={<Price value={g.nav} />} />
            <Stat label="Price against value" value={<Gap pct={g.pct} />} />
          </StatGrid>
          <div className="ef-prose">{said.text.map(t => <p key={t}>{t}</p>)}</div>
          <h3 className="ef-sub">How far it has strayed in a year</h3>
          <p className="ef-text">{strayed(g)}{e.kind === 'foreign' ? ` ${FOREIGN_HOURS}` : ''}</p>
          {e.gaps.length >= 10 ? <LineChart x={x} series={series} format={v => gapWords(v)} formatAxis={v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}%`} formatX={day} height={200} reference={{ value: 0, label: 'Same as its value' }}
            summary={`The gap between price and value on ${e.gaps.length} days, from ${size(g.year.low)} ${g.year.low < 0 ? 'below' : 'above'} at the lowest to ${size(g.year.high)} ${g.year.high < 0 ? 'below' : 'above'} at the highest. The newest is ${gapWords(g.pct)}.`} /> : null}
        </>
      ) : <p className="ef-text">AMFI’s newest value for it isn’t of a day on which we have its price, so the two can’t be compared fairly. It last closed at <Price value={e.price} /> on {fmtDate(e.price_date)}. While the market is open, the exchange shows an estimate of the value beside the price, called iNAV.</p>}
    </Card>
  );
}

function SellCard({ e }: { e: EtfDetail }) {
  const said = sellSaid(e.traded), t = e.traded;
  return (
    <Card aria-labelledby="ef-sell">
      <SectionHeader id="ef-sell" title={said.title} sub={EASE[easeOf(t.typical, t.quiet)]} />
      <StatGrid>
        <Stat label="Traded on a typical day" value={rupees(t.typical)} />
        <Stat label="Days with little trade" value={`${t.quiet} of ${t.sessions}`} note="Under ₹1 lakh in the day" />
      </StatGrid>
      <div className="ef-prose">{said.text.map(x => <p key={x}>{x}</p>)}</div>
    </Card>
  );
}

function FundCard({ e }: { e: EtfDetail }) {
  const alike = fundsAlike(e.follows), search = fundSearch(e), metal = e.kind === 'gold' || e.kind === 'silver';
  return (
    <Card aria-labelledby="ef-fund">
      <SectionHeader id="ef-fund" title={metal ? 'When an ordinary fund is simpler' : 'When an index fund is simpler'} />
      <ul className="ef-list">
        <li><strong>You have no demat account.</strong> A fund is bought from the fund house.</li>
        <li><strong>You want to put in something every month.</strong> A SIP runs by itself and takes any amount.</li>
        <li><strong>You don’t want to watch a price.</strong> You pay that day’s value, with no gap and no buyer to find.</li>
      </ul>
      <p className="ef-text">An ETF suits somebody who has a demat account already and wants to choose the moment and the price.</p>
      {alike ? <ButtonLink size="sm" href={`/funds?${alike.query}`}>{alike.label} on our list</ButtonLink> : search ? <p className="nx-note">We haven’t marked which funds follow this index. <Link className="nx-text-link" href={`/funds?q=${encodeURIComponent(search)}`}>Look for “{search}” among the funds</Link>; there may be none.</p> : null}
    </Card>
  );
}

function PastCard({ e }: { e: EtfDetail }) {
  const r = e.returns, off = apart(e);
  const x = useMemo(() => e.navs.map(p => p[0]), [e.navs]), series = useMemo(() => [{ label: 'Value of one unit', values: e.navs.map(p => p[1]) }], [e.navs]);
  return (
    <Card aria-labelledby="ef-past">
      <SectionHeader id="ef-past" title="What it has done" sub={r ? `The value of what it holds, to ${fmtDate(e.nav_date)}. The past doesn’t say what comes next.` : undefined} />
      {r ? (
        <>
          <StatGrid>
            <Stat label="One year" value={r.y1 == null ? 'Too new' : signed(r.y1)} note={r.y1 == null ? undefined : 'in total'} />
            <Stat label="Three years" value={r.y3 == null ? 'Too new' : signed(r.y3)} note={r.y3 == null ? undefined : 'a year'} />
            <Stat label="Five years" value={r.y5 == null ? 'Too new' : signed(r.y5)} note={r.y5 == null ? undefined : 'a year'} />
            <Stat label="Worst fall" value={e.fall ? signed(e.fall.pct, 0) : 'None yet'} note={e.fall ? `to ${fmtDate(e.fall.trough)}` : undefined} />
          </StatGrid>
          {off ? <p className="ef-off">{off}</p> : null}
        </>
      ) : null}
      <div className="ef-prose">{pastSaid(e).map(t => <p key={t}>{t}</p>)}</div>
      {r && e.navs.length >= 10 ? <LineChart x={x} series={series} format={inUnits} formatX={day} height={240}
        summary={`The value of one unit each week, from ${inUnits(e.navs[0][1])} on ${fmtDate(e.navs[0][0])} to ${inUnits(e.navs[e.navs.length - 1][1])} on ${fmtDate(e.navs[e.navs.length - 1][0])}.`} /> : null}
    </Card>
  );
}

function AlikeCard({ e }: { e: EtfDetail }) {
  const said = alikeSaid(e);
  const own = { symbol: e.symbol, name: e.name, amc: e.amc, kind: e.kind, group: e.group, follows: e.follows, pays_out: e.pays_out, price: e.price, price_date: e.price_date, gap: e.gap && { pct: e.gap.pct, date: e.gap.date, typical: e.gap.year.typical },
    traded: e.traded.typical, quiet: e.traded.quiet, sessions: e.traded.sessions, return_1y: e.returns?.y1 ?? null, return_3y: e.returns?.y3 ?? null, fall: e.fall?.pct ?? null };
  const rows = [own, ...e.same];
  if (!e.same.length) return null;
  return (
    <Card aria-labelledby="ef-alike" className="ef-alike">
      <SectionHeader id="ef-alike" title={`${rows.length} ETFs follow ${followed(e)}`} sub="This one first, then by how much is traded. In no order of merit." />
      {said ? <p className="ef-text">{said}</p> : <p className="ef-text">{notAlike(e)}</p>}
      {said && e.kind === 'shares' ? <p className="nx-note">They are compared with each other, not with the index, because the index level we hold leaves dividends out.</p> : null}
      <EtfTable rows={rows.slice(0, 9)} caption={`ETFs that follow ${followed(e)}`} current={e.symbol} plain />
      {rows.length > 9 ? <Disclosure summary={`The other ${rows.length - 9}`}><EtfTable rows={rows.slice(9)} caption={`More ETFs that follow ${followed(e)}`} plain /></Disclosure> : null}
    </Card>
  );
}

function OrderCard({ e }: { e: EtfDetail }) {
  return (
    <Card aria-labelledby="ef-order">
      <SectionHeader id="ef-order" title="Before you place an order" />
      <ol className="ef-list">
        <li><strong>Look for the iNAV.</strong> It is an estimate of the value during the day, and the exchange has to show it. {shelfOf(e) === 'foreign' ? 'For foreign shares it can rest on last night’s prices, so it may be behind.' : e.kind === 'shares' ? 'For Indian shares it may be at most 15 seconds old.' : 'For this kind of ETF it may be updated only a few times a day.'}</li>
        <li><strong>Compare it with the price.</strong> If the price is well above it, you would be paying extra for the same thing.</li>
        <li><strong>Use a limit order.</strong> It names the most you will pay. With a market order you take whatever price is offered.</li>
        <li><strong>Find its yearly cost.</strong> The fund house gives the expense ratio on its website. We don’t have it.</li>
      </ol>
      <p className="nx-note">Never placed an order? <Link className="nx-text-link" href={pageHref('order')}>Rehearse one on a broker’s screen</Link>.</p>
    </Card>
  );
}

function AboutCard({ e }: { e: EtfDetail }) {
  return (
    <Card>
      <SectionHeader title="Facts" />
      <Facts items={[
        { label: 'NSE symbol', value: e.was.length ? `${e.symbol} (before: ${e.was.join(', ')})` : e.symbol },
        { label: 'Follows', value: e.follows ?? 'Not clear from its name' },
        { label: 'Fund house', value: e.amc },
        ...(e.launched && e.launched > '1964' ? [{ label: 'Opened', value: fmtDate(e.launched) }] : []),
        ...(e.split ? [{ label: 'Units last split', value: fmtDate(e.split) }] : []),
        { label: 'Yearly cost', value: 'We don’t have it' },
        { label: 'ISIN', value: e.isin },
        { label: 'AMFI code', value: e.code },
      ]} />
      <Disclosure summary="How this works">
        <p>Prices are NSE’s closing prices, to {fmtDate(e.as_of)}. Values are AMFI’s NAVs, matched by ISIN. A price and a value are compared only when both are of the same day. Until December 2026 we hold one value a week, so the year’s figures rest on {e.gap?.year.days ?? 'few'} days.</p>
        <p>What it follows is read from its name. Returns are of the value and are adjusted for splits of its units, which we find from the prices themselves. Payouts aren’t in our data.</p>
        <p>“Typical” is the middle of the days counted. Days with under ₹1 lakh traded count as days with little trade.</p>
      </Disclosure>
      <p className="nx-note ef-after nx-alone"><Link className="nx-text-link" href={etfHref()}>All ETFs</Link></p>
    </Card>
  );
}
