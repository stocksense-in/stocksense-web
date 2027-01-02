import { fmtPct, fmtRupees } from '@/lib/api';
import { pricesTaken } from '@/lib/indices';
import { Badge } from '../../ui/Badge';
import { Icon } from '../../ui/Icon';

/** Beside every total: none of this is real money. */
export const Virtual = () => <Badge>Virtual money</Badge>;

/** To the paisa where there are any: "₹1,000", "₹43.60". */
export const paise = (v: number) => `₹${v.toLocaleString('en-IN', { minimumFractionDigits: Math.abs(v - Math.round(v)) < 0.005 ? 0 : 2, maximumFractionDigits: 2 })}`;
/** A NAV as fund houses publish it, so that units × NAV can be checked by hand: "₹17.0122". */
export const navText = (v: number) => `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;

/** "+₹150" or "−₹939". */
export const signed = (v: number) => `${v < 0 ? '−' : '+'}${fmtRupees(Math.abs(v), 0)}`;
/** "+1.3%" with a real minus sign; small moves keep a second decimal so they don't read as "−0.0%". */
export const pct = (v: number) => fmtPct(v, Math.abs(v) < 0.1 ? 2 : 1, true);

/** Rupees made or lost, with the arrow, sign and word that colour alone would leave out. */
export function Gain({ value, percent }: { value: number; percent?: number | null }) {
  const flat = Math.round(value) === 0;
  const up = value > 0;
  return (
    <span className="nx-change" data-dir={flat ? 'flat' : up ? 'up' : 'down'}>
      {flat ? null : <Icon name={up ? 'arrow-up' : 'arrow-down'} size={13} />}
      <span className="nx-num">{flat ? '₹0' : signed(value)}{flat || percent == null ? '' : ` (${percent !== 0 && Math.abs(percent) < 0.005 ? 'under 0.01%' : pct(percent)})`}</span>
      {flat ? null : <span className="nx-sr">{up ? ' gain' : ' loss'}</span>}
    </span>
  );
}

/** "Price at the close of 21 Dec", or "Price from 21 Dec, 10:07 IST" during a session. */
export function pricedAt(updatedAt: string | null | undefined): string {
  const at = pricesTaken([{ updated_at: updatedAt ?? null }]);
  return !at ? 'Latest price' : at.startsWith('close') ? `Price at the ${at}` : `Price from ${at}`;
}

export const shares = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'share' : 'shares'}`;
/** The same for what may be an ETF, which comes in units. */
export const many = (n: number, etf: unknown) => (etf ? `${n.toLocaleString('en-IN')} ${n === 1 ? 'unit' : 'units'}` : shares(n));

/** "18 Dec", in India. A number is in seconds. */
export const day = (at: string | number) => new Date(typeof at === 'number' ? at * 1000 : at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
