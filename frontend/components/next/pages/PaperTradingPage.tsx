'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { fmtRupees } from '@/lib/api';
import { practiceParams } from '@/lib/checklist';
import { companyHref } from '@/lib/company';
import { LESSONS, lessonQuery } from '@/lib/course';
import { pricesTaken } from '@/lib/indices';
import {
  HOLD_DAYS, MAX_TRADES, MAX_WEIGHT, missions, pricedTotal, START_CASH, STARTERS, stopPrice, tradesCsv, valuation,
  type DayValue, type Mission, type Portfolio, type Position,
} from '@/lib/paper';
import { usePaperPortfolio } from '@/lib/paperStore';
import { PageHeader } from '../shell/Shell';
import { Badge } from '../ui/Badge';
import { Button, IconButton } from '../ui/Button';
import { Card, SectionHeader } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Disclosure } from '../ui/Disclosure';
import { Icon } from '../ui/Icon';
import { LineChart } from '../ui/LineChart';
import { ProgressBar } from '../ui/Meter';
import { Price } from '../ui/Price';
import { Stat, StatGrid } from '../ui/Stat';
import { EmptyState, ErrorState, Loading, Skeleton } from '../ui/State';
import { Table } from '../ui/Table';
import { InfoTip } from '../ui/Tooltip';
import { newDraft, OrderSheet, SafetyTip, Starters, type Draft } from './practice/OrderSheet';
import { Gain, pct, shares, signed, Virtual } from './practice/money';
import { useHistory, useQuotes, useSafetySales, type SafetySale } from './practice/usePractice';
import './practice.css';

const day = (at: string | number) => new Date(typeof at === 'number' ? at * 1000 : at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const rupees = (v: number) => fmtRupees(v, 0);
const SHOWN = 10, TRADES_SHOWN = 15;

export function PaperTradingPage() {
  const params = useSearchParams();
  const { portfolio: p, update, reset, current } = usePaperPortfolio();
  const { sales, check, dismiss, clear } = useSafetySales();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [asking, setAsking] = useState(false);

  // A link such as /paper-trading?s=INFY&q=8 opens that order. `closed` keeps it shut while the address catches up.
  const query = params?.toString() ?? '';
  const [closed, setClosed] = useState<string | null>(null);
  if (closed !== null && closed !== query) setClosed(null);
  const linked = query && closed === null ? practiceParams(new URLSearchParams(query)) : null;
  const order = draft ?? (linked ? newDraft('BUY', linked.symbol, linked.qty) : null);
  const close = () => {
    setDraft(null);
    if (query) { setClosed(query); window.history.replaceState(null, '', '/paper-trading'); }
    // The browser gives focus back to what opened the order; after a first order that button is gone.
    setTimeout(() => { if (document.activeElement === document.body) document.getElementById('content')?.focus({ preventScroll: true }); });
  };

  const wanted = [...(p?.positions ?? []).map(x => x.symbol), ...(!p || order?.step === 'pick' ? STARTERS.map(s => s.symbol) : []), ...(order?.symbol ? [order.symbol] : [])];
  const { quotes, offline, retry } = useQuotes(wanted, check);
  const [historyTry, setHistoryTry] = useState(0);
  const history = useHistory(p, historyTry);
  const again = useCallback(() => { retry(); setHistoryTry(n => n + 1); }, [retry]);

  const prices = Object.fromEntries(Object.entries(quotes).map(([s, q]) => [s, q?.price ?? null]));
  const waiting = !!p && !offline && p.positions.some(x => quotes[x.symbol] === undefined);
  const buyMore = () => setDraft(newDraft('BUY', null));
  const asOf = pricesTaken((p?.positions ?? []).map(x => ({ updated_at: quotes[x.symbol]?.updated_at ?? null, price_at: quotes[x.symbol]?.price_at })));

  return (
    <>
      <PageHeader title="Practice" sub={p ? asOf ? `Real prices from the ${asOf}, with virtual money.`.replace(/the (\d)/, '$1') : 'Real prices, virtual money. Saved in this browser.' : 'What it’s like to buy a share, with nothing to lose.'}
        action={p ? <Button variant="primary" className="pt-wide" disabled={offline} onClick={buyMore}>Buy with virtual money</Button> : undefined} />
      <div className="nx-stack pt">
        {sales.map(s => <SafetySaleNotice key={s.trade.id} sale={s} onClose={() => dismiss(s.trade.id)} />)}
        {offline ? <Card><ErrorState title="Prices aren’t loading" onRetry={again}>{p ? 'So orders and safety sales are paused. Your portfolio is saved.' : 'You can place a practice order once they’re back.'}</ErrorState></Card> : null}
        {p ? (
          <>
            <div className="pt-top">
              <Total p={p} prices={prices} waiting={waiting} history={history} />
              <Habits p={p} prices={prices} />
            </div>
            <Holdings p={p} quotes={quotes} offline={offline} onOrder={(side, symbol) => setDraft(newDraft(side, symbol))} onBuy={buyMore} />
            <Card>
              <Trades p={p} />
              <HowItWorks />
              <Button variant="quiet" size="sm" className="pt-reset" onClick={() => setAsking(true)}>Start again with {fmtRupees(START_CASH)}</Button>
            </Card>
          </>
        ) : <FirstTime quotes={quotes} offline={offline} onPick={s => setDraft(newDraft('BUY', s))} onSearch={buyMore} />}
      </div>
      <div className="pt-bar"><Button variant="primary" block disabled={offline} onClick={buyMore}>Buy with virtual money</Button></div>

      <OrderSheet draft={order} onDraft={setDraft} onClose={close} quotes={quotes} offline={offline} onRetry={again} portfolio={p}
        onPlace={place => {
          const r = place(current(), new Date());
          if (!r.ok) return { error: r.error };
          update(r.portfolio);
          return { trade: r.trade };
        }} />
      <Dialog open={asking} onClose={() => setAsking(false)} title={`Start again with ${fmtRupees(START_CASH)}?`}
        foot={<><Button onClick={() => setAsking(false)}>Keep my portfolio</Button><Button variant="primary" onClick={() => { reset(); clear(); setAsking(false); }}>Clear and start again</Button></>}>
        <p className="nx-prose">Your practice holdings and trades will be cleared. This can’t be undone.</p>
      </Dialog>
    </>
  );
}

const buying = LESSONS.findIndex(l => l.id === 'buying');

function FirstTime({ quotes, offline, onPick, onSearch }: { quotes: Parameters<typeof Starters>[0]['quotes']; offline: boolean; onPick: (s: string) => void; onSearch: () => void }) {
  return (
    <div className="pt-first">
      <Card tone="brass">
        <Virtual />
        <h2 className="pt-total nx-num">{fmtRupees(START_CASH)}</h2>
        <p className="nx-prose">Yours to practise with. Real prices, real charges, nothing to lose.</p>
        {buying >= 0 ? <p className="pt-lesson">New to this? <Link href={`/course${lessonQuery(LESSONS[buying].id)}`} className="nx-text-link">Lesson {buying + 1}: {LESSONS[buying].title}</Link> ({LESSONS[buying].minutes} min)</p> : null}
      </Card>
      <Card>
        <SectionHeader title="Try one of these" sub="Well-known names to learn on, not picks." />
        <Starters quotes={quotes} offline={offline} onPick={onPick} />
        <div className="pt-search"><Button icon="search" block onClick={onSearch}>Search any company</Button></div>
      </Card>
      <HowItWorks />
    </div>
  );
}

function SafetySaleNotice({ sale: { trade: t, name }, onClose }: { sale: SafetySale; onClose: () => void }) {
  return (
    <Card tone="alert" role="status" className="pt-notice">
      <Icon name="alert" />
      <p>{name} fell to your limit, so {shares(t.qty)} {t.qty === 1 ? 'was' : 'were'} sold at {fmtRupees(t.price)}: <strong className="nx-num">{signed(t.pnl ?? 0)}</strong> after charges.</p>
      <IconButton icon="close" label={`Dismiss the ${name} safety sale`} onClick={onClose} />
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
            : <p className="nx-note">{names.length === p.positions.length ? `Cash only. ${names.length === 1 ? 'Your holding has' : 'Your holdings have'} no price yet.` : `Without ${names.length > 3 ? `${names.length} holdings` : names.join(', ')}: no price yet.`}</p>}
        </>
      )}
      <Benchmark mine={v.returnPct} history={history} />
      {history.byDay.length >= 2 ? <ValueChart days={history.byDay} /> : null}
      <div className="pt-stats">
        <StatGrid>
          <Stat label="Cash" value={rupees(p.cash)} />
          <Stat label="Shares you own" value={waiting ? <Skeleton w={80} h={22} /> : v.market === null ? 'Not all priced' : rupees(v.market)} note={v.unrealised !== null && p.positions.length ? <><Gain value={v.unrealised} /> since you bought</> : undefined} />
          <Stat label="Made on sales" value={p.trades.some(t => t.side === 'SELL') ? <Gain value={v.realised} /> : 'No sales yet'} />
          <Stat label="Charges paid" value={rupees(v.charges)} />
        </StatGrid>
      </div>
    </Card>
  );
}

function Benchmark({ mine, history }: { mine: number | null; history: ReturnType<typeof useHistory> }) {
  const tip = <InfoTip term="NIFTY 50">The 50 largest companies on NSE. If a fund that simply follows them does better than you, that’s worth knowing.</InfoTip>;
  if (history.loading) return <p className="pt-nifty"><Skeleton w="70%" /></p>;
  if (history.failed) return <p className="pt-nifty">The comparison with NIFTY 50 didn’t load.</p>;
  if (history.benchmark === null) return <p className="pt-nifty">Compare with the market once the next trading day closes.{tip}</p>;
  const ahead = mine === null ? null : mine - history.benchmark;
  const points = ahead === null ? '' : Math.abs(ahead).toFixed(1);
  return (
    <p className="pt-nifty">
      NIFTY 50 did {pct(history.benchmark)} in the same time.{tip}{' '}
      {ahead === null ? null : points === '0.0' ? 'You’re level with it.' : ahead > 0 ? `You’re ${points} points ahead.` : `It did better by ${points} points. Most people find this hard to beat.`}
    </p>
  );
}

function ValueChart({ days }: { days: DayValue[] }) {
  const first = days[0], last = days[days.length - 1];
  const nifty = days.some(d => d.nifty !== null);
  const summary = `Your practice portfolio went from ${rupees(first.value)} on ${day(first.t)} to ${rupees(last.value)} on ${day(last.t)}, ${pct((last.value / first.value - 1) * 100)}.`
    + (nifty && last.nifty !== null && first.nifty ? ` The same money in NIFTY 50 would be ${rupees(last.nifty)}, ${pct((last.nifty / first.nifty - 1) * 100)}.` : '');
  return (
    <div className="pt-chart">
      <LineChart height={220} x={days.map(d => d.t)} formatX={v => day(v as number)} format={rupees} summary={summary}
        series={[{ label: 'You', values: days.map(d => d.value) }, ...(nifty ? [{ label: 'Same money in NIFTY 50', values: days.map(d => d.nifty) }] : [])]} />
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

/** The habits in this page's words; what counts as done comes from missions() in lib/paper.ts. */
const HABITS: Record<string, { title: string; how: string }> = {
  'first-trade': { title: 'First trade', how: 'Buy your first shares.' },
  stops: { title: 'Set a safety sale', how: 'Give every company you own a price at which it’s sold for you.' },
  diversify: { title: 'Spread out', how: 'Own companies from 3 different sectors at once.' },
  sizing: { title: 'No single bet', how: `Own 4 or more companies, none over ${MAX_WEIGHT}% of the portfolio.` },
  patience: { title: 'Be patient', how: `Keep one company for ${HOLD_DAYS} days.` },
  close: { title: 'Finish a trade', how: 'Sell something and see what it made after charges.' },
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

function Habits({ p, prices }: { p: Portfolio; prices: Record<string, number | null> }) {
  const [open, setOpen] = useState(false);
  const all = missions(p, prices, new Date());
  const next = all.find(m => !m.done);
  const done = all.filter(m => m.done).length;
  return (
    <Card className="pt-habit">
      <p className="nx-note">{next ? `Next habit, ${done} of ${all.length} done` : `All ${all.length} habits done`}</p>
      <h2>{next ? HABITS[next.id]?.title ?? next.title : 'Keep going'}</h2>
      {next ? <Habit m={next} /> : <p>You’ve tried each habit once. Holding on through a bad month is the one worth repeating.</p>}
      <Button size="sm" onClick={() => setOpen(true)}>All {all.length} habits</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Practice habits" kind="sheet">
        <ul className="nx-list pt-habits">
          {all.map(m => <li key={m.id}><h3>{HABITS[m.id]?.title ?? m.title}{m.done ? <Icon name="check" size={18} /> : null}</h3><Habit m={m} /></li>)}
        </ul>
      </Dialog>
    </Card>
  );
}

function Holdings({ p, quotes, offline, onOrder, onBuy }: {
  p: Portfolio; quotes: Parameters<typeof Starters>[0]['quotes']; offline: boolean; onOrder: (side: 'BUY' | 'SELL', symbol: string) => void; onBuy: () => void;
}) {
  const [all, setAll] = useState(false);
  if (!p.positions.length) return <Card><SectionHeader title="Holdings" /><EmptyState icon="practice" title="You don’t own anything right now" actions={<Button size="sm" onClick={onBuy}>Choose a company</Button>}>Your {rupees(p.cash)} of virtual cash is ready for the next company.</EmptyState></Card>;
  const price = (x: Position) => quotes[x.symbol]?.price ?? null;
  const rows = all ? p.positions : p.positions.slice(0, SHOWN);
  return (
    <Card>
      <SectionHeader title={`Holdings (${p.positions.length})`} sub="Gains are before the charges you’d pay to sell." action={<Virtual />} />
      <div className="pt-holdings">
        <Table caption="Practice holdings" flush rows={rows} rowKey={x => x.symbol}
          columns={[
            { key: 'name', label: 'Company', cell: x => <Link href={companyHref(x.symbol)} title={x.name ?? undefined}><strong className="pt-two">{x.name ?? x.symbol}</strong><small>{[x.symbol, x.sector].filter(Boolean).join(', ')}</small></Link> },
            { key: 'qty', label: 'Shares', num: true, cell: x => x.qty.toLocaleString('en-IN') },
            { key: 'paid', label: 'Paid', num: true, cell: x => <Price value={x.avgCost} /> },
            { key: 'now', label: 'Now', num: true, cell: x => price(x) !== null ? <Price value={price(x)} /> : quotes[x.symbol] === undefined && !offline ? <Skeleton w={64} /> : 'No price yet' },
            { key: 'gain', label: 'Gain', num: true, cell: x => { const now = price(x); return now === null ? '–' : <Gain value={(now - x.avgCost) * x.qty} percent={(now / x.avgCost - 1) * 100} />; } },
            { key: 'stop', label: 'Safety sale', num: true, tip: <SafetyTip />, cell: x => { const s = stopPrice(x); return s === null ? 'None' : rupees(s); } },
            { key: 'act', label: '', cell: x => (
              <span className="pt-acts">
                <Button size="sm" variant="quiet" disabled={offline} aria-label={`Buy more ${x.name ?? x.symbol}`} onClick={() => onOrder('BUY', x.symbol)}>Buy more</Button>
                <Button size="sm" disabled={offline} aria-label={`Sell ${x.name ?? x.symbol}`} onClick={() => onOrder('SELL', x.symbol)}>Sell</Button>
              </span>
            ) },
          ]} />
      </div>
      {p.positions.length > SHOWN ? <Button variant="quiet" size="sm" onClick={() => setAll(a => !a)}>{all ? `Show the first ${SHOWN}` : `Show all ${p.positions.length}`}</Button> : null}
    </Card>
  );
}

function download(p: Portfolio) {
  const url = URL.createObjectURL(new Blob([tradesCsv(p.trades)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `stocksense-paper-trades-${new Date(Date.now() + 19_800_000).toISOString().slice(0, 10)}.csv`; // the date in India
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Trades({ p }: { p: Portfolio }) {
  const recent = p.trades.slice(-TRADES_SHOWN).reverse();
  const when = (at: string) => new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  return (
    <Disclosure summary={<h2 className="pt-sum">Trades ({p.trades.length})</h2>}>
      <Table caption="Your latest practice trades" rows={recent} rowKey={t => String(t.id)}
        columns={[
          { key: 'what', label: 'Order', cell: t => <><strong>{t.side === 'BUY' ? 'Bought' : 'Sold'} {t.qty.toLocaleString('en-IN')} {t.symbol}</strong>{t.reason === 'stop' ? <> <Badge tone="alert">Safety sale</Badge></> : null}<small>{when(t.at)}</small></> },
          { key: 'price', label: 'Price', num: true, cell: t => <Price value={t.price} /> },
          { key: 'charges', label: 'Charges', num: true, cell: t => <Price value={t.charges} /> },
          { key: 'made', label: 'Made after charges', num: true, cell: t => t.pnl === null ? '–' : <Gain value={t.pnl} /> },
        ]} />
      <div className="nx-row nx-wrap pt-csv">
        <Button size="sm" onClick={() => download(p)}>Download all trades (CSV)</Button>
        <span className="nx-note">{p.trades.length > recent.length ? `Showing the latest ${recent.length} of ${p.trades.length}. ` : ''}The last {MAX_TRADES} are kept.</span>
      </div>
    </Disclosure>
  );
}

function HowItWorks() {
  return (
    <Disclosure summary={<h2 className="pt-sum">How this works</h2>}>
      <div className="nx-stack nx-prose">
        <p><strong>The price.</strong> Orders use the latest price StockSense has. Outside market hours that is the last close. A real order fills at whatever the price is at that moment.</p>
        <p><strong>Safety sales.</strong> They are checked each time prices arrive while this page is open, about once a minute. After a sudden fall the sale can happen below your limit, as it can in a real market.</p>
        <p><strong>Charges.</strong> An estimate for buying shares and keeping them past the day, with a broker that charges no brokerage.</p>
        <p><strong>Where it’s kept.</strong> In this browser only. Clearing its data clears your practice portfolio.</p>
      </div>
    </Disclosure>
  );
}
