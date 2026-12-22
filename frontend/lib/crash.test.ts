// node --test lib/crash.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import type { CrashEpisode, CrashReplay } from './api';
import {
  about, addOptions, announce, choose, decisions, effect, elapsed, emptySaved, feel, finish, firstBigFall, hold, holdToEnd, monthsBetween, monthsText,
  parseSaved, play, record, result, sellAtFirstFall, sellOptions, sip, start, story, takeaway, type Choice, type Game,
} from './crash.ts';

const HOLD: Choice = { do: 'hold' };
const sell = (part: number): Choice => ({ do: 'sell', part });
const add = (amount: number): Choice => ({ do: 'add', amount });
const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

/** An episode from closes alone, a month apart. */
function made(closes: number[], more: Partial<CrashEpisode> = {}): CrashEpisode {
  const date = (i: number) => `20${10 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`;
  return {
    id: 'x', index: 'TEST', every: '1 month', start: date(0), end: date(closes.length - 1), dividend_yield: 0.013,
    steps: closes.map((close, i) => ({ date: date(i), close, days: i ? 20 : 0, down_days: i ? 12 : 0, worst_day: i ? -0.02 : null, best_day: i ? 0.01 : null, worst_day_record: null, low_days: 5, vix: null, vix_usual: null })),
    monthly: closes.slice(0, -1).map((c, i) => [date(i), c]),
    fall: { high_date: date(0), high: closes[0], low_date: date(1), low: Math.min(...closes), pct: -0.5, back_date: null }, path: [], ...more,
  };
}
const game = (choices: Choice[], amount = 1000): Game => ({ episode: 'x', amount, choices });

const V = made([100, 80, 50, 80, 120]);   // comes back
const L = made([100, 110, 80, 60, 70]);   // doesn't

test('a choice is made at every step but the first and the last', () => {
  assert.equal(decisions(V), 3);
  assert.equal(play(V, game([])).at, 1);
  assert.equal(play(V, game([HOLD, HOLD])).done, false);
  const end = play(V, game([HOLD, HOLD, HOLD]));
  assert.deepEqual([end.at, end.done, end.now.value], [4, true, 1200]);
  assert.deepEqual(end.points.map(p => p.value), [1000, 800, 500, 800, 1200]);
  assert.equal(play(V, game([HOLD, HOLD, HOLD, sell(1)])).now.value, 1200);  // too many choices saved: the rest is ignored
});

test('selling moves money to cash at that close, and buying back uses the cash first', () => {
  const half = play(V, game([sell(0.5)]));
  assert.deepEqual([half.now.cash, half.now.shares], [400, 250]);  // sold 5 units at 80, 5 left at 50
  const all = play(V, game([sell(1), add(800)]));
  assert.deepEqual([all.now.cash, all.now.shares, all.now.paidIn], [0, 1280, 1000]);  // 16 units at 80
  assert.deepEqual(all.moves.map(m => [m.at, m.do, m.all, m.fresh]), [[1, 'sell', true, 0], [2, 'add', false, 0]]);
});

test('new money is held to the starting amount, and counts as paid in', () => {
  const p = play(V, game([add(600), add(600)]));
  assert.equal(p.now.paidIn, 2000);
  assert.equal(p.room, 0);
  assert.deepEqual(p.moves.map(m => m.amount), [600, 400]);
  const mixed = choose({ units: 1, cash: 100, paidIn: 1000 }, add(150), 50, 1000);
  assert.deepEqual([mixed.fresh, mixed.position.cash, mixed.position.units, mixed.position.paidIn], [50, 0, 4, 1050]);
  assert.equal(play(V, game([sell(1), sell(1)])).moves.length, 1);  // nothing left to sell: no second sale
});

test('holding, selling at the first big fall, and a SIP over the same dates', () => {
  assert.deepEqual(hold(V, 1000), { value: 1200, gain: 200 });
  assert.equal(firstBigFall(L), 2);  // 80 is 27% below the 110 before it
  assert.deepEqual(sellAtFirstFall(L, 1000), { value: 800, gain: -200, at: 2 });
  assert.equal(firstBigFall(made([100, 95, 91, 100])), null);
  assert.equal(sellAtFirstFall(made([100, 95, 91, 100]), 1000).gain, 0);
  assert.equal(firstBigFall(made([100, 100, 50])), null);  // a fall on the last day leaves nothing to decide
  const s = sip(V, 1000);  // 250 each at 100, 80, 50 and 80
  assert.equal(s.parts, 4);
  near(s.value, (2.5 + 3.125 + 5 + 3.125) * 120);
});

test('what each move made adds up to the whole difference from holding', () => {
  for (const ep of [V, L]) for (const choices of [[sell(0.5), add(300), sell(0.25)], [add(700), sell(1), add(5000)], [sell(1), HOLD, HOLD]]) {
    const r = result(ep, game(choices));
    near(r.effects.reduce((n, e) => n + e.effect, 0), r.ahead, 1e-6);
  }
  near(effect(V, { at: 2, do: 'sell', amount: 500, all: true, fresh: 0 }), -700);  // 500 at 50 would have become 1,200
  near(effect(V, { at: 2, do: 'add', amount: 500, all: false, fresh: 500 }), 700);
});

test('options: parts of what is held; cash first, then up to the limit', () => {
  const p = play(V, game([sell(0.5)]));
  assert.deepEqual(sellOptions(p.now).map(o => o.amount), [62.5, 125, 250]);
  assert.deepEqual(addOptions(p.now, p.room, 1000).map(o => [o.label, o.amount]), [['All your cash', 400], ['A tenth more', 100], ['A quarter more', 250], ['Half as much again', 500]]);
  const full = play(V, game([add(950)]));
  assert.deepEqual(addOptions(full.now, full.room, 1000).map(o => [o.label, o.amount]), [['All that’s left', 50]]);
  assert.deepEqual(addOptions(play(V, game([add(1000)])).now, 0, 1000), []);
});

test('the takeaway says when holding failed and when selling worked', () => {
  const t = (ep: CrashEpisode, c: Choice[]) => takeaway(ep, game(c));
  assert.match(t(V, [HOLD, HOLD, HOLD]).title, /Holding worked/);
  const lost = t(L, [HOLD, HOLD, HOLD]);
  assert.match(lost.title, /still lost money/);
  assert.match(lost.text[0], /₹300 down\. Selling at the first big fall would have left you ₹200 down/);
  assert.match(t(L, [sell(1), HOLD, HOLD]).title, /fine this time/);
  const panic = t(V, [HOLD, sell(1), HOLD]);
  assert.deepEqual([panic.title, panic.next], ['Selling cost you ₹700', 'mistakes']);
  assert.match(panic.text[0], /stayed in cash/);
  assert.match(t(V, [HOLD, sell(1), add(500)]).text[0], /higher prices than you had sold/);
  assert.match(t(V, [add(500), HOLD, HOLD]).title, /paid off/);
  assert.match(t(V, [add(500), HOLD, HOLD]).text[0], /still fell another 37\.5%/);
  assert.match(t(L, [add(500), HOLD, HOLD]).title, /loss bigger/);
  assert.match(t(V, [sell(0.001), HOLD, HOLD]).title, /almost nothing/);
  assert.match(t(L, [add(1000), HOLD, sell(0.5)]).title, /Selling cost you|Your trades cost you/);
  assert.match(t(V, [add(500), HOLD, sell(1)]).text[0], /stayed in cash|made up for it/);
});

test('the story says when it had not come back, and when it fell further afterwards', () => {
  assert.match(story(L).join(' '), /30\.0% below where you started\. It hasn’t closed above that high since\.$/);
  const worse = made([100, 110, 80, 60, 70], { path: [['2010-05-01', 70], ['2010-09-01', 40]] });
  assert.match(story(worse).join(' '), /started\. After that it went lower still\. It hasn’t/);
});

test('time in words', () => {
  assert.equal(elapsed(made([1, 1, 1], { every: '2 weeks' }), 5), '10 weeks');
  assert.equal(elapsed(made([1, 1, 1], { every: '3 months' }), 9), '2 years 3 months');
  assert.equal(monthsText(12), '1 year');
  assert.equal(monthsBetween('2018-01-15', '2021-05-10'), 40);
  assert.equal(monthsBetween('2020-01-14', '2020-11-09'), 10); // five days short of ten months
});

test('saved games survive a reload, and damaged ones are dropped', () => {
  let s = start(emptySaved(), 'x', 1000);
  s = record(s, V, sell(0.5));
  assert.deepEqual(parseSaved(JSON.stringify(s)), s);
  assert.deepEqual(s.played, {});
  s = finish(s, V, holdToEnd(V, s.now!));
  assert.equal(s.now?.choices.length, 3);
  assert.deepEqual(parseSaved(JSON.stringify(s)).played.x, s.now);
  assert.equal(record(s, V, HOLD), s);  // over
  assert.equal(record(s, made([1, 2, 3], { id: 'y' }), HOLD), s);
  for (const bad of [null, '', '{', '[]', '7', '{"now":{"episode":"x","amount":-5,"choices":[]}}', '{"now":{"episode":"x","amount":5000,"choices":[{"do":"sell","part":9}]}}', '{"played":{"x":{"episode":"y","amount":5000,"choices":[]}}}']) {
    assert.deepEqual(parseSaved(bad), emptySaved(), String(bad));
  }
});

// ── the file the API serves ──

const doc = JSON.parse(readFileSync(new URL('../../backend/data/crash_replay.json', import.meta.url), 'utf8')) as CrashReplay;

test('the real falls: some come back, one does not, and selling is right in one', () => {
  assert.ok(doc.episodes.length >= 3);
  const gains = doc.episodes.map(ep => ({ held: hold(ep, 100_000).gain, sold: sellAtFirstFall(ep, 100_000).gain }));
  assert.ok(gains.some(g => g.held > 0 && g.held > g.sold));
  assert.ok(gains.some(g => g.held < 0 && g.sold > g.held));
});

test('nothing shown during a game gives away when it was or how it ends', () => {
  for (const ep of doc.episodes) {
    assert.notEqual(about(ep.id).title, 'A group of shares', ep.id);
    const g: Game = { episode: ep.id, amount: 100_000, choices: [] };
    const told = [about(ep.id).title, about(ep.id).holds];
    for (let i = 0; i < decisions(ep); i++) {
      const p = play(ep, g);
      told.push(...feel(ep, p.at), announce(ep, p), elapsed(ep, p.at));
      assert.ok(feel(ep, p.at).length >= 2);
      g.choices.push(i % 5 === 2 ? sell(0.5) : HOLD);
    }
    for (const t of told) {
      assert.doesNotMatch(t, /\b(19|20)\d\d\b(?!,)|January|February|March|April|June|July|August|September|October|November|December|NIFTY|undefined|NaN/, t);
    }
    assert.match(story(ep).join(' '), /20\d\d/);
  }
});
