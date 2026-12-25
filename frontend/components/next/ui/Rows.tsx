import { Link } from './Link';
import type { ReactNode } from 'react';
import type { StockOut } from '@/lib/api';
import { fmtPct } from '@/lib/api';
import { fundHref } from '@/lib/addresses';
import { companyHref } from '@/lib/company';
import type { FundSummary } from '@/lib/mf';
import { Change, Price } from './Price';
import { Sparkline } from './Sparkline';

export function List({ children }: { children: ReactNode }) {
  return <ul className="nx-list">{children}</ul>;
}

/** One company in a list: name, symbol and sector on the left; price and the day's move on the right. */
export function StockRow({ stock: s, spark, sub, note, end }: { stock: Pick<StockOut, 'symbol' | 'name' | 'price' | 'change_pct' | 'sector_label'>; spark?: number[]; sub?: ReactNode; /** A line under the row, such as its latest news. */ note?: ReactNode; /** A button beside the row. */ end?: ReactNode }) {
  return (
    <li className={note || end ? 'nx-item-wrap' : undefined}>
      <Link href={companyHref(s.symbol)} className="nx-item" data-side={spark ? 'spark' : undefined}>
        <div style={{ minWidth: 0 }}>
          <div className="nx-item-name nx-clip">{s.name ?? s.symbol}</div>
          <div className="nx-item-sub nx-clip">{sub ?? [s.symbol, s.sector_label].filter(Boolean).join(', ')}</div>
        </div>
        {spark ? <Sparkline values={spark} /> : null}
        <div className="nx-item-end"><div><Price value={s.price} /></div><div><Change pct={s.change_pct} /></div></div>
      </Link>
      {end}
      {note ? <p className="nx-item-note">{note}</p> : null}
    </li>
  );
}

/** One mutual fund in a list, with its yearly return over the period shown in the list's heading. */
export function FundRow({ fund: f, years = 3 }: { fund: Pick<FundSummary, 'code' | 'name' | 'category' | 'return_1y' | 'return_3y' | 'return_5y'>; years?: 1 | 3 | 5 }) {
  const r = { 1: f.return_1y, 3: f.return_3y, 5: f.return_5y }[years];
  return (
    <li>
      <Link href={fundHref(f)} className="nx-item">
        <div style={{ minWidth: 0 }}><div className="nx-item-name nx-clip">{f.name}</div><div className="nx-item-sub nx-clip">{f.category}</div></div>
        <div className="nx-item-end"><div className="nx-num">{fmtPct(r, 1, true)}</div><div className="nx-item-sub">{years === 1 ? 'past year' : `a year, ${years} years`}</div></div>
      </Link>
    </li>
  );
}
