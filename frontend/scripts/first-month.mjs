// How the emergency fund could fill, month by month, under four rules: the numbers behind decision 85.
//   node --no-warnings scripts/first-month.mjs
import { firstMark, howLong, monthsToFill } from '../lib/firstMark.ts';
import { INFLATION, RATES, SPLIT_RULES } from '../lib/goals.ts';
import { EMERGENCY_MONTHS, effectiveMix, splitMoney } from '../lib/invest.ts';

const rates = { prices: INFLATION, earns: RATES.debt }, up = (1 + INFLATION) ** (1 / 12), grow = r => (1 + r) ** (1 / 12);
const half = a => splitMoney({ amount: a, mode: 'monthly', years: 7, risk: 'moderate', emergencyGap: 1e9 }, SPLIT_RULES).slices.find(s => s.asset === 'emergency').amount;
// What goes to the fund this month, by how many months of expenses it holds.
const rules = {
  'Now: half, before and after': a => half(a),
  'All until one month, then half': (a, held) => (held < 1 ? a : half(a)),
  'Half until one month, then a quarter': (a, held) => (held < 1 ? half(a) : Math.ceil(half(a) / 200) * 100),
  'All until it is full': a => a,
};
const people = [[500, 8_000], [1_000, 20_000], [2_000, 20_000], [5_000, 20_000], [10_000, 30_000], [25_000, 40_000]];
const n = v => Math.round(v).toLocaleString('en-IN'), time = m => (m === null ? 'never' : howLong(m));

console.log('A bad month is one month of expenses, needed at once, in a month when shares have fallen by a third. Balanced, 7 years.\n');
console.log('| a month, expenses | rule | first mark | full | invested after 3 years | bad months of the first 60 the fund covers | with what is invested too |\n|---|---|---|---|---|---|---|');
for (const [a, spend] of people) for (const [name, rule] of Object.entries(rules)) {
  let fund = 0, bonds = 0, shares = 0, put = 0, need = spend, first = null, full = null, alone = 0, both = 0, at3 = 0;
  for (let m = 1; m <= 600; m++) {
    const to = full === null ? Math.min(a, rule(a, fund / need)) : 0, rest = a - to;
    const equity = rest > 0 ? effectiveMix(splitMoney({ amount: rest, mode: 'monthly', years: 7, risk: 'moderate' }, SPLIT_RULES).slices).equity : 0;
    fund = (fund + to) * grow(RATES.debt); shares = (shares + rest * equity) * grow(RATES.equity); bonds = (bonds + rest * (1 - equity)) * grow(RATES.debt); put += rest; need *= up;
    if (first === null && fund >= need) first = m;
    if (full === null && fund >= EMERGENCY_MONTHS * need) full = m;
    if (m <= 60) { if (fund >= need) alone++; if (fund + bonds + shares * 2 / 3 >= need) both++; }
    if (m === 36) at3 = put;
  }
  console.log(`| ₹${n(a)}, ₹${n(spend)} | ${name} | ${time(first)} | ${time(full)} | ₹${n(at3)} | ${alone} | ${both} |`);
}

// The page counts it the same way.
for (const [a, spend] of people) console.log(`\n₹${n(a)} a month, ₹${n(spend)} of expenses: ₹${n(half(a))} a month reaches ₹${n(spend)} in ${time(firstMark(spend, 0, half(a), rates).months)}, six months' worth in ${time(monthsToFill(6 * spend, 0, half(a), rates))}.`);
