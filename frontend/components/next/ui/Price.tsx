import { fmtPct, fmtRupees } from '@/lib/api';
import { Icon } from './Icon';

export function Price({ value, digits = 2 }: { value: number | null | undefined; digits?: number }) {
  return <span className="nx-num">{fmtRupees(value, digits)}</span>;
}

/** A move up or down: arrow, sign and colour together, so it reads without the colour. */
export function Change({ pct, digits = 2, period, plain }: {
  pct: number | null | undefined; digits?: number; period?: string;
  /** For moves that are neither gain nor loss, such as INDIA VIX: arrow and sign without the colour. */
  plain?: boolean;
}) {
  const flat = pct === null || pct === undefined || Number(pct.toFixed(digits)) === 0;
  const dir = flat ? 'flat' : pct > 0 ? 'up' : 'down';
  return (
    <span className="nx-change" data-dir={plain ? undefined : dir}>
      {flat ? null : <Icon name={dir === 'up' ? 'arrow-up' : 'arrow-down'} size={13} />}
      <span className="nx-num">{fmtPct(pct, digits, true).replace('-', '−')}</span>
      {period ? <span style={{ color: 'var(--nx-ink-3)', fontWeight: 400 }}>&nbsp;{period}</span> : null}
    </span>
  );
}
