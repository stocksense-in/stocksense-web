// node --test lib/whatChanged.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addDays, baseOf, closesByDay, collect, dayIST, fundKey, isBehind, moveSince, parseSaved, priceLine, priceNote, quarterBefore, quarterIn, remember, samePeriod,
  shortDay, spanOf, spanWords, weekdaysBehind, whatChanged, type CompanyData, type Input, type Look, type Saved,
} from './whatChanged.ts';
import type { Alert, Announcement, CalendarEvent, Dividends, Financials, HolderQuarter } from './api.ts';
import type { Check, Status } from './checklist.ts';
import type { HoldingsState } from './checkup.ts';
import type { Portfolio } from './paper.ts';

const NOW = new Date('2026-12-22T09:30:00+05:30'); // a Tuesday
const TODAY = '2026-12-22';

const alert = (kind: string, over: Partial<Alert> = {}): Alert => ({ date: '2026-12-18', symbol: 'INFY', kind, value: null, text: '', ...over });
const event = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  date: '2026-12-28', kind: 'dividend', symbol: 'INFY', company: 'Infosys Limited', detail: 'Dividend of ₹5 a share.', amount: 5, last_day: '2026-12-24', confirmed: true, source_url: 'https://nse/x.pdf', ...over,
});
const filing = (group: string, at: string, title = 'Something', category = 'Something else', link: string | null = null): Announcement => ({ at, group, category, title, link });
const quarter = (period_end: string, revenue: number | null, net_profit: number | null) => ({ period_end, revenue, net_profit, eps: null, margin_pct: null });
const financials = (over: Partial<Financials> = {}): Financials => ({
  symbol: 'INFY', source: '', unit: '', basis: '', kind: 'company', revenue_means: '', years: [], margin_history: null, reaction_note: null,
  quarters: [quarter('2025-09-30', 44490, 7364), quarter('2026-09-30', 49244, 7823)],
  reactions: [{ period_end: '2026-09-30', filed: '2026-12-10 20:16:14', revenue_yoy_pct: null, profit_yoy_pct: null, move_1d_pct: null, excess_1d_pct: null, move_5d_pct: null, excess_5d_pct: null }],
  metrics: { as_of: '', net_margin: null, revenue_cagr_3yr: null, roe: null, debt_equity: null }, ...over,
});
const dividends = (over: Partial<Dividends> = {}): Dividends => ({
  symbol: 'INFY', source: '', years: [], ttm_per_share: 0, paid_years_in_a_row: 0, streak_since_data_start: false, data_from_fiscal_year: null, last_dividend: null, capital_actions: [], note: null, ...over,
});
const holders = (quarter_end: string, promoter_pct: number | null, fii_pct: number | null = null): HolderQuarter => ({
  quarter_end, promoter_pct, fii_pct, public_pct: null, employee_trusts_pct: null, dii_pct: null, mutual_funds_pct: null, insurance_pct: null, small_retail_pct: null, government_pct: null,
});
const check = (id: Check['id'], status: Status): Check => ({ id, status, question: `Question ${id}?`, reason: `Reason ${id}.`, figure: '' });
const look = (over: Partial<Look> = {}): Look => ({ at: '2026-12-14T10:00:00+05:30', through: '2026-12-11', ids: [], snaps: {}, ...over });
const snap = (checks: Record<string, Status>, over = {}) => ({ at: '2026-12-14T10:00:00+05:30', quarter: '2026-09-30', checks, ...over });
const run = (d: CompanyData = {}, over: Partial<Input> = {}, who: 'own' | 'practice' | 'watch' = 'own') => whatChanged({
  mine: { companies: [{ symbol: 'INFY', name: 'Infosys', who: [who] }], funds: [] }, now: NOW, base: null, alerts: [], calendar: [], companies: { INFY: d }, funds: {}, ...over,
});

test('days are Indian days', () => {
  assert.equal(dayIST(new Date('2026-12-21T18:29:00Z')), '2026-12-21');
  assert.equal(dayIST(new Date('2026-12-21T18:30:00Z')), '2026-12-22');
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(shortDay('2026-12-18', TODAY), '18 Dec');
  assert.equal(shortDay('2027-01-01', TODAY), '1 Jan 2027');
});

test('a weekend or one holiday is not stale data; three missed weekdays are', () => {
  assert.equal(weekdaysBehind('2026-12-18', '2026-12-21'), 1); // Friday to Monday
  assert.equal(isBehind('2026-12-18', '2026-12-20'), false);
  assert.equal(isBehind('2026-12-18', '2026-12-22'), false);
  assert.equal(isBehind('2026-12-17', '2026-12-22'), true);
  assert.equal(isBehind(null, TODAY), false);
  // 14 and 15 April 2027 are both holidays: Friday morning is one session after Tuesday's file, and today
  const shut = (d: Date) => ['2027-04-14', '2027-04-15'].includes(d.toISOString().slice(0, 10));
  assert.equal(isBehind('2027-04-13', '2027-04-16'), true);
  assert.equal(isBehind('2027-04-13', '2027-04-16', shut), false);
});

test('the quarter a filing is for', () => {
  assert.equal(quarterBefore('2026-10-23'), '2026-09-30');
  assert.equal(quarterBefore('2026-01-14'), '2025-12-31');
  assert.equal(quarterBefore('2026-09-30'), '2026-06-30');
  assert.equal(quarterIn('Financial Results for the quarter and half year ended September 30, 2026'), '2026-09-30');
  assert.equal(quarterIn('results for the period ended Jun 30, 2026'), '2026-06-30');
  assert.equal(quarterIn('Unaudited results for quarter ended 31st March 2026'), '2026-03-31');
  assert.equal(quarterIn('Financial results approved on October 23, 2026'), null);
  assert.equal(quarterIn('Financial Results'), null);
});

test('collects each company once, owned first, and keeps practice holdings practice', () => {
  const paper = { version: 1, startedAt: '', startCash: 0, cash: 0, trades: [], nextId: 1, positions: [{ symbol: 'ITC', name: 'ITC Limited' }, { symbol: 'TCS', name: 'TCS Limited' }], funds: [{ code: 7, name: 'A fund' }] } as unknown as Portfolio;
  const own: HoldingsState = { version: 1, cash: 0, nextId: 9, holdings: [
    { id: 1, kind: 'stock', symbol: 'TCS', qty: 1, avg: 1, from: 'paper' }, { id: 2, kind: 'stock', symbol: 'INFY', qty: 1, avg: 1 },
    { id: 3, kind: 'fund', code: 7, name: 'A fund', invested: 1, units: null, value: null },
  ] };
  const m = collect(paper, own, ['infy', 'WIPRO', '']);
  assert.deepEqual(m.companies.map(c => [c.symbol, c.who.join()]), [['INFY', 'own,watch'], ['TCS', 'practice'], ['ITC', 'practice'], ['WIPRO', 'watch']]);
  assert.equal(m.companies.find(c => c.symbol === 'TCS')?.name, 'TCS Limited');
  assert.deepEqual(m.funds, [{ code: 7, name: 'A fund', who: ['own', 'practice'] }]);
  assert.deepEqual(collect(null, null, []), { companies: [], funds: [] });
});

test('bad saved data is a first visit, and bad parts are dropped', () => {
  for (const raw of [null, '', '{', '[]', '1', '{"version":2}', '{"version":1}', '{"version":1,"now":{"at":"nonsense"}}', '{"version":1,"now":{"at":"2030-01-01T00:00:00Z"}}']) assert.equal(parseSaved(raw, NOW), null);
  const s = parseSaved(JSON.stringify({ version: 1, before: 'x', now: { at: '2026-12-14T00:00:00Z', through: 'soon', ids: ['a', 3], snaps: { INFY: { at: '2026-12-14T00:00:00Z', quarter: 5, checks: { debt: 'pass', price: 'great' } }, TCS: 7 } } }), NOW);
  assert.deepEqual(s, { version: 1, before: null, now: { at: '2026-12-14T00:00:00Z', through: null, ids: ['a'], snaps: { INFY: { at: '2026-12-14T00:00:00Z', quarter: null, checks: { debt: 'pass' } } } } });
});

test('a first visit covers 30 days, and a long absence is capped', () => {
  assert.deepEqual(spanOf(null, NOW), { since: '2026-11-22', first: true, capped: false });
  assert.equal(spanWords(spanOf(null, NOW), null, TODAY), 'in the last 30 days');
  assert.deepEqual(spanOf(look(), NOW), { since: '2026-12-14', first: false, capped: false });
  assert.equal(spanWords(spanOf(look(), NOW), look(), TODAY), 'since you last looked on 14 Dec');
  assert.equal(spanOf(look({ at: '2025-01-01T00:00:00Z' }), NOW).capped, true);
});

test('opening it twice in a day measures from the day before both times', () => {
  const shown = { through: '2026-12-21', ids: ['a'], keys: ['INFY'], snaps: { INFY: snap({ debt: 'pass' }) } };
  const first = remember(null, shown, NOW);
  assert.equal(baseOf(first, NOW), null); // still the first day
  const again = remember(first, { ...shown, ids: ['b'], snaps: {} }, new Date('2026-12-22T20:00:00+05:30'));
  assert.equal(again.before, null);
  assert.deepEqual(again.now.ids, ['b', 'a']);
  assert.ok(again.now.snaps.INFY); // it didn't load the second time, so what was known stays
  const later = new Date('2026-12-24T10:00:00+05:30');
  assert.equal(baseOf(again, later), again.now);
  const third: Saved = remember(again, { ...shown, keys: ['TCS'] }, later);
  assert.equal(third.before, again.now);
  assert.deepEqual(third.now.snaps, {}); // no longer held
  assert.deepEqual(parseSaved(JSON.stringify(third), later), third);
});

test('results from three sources are one item, dated to the first, with the filed figures', () => {
  const c = run({ fin: financials(), filings: [filing('results', '2026-12-09T16:08', 'Financial Results for the quarter ended September 30, 2026', 'Outcome of Board Meeting', 'https://nse/r.pdf')] },
    { alerts: [alert('results_filed', { date: '2026-12-10', text: 'INFY filed its results for the quarter to Sep 2026.' })] });
  assert.equal(c.items.length, 1);
  const [i] = c.items;
  assert.equal(i.when, 'Filed 9 Dec');
  assert.equal(i.source, 'https://nse/r.pdf');
  assert.match(i.what, /^Infosys filed its results for the quarter to Sep 2026\. Revenue was 10\.7% higher and profit was 6\.2% higher, against the same quarter a year before\.$/);
  assert.equal(i.nothing, true);
});

test('losses are said in rupees, never as a percentage', () => {
  const what = (a: number, b: number) => run({ fin: financials({ quarters: [quarter('2025-09-30', 100, a), quarter('2026-09-30', 100, b)] }) }).items[0].what;
  assert.match(what(50, -20), /Revenue was about the same and it made a loss of ₹20 crore, after a profit of ₹50 crore/);
  assert.match(what(-50, 20), /made a profit of ₹20 crore, after a loss of ₹50 crore/);
  assert.doesNotMatch(what(-50, 20), /profit was/);
});

test('a result is only what its source says', () => {
  // A board meeting's outcome that isn't about results
  assert.equal(run({ filings: [filing('results', '2026-12-10T16:00', 'Board approved raising funds', 'Outcome of Board Meeting')] }).items.length, 0);
  // No quarter named anywhere: none is claimed
  const [i] = run({ fin: financials({ reactions: [] }), filings: [filing('results', '2026-12-10T16:00', 'Financial Results', 'Outcome of Board Meeting')] }).items;
  assert.match(i.what, /^Infosys filed financial results\. We don’t have the figures yet\.$/);
  // Two quarters filed late on one day: the newer one
  const late = run({}, { alerts: ['Sep 2026', 'Sep 2025'].map(q => alert('results_filed', { date: '2026-12-10', text: `INFY filed its results for the quarter to ${q}.` })) });
  assert.deepEqual(late.items.map(x => x.id), ['results:INFY:2026-09-30']);
  const old = run({}, { alerts: [alert('results_filed', { date: '2026-12-10', text: 'INFY filed its results for the quarter to Jun 2026.' })] });
  assert.match(old.items[0].what, /Jun 2026, later than usual/);
  // A results day that has passed proves nothing
  assert.equal(run({}, { calendar: [event({ kind: 'results', date: '2026-12-18' })] }).items.length, 0);
});

test('a refiled quarter first filed long ago is not news', () => {
  const c = run({ fin: financials(), filings: [filing('results', '2026-10-23T16:08', 'Financial Results for the quarter ended September 30, 2026', 'Outcome of Board Meeting')] });
  assert.equal(c.items.length, 0);
});

test('a check that passed and now doesn’t is listed; gaps in the data are not', () => {
  const base = look({ snaps: { INFY: snap({ debt: 'pass', price: 'watch', profit: 'pass', promoters: 'fail', size: 'fail' }) } });
  const c = run({ checks: [check('debt', 'fail'), check('price', 'fail'), check('profit', 'na'), check('promoters', 'pass'), check('size', 'watch')] }, { base });
  assert.deepEqual(c.items.map(i => i.id.split(':')[2]).sort(), ['debt', 'price', 'promoters']);
  const debt = c.items.find(i => i.id.includes('debt'));
  assert.equal(debt?.what, '“Question debt?” passed for Infosys on 14 Dec and now doesn’t pass. Reason debt.');
  assert.equal(debt?.when, 'Between 14 Dec and today');
  assert.equal(c.snaps.INFY.checks.profit, 'pass'); // remembered through the gap
  assert.equal(c.snaps.INFY.checks.debt, 'fail');
  assert.equal(run({ checks: [check('debt', 'fail')] }).items.length, 0); // nothing to compare with on a first visit
  assert.deepEqual(run({}, { base }).snaps, {}); // not loaded: nothing saved
});

test('dates: ahead ones stay, passed ones are said once, unconfirmed ones say so', () => {
  const calendar = [event(), event({ kind: 'bonus', date: '2026-12-18', detail: '1 free share for every 1 held.' }), event({ date: '2027-03-30' }), event({ kind: 'split', date: TODAY, confirmed: false }), event({ symbol: 'TCS' })];
  const c = run({}, { calendar });
  assert.deepEqual(c.items.map(i => [i.when, i.ahead]), [['Ex-date, expected: today', true], ['Ex-date: 28 Dec', true], ['Ex-date: 18 Dec', false]]);
  assert.equal(c.happened, 1);
  assert.deepEqual(c.repriced, ['INFY']);
  assert.equal(c.items[2].nothing, false); // an owner has a number to update
  const ids = c.items.map(i => i.id);
  const again = run({}, { calendar, base: look({ ids }) });
  assert.deepEqual(again.items.map(i => i.when), ['Ex-date, expected: today', 'Ex-date: 28 Dec']);
  const practice = run({}, { calendar: [event({ kind: 'bonus' })] }, 'practice').items[0];
  assert.equal(practice.nothing, true);
  assert.match(practice.todo, /Practice adds the new shares/);
});

test('a dividend found twice is one item, and its announcement isn’t repeated', () => {
  const d = dividends({ last_dividend: { ex_date: '2026-12-18', per_share: 5 }, capital_actions: [{ ex_date: '2014-12-02', kind: 'bonus', subject: 'Bonus 1:1' }] });
  const c = run({ dividends: d, filings: [filing('capital', '2026-12-10T10:00', 'Declaration of dividend', 'Dividend')] }, { calendar: [event({ date: '2026-12-18' })] });
  assert.deepEqual(c.items.map(i => i.id), ['date:INFY:dividend:2026-12-18:past']);
  assert.match(run({ dividends: d }).items[0].what, /reached the ex-date for a dividend of ₹5 a share/);
  // A results day says nothing about a dividend, so the announcement stays
  assert.equal(run({ filings: [filing('capital', '2026-12-10T10:00', 'Declaration of dividend', 'Dividend')] }, { calendar: [event({ kind: 'results' })] }).items.length, 2);
});

test('a split resets the price, so price checks wait', () => {
  const base = look({ snaps: { INFY: snap({ price: 'pass', debt: 'pass' }) } });
  const c = run({ checks: [check('price', 'fail'), check('debt', 'watch')] }, { base, calendar: [event({ kind: 'split', date: '2026-12-21' })] });
  assert.deepEqual(c.items.filter(i => i.group === 'checks').map(i => i.id.split(':')[2]), ['debt']);
  assert.equal(c.snaps.INFY.checks.price, 'pass');
});

test('stakes, pledges and big deals say what the source says and no reason', () => {
  const c = run({}, { alerts: [
    alert('promoter_stake', { value: -8.5, text: 'Promoters cut their stake in INFY from 59.9% to 51.4%.' }),
    alert('pledge_change', { value: 5.53, text: 'Promoters of INFY had pledged or tied up 12.4% of their stake at the end of Sep 2026, 5.5 points more than in the filing before (shareholding pattern filed on 17 Oct 2026).' }),
    alert('big_deal', { value: -12.7, text: 'A Fund sold ₹12.7 cr of INFY in a bulk deal (15.8 lakh shares at ₹80.33).' }),
    alert('price_move', { value: -9, text: 'INFY fell 9.0% on 21 Dec (NIFTY 50 -0.6%).' }), alert('unusual_volume', { value: 5 }),
  ] });
  assert.deepEqual(c.items.map(i => i.what).sort(), [
    'A Fund sold ₹12.7 cr of Infosys in a bulk deal (15.8 lakh shares at ₹80.33).',
    'Promoters of Infosys have more of their stake pledged or tied up than before: 12.4%, 5.5 points more.',
    'The promoters’ share of Infosys went from 59.9% to 51.4%, by its latest shareholding filing.',
  ]);
  assert.match(c.items.find(i => i.id.startsWith('promoter'))?.means ?? '', /issues new shares.*doesn’t say why/);
});

test('daily big trades are one item: the largest, and how often', () => {
  const deal = (date: string, value: number) => alert('big_deal', { date, value, text: `T ${value > 0 ? 'bought' : 'sold'} ₹${Math.abs(value)} cr of INFY in a bulk deal.` });
  const c = run({ name: 'Infosys Limited' }, { alerts: [deal('2026-12-18', 12), deal('2026-12-16', -40), deal('2026-12-11', 30)] });
  assert.deepEqual(c.items.map(i => [i.id, i.when, i.what]), [['big_deal:INFY:2026-12-18', 'Traded 16 Dec', 'T sold ₹40 cr of Infosys in a bulk deal. It was the largest: trades of ₹10 crore or more were reported on 3 days, from 11 Dec to 18 Dec.']]);
  // Next time, only the days not told yet
  const next = run({}, { base: look({ ids: ['big_deal:INFY:2026-12-16'], snaps: { INFY: snap({}) } }), alerts: [deal('2026-12-18', 12), deal('2026-12-16', -40), deal('2026-12-11', 30)] });
  assert.deepEqual(next.items.map(i => i.what), ['T bought ₹12 cr of Infosys in a bulk deal.']);
});

test('a new shareholding quarter is compared with the one last seen', () => {
  const quarters = [holders('2026-12-31', 48, 20), holders('2026-09-30', 50, 21)];
  const now = new Date('2027-01-25T10:00:00+05:30');
  const c = run({ quarters }, { now, base: look({ snaps: { INFY: snap({}) } }) });
  assert.deepEqual(c.items.map(i => i.what), ['Infosys: the promoters’ share went from 50.0% to 48.0%, since the quarter to Sep 2026.']);
  // Filed after an issue of shares, on a day that ends no quarter
  const odd = run({ quarters: [holders('2026-12-11', 48), holders('2026-09-30', 50)] }, { base: look({ snaps: { INFY: snap({}) } }) });
  assert.equal(odd.items[0].when, 'As of 11 Dec');
  const told = run({ quarters }, { now, base: look({ snaps: { INFY: snap({}) } }), alerts: [alert('promoter_stake', { date: '2027-01-20', value: -2, text: 'Promoters cut their stake in INFY from 50.0% to 48.0%.' })] });
  assert.deepEqual(told.items.map(i => i.id), ['promoter_stake:INFY:2027-01-20']);
});

test('filings: orders once, routine ones left out, at most three, red flags always', () => {
  const filings = [
    filing('orders', '2026-12-18T10:00', 'Order from the Railways', 'Bagging/Receiving of orders/contracts'), filing('exchange', '2026-12-18T11:00'), filing('management', '2026-12-17T10:00'),
    filing('rating', '2026-12-16T10:00'), filing('legal', '2026-12-15T10:00'), filing('deals', '2026-12-14T10:00'), filing('warning', '2026-12-01T10:00', 'Loan default', 'Default', 'javascript:alert(1)'), filing('orders', '2026-10-01T10:00'),
  ];
  const c = run({ filings }, { alerts: [alert('large_order', { text: 'INFY announced an order or contract: x' })] });
  assert.deepEqual(c.items.map(i => i.group), ['checks', 'filings', 'filings', 'filings']);
  assert.equal(c.items[0].what, 'Infosys filed something under “Default”: “Loan default”.');
  assert.equal(c.items[0].source, undefined); // only https links are kept
  assert.match(c.items[1].what, /told the exchange about an order or contract: “Order from the Railways”/);
  assert.match(c.items[3].todo, /2 more filings/);
  // The check that counts red flags isn't repeated beside the filing
  const both = run({ filings, checks: [check('filings', 'fail')] }, { base: look({ at: '2026-11-25T10:00:00+05:30', through: '2026-11-24', snaps: { INFY: snap({ filings: 'pass' }) } }) });
  assert.equal(both.items.filter(i => i.group === 'checks').length, 1);
});

test('late files are caught, what was shown isn’t repeated, and a missed company goes further back', () => {
  const order = (date: string) => alert('large_order', { date });
  const base = look({ ids: ['filing:INFY:orders:2026-12-10'], snaps: { INFY: snap({}) } }); // looked on the 14th, data to the 11th
  const got = (b: Look) => run({}, { base: b, alerts: ['2026-12-14', '2026-12-11', '2026-12-10', '2026-12-04'].map(order) }).items.map(i => i.date);
  assert.deepEqual(got(base), ['2026-12-14', '2026-12-11']);
  assert.deepEqual(got(look({ snaps: { INFY: snap({}, { at: '2026-12-05T10:00:00+05:30' }) } })), ['2026-12-14', '2026-12-11', '2026-12-10']);
  assert.deepEqual(got(look()), ['2026-12-14']); // added since: from the last look only
});

test('order: results, checks, dates, owners, filings, and what is owned first', () => {
  const mine = { companies: [{ symbol: 'INFY', name: 'Infosys', who: ['own' as const] }, { symbol: 'NOPE', name: null, who: ['watch' as const] }], funds: [] };
  const c = run({}, { mine, companies: { INFY: { fin: financials(), filings: [filing('warning', '2026-12-10T10:00', 'x', 'Default')] } }, calendar: [event()],
    alerts: [alert('large_order'), alert('big_deal', { text: 'X bought ₹12 cr of INFY in a block deal.' }), alert('big_deal', { symbol: 'NOPE', date: '2026-12-21', text: 'Y bought ₹12 cr of NOPE in a block deal.' }), alert('big_deal', { symbol: 'OTHER' })] });
  assert.deepEqual(c.items.map(i => `${i.group} ${i.name}`), ['results Infosys', 'checks Infosys', 'dates Infosys', 'owners Infosys', 'owners NOPE', 'filings Infosys']);
});

test('nothing changed, and nothing loaded, are both empty', () => {
  assert.deepEqual(run({ checks: [check('debt', 'pass')] }, { base: look({ snaps: { INFY: snap({ debt: 'pass' }) } }) }).items, []);
  assert.deepEqual(run(undefined, { alerts: null, calendar: null, companies: {} }).items, []);
});

test('funds: the rule for its kind, before and now', () => {
  const mine = { companies: [], funds: [{ code: 7, name: 'A Fund', who: ['practice' as const] }] };
  const base = look({ snaps: { [fundKey(7)]: snap({ rule: 'pass' }) } });
  const c = run({}, { mine, base, funds: { 7: { rule: { passes: false, why: 'Doesn\'t pass yet. Ahead in 48% of periods.' } } } });
  assert.equal(c.items[0].what, 'A Fund passed the check for its kind of fund on 14 Dec and doesn’t now. Ahead in 48% of periods.');
  assert.equal(c.items[0].href, '/funds/7');
  assert.equal(c.snaps[fundKey(7)].checks.rule, 'fail');
  assert.equal(run({}, { mine, base, funds: {} }).items.length, 0);
});

test('price moves use the same two closes as the index, and no reason is given', () => {
  const pts = (...xs: [string, number][]) => xs.map(([day, value]) => ({ day, value }));
  assert.deepEqual(moveSince(pts(['2026-12-11', 100], ['2026-12-21', 150]), '2026-12-13'), { pct: 50, from: '2026-12-11', to: '2026-12-21' });
  assert.equal(moveSince(pts(['2026-12-21', 110]), '2026-12-13'), null); // listed since
  assert.equal(moveSince(pts(['2026-12-11', 100]), '2026-12-13'), null); // nothing after it
  const r = samePeriod([
    { key: 'A', name: 'A', closes: pts(['2026-12-11', 100], ['2026-12-21', 95], ['2026-12-22', 50]) }, { key: 'B', name: 'B', closes: pts(['2026-12-11', 100], ['2026-12-21', 102]) },
    { key: 'S', name: 'Suspended', closes: pts(['2026-12-01', 100], ['2026-12-15', 102]) },
  ], pts(['2026-12-11', 200], ['2026-12-21', 198]), '2026-12-13');
  assert.deepEqual(r.left, ['Suspended']);
  assert.equal(priceLine(r.moves, r.nifty, TODAY), 'From 11 Dec to 21 Dec: your 2 companies ranged from down 5.0% (A) to up 2.0% (B). NIFTY 50, the 50 largest companies together, was down 1.0%.');
  assert.equal(priceLine([], null, TODAY), null);
  assert.match(priceNote(r.moves), /from week to week/);
  assert.match(priceNote([{ ...r.moves[0], pct: 62 }]), /doesn’t say whether the business changed/);
  assert.deepEqual(closesByDay([{ t: Date.parse('2026-12-21T10:00:00Z') / 1000, close: 5 }]), pts(['2026-12-21', 5]));
});

test('nothing it can say tells anyone to buy, sell or hurry', () => {
  const calendar = ['dividend', 'bonus', 'split', 'rights', 'results'].flatMap(kind => ['2026-12-18', '2026-12-28'].map(date => event({ kind, date, detail: '' })));
  const filings = ['warning', 'orders', 'deals', 'capital', 'rating', 'management', 'legal'].map((g, n) => filing(g, `2026-12-1${n}T10:00`));
  const all = (['own', 'practice', 'watch'] as const).flatMap(who => run({ fin: financials(), filings }, { calendar, alerts: [alert('promoter_stake', { value: 2 }), alert('pledge_change', { value: -3 })] }, who).items);
  assert.ok(all.length > 20);
  for (const i of all) assert.doesNotMatch(`${i.means} ${i.todo}`, /\b(buy now|sell now|best|recommend|hurry|urgent|act fast|top pick|you should)\b/i);
});
