// One IPO, opened: what its prospectus check found, then the facts, then who is bidding. That order is deliberate.
import Link from 'next/link';
import type { Ref } from 'react';
import { fmtNum, fmtRupees, type Ipo, type PipelineIssue } from '@/lib/api';
import { answers, chanceText, foundIn, shortDay, timesText, whenText, type Answer, type IpoEntry } from '@/lib/ipo';
import { PATHS } from '@/lib/nav';
import { Badge } from '../../ui/Badge';
import { BarList } from '../../ui/BarList';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { Facts } from '../../ui/Stat';
import { ErrorState, Loading, Skeleton } from '../../ui/State';
import { InfoTip } from '../../ui/Tooltip';
import { Apply } from './Apply';

/** Whether the prospectus results have arrived, separately from the list of IPOs. */
export type CheckState = 'loading' | 'failed' | 'ready';

export const priceText = (i: Ipo): string | null =>
  i.price_low === null ? null : i.price_low === i.price_high || i.price_high === null ? fmtRupees(i.price_low) : `${fmtRupees(i.price_low)}–${fmtRupees(i.price_high).slice(1)}`;

const GROUPS: [keyof Ipo['subscription'], string, string][] = [
  ['qib', 'Institutions', 'Mutual funds, insurers, banks and foreign funds'],
  ['nii', 'Larger investors', 'People and firms applying for more than ₹2 lakh'],
  ['retail', 'Small investors', 'People applying for up to ₹2 lakh'],
  ['employees', 'Employees', 'The company’s own staff'],
];

export function IpoDetail({ entry: e, check, onRetryCheck, today, heading }: {
  entry: IpoEntry; check: CheckState; onRetryCheck: () => void; today: string; heading: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="nx-stack ip-detail">
      <div>
        <Link href={PATHS.ipo} scroll={false} className="ip-back"><Icon name="chevron-right" size={18} />All IPOs</Link>
        <h2 ref={heading} tabIndex={-1}>{e.name}</h2>
        <p className="nx-note">{e.sme ? 'SME board' : 'Main board'}, {lower(whenText(e, today))}</p>
      </div>
      {e.sme ? <Card tone="alert" as="div" className="ip-sme"><Icon name="alert" /><p>Smaller company. You need over ₹2 lakh to apply, and shares can be hard to sell. The rules it follows are lighter too.</p></Card> : null}
      <Check entry={e} check={check} onRetry={onRetryCheck} />
      <Card>
        <SectionHeader level={3} title="The offer" />
        <Facts items={e.ipo ? [
          { label: 'Price', value: priceText(e.ipo) ? `${priceText(e.ipo)} a share` : 'Not announced' },
          { label: 'Opens and closes', value: e.ipo.opens && e.ipo.closes ? `${shortDay(e.ipo.opens)} to ${shortDay(e.ipo.closes)}` : 'Not announced' },
          { label: 'Size', value: e.ipo.size_crore === null ? 'Not stated' : `₹${fmtNum(e.ipo.size_crore, 0)} crore` },
        ] : [
          { label: 'Prospectus filed', value: shortDay(e.issue!.filed) },
          ...(e.issue!.opens && e.issue!.closes ? [{ label: 'Opens and closes', value: `${shortDay(e.issue!.opens)} to ${shortDay(e.issue!.closes)}` }] : []),
          ...(e.listing ? [{ label: 'Issue price', value: e.listing.issue_price === null ? 'Not known' : `${fmtRupees(e.listing.issue_price)} a share` }, { label: 'Listed', value: shortDay(e.listing.listed) }] : []),
        ]} />
        {e.stage === 'filed' ? <p className="nx-note ip-gap">Price and dates show here once NSE lists the issue. {e.issue?.price_band && e.issue.price_band_url ? <>Its price was announced on {shortDay(e.issue.price_band)}: <a className="nx-text-link" href={e.issue.price_band_url} target="_blank" rel="noopener noreferrer">see the notice<span className="nx-sr"> (opens SEBI’s site)</span></a>.</> : null}</p> : null}
      </Card>
      {e.ipo ? <Bids ipo={e.ipo} stage={e.stage} /> : null}
      {e.stage === 'listed' ? null : <Apply entry={e} />}
    </div>
  );
}

const lower = (s: string) => s[0].toLowerCase() + s.slice(1);

function Check({ entry: e, check, onRetry }: { entry: IpoEntry; check: CheckState; onRetry: () => void }) {
  const title = <SectionHeader level={3} title="What to find out from the prospectus" />;
  const yourself = <ButtonLink href={PATHS.rhp} variant="primary">Check it yourself</ButtonLink>;
  // SME prospectuses are never read, so there is nothing to wait for.
  if (!e.sme && !e.issue && check === 'loading') return <Card>{title}<Loading what="the prospectus check"><Skeleton w="60%" h={22} /><Skeleton /><Skeleton w="80%" /><Skeleton w={180} h={44} /></Loading></Card>;
  if (!e.sme && !e.issue && check === 'failed') return <Card>{title}<ErrorState title="The prospectus check didn’t load" onRetry={onRetry}>Dates, price and bids are still here.</ErrorState></Card>;
  const i = e.issue;
  if (!i || !i.pages) {
    return (
      <Card>
        {title}
        <p className="nx-prose">We haven’t read this prospectus yet.{e.sme ? ' We read main board ones only.' : ''} You can upload the PDF and have it checked.</p>
        <Questions list={answers(null, e.ipo?.seller)} />
        <div className="ip-gap nx-row nx-wrap">{yourself}{i ? <Prospectus url={i.url} /> : null}</div>
      </Card>
    );
  }
  const found = foundIn(i);
  const known = answers(i, e.ipo?.seller);
  const other = i.flags.filter(f => !known.some(k => k.flags.includes(f)));
  const checks = i.flags.length + i.clear + i.low + (i.unread_ids?.length ?? 0);
  return (
    <Card>
      {title}
      {found.state === 'flags' ? <p className="ip-found"><Icon name="alert" size={20} />{found.text}</p>
        : <p className="nx-prose">Nothing serious in {checks} checks of {i.pages.toLocaleString('en-IN')} pages{i.low ? `, and ${i.low} minor ${i.low === 1 ? 'point' : 'points'}` : ''}. That isn’t a clean bill of health: read the risk section.</p>}
      <Questions list={known} />
      {other.length ? <><h4 className="ip-other">Also found</h4>{other.map(f => <Flag key={f.id} f={f} />)}</> : null}
      <p className="nx-note ip-gap">A program read {i.pages.toLocaleString('en-IN')} pages. It can miss things, and what it finds isn’t a forecast.</p>
      <div className="ip-gap"><Prospectus url={i.url} main /></div>
    </Card>
  );
}

/** What to find out before applying: the answer where the check or NSE gives one, and always the chapter to read. */
function Questions({ list }: { list: Answer[] }) {
  return (
    <ul className="nx-list ip-asks">
      {list.map(({ question: q, seller, flags, minor, notes, unread, clear }) => (
        <li key={q.id}>
          <h4>{q.ask}</h4>
          {seller ? <p>{seller}</p> : null}
          {flags.map(f => <Flag key={f.id} f={f} />)}
          {[...notes, ...minor].map(m => <p key={m}>{m}</p>)}
          {clear && !notes.length ? <p>{q.none}</p> : null}
          {unread ? <p>{unread}</p> : null}
          <p className="nx-note">{q.gap ? `${q.gap} ` : ''}{q.why} Look under “{q.look}”.</p>
        </li>
      ))}
    </ul>
  );
}

function Flag({ f }: { f: PipelineIssue['flags'][number] }) {
  return (
    <div className="ip-flag">
      <h5><Icon name="alert" size={16} />{f.title}{f.severity === 'high' ? <Badge tone="alert">Serious</Badge> : null}</h5>
      <p>{f.summary}</p>
      {f.track_record ? <Disclosure summary="How past IPOs with this did">{f.track_record}</Disclosure> : null}
    </div>
  );
}

export function Prospectus({ url, main }: { url: string; main?: boolean }) {
  return <ButtonLink href={url} target="_blank" rel="noopener noreferrer" prefetch={false} variant={main ? 'primary' : 'secondary'} iconEnd="external">Read the prospectus<span className="nx-sr"> (opens SEBI’s site)</span></ButtonLink>;
}

function Chance({ times }: { times: number | null }) {
  const text = chanceText(times);
  return text ? <p className="nx-prose ip-gap"><strong>Your chance as a small investor.</strong> {text}</p> : null;
}

function Bids({ ipo, stage }: { ipo: Ipo; stage: IpoEntry['stage'] }) {
  const s = ipo.subscription;
  const tip = <InfoTip term="Bids">How many times over the shares have been asked for. High demand can lift the first day’s price. It says nothing about the business.</InfoTip>;
  const groups = GROUPS.flatMap(([k, label, note]) => typeof s[k] === 'number' ? [{ label, note, value: s[k] as number, shown: timesText(s[k] as number) }] : []);
  return (
    <Card>
      <SectionHeader level={3} title="Who is bidding" tip={tip} />
      {stage === 'coming' ? <p className="nx-prose">{ipo.opens ? `Bidding starts on ${shortDay(ipo.opens)}.` : 'The dates aren’t announced yet.'}</p>
        : !s.total ? <p className="nx-prose">No bids recorded yet.</p>
        : (
          <>
            <p className="nx-prose"><strong>{timesText(s.total)}</strong> the shares on offer{s.total < 1 ? ', so fewer than are being sold so far' : ''}. This says how popular it is, not how good the business is.</p>
            {ipo.board === 'sme' ? null : <Chance times={s.retail} />}
            {groups.length ? (
              <Disclosure summary="By type of investor">
                <BarList items={groups} max={Math.max(1, ...groups.map(g => g.value))} />
                <p className="nx-note ip-gap">Times the shares set aside for each group. Institutions often bid on the last day.</p>
              </Disclosure>
            ) : null}
            {s.updated_at && !/null/.test(s.updated_at) ? <p className="nx-note">{s.updated_at.replace(/^updated as on/i, 'As of')}</p> : null}
          </>
        )}
    </Card>
  );
}
