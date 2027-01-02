// node --test lib/themes.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sizeOf } from './screens.ts';
import { inCompanies } from './goals.ts';
import { defaultProfile, MIN_POSITION, RULES, sizing, type Risk } from './profile.ts';
import { byPart, countWords, fallWords, filedOn, moneyAnswer, oddsWords, oldNews, orderWords, partCounts, partOf, priceWords, shareShort, shareWords, sizeGroups, themeHref, themeId } from './themes.ts';

const ev = (kind: string, source: string) => ({ kind, source, date: '2026-05-01', quote: 'q', link: null });
const pe = (median: number | null, counted = 20, without = 0) => ({ median, counted, without });

test('an address names a theme, or shows the list', () => {
  assert.equal(themeId('/themes/power-grid'), 'power-grid');
  assert.equal(themeId('/themes'), null);
  assert.equal(themeId('/themes/../../x'), null);
  assert.equal(themeId(themeHref('water')), 'water');
});

test('smaller companies come first, in the screener’s sizes', () => {
  const m = (symbol: string, market_cap: number | null) => ({ stock: { symbol, market_cap } }) as never;
  const groups = sizeGroups([m('BIG', 100_000), m('B', 900), m('NONE', null), m('MID', 30_000), m('A', 29_999)] as { stock: { symbol: string; market_cap: number | null } }[] as never, sizeOf) as unknown as { size: string; members: { stock: { symbol: string } }[] }[];
  assert.deepEqual(groups.map(g => [g.size, ...g.members.map(x => x.stock.symbol)]), [['small', 'B', 'A'], ['mid', 'MID'], ['large', 'BIG'], ['unknown', 'NONE']]);
});

test('a share is given only as firmly as the filing gives it', () => {
  const stock = { industry: 'Conglomerates' };
  assert.equal(shareWords({ share: 24, near: false, stock, evidence: [ev('share', 'Annual report 2025-26, page 132')] }).main, 'At least 24% of sales');
  assert.equal(shareWords({ share: 81.5, near: true, stock, evidence: [ev('share', 'Earnings call, page 7')] }).main, 'About 82% of sales');
  assert.equal(shareWords({ share: null, near: false, stock, evidence: [] }).sub, 'This may be only a part of what it does. Its industry: Conglomerates');
  assert.equal(shareWords({ share: null, near: true, stock: { industry: 'Railroads' }, evidence: [] }).sub, 'Its industry is close to this: Railroads');
  assert.equal(shareWords({ share: null, near: false, stock: { industry: null }, evidence: [] }).sub, 'This may be only a part of what it does');
});

test('a line that lumps other things is the most it can be, never the least', () => {
  const stock = { industry: 'Electrical Equipment & Parts' };
  const m = (share: number | null, mixed: boolean, ...evidence: ReturnType<typeof ev>[]) => ({ share, mixed, near: true, stock, evidence });
  assert.equal(shareWords(m(89.1, true, ev('sales', 'Results for Mar 2026'))).main, 'At most 89% of sales');
  assert.equal(shareWords(m(82.3, false, ev('sales', 'Results for Mar 2026'), ev('share', 'Earnings call, page 3'))).main, 'At least 82% of sales');
  assert.equal(shareWords(m(100, false, ev('only', 'Results for Sep 2026'))).main, 'The one business it reports');
  assert.equal(shareWords(m(100, true, ev('only', 'Results for Sep 2026'))).main, 'Part of the one business it reports');
  assert.deepEqual([m(89.1, true, ev('sales', 'Results')), m(100, false, ev('only', 'Results')), m(37, false, ev('share', 'Earnings call, page 3')), m(null, false)].map(x => shareShort(x)?.main), ['At most 89%', 'All', '37%', undefined]);
  // So it isn't counted among those that state a figure, and can't put a company in the group that is mostly this
  assert.deepEqual([{ share: 89, near: true, mixed: true }, { share: 89, near: false, mixed: true }, { share: 6, near: true, mixed: true }].map(partOf), ['near', 'side', 'side']);
  assert.equal(partCounts([{ share: 89, near: true, mixed: true }]).text, 'None of them states how much of its sales comes from this.');
});

test('old evidence says so', () => {
  assert.equal(filedOn('2024-03-19'), '19 Mar 2024');
  assert.equal(oldNews('2026-03-19', '2026-12-22'), null);
  assert.match(oldNews('2024-03-19', '2026-12-22')!, /^The newest filing that shows this is from 19 Mar 2024/);
});

test('the price of a theme is read against the market, with the count', () => {
  const dear = priceWords(pe(77.2, 38, 2), pe(22.8, 2362))!;
  assert.equal(dear.head, 'About 3 times the market’s price for a rupee of profit');
  assert.match(dear.text, /38 companies here, and of 2,362 in the whole market\. 2 more have no P\/E/);
  assert.equal(priceWords(pe(27.7), pe(22.8))!.head, 'Dearer than the market');
  assert.match(priceWords(pe(19), pe(22.8))!.text, /isn’t a bargain/);
  assert.equal(priceWords(pe(21.3), pe(22.8))!.head, 'Priced about like the market');
  assert.equal(priceWords(pe(null, 3), pe(22.8)), null);
  assert.equal(priceWords(pe(20), pe(null)), null);
});

test('counts read as words', () => {
  assert.equal(countWords(24, 21), '24 companies, 21 of them small');
  assert.equal(countWords(12, 12), '12 companies, all small');
  assert.equal(countWords(1, 0), '1 company');
});

test('a company that is mostly in the theme is told from one with a side in it', () => {
  const c = (share: number | null, near = false) => ({ share, near });
  assert.deepEqual([c(85), c(50), c(49.9), c(10), c(3), c(3, true), c(null, true), c(null)].map(partOf), ['most', 'most', 'some', 'some', 'side', 'side', 'near', 'side']);
  assert.deepEqual(byPart([c(null), c(null, true), c(20), c(90), c(null)]), [c(90), c(20), c(null, true), c(null), c(null)]);
});

test('the parts of a theme are counted, and only a real pattern gets a sentence', () => {
  const many = (n: number, share: number | null, near: boolean) => Array.from({ length: n }, () => ({ share, near }));
  const defence = partCounts([...many(1, 85, true), ...many(5, 30, false), ...many(12, null, true), ...many(22, null, false)]);
  assert.deepEqual(defence.rows.map(r => r.count), [1, 5, 12, 22]);
  assert.match(defence.text, /^Only 6 of 40 state how much of their sales comes from this\. For 22 it is probably a side/);
  assert.equal(partCounts([...many(10, null, true), ...many(1, null, false)]).text, 'None of them states how much of its sales comes from this.');
  assert.equal(partCounts([...many(6, 90, true), ...many(5, null, true)]).text, '6 of 11 state how much of their sales comes from this.');
  assert.match(partCounts([...many(1, 90, true), ...many(5, null, true)]).text, /^Only 1 of 6 states how much of its sales/);
  assert.deepEqual(partCounts([]), { rows: [], text: '' });
});

test('an order is set beside a year of sales, never called the theme’s share', () => {
  const o = (of_sales: number) => orderWords({ value_cr: 1, date: '2026-06-19', sales_cr: 1, of_sales });
  assert.equal(o(0.8), 'The order filed on 19 Jun 2026 is worth less than 1% of a year of its sales');
  assert.equal(o(5.3), 'The order filed on 19 Jun 2026 is worth about 5% of a year of its sales');
  assert.match(o(63.4)!, /about 63% of a year of its sales\. Work this large is delivered over years$/);
  assert.match(o(108)!, /worth about as much as a year of its sales/);
  assert.match(o(418)!, /worth about 4\.2 times a year of its sales/);
  assert.equal(orderWords(null), null);
  assert.equal(orderWords(undefined), null);
});

test('past falls are counted, not predicted', () => {
  const m = (pct: number, back_date: string | null = null) => ({ trading: { typical: 1, fall: { pct, high_date: '', low_date: '', back_date } } });
  const none = { trading: null };
  assert.match(fallWords([m(-63), m(-50, '2026-01-01'), m(-49), m(-20), m(-72), none])!, /^3 of the 5 small companies here with a price history have fallen by half or more .*2 of those haven’t been back/);
  assert.match(fallWords([m(-60, '2026-01-01'), m(-1), m(-1), m(-1), m(-1)])!, /has fallen by half.* All of those have been back/);
  assert.match(fallWords([m(-1), m(-1), m(-1), m(-1), m(-1)])!, /^None of the 5 .* doesn’t mean they can’t\.$/);
  assert.equal(fallWords([m(-60), m(-60), none]), null);
});

test('the long record compares little traded shares with the most traded', () => {
  const g = (halved: number, stopped: number, from: number, to: number | null, cases = 5000) => ({ from, to, cases, lower: 40, halved, stopped });
  const words = oddsWords({ since: '2011-01-31', years: 3, quiet: g(16.7, 12.37, 1001, null), busy: g(9.37, 2.3, 1, 100) })!;
  assert.match(words, /^Since 2011, of the shares outside the 1,000 most traded, about 17 in 100 had lost half .* three years later, and 12 in 100 no longer traded/);
  assert.match(words, /Of the 100 most traded: 9 in 100 and 2 in 100\.$/);
  assert.equal(oddsWords({ since: '2011-01-31', years: 3, quiet: g(1, 1, 1001, null, 20), busy: g(1, 1, 1, 100) }), null);
  assert.equal(oddsWords(undefined), null);
});

const ask = (amount: number, years: number, risk: Risk, small = 31, tooSmall = 5) => {
  const plan = inCompanies(amount, years, risk);
  return moneyAnswer({ amount, plan, each: sizing({ ...defaultProfile(), risk, capital: plan.rupees }), rules: RULES[risk], least: MIN_POSITION, from: plan.why === 'size' ? 143_000 : null, small, tooSmall });
};

test('₹20,000 is too little for one small company, whatever the answer on risk', () => {
  for (const risk of ['moderate', 'aggressive'] as const) {
    const a = ask(20_000, 7, risk);
    assert.equal(a.each, null);
    assert.equal(a.head, 'Nothing in a single company yet');
    assert.match(a.text[0], /That is 50% of your ₹20,000, in one place\. If its price halved, you’d be down ₹5,000\.$/);
    assert.match(a.text[1], /starts to hold single companies at about ₹1,43,000/);
  }
  assert.match(ask(8_000, 7, 'aggressive').text[0], /more than you have/);
  assert.match(ask(10_000, 7, 'aggressive').text[0], /all you have/);
});

test('the answer follows the plan’s own rules on time and risk', () => {
  assert.equal(ask(500_000, 3, 'aggressive').head, 'Nothing in shares at all');
  assert.equal(ask(500_000, 4, 'aggressive').head, 'Nothing in a single company');
  assert.equal(ask(500_000, 7, 'conservative').head, 'Nothing in a single company');
  const middle = ask(500_000, 7, 'moderate');
  assert.equal(middle.each, null); // the balanced rules hold no small companies
  assert.match(middle.text.join(' '), /up to ₹55,000 in 5 companies you pick, about ₹11,000 each.*no reason to change your answer/);
});

test('when small companies fit, the amount is a limit and matches the plan', () => {
  const a = ask(500_000, 7, 'aggressive');
  assert.equal(a.each, 15_000);
  assert.equal(a.head, 'At most about ₹15,000, 3% of your money');
  assert.match(a.text[1], /^That is a limit, not a target.*5 of the 31 small ones here\.$/);
  assert.match(ask(500_000, 7, 'aggressive', 2, 2).text[1], /all 2 small ones here/);
  assert.doesNotMatch(ask(500_000, 7, 'aggressive', 3, 0).text[1], /₹5,000 crore/);
  for (let amount = 10_000; amount <= 3_000_000; amount += 7_000) {
    const { each } = ask(amount, 7, 'aggressive');
    if (each !== null) assert.ok(each >= MIN_POSITION - 50 && each <= amount * 0.08, `${amount}: ${each}`);
  }
});
