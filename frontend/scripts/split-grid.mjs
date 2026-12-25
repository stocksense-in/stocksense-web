// How each way of splitting money does over a grid of amounts, years and risk choices: the numbers behind decision 68.
//   node --no-warnings scripts/split-grid.mjs           the summary
//   node --no-warnings scripts/split-grid.mjs --cells   and every cell where the two old answers differed, as CSV
import { badOff, growthPath, heldMix, mix, mixRate, reaches, SPLIT_RULES } from '../lib/goals.ts';
import { allocate, effectiveMix, MIN_SLICE, splitBefore, splitMoney } from '../lib/invest.ts';

const AMOUNTS = [500, 1_000, 1_500, 2_000, 3_000, 5_000, 7_500, 10_000, 15_000, 25_000, 50_000, 100_000, 150_000, 200_000, 500_000, 1_000_000, 2_500_000, 5_000_000];
const RISKS = ['conservative', 'moderate', 'aggressive'], MODES = ['once', 'monthly'];

const asSlices = m => ['equity', 'debt', 'gold'].filter(a => m[a] > 0).map(asset => ({ asset, amount: m[asset] }));
const rules = {
  'A goal, before': (amount, mode, years, risk) => asSlices(splitBefore(amount, mix(SPLIT_RULES.startYears(years, risk), risk))),
  'Money to invest, before': (amount, mode, years, risk) => {
    const from = SPLIT_RULES.startYears(years, risk), m = mix(from, risk), e = m.equity * amount;
    const share = SPLIT_RULES.directShare(from, risk, mode === 'once' ? e : 0, mode === 'monthly' ? e : 0);
    return allocate({ mode, mix: m, kinds: SPLIT_RULES.categories(from, risk), stocksShare: share, amount, emergencyGap: 0 }).slices;
  },
  'Small parts to bonds only': (amount, mode, years, risk) => {
    const m = mix(SPLIT_RULES.startYears(years, risk), risk), least = MIN_SLICE[mode], ok = v => (v >= least ? v : 0);
    const equity = amount - ok(m.equity * amount) >= least ? ok(m.equity * amount) : 0, gold = ok(m.gold * amount);
    return asSlices({ equity, gold, debt: amount - equity - gold });
  },
  'The rule now': (amount, mode, years, risk) => splitMoney({ amount, mode, years, risk }, SPLIT_RULES).slices,
};

const pct = v => `${Math.round(v * 100)}%`;
const yearOne = e => mixRate({ equity: e, debt: 1 - e, gold: 0 }, badOff(1, e)); // what 1 in 10 first years fell below, by the part in shares
const cells = MODES.flatMap(mode => AMOUNTS.flatMap(amount => Array.from({ length: 30 }, (_, i) => i + 1).flatMap(years => RISKS.map(risk => ({ mode, amount, years, risk })))));

console.log(`${cells.length} cells: ${AMOUNTS.length} amounts, once and monthly, 1 to 30 years, 3 risk choices\n`);
console.log('rule | over the shares limit (most) | cells with a part under the minimum | most funds | funds, on average | 5+ points under the limit | worst first year beyond the target’s');
for (const [name, rule] of Object.entries(rules)) {
  let over = 0, most = 0, small = 0, funds = 0, max = 0, under = 0, worst = 0;
  for (const c of cells) {
    const s = rule(c.amount, c.mode, c.years, c.risk), e = effectiveMix(s).equity, t = mix(SPLIT_RULES.startYears(c.years, c.risk), c.risk).equity;
    if (e > t + 1e-9) { over++; most = Math.max(most, e - t); worst = Math.min(worst, yearOne(e) - yearOne(t)); }
    if (e < t - 0.05 + 1e-9) under++;
    if (s.length > 1 && s.some(x => x.amount < MIN_SLICE[c.mode])) small++;
    const n = s.filter(x => x.asset !== 'stocks').length;
    funds += n; max = Math.max(max, n);
  }
  console.log([name, `${over} (${Math.round(most * 100)} points)`, small, max, (funds / cells.length).toFixed(1), under, `${(worst * 100).toFixed(1)} points`].join(' | '));
}

// How far apart the two old answers were, by amount.
console.log('\namount | mode | cells where the shares part differed by 1+ points | by 5+ | most');
for (const mode of MODES) for (const amount of AMOUNTS) {
  const gaps = cells.filter(c => c.mode === mode && c.amount === amount).map(c => {
    const [a, b] = ['A goal, before', 'Money to invest, before'].map(n => effectiveMix(rules[n](c.amount, c.mode, c.years, c.risk)));
    return Math.max(Math.abs(a.equity - b.equity), Math.abs(a.debt - b.debt), Math.abs(a.gold - b.gold));
  });
  console.log([amount, mode, gaps.filter(g => g >= 0.01).length, gaps.filter(g => g >= 0.05 - 1e-9).length, pct(Math.max(...gaps))].join(' | '));
}

// The bad case, in rupees, for a few people.
console.log('\nwho | rule | split | a bad first year | at the end, bad to normal');
for (const c of [{ amount: 5_000, mode: 'once', years: 7, risk: 'moderate' }, { amount: 5_000, mode: 'monthly', years: 7, risk: 'moderate' }, { amount: 1_000, mode: 'monthly', years: 10, risk: 'moderate' }, { amount: 5_000, mode: 'once', years: 15, risk: 'aggressive' }, { amount: 900, mode: 'monthly', years: 7, risk: 'moderate' }]) {
  for (const [name, rule] of Object.entries(rules)) {
    const m = effectiveMix(rule(c.amount, c.mode, c.years, c.risk)), later = heldMix(m, 0, SPLIT_RULES.startYears(c.years, c.risk), c.risk);
    const end = off => Math.round(reaches(c.mode === 'monthly' ? c.amount : 0, c.mode === 'once' ? c.amount : 0, growthPath(c.years * 12, later, off ? { off } : undefined)));
    console.log([`₹${c.amount} ${c.mode}, ${c.years}y, ${c.risk}`, name, `${pct(m.equity)}/${pct(m.debt)}/${pct(m.gold)}`, `${(yearOne(m.equity) * 100).toFixed(1)}%`, `${end(badOff)} to ${end()}`].join(' | '));
  }
}

if (process.argv.includes('--cells')) {
  console.log('\nmode,amount,years,risk,goal_shares,goal_bonds,goal_gold,invest_shares,invest_bonds,invest_gold,now_shares,now_bonds,now_gold');
  for (const c of cells) {
    const [a, b, , d] = Object.values(rules).map(r => effectiveMix(r(c.amount, c.mode, c.years, c.risk)));
    if (Math.max(Math.abs(a.equity - b.equity), Math.abs(a.debt - b.debt), Math.abs(a.gold - b.gold)) >= 0.01) console.log([c.mode, c.amount, c.years, c.risk, ...[a, b, d].flatMap(m => [m.equity, m.debt, m.gold].map(v => Math.round(v * 100)))].join(','));
  }
}
