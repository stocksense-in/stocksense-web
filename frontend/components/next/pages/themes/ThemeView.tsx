'use client';
import { useEffect, useState } from 'react';
import { api, type ThemeDetail } from '@/lib/api';
import { todayIST } from '@/lib/calendar';
import { apart } from '@/lib/insolvency';
import { onDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { amountGiven, type Profile } from '@/lib/profileBook';
import { useProfile } from '@/lib/profileStore';
import { sizeOf } from '@/lib/screens';
import { byPart, countWords, filedOn, GROUP_WORDS, PART_WORDS, partCounts, priceWords, sizeGroups, themeHref } from '@/lib/themes';
import { companyHref } from '@/lib/company';
import { useKnown } from '../../known';
import { PageHeader } from '../../shell/Shell';
import { ButtonLink } from '../../ui/Button';
import { BarList } from '../../ui/BarList';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { EmptyState, ErrorState, SkeletonRows } from '../../ui/State';
import { Stat, StatGrid } from '../../ui/Stat';
import { Segmented } from '../../ui/Tabs';
import { InfoTip } from '../../ui/Tooltip';
import { Link } from '../../ui/Link';
import { LessonLink } from '../course/LessonLink';
import { useSlow } from '../screener/data';
import { Companies } from './Companies';
import { answerFor, type Asked, Money } from './Money';
import { SmallRisks } from './Risks';
import { SideBySide } from './SideBySide';

type View = 'filings' | 'side';
/** Their own answers when they gave them; otherwise five years and the middle answer, with no amount. */
const start = (p: Profile | null): Asked => ({ amount: p && amountGiven(p) ? p.capital : null, horizon: p?.horizon ?? '5y', risk: p?.risk ?? 'moderate' });

function About({ t }: { t: Pick<ThemeDetail, 'what' | 'why' | 'wrong'> }) {
  return (
    <>
      <Card aria-label="About this theme">
        <div className="nx-cols th-about">
          <div><h2 className="th-h">What it is</h2><p className="th-text">{t.what}</p></div>
          <div><h2 className="th-h">Why money goes there</h2><p className="th-text">{t.why}</p></div>
        </div>
      </Card>

      <Card tone="alert" aria-labelledby="th-wrong">
        <h2 id="th-wrong" className="th-h">What usually goes wrong here</h2>
        <dl className="th-wrong">{t.wrong.map(w => <div key={w.title}><dt>{w.title}</dt><dd>{w.text}</dd></div>)}</dl>
      </Card>
    </>
  );
}

/** One theme: what it is, what goes wrong in it, what it costs and how much of it these companies really are; then their own
 *  money, and the companies by their filings or side by side. */
export function ThemeView({ id }: { id: string }) {
  const [data, setData] = useState<ThemeDetail | 'missing' | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const retry = () => { setData(undefined); setAttempt(a => a + 1); };
  const known = useKnown();
  const slow = useSlow(data === undefined);
  const late = useLate();
  const { profile } = useProfile();
  const [typed, setTyped] = useState<Asked | null>(null);
  const [view, setView] = useState<View>('filings');
  useEffect(() => {
    const ctl = new AbortController();
    api.theme(id, ctl.signal).then(async r => {
      // The same answer means "no such theme" and "couldn't ask", so check whether the list loads.
      const list = r ? null : await api.themes(ctl.signal);
      if (!ctl.signal.aborted) setData(r ?? (list?.themes.length && !list.themes.some(t => t.id === id) ? 'missing' : null));
    });
    return () => ctl.abort();
  }, [id, attempt]);

  if (!data && known?.theme) {
    return (
      <>
        <PageHeader title={known.name} sub={known.sub} crumbs={[{ label: 'Themes', href: themeHref() }, { label: known.name }]} />
        <div className="nx-stack th">
          <About t={known.theme} />
          {data === null ? <Card><ErrorState title="Today’s figures for this theme didn’t load" onRetry={retry}>Check your connection and try again.</ErrorState></Card>
            : <Card><SkeletonRows rows={4} what="today’s figures" /></Card>}
          {known.theme.companies.length ? (
            <Card aria-labelledby="th-names">
              <SectionHeader id="th-names" title="Companies whose own filings show work in it" sub="In alphabetical order. Being here says nothing about whether a share is worth buying." />
              <ul className="nx-list">{known.theme.companies.map(c => <li key={c.symbol} className="nx-item"><Link href={companyHref(c.symbol)}>{c.name ?? c.symbol}</Link></li>)}</ul>
            </Card>
          ) : null}
        </div>
      </>
    );
  }
  if (data === undefined || data === null || data === 'missing') {
    return (
      <>
        <PageHeader title={data === 'missing' ? 'No such theme' : 'Theme'} crumbs={[{ label: 'Themes', href: themeHref() }]} />
        <Card>
          {data === undefined ? <><SkeletonRows rows={8} what="this theme" />{slow ? <p className="nx-note" role="status">Still loading…</p> : null}</>
            : data === null ? <ErrorState title="We couldn’t load this theme" onRetry={retry}>Your saved data is safe. Check your connection and try again.</ErrorState>
            : <EmptyState h="h2" icon="funnel" title="We don’t have that theme" actions={<ButtonLink size="sm" href={themeHref()}>See all themes</ButtonLink>}>It may have been renamed or left out because too few companies could be proved.</EmptyState>}
        </Card>
      </>
    );
  }

  const price = priceWords(data.pe, data.market_pe);
  const today = todayIST();
  const { usual, closed } = apart(data.members, m => m.stock.insolvency);
  const asked = typed ?? start(profile), answer = answerFor(asked, usual), perStock = answer?.each ?? null;
  const groups = sizeGroups(usual, sizeOf), small = groups.find(g => g.size === 'small')?.members ?? [];
  const parts = partCounts(data.members);
  return (
    <>
      <PageHeader title={data.name} sub={data.line} crumbs={[{ label: 'Themes', href: themeHref() }, { label: data.name }]} />
      <div className="nx-stack th">
        <About t={data} />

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
          ) : <p className="th-text">Fewer than five companies here have a P/E{onDay(late)}, so there is no typical one.</p>}
        </Card>

        {data.members.length ? (
          <Card aria-labelledby="th-part">
            <SectionHeader id="th-part" title="How much of these companies is really this theme?" sub="Being on the list means a filing shows some work in it. It can be the whole business or one order." />
            <BarList max={data.members.length} items={parts.rows.map(x => ({ label: PART_WORDS[x.part].label, value: x.count, shown: x.count }))} />
            <p className="th-text th-after">{parts.text}</p>
          </Card>
        ) : null}

        <Money asked={asked} onChange={setTyped} answer={answer} />

        <section aria-labelledby="th-companies" className="nx-stack pf-found">
          <div>
            <h2 id="th-companies">{countWords(data.members.length, data.smaller)}</h2>
            <p className="nx-note">{view === 'filings' ? 'By size. Within a size, companies with more of their business in this theme come first, as far as they say. ' : ''}The order isn’t a ranking: we haven’t checked whether any of them is worth its price.</p>
          </div>
          {data.members.length ? <div className="th-view"><Segmented<View> label="How to look at the companies" value={view} onChange={setView} options={[{ id: 'filings', label: 'Read their filings' }, { id: 'side', label: 'Side by side' }]} /></div> : null}
          <LessonLink id="small-companies" ask="Before you choose one:" />
        </section>

        {!data.members.length ? <Card><EmptyState icon="funnel" title={late ? 'No companies to show' : 'No companies to show today'} actions={<ButtonLink size="sm" href={themeHref()}>See all themes</ButtonLink>}>Their figures aren’t available right now.</EmptyState></Card> : null}
        {view === 'side' && usual.length ? (
          <>
            {small.length ? <SmallRisks small={small} odds={data.odds} /> : null}
            <SideBySide members={groups.flatMap(g => g.members)} closed={closed.length} yours={perStock ?? asked.amount} />
          </>
        ) : groups.map(g => (
          <Companies key={g.size} title={GROUP_WORDS[g.size].title} sub={late ? GROUP_WORDS[g.size].sub.replace(' today', '') : GROUP_WORDS[g.size].sub} members={byPart(g.members)} perStock={perStock} amount={asked.amount} today={today}>
            {g.size === 'small' ? <SmallRisks small={small} odds={data.odds} /> : null}
          </Companies>
        ))}

        {closed.length && view === 'filings' ? <Companies key="closed" title="In insolvency, or with an open case" sub="They work in this theme too, but shareholders of such companies often lose most or all of their money." members={closed} perStock={null} today={today} /> : null}

        <p className="nx-note">A filing shows that a company works in this theme. It says nothing about whether its shares are worth buying.</p>
        <Card>
          <Disclosure summary="How this works">
            <div className="nx-stack pf-how">
              <div><h3>What counts here</h3><p>{data.counts}</p></div>
              <div><h3>Where it comes from</h3><p>Filings with NSE{data.since ? ` since ${filedOn(data.since)}` : ''}, the split of sales filed with results, annual reports and earnings calls, read by fixed rules{data.generated_at ? `, last on ${filedOn(data.generated_at)}` : ''}. The words in quotes are the company’s own, with small gaps where NSE’s copy lost a character. Prices, scores and P/E are {late ? (onDay(late) ? `those of${onDay(late).replace(' on', '')}` : 'the ones shown here') : 'today’s'}.</p></div>
              <div><h3>An order beside a year of sales</h3><p>When a quoted filing gives one clear value for an order, we set it beside the company’s sales of its last four quarters. It isn’t the theme’s share of sales: an order can take years to deliver, and there may be others.</p></div>
              <div><h3>What it can miss</h3><p>Companies whose filings don’t say what an order was for. About one company in twenty-five is placed wrongly, so open the filing before you rely on it.</p></div>
            </div>
          </Disclosure>
        </Card>
      </div>
    </>
  );
}
