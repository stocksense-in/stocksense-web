// node --test lib/firstOrder.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  average, band, BOOKS, breakEven, buildBook, CHECKS, count, emptySaved, extra, lastOf, LEVELS, limitProblem, MADE_UP, maxQty, MAX_AMOUNT, move, onTick, parseSaved, play, problem,
  sameDayCharges, sameDayResult, SCENES, screen, start, statusOf, sweep, tickSize, timeline, toTick, verdict, ways, worth, type Day, type Scene, type Ticket,
} from './firstOrder.ts';
import { CHARGES, charges } from './paper.ts';

const market = (qty: number): Ticket => ({ product: 'delivery', kind: 'market', qty, limit: null });
const limit = (qty: number, at: number): Ticket => ({ product: 'delivery', kind: 'limit', qty, limit: at });
const PRICES = [1.2, 37.45, 249.99, 250, 999.95, 1115, 4999.9, 7421.5, 15_000, 131_250];
const DAYS: Day[] = ['up', 'down'];

test('the tick follows NSE’s price ranges, and prices land on it', () => {
  assert.deepEqual([249.99, 250, 1000, 1000.1, 5000, 5000.5, 10_000, 10_001, 20_000, 20_005].map(tickSize), [0.01, 0.05, 0.05, 0.1, 0.1, 0.5, 0.5, 1, 1, 5]);
  assert.equal(toTick(1115.04, 0.1), 1115);
  assert.equal(toTick(1115.04, 0.1, 'ceil'), 1115.1);
  assert.equal(toTick(1115.09, 0.1, 'floor'), 1115);
  assert.equal(toTick(312.07, 0.05), 312.05);
  assert.equal(toTick(1115.1, 0.1, 'ceil'), 1115.1); // already on it: float dust doesn't push it a step up
  assert.ok(onTick(312.05, 0.05) && !onTick(312.07, 0.05));
});

test('a book has buyers below and sellers above, every price on the tick, best first', () => {
  for (const p of PRICES) for (const kind of ['busy', 'quiet'] as const) {
    const b = buildBook(p, p, kind), t = tickSize(p);
    assert.ok(b.asks.length && b.bids.length, `${p} ${kind}`);
    assert.ok(b.bids[0].price < toTick(p, t) && b.asks[0].price > toTick(p, t));
    for (const l of [...b.asks, ...b.bids]) assert.ok(onTick(l.price, t) && l.qty >= 1 && l.price > 0, `${p}: ${l.price}`);
    b.asks.slice(1).forEach((l, i) => assert.ok(l.price > b.asks[i].price));
    b.bids.slice(1).forEach((l, i) => assert.ok(l.price < b.bids[i].price));
  }
  const quiet = buildBook(1115, 1115, 'quiet');
  assert.deepEqual(quiet.asks.slice(0, 3), [{ price: 1119.5, qty: 2 }, { price: 1124, qty: 3 }, { price: 1128.5, qty: 3 }]);
  assert.equal(quiet.asks.length, LEVELS);
  assert.ok(BOOKS.quiet.gap > BOOKS.busy.gap);
});

test('a sweep takes the nearest first, stops at the limit and says what is left', () => {
  const asks = [{ price: 101, qty: 2 }, { price: 102, qty: 3 }, { price: 103, qty: 10 }];
  assert.deepEqual(sweep(asks, 4), { fills: [{ price: 101, qty: 2 }, { price: 102, qty: 2 }], left: 0 });
  assert.deepEqual(sweep(asks, 9, 102), { fills: [{ price: 101, qty: 2 }, { price: 102, qty: 3 }], left: 4 });
  assert.deepEqual(sweep(asks, 1, 100), { fills: [], left: 1 });
  assert.equal(sweep(asks, 20).left, 5);
});

test('a market order costs a little in a busy share and more in a quiet one', () => {
  const busy = play(1115, 'busy', 'up', market(8)), quiet = play(1115, 'quiet', 'up', market(8));
  assert.deepEqual(busy.first, [{ price: 1115.3, qty: 8, at: '10:00 am' }]);
  assert.equal(extra(busy), 2.4);
  assert.deepEqual(quiet.first.map(f => [f.price, f.qty]), [[1119.5, 2], [1124, 3], [1128.5, 3]]);
  assert.equal(worth(quiet.bought), 8996.5);
  assert.equal(extra(quiet), 76.5);
  assert.equal(average(quiet.bought), 8996.5 / 8);
  assert.match(verdict('quiet', market(8), quiet).text[0], /only 2 shares.*2 at ₹1,119\.50, 3 at ₹1,124 and 3 at ₹1,128\.50/);
});

test('a limit order fills at its price or better, waits, and is cancelled when nobody comes down to it', () => {
  const now = play(1115, 'busy', 'up', limit(8, 1116));
  assert.deepEqual(now.first.map(f => f.price), [1115.3]); // better than the limit
  const waits = play(1115, 'busy', 'up', limit(8, 1115));
  assert.equal(waits.first.length, 0);
  assert.deepEqual(waits.bought, [{ price: 1115, qty: 8, at: '1:00 pm' }]);
  const missed = play(1115, 'busy', 'up', limit(8, 1105));
  assert.deepEqual([count(missed.bought), missed.left, missed.close], [0, 8, 1126.2]);
  assert.ok(missed.lowest! > 1105);
  assert.match(verdict('busy', limit(8, 1105), missed).text[1], /₹169\.60 more/); // 8 × (1126.20 − 1105)
  // The mirrored day falls 1%, so the same limit is met late, as the price keeps dropping.
  assert.equal(play(1115, 'busy', 'down', limit(8, 1105)).bought[0]?.at, '3:15 pm');
});

test('a quiet share can fill part of a limit order and cancel the rest', () => {
  const t = limit(8, 1115), o = play(1115, 'quiet', 'up', t);
  assert.deepEqual([count(o.bought), o.left], [2, 6]);
  assert.equal(statusOf(count(o.bought), o.left, true), 'part');
  assert.equal(verdict('quiet', t, o).title, 'You got 2 of the 8 shares you asked for');
});

test('for any order: nothing above the limit, nothing lost or made up, and the same result each time', () => {
  for (const p of PRICES) for (const { id: scene } of SCENES) for (const day of DAYS) for (const product of ['delivery', 'intraday'] as const) {
    const last = lastOf(p, scene), most = maxQty(last);
    for (const qty of new Set([1, Math.min(10, most), most])) for (const w of ways(p, scene, day, { ...market(qty), product })) {
      const o = w.outcome, at = `${p} ${scene} ${day} ${product} ${qty} ${w.label}`;
      assert.equal(problem(p, w.ticket, most), null, at);
      assert.equal(count(o.bought) + o.left, qty, at);
      if (w.ticket.limit !== null) for (const f of o.bought) assert.ok(f.price <= w.ticket.limit, at);
      for (const f of [...o.bought, ...o.sold]) assert.ok(onTick(f.price, tickSize(p)) && f.price >= band(p).low && f.price <= band(p).high, `${at} ${f.price}`);
      assert.equal(count(o.sold), product === 'intraday' ? count(o.bought) : 0, at);
      if (scene !== 'limit' && w.id === 'market') assert.equal(o.left, 0, at);
      assert.deepEqual(play(p, scene, day, w.ticket), o);
      const v = verdict(scene, w.ticket, o);
      for (const s of [v.title, ...v.text]) assert.doesNotMatch(s, /undefined|NaN|null|best|recommend|₹-|−/i, `${at}: ${s}`);
    }
  }
});

test('your own order is always among the ways compared, once', () => {
  assert.deepEqual(ways(1115, 'busy', 'up', market(8)).map(w => [w.id, w.yours]), [['market', true], ['ask', false], ['last', false], ['below', false]]);
  assert.deepEqual(ways(1115, 'busy', 'up', limit(8, 1110)).filter(w => w.yours).map(w => w.label), ['Limit at ₹1,110']);
  assert.equal(ways(1115, 'busy', 'up', limit(8, 1115)).filter(w => w.yours).length, 1);
});

test('an evening order meets the opening price, not the one on the screen', () => {
  const up = play(1115, 'evening', 'up', market(8));
  assert.deepEqual([up.open, up.bought], [1121.7, [{ price: 1121.7, qty: 8, at: '9:15 am' }]]);
  assert.equal(extra(up), 53.6);
  assert.ok(extra(play(1115, 'evening', 'down', market(8))) < 0);
  // A limit at last evening's price isn't dragged up by the opening.
  const held = play(1115, 'evening', 'up', limit(8, 1115));
  assert.equal(held.bought[0].price, 1115);
  assert.match(verdict('evening', limit(8, 1115), held).text[0], /opened at ₹1,121\.70, above your ₹1,115.*By 1:00 pm/);
  assert.equal(play(1115, 'evening', 'up', limit(8, 1130)).bought[0].price, 1121.7);
});

test('the day is told in order, and gives nothing away before it is over', () => {
  const t = limit(8, 1115), o = play(1115, 'evening', 'up', t);
  assert.equal(timeline('evening', t, o, false).length, 1);
  assert.deepEqual(timeline('evening', t, o, true).map(r => r.at), ['The evening before', '9:15 am', '1:00 pm', '3:30 pm']);
  const day = { ...limit(8, 1115), product: 'intraday' as const }, part = play(1115, 'quiet', 'up', day);
  assert.deepEqual(timeline('quiet', day, part, true).slice(1).map(r => r.text), ['Bought 2 at ₹1,115.', 'The other 6 were cancelled.', 'The broker sold 2 at ₹1,121.70.', 'The share ended the day at ₹1,126.20.']);
});

test('at the day’s limit there are only buyers', () => {
  assert.deepEqual(band(1115), { low: 892, high: 1338 });
  const s = screen(1115, 'limit');
  assert.deepEqual([s.asks.length, s.bids[0].price], [0, 1338]);
  assert.equal(count(play(1115, 'limit', 'up', market(5)).bought), 0);
  assert.match(limitProblem(1115, 1338.1)!, /between ₹892 and ₹1,338/);
  assert.match(limitProblem(1115, 1114.95)!, /steps of 10 paise\. Try ₹1,115/);
  assert.match(problem(1115, market(1.5), 10)!, /whole number/);
  assert.equal(maxQty(131_250), 1);
  assert.ok(maxQty(1115) * 1115 <= MAX_AMOUNT);
});

test('breaking even covers the charges on both sides, to the tick', () => {
  for (const [qty, price] of [[8, 1115.3], [1, 37.5], [400, 12.34], [1, 131_250]]) {
    const value = qty * price, paid = value + charges('BUY', value).total, t = tickSize(price);
    const even = breakEven(qty, paid, v => charges('SELL', v).total, t);
    const back = (p: number) => qty * p - charges('SELL', qty * p).total;
    assert.ok(back(even) >= paid && back(even - t) < paid, `${qty} at ${price}: ${even}`);
  }
  // One cheap share: the depository charge alone is a large part of it.
  assert.ok(breakEven(1, 37.55, v => charges('SELL', v).total, 0.01) > 53);
});

test('intraday pays its own rates and ends in rupees made or lost', () => {
  const sell = sameDayCharges('SELL', 100_000, CHARGES), buy = sameDayCharges('BUY', 100_000, CHARGES);
  assert.deepEqual([sell.stt, sell.stamp, buy.stt, buy.stamp, buy.dp + sell.dp], [25, 0, 0, 3, 0]);
  const t = { ...market(8), product: 'intraday' as const }, up = play(1115, 'busy', 'up', t), down = play(1115, 'busy', 'down', t);
  assert.deepEqual(up.sold, [{ price: 1125.9, qty: 8, at: '3:15 pm' }]);
  const r = sameDayResult(up, CHARGES);
  assert.equal(r.before, 84.8);
  assert.equal(r.result, Math.round((84.8 - r.buy.total - r.sell.total) * 100) / 100);
  assert.ok(sameDayResult(down, CHARGES).result < -r.result); // the spread and charges make falls dearer than rises pay
  assert.deepEqual(play(1115, 'busy', 'down', { ...limit(8, 1105), product: 'intraday' }).bought, []); // sold before then
});

test('saved rehearsals come back whole, and damaged ones lose only what is damaged', () => {
  const s = start({ ...emptySaved(), checks: ['nominee'], why: 'Steady profits' }, { symbol: 'INFY', name: 'Infosys', base: 1115, amount: 10_000, scene: 'busy' });
  assert.equal(s.now?.day, 'up');
  const placed = move({ ...s, now: { ...s.now!, ticket: limit(8, 1115) } }, 'placed');
  assert.deepEqual(parseSaved(JSON.stringify(placed)), placed);
  const done = move(placed, 'after');
  assert.equal(done.tries, 1);
  assert.equal(move(done, 'after').tries, 1);
  assert.equal(start(done, { ...s.now!, scene: 'quiet' }).now?.day, 'down');
  assert.deepEqual(parseSaved('nonsense'), emptySaved());
  assert.deepEqual(parseSaved('[]'), emptySaved());
  const bad = parseSaved(JSON.stringify({ ...placed, checks: ['nominee', 'gone'], now: { ...placed.now, ticket: { ...placed.now!.ticket, qty: -1 } } }));
  assert.deepEqual([bad.checks, bad.now?.stage, bad.now?.ticket, bad.why], [['nominee'], 'ticket', null, 'Steady profits']);
  assert.equal(parseSaved(JSON.stringify({ ...placed, now: { symbol: 'X' } })).now, null);
});

test('the list for real money links only to SEBI', () => {
  assert.equal(new Set(CHECKS.map(c => c.id)).size, CHECKS.length);
  for (const c of CHECKS) if (c.link) assert.match(new URL(c.link.url).hostname, /(^|\.)sebi\.gov\.in$/);
});

test('every scene has a book to show', () => {
  for (const s of SCENES.map(x => x.id) as Scene[]) assert.ok(screen(1115, s).bids.length);
});

test('a rehearsal with a made-up company is saved like any other, and can’t be taken for a real one', () => {
  assert.match(MADE_UP.symbol, / /); // no symbol on NSE has a space
  assert.match(MADE_UP.name, /made-up/);
  const s = start(emptySaved(), { symbol: MADE_UP.symbol, name: MADE_UP.name, base: MADE_UP.price, amount: 10_000, scene: 'busy' });
  assert.deepEqual(parseSaved(JSON.stringify(s)), s);
  for (const scene of SCENES) for (const day of DAYS) assert.ok(play(MADE_UP.price, scene.id, day, market(20)));
});
