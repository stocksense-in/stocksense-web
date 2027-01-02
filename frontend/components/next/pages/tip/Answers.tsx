'use client';
// The answers: the message, the share, the target, and what is known at the end. Every word comes from lib/tipCheck.
import { Link } from '../../ui/Link';
import type { ReactNode } from 'react';
import { practiceHref } from '@/lib/links';
import { companyHref } from '@/lib/company';
import { lessonHref } from '@/lib/addresses';
import { pageHref } from '@/lib/nav';
import type { SmeShare } from '@/lib/api';
import { ALSO, BSE, day, inHundred, ON_BSE, onSme, PERIODS, placesFor, PLACES, PLACES_CHECKED, SME_WORDS, stops, TOPICS, wants, type Claim, type Ending, type Fact, type Period, type PlaceId, type Sign, type Target, type Tip } from '@/lib/tipCheck';
import { dated } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import type { Found, Quote, Reading } from '@/lib/tipMessage';
import { Badge } from '../../ui/Badge';
import { ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { Stat, StatGrid } from '../../ui/Stat';

const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="nx-text-link">{children}<span className="nx-sr"> (opens in a new tab)</span></a>
);

/** The message's own words. React shows them as text, so a link or code in them does nothing. */
const Quotes = ({ list }: { list?: Quote[] }) => (list?.length ? <div className="tp-quotes" translate="no">{list.map(q => <blockquote key={`${q.from}-${q.text}`}>{q.parts[0]}<mark>{q.parts[1]}</mark>{q.parts[2]}</blockquote>)}</div> : null);

const CHECKS: PlaceId[] = ['registered', 'check', 'apps'];
const REPORTS: PlaceId[] = ['cyber', 'chakshu', 'mi', 'scores'];
const Places = ({ list }: { list: PlaceId[] }) => <ul>{list.map(p => <li key={p}><Out href={PLACES[p].href}>{PLACES[p].label}</Out><span>{PLACES[p].what}</span></li>)}</ul>;

/** What the message shows by itself. The alert tone is kept for what can cost money whatever the share is. */
export function Message({ tip, list, read }: { tip: Tip; list: Sign[]; read: Reading | null }) {
  const also = read ? (Object.keys(ALSO) as Claim[]).filter(c => tip.claims.includes(c)) : [];
  if (!list.length && !read) return null;
  const loud = stops(tip), places = placesFor(list).filter(p => CHECKS.includes(p)), said = (id: string) => read?.found[id as Found];
  return (
    <Card tone={loud ? 'alert' : 'default'} aria-labelledby="tip-message">
      <SectionHeader id="tip-message" title={loud ? 'Stop at the message first' : list.length ? 'What the message tells you' : 'We didn’t spot a usual warning sign'}
        sub={loud ? 'This is true whatever the share turns out to be.' : list.length ? 'Before you look at the share at all.' : 'That doesn’t make it safe. A calm message can be wrong, or be the first of many.'} />
      {list.length ? <ul className="nx-list tp-signs">{list.map(s => <li key={s.id}><h3>{s.title}</h3><Quotes list={said(s.id)} /><p>{s.text}</p></li>)}</ul> : null}
      {also.length ? <><h3 className="tp-also">{list.length ? 'It also gives' : 'It gives'}</h3><ul className="nx-list tp-signs">{also.map(c => <li key={c}><h4>{ALSO[c]!.title}</h4><Quotes list={said(c)} /><p>{ALSO[c]!.text}</p></li>)}</ul></> : null}
      {read ? <p className="nx-note tp-gap">We miss many signs. Read it again yourself, and tick anything we missed under “Change what we read”.</p> : null}
      {places.length ? <div className="tp-places nx-alone"><h3>Where to check</h3><Places list={places} /></div> : null}
    </Card>
  );
}

/** Where to report, for a message that asks for something or promises what nobody may promise. */
export function Report({ list, always }: { list: Sign[]; always: boolean }) {
  const places = placesFor(list).filter(p => REPORTS.includes(p));
  if (!places.length && !always) return null;
  const urgent = places.includes('cyber');
  return (
    <Card aria-labelledby="tip-report">
      <SectionHeader id="tip-report" title="If you suspect a fraud" sub="We can’t tell you whether this is one. These are the official places to report it." />
      <div className="tp-places tp-report nx-alone">
        <p>{urgent ? <><strong>If money has gone, or you shared a password or an OTP, call 1930 now</strong> and tell your bank and your broker. The first hours matter most.</> : 'If money has gone, or you shared a password or an OTP, call 1930 at once and tell your bank and your broker.'} Keep the message, the numbers, the payment receipts and screenshots. You can also report and block the sender inside WhatsApp or Telegram.</p>
        {urgent ? <Places list={REPORTS} /> : <Disclosure summary="Where to report it"><Places list={REPORTS} /></Disclosure>}
        <p className="nx-note">Addresses opened by us on {day(PLACES_CHECKED)}. Type them in yourself if you are unsure of a link.</p>
      </div>
    </Card>
  );
}

/** A share we have nothing on. For one that is only on BSE, what to look at there: we never guess about it. */
export function NotOnNse({ symbol }: { symbol?: string }) {
  return (
    <Card tone="alert" aria-labelledby="tip-unlisted">
      <SectionHeader id="tip-unlisted" title={symbol ? `Nothing on NSE is listed as “${symbol}”` : 'If it isn’t here, we can’t check it'} />
      <div className="nx-prose tp-prose">
        <p>We know the shares on NSE’s main board and on its SME board. <strong>We have no data from BSE.</strong> If the share is only there, or on BSE’s own SME board, nothing on this page is about it, and we can’t say whether it is large or small, busy or quiet.</p>
        <h3>What to check on BSE’s own site</h3>
        <p>Type bseindia.com yourself, don’t open it from the message, and search for the company’s full name.</p>
        <ul className="tp-bse">{ON_BSE.map(b => <li key={b.look}><strong>{b.look}</strong> {b.why}</li>)}</ul>
        <p><Out href={BSE.list}>BSE’s list of securities</Out> · <Out href={BSE.filings}>What companies told BSE</Out></p>
        <p>If it is on neither exchange, there is no public price and no easy way to sell, and the person offering it may be the only one who says what it is worth. It can also be under a new name, or listed only days ago.</p>
        <p>If it isn’t a share at all, but a scheme, foreign exchange, crypto or a trading plan, nothing on this page applies to it except the warning signs in the message.</p>
      </div>
    </Card>
  );
}

/** What it means that a share is on NSE's SME board, before any figure. */
export function SmeCard({ share: s }: { share: SmeShare }) {
  return (
    <Card tone="brass" aria-labelledby="tip-sme">
      <SectionHeader id="tip-sme" title={onSme(s)} />
      <div className="nx-prose tp-prose">
        <p>{SME_WORDS.what}</p>
        <p className="nx-note">{SME_WORDS.next}</p>
        <p className="nx-note">We don’t cover these companies, so it has no page or score here. Below is what NSE’s price files and lists can answer.</p>
      </div>
    </Card>
  );
}

const MARK = { look: { tone: 'brass', icon: 'eye', label: 'Look closer' }, unknown: { tone: 'neutral', icon: 'minus', label: 'Not known' } } as const;

export function Facts({ name, symbol, list, asOf }: { name: string; /** Null when it has no page here. */ symbol: string | null; list: Fact[]; asOf: string | null }) {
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
      {symbol ? <p className="nx-note tp-more"><Link href={companyHref(symbol, 'checklist')} className="nx-text-link">All seven questions to ask before buying</Link>, with debt and the score.</p> : null}
    </Card>
  );
}

/** `kind`: a target price the tip gave, or a promise such as "double in a month" turned into one. */
export function TargetCard({ t, period, tooNew, kind = 'target', words, longer, undated }: { t: Target; period: Period; tooNew: boolean; kind?: 'target' | 'promise'; words?: string; longer?: boolean; /** The message gave no time. */ undated?: boolean }) {
  const time = PERIODS.find(p => p.id === period)!.words, o = t.odds, id = `tip-${kind}`, late = useLate();
  return (
    <Card aria-labelledby={id}>
      <SectionHeader id={id} title={kind === 'target' ? 'What the target asks for' : 'The promise beside what shares have done'} />
      {words ? <p className="tp-say">{words}</p> : null}
      <p className={words ? 'nx-prose tp-gap' : 'tp-say'}>{t.words}</p>
      {undated ? <p className="nx-note tp-gap">The message gives no time, so we took {time}. You can change that above.</p> : null}
      {longer ? <p className="nx-note tp-gap">The message gives it longer than three years, which is the longest we count. So this asks for more than the message does.</p> : null}
      {o ? (
        <>
          <p className="nx-prose tp-gap">This share {dated(late, `is among ${o.group} now`, d => `was among ${o.group} on ${d}`, `was among ${o.group}`)}. For every month since {day(o.since).replace(/^\d+ /, '')} we took the shares in that place at the time. How many of them rose {o.gain}% or more in {time}?</p>
          <StatGrid>
            <Stat label="Were that high at the end" value={inHundred(o.closed)} />
            <Stat label="Got there on some day" value={inHundred(o.touched)} note="and may have fallen back" />
            <Stat label="Ended lower than they started" value={inHundred(o.lower)} />
            <Stat label="Lost half or more" value={inHundred(o.halved)} />
          </StatGrid>
          <p className="nx-note tp-gap">From {o.cases.toLocaleString('en-IN')} cases, with companies that stopped trading counted at their last price. {t.rise > o.gain + 0.5 ? `${kind === 'target' ? 'Your target' : 'The promise'} is above ${o.gain}%, so it was reached less often than this. ` : ''}These are counts of the past, not chances for this share.</p>
        </>
      ) : t.rise > 0 ? <p className="nx-note tp-gap">{t.rise < 5 ? 'Shares move that much in ordinary weeks, up and down.' : tooNew ? 'It has traded for too short a time to say which shares it is like, so we don’t count how often such a rise happened.' : 'We have no count of how often shares like it rose that much.'}</p> : null}
    </Card>
  );
}

/** `loud`: the message itself is reason to stop, so what comes next is the lesson and not the share. */
export function TheEnd({ end, symbol, loud, uncovered, tip, nameless, ipo }: { end: Ending; symbol: string | null; loud: boolean; tip: Tip; /** No company is named in it. */ nameless: boolean; /** It speaks of a new issue. */ ipo: boolean; /** A share the rest of the site doesn't know, so What I own can't hold it. */ uncovered?: boolean }) {
  return (
    <Card tone="brass" aria-labelledby="tip-end">
      <SectionHeader id="tip-end" title="Where that leaves you" sub="Knowing what you don’t know is most of it. This page doesn’t say whether to buy." />
      <div className="tp-end">
        {end.known.length ? <section aria-labelledby="tip-known"><h3 id="tip-known">What you know now</h3><ul>{end.known.map(k => <li key={k.text}><Icon name={k.look ? 'eye' : 'check'} size={16} /><span>{k.look ? <span className="nx-sr">Look closer: </span> : null}{k.text}.</span></li>)}</ul></section> : null}
        <section aria-labelledby="tip-open"><h3 id="tip-open">Still unanswered</h3><ul>{end.open.map(k => <li key={k}><Icon name="minus" size={16} /><span>{k}.</span></li>)}</ul></section>
      </div>
      <h3>What you can do next</h3>
      <ul className="tp-next">
        {wants(tip) ? <li><strong>Stop here.</strong> Send no money, share no password or OTP, and install nothing it points to.</li> : <li><strong>Leave it.</strong> Doing nothing is a full answer, and another share will come along.</li>}
        {tip.asks.includes('login') ? <li><strong>Did they say they’re from your broker or bank?</strong> End the call or the chat. Then ring the number in that company’s own app or on its own website, and ask.</li> : null}
        {wants(tip) ? <li><strong>Already paid, or shared a code?</strong> Call 1930 now. It’s the government’s number for money lost online. What else to do is further down.</li> : null}
        {nameless && !wants(tip) ? <li><strong>Ask which company it means, and why.</strong> When you know its name, add it to the message above and we’ll show its figures.</li> : null}
        {ipo ? <li><strong>Is it about an IPO?</strong> “GMP” is a price some people say they’d pay before the shares list. Nobody checks it, and it promises nothing about the first day. <Link href={pageHref('ipo')} className="nx-text-link">See how past IPOs did on theirs</Link></li> : null}
        {symbol && !loud ? <li><strong>Read about the company.</strong> If you can’t say in two sentences how it earns money, you have a tip and not a reason.</li> : null}
        {nameless ? null : <li><strong>Already bought it?</strong> {uncovered ? 'Write down today what would make you sell, and at what price.' : <><Link href={pageHref('checkup')} className="nx-text-link">Add it to What I own</Link> and write down what would make you sell.</>}</li>}
      </ul>
      <div className="nx-row tp-actions">
        {symbol && !loud ? <><ButtonLink href={companyHref(symbol)} variant="primary">Open the company’s page</ButtonLink><ButtonLink href={practiceHref(symbol, null)}>Practise it</ButtonLink></>
          : <ButtonLink href={lessonHref('tips')} variant="primary">Lesson: is it research, or a tip?</ButtonLink>}
        {symbol && loud ? <ButtonLink href={companyHref(symbol)} variant="quiet">Open the company’s page</ButtonLink> : null}
      </div>
    </Card>
  );
}
