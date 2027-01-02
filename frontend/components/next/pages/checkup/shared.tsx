import { fmtRupees } from '@/lib/api';
import type { Finding, Holding, Row } from '@/lib/checkup';
import { gapLevel, gapWords } from '@/lib/etfHeld';
import { Badge } from '../../ui/Badge';
import { Icon } from '../../ui/Icon';
import type { Checks } from './useChecks';

export const rupees = (v: number) => fmtRupees(Math.round(v), 0);
export const share = (v: number | null) => (v == null ? '–' : v > 0 && v < 0.005 ? 'under 1%' : `${Math.round(v * 100)}%`);

/** A gain or loss in rupees and percent, with its sign, arrow and colour. */
export function Gain({ value, pct, period }: { value: number | null; pct: number | null; period?: string }) {
  if (value == null) return <span className="cu-none">–</span>;
  const flat = Math.round(value) === 0, up = value > 0;
  const sign = flat ? '' : up ? '+' : '−';
  return (
    <span className="nx-change" data-dir={flat ? 'flat' : up ? 'up' : 'down'}>
      {flat ? null : <Icon name={up ? 'arrow-up' : 'arrow-down'} size={13} />}
      <span className="nx-num">{sign}{rupees(Math.abs(value))}{pct == null ? '' : ` (${sign}${Math.abs(pct).toFixed(1)}%)`}</span>
      {period ? <span className="cu-period">&nbsp;{period}</span> : null}
    </span>
  );
}

export const isVirtual = (h: Holding | undefined) => !!h && h.kind !== 'fund' && h.from === 'paper';
export const Virtual = () => <Badge>Virtual</Badge>;

/** Where one holding's checks stand, in a few words. */
export function status(r: Row, c: Checks): { text: string; mark: 'ok' | 'look' | 'none' } {
  if (r.kind === 'stock') {
    if (c.stockChecks[r.key] === undefined) return { text: 'Checking…', mark: 'none' };
    const got = c.stocks.find(x => x.id === r.id);
    if (!got || !got.judged) return { text: 'Checks not available', mark: 'none' };
    const closer = c.stockChecks[r.key]?.filter(x => x.status === 'watch').length ?? 0, also = closer ? `, ${closer} worth a look` : '';
    return { text: got.failed.length ? `Misses ${got.failed.length} of ${got.judged} checks${also}` : closer ? `Passes ${got.judged - closer} of ${got.judged} checks${also}` : `Passes all ${got.judged} checks`, mark: got.failed.length ? 'look' : 'ok' };
  }
  if (r.kind === 'etf') {
    if (c.etfs[r.key] === undefined) return { text: 'Checking…', mark: 'none' };
    const e = c.etfResults.find(x => x.id === r.id);
    if (!e) return { text: 'Checks not available', mark: 'none' };
    if (e.closed) return { text: 'No longer traded', mark: 'look' };
    if (e.ease === 'hard') return { text: 'Hardly traded', mark: 'look' };
    if (!e.gap) return { text: 'Its value isn’t known', mark: 'none' };
    return gapLevel(e.gap.pct) === 'near' ? { text: 'Price near what it holds', mark: 'ok' } : { text: `Price ${gapWords(e.gap.pct)} what it holds`, mark: 'look' };
  }
  const f = c.funds[Number(r.key)], k = c.fundChecks[Number(r.key)];
  if (f === null) return { text: 'Checks not available', mark: 'none' };
  if (!k) return { text: 'Checking…', mark: 'none' };
  if (k.kind === null) return { text: 'Not compared', mark: 'none' };
  if (!k.verdict) return { text: 'Checks not available', mark: 'none' };
  return k.verdict.passes ? { text: 'Passes our fund checks', mark: 'ok' } : k.verdict.miss === 'behind' ? { text: 'Behind similar funds', mark: 'look' } : k.verdict.miss === 'fell' ? { text: 'Once fell far', mark: 'look' } : { text: 'Too new to judge', mark: 'none' };
}

export function Status({ r, c }: { r: Row; c: Checks }) {
  const s = status(r, c);
  return <span className="cu-status" data-mark={s.mark}><Icon name={s.mark === 'ok' ? 'check' : s.mark === 'look' ? 'alert' : 'minus'} size={16} />{s.text}</span>;
}

export function LevelMark({ level }: { level: Finding['level'] }) {
  return <span className="cu-mark" data-level={level}><Icon name={level === 'ok' ? 'check' : 'alert'} size={18} /><span className="nx-sr">{level === 'ok' ? 'Within range: ' : level === 'high' ? 'Look at this first: ' : 'Worth a look: '}</span></span>;
}

/** `lead`: the most important one also says what people do about it, without opening it. */
export function FindingRow({ f, onOpen, lead }: { f: Finding; onOpen: (id: string) => void; lead?: boolean }) {
  return (
    <li>
      <button type="button" className="cu-finding" onClick={() => onOpen(f.id)}>
        <LevelMark level={f.level} />
        <span><strong>{f.title}</strong><small>{f.reason}</small>{lead ? <small className="cu-lead">{f.usually}</small> : null}</span>
        <Icon name="chevron-right" size={18} />
      </button>
    </li>
  );
}
