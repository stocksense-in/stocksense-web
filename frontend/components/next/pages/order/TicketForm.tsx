'use client';
import { useState } from 'react';
import { lessonHref } from '@/lib/addresses';
import { BAND, band, inr, lastOf, maxQty, problem, sameDayCharges, screen, shares, SOLD_AT, sweep, tickSize, type Game, type Kind, type Product, type Ticket } from '@/lib/firstOrder';
import { charges } from '@/lib/paperBook';
import { todayInIndia } from '@/lib/rules';
import Link from 'next/link';
import { Button, IconButton } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Input } from '../../ui/Field';
import { Facts } from '../../ui/Stat';
import { Segmented } from '../../ui/Tabs';
import { InfoTip } from '../../ui/Tooltip';
import { Depth, Rehearsal } from './parts';

/** The broker's order ticket, with the prices beside it. Nothing warns against a choice: the day shows what it does. */
export function TicketForm({ game, onBuy, onLeave }: { game: Game; onBuy: (t: Ticket) => void; onLeave: () => void }) {
  const { base, scene } = game;
  const last = lastOf(base, scene), most = maxQty(last), tick = tickSize(base), book = screen(base, scene), limits = band(base);
  const was = game.ticket;
  const [product, setProduct] = useState<Product>(was?.product ?? 'delivery');
  const [kind, setKind] = useState<Kind>(was?.kind ?? 'market');
  const [qty, setQty] = useState(String(was?.qty ?? Math.max(1, Math.min(most, Math.floor(game.amount / last)))));
  const [price, setPrice] = useState((was?.limit ?? last).toFixed(2));

  const n = /^\d+$/.test(qty.trim()) ? Number(qty) : NaN;
  const limit = kind === 'limit' ? (/^\d+(\.\d+)?$/.test(price.trim().replace(/,/g, '')) ? Number(price.replace(/,/g, '')) : null) : null;
  const ticket: Ticket = { product, kind, qty: n, limit };
  const qtyWrong = problem(base, { ...ticket, kind: 'market' }, most);
  const priceWrong = kind === 'limit' ? problem(base, { ...ticket, qty: 1 }, most) : null;
  const ready = !qtyWrong && !priceWrong;
  const value = ready ? n * (limit ?? last) : null;
  const fee = value === null ? null : (product === 'delivery' ? charges('BUY', value, todayInIndia()) : sameDayCharges('BUY', value, todayInIndia())).total;
  const ask = book.asks[0];
  const nowOnOffer = ready && kind === 'limit' && scene !== 'evening' ? n - sweep(book.asks, n, limit).left : null;
  const step = (by: number) => setQty(String(Math.min(most, Math.max(1, (Number.isNaN(n) ? 0 : n) + by))));

  return (
    <div className="fo-desk">
      <Card>
        <form id="order-form" className="nx-stack fo-form" noValidate onSubmit={e => { e.preventDefault(); if (ready) onBuy(ticket); }}>
          <div className="fo-head">
            <Rehearsal />
            <h2 id="order-at" tabIndex={-1}>{game.name}</h2>
            <p><strong className="nx-num fo-last">{inr(last)}</strong> <span className="nx-note">{scene === 'limit' ? `up ${BAND * 100}% today, its limit` : 'last price when you began'}</span></p>
            {scene === 'evening' ? <p className="nx-note">The market is closed. Your order will wait for the morning.</p> : null}
          </div>

          <div className="nx-field">
            <span className="nx-label">How long you’ll keep them<InfoTip term="Delivery or intraday">Brokers use their own names: Delivery is also called CNC or “long term”, and Intraday is also MIS or “same day”.</InfoTip></span>
            <div><Segmented<Product> label="How long you’ll keep them" value={product} onChange={setProduct} options={[{ id: 'delivery', label: 'Delivery' }, { id: 'intraday', label: 'Intraday' }]} /></div>
            <p className="nx-hint">{product === 'delivery' ? 'The shares become yours, for as long as you like. You pay the full price.' : `The broker sells them for you before the close, at about ${SOLD_AT}, whatever the price is then.`}</p>
          </div>

          <div className="nx-field">
            <span className="nx-label">Price<InfoTip term="Market or limit">A market order takes whatever sellers ask at that moment. A limit order names the most you’ll pay for one share, and waits if nobody sells for that.</InfoTip></span>
            <div><Segmented<Kind> label="Price" value={kind} onChange={setKind} options={[{ id: 'market', label: 'Market' }, { id: 'limit', label: 'Limit' }]} /></div>
            <p className="nx-hint">{kind === 'market' ? 'Buy now, at whatever sellers ask.' : 'Buy only at your price or lower. It may not happen.'}</p>
          </div>

          <div className="fo-pair">
            <div className="fo-qty">
              <Input label="Shares" inputMode="numeric" maxLength={7} value={qty} onChange={e => setQty(e.target.value)} error={qtyWrong} />
              <IconButton icon="minus" label="One share fewer" onClick={() => step(-1)} disabled={!(n > 1)} />
              <IconButton icon="plus" label="One share more" onClick={() => step(1)} disabled={n >= most} />
            </div>
            {kind === 'limit' ? (
              <Input label="Most you’ll pay for one" inputMode="decimal" maxLength={12} value={price} onChange={e => setPrice(e.target.value)} error={priceWrong}
                tip={<InfoTip term="What you can type">This share’s price moves in steps of {inr(tick)}. The exchange also sets the highest and lowest price for the day: here {inr(limits.high)} and {inr(limits.low)}. It refuses anything outside.</InfoTip>}
                hint={!ask ? 'Nobody is selling at any price.' : `The lowest seller asks ${inr(ask.price)}.${nowOnOffer !== null ? ` ${nowOnOffer === 0 ? 'Nobody sells at your price yet.' : nowOnOffer < n ? `Only ${shares(nowOnOffer)} at your price or less right now.` : ''}` : ''}`} />
            ) : null}
          </div>

          <Facts items={[
            { label: <>Good for<InfoTip term="Validity">How long the order may wait. “Day” is usual: what hasn’t been bought by the close is cancelled. Some brokers also offer IOC, which cancels at once whatever can’t be filled.</InfoTip></>, value: 'Today only' },
            { label: 'Charges', value: fee === null ? '–' : `about ${inr(fee)}` },
            { label: kind === 'limit' ? 'You’d pay at most' : 'At the last price, you’d pay', value: value === null || fee === null ? '–' : inr(Math.round((value + fee) * 100) / 100) },
          ]} />
          <div className="fo-bar"><Button type="submit" variant="primary" block disabled={!ready}>Buy {Number.isNaN(n) || !ready ? '' : shares(n)}, as a rehearsal</Button></div>
        </form>
      </Card>

      <div className="nx-stack">
        <Card>
          <SectionHeader title="Who wants to buy and sell" sub={scene === 'evening' ? 'As it stood at the close. Made up for this rehearsal.' : 'Made up for this rehearsal.'}
            tip={<InfoTip term="Market depth">The gap between the highest buyer and the lowest seller is the spread. Buying at once means paying the seller’s side of it.</InfoTip>} />
          <Depth book={book} />
          <p className="nx-note fo-under">{!ask ? 'No sellers. At the day’s limit nobody may ask for more, and nobody wants to sell for this.'
            : `Buy now and you pay the seller’s price: ${inr(ask.price)} for the first ${ask.qty.toLocaleString('en-IN')}. Sell at once and you’d get ${inr(book.bids[0].price)}.`}</p>
        </Card>
        <div className="fo-asides">
          <Disclosure summary="What about “Pay later” or margin?">
            <p>Many brokers show a third choice, called Pay later, Margin or MTF. You pay part of the price and the broker lends you the rest, with your shares pledged to it. Interest is added until you pay.</p>
            <p>If you put in half and borrow half, a 10% fall loses 20% of your own money, before interest. If you can’t add more when asked, the broker can sell your shares. Leave it off for a first order, and check that it isn’t already chosen.</p>
          </Disclosure>
          <p className="nx-note">Order types and charges are explained in <Link className="nx-text-link" href={lessonHref('buying')}>lesson 4</Link>.</p>
          <div><Button size="sm" variant="quiet" onClick={onLeave}>Choose another company</Button></div>
        </div>
      </div>
    </div>
  );
}
