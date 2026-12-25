import { metricHref } from '@/lib/addresses';
import type { LearnMetric, StockOut } from '@/lib/api';
import { companyHref } from '@/lib/company';
import { fixedScaleSentence, METRIC_CONTENT, metricValue, rangeText } from '@/lib/metricContent';
import { useLate } from '@/lib/pricesAsOfStore';
import type { MetricKey } from '@/lib/types';
import { bandOf } from '@/lib/viz';
import { ButtonLink } from '../../ui/Button';
import { Chip } from '../../ui/Badge';
import { Disclosure } from '../../ui/Disclosure';
import { Link } from '../../ui/Link';
import { Loading, Skeleton } from '../../ui/State';
import { RangeRule } from './RangeRule';

const READS = { below: 'lower than most', within: 'in the usual range for', above: 'higher than most' };
const shortName = (s: StockOut) => (s.name ?? s.symbol).replace(/\s+(limited|ltd\.?)$/i, '');

/** One question, opened: what it means, what's normal, how our score reads it, and three companies to try it on. */
export function MetricPanel({ k, metric, label, everyone, lender, loading, busy, note, companies, picked, onPick }: {
  k: MetricKey; metric: LearnMetric | null;
  /** The sector's name and a space, or nothing for all companies. */
  label: string; everyone: boolean; lender: boolean; loading: boolean; busy: boolean; note: string | null;
  companies: StockOut[]; picked: string | null; onPick: (symbol: string | null) => void;
}) {
  const c = METRIC_CONTENT[k];
  const peers = metric?.peers;
  const { p25, median, p75 } = peers ?? {};
  // Too few companies in a sector: the API answers for the whole market instead.
  const tooFew = !everyone && !!peers?.group.startsWith('all ');
  const group = `${tooFew ? '' : label}companies`;
  const scale = metric && !lender ? fixedScaleSentence(metric.healthy_range, metric.higher_is_better) : null;
  const tries = lender ? [] : companies.filter(s => s[k] != null).slice(0, 3);
  const late = useLate();
  const stock = tries.find(s => s.symbol === picked);
  const value = stock?.[k];
  const has = typeof p25 === 'number' && typeof p75 === 'number' && typeof median === 'number';

  return (
    <div className="nx-stack lm-open">
      <p className="lm-title" aria-hidden="true">{c.question}</p>
      <p className="lm-meaning"><strong>{c.name}.</strong> {c.meaning}</p>

      {lender ? <p className="lm-aside">Borrowing is a lender’s business, so this number isn’t compared the usual way.</p>
        : loading ? <Loading what={late ? 'the range' : 'today’s range'}><Skeleton w={180} h={28} /><Skeleton h={12} /></Loading>
        : has && peers?.typical_range ? (
          <div className="lm-range" data-dim={busy || undefined}>
            {tooFew ? <p className="lm-aside">Too few companies to say what’s normal. Showing all companies.</p> : null}
            <p>Most {group}</p>
            <p className="lm-figures"><strong className="nx-num">{rangeText(peers.typical_range)}</strong> The middle one: {metricValue(k, median)}</p>
            <RangeRule k={k} low={p25} high={p75} mid={median} value={value ?? undefined} name={stock ? shortName(stock) : undefined} />
          </div>
        ) : <p className="lm-aside">{late ? 'The range' : 'Today’s range'} didn’t load. What the number means doesn’t change.</p>}

      {tries.length ? (
        <div className="lm-try">
          <h3>Try it on a real company</h3>
          <div className="lm-chips">
            {tries.map(s => (
              <Chip key={s.symbol} pressed={s.symbol === picked} onClick={() => onPick(s.symbol === picked ? null : s.symbol)}>
                <span className="nx-clip">{shortName(s)}</span><span className="nx-num">{metricValue(k, s[k]!)}</span>
              </Chip>
            ))}
          </div>
          <div role="status">
            {stock && value != null && has && metric ? (
              <p>
                <strong>{shortName(stock)}, {metricValue(k, value)}:</strong> {READS[bandOf(value, p25, p75)]} {group}.
                {' '}{metric.higher_is_better ? 'Higher' : 'Lower'} usually scores better here.
              </p>
            ) : null}
          </div>
          {stock ? <div><ButtonLink size="sm" href={companyHref(stock.symbol)} iconEnd="arrow-right">See its full score</ButtonLink></div>
            : <p className="nx-hint">The largest {group} by market value. Pick one to see where it sits.</p>}
        </div>
      ) : null}

      <p><Link className="nx-text-link" href={metricHref(k)}>{c.name}, with a worked sum and every kind of business</Link></p>
      {scale ? <p className="lm-scale">{scale}</p> : null}
      {note ? <p className="lm-scale">{note}</p> : null}

      <div>
        <Disclosure summary="Why it matters"><p className="nx-prose">{c.why}</p></Disclosure>
        <Disclosure summary="Watch for">
          <ul className="lm-traps">{[...(metric?.watch_for ? [metric.watch_for] : []), ...c.risks].map(r => <li key={r}>{r}</li>)}</ul>
        </Disclosure>
      </div>
    </div>
  );
}
