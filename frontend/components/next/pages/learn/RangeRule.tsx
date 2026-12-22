import { metricValue } from '@/lib/metricContent';
import type { MetricKey } from '@/lib/types';
import { bandOf, niceTicks, position } from '@/lib/viz';

/**
 * The StockSense rule for a range on its own: the same scale as `Meter`, whose needle appears only once there
 * is a company to put on it.
 */
export function RangeRule({ k, low, high, mid, value, name }: { k: MetricKey; low: number; high: number; mid: number; value?: number; name?: string }) {
  // Room beyond the usual stretch, but one extreme company can't squash it.
  const top = Math.max(high * 1.6, Math.min(value ?? 0, high * 3));
  const ticks = niceTicks(Math.min(0, low), k === 'promoter' ? 100 : top);
  const [min, max] = [ticks[0], ticks[ticks.length - 1]];
  const at = (v: number) => position(v, min, max);
  const say = (v: number) => metricValue(k, v);
  const where = value === undefined ? '' : `; ${name} is ${say(value)}, ${{ below: 'below', within: 'inside', above: 'above' }[bandOf(value, low, high)]} that range`;
  return (
    <div className="nx-rule">
      <div className="nx-rule-track" role="img" aria-label={`Most are between ${say(low)} and ${say(high)}; the middle company is ${say(mid)}${where}`}>
        <span className="nx-rule-band" style={{ left: `${at(low)}%`, width: `${at(high) - at(low)}%` }} />
        <span className="nx-rule-mid" style={{ left: `${at(mid)}%` }} />
        {value === undefined ? null : <span className="nx-rule-mark" style={{ left: `${at(value)}%` }} />}
      </div>
      <div className="nx-rule-ends" aria-hidden="true"><span>{say(min)}</span><span className="nx-rule-key">Most</span><span>{say(max)}</span></div>
    </div>
  );
}
