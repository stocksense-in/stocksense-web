'use client';
// What happened to the companies and funds someone owns, practises with or watches since they last looked.
// The reading of each event is in lib/whatChanged.ts; spec: docs/ui/pages/what-changed.md.
import { Link } from '../ui/Link';
import { useEffect, useState } from 'react';
import { useSavingWorks } from '@/lib/browserStorage';
import { savedLook, saveLook } from '@/lib/changesStore';
import { companyHref } from '@/lib/company';
import { useHoldings } from '@/lib/holdingsStore';
import { holiday } from '@/lib/market';
import { PATHS } from '@/lib/nav';
import { longDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { due, readNote } from '@/lib/notes';
import { usePaperPortfolio } from '@/lib/paperStore';
import { dayIST, fundKey, GROUPS, isBehind, priceLine, priceNote, remember, shortDay, spanWords, WHO_LABEL, type Group, type Item } from '@/lib/whatChanged';
import { openSearch } from '../shell/Search';
import { PageHeader } from '../shell/Shell';
import { Badge } from '../ui/Badge';
import { MoveBars } from '../ui/BarList';
import { Button, ButtonLink } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Disclosure } from '../ui/Disclosure';
import { Icon } from '../ui/Icon';
import { Change } from '../ui/Price';
import { EmptyState, ErrorState, SkeletonRows } from '../ui/State';
import { FULL_COMPANIES, FULL_FUNDS, useChanges, type ChangesState } from './changes/useChanges';
import { InsolvencyNotices } from './stock/Insolvency';
import './changes.css';

const SHOWN_MS = 1500;
const FIRST = 6;

/** Saves this look once the finished page has really been on screen. A failed load is not a look. */
function useRemember({ got, view, mine, down }: ChangesState) {
  useEffect(() => {
    if (!got || !view || down || (mine.companies.length > 0 && (!got.alerts || !got.calendar))) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => saveLook(remember(savedLook(), {
      through: got.alerts?.days[0] ?? null, ids: view.changes.items.map(i => i.id), snaps: view.changes.snaps,
      keys: [...mine.companies.map(c => c.symbol), ...mine.funds.map(f => fundKey(f.code))],
    }, got.now));
    const watch = () => { clearTimeout(timer); if (document.visibilityState === 'visible') timer = setTimeout(() => { document.removeEventListener('visibilitychange', watch); save(); }, SHOWN_MS); };
    watch();
    document.addEventListener('visibilitychange', watch);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', watch); };
    // once for each load: saving changes `view`, which must not save again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [got]);
}

export function ChangesPage() {
  const late = useLate();
  const state = useChanges(true);
  const { mounted, empty, base, got, view, down, retry } = state;
  useRemember(state);
  const today = dayIST(got?.now ?? new Date());
  const span = view ? spanWords(view.changes.span, base, today) : null;
  const through = got?.alerts?.days[0] ?? null;

  return (
    <>
      <PageHeader title="What changed" sub={span && !down ? `What happened to what you own, practise with and watch ${span}.${through ? late ? ` Filings up to ${shortDay(through, today)}${late.day ? `, trades up to ${shortDay(late.day < through ? late.day : through, today)}` : ''}.` : ` Filings and trades up to ${shortDay(through, today)}.` : ''}` : 'What happened to what you own, practise with and watch.'} />
      <div className="nx-stack chg">
        <InsolvencyNotices stocks={got?.stocks ?? []} />
        {!mounted ? <Card><SkeletonRows rows={5} what="what changed" /></Card>
          : empty ? <Nothing />
          : !view ? <Card><SkeletonRows rows={6} what="what changed" /></Card>
          : down ? <Card><ErrorState title="We couldn’t check what changed" onRetry={retry}>The StockSense server isn’t answering. Your saved holdings are safe, and nothing has been marked as seen.</ErrorState></Card>
          : <Found state={state} view={view} today={today} through={through} />}
      </div>
    </>
  );
}

function Nothing() {
  return (
    <Card>
      <EmptyState h="h2" icon="practice" title="Nothing to follow yet" actions={<><ButtonLink href={PATHS.paper} variant="primary">Practise a first buy</ButtonLink><ButtonLink href={PATHS.checkup}>Add what I own</ButtonLink><Button icon="search" onClick={openSearch}>Watch a company</Button></>}>
        Buy a few shares with virtual money, and this page tells you what really happens to them: results, dividends, and who is buying in. It is the calmest way to learn what owning a company is like.
      </EmptyState>
    </Card>
  );
}

function Found({ state, view, today, through }: { state: ChangesState; view: NonNullable<ChangesState['view']>; today: string; through: string | null }) {
  const saving = useSavingWorks();
  const { items, happened, span } = view.changes;
  const asks = items.filter(i => !i.nothing).length;
  const next = items.find(i => i.ahead);
  const partial = !!state.got && (state.got.failed.length > 0 || (state.mine.companies.length > 0 && (!state.got.alerts || !state.got.calendar)));
  return (
    <>
      <Card tone={happened || partial ? 'default' : 'brass'} aria-labelledby="chg-sum">
        <div className="chg-sum">
          {happened || partial ? null : <span className="chg-calm"><Icon name="check" size={22} /></span>}
          <div>
            <h2 id="chg-sum">{happened ? `${happened} ${happened === 1 ? 'thing' : 'things'} happened` : partial ? 'Nothing new in what loaded' : 'Nothing new, and that’s normal'}</h2>
            <p>{!happened && partial ? 'Some of it didn’t load, so there may be more. What is missing is named below.' : !happened ? `Most weeks nothing happens to a company that matters to its owners. ${next ? 'The next dates are below.' : 'Results come four times a year.'} You can close this page.`
              : asks ? `${asks === 1 ? 'One is' : `${asks} are`} worth a few minutes when you have them. The rest is for reading only.` : 'None of it needs you to do anything. It’s here so you know what you own.'}</p>
          </div>
        </div>
        <Prices view={view} today={today} />
        <DueNotes state={state} />
        {span.first ? <p className="nx-note chg-gap">This is your first look, so it covers the last 30 days. {saving ? 'From tomorrow it starts from the last day you looked, and tells you if a check comes out differently.' : 'This browser isn’t saving anything, so it will always cover 30 days.'}</p> : null}
      </Card>
      <Gaps state={state} through={through} today={today} />
      {GROUPS.map(g => <Section key={g.id} group={g} items={items.filter(i => i.group === g.id)} />)}
      <Card>
        <Disclosure summary="How this works">
          <p>We list results, filings, dividend, bonus and split dates, large changes in who owns the company, and checks that come out differently from last time. Unusual trading and one-day price moves are left out: the line about prices sums them up, and we never guess why a price moved.</p>
          <p>A company’s filings go back up to a year. Stake changes and big trades cover the last ten trading days, so after a longer break we compare the newest quarter’s owners with those you saw last. Fund values are weekly.</p>
          <p>Routine letters to the exchange are left out, and at most three other filings are listed for each company. When you last looked, and how each check stood, is saved only in this browser. Opening the page again on the same day shows the same list.</p>
        </Disclosure>
      </Card>
    </>
  );
}

/** One line to the first "Why I bought it" note that is due to be read again. */
function DueNotes({ state: { got, mine } }: { state: ChangesState }) {
  const { portfolio } = usePaperPortfolio(), { state: owned } = useHoldings();
  if (!got) return null;
  const held = [...(owned?.holdings ?? []).flatMap(h => (h.kind === 'stock' ? [{ symbol: h.symbol, note: h.note, page: PATHS.checkup }] : [])), ...(portfolio?.positions ?? []).map(x => ({ symbol: x.symbol, note: x.note, page: PATHS.paper }))];
  const ready = held.filter(h => { const n = readNote(h.note); return n && due(n, got.companies[h.symbol]?.fin?.quarters.map(q => q.period_end).sort().pop() ?? null, got.now); });
  const first = ready[0], more = new Set(ready.map(h => h.symbol)).size - 1;
  if (!first) return null;
  const name = got.names?.[first.symbol] ?? mine.companies.find(c => c.symbol === first.symbol)?.name ?? first.symbol;
  return <p className="chg-gap">You wrote down why you bought {name}{more > 0 ? ` and ${more} ${more === 1 ? 'other' : 'others'}` : ''} a while ago. <Link className="nx-text-link" href={`${first.page}?why=${encodeURIComponent(first.symbol)}`}>See what still holds</Link></p>;
}

/** Ordinary price moves: one line, with each company behind a tap. */
function Prices({ view, today }: { view: NonNullable<ChangesState['view']>; today: string }) {
  const { prices, funds, changes } = view;
  const line = priceLine(prices.moves, prices.nifty, today), late = useLate();
  // Old prices stop before the last look, so there is nothing to compare: that is how it should be, not a gap.
  const stopped = !line && late && prices.left.length ? `${late.day ? `Share prices here stop at ${longDay(late.day)}` : 'Share prices aren’t shown'}, so price moves since you last looked aren’t listed.` : null;
  if (!line && !funds.length) return stopped && <div className="chg-prices"><p className="nx-note">{stopped}</p></div>;
  const all = [...prices.moves, ...funds].sort((a, b) => b.pct - a.pct);
  return (
    <div className="chg-prices">
      {line ? <p>{line} {priceNote(prices.moves)}</p> : stopped ? <p className="nx-note">{stopped}</p> : null}
      {funds.length ? <p className="nx-note">{funds.length === 1 ? 'Your fund’s value is' : `Your ${funds.length} funds’ values are`} from {shortDay(funds.reduce((a, f) => (f.to > a ? f.to : a), ''), today)}, so {funds.length === 1 ? 'it isn’t' : 'they aren’t'} compared with NIFTY 50 here.</p> : null}
      {changes.repriced.length ? <p className="nx-note">Left out because a split or bonus reset the price: {changes.repriced.join(', ')}.</p> : null}
      {prices.left.length && !stopped ? <p className="nx-note">Left out because the prices don’t cover the same days: {prices.left.join(', ')}.</p> : null}
      <Disclosure summary="Each one’s move">
        <MoveBars items={all.map(m => ({ label: m.name, pct: m.pct, shown: <Change pct={m.pct} digits={1} />, title: `${shortDay(m.from, today)} to ${shortDay(m.to, today)}` }))} />
      </Disclosure>
    </div>
  );
}

/** What this page couldn't see, in words. */
function Gaps({ state: { got, mine, retry }, through, today }: { state: ChangesState; through: string | null; today: string }) {
  if (!got) return null;
  const has = mine.companies.length > 0;
  const missing = [
    has && !got.alerts ? 'stake changes and big trades' : null, has && !got.calendar ? 'coming dates' : null,
    has && !got.nifty ? 'NIFTY 50’s prices' : null, got.failed.length ? `everything about ${got.failed.join(', ')}` : null, got.noPrices.length ? `prices of ${got.noPrices.join(', ')}` : null,
  ].filter(Boolean);
  const notes = [
    isBehind(through, today, holiday) ? `Our data has fallen behind: it runs to ${shortDay(through as string, today)}. Anything since then will be listed when it arrives.` : null,
    got.unknown.length ? `We don’t have data on ${got.unknown.join(', ')}, so nothing is listed for ${got.unknown.length > 1 ? 'them' : 'it'}.` : null,
    mine.companies.length > FULL_COMPANIES ? `The first ${FULL_COMPANIES} companies are checked in full, what you own first. For the other ${mine.companies.length - FULL_COMPANIES} we look at dates, and at the last ten trading days’ filings and trades.` : null,
    mine.funds.length > FULL_FUNDS ? `The first ${FULL_FUNDS} funds are checked.` : null,
  ].filter(Boolean);
  if (!missing.length && !notes.length) return null;
  return (
    <Card aria-label="What this page couldn’t see">
      {missing.length ? <ErrorState title="Some of it didn’t load" onRetry={retry}>Not loaded, or only in part: {missing.join('; ')}. Something may have happened there that isn’t listed.</ErrorState> : null}
      {notes.map(n => <p key={n} className="nx-note">{n}</p>)}
    </Card>
  );
}

function Section({ group, items }: { group: { id: Group; title: string; sub: string }; items: Item[] }) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  return (
    <Card aria-labelledby={`chg-${group.id}`}>
      <SectionHeader id={`chg-${group.id}`} title={group.title} sub={group.sub} />
      <ul className="nx-list chg-list">{(all ? items : items.slice(0, FIRST)).map(i => <Entry key={i.id} item={i} />)}</ul>
      {items.length > FIRST && !all ? <Button size="sm" onClick={() => setAll(true)}>Show {items.length - FIRST} more</Button> : null}
    </Card>
  );
}

function Entry({ item: i }: { item: Item }) {
  const fund = i.key.startsWith('fund:');
  return (
    <li>
      <div className="chg-top nx-alone">
        <h3><Link href={fund ? i.href : companyHref(i.key)}>{i.name}</Link><span className="nx-sr">, {i.when}</span></h3>
        {i.who.map(w => <Badge key={w}>{WHO_LABEL[w]}</Badge>)}
        <span className="chg-when" aria-hidden="true">{i.when}</span>
      </div>
      <p className="chg-what">{i.what}</p>
      <p>{i.means}</p>
      <p className="chg-todo"><Icon name={i.nothing ? 'check' : 'eye'} size={16} /><span>{i.todo}</span></p>
      <p className="chg-links">
        {fund ? null : <Link href={i.href}>See it on its page<span className="nx-sr">, {i.name}</span></Link>}
        {i.source ? <a href={i.source} target="_blank" rel="noopener noreferrer">Read the filing<span className="nx-sr"> from {i.name} (opens in a new tab)</span></a> : null}
        {i.learn ? <Link href={i.learn.href}>{i.learn.label}</Link> : null}
      </p>
    </li>
  );
}
