'use client';
// Find by work: type an everyday word and get the companies whose own filings say they do it, the most of their business first.
// The filings come whole (GET /stocks/work) and the searching is done here, so what someone types is never sent (lib/workStore.ts).
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { api } from '@/lib/api';
import { crore } from '@/lib/inr';
import { BUSINESS, companyHref } from '@/lib/company';
import { pageHref } from '@/lib/nav';
import { apartFrom, Found, GROUPS, Lists, muchWords, oneShare, sellWords, sizeWords, type Answer, type Asked, type Line, type Much, type Result } from '@/lib/work';
import { amountGiven } from '@/lib/profileBook';
import { useProfile } from '@/lib/profileStore';
import { MORE, STARTS } from '@/lib/workStarts';
import { askedFor, askFor, onAsk } from '@/lib/workStore';
import { PageHeader } from '../shell/Shell';
import { Button, ButtonLink } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { Input, RupeeInput } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { Link } from '../ui/Link';
import { EmptyState, ErrorState, SkeletonRows } from '../ui/State';
import { focusOn } from '../ui/KeepFocus';
import { useSettled } from '../ui/useSettled';
import { WatchTag } from './stock/ExtraWatch';
import { InsolvencyTag } from './stock/Insolvency';
import './extraWatch.css';
import './insolvency.css';
import './work.css';

interface Ready { found: Found; lists: Lists; labels: string[] }
/** Kept between visits to the page, so that Back is instant. */
let kept: Ready | null = null;

function useReady() {
  const [ready, setReady] = useState<Ready | null | undefined>(kept ?? undefined);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (kept) return;
    const ctl = new AbortController();
    Promise.all([api.work(ctl.signal), import('@/lib/workWords').catch(() => null)]).then(([work, words]) => {
      if (ctl.signal.aborted) return;
      if (work && words) kept = { found: new Found(work), lists: new Lists(words.WORDS, words.UNSURE), labels: words.WORDS.map(w => w.label) };
      setReady(kept);
    });
    return () => ctl.abort();
  }, [attempt]);
  return { ready, retry: useCallback(() => { setReady(undefined); setAttempt(a => a + 1); }, []) };
}

export function WorkPage() {
  const { ready, retry } = useReady();
  const text = useSyncExternalStore(onAsk, askedFor, () => '');
  const [typed, setTyped] = useState(text), [seen, setSeen] = useState(text);
  if (seen !== text) { setSeen(text); setTyped(text); }
  const answer = useMemo(() => {
    if (!ready || !text) return null;
    const asked = ready.lists.ask(text, ready.found.filed);
    return { asked, got: ready.found.search(asked) };
  }, [ready, text]);
  const { profile } = useProfile();
  const [money, setMoney] = useState<number | null | undefined>(undefined); // what they type here is kept by nothing
  const amount = money !== undefined ? money : profile && amountGiven(profile) ? profile.capital : null;
  const top = useRef<HTMLDivElement>(null);
  // The button pressed goes with the list it was in, so its answer's title takes over.
  const pick = (label: string) => { askFor(label); top.current?.scrollIntoView({ block: 'start' }); focusOn('wk-title'); };
  const does = answer ? doing(answer.got.results).length : 0;
  const said = useSettled(!answer ? '' : !answer.got.results.length ? 'No company found. What to try is below.' : does ? `${companies(does)} found for ${titleOf(answer.asked, answer.got)}.` : `${companies(answer.got.results.length)} found, none of which says it does this.`);

  return (
    <>
      <PageHeader title="Find by work" sub="Type what a company makes or does, and see whose own filings say so." />
      <div className="nx-stack wk" ref={top}>
        <Card aria-label="What are you looking for?">
          <form className="wk-form" role="search" onSubmit={e => { e.preventDefault(); askFor(typed); }}>
            <Input label="Companies that make or do…" icon="search" type="search" enterKeyHint="search" maxLength={120} spellCheck={false} placeholder="pumps, chai, railway wagons" value={typed}
              hint="Everyday words work, in English or Hindi. What you type stays in your browser." onChange={e => { setTyped(e.target.value); if (!e.target.value) askFor(''); }} />
            <Button type="submit" variant="primary">Find</Button>
          </form>
          {!text ? <Starts ready={ready} pick={pick} /> : null}
        </Card>

        <p role="status" className="nx-sr">{said}</p>
        {ready === undefined && text ? <Card><SkeletonRows rows={5} what="what companies do" /></Card>
          : ready === null ? <Card><ErrorState title="We couldn’t load what companies do" onRetry={retry}>Your saved data is safe. Check your connection and try again.</ErrorState></Card>
          : answer && ready ? <Results key={text} ready={ready} asked={answer.asked} got={answer.got} pick={pick} amount={amount} setAmount={setMoney} /> : null}

        {text ? <Card><Starts ready={ready} pick={pick} again /></Card> : null}
        <How ready={ready} />
      </div>
    </>
  );
}

/** How many companies do each, once the filings are here. */
function Starts({ ready, pick, again = false }: { ready: Ready | null | undefined; pick: (label: string) => void; again?: boolean }) {
  const counts = useMemo(() => ready && new Map(STARTS.map(s => [s.label, doing(ready.found.search(ready.lists.ask(s.label)).results).length])), [ready]);
  return (
    <div className={again ? undefined : 'wk-starts-in'}>
      <h2 className="wk-h">{again ? 'Or look at one of these' : 'Start with one of these'}</h2>
      <ul className="wk-starts">
        {STARTS.map(s => (
          <li key={s.label}><button type="button" onClick={() => pick(s.label)}>
            <span><strong>{s.label}</strong><small>{s.line}</small></span>
            <span className="wk-count">{counts ? companies(counts.get(s.label)!) : ''}</span>
          </button></li>
        ))}
      </ul>
      <Disclosure summary="More kinds of work">
        <div className="wk-more-kinds">{MORE.map(g => (
          <div key={g.title}><h3>{g.title}</h3><ul className="wk-chips">{g.labels.map(l => <li key={l}><button type="button" className="nx-chip" onClick={() => pick(l)}>{l}</button></li>)}</ul></div>
        ))}</div>
      </Disclosure>
    </div>
  );
}

const doing = (results: Result[]) => results.filter(r => r.much !== 'deal' && r.much !== 'kind');
const companies = (n: number) => `${n} ${n === 1 ? 'company' : 'companies'}`;
const titleOf = (asked: Asked, { relaxed }: Answer) => (relaxed ? relaxed.kept : asked.terms.map(t => t.label).join(' and ')) || `“${asked.text}”`;
const ORDER: Much[] = ['main', 'part', 'named', 'kind', 'small', 'deal'];

function Results({ ready, asked, got, pick, amount, setAmount }: { ready: Ready; asked: Asked; got: Answer; pick: (label: string) => void; amount: number | null; setAmount: (v: number | null) => void }) {
  const { results, relaxed, silent } = got;
  const does = doing(results).length, classed = results.filter(r => r.much === 'kind').length, deals = results.length - does - classed;
  const order: Much[] = asked.buyers ? ['deal', 'main', 'part', 'named', 'kind', 'small'] : ORDER;
  const near = [...new Set([...(asked.unsure?.choices ?? []), ...apartFrom(asked), ...(results.length ? [] : asked.terms.flatMap(t => t.near))])].filter(c => c !== titleOf(asked, got));
  return (
    <>
      <Card aria-labelledby="wk-title" className="wk-sum">
        <h2 id="wk-title" tabIndex={-1}>{titleOf(asked, got)}</h2>
        <div>
          {results.length ? (
            <p><strong>{does ? `${companies(does)} ${does === 1 ? 'says it does' : 'say they do'} this` : 'No company says it does this'}</strong>{classed ? `, ${classed}${does ? ' more' : ''} ${classed === 1 ? 'is' : 'are'} classed so by us` : ''}{deals ? `, and ${deals} ${deals === 1 ? 'names' : 'name'} it as a customer or in an order` : ''}. In each group the shares traded most come first. Those on NSE’s watch lists or in insolvency come last.</p>
          ) : asked.terms.length ? <p><strong>No filing we hold says this.</strong> That doesn’t mean no company does it: many file only a broad word such as “medical devices”, and some makers aren’t on NSE at all.</p>
            : asked.unsure ? null : <p><strong>We need the thing itself.</strong> Try one or two words for what is made or done, such as “pumps”.</p>}
          {asked.read.length ? <p>We read {asked.read.map(([a, b], i) => <span key={a}>{i ? ', ' : ''}“{a}” as “{b}”</span>)}.</p> : null}
          {relaxed ? <p>No company says all of that, so this is for <strong>{relaxed.kept}</strong>, without {relaxed.left}.</p> : null}
        </div>
        {asked.unsure ? <p>{asked.unsure.say}</p> : null}
        {asked.notes.map(n => <p key={n}>{n}</p>)}
        {near.length ? <ul className="wk-chips" aria-label={!results.length ? 'Look at these instead' : asked.terms.length > 1 ? 'Look at one of them alone' : 'Or did you mean'}>{near.map(c => <li key={c}><button type="button" className="nx-chip" onClick={() => pick(c)}>{c}</button></li>)}</ul> : null}
        {results.some(r => r.company.price != null) ? <Money results={results} amount={amount} setAmount={setAmount} /> : null}
        {!results.length && asked.terms.length && !near.length ? <EmptyState icon="search" title="Try a wider word" actions={<ButtonLink size="sm" href={pageHref('themes')}>Look through the themes</ButtonLink>}>“Snacks” finds more than “bhujia packets”, because filings use wide words.</EmptyState> : null}
      </Card>
      {order.map(much => { const rows = results.filter(r => r.much === much); return rows.length ? <Group key={much} much={much} rows={rows} amount={amount} folded={much === 'deal' && !asked.buyers && does > 0} /> : null; })}
      {silent.length ? (
        <Card aria-labelledby="wk-silent">
          <SectionHeader id="wk-silent" title="The word is in their name" sub="But what we hold of their filings doesn’t say they do it. A name can be old, or about something else." />
          <ul className="wk-silent">{silent.slice(0, 20).map(c => <li key={c.symbol}><Link href={companyHref(c.symbol)} className="nx-text-link">{c.name}</Link></li>)}</ul>
          {silent.length > 20 ? <p className="nx-note">And {silent.length - 20} more.</p> : null}
        </Card>
      ) : null}
      <p className="nx-note">{ready.found.empty.toLocaleString('en-IN')} of the {ready.found.work.companies.length.toLocaleString('en-IN')} companies we cover gave us no words of their own to search. A company that isn’t here may still do this.</p>
    </>
  );
}

/** Shares are bought whole, so a small sum can't buy every one of these. */
function Money({ results, amount, setAmount }: { results: Result[]; amount: number | null; setAmount: (v: number | null) => void }) {
  const priced = results.filter(r => r.company.price != null), within = amount ? priced.filter(r => r.company.price! <= amount).length : 0;
  return (
    <div className="wk-money">
      <RupeeInput label="Money you have to invest" value={amount} max={1e9} placeholder="5,000" hint="To set the price of one share beside it. We don’t save or send it." onChange={setAmount} />
      <p role="status">{amount ? `It covers one share of ${within === priced.length ? (priced.length === 1 ? 'this company' : `each of these ${priced.length}`) : `${within} of these ${priced.length}`}. That isn’t a reason to buy one: with all of it in one company, one bad year there can take most of it.` : ''}</p>
    </div>
  );
}

const FIRST = 8;
function Group({ much, rows, folded, amount }: { much: Much; rows: Result[]; folded: boolean; amount: number | null }) {
  const [all, setAll] = useState(false), [open, setOpen] = useState(!folded);
  const g = GROUPS[much], id = `wk-${much}`, shown = all ? rows : rows.slice(0, FIRST);
  return (
    <Card aria-labelledby={id}>
      <SectionHeader id={id} title={<span>{g.title} <span className="wk-n">{rows.length}<span className="nx-sr"> {rows.length === 1 ? 'company' : 'companies'}</span></span></span>} sub={g.sub} action={folded ? <Button size="sm" aria-expanded={open} aria-controls={`${id}-list`} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</Button> : undefined} />
      {open ? (
        <div id={`${id}-list`}>
          <ul className="nx-list wk-list">{shown.map(r => <Row key={r.company.symbol} r={r} amount={amount} />)}</ul>
          {rows.length > FIRST ? <div className="wk-more"><Button size="sm" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</Button></div> : null}
        </div>
      ) : null}
    </Card>
  );
}

function Row({ r, amount }: { r: Result; amount: number | null }) {
  const c = r.company, one = oneShare(c.price, amount), much = muchWords(r), sell = sellWords(c.typical);
  // Its page shows the sentence on what it does at the top, and the rest in the card on how it earns its money.
  const there = r.lines.every(l => l.kind !== 'part' && l.kind !== 'only' && l.kind !== 'listed' && l.kind !== 'buyers') ? '' : BUSINESS;
  return (
    <li className="wk-row">
      <div className="wk-who">
        <Link href={companyHref(c.symbol) + there} className="sc-name">{c.name}</Link>
        <p className="nx-item-sub">{c.symbol}. {sizeWords(c.cap)}{c.cap != null ? `, worth ${crore(c.cap)}` : ''}</p>
        {one ? <p className={one.care ? 'wk-sell wk-care' : 'wk-sell'}>{one.care ? <Icon name="alert" size={14} /> : null}{one.text}</p> : null}
        <p className={sell.care ? 'wk-sell wk-care' : 'wk-sell'}>{sell.care ? <Icon name="alert" size={14} /> : null}{sell.text}</p>
        <InsolvencyTag stock={{ insolvency: c.insolvency ?? null }} /><WatchTag stock={{ watch: c.watch ?? null, insolvency: c.insolvency ?? null }} />
      </div>
      <div className="wk-much"><strong>{much.main}</strong>{much.sub ? <small>{much.sub}</small> : null}{r.share !== null && much.main.includes('%') ? <span className="wk-bar" aria-hidden="true"><span style={{ width: `${Math.max(1, r.share)}%` }} /></span> : null}</div>
      <div className="wk-says">{r.lines.slice(0, 3).map(l => <Said key={l.kind + l.text} l={l} />)}</div>
    </li>
  );
}

/** The filing's own words, with the ones that matched marked. What we class a company as is never in quotes. */
function Said({ l }: { l: Line }) {
  if (l.kind === 'kind') return <p className="wk-kind">We class it as <strong>{l.text}</strong>, because {l.source}.</p>;
  const parts: { text: string; hit: boolean }[] = [];
  let at = 0;
  for (const [a, b] of l.hits) { if (a > at) parts.push({ text: l.text.slice(at, a), hit: false }); parts.push({ text: l.text.slice(a, b), hit: true }); at = b; }
  parts.push({ text: l.text.slice(at), hit: false });
  return (
    <figure>
      <blockquote>“{parts.map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text))}”{l.share !== null ? <span className="wk-share"> {l.share < 1 ? 'under 1%' : `${Math.round(l.share)}%`} of sales{l.mixed ? ', with the rest of this line' : ''}</span> : null}</blockquote>
      <figcaption>{l.link ? <a href={l.link} target="_blank" rel="noopener noreferrer">{l.source}<span className="nx-sr"> (opens in a new tab)</span></a> : l.source}</figcaption>
    </figure>
  );
}

function How({ ready }: { ready: Ready | null | undefined }) {
  return (
    <Card>
      <Disclosure summary="How this works, and what it misses">
        <div className="nx-stack wk-how">
          <div><h3>Their words, not ours</h3><p>We search what companies filed: how they split their sales in their results, the table of products in their annual report, a sentence on what they do, and orders they told NSE about. A list written by hand connects everyday words to filing words, such as dawai to “pharmaceuticals”. No AI reads or picks anything.</p></div>
          <div><h3>Where a filing doesn’t say it</h3><p>Large software companies often split their sales by customer, and some filings couldn’t be read. For those we use the kind of business we hold for the company, from NSE’s old labels or another data source. They stand in a group of their own, because it is our word and not theirs.</p></div>
          <div><h3>The order</h3><p>Groups run from most of a company to least. Inside a group, the shares with the most trading on a typical day come first, because those are the easiest to sell again. Shares on NSE’s watch lists and companies in insolvency come after the others. Size and our score play no part, and being first doesn’t mean better.</p></div>
          <div><h3>How much of the company it is</h3><p>A company that gets 2% of its sales from pumps isn’t a pump company, and its share price will hardly follow pumps. So we show the share when the filing gives one, and say so when it doesn’t. Where a row holds other things too, we say “at most”.</p></div>
          <div><h3>What it misses</h3><p>{ready ? `${ready.found.empty.toLocaleString('en-IN')} companies gave us no words of their own. ` : ''}Companies on NSE’s SME board aren’t here. Some matches are wrong, because filings use one word for many things: open the company and read before you rely on it.</p></div>
          <div><h3>This isn’t a list to buy from</h3><p>Being in a business says nothing about whether the company is well run, or its share is worth its price. “Hard to sell” means few people trade it, so you might not find a buyer on the day you need one.</p></div>
        </div>
      </Disclosure>
    </Card>
  );
}
