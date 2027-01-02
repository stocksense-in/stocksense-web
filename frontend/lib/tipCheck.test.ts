// node --test lib/tipCheck.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CompanyEvents, Financials, SharesAlike, Trading } from './api';
import type { Check } from './checklist';
import { ASKS, CLAIMS, ending, facts, groupWords, inHundred, latestQuarter, NO_TIP, ON_BSE, PERIODS, PLACES, placesFor, rupees, signs, SME_WORDS, smeFacts, statedPrice, SOURCES, stops, target, tipHref, tipSymbol, wants, type Known, type Tip } from './tipCheck.ts';

const tip = (part: Partial<Tip>): Tip => ({ ...NO_TIP, ...part });
const TRADING: Trading = {
  symbol: 'X', source: 'NSE', as_of: '2026-12-22', last_day: '2026-12-22', first_day: null, series: 'EQ', typical: 13_046_356_495, recent: 10_961_849_244, sessions: 60, days_traded: 60, one_price_days: 0,
  moves: { '1m': { pct: 1.8, market_pct: -1.2 }, '3m': { pct: 8.6, market_pct: 4.4 }, '1y': { pct: 12, market_pct: -0.3 } },
  fall: { pct: -50.7, high_date: '2024-12-13', low_date: '2026-07-01', back_date: null }, alike: null,
};
const ALIKE: SharesAlike = { since: '2011-01-31', gains: [5, 10, 25, 50, 100], from: 1, to: 100, periods: { '1y': { cases: 17_900, closed: [55, 46, 31, 14.87, 4], touched: [85, 77, 51, 24.16, 7], lower: 42.63, halved: 4.08, stopped: 0.7 } } };
const check = (id: Check['id'], status: Check['status'], reason = 'Reason.', figure = 'F'): Check => ({ id, question: '', status, reason, figure });
const EVENTS: CompanyEvents = { symbol: 'X', source: '', since: '2025-12-22', insiders_until: '2026-12-01', counts: {}, announcements: [], insiders: null, insider_note: null };
const known = (part: Partial<Known>): Known => ({ stock: { symbol: 'X', market_cap: 500_000, price: 100 }, checks: [], trading: TRADING, fin: null, events: EVENTS, dates: null, claims: [], today: '2026-12-23', ...part });
const fact = (k: Known, id: string) => facts(k).find(f => f.id === id);
const trading = (part: Partial<Trading>) => known({ trading: { ...TRADING, ...part } });

test('the link holds a symbol and nothing else', () => {
  assert.equal(tipHref('m&m'), '/tip-check?s=M%26M');
  assert.equal(tipHref(), '/tip-check');
  assert.equal(tipSymbol(new URLSearchParams('s=infy&claims=sure')), 'INFY');
  assert.equal(tipSymbol(new URLSearchParams('s=<script>')), null);
  assert.equal(tipSymbol(null), null);
});

test('what a message asks for comes first, then what it promises, then where it came from', () => {
  const s = signs(tip({ source: 'group', claims: ['target', 'hurry', 'sure'], asks: ['fee', 'money'] }));
  assert.deepEqual(s.map(x => x.id), ['money', 'fee', 'sure', 'hurry', 'group']);
  assert.deepEqual(signs(NO_TIP), []);
  assert.deepEqual(signs(tip({ source: 'paid', asks: ['fee'] })).map(x => x.id), ['fee'], 'registration is said once');
  assert.deepEqual(signs(tip({ claims: ['target', 'news', 'results'] })), [], 'a target or news isn’t a warning by itself');
});

test('only money, a login, an app or a promise stop the page at the message', () => {
  for (const ask of ASKS) assert.equal(stops(tip({ asks: [ask.id] })), ask.id !== 'fee' && ask.id !== 'join', ask.id);
  for (const c of CLAIMS) assert.equal(stops(tip({ claims: [c.id] })), c.id === 'sure', c.id);
});

test('places are official addresses, each once', () => {
  assert.deepEqual(placesFor(signs(tip({ claims: ['sure', 'inside'], asks: ['money', 'login'] }))), ['check', 'cyber', 'chakshu', 'registered', 'mi']);
  const all = signs(tip({ claims: CLAIMS.map(c => c.id), asks: ASKS.map(a => a.id) }));
  assert.deepEqual(placesFor(all).sort(), Object.keys(PLACES).sort(), 'every place is reached from some answer');
  for (const p of Object.values(PLACES)) assert.match(p.href, /^https:\/\/([a-z]+\.)?(sebi|cybercrime|sancharsaathi)\.gov\.in\//);
});

test('selling: easy, thin, slow and impossible', () => {
  assert.match(fact(trading({}), 'selling')!.text, /₹1,305 crore.*wouldn’t be noticed/);
  assert.equal(fact(trading({}), 'selling')!.tone, 'plain');
  const thin = fact(trading({ typical: 742_844, series: 'BZ' }), 'selling')!;
  assert.equal(thin.tone, 'look');
  assert.match(thin.text, /₹7\.4 lakh.*sold in a day.*series BZ/);
  const be = fact(trading({ series: 'BE' }), 'selling')!;
  assert.equal(be.tone, 'look');
  assert.match(be.short, /separate series/, 'the short line says why it needs a look');
  const slow = fact(trading({ typical: 10_657, one_price_days: 17 }), 'selling')!;
  assert.match(slow.text, /about 24 trading days/); // 25,000 ÷ 1,065.7 = 23.5
  assert.match(slow.text, /On 17 of the last 60 trading days every trade was at one price/);
  assert.match(fact(trading({ typical: 0, days_traded: 13 }), 'selling')!.text, /changed hands on 13 of the last 60/);
});

test('busier than usual only from three times a typical day', () => {
  assert.equal(fact(trading({ typical: 1_000_000, recent: 2_990_000 }), 'busy'), undefined);
  assert.match(fact(trading({ typical: 1_000_000, recent: 5_000_000 }), 'busy')!.text, /5 times a typical day/);
  assert.equal(fact(trading({ typical: 1_000_000, recent: 9_000_000, sessions: 6 }), 'busy'), undefined, 'too new to have a usual');
  assert.equal(fact(trading({ typical: 438, recent: 7_978 }), 'busy'), undefined, 'a few people’s orders');
});

test('a run counts only when it is the share’s own and not the market’s', () => {
  const up = fact(trading({ moves: { '1m': { pct: 5, market_pct: 1 }, '3m': { pct: 5, market_pct: 1 }, '1y': { pct: 442.8, market_pct: -0.3 } } }), 'moved')!;
  assert.equal(up.short, 'It has already risen 443% in a year');
  assert.match(up.text, /^In the last month it rose 5% \(the market rose 1%\)/);
  assert.equal(fact(trading({ moves: { '1m': { pct: 22, market_pct: 15 }, '3m': null, '1y': null } }), 'moved')!.tone, 'plain');
  assert.match(fact(trading({ moves: { '1m': null, '3m': null, '1y': { pct: -68, market_pct: -0.3 } } }), 'moved')!.text, /^In a year it fell 68%.*Find out why it fell/);
  const fresh = fact(trading({ first_day: '2026-12-16', sessions: 5, moves: { '1m': null, '3m': null, '1y': null } }), 'moved')!;
  assert.equal(fresh.short, 'It has been on NSE only since 16 December 2026');
});

test('the worst fall in rupees', () => {
  assert.match(fact(trading({}), 'fall')!.text, /^51% in the last five years, from 13 December 2024 to 1 July 2026\. ₹25,000 would have become ₹12,325\. It hasn’t been back/);
});

test('news is held against what was filed', () => {
  assert.equal(fact(known({}), 'claim'), undefined, 'only when the tip was about news');
  assert.equal(fact(known({ claims: ['news'] }), 'claim')!.tone, 'look');
  const filed = fact(known({ claims: ['news'], events: { ...EVENTS, counts: { orders: 2, results: 4 }, announcements: [
    { at: '2026-10-01', group: 'orders', category: '', title: 'Order A', link: 'https://x/a' }, { at: '2026-11-01', group: 'orders', category: '', title: 'Order B', link: 'https://x/b' },
    { at: '2026-12-01', group: 'results', category: '', title: 'Results', link: 'https://x/c' }] } }), 'claim')!;
  assert.match(filed.text, /2 filings/);
  assert.deepEqual(filed.links!.map(l => l.label), ['Order B', 'Order A']);
});

test('missing and not loaded are different, and neither passes for good news', () => {
  const none = fact(known({ trading: null }), 'selling')!, away = fact(known({ trading: undefined }), 'selling')!;
  assert.match(none.text, /We have no trading figures/);
  assert.match(away.text, /didn’t load/);
  assert.equal(none.tone, 'unknown');
  assert.equal(fact(known({ events: undefined, checks: [check('filings', 'na', 'x', '—')] }), 'flags')!.short, 'Exchange filings didn’t load');
  assert.equal(fact(known({ fin: undefined, checks: [check('profit', 'na', 'x', '—')] }), 'profit'), undefined);
});

test('the latest quarter is compared with the same one a year before', () => {
  const q = (period_end: string, net_profit: number | null, revenue: number | null = null) => ({ period_end, net_profit, revenue, eps: null, margin_pct: null });
  const fin = { quarters: [q('2026-09-30', 80, 1100), q('2025-09-30', 100, 1000), q('2026-06-30', 90)] } as unknown as Financials;
  assert.deepEqual(latestQuarter(fin), { end: '2026-09-30', profit: 80, before: 100, sales: 1100, salesBefore: 1000 });
  const f = fact(known({ fin }), 'results')!;
  assert.equal(f.tone, 'look');
  assert.match(f.text, /quarter to September 2026 it made a profit of ₹80 crore, against a profit of ₹100 crore a year earlier\. Its sales rose 10%/);
  assert.match(fact(known({ fin: { quarters: [q('2026-09-30', -5)] } as unknown as Financials }), 'results')!.text, /a loss of ₹5 crore/);
});

test('results that newer ones should have replaced are called old', () => {
  const fin = { years: [{ fiscal_year: 2024, net_profit: 53, revenue: 1, margin_pct: 1 }], quarters: [{ period_end: '2024-12-31', net_profit: 17, revenue: 1, eps: null, margin_pct: null }] } as unknown as Financials;
  const k = known({ fin, checks: [check('profit', 'pass', 'Made a profit in FY24.')] });
  assert.equal(fact(k, 'profit')!.tone, 'look');
  assert.match(fact(k, 'profit')!.text, /no yearly results after the year to March 2024/);
  assert.equal(fact(k, 'results')!.short, 'We have no quarterly results from it after December 2024');
  assert.equal(fact({ ...k, today: '2025-02-20' }, 'results')!.tone, 'plain');
  assert.equal(fact({ ...k, today: '2025-05-20' }, 'profit')!.tone, 'plain');
});

test('a target: the rise, the yearly pace and how often it happened', () => {
  const year = target(100, 157, '1y', ALIKE)!;
  assert.equal(Math.round(year.rise), 57);
  assert.deepEqual([year.odds!.gain, year.odds!.closed, year.odds!.touched], [50, 14.87, 24.16], 'the counted rise is never above the target');
  assert.match(target(100, 120, '1m', null)!.words, /20% in a month\. Kept up for a year, that would be 792%\./); // 1.2^12 = 8.916
  assert.match(target(100, 200, '1w', null)!.words, /more than ten times your money/);
  assert.equal(target(100, 121, '2y', null)!.words, 'It would have to rise 21% in two years, which is 10% a year.');
  assert.equal(target(100, 103, '1y', ALIKE)!.odds, null);
  assert.equal(target(100, 150, '3m', ALIKE)!.odds, null, 'no count for that time');
  assert.match(target(100, 90, '1y', ALIKE)!.words, /below today’s price/);
  assert.match(target(100, 90, '1y', ALIKE, '23 Nov')!.words, /^That is below the price of 23 Nov, .* The price now may be quite different\.$/);
  assert.equal(target(100, 121, '2y', null, '23 Nov')!.words, 'From the price of 23 Nov: it would have to rise 21% in two years, which is 10% a year.');
  assert.equal(target(null, 100, '1y', ALIKE), null);
  assert.equal(target(100, 0, '1y', ALIKE), null);
});

test('a target exactly on a counted rise uses it', () => {
  assert.equal(target(1118.1, 1118.1 * 1.5, '1y', ALIKE)!.odds!.gain, 50);
});

test('counts and amounts in words', () => {
  assert.deepEqual([23.15, 0.97, 0.13, 0.02, 0].map(inHundred), ['23 in 100', '1 in 100', '1 in 1,000', 'fewer than 1 in 1,000', 'none']);
  assert.deepEqual([13_046_356_495, 57_000_000, 742_844, 10_657, 1_096_123].map(rupees), ['₹1,305 crore', '₹5.7 crore', '₹7.4 lakh', '₹10,657', '₹11 lakh']);
  assert.deepEqual([rupees(99_970), rupees(9_990_000)], ['₹1 lakh', '₹1 crore']);
  assert.equal(groupWords({ from: 1, to: 100 }), 'the 100 most traded shares');
  assert.equal(groupWords({ from: 1001, to: null }), 'the shares outside the 1,000 most traded');
});

test('a price in the message that isn’t the share’s is pointed out, and a near one is not', () => {
  assert.match(statedPrice(480, 281.75)!, /puts the price at ₹480, but the last price is ₹281\.75\. It may be old, mean another share, or be wrong/);
  assert.match(statedPrice(100, 281.75, '23 Nov')!, /but on 23 Nov it was ₹281\.75/);
  assert.deepEqual([statedPrice(290, 281.75), statedPrice(null, 281.75), statedPrice(480, null)], [null, null, null]);
});

test('the end lists what is known, what isn’t, and never a verdict', () => {
  const list = facts(trading({ typical: 742_844 }));
  const end = ending(tip({ claims: ['sure', 'operator'] }), list, null, ['This company is in insolvency']);
  assert.equal(end.known[0].text, 'This company is in insolvency');
  assert.match(end.known[1].text, /The message itself has a warning/);
  assert.ok(end.known.some(k => k.look && k.text === 'Only ₹7.4 lakh of it is traded on a typical day'));
  assert.ok(end.known.some(k => !k.look), 'something plain is always said too');
  assert.ok(end.open.some(o => /Prices alone can’t show it/.test(o)));
  assert.equal(new Set(end.known.map(k => k.text)).size, end.known.length);
  const none = ending(tip({ unlisted: true }), [], null);
  assert.match(none.open[0], /listed at all/);
  const UNKNOWN = { kind: 'unknown' as const, text: 'Whether NSE has it under extra watch' };
  assert.ok(!ending(tip({ unlisted: true }), [], null, [], UNKNOWN).open.includes(UNKNOWN.text), 'NSE’s lists hold only NSE’s shares');
  assert.ok(ending(tip({}), list, null, [], UNKNOWN).open.includes(UNKNOWN.text));
  assert.ok(ending(tip({}), list, null, [], { kind: 'on', text: 'On it' }).known.some(k => k.look && k.text === 'On it'));
  assert.ok(ending(tip({}), list, null, [], { kind: 'none', text: 'On none' }).known.some(k => !k.look && k.text === 'On none'));
});

test('no words that tip, blame or decide', () => {
  const every = [
    ...SOURCES.flatMap(s => signs(tip({ source: s.id }))), ...signs(tip({ claims: CLAIMS.map(c => c.id), asks: ASKS.map(a => a.id) })),
  ].flatMap(s => [s.title, s.text]);
  const runs = trading({ typical: 0, series: 'BZ', moves: { '1m': null, '3m': null, '1y': { pct: 400, market_pct: 0 } } });
  every.push(...facts({ ...runs, claims: ['news'] }).flatMap(f => [f.title, f.text, f.short]), ...PERIODS.map(p => target(10, 100, p.id, ALIKE)!.words));
  for (const t of every) assert.doesNotMatch(t, /\b(recommend|best|top pick|must buy|avoid this|scam|manipulated|pump)/i, t);
  for (const t of every) assert.doesNotMatch(t, /undefined|NaN|null/, t);
});

test('results with a one-off gain in the year say so', () => {
  const fin = { quarters: ['2025-09-30', '2026-09-30'].map((period_end, i) => ({ period_end, net_profit: 5 + i, revenue: 10 })), years: [] } as unknown as Financials;
  const text = 'Its profit over four quarters holds ₹60 crore of gains the company files as exceptional, in the quarter to March 2026.';
  const f = facts(known({ fin, stock: { symbol: 'X', market_cap: 500_000, price: 100, one_off_gain: { text, figures: {} } } })).find(x => x.id === 'results')!;
  assert.deepEqual([f.tone, f.short], ['look', 'A one-off gain may be behind its profit of the past year']);
  assert.ok(f.text.includes(text));
  assert.equal(facts(known({ fin })).find(x => x.id === 'results')!.tone, 'plain');
});

// ── SME shares ──────────────────────────────────────────────────────────────

const NONE = { as_of: '2026-12-24', level: 'none' as const, notices_read: true, lists: [], series: null, delivery_only: false, band: null, trading: null, notice: null };
const small = (t: object = {}, more: object = {}) => ({ symbol: 'TINYFIRM', name: 'Tiny Firm Works Limited', price: 100, lot: 1200, watch: NONE,
  trading: { symbol: 'TINYFIRM', source: 'NSE', as_of: '2026-12-24', last_day: '2026-12-22', first_day: '2025-02-03', series: 'SM', typical: 600_000, recent: 500_000, sessions: 60, days_traded: 60, one_price_days: 0,
    moves: { '1m': { pct: 4, market_pct: 1 }, '3m': null, '1y': { pct: 150, market_pct: 5 } }, fall: null, alike: null, ...t }, ...more });
const smeFact = (s: ReturnType<typeof small>, id: string, claims: Parameters<typeof smeFacts>[1] = []) => smeFacts(s as never, claims).find(f => f.id === id);

test('an SME share: the lot in rupees with its day, and a day’s trading counted in lots', () => {
  assert.match(smeFact(small(), 'lot')!.text, /1,200 shares\. At its closing price of 22 December 2026, ₹100, that is about ₹1\.2 lakh/);
  const s = smeFact(small(), 'selling')!;
  assert.equal(s.tone, 'look');
  assert.match(s.text, /₹6 lakh of it is traded, about 5 lots\. Even one lot is more than a tenth/);
  assert.match(smeFact(small({ typical: 50_000 }), 'selling')!.text, /less than one lot/);
  assert.match(smeFact(small({ typical: 0, days_traded: 9 }), 'selling')!.text, /On most days nobody trades it: it changed hands on 9 of the last 60/);
  assert.equal(smeFact(small({ typical: 4e7 }), 'selling')!.tone, 'plain');
  assert.match(smeFact(small({ typical: 4e7, series: 'ST' }), 'selling')!.text, /series ST.*can’t sell it on the day you buy it/);
  assert.match(smeFact(small(), 'moved')!.short, /already risen 150% in a year/);
  assert.equal(smeFact(small({}, { lot: null }), 'lot'), undefined);
});

test('an SME share: insolvency only by NSE’s list, and what we don’t have is said', () => {
  assert.equal(smeFact(small(), 'case')!.tone, 'plain');
  assert.match(smeFact(small(), 'case')!.text, /That is all we can check/);
  assert.equal(smeFact(small({}, { watch: null }), 'case')!.tone, 'unknown');
  assert.equal(smeFact(small({}, { watch: { ...NONE, level: 'caution', lists: [{ list: 'ibc', stage: 1, since: '2026-01-01', at_least: true }] } }), 'case')!.tone, 'look');
  assert.equal(smeFact(small(), 'unread')!.tone, 'unknown');
  assert.match(smeFact(small(), 'unread', ['news'])!.text, /only a claim/);
  const bare = smeFacts(small({}, { trading: null, price: null, watch: null }) as never, []);
  assert.deepEqual(bare.filter(f => f.tone === 'unknown').map(f => f.id), ['selling', 'moved', 'case', 'unread'], 'without prices nothing is made up');
});

test('no word on an SME share calls it good, bad, cheap or a fraud', () => {
  const words = [SME_WORDS.what, SME_WORDS.next, ...ON_BSE.flatMap(b => [b.look, b.why]), ...[small(), small({ typical: 0 }), small({ typical: 9e7 }), small({}, { watch: null })].flatMap(s => smeFacts(s as never, ['news', 'inside']).flatMap(f => [f.title, f.text, f.short]))].join(' ');
  assert.doesNotMatch(words, /\b(?:strong|weak|good|bad|cheap|best|safe|risky|fraud|scam|manipulat\w+|recommend\w*|score)\b/i);
});

test('a message that names no company gets questions about its sender, and none about a share', () => {
  const call = ending(tip({ asks: ['login'] }), [], null, [], undefined, true), words = [...call.known.map(k => k.text), ...call.open].join(' ');
  assert.doesNotMatch(words, /share|price|sell it/);
  assert.match(words, /Who is really behind it/);
  assert.ok(ending(tip({ claims: ['gain'] }), [], null, [], undefined, true).open.some(o => /^Which company it means/.test(o)));
  assert.ok(wants({ asks: ['app'] }) && !wants({ asks: ['fee', 'join'] }));
});
