'use client';
import { useId, useState, type ReactNode } from 'react';
import { fmtCrore, fmtNum, fmtPct } from '@/lib/api';
import { notKnown, type Check, type Status } from '@/lib/checklist';
import { doubtful, judge, type FigureId } from '@/lib/compare';
import { METRIC_CONTENT } from '@/lib/metricContent';
import type { MetricKey } from '@/lib/types';
import { withoutLine, type OfProfit } from '@/lib/oneOff';
import { noPe } from '@/lib/pe';
import { onDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { marginShown } from '@/lib/results';
import { SIZE_WORDS, sizeOf } from '@/lib/screens';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Card, SectionHeader } from '../../ui/Card';
import { InfoTip } from '../../ui/Tooltip';
import { LOOK } from '../stock/ChecklistPanel';
import type { Company, Part } from './useCompare';

const money = (v: number | null) => (v !== null && v < 0 ? `−${fmtCrore(-v)}` : fmtCrore(v));

interface Row { id: string; label: ReactNode; /** What the figure is, in a line. */ hint?: ReactNode; /** Judged by lib/compare.ts; the others are only shown. */ figure?: FigureId; cell: (c: Company) => ReactNode }

/** Figures down the side, a company to a column. On a phone each figure becomes a block with a line per company. */
export function FigureTable({ caption, companies, rows }: { caption: string; companies: Company[]; rows: Row[] }) {
  const sides = companies.map(c => c.side);
  return (
    <table className="cmp-table" data-n={companies.length}>
      <caption className="nx-sr">{caption}</caption>
      <thead><tr><th scope="col"><span className="nx-sr">Figure</span></th>{companies.map((c, i) => <th key={c.side.symbol} scope="col" data-n={i + 1}>{c.side.name}</th>)}</tr></thead>
      <tbody>
        {rows.map(r => {
          const v = r.figure ? judge(r.figure, sides) : null;
          return (
            <tr key={r.id}>
              <th scope="row">{r.label}{r.hint ? <small>{r.hint}</small> : null}{v?.note ? <small className="cmp-why">{v.note}</small> : null}</th>
              {companies.map((c, i) => (
                <td key={c.side.symbol}>
                  <span className="cmp-who" data-n={i + 1} aria-hidden="true">{c.side.name}</span>
                  <div className="cmp-val">{r.cell(c)}{v?.ahead === i ? <Badge tone="ink">{v.word}</Badge> : null}</div>
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const Figure = ({ children, sub }: { children: ReactNode; sub?: ReactNode }) => <p><strong className="nx-num">{children}</strong>{sub ? <small>{sub}</small> : null}</p>;
/** A dash that says why. A part that failed to load is not "not reported". */
const Missing = ({ c, from, children = 'Not reported' }: { c?: Company; from?: Part; children?: string }) => (
  <p className="cmp-missing"><span aria-hidden="true">– </span>{c && from && c.failed.includes(from) ? 'Didn’t load' : children}</p>
);

/** Worse than any figure, so it mustn't read as a gap in the data. */
const Spent = () => <Figure sub="Losses have used up the owners’ money">No figure</Figure>;

const term = (k: MetricKey, label = METRIC_CONTENT[k].name) => <>{label}<InfoTip term={METRIC_CONTENT[k].name}>{METRIC_CONTENT[k].why}</InfoTip></>;
const fy = (y: number) => `FY${String(y).slice(-2)}`;
const latest = <T extends { fiscal_year: number }>(ys: T[]) => [...ys].sort((a, b) => b.fiscal_year - a.fiscal_year)[0];
const median = (c: Company, metric: string) => c.detail.score.breakdown.find(p => p.metric === metric)?.peers?.median ?? null;
const typical = (c: Company, metric: string, show: (v: number) => string) => { const m = median(c, metric); return m === null ? undefined : `Middle of its sector: ${show(m)}`; };
/** The same, after what the figure is without a one-off gain. */
const sub = (c: Company, metric: OfProfit, show: (v: number) => string) => [withoutLine(c.detail.stock, metric), typical(c, metric, show)].filter(Boolean).join('. ') || undefined;
const quarter = (c: Company) => [...(c.holders?.quarters ?? [])].sort((a, b) => b.quarter_end.localeCompare(a.quarter_end))[0];
const promoters = (c: Company) => quarter(c)?.promoter_pct ?? c.detail.stock.promoter;

/** "What the whole company costs today", or what it cost on the day the site's prices are from. */
function WholeCost({ cap }: { cap?: boolean }) {
  const late = useLate();
  return <>{cap ? 'What' : 'what'} the whole company {late ? 'cost' : 'costs'}{onDay(late)}.</>;
}

/** The figures in the order a beginner should think. */
const SECTIONS: { id: string; title: string; sub: string; rows: Row[] }[] = [
  { id: 'what', title: 'What does it do, and how big is it?', sub: 'Bigger isn’t better. It usually means a steadier price and shares that are easy to sell.', rows: [
    { id: 'business', label: 'Business', cell: c => { const s = c.detail.stock; const main = s.industry ?? s.sector_label; return main ? <Figure sub={s.industry && s.sector_label !== s.industry ? s.sector_label : undefined}>{main}</Figure> : <Missing />; } },
    { id: 'size', label: <>Market value<InfoTip term="Market value">The price of one share times the number of shares: <WholeCost /></InfoTip></>, hint: <WholeCost cap />,
      cell: c => { const s = sizeOf(c.side.marketCap); return s ? <Figure sub={SIZE_WORDS[s]}>{fmtCrore(c.side.marketCap)}</Figure> : <Missing />; } },
    { id: 'sales', label: 'Sales in a year', cell: c => { const y = latest((c.fin?.years ?? []).filter(x => x.revenue !== null)); return y ? <Figure sub={`${fy(y.fiscal_year)}${c.side.lender ? `, ${c.fin!.revenue_means}` : ''}`}>{fmtCrore(y.revenue)}</Figure> : <Missing c={c} from="results" />; } },
  ] },
  { id: 'profit', title: 'Is it making money?', sub: 'A larger company makes a larger profit. The two figures under it are what can be compared.', rows: [
    { id: 'net', label: 'Profit in a year', hint: 'After every cost and tax.', cell: c => (c.side.profit ? <Figure sub={`${fy(c.side.profit.year)}${c.side.profit.value < 0 ? ', a loss' : ''}${doubtful(c.side) ? '. Many times what the company is worth: check the filing' : ''}`}>{money(c.side.profit.value)}</Figure> : <Missing c={c} from="results" />) },
    { id: 'margin', figure: 'margin', label: term('margin'), hint: METRIC_CONTENT.margin.meaning, cell: c => (c.side.margin === null ? <Missing /> : <Figure sub={sub(c, 'margin', v => fmtPct(v))}>{marginShown(c.side.margin, v => fmtPct(v))}</Figure>) },
    { id: 'roe', figure: 'roe', label: term('roe'), hint: METRIC_CONTENT.roe.meaning, cell: c => (c.side.roe === null ? (c.side.usedUp ? <Spent /> : <Missing />) : <Figure sub={sub(c, 'roe', v => fmtPct(v))}>{fmtPct(c.side.roe)}</Figure>) },
  ] },
  { id: 'growth', title: 'Is it growing?', sub: 'Lasting profit growth needs sales growth underneath it.', rows: [
    { id: 'cagr', figure: 'growth', label: term('cagr', 'Sales growth a year'), hint: METRIC_CONTENT.cagr.meaning,
      cell: c => { const g = c.side.growth; return g ? <Figure sub={g.from && g.to ? `${fy(g.from)} to ${fy(g.to)}` : 'Over three years'}>{fmtPct(g.pct, 1, true)}</Figure> : <Missing c={c} from="results" />; } },
    { id: 'then', label: 'Profit, then and now', hint: 'One unusual year at either end can mislead.', cell: c => {
      const ys = (c.fin?.years ?? []).filter(y => y.net_profit !== null).sort((a, b) => a.fiscal_year - b.fiscal_year), now = ys[ys.length - 1];
      const then = now && ys.filter(y => y.fiscal_year >= now.fiscal_year - 3 && y !== now)[0];
      return then ? <Figure sub={`${fy(then.fiscal_year)} to ${fy(now.fiscal_year)}`}>{money(then.net_profit)} to {money(now.net_profit)}</Figure> : <Missing c={c} from="results" />;
    } },
  ] },
  { id: 'debt', title: 'Does it owe much?', sub: 'Interest is due in bad years too.', rows: [
    { id: 'de', figure: 'de', label: term('de'), hint: METRIC_CONTENT.de.meaning, cell: c => (c.side.lender ? <Missing>Not used for lenders</Missing> : c.side.usedUp ? <Spent /> : c.side.de === null ? <Missing /> : <Figure sub={typical(c, 'de', v => `${v.toFixed(2)}×`)}>{c.side.de.toFixed(2)}×</Figure>) },
  ] },
  { id: 'price', title: 'Is it expensive for what it earns?', sub: 'A share price says nothing alone: ₹100 can be dear and ₹5,000 cheap.', rows: [
    { id: 'pe', figure: 'pe', label: term('pe'), hint: METRIC_CONTENT.pe.meaning,
      cell: c => (c.side.pe === null ? <Missing>{noPe(c.detail.stock)}</Missing> : <Figure sub={sub(c, 'pe', v => `${fmtNum(v)}×`)}>{fmtNum(c.side.pe)}×</Figure>) },
  ] },
  { id: 'owners', title: 'Who owns it?', sub: 'A large promoter stake says their money rides on it too. It doesn’t say the business is good.', rows: [
    { id: 'promoters', label: term('promoter', 'Promoters hold'), hint: METRIC_CONTENT.promoter.meaning, cell: c => { const p = promoters(c); return p === null ? <Missing c={c} from="shareholding" /> : p < 1 ? <Figure sub="Run by professional managers">No promoter group</Figure> : <Figure>{fmtPct(p)}</Figure>; } },
    { id: 'pledged', figure: 'pledged', label: <>Pledged by promoters<InfoTip term="Pledged shares">Shares the promoters have given lenders as security for loans. If the price falls, the lenders can sell them, which pushes it down further.</InfoTip></>, hint: 'The part of their own stake given as security for loans.',
      cell: c => { const p = promoters(c); return p !== null && p < 1 ? <Missing>Doesn’t apply</Missing> : c.side.pledged === null ? <Missing c={c} from="shareholding" /> : <Figure sub={c.side.tied ? 'Pledged, or tied up in another way' : undefined}>{c.side.pledged === 0 ? 'None' : fmtPct(c.side.pledged)}</Figure>; } },
    { id: 'funds', label: 'Mutual funds hold', cell: c => { const q = quarter(c); return q?.mutual_funds_pct == null ? <Missing c={c} from="shareholding" /> : <Figure>{q.mutual_funds_pct === 0 ? 'None' : fmtPct(q.mutual_funds_pct)}</Figure>; } },
  ] },
];

export function FigureSections({ companies, only }: { companies: Company[]; only: 'business' | 'owners' }) {
  return SECTIONS.filter(s => (s.id === 'owners') === (only === 'owners')).map(s => (
    <Card key={s.id} aria-labelledby={`cmp-${s.id}`}>
      <SectionHeader id={`cmp-${s.id}`} title={s.title} sub={s.sub} />
      <FigureTable caption={s.title} companies={companies} rows={s.rows} />
    </Card>
  ));
}

const NEEDS: Partial<Record<Check['id'], Part>> = { profit: 'results', promoters: 'shareholding', filings: 'filings' };
/** "Doesn’t apply" is for a bank’s debt; a figure nobody has is "Not known". */
function look(k: Check, c: Company): { label: string; tone: (typeof LOOK)[Status]['tone']; icon: (typeof LOOK)[Status]['icon'] } {
  if (k.status !== 'na') return LOOK[k.status];
  const part = NEEDS[k.id];
  if (part && c.failed.includes(part)) return { ...LOOK.na, label: 'Didn’t load' };
  return notKnown(k, c.detail.stock) ? { ...LOOK.na, label: 'Not known' } : LOOK.na;
}

/** The checklist from the company page, side by side. No count of passes: one failed check can matter more than six passed. */
export function Questions({ companies }: { companies: Company[] }) {
  const [why, setWhy] = useState(false);
  const id = useId();
  const rows: Row[] = companies[0].checks.map((q, i) => ({
    id: q.id, label: q.question,
    cell: c => { const k = c.checks[i], l = look(k, c); return <><Badge tone={l.tone} icon={l.icon}>{l.label}</Badge>{why ? <p className="cmp-reason">{l.label === 'Didn’t load' ? 'Try again in a moment.' : k.reason}</p> : null}</>; },
  }));
  return (
    <Card aria-labelledby="cmp-seven">
      <SectionHeader id="cmp-seven" title="Seven questions before you buy" sub="There is no total: one failed check can matter more than six passed."
        action={<Button size="sm" aria-expanded={why} aria-controls={id} onClick={() => setWhy(w => !w)}>{why ? 'Hide the reasons' : 'Show the reasons'}</Button>} />
      <div id={id}><FigureTable caption="Seven questions before you buy" companies={companies} rows={rows} /></div>
    </Card>
  );
}
