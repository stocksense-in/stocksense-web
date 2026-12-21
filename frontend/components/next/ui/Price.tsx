import { fmtPct, fmtRupees } from '@/lib/api';
import { Icon } from './Icon';

export function Price({ value, digits = 2 }: { value: number | null | undefined; digits?: number }) {
  return <span className="nx-num">{fmtRupees(value, digits)}</span>;
}

/** A move up or down: arrow, sign and colour together, so it reads without the colour. */
export function Change({ pct, digits = 2, period }: { pct: number | null | undefined; digits?: number; period?: string }) {
  const flat = pct === null || pct === undefined || Number(pct.toFixed(digits)) === 0;
  const dir = flat ? 'flat' : pct > 0 ? 'up' : 'down';
  return (
    <span className="nx-change" data-dir={dir}>
      {flat ? null : <Icon name={dir === 'up' ? 'arrow-up' : 'arrow-down'} size={13} />}
      <span className="nx-num">{fmtPct(pct, digits, true).replace('-', '−')}</span>
      {period ? <span style={{ color: 'var(--nx-ink-3)', fontWeight: 400 }}>&nbsp;{period}</span> : null}
    </span>
  );
}
