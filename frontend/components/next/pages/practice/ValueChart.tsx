'use client';
// The portfolio's value by day beside the same money in NIFTY 50. There is nothing to draw in the first days, so it loads after the page.
import { fmtRupees } from '@/lib/api';
import type { DayValue } from '@/lib/paper';
import { Disclosure } from '../../ui/Disclosure';
import { LineChart } from '../../ui/LineChart';
import { Table } from '../../ui/Table';
import { day, pct } from './money';

const rupees = (v: number) => fmtRupees(v, 0);

export function ValueChart({ days, funds }: { days: DayValue[]; funds: boolean }) {
  const first = days[0], last = days[days.length - 1];
  const nifty = days.some(d => d.nifty !== null);
  const summary = `Your practice portfolio went from ${rupees(first.value)} on ${day(first.t)} to ${rupees(last.value)} on ${day(last.t)}, ${pct((last.value / first.value - 1) * 100)}.`
    + (nifty && last.nifty !== null && first.nifty ? ` The same money in NIFTY 50 would be ${rupees(last.nifty)}, ${pct((last.nifty / first.nifty - 1) * 100)}.` : '');
  return (
    <div className="pt-chart">
      <LineChart height={220} x={days.map(d => d.t)} formatX={v => day(v as number)} format={rupees} summary={summary}
        series={[{ label: 'You', values: days.map(d => d.value) }, ...(nifty ? [{ label: 'Same money in NIFTY 50', values: days.map(d => d.nifty) }] : [])]} />
      {funds ? <p className="nx-note">Funds move here once a week and at their latest value, as those are the values we keep.</p> : null}
      <Disclosure summary="Show as table">
        <Table caption="Value at each day’s close" phone="scroll" rows={[...days].reverse()} rowKey={d => String(d.t)} tall={days.length > 12}
          columns={[
            { key: 'day', label: 'Day', cell: d => d === first ? `${day(d.t)}, first trade` : day(d.t) },
            { key: 'you', label: 'You', num: true, cell: d => rupees(d.value) },
            { key: 'nifty', label: 'NIFTY 50', num: true, cell: d => d.nifty === null ? 'Not known' : rupees(d.nifty) },
          ]} />
      </Disclosure>
    </div>
  );
}
