'use client';
import { useEffect, useId, useState } from 'react';
import { api, type StockDetail, type Trading } from '@/lib/api';
import { fmtDate } from '@/lib/dates';
import { watchWords } from '@/lib/extraWatch';
import { average, band, count, inr, shares, tickSize, worth, type Day, type Kind } from '@/lib/firstOrder';
import { moneyDays, openDays, tradedText } from '@/lib/sell';
import { lastOf, maxQty, navDay, play, problem, SCENES, screen, statusOf, timeline, verdict, ways, type Game, type Scene, type Ticket, type Way } from '@/lib/sellOrder';
import { dayInIndia } from '@/lib/tax';
import { Badge } from '../../ui/Badge';
import { Button, IconButton } from '../../ui/Button';
import { Disclosure } from '../../ui/Disclosure';
import { Fold } from '../../ui/Fold';
import { Input } from '../../ui/Field';
import { Table } from '../../ui/Table';
import { Segmented } from '../../ui/Tabs';
import { InfoTip } from '../../ui/Tooltip';
import { Depth } from '../order/parts';
import { Choice, focusOn, rupees, useSettled } from '../plan/basics';
import { Ask, Rehearsal, Step, useShut } from '../sip/parts';
import { EtfSelling } from './EtfFacts';
import { abroad, many, qtyOf, unit, type SellStep } from './parts';

export function TryStep(p: SellStep) {
  return p.s.what.kind === 'fund' ? <FundTry {...p} /> : <ShareTry {...p} />;
}

const WORD = { open: 'Waiting', part: 'Partly sold', filled: 'Sold', cancelled: 'Cancelled' } as const;

function ShareTry({ s, set, onNext, onBack }: SellStep) {
  const base = Math.max(0.05, s.what.price);
  const [game, setGame] = useState<Game>({ scene: 'busy', day: s.days % 2 ? 'down' : 'up', stage: 'ticket', ticket: null });
  const go = (g: Partial<Game>) => { setGame(x => ({ ...x, ...g })); focusOn('sell-order'); document.getElementById('sell-order')?.scrollIntoView({ block: 'start' }); };
  return (
    <Step title="The order itself" sub="What a broker’s screen asks when you sell. The people on it are made up, and nothing here is sent anywhere." next="Next: the money" onNext={onNext} onBack={onBack}>
      {s.what.kind === 'etf' ? <EtfSelling s={s} /> : <HowHard s={s} />}
      {game.stage === 'ticket' || !game.ticket
        ? <Ticketed key={game.scene} s={s} base={base} game={game} onScene={scene => setGame(x => ({ ...x, scene, ticket: null }))} onSell={ticket => go({ ticket, stage: 'placed' })} />
        : <Played base={base} game={game} ticket={game.ticket} name={s.what.name} onClose={() => { set({ days: s.days + 1 }); go({ stage: 'closed' }); }} onBack={() => go({ stage: 'ticket' })}
          onOther={() => go({ stage: 'placed', day: game.day === 'up' ? 'down' : 'up' })} onAgain={() => go({ stage: 'ticket', ticket: null, day: game.day === 'up' ? 'down' : 'up' })} />}
      <Disclosure summary="What else your broker may ask before it can sell">
        <p>Your {unit(s.what)} sit in your demat account, in your name, so each sale needs your permission. Either you once signed a paper called a DDPI, which lets the broker take out the {unit(s.what)} you sell. Or you approve each time on the depository’s own page, with a PIN and a code sent to your phone. That approval lasts for the day, so an order left for tomorrow needs it again.</p>
        <p>Only give the PIN and code on the page of CDSL or NSDL that the broker’s app opens. Nobody needs to hear them from you.</p>
      </Disclosure>
    </Step>
  );
}

/** What the real share is like to sell: what changes hands, and the exchange's lists. */
function HowHard({ s }: Pick<SellStep, 's'>) {
  const symbol = s.what.symbol;
  const [got, setGot] = useState<{ trading: Trading | null; detail: StockDetail | null } | null>(null);
  useEffect(() => {
    if (!symbol) return;
    const ctl = new AbortController();
    Promise.all([api.trading(symbol, ctl.signal), api.stock(symbol, ctl.signal)]).then(([trading, detail]) => { if (!ctl.signal.aborted) setGot({ trading, detail }); });
    return () => ctl.abort();
  }, [symbol]);
  const t = got && tradedText(got.trading, qtyOf(s) * s.what.price), w = got?.detail ? watchWords(got.detail.stock.watch) : null;
  if (!t && !w) return null;
  return (
    <section className="tx-wait" aria-live="polite">
      {t ? <p><strong>{t.quiet ? 'This share can be hard to sell at once.' : 'This share is easy to sell on most days.'}</strong> {t.text}{t.quiet ? ' Try “A share that’s hard to sell” below to see what that does.' : ''}</p> : null}
      {w ? <><p><strong>{w.head}.</strong></p><ul className="cu-points">{w.means.map(m => <li key={m}>{m}</li>)}</ul></> : null}
    </section>
  );
}

function Ticketed({ s, base, game, onScene, onSell }: { s: SellStep['s']; base: number; game: Game; onScene: (x: Scene) => void; onSell: (t: Ticket) => void }) {
  const id = useId(), { scene, ticket: was } = game;
  const last = lastOf(base, scene), most = Math.min(maxQty(last), Math.max(1, Math.floor(s.buys.reduce((n, b) => n + b.qty, 0)))), mine = Math.round(qtyOf(s)), limits = band(base), book = screen(base, scene), bid = book.bids[0];
  const [kind, setKind] = useState<Kind>(was?.kind ?? 'market');
  const [qty, setQty] = useState(String(was?.qty ?? Math.max(1, Math.min(most, mine))));
  const [price, setPrice] = useState((was?.limit ?? last).toFixed(2));
  const n = /^\d+$/.test(qty.trim()) ? Number(qty) : NaN, limit = kind === 'limit' ? (/^\d+(\.\d+)?$/.test(price.trim().replace(/,/g, '')) ? Number(price.replace(/,/g, '')) : null) : null;
  const t: Ticket = { kind, qty: n, limit }, qtyWrong = problem(base, { ...t, kind: 'market' }, most), priceWrong = kind === 'limit' ? problem(base, { ...t, qty: 1 }, most) : null, ready = !qtyWrong && !priceWrong;
  const count = useSettled(ready ? shares(n) : '');
  const step = (by: number) => setQty(String(Math.min(most, Math.max(1, (Number.isNaN(n) ? 0 : n) + by))));
  return (
    <form className="nx-stack fo-form" noValidate onSubmit={e => { e.preventDefault(); if (ready) onSell(t); }}>
      <div className="nx-field">
        <span className="nx-label" id={`${id}-s`}>What the market is like</span>
        <Choice labelledBy={`${id}-s`} value={scene} onChange={onScene} options={SCENES.map(x => ({ id: x.id, label: <span className="fo-option"><b>{x.label}</b><small>{x.about}</small></span> }))} />
      </div>
      <div className="fo-head">
        <Rehearsal />
        <h3 id="sell-order" tabIndex={-1}>Sell {s.what.name}</h3>
        <p><strong className="nx-num fo-last">{inr(last)}</strong> <span className="nx-note">{scene === 'limit' ? 'down 20% today, its lower limit' : 'last price'}</span></p>
      </div>
      <Depth book={book} />
      <p className="nx-note">{bid ? `Sell now and you get the buyer’s price: ${inr(bid.price)} for the first ${bid.qty.toLocaleString('en-IN')}, then the next one down.` : 'No buyers. At the day’s lower limit nobody may offer less, and nobody wants to buy for this.'}</p>
      <div className="nx-field">
        <span className="nx-label">Price<InfoTip term="Market or limit">A market order takes whatever buyers offer at that moment. A limit order names the least you’ll take for one share, and waits if nobody pays that.</InfoTip></span>
        <div><Segmented<Kind> label="Price" value={kind} onChange={setKind} options={[{ id: 'market', label: 'Market' }, { id: 'limit', label: 'Limit' }]} /></div>
        <p className="nx-hint">{kind === 'market' ? 'Sell now, at whatever buyers offer.' : 'Sell only at your price or higher. It may not happen.'}</p>
      </div>
      <div className="fo-pair">
        <div className="fo-qty">
          <Input label="Shares to sell" inputMode="numeric" maxLength={7} value={qty} onChange={e => setQty(e.target.value)} error={qtyWrong} hint={mine > most ? 'A rehearsal takes up to ₹10 lakh.' : undefined} />
          <IconButton icon="minus" label="One share fewer" onClick={() => step(-1)} end={!(n > 1)} />
          <IconButton icon="plus" label="One share more" onClick={() => step(1)} end={n >= most} />
        </div>
        <p role="status" className="nx-sr">{count}</p>
        {kind === 'limit' ? <Input label="Least you’ll take for one" inputMode="decimal" maxLength={12} value={price} onChange={e => setPrice(e.target.value)} error={priceWrong}
          tip={<InfoTip term="What you can type">This share’s price moves in steps of {inr(tickSize(base))}. Here the exchange allows between {inr(limits.low)} and {inr(limits.high)} today. Some shares are allowed only 2%, 5% or 10% either way.</InfoTip>}
          hint={bid ? `The highest buyer offers ${inr(bid.price)}.` : 'Nobody is buying at any price.'} /> : null}
      </div>
      <div><Button type="submit" disabled={!ready}>Sell {ready ? shares(n) : ''}, as a rehearsal</Button></div>
    </form>
  );
}

function Played({ base, game, ticket: t, name, onClose, onBack, onOther, onAgain }: { base: number; game: Game; ticket: Ticket; name: string; onClose: () => void; onBack: () => void; onOther: () => void; onAgain: () => void }) {
  const { scene, day } = game, o = play(base, scene, day, t), closed = game.stage === 'closed', got = count(closed ? o.sold : o.first), left = t.qty - got, status = statusOf(got, left, closed), v = verdict(scene, t, o);
  return (
    <section className="nx-stack">
      <div className="fo-head"><Rehearsal /><h3 id="sell-order" tabIndex={-1}>{closed ? v.title : 'Your order is in'}</h3></div>
      <div className="fo-order">
        <p><strong>{name}</strong><span className="nx-note">Sell {shares(t.qty)} {t.limit === null ? 'at the market price' : `at ${inr(t.limit)} or more`}</span></p>
        <Badge tone={status === 'filled' ? 'ink' : 'neutral'} icon={status === 'filled' ? 'check' : status === 'cancelled' ? 'close' : 'clock'}>{WORD[status]}{status === 'part' ? `, ${got.toLocaleString('en-IN')} of ${t.qty.toLocaleString('en-IN')}` : ''}</Badge>
      </div>
      {closed ? v.text.map(x => <p key={x}>{x}</p>) : <p role="status">{status === 'filled' ? 'Sold. A filled order can’t be undone.' : status === 'part' ? `${shares(got)} sold so far. The other ${left.toLocaleString('en-IN')} are waiting for a buyer.` : `Nobody is buying ${t.limit === null ? 'at any price' : 'at your price'} yet. The order waits, and you can change or cancel it.`}</p>}
      <ol className="fo-times">{timeline(t, o, closed).map((r, i) => <li key={i}><span>{r.at}</span><p>{r.text}</p></li>)}</ol>
      {closed ? <Others base={base} scene={scene} day={day} t={t} /> : null}
      <div className="nx-row nx-wrap">
        {closed ? <><Button onClick={onAgain}>Try another order</Button>{scene === 'limit' ? null : <Button onClick={onOther}>Same order, on a day it {day === 'up' ? 'falls' : 'rises'}</Button>}</>
          : <><Button onClick={onClose}>Let the day play out</Button>{status === 'filled' ? null : <Button onClick={onBack}>Change it</Button>}</>}
      </div>
    </section>
  );
}

function Others({ base, scene, day, t }: { base: number; scene: Scene; day: Day; t: Ticket }) {
  return (
    <Fold label="The same order, placed other ways">
      <h4>The same order, placed other ways</h4>
      <Table<Way> caption="The same order placed other ways" rows={ways(base, scene, day, t)} rowKey={w => w.id} current={w => w.yours} columns={[
        { key: 'way', label: 'Order', cell: w => <>{w.label}{w.yours ? <small className="fo-yours"> (yours)</small> : null}</> },
        { key: 'sold', label: 'Sold', num: true, cell: w => count(w.outcome.sold).toLocaleString('en-IN') },
        { key: 'avg', label: 'Average', num: true, cell: w => (w.outcome.sold.length ? inr(Math.round(average(w.outcome.sold)! * 100) / 100) : '–') },
        { key: 'got', label: 'Brought in', num: true, cell: w => (w.outcome.sold.length ? inr(Math.round(worth(w.outcome.sold) * 100) / 100) : '–') },
      ]} />
      <p className="nx-note fo-under">One made-up day proves nothing about the next. What stays true: a market order decides that you sell, a limit decides the least you take.</p>
    </Fold>
  );
}

function FundTry({ s, onNext, onBack }: SellStep) {
  const w = s.what, shut = useShut(), open = openDays(shut), today = dayInIndia(new Date()), qty = qtyOf(s), all = s.qty === null;
  const [by, setBy] = useState<'units' | 'amount' | 'all' | undefined>(undefined), [when, setWhen] = useState<'early' | 'late' | undefined>(undefined);
  const nav = when ? navDay(today, when === 'early', open) : null, paid = nav ? moneyDays(nav, 'fund', open, abroad(w)).bank : null;
  return (
    <Step title="The order itself" sub="A fund is sold back to the fund house, which calls it a redemption. There are no buyers to wait for, and no price on the screen." next="Next: the money" onNext={onNext} onBack={onBack}>
      <Rehearsal />
      <Ask title="What do you ask for?" value={by} onChange={setBy} options={[
        { id: 'all', label: 'Everything', about: 'Every unit in this folio' }, { id: 'units', label: 'A number of units', about: `Such as ${many(w, qty)}` }, { id: 'amount', label: 'An amount of money', about: `Such as ${rupees(qty * w.price)}` },
      ]}>
        {by === 'all' ? <p>{all ? 'That is what you planned.' : `You planned to sell ${many(w, qty)}, so this would sell more than that.`} Choosing everything also leaves no small remainder behind.</p>
          : by === 'units' ? <p>You know exactly how many {unit(w)} go, but not yet how many rupees come.</p>
          : <p>The fund sells as many units as that amount needs at the day’s value. {all ? 'If the value falls, the amount may be more than you have. To sell all of it, choose everything.' : 'An exit load is taken from it, so a little less may arrive.'}</p>}
      </Ask>
      <Ask title="When do you send it?" value={when} onChange={setWhen} options={[{ id: 'early', label: 'Before 3 pm on a working day' }, { id: 'late', label: 'After 3 pm, or on a holiday' }]}>
        <p>You get the value of {fmtDate(nav)}, which is worked out after the market closes that evening. Nobody knows it when you press the button. The money is due by {fmtDate(paid)}.</p>
      </Ask>
      <Disclosure summary="A SIP doesn’t stop by itself">
        <p>Selling the units doesn’t end a SIP into the same fund: the next payment still goes out. Stopping it is a separate request, made where you set it up, and it takes effect within two working days.</p>
      </Disclosure>
      <Disclosure summary="Where the money goes"><p>Only to the bank account on your folio. If you no longer use that account, change it with the fund house before you sell.</p></Disclosure>
    </Step>
  );
}
