import { bandOf, position } from '@/lib/viz';

/** How much of something is done. */
export function ProgressBar({ value, max = 100, label }: { value: number; max?: number; label: string }) {
  return <div className="nx-progress" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}><span style={{ width: `${position(value, 0, max)}%` }} /></div>;
}

/**
 * The StockSense rule: a measured scale, the healthy (or typical) stretch in brass, and a needle at the
 * company's figure. Use it wherever a number has a range it should sit in.
 */
export function Meter({ label, value, min, max, low, high, mid, format = String, ends, band = 'Healthy range' }: {
  label: string; value: number; min: number; max: number;
  /** The healthy stretch, in the same units as the value. */
  low?: number; high?: number;
  /** A tick at the median. */
  mid?: number;
  format?: (v: number) => string;
  /** Words for the two ends; defaults to the formatted min and max. */
  ends?: [string, string];
  /** What the brass stretch stands for. */
  band?: string;
}) {
  const has = low !== undefined && high !== undefined;
  const where = has ? { below: 'below', within: 'within', above: 'above' }[bandOf(value, low, high)] : '';
  const left = has ? position(low, min, max) : 0;
  const text = `${label}: ${format(value)}${has ? `, ${where} the ${band.toLowerCase()} of ${format(low)} to ${format(high)}` : ''}`;
  return (
    <div className="nx-rule">
      <div className="nx-rule-track" role="img" aria-label={text}>
        {has ? <span className="nx-rule-band" style={{ left: `${left}%`, width: `${position(high, min, max) - left}%` }} /> : null}
        {mid !== undefined ? <span className="nx-rule-mid" style={{ left: `${position(mid, min, max)}%` }} /> : null}
        <span className="nx-rule-mark" style={{ left: `${position(value, min, max)}%` }} />
      </div>
      <div className="nx-rule-ends" aria-hidden="true">
        <span>{ends?.[0] ?? format(min)}</span>
        {has ? <span className="nx-rule-key">{band}</span> : null}
        <span>{ends?.[1] ?? format(max)}</span>
      </div>
    </div>
  );
}
