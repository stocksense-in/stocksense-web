'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { nextSort, sortRows, type Dir, type SortValue } from '@/lib/table';
import { Icon } from './Icon';

export interface Column<T> {
  key: string;
  label: string;
  cell: (row: T) => ReactNode;
  /** Right-aligned with tabular figures. */
  num?: boolean;
  /** Makes the column sortable by this value. */
  sort?: (row: T) => SortValue;
  /** An <InfoTip> beside the header. */
  tip?: ReactNode;
}

/**
 * Rows of comparable figures. The first column names the row and should hold its link.
 * Under 768px each row becomes a card (`phone="scroll"` keeps the table and scrolls it).
 * Inside a padded Card, `flush` lets the rows run to the card's edges.
 */
export function Table<T>({ caption, columns, rows, rowKey, current, initialSort, phone = 'cards', flush, tall }: {
  caption: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; current?: (row: T) => boolean;
  initialSort?: { key: string; dir: Dir }; phone?: 'cards' | 'scroll'; flush?: boolean; tall?: boolean;
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const by = columns.find(c => c.key === sort?.key)?.sort;
  const shown = useMemo(() => (sort && by ? sortRows(rows, by, sort.dir) : rows), [rows, sort, by]);
  return (
    <div className={`${tall ? 'nx-table-tall' : 'nx-table-scroll'}${flush ? ' nx-table-flush' : ''}`} tabIndex={tall ? 0 : undefined} role={tall ? 'region' : undefined} aria-label={tall ? caption : undefined}>
      <table className={`nx-table${phone === 'cards' ? ' nx-table-cards' : ''}`}>
        <caption className="nx-sr">{caption}</caption>
        <thead>
          <tr>
            {columns.map(c => (
              <th key={c.key} scope="col" className={c.num ? 'nx-td-num' : undefined} aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                {c.sort
                  ? <button type="button" className="nx-sort" onClick={() => setSort(s => nextSort(s, c.key, !!c.num))}>{c.label}<Icon name="arrow-down" size={14} /></button>
                  : c.label}
                {c.tip}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map(r => (
            <tr key={rowKey(r)} data-link data-current={current?.(r) || undefined}>
              {columns.map(c => <td key={c.key} data-label={c.label} className={c.num ? 'nx-td-num' : undefined}>{c.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
