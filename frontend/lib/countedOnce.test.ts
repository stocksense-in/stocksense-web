// node --test lib/countedOnce.test.ts
// Each rupee once: whatever someone owns, and however it got into the list, the total is the sum of its parts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Etf, EtfKind } from './etf.ts';
import type { Item } from './bringIn.ts';
import { alreadyIn, assetMix, bringInto, emptyHoldings, importPaper, notIn, parse, removeHolding, rows, sectorShares, setCash, setPlan, totals, type Bringing, type FundQuote, type HoldingsState, type Row, type StockQuote } from './checkup.ts';
import { quotesFor } from './etfHeld.ts';
import { claim, currentKeys, held, holdingKey, ownerOf, realHoldings } from './goalTrack.ts';
import { parse as parseGoals, type GoalsState } from './goals.ts';
import { addEtf, addFund, addStock } from './holdings.ts';
import { newPortfolio, type Portfolio } from './paperBook.ts';

/** The same numbers each run, so a failure can be run again. */
function dice(seed: number) {
  const next = () => { seed = (seed * 1_664_525 + 1_013_904_223) >>> 0; return seed / 2 ** 32; };
  return { next, int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)), one: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)] };
}
const close = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)), `${what}: ${a} and ${b}`);

const STOCKS = ['INFY', 'TCS', 'HDFCBANK', 'GOLDIAM'], KINDS: EtfKind[] = ['shares', 'gold', 'silver', 'bonds', 'cash', 'foreign', 'mixed'];
// Two have had other symbols, and one of them is in lists by its old one.
const ETFS: Etf[] = KINDS.map((kind, i) => ({
  symbol: `ETF${i}`, name: `ETF ${i}`, amc: 'A', kind, group: kind === 'shares' ? 'theme' : null, follows: ['Nifty Bank', 'Gold', 'Silver', 'G-Sec', 'Rate', 'Nasdaq 100', 'Mix'][i], pays_out: false,
  price: 11.37 * (i + 1), price_date: '2026-12-31', gap: { pct: 30 - i * 9, date: '2026-12-31', typical: 1 }, traded: 1e8, quiet: 0, sessions: 60, return_1y: 1, return_3y: 1, fall: -1, was: i < 2 ? [`OLD${i}`] : [], split: null,
}));
const SYMBOLS = ['OLD0', 'OLD1', ...ETFS.slice(1).map(e => e.symbol)];
const FUNDS: FundQuote[] = [['Equity', 'Flexi Cap', null], ['Debt', 'Liquid', null], ['Hybrid', 'Multi Asset Allocation', null], ['Index Fund', 'Index Fund (Equity)', 'NIFTY 50']].map(([group, category, tracks], i) => ({
  code: i + 1, name: `Fund ${i}`, amc: 'A', group: group!, category: category!, tracks, age_years: 8, min_investment: 100, return_1y: 1, return_3y: 1, return_5y: 1, rolling_3y_beat_pct: 60, rolling_3y_periods: 100, volatility: 1, max_drawdown: 1,
  nav: 17.3 * (i + 1), nav_date: '2026-12-31', regular: { nav: 15.1 * (i + 1), nav_date: '2026-12-31' },
} as FundQuote));
const stocks: Record<string, StockQuote> = Object.fromEntries(STOCKS.slice(0, 3).map((symbol, i) => [symbol, { symbol, name: symbol, sector: null, sector_label: i === 2 ? 'Banking' : 'IT Services', price: 901.25 * (i + 1) }])); // GOLDIAM has no price
const funds = Object.fromEntries(FUNDS.map(f => [f.code, f]));
const valued = (s: HoldingsState): Row[] => rows(s, stocks, funds, Object.fromEntries(Object.entries(quotesFor(s.holdings.flatMap(h => (h.kind === 'etf' ? [h.symbol] : [])), ETFS)).flatMap(([k, e]) => (e ? [[k, e]] : []))));

type Dice = ReturnType<typeof dice>;
function item(d: Dice): Item {
  const kind = d.one(['stock', 'etf', 'fund'] as const), qty = d.int(1, 400), avg = d.int(100, 90_000) / 100;
  if (kind === 'stock') { const symbol = d.one(STOCKS); return { kind, symbol, name: symbol, qty, avg }; }
  if (kind === 'etf') { const e = d.one(ETFS); return { kind, symbol: e.symbol, name: e.name, qty, avg, ...(e.was?.length && { was: e.was }) }; }
  const byValue = d.next() < 0.4;
  return { kind, code: d.int(1, 4), name: 'F', ...(d.next() < 0.4 && { plan: 'regular' as const }), units: byValue ? null : qty + 0.125, value: byValue ? qty * avg : null, invested: qty * avg };
}
function practice(d: Dice): Portfolio {
  const p = newPortfolio(new Date('2026-12-01T05:00:00Z'), d.int(0, 50_000)), at = '2026-12-01T05:00:00.000Z';
  const pos = (symbol: string, etf?: 'equity' | 'listed') => ({ symbol, name: symbol, sector: null, qty: d.int(1, 50), avgCost: 100, buyCharges: 1, stopPct: null, openedAt: at, ...(etf && { etf }) });
  return { ...p, positions: [pos(d.one(STOCKS)), ...(d.next() < 0.6 ? [pos(d.one(ETFS.slice(2)).symbol, 'equity')] : [])] };
}
/** One thing a person could do to the list. */
function act(s: HoldingsState, d: Dice): HoldingsState {
  const roll = d.next(), x = item(d);
  if (roll < 0.35) return x.kind === 'stock' ? addStock(s, x) : x.kind === 'etf' ? addEtf(s, { ...x, symbol: d.one(SYMBOLS) }) : addFund(s, { ...x });
  if (roll < 0.6) { const how: Bringing = d.next() < 0.3 ? { mode: 'replace' } : { mode: 'add', both: d.one(['file', 'sum'] as const) }; return bringInto(s, Array.from({ length: d.int(1, 6) }, () => item(d)), how).state; }
  if (roll < 0.7) return setCash(s, d.int(0, 1_000_000) / 100);
  if (roll < 0.8) return importPaper(s, practice(d));
  const h = s.holdings.length ? d.one(s.holdings) : null;
  return !h ? s : roll < 0.9 ? removeHolding(s, h.id) : setPlan(s, h.id, d.one(['direct', 'regular'] as const));
}
const EMPTY_GOALS = parseGoals(JSON.stringify({ version: 1, nextId: 4, monthlyBudget: null, goals: [1, 2, 3].map(id => ({ id, kind: 'car', name: `G${id}`, target: 200_000, years: 3, saved: 0, split: 2,
  track: { began: '2026-01-01', from: '2026-01-01', by: '2029-01-01', cost: 240_000, lump: 0, put: 0, sip: 5_000, risk: 'moderate', seen: { target: 200_000, years: 3, saved: 0 }, updates: [], holds: [] } })) }))!;

test('no set of shares, ETFs, funds, cash and goals makes the total differ from the sum of its parts', () => {
  let seen = 0, withEtf = 0, inGoals = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const d = dice(seed);
    let s = emptyHoldings(), goals: GoalsState = EMPTY_GOALS;
    for (let step = 0; step < 14; step++) {
      s = act(s, d);
      const keysOf = (id: number) => currentKeys(goals.goals.find(g => g.id === id)!.track!.holds, s, goals.goals.filter(g => g.id !== id));
      if (s.holdings.length && d.next() < 0.6) {
        // As the page does it: what another goal has can't be ticked, and what this one has is ticked already.
        const id = d.int(1, 3), theirs = goals.goals.filter(g => g.id !== id).flatMap(g => keysOf(g.id));
        const some = realHoldings(s).map(holdingKey).filter(k => !theirs.includes(k) && d.next() < 0.4);
        goals = parseGoals(JSON.stringify(claim(goals, id, [...keysOf(id).filter(() => d.next() < 0.7), ...some])))!;
      }
      const where = `seed ${seed}, step ${step}`, rs = valued(s), t = totals(rs, s.cash), m = assetMix(rs, s.cash);
      assert.deepEqual(parse(JSON.stringify(s)), s, `${where}: saved and read back`);
      // One line for one thing, whatever symbol it came by.
      const now = (h: HoldingsState['holdings'][number]) => (h.kind === 'fund' ? `fund ${h.code} ${h.plan}` : h.kind === 'etf' ? `etf ${h.symbol}` : `stock ${h.symbol}`);
      assert.equal(new Set(s.holdings.map(now)).size, s.holdings.length, `${where}: one line each`);
      assert.equal(rs.length, s.holdings.length, where);

      const parts = rs.reduce((a, r) => a + (r.value ?? 0), 0) + s.cash;
      close(t.whole, parts, `${where}: the total`);
      close(m.stocks + m.equityFunds + m.debtFunds + m.gold + m.cash, parts, `${where}: shares, bonds, gold and cash`);
      close(m.total, parts, `${where}: the mix's own total`);
      if (parts > 0) close(rs.reduce((a, r) => a + (r.weight ?? 0), 0) + s.cash / parts, 1, `${where}: the shares of everything`);
      for (const r of rs) close(r.split.equity + r.split.debt + r.split.gold, 1, `${where}: ${r.label}`);
      const counted = sectorShares(rs, t.whole).reduce((a, x) => a + x.value, 0);
      assert.ok(counted <= m.stocks + m.equityFunds + 1e-6, `${where}: sectors count shares, and never more than there are`);

      // A holding is in one goal at most, so the goals together never have more than there is.
      const real = realHoldings(s), worth = (hs: typeof real) => rs.filter(r => hs.some(h => h.id === r.id)).reduce((a, r) => a + (r.value ?? 0), 0);
      const has = real.map(holdingKey), each = goals.goals.map(g => held(s, rs, keysOf(g.id).filter(k => has.includes(k))));
      const mine = real.filter(h => goals.goals.some(g => keysOf(g.id).includes(holdingKey(h))));
      for (const h of real) assert.ok(goals.goals.filter(g => keysOf(g.id).includes(holdingKey(h))).length <= 1, `${where}: ${holdingKey(h)} in two goals`);
      const together = each.reduce((a, g) => a + g.value, 0);
      close(together, worth(mine), `${where}: the goals together`);
      assert.ok(together <= worth(real) + 1e-6, `${where}: goals have ${together} of ${worth(real)}`);
      for (const g of each) if (g.mix) close(g.mix.equity + g.mix.debt + g.mix.gold, 1, `${where}: a goal's mix`);
      seen++; if (real.some(h => h.kind === 'etf')) withEtf++; if (together > 0) inGoals++;
    }
  }
  assert.ok(seen === 5_600 && withEtf > 2_000 && inGoals > 2_000, `${seen}, ${withEtf}, ${inGoals}`); // or it tested nothing
});

test('both plans of one fund in two goals: when one is sold, the other isn’t counted for both', () => {
  const both = ['regular' as const, undefined].reduce((s, plan) => addFund(s, { code: 1, name: 'F', invested: 100, units: 10, value: null, ...(plan && { plan }) }), emptyHoldings());
  const goals = claim(claim(EMPTY_GOALS, 1, ['fund:1']), 2, ['fund:1-R']).goals, left = removeHolding(both, 2); // the direct plan
  const keys = (i: number) => currentKeys(goals[i].track!.holds, left, goals.filter((_, n) => n !== i));
  assert.deepEqual([keys(0), keys(1)], [['fund:1'], ['fund:1-R']]);
  assert.deepEqual([0, 1].map(i => held(left, valued(left), goals[i].track!.holds, goals.filter((_, n) => n !== i)).value), [0, 151]);
});

test('bringing in the same file twice changes nothing', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const d = dice(seed), before = Array.from({ length: 5 }, () => 0).reduce(s => act(s, d), emptyHoldings()), file = Array.from({ length: 6 }, () => item(d));
    const once = bringInto(before, file, { mode: 'add', both: 'file' }).state, twice = bringInto(once, file, { mode: 'add', both: 'file' }).state;
    close(totals(valued(twice), twice.cash).whole, totals(valued(once), once.cash).whole, `seed ${seed}`);
    assert.equal(twice.holdings.length, once.holdings.length, `seed ${seed}`);
  }
});

test('an ETF in the list by an earlier symbol is the one in the file, and a goal keeps it', () => {
  const s = addEtf(emptyHoldings(), { symbol: 'OLD1', qty: 10, avg: 50 }), file: Item[] = [{ kind: 'etf', symbol: 'ETF1', name: 'ETF 1', qty: 12, avg: 52, was: ['OLD1'] }];
  assert.deepEqual([alreadyIn(s, file).length, notIn(s, file).length], [1, 0]);
  const goals = claim(EMPTY_GOALS, 1, ['etf:OLD1']);
  for (const how of [{ mode: 'replace' }, { mode: 'add', both: 'file' }] as Bringing[]) {
    const { state } = bringInto(s, file, how);
    assert.deepEqual(state.holdings, [{ id: 1, kind: 'etf', symbol: 'OLD1', qty: 12, avg: 52 }]);
    assert.equal(held(state, valued(state), goals.goals[0].track!.holds).value, 12 * ETFS[1].price);
  }
  assert.equal(ownerOf(parseGoals(JSON.stringify(goals))!.goals, 'etf:OLD1')?.id, 1); // and it is still there after a reload
  // Two lines of the file for it, from two accounts, are one holding.
  const two = bringInto(emptyHoldings(), [...file, ...file], { mode: 'replace' }).state.holdings;
  assert.deepEqual(two.map(h => h.kind === 'etf' && h.qty), [24]);
});
