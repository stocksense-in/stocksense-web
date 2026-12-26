// What ₹100 to ₹2,000 a month gets, by years and risk, under the rule before, the rule now and others that were weighed: the numbers behind decision 79.
//   node --no-warnings scripts/small-amounts.mjs           the summary and the table before and after
//   node --no-warnings scripts/small-amounts.mjs --funds   and what the funds that pass the checks ask for, from the API on this PC
import { badOff, growthPath, heldMix, mix, mixRate, reaches, SPLIT_RULES } from '../lib/goals.ts';
import { BOTH_SHARES, effectiveMix, splitMoney } from '../lib/invest.ts';
import { FUND_QUERIES, pickFunds } from '../lib/funds.ts';

const AMOUNTS = Array.from({ length: 20 }, (_, i) => (i + 1) * 100), YEARS = Array.from({ length: 22 }, (_, i) => i + 4), RISKS = ['conservative', 'moderate', 'aggressive'];
const down = v => Math.floor((v + 1e-6) / 100) * 100;
const parts = (shares, both, bonds) => [{ asset: 'equity', amount: shares }, { asset: 'both', amount: both }, { asset: 'debt', amount: bonds }].filter(s => s.amount > 0);

/** Decision 68 as it was, for a monthly amount this small: ₹500 or nothing for each part. */
const before = (a, e) => {
  const wanted = Math.min(e * a, a - 500);
  if (e >= BOTH_SHARES && wanted < BOTH_SHARES * a - 1e-6) return parts(0, a, 0);
  const shares = down(wanted) >= 500 ? down(wanted) : 0;
  return parts(shares, 0, a - shares);
};
const fine = (a, e) => effectiveMix(before(a, e)).equity > 0; // the others only step in where it left shares out
/** The part of the money in shares when ₹500 goes to shares in some months and to bonds in the others, over at most four, and never above the target. */
const turns = e => Math.max(...[1, 2, 3, 4].flatMap(n => Array.from({ length: n + 1 }, (_, k) => k / n)).filter(v => v <= e + 1e-9));
const rules = {
  'Before (decision 68)': before,
  'One fund, the nearest to the target': (a, e) => (fine(a, e) ? before(a, e) : [parts(a, 0, 0), parts(0, a, 0), parts(0, 0, a)].reduce((x, y) => (Math.abs(effectiveMix(y).equity - e) < Math.abs(effectiveMix(x).equity - e) - 1e-9 ? y : x))),
  'The index fund now, bonds when the amount allows': (a, e) => (fine(a, e) ? before(a, e) : a < 1_000 ? parts(a, 0, 0) : parts(500, 0, a - 500)),
  'One fund that holds both, for everyone': (a, e) => (fine(a, e) ? before(a, e) : parts(0, a, 0)),
  'Shares one month, bonds the next': (a, e) => (fine(a, e) ? before(a, e) : parts(a * turns(e), 0, a * (1 - turns(e)))),
  'Now: a small part in shares may stand': (a, e, years, risk) => splitMoney({ amount: a, mode: 'monthly', years, risk }, SPLIT_RULES).slices,
};

const pct = v => `${Math.round(v * 100)}%`, target = (years, risk) => mix(SPLIT_RULES.startYears(years, risk), risk).equity;
const yearOne = e => mixRate({ equity: e, debt: 1 - e, gold: 0 }, badOff(1, e));
const cells = AMOUNTS.flatMap(a => YEARS.flatMap(years => RISKS.map(risk => ({ a, years, risk, e: target(years, risk) }))));

console.log(`${cells.length} cells: ₹100 to ₹2,000 a month, 4 to 25 years, 3 risk choices\n`);
console.log('| rule | over the shares limit (most; most for low risk) | nothing in shares | points from the target, on average | worst first year beyond the target’s |\n|---|---|---|---|---|');
for (const [name, rule] of Object.entries(rules)) {
  let over = 0, most = 0, low = 0, none = 0, off = 0, worst = 0;
  for (const c of cells) {
    const e = effectiveMix(rule(c.a, c.e, c.years, c.risk)).equity;
    if (e > c.e + 1e-9) { over++; most = Math.max(most, e - c.e); if (c.risk === 'conservative') low = Math.max(low, e - c.e); worst = Math.min(worst, yearOne(e) - yearOne(c.e)); }
    if (e < 1e-9) none++;
    off += Math.abs(e - c.e);
  }
  console.log(`| ${[name, `${over} (${Math.round(most * 100)}; ${Math.round(low * 100)} points)`, none, (off / cells.length * 100).toFixed(1), `${(worst * 100).toFixed(1)} points`].join(' | ')} |`);
}

const say = s => { const m = effectiveMix(s), of = a => s.filter(x => x.asset === a).reduce((n, x) => n + x.amount, 0); return of('both') ? `${pct(m.equity)}: one fund` : `${pct(m.equity)}: ${of('equity')} + ${of('debt')}`; };
const BANDS = [['4 and 5', 4], ['6 to 8', 6], ['9 to 25', 9]];
console.log('\nPart in shares, then rupees in shares + bonds. "One fund" is the aggressive hybrid fund. Before → now; one figure where nothing changed.\n');
console.log(`| a month | ${BANDS.flatMap(([b, y]) => RISKS.map(r => `${b}, ${r} (aim ${pct(target(y, r))})`)).join(' | ')} |\n|---|${'---|'.repeat(9)}`);
for (const a of [100, 200, 300, 400, 500, 600, 700, 800, 900, 1_000, 1_200, 1_500, 1_700, 2_000]) {
  console.log(`| ₹${a.toLocaleString('en-IN')} | ${BANDS.flatMap(([, y]) => RISKS.map(r => { const [x, z] = [before(a, target(y, r)), rules['Now: a small part in shares may stand'](a, 0, y, r)].map(say); return x === z ? z : `${x} → **${z}**`; })).join(' | ')} |`);
}
for (const [lo, hi] of [[4, 5], [6, 8], [9, 25]]) for (let y = lo; y <= hi; y++) for (const r of RISKS) if (target(y, r) !== target(lo, r)) throw new Error(`${y} years isn't in its band`);

console.log('\n| who | rule | in shares | a bad first year | at the end, bad to normal |\n|---|---|---|---|---|');
for (const c of [{ a: 500, years: 7, risk: 'moderate' }, { a: 500, years: 7, risk: 'conservative' }, { a: 500, years: 15, risk: 'conservative' }, { a: 1_000, years: 7, risk: 'conservative' }]) for (const [name, rule] of Object.entries(rules)) {
  const m = effectiveMix(rule(c.a, target(c.years, c.risk), c.years, c.risk)), later = heldMix(m, 0, SPLIT_RULES.startYears(c.years, c.risk), c.risk);
  const end = off => Math.round(reaches(c.a, 0, growthPath(c.years * 12, later, off ? { off } : undefined))).toLocaleString('en-IN');
  console.log(`| ₹${c.a.toLocaleString('en-IN')}, ${c.years}y, ${c.risk} | ${name} | ${pct(m.equity)} | ${(yearOne(m.equity) * 100).toFixed(1)}% | ₹${end(badOff)} to ₹${end()} |`);
}

if (process.argv.includes('--funds')) {
  console.log('\nThe smallest one-time purchase of the funds that pass the checks today (AMFI; SIP minimums aren’t in our data):\n\n| kind | pass | take ₹100 | ₹500 | ₹1,000 | not known |\n|---|---|---|---|---|---|');
  for (const kind of ['Index Fund (NIFTY 50)', 'Aggressive Hybrid Fund', 'Corporate Bond Fund', 'Banking and PSU Fund', 'Short Duration Fund', 'Gold ETF / Gold Fund']) {
    const q = FUND_QUERIES[kind], at = new URL('http://127.0.0.1:8000/mf/funds');
    at.search = new URLSearchParams({ category: q.category, ...(q.tracks && { tracks: q.tracks }), limit: '200' }).toString();
    const pass = pickFunds((await (await fetch(at)).json()).funds, q, 999).map(p => p.fund.min_investment), upTo = n => pass.filter(v => v !== null && v <= n).length;
    console.log(`| ${[kind, pass.length, upTo(100), upTo(500), upTo(1_000), pass.filter(v => v === null).length].join(' | ')} |`);
  }
}
