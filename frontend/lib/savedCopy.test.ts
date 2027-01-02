// Files that a person brings in are someone else's until they are read, so most of this tries to do harm with one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addFund, addStock, emptyHoldings, type HoldingsState } from './holdings.ts';
import { lock, unlock } from './copyLock.ts';
import { MUCH, parseNote, remind } from './copyNote.ts';
import { addGoal, emptyState, type Goal, type GoalsState, type Track } from './goals.ts';
import { STORED } from './legal.ts';
import { makeNote } from './notes.ts';
import { buy, buyFund, newPortfolio, sell, type Portfolio } from './paper.ts';
import {
  contents, type Copy, fileName, fileText, hasWork, type Here, MAX_BYTES, NOT_COPIED, openContents, openCopy, PARTS, type Plan, planOf, put, readHere, rowsOf, type Shelf,
} from './savedCopy.ts';

const NOW = new Date('2027-01-01T06:00:00Z');
const bytes = (s: string) => new TextEncoder().encode(s);

/** A browser's storage, with as much room as it is given. */
class Browser implements Shelf {
  kept: Map<string, string>;
  room: number;
  refuses: (key: string, value: string) => boolean = () => false;
  constructor(kept: Record<string, unknown> = {}, room = Infinity) { this.kept = new Map(Object.entries(kept).map(([k, v]) => [`stocksense.${k}`, typeof v === 'string' ? v : JSON.stringify(v)])); this.room = room; }
  getItem(k: string) { return this.kept.get(k) ?? null; }
  removeItem(k: string) { this.kept.delete(k); }
  setItem(k: string, v: string) {
    const used = [...this.kept].reduce((n, [a, b]) => n + (a === k ? 0 : a.length + b.length), 0);
    if (this.refuses(k, v) || used + k.length + v.length > this.room) throw Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' });
    this.kept.set(k, v);
  }
  all() { return Object.fromEntries(this.kept); }
}

const made = (b: Browser) => fileText({ saved: readHere(b).values }, NOW);
const opened = (text: string): Copy => { const o = openCopy(bytes(text)); assert.equal(o.is, 'copy', o.is === 'no' ? o.why : ''); return (o as { copy: Copy }).copy; };
const refused = (text: string | Uint8Array): string => { const o = openCopy(typeof text === 'string' ? bytes(text) : text); assert.equal(o.is, 'no', JSON.stringify(o).slice(0, 300)); return (o as { why: string }).why; };
const withSaved = (saved: unknown, more: object = {}) => JSON.stringify({ about: 'x', app: 'StockSense', format: 1, made: NOW.toISOString(), saved, ...more });
const bring = (b: Browser, copy: Copy, how: 'replace' | 'both' = 'replace') => { const here = readHere(b), plan = planOf(here, copy, how); return { plan, done: put(b, plan.writes, here.raw) }; };
const json = (b: Browser, key: string) => JSON.parse(b.getItem(`stocksense.${key}`) ?? 'null');

// ── a browser with something of everything in it ──

const must = <T extends { ok: boolean }>(r: T) => { assert.ok(r.ok); return r as Extract<T, { ok: true }>; };
const note = makeNote({ reasons: ['debt'], words: 'Little debt, and my aunt’s firm buys from them', sellIf: ['gone'], sellWords: 'If it borrows' }, null, NOW)!;
const track = (over: Partial<Track> = {}): Track => ({ began: '2026-01-10', from: '2026-01-10', by: '2028-01-10', cost: 225_000, lump: 30_000, put: 30_000, sip: 7_500, risk: 'moderate', seen: { target: 200_000, years: 2, saved: 30_000 },
  updates: [{ on: '2026-06-10', value: 70_000, put: 67_500, shares: 20_000 }], holds: ['stock:TCS', 'fund:119551'], looked: '2026-12-01', ...over });
const goal = (id: number, over: Partial<Goal> = {}): Goal => ({ id, kind: 'car', name: 'Car', target: 200_000, years: 2, saved: 30_000, split: 2, ...over });

function practice(): Portfolio {
  let p = must(buy(newPortfolio(new Date('2026-12-01T05:00:00Z')), { symbol: 'INFY', name: 'Infosys', sector: 'IT Services', qty: 10, price: 1_100, stopPct: 8 }, new Date('2026-12-01T05:00:00Z'))).portfolio;
  p = must(buyFund(p, { code: 120716, name: 'UTI Nifty 50 Index Fund', category: 'Index Fund', nav: 180, navDate: '2026-12-01', amount: 5_000 }, new Date('2026-12-02T05:00:00Z'))).portfolio;
  p = { ...p, positions: p.positions.map(x => ({ ...x, note })) };
  p = must(sell(p, 'INFY', 4, 1_150, new Date('2026-12-09T05:00:00Z'))).portfolio;
  p = { ...p, trades: p.trades.map(t => (t.side === 'SELL' ? { ...t, note, why: 'worried' as const, stood: { debt: 'holds' as const }, priceDay: '2026-12-09' } : t)),
    applied: [{ symbol: 'INFY', name: 'Infosys', exDate: '2026-12-20', before: 6, shares: 2, added: 6, part: 0, dividend: null, cash: 0, bonus: 2 }] };
  return p;
}

function owned(): HoldingsState {
  let s = addStock(emptyHoldings(), { symbol: 'TCS', qty: 5, avg: 3_200.5, note });
  s = addStock(s, { symbol: 'M&M', qty: 2, avg: 2_900, from: 'paper' });
  s = addFund(s, { code: 119551, name: 'An index fund', invested: 10_000, units: 55.123, value: null });
  s = addFund(s, { code: 119551, name: 'An index fund', invested: 9_000, units: null, value: 9_500, plan: 'regular' });
  return { ...s, cash: 12_000, complete: true, holdings: s.holdings.map(h => (h.id === 1 ? { ...h, bought: '2025-06-02' } : h)) };
}

const FUND = { code: 120716, name: 'UTI Nifty 50 Index Fund', category: 'Index Fund', nav: 180, navDate: '2026-12-01', regularNav: 170, gap: 0.5, gapYears: 3, from: 'fund', rate: 0.11, shares: 1 };
const FULL: Record<string, unknown> = {
  goals: { version: 1, goals: [goal(1, { track: track() }), goal(4, { kind: 'house', name: 'घर', target: 2_000_000, years: 7 })], nextId: 5, monthlyBudget: 15_000, toldBad: true, loose: { of: 50_000, rest: 20_000 } } satisfies GoalsState,
  holdings: owned(), paper: practice(),
  course: { version: 1, done: ['why-invest', 'options'], best: { 'why-invest': 3, 'options': 2 }, last: 'options' },
  'course.after': { version: 1, done: ['tips'], best: { tips: 3 }, last: 'tips' },
  recall: { version: 1, lessons: { 'why-invest': { on: '2026-12-20', step: 1, asked: ['a'], missed: 'b' } }, round: { on: '2026-12-22', n: 2 }, later: { on: '2026-12-25', times: 1 } },
  profile: { version: 1, capital: 50_000, horizon: '5y', risk: 'moderate', sectors: ['it'], assumed: 100_000 },
  watchlist: ['INFY', 'BAJAJ-AUTO'], screens: [{ name: 'My filter', query: 'min_roe=15' }],
  crash: { v: 1, now: { episode: 'covid', amount: 100_000, choices: [{ do: 'hold' }] }, played: { gfc: { episode: 'gfc', amount: 50_000, choices: [{ do: 'sell', part: 0.5 }, { do: 'add', amount: 1_000 }] } } },
  spot: { v: 1, now: { id: 'c2', picks: ['loss'], step: 'read' }, read: { c1: ['cash', 'pledge'] } },
  firstOrder: { v: 1, now: { symbol: 'INFY', name: 'Infosys', base: 1_100, amount: 10_000, scene: 'busy', day: 'up', stage: 'ticket', ticket: null }, tries: 2, checks: ['broker', 'nominee'], why: 'Because', sell: 'If' },
  firstSip: { v: 1, now: { purpose: 'Car', goal: 1, fund: FUND, amount: 5_000, years: 7, stage: 'kyc', day: 5, payday: 1, raise: 10 }, been: true, checks: ['direct'] },
  sell: { v: 1, step: 'bank', what: { kind: 'stock', name: 'TCS', price: 3_500, tax: 'equity', symbol: 'TCS', held: 1 }, buys: [{ day: '2025-02-03', qty: 5, price: 3_200 }], why: 'need', by: '2027-03-01', need: 9_000, qty: 3, total: 100_000, others: { short: 0, long: 2_000 }, load: null, days: 1 },
  owner: { version: 1, path: 'owner', seen: ['checks'] },
  changes: { version: 1, now: { at: '2026-12-31T05:00:00.000Z', through: '2026-12-30', snaps: { INFY: { at: '2026-12-31T05:00:00.000Z', quarter: '2026-09-30', checks: { debt: 'pass' } } }, ids: ['x'] }, before: null },
  'tax.slab': 20, theme: 'dark', 'course.lang': 'hi',
};

test('every kind of thing the policy lists is in the copy, or left out for a reason', () => {
  assert.deepEqual([...Object.keys(PARTS), ...Object.keys(NOT_COPIED)].sort(), STORED.map(s => s.key).sort());
  assert.deepEqual(Object.keys(FULL).map(k => `stocksense.${k}`).sort(), Object.keys(PARTS).sort(), 'the example has all of them');
});

test('save, delete everything, bring it back: each thing is as it was, and as its own page saved it', () => {
  const old = new Browser(FULL), here = readHere(old);
  assert.deepEqual(here.unread, []);
  for (const k of Object.keys(PARTS)) assert.deepEqual(here.values[k], k === 'stocksense.theme' || k === 'stocksense.course.lang' ? old.getItem(k) : JSON.parse(old.getItem(k)!), k);
  const copy = opened(made(old));
  assert.deepEqual(copy.partly, []);
  const fresh = new Browser();
  assert.ok(bring(fresh, copy).done.ok);
  assert.deepEqual(Object.keys(fresh.all()).sort(), Object.keys(old.all()).sort());
  for (const [k, v] of Object.entries(old.all())) assert.deepEqual(k === 'stocksense.theme' || k === 'stocksense.course.lang' ? fresh.getItem(k) : JSON.parse(fresh.getItem(k)!), k === 'stocksense.theme' || k === 'stocksense.course.lang' ? v : JSON.parse(v), k);
  assert.equal(made(fresh), made(old)); // and a copy of the copy is the same file
  for (const how of ['replace', 'both'] as const) assert.deepEqual(planOf(readHere(fresh), copy, how).writes, {}, 'bringing it in twice changes nothing');
});

// The oldest shapes, from the tests of each page.
const OLDEST: Record<string, unknown> = {
  goals: { version: 1, goals: [{ id: 1, kind: 'house', name: 'Home', target: 2_000_000, years: 7, saved: 0 }], nextId: 2, monthlyBudget: null },
  holdings: { version: 1, holdings: [{ id: 1, kind: 'stock', symbol: 'TCS', qty: 5, avg: 3_200 }, { id: 2, kind: 'fund', code: 1, name: 'F', invested: 100, units: null, value: 120 }], cash: 0, nextId: 3 },
  paper: '{"version":1,"startedAt":"2026-11-12T05:00:00.000Z","startCash":100000,"cash":88988.05,"positions":[{"symbol":"INFY","name":"Infosys","sector":"IT Services","qty":10,"avgCost":1100,"buyCharges":11.95,"stopPct":8,"openedAt":"2026-11-12"}],"trades":[{"id":1,"at":"2026-11-12T05:00:00.000Z","symbol":"INFY","side":"BUY","qty":10,"price":1100,"charges":11.95,"reason":"order","pnl":null}],"nextId":2}',
  course: { version: 1, done: ['why-invest'], best: { 'why-invest': 2 }, last: null },
  profile: '{"version":1,"capital":100000,"horizon":"3y","risk":"moderate","sectors":[]}',
  firstSip: { v: 1, now: null, checks: [] },
  watchlist: ['TCS'],
};
test('what was saved long ago is copied and comes back, without being made into something newer', () => {
  const old = new Browser(OLDEST), copy = opened(made(old)), fresh = new Browser();
  assert.deepEqual([readHere(old).unread, copy.partly], [[], []]);
  assert.ok(bring(fresh, copy).done.ok);
  for (const k of ['goals', 'holdings', 'paper', 'course', 'profile', 'watchlist']) assert.deepEqual(json(fresh, k), json(old, k), k);
  assert.ok(!('split' in json(fresh, 'goals').goals[0]) && !('toldBad' in json(fresh, 'goals')) && !('funds' in json(fresh, 'paper')));
});

/** A file made on 1 January 2027, as it stands. It must open for as long as the site exists: never change it. */
const FIRST_FILE = '{"about":"A copy of what you saved on StockSense.","app":"StockSense","format":1,"made":"2027-01-01T06:00:00.000Z","saved":{"stocksense.goals":{"version":1,"goals":[{"id":1,"kind":"car","name":"Car","target":200000,"years":2,"saved":30000,"split":2}],"nextId":2,"monthlyBudget":null,"toldBad":true},"stocksense.holdings":{"version":1,"holdings":[{"id":1,"kind":"stock","symbol":"TCS","qty":5,"avg":3200.5}],"cash":0,"nextId":2},"stocksense.watchlist":["INFY"],"stocksense.theme":"dark","stocksense.tax.slab":20}}';
test('the first file ever made still opens', () => {
  const copy = opened(FIRST_FILE);
  assert.deepEqual(copy.partly, []);
  assert.deepEqual(rowsOf(copy.values).map(r => `${r.label}: ${r.says}`), ['Goals: 1 goal', 'What you own: 1 company', 'Watchlist: 1 company', 'Settings: theme, tax slab']);
});

test('nothing that isn’t ours, or is secret, gets into the file', () => {
  const b = new Browser(FULL);
  b.kept.set('sb-abc-auth-token', 'SECRET'); b.kept.set('stocksense.token', 'SECRET'); b.kept.set('other', 'SECRET'); b.kept.set('stocksense.copy', '{"v":1,"no":true}');
  b.kept.set('stocksense.paper', JSON.stringify({ ...practice(), token: 'SECRET' }));
  assert.ok(!made(b).includes('SECRET') && !made(b).includes('"stocksense.copy"'));
});

test('the file says what it is, and its name carries the Indian day', () => {
  assert.match(made(new Browser(FULL)), /^{"about":"A copy of what you saved on StockSense\. To use it, open StockSense/);
  assert.equal(fileName(new Date('2026-12-31T20:00:00Z')), 'stocksense-copy-2027-01-01.txt');
});

// ── files that are something else, damaged or hostile ──

test('a file of another kind, an empty one and a huge one are refused in words', () => {
  assert.match(refused(''), /nothing in this file/);
  for (const x of ['hello', '%PDF-1.7', 'PK\u0003\u0004', '<html></html>', '[]', 'null', '1', '"StockSense"', '{}', '{"app":"Other","format":1}', '{"app":"StockSense"}', '{"app":"StockSense","format":"1"}', '{"app":"StockSense","format":0}', 'name,qty\nTCS,5']) assert.match(refused(x), /isn’t a StockSense copy/, x);
  assert.match(refused(new Uint8Array([0xff, 0xfe, 0x7b, 0])), /isn’t a StockSense copy/);
  assert.match(refused(new Uint8Array(MAX_BYTES + 1)), /too large/);
  assert.match(refused('hello'), /Nothing here was changed\.$/);
});

test('a copy cut short anywhere is refused, whatever was lost', () => {
  const whole = made(new Browser(FULL));
  for (let n = 1; n < whole.length; n += 97) refused(whole.slice(0, n));
  assert.match(refused(whole.slice(0, -1)), /only part of it arrived/);
  opened(`\ufeff${whole}\r\n`); // opened and saved again by Notepad
});

test('a newer file, or one with a kind of thing this page doesn’t know, says to load the page again', () => {
  assert.match(refused(withSaved({}, { format: 2 })), /newer version/);
  assert.match(refused(withSaved({ 'stocksense.goals': FULL.goals, 'stocksense.somethingNew': 1 })), /newer version/);
});

test('a field this page doesn’t know is left out, and said so', () => {
  const copy = opened(withSaved({ 'stocksense.goals': { ...FULL.goals as object, colour: 'red' }, 'stocksense.course': { version: 1, done: ['why-invest', 'a-lesson-gone-since'], best: {}, last: null } }));
  assert.deepEqual(copy.partly, ['Goals', 'Lessons']);
  assert.ok(!JSON.stringify(copy.values).includes('red'));
});

test('names that aren’t ours, or that the copy never holds, are refused', () => {
  for (const k of ['other', '__proto__', 'stocksense.ui', 'stocksense.copy', 'stocksense.install', 'stocksense.check', 'constructor', 'stocksense.', 'sb-abc-auth-token', 'stocksense.goals/../x']) refused(`{"app":"StockSense","format":1,"made":"${NOW.toISOString()}","saved":{"stocksense.goals":${JSON.stringify(FULL.goals)},"${k}":"x"}}`);
  refused(withSaved(FULL.goals));
  for (const saved of [null, [], 'x', 1]) refused(withSaved(saved));
  refused(withSaved({}));
  refused(withSaved({ 'stocksense.theme': 'dark' }, { extra: 1 }));
  refused(withSaved({ 'stocksense.theme': 'dark' }, { locked: {} }));
  for (const at of [null, 5, 'yesterday', '2027-13-45T00:00:00Z', '<b>1</b>']) refused(withSaved({ 'stocksense.theme': 'dark' }, { made: at }));
});

const G = FULL.goals as GoalsState, H = FULL.holdings as HoldingsState, P = FULL.paper as Portfolio;
const BAD: [string, unknown][] = [
  ...[null, 1, 'x', [], {}, { ...G, version: 2 }, { ...G, goals: {} }, { ...G, goals: [null] }, { ...G, goals: [{ ...G.goals[0], target: 1e300 }] }, { ...G, goals: [{ ...G.goals[0], target: -5 }] }, { ...G, goals: [{ ...G.goals[0], years: '2' }] },
    { ...G, goals: [{ ...G.goals[0], name: 'x'.repeat(61) }] }, { ...G, goals: [{ ...G.goals[0], name: { toString: 1 } }] }, { ...G, goals: [{ ...G.goals[0], kind: 'yacht' }] }, { ...G, goals: Array.from({ length: 11 }, (_, i) => goal(i + 1)) },
    { ...G, goals: [goal(1, { track: { ...track(), sip: -1 } })], nextId: 2, monthlyBudget: -1 }, { ...G, goals: [goal(1, { track: { ...track(), updates: [{ on: '2026-02-31', value: 1, put: 1 }] } })] }, { ...G, nextId: 1 }, { ...G, goals: [goal(1, { track: 'x' as never })] }, { ...G, goals: [goal(1, { track: { ...track(), sip: -1 } })] }, { ...G, loose: { of: 5, rest: -1 } }, { ...G, loose: { of: 'x', rest: 1 } }, { ...G, loose: { of: null, rest: 1e300 } }, { ...G, loose: 5 }].map(v => ['goals', v] as [string, unknown]),
  ...[null, { ...H, version: 9 }, { ...H, holdings: [{ ...H.holdings[0], bought: 'soon' }] }, { ...H, holdings: [{ ...H.holdings[0], note: { v: 1, at: 'x' } }] }, { ...H, cash: -1 }, { ...H, cash: 1e99 }, { ...H, holdings: [...H.holdings, H.holdings[0]] }, { ...H, holdings: [{ ...H.holdings[0], symbol: '../../x' }] }, { ...H, holdings: [{ ...H.holdings[0], symbol: '<img src=x>' }] },
    { ...H, holdings: [{ ...H.holdings[0], qty: 1.5 }] }, { ...H, holdings: [{ ...H.holdings[0], qty: -1 }] }, { ...H, holdings: [{ ...H.holdings[2], name: 'x'.repeat(5_000) }] }, { ...H, holdings: Array.from({ length: 101 }, (_, i) => ({ id: i + 1, kind: 'stock', symbol: `S${i}`, qty: 1, avg: 1 })) }].map(v => ['holdings', v] as [string, unknown]),
  ...[null, { ...P, cash: null }, { ...P, cash: 1e300 }, { ...P, positions: [{ ...P.positions[0], symbol: 'a b' }] }, { ...P, positions: [{ ...P.positions[0], qty: -5 }] }, { ...P, positions: [{ ...P.positions[0], name: 'x'.repeat(501) }] }, { ...P, trades: [{ ...P.trades[0], side: 'STEAL' }] },
    { ...P, trades: [{ ...P.trades[0], at: 'someday' }] }, { ...P, trades: [{ ...P.trades[0], price: -1 }] }, { ...P, trades: Array.from({ length: 5_001 }, () => P.trades[0]) }, { ...P, funds: [{ ...P.funds![0], navDate: '2026-99-99' }] }, { ...P, fundTrades: [{}] }, { ...P, applied: ['x'] }, { ...P, trades: [{ ...P.trades[0], stood: 5 }] }, { ...P, nextId: 'x' }].map(v => ['paper', v] as [string, unknown]),
  ...[null, {}, { ...FULL.profile as object, risk: 'yolo' }, { ...FULL.profile as object, capital: -1 }, { ...FULL.profile as object, sectors: ['x'.repeat(501)] }, { ...FULL.profile as object, sectors: 'it' }].map(v => ['profile', v] as [string, unknown]),
  ...[null, {}, 'INFY', [1], ['INFY', null], ['lower'], ['A/../B'], ['INFY', 'INFY'], Array.from({ length: 51 }, (_, i) => `S${i}`)].map(v => ['watchlist', v] as [string, unknown]),
  ...[null, {}, 5].map(v => ['screens', v] as [string, unknown]),
  ...['course', 'course.after', 'recall', 'crash', 'spot', 'firstOrder', 'firstSip', 'sell', 'owner', 'changes'].flatMap(k => [null, 5, 'x', []].map(v => [k, v] as [string, unknown])),
  ...[7, '20', null, {}].map(v => ['tax.slab', v] as [string, unknown]), ...['neon', null, {}, ['dark']].map(v => ['theme', v] as [string, unknown]), ...['fr', 1, ['hi']].map(v => ['course.lang', v] as [string, unknown]),
];
test(`a copy with one bad part is refused whole, and the part is named (${BAD.length} ways)`, () => {
  for (const [k, v] of BAD) assert.match(refused(withSaved({ 'stocksense.watchlist': ['INFY'], ...{ [`stocksense.${k}`]: v } })), /A part of this copy is damaged or was changed: .+ none of it can be used/, `${k}: ${JSON.stringify(v).slice(0, 120)}`);
});

test('any one value swapped for something nasty is refused or cleaned, and never comes through', () => {
  const nasty = [null, -1, 1e308, '<script>alert(1)</script>', '', [], {}, [[]], { length: 1e9 }, true, '9'.repeat(1_000)];
  let tried = 0, through = 0;
  const walk = (at: unknown, path: (string | number)[], visit: (path: (string | number)[]) => void) => {
    visit(path);
    if (at && typeof at === 'object') for (const k of Object.keys(at)) walk((at as Record<string, unknown>)[k], [...path, k], visit);
  };
  const saved = readHere(new Browser(FULL)).values;
  walk(saved, [], path => {
    if (!path.length) return;
    for (const bad of nasty) {
      const mad = structuredClone(saved) as Record<string, unknown>;
      let o = mad as Record<string | number, unknown>;
      for (const k of path.slice(0, -1)) o = o[k] as typeof o;
      o[path.at(-1)!] = bad;
      tried++;
      const r = openCopy(bytes(withSaved(mad)));
      if (r.is !== 'copy') continue;
      through++;
      // What came through is a browser that a page can read, and that gives the same again.
      const b = new Browser();
      assert.ok(bring(b, r.copy).done.ok);
      assert.deepEqual(readHere(b).unread, [], path.join('.'));
      assert.deepEqual(opened(made(b)).partly, [], path.join('.'));
      rowsOf(r.copy.values);
    }
  });
  assert.ok(tried > 2_000 && through < tried / 2, `${tried} tried, ${through} came through`);
});

test('a file made to reach into objects, or to nest without end, does nothing', () => {
  const at = NOW.toISOString();
  const poison = `{"app":"StockSense","format":1,"made":"${at}","saved":{"stocksense.recall":{"version":1,"lessons":{"__proto__":{"on":"2026-12-20","step":1,"asked":[],"polluted":1},"constructor":{"on":"2026-12-20","step":1,"asked":[]}},"round":null,"later":null},"stocksense.crash":{"v":1,"now":null,"played":{"__proto__":{"episode":"__proto__","amount":50000,"choices":[]}}},"stocksense.watchlist":["INFY"],"__proto__":{"polluted":1}}}`;
  refused(poison);
  const o = openCopy(bytes(poison.replace(',"__proto__":{"polluted":1}}}', '}}')));
  assert.equal(o.is, 'copy');
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  const deep = '['.repeat(400_000) + ']'.repeat(400_000);
  for (const k of ['goals', 'watchlist', 'screens', 'course', 'paper', 'theme']) refused(`{"app":"StockSense","format":1,"made":"${at}","saved":{"stocksense.${k}":${deep}}}`);
  refused(`{"app":"StockSense","format":1,"made":"${at}","saved":{"stocksense.goals":{"version":1,"goals":${deep},"nextId":1}}}`);
  refused(deep);
});

test('a file of ten million characters that looks right is dealt with quickly', () => {
  const t0 = performance.now();
  openCopy(bytes(withSaved({ 'stocksense.watchlist': Array.from({ length: 900_000 }, (_, i) => `S${i}`) })));
  openCopy(bytes(withSaved({ 'stocksense.goals': { ...G, goals: Array.from({ length: 80_000 }, (_, i) => goal(i + 1)) } })));
  openCopy(bytes(withSaved({ 'stocksense.holdings': { ...H, holdings: Array.from({ length: 100_000 }, (_, i) => ({ id: i, kind: 'stock', symbol: `S${i}`, qty: 1, avg: 1 })) } })));
  assert.ok(performance.now() - t0 < 20_000);
});

// ── when this browser has things already ──

const mixed = () => new Browser({
  goals: { version: 1, goals: [goal(1, { saved: 40_000, track: track({ holds: ['stock:TCS'] }) }), goal(2, { name: 'Bike', target: 90_000 })], nextId: 3, monthlyBudget: null, toldBad: true },
  holdings: addStock(addStock(emptyHoldings(), { symbol: 'TCS', qty: 1, avg: 3_000 }), { symbol: 'ITC', qty: 9, avg: 400 }),
  paper: newPortfolio(NOW), watchlist: ['SBIN', 'INFY'], course: { version: 1, done: ['why-invest'], best: { 'why-invest': 2, sizing: 1 }, last: 'sizing' }, screens: [{ name: 'my FILTER', query: 'max_pe=10' }], theme: 'light',
});

test('replacing makes the work here what it was there, and keeps a setting the file says nothing of', () => {
  const b = mixed();
  const copy = opened(withSaved({ 'stocksense.goals': FULL.goals }));
  const { plan, done } = bring(b, copy);
  assert.ok(done.ok);
  assert.deepEqual(Object.keys(b.all()).sort(), ['stocksense.goals', 'stocksense.theme']);
  assert.deepEqual(json(b, 'goals'), FULL.goals);
  assert.deepEqual(plan.rows.find(r => r.label === 'Watchlist'), { label: 'Watchlist', file: null, here: '2 companies', after: null });
});

test('keeping both adds what isn’t here, and what is in both stays as it is here', () => {
  const b = mixed(), before = mixed(), copy = opened(made(new Browser(FULL)));
  const { plan, done } = bring(b, copy, 'both');
  assert.ok(done.ok);
  const goals = json(b, 'goals') as GoalsState;
  assert.deepEqual(goals.goals.map(g => [g.id, g.name]), [[1, 'Car'], [2, 'Bike'], [3, 'Car'], [4, 'घर']]);
  assert.deepEqual(goals.goals.map(g => g.track?.holds), [['stock:TCS'], undefined, ['fund:119551'], undefined]); // a share belongs to one goal
  assert.equal(json(b, 'firstSip').now.goal, 3, 'the rehearsal follows its goal to the new number');
  const held = json(b, 'holdings') as HoldingsState;
  assert.deepEqual(held.holdings.map(h => (h.kind === 'stock' ? `${h.symbol} ${h.qty}` : `${h.code} ${h.plan ?? ''}`)), ['TCS 1', 'ITC 9', 'M&M 2', '119551 ', '119551 regular']);
  assert.ok(held.cash === 0 && !held.complete && new Set(held.holdings.map(h => h.id)).size === 5);
  for (const k of ['paper', 'theme']) assert.equal(b.getItem(`stocksense.${k}`), before.getItem(`stocksense.${k}`), k);
  assert.deepEqual(json(b, 'watchlist'), ['SBIN', 'INFY', 'BAJAJ-AUTO']);
  assert.deepEqual(json(b, 'course'), { version: 1, done: ['why-invest', 'options'], best: { 'why-invest': 3, 'options': 2, sizing: 1 }, last: 'sizing' });
  assert.deepEqual(json(b, 'screens'), [{ name: 'my FILTER', query: 'max_pe=10' }]);
  assert.deepEqual(json(b, 'profile'), FULL.profile); // nothing here, so the file's
  assert.match(plan.rows.find(r => r.label === 'Practice portfolio')!.note!, /can’t be joined/);
  assert.deepEqual(readHere(b).unread, []);
  assert.deepEqual(planOf(readHere(b), copy, 'both').writes, {}, 'a second time adds nothing');
});

test('what of a goal is in the list comes along, and is asked again when it joins another list', () => {
  const g = goal(1, { saved: 40_000, holds: ['stock:TCS'], away: { rupees: 5_000, from: 3 } }), file = { version: 1, goals: [g], nextId: 2, monthlyBudget: null, looseIn: 'list' } as GoalsState;
  const copy = opened(withSaved({ 'stocksense.goals': file })), fresh = new Browser({});
  assert.ok(bring(fresh, copy).done.ok);
  assert.deepEqual(json(fresh, 'goals'), file);
  const b = new Browser({ goals: { version: 1, goals: [goal(1, { name: 'Bike', holds: ['stock:TCS'] })], nextId: 2, monthlyBudget: null } });
  assert.ok(bring(b, copy, 'both').done.ok);
  const both = (json(b, 'goals') as GoalsState).goals;
  assert.deepEqual(both.map(x => [x.name, x.holds, x.away]), [['Bike', ['stock:TCS'], undefined], ['Car', undefined, undefined]]); // a share belongs to one goal
});

test('what is in no goal comes along, is asked again when goals join others, and alone is still worth keeping', () => {
  const state = (over: Partial<GoalsState>): GoalsState => ({ version: 1, goals: [], nextId: 1, monthlyBudget: null, ...over });
  const join = (here: GoalsState | null, file: GoalsState) => { const b = new Browser(here ? { goals: here } : {}), copy = opened(withSaved({ 'stocksense.goals': file })), { plan } = bring(b, copy, 'both'); assert.deepEqual(planOf(readHere(b), copy, 'both').writes, {}); return { loose: json(b, 'goals').loose, note: plan.rows[0].note }; };
  const mine = { of: null, rest: 7 }, theirs = { of: 50_000, rest: 20_000 }, file = state({ goals: [goal(1)], nextId: 2, loose: theirs });
  assert.deepEqual(join(null, file).loose, theirs);
  assert.deepEqual(join(state({}), file).loose, theirs);
  const asked = join(state({ goals: [goal(1, { name: 'Bike' })], nextId: 2, loose: mine }), file);
  assert.equal(asked.loose, undefined);
  assert.match(asked.note!, /will ask again how much is in no goal/);
  assert.equal(join(state({ goals: [goal(1, { name: 'Bike' })], nextId: 2 }), file).loose, undefined);
  assert.deepEqual(join(state({ goals: [goal(1)], nextId: 2, loose: mine }), file).loose, mine); // no goal came, so what was said here holds
  const only = readHere(new Browser({ goals: state({ monthlyBudget: 5_000, loose: theirs }) })).values;
  assert.deepEqual(rowsOf(only), [{ label: 'Goals', says: 'what you put away a month, money in no goal' }]);
  assert.ok(hasWork(only), 'so nobody replaces it without being asked');
});

test('the same goal under another number is one goal, and ten is the most', () => {
  const nine = Array.from({ length: 9 }, (_, i) => goal(i + 1, { name: `G${i}` }));
  const b = new Browser({ goals: { version: 1, goals: nine, nextId: 10, monthlyBudget: null } });
  const copy = opened(withSaved({ 'stocksense.goals': { version: 1, goals: [goal(7, { name: 'G0' }), goal(8, { name: 'New' }), goal(9, { name: 'Newer' })], nextId: 10, monthlyBudget: null } }));
  const plan = planOf(readHere(b), copy, 'both');
  assert.deepEqual(JSON.parse(plan.writes['stocksense.goals']!).goals.map((g: Goal) => g.name), [...nine.map(g => g.name), 'New']);
  assert.match(plan.rows[0].note!, /1 from the file won’t fit/);
});

test('someone who only looked around has nothing to lose, and is asked nothing', () => {
  assert.ok(!hasWork(readHere(new Browser({ theme: 'dark', goals: emptyState(), course: { version: 1, done: [], best: {}, last: 'why-invest' } })).values));
  assert.ok(hasWork(readHere(new Browser({ goals: addGoal(emptyState(), 'car') })).values));
});

test('what this browser itself can’t read is named, left out of the copy, and doesn’t stop the rest', () => {
  const b = new Browser({ ...FULL, goals: '{bad', holdings: { ...H, holdings: [...H.holdings, { kind: 'stock', symbol: 'X' }] } }), here = readHere(b);
  assert.deepEqual(here.unread, ['Goals', 'What you own']);
  const copy = opened(made(b));
  assert.ok(!('stocksense.goals' in copy.values));
  assert.equal((copy.values['stocksense.holdings'] as HoldingsState).holdings.length, 4);
});

// ── all or nothing ──

const planFor = (b: Browser): { here: Here; plan: Plan } => { const here = readHere(b); return { here, plan: planOf(here, opened(made(new Browser(FULL))), 'replace') }; };

test('if any one thing can’t be saved, all of it is as it was before', () => {
  const keys = Object.keys(planFor(mixed()).plan.writes);
  assert.ok(keys.length > 12);
  for (const stop of keys) {
    const b = mixed(), before = b.all(), { here, plan } = planFor(b);
    if (plan.writes[stop] === null) continue;
    b.refuses = (k, v) => k === stop && v === plan.writes[stop];
    assert.deepEqual(put(b, plan.writes, here.raw), { ok: false, why: 'full' }, stop);
    assert.deepEqual(b.all(), before, stop);
  }
});

test('a full browser can be replaced, one too small for the copy is left alone, and one that refuses is told apart', () => {
  const size = (b: Browser) => Object.entries(b.all()).reduce((n, [k, v]) => n + k.length + v.length, 0);
  const copy = opened(made(new Browser(FULL))), other = new Browser(FULL);
  other.kept.set('stocksense.watchlist', '["SBIN"]');
  other.room = size(new Browser(FULL)) + 20;
  assert.ok(bring(other, copy).done.ok);
  const small = new Browser({ watchlist: ['SBIN'] }, 500);
  assert.deepEqual(bring(small, copy).done, { ok: false, why: 'full' });
  assert.deepEqual(small.all(), { 'stocksense.watchlist': '["SBIN"]' });
  const silent = new Browser();
  silent.setItem = () => {}; // some browsers say yes and keep nothing
  assert.deepEqual(bring(silent, copy).done, { ok: false, why: 'refused' });
  const blocked: Shelf = { getItem: () => { throw new Error('SecurityError'); }, setItem() {}, removeItem() {} };
  assert.throws(() => readHere(blocked));
  assert.deepEqual(put(blocked, { 'stocksense.theme': 'dark' }, {}), { ok: false, why: 'refused' });
});

test('a change made in another tab since the choice was shown stops it, and undo brings back exactly what was here', () => {
  const b = mixed(), { here, plan } = planFor(b);
  b.setItem('stocksense.watchlist', '["LATER"]');
  const now = b.all();
  assert.deepEqual(put(b, plan.writes, here.raw), { ok: false, why: 'moved' });
  assert.deepEqual(b.all(), now);
  const again = mixed(), was = again.all(), p = planFor(again), done = put(again, p.plan.writes, p.here.raw);
  assert.ok(done.ok);
  assert.notDeepEqual(again.all(), was);
  assert.ok(put(again, done.before, {}).ok);
  assert.deepEqual(again.all(), was);
});

// ── with a password ──

test('a locked copy shows only when it was made, and opens into the same', async () => {
  const values = readHere(new Browser(FULL)).values, text = fileText({ locked: await lock(contents(values), 'a long password') }, NOW);
  assert.ok(!/TCS|INFY|Car|goals/.test(text.replace(/"data":"[^"]+"/, '')));
  const o = openCopy(bytes(text));
  assert.ok(o.is === 'locked' && o.made === NOW.toISOString());
  const inside = openContents((await unlock(o.locked, 'a long password'))!, o.made);
  assert.ok(inside.is === 'copy');
  assert.deepEqual(inside.copy.values, values);
  assert.equal(openContents('{"stocksense.goals":5}', o.made).is, 'no'); // what was locked is checked as strictly
  assert.equal(openContents('junk', o.made).is, 'no');
  assert.match(refused(JSON.stringify({ ...JSON.parse(text), locked: { by: 'x' } })), /damaged/);
});

// ── the reminder ──

test('the reminder comes once there is much to lose, on one day, and never after a copy or a no', () => {
  const on = (n: string | null, goals = 2, held = 2) => remind(parseNote(n), goals, held, '2027-01-02');
  assert.ok(on(null) && on('{bad') && on('{"v":1,"shown":"2027-01-02"}') && on(null, MUCH, 0) && on(null, 0, MUCH));
  assert.ok(!on(null, 1, 2) && !on('{"v":1,"shown":"2027-01-01"}') && !on('{"v":1,"no":true}') && !on('{"v":1,"made":"2027-01-01T00:00:00Z"}'));
  assert.deepEqual(parseNote('{"v":1,"made":"x","no":1,"shown":5}'), { v: 1 });
});
