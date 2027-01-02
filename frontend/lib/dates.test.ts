// node --test lib/dates.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayMonth, fmtDate, monthYear } from './dates.ts';
import { inIndia } from './market.ts';

test('dates read exactly as the browser would write them', () => {
  for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2027, 0, 1); t += 86_400_000) {
    const d = new Date(t), iso = d.toISOString().slice(0, 10), zone = { timeZone: 'UTC' } as const;
    assert.equal(fmtDate(iso), d.toLocaleDateString('en-IN', { ...zone, day: 'numeric', month: 'short', year: 'numeric' }));
    assert.equal(dayMonth(d), d.toLocaleDateString('en-IN', { ...zone, day: 'numeric', month: 'short' }));
    assert.equal(monthYear(d), d.toLocaleString('en-IN', { ...zone, month: 'short', year: 'numeric' }));
  }
});

test('and times in India, around midnight too', () => {
  for (let t = Date.UTC(2026, 11, 30); t < Date.UTC(2027, 0, 2); t += 7 * 60_000) {
    const d = new Date(t), zone = { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' } as const;
    assert.equal(inIndia(d, false), d.toLocaleString('en-IN', zone));
    assert.equal(inIndia(d, true), d.toLocaleString('en-IN', { ...zone, hour: '2-digit', minute: '2-digit', hour12: false }));
  }
});

test('what isn’t a date is left as it is', () => {
  assert.equal(fmtDate(null), '—');
  assert.equal(fmtDate('soon'), 'soon');
});
