'use client';
import { useEffect, useState } from 'react';
import { api, type ThemeDetail } from '@/lib/api';
import { todayIST } from '@/lib/calendar';
import { apart } from '@/lib/insolvency';
import { SMALL_RISKS } from '@/lib/matches';
import { eachStock } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import { sizeOf } from '@/lib/screens';
import { countWords, filedOn, GROUP_WORDS, priceWords, sizeGroups, themeHref } from '@/lib/themes';
import { PageHeader } from '../../shell/Shell';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { EmptyState, ErrorState, SkeletonRows } from '../../ui/State';
import { Stat, StatGrid } from '../../ui/Stat';
import { InfoTip } from '../../ui/Tooltip';
import { LessonLink } from '../course/LessonLink';
import { useSlow } from '../screener/data';
import { Companies } from './Companies';

/** One theme: what it is, what goes wrong in it and what it costs today, then its companies, smallest first. */
export function ThemeView({ id }: { id: string }) {
  const [data, setData] = useState<ThemeDetail | 'missing' | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const slow = useSlow(data === undefined);
  const { profile } = useProfile();
  useEffect(() => {
    const ctl = new AbortController();
    api.theme(id, ctl.signal).then(async r => {
      // The same answer means "no such theme" and "couldn't ask", so check whether the list loads.
      const list = r ? null : await api.themes(ctl.signal);
      if (!ctl.signal.aborted) setData(r ?? (list?.themes.length && !list.themes.some(t => t.id === id) ? 'missing' : null));
    });
    return () => ctl.abort();
  }, [id, attempt]);

  if (data === undefined || data === null || data === 'missing') {
    return (
      <>
        <PageHeader title={data === 'missing' ? 'No such theme' : 'Theme'} crumbs={[{ label: 'Themes', href: themeHref() }]} />
        <Card>
          {data === undefined ? <><SkeletonRows rows={8} what="this theme" />{slow ? <p className="nx-note" role="status">Still loading…</p> : null}</>
            : data === null ? <ErrorState title="We couldn’t load this theme" onRetry={() => { setData(undefined); setAttempt(a => a + 1); }}>Your saved data is safe. Check your connection and try again.</ErrorState>
            : <EmptyState icon="funnel" title="We don’t have that theme" actions={<ButtonLink size="sm" href={themeHref()}>See all themes</ButtonLink>}>It may have been renamed or left out because too few companies could be proved.</EmptyState>}
        </Card>
      </>
    );
  }

  const price = priceWords(data.pe, data.market_pe);
  const perStock = eachStock(profile);
  const today = todayIST();
  const { usual, closed } = apart(data.members, m => m.stock.insolvency);
  return (
    <>
      <PageHeader title={data.name} sub={data.line} crumbs={[{ label: 'Themes', href: themeHref() }, { label: data.name }]} />
      <div className="nx-stack th">
        <Card aria-label="About this theme">
          <div className="nx-cols th-about">
            <div><h2 className="th-h">What it is</h2><p className="th-text">{data.what}</p></div>
            <div><h2 className="th-h">Why money goes there</h2><p className="th-text">{data.why}</p></div>
          </div>
        </Card>

        <Card tone="alert" aria-labelledby="th-wrong">
          <h2 id="th-wrong" className="th-h">What usually goes wrong here</h2>
          <dl className="th-wrong">{data.wrong.map(w => <div key={w.title}><dt>{w.title}</dt><dd>{w.text}</dd></div>)}</dl>
        </Card>

        <Card aria-labelledby="th-price">
          <SectionHeader id="th-price" title={price ? price.head : 'Too few profits to compare prices'}
            tip={<InfoTip term="P/E">What buyers pay for each rupee of a year’s profit. We use the middle company, so one extreme figure can’t move it.</InfoTip>} />
          {price ? (
            <>
              <StatGrid>
                <Stat label="Typical P/E in this theme" value={`${data.pe.median!.toFixed(0)}×`} />
                <Stat label="Typical P/E in the whole market" value={`${data.market_pe.median!.toFixed(0)}×`} />
              </StatGrid>
              <p className="th-text th-after">{price.text}</p>
            </>
          ) : <p className="th-text">Fewer than five companies here have a P/E today, so there is no typical one.</p>}
        </Card>

        <section aria-labelledby="th-companies" className="nx-stack pf-found">
          <div>
            <h2 id="th-companies">{countWords(data.members.length, data.smaller)}</h2>
            <p className="nx-note">Smallest first. That is only an order, not a ranking: we haven’t checked whether any of them is worth its price.</p>
          </div>
          <LessonLink id="small-companies" ask="Before you choose one:" />
        </section>

        {!data.members.length ? <Card><EmptyState icon="funnel" title="No companies to show today" actions={<ButtonLink size="sm" href={themeHref()}>See all themes</ButtonLink>}>Their figures aren’t available right now.</EmptyState></Card> : null}
        {sizeGroups(usual, sizeOf).map(g => (
          <Companies key={g.size} title={GROUP_WORDS[g.size].title} sub={GROUP_WORDS[g.size].sub} members={g.members} perStock={perStock} today={today}>
            {g.size === 'small' ? (
              <div className="pf-risks">
                <h3>Before you look at these</h3>
                <dl>{SMALL_RISKS.map(x => <div key={x.title}><dt>{x.title}</dt><dd>{x.text}</dd></div>)}</dl>
                <p>Being in a theme lowers none of these risks. Several companies from one theme can all fall together, so keep the whole theme to a small part of your money.</p>
              </div>
            ) : null}
          </Companies>
        ))}

        {closed.length ? <Companies key="closed" title="In insolvency, or with an open case" sub="They work in this theme too, but shareholders of such companies often lose most or all of their money." members={closed} perStock={null} today={today} /> : null}

        <p className="nx-note">A filing shows that a company works in this theme. It says nothing about whether its shares are worth buying.</p>
        <Card>
          <Disclosure summary="How this works">
            <div className="nx-stack pf-how">
              <div><h3>What counts here</h3><p>{data.counts}</p></div>
              <div><h3>Where it comes from</h3><p>Filings with NSE{data.since ? ` since ${filedOn(data.since)}` : ''}, annual reports and earnings calls, read by fixed rules{data.generated_at ? `, last on ${filedOn(data.generated_at)}` : ''}. The words in quotes are the company’s own, with small gaps where NSE’s copy lost a character. Prices, scores and P/E are today’s.</p></div>
              <div><h3>What it can miss</h3><p>Companies whose filings don’t say what an order was for. About one company in twenty-five is placed wrongly, so open the filing before you rely on it.</p></div>
            </div>
          </Disclosure>
        </Card>
      </div>
    </>
  );
}
