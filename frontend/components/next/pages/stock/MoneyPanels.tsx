'use client';
import { useState } from 'react';
import type { Dividends, FinancialQuarter, Financials, FinancialYear, StockOut } from '@/lib/api';
import { withoutLine } from '@/lib/oneOff';
import { marginShown } from '@/lib/results';
import { actionLabel, actionsNote } from '@/lib/shareActions';
import { fmtCrore, fmtFY, fmtNum, fmtPct, fmtQuarter, fmtRupees } from '@/lib/api';
import { quarterEnd, quarterNo, withGaps } from '@/lib/chartNotes';
import { BarChart } from '../../ui/BarChart';
import { Card, SectionHeader } from '../../ui/Card';
import { Meter } from '../../ui/Meter';
import { Change } from '../../ui/Price';
import { EmptyState } from '../../ui/State';
import { Facts, Stat, StatGrid } from '../../ui/Stat';
import { Table } from '../../ui/Table';
import { Segmented } from '../../ui/Tabs';
import { InfoTip } from '../../ui/Tooltip';

// fmtCrore, shared with the classic look, puts a minus after the rupee sign.
const crore = (v: number) => (v < 0 ? `−${fmtCrore(-v)}` : fmtCrore(v));
const axis = (v: number) => `${v < 0 ? '−' : ''}₹${Math.abs(v) >= 100_000 ? `${fmtNum(Math.abs(v) / 100_000, 1)} L` : fmtNum(Math.abs(v), 0)} Cr`;
const pct = (v: number) => fmtPct(v);

/** The lines under a bar's figures: its margin, and an exceptional cost or gain the profit holds. */
const inside = (r: FinancialQuarter | FinancialYear | null) => [
  ...(typeof r?.margin_pct === 'number' ? [r.margin_pct < -100 ? marginShown(r.margin_pct, pct) : `Margin ${fmtPct(r.margin_pct)}`] : []),
  ...(r?.exceptional ? [`${crore(Math.abs(r.exceptional))} exceptional ${r.exceptional < 0 ? 'cost' : 'gain'}`] : []),
];

export function FinancialsPanel({ fin, name, stock }: { fin: Financials; name: string; stock: Pick<StockOut, 'one_off_gain' | 'used_up' | 'margin'> }) {
  const [view, setView] = useState<'quarters' | 'years'>('quarters');
  const rows = view === 'quarters' ? withGaps(fin.quarters, q => quarterNo(q.period_end)).map(({ key, row }) => ({ label: fmtQuarter(quarterEnd(key)), row }))
    : withGaps(fin.years, y => y.fiscal_year).map(({ key, row }) => ({ label: fmtFY(key), row }));
  const notes = fin.notes?.[view] ?? [];
  // Only when it ends with the margin shown everywhere else: with excise duty or a gain in it, "higher than in 0% of quarters" stood beside "strong"
  const past = fin.margin_history, m = past && past.now !== null && stock.margin !== null && past.low >= -100 && Math.abs(past.now - stock.margin) <= 1 ? past : null;
  const x = fin.metrics;
  const usual = (id: 'roe' | 'margin', note: string) => { const without = withoutLine(stock, id); return without ? `${note}. ${without}` : note; };
  return (
    <div className="nx-stack sp">
      <Card>
        <SectionHeader title="Revenue and profit" sub={`${fin.unit}, ${fin.basis}. The part inside each bar is the profit left after every cost.`}
          action={<Segmented label="Show" value={view} onChange={setView} options={[{ id: 'quarters', label: 'Quarters' }, { id: 'years', label: 'Years' }]} />} />
        <div className="nx-stack sp">
          <BarChart key={view} name="Revenue" partName="Net profit" bars={rows.map(r => ({ label: r.label, value: r.row?.revenue ?? null, part: r.row?.net_profit ?? null }))} format={crore} formatAxis={axis}
            detail={i => inside(rows[i].row)} summary={`${name}: revenue and net profit by ${view === 'quarters' ? 'quarter' : 'year'}`} />
          {notes.length ? <ul className="sp-notes" aria-label="About these bars">{notes.map(n => <li key={n}>{n}</li>)}</ul> : null}
          <StatGrid>
            <Stat label="Net margin" value={x.net_margin === null ? '—' : marginShown(x.net_margin, pct)} note={usual('margin', 'Profit kept from ₹100 of sales')} />
            <Stat label="Revenue growth" value={x.revenue_cagr_3yr === null ? '—' : `${fmtNum(x.revenue_cagr_3yr)}% a year`} note="Over three fiscal years" />
            <Stat label="Return on equity" value={fmtPct(x.roe)} note={x.roe === null && stock.used_up ? 'Losses have used up the owners’ money' : usual('roe', 'Profit on shareholders’ money')} />
            <Stat label="Debt to equity" value={x.debt_equity === null ? '—' : `${fmtNum(x.debt_equity, 2)}×`} note={x.debt_equity === null && stock.used_up ? 'Losses have used up the owners’ money' : 'Borrowed against owned'} />
          </StatGrid>
          <p className="nx-note">From the company’s own filings ({fin.source}), figures to {fmtQuarter(x.as_of)}. Revenue means {fin.revenue_means}. The four figures above are the ones in the score; its tab says where each comes from.</p>
        </div>
      </Card>
      {m ? (
        <Card>
          <SectionHeader title="Margin against its own past" sub={`${fmtPct(m.now)} over the last twelve months, higher than in ${m.percentile}% of quarters since ${fmtQuarter(m.since)}.`} />
          {m.high > m.low ? <Meter label="Net margin" value={m.now} min={m.low} max={m.high} mid={m.median} format={pct} ends={[`Lowest ${fmtPct(m.low)}`, `Highest ${fmtPct(m.high)}`]} /> : null}
          <p className="nx-note">The small tick is the median, {fmtPct(m.median)}. Near its low, costs may be rising or prices under pressure; near its high, business is as profitable as it has been.{m.includes_excise ? ' Earlier years count excise duty as revenue, which makes those margins look lower.' : ''}</p>
        </Card>
      ) : null}
      {fin.reactions.length ? (
        <Card>
          <SectionHeader title="How the share reacted to results" sub={fin.reaction_note ?? undefined} />
          <Table flush caption="Price moves after results" rows={fin.reactions.slice(-6).reverse()} rowKey={r => r.period_end} columns={[
            { key: 'q', label: 'Quarter', cell: r => <strong>{fmtQuarter(r.period_end)}</strong> },
            { key: 'rev', label: 'Revenue, on last year', num: true, cell: r => <Change pct={r.revenue_yoy_pct} digits={1} /> },
            { key: 'profit', label: 'Profit, on last year', num: true, cell: r => <Change pct={r.profit_yoy_pct} digits={1} /> },
            { key: 'd1', label: 'Next day', num: true, tip: <InfoTip term="Against NIFTY 50">The share’s move minus the market’s, so a good day for everything doesn’t count as good news.</InfoTip>, cell: r => <Change pct={r.excess_1d_pct} digits={1} /> },
            { key: 'd5', label: 'Five days', num: true, cell: r => <Change pct={r.excess_5d_pct} digits={1} /> },
          ]} />
        </Card>
      ) : null}
    </div>
  );
}

const date = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export function DividendsPanel({ d, name }: { d: Dividends; name: string }) {
  return (
    <div className="sp-side">
      <Card>
        <SectionHeader title="Dividend per share" sub="Cash paid out for each share, counted in today’s shares: after a split or a bonus one old share is several, so the older amounts are smaller here than what was announced." />
        {d.years.length ? <BarChart values height={220} name="Dividend" bars={d.years.map(y => ({ label: fmtFY(y.fiscal_year), value: y.per_share }))} format={v => fmtRupees(v)} summary={`${name}: dividend per share by year`} />
          : <EmptyState icon="rupee" title="None in the past five years">Many growing companies keep their profits to expand instead.</EmptyState>}
        {d.note ? <p>{d.note}</p> : null}
        <p className="nx-note">A long, steady record usually means dependable cash. A very high yield can also mean the price has fallen, so check why.</p>
      </Card>
      <Card>
        <SectionHeader title="The record" />
        <Facts items={[
          { label: 'Past 12 months', value: `${fmtRupees(d.ttm_per_share)} a share` },
          { label: 'Years paid in a row', value: d.streak_since_data_start ? `${d.paid_years_in_a_row} or more` : d.paid_years_in_a_row },
          ...(d.last_dividend ? [{ label: `Last, on ${date(d.last_dividend.ex_date)}`, value: fmtRupees(d.last_dividend.per_share) }] : []),
        ]} />
        {d.capital_actions.length ? (
          <>
            <h3 className="sp-sub">What changed the shares</h3>
            <Facts items={d.capital_actions.slice(-5).reverse().map(a => ({ label: actionLabel(a), value: date(a.ex_date) }))} />
            {actionsNote(d.capital_actions.slice(-5)) ? <p className="nx-note">{actionsNote(d.capital_actions.slice(-5))}</p> : null}
          </>
        ) : null}
        <p className="nx-note">{d.source}{d.data_from_fiscal_year ? `, from ${fmtFY(d.data_from_fiscal_year)}` : ''}.</p>
      </Card>
    </div>
  );
}
