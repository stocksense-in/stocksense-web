import assert from 'node:assert/strict';
import { test } from 'node:test';
import { partedInChart } from './parted.ts';
import { actionLabel, actionsNote } from './shareActions.ts';

const a = (kind: string, subject: string) => ({ ex_date: '2025-06-16', kind, subject });

test('what changed the shares is named in words, whatever the exchange typed', () => {
  assert.equal(actionLabel(a('bonus_split', 'Bonus 1:1/Face Value Split (Sub-Division) - From Rs 10/- Per Share To Rs 2/- Per Share')), 'Bonus 1:1 and split');
  assert.equal(actionLabel(a('bonus', 'Bonus 1: 2')), 'Bonus 1:2');
  assert.equal(actionLabel(a('split', 'Face Value Split Rs 10 To Rs 5')), 'Split');
  assert.equal(actionLabel(a('rights', 'Rights 2:9 @ Premium Rs 7/-')), 'Rights issue 2:9');
  assert.equal(actionLabel(a('restructuring', 'Scheme Of Demerger')), 'Part of it split off');
  assert.equal(actionLabel(a('restructuring', 'Scheme Of Arrangement')), 'Reorganised');
  assert.equal(actionLabel(a('consolidation', 'Consolidation Of Equity Shares')), 'Shares merged into fewer');
});

test('only a split or a bonus is said to leave the company worth what it was', () => {
  assert.match(actionsNote([a('split', '')]), /worth what it was/);
  const demerger = actionsNote([a('restructuring', 'Demerger')]);
  assert.doesNotMatch(demerger, /worth what it was/);
  assert.match(demerger, /value leaves this share/);
  assert.match(actionsNote([a('rights', 'Rights 1:1')]), /smaller part/);
  assert.equal(actionsNote([a('restructuring', 'Scheme Of Arrangement')]), '');
});

test('a fall on the day a part of the company left isn’t a loss', () => {
  const at = (day: string, close: number) => ({ t: Date.parse(`${day}T10:00:00+05:30`) / 1000, close });
  const points = [at('2026-01-02', 600), at('2026-04-29', 770), at('2026-04-30', 270), at('2026-12-31', 229)];
  assert.equal(partedInChart(points, '2026-04-30'), true);
  assert.equal(partedInChart(points, null), false);
  assert.equal(partedInChart([at('2026-04-18', 720), at('2026-04-25', 271), at('2026-05-02', 296)], '2026-04-30'), true); // by the week
  assert.equal(partedInChart(points.slice(2), '2026-04-30'), false); // the chart starts after it
  assert.equal(partedInChart([at('2026-04-29', 280), at('2026-04-30', 270)], '2026-04-30'), false); // adjusted, or a small part
});
