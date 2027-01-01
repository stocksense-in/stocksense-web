import assert from 'node:assert/strict';
import { test } from 'node:test';
import { band, count, play as buyPlay, tickSize, onTick } from './firstOrder.ts';
import { given, lastOf, limitProblem, maxQty, navDay, play, problem, SCENES, screen, statusOf, timeline, verdict, ways, type Scene, type Ticket } from './sellOrder.ts';

const market = (qty: number): Ticket => ({ kind: 'market', qty, limit: null }), limit = (qty: number, at: number): Ticket => ({ kind: 'limit', qty, limit: at });

test('a market order takes what buyers offer, just under the last price', () => {
  const o = play(1500, 'busy', 'up', market(10));
  assert.deepEqual(o.sold, [{ at: '10:00 am', price: 1499.7, qty: 10 }]); // 0.02% of 1,500 is 30 paise
  assert.equal(given(o), 3);
  assert.equal(o.left, 0);
});

test('in a share that’s hard to sell it walks down the buyers', () => {
  const o = play(100, 'quiet', 'up', market(100)); // 30, 36, 42 wanted at 99.60, 99.20, 98.80
  assert.deepEqual(o.first.map(f => [f.price, f.qty]), [[99.6, 30], [99.2, 36], [98.8, 34]]);
  assert.equal(given(o), 12 + 28.8 + 40.8);
  assert.match(verdict('quiet', market(100), o).text[0], /first buyer wanted only 30 shares/);
});

test('many buyers at once are one line of the day', () => {
  const t = market(300), lines = timeline(t, play(100, 'quiet', 'up', t), true).filter(x => x.at === '10:00 am');
  assert.equal(lines.length, 2);
  assert.match(lines[1].text, /^Sold 300 to buyers at \d+ prices, from ₹99\.60 down to ₹/);
});

test('at the lower limit nobody buys, whatever the order', () => {
  for (const t of [market(5), limit(5, 400)]) {
    const o = play(500, 'limit', 'down', t);
    assert.deepEqual([o.sold, o.left, o.last], [[], 5, 400]);
    assert.match(verdict('limit', t, o).title, /nobody was buying/);
  }
  assert.deepEqual(screen(500, 'limit').bids, []);
  assert.equal(screen(500, 'limit').asks[0].price, band(500).low);
});

test('a limit above the last price waits: it fills on a rising day and not on a falling one', () => {
  const t = limit(10, 1507.5), up = play(1500, 'busy', 'up', t), down = play(1500, 'busy', 'down', t);
  assert.deepEqual([up.first.length, count(up.sold), up.sold[0].at, up.sold[0].price], [0, 10, '3:15 pm', 1507.5]);
  assert.equal(count(down.sold), 10 - down.left);
  assert.match(verdict('busy', t, up).title, /waited, then sold/);
  const far = play(1500, 'busy', 'down', limit(10, 1600));
  assert.equal(far.left, 10);
  assert.match(verdict('busy', limit(10, 1600), far).title, /sold nothing/);
});

test('nothing is sold twice, never below a limit, and always on the price steps', () => {
  for (const base of [3.4, 99.95, 480, 1500, 7300, 88_000]) for (const { id } of SCENES) for (const day of ['up', 'down'] as const) for (const k of [null, 0.99, 0.999, 1, 1.004]) {
    const last = lastOf(base, id), tick = tickSize(base), at = k === null ? null : Math.round(last * k / tick) * tick, qty = Math.min(maxQty(last), 700);
    const t: Ticket = at === null ? market(qty) : limit(qty, Math.round(at * 100) / 100), o = play(base, id as Scene, day, t);
    assert.equal(count(o.sold) + o.left, qty);
    for (const f of o.sold) assert.ok(f.qty > 0 && onTick(f.price, tick) && f.price >= band(base).low && (t.limit === null || f.price >= t.limit - 1e-9));
    assert.ok(verdict(id, t, o).text.length && timeline(t, o, true).length >= 2);
    assert.equal(ways(base, id, day, t).filter(w => w.yours).length, 1);
  }
});

test('selling at once what was bought at once costs the gap between the two sides', () => {
  const b = buyPlay(1500, 'busy', 'up', { product: 'delivery', kind: 'market', qty: 10, limit: null });
  assert.ok(b.first[0].price > play(1500, 'busy', 'up', market(10)).first[0].price);
});

test('what can be typed', () => {
  assert.equal(problem(1500, limit(1, 1500), 10), null);
  assert.match(problem(1500, market(1.5), 10)!, /whole number/);
  assert.match(problem(1500, market(11), 10)!, /10 shares or fewer/);
  assert.match(limitProblem(1500, 1000)!, /refuse/);
  assert.match(limitProblem(1500, 1500.05)!, /steps of 10 paise/);
  assert.match(limitProblem(1500, null)!, /least/);
  assert.deepEqual([statusOf(0, 5, false), statusOf(0, 5, true), statusOf(2, 3, true), statusOf(5, 0, true)], ['open', 'cancelled', 'part', 'filled']);
});

test('a fund gives the day’s own value before 3 pm, the next working day’s after', () => {
  const open = (d: string) => { const w = new Date(d).getUTCDay(); return w > 0 && w < 6; };
  assert.equal(navDay('2027-01-04', true, open), '2027-01-04');
  assert.equal(navDay('2027-01-04', false, open), '2027-01-05');
  assert.equal(navDay('2027-01-08', false, open), '2027-01-11');
  assert.equal(navDay('2027-01-09', true, open), '2027-01-11');
  assert.equal(navDay('2027-01-09', false, open), '2027-01-11');
});
