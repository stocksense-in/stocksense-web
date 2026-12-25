'use client';
import { useEffect, useState } from 'react';
import { api, type StockOut } from '@/lib/api';
import { useSavingWorks } from '@/lib/browserStorage';
import { BAND, BOOKS, GAP, inr, MAX_AMOUNT, MIN_AMOUNT, PATH, SCENES, SHOWN, type Game, type Scene } from '@/lib/firstOrder';
import { wasText } from '@/lib/oldSymbol';
import { FIRST_ORDER, STARTERS } from '@/lib/paper';
import { usePaperPortfolio } from '@/lib/paperStore';
import { longDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { amountGiven } from '@/lib/profile';
import { useProfile } from '@/lib/profileStore';
import { useWatchlist } from '@/lib/watchlist';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { RupeeInput } from '../../ui/Field';
import { Price } from '../../ui/Price';
import { ErrorState, Loading, Skeleton } from '../../ui/State';
import { Picker } from '../checkup/Picker';
import { Choice } from '../plan/parts';
import { pricedAt } from '../practice/money';

/** Below a rupee one tick is a large part of the price, and nothing here would look like a usual order. */
const usable = (s: StockOut) => s.price !== null && s.price >= 1;
const find = (words: string, signal: AbortSignal) => api.search(words, signal).then(l => l && l.filter(usable).slice(0, 6));
const percent = (x: number) => `${+(x * 100).toFixed(2)}%`;

/** A company, an amount, and what the market is like. */
export function Setup({ onStart }: { onStart: (g: Pick<Game, 'symbol' | 'name' | 'base' | 'amount' | 'scene'>) => void }) {
  const late = useLate();
  const saving = useSavingWorks();
  const { list } = useWatchlist();
  const { portfolio } = usePaperPortfolio();
  // One they watch, then one they practise with, then a well-known name.
  const wanted = [...new Set([list[0], portfolio?.positions[0]?.symbol, STARTERS[0].symbol].filter(s => s !== undefined))].join(',');
  const [first, setFirst] = useState<StockOut | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<StockOut | null>(null);
  const [searching, setSearching] = useState(false);
  const { profile } = useProfile();
  const [typed, setAmount] = useState<number | null | undefined>(undefined);
  // The usual first order, or what they have when that is less.
  const amount = typed !== undefined ? typed : profile && amountGiven(profile) ? Math.max(MIN_AMOUNT, Math.min(FIRST_ORDER, Math.floor(profile.capital))) : FIRST_ORDER;
  const [scene, setScene] = useState<Scene>('busy');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    const ctl = new AbortController();
    api.screen({ symbols: wanted, page_size: 3 }, ctl.signal).then(p => {
      if (!ctl.signal.aborted) setFirst(wanted.split(',').map(s => p?.results.find(r => r.symbol === s && usable(r))).find(Boolean) ?? null);
    });
    return () => ctl.abort();
  }, [wanted, attempt]);

  const stock = picked ?? first;
  const price = stock?.price ?? null;
  const bad = amount === null || amount < MIN_AMOUNT ? `Enter ${inr(MIN_AMOUNT)} or more.` : amount > MAX_AMOUNT ? `Enter ${inr(MAX_AMOUNT)} or less. A first order is small.` : null;
  const oneShare = price !== null && amount !== null && !bad && price > amount;

  return (
    <div className="fo-setup">
      <Card>
        <form className="nx-stack fo-form" noValidate onSubmit={e => { e.preventDefault(); setTried(true); if (!bad && stock && price !== null) onStart({ symbol: stock.symbol, name: stock.name ?? stock.symbol, base: price, amount: amount!, scene }); }}>
          <h2 id="order-at" tabIndex={-1}>Set up the rehearsal</h2>
          {searching || (first === null && picked) ? (
            <div>
              <Picker<StockOut> label="Company" placeholder="Name or symbol, such as Infosys" min={2} load={find} name={s => s.name ?? s.symbol} picked={picked}
                hint={picked ? `${inr(picked.price!)}. ${pricedAt(picked.price_at ?? picked.updated_at)}.` : 'Any company on NSE with a price.'} onPick={setPicked}
                row={s => <><span className="nx-clip">{s.name ?? s.symbol}</span><small>{[s.symbol, wasText(s.was), s.sector_label, inr(s.price!)].filter(Boolean).join(', ')}</small></>} />
            </div>
          ) : first === undefined ? <Loading what="a company and its price"><Skeleton w="60%" h={24} /><Skeleton w="40%" /></Loading>
            : stock ? (
              <div className="nx-field">
                <span className="nx-label">Company</span>
                <div className="fo-company">
                  <div><p className="nx-item-name">{stock.name ?? stock.symbol}</p><p className="nx-item-sub">{stock.symbol}. {pricedAt(stock.price_at ?? stock.updated_at)}</p></div>
                  <strong><Price value={price} /></strong>
                  <Button size="sm" onClick={() => setSearching(true)} aria-label="Choose another company">Change</Button>
                </div>
              </div>
            ) : <ErrorState title="We couldn’t load a price" onRetry={() => { setFirst(undefined); setAttempt(a => a + 1); }}>The rehearsal starts from a company’s real last price. Anything you’ve saved here is safe.</ErrorState>}
          <RupeeInput label="About how much" value={amount} onChange={setAmount} error={tried || (amount ?? 0) > MAX_AMOUNT ? bad : null}
            hint={oneShare ? `One share costs ${inr(price)}, and you can’t buy part of one, so the order will be for 1.` : undefined} />
          <div className="nx-field">
            <span className="nx-label" id="order-scene">What the market is like</span>
            <Choice labelledBy="order-scene" value={scene} onChange={setScene} options={SCENES.map(s => ({ id: s.id, label: <span className="fo-option"><b>{s.label}</b><small>{s.about}</small></span> }))} />
          </div>
          <Button type="submit" variant="primary" disabled={!stock || price === null}>Open the order screen</Button>
          {saving ? null : <p className="nx-note">Your browser isn’t saving, so leaving the page ends the rehearsal.</p>}
        </form>
      </Card>

      <div className="nx-stack fo-how">
        <section>
          <h2>How it goes</h2>
          <ol className="fo-list">
            <li>You fill in an order the way a broker’s app asks for it.</li>
            <li>The day plays out. The order fills, waits or is cancelled, depending on what you chose.</li>
            <li>You see when the shares arrive, what the contract note says, and what other choices would have cost.</li>
          </ol>
        </section>
        <Disclosure summary="What’s real and what’s made up">
          <p><strong>Real:</strong> the company, {late?.day ? `its closing price of ${longDay(late.day)}` : 'its last price'}, the steps its price moves in, and the taxes and charges.</p>
          <p><strong>Made up:</strong> everyone else’s orders, and the rest of the day. They follow the same rules every time, whatever the company, and say nothing about how its shares really trade.</p>
          <ul className="fo-rules">
            <li>In a busy share, prices are {percent(BOOKS.busy.gap)} of the last price apart, with about {inr(BOOKS.busy.worth)} of shares at the nearest. In a quiet one they are {percent(BOOKS.quiet.gap)} apart with about {inr(BOOKS.quiet.worth)}. Never less than one step of the price, or one share, and each price further away has a little more.</li>
            <li>After you order, a rising day goes {PATH.map(p => `${p.move > 0 ? '+' : '−'}${percent(Math.abs(p.move))}`).join(', ')} from the last price, at {PATH.map(p => p.at).join(', ')}. A falling day is the exact opposite. They take turns.</li>
            <li>After an evening order, the share opens {percent(GAP)} higher or lower.</li>
            <li>The most a price can move in the day is {BAND * 100}%. You see the {SHOWN} nearest prices on each side, as on most brokers’ screens.</li>
          </ul>
        </Disclosure>
        <Disclosure summary="When the market is open">
          <p>Monday to Friday except exchange holidays. From 9:00 to 9:15 am orders are collected and matched at one opening price. From 9:15 am to 3:30 pm shares trade continuously. Shares that also have futures and options then have a closing auction until 3:40 pm.</p>
          <p>Most brokers accept orders in the evening too, and send them when the market next opens.</p>
        </Disclosure>
      </div>
    </div>
  );
}
