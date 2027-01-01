import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inARow, marginShown, newestFullYear, oneQuarter } from './results.ts';

const q = (period_end: string, net_profit: number | null) => ({ period_end, net_profit, revenue: 1000, eps: null, margin_pct: null });
const y = (fiscal_year: number, net_profit: number | null) => ({ fiscal_year, net_profit, revenue: 4000, margin_pct: null });
const year = (...p: number[]) => ['2025-06-30', '2025-09-30', '2025-12-31', '2026-03-31'].map((d, i) => q(d, p[i]));

test('the newest full year is the one the last quarter filed closes, or the one before it', () => {
  assert.equal(newestFullYear([q('2026-03-31', 1), q('2026-09-30', 1)]), 2026);
  assert.equal(newestFullYear([q('2026-03-31', 1)]), 2026);
  assert.equal(newestFullYear([q('2025-12-31', 1)]), 2025);
  assert.equal(newestFullYear([]), null);
  assert.equal(inARow([y(2024, 1), y(2025, 1)]), true);
  assert.equal(inARow([y(2018, 1), y(2025, 1)]), false);
});

test('a year made by one quarter is told from a year like any other', () => {
  const of = (total: number, ...p: number[]) => oneQuarter({ years: [y(2026, total)], quarters: year(...p) }, 2026);
  assert.deepEqual(of(82391, 3924, 76170, 1200, 1097), { period_end: '2025-09-30', amount: 76170, carried: false }); // a business given to shareholders
  assert.equal(of(34552, -6600, -5524, -5286, 51970)?.carried, true);
  assert.equal(of(400, 90, 110, 95, 105), null);
  assert.equal(of(-400, -90, -110, -95, -105), null);
  assert.equal(oneQuarter({ years: [y(2026, 100)], quarters: year(1, 90, 5, 4).slice(1) }, 2026), null); // a quarter is missing
});

test('a company that earns its year in the same months every time isn’t doubted', () => {
  const quarters = [q('2025-03-31', 95), ...year(-20, -25, -10, 105)];
  assert.equal(oneQuarter({ years: [y(2026, 50)], quarters }, 2026), null);
});

test('a loss larger than the sales is said, not printed as a number nobody can use', () => {
  const show = (v: number) => `${v}%`;
  assert.equal(marginShown(-255107.7, show), 'Lost more than it sold');
  assert.equal(marginShown(-40, show), '-40%');
  assert.equal(marginShown(12, show), '12%');
});
