import type { HolderQuarter, Holders } from '@/lib/api';
import { fmtPct, fmtQuarter } from '@/lib/api';
import { BarList } from '../../ui/BarList';
import { Card, SectionHeader } from '../../ui/Card';
import { LineChart } from '../../ui/LineChart';
import { EmptyState } from '../../ui/State';
import { Facts } from '../../ui/Stat';

type Stake = 'promoter_pct' | 'fii_pct' | 'mutual_funds_pct' | 'insurance_pct' | 'small_retail_pct' | 'government_pct';
const SPLIT: [Stake, string, string][] = [
  ['promoter_pct', 'Promoters', 'The founders or parent company, and their group'], ['fii_pct', 'Foreign institutions', 'Overseas funds'],
  ['mutual_funds_pct', 'Mutual funds', 'Indian funds, including SIP money'], ['insurance_pct', 'Insurers', 'LIC and other insurance companies'],
  ['small_retail_pct', 'Small investors', 'People holding up to ₹2 lakh of shares'], ['government_pct', 'Government', 'Central or state'],
];
const pct = (v: number) => fmtPct(v);
const quarter = (v: string | number) => fmtQuarter(String(v));
const known = (h: Holders, k: keyof HolderQuarter) => h.quarters.filter(q => q[k] !== null && q[k] !== undefined);
const span = (qs: HolderQuarter[], k: keyof HolderQuarter) => `from ${fmtPct(qs[0][k] as number)} in ${fmtQuarter(qs[0].quarter_end)} to ${fmtPct(qs[qs.length - 1][k] as number)} in ${fmtQuarter(qs[qs.length - 1].quarter_end)}`;

export function HoldersPanel({ h }: { h: Holders }) {
  const latest = [...h.quarters].reverse().find(q => q.fii_pct !== null || q.dii_pct !== null) ?? h.quarters[h.quarters.length - 1];
  if (!latest) return <Card><EmptyState icon="pie" title="No shareholding filed yet" /></Card>;
  const promoters = known(h, 'promoter_pct'), funds = known(h, 'fii_pct'), tied = known(h, 'promoter_encumbered_pct');
  const lastTied = tied[tied.length - 1];
  const everTied = tied.length > 1 && tied.some(q => (q.promoter_encumbered_pct ?? 0) > 0);
  return (
    <div className="nx-cols">
      <Card>
        <SectionHeader title="Who owns the company" sub={`At the end of ${fmtQuarter(latest.quarter_end)}.`} />
        <BarList max={100} items={SPLIT.filter(([k]) => latest[k] !== null && latest[k] !== undefined).map(([k, label, note]) => ({ label, note, value: latest[k] as number, shown: fmtPct(latest[k]) }))} />
        {latest.dii_pct !== null && latest.dii_pct !== undefined ? <p className="nx-note">All domestic institutions together, with banks and pension funds: {fmtPct(latest.dii_pct)}.</p> : null}
        <p className="nx-note">Promoters with their own money at stake have a reason to look after it. Large fund holdings mean professionals have studied the company. Neither guarantees anything.</p>
      </Card>
      <div className="nx-stack sp">
        {promoters.length > 1 ? (
          <Card>
            <SectionHeader title="Promoters’ stake over time" sub={h.trend_note ?? undefined} />
            <LineChart height={170} axisLabels={3} x={promoters.map(q => q.quarter_end)} series={[{ label: 'Promoters', values: promoters.map(q => q.promoter_pct) }]} format={pct} formatX={quarter} summary={`Promoters’ stake, ${span(promoters, 'promoter_pct')}`} />
            <p className="nx-note">A steady or rising stake is usually read as confidence. If it falls, find out why: a sale, or new shares issued.</p>
          </Card>
        ) : null}
        {funds.length > 3 ? (
          <Card>
            <SectionHeader title="Institutions over time" sub={h.institutions_note ?? undefined} />
            <LineChart height={190} axisLabels={3} x={funds.map(q => q.quarter_end)} format={pct} formatX={quarter} summary={`Institutions’ stakes. Foreign ${span(funds, 'fii_pct')}`}
              series={[{ label: 'Foreign', values: funds.map(q => q.fii_pct) }, { label: 'Mutual funds', values: funds.map(q => q.mutual_funds_pct) }, { label: 'All domestic', values: funds.map(q => q.dii_pct) }]} />
          </Card>
        ) : null}
        {h.pledge || lastTied ? (
          <Card tone={h.pledge_warning ? 'alert' : 'default'}>
            <SectionHeader title="Pledged shares" sub={`At ${fmtQuarter(h.pledge?.as_of ?? lastTied.quarter_end)}.`} />
            <Facts items={h.pledge
              ? [{ label: 'Of the promoters’ shares', value: fmtPct(h.pledge.pledged_pct_of_promoter) }, { label: 'Of the whole company', value: fmtPct(h.pledge.pledged_pct_of_total, 2) }]
              : [{ label: 'Of the promoters’ shares, pledged or tied up', value: fmtPct(lastTied.promoter_encumbered_pct) }]} />
            {everTied ? <LineChart height={150} axisLabels={3} x={tied.map(q => q.quarter_end)} series={[{ label: 'Tied up', values: tied.map(q => q.promoter_encumbered_pct) }]} format={pct} formatX={quarter} summary={`Share of the promoters’ stake pledged or tied up, ${span(tied, 'promoter_encumbered_pct')}`} /> : null}
            {h.pledge_note ? <p>{h.pledge_note}</p> : null}
            <p className={h.pledge_warning ? undefined : 'nx-note'}>{h.pledge_warning ?? 'Promoters who pledge shares have borrowed against them. If the price falls far, lenders can sell, which pushes it lower still.'}</p>
          </Card>
        ) : null}
        <p className="nx-note">{h.source}.</p>
      </div>
    </div>
  );
}
