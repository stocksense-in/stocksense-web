'use client';
import { Link } from '../ui/Link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { fmtRupees } from '@/lib/api';
import { etfHref, practiceFund, practiceParams } from '@/lib/links';
import { companyHref } from '@/lib/company';
import { fundHref, lessonHref } from '@/lib/addresses';
import { START_OUTLINE } from '@/lib/courseOutline';
import { due, noteStatus, ownRecord, readNote, reasonWords, review, type RecordRow } from '@/lib/notes';
import { pricesTaken } from '@/lib/indices';
import { fmtDate } from '@/lib/dates';
import {
  boughtAfter, dayOf, dividendsOf, fundsAsOf, fundWorth, habits, HOLD_DAYS, MAX_TRADES, MAX_WEIGHT, pricedTotal, setNote, START_CASH, STARTERS, stopPrice, tradeCount,
  tradesCsv, valuation, type DayValue, type FundPosition, type FundTrade, type Mission, type Portfolio, type Position, type Trade, type Applied,
} from '@/lib/paper';
import { useGoals } from '@/lib/goalsStore';
import { usePaperPortfolio } from '@/lib/paperStore';
import { dated, LAG_DAYS, longDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { PageHeader } from '../shell/Shell';
import { Badge } from '../ui/Badge';
import { Button, IconButton } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Disclosure } from '../ui/Disclosure';
import { Fold } from '../ui/Fold';
import { Icon } from '../ui/Icon';
import { LineChart } from '../ui/LineChart';
import { ProgressBar } from '../ui/Meter';
import { Price } from '../ui/Price';
import { Stat, StatGrid } from '../ui/Stat';
import { EmptyState, ErrorState, Loading, Skeleton } from '../ui/State';
import { Table } from '../ui/Table';
import { toast } from '../ui/Toast';
import { InfoTip } from '../ui/Tooltip';
import { toLookBackOn } from '@/lib/lookBack';
import { LookBack, lookAtHolding, lookAtSale } from './notes/LookBack';
import { HoldingNote } from './notes/Notes';
import { NOTES_CHECKED, useReadings, type Readings } from './notes/useReadings';
import { FundOrderSheet, newFundDraft, type FundDraft } from './practice/FundOrderSheet';
import { FundsLeftOut, units } from './practice/fundWords';
import { newDraft, OrderSheet, SafetyTip, Starters, type Draft } from './practice/OrderSheet';
import { InsolvencyNotices } from './stock/Insolvency';
import { Gain, many, paise, pct, shares, signed, Virtual } from './practice/money';
import { useFunds, useHistory, useQuotes, useSafetySales, type SafetySale } from './practice/usePractice';
import { PracticeTaxYear } from './tax/TaxYear';
import './practice.css';

const day = (at: string | number) => new Date(typeof at === 'number' ? at * 1000 : at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const rupees = (v: number) => fmtRupees(v, 0);
const SHOWN = 10, TRADES_SHOWN = 15;
/** "on 18 Dec 2026", or "from 17 Dec 2026 to 18 Dec 2026" when the funds aren't all at the same day. */
const navDays = (d: { from: string; to: string }) => d.from === d.to ? `on ${fmtDate(d.to)}` : `from ${fmtDate(d.from)} to ${fmtDate(d.to)}`;

export function PaperTradingPage() {
  const late = useLate();
  const params = useSearchParams();
  const { portfolio: p, update, reset, current } = usePaperPortfolio();
  const { sales, came, splitOff, check, dismiss, seen, clear } = useSafetySales();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fundDraft, setFundDraft] = useState<FundDraft | null>(null);
  const [asking, setAsking] = useState(false);
  const [noteOf, setNoteOf] = useState<string | null>(null);
  const [saleOf, setSaleOf] = useState<number | null>(null);

  // A link such as /paper-trading?s=INFY&q=8, or ?fund=120716, opens that order. `closed` keeps it shut while the address catches up.
  const query = params?.toString() ?? '';
  const [closed, setClosed] = useState<string | null>(null);
  if (closed !== null && closed !== query) setClosed(null);
  const linked = query && closed === null ? practiceParams(new URLSearchParams(query)) : null;
  const order = draft ?? (linked && !fundDraft ? newDraft('BUY', linked.symbol, linked.qty) : null);
  const linkedFund = query && closed === null && !linked ? practiceFund(new URLSearchParams(query)) : null;
  const fundOrder = fundDraft ?? (linkedFund !== null && !draft ? newFundDraft('BUY', linkedFund) : null);
  // ?why=INFY, from What changed, opens the note on that holding.
  const linkedNote = query && closed === null && !linked && linkedFund === null ? new URLSearchParams(query).get('why')?.toUpperCase() : undefined;
  const noted = p?.positions.find(x => x.symbol === (noteOf ?? (draft || fundDraft ? undefined : linkedNote)));
  const leave = () => { if (query) { setClosed(query); window.history.replaceState(null, '', '/paper-trading'); } };
  const close = () => {
    setDraft(null);
    setFundDraft(null);
    leave();
    // The browser gives focus back to what opened the order; after a first order that button is gone.
    setTimeout(() => { if (document.activeElement === document.body) document.getElementById('content')?.focus({ preventScroll: true }); });
  };

  const wanted = [...(p?.positions ?? []).map(x => x.symbol), ...(!p || order?.step === 'pick' ? STARTERS.map(s => s.symbol) : []), ...(order?.symbol ? [order.symbol] : [])];
  const { quotes, offline, retry } = useQuotes(wanted, check);
  const [historyTry, setHistoryTry] = useState(0);
  // Funds sold since are asked for too: the value by day needs them.
  const { funds, retry: retryFunds } = useFunds([...(p?.funds ?? []), ...(p?.fundTrades ?? [])].map(f => f.code).concat(fundOrder?.code ?? []));
  const history = useHistory(p, historyTry, funds);
  const again = useCallback(() => { retry(); setHistoryTry(n => n + 1); }, [retry]);

  // The figures behind each note, and for the company being ordered.
  const { readings, retry: readAgain } = useReadings([...(p?.positions ?? []).filter(x => readNote(x.note)).slice(0, NOTES_CHECKED).map(x => x.symbol), ...(order?.symbol && !quotes[order.symbol]?.etf && (quotes[order.symbol] || offline) ? [order.symbol] : []), ...(noted ? [noted.symbol] : [])]);

  const prices = Object.fromEntries(Object.entries(quotes).map(([s, q]) => [s, q?.price ?? null]));
  const waiting = !!p && !offline && p.positions.some(x => quotes[x.symbol] === undefined);
  const quoted = noted ? quotes[noted.symbol] : undefined;
  const notedLook = p && noted ? lookAtHolding(p, noted, quoted?.price, dayOf(quoted?.price_at ?? quoted?.updated_at), history.nifty, readings[noted.symbol]) : null;
  const sale = p?.trades.find(t => t.id === saleOf);
  const saleLook = p && sale ? lookAtSale(p, sale, history.nifty) : null;
  const buyMore = () => setDraft(newDraft('BUY', null));
  const buyFund = () => setFundDraft(newFundDraft('BUY', null));
  const navs = p ? fundsAsOf(p) : null;
  const asOf = pricesTaken((p?.positions ?? []).map(x => ({ updated_at: quotes[x.symbol]?.updated_at ?? null, price_at: quotes[x.symbol]?.price_at })));

  return (
    <>
      <PageHeader title="Practice" sub={p ? (asOf ? `Real prices from the ${asOf}, with virtual money.${late ? ' Orders fill at those prices.' : ''}`.replace(/the (\d)/, '$1') : 'Real prices, virtual money. Saved in this browser.') + (navs ? ` Funds are at their value ${navDays(navs)}.` : '') : 'What it’s like to buy a share or a fund, with nothing to lose.'}
        action={p ? <div className="nx-row pt-wide"><Button onClick={buyFund}>Buy a fund</Button><Button variant="primary" disabled={offline} onClick={buyMore}>Buy with virtual money</Button></div> : undefined} />
      <div className="nx-stack pt">
        <InsolvencyNotices stocks={(p?.positions ?? []).map(x => quotes[x.symbol])} />
        {came.length ? <CameNotice came={came} onClose={seen} /> : null}
        {splitOff.map(x => <Card key={x.symbol + x.exDate} className="pt-notice" role="status"><Icon name="info" /><p>{x.name ?? x.symbol} changed its shares on {fmtDate(x.exDate)} in a way Practice can’t copy, such as splitting off a business. Its price may have dropped for that reason, so its safety sale is paused.</p></Card>)}
        {sales.map(s => <SafetySaleNotice key={s.trade.id} sale={s} onClose={() => dismiss(s.trade.id)} />)}
        {offline ? <Card><ErrorState title="Prices aren’t loading" onRetry={again}>{p ? 'So share orders and safety sales are paused. Your portfolio is saved.' : 'You can place a practice order once they’re back.'}</ErrorState></Card> : null}
        {p ? (
          <>
            {offline ? null : <DueNotes p={p} readings={readings} onNote={setNoteOf} />}
            <div className="pt-top">
              <Total p={p} prices={prices} waiting={waiting} history={history} />
              <Habits p={p} prices={prices} />
            </div>
            <Holdings p={p} quotes={quotes} offline={offline} readings={readings} onNote={setNoteOf} onOrder={(side, symbol) => setDraft(newDraft(side, symbol))} onFund={(side, code) => setFundDraft(newFundDraft(side, code))} onBuy={buyMore} />
            <Fold label="Tax this year, if it were real"><PracticeTaxYear p={p} prices={prices} waiting={waiting} /></Fold>
            <Card>
              <Sales p={p} onLook={setSaleOf} />
              <Trades p={p} />
              <HowItWorks />
              <Button variant="quiet" size="sm" className="pt-reset" onClick={() => setAsking(true)}>Start again with {fmtRupees(START_CASH)}</Button>
            </Card>
          </>
        ) : <FirstTime quotes={quotes} offline={offline} onPick={s => setDraft(newDraft('BUY', s))} onSearch={buyMore} onFund={buyFund} />}
        <p className="pt-lesson">Thinking of real money? <Link href="/first-order" className="nx-text-link">Rehearse a broker’s order screen</Link> first.</p>
      </div>
      <div className="nx-footbar pt-bar"><Button onClick={buyFund}>Buy a fund</Button><Button variant="primary" disabled={offline} onClick={buyMore}>Buy with virtual money</Button></div>

      <OrderSheet draft={order} onDraft={setDraft} onClose={close} quotes={quotes} offline={offline} onRetry={again} portfolio={p} reading={order?.symbol ? readings[order.symbol] : undefined} onReadAgain={readAgain} nifty={history.nifty}
        onPlace={place => {
          const r = place(current(), new Date());
          if (!r.ok) return { error: r.error };
          update(r.portfolio);
          return { trade: r.trade };
        }} />
      <FundOrderSheet draft={fundOrder} onDraft={setFundDraft} onClose={close} quotes={funds} onRetry={retryFunds} portfolio={p}
        onPlace={place => {
          const r = place(current(), new Date());
          if (!r.ok) return { error: r.error };
          update(r.portfolio);
          return { trade: r.trade };
        }} />
      <Dialog open={!!noted} onClose={() => { setNoteOf(null); leave(); }} kind="sheet" title={noted ? `Why I bought ${noted.name ?? noted.symbol}` : ''}>
        {noted ? <HoldingNote key={noted.symbol} symbol={noted.symbol} note={readNote(noted.note)} reading={readings[noted.symbol]} gainPct={gainOf(noted, prices[noted.symbol])} boughtOn={noted.openedAt} onRetry={readAgain} look={notedLook ? <LookBack look={notedLook} /> : undefined}
          onSave={(n, said) => { update(setNote(current(), noted.symbol, n)); toast(said); }} /> : null}
      </Dialog>
      <Dialog open={!!sale} onClose={() => setSaleOf(null)} kind="sheet" title={sale ? `Looking back: ${soldName(p!, sale)}` : ''}>
        {sale ? <SaleReview t={sale} look={saleLook} loading={history.nifty === undefined} /> : null}
      </Dialog>
      <Dialog open={asking} onClose={() => setAsking(false)} title={`Start again with ${fmtRupees(START_CASH)}?`}
        foot={<><Button onClick={() => setAsking(false)}>Keep my portfolio</Button><Button variant="primary" onClick={() => { reset(); clear(); setAsking(false); }}>Clear and start again</Button></>}>
        <p className="nx-prose">Your practice holdings and trades will be cleared. This can’t be undone.</p>
      </Dialog>
    </>
  );
}

const gainOf = (x: Position, price: number | null | undefined) => price == null ? null : (price / x.avgCost - 1) * 100;
const { lessons: LESSONS } = START_OUTLINE;
const buying = LESSONS.findIndex(l => l.id === 'buying');

function FirstTime({ quotes, offline, onPick, onSearch, onFund }: { quotes: Parameters<typeof Starters>[0]['quotes']; offline: boolean; onPick: (s: string) => void; onSearch: () => void; onFund: () => void }) {
  const planned = !!useGoals().state?.goals.length;
  return (
    <div className="pt-first">
      <Card tone="brass">
        <Virtual />
        <h2 className="pt-total nx-num">{fmtRupees(START_CASH)}</h2>
        <p className="nx-prose">Yours to practise with. Real prices, real charges, nothing to lose.</p>
        {buying >= 0 ? <p className="pt-lesson">New to this? <Link href={lessonHref(LESSONS[buying].id)} className="nx-text-link">Lesson {buying + 1}: {LESSONS[buying].title}</Link> ({LESSONS[buying].minutes} min)</p> : null}
      </Card>
      <Card>
        <SectionHeader title="Try one of these" sub="Well-known names to learn on, not picks." />
        <Starters quotes={quotes} offline={offline} onPick={onPick} />
        <div className="pt-search nx-stack"><Button icon="search" block onClick={onSearch}>Search any company</Button><Button icon="search" block onClick={onFund}>Choose a mutual fund instead</Button></div>
        <p className="pt-lesson">{planned ? <>You have a plan. <Link href="/invest" className="nx-text-link">Open it</Link> to practise all of it at once.</> : <>Have an amount in mind? <Link href="/invest" className="nx-text-link">Make a plan</Link> and practise all of it at once.</>}</p>
      </Card>
      <HowItWorks />
    </div>
  );
}

function SafetySaleNotice({ sale: { trade: t, name }, onClose }: { sale: SafetySale; onClose: () => void }) {
  return (
    <Card tone="alert" role="status" className="pt-notice">
      <Icon name="alert" />
      <p>{name} fell to your limit, so {many(t.qty, t.etf)} {t.qty === 1 ? 'was' : 'were'} sold at {fmtRupees(t.price)}: <strong className="nx-num">{signed(t.pnl ?? 0)}</strong> after charges.</p>
      <IconButton icon="close" label={`Dismiss the ${name} safety sale`} onClick={onClose} />
    </Card>
  );
}

/** "10 shares of X became 20", "₹60 of dividends from X": in words, one line each. */
function cameText(a: Applied): string {
  const name = a.name ?? a.symbol, now = a.before + a.added;
  const grew = a.shares ? `${shares(a.before)} of ${name} became ${now.toLocaleString('en-IN')}${a.part ? `, and the part share left over was paid in cash` : ''}` : '';
  const paid = a.dividend ? `${name} paid ${paise(a.before * a.dividend)} in dividends` : '';
  return [grew, paid].filter(Boolean).join('. ');
}

function CameNotice({ came, onClose }: { came: Applied[]; onClose: () => void }) {
  return (
    <Card role="status" className="pt-notice">
      <Icon name="info" />
      <div>
        {came.map(a => <p key={a.symbol + a.exDate}><strong>{cameText(a)}.</strong> <span className="nx-note">{fmtDate(a.exDate)}</span></p>)}
        <p className="nx-note">{came.some(a => a.shares) ? 'After a split or bonus each share is worth less, so the holding is worth the same. ' : ''}{came.some(a => a.dividend) ? 'The price usually drops by about the dividend, so it isn’t extra money.' : ''}</p>
      </div>
      <IconButton icon="close" label="Dismiss" onClick={onClose} />
    </Card>
  );
}

function Total({ p, prices, waiting, history }: { p: Portfolio; prices: Record<string, number | null>; waiting: boolean; history: ReturnType<typeof useHistory> }) {
  const v = valuation(p, prices);
  const part = v.total === null ? pricedTotal(p, prices) : null;
  const names = part?.without.map(x => x.name ?? x.symbol) ?? [];
  return (
    <Card aria-label="Your practice portfolio">
      <div className="pt-headline"><Virtual /></div>
      {waiting ? <Loading what="prices"><Skeleton w={190} h={38} /><p className="nx-note">Getting prices…</p></Loading> : (
        <>
          <p className="pt-total nx-num">{rupees(v.total ?? part!.total)}</p>
          {v.total !== null ? <p className="pt-since"><Gain value={v.total - p.startCash} percent={v.returnPct} /> in total since {day(p.startedAt)}</p>
            : <p className="nx-note">{names.length === p.positions.length ? `${p.funds?.length ? 'Cash and funds' : 'Cash'} only. ${names.length === 1 ? (p.positions[0].etf ? 'Your ETF has' : 'Your shares in one company have') : 'Your shares have'} no price yet.` : `Without ${names.length > 3 ? `${names.length} holdings` : names.join(', ')}: no price yet.`}</p>}
        </>
      )}
      <Benchmark p={p} mine={v.returnPct} history={history} />
      {history.byDay.length >= 2 ? <ValueChart days={history.byDay} funds={!!p.fundTrades?.length} /> : history.loading && charted(p) ? <div className="pt-chart"><Skeleton h={300} /></div> : null}
      <div className="pt-stats">
        <StatGrid>
          <Stat label="Cash" value={rupees(p.cash)} />
          {p.positions.length || !p.funds?.length ? <Stat label={p.positions.some(x => x.etf) ? 'Shares and ETFs you own' : 'Shares you own'} value={waiting ? <Skeleton w={80} h={22} /> : v.market === null ? 'Not all priced' : rupees(v.market - v.funds)} note={v.market !== null && p.positions.length ? <><Gain value={v.market - v.funds - paidForShares(p)} /> since you bought</> : undefined} /> : null}
          {p.funds?.length ? <Stat label="Funds you own" value={rupees(v.funds)} note={<><Gain value={v.funds - p.funds.reduce((s, f) => s + f.cost, 0)} /> since you bought</>} /> : null}
          <Stat label="Made on sales" value={[...p.trades, ...(p.fundTrades ?? [])].some(t => t.side === 'SELL') ? <Gain value={v.realised} /> : 'No sales yet'} />
          {dividendsOf(p) ? <Stat label="Dividends received" value={rupees(dividendsOf(p))} /> : null}
          <Stat label="Charges paid" value={rupees(v.charges)} />
        </StatGrid>
      </div>
    </Card>
  );
}

/** Long enough since the start for the chart to have two days, so its place is kept while it loads. */
const charted = (p: Portfolio) => p.trades.length + (p.fundTrades?.length ?? 0) > 0 && new Date().getTime() - Date.parse(p.startedAt) > 5 * 86_400_000;

const paidForShares = (p: Portfolio) => p.positions.reduce((s, x) => s + x.qty * x.avgCost, 0);

function Benchmark({ p, mine, history }: { p: Portfolio; mine: number | null; history: ReturnType<typeof useHistory> }) {
  const late = useLate();
  const tip = <InfoTip term="NIFTY 50">The 50 largest companies on NSE. If a fund that simply follows them does better than you, that’s worth knowing.</InfoTip>;
  if (history.loading) return <p className="pt-nifty"><Skeleton h={40} /></p>;
  if (history.failed) return <p className="pt-nifty">The comparison with NIFTY 50 didn’t load.</p>;
  if (history.benchmark === null) return <p className="pt-nifty">Compare with the market once {late ? 'prices from after your first order are shown here' : 'the next trading day closes'}.{tip}</p>;
  const { funds } = p;
  if (funds?.length && !history.sameDay) return <p className="pt-nifty">Compare with the market once your funds have a value from after you started. They get one each trading day, at night.{tip}</p>;
  const market = history.sameDay?.nifty ?? history.benchmark;
  const own = history.sameDay?.mine ?? mine;
  const ahead = own === null ? null : own - market;
  const points = ahead === null ? '' : Math.abs(ahead).toFixed(1);
  const level = 'You’re level with it.', up = `You’re ${points} points ahead.`, down = `It did better by ${points} points. Most people find this hard to beat.`;
  return (
    <p className="pt-nifty">
      {history.sameDay ? <>Up to {fmtDate(history.sameDay.day)}, the last day we can value everything you own, you did {pct(history.sameDay.mine)} and NIFTY 50 did {pct(market)}.</> : <>NIFTY 50 did {pct(market)} in the same time.</>}{tip}{' '}
      {ahead === null ? null : points === '0.0' ? level : ahead > 0 ? up : down}
    </p>
  );
}

function ValueChart({ days, funds }: { days: DayValue[]; funds: boolean }) {
  const first = days[0], last = days[days.length - 1];
  const nifty = days.some(d => d.nifty !== null);
  const summary = `Your practice portfolio went from ${rupees(first.value)} on ${day(first.t)} to ${rupees(last.value)} on ${day(last.t)}, ${pct((last.value / first.value - 1) * 100)}.`
    + (nifty && last.nifty !== null && first.nifty ? ` The same money in NIFTY 50 would be ${rupees(last.nifty)}, ${pct((last.nifty / first.nifty - 1) * 100)}.` : '');
  return (
    <div className="pt-chart">
      <LineChart height={220} x={days.map(d => d.t)} formatX={v => day(v as number)} format={rupees} summary={summary}
        series={[{ label: 'You', values: days.map(d => d.value) }, ...(nifty ? [{ label: 'Same money in NIFTY 50', values: days.map(d => d.nifty) }] : [])]} />
      {funds ? <p className="nx-note">Funds move here once a week and at their latest value, as those are the values we keep.</p> : null}
      <Disclosure summary="Show as table">
        <Table caption="Value at each day’s close" phone="scroll" rows={[...days].reverse()} rowKey={d => String(d.t)} tall={days.length > 12}
          columns={[
            { key: 'day', label: 'Day', cell: d => d === first ? `${day(d.t)}, first trade` : day(d.t) },
            { key: 'you', label: 'You', num: true, cell: d => rupees(d.value) },
            { key: 'nifty', label: 'NIFTY 50', num: true, cell: d => d.nifty === null ? 'Not known' : rupees(d.nifty) },
          ]} />
      </Disclosure>
    </div>
  );
}

/** The habits in this page's words; what counts as done comes from habits() in lib/paper.ts. */
const HABITS: Record<string, { title: string; how: string }> = {
  'first-trade': { title: 'First trade', how: 'Buy your first shares.' },
  stops: { title: 'Set a safety sale', how: 'Give every company you own a price at which it’s sold for you.' },
  reasons: { title: 'Know your reasons', how: 'For every company you own, write down why you bought it and what would make you sell.' },
  diversify: { title: 'Spread out', how: 'When you next add a company, choose one from another sector, until you have 3 sectors. There’s no hurry.' },
  sizing: { title: 'No single bet', how: `By the time you own 4 companies, have none over ${MAX_WEIGHT}% of the portfolio.` },
  patience: { title: 'Be patient', how: `Keep one company or fund for ${HOLD_DAYS} days.` },
};

function Habit({ m }: { m: Mission }) {
  const of = /^(\d+)\/(\d+)/.exec(m.progress);
  const text = m.done ? 'Done' : m.progress.replace(/^(\d+)\/(\d+)/, '$1 of $2').replace('with a stop', 'have a safety sale').replace(/^largest/, 'Largest is');
  return (
    <>
      <p>{HABITS[m.id]?.how ?? m.desc}</p>
      {!m.done && of && Number(of[2]) > 0 ? <ProgressBar value={Number(of[1])} max={Number(of[2])} label={HABITS[m.id]?.title ?? m.title} /> : null}
      <p className="nx-note">{text}</p>
    </>
  );
}

/** Both halves of a note: why, and what would change it. */
const knowsWhy = (x: Position) => { const n = readNote(x.note); return !!n && (n.reasons.length > 0 || !!n.words) && (n.sellIf.length > 0 || !!n.sellWords); };

function Habits({ p, prices }: { p: Portfolio; prices: Record<string, number | null> }) {
  const [open, setOpen] = useState(false);
  const all = habits(p, prices, new Date(), knowsWhy);
  const next = all.find(m => !m.done);
  const done = all.filter(m => m.done).length;
  return (
    <Card className="pt-habit">
      <p className="nx-note">{next ? `Next habit, ${done} of ${all.length} done` : `All ${all.length} habits done`}</p>
      <h2>{next ? HABITS[next.id]?.title ?? next.title : 'Keep going'}</h2>
      {next ? <Habit m={next} /> : <p>You’ve tried each habit once. Holding on through a bad month is the one worth repeating.</p>}
      <Button size="sm" onClick={() => setOpen(true)}>All {all.length} habits</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Practice habits" kind="sheet" words>
        <ul className="nx-list pt-habits">
          {all.map(m => <li key={m.id}><h3>{HABITS[m.id]?.title ?? m.title}{m.done ? <Icon name="check" size={18} /> : null}</h3><Habit m={m} /></li>)}
        </ul>
      </Dialog>
    </Card>
  );
}

/** The notes it is time to read again. Nothing shows when there are none, and reading one takes it off. */
function DueNotes({ p, readings, onNote }: { p: Portfolio; readings: Readings; onNote: (symbol: string) => void }) {
  const ready = p.positions.filter(x => { const n = readNote(x.note); return n && due(n, readings[x.symbol]?.facts.quarter ?? null, new Date()); });
  if (!ready.length) return null;
  return (
    <Card tone="brass" className="pt-due">
      <SectionHeader title="Time to look back" sub="Read what you were thinking when you bought, beside what has happened since. It takes a minute, and there’s nothing to buy or sell." />
      <ul className="nx-list">
        {ready.slice(0, 3).map(x => (
          <li key={x.symbol} className="nx-item">
            <span className="nx-item-name pt-two">{x.name ?? x.symbol}</span>
            <span className="nx-item-end"><Button size="sm" aria-label={`Look back at ${x.name ?? x.symbol}`} onClick={() => onNote(x.symbol)}>Look back</Button></span>
            <span className="nx-item-sub">First bought on {fmtDate(x.openedAt)}</span>
          </li>
        ))}
      </ul>
      {ready.length > 3 ? <p className="nx-note">And {ready.length - 3} more, marked under their names below.</p> : null}
    </Card>
  );
}

type Held = { is: 'shares'; x: Position } | { is: 'fund'; x: FundPosition };

/** Opens a holding's note, and says the shortest true thing about it. */
function NoteLink({ x, readings, price, onNote }: { x: Position; readings: Readings; price: number | null | undefined; onNote: (symbol: string) => void }) {
  const note = readNote(x.note), today = readings[x.symbol];
  const status = noteStatus(note && today ? review(note, today, gainOf(x, price)) : null);
  const again = note && due(note, today?.facts.quarter ?? null, new Date());
  const tone = /changed$/.test(status) ? 'look' : again ? 'due' : undefined;
  return (
    <button type="button" className="nt-open" data-tone={tone} onClick={() => onNote(x.symbol)}>
      {tone ? <Icon name={tone === 'look' ? 'alert' : 'info'} size={16} /> : null}
      {!note ? 'Write down why I bought it' : `${status}${again ? '. Time to read it again' : ''}`}<span className="nx-sr">: {x.name ?? x.symbol}</span>
    </button>
  );
}

function Holdings({ p, quotes, offline, readings, onNote, onOrder, onFund, onBuy }: {
  p: Portfolio; quotes: Parameters<typeof Starters>[0]['quotes']; offline: boolean; readings: Readings; onNote: (symbol: string) => void; onOrder: (side: 'BUY' | 'SELL', symbol: string) => void;
  onFund: (side: 'BUY' | 'SELL', code: number) => void; onBuy: () => void;
}) {
  const [all, setAll] = useState(false);
  const late = useLate();
  const held: Held[] = [...p.positions.map(x => ({ is: 'shares' as const, x })), ...(p.funds ?? []).map(x => ({ is: 'fund' as const, x }))];
  if (!held.length) return <Card><SectionHeader title="Holdings" /><EmptyState icon="practice" title="You don’t own anything right now" actions={<Button size="sm" onClick={onBuy}>Choose a company</Button>}>Your {rupees(p.cash)} of virtual cash is ready for the next company or fund.</EmptyState></Card>;
  const funds = !!p.funds?.length, etfs = p.positions.some(x => x.etf);
  const price = (h: Held) => h.is === 'fund' ? h.x.nav : quotes[h.x.symbol]?.price ?? null;
  const paid = (h: Held) => h.is === 'fund' ? h.x.cost : h.x.avgCost * h.x.qty;
  const worth = (h: Held) => { const now = price(h); return h.is === 'fund' ? fundWorth(h.x) : now === null ? null : now * h.x.qty; };
  const newer = !!late?.day && p.positions.some(x => boughtAfter(p, x.symbol, late.day!));
  const waiting = (h: Held) => h.is === 'shares' && quotes[h.x.symbol] === undefined && !offline;
  const name = (h: Held) => h.x.name ?? (h.is === 'shares' ? h.x.symbol : '');
  const rows = all ? held : held.slice(0, SHOWN);
  return (
    <Card>
      <SectionHeader title={`Holdings (${held.length})`} sub={funds ? 'Gains are before what selling would cost: charges on shares, and any exit load on funds.' : 'Gains are before the charges you’d pay to sell.'} action={<Virtual />} />
      {newer ? <p className="nx-note">Some of these shares were bought at newer prices than the ones shown here, so their gains say nothing until the prices catch up.</p> : null}
      <div className="pt-holdings">
        <Table<Held> caption="Practice holdings" flush rows={rows} rowKey={h => h.is === 'fund' ? `fund-${h.x.code}` : h.x.symbol}
          columns={[
            { key: 'name', label: funds ? 'Company or fund' : etfs ? 'Company or ETF' : 'Company', cell: h => <><Link href={h.is === 'fund' ? fundHref(h.x) : h.x.etf ? etfHref(h.x.symbol) : companyHref(h.x.symbol)} title={name(h)}><strong className="pt-two">{name(h)}</strong><small>{h.is === 'fund' ? h.x.category?.includes('Fund') ? h.x.category : ['Fund', h.x.category].filter(Boolean).join(', ') : [h.x.symbol, h.x.etf ? 'ETF' : h.x.sector].filter(Boolean).join(', ')}</small></Link>{h.is === 'shares' && !h.x.etf ? <NoteLink x={h.x} readings={readings} price={quotes[h.x.symbol]?.price} onNote={onNote} /> : null}</> },
            { key: 'qty', label: funds || etfs ? 'Shares or units' : 'Shares', num: true, cell: h => h.is === 'fund' ? h.x.units.toLocaleString('en-IN', { maximumFractionDigits: 3 }) : h.x.qty.toLocaleString('en-IN') },
            { key: 'paid', label: funds ? 'Paid for each' : 'Paid', num: true, cell: h => <Price value={h.is === 'fund' ? h.x.cost / h.x.units : h.x.avgCost} /> },
            { key: 'now', label: late ? (funds ? 'Price' : dated(late, 'Now', d => d, 'Price')) : 'Now', num: true, cell: h => waiting(h) ? <Skeleton w={64} /> : price(h) === null ? 'No price yet' : <><Price value={price(h)} />{h.is === 'fund' ? <small>{day(h.x.navDate)}</small> : null}</> },
            ...(funds ? [{ key: 'worth', label: 'Worth', num: true, cell: (h: Held) => worth(h) === null ? '–' : rupees(worth(h)!) }] : []),
            { key: 'gain', label: 'Gain', num: true, cell: h => { const now = worth(h); return now === null ? '–' : <Gain value={now - paid(h)} percent={(now / paid(h) - 1) * 100} />; } },
            ...(p.positions.length ? [{ key: 'stop', label: 'Safety sale', num: true, tip: <SafetyTip />, cell: (h: Held) => { if (h.is === 'fund') return <><span aria-hidden="true">–</span><span className="nx-sr">Only for shares</span></>; const s = stopPrice(h.x); return s === null ? 'None' : rupees(s); } }] : []),
            { key: 'act', label: '', cell: h => {
              const order = (side: 'BUY' | 'SELL') => (h.is === 'fund' ? onFund(side, h.x.code) : onOrder(side, h.x.symbol));
              const off = h.is === 'shares' && offline;
              return (
                <span className="pt-acts">
                  <Button size="sm" variant="quiet" disabled={off} aria-label={`Buy more ${name(h)}`} onClick={() => order('BUY')}>Buy more</Button>
                  <Button size="sm" disabled={off} aria-label={`Sell ${name(h)}`} onClick={() => order('SELL')}>Sell</Button>
                </span>
              );
            } },
          ]} />
      </div>
      {held.length > SHOWN ? <Button variant="quiet" size="sm" onClick={() => setAll(a => !a)}>{all ? `Show the first ${SHOWN}` : `Show all ${held.length}`}</Button> : null}
    </Card>
  );
}

function download(p: Portfolio) {
  const url = URL.createObjectURL(new Blob([tradesCsv(p.trades, p.fundTrades)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `stocksense-paper-trades-${new Date(Date.now() + 19_800_000).toISOString().slice(0, 10)}.csv`; // the date in India
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A sale keeps only the symbol; its name is known while some of it is held, or from the starters. */
const soldName = (p: Portfolio, t: Trade) => p.positions.find(x => x.symbol === t.symbol)?.name ?? STARTERS.find(s => s.symbol === t.symbol)?.name ?? t.symbol;

/** Every sale of shares, each opening the look back on it, and the counts once a few had a note. */
function Sales({ p, onLook }: { p: Portfolio; onLook: (id: number) => void }) {
  const [all, setAll] = useState(false);
  const sold = toLookBackOn(p.trades).reverse();
  if (!sold.length) return null;
  return (
    <Disclosure summary={<h2 className="pt-sum">Look back at your sales ({sold.length})</h2>}>
      <div className="nx-stack pt-record">
        <p className="nx-prose">What a sale made is one thing, and how well it was decided is another. Open one to see both.</p>
        <ul className="nx-list">
          {(all ? sold : sold.slice(0, SHOWN)).map(t => {
            const note = readNote(t.note);
            return (
              <li key={t.id}>
                <button type="button" className="nx-item pt-company" onClick={() => onLook(t.id)}>
                  <span style={{ minWidth: 0 }}><span className="nx-item-name pt-two">{soldName(p, t)}</span><span className="nx-item-sub">Sold {shares(t.qty)} on {day(t.at)}{t.reason === 'stop' ? ' by a safety sale' : ''}. {note?.reasons.length ? `You bought because: ${reasonWords(note.reasons)}` : note?.words ? 'In your own words' : 'No reason written down'}</span></span>
                  <span className="nx-item-end">{t.pnl === null ? null : <Gain value={t.pnl} />}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {sold.length > SHOWN ? <Button variant="quiet" size="sm" onClick={() => setAll(a => !a)}>{all ? `Show the latest ${SHOWN}` : `Show all ${sold.length}`}</Button> : null}
        <Record p={p} />
      </div>
    </Disclosure>
  );
}

function SaleReview({ t, look, loading }: { t: Trade; look: ReturnType<typeof lookAtSale>; loading: boolean }) {
  const note = readNote(t.note);
  return (
    <div className="nx-stack">
      <p className="nx-prose">You sold {shares(t.qty)} on {day(t.at)} at {fmtRupees(t.price)}{t.pnl === null ? '.' : <>: <Gain value={t.pnl} /> after charges.</>}</p>
      {note?.reasons.length ? <p className="nx-prose">Your {note.reasons.length === 1 ? 'reason' : 'reasons'} for buying: {reasonWords(note.reasons)}.</p> : null}
      {note?.words ? <blockquote className="nt-words">{note.words}</blockquote> : null}
      {look ? <LookBack look={look} /> : loading ? <Loading what="the days in between"><Skeleton h={20} /><Skeleton w="80%" h={20} /></Loading>
        : <p className="nx-note">Your trades no longer go back to when you bought these shares, so the two can’t be compared.</p>}
    </div>
  );
}

/** Their own closed sales that had a note: counts and rupees. Shown once there are a few. */
function Record({ p }: { p: Portfolio }) {
  const r = ownRecord(p.trades);
  if (!r) return null;
  const rows = (title: string, xs: RecordRow[]) => xs.length ? (
    <div>
      <h3>{title}</h3>
      <ul className="nx-list">{xs.map(x => <li key={x.label} className="nx-item"><span className="nx-item-name">{x.label}</span><span className="nx-item-end"><Gain value={x.total} /></span><span className="nx-item-sub">{x.count === 1 ? `1 sale, ${x.made ? 'which made money' : 'which didn’t make money'}` : `${x.count} sales, ${x.made} made money`}</span></li>)}</ul>
    </div>
  ) : null;
  return (
    <>
        <p className="nx-prose"><strong>Together.</strong> Of {r.count} sales with a note, {r.made} made money after charges: <Gain value={r.total} /></p>
        <p className="nx-prose">{r.note}</p>
        {rows('Why you sold', r.sales)}
        {rows('Why you had bought', r.reasons)}
        <p className="nx-note">Rupees are after charges. A sale counts under every reason you gave for buying, so those can add up to more than the total.</p>
    </>
  );
}

function Trades({ p }: { p: Portfolio }) {
  // Newest first, shares and funds together: their ids come from one count.
  const recent = [...p.trades, ...(p.fundTrades ?? [])].sort((a, b) => b.id - a.id).slice(0, TRADES_SHOWN);
  const isFund = (t: Trade | FundTrade): t is FundTrade => 'units' in t;
  const when = (at: string) => new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  return (
    <Disclosure summary={<h2 className="pt-sum">Trades ({tradeCount(p)})</h2>}>
      <Table caption="Your latest practice trades" rows={recent} rowKey={t => String(t.id)}
        columns={[
          { key: 'what', label: 'Order', cell: t => <><strong className="pt-two">{t.side === 'BUY' ? 'Bought' : 'Sold'} {isFund(t) ? `${units(t.units)} of ${t.name}` : `${t.qty.toLocaleString('en-IN')} ${t.symbol}`}</strong>{!isFund(t) && t.reason === 'stop' ? <> <Badge tone="alert">Safety sale</Badge></> : null}<small>{when(t.at)}</small></> },
          { key: 'price', label: 'Price', num: true, cell: t => isFund(t) ? <><Price value={t.nav} /><small>{fmtDate(t.navDate)}</small></> : <><Price value={t.price} />{t.sharesDay && t.priceDay ? <small>{fmtDate(t.priceDay)}</small> : null}</> },
          { key: 'charges', label: 'Charges', num: true, cell: t => <Price value={t.charges} /> },
          { key: 'made', label: 'Made after charges', num: true, cell: t => t.pnl === null ? '–' : <Gain value={t.pnl} /> },
        ]} />
      {p.applied?.length ? <div className="nx-prose"><h3>Free shares, splits and dividends</h3><ul>{[...p.applied].reverse().map(a => <li key={a.symbol + a.exDate}>{fmtDate(a.exDate)}: {cameText(a)}.</li>)}</ul></div> : null}
      <div className="nx-row nx-wrap pt-csv">
        <Button size="sm" onClick={() => download(p)}>Download all trades (CSV)</Button>
        <span className="nx-note">{tradeCount(p) > recent.length ? `Showing the latest ${recent.length} of ${tradeCount(p)}. ` : ''}The last {MAX_TRADES} are kept.</span>
      </div>
    </Disclosure>
  );
}

function HowItWorks() {
  const late = useLate();
  return (
    <Disclosure summary={<h2 className="pt-sum">How this works</h2>}>
      <div className="nx-stack nx-prose">
        <p><strong>The price.</strong> {late ? `Share orders fill at the closing price shown${late.day ? `, now that of ${longDay(late.day)}` : ''}: this site shows prices at least ${LAG_DAYS} days late, so an order today is one you could have placed then.` : 'Share orders use the latest price StockSense has. Outside market hours that is the last close.'} A real order fills at whatever the price is at that moment.</p>
        {late ? <p><strong>What follows from that.</strong> What you own, your gains and the comparison with NIFTY 50 move with those older prices, one trading day at a time. Splits, bonuses and dividends arrive on their real dates.</p> : null}
        <p><strong>Safety sales.</strong> They are checked each time prices arrive while this page is open{late ? '' : ', about once a minute'}. After a sudden fall the sale can happen below your limit, as it can in a real market.</p>
        <p><strong>Dividends, bonuses and splits.</strong> Added on the ex-date to the shares you held before it. Real dividends reach your bank a few weeks later and are taxed with your income; that tax isn’t counted here. If a company splits off a business or offers new shares at a lower price, Practice can’t copy it.</p>
        <p><strong>Charges.</strong> An estimate for buying shares and keeping them past the day, with a broker that charges no brokerage.</p>
        <p><strong>Tax.</strong> Shown when you sell and under “Tax this year”, never taken from your practice cash. A broker doesn’t take it from a real sale either: you’d pay it yourself later.</p>
        <h3>Mutual funds</h3>
        <FundsLeftOut />
        <p><strong>Where it’s kept.</strong> In this browser only. Clearing its data clears your practice portfolio.</p>
      </div>
    </Disclosure>
  );
}
