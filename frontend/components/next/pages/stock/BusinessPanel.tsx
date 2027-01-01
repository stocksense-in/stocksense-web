import { useEffect, type ReactNode } from 'react';
import type { Business, FiledSource } from '@/lib/api';
import { NSE_REPORTS, covers, exportsWords, filedDay, gaps, internalNote, listed, mainPart, shareShown } from '@/lib/business';
import { BUSINESS } from '@/lib/company';
import { BarList } from '../../ui/BarList';
import { Card, SectionHeader } from '../../ui/Card';
import { InfoTip } from '../../ui/Tooltip';

const Out = ({ href, link, children }: { href: string; link?: string; children: ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer" className={link}>{children}<span className="nx-sr"> (opens in a new tab)</span></a>;

/** Which filing, when, and the way to it. A page number opens the PDF there. */
function Source({ from }: { from: FiledSource }) {
  const page = /, page (\d+)$/.exec(from.source)?.[1];
  const pdf = !!from.link && /\.pdf$/i.test(from.link);
  return <>{from.link ? <Out href={page && pdf ? `${from.link}#page=${page}` : from.link}>{from.source}</Out> : from.source}{from.date ? `, filed ${filedDay(from.date)}` : ''}</>;
}

/** The one sentence that answers "what does this company do?", under its name. */
export function BusinessLead({ about }: { about: NonNullable<Business['about']> }) {
  return (
    <figure className="sp-lead" aria-label="What it does">
      <blockquote>“{about.quote}”</blockquote>
      <figcaption className="nx-note">In its own words. <Source from={about} /></figcaption>
    </figure>
  );
}

/** "Find by work" links here, and this card comes after the page has opened. */
const useArrive = () => useEffect(() => { if (window.location.hash === BUSINESS) document.getElementById(BUSINESS.slice(1))?.scrollIntoView(); }, []);

/** Where the money comes from, who buys and what could hurt it. `b` is null when the filings gave nothing reliable. */
export function BusinessCard({ b }: { b: Business | null }) {
  useArrive();
  const missing = gaps(b);
  const report = b?.report ? <Out href={b.report.link} link="nx-text-link">annual report for {b.report.years}</Out> : <Out href={NSE_REPORTS} link="nx-text-link">annual report on NSE’s site</Out>;
  if (!b || missing.length === 4) {
    return (
      <Card aria-labelledby="business-title">
        <SectionHeader id="business-title" title="How it earns its money" />
        <p>We found nothing reliable about this in the filings we read, so we don’t guess. Its {report} says what it does, usually in the first pages.</p>
        <p className="nx-note">Before you buy a share, try to say in one sentence what the company sells, and to whom.</p>
      </Card>
    );
  }
  const { sales, only, listed: lines, exports: abroad, customers, risks } = b;
  return (
    <Card aria-labelledby="business-title">
      <SectionHeader id="business-title" title="How it earns its money" sub="From its own filings: their words and figures, not ours. Each has its date and a link." />
      <div className="nx-cols sp-business">
        <div>
          <h3>{sales?.by === 'customer' ? 'Who its sales come from, by kind of customer' : `Where its sales come from${sales?.by === 'region' ? ', by region' : ''}`}</h3>
          {sales ? (
            <>
              <p>{mainPart(sales)}</p>
              <BarList max={100} items={sales.parts.map(p => ({ label: p.name, value: p.share, shown: shareShown(p.share) }))} />
              <p className="nx-note">{covers(sales)} {internalNote(sales)} <Source from={sales} /></p>
            </>
          ) : only ? (
            <>
              <p>It reports everything it sells as one business, “{only.name}”, so there is no split to show.</p>
              <p className="nx-note"><Source from={only} /></p>
            </>
          ) : <p>We found no split of its sales that adds up.</p>}
          {lines ? (
            <>
              <h3>What its annual report says it sells<InfoTip term="Products and services">Lines from the table of products and services every large company files. They are for the company alone, without those it controls, so they needn’t match the split above. A line we couldn’t read cleanly is left out, so they needn’t add up.</InfoTip></h3>
              <ul className="sp-lines">{lines.parts.map(p => <li key={p.name}><span>{p.name}</span><strong className="nx-num">{shareShown(p.share)}</strong></li>)}</ul>
              <p className="nx-note"><Source from={lines} /></p>
            </>
          ) : null}
          {abroad ? (
            <>
              <h3>Sold outside India<InfoTip term="Exports">The share its annual report gives for the Indian company. Sales made by companies it owns abroad may not be in it.</InfoTip></h3>
              <p>{exportsWords(abroad.share, !!sales?.group)}</p>
              <p className="nx-note"><Source from={abroad} /></p>
            </>
          ) : null}
        </div>
        {customers || risks.length ? (
          <div>
            {customers ? (
              <>
                <h3>Who buys</h3>
                <figure className="sp-quote"><blockquote>“{customers.quote}”</blockquote><figcaption><Source from={customers} /></figcaption></figure>
              </>
            ) : null}
            {risks.length ? (
              <>
                <h3>What it says could hurt it</h3>
                {risks.map(r => <figure key={r.topic} className="sp-quote"><p className="sp-topic">{r.topic}</p><blockquote>“{r.quote}”</blockquote><figcaption><Source from={r} /></figcaption></figure>)}
                <p className="nx-note">{risks.length === 1 ? 'One' : 'Two'} of the risks it names, picked by rules. It lists more.</p>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
      {missing.length ? <p className="nx-note sp-business-end">We found no reliable answer in its filings on {listed(missing)}. Try its {report}.</p> : null}
    </Card>
  );
}
