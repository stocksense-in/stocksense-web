import { gapLevel, gapWords } from '@/lib/etf';
import { Icon } from '../../ui/Icon';

/** The gap in words, marked when it is worth a look. Brass and the eye, never green or red: it is neither gain nor loss. */
export function Gap({ pct }: { pct: number | null | undefined }) {
  if (pct == null) return <span className="ef-none">Not known</span>;
  const level = gapLevel(pct);
  return <span className="ef-gapmark" data-level={level}>{level === 'near' ? null : <Icon name={level === 'warn' ? 'alert' : 'eye'} size={15} />}<span className="nx-num">{gapWords(pct)}</span></span>;
}
