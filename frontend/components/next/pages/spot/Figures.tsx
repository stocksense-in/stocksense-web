'use client';
import { cell, monthYear, ROWS, type Round, type Sign } from '@/lib/spot';
import { Disclosure } from '../../ui/Disclosure';
import { Icon } from '../../ui/Icon';
import { Table } from '../../ui/Table';

/** Three years side by side. While reading, each line that can worry someone is a button; afterwards the signs are marked. */
export function Figures({ round, picks, onMark }: { round: Round; picks: Sign[]; onMark?: (s: Sign) => void }) {
  return (
    <table className="st-table">
      <caption className="nx-sr">Three years of filed figures, in crore rupees{onMark ? '. Press a line to mark that it worries you.' : ''}</caption>
      <thead><tr><th scope="col">₹ crore, year to</th>{round.years.map(y => <th key={y.to} scope="col">{monthYear(y.to)}</th>)}</tr></thead>
      <tbody>
        {ROWS.map(r => {
          const on = !!r.sign && picks.includes(r.sign), sign = !onMark && !!r.sign && round.signs.includes(r.sign);
          const words = <span><b>{r.label}</b><small>{r.note}</small></span>;
          return (
            <tr key={r.id} data-on={on || undefined} data-sign={sign || undefined} data-plain={!r.sign || undefined}>
              <th scope="row">
                {r.sign && onMark
                  ? <button type="button" aria-pressed={on} onClick={() => onMark(r.sign!)}><i aria-hidden="true">{on ? <Icon name="check" size={14} /> : null}</i>{words}</button>
                  : <span className="st-line">{words}{sign ? <em>A sign</em> : null}</span>}
              </th>
              {round.years.map(y => <td key={y.to}>{r.value(y)}</td>)}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** What the table is worked out from, for whoever wants to check it. */
export function Behind({ round }: { round: Round }) {
  const gap = round.years.some(y => y.one_off === null), noPledge = round.years.some(y => y.pledged === null);
  return (
    <div>
      <Disclosure summary="The last eight quarters">
        <Table caption="Sales and net profit of the last eight quarters, in crore rupees" phone="scroll" rows={round.quarters} rowKey={q => q.to} columns={[
          { key: 'to', label: 'Three months to', cell: q => monthYear(q.to) },
          { key: 'sales', label: 'Sales', num: true, cell: q => cell(q.sales) },
          { key: 'net', label: 'Net profit', num: true, cell: q => cell(q.net) },
        ]} />
      </Disclosure>
      <Disclosure summary="What each line is, and how it’s worked out">
        <dl className="st-quiet st-what">{ROWS.map(r => <div key={r.id}><dt>{r.label}</dt><dd>{r.note}</dd></div>)}</dl>
        <Table caption="Filed lines behind the table, in crore rupees" phone="scroll" rows={round.years} rowKey={y => y.to} columns={[
          { key: 'to', label: 'Year to', cell: y => monthYear(y.to) },
          { key: 'dep', label: 'Wear and tear', num: true, cell: y => cell(y.depreciation) },
          { key: 'other', label: 'Other income', num: true, cell: y => cell(y.other) },
          { key: 'one', label: 'One-offs', num: true, cell: y => cell(y.one_off) },
        ]} />
        <p>Earned before interest and tax is profit before tax, without one-offs, plus interest. Cash left is the same profit plus wear and tear (depreciation), which is a cost on paper but paid to nobody.</p>
        <p>The figures are {round.basis === 'group' ? 'for the whole group' : 'for the company alone, without any subsidiaries'}, added up from quarterly results. What it owes in total isn’t in a quarterly result, only the interest on it. The balance sheet and the cash-flow statement are in the annual report.</p>
        {gap || noPledge ? <p>A dash means the filing didn’t give it.</p> : null}
      </Disclosure>
    </div>
  );
}
