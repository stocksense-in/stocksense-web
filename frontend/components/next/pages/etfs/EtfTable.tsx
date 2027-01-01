'use client';
import { rupees } from '@/lib/inr';
import { EASE, easeOf, type Etf, followed, signed } from '@/lib/etf';
import { etfHref } from '@/lib/links';
import { Link } from '../../ui/Link';
import { type Column, Table } from '../../ui/Table';
import { InfoTip } from '../../ui/Tooltip';
import { Gap } from './shared';

/** ETFs beside each other. Returns are of what they hold, and there is no order by return: a list like that reads as advice. */
export function EtfTable({ rows, caption, current, plain }: { rows: Etf[]; caption: string; current?: string; /** They all follow the same thing, so it isn't repeated. */ plain?: boolean }) {
  const columns: Column<Etf>[] = [
    { key: 'name', label: 'ETF', cell: e => <span className="ef-name">{e.symbol === current ? <strong>{e.name}</strong> : <Link href={etfHref(e.symbol)}>{e.name}</Link>}<small>{e.symbol}{e.symbol === current ? ', this page' : plain ? '' : `, follows ${followed(e)}`}</small></span> },
    { key: 'gap', label: 'Price against value', num: true, tip: <InfoTip term="Price against value">How far its closing price was above or below the worth of what one unit holds (NAV), on the newest day we have both for. Above means a buyer paid extra.</InfoTip>, cell: e => <Gap pct={e.gap?.pct} /> },
    { key: 'traded', label: 'Traded a day', num: true, tip: <InfoTip term="Traded a day">In rupees, on the middle one of the last {rows[0]?.sessions ?? 60} trading days. The more is traded, the easier it is to sell near the price you see.</InfoTip>, cell: e => <span>{rupees(e.traded)}{easeOf(e.traded, e.quiet) === 'easy' ? null : <small>{EASE[easeOf(e.traded, e.quiet)]}</small>}</span> },
    { key: 'y1', label: 'What it holds, one year', num: true, cell: e => (e.return_1y == null ? <span className="ef-none">{e.pays_out ? 'Pays out' : e.gap ? 'Too new' : 'Not known'}</span> : signed(e.return_1y)) },
    { key: 'fall', label: 'Worst fall', num: true, tip: <InfoTip term="Worst fall">From a high point to the next low, in the years we have: back to December 2016 at most. A newer ETF has been through less, so its figure looks calmer.</InfoTip>, cell: e => (e.fall == null ? <span className="ef-none">{e.return_1y == null ? 'Not known' : 'None'}</span> : signed(e.fall, 0)) },
  ];
  return <Table caption={caption} columns={columns} rows={rows} rowKey={e => e.symbol} current={current ? e => e.symbol === current : undefined} flush />;
}
