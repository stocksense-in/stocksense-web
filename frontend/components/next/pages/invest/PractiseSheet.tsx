'use client';
// "Practise this plan": every fund and share of the plan on one sheet, with what each costs and what stays in
// cash, then one press that places them all with virtual money. The sums are in lib/practicePlan.ts and the
// orders go through lib/paper.ts, like any other practice order.
import { useEffect, useRef, useState } from 'react';
import { apportion, basket, choose, STOCKS, type Mode, type Slice } from '@/lib/invest';
import type { FundSummary } from '@/lib/mf';
import { fmtDate } from '@/lib/dates';
import { PATHS } from '@/lib/nav';
import { charges, fundStamp, MIN_FUND_ORDER, newPortfolio, placeAll, pricedTotal, START_CASH, tradeCount, type Portfolio } from '@/lib/paper';
import { todayInIndia } from '@/lib/rules';
import { usePaperPortfolio } from '@/lib/paperStore';
import { fits, reviewPlan, scaled, totalOf, type Found, type Kept, type PlanLine, type Tools } from '@/lib/practicePlan';
import { longDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { pricedBy } from '@/lib/practiceActions';
import { Badge } from '../../ui/Badge';
import { Button, ButtonLink } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Disclosure } from '../../ui/Disclosure';
import { Facts } from '../../ui/Stat';
import { ErrorState, SkeletonRows } from '../../ui/State';
import { usePicks } from '../plan/FundSheet';
import { Choice, kindName, rupees } from '../plan/parts';
import { FundsLeftOut, units } from '../practice/fundWords';
import { navText, paise, Virtual } from '../practice/money';
import { usePlanStocks, type PlanStocks } from './usePlanStocks';

const tools: Tools = { apportion, basket, fee: v => charges('BUY', v, todayInIndia()).total, stamp: v => fundStamp(v, todayInIndia()) };
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

export function PractiseSheet({ open, onClose, ...rest }: { open: boolean; onClose: () => void } & Props) {
  // The sheet starts afresh each time it opens, from the plan as it is then.
  return open ? <Sheet onClose={onClose} {...rest} /> : null;
}

interface Props { slices: Slice[]; mode: Mode; answers: Pick<PlanStocks, 'risk' | 'years' | 'sectors'> }
type Where = 'mine' | 'fresh';

function Sheet({ onClose, slices, mode, answers }: { onClose: () => void } & Props) {
  const { portfolio, current, update } = usePaperPortfolio();
  const [step, setStep] = useState<'review' | 'clear' | 'done'>('review');
  const [picked, setPicked] = useState<Where | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [placed, setPlaced] = useState<{ funds: number; companies: number; cash: number } | null>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (step !== 'review') body.current?.focus(); }, [step]);

  // ── how much of it, and in which practice portfolio ──
  const whole = totalOf(slices);
  const cash = portfolio?.cash ?? START_CASH;
  const room = fits(slices, cash, MIN_FUND_ORDER, apportion);
  const short = whole > cash;
  const month = mode === 'monthly';
  // A monthly plan needs cash for the months after this one: a new portfolio for it holds a year of it.
  const fresh = month ? whole * 12 : whole;
  // Someone with no practice portfolio has nothing to lose by starting at the plan's own size.
  const where: Where = !short ? 'mine' : picked ?? (room > 0 && portfolio ? 'mine' : 'fresh');
  const size = where === 'fresh' ? whole : room;
  const mine = where === 'fresh' || !short ? slices : scaled(slices, size, apportion);

  // ── what each part goes into: the same fund the plan names, whatever the size ──
  const { picks, failed: fundsFailed, retry: retryFunds } = usePicks(slices.filter(s => s.asset !== 'stocks'));
  const inStocks = slices.find(s => s.asset === 'stocks')?.amount ?? 0;
  const stocks = usePlanStocks({ amount: inStocks, mode, ...answers });
  const found: Record<string, Found> = {};
  for (const s of slices) {
    if (s.asset === 'stocks') {
      found[STOCKS] = stocks.loading ? undefined : stocks.failed ? 'failed' : {
        companies: stocks.matches.map(({ stock: c }) => ({ symbol: c.symbol, name: c.name, sector: c.sector_label ?? c.sector, price: c.price, ...pricedBy(c) })),
        holdings: stocks.holdings, partial: stocks.partial, every: stocks.rhythm?.every,
      };
    } else {
      const list = picks?.[s.kind];
      const f = list && choose(list, s.amount)?.pick.fund as FundSummary | undefined; // the API sends the NAV with every fund
      found[s.kind] = picks === undefined ? undefined : list === null ? 'failed' : !f || !(f.nav > 0) ? 'none' : { code: f.code, name: f.name, category: f.category, nav: f.nav, navDate: f.nav_date, min: f.min_investment };
    }
  }
  const r = reviewPlan(mine, found, tools);
  const orders = r.orders.length;
  const nothing = r.failed && !r.loading && !orders;
  const after = (where === 'fresh' ? fresh : cash) - (r.total - r.kept);
  const retry = () => { if (fundsFailed) retryFunds(); if (stocks.failed || stocks.partial) stocks.retry(); };

  const place = () => {
    const now = new Date();
    const result = placeAll(where === 'fresh' ? newPortfolio(now, fresh) : current(), r.orders, now);
    if (!result.ok) { setFailed(result.error); setStep('review'); return; }
    update(result.portfolio);
    setPlaced({ funds: r.lines.filter(l => l.is === 'fund').length, companies: r.lines.filter(l => l.is === 'shares').length, cash: result.portfolio.cash });
    setStep('done');
  };
  const wipes = where === 'fresh' && portfolio !== null;

  const late = useLate();
  const title = step === 'done' ? 'Done' : step === 'clear' ? 'Clear your practice portfolio?' : month ? 'Practise one month of this plan' : 'Practise this plan';
  const foot = step === 'done' ? <><Button onClick={onClose}>Back to my plan</Button><ButtonLink variant="primary" href={PATHS.paper}>See it in Practice</ButtonLink></>
    : step === 'clear' ? <><Button onClick={() => setStep('review')}>Keep my portfolio</Button><Button variant="primary" onClick={place}>Clear it and place {count(orders, 'order')}</Button></>
    : <><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={r.loading || !orders} onClick={() => (wipes ? setStep('clear') : place())}>{r.loading ? 'Getting prices…' : !orders ? 'Nothing to place' : wipes ? 'Next' : `Place ${orders > 1 ? 'all ' : ''}${count(orders, 'practice order')}`}</Button></>;

  return (
    <Dialog open onClose={onClose} title={title} kind="sheet" foot={foot}>
      <div ref={body} tabIndex={-1} className="nx-stack pl-sheet iv-practise">
        {step === 'done' && placed ? <Done {...placed} month={month} /> : step === 'clear' && portfolio ? <Clear portfolio={portfolio} amount={fresh} /> : (
          <>
            <div><Virtual /></div>
            <p className="nx-prose">{month ? 'The first month’s orders' : 'Every part of the plan'}{late ? `, with shares at their closing prices${late.day ? ` of ${longDay(late.day)}` : ''} and funds at their newest value` : ', placed today at real prices'}. Nothing is bought for real.</p>
            {short ? <Size fresh={fresh} month={month} room={room} cash={cash} portfolio={portfolio} where={where} onPick={w => { setPicked(w); setFailed(null); }} /> : null}
            {nothing ? <ErrorState title="The funds and prices didn’t load" onRetry={retry}>Practice orders need them. Your plan and your practice portfolio are safe.</ErrorState>
              : r.failed ? <ErrorState title="Part of this didn’t load" onRetry={retry}>You can try again, or practise the rest: the money for the missing part stays in cash.</ErrorState> : null}
            {failed ? <p className="nx-error" role="alert">{failed}</p> : null}
            {nothing ? null : <Lines lines={r.lines} month={month} every={stocks.rhythm?.every ?? 1} />}
            {nothing ? null : r.loading ? <SkeletonRows rows={r.lines.length ? 2 : slices.length} what="the funds and prices" /> : (
              <section>
                <h3>Where the {rupees(size)} goes</h3>
                <Facts items={[
                  ...(r.funds ? [{ label: 'Into funds', value: paise(r.funds) }] : []),
                  ...(r.shares ? [{ label: 'Into shares', value: paise(r.shares) }] : []),
                  { label: 'Charges', value: paise(r.charges) },
                  { label: 'Stays in cash', value: paise(r.kept) },
                  { label: <strong>In all</strong>, value: <strong>{paise(r.total)}</strong> },
                ]} />
                <p className="nx-note">Your practice cash goes from {paise(where === 'fresh' ? fresh : cash)} to {paise(after)}.</p>
              </section>
            )}
            <Disclosure summary="What this leaves out">
              <FundsLeftOut />
              {inStocks > 0 ? <p>Shares are bought without a safety sale: a plan for years has to sit through falls. {month ? '' : 'What is left because only whole shares can be bought stays in cash.'}</p> : null}
              {month ? <p>Later months aren’t placed for you. Come back when the next one is due and practise it again, for as long as your practice cash lasts: the funds you hold are added to.</p> : null}
            </Disclosure>
          </>
        )}
      </div>
    </Dialog>
  );
}

/** The plan is larger than the practice cash: a smaller one, or a new portfolio of its own size. */
function Size({ fresh, month, room, cash, portfolio, where, onPick }: { fresh: number; month: boolean; room: number; cash: number; portfolio: Portfolio | null; where: Where; onPick: (w: Where) => void }) {
  const year = month ? ', enough for a year of it' : '';
  return (
    <section className="iv-size">
      <h3 id="practise-size">{month ? 'One month of this' : 'This plan'} is larger than your practice cash of {rupees(cash)}</h3>
      {room > 0 ? (
        <Choice<Where> labelledBy="practise-size" value={where} onChange={onPick} options={[
          { id: 'mine', label: `Practise it at ${rupees(room)}, in the same proportions` },
          { id: 'fresh', label: portfolio ? `Start a new practice portfolio with ${rupees(fresh)}${year}` : `Practise with ${rupees(fresh)} of virtual money${year}` },
        ]} />
      ) : <p>That’s too little to practise it smaller, so this starts a new practice portfolio with {rupees(fresh)}{year}.</p>}
      {where === 'fresh' && portfolio ? <p className="nx-note">This clears the practice portfolio you have. You’ll be asked once more first.</p> : null}
    </section>
  );
}

function Clear({ portfolio: p, amount }: { portfolio: Portfolio; amount: number }) {
  const holdings = p.positions.length + (p.funds?.length ?? 0);
  // Share prices aren't loaded here, so each holding counts at what was paid for it.
  const paid = pricedTotal(p, Object.fromEntries(p.positions.map(x => [x.symbol, x.avgCost]))).total;
  return (
    <>
      <p className="pt-say">Your {count(holdings, 'holding')}, {count(tradeCount(p), 'trade')} and cash, about <strong>{rupees(paid)}</strong> of virtual money in all, will be removed. This can’t be undone.</p>
      <p>A new practice portfolio starts with {rupees(amount)}, and this plan’s orders are placed in it.</p>
    </>
  );
}

const WHY: Record<Kept, (every: number) => string> = {
  failed: () => 'It didn’t load, so this stays in cash',
  none: () => 'Nothing passes the checks today, so this stays in cash',
  saving: every => `Saved up in cash: enough for one company every ${every} months`,
  'whole-shares': () => 'Stays in cash: only whole shares can be bought',
};

function Lines({ lines, month, every }: { lines: PlanLine[]; month: boolean; every: number }) {
  const late = useLate();
  if (!lines.length) return null;
  return (
    <ul className="nx-list iv-orders" aria-label={month ? 'This month’s orders' : 'Orders'}>
      {lines.map(l => {
        const name = l.is === 'fund' ? l.order.name : l.is === 'shares' ? l.order.name ?? l.order.symbol : l.why === 'whole-shares' ? 'Left over from the shares' : l.kind === STOCKS ? 'Shares you pick yourself' : kindName(l.kind);
        return (
          <li key={`${l.is}-${l.kind}-${l.is === 'shares' ? l.order.symbol : ''}`}>
            <span className="pl-part-name">{name}
              <small>{l.is === 'fund' ? `${kindName(l.kind)}: ${units(l.units)} at ${navText(l.order.nav)}, its value on ${fmtDate(l.order.navDate)}`
                : l.is === 'shares' ? `${count(l.order.qty, 'share')} at ${paise(l.order.price)}` : l.passed ? `Stays in cash: only ${l.passed.n} of ${l.passed.of} companies pass ${late ? 'at these prices' : 'today'}, and only whole shares can be bought` : WHY[l.why](every).replace(' today', late ? '' : ' today')}</small>
              {l.is === 'cash' && l.dear ? <small>One share of {l.dear.names.join(', ')} costs more than its part of {rupees(l.dear.each)}.</small> : null}
              {l.is === 'fund' && l.belowMin ? <small>{month ? `A one-time first purchase needs ${rupees(l.belowMin)} or more; a SIP can often start lower.` : `A real first purchase needs ${rupees(l.belowMin)} or more.`}</small> : null}
            </span>
            <span className="nx-item-end"><strong className="nx-num">{paise(l.amount)}</strong>{l.charges ? <small>with {paise(l.charges)} charges</small> : null}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Done({ funds, companies, cash, month }: { funds: number; companies: number; cash: number; month: boolean }) {
  const what = [funds ? count(funds, 'fund') : '', companies ? count(companies, 'company', 'companies') : ''].filter(Boolean).join(' and ');
  return (
    <div role="status" className="nx-stack">
      <p className="pt-say">{month ? 'The first month of your plan' : 'Your plan'} is in Practice: <strong>{what}</strong>, with {rupees(cash)} left in cash.</p>
      <p className="nx-prose">It will go up and down like the real thing. Funds get one new value each trading day, at night. {month ? 'Practise the next month when it’s due.' : 'Look at it after a bad week: how that feels is worth knowing before you use real money.'}</p>
      <div><Badge icon="check">Practice orders placed</Badge></div>
    </div>
  );
}
