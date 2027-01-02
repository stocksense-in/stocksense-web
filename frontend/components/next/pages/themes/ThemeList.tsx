'use client';
import { Link } from '../../ui/Link';
import { useEffect, useState } from 'react';
import { api, type Themes } from '@/lib/api';
import { pageHref } from '@/lib/nav';
import { countWords, filedOn, themeHref } from '@/lib/themes';
import { PageHeader } from '../../shell/Shell';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { EmptyState, ErrorState, SkeletonRows } from '../../ui/State';
import { InfoTip } from '../../ui/Tooltip';
import { useSlow } from '../screener/data';

/** Every theme in one list, in the order they are written: no ranking. */
export function ThemeList() {
  const [data, setData] = useState<Themes | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const slow = useSlow(data === undefined);
  useEffect(() => {
    const ctl = new AbortController();
    api.themes(ctl.signal).then(r => { if (!ctl.signal.aborted) setData(r); });
    return () => ctl.abort();
  }, [attempt]);
  const market = data?.market_pe.median ?? null;

  return (
    <>
      <PageHeader title="Themes" sub="Corners of the market most beginners never look into, explained, with the companies that really work in them." />
      <div className="nx-stack th">
        <Card tone="alert" aria-labelledby="th-care">
          <h2 id="th-care" className="th-h">A good story isn’t the same as a good price</h2>
          <p className="th-text">By the time a theme is in the news, its share prices often already carry the hope. People who buy then can lose money even when the story comes true. Use this as a place to start reading, not as a list to buy from.</p>
        </Card>

        <Card aria-labelledby="th-all">
          <SectionHeader id="th-all" title="Pick one to read about" sub="Every company is there because of something it filed itself, which you can open. In no order of merit." />
          {data === undefined ? <><SkeletonRows rows={8} what="themes" />{slow ? <p className="nx-note" role="status">Still loading…</p> : null}</>
            : data === null ? <ErrorState title="We couldn’t load the themes" onRetry={() => { setData(undefined); setAttempt(a => a + 1); }}>Your saved data is safe. Check your connection and try again.</ErrorState>
            : !data.themes.length ? <EmptyState icon="funnel" title="No themes today" actions={<ButtonLink size="sm" href={pageHref('screener')}>Find stocks by numbers</ButtonLink>}>The list is made from company filings every week and isn’t here yet.</EmptyState>
            : (
              <>
                <div className="th-heads" aria-hidden="true"><span>Theme</span><span>Companies</span><span>Typical P/E</span></div>
                <ul className="nx-list">
                  {data.themes.map(t => (
                    <li key={t.id} className="th-item">
                      <div><Link href={themeHref(t.id)} className="sc-name th-name">{t.name}</Link><p className="nx-item-sub">{t.line}</p></div>
                      <p className="th-count">{countWords(t.companies, t.smaller)}<small>{t.stated === 1 ? '1 says how much of its sales it is' : `${t.stated || 'None'} say how much of their sales it is`}</small></p>
                      <p className="th-pe"><small>Typical P/E </small>{t.pe.median === null ? <span className="nx-note">Too few to say</span> : <strong className="nx-num">{t.pe.median.toFixed(0)}×</strong>}</p>
                    </li>
                  ))}
                </ul>
                {market !== null ? (
                  <p className="nx-note th-foot">For comparison, the middle company in the whole market has a P/E of <strong className="nx-num">{market.toFixed(0)}×</strong>
                    <InfoTip term="Typical P/E">P/E is what buyers pay for each rupee of a year’s profit. We line up the companies that have one and take the middle. A higher figure means buyers expect more growth, and have more to lose if it doesn’t come.</InfoTip></p>
                ) : null}
              </>
            )}
        </Card>

        <p className="nx-note nx-alone">Looking for something else, such as pumps, tea or wagons? <Link href={pageHref('work')} className="nx-text-link">Find companies by what they do</Link>.</p>

        {data?.themes.length && data.left_out.length ? (
          <Card aria-labelledby="th-left">
            <SectionHeader id="th-left" title="Heard about something that isn’t here?" sub="We looked for these too, and their companies’ filings don’t show enough. A popular name with little behind it is a reason to be careful." />
            <dl className="th-wrong">{data.left_out.map(x => <div key={x.name}><dt>{x.name}</dt><dd>{x.why}</dd></div>)}</dl>
          </Card>
        ) : null}

        {data?.themes.length ? (
          <Card>
            <Disclosure summary="How a company gets in, and what we can miss">
              <div className="nx-stack pf-how">
                <div><h3>Its own filing, not our opinion</h3><p>We read what companies told NSE{data.since ? ` since ${filedOn(data.since)}` : ''}, how they split their sales in their results, the product tables in annual reports and the latest earnings calls. A company is listed when a filing shows work won or done in the theme, or states how much of its sales come from it. A plan or a mention isn’t enough.</p></div>
                <div><h3>What this misses</h3><p>Many small companies file “we received an order” without saying for what, so they aren’t here even if they belong. The rules get about one company in twenty-five wrong: open the filing before you rely on it.</p></div>
              </div>
            </Disclosure>
          </Card>
        ) : null}
      </div>
    </>
  );
}
