// node --test lib/fundTime.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bondsOnly, endNote, endsOn, waitFor } from './fundTime.ts';
import { FUND_QUERIES } from './funds.ts';

const debt = (name: string) => ({ name, group: 'Index Fund', category: 'Index Fund (Debt)' });
const mixed = (name: string) => ({ name, group: 'Index Fund', category: 'Index Fund (Hybrid)' });

test('a fund of bonds that fall due together says when it ends', () => {
  assert.deepEqual(endsOn(debt('Nippon India CRISIL - IBX AAA Financial Services - Dec 2026 Index Fund')), { year: 2026, month: 'December' });
  assert.deepEqual(endsOn(mixed('Aditya Birla Sun Life Crisil IBX 60:40 SDL+AAA PSU-APR 2027 Index Fund')), { year: 2027, month: 'April' });
  assert.deepEqual(endsOn({ name: 'BHARAT Bond ETF FOF - April 2032', group: 'Fund of Funds', category: 'FoF Domestic' }), { year: 2032, month: 'April' });
  assert.deepEqual(endsOn({ name: 'Zerodha CASE Life Cycle Fund 2041', group: 'Life Cycle', category: 'Life Cycle (15 years)' }), { year: 2041, month: null });
  assert.equal(endsOn(debt('SBI CRISIL-IBX Financial Services 3-6 Months Debt Index Fund')), null);
  assert.equal(endsOn({ name: 'ICICI Prudential Retirement Fund 2040', group: 'Equity', category: 'Flexi Cap' }), null);
  const said = (today: string) => endNote(debt('HDFC Nifty G-Sec Dec 2026 Index Fund'), today)!;
  assert.match(said('2026-12-31'), /fall due around December 2026\. Then it closes/);
  assert.match(said('2027-01-02'), /may have closed already/);
});

test('an index fund called hybrid holds shares only when its name has a share index in it', () => {
  assert.ok(bondsOnly(mixed('DSP Nifty SDL Plus G-Sec Jun 2028 30:70 Index Fund')));
  assert.ok(bondsOnly(mixed('Edelweiss CRISIL IBX 50:50 Gilt Plus SDL Short Duration Index Fund')));
  for (const n of ['HDFC Nifty LargeMidcap250 Plus 8-13 yr G-sec 70:30 Index Fund', 'Mirae Asset Nifty200 Momentum 30 Plus 8-13yr G-Sec 75:25 Index Fund', 'Motilal Oswal Nifty Midcap150 Plus 8-13 yr G-Sec 70:30 Index Fund']) {
    assert.ok(!bondsOnly(mixed(n)), n);
    assert.equal(waitFor(mixed(n)).years, 5, n);
  }
});

test('the wait on a fund’s page is never shorter than the goal planner’s for that kind', () => {
  const group: Record<string, string> = { 'Flexi Cap': 'Equity', 'Mid Cap': 'Equity', 'Small Cap': 'Equity', 'Aggressive Hybrid': 'Hybrid', 'Balanced Advantage': 'Hybrid', 'Index Fund (Equity)': 'Index Fund', 'FoF Domestic': 'Fund of Funds' };
  for (const [kind, q] of Object.entries(FUND_QUERIES)) {
    const w = waitFor({ name: kind, group: group[q.category] ?? 'Debt', category: q.category, tracks: q.tracks });
    if (q.style === 'debt') assert.ok((w.years ?? 0) <= 1, kind);
    else assert.equal(w.years, 5, kind);
  }
});

test('bond funds that swing or can lose a borrower ask for longer than a liquid one', () => {
  const years = (category: string) => waitFor({ name: 'X', group: 'Debt', category }).years;
  assert.deepEqual(['Liquid', 'Overnight', 'Corporate Bond', 'Gilt', 'Long Term', 'Credit Risk'].map(years), [null, null, 1, 3, 3, 3]);
});

test('a fund of funds or a retirement plan that names its shares waits as long as shares do', () => {
  const years = (name: string, category: string) => waitFor({ name, group: 'Fund of Funds', category }).years;
  assert.equal(years('Mirae Asset S&P 500 Top 50 ETF Fund of Fund', 'FoF Domestic'), 5);
  assert.equal(years('HDFC Retirement Fund - Equity Plan', 'Retirement'), 5);
  assert.equal(years('HDFC Retirement Fund - Hybrid-Debt Plan', 'Retirement'), null);
  assert.equal(years('Kotak Income Plus Arbitrage Omni FOF', 'FoF Domestic'), null);
});
