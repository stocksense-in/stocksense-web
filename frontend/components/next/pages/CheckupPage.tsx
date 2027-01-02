'use client';
// What someone already owns: what it is worth, the few things worth a look, each holding, and how it is
// spread. Rules and wording of the findings are in lib/checkup.ts. The list stays in this browser.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  allChecks, assetMix, bringInto, emptyHoldings, type Finding, findings, fundSplit, hasVirtual, type HoldingsState, HORIZON_YEARS, importPaper, judgesSpread, leavingCost, LIMITS, mixGap, removeHolding, type Row, rows, setNote,
  overlaps, sectorShares, setPlan, setComplete, SPREAD_FROM, totals, type WatchResult,
} from '@/lib/checkup';
import { holdingKey, isReal, ownerOf } from '@/lib/goalBook';
import { mix, startYears } from '@/lib/goals';
import { goalName } from '@/lib/goalsSaved';
import { useSavingWorks } from '@/lib/browserStorage';
import { watchWords } from '@/lib/extraWatch';
import { useHoldings } from '@/lib/holdingsStore';
import { warns } from '@/lib/insolvency';
import type { Seen } from '@/lib/owner';
import { due, noteStatus, readNote, review } from '@/lib/notes';
import { pricesTaken } from '@/lib/indices';
import { dated, lateDay, onDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { etfSplit, etfTaxKind } from '@/lib/etfHeld';
import { usePaperPortfolio } from '@/lib/paperStore';
import { HORIZONS } from '@/lib/profileBook';
import { RULES } from '@/lib/profileRules';
import { useProfile } from '@/lib/profileStore';
import { commissions } from '@/lib/regular';
import { useMoney } from '@/lib/moneyStore';
import { todayInIndia } from '@/lib/rules';
import { fundKind as taxKind, taxRange } from '@/lib/tax';
import { FirstVisit, useQuery, useRead } from '../Opening';
import type { Parts } from '@/lib/whole';
import { planned } from '@/lib/wholePlan';
import { PageHeader } from '../shell/Shell';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Disclosure } from '../ui/Disclosure';
import { Select } from '../ui/Field';
import { Meter } from '../ui/Meter';
import { Icon } from '../ui/Icon';
import { Facts } from '../ui/Stat';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '../ui/State';
import { type Column, Table } from '../ui/Table';
import { toast } from '../ui/Toast';
import { InfoTip } from '../ui/Tooltip';
import { laterPanel, laterSheet, useLater } from '../ui/later';
import type { AddTab } from './checkup/AddSheet';
import type { OnBring } from './checkup/BringIn';
import { FindingRow, Gain, isVirtual, rupees, share, Status, status, Virtual } from './checkup/shared';
import { useChecks } from './checkup/useChecks';
import { wholeWith } from './money/wholeWith';
import { InsolvencyNotices } from './stock/Insolvency';
import { NOTES_CHECKED, useReadings, type Readings } from './notes/useReadings';
import { focusOn } from '../ui/KeepFocus';
import { LessonLink } from './course/LessonLink';
import './checkup.css';

// What opens from the page, and the sketch of the tax far down it. Most of this page's code is in there.
const addSheet = () => import('./checkup/AddSheet'), sheets = () => import('./checkup/Sheets');
const AddSheet = laterPanel('the form', () => addSheet().then(m => m.AddSheet), true);
const AllBody = laterPanel('the checks', () => sheets().then(m => m.AllBody), true);
const FindingBody = laterPanel('what this means', () => sheets().then(m => m.FindingBody), true);
const HoldingBody = laterPanel('this holding', () => sheets().then(m => m.HoldingBody), true);
const SameSheet = laterSheet(() => import('./money/SameSheet').then(m => m.SameSheet));
const ProfileSheet = laterSheet(() => import('./profile/ProfileSheet').then(m => m.ProfileSheet));
const OwnedTaxYear = laterPanel('the tax if you sold', () => import('./tax/TaxYear').then(m => m.OwnedTaxYear));
const loadSheets = () => Promise.all([addSheet().then(m => m.loadFile()), sheets()]);

type Sheet = { is: 'add'; tab: AddTab } | { is: 'finding'; id: string } | { is: 'all' } | { is: 'holding'; id: number } | { is: 'clear' } | null;
type Sort = 'value' | 'gain' | 'name' | 'added';
const TOP = 5, FIRST = 10;
const SORTS: { id: Sort; label: string }[] = [{ id: 'value', label: 'Largest first' }, { id: 'gain', label: 'Gain' }, { id: 'name', label: 'Name' }, { id: 'added', label: 'As added' }];

function sorted(rs: Row[], by: Sort): Row[] {
  if (by === 'added') return rs;
  if (by === 'name') return [...rs].sort((a, b) => a.label.localeCompare(b.label));
  const v = (r: Row) => (by === 'value' ? r.value : r.gainPct) ?? -Infinity;
  return [...rs].sort((a, b) => (v(a) === v(b) ? 0 : v(b) - v(a)));
}

/** Fetched when there is something to note, so that the page doesn't carry it. Without a connection the step on Home stays open. */
const markSeen = (what: Seen) => { import('@/lib/ownerStore').then(m => m.markSeen(what)).catch(() => {}); };

export function CheckupPage() {
  const read = useRead(), late = useLate();
  useLater(loadSheets);
  const { state, update, clear, current } = useHoldings();
  const { portfolio } = usePaperPortfolio();
  const { profile } = useProfile(), money = useMoney();
  const s = useMemo(() => state ?? emptyHoldings(), [state]);
  const c = useChecks(s);
  const [picked, setSheet] = useState<Sheet>(null);
  const [asking, setAsking] = useState(false), [same, setSame] = useState(false);
  const [brought, setBrought] = useState<Brought | null>(null);
  const saving = useSavingWorks();
  // ?why=INFY, from What changed, opens that holding. ?look=company, from Home, opens how much is in the biggest one.
  const query = useQuery(), why = query.get('why')?.toUpperCase() ?? null, look = query.get('look') === 'company';
  const linked = why ?? (look ? '?company' : null);
  const [left, setLeft] = useState<string | null>(null);
  const linkedTo = why && linked !== left ? s.holdings.find(h => h.kind !== 'fund' && h.symbol === why) : undefined;
  const close = () => { setSheet(null); if (linked) { setLeft(linked); window.history.replaceState(null, '', '/checkup'); } };

  const priced = useMemo(() => rows(s, nonNull(c.quotes), nonNull(c.funds), nonNull(c.etfs)), [s, c.quotes, c.funds, c.etfs]);
  const t = totals(priced, s.cash), put = priced.reduce((sum, r) => sum + r.invested, 0);
  // Prices didn't load: a total, shares or a mix worked out from what is left would be wrong, so none is shown.
  const blind = c.failed && t.missing.length > 0;
  // Goals and what there is to invest may be somewhere else than in this list: then they are part of the whole too, once (lib/whole.ts).
  const w = wholeWith(money, s, priced), whole = t.whole + w.away;
  const rs = useMemo(() => priced.map(r => ({ ...r, weight: blind || r.value == null || !(whole > 0) ? null : r.value / whole })), [priced, blind, whole]);
  const listed = assetMix(rs, s.cash), a = w.awayParts;
  const m = { stocks: listed.stocks, equityFunds: listed.equityFunds + a.equity, debtFunds: listed.debtFunds + a.debt, gold: listed.gold + a.gold, cash: listed.cash + a.cash, total: whole };
  // "5+ years" is a floor; the shorter answers are dates, read as the planner reads them.
  const span = profile ? HORIZON_YEARS[profile.horizon] : 0;
  const target = profile ? mix(profile.horizon === '5y' ? span : startYears(span, profile.risk), profile.risk) : null;
  // Each goal's money goes by that goal's own time, and the rest by the profile.
  const plan = target && profile && w.goals > 0 && whole > 0 ? planned(w.places, whole, target, profile.risk, money.day, mix) : null;
  const aim = plan ? { equity: plan.equity / whole, debt: plan.debt / whole, gold: plan.gold / whole } : target;
  const gaps = aim ? mixGap(m, aim) : [];
  const cost = (id: number) => {
    const r = rs.find(x => x.id === id), f = r?.kind === 'fund' ? c.funds[Number(r.key)] : null;
    if (!r) return null;
    const e = r.kind === 'etf' ? c.etfs[r.key] : null, kind = r.kind === 'stock' ? 'equity' as const : r.kind === 'etf' ? e && etfTaxKind(e) : taxKind(f?.category, f?.name);
    return leavingCost({ holding: r.kind, gain: r.gain, kind, range: taxRange(r.gain ?? 0, kind, todayInIndia()), elss: /^ELSS/i.test(f?.category ?? ''), day: r.kind === 'stock' && late?.day ? lateDay(late.day) : null });
  };
  const watched: WatchResult[] = s.holdings.flatMap(h => {
    const q = h.kind === 'stock' ? c.quotes[h.symbol] : null, w = watchWords(q?.watch), stop = q?.watch?.level === 'stop' || q?.watch?.notice?.kind === 'suspension';
    // Insolvency has its own notice at the top, which says more.
    return w && (stop || !warns(q?.insolvency)) ? [{ id: h.id, stop, head: w.head, means: w.means, why: w.why }] : [];
  });
  const checks = c.pricing || blind ? [] : allChecks({ rows: rs, whole, gaps, complete: s.complete, stocks: c.stocks, funds: c.fundResults, regular: commissions(s, rs, c.funds), watched, overlaps: overlaps(s, c.funds, c.etfs), etfs: c.etfResults, cost });
  const found = findings(checks);
  const spread = judgesSpread(rs.length, s.complete);
  const biggest = checks.some(f => f.id === 'company');
  const sheet: Sheet = picked ?? (linkedTo ? { is: 'holding', id: linkedTo.id } : look && linked !== left && biggest ? { is: 'finding', id: 'company' } : null);
  // Two steps of an owner's path are done once they have been on screen (lib/owner.ts). A share without a price can't be judged, and must not hold the path up.
  const settled = s.holdings.some(h => h.kind === 'stock' && h.from !== 'paper') && !c.pricing && !c.checking && !c.failed;
  const showsChecks = settled && !sheet, showsBiggest = settled && spread && (sheet?.is === 'finding' ? sheet.id === 'company' : look && !biggest);
  useEffect(() => { if (showsChecks) markSeen('checks'); }, [showsChecks]);
  useEffect(() => { if (showsBiggest) markSeen('spread'); }, [showsBiggest]);
  const empty = s.holdings.length === 0 && s.cash === 0;
  const asksSame = w.invest.ask || w.places.some(p => p.ask);

  const add = (tab: AddTab = 'shares') => setSheet({ is: 'add', tab });
  const undoable = (text: string, before = current()) => toast(text, { label: 'Undo', run: () => update(before) });
  const bringIn = () => {
    if (!portfolio) return;
    const before = current();
    update(importPaper(before, portfolio));
    close();
    undoable('Practice portfolio brought in', before);
  };
  const bring: OnBring = (items, how) => {
    const before = current(), { state: after, left: out } = bringInto(before, items, how);
    update(after);
    close();
    setBrought({ before, after: JSON.stringify(after), added: items.length - out.length, out });
    window.scrollTo({ top: 0 });
    focusOn('cu-brought');
  };
  const remove = (r: Row) => {
    const before = current();
    update(removeHolding(before, r.id));
    close();
    undoable(`${r.label} removed`, before);
  };
  const removeAll = () => { const before = current(); clear(); close(); undoable('Everything removed', before); };

  const held = sheet?.is === 'holding' ? s.holdings.find(h => h.id === sheet.id) : undefined;
  const heldStock = held?.kind === 'stock' ? held.symbol : null;
  const { readings, retry: readAgain } = useReadings([...s.holdings.flatMap(h => (h.kind === 'stock' && readNote(h.note) ? [h.symbol] : [])).slice(0, NOTES_CHECKED), ...(heldStock ? [heldStock] : [])]);
  const heldRow = held && rs.find(r => r.id === held.id);
  const finding = sheet?.is === 'finding' ? checks.find(f => f.id === sheet.id) : undefined;
  const title = !sheet ? '' : sheet.is === 'add' ? 'Add a holding' : sheet.is === 'all' ? `All checks (${checks.length})` : sheet.is === 'clear' ? 'Remove everything?'
    : sheet.is === 'finding' ? finding?.title ?? '' : heldRow?.label ?? '';

  const quotes = Object.values(c.quotes).filter(q => q != null);
  const asOf = pricesTaken(quotes);

  return (
    <>
      <PageHeader title="What I own" sub={empty ? read ? undefined : <span className="nx-backwords">Share prices: on their way. Saved only in this browser.</span> : `${asOf ? `Share prices: ${asOf}. ` : c.pricing ? 'Share prices: on their way. ' : ''}${saving ? 'Saved only in this browser.' : 'Your browser isn’t saving this, so it will be forgotten when you leave.'}`}
        action={empty ? undefined : <span className="cu-desk"><Button variant="primary" icon="plus" onClick={() => add()}>Add a holding</Button></span>} />
      {empty ? <FirstVisit meanwhile={<Card><SkeletonRows rows={5} what="your list" /></Card>}><Empty add={add} elsewhere={w.away} /></FirstVisit> : (
        <div className="nx-stack cu">
          {brought && brought.after === JSON.stringify(s) ? <BroughtIn b={brought} cash={s.cash > 0} undo={() => { update(brought.before); setBrought(null); toast('Your list is as it was'); }} done={() => setBrought(null)} /> : null}
          <InsolvencyNotices stocks={quotes} />
          {c.failed && !c.pricing ? <Card><ErrorState title="We couldn’t load prices" onRetry={c.retry}>Your list is safe in this browser. Check your connection and try again.</ErrorState></Card> : null}
          <Card className="cu-worth" aria-label={late ? `Worth${onDay(late)}` : 'Worth now'}>
            <div>
              <p className="cu-label">{late ? `Worth, with share prices${onDay(late)}` : 'Worth now'}{hasVirtual(s) ? <Badge>Includes virtual money</Badge> : w.least ? <Badge>At least</Badge> : null}</p>
              {c.pricing ? <Skeleton w={190} h={40} /> : <p className="cu-total nx-num">{!blind && (whole > 0 || !t.missing.length) ? rupees(whole) : '–'}</p>}
            </div>
            <div className="cu-gain">
              {c.pricing ? <Skeleton w={170} h={28} /> : t.value > 0 && !blind ? <Gain value={t.gain} pct={t.gainPct} period="in total" /> : null}
              <p className="cu-label">
                {/* While prices are on their way: what went in is known, and it keeps this line's room. */}
                {[c.pricing || (t.value > 0 && !blind) ? `Put in ${rupees(c.pricing ? put : t.invested)}` : '', t.cash > 0 ? `${c.pricing || (t.value > 0 && !blind) ? 'plus ' : ''}${rupees(t.cash)} in cash` : '', w.away > 0 && !blind && !c.pricing ? `${t.value > 0 || t.cash > 0 ? 'plus ' : ''}${rupees(w.away)} that isn’t in this list` : ''].filter(Boolean).join(', ')}
                <InfoTip term="Gain">On paper until you sell, and taxed then. Over a year or more, compare it with a fixed deposit (about 7% a year) or the Nifty 50. Over a few months it says little.</InfoTip>
              </p>
            </div>
            {!c.pricing && !blind && t.missing.length ? <p className="cu-missing">No price yet for {list(t.missing)}. {t.missing.length === 1 ? 'It’s' : 'They’re'} left out of the total.</p> : null}
            {c.pricing || blind ? null : asksSame ? (
              <button type="button" className="cu-same" aria-haspopup="dialog" onClick={() => setSame(true)}><Icon name="info" size={18} /><span>{w.places.some(p => p.ask) ? 'Your goals’ money' : 'The money you have to invest'} may be in this list too. We count it once. <strong>Say which is which</strong></span></button>
            ) : w.goals > 0 || w.away > 0 ? <p className="cu-missing">{w.goals > 0 ? `${rupees(w.goals)} of it is set aside for ${w.places.filter(p => p.value > 0).length === 1 ? goalName(w.places.find(p => p.value > 0)!.goal) : 'your goals'}. ` : ''}<button type="button" className="nx-text-link" aria-haspopup="dialog" onClick={() => setSame(true)}>See what is where</button></p> : null}
          </Card>

          <div className="cu-split">
            <Look c={c} blind={blind} found={found} checks={checks} spread={spread} count={s.holdings.length} profile={!!profile} mixKnown={gaps.length > 0}
              ask={() => setAsking(true)} open={id => setSheet({ is: 'finding', id })} all={() => setSheet({ is: 'all' })} add={() => add()} everything={() => update(setComplete(current(), true))} />
            {!blind && (spread || !s.holdings.length) ? <Spread rs={rs} m={m} away={w.away > 0 ? a : null} cash={m.cash} whole={whole} gaps={gaps} loading={c.pricing} c={c}
              plan={profile && target ? `Your plan is ${pc(target.equity)} shares, ${pc(target.debt)} bonds and cash and ${pc(target.gold)} gold: ${RULES[profile.risk].label.toLowerCase()}, over ${HORIZONS.find(h => h.id === profile.horizon)?.label}.${profile.horizon === '5y' ? ' We read “5+ years” as five to seven; a longer time allows more in shares.' : ''}${plan ? ' That is for what is in no goal. A goal’s money goes by that goal’s own date, and all of it together is the plan shown above.' : ''}` : null} /> : null}
          </div>

          <Holdings rs={rs} c={c} s={s} readings={readings} whole={blind ? 0 : whole} goalOf={h => { const g = ownerOf(money.goals, holdingKey(h)); return g && isReal(h) ? goalName(g) : null; }} open={id => setSheet({ is: 'holding', id })} cash={() => add('cash')} clear={() => setSheet({ is: 'clear' })} />
          {blind || !s.holdings.some(h => !isVirtual(h)) ? null : <OwnedTaxYear s={s} update={update} values={rs} waiting={c.pricing} categories={Object.fromEntries(Object.entries(c.funds).map(([k, f]) => [k, f?.category]))} etfs={c.etfs} />}
          <LessonLink id="checking" ask="How often should you look?" />

          <Card>
            <Disclosure summary="How this works">
              <p>Shares are valued at the {dated(late, 'latest NSE price', d => `NSE price of ${d}`, 'NSE price')}, ETFs at their last close on NSE, and funds at the latest unit value of the plan you hold, direct or regular, or the amount you entered. What you type is kept in this browser, and clearing its data removes it. To show prices and checks, this page asks our server about those shares, ETFs and funds by name. Amounts, dates and notes are never sent, and neither is a file you bring in.</p>
              <p>A large share in one broad fund is normal, because the fund holds dozens of companies. So “one company” counts only the shares you hold directly. “One sector” counts those and any ETF that holds a single sector.</p>
              <p>An ETF counts as what it holds: shares, bonds or gold. It is worth what its units would sell for, which can be more or less than what they hold.</p>
              <p>Each company goes through the seven questions on its Checklist tab. Each fund is judged by the goal planner’s rule for its kind. Your plan’s mix comes from your profile. None of this says to buy or sell anything.</p>
              <p>Past returns say what happened, not what will.</p>
            </Disclosure>
          </Card>
          <div className="nx-footbar"><Button variant={spread ? undefined : 'primary'} block icon="plus" onClick={() => add()}>Add a holding</Button></div>
        </div>
      )}

      <Dialog kind="sheet" open={!!sheet} onClose={close} title={title} foot={sheet?.is === 'add' ? <Button onClick={close}>Close</Button> : sheet?.is === 'finding' && checks.length > 1 ? <Button variant="quiet" onClick={() => setSheet({ is: 'all' })}>All checks</Button> : undefined}>
        {!sheet ? null : sheet.is === 'add' ? <AddSheet s={s} update={update} tab={sheet.tab} practice={portfolio} onImport={bringIn} onBring={bring} />
          : sheet.is === 'all' ? <AllBody checks={[...found, ...checks.filter(f => f.level !== 'ok' && !found.includes(f)), ...checks.filter(f => f.level === 'ok')]} onOpen={id => setSheet({ is: 'finding', id })} />
          : sheet.is === 'finding' ? (finding ? <FindingBody f={finding} rows={rs} onHolding={id => setSheet({ is: 'holding', id })} /> : null)
          : sheet.is === 'clear' ? (
            <div className="nx-stack cu-sheet">
              <p>This changes only what’s saved here, not your real shares, ETFs or funds.</p>
              <div className="nx-row"><Button variant="primary" onClick={removeAll}>Remove all</Button><Button onClick={close}>Keep</Button></div>
            </div>
          ) : held && heldRow ? <HoldingBody key={held.id} h={held} r={heldRow} c={c} profile={profile} onRemove={() => remove(heldRow)} retry={c.retry}
            reading={heldStock ? readings[heldStock] : undefined} onReadAgain={readAgain} onNote={(n, said) => { update(setNote(current(), held.id, n)); toast(said); }}
            onPlan={held.kind !== 'fund' || s.holdings.some(h => h.kind === 'fund' && h.id !== held.id && h.code === held.code) ? undefined
              : plan => { const before = current(); update(setPlan(before, held.id, plan)); undoable(`Now a ${plan} plan`, before); }} /> : null}
      </Dialog>
      <SameSheet open={same} onClose={() => setSame(false)} money={money} whole={w} list={s} rows={priced} />
      <ProfileSheet open={asking} onClose={() => setAsking(false)} />
    </>
  );
}

const pc = (v: number) => `${Math.round(v * 100)}%`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const nonNull = <T,>(o: Record<string, T | null>) => Object.fromEntries(Object.entries(o).filter((e): e is [string, T] => e[1] != null));

interface Brought { before: HoldingsState; after: string; added: number; out: string[] }

/** Stays until something else changes the list: a toast is gone before anyone has looked the new list over. */
function BroughtIn({ b, cash, undo, done }: { b: Brought; cash: boolean; undo: () => void; done: () => void }) {
  return (
    <Card tone="brass" className="cu-brought" id="cu-brought" role="group" aria-label="Brought in" tabIndex={-1}>
      <div>
        <p><strong>{b.added} {b.added === 1 ? 'holding is' : 'holdings are'} in your list.</strong> Look them over below.{cash ? null : ' Cash isn’t in a holdings file, so add it if you set some aside to invest.'}</p>
        {b.out.length ? <p>Not added: {list(b.out)}. Either there was no more room, or it is in your list by its value while the file has its units. Add {b.out.length === 1 ? 'it' : 'them'} by hand.</p> : null}
      </div>
      <div className="nx-row"><Button size="sm" onClick={undo}>Undo</Button><Button size="sm" variant="quiet" onClick={done}>Keep them</Button></div>
    </Card>
  );
}

function Empty({ add, elsewhere }: { add: (tab: AddTab) => void; /** What their goals and profile have. */ elsewhere: number }) {
  return (
    <div className="nx-stack cu">
      <Card>
        <EmptyState h="h2" icon="pie" title="See how your investments hold together" actions={<><Button variant="primary" icon="plus" onClick={() => add('shares')}>Add a holding</Button><Button onClick={() => add('file')}>Bring in a whole list</Button></>}>
          Add a share, ETF or fund by hand, or bring in the list your broker lets you download. It stays in this browser.
        </EmptyState>
        {elsewhere > 0 ? <p className="cu-elsewhere">Your goals and profile have <strong className="nx-num">{rupees(elsewhere)}</strong> so far. List what that money is in, say which is for which goal, and it counts once.</p> : null}
      </Card>
      <Card>
        <Disclosure summary="Where to find these numbers">
          <p><strong>Shares and ETFs.</strong> Your broker’s holdings page lists each one with its quantity and average price.</p>
          <p><strong>Mutual funds.</strong> The statement (CAS) from CAMS or KFintech lists the units you hold and the amount you put in, across every fund company. Bought it in an app? The app shows both on the fund’s own page, often as “units” and “invested”.</p>
        </Disclosure>
      </Card>
    </div>
  );
}

function Look({ c, blind, found, checks, spread, count, profile, mixKnown, ask, open, all, add, everything }: {
  c: ReturnType<typeof useChecks>; blind: boolean; found: Finding[]; checks: Finding[]; spread: boolean; count: number; profile: boolean; mixKnown: boolean; ask: () => void;
  open: (id: string) => void; all: () => void; add: () => void; everything: () => void;
}) {
  const things = (n: number) => `${n} ${n === 1 ? 'thing' : 'things'} worth a look`;
  const holdings = (n: number) => `${n} ${n === 1 ? 'holding' : 'holdings'}`;
  const settled = !c.pricing && !c.checking && !blind;
  const company = checks.find(f => f.id === 'company' && f.level === 'ok'), close = checks.some(f => f.id === 'mix' && f.level === 'ok');
  return (
    <Card className="cu-look">
      <SectionHeader title={`Worth a look${!c.pricing && found.length ? ` (${found.length})` : ''}`} />
      <p className="nx-sr" role="status">{settled && count ? (found.length ? things(found.length) : 'Nothing stands out') : ''}</p>
      {c.pricing ? <><p className="cu-wait">Checking {holdings(count)}…</p><SkeletonRows rows={TOP + 2} what="the checks" /></> : blind ? <p>We check your holdings once their prices load.</p> : (
        <>
          {found.length ? <ul className="nx-list cu-findings">{found.slice(0, found.length > TOP + 1 ? TOP : TOP + 1).map((f, i) => <FindingRow key={f.id} f={f} onOpen={open} lead={i === 0} />)}</ul>
            : settled && checks.length ? <p><strong>Nothing stands out.</strong>{company ? ` ${company.title}${close ? ', and your mix is close to your plan' : ''}.` : ''}{spread ? ' Come back in a few months.' : ''}</p>
            : settled && count ? <p>There isn’t enough to check yet.</p>
            : !count ? <p>Cash only so far. Add a share, an ETF or a fund to have it checked.</p> : null}
          {/* The rows that were there while prices loaded give way one by one: without them the list below jumps up, and down again with each answer. */}
          {c.checking ? <><p className="cu-wait">Still checking {holdings(c.checking)}…</p>{found.length < 3 ? <SkeletonRows rows={TOP + 2 - 2 * found.length} what="the checks" /> : null}</> : null}
          {!spread && count ? (
            <div className="cu-more">
              <p>Add the rest to see how it’s spread. {count < SPREAD_FROM ? 'With one or two, a big share in one company says little.' : ''}</p>
              <div className="nx-row nx-wrap"><Button size="sm" icon="plus" onClick={add}>Add another</Button><Button size="sm" variant="quiet" onClick={everything}>That’s everything</Button></div>
            </div>
          ) : null}
          {spread && !profile ? <p className="cu-more"><button type="button" className="nx-text-link" onClick={ask}>Tell us your time and risk</button> to compare your mix.</p> : null}
          {spread && profile && !mixKnown ? <p className="cu-more nx-note">Your mix is compared once there is a price to go on.</p> : null}
          {checks.length ? <Button size="sm" variant="quiet" iconEnd="chevron-right" className="cu-all" onClick={all}>All checks ({checks.length})</Button> : null}
        </>
      )}
    </Card>
  );
}

function Spread({ rs, m, away, cash, whole, gaps, plan, loading, c }: {
  rs: Row[]; m: ReturnType<typeof assetMix>; /** What of `m` isn’t in the list. */ away: Parts | null; cash: number; whole: number; gaps: ReturnType<typeof mixGap>; plan: string | null; loading: boolean; c: ReturnType<typeof useChecks>;
}) {
  if (loading) return <Card className="cu-spread"><SectionHeader title="How it’s spread" /><SkeletonRows rows={3} what="the spread" /></Card>;
  if (!(whole > 0)) return null;
  const parts = [
    { part: 'equity', name: 'Shares', have: m.stocks + m.equityFunds }, { part: 'debt', name: 'Bonds and cash', have: m.debtFunds + m.cash }, { part: 'gold', name: 'Gold', have: m.gold },
  ].map(p => ({ ...p, share: p.have / whole, gap: gaps.find(g => g.part === p.part) })).filter(p => p.have > 0 || p.gap?.target);
  const sector = sectorShares(rs, whole)[0];
  const held = new Set(rs.map(r => r.kind)), through = held.has('etf') ? held.has('fund') ? 'funds and ETFs' : 'ETFs' : 'funds';
  const notes = rs.flatMap(r => { const f = r.kind === 'fund' ? c.funds[Number(r.key)] : null, e = r.kind === 'etf' ? c.etfs[r.key] : null; const n = e ? etfSplit(e).note : f ? fundSplit(f).note : r.kind === 'fund' && f === null && r.value != null ? 'Its details didn’t load, so it’s counted as half shares and half bonds.' : null; return n ? [{ name: r.label, note: n }] : []; });
  return (
    <Card className="cu-spread">
      <SectionHeader title="How it’s spread" />
      {parts.map(p => (
        <div key={p.part} className="cu-part">
          <p><strong>{p.name}</strong><span className="nx-num">{pc(p.share)}{p.gap ? <span>, plan {pc(p.gap.target)}</span> : null}</span></p>
          <Meter label={`${p.name}${p.gap ? `, plan ${pc(p.gap.target)}` : ''}`} value={p.share} min={0} max={1} format={pc} band="Close to your plan"
            {...(p.gap && { low: Math.max(0, p.gap.target - LIMITS.mix.ok), high: Math.min(1, p.gap.target + LIMITS.mix.ok), mid: p.gap.target })} />
        </div>
      ))}
      <Facts items={[...(sector ? [{ label: held.has('etf') ? 'Biggest sector, by shares and ETFs of one sector' : 'Biggest sector, by shares you hold', value: `${sector.sector}, ${share(sector.share)}` }] : []), ...(cash > 0 ? [{ label: 'Cash', value: `${rupees(cash)}, ${share(cash / whole)}` }] : [])]} />
      <Disclosure summary="What counts as what">
        {plan ? <p>{plan}</p> : null}
        <p>{away ? 'In this list. ' : ''}Shares: {rupees(m.stocks)} held directly and {rupees(m.equityFunds - (away?.equity ?? 0))} through {through}. Bonds and cash: {rupees(m.debtFunds - (away?.debt ?? 0))} through {through} and {rupees(m.cash - (away?.cash ?? 0))} in cash.{m.gold - (away?.gold ?? 0) >= 1 ? ` Gold: ${rupees(m.gold - (away?.gold ?? 0))}.` : ''}</p>
        {away ? <p>Not in this list: {[away.equity >= 1 ? `${rupees(away.equity)} in shares` : '', away.debt >= 1 ? `${rupees(away.debt)} in bonds` : '', away.gold >= 1 ? `${rupees(away.gold)} in gold` : '', away.cash >= 1 ? `${rupees(away.cash)} in cash` : ''].filter(Boolean).join(', ')}. A goal’s money counts the way its plan splits it, or as its last update says. An emergency fund and money to invest count as cash.</p> : null}
        {notes.map(n => <p key={n.name}><strong>{n.name}.</strong> {n.note}</p>)}
      </Disclosure>
    </Card>
  );
}

/** The shortest true thing about a holding's note; nothing when there isn't one. */
function noteWords(h: ReturnType<typeof emptyHoldings>['holdings'][number] | undefined, r: Row, readings: Readings): string | null {
  const note = h?.kind === 'stock' ? readNote(h.note) : null, today = h?.kind === 'stock' ? readings[h.symbol] : null;
  if (!note) return null;
  const status = noteStatus(today ? review(note, today, r.gainPct) : null);
  return `${status === 'Why I bought it' ? 'Has your note' : status}${due(note, today?.facts.quarter ?? null, new Date()) ? '. Time to read it again' : ''}`;
}

function Holdings({ rs, c, s, readings, whole, goalOf, open, cash, clear }: {
  /** The goal a holding is for. */ goalOf: (h: HoldingsState['holdings'][number]) => string | null;
  rs: Row[]; c: ReturnType<typeof useChecks>; s: ReturnType<typeof emptyHoldings>; readings: Readings; whole: number; open: (id: number) => void; cash: () => void; clear: () => void;
}) {
  const [by, setBy] = useState<Sort>('value');
  const [all, setAll] = useState(false);
  const order = sorted(rs, c.pricing ? 'added' : by);
  const shown = all ? order : order.slice(0, FIRST);
  const held = (r: Row) => s.holdings.find(h => h.id === r.id);
  const waiting = (r: Row) => (r.kind === 'stock' ? c.quotes[r.key] : r.kind === 'etf' ? c.etfs[r.key] : c.funds[Number(r.key)]) === undefined && r.value == null;
  const detail = (r: Row) => { const h = held(r), goal = h && goalOf(h); return `${kindOf(r)}${goal ? `, for ${goal}` : ''}`; };
  const kindOf = (r: Row) => { const h = held(r); return h?.kind === 'stock' ? `${h.qty.toLocaleString('en-IN')} ${h.qty === 1 ? 'share' : 'shares'}` : h?.kind === 'etf' ? `ETF, ${h.qty.toLocaleString('en-IN')} ${h.qty === 1 ? 'unit' : 'units'}` : c.funds[Number(r.key)]?.category ?? 'Mutual fund'; };
  const worth = (r: Row): ReactNode => (waiting(r) ? <Skeleton w={70} /> : r.value == null ? <span className="cu-none">No price yet</span> : rupees(r.value));
  const cashShare = whole > 0 ? s.cash / whole : null, late = useLate();

  type Line = { id: string; row: Row | null };
  const lines: Line[] = [...shown.map(r => ({ id: String(r.id), row: r })), ...(s.cash > 0 ? [{ id: 'cash', row: null }] : [])];
  const columns: Column<Line>[] = [
    { key: 'name', label: 'Holding', sort: l => l.row?.label ?? 'Cash', cell: ({ row: r }) => (
      <button type="button" className="cu-open" onClick={() => (r ? open(r.id) : cash())}><strong>{r ? r.label : 'Cash'}</strong><small>{r ? detail(r) : 'Set aside for investing'}{(r ? isVirtual(held(r)) : s.cashFrom) ? <Virtual /> : null}</small>{r && noteWords(held(r), r, readings) ? <small>{noteWords(held(r), r, readings)}</small> : null}</button>
    ) },
    { key: 'put', label: 'Put in', num: true, sort: l => l.row?.invested ?? null, cell: l => (l.row ? rupees(l.row.invested) : '') },
    { key: 'worth', label: late ? 'Worth' : 'Worth now', num: true, sort: l => (l.row ? l.row.value : s.cash), cell: l => (l.row ? worth(l.row) : rupees(s.cash)) },
    { key: 'gain', label: 'Gain in total', num: true, sort: l => l.row?.gainPct ?? null, cell: l => (l.row ? <Gain value={l.row.gain} pct={l.row.gainPct} /> : '') },
    { key: 'share', label: 'Share', num: true, sort: l => (l.row ? l.row.weight : cashShare), cell: l => (c.pricing ? '' : share(l.row ? l.row.weight : cashShare)) },
    { key: 'checks', label: 'Checks', sort: l => (l.row ? status(l.row, c).text : null), cell: l => (l.row ? <Status r={l.row} c={c} /> : '') },
  ];

  return (
    <Card>
      <SectionHeader title={`Holdings${rs.length ? ` (${rs.length})` : ''}`} action={rs.length > 2 ? <span className="cu-phone cu-sort"><Select label="Sort" hideLabel value={by} options={SORTS} onChange={setBy} /></span> : undefined} />
      <div className="cu-desk"><Table flush caption="What you own" columns={columns} rows={lines} rowKey={l => l.id} /></div>
      <ul className="nx-list cu-phone">
        {shown.map(r => (
          <li key={r.id}>
            <button type="button" className="nx-item cu-row" onClick={() => open(r.id)}>
              <span>
                <span className="nx-item-name">{r.label}</span>
                <span className="nx-item-sub">{detail(r)}{r.weight == null ? '' : `, ${share(r.weight)} of everything`}</span>
                {isVirtual(held(r)) ? <Virtual /> : null}
                {noteWords(held(r), r, readings) ? <span className="nx-item-sub">{noteWords(held(r), r, readings)}</span> : null}
                <Status r={r} c={c} />
              </span>
              <span className="nx-item-end"><span className="nx-num">{worth(r)}</span><Gain value={r.gain} pct={r.gainPct} /></span>
            </button>
          </li>
        ))}
        {s.cash > 0 ? (
          <li><button type="button" className="nx-item cu-row" onClick={cash}><span><span className="nx-item-name">Cash</span><span className="nx-item-sub">{c.pricing || cashShare === null ? 'Set aside for investing' : `${share(cashShare)} of everything`}</span>{s.cashFrom ? <Virtual /> : null}</span><span className="nx-item-end"><span className="nx-num">{rupees(s.cash)}</span></span></button></li>
        ) : null}
      </ul>
      <div className="cu-foot">
        {order.length > FIRST ? <Button size="sm" onClick={() => setAll(a => !a)}>{all ? `Show the first ${FIRST}` : `Show all ${order.length}`}</Button> : null}
        <Button size="sm" variant="quiet" onClick={clear}>Remove everything</Button>
      </div>
    </Card>
  );
}
