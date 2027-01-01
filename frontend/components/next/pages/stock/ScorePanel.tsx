import type { ScoreDetail, ScorePart } from '@/lib/api';
import { fmtNum } from '@/lib/api';
import { metricHref } from '@/lib/addresses';
import { marginShown } from '@/lib/results';
import { METRIC_CONTENT, type MetricExplainer } from '@/lib/metricContent';
import type { MetricKey } from '@/lib/types';
import { LevelBadge } from '../../ui/Badge';
import { Card, SectionHeader } from '../../ui/Card';
import { Disclosure } from '../../ui/Disclosure';
import { Link } from '../../ui/Link';
import { Meter } from '../../ui/Meter';
import { Facts } from '../../ui/Stat';
import { useWide } from '../../ui/useWide';

const UNIT: Record<string, string> = { pe: '×', de: '×', roe: '%', margin: '%', promoter: '%', cagr: '%' };

/** Every measure behind the score: the figure, where it stands among peers, and what to make of it. */
export function ScorePanel({ score, peNote }: { score: ScoreDetail; peNote?: string | null }) {
  return (
    <Card>
      <SectionHeader title="What the score is made of" sub={['Its points come from how it compares with companies in the same sector (70%) and from fixed lines (30%). The word beside each goes by the lines; open one to see what it is compared with.', score.coverage_note].filter(Boolean).join(' ')} />
      <div className="sp-parts">{score.breakdown.map(p => <Part key={p.metric} part={p} scored={score.value !== null} source={p.source_note ?? (p.metric === 'pe' ? peNote : null)} />)}</div>
      {score.missing.filter(m => score.missing_notes?.[m]).map(m => <p className="nx-note" key={m}>{m}. {score.missing_notes![m]}</p>)}
    </Card>
  );
}

function Part({ part: p, scored, source }: { part: ScorePart; /** Without a score there are no points to speak of. */ scored: boolean; source?: string | null }) {
  const missing = p.value === null || p.value === undefined;
  const loss = missing && !!p.verdict; // a P/E there can't be, scored 0: known, not a gap
  const learn = (METRIC_CONTENT as Record<string, MetricExplainer | undefined>)[p.metric];
  const notes = [p.note, p.stage_note, p.history_note, p.market_note].filter((n): n is string => !!n && n !== p.guardrail && !(p.one_off && n === p.note));
  const better = p.peers?.better_than_pct;
  // Six of these make a long page on a phone, so there the comparison opens with the rest.
  const wide = useWide();
  const beside = missing ? null : (
    <>
      {better !== null && better !== undefined
        ? <Meter label={`${p.label} among its peers`} value={better} min={0} max={100} low={25} high={75} band="Middle half of peers" ends={['Weakest', 'Strongest']} format={v => `ahead of ${Math.round(v)}%`} /> : null}
      {p.peers?.text ? <p>{p.peers.text}</p> : null}
    </>
  );
  return (
    <section className="sp-part">
      <div className="nx-row nx-row-between"><h3>{p.label}</h3>{missing && !loss ? null : <LevelBadge verdict={p.verdict} />}</div>
      <p className="sp-part-value nx-num">{missing ? <span>{loss ? 'No profit to compare' : 'Not available'}</span> : p.metric === 'margin' ? marginShown(p.value!, v => `${fmtNum(v, 1)}%`) : `${fmtNum(p.value, p.metric === 'de' ? 2 : 1)}${UNIT[p.metric] ?? ''}`}</p>
      <p className="nx-note">{p.measures[0].toUpperCase()}{p.measures.slice(1)}.</p>
      {p.one_off ? <p className="sp-one-off">{p.note}</p> : null}
      {wide ? beside : null}
      {p.guardrail ? <p>{p.guardrail}</p> : null}
      <Disclosure summary={<>{wide || missing ? 'What the word means and what to watch' : 'What the word means, and similar companies'}<span className="nx-sr"> for {p.label}</span></>}>
        {wide ? null : beside}
        {p.yardstick ? <p>{p.yardstick}</p> : null}
        <Facts items={[
          ...(p.healthy_range ? [{ label: 'What the words mean here', value: p.healthy_range }] : []),
          ...(p.peers?.typical_range ? [{ label: `Typical in ${p.peers.group}`, value: p.peers.typical_range }] : []),
          ...(!scored ? [] : [{ label: 'Points in the score', value: p.counted === false ? 'Left out' : missing && !loss ? '—' : `${fmtNum(p.points, 1)} of ${Math.round(p.weight * 100)}` }]),
        ]} />
        {source ? <p>{source}</p> : null}
        {missing && !loss ? <p>There is no figure for this yet, so the score is built from the others.</p> : null}
        {notes.map(n => <p key={n}>{n}</p>)}
        {learn ? <><h4>Why it matters</h4><p>{learn.why}</p><h4>Watch out for</h4><ul>{learn.risks.map(r => <li key={r}>{r}</li>)}</ul>
          <p><Link className="nx-text-link" href={metricHref(p.metric as MetricKey)}>{learn.name}: a worked sum, and what is usual</Link></p></> : null}
      </Disclosure>
    </section>
  );
}
