// The one split (decision 68), over a grid of amounts, years and risk choices: node --test lib/split.test.ts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { fundSplit } from './checkup.ts';
import { FUND_QUERIES } from './funds.ts';
import { addGoal, categories, emptyState, fundsOnly, inCompanies, KINDS, mix, monthlySip, parse, plan, PLANNER, SPLIT_RULES, startYears, updateGoal, type Risk } from './goals.ts';
import { glide, start } from './goalTrack.ts';
import {
  aimGap, BOTH_KIND, BOTH_SHARES, effectiveMix, EMERGENCY_KIND, EXTRA_FUND, goalMoney, MIN_SLICE, sharesFrom, SMALL_PART, splitBefore, splitMoney, STOCKS, worthChanging, type Mode, type Money, type Slice,
} from './invest.ts';

const MODES: Mode[] = ['once', 'monthly'], RISKS: Risk[] = ['conservative', 'moderate', 'aggressive'];
const YEARS = Array.from({ length: 30 }, (_, i) => i + 1);
const AMOUNTS = [500, 700, 999, 1_000, 1_234, 1_500, 1_999, 2_000, 2_223, 2_900, 3_333, 3_334, 3_400, 5_000, 5_050, 6_700, 7_500, 9_999, 10_000, 14_290, 20_000, 25_000, 35_800, 50_000, 99_999,
  117_700, 142_858, 200_000, 333_333, 500_000, 1_000_000, 2_500_000, 5_000_000];
const split = (m: Money) => splitMoney(m, SPLIT_RULES);
const total = (xs: Slice[]) => xs.reduce((a, s) => a + s.amount, 0);
const shares = (xs: Slice[]) => xs.reduce((a, s) => a + s.amount * ({ equity: 1, stocks: 1, both: BOTH_SHARES } as Record<string, number>)[s.asset] || a, 0);
const inShares = (m: Money) => Math.round(effectiveMix(split(m).slices).equity * m.amount);
const each = (run: (m: Money, says: string) => void, amounts = AMOUNTS) => {
  for (const mode of MODES) for (const amount of amounts) for (const years of YEARS) for (const risk of RISKS) run({ amount, mode, years, risk }, `₹${amount} ${mode}, ${years} years, ${risk}`);
};

test('₹5,000 for 7 years is the same on both pages', () => {
  const invest = split({ amount: 5_000, mode: 'once', years: 7, risk: 'moderate', emergencyGap: 0 });
  assert.deepEqual(invest.slices.map(s => [s.kind, s.amount]), [['Index Fund (NIFTY 50)', 2_700], ['Corporate Bond Fund', 2_300]]);
  assert.deepEqual(split(goalMoney({ years: 7, saved: 5_000, kind: 'house' }, 0, 'moderate')), invest);
  assert.deepEqual(split({ amount: 5_000, mode: 'monthly', years: 7, risk: 'moderate' }).slices.map(s => s.amount), [2_700, 1_800, 500]);
});

test('the same money gets the same split as an amount and as a goal', () => each((m, says) => {
  const goal = m.mode === 'monthly' ? goalMoney({ years: m.years, saved: 80_000, kind: 'house' }, m.amount, m.risk) : goalMoney({ years: m.years, saved: m.amount, kind: 'wealth' }, 0, m.risk);
  assert.deepEqual(split(goal), split({ ...m, emergencyGap: 0 }), says);
}));

test('the parts add up to the whole, and none is too small to stand', () => each((m, says) => {
  for (const emergencyGap of [0, 300, 40_000]) {
    const { slices } = split({ ...m, emergencyGap });
    assert.equal(total(slices), m.amount, says);
    assert.ok(slices.length > 0 && slices.every(s => Number.isInteger(s.amount) && s.amount >= Math.min(['equity', 'debt'].includes(s.asset) ? SMALL_PART[m.mode] : MIN_SLICE[m.mode], m.amount)), says);
    if (m.amount < 2 * SMALL_PART[m.mode]) assert.equal(slices.length, 1, `${says}: too little for two funds`);
    if (m.amount < 2 * MIN_SLICE[m.mode]) assert.ok(slices.length <= 2, `${says}: two funds at most`);
    for (const s of slices) assert.ok(s.kind === STOCKS || FUND_QUERIES[s.kind], `no funds for ${s.kind}`);
  }
}));

test('shares are never above the rule for those years, and near it once the amount allows', () => each((m, says) => {
  const { slices, target } = split(m), held = effectiveMix(slices).equity;
  assert.deepEqual(target, mix(startYears(m.years, m.risk), m.risk), says);
  assert.ok(held <= target.equity + 1e-9, `${says}: ${held} over ${target.equity}`);
  if (m.amount >= sharesFrom(target, m.mode)) assert.ok((target.equity - held) * m.amount <= 100, `${says}: ${held} for ${target.equity}`);
}));

test('more years or more risk never gives less in shares, and nor does more money', () => {
  each((m, says) => {
    if (m.years < 30) assert.ok(inShares({ ...m, years: m.years + 1 }) >= inShares(m), `${says}: a year more`);
    const bolder = RISKS[RISKS.indexOf(m.risk) + 1];
    if (bolder) assert.ok(inShares({ ...m, risk: bolder }) >= inShares(m), `${says}: ${bolder}`);
  });
  for (const mode of MODES) for (const years of [4, 7, 12]) for (const risk of RISKS) {
    let last = 0;
    for (let amount = 100; amount <= 12_000; amount += 50) {
      const now = inShares({ amount, mode, years, risk });
      assert.ok(now >= last - 100, `₹${amount} ${mode} ${years} ${risk}: ${now} after ${last}`); // parts are whole hundreds
      last = Math.max(last, now);
    }
  }
});

test('a small part goes to bonds, never into shares', () => {
  const s = split({ amount: 5_000, mode: 'monthly', years: 15, risk: 'moderate' }).slices;
  assert.deepEqual(s.map(x => [x.asset, x.amount, x.merged]), [['equity', 3_500, ['Flexi Cap Fund', 'Mid Cap Fund']], ['debt', 1_500, ['Gold ETF / Gold Fund']]]);
  // Bonds get enough for a fund before shares take their part.
  assert.deepEqual(split({ amount: 5_000, mode: 'once', years: 15, risk: 'aggressive' }).slices.map(x => [x.asset, x.amount]), [['equity', 4_000], ['debt', 1_000]]);
});

test('too little for two funds goes into one that holds both, when the rule allows that much in shares, and else the index fund gets what it does allow', () => {
  const one = (years: number, risk: Risk) => split({ amount: 1_000, mode: 'monthly', years, risk }).slices.map(s => [s.kind, s.amount]);
  assert.deepEqual(one(15, 'moderate'), [[BOTH_KIND, 1_000]]);
  assert.deepEqual(one(15, 'aggressive'), [[BOTH_KIND, 1_000]]);
  assert.deepEqual(one(15, 'conservative'), [['Index Fund (NIFTY 50)', 500], ['Corporate Bond Fund', 500]]);
  assert.deepEqual(one(7, 'conservative'), [['Index Fund (NIFTY 50)', 400], ['Corporate Bond Fund', 600]]);
  // Counted as the check-up counts the same fund once they own it.
  assert.equal(fundSplit({ group: 'Hybrid', category: FUND_QUERIES[BOTH_KIND].category, tracks: null }).split.equity, BOTH_SHARES);
});

test('few funds: three until the shares part is large, and the companies are the ones the other pages count', () => {
  each((m, says) => {
    const { slices } = split(m), kinds = slices.filter(s => s.asset === 'equity'), stocks = slices.find(s => s.asset === 'stocks')?.amount ?? 0;
    if (kinds.length > 1) for (const s of kinds) assert.ok(s.amount >= EXTRA_FUND[m.mode], `${says}: ${s.kind} ${s.amount}`);
    if (shares(slices) < 3 * EXTRA_FUND[m.mode]) assert.ok(slices.length <= 3, `${says}: ${slices.length} parts`);
    assert.equal(stocks, inCompanies(m.amount, m.years, m.risk, m.mode === 'monthly').rupees, `${says}: companies`);
  });
  assert.deepEqual(split({ amount: 500_000, mode: 'once', years: 10, risk: 'moderate' }).slices.map(s => [s.asset, s.amount]),
    [['equity', 140_000], ['equity', 70_000], ['equity', 70_000], ['stocks', 70_000], ['debt', 125_000], ['gold', 25_000]]);
});

test('the emergency fund first: all of a sum, half of each month, and never less than a fund takes', () => {
  const kinds = (m: Partial<Money>) => split({ amount: 10_000, mode: 'monthly', years: 10, risk: 'moderate', ...m }).slices.map(s => [s.kind, s.amount]);
  assert.deepEqual(kinds({ emergencyGap: 60_000 })[0], [EMERGENCY_KIND, 5_000]);
  assert.deepEqual(kinds({ mode: 'once', emergencyGap: 60_000 }), [[EMERGENCY_KIND, 10_000]]);
  assert.deepEqual(kinds({ emergencyGap: 200 })[0], [EMERGENCY_KIND, 500]);
  assert.equal(split({ amount: 10_000, mode: 'monthly', years: 10, risk: 'moderate', emergencyGap: 60_000 }).emergencyMonths, 12);
  assert.deepEqual(kinds({ amount: 900, emergencyGap: 60_000 }), [[EMERGENCY_KIND, 900]]);
  // What is left is split as that much money would be anywhere else.
  assert.deepEqual(kinds({ emergencyGap: 60_000 }).slice(1), kinds({ amount: 5_000 }));
});

test('an emergency goal and money needed soon stay out of shares', () => {
  for (const amount of AMOUNTS) {
    assert.deepEqual(split({ amount, mode: 'once', years: 20, risk: 'aggressive', kind: 'emergency' }).slices.map(s => s.kind), [EMERGENCY_KIND]);
    assert.equal(inShares({ amount, mode: 'once', years: 3, risk: 'aggressive' }), 0);
  }
});

test('a followed goal is split by the mix its plan has now', () => {
  for (const years of YEARS) for (const risk of RISKS) for (const by of ['2026-12-25', '2027-01-10', '2027-01-20']) {
    const goal = { kind: 'house' as const, target: 2_000_000, years, saved: 0 };
    const t = start(goal, { from: '2026-12-25', by: `${Number(by.slice(0, 4)) + years}${by.slice(4)}`, cost: 3_000_000, lump: 0, risk }, PLANNER), g = glide(t, 'house', '2026-12-25', PLANNER);
    assert.deepEqual(split({ amount: 20_000, mode: 'monthly', years: g.years, risk }).target, g.now, `${years} ${risk} ${by}`);
  }
});

test('a goal saved before keeps its split until it is changed, and hears of the newer one only when it matters', () => {
  const old = parse(JSON.stringify({ version: 1, nextId: 2, monthlyBudget: null, goals: [{ id: 1, kind: 'house', name: 'Home', target: 2_000_000, years: 7, saved: 0 }] }))!;
  assert.equal(old.goals[0].split, undefined);
  assert.equal(updateGoal(old, 1, { target: 100 }).goals[0].split, undefined);
  const changed = updateGoal(old, 1, { split: 2 });
  assert.equal(parse(JSON.stringify(changed))!.goals[0].split, 2);
  assert.equal(parse(JSON.stringify(updateGoal(changed, 1, { split: undefined })))!.goals[0].split, undefined);
  assert.equal(addGoal(emptyState(), 'house').goals[0].split, 2);

  assert.deepEqual(splitBefore(5_000, mix(7, 'moderate')), { equity: 2_800, debt: 1_700, gold: 500 });
  const matters = (m: Money) => worthChanging(m.amount, m.mode, split(m).target, split(m).slices);
  assert.equal(matters({ amount: 26_400, mode: 'monthly', years: 7, risk: 'moderate' }), false); // the same to ₹100
  assert.equal(matters({ amount: 5_000, mode: 'monthly', years: 7, risk: 'moderate' }), false);
  assert.equal(matters({ amount: 5_000, mode: 'monthly', years: 10, risk: 'moderate' }), true);  // ₹250 of gold
  assert.equal(matters({ amount: 5_000, mode: 'once', years: 7, risk: 'moderate' }), true);
  assert.equal(matters({ amount: 5_000, mode: 'monthly', years: 2, risk: 'moderate' }), false);
  each((m, says) => { if (m.amount >= (m.mode === 'once' ? 20_000 : 10_000)) assert.equal(matters(m), false, says); });
});

test('no page of the new look splits money by a rule of its own', () => {
  const dir = new URL('../components/next/', import.meta.url);
  for (const f of readdirSync(dir, { recursive: true }).map(String).filter(x => x.endsWith('.tsx') || x.endsWith('.ts'))) {
    assert.doesNotMatch(readFileSync(new URL(f.replaceAll('\\', '/'), dir), 'utf8'), /\b(allocate|fullSplitFrom)\(/, `${f} uses the classic look's rule`);
  }
  assert.ok(categories(10, 'aggressive').equity[0].name.startsWith('Index Fund')); // the one share fund of a small plan
});

test('a plan counts as funds only exactly when no goal’s split shows a part in companies', () => {
  const seen = { only: 0, not: 0 };
  for (const kind of ['emergency', 'house', 'retirement', 'wealth'] as const) for (const target of [20_000, 1_000_000, 20_000_000]) for (const years of [1, 4, 7, 20])
    for (const saved of [0, 150_000, 5_000_000]) for (const risk of ['conservative', 'moderate', 'aggressive'] as const) {
      const g = { id: 1, kind, name: '', target, years, saved, split: 2 as const };
      const companies = split(goalMoney(g, monthlySip(plan(g, risk).sip), risk)).slices.some(s => s.asset === 'stocks');
      assert.equal(fundsOnly([g], risk), !companies, `${kind} ${target} ${years} ${saved} ${risk}`);
      seen[companies ? 'not' : 'only']++;
      if (companies) assert.equal(fundsOnly([{ ...g, kind: 'emergency' }, g], risk), false); // one goal with companies is enough
    }
  assert.ok(seen.only > 50 && seen.not > 20, JSON.stringify(seen));
  assert.equal(fundsOnly([], 'moderate'), false); // no plan yet says nothing
});

// ── decision 79: small monthly amounts ──────────────────────────────────────

const small = (amount: number, years: number, risk: Risk) => split({ amount, mode: 'monthly', years, risk }).slices.map(s => [s.kind, s.amount]);

test('₹500 a month for 7 years holds some shares, never more than the rule for those years', () => {
  assert.deepEqual(small(500, 7, 'moderate'), [['Index Fund (NIFTY 50)', 200], ['Banking and PSU Fund', 300]]);
  assert.deepEqual(small(500, 7, 'conservative'), [['Index Fund (NIFTY 50)', 200], ['Banking and PSU Fund', 300]]);
  assert.deepEqual(small(500, 7, 'aggressive'), [[BOTH_KIND, 500]]);
  assert.deepEqual(small(500, 4, 'conservative'), [['Index Fund (NIFTY 50)', 100], ['Banking and PSU Fund', 400]]);
  assert.deepEqual(small(500, 3, 'aggressive'), [['Short Duration Fund', 500]]);
  assert.deepEqual(small(100, 7, 'moderate'), [['Banking and PSU Fund', 100]]);
});

test('the page can say why there is less in shares than the aim', () => {
  const why = (amount: number, years: number, risk: Risk, mode: Mode = 'monthly', emergencyGap = 0) => { const d = split({ amount, mode, years, risk, emergencyGap }); return aimGap(d.target, d.slices, mode); };
  assert.equal(why(500, 7, 'moderate'), 'whole');
  assert.equal(why(100, 7, 'moderate'), 'none');
  assert.equal(why(500, 12, 'aggressive'), 'one');
  assert.equal(why(2_000, 12, 'aggressive'), 'bonds');
  assert.equal(why(500, 12, 'moderate'), null);
  assert.equal(why(500, 4, 'conservative'), null);
  assert.equal(why(500, 2, 'aggressive'), null);
  assert.equal(why(1_000, 7, 'moderate', 'once'), 'whole');
  assert.equal(why(100, 7, 'moderate', 'once'), 'none');
  assert.equal(why(2_000, 9, 'conservative', 'once'), null);
  assert.equal(why(2_000, 9, 'aggressive', 'once'), 'one');
  assert.equal(why(4_000, 9, 'aggressive', 'once'), 'bonds');
  assert.equal(why(500, 9, 'moderate', 'once'), 'whole');
  assert.equal(why(1_000, 7, 'moderate', 'monthly', 60_000), 'whole'); // the emergency fund isn't counted
  each((m, says) => { const d = split(m); if (m.amount >= sharesFrom(d.target, m.mode)) assert.equal(aimGap(d.target, d.slices, m.mode), null, says); });
});

test('₹1,000 once holds the same small part in shares as ₹1,000 a month', () => {
  const once = (amount: number, years: number, risk: Risk) => split({ amount, mode: 'once', years, risk }).slices.map(s => [s.kind, s.amount]);
  assert.deepEqual(once(1_000, 7, 'moderate'), [['Index Fund (NIFTY 50)', 500], ['Banking and PSU Fund', 500]]);
  assert.deepEqual(once(1_000, 7, 'conservative'), [['Index Fund (NIFTY 50)', 400], ['Banking and PSU Fund', 600]]);
  assert.deepEqual(once(500, 7, 'moderate'), [['Index Fund (NIFTY 50)', 200], ['Banking and PSU Fund', 300]]);
  assert.deepEqual(once(2_000, 7, 'moderate'), [['Index Fund (NIFTY 50)', 1_100], ['Banking and PSU Fund', 900]]);
  assert.deepEqual(once(2_500, 7, 'moderate'), [['Index Fund (NIFTY 50)', 1_300], ['Corporate Bond Fund', 1_200]]);
  assert.deepEqual(once(1_000, 3, 'aggressive'), [['Short Duration Fund', 1_000]]);
  // No fund that holds both takes under ₹1,000 at once, so there it is two funds.
  assert.deepEqual(once(1_000, 7, 'aggressive'), [[BOTH_KIND, 1_000]]);
  assert.deepEqual(once(900, 7, 'aggressive'), [['Index Fund (NIFTY 50)', 600], ['Banking and PSU Fund', 300]]);
});

test('240,000 random cases: no rule is broken, and more time or money never takes shares away', () => {
  let seed = 79;
  const random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const upTo = (n: number) => Math.floor(random() * n);
  const rupeesIn = (m: Money) => shares(split(m).slices);
  for (let i = 0; i < 240_000; i++) {
    const m: Money = {
      mode: MODES[i % 2], amount: random() < 0.7 ? 100 + upTo(1_901) : 100 + upTo(30_000), years: random() < 0.5 ? 1 + upTo(30) : Math.round((0.1 + random() * 30) * 12) / 12,
      risk: RISKS[upTo(3)], emergencyGap: random() < 0.4 ? 1 + upTo(200_000) : 0, kind: random() < 0.05 ? 'emergency' : undefined,
    };
    const says = JSON.stringify(m), { slices, target } = split(m), invested = slices.filter(s => s.asset !== 'emergency'), left = total(invested), held = shares(slices);
    assert.equal(total(slices), m.amount, says);
    assert.ok(slices.every(s => Number.isInteger(s.amount) && s.amount >= 100), says);
    assert.ok(held <= target.equity * left + 1e-6, `${says}: over the limit for shares`);
    if (m.years <= 3 || m.kind === 'emergency') assert.equal(held, 0, `${says}: shares too soon`);
    if (m.emergencyGap) assert.ok(total(slices) - left >= Math.min(m.emergencyGap, m.amount / 2) - 1e-6, `${says}: the emergency fund first`);
    if (target.equity > 0 && left >= 500) assert.ok(held > 0, `${says}: nothing in shares`);
    // Whatever is left after the emergency fund is split as that much money is anywhere else.
    assert.deepEqual(split({ ...m, amount: left, emergencyGap: 0 }).slices, invested, says);
    // Years: never less, to the rupee. Money: a part is whole hundreds, so a few rupees more can cost less than ₹100 of rounding.
    assert.ok(rupeesIn({ ...m, years: m.years + random() * 5 }) >= held - 1e-6, `${says}: more years, less in shares`);
    const more = { ...m, amount: m.amount + 1 + upTo(random() < 0.5 ? 100 : 5_000) }, then = rupeesIn(more);
    assert.ok(then >= held - 100 - 1e-6, `${says}: ${then} of ${more.amount}, ${held} before`);
    const bolder = RISKS[RISKS.indexOf(m.risk) + 1];
    if (bolder) assert.ok(rupeesIn({ ...m, risk: bolder }) >= held - 1e-6, `${says}: ${bolder}, less in shares`);
  }
});

test('money needed within three years never goes to shares, whoever asks: any amount, any goal, however bold', () => {
  for (const amount of [1, 100, 500, 5_000, 100_000, 50_00_000]) for (const mode of MODES) for (const risk of RISKS) for (const kind of [undefined, ...KINDS.map(k => k.id)]) {
    for (const years of [0.25, 0.5, 1, 1.5, 2, 2.5, 3]) {
      const s = split({ amount, mode, years, risk, kind });
      assert.equal(shares(s.slices), 0, `₹${amount} ${mode}, ${years} years, ${risk}, ${kind}`);
      assert.ok(s.slices.every(x => FUND_QUERIES[x.kind]?.style === 'debt'), s.slices.map(x => x.kind).join());
    }
  }
});
