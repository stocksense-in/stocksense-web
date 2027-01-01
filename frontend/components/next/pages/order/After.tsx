'use client';
import type { ReactNode } from 'react';
import { companyHref } from '@/lib/company';
import { lessonHref } from '@/lib/addresses';
import { average, breakEven, count, extra, inr, MADE_UP, play, sameDayResult, shares, tickSize, verdict, ways, worth, type Game, type Outcome, type Ticket, type Way } from '@/lib/firstOrder';
import { pageHref } from '@/lib/nav';
import { CHARGES, charges, tradeCount, type Charges } from '@/lib/paperBook';
import { todayInIndia } from '@/lib/rules';
import { pct } from '@/lib/rulesWords';
import { usePaperPortfolio } from '@/lib/paperStore';
import { Button, ButtonLink } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Fold } from '../../ui/Fold';
import { Table } from '../../ui/Table';
import { InfoTip } from '../../ui/Tooltip';
import { paise } from '../practice/money';
import { Rehearsal } from './parts';

const r2 = (x: number) => Math.round(x * 100) / 100;
const against = (o: Outcome) => { const x = extra(o); return !o.bought.length ? '–' : x === 0 ? 'none' : `${inr(Math.abs(x))}${x > 0 ? '' : ' less'}`; };

/** What happened and why, the papers that follow, and the same order placed other ways. */
export function After({ game, ticket: t, onAgain, onOtherDay }: { game: Game; ticket: Ticket; onAgain: () => void; onOtherDay: () => void }) {
  const o = play(game.base, game.scene, game.day, t);
  const v = verdict(game.scene, t, o), got = count(o.bought);
  const practise = got || t.qty;
  const madeUp = game.symbol === MADE_UP.symbol; // there is nothing to read about it, or to buy
  const practised = tradeCount(usePaperPortfolio().portfolio) > 0 && !madeUp; // sending them back to where they came from goes round in a circle

  return (
    <>
      <Card tone="brass" className="nx-stack fo-verdict">
        <h2 id="order-at" tabIndex={-1}>{v.title}</h2>
        {v.text.map(x => <p key={x}>{x}</p>)}
      </Card>

      {got ? (t.product === 'delivery' ? <Delivered game={game} o={o} got={got} /> : <SameDay game={game} o={o} got={got} />) : null}

      <Fold label="The same order, placed other ways">
      <Card>
        <SectionHeader title="The same order, placed other ways" sub={`On the same made-up day, for ${shares(t.qty)}. Extra cost is what you paid beyond the last price.`} />
        <Table<Way> caption="The same order placed other ways" rows={ways(game.base, game.scene, game.day, t)} rowKey={w => w.id} current={w => w.yours} columns={[
          { key: 'way', label: 'Order', cell: w => <>{w.label}{w.yours ? <small className="fo-yours"> (yours)</small> : null}</> },
          { key: 'got', label: 'Bought', num: true, cell: w => count(w.outcome.bought).toLocaleString('en-IN') },
          { key: 'avg', label: 'Average', num: true, cell: w => (w.outcome.bought.length ? inr(r2(average(w.outcome.bought)!)) : '–') },
          { key: 'extra', label: 'Extra cost', num: true, cell: w => against(w.outcome) },
        ]} />
        <p className="nx-note fo-under">One made-up day proves nothing about the next. What stays true: a market order decides that you buy, a limit decides what you pay.</p>
        <div className="fo-next">
          {game.scene === 'limit' ? null : <Button onClick={onOtherDay}>Same order, on a day it {game.day === 'up' ? 'falls' : 'rises'}</Button>}
          <Button onClick={onAgain}>Try a different market</Button>
        </div>
      </Card>
      </Fold>

      <Card className="nx-stack">
        <SectionHeader title={practised ? 'Is the company worth it?' : 'Do it at real prices next'}
          sub={practised ? 'You’ve practised, and you’ve seen the order screen. What is left is the company itself, and then the list below.' : 'Practice uses virtual money and keeps your shares, so you can watch them for weeks.'} />
        <div className="fo-next">
          {practised ? <ButtonLink variant="primary" href={companyHref(game.symbol, 'checklist')}>Ask the seven questions</ButtonLink> : null}
          <ButtonLink variant={practised ? undefined : 'primary'} href={pageHref('paper', madeUp ? '' : `?s=${encodeURIComponent(game.symbol)}&q=${practise}`)}>{madeUp ? 'Open Practice' : 'Place it in Practice'}</ButtonLink>
          {practised || madeUp ? null : <ButtonLink href={companyHref(game.symbol, 'checklist')}>Read about the company</ButtonLink>}
          <ButtonLink variant="quiet" href={lessonHref('buying')}>Lesson 4: how buying works</ButtonLink>
        </div>
      </Card>
    </>
  );
}

const LINES: { key: keyof Omit<Charges, 'total'>; label: string; what: string }[] = [
  { key: 'stt', label: 'Securities transaction tax (STT)', what: 'A central government tax.' },
  { key: 'exchange', label: 'Exchange charge', what: 'What the exchange charges for matching the trade.' },
  { key: 'sebi', label: 'SEBI fee', what: 'What the regulator collects.' },
  { key: 'stamp', label: 'Stamp duty', what: 'Paid only when buying.' },
  { key: 'gst', label: 'GST', what: `${pct(CHARGES.gst)} of the exchange charge and SEBI fee, and of any brokerage.` },
];

function Lines({ rows }: { rows: { label: ReactNode; value: string; total?: boolean }[] }) {
  return <dl className="nx-facts fo-note">{rows.map((r, i) => <div key={i} data-total={r.total || undefined}><dt>{r.label}</dt><dd className="nx-num">{r.value}</dd></div>)}</dl>;
}
const lineFor = (c: Charges) => LINES.map(l => ({ label: <>{l.label}<InfoTip term={l.label}>{l.what}</InfoTip></>, value: paise(c[l.key]) }));
const brokerage = { label: <>Brokerage<InfoTip term="Brokerage">The broker’s own charge. We assume none, as in Practice; yours may charge. Its list of charges must be given to you when you open the account.</InfoTip></>, value: '₹0' };

function Delivered({ game, o, got }: { game: Game; o: Outcome; got: number }) {
  const value = worth(o.bought), c = charges('BUY', value, todayInIndia()), paid = r2(value + c.total), tick = tickSize(game.base);
  const even = breakEven(got, paid, x => charges('SELL', x, todayInIndia()).total, tick), avg = value / got;
  const sale = charges('SELL', got * even, todayInIndia()).total;
  return (
    <div className="fo-papers">
      <Card className="nx-stack">
        <SectionHeader title="The next working day: they’re yours" sub="Called T+1: the trade day plus one" />
        <p className="fo-say">{shares(got)} of {game.name} {got === 1 ? 'arrives' : 'arrive'} in your demat account.</p>
        <ul className="fo-list">
          <li>Buy on a Friday, and they come on Monday. An exchange holiday adds a day.</li>
          <li>Until then the app may show them as T1 or “unsettled”. That’s normal.</li>
          <li>They are kept at CDSL or NSDL, in your name, not at the broker. Log in there to see them for yourself.</li>
          <li>The exchange also sends a message about each day you trade. If one comes for a trade you didn’t make, call the broker at once.</li>
        </ul>
      </Card>
      <Card>
        <div className="fo-head"><Rehearsal /></div>
        <SectionHeader title="Your contract note" sub="The broker must send it within 24 hours of the trade. Check it against what you ordered." />
        <Lines rows={[
          ...o.bought.map(f => ({ label: `${shares(f.qty)} at ${inr(f.price)}, ${f.at}`, value: paise(f.qty * f.price) })),
          brokerage, ...lineFor(c),
          { label: 'You pay', value: paise(paid), total: true },
        ]} />
        <div className="fo-even">
          <h3>To get your money back: {inr(even)} a share</h3>
          <p className="nx-note">You paid {inr(r2(avg))} on average. Selling them all together costs another {paise(sale)}, including {paise(CHARGES.dp)} a day for each company sold, however few the shares. So the price has to rise {(((even - avg) / avg) * 100).toFixed(2)}% before you make anything. Tax on a profit is extra.</p>
        </div>
      </Card>
    </div>
  );
}

function SameDay({ game, o, got }: { game: Game; o: Outcome; got: number }) {
  const { buy, sell, before, result } = sameDayResult(o, todayInIndia());
  const both = Object.fromEntries(Object.keys(buy).map(k => [k, r2(buy[k as keyof Charges] + sell[k as keyof Charges])])) as unknown as Charges;
  const other = sameDayResult(play(game.base, game.scene, game.day === 'up' ? 'down' : 'up', { product: 'intraday', kind: 'market', qty: got, limit: null }), todayInIndia()).result;
  const word = (x: number) => (x >= 0 ? `made ${paise(x)}` : `lost ${paise(-x)}`);
  return (
    <Card className="nx-stack">
      <SectionHeader title={`Sold for you the same day: you ${word(result)}`} sub="Intraday means you never own the shares. Nothing arrives in your demat account." />
      <Lines rows={[
        { label: `Bought ${shares(got)}`, value: paise(worth(o.bought)) },
        { label: `Sold ${shares(got)} at ${inr(r2(average(o.sold)!))} on average`, value: paise(worth(o.sold)) },
        { label: `Difference, before charges`, value: `${before < 0 ? '−' : '+'}${paise(Math.abs(before))}` },
        brokerage, ...lineFor(both).map((l, i) => (LINES[i].key === 'stt' ? { ...l, label: 'STT, on the sale only' } : l)),
        { label: result >= 0 ? 'You made' : 'You lost', value: paise(Math.abs(result)), total: true },
      ]} />
      <p className="nx-prose">Buying at the market price on the opposite day would have {word(other)}. The day’s move decides it, and you can’t wait for a better one: the broker sells whatever the price is. Many brokers also charge a fee for doing it, which isn’t counted here.</p>
      <Disclosure summary="If you had chosen delivery"><p>The shares would be yours the next working day, with no date by which they must be sold. The buying taxes are higher, but a bad day is only a bad day.</p></Disclosure>
    </Card>
  );
}
